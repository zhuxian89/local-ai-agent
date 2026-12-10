package acp

import (
	"log"
	"strings"
	"time"
	"unicode/utf16"

	"mindfs/server/internal/agent/types"
)

type antigravityCheckpoint struct {
	notice *types.CompactNotice
	at     time.Time
	before string // visible planner text preceding the checkpoint in its turn
}

func restoreAntigravityCheckpoints(path, id string, exchanges []types.ImportedExchange) []types.ImportedExchange {
	if path == "" {
		return exchanges
	}
	for _, ex := range exchanges {
		for _, aux := range ex.Aux {
			if aux.Compact != nil {
				return exchanges // session/load already replayed protocol compaction events
			}
		}
	}
	turn := 0
	var before strings.Builder
	byTurn := make(map[int][]antigravityCheckpoint)
	notices := make(types.CompactNotices)
	// Some fresh AGY processes return a successful load with no replay frames.
	// In that case the transcript also supplies the text around its checkpoints.
	var native importCollector
	useNativeText := len(exchanges) == 0
	_, err := readAntigravitySteps(path, 0, func(step antigravityStep) {
		at, _ := time.Parse(time.RFC3339Nano, step.CreatedAt)
		switch step.Type {
		case "USER_INPUT":
			text := step.Content
			if request, wrapped := strings.CutPrefix(text, "<USER_REQUEST>\n"); wrapped {
				if end := strings.LastIndex(request, "\n</USER_REQUEST>"); end >= 0 {
					text = request[:end]
				}
			}
			if strings.TrimSpace(text) == "" {
				return // the ACP text replay has no exchange for this input
			}
			turn++
			before.Reset()
			if useNativeText {
				native.append("user", text, at)
			}
		case "PLANNER_RESPONSE":
			before.WriteString(strings.TrimSpace(step.Content))
			if useNativeText {
				native.append("agent", step.Content, at)
			}
		case "CHECKPOINT":
			if update, ok := step.checkpoint(id); ok {
				if notice, first := notices.Update(update); first {
					byTurn[turn] = append(byTurn[turn], antigravityCheckpoint{notice, at, before.String()})
				}
			}
		}
	})
	if err != nil {
		log.Printf("[agent/acp] antigravity transcript: %v", err)
	}
	if len(byTurn) == 0 {
		return exchanges
	}
	if useNativeText {
		exchanges = native.exchanges
	}
	turn = 0
	var out []types.ImportedExchange
	// A /compact turn can have no assistant text in the ACP replay.
	finishTurn := func() {
		if marks := byTurn[turn]; len(marks) != 0 {
			reply := types.ImportedExchange{Role: "agent", Timestamp: marks[0].at}
			out = append(out, withAntigravityCheckpoints(reply, marks))
		}
	}
	for _, ex := range exchanges {
		if ex.Role == "user" {
			finishTurn()
			turn++
		} else if marks := byTurn[turn]; len(marks) != 0 {
			ex = withAntigravityCheckpoints(ex, marks)
			delete(byTurn, turn)
		}
		out = append(out, ex)
	}
	finishTurn()
	return out
}

func withAntigravityCheckpoints(reply types.ImportedExchange, marks []antigravityCheckpoint) types.ImportedExchange {
	for _, mark := range marks {
		aux := types.ImportedExchangeAux{Compact: mark.notice}
		if prefix := mark.before; prefix != "" && strings.HasPrefix(reply.Content, prefix) {
			aux.Line = strings.Count(prefix, "\n") + 1
			// ACP joins adjacent planner replies, sometimes on the same line.
			// Keep the original exchange byte-for-byte for older saved sessions.
			if len(prefix) < len(reply.Content) && reply.Content[len(prefix)] != '\n' {
				for _, ch := range prefix[strings.LastIndexByte(prefix, '\n')+1:] {
					aux.Column += utf16.RuneLen(ch)
				}
			}
		}
		reply.Aux = append(reply.Aux, aux)
	}
	return reply
}
