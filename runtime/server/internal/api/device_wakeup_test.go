package api

import (
	"path/filepath"
	"strings"
	"testing"
	"time"

	"mindfs/server/internal/device"
	"mindfs/server/internal/fs"
	"mindfs/server/internal/session"
)

func TestDeviceWakeupWaitsForUserAndCoalesces(t *testing.T) {
	hub := NewStreamHub(nil)
	app := &AppContext{streamHub: hub}
	h := &WSHandler{AppContext: app}
	chat := device.Chat{Root: "r1", Key: "s1"}
	hub.SetPendingReply(chat.Root, chat.Key, "Chat")
	for _, item := range []device.Result{
		{ID: "c", Status: "cancelled"},
		{ID: "a", Status: "completed", Reply: "first"},
		{ID: "b", Status: "failed"},
		{ID: "a", Status: "completed", Reply: "updated"},
	} {
		h.onDeviceActivityFinished(chat, "local", device.Activity{Result: item})
	}
	hub.EnqueueSessionMessage(chat.Root, chat.Key, "Chat", QueuedUserMessage{ID: "question"})
	hub.ClearSessionPending(chat.Key)
	if len(hub.reserveDeviceReplies(chat).items) != 0 {
		t.Fatal("passed a queued user message")
	}
	if item, _, ok := hub.reserveNextQueuedSessionMessage(chat.Key); !ok || item.ID != "question" {
		t.Fatal("user message lost")
	}
	if len(hub.reserveDeviceReplies(chat).items) != 0 {
		t.Fatal("interrupted active user turn")
	}
	hub.ClearSessionPending(chat.Key)
	batch := hub.reserveDeviceReplies(chat)
	if batch.browser != "local" || len(batch.items) != 2 || batch.items[0].Reply != "updated" || batch.items[1].ID != "b" {
		t.Fatalf("unexpected batch: %+v", batch)
	}
	hub.ClearSessionPending(chat.Key)
	if hub.pendingSessions[chat.Key] != nil {
		t.Fatal("idle session was retained")
	}
}

func TestDeviceWakeupStopDropsPendingReplies(t *testing.T) {
	for _, queued := range []bool{false, true} {
		hub := NewStreamHub(nil)
		chat := device.Chat{Root: "r", Key: "s"}
		hub.SetPendingReply("r", "s", "Chat")
		if queued {
			hub.EnqueueSessionMessage("r", "s", "Chat", QueuedUserMessage{ID: "q"})
		}
		a := device.Activity{Result: device.Result{ID: "r1", Status: "completed"}}
		hub.enqueueDeviceReply(chat, "local", a)
		hub.FreezeQueuedSessionMessages("s")
		hub.ClearSessionPending("s")
		if queued {
			hub.RemoveQueuedSessionMessage("s", "q")
			hub.enqueueDeviceReply(chat, "local", a)
			if len(hub.reserveDeviceReplies(chat).items) != 0 {
				t.Fatal("started while frozen")
			}
			hub.UnfreezeQueuedSessionMessages("s")
		}
		if len(hub.reserveDeviceReplies(chat).items) != 0 {
			t.Fatal("woke after manual stop")
		}
	}
}

func TestDeviceWakeupUsesStoredSettingsAfterQueueRemoval(t *testing.T) {
	ctx := t.Context()
	reg := fs.NewRegistry(filepath.Join(t.TempDir(), "registry.json"))
	root, err := reg.Upsert(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	app := &AppContext{Dirs: reg}
	mgr, err := app.GetSessionManager(root.ID)
	if err != nil {
		t.Fatal(err)
	}
	defer mgr.Shutdown()
	s, err := mgr.Create(ctx, session.CreateInput{Type: session.TypeChat, Agent: "codex", Model: "A"})
	if err != nil {
		t.Fatal(err)
	}
	add := func(hidden bool) {
		t.Helper()
		if err := mgr.AppendExchange(s, session.Exchange{
			Agent: "codex", Role: "user", Content: "message", Hidden: hidden,
			Mode: "default", Effort: "high", FastService: "off", ContextLimit: 64000,
		}); err != nil {
			t.Fatal(err)
		}
	}
	add(false)
	h := &WSHandler{AppContext: app}
	hub := app.GetSessionStreamHub()
	chat := device.Chat{Root: root.ID, Key: s.Key}
	hub.SetPendingReply(root.ID, s.Key, "chat")
	h.handleSessionMessage(ctx, nil, "", WSRequest{ID: "withdraw", Payload: map[string]any{
		"root_id": root.ID, "session_key": s.Key, "type": "chat",
		"agent": "codex", "model": "B", "content": "withdrawn",
	}})
	_, q, _ := hub.queueSnapshot(s.Key)
	if len(q) != 1 {
		t.Fatal("turn was not queued")
	}
	hub.RemoveQueuedSessionMessage(s.Key, "withdraw")
	if err := mgr.UpdatePlanMode(ctx, s, true); err != nil {
		t.Fatal(err)
	}
	a := device.Activity{Result: device.Result{ID: "remote", Status: "completed", Reply: "answer"}, Finished: time.Now().UnixMilli()}
	h.onDeviceActivityFinished(chat, "local", a)
	hub.ClearSessionPending(s.Key)
	batch := hub.reserveDeviceReplies(chat)
	job, err := h.deviceWakeupJob(chat, batch)
	if err != nil {
		t.Fatal(err)
	}
	user := job.User
	if !user.Hidden || !user.PlanMode || user.Model != "A" || user.Effort != "high" ||
		user.ContextLimit != 64000 || user.FastService != "off" {
		t.Fatalf("incorrect settings: %+v", user)
	}
	if !strings.Contains(user.Content, "answer") || user.Timestamp.UnixMilli() <= a.Finished {
		t.Fatalf("wakeup: %+v", user)
	}
	hub.broadcastStartedMessage(root.ID, s.Key, s.Type, s.Name, user, false)
	if pending := hub.GetPendingUserExchange(s.Key); pending == nil || !pending.Hidden {
		t.Fatal("pending snapshot exposed internal prompt")
	}
	if err := mgr.UpdatePlanMode(ctx, s, false); err != nil {
		t.Fatal(err)
	}
	h.runSessionMessage(job)
	if saved, err := mgr.Get(ctx, s.Key, 0); err != nil || saved.PlanMode {
		t.Fatalf("wakeup changed plan mode, err=%v", err)
	}
	for i := 0; i < maxDeviceAutoWakes; i++ {
		add(true)
	}
	if _, err := h.deviceWakeupJob(chat, batch); err == nil {
		t.Fatal("missing cap")
	}
	add(false)
	if _, err := h.deviceWakeupJob(chat, batch); err != nil {
		t.Fatal(err)
	}
}

func TestBuildDeviceWakeupPromptIncludesRepliesAndStillRunningPeers(t *testing.T) {
	prompt := buildDeviceWakeupPrompt([]device.Activity{
		{
			Result: device.Result{ID: "r1", Status: "completed", Project: "mindfs", Reply: "连接池耗尽"},
			Name:   "221",
			Task:   "查登录日志",
		},
	}, []string{"新加坡18G"})

	for _, want := range []string{"221", "mindfs", "r1", "completed", "查登录日志", "连接池耗尽", "新加坡18G"} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("wakeup prompt missing %q:\n%s", want, prompt)
		}
	}
}
