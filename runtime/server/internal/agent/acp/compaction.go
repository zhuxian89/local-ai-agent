package acp

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	sdk "github.com/coder/acp-go-sdk"
	"mindfs/server/internal/agent/types"
)

func (c *mindfsClient) readSessionUpdate(ctx context.Context, raw json.RawMessage) *sdk.RequestError {
	var header struct {
		SessionID string `json:"sessionId"`
		Update    struct {
			Kind string `json:"sessionUpdate"`
		} `json:"update"`
	}
	if err := json.Unmarshal(raw, &header); err != nil {
		return sdk.NewInvalidParams(map[string]any{"error": err.Error()})
	}
	kind := header.Update.Kind
	if kind == "compaction_update" || kind == "compaction_summary_chunk" {
		update, err := decodeCompaction(raw, kind)
		if err != nil {
			return sdk.NewInvalidParams(map[string]any{"error": err.Error()})
		}
		if handler := c.proc.getSessionUpdateHandler(header.SessionID); handler != nil {
			// ACP IDs are unique within a native session. A project conversation
			// can switch agents and contain several native sessions.
			update.ID = fmt.Sprintf("acp:%q:%q", header.SessionID, update.ID)
			handler(SessionUpdate{Type: UpdateTypeCompact, SessionID: header.SessionID, Compact: update})
		}
		return nil
	}
	var notification sdk.SessionNotification
	if err := json.Unmarshal(raw, &notification); err != nil {
		return sdk.NewInvalidParams(map[string]any{"error": err.Error()})
	}
	return clientError(c.SessionUpdate(ctx, notification))
}

func decodeCompaction(raw json.RawMessage, kind string) (types.CompactNotice, error) {
	var frame struct {
		Update struct {
			ID      string          `json:"compactionId"`
			Status  string          `json:"status"`
			Summary json.RawMessage `json:"summary"`
			Error   json.RawMessage `json:"error"`
			Content json.RawMessage `json:"content"`
		} `json:"update"`
	}
	if err := json.Unmarshal(raw, &frame); err != nil {
		return types.CompactNotice{}, err
	}
	u := frame.Update
	n := types.CompactNotice{ID: u.ID}
	if u.ID == "" {
		return n, errors.New("compactionId required")
	}
	if kind == "compaction_summary_chunk" {
		if !validSummaryBlock(u.Content) {
			return n, errors.New("compaction summary chunk requires content")
		}
		n.SummaryChunk = u.Content
		return n, nil
	}
	if u.Status == "" {
		return n, errors.New("compaction_update requires status")
	}
	n.Status = u.Status
	var blocks []json.RawMessage
	if u.Summary != nil && json.Unmarshal(u.Summary, &blocks) == nil {
		// ACP treats null and [] as a clear and skips unreadable optional blocks.
		n.Blocks = make([]json.RawMessage, 0, len(blocks))
		for _, block := range blocks {
			if validSummaryBlock(block) {
				n.Blocks = append(n.Blocks, block)
			}
		}
	}
	if u.Error != nil {
		var message string
		if json.Unmarshal(u.Error, &message) == nil {
			n.Error = &message
		}
	}
	return n, nil
}

func validSummaryBlock(raw json.RawMessage) bool {
	// The legacy SDK accepts null for required content fields. Validate the
	// fields the card renders while retaining the agent's original block.
	var block struct {
		Type                                   string
		Text, Data, MimeType, URI, Name, Title *string
		Resource                               *struct{ URI, Text, Blob *string }
	}
	if json.Unmarshal(raw, &block) != nil {
		return false
	}
	switch block.Type {
	case "text":
		return block.Text != nil
	case "image", "audio":
		return block.MimeType != nil && block.Data != nil
	case "resource_link":
		return block.URI != nil && block.Name != nil
	case "resource":
		return block.Resource != nil && block.Resource.URI != nil && (block.Resource.Text != nil || block.Resource.Blob != nil)
	}
	return false
}
