package device

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
)

type Turn struct {
	svc       *Service
	client    client
	chat      Chat
	URL, Hint string
	detach    func()
	mu        sync.Mutex
	active    map[string]Target
	waiting   map[string]bool
	waits     map[string]int
	stopped   bool
}

func (s *Service) Begin(ctx context.Context, browser string, chat Chat, content string) (*Turn, error) {
	if browser == "" {
		return nil, nil
	}
	selected, err := s.ResolveMentions(ctx, browser, content)
	if err != nil {
		return nil, err
	}
	if len(selected) == 0 {
		var linked bool
		if err = s.db.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM links WHERE root=? AND chat=?)", chat.Root, chat.Key).Scan(&linked); err != nil || !linked {
			return nil, err
		}
	}
	c, err := s.client(browser)
	if errors.Is(err, errUnbound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	t := &Turn{svc: s, client: c, chat: chat, active: make(map[string]Target), waiting: make(map[string]bool), waits: make(map[string]int)}
	for _, target := range selected {
		_, err = s.db.ExecContext(ctx, `INSERT INTO links(node,root,chat,target,dest,name,project) VALUES(?,?,?,?,?,?,?)
 ON CONFLICT(node,root,chat,target) DO UPDATE SET name=excluded.name,project=excluded.project,dest=excluded.dest,
 pending=CASE WHEN dest=excluded.dest THEN pending ELSE '' END,status=CASE WHEN dest=excluded.dest THEN status ELSE '' END`,
			c.node, chat.Root, chat.Key, target.ID, target.Root, target.Name, target.Project)
		if err != nil {
			return nil, err
		}
	}
	links, err := t.links()
	if err != nil || len(links) == 0 {
		return nil, err
	}
	if len(selected) == 0 {
		if err = c.send(ctx, command{Op: "verify"}, &struct{}{}); err != nil {
			return nil, err
		}
	}
	type hint struct {
		Target    string `json:"target"`
		Device    string `json:"device"`
		Pending   string `json:"pending_request_id,omitempty"`
		Mentioned bool   `json:"mentioned,omitempty"`
	}
	var items []hint
	for _, v := range links {
		h := hint{Target: v.ID, Device: v.Name, Pending: v.Pending}
		for _, m := range selected {
			if m.ID == v.ID {
				h.Mentioned = true
			}
		}
		items = append(items, h)
	}
	data, _ := json.Marshal(items)
	t.Hint = "[设备协作] " + string(data) + "\n用户本轮点名的设备标为 mentioned，请用 mindfs_devices 的 ask_device 向它发送本次任务。未点名时仅在需要时联系已关联设备。若有 pending_request_id，继续时只传 request_id 取回原结果，按 next 处理。不要发送聊天历史。\n"
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.turns[chat] != nil {
		return nil, errors.New("本会话仍有协作请求")
	}
	t.URL, t.detach, err = s.bridge.Attach(c.node+"/"+chat.Root+"/"+chat.Key, t.call)
	if err != nil {
		return nil, err
	}
	s.turns[chat] = t
	return t, nil
}

func (t *Turn) Close() {
	t.svc.mu.Lock()
	defer t.svc.mu.Unlock()
	t.mu.Lock()
	t.stopped = true
	t.mu.Unlock()
	t.detach()
	delete(t.svc.turns, t.chat)
}

