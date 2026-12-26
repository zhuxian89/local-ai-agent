package device

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"slices"
	"time"
)

func (f *relayFailure) terminal(op string) bool {
	switch f.status {
	case http.StatusRequestEntityTooLarge, http.StatusNotFound:
		return true
	case http.StatusServiceUnavailable:
		// The Relay could not open a stream. A previous start may still be running.
		return op == "start"
	}
	return op == "start" && f.status < 500
}

func (c client) dispatch(ctx context.Context, v *Target, p Request) (Result, error) {
	var res Result
	send := func() error {
		return c.send(ctx, command{Op: "dispatch", Target: v.ID, Root: v.Root, Payload: &p}, &res)
	}
	err := send()
	var failure *relayFailure
	// Relay rejects a stale entry root before forwarding any bytes. Re-resolve
	// only this device and keep the exact same request identity.
	if errors.As(err, &failure) && failure.status == http.StatusConflict {
		var targets []Target
		if e := c.send(ctx, command{Op: "list"}, &targets); e != nil {
			return res, e
		}
		for _, target := range targets {
			if target.ID == v.ID && target.Root != v.Root {
				v.Root = target.Root
				err = send()
				break
			}
		}
	}
	if err != nil {
		return res, err
	}
	if res.ID != p.ID || res.Status == "" {
		return res, errors.New("无效的远端回执")
	}
	return res, nil
}

func (s *Service) Control(ctx context.Context, browser string, chat Chat, p Request) error {
	if (p.Op != "cancel" && p.Op != "answer" && p.Op != "select") || p.ID == "" {
		return errors.New("无效的协作操作")
	}
	c, err := s.client(browser)
	if err != nil {
		return err
	}
	t := Turn{svc: s, client: c, chat: chat}
	links, err := t.links()
	if err != nil {
		return err
	}
	for _, v := range links {
		if v.Pending == p.ID {
			if p.Op == "select" {
				return s.selectProject(ctx, c, chat, v, p.Choice)
			}
			req := Request{Op: p.Op, ID: p.ID, Chat: chat, ToolID: p.ToolID, Answers: p.Answers}
			if err = s.control(ctx, c, chat, v, req); err != nil {
				return err
			}
			return s.resume(ctx, c, chat, []Target{v})
		}
	}
	return errors.New("此会话中的请求已结束或不存在")
}

func (s *Service) control(ctx context.Context, c client, chat Chat, v Target, p Request) error {
	res, err := c.dispatch(ctx, &v, p)
	if err != nil {
		return err
	}
	if p.Op == "answer" && res.Status == "answered" {
		return nil
	}
	if p.Op == "cancel" && (res.Status == "cancelled" || res.Status == "completed") {
		// A receipt may arrive while the watcher is backing off or paused
		// for a choice. Publish the confirmed result immediately.
		saved, err := s.acceptStop(ctx, c, chat, v, res)
		if saved {
			s.notify(chat, p.ID)
		}
		return err
	}
	if res.Reply != "" {
		return errors.New(res.Reply)
	}
	return errors.New("远端尚未确认操作")
}

func (s *Service) acceptStop(ctx context.Context, c client, chat Chat, v Target, res Result) (bool, error) {
	s.watchMu.Lock()
	defer s.watchMu.Unlock()
	v.Pending = res.ID
	a, err := s.pendingActivity(ctx, c, chat, v)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	a.apply(res, time.Now())
	saved, err := s.saveActivity(ctx, c, chat, a)
	if saved && s.watchers[res.ID] != nil {
		s.watchers[res.ID]()
	}
	return saved, err
}

func (s *Service) selectProject(ctx context.Context, c client, chat Chat, v Target, choice string) error {
	if err := c.send(ctx, command{Op: "verify"}, &struct{}{}); err != nil {
		return err
	}
	origin, err := s.origin(ctx, chat.Root)
	if err != nil {
		return err
	}
	s.watchMu.Lock()
	defer s.watchMu.Unlock()
	a, err := s.pendingActivity(ctx, c, chat, v)
	if err != nil {
		return err
	}
	if a.Status != "needs_project" || s.watchers[a.ID] != nil ||
		!slices.ContainsFunc(a.Choices, func(item ProjectChoice) bool { return item.ID == choice }) {
		return errors.New("请从当前匹配到的项目中选择")
	}
	a.apply(Result{Status: "submitted", ID: a.ID, Match: "selected"}, time.Now())
	if ok, err := s.saveActivity(ctx, c, chat, a); err != nil || !ok {
		return err
	}
	s.watch(c, chat, v, a, &Request{Op: "start", ID: a.ID, Chat: chat, Origin: origin, Choice: choice, Message: a.Task})
	return nil
}
