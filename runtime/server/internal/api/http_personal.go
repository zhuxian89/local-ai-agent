package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"mindfs/server/internal/preferences"
)

func (h *HTTPHandler) personalTools(w http.ResponseWriter, r *http.Request) {
	prefs := h.AppContext.GetPreferences()
	if prefs == nil {
		respondError(w, 503, errors.New("偏好设置不可用"))
		return
	}
	root, err := h.AppContext.GetRoot(r.URL.Query().Get("root"))
	if err != nil {
		respondError(w, 404, err)
		return
	}
	if r.Method == http.MethodPut {
		var req struct {
			Kind   string                    `json:"kind"`
			Tool   *preferences.PersonalTool `json:"tool"`
			Remove bool                      `json:"remove"`
		}
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		dec.DisallowUnknownFields()
		if dec.Decode(&req) != nil || (req.Tool == nil) != req.Remove {
			respondError(w, 400, errors.New("无效的工具设置"))
			return
		}
		if err := prefs.SetTool(root.ID, req.Kind, req.Tool); err != nil {
			respondError(w, 400, err)
			return
		}
	}
	w.Header().Set("Cache-Control", "no-store")
	respondJSON(w, 200, map[string]any{"items": prefs.Tools(root.ID)})
}

// Run a single, explicitly requested analysis in an isolated, read-only Agent session.
func (h *HTTPHandler) personalAnalysis(w http.ResponseWriter, r *http.Request) {
	var req agentConnectionRequest
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 24<<10)).Decode(&req) != nil ||
		strings.TrimSpace(req.Agent) == "" || strings.TrimSpace(req.Message) == "" || len(req.Message) > 16000 {
		respondError(w, 400, errors.New("请选择 Agent 并检查分析内容长度"))
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 90*time.Second)
	defer cancel()
	req.readOnly = true
	sess, cleanup, err := h.openConnectionSession(ctx, req)
	if err != nil {
		respondError(w, 502, err)
		return
	}
	defer cleanup()
	out, err := runAgentText(ctx, sess, req.Message, nil)
	if err != nil {
		respondError(w, 502, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	respondJSON(w, 200, map[string]string{"text": out})
}
