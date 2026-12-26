package device

import (
	"encoding/json"
	"strings"
	"sync"
	"time"

	agent "mindfs/server/internal/agent/types"
)

// Only send the current operation and its subject, never a transcript, tool
// output, reasoning text or command arguments.
type Progress struct {
	Version   int64  `json:"version"`
	Operation string `json:"operation"`
	Subject   string `json:"subject,omitempty"`
	IdleMS    int64  `json:"idle_ms,omitempty"`
}

type tracker struct {
	mu   sync.Mutex
	last time.Time
	step Progress
}

func (t *tracker) update(e agent.Event) {
	t.mu.Lock()
	defer t.mu.Unlock()
	var op, subject string
	switch e.Type {
	case agent.EventTypeMessageChunk:
		op = "reply"
	case agent.EventTypeThoughtChunk:
		op = "think"
	case agent.EventTypeCompact:
		op = "compact"
	case agent.EventTypePlanUpdate, agent.EventTypeTodoUpdate:
		op = "plan"
	case agent.EventTypeToolCall, agent.EventTypeToolUpdate:
		call, ok := e.Data.(agent.ToolCall)
		if !ok {
			return
		}
		op, subject = toolStep(call)
		if agent.NativeToolOutcome(call.Status) != "" {
			op, subject = "working", ""
		}
	default:
		return
	}
	t.last = time.Now()
	t.step = Progress{Version: t.step.Version + 1, Operation: op, Subject: subject}
}

func (t *tracker) snapshot() *Progress {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.last.IsZero() {
		return nil
	}
	p := t.step
	p.IdleMS = time.Since(t.last).Milliseconds()
	return &p
}

func toolStep(call agent.ToolCall) (string, string) {
	op := string(call.Kind)
	var subject string
	if f := call.Activity; f != nil && f.SchemaVersion == 1 {
		op = f.Operation
		if f.Actions != nil && len(*f.Actions) == 1 {
			a := (*f.Actions)[0]
			switch a.Type {
			case "read", "list":
				op, subject = a.Type, a.Path
				if subject == "" {
					subject = a.Name
				}
			case "search":
				op, subject = a.Type, a.Query
			}
		}
		if op == "mcp" && f.Tool != nil {
			subject = f.Tool.Name
		}
	}
	if call.IsWriteOperation() {
		op = "file_change"
	}
	if subject == "" {
		switch op {
		case "read", "list", "file_change":
			if len(call.Locations) > 0 {
				subject = call.Locations[0].Path
			}
			if subject == "" {
				subject, _ = call.Meta["filePath"].(string)
			}
			if subject == "" {
				subject, _ = call.Meta["path"].(string)
			}
		case "search", "web_search":
			subject, _ = call.Meta["pattern"].(string)
			if subject == "" {
				subject, _ = call.Meta["query"].(string)
			}
		case "execute":
			command, _ := call.Meta["command"].(string)
			if fields := strings.Fields(command); len(fields) > 0 && !strings.ContainsAny(fields[0], "=$;|&()<>`'\"") {
				parts := strings.Split(strings.ReplaceAll(fields[0], "\\", "/"), "/")
				subject = parts[len(parts)-1]
			}
		}
	}
	chars := []rune(strings.Join(strings.Fields(subject), " "))
	if len(chars) > 512 {
		chars = append(chars[:511], '…')
	}
	return op, string(chars)
}

// Native permission prompts and forms must be reviewed on the executing device.
func ordinaryQuestion(call *agent.ToolCall) *agent.ToolCall {
	if call == nil || call.Meta["nativeInteraction"] != nil {
		return nil
	}
	var q struct {
		Questions []agent.AskUserQuestionItem `json:"questions"`
	}
	if raw, ok := call.Meta["questions"]; ok {
		data, err := json.Marshal(raw)
		if err != nil || json.Unmarshal(data, &q.Questions) != nil {
			return nil
		}
	} else if input, ok := call.Meta["input"].(string); ok {
		if json.Unmarshal([]byte(input), &q) != nil {
			return nil
		}
	}
	if len(q.Questions) == 0 {
		return nil
	}
	return &agent.ToolCall{CallID: call.CallID, Status: "running", Kind: agent.ToolKindAskUser, Meta: map[string]any{"questions": q.Questions}}
}
