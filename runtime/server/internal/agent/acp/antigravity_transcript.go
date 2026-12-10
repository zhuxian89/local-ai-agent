package acp

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"mindfs/server/internal/agent/types"
)

// AGY writes its native checkpoints to the full transcript even when its ACP
// server omits them from both session/prompt and session/load.
func antigravityBrainDir(cmd *exec.Cmd) string {
	homeKey := "HOME"
	if runtime.GOOS == "windows" {
		homeKey = "USERPROFILE"
	}
	var home string
	for _, entry := range cmd.Environ() {
		key, value, _ := strings.Cut(entry, "=")
		if key == homeKey || (runtime.GOOS == "windows" && strings.EqualFold(key, homeKey)) {
			home = value
		}
	}
	gemini, app := ".gemini", "antigravity-cli"
	for i := 1; i < len(cmd.Args); i++ {
		flag, value, inline := strings.Cut(cmd.Args[i], "=")
		switch flag {
		case "--gemini-dir", "--gemini_dir", "--app-data-dir", "--app_data_dir":
			if !inline && i+1 < len(cmd.Args) {
				i++
				value = cmd.Args[i]
			}
			if flag == "--gemini-dir" || flag == "--gemini_dir" {
				gemini = value
			} else {
				app = value
			}
		}
	}
	if !filepath.IsAbs(gemini) {
		if home == "" {
			return ""
		}
		gemini = filepath.Join(home, gemini)
	}
	return filepath.Join(gemini, app, "brain")
}

func (p *Process) antigravityTranscript(id string) string {
	if p.agyBrain == "" || !filepath.IsLocal(id) || id == "." || strings.ContainsAny(id, `/\`) {
		return ""
	}
	return filepath.Join(p.agyBrain, id, ".system_generated", "logs", "transcript_full.jsonl")
}

type antigravityStep struct {
	Index     *int    `json:"step_index"`
	Type      string  `json:"type"`
	Status    string  `json:"status"`
	Content   string  `json:"content"`
	Error     *string `json:"error"`
	CreatedAt string  `json:"created_at"`
}

func (s antigravityStep) checkpoint(id string) (types.CompactNotice, bool) {
	if s.Type != "CHECKPOINT" || s.Index == nil || *s.Index < 0 || s.Status == "" {
		return types.CompactNotice{}, false
	}
	status := s.Status
	switch status {
	case "DONE":
		status = "completed"
	case "GENERATING", "RUNNING":
		status = "in_progress"
	case "ERROR":
		status = "failed"
	case "CANCELED":
		status = "cancelled"
	}
	summary := s.Content
	// The checkpoint wraps its summary in resume instructions and repeats the
	// user's requests. Only unwrap the delimited summary on a typed checkpoint.
	if end := strings.LastIndex(summary, "\n</summary>"); end >= 0 {
		if start := strings.LastIndex(summary[:end], "\n<summary>\n"); start >= 0 {
			summary = strings.TrimSpace(summary[start+len("\n<summary>\n") : end])
		}
	}
	return types.CompactNotice{
		ID: fmt.Sprintf("agy:%s:%d", id, *s.Index), Status: status, Summary: summary, Error: s.Error,
	}, true
}

// Consume complete JSONL records only. A concurrent writer finishes a partial
// last line on the next read. A resumed live turn starts at the existing EOF.
func readAntigravitySteps(path string, offset int64, visit func(antigravityStep)) (int64, error) {
	f, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		return offset, nil
	}
	if err != nil {
		return offset, err
	}
	defer f.Close()
	if _, err := f.Seek(offset, io.SeekStart); err != nil {
		return offset, err
	}
	r := bufio.NewReader(f)
	for {
		line, err := r.ReadBytes('\n')
		if errors.Is(err, io.EOF) {
			return offset, nil
		}
		if err != nil {
			return offset, err
		}
		offset += int64(len(line))
		var step antigravityStep
		if err := json.Unmarshal(line, &step); err != nil {
			log.Printf("[agent/acp] antigravity transcript %s at byte %d: %v", path, offset-int64(len(line)), err)
			continue
		}
		visit(step)
	}
}

type antigravityTurn struct {
	path, id string
	mu       sync.Mutex
	offset   int64
	nextRead time.Time
	protocol bool
}

func (s *sessionState) beginAntigravityTurn(path string) *antigravityTurn {
	if path == "" {
		return nil
	}
	turn := &antigravityTurn{path: path, id: string(s.ID)}
	info, err := os.Stat(path)
	if err == nil {
		turn.offset = info.Size()
	} else if !errors.Is(err, os.ErrNotExist) {
		log.Printf("[agent/acp] antigravity transcript: %v", err)
		return nil
	}
	s.mu.Lock()
	s.agyTurn = turn
	s.mu.Unlock()
	return turn
}

// Look for new checkpoints before forwarding the next agent output and once
// at the prompt response. No timer runs while the agent or session is idle.
func (t *antigravityTurn) read(updateType UpdateType, emit sessionUpdateHandler) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if updateType == UpdateTypeCompact {
		t.protocol = true
	}
	if t.protocol || emit == nil {
		return
	}
	now := time.Now()
	if updateType != UpdateTypeMessageDone && now.Before(t.nextRead) {
		return
	}
	t.nextRead = now.Add(250 * time.Millisecond)
	offset, err := readAntigravitySteps(t.path, t.offset, func(step antigravityStep) {
		if notice, ok := step.checkpoint(t.id); ok {
			emit(SessionUpdate{Type: UpdateTypeCompact, SessionID: t.id, Compact: notice})
		}
	})
	t.offset = offset
	if err != nil {
		log.Printf("[agent/acp] antigravity transcript: %v", err)
	}
}
