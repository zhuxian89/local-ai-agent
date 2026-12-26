package usecase

import (
	"errors"
	"strings"
	"testing"

	"mindfs/server/internal/agent"
	agenttypes "mindfs/server/internal/agent/types"
	"mindfs/server/internal/session"
)

func TestChatConsultation(t *testing.T) {
	h := newDevInsHarness(t, "codex", agent.ProtocolCodexSDK)
	chat, err := h.manager.Create(h.ctx, session.CreateInput{Agent: "codex", Model: "main", Type: session.TypeChat})
	if err != nil {
		t.Fatal(err)
	}
	send := func(text string, guest *session.Consultation, advice int) {
		t.Helper()
		if err := h.service.SendMessage(h.ctx, SendMessageInput{
			RootID: h.root.ID, Key: chat.Key, Agent: "codex", Model: "main", Effort: "high", FastService: "off", Content: text,
			ClientCtx: ClientContext{Consult: guest, AdviceSeq: advice},
		}); err != nil {
			t.Fatal(err)
		}
	}
	send("原始任务", nil, 0)
	pool := h.service.Registry.GetAgentPool()
	main, ok := pool.Get(agentPoolSessionKey(chat.Key, "codex"))
	if !ok {
		t.Fatal("missing main runtime")
	}
	diff := "diff --git a/login.go b/login.go\n--- a/login.go\n+++ b/login.go\n@@ -1 +1 @@\n-old\n+specific-patch-content\n"
	if err := h.manager.AddExchangeAux(h.ctx, chat.Key, session.ExchangeAux{Seq: 2, TurnDiff: &agenttypes.TurnDiffUpdate{Diff: diff, Workspace: true}}); err != nil {
		t.Fatal(err)
	}
	send("后来的其他工作", nil, 0)
	review := &session.Consultation{Agent: "codex", Model: "expert", ReviewSeq: 2}
	send("@expert 审核", review, 0)
	guest, err := h.service.consultationSession(h.ctx, h.manager, chat, *review)
	if err != nil {
		t.Fatal(err)
	}
	other, ro, ok := pool.GetWithReadOnly(agentPoolSessionKey(guest.Key, "codex"))
	if !ok || !ro || other == main {
		t.Fatal("review must run separately with read-only permissions")
	}
	if got, _, _ := pool.GetWithReadOnly(agentPoolSessionKey(chat.Key, "codex")); got != main {
		t.Fatal("main runtime was replaced")
	}
	if chat.Model != "main" || chat.AgentCtxSeq["codex"] != 4 || session.InferEffortFromSession(chat) != "high" {
		t.Fatalf("main settings changed %+v", chat)
	}
	calls := devInsRecords(t, h.logPath, "turn/start")
	if len(calls) != 3 || !strings.Contains(calls[2], "原始任务") || !strings.Contains(calls[2], "login.go") || strings.Contains(calls[2], "specific-patch-content") || strings.Contains(calls[2], "后来的其他工作") {
		t.Fatalf("wrong review context %v", calls)
	}
	send("@expert 再看看", &session.Consultation{Agent: "codex", Model: "expert"}, 0)
	if got, _, _ := pool.GetWithReadOnly(agentPoolSessionKey(guest.Key, "codex")); got != other {
		t.Fatal("lost guest session")
	}
	send("@critic 你怎么看", &session.Consultation{Agent: "codex", Model: "critic"}, 0)
	fresh := session.NewManager(h.root)
	defer fresh.Shutdown()
	reloaded, err := fresh.Get(h.ctx, chat.Key, 0)
	if err != nil || reloaded.Model != "main" || len(reloaded.Exchanges) != 10 || reloaded.Exchanges[5].Consult == nil || reloaded.Exchanges[5].Consult.ReviewSeq != 2 || reloaded.Exchanges[9].Consult.Model != "critic" {
		t.Fatalf("bad history %v %+v", err, reloaded)
	}
	children, err := fresh.List(h.ctx, session.ListOptions{ParentSessionKey: chat.Key})
	if err != nil || len(children) != 0 {
		t.Fatalf("leaked guest chats %v %+v", err, children)
	}
	send("你觉得呢", nil, 0)
	send("核实指定意见", nil, 6)
	calls = devInsRecords(t, h.logPath, "turn/start")
	if len(calls) != 7 || strings.Contains(calls[5], "This session was migrated") || !strings.Contains(calls[4], "codex/expert") || !strings.Contains(calls[5], "codex/critic") || !strings.Contains(calls[5], "codex/expert") || !strings.Contains(calls[6], "#6 codex/expert") || strings.Contains(calls[6], "#10 codex/critic") {
		t.Fatalf("advice not delivered %+v", calls)
	}
	_, idx, err := resolveForkTarget(chat, 12)
	if err != nil || idx != 3 {
		t.Fatalf("guest affected fork index %d, %v", idx, err)
	}
	if err := h.service.DeleteSession(h.ctx, DeleteSessionInput{RootID: h.root.ID, Key: chat.Key}); err != nil {
		t.Fatal(err)
	}
	if _, err := h.manager.Get(h.ctx, guest.Key, 0); !errors.Is(err, session.ErrSessionNotFound) {
		t.Fatalf("guest binding left after delete %v", err)
	}
}

func TestChatConsultationRejectsInvalidTarget(t *testing.T) {
	h := newDevInsHarness(t, "codex", agent.ProtocolCodexSDK)
	chat, err := h.manager.Create(h.ctx, session.CreateInput{Agent: "codex", Type: session.TypeChat})
	if err != nil {
		t.Fatal(err)
	}
	if err := h.manager.AppendExchange(chat, session.Exchange{Role: "user", Content: "一个问题"}); err != nil {
		t.Fatal(err)
	}
	for _, c := range []ClientContext{
		{Consult: &session.Consultation{Agent: "codex", Model: "expert", ReviewSeq: 1}},
		{Consult: &session.Consultation{Agent: "codex", Model: "expert", ReviewSeq: 50}},
		{Consult: &session.Consultation{}},
		{AdviceSeq: 1},
	} {
		err = h.service.SendMessage(h.ctx, SendMessageInput{RootID: h.root.ID, Key: chat.Key, Agent: "codex", Content: "check", ClientCtx: c})
		if err == nil {
			t.Fatalf("accepted invalid reference %+v", c)
		}
	}
	if len(devInsRecords(t, h.logPath, "turn/start")) > 0 {
		t.Fatal("sent an invalid request")
	}
}
