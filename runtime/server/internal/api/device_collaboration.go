package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	agenttypes "mindfs/server/internal/agent/types"
	"mindfs/server/internal/api/usecase"
	"mindfs/server/internal/config"
	"mindfs/server/internal/device"
	"mindfs/server/internal/session"
)

type deviceBrowserKey struct{}

func deviceBrowser(r *http.Request) string {
	if isLocalIDEAccess(r) {
		return "local"
	}
	if ref := r.Header.Get("X-MindFS-Device-Browser"); len(ref) == 64 {
		return ref
	}
	return ""
}

func (h *WSHandler) InitDevices(ctx context.Context) error {
	s := h.AppContext
	dir, err := config.MindFSConfigDir()
	if err != nil {
		return err
	}
	d, err := device.Open(ctx, dir)
	if err != nil {
		return err
	}
	d.Manager = s.GetSessionManager
	d.Roots = s.ListRoots
	d.Notify = func(chat device.Chat, id string) {
		hub := s.GetSessionStreamHub()
		for _, clientID := range hub.GetSessionClientIDs(chat.Key, false) {
			hub.SendToClient(clientID, WSResponse{Type: "session.device", Payload: map[string]any{"root_id": chat.Root, "session_key": chat.Key, "request_id": id}})
		}
	}
	d.OnFinish = h.onDeviceActivityFinished
	d.Answer = func(ctx context.Context, root, key, agent, toolID string, answers map[string]string) error {
		uc := usecase.Service{Registry: s}
		if err := uc.AnswerQuestion(ctx, usecase.AnswerQuestionInput{RootID: root, SessionKey: key, Agent: agent, ToolUseID: toolID, Answers: answers}); err != nil {
			return err
		}
		h.broadcastAnsweredQuestion(ctx, root, key, toolID)
		return nil
	}
	d.Run = h.runDeviceJob
	d.Cancel = func(ctx context.Context, root, key, id string) error {
		return (&usecase.Service{Registry: s}).CancelSessionTurn(ctx, usecase.CancelSessionTurnInput{RootID: root, Key: key, DeviceRequestID: id})
	}
	s.Devices = d
	return nil
}

func (h *HTTPHandler) devices(w http.ResponseWriter, r *http.Request) {
	var err error
	q := r.URL.Query()
	chat := device.Chat{Root: q.Get("root_id"), Key: q.Get("session_key")}
	if r.Method == http.MethodPost {
		var p device.Request
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&p) != nil || chat.Key == "" || chat.Root == "" {
			respondError(w, 400, errors.New("无效的协作请求"))
			return
		}
		if err = h.AppContext.Devices.Control(r.Context(), deviceBrowser(r), chat, p); err != nil {
			respondError(w, 409, err)
			return
		}
		respondJSON(w, 200, struct{}{})
		return
	}
	if q.Has("overview") {
		h.computers(w, r)
		return
	}
	if q.Has("activity") {
		items, err := h.AppContext.Devices.Activities(r.Context(), deviceBrowser(r), chat, q.Get("request_id"))
		if err != nil {
			respondError(w, 503, err)
			return
		}
		respondJSON(w, 200, map[string]any{"items": items, "now": time.Now().UnixMilli()})
		return
	}
	items, err := h.AppContext.Devices.Preview(r.Context(), deviceBrowser(r), chat)
	if err != nil {
		respondError(w, 503, err)
		return
	}
	respondJSON(w, 200, items)
}

func (h *HTTPHandler) checkDeviceMention(w http.ResponseWriter, r *http.Request) {
	var in struct{ Text string }
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&in); err != nil {
		respondError(w, 400, err)
		return
	}
	matches, err := h.AppContext.Devices.ResolveMentions(r.Context(), deviceBrowser(r), in.Text)
	if err != nil {
		respondError(w, 409, err)
		return
	}
	respondJSON(w, 200, map[string]bool{"matched": len(matches) > 0})
}