func (t *Turn) links() ([]Target, error) {
	rows, err := t.svc.db.Query("SELECT target,dest,name,project,pending,status FROM links WHERE node=? AND root=? AND chat=?", t.client.node, t.chat.Root, t.chat.Key)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Target
	for rows.Next() {
		var d Target
		if err = rows.Scan(&d.ID, &d.Root, &d.Name, &d.Project, &d.Pending, &d.Status); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

func (t *Turn) call(ctx context.Context, tool string, input json.RawMessage) (any, error) {
	t.mu.Lock()
	stopped := t.stopped
	t.mu.Unlock()
	if stopped {
		return nil, context.Canceled
	}
	links, err := t.links()
	if err != nil {
		return nil, err
	}
	if tool == "list_devices" {
		targets, err := t.svc.List(ctx, t.client.browser)
		if err != nil {
			return nil, err
		}
		out := []map[string]any{}
		for _, v := range links {
			for _, d := range targets {
				if d.ID == v.ID && d.Root == v.Root {
					out = append(out, map[string]any{"target": v.ID, "device": d.Name, "project": d.Project, "online": d.Online, "pending_request_id": v.Pending, "status": v.Status})
				}
			}
		}
		return out, nil
	}
	var in struct {
		Target, Message string
		ID              string `json:"request_id"`
	}
	if tool != "ask_device" || json.Unmarshal(input, &in) != nil {
		return nil, errors.New("设备工具参数无效")
	}
	for _, v := range links {
		if in.ID != "" && in.Target == "" && in.Message == "" {
			if v.Pending == in.ID {
				return t.ask(ctx, v, in.ID, "")
			}
			var ok int
			err = t.svc.db.QueryRowContext(ctx, "SELECT 1 FROM outgoing WHERE id=? AND node=? AND root=? AND chat=? AND target=? AND dest=?", in.ID, t.client.node, t.chat.Root, t.chat.Key, v.ID, v.Root).Scan(&ok)
			if err == nil {
				return t.dispatch(ctx, v, "get", in.ID, "")
			}
			if !errors.Is(err, sql.ErrNoRows) {
				return nil, err
			}
		}
		if in.ID == "" && in.Target == v.ID && strings.TrimSpace(in.Message) != "" {
			if v.Pending != "" {
				return Result{Status: "pending", ID: v.Pending, Next: "请先仅传 request_id 取回原结果"}, nil
			}
			return t.ask(ctx, v, rand.Text(), in.Message)
		}
	}
	return nil, errors.New("目标未关联或请求不存在，请检查 list_devices")
}

func (t *Turn) dispatch(ctx context.Context, v Target, op, id, message string) (Result, error) {
	var res Result
	err := t.client.send(ctx, command{Op: "dispatch", Target: v.ID, Root: v.Root, Payload: &Request{op, id, t.chat, message}}, &res)
	if err != nil {
		return res, err
	}
	if res.ID != id || res.Status == "" {
		return res, errors.New("无效的远端回执")
	}
	return res, nil
}

func (t *Turn) ask(ctx context.Context, v Target, id, message string) (Result, error) {
	t.mu.Lock()
	if t.stopped {
		t.mu.Unlock()
		return Result{}, context.Canceled
	}
	if t.waiting[id] {
		t.mu.Unlock()
		return Result{}, errors.New("已在等待此请求")
	}
	op := "get"
	if message != "" {
		if err := t.reserve(ctx, v, id); err != nil {
			t.mu.Unlock()
			return Result{}, err
		}
		op = "start"
	} else {
		if t.waits[id] >= 2 {
			t.mu.Unlock()
			return Result{ID: id, Status: "running", Next: "暂停等待，告知用户稍后说“继续”查看结果。"}, nil
		}
		t.waits[id]++
	}
	t.active[id] = v
	t.waiting[id] = true
	t.mu.Unlock()
	defer func() { t.mu.Lock(); delete(t.waiting, id); t.mu.Unlock() }()
	until := time.Now().Add(32 * time.Second)
	for {
		res, err := t.dispatch(ctx, v, op, id, message)
		if err != nil {
			var rejected *relayFailure
			if errors.As(err, &rejected) && (rejected.status == 413 || (op == "start" && (rejected.status < 500 || rejected.status == 503))) {
				_, e := t.save(v, id, "failed", true)
				return Result{}, errors.Join(err, e)
			}
			return Result{Status: "unknown", ID: id, Next: fmt.Sprintf("结果待确认，仅按原 ID 查询。%v", err)}, nil
		}
		if res.Status != "running" || time.Now().After(until) {
			if res.Status == "running" {
				res.Next = "只传 request_id 继续等待，不重发任务"
				t.mu.Lock()
				if t.waits[id] >= 2 {
					res.Next = "暂停等待，告知用户稍后说“继续”查看结果。"
				}
				t.mu.Unlock()
			}
			_, err = t.save(v, id, res.Status, res.Status != "running" && res.Status != "waiting_for_user" && res.Status != "unknown")
			return res, err
		}
		op = "get"
		message = ""
	}
}

func (t *Turn) save(v Target, id, status string, done bool) (sql.Result, error) {
	next := id
	if done {
		t.mu.Lock()
		delete(t.active, id)
		t.mu.Unlock()
		next = ""
	}
	return t.svc.db.Exec("UPDATE links SET status=?,pending=? WHERE node=? AND root=? AND chat=? AND target=? AND pending=?", status, next, t.client.node, t.chat.Root, t.chat.Key, v.ID, id)
}

// PrepareStop binds cancellation to the turn that was active at the click.
// Interrupt the local turn before waiting for any remote acknowledgements.
func (s *Service) PrepareStop(ctx context.Context, browser string, chat Chat) (func() error, error) {
	s.mu.Lock()
	t := s.turns[chat]
	s.mu.Unlock()
	if t == nil {
		return nil, nil
	}
	c, err := s.client(browser)
	if err != nil {
		return nil, err
	}
	if c.node != t.client.node {
		return nil, errors.New("来源设备已变更")
	}
	if browser != "local" {
		if err = c.send(ctx, command{Op: "verify"}, &struct{}{}); err != nil {
			return nil, err
		}
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.stopped {
		return nil, errors.New("原轮次已结束或正在停止")
	}
	t.stopped = true
	work := t.active
	t.active = map[string]Target{}
	return func() error {
		var failures []error
		for id, v := range work {
			var res Result
			err := c.send(ctx, command{Op: "dispatch", Target: v.ID, Root: v.Root, Payload: &Request{Op: "cancel", ID: id, Chat: t.chat}}, &res)
			if err == nil {
				if res.ID != id || (res.Status != "cancelled" && res.Status != "completed") {
					err = errors.New("目标停止结果待确认")
				} else {
					_, err = t.save(v, id, res.Status, true)
				}
			}
			if err != nil {
				failures = append(failures, fmt.Errorf("%s: %w", v.Name, err))
			}
		}
		return errors.Join(failures...)
	}, nil
}

func (t *Turn) reserve(ctx context.Context, v Target, id string) error {
	tx, err := t.svc.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, `UPDATE links SET pending=?,status='running' WHERE node=? AND root=? AND chat=? AND target=? AND dest=? AND pending=''`, id, t.client.node, t.chat.Root, t.chat.Key, v.ID, v.Root)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return errors.New("已有请求或项目已变，请先查看设备状态")
	}
	if _, err = tx.ExecContext(ctx, "INSERT INTO outgoing VALUES(?,?,?,?,?,?)", id, t.client.node, t.chat.Root, t.chat.Key, v.ID, v.Root); err != nil {
		return err
	}
	return tx.Commit()
}
