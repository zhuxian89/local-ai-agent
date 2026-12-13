package codex

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	agenttypes "mindfs/server/internal/agent/types"

	codexsdk "github.com/fanwenlin/codex-go-sdk/codex"
	codextypes "github.com/fanwenlin/codex-go-sdk/types"
)

type closeSessionRPCExec struct {
	method string
	params map[string]any
	call   func(context.Context, string, map[string]any) (json.RawMessage, error)
}

func (e *closeSessionRPCExec) Run(codexsdk.CodexExecArgs) <-chan codexsdk.ExecResult {
	return make(chan codexsdk.ExecResult)
}

func (e *closeSessionRPCExec) RPCCall(ctx context.Context, method string, params interface{}) (json.RawMessage, error) {
	if e.call != nil {
		return e.call(ctx, method, params.(map[string]any))
	}
	if method == "thread/loaded/list" {
		return json.RawMessage(`{"data":[]}`), nil
	}
	e.method = method
	e.params, _ = params.(map[string]any)
	return json.RawMessage(`{"status":"unsubscribed"}`), nil
}

func TestSessionCloseUnsubscribesCodexThread(t *testing.T) {
	exec := &closeSessionRPCExec{}
	client := codexsdk.NewCodexWithExec(exec, codexsdk.CodexOptions{})
	s := &session{
		client:   client,
		thread:   client.ResumeThread("thread-1", codexsdk.ThreadOptions{}),
		threadID: "thread-1",
	}
	if err := s.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
	if exec.method != "thread/unsubscribe" || exec.params["threadId"] != "thread-1" {
		t.Fatalf("RPC = %q %#v", exec.method, exec.params)
	}
}

func TestSessionCloseWaitsForUnloadAcrossPages(t *testing.T) {
	listCalls := 0
	exec := &closeSessionRPCExec{call: func(_ context.Context, method string, params map[string]any) (json.RawMessage, error) {
		if method == "thread/unsubscribe" {
			return json.RawMessage(`{"status":"unsubscribed"}`), nil
		}
		if method != "thread/loaded/list" {
			t.Fatalf("unexpected RPC: %s", method)
		}
		listCalls++
		switch listCalls {
		case 1:
			return json.RawMessage(`{"data":["other-thread"],"nextCursor":"page-2"}`), nil
		case 2:
			if params["cursor"] != "page-2" {
				t.Fatalf("cursor = %v", params["cursor"])
			}
			return json.RawMessage(`{"data":["thread-1"]}`), nil
		default:
			if _, ok := params["cursor"]; ok {
				t.Fatal("unload check did not restart pagination")
			}
			return json.RawMessage(`{"data":["other-thread"]}`), nil
		}
	}}
	client := codexsdk.NewCodexWithExec(exec, codexsdk.CodexOptions{})
	s := &session{client: client, thread: client.ResumeThread("thread-1", codexsdk.ThreadOptions{})}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	if listCalls != 3 {
		t.Fatalf("loaded-list calls = %d, want 3", listCalls)
	}
}

