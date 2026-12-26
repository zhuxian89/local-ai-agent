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
	"sync/atomic"
)

type Turn struct {
	svc       *Service
	client    client
	chat      Chat
	URL, Hint string
	detach    func()
	mu        sync.Mutex
	active    map[string]Target
	seq       atomic.Int64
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
		if linked, err := s.HasLinks(ctx, chat); err != nil || !linked {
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
	t := &Turn{svc: s, client: c, chat: chat, active: make(map[string]Target)}
	for _, target := range selected {
		_, err = s.db.ExecContext(ctx, `INSERT INTO links(node,root,chat,target,dest,name,project) VALUES(?,?,?,?,?,?,?)
 ON CONFLICT(node,root,chat,target) DO UPDATE SET name=excluded.name,dest=excluded.dest`,
			c.node, chat.Root, chat.Key, target.ID, target.Root, target.Name, target.Project)
		if err != nil {
			return nil, err
		}
	}
	links, err := t.links()
	if err != nil || len(links) == 0 {
		return nil, err
	}
	// A linked chat is still usable locally during an outage. Never expose
	// device metadata to a browser whose session could not be verified.
	if len(selected) == 0 && browser != "local" {
		if err = c.send(ctx, command{Op: "verify"}, &struct{}{}); err != nil {
			return nil, nil
		}
	}
	if err := s.resume(ctx, c, chat, links); err != nil {
		return nil, err
	}
	type hint struct {
		Target    string `json:"target"`
		Device    string `json:"device"`
		Pending   string `json:"pending_request_id,omitempty"`
		Last      string `json:"last_request_id,omitempty"`
		Mentioned bool   `json:"mentioned,omitempty"`
	}
	var items []hint
	for _, v := range links {
		h := hint{Target: v.ID, Device: v.Name, Pending: v.Pending, Last: v.Last}
		for _, m := range selected {
			if m.ID == v.ID {
				h.Mentioned = true
			}
		}
		items = append(items, h)
	}
	data, _ := json.Marshal(items)
	t.Hint = "[设备协作] " + string(data) + "\n用户本轮点名的设备标为 mentioned，请用 mindfs_devices 的 ask_device 向它发送本次任务。未点名时仅在需要时联系已关联设备。任务由后台跟进；远端完成后会自动唤醒你继续分析并回复，无需让用户手动催促。提交后请简要告知用户，继续处理本地工作或结束本轮。不要轮询、重复派发或要求用户说继续。有 pending_request_id 表示该设备正在执行原任务。用户追问已有结果时，可只传 request_id 读取 last_request_id 对应的回信。不要发送聊天历史。\n"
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
	rows, err := t.svc.db.Query(`SELECT target,dest,name,project,pending,status,
 COALESCE((SELECT id FROM outgoing o WHERE o.node=l.node AND o.root=l.root AND o.chat=l.chat
 AND o.target=l.target AND o.id<>l.pending ORDER BY o.rowid DESC LIMIT 1),'')
 FROM links l WHERE node=? AND root=? AND chat=?`, t.client.node, t.chat.Root, t.chat.Key)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Target
	for rows.Next() {
		var d Target
		if err = rows.Scan(&d.ID, &d.Root, &d.Name, &d.Project, &d.Pending, &d.Status, &d.Last); err != nil {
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
		targets, err := t.svc.Preview(ctx, t.client.browser, t.chat)
		if err != nil {
			return nil, err
		}
		out := []map[string]any{}
		for _, v := range links {
			for _, d := range targets {
				if d.ID == v.ID {
					out = append(out, map[string]any{"target": v.ID, "device": d.Name, "project": d.Project, "problem": d.Problem, "online": d.Online, "pending_request_id": v.Pending, "status": v.Status, "last_request_id": v.Last})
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
				return receipt(in.ID, v.Status), nil
			}
			var raw []byte
			err = t.svc.db.QueryRowContext(ctx, `SELECT a.data FROM outgoing o LEFT JOIN device_activity a ON a.id=o.id
 WHERE o.id=? AND node=? AND root=? AND chat=? AND target=?`, in.ID, t.client.node, t.chat.Root, t.chat.Key, v.ID).Scan(&raw)
			if err == nil {
				if len(raw) == 0 {
					return t.client.dispatch(ctx, &v, Request{Op: "get", ID: in.ID, Chat: t.chat})
				}
				var result Result
				err = json.Unmarshal(raw, &result)
				return result, err
			}
			if !errors.Is(err, sql.ErrNoRows) {
				return nil, err
			}
		}
		if in.ID == "" && in.Target == v.ID && strings.TrimSpace(in.Message) != "" {
			if v.Pending != "" {
				return Result{ID: v.Pending, Status: v.Status, Next: "此设备仍在处理原任务，本次新任务未发送。原回信将自动显示。"}, nil
			}
			return t.ask(ctx, v, in.Message)
		}
	}
	return nil, errors.New("目标未关联或请求不存在，请检查 list_devices")
}

func (t *Turn) SetSourceSeq(seq int) { t.seq.Store(int64(seq)) }

func receipt(id, status string) Result {
	return Result{ID: id, Status: status, Next: "后台自动跟进；远端完成后会自动唤醒本会话继续分析。不要轮询或重新派发，可继续本机工作或结束本轮。"}
}

func (t *Turn) ask(ctx context.Context, v Target, message string) (Result, error) {
	origin, err := t.svc.origin(ctx, t.chat.Root)
	if err != nil {
		return Result{}, err
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.stopped {
		return Result{}, context.Canceled
	}
	a := newActivity(v, rand.Text(), message, int(t.seq.Load()))
	t.svc.watchMu.Lock()
	defer t.svc.watchMu.Unlock()
	if err := t.reserve(ctx, v, a); err != nil {
		return Result{}, err
	}
	t.active[a.ID] = v
	t.svc.watch(t.client, t.chat, v, a, &Request{Op: "start", Chat: t.chat, ID: a.ID, Origin: origin, Message: a.Task})
	return receipt(a.ID, a.Status), nil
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
			err := s.control(ctx, c, chat, v, Request{Op: "cancel", ID: id, Chat: chat})
			if err != nil {
				failures = append(failures, fmt.Errorf("%s: %w", v.Name, err))
			}
		}
		return errors.Join(failures...)
	}, nil
}

func (t *Turn) reserve(ctx context.Context, v Target, a Activity) error {
	id := a.ID
	tx, err := t.svc.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, `UPDATE links SET pending=?,status='submitted' WHERE node=? AND root=? AND chat=? AND target=? AND dest=? AND pending=''`, id, t.client.node, t.chat.Root, t.chat.Key, v.ID, v.Root)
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
	data, err := json.Marshal(a)
	if err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "INSERT INTO device_activity(id,data) VALUES(?,?)", a.ID, data); err != nil {
		return err
	}
	return tx.Commit()
}