func (h *HTTPHandler) deviceSettings(w http.ResponseWriter, r *http.Request) {
	s := h.AppContext
	browser := deviceBrowser(r)
	if r.Method == "GET" {
		cfg, err := s.Devices.Settings(r.Context(), browser)
		if err != nil {
			respondError(w, 503, err)
			return
		}
		projects := []map[string]string{}
		for _, root := range s.ListRoots() {
			projects = append(projects, map[string]string{"id": root.ID, "name": root.Name})
		}
		respondJSON(w, 200, map[string]any{"settings": cfg, "projects": projects})
		return
	}
	var cfg device.Settings
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384)).Decode(&cfg); err != nil {
		respondError(w, 400, err)
		return
	}
	project := ""
	if cfg.Enabled {
		if _, ok := s.Agents.Config().GetAgent(cfg.Agent); !ok {
			respondError(w, 400, errors.New("请选择已配置的 Agent"))
			return
		}
		root, err := s.GetRoot(cfg.Root)
		if err != nil {
			respondError(w, 400, err)
			return
		}
		project = root.Name
	}
	if err := s.Devices.Configure(r.Context(), browser, project, cfg); err != nil {
		respondError(w, 400, err)
		return
	}
	respondJSON(w, 200, cfg)
}

func (s *AppContext) beginDeviceTurn(ctx context.Context, job sessionMessageJob) (*device.Turn, error) {
	if s.Devices == nil || job.SessionType == session.TypeCommand || job.Browser == "" || job.ClientCtx.Consult != nil {
		return nil, nil
	}
	mgr, err := s.GetSessionManager(job.RootID)
	if err != nil {
		return nil, err
	}
	meta, err := mgr.GetMeta(job.Key)
	if err != nil {
		return nil, err
	}
	if meta.Source == session.SourceDevice || session.IsCollabSource(meta.Source) {
		return nil, nil
	}
	content := job.User.Content
	if job.User.Hidden {
		content = ""
	}
	return s.Devices.Begin(ctx, job.Browser, device.Chat{Root: job.RootID, Key: job.Key}, content)
}

func (h *WSHandler) runDeviceJob(ctx context.Context, j device.Job) device.Result {
	s := h.AppContext
	if s.Prober != nil {
		if st, ok := s.Prober.GetStatus(j.Agent); ok && !st.Available && !st.ProbePending {
			return device.Result{Status: "failed", Reply: j.Agent + " 不可用 " + st.Error}
		}
	}
	mgr, err := s.GetSessionManager(j.Root)
	if err != nil {
		return device.Result{Status: "failed", Reply: err.Error()}
	}
	meta, err := mgr.GetMeta(j.Key)
	if err != nil {
		return device.Result{Status: "failed", Reply: err.Error()}
	}
	uc := usecase.Service{Registry: s}
	var seq int
	started := false
	stamp := time.Now().UTC()
	err = uc.SendMessage(ctx, usecase.SendMessageInput{
		RootID: j.Root, Key: j.Key, Content: j.Message,
		Agent: j.Agent, Model: j.Model, Mode: j.Mode, Effort: j.Effort, FastService: j.Fast,
		DeviceRequestID: j.ID, ExplicitRuntimeOptions: true, ReturnErrorOnCancel: true, OnRegistered: j.Ready,
		UserTimestamp: stamp,
		OnStart: func(start usecase.MessageStart) {
			started = true
			seq = start.BaseExchangeSeq + 2
			s.SetSessionPendingReply(j.Root, j.Key, meta.Name)
			s.BroadcastSessionMetaUpdated(j.Root, meta)
			s.BroadcastSessionUserMessageAt(j.Root, j.Key, meta.Type, meta.Name, j.Agent, start.Model, j.Mode, j.Effort, j.Fast, false, j.Message, stamp, start.BaseExchangeSeq)
		},
		OnUpdate: func(event agenttypes.Event) { j.Progress(event); s.BroadcastSessionUpdate(j.Root, j.Key, event) },
	})
	if started {
		if err != nil && !errors.Is(err, context.Canceled) {
			s.BroadcastSessionError(j.Root, j.Key, err.Error())
		}
		s.BroadcastSessionDone(j.Root, j.Key, "")
		h.startNextQueuedSessionMessage(j.Root, j.Key)
	}
	switch {
	case errors.Is(err, usecase.ErrDeviceTargetBusy):
		return device.Result{Status: "target_busy", Reply: "远端会话正忙，请稍后再试"}
	case errors.Is(err, context.Canceled):
		return device.Result{Status: "cancelled"}
	case err != nil:
		return device.Result{Status: "failed", Reply: err.Error()}
	}
	end, err := mgr.Get(ctx, j.Key, seq-1)
	if err != nil {
		return device.Result{Status: "failed", Reply: err.Error()}
	}
	for _, msg := range end.Exchanges {
		if msg.Seq == seq && msg.Role == "agent" {
			return device.Result{Status: "completed", Reply: msg.Content}
		}
	}
	return device.Result{Status: "failed", Reply: "远端未生成本轮回复"}
}
