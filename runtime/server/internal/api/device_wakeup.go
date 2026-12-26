package api

import (
	"context"
	"fmt"
	"log"
	"strings"
	"time"

	"mindfs/server/internal/api/usecase"
	"mindfs/server/internal/device"
	"mindfs/server/internal/session"
)

const (
	maxDeviceAutoWakes       = 5
	maxDeviceWakeupReplySize = 24000
)

// Replies wait behind user messages under the same lock as the normal queue.
// Only unprocessed replies are retained. The session owns the model and settings.
type deviceReplyBatch struct {
	browser string
	items   []device.Activity
}

func (h *StreamHub) enqueueDeviceReply(chat device.Chat, browser string, a device.Activity) {
	h.mu.Lock()
	defer h.mu.Unlock()
	state := h.ensurePendingSessionLocked(chat.Key)
	if state.QueueFrozen || (state.RootID != "" && state.RootID != chat.Root) {
		return
	}
	state.RootID = chat.Root
	batch := &state.deviceReplies
	batch.browser = browser
	for i, item := range batch.items {
		if item.ID == a.ID {
			batch.items[i] = a
			return
		}
	}
	batch.items = append(batch.items, a)
}

func (h *StreamHub) reserveDeviceReplies(chat device.Chat) deviceReplyBatch {
	h.mu.Lock()
	defer h.mu.Unlock()
	state := h.pendingSessions[chat.Key]
	if state == nil || state.RootID != chat.Root || state.Active || state.QueueFrozen ||
		len(state.Queue) > 0 || len(state.deviceReplies.items) == 0 {
		return deviceReplyBatch{}
	}
	batch := state.deviceReplies
	state.deviceReplies = deviceReplyBatch{}
	delete(h.completed, chat.Key)
	state.Active = true
	state.UpdatedAt = time.Now().UTC()
	return batch
}

func (h *WSHandler) onDeviceActivityFinished(chat device.Chat, browser string, a device.Activity) {
	if a.Status == "cancelled" {
		return
	}
	h.AppContext.GetSessionStreamHub().enqueueDeviceReply(chat, browser, a)
	h.tryStartDeviceWakeup(chat)
}

func (h *WSHandler) tryStartDeviceWakeup(chat device.Chat) {
	hub := h.AppContext.GetSessionStreamHub()
	batch := hub.reserveDeviceReplies(chat)
	if len(batch.items) == 0 {
		return
	}
	job, err := h.deviceWakeupJob(chat, batch)
	if err != nil {
		log.Printf("[devices] 无法自动续写 root=%s session=%s err=%v", chat.Root, chat.Key, err)
		hub.ClearSessionPending(chat.Key)
		h.startNextQueuedSessionMessage(chat.Root, chat.Key)
		return
	}
	go h.runSessionMessage(job)
}

func (h *WSHandler) deviceWakeupJob(chat device.Chat, batch deviceReplyBatch) (sessionMessageJob, error) {
	ctx := context.Background()
	uc := usecase.Service{Registry: h.AppContext}
	current, err := uc.GetSession(ctx, usecase.GetSessionInput{RootID: chat.Root, Key: chat.Key})
	if err != nil {
		return sessionMessageJob{}, err
	}
	if current.Type == session.TypeCommand || current.Source == session.SourceDevice || session.IsCollabSource(current.Source) {
		return sessionMessageJob{}, fmt.Errorf("此会话不支持设备续写")
	}
	var wakes int
	for i := len(current.Exchanges) - 1; i >= 0; i-- {
		ex := current.Exchanges[i]
		if ex.Role != "user" {
			continue
		}
		if !ex.Hidden {
			break
		}
		wakes++
		if wakes >= maxDeviceAutoWakes {
			return sessionMessageJob{}, fmt.Errorf("已连续自动续写 %d 次", wakes)
		}
	}
	agent := session.InferAgentFromSession(current)
	if agent == "" {
		return sessionMessageJob{}, fmt.Errorf("会话缺少 Agent")
	}
	var running []string
	if h.AppContext.Devices != nil {
		running, err = h.AppContext.Devices.PendingTargets(ctx, chat)
		if err != nil {
			log.Printf("[devices] 读取其他设备进度失败 root=%s session=%s err=%v", chat.Root, chat.Key, err)
		}
	}
	// The timeline places remote replies before the turn that consumes them.
	stamp := time.Now().UTC()
	for _, a := range batch.items {
		if stamp.UnixMilli() <= a.Finished {
			stamp = time.UnixMilli(a.Finished + 1).UTC()
		}
	}
	return sessionMessageJob{
		Browser:         batch.browser,
		RootID:          chat.Root,
		Key:             chat.Key,
		RuntimeRootPath: sessionRuntimeRootPath(current),
		SessionType:     current.Type,
		SessionName:     current.Name,
		Shell:           current.Shell,
		RequestID:       "device-wakeup-" + batch.items[len(batch.items)-1].ID,
		User: PendingUserMessage{
			Agent:        agent,
			Model:        current.Model,
			PlanMode:     current.PlanMode,
			Mode:         session.InferModeFromSession(current),
			Effort:       session.InferEffortFromSession(current),
			FastService:  session.InferFastServiceFromSession(current),
			ContextLimit: session.SessionContextLimit(current),
			Content:      buildDeviceWakeupPrompt(batch.items, running),
			Timestamp:    stamp,
			Hidden:       true,
		},
	}, nil
}

func buildDeviceWakeupPrompt(activities []device.Activity, stillRunning []string) string {
	var b strings.Builder
	b.WriteString("[设备协作回信] 以下远端设备已完成任务并送达回信。请直接结合本会话上下文继续分析并向用户汇报结论（不要重复派发同一任务，也不要让用户再发送「分析回信」）：\n")
	for _, a := range activities {
		b.WriteString("\n- 设备：")
		b.WriteString(a.Name)
		if a.Project != "" {
			b.WriteString("（项目：")
			b.WriteString(a.Project)
			b.WriteString("）")
		}
		b.WriteString(fmt.Sprintf("，请求ID：%s，状态：%s\n", a.ID, a.Status))
		if strings.TrimSpace(a.Task) != "" {
			b.WriteString("  任务：")
			b.WriteString(strings.TrimSpace(a.Task))
			b.WriteString("\n")
		}
		reply := strings.TrimSpace(a.Reply)
		if reply != "" {
			if len(reply) > maxDeviceWakeupReplySize {
				reply = truncateUTF8(reply, maxDeviceWakeupReplySize) + "\n…（回信较长已截断，如需全文可调用 ask_device 仅传 request_id 读取）"
			}
			b.WriteString("  回信：\n")
			b.WriteString(reply)
			b.WriteString("\n")
		}
	}
	if len(stillRunning) > 0 {
		b.WriteString("\n仍在后台运行的其他设备：")
		b.WriteString(strings.Join(stillRunning, "、"))
		b.WriteString("（完成后同样会自动唤醒你继续汇总，目前可先分析已返回的结果，无需轮询）。\n")
	}
	return b.String()
}

func truncateUTF8(s string, maxBytes int) string {
	if len(s) <= maxBytes {
		return s
	}
	for maxBytes > 0 && (s[maxBytes]&0xc0) == 0x80 {
		maxBytes--
	}
	return s[:maxBytes]
}
