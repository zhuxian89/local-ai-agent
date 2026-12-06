package usecase

import (
	"bufio"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"mindfs/server/internal/agent"
	rootfs "mindfs/server/internal/fs"
	"mindfs/server/internal/session"
)

const devInsProbe = "需求理解阶段探针：只做需求理解，不执行任务"

// Fake transports record what MindFS sends so the test can see where developer
// instructions land. Native runtimes get them when they open; ACP agents get a
// hidden prefix on every prompt. No model is called.
func init() {
	protocol := os.Getenv("IDE_AGENT_DEVINS_TEST_HELPER")
	if protocol == "" {
		return
	}
	logPath := os.Getenv("IDE_AGENT_DEVINS_LOG")
	record := func(kind, data string) {
		f, err := os.OpenFile(logPath, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600)
		if err != nil {
			os.Exit(4)
		}
		defer f.Close()
		line, _ := json.Marshal(map[string]string{"kind": kind, "data": data})
		_, _ = f.Write(append(line, '\n'))
	}
	enc := json.NewEncoder(os.Stdout)
	if protocol == string(agent.ProtocolClaudeSDK) {
		record("args", strings.Join(os.Args, "\x00"))
	}
	input := bufio.NewScanner(os.Stdin)
	input.Buffer(make([]byte, 4096), 1<<20)
	for input.Scan() {
		raw := input.Text()
		var req struct {
			ID        any    `json:"id"`
			Method    string `json:"method"`
			Type      string `json:"type"`
			RequestID string `json:"request_id"`
		}
		if err := json.Unmarshal([]byte(raw), &req); err != nil {
			os.Exit(2)
		}
		switch protocol {
		case string(agent.ProtocolClaudeSDK):
			if req.Type == "control_request" {
				_ = enc.Encode(map[string]any{"type": "control_response", "response": map[string]any{
					"subtype": "success", "request_id": req.RequestID, "response": map[string]any{},
				}})
				continue
			}
			if req.Type == "user" {
				record("user", raw)
				_ = enc.Encode(map[string]any{"type": "assistant", "session_id": "devins", "message": map[string]any{
					"id": "answer", "role": "assistant", "content": []any{map[string]any{"type": "text", "text": "Done."}},
				}})
				_ = enc.Encode(map[string]any{"type": "result", "subtype": "success", "session_id": "devins", "result": "Done.", "is_error": false})
			}
		case string(agent.ProtocolCodexSDK):
			if req.ID == nil {
				continue
			}
			result := map[string]any{}
			switch req.Method {
			case "thread/start":
				record("thread/start", raw)
				result = map[string]any{"thread": map[string]any{"id": "devins-thread"}}
			case "turn/start":
				record("turn/start", raw)
				result = map[string]any{"turn": map[string]any{"id": "devins-turn"}}
			}
			_ = enc.Encode(map[string]any{"id": req.ID, "result": result})
			if req.Method == "turn/start" {
				notify := func(method string, extra map[string]any) {
					extra["threadId"], extra["turnId"] = "devins-thread", "devins-turn"
					_ = enc.Encode(map[string]any{"method": method, "params": extra})
				}
				notify("turn/started", map[string]any{"turn": map[string]any{"id": "devins-turn"}})
				notify("item/agentMessage/delta", map[string]any{"itemId": "msg-1", "delta": "Done."})
				notify("turn/completed", map[string]any{"turn": map[string]any{"id": "devins-turn", "status": "completed"}})
			}
		default:
			if req.Method == "session/prompt" {
				record("prompt", raw)
			}
			if req.ID == nil {
				continue
			}
			result := map[string]any{}
			switch req.Method {
			case "initialize":
				result = map[string]any{"protocolVersion": 1, "agentCapabilities": map[string]any{}}
			case "session/new":
				result = map[string]any{"sessionId": "devins"}
			case "session/prompt":
				_ = enc.Encode(map[string]any{"jsonrpc": "2.0", "method": "session/update", "params": map[string]any{
					"sessionId": "devins", "update": map[string]any{
						"sessionUpdate": "agent_message_chunk", "content": map[string]any{"type": "text", "text": "Done."},
					},
				}})
				result = map[string]any{"stopReason": "end_turn"}
			}
			_ = enc.Encode(map[string]any{"jsonrpc": "2.0", "id": req.ID, "result": result})
		}
	}
	os.Exit(0)
}

