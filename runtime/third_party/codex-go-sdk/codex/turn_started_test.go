package codex

import (
	"testing"

	"github.com/fanwenlin/codex-go-sdk/types"
)

func TestParseThreadEventKeepsStartedTurnID(t *testing.T) {
	event, err := parseThreadEvent(`{"type":"turn.started","threadId":"thread-1","turn":{"id":"turn-1"}}`)
	if err != nil {
		t.Fatalf("parseThreadEvent error = %v", err)
	}
	started, ok := event.(*types.TurnStartedEvent)
	if !ok {
		t.Fatalf("event = %T, want *types.TurnStartedEvent", event)
	}
	if started.Turn == nil || started.Turn.ID != "turn-1" {
		t.Fatalf("turn = %#v, want id turn-1", started.Turn)
	}
}
