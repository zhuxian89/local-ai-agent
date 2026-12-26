package device

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"time"
)

// Activities are separate from the local agent transcript. Their source sequence
// anchors the question even while later turns are streaming.
type Activity struct {
	Result
	Target   string `json:"target"`
	Name     string `json:"name"`
	Task     string `json:"task"`
	Seq      int    `json:"seq"`
	Started  int64  `json:"started"`
	Updated  int64  `json:"updated"`
	Finished int64  `json:"finished,omitempty"`
	Version  int64  `json:"version"`
}

func newActivity(v Target, id, task string, seq int) Activity {
	now := time.Now().UnixMilli()
	return Activity{Result: Result{ID: id, Status: "submitted"}, Target: v.ID, Name: v.Name, Task: task, Seq: seq, Started: now, Updated: now, Version: 1}
}

func (s *Service) HasLinks(ctx context.Context, chat Chat) (bool, error) {
	var linked bool
	err := s.db.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM links WHERE root=? AND chat=?)", chat.Root, chat.Key).Scan(&linked)
	return linked, err
}

func (s *Service) PendingTargets(ctx context.Context, chat Chat) ([]string, error) {
	rows, err := s.db.QueryContext(ctx, "SELECT name FROM links WHERE root=? AND chat=? AND pending<>'' ORDER BY rowid", chat.Root, chat.Key)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var names []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		if name != "" {
			names = append(names, name)
		}
	}
	return names, rows.Err()
}

