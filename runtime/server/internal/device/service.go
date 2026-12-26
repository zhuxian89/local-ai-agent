package device

import (
	"bytes"
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sync"
	"time"

	"mindfs/server/internal/fs"
	"mindfs/server/internal/relay"
	"mindfs/server/internal/session"
	_ "modernc.org/sqlite"
)

type Target struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Root    string `json:"root"`
	Project string `json:"project"`
	Online  bool   `json:"online"`
	Match   string `json:"match,omitempty"`
	Problem string `json:"problem,omitempty"`
	Last    string `json:"-"`
	Pending string `json:"pending_request_id,omitempty"`
	Status  string `json:"status,omitempty"`
}

type Settings struct {
	Enabled bool   `json:"enabled"`
	Root    string `json:"root"`
	Agent   string `json:"agent"`
	Model   string `json:"model"`
	Effort  string `json:"effort"`
	Mode    string `json:"mode"`
	Fast    string `json:"fast_service"`
}

type Service struct {
	db           *sql.DB
	ctx          context.Context
	store        *relay.CredentialsStore
	bridge       Bridge
	Roots        func() []fs.RootInfo
	Notify       func(Chat, string)
	OnFinish     func(Chat, string, Activity)
	Answer       func(context.Context, string, string, string, string, map[string]string) error
	cancel       context.CancelFunc
	watchMu      sync.Mutex
	watchers     map[string]context.CancelFunc
	Route        func() string
	ReadComputer func() *Computer
	Manager      func(string) (*session.Manager, error)
	Run          func(context.Context, Job) Result
	Cancel       func(context.Context, string, string, string) error
	receiveMu    sync.Mutex
	configMu     sync.Mutex
	mu           sync.Mutex
	live         map[string]*execution
	turns        map[Chat]*Turn

	// Only names, never routing or authorization data. Protected by mu.
	lastList struct {
		node, base string
		names      []Target
	}
}

type Chat struct{ Root, Key string }

