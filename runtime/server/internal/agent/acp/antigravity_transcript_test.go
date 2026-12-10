package acp

import (
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"mindfs/server/internal/agent/types"
)

func TestAntigravityTurnReadsOnlyNewCompleteCheckpoints(t *testing.T) {
	path := filepath.Join(t.TempDir(), "transcript_full.jsonl")
	file, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	write := func(text string) {
		t.Helper()
		if _, err := file.WriteString(text); err != nil {
			t.Fatal(err)
		}
	}
	write(`{"step_index":1,"type":"CHECKPOINT","status":"DONE"}` + "\n")
	state := &sessionState{ID: "session"}
	turn := state.beginAntigravityTurn(path)
	var got []types.CompactNotice
	emit := func(u SessionUpdate) { got = append(got, u.Compact) }
	write(`{"step_index":2,"type":"USER_INPUT","content":"/compact"}` + "\n")
	write(`{"step_index":3,"type":"PLANNER_RESPONSE","content":"CHECKPOINT DONE"}` + "\n")
	write(`{"step_index":4,"type":"CHECKPOINT","status":"DONE","created_at":"unknown","content":"original`)
	turn.read(UpdateTypeMessageDone, emit)
	if len(got) != 0 {
		t.Fatal("old, ordinary or incomplete records generated a card", got)
	}
	write("\"}\n")
	turn.read(UpdateTypeMessageDone, emit)
	turn.read(UpdateTypeMessageDone, emit)
	if len(got) != 1 || got[0].ID != "agy:session:4" || got[0].Status != "completed" || got[0].Summary != "original" {
		t.Fatal(got)
	}
	// When the agent sends protocol events, its transcript supplies no second card.
	turn = state.beginAntigravityTurn(path)
	turn.read(UpdateTypeCompact, emit)
	write(`{"step_index":5,"type":"CHECKPOINT","status":"DONE"}` + "\n")
	turn.read(UpdateTypeMessageDone, emit)
	if len(got) != 1 {
		t.Fatal(got)
	}
}

func TestAntigravityCheckpointsReplayAtNativeTurnsAndLines(t *testing.T) {
	path := filepath.Join(t.TempDir(), "transcript_full.jsonl")
	transcript := strings.Join([]string{
		`{"type":"USER_INPUT","content":""}`,
		`{"step_index":0,"type":"USER_INPUT","content":"<USER_REQUEST>\nfirst\n</USER_REQUEST>\n<ADDITIONAL_METADATA>"}`,
		`{"step_index":1,"type":"PLANNER_RESPONSE","content":"前🌱"}`,
		`{"step_index":2,"type":"CHECKPOINT","status":"RUNNING"}`,
		`{"step_index":2,"type":"CHECKPOINT","status":"DONE","content":"resume\n<summary>\nexact summary\n</summary>\nfooter"}`,
		`{"step_index":3,"type":"PLANNER_RESPONSE","content":"after"}`,
		`{"step_index":4,"type":"USER_INPUT","content":"/compact"}`,
		`{"step_index":5,"type":"CHECKPOINT","status":"ERROR","error":"native reason"}`,
		`{"step_index":6,"type":"USER_INPUT","content":"next"}`,
		`{"step_index":7,"type":"PLANNER_RESPONSE","content":"end"}`,
		"",
	}, "\n")
	if err := os.WriteFile(path, []byte(transcript), 0600); err != nil {
		t.Fatal(err)
	}
	acpText := []types.ImportedExchange{
		{Role: "user", Content: "first"}, {Role: "agent", Content: "前🌱after"},
		{Role: "user", Content: "/compact"}, {Role: "user", Content: "next"}, {Role: "agent", Content: "end"},
	}
	for _, input := range [][]types.ImportedExchange{acpText, nil} {
		out := restoreAntigravityCheckpoints(path, "native", input)
		if len(out) != 6 || out[0].Content != "first" || out[1].Content != "前🌱after" || len(out[1].Aux) != 1 || len(out[3].Aux) != 1 {
			t.Fatalf("replayed timeline: %#v", out)
		}
		a, b := out[1].Aux[0], out[3].Aux[0]
		if a.Line != 1 || a.Column != 3 || a.Compact.ID != "agy:native:2" || a.Compact.Status != "completed" || a.Compact.Summary != "exact summary" {
			t.Fatalf("mid-turn checkpoint: %+v %+v", a, a.Compact)
		}
		if b.Line != 0 || b.Compact.Status != "failed" || b.Compact.Error == nil || *b.Compact.Error != "native reason" {
			t.Fatalf("text-free turn: %+v", b.Compact)
		}
		if again := restoreAntigravityCheckpoints(path, "native", out); !reflect.DeepEqual(out, again) {
			t.Fatal("replay duplicated a card already in the conversation")
		}
	}
	acpText[1].Aux = []types.ImportedExchangeAux{{Compact: &types.CompactNotice{ID: "from-acp", Status: "completed"}}}
	if got := restoreAntigravityCheckpoints(path, "native", acpText); !reflect.DeepEqual(got, acpText) {
		t.Fatal("protocol replay gained transcript cards")
	}
}

func TestAntigravityTranscriptUsesChildDataDirectory(t *testing.T) {
	home := t.TempDir()
	cmd := exec.Command("agy", "acp", "--gemini-dir=private", "--app_data_dir", "alternate")
	cmd.Env = []string{"HOME=" + home, "USERPROFILE=" + home}
	p := &Process{agyBrain: antigravityBrainDir(cmd)}
	if got, want := p.antigravityTranscript("one"), filepath.Join(home, "private", "alternate", "brain", "one", ".system_generated", "logs", "transcript_full.jsonl"); got != want {
		t.Fatalf("path = %q, want %q", got, want)
	}
	for _, id := range []string{"", ".", "..", "../other", `..\other`} {
		if p.antigravityTranscript(id) != "" {
			t.Fatalf("accepted session path %q", id)
		}
	}
}
