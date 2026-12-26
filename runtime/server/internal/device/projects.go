package device

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"

	"mindfs/server/internal/fs"
)

// Repository is a fingerprint. Never send an origin URL, credentials or local directory.
type Project struct {
	Name       string `json:"name"`
	Repository string `json:"repository,omitempty"`
}

func repositoryID(raw string) string {
	raw = strings.TrimSpace(raw)
	if !strings.Contains(raw, "://") {
		host, path, ok := strings.Cut(raw, ":")
		if !ok || len(host) <= 1 || strings.ContainsAny(host, "/\\") {
			return ""
		}
		raw = "ssh://" + host + "/" + path
	}
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" {
		return ""
	}
	switch u.Scheme {
	case "http", "https", "ssh", "git":
	default:
		return ""
	}
	path := strings.TrimSuffix(strings.Trim(u.Path, "/"), ".git")
	if path == "" {
		return ""
	}
	host := strings.ToLower(u.Hostname())
	if port := u.Port(); port != "" && port != map[string]string{"ssh": "22", "https": "443", "http": "80", "git": "9418"}[u.Scheme] {
		host += ":" + port
	}
	return fmt.Sprintf("%x", sha256.Sum256([]byte(host+"/"+path)))
}

func projectInfo(ctx context.Context, root fs.RootInfo) (Project, error) {
	p := Project{Name: root.Name}
	if root.RootPath == "" {
		return p, nil
	}
	if _, err := os.Stat(filepath.Join(root.RootPath, ".git")); errors.Is(err, os.ErrNotExist) {
		return p, nil
	} else if err != nil {
		return p, err
	}
	raw, err := exec.CommandContext(ctx, "git", "-C", root.RootPath, "config", "--local", "--get", "remote.origin.url").Output()
	if err != nil {
		var exit *exec.ExitError
		if errors.Is(err, exec.ErrNotFound) || (errors.As(err, &exit) && exit.ExitCode() == 1) {
			return p, nil
		}
		return p, fmt.Errorf("读取 %s 的 Git 仓库失败 %w", root.Name, err)
	}
	p.Repository = repositoryID(string(raw))
	return p, nil
}

func (s *Service) origin(ctx context.Context, id string) (Project, error) {
	for _, r := range s.Roots() {
		if r.ID == id {
			return projectInfo(ctx, r)
		}
	}
	return Project{}, errors.New("来源项目不存在")
}

type ProjectChoice struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type projectConflict []fs.RootInfo

func (projectConflict) Error() string { return "匹配到多个项目，请选择本次协作项目" }

func (c projectConflict) choices() []ProjectChoice {
	out := make([]ProjectChoice, 0, len(c))
	counts := make(map[string]int)
	for _, r := range c {
		name := r.Name
		if r.RootPath != "" {
			name = filepath.Join(filepath.Base(filepath.Dir(r.RootPath)), filepath.Base(r.RootPath))
		}
		counts[name]++
		out = append(out, ProjectChoice{ID: r.ID, Name: name})
	}
	for i, item := range out {
		if counts[item.Name] > 1 {
			out[i].Name += " · " + item.ID
		}
	}
	return out
}

func matchProject(ctx context.Context, roots []fs.RootInfo, origin Project, fallback string) (fs.RootInfo, string, error) {
	var repos, names []fs.RootInfo
	var def fs.RootInfo
	for _, r := range roots {
		if r.ID == fallback {
			def = r
		}
		if origin.Repository != "" {
			candidate, err := projectInfo(ctx, r)
			if err != nil {
				return fs.RootInfo{}, "", err
			}
			if candidate.Repository != "" {
				if candidate.Repository == origin.Repository {
					repos = append(repos, r)
				}
				continue
			}
		}
		if strings.EqualFold(strings.TrimSpace(r.Name), strings.TrimSpace(origin.Name)) {
			names = append(names, r)
		}
	}
	if len(repos) == 1 {
		return repos[0], "repository", nil
	}
	if len(repos) > 1 {
		names = nil
		for _, r := range repos {
			if strings.EqualFold(r.Name, origin.Name) {
				names = append(names, r)
			}
		}
	}
	if len(names) == 1 {
		return names[0], "name", nil
	}
	if len(repos) > 1 {
		return fs.RootInfo{}, "ambiguous", projectConflict(repos)
	}
	if len(names) > 1 {
		return fs.RootInfo{}, "ambiguous", projectConflict(names)
	}
	if def.ID == "" {
		return fs.RootInfo{}, "missing", errors.New("默认协作项目不可用，请在接收设备重新选择")
	}
	return def, "default", nil
}