func Open(ctx context.Context, dir string) (*Service, error) {
	store, err := relay.NewCredentialsStore()
	if err != nil {
		return nil, err
	}
	path := filepath.Join(dir, "device-collaboration.db")
	file, err := os.OpenFile(path, os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return nil, err
	}
	if err = file.Close(); err != nil {
		return nil, err
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS settings(node TEXT PRIMARY KEY, config TEXT NOT NULL, secret TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS links(node TEXT,root TEXT,chat TEXT,target TEXT,dest TEXT,name TEXT,project TEXT,pending TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT '',PRIMARY KEY(node,root,chat,target));
 CREATE TABLE IF NOT EXISTS outgoing(id TEXT PRIMARY KEY,node TEXT,root TEXT,chat TEXT,target TEXT,dest TEXT);
 CREATE TABLE IF NOT EXISTS replies(node TEXT,root TEXT,source TEXT,id TEXT,chat TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(node,root,source,id));
 CREATE INDEX IF NOT EXISTS replies_source ON replies(node,source);
 CREATE TABLE IF NOT EXISTS device_activity(id TEXT PRIMARY KEY, data TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS outgoing_chat ON outgoing(node,root,chat);`)
	if err != nil {
		db.Close()
		return nil, err
	}
	ctx, cancel := context.WithCancel(ctx)
	return &Service{cancel: cancel, watchers: map[string]context.CancelFunc{}, db: db, ctx: ctx, store: store, live: map[string]*execution{}, turns: map[Chat]*Turn{}}, nil
}

func (s *Service) Close() { s.cancel(); s.bridge.Close(); s.db.Close() }

type command struct {
	Op      string   `json:"op"`
	Browser string   `json:"browser"`
	Root    string   `json:"root,omitempty"`
	Project string   `json:"project,omitempty"`
	Route   string   `json:"route,omitempty"`
	Key     string   `json:"key,omitempty"`
	Target  string   `json:"target,omitempty"`
	Payload *Request `json:"payload,omitempty"`
}

type client struct{ node, base, token, browser string }

var errUnbound = errors.New("请先绑定 Relay 设备")
var errUnsupported = errors.New("当前 Relay 不支持设备协作")

func (s *Service) client(browser string) (client, error) {
	c, err := s.store.Load()
	if err != nil {
		return client{}, err
	}
	base := relay.DeviceEndpoint(c.Relay.Endpoint)
	if base == "" || c.Relay.DeviceToken == "" || c.Relay.NodeID == "" {
		return client{}, errUnbound
	}
	if browser == "" {
		return client{}, errors.New("请登录设备所属账号")
	}
	return client{c.Relay.NodeID, base, c.Relay.DeviceToken, browser}, nil
}

type relayFailure struct {
	status  int
	message string
}

func (f *relayFailure) Error() string { return f.message }

var relayHTTP = &http.Client{Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func (c client) send(ctx context.Context, in command, out any) error {
	in.Browser = c.browser
	data, err := json.Marshal(in)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", c.base, bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("Content-Type", "application/json")
	resp, err := relayHTTP.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	dec := json.NewDecoder(resp.Body)
	if resp.StatusCode != 200 {
		var failure struct{ Error string }
		if dec.Decode(&failure) == nil && failure.Error != "" {
			return &relayFailure{resp.StatusCode, failure.Error}
		}
		if resp.StatusCode == 404 {
			return errUnsupported
		}
		if in.Op == "list" && resp.StatusCode >= http.StatusInternalServerError {
			return &relayFailure{resp.StatusCode, "Relay " + resp.Status}
		}
		return fmt.Errorf("Relay %s", resp.Status)
	}
	return dec.Decode(out)
}

func (s *Service) List(ctx context.Context, browser string) ([]Target, error) {
	c, err := s.client(browser)
	if err != nil {
		return nil, err
	}
	return s.list(ctx, c)
}

func (s *Service) list(ctx context.Context, c client) ([]Target, error) {
	var targets []Target
	if err := c.send(ctx, command{Op: "list"}, &targets); err != nil {
		return nil, err
	}
	names := make([]Target, len(targets))
	for i, target := range targets {
		names[i] = Target{Name: target.Name, Online: target.Online}
	}
	s.mu.Lock()
	s.lastList.node, s.lastList.base, s.lastList.names = c.node, c.base, names
	s.mu.Unlock()
	return targets, nil
}

// An ordinary message can include @Override or a package name even without Relay.
func (s *Service) ResolveMentions(ctx context.Context, browser, text string) ([]Target, error) {
	if browser == "" || !HasMention(text) {
		return nil, nil
	}
	c, err := s.client(browser)
	if errors.Is(err, errUnbound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	targets, err := s.list(ctx, c)
	if err == nil {
		return Mentions(text, targets)
	}
	if errors.Is(err, errUnsupported) {
		return nil, nil
	}
	var failure *relayFailure
	var network *url.Error
	unavailable := errors.As(err, &network) || (errors.As(err, &failure) && failure.status >= http.StatusInternalServerError)
	if ctx.Err() != nil || !unavailable {
		return nil, err
	}
	return nil, s.checkOfflineMention(ctx, c, text, err)
}

func (s *Service) settings(node string) (Settings, string, error) {
	var cfg Settings
	var secret string
	var data []byte
	err := s.db.QueryRow("SELECT config,secret FROM settings WHERE node=?", node).Scan(&data, &secret)
	if errors.Is(err, sql.ErrNoRows) {
		return cfg, "", nil
	}
	if err == nil {
		err = json.Unmarshal(data, &cfg)
	}
	return cfg, secret, err
}

func (s *Service) Settings(ctx context.Context, browser string) (Settings, error) {
	c, err := s.client(browser)
	if err != nil {
		return Settings{}, err
	}
	if err = c.send(ctx, command{Op: "verify"}, &struct{}{}); err != nil {
		return Settings{}, err
	}
	cfg, _, err := s.settings(c.node)
	return cfg, err
}

func (s *Service) Configure(ctx context.Context, browser, project string, cfg Settings) error {
	c, err := s.client(browser)
	if err != nil {
		return err
	}
	cmd := command{Op: "configure"}
	if cfg.Enabled {
		if cfg.Root == "" || cfg.Agent == "" || project == "" {
			return errors.New("请选择协作项目和 Agent")
		}
		cmd.Key = rand.Text() + rand.Text()
		cmd.Project = project
		cmd.Root = cfg.Root
		if s.Route != nil {
			cmd.Route = s.Route()
			if cmd.Route == "" {
				return errors.New("请先开启项目远程访问")
			}
		}
	}
	data, err := json.Marshal(cfg)
	if err != nil {
		return err
	}
	s.configMu.Lock()
	defer s.configMu.Unlock()
	if err = c.send(ctx, cmd, &struct{}{}); err != nil {
		return err
	}
	_, err = s.db.Exec("INSERT OR REPLACE INTO settings(node,config,secret) VALUES(?,?,?)", c.node, data, cmd.Key)
	return err
}

// Retain only the request identity so a late retry cannot recreate deleted work.
func (s *Service) Forget(ctx context.Context, root, key string) error {
	s.watchMu.Lock()
	defer s.watchMu.Unlock()
	rows, err := s.db.QueryContext(ctx, "SELECT pending FROM links WHERE root=? AND chat=? AND pending<>''", root, key)
	if err != nil {
		return err
	}
	defer rows.Close()
	var pending []string
	for rows.Next() {
		var id string
		if err = rows.Scan(&id); err != nil {
			return err
		}
		pending = append(pending, id)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, q := range []string{
		"DELETE FROM links WHERE root=? AND chat=?",
		"DELETE FROM device_activity WHERE id IN (SELECT id FROM outgoing WHERE root=? AND chat=?)",
		"DELETE FROM outgoing WHERE root=? AND chat=?",
		`UPDATE replies SET chat='',result='{"status":"deleted"}' WHERE root=? AND chat=?`,
	} {
		if _, err := tx.ExecContext(ctx, q, root, key); err != nil {
			return err
		}
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	for _, id := range pending {
		if cancel := s.watchers[id]; cancel != nil {
			cancel()
		}
	}
	return nil
}