func (s *Service) Activities(ctx context.Context, browser string, chat Chat, id string) ([]Activity, error) {
	out := []Activity{}
	if linked, err := s.HasLinks(ctx, chat); err != nil || !linked || browser == "" {
		return out, err
	}
	c, err := s.client(browser)
	if err != nil {
		return nil, err
	}
	if browser != "local" {
		if err = c.send(ctx, command{Op: "verify"}, &struct{}{}); err != nil {
			return nil, err
		}
	}
	if id == "" {
		t := Turn{svc: s, client: c, chat: chat}
		links, err := t.links()
		if err != nil {
			return nil, err
		}
		if err = s.resume(ctx, c, chat, links); err != nil {
			return nil, err
		}
	}
	rows, err := s.db.QueryContext(ctx, `SELECT a.data FROM outgoing o JOIN device_activity a ON a.id=o.id
        WHERE node=? AND root=? AND chat=? AND (?='' OR o.id=?) ORDER BY o.rowid`, c.node, chat.Root, chat.Key, id, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var raw []byte
		var a Activity
		if err = rows.Scan(&raw); err != nil {
			return nil, err
		}
		if err = json.Unmarshal(raw, &a); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// Old installations only recorded the pending ID. Never reconstruct a start
// command from storage, including after a lost receipt or a process restart.
func (s *Service) resume(ctx context.Context, c client, chat Chat, links []Target) error {
	s.watchMu.Lock()
	defer s.watchMu.Unlock()
	for _, v := range links {
		if v.Pending == "" || s.watchers[v.Pending] != nil {
			continue
		}
		a, err := s.pendingActivity(ctx, c, chat, v)
		if errors.Is(err, sql.ErrNoRows) {
			continue
		}
		if err != nil {
			return err
		}
		if a.Status == "needs_project" {
			continue
		}
		s.watch(c, chat, v, a, nil)
	}
	return nil
}

func (s *Service) pendingActivity(ctx context.Context, c client, chat Chat, v Target) (Activity, error) {
	var raw []byte
	err := s.db.QueryRowContext(ctx, `SELECT a.data FROM links l LEFT JOIN device_activity a ON a.id=l.pending
        WHERE node=? AND root=? AND chat=? AND target=? AND pending=?`, c.node, chat.Root, chat.Key, v.ID, v.Pending).Scan(&raw)
	if err != nil {
		return Activity{}, err
	}
	if len(raw) == 0 {
		return newActivity(v, v.Pending, "", 0), nil
	}
	var a Activity
	err = json.Unmarshal(raw, &a)
	return a, err
}

func (s *Service) notify(chat Chat, id string) {
	if s.Notify != nil {
		s.Notify(chat, id)
	}
}

// Caller holds watchMu across reservation and registration so reopening a view
// cannot issue a get before the first start has reached the other device.
func (s *Service) watch(c client, chat Chat, v Target, a Activity, startRequest *Request) {
	ctx, cancel := context.WithCancel(s.ctx)
	s.watchers[a.ID] = cancel
	go func() {
		refresh := false
		defer func() {
			cancel()
			s.watchMu.Lock()
			delete(s.watchers, a.ID)
			s.watchMu.Unlock()
			// A second browser may already have signed in while this one expired.
			// Refresh after detaching so its verified snapshot can resume the get.
			if refresh {
				s.notify(chat, "")
			} else if a.Status == "needs_project" {
				s.notify(chat, a.ID)
			}
		}()
		p := Request{Op: "get", ID: a.ID, Chat: chat}
		if startRequest != nil {
			p = *startRequest
			s.notify(chat, a.ID)
		}
		var backoff time.Duration
		for ctx.Err() == nil {
			start := time.Now()
			r, err := c.dispatch(ctx, &v, p)
			if ctx.Err() != nil {
				return
			}
			var failure *relayFailure
			if err != nil {
				r = Result{ID: a.ID, Status: "unknown", Reply: err.Error()}
				if errors.As(err, &failure) && failure.terminal(p.Op) {
					r.Status = "failed"
				}
				backoff = min(30*time.Second, backoff*2+time.Second)
			} else {
				backoff = 0
			}
			denied := failure != nil && failure.status == http.StatusForbidden
			// Local reads do not verify a browser session. A full refresh would
			// immediately restart the query with the rejected node credentials.
			refresh = denied && p.Op == "get" && c.browser != "local"
			wasUnfinished := a.Finished == 0
			if a.apply(r, time.Now()) {
				s.watchMu.Lock()
				ok, e := s.saveActivity(ctx, c, chat, a)
				s.watchMu.Unlock()
				if e != nil && ctx.Err() == nil {
					log.Printf("[devices] 保存协作状态失败 %v", e)
				}
				if !ok {
					return
				}
				if !refresh && a.Status != "needs_project" {
					s.notify(chat, a.ID)
				}
				if wasUnfinished && a.Finished != 0 && a.Status != "cancelled" && s.OnFinish != nil {
					s.OnFinish(chat, c.browser, a)
				}
			}
			if a.Finished != 0 || denied || a.Status == "needs_project" {
				return
			}
			// Older peers return waiting_for_user immediately. Bound the rate even
			// for that response, without counting polling as progress.
			delay := max(backoff, time.Second-time.Since(start))
			p = Request{Op: "get", ID: a.ID, Chat: chat}
			select {
			case <-ctx.Done():
				return
			case <-time.After(delay):
			}
		}
	}()
}

func (a *Activity) apply(r Result, now time.Time) bool {
	if r.Project == "" {
		r.Project = a.Project
	}
	if r.Match == "" || (a.Match != "" && r.Match == "linked") {
		r.Match = a.Match
	}
	changed := r.Status != a.Status
	step := r.Progress != nil && (a.Progress == nil || r.Progress.Version != a.Progress.Version)
	if !changed && !step && r.Reply == a.Reply && r.Project == a.Project && questionID(r) == questionID(a.Result) {
		return false
	}
	if step {
		a.Updated = max(a.Started, now.UnixMilli()-r.Progress.IdleMS)
	}
	switch {
	case r.Status == "unknown":
		r.Progress = a.Progress
	case r.Status == "running" && (step || a.Status == "unknown"):
		// The peer reported how long the tool has actually been quiet.
	case changed || questionID(r) != questionID(a.Result):
		a.Updated = now.UnixMilli()
	}
	switch r.Status {
	case "submitted", "running", "waiting_for_user", "needs_project", "unknown":
	default:
		a.Finished = now.UnixMilli()
	}
	a.Result = r
	a.Version++
	return true
}

func questionID(r Result) string {
	if r.Question != nil {
		return r.Question.CallID
	}
	return ""
}

func (s *Service) saveActivity(ctx context.Context, c client, chat Chat, a Activity) (bool, error) {
	raw, err := json.Marshal(a)
	if err != nil {
		return false, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	next := a.ID
	if a.Finished != 0 {
		next = ""
	}
	result, err := tx.ExecContext(ctx, `UPDATE links SET pending=?,status=?,project=COALESCE(NULLIF(?,''),project)
        WHERE node=? AND root=? AND chat=? AND target=? AND pending=?`, next, a.Status, a.Project, c.node, chat.Root, chat.Key, a.Target, a.ID)
	if err != nil {
		return false, err
	}
	n, err := result.RowsAffected()
	if err != nil || n == 0 {
		return false, err
	}
	if _, err = tx.ExecContext(ctx, "INSERT OR REPLACE INTO device_activity(id,data) VALUES(?,?)", a.ID, raw); err != nil {
		return false, err
	}
	if err = tx.Commit(); err != nil {
		return false, err
	}
	return true, nil
}