type devInsRecord struct {
	Kind string `json:"kind"`
	Data string `json:"data"`
}

func devInsRecords(t *testing.T, path, kind string) []string {
	t.Helper()
	data, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		t.Fatal(err)
	}
	var out []string
	for _, line := range strings.Split(strings.TrimSpace(string(data)), "\n") {
		if line == "" {
			continue
		}
		var rec devInsRecord
		if err := json.Unmarshal([]byte(line), &rec); err != nil {
			t.Fatal(err)
		}
		if rec.Kind == kind {
			out = append(out, rec.Data)
		}
	}
	return out
}

type devInsHarness struct {
	service *Service
	root    rootfs.RootInfo
	manager *session.Manager
	current *session.Session
	agent   string
	logPath string
	ctx     context.Context
}

func newDevInsHarness(t *testing.T, agentName string, protocol agent.Protocol) *devInsHarness {
	t.Helper()
	rootDir := t.TempDir()
	root := rootfs.NewRootInfo("root", "Root", rootDir)
	manager := session.NewManager(root)
	t.Cleanup(func() { _ = manager.Shutdown() })
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	t.Cleanup(cancel)
	current, err := manager.Create(ctx, session.CreateInput{
		Type:   session.TypeChat,
		Source: session.SourceCollabReview,
		Agent:  agentName,
		Model:  "test-model",
	})
	if err != nil {
		t.Fatal(err)
	}
	bin, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	logPath := filepath.Join(t.TempDir(), "calls.jsonl")
	pool := agent.NewPool(agent.Config{Agents: []agent.Definition{{
		Name: agentName, Command: bin, Protocol: protocol,
		Env: map[string]string{"IDE_AGENT_DEVINS_TEST_HELPER": string(protocol), "IDE_AGENT_DEVINS_LOG": logPath},
	}}})
	t.Cleanup(pool.CloseAll)
	return &devInsHarness{
		service: &Service{Registry: &turnDiffRegistry{commandTestRegistry: &commandTestRegistry{root: root, manager: manager}, pool: pool}},
		root:    root,
		manager: manager,
		current: current,
		agent:   agentName,
		logPath: logPath,
		ctx:     ctx,
	}
}

// send runs one requirement-style turn: read-only, with the given developer instructions.
func (h *devInsHarness) send(t *testing.T, instructions string) {
	t.Helper()
	if err := h.service.SendMessage(h.ctx, SendMessageInput{
		RootID:                h.root.ID,
		Key:                   h.current.Key,
		Agent:                 h.agent,
		Model:                 "test-model",
		Content:               "就按这个做",
		ReadOnly:              true,
		DeveloperInstructions: instructions,
	}); err != nil {
		t.Fatalf("SendMessage failed: %v", err)
	}
}

func TestCodexDeveloperInstructionsAreOpenTimeOnly(t *testing.T) {
	h := newDevInsHarness(t, "codex", agent.ProtocolCodexSDK)

	h.send(t, devInsProbe)
	threads := devInsRecords(t, h.logPath, "thread/start")
	if len(threads) != 1 || !strings.Contains(threads[0], devInsProbe) {
		t.Fatalf("thread/start must carry developer instructions on open, got %q", threads)
	}
	turns := devInsRecords(t, h.logPath, "turn/start")
	if len(turns) != 1 || !strings.Contains(turns[0], "就按这个做") || strings.Contains(turns[0], "DEVELOPER_INSTRUCTIONS") {
		t.Fatalf("native turn must carry the user text only, got %q", turns)
	}

	// The live runtime is reused, so the instructions are not sent again. This pins
	// the open-time contract; a native session never re-reads them mid-life.
	h.send(t, devInsProbe)
	if threads := devInsRecords(t, h.logPath, "thread/start"); len(threads) != 1 {
		t.Fatalf("expected the live runtime to be reused, thread/start count = %d", len(threads))
	}
	turns = devInsRecords(t, h.logPath, "turn/start")
	if len(turns) != 2 || strings.Contains(turns[1], "DEVELOPER_INSTRUCTIONS") {
		t.Fatalf("second native turn must not add a prefix, got %q", turns)
	}
}

