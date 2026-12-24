package device

import (
	"context"
	"crypto/subtle"
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"

	"mindfs/server/internal/session"
)

type Request struct {
	Op      string `json:"op"`
	ID      string `json:"request_id"`
	Chat    Chat   `json:"chat"`
	Message string `json:"message,omitempty"`
}

type Envelope struct {
	Source, Name, Root string
	Payload            Request
}

type Result struct {
	Status  string `json:"status"`
	ID      string `json:"request_id,omitempty"`
	Reply   string `json:"reply,omitempty"`
	Next    string `json:"next,omitempty"`
	Seconds int    `json:"elapsed_sec,omitempty"`
}

type Job struct {
	Settings
	Key, ID, Message string
	Ready            func() error
}

type execution struct {
	done    chan struct{}
	started time.Time
	cancel  context.CancelFunc
}

func (s *Service) Receive(w http.ResponseWriter, r *http.Request) {
	c, err := s.client("local")
	if err != nil {
		http.Error(w, "unbound", 403)
		return
	}
	cfg, key, err := s.settings(c.node)
	if err != nil || !cfg.Enabled || key == "" || subtle.ConstantTimeCompare([]byte(r.Header.Get("X-MindFS-Dispatch-Key")), []byte(key)) != 1 {
		http.Error(w, "forbidden", 403)
		return
	}
	var env Envelope
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20)).Decode(&env) != nil || env.Source == "" || env.Root != cfg.Root || env.Payload.ID == "" || env.Payload.Chat.Root == "" || env.Payload.Chat.Key == "" {
		http.Error(w, "invalid request", 400)
		return
	}
	result, err := s.receive(r.Context(), c.node, cfg, env)
	if err != nil {
		result = Result{Status: "failed", Reply: err.Error()}
	}
	result.ID = env.Payload.ID
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}

func (s *Service) receive(ctx context.Context, node string, cfg Settings, env Envelope) (Result, error) {
	p := env.Payload
	mgr, err := s.Manager(cfg.Root)
	if err != nil {
		return Result{}, err
	}
	source, _ := json.Marshal([]string{env.Source, p.Chat.Root, p.Chat.Key})
	args := []any{node, cfg.Root, string(source), p.ID}
	liveID := node + "/" + cfg.Root + "/" + string(source) + "/" + p.ID
	s.mu.Lock()
	var key string
	var data []byte
	const where = " WHERE node=? AND root=? AND source=? AND id=?"
	err = s.db.QueryRow("SELECT chat,result FROM replies"+where, args...).Scan(&key, &data)
	active := s.live[liveID]
	if errors.Is(err, sql.ErrNoRows) {
		// An explicit stop may overtake the start on a second Relay stream.
		if p.Op == "cancel" {
			_, err = s.db.Exec(`INSERT INTO replies VALUES(?,?,?,?,'','{"status":"cancelled"}')`, args...)
			s.mu.Unlock()
			return Result{Status: "cancelled"}, err
		}
		if p.Op != "start" || strings.TrimSpace(p.Message) == "" {
			s.mu.Unlock()
			return Result{}, errors.New("未找到原请求，不会重新执行")
		}
		key, err = s.destination(ctx, mgr, cfg, args[:3], env.Name, p.Message)
		if err == nil {
			_, err = s.db.Exec("INSERT INTO replies VALUES(?,?,?,?,?,'')", append(args, key)...)
		}
		if err == nil {
			runCtx, cancel := context.WithCancel(s.ctx)
			active = &execution{make(chan struct{}), time.Now(), cancel}
			s.live[liveID] = active
			job := Job{cfg, key, p.ID, p.Message, runCtx.Err}
			go func() {
				defer cancel()
				result := s.Run(runCtx, job)
				encoded, _ := json.Marshal(result)
				s.mu.Lock()
				defer s.mu.Unlock()
				if _, e := s.db.Exec("UPDATE replies SET result=?"+where+" AND chat<>''", append([]any{encoded}, args...)...); e != nil {
					log.Printf("[devices] 保存回答失败 %v", e)
				}
				delete(s.live, liveID)
				close(active.done)
			}()
		}
	}
	s.mu.Unlock()
	if err != nil {
		return Result{}, err
	}
	if key != "" {
		if _, err = mgr.GetMeta(key); err != nil {
			return Result{}, err
		}
	}
	if active == nil {
		if len(data) == 0 {
			return Result{Status: "interrupted", Next: "远端执行已中断，结果待确认，请查看远端会话。"}, nil
		}
		var result Result
		err = json.Unmarshal(data, &result)
		return result, err
	}
	if p.Op == "cancel" {
		if err := s.Cancel(ctx, cfg.Root, key, p.ID); err != nil {
			return Result{}, err
		}
		active.cancel()
	}
	// A short wait avoids holding the Relay header open for the whole agent turn.
	delay := 4 * time.Second
	if p.Op == "start" {
		delay = 100 * time.Millisecond
	}
	if mgr.HasPendingAskUserQuestions(ctx, key) && p.Op != "cancel" {
		return Result{Status: "waiting_for_user", Next: "请到目标服务器的「设备协作」中处理，完成后说“继续”。"}, nil
	}
	select {
	case <-ctx.Done():
		return Result{}, ctx.Err()
	case <-active.done:
		env.Payload.Op = "get"
		return s.receive(ctx, node, cfg, env)
	case <-time.After(delay):
		return Result{Status: "running", Seconds: int(time.Since(active.started).Seconds())}, nil
	}
}

func (s *Service) destination(ctx context.Context, mgr *session.Manager, cfg Settings, source []any, name, message string) (string, error) {
	var key string
	err := s.db.QueryRow("SELECT chat FROM replies WHERE node=? AND root=? AND source=? AND chat<>'' ORDER BY rowid DESC LIMIT 1", source...).Scan(&key)
	if err == nil {
		sess, e := mgr.GetMeta(key)
		if e == nil && sess.Source == session.SourceDevice {
			return key, nil
		}
		if e != nil && !errors.Is(e, session.ErrSessionNotFound) {
			return "", e
		}
	} else if !errors.Is(err, sql.ErrNoRows) {
		return "", err
	}
	title := []rune(strings.Join(strings.Fields(message), " "))
	if len(title) > 36 {
		title = title[:36]
	}
	sess, err := mgr.Create(ctx, session.CreateInput{Type: session.TypeChat, Source: session.SourceDevice, Agent: cfg.Agent, Model: cfg.Model, Name: name + " · " + string(title)})
	if err != nil {
		return "", err
	}
	return sess.Key, nil
}