func TestSessionCloseRequiresConfirmedUnload(t *testing.T) {
	for _, tc := range []struct {
		name, status, loaded, wantErr string
		rpcErr                        error
	}{
		{name: "already unloaded", status: "notLoaded"},
		{name: "already unsubscribed", status: "notSubscribed", loaded: `{"data":[]}`},
		{name: "still loaded", status: "unsubscribed", loaded: `{"data":["thread-1"]}`, wantErr: "deadline exceeded"},
		{name: "missing list", status: "unsubscribed", loaded: `{}`, wantErr: "returned no data"},
		{name: "invalid list", status: "unsubscribed", loaded: `!`, wantErr: "invalid character"},
		{name: "list failed", status: "unsubscribed", rpcErr: errors.New("list failed"), wantErr: "list failed"},
		{name: "unsubscribe failed", rpcErr: errors.New("unsubscribe failed"), wantErr: "unsubscribe failed"},
		{name: "unknown status", status: "future-status", wantErr: "unknown status"},
		{name: "missing status", wantErr: "unknown status"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			exec := &closeSessionRPCExec{call: func(_ context.Context, method string, _ map[string]any) (json.RawMessage, error) {
				if method == "thread/unsubscribe" {
					if tc.status == "" && tc.rpcErr != nil {
						return nil, tc.rpcErr
					}
					return json.Marshal(map[string]string{"status": tc.status})
				}
				if tc.loaded == "" && tc.rpcErr == nil {
					t.Fatal("unexpected loaded-list RPC")
				}
				return json.RawMessage(tc.loaded), tc.rpcErr
			}}
			client := codexsdk.NewCodexWithExec(exec, codexsdk.CodexOptions{})
			s := &session{client: client, thread: client.ResumeThread("thread-1", codexsdk.ThreadOptions{})}
			ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
			defer cancel()
			err := s.closeThread(ctx)
			if tc.wantErr == "" {
				if err != nil {
					t.Fatalf("closeThread: %v", err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("closeThread error = %v, want %q", err, tc.wantErr)
			}
		})
	}
}

func TestContextLimitsRequireMatchingExpandableModel(t *testing.T) {
	models := []agenttypes.ModelInfo{{ID: "fixed"}, {ID: "extended"}, {ID: "relay"}}
	err := applyContextLimits([]byte(`{"models":[
		{"slug":"extended","context_window":500000,"max_context_window":872000,"effective_context_window_percent":95},
		{"slug":"fixed","context_window":272000,"max_context_window":272000}
	]}`), models)
	if err != nil {
		t.Fatal(err)
	}
	if models[0].MaxContext != 0 || models[2].MaxContext != 0 {
		t.Fatalf("unexpected context choices: %+v", models)
	}
	if m := models[1]; m.DefaultContext != 500000 || m.MaxContext != 872000 || m.EffectiveContextPercent != 95 {
		t.Fatalf("missing context choices: %+v", m)
	}
}

func TestCodexListModelsParamsIncludesHiddenModels(t *testing.T) {
	params := codexListModelsParams()
	if params.IncludeHidden == nil {
		t.Fatal("IncludeHidden is nil")
	}
	if !*params.IncludeHidden {
		t.Fatal("IncludeHidden = false, want true")
	}
}

func TestMapCommandExecutionUsesNaturalLanguageTitle(t *testing.T) {
	path := "server"
	query := "TODO"
	output := "ok\n"
	toolCall, ok := mapToolItem(&codexsdk.CommandExecutionItem{
		ID:      "command-1",
		Type:    "commandExecution",
		Command: "go test ./...",
		CommandActions: []codexsdk.CommandAction{{
			Type:  codexsdk.CommandActionTypeSearch,
			Query: &query,
			Path:  &path,
		}},
		AggregatedOutput: &output,
		Status:           codexsdk.CommandExecutionStatusCompleted,
	}, false)
	if !ok {
		t.Fatal("mapToolItem returned false")
	}
	if toolCall.Title != "Search for TODO in server · go test ./..." {
		t.Fatalf("title = %q, want natural-language title", toolCall.Title)
	}
	if toolCall.Meta["command"] != "go test ./..." {
		t.Fatalf("meta = %#v, want original command in details", toolCall.Meta)
	}
}

func TestCodexCommandTitle(t *testing.T) {
	path := "server"
	tests := []struct {
		name    string
		actions []codexsdk.CommandAction
		want    string
	}{
		{name: "no parsed action", want: "go test ./..."},
		{name: "read", actions: []codexsdk.CommandAction{{Type: codexsdk.CommandActionTypeRead, Name: "README.md"}}, want: "Read README.md · go test ./..."},
		{name: "list", actions: []codexsdk.CommandAction{{Type: codexsdk.CommandActionTypeListFiles, Path: &path}}, want: "List files in server · go test ./..."},
		{name: "multiple structured actions", actions: []codexsdk.CommandAction{
			{Type: codexsdk.CommandActionTypeRead, Name: "go.mod"},
			{Type: codexsdk.CommandActionTypeSearch, Path: &path},
		}, want: "Explore files · go test ./..."},
		{name: "multiple including unknown", actions: []codexsdk.CommandAction{
			{Type: codexsdk.CommandActionTypeRead, Name: "go.mod"},
			{Type: codexsdk.CommandActionTypeUnknown},
		}, want: "go test ./..."},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := codexCommandTitle(tc.actions, "go test ./..."); got != tc.want {
				t.Fatalf("codexCommandTitle() = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestHandleRawEventPlanDeltaAggregatesPlanUpdates(t *testing.T) {
	s := &session{}
	var updates []agenttypes.Event
	s.OnUpdate(func(event agenttypes.Event) {
		updates = append(updates, event)
	})

	if !s.handleRawEvent(&codexsdk.RawEvent{
		Type: "item.plan.delta",
		Raw:  json.RawMessage(`{"itemId":"plan-1","delta":"# Plan"}`),
	}) {
		t.Fatal("first plan delta was not handled")
	}
	if !s.handleRawEvent(&codexsdk.RawEvent{
		Type: "item/plan/delta",
		Raw:  json.RawMessage(`{"raw":{"itemId":"plan-1","delta":"\n- Step"}}`),
	}) {
		t.Fatal("second plan delta was not handled")
	}

	if len(updates) != 2 {
		t.Fatalf("updates = %d, want 2", len(updates))
	}
	plan, ok := updates[1].Data.(agenttypes.PlanUpdate)
	if !ok {
		t.Fatalf("update data = %T, want PlanUpdate", updates[1].Data)
	}
	if plan.ID != "plan-1" || plan.Content != "# Plan\n- Step" || plan.Delta {
		t.Fatalf("plan = %#v, want aggregated complete content", plan)
	}
}

func TestHandleRawEventTurnPlanUpdatedEmitsTodoUpdate(t *testing.T) {
	s := &session{}
	var got agenttypes.Event
	s.OnUpdate(func(event agenttypes.Event) {
		got = event
	})

	if !s.handleRawEvent(&codexsdk.RawEvent{
		Type: "turn.plan.updated",
		Raw:  json.RawMessage(`{"plan":[{"step":"Inspect","status":"in_progress"},{"step":"Patch","status":"pending"},{"step":"Verify","status":"completed"}]}`),
	}) {
		t.Fatal("turn plan update was not handled")
	}
	if got.Type != agenttypes.EventTypeTodoUpdate {
		t.Fatalf("event type = %q, want todo_update", got.Type)
	}
	todo, ok := got.Data.(agenttypes.TodoUpdate)
	if !ok {
		t.Fatalf("data = %T, want TodoUpdate", got.Data)
	}
	if len(todo.Items) != 3 || todo.Items[0].Status != "in_progress" || todo.Items[2].Status != "completed" {
		t.Fatalf("todo = %#v", todo)
	}
}

func TestMapToolItemWebSearch(t *testing.T) {
	toolCall, ok := mapToolItem(&codexsdk.WebSearchItem{
		ID:    "search-1",
		Type:  "webSearch",
		Query: "codex events",
	}, true)
	if !ok {
		t.Fatal("web search was not mapped")
	}
	if toolCall.Kind != agenttypes.ToolKindWebSearch || toolCall.RawType != "webSearch" {
		t.Fatalf("tool call = %#v", toolCall)
	}
	if toolCall.Title != "codex events" || toolCall.Status != "running" {
		t.Fatalf("tool call title/status = %#v", toolCall)
	}
}

func TestMapToolItemErrorItem(t *testing.T) {
	toolCall, ok := mapToolItem(&codexsdk.ErrorItem{
		ID:      "err-1",
		Type:    "error",
		Message: "non-fatal failure",
	}, false)
	if !ok {
		t.Fatal("error item was not mapped")
	}
	if toolCall.RawType != "error" || toolCall.Status != "failed" || toolCall.Title != "error" {
		t.Fatalf("tool call = %#v", toolCall)
	}
	if len(toolCall.Content) != 1 || toolCall.Content[0].Text != "non-fatal failure" {
		t.Fatalf("content = %#v", toolCall.Content)
	}
}

func TestMapUnknownDynamicToolCall(t *testing.T) {
	toolCall, ok := mapToolItem(&codextypes.UnknownItem{
		Type: "dynamicToolCall",
		Raw:  json.RawMessage(`{"id":"dyn-1","namespace":"ns","tool":"lookup","arguments":{"q":"x"},"status":"completed","contentItems":[{"type":"inputText","text":"result"}],"success":true,"durationMs":7}`),
	}, false)
	if !ok {
		t.Fatal("dynamic tool call was not mapped")
	}
	if toolCall.RawType != "dynamicToolCall" || toolCall.Title != "lookup" || toolCall.Status != "complete" {
		t.Fatalf("tool call = %#v", toolCall)
	}
	if len(toolCall.Content) != 1 || toolCall.Content[0].Text != "result" {
		t.Fatalf("content = %#v", toolCall.Content)
	}
	if toolCall.Meta["namespace"] != "ns" || toolCall.Meta["success"] != true {
		t.Fatalf("meta = %#v", toolCall.Meta)
	}
}

func TestMapUnknownHookPrompt(t *testing.T) {
	toolCall, ok := mapToolItem(&codextypes.UnknownItem{
		Type: "hookPrompt",
		Raw:  json.RawMessage(`{"id":"hook-1","fragments":[{"text":"Retry with tests.","hookRunId":"run-1"},{"text":"Summarize.","hookRunId":"run-2"}]}`),
	}, true)
	if !ok {
		t.Fatal("hook prompt was not mapped")
	}
	if toolCall.RawType != "hookPrompt" || toolCall.Title != "hook prompt" {
		t.Fatalf("tool call = %#v", toolCall)
	}
	if len(toolCall.Content) != 1 || toolCall.Content[0].Text != "Retry with tests.\n\nSummarize." {
		t.Fatalf("content = %#v", toolCall.Content)
	}
}

func TestHandleUnknownPlanAndContextCompactionItems(t *testing.T) {
	s := &session{}
	var updates []agenttypes.Event
	s.OnUpdate(func(event agenttypes.Event) {
		updates = append(updates, event)
	})

	if !s.handleNonToolItem(&codextypes.UnknownItem{
		Type: "plan",
		Raw:  json.RawMessage(`{"id":"plan-2","text":"- Final plan"}`),
	}, false) {
		t.Fatal("unknown plan was not handled")
	}
	item := &codextypes.UnknownItem{
		Type: "contextCompaction",
		Raw:  json.RawMessage(`{"id":"compact-1","summary":"Compacted old context"}`),
	}
	if !s.handleNonToolItem(item, true) || !s.handleNonToolItem(item, false) {
		t.Fatal("unknown compaction was not handled")
	}

	if len(updates) != 3 {
		t.Fatalf("updates = %d, want 3", len(updates))
	}
	plan, ok := updates[0].Data.(agenttypes.PlanUpdate)
	if !ok || plan.Content != "- Final plan" {
		t.Fatalf("plan update = %#v", updates[0].Data)
	}
	start, ok := updates[1].Data.(agenttypes.CompactNotice)
	if !ok || start.ID != "compact-1" || start.Status != "running" {
		t.Fatalf("started compaction = %#v", updates[1].Data)
	}
	compact, ok := updates[2].Data.(agenttypes.CompactNotice)
	if !ok || compact.ID != "compact-1" || compact.Status != "complete" {
		t.Fatalf("compact notice = %#v", updates[2].Data)
	}
}

func TestHandleStreamedEventsUsesStartedTurnIDForEveryCommand(t *testing.T) {
	s := &session{}
	var calls []agenttypes.ToolCall
	s.OnUpdate(func(event agenttypes.Event) {
		if call, ok := event.Data.(agenttypes.ToolCall); ok {
			calls = append(calls, call)
		}
	})

	command := func(id string, status codexsdk.CommandExecutionStatus) *codexsdk.CommandExecutionItem {
		return &codexsdk.CommandExecutionItem{ID: id, Command: id, Status: status}
	}
	events := make(chan codexsdk.ThreadEvent, 8)
	// The first command of a turn must already carry the turn ID when it starts,
	// otherwise its source key changes when it completes and the group re-keys.
	events <- &codexsdk.TurnStartedEvent{Turn: &struct {
		ID string `json:"id"`
	}{ID: "turn-1"}}
	events <- &codexsdk.ItemStartedEvent{Item: command("cmd-1", codexsdk.CommandExecutionStatusInProgress)}
	events <- &codexsdk.ItemCompletedEvent{TurnID: "turn-1", Item: command("cmd-1", codexsdk.CommandExecutionStatusCompleted)}
	events <- &codexsdk.ItemStartedEvent{Item: command("cmd-2", codexsdk.CommandExecutionStatusInProgress)}
	events <- &codexsdk.TurnStartedEvent{Turn: &struct {
		ID string `json:"id"`
	}{ID: "turn-2"}}
	events <- &codexsdk.ItemStartedEvent{Item: command("cmd-3", codexsdk.CommandExecutionStatusInProgress)}
	// A turn.started without an id must not inherit the previous turn's id.
	events <- &codexsdk.TurnStartedEvent{}
	events <- &codexsdk.ItemStartedEvent{Item: command("cmd-4", codexsdk.CommandExecutionStatusInProgress)}
	close(events)

	if err := s.handleStreamedEvents(context.Background(), events, &asyncQuestionPause{}); err != nil {
		t.Fatalf("handleStreamedEvents error = %v", err)
	}
	want := []struct {
		callID string
		turnID string
	}{
		{"cmd-1", "turn-1"},
		{"cmd-1", "turn-1"},
		{"cmd-2", "turn-1"},
		{"cmd-3", "turn-2"},
		{"cmd-4", ""},
	}
	if len(calls) != len(want) {
		t.Fatalf("calls = %d, want %d: %#v", len(calls), len(want), calls)
	}
	for i, w := range want {
		if calls[i].CallID != w.callID || calls[i].Activity == nil || calls[i].Activity.NativeTurnID != w.turnID {
			t.Fatalf("call[%d] = callID %q activity %#v, want callID %q nativeTurnId %q",
				i, calls[i].CallID, calls[i].Activity, w.callID, w.turnID)
		}
	}
}

func TestBuildBuiltinCodexEnvIsolatesCodexHomeAndStripsRelayOverrides(t *testing.T) {
	hostEnv := []string{
		"PATH=/usr/local/bin:/usr/bin",
		"CODEX_HOME=/Users/tester/.codex",
		"OPENAI_BASE_URL=https://relay.example.com/v1",
		"OPENAI_API_KEY=sk-host-relay",
		"CODEX_API_KEY=sk-host-codex",
		"OPENAI_ORG_ID=org-123",
		"OPENAI_PROJECT_ID=proj-456",
		"LANG=en_US.UTF-8",
	}
	baseEnv := map[string]string{
		"CODEX_HOME":      "/custom/codex-home",
		"openai_base_url": "https://relay2.example.com/v1",
		"OPENAI_API_KEY":  "sk-base-relay",
		"CUSTOM_VAR":      "keep-me",
	}
	isolated := "/tmp/isolated-codex-builtin"

	got := buildBuiltinCodexEnv(hostEnv, baseEnv, isolated)

	if got["CODEX_HOME"] != isolated {
		t.Fatalf("CODEX_HOME = %q, want %q", got["CODEX_HOME"], isolated)
	}
	if got["PATH"] != "/usr/local/bin:/usr/bin" || got["LANG"] != "en_US.UTF-8" || got["CUSTOM_VAR"] != "keep-me" {
		t.Fatalf("expected non-relay vars preserved, got %#v", got)
	}
	for _, forbidden := range []string{"OPENAI_BASE_URL", "openai_base_url", "OPENAI_API_KEY", "CODEX_API_KEY", "OPENAI_ORG_ID", "OPENAI_PROJECT_ID"} {
		if _, exists := got[forbidden]; exists {
			t.Fatalf("forbidden relay override %q leaked into builtin env: %#v", forbidden, got)
		}
	}
}