func TestClaudeDeveloperInstructionsUseAppendSystemPrompt(t *testing.T) {
	h := newDevInsHarness(t, "claude", agent.ProtocolClaudeSDK)

	h.send(t, devInsProbe)
	argsRecords := devInsRecords(t, h.logPath, "args")
	if len(argsRecords) != 1 {
		t.Fatalf("expected one claude process launch, got %d", len(argsRecords))
	}
	args := strings.Split(argsRecords[0], "\x00")
	found := false
	for i := 0; i+1 < len(args); i++ {
		if args[i] == "--append-system-prompt" && args[i+1] == devInsProbe {
			found = true
		}
	}
	if !found {
		t.Fatalf("claude launch must pass the instructions via --append-system-prompt, args=%q", args)
	}
	users := devInsRecords(t, h.logPath, "user")
	if len(users) != 1 || !strings.Contains(users[0], "就按这个做") || strings.Contains(users[0], "DEVELOPER_INSTRUCTIONS") {
		t.Fatalf("claude user message must stay raw, got %q", users)
	}
}

func TestACPDeveloperInstructionsRepeatOnEveryPrompt(t *testing.T) {
	h := newDevInsHarness(t, "custom-agent", agent.ProtocolACP)
	wantPrefix := "[DEVELOPER_INSTRUCTIONS]\n" + devInsProbe + "\n[/DEVELOPER_INSTRUCTIONS]"

	h.send(t, devInsProbe)
	h.send(t, devInsProbe)

	prompts := devInsRecords(t, h.logPath, "prompt")
	if len(prompts) != 2 {
		t.Fatalf("expected two ACP prompts, got %d", len(prompts))
	}
	for i, raw := range prompts {
		var msg struct {
			Params struct {
				Prompt []struct {
					Text string `json:"text"`
				} `json:"prompt"`
			} `json:"params"`
		}
		if err := json.Unmarshal([]byte(raw), &msg); err != nil {
			t.Fatal(err)
		}
		var text strings.Builder
		for _, block := range msg.Params.Prompt {
			text.WriteString(block.Text)
		}
		if !strings.Contains(text.String(), wantPrefix) || !strings.Contains(text.String(), "就按这个做") {
			t.Fatalf("ACP prompt %d must carry the instructions and the user text, got %q", i+1, text.String())
		}
	}

	fresh := session.NewManager(h.root)
	t.Cleanup(func() { _ = fresh.Shutdown() })
	saved, err := fresh.Get(h.ctx, h.current.Key, 0)
	if err != nil {
		t.Fatal(err)
	}
	users := 0
	for _, exchange := range saved.Exchanges {
		if exchange.Role != "user" {
			continue
		}
		users++
		if exchange.Content != "就按这个做" {
			t.Fatalf("persisted user message must stay raw, got %q", exchange.Content)
		}
	}
	if users != 2 {
		t.Fatalf("expected two persisted user messages, got %d", users)
	}
}

func TestACPPromptWithoutDeveloperInstructionsHasNoPrefix(t *testing.T) {
	h := newDevInsHarness(t, "custom-agent", agent.ProtocolACP)

	h.send(t, "")

	prompts := devInsRecords(t, h.logPath, "prompt")
	if len(prompts) != 1 {
		t.Fatalf("expected one ACP prompt, got %d", len(prompts))
	}
	if strings.Contains(prompts[0], "DEVELOPER_INSTRUCTIONS") {
		t.Fatalf("prompt without instructions must not carry a prefix: %s", prompts[0])
	}
}