// The Relay still addresses the configured entry point. Resolve the actual project
// on the receiver, using the original request even if the default changed.
func (s *Service) resolveProject(ctx context.Context, node, source, entry string, p Request) (fs.RootInfo, string, error) {
	var id string
	err := s.db.QueryRowContext(ctx, "SELECT root FROM replies WHERE node=? AND source=? AND id=? ORDER BY rowid DESC LIMIT 1", node, source, p.ID).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) && (p.Op == "start" || p.Op == "match") {
		err = s.db.QueryRowContext(ctx, "SELECT root FROM replies WHERE node=? AND source=? AND chat<>'' ORDER BY rowid DESC LIMIT 1", node, source).Scan(&id)
	}
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return fs.RootInfo{}, "", err
	}
	// A receipt already identifies a single project. Polling should never
	// stat every workspace or spawn a git process.
	if p.Op != "start" && p.Op != "match" {
		if id != "" {
			return fs.RootInfo{ID: id}, "linked", nil
		}
		return fs.RootInfo{ID: entry}, "", nil
	}
	roots := s.Roots()
	if id != "" {
		if p.Choice != "" && p.Choice != id {
			return fs.RootInfo{}, "linked", errors.New("当前会话已关联其他项目，请重新查看协作项目")
		}
		for _, r := range roots {
			if r.ID == id {
				return r, "linked", nil
			}
		}
		return fs.RootInfo{}, "missing", errors.New("已关联的协作项目不可用，请先在接收设备恢复该项目")
	}
	root, match, err := matchProject(ctx, roots, p.Origin, entry)
	if p.Choice == "" {
		return root, match, err
	}
	// Recheck the candidates after the user chooses. A removed copy must
	// never cause this task to run in a different project.
	if candidates, ok := err.(projectConflict); ok {
		for _, r := range candidates {
			if r.ID == p.Choice {
				return r, "selected", nil
			}
		}
	} else if err != nil {
		return root, match, err
	} else if root.ID == p.Choice && match != "default" {
		return root, "selected", nil
	}
	return fs.RootInfo{}, "missing", errors.New("所选项目已变更，请重新发起协作")
}

func (s *Service) Preview(ctx context.Context, browser string, chat Chat) ([]Target, error) {
	targets, err := s.List(ctx, browser)
	if err != nil || len(targets) == 0 || chat.Root == "" {
		return targets, err
	}
	c, err := s.client(browser)
	if err != nil {
		return nil, err
	}
	origin, err := s.origin(ctx, chat.Root)
	if err != nil {
		return nil, err
	}
	if chat.Key == "" {
		chat.Key = rand.Text()
	}
	var wg sync.WaitGroup
	for i := range targets {
		t := &targets[i]
		if !t.Online {
			continue
		}
		wg.Go(func() {
			result, e := c.dispatch(ctx, t, Request{Op: "match", ID: rand.Text(), Chat: chat, Origin: origin})
			if e != nil {
				t.Project = ""
				return
			}
			if result.Match != "" {
				t.Project, t.Match = result.Project, result.Match
				if result.Status == "failed" {
					t.Problem = result.Reply
				}
			}
		})
	}
	wg.Wait()
	return targets, nil
}
