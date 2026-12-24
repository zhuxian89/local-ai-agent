// Package acp provides ACP-based agent process implementation.
// All supported agents are accessed through ACP.
package acp

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"os"
	"os/exec"
	"regexp"
	"strings"
	"sync"
	"time"

	types "mindfs/server/internal/agent/types"

	acp "github.com/coder/acp-go-sdk"
)

type processTree interface {
	Kill() error
	Close() error
}

// Process manages an agent process using ACP.
// This implementation works with any ACP-compatible agent:
// - claude (via claude-code-acp wrapper)
// - gemini (via --experimental-acp flag)
// - codex (via codex-acp wrapper)
type Process struct {
	agentName  string
	cmd        *exec.Cmd
	conn       *acp.Connection
	client     *mindfsClient
	waitCh     chan struct{}
	waitErr    error
	cleanupErr error
	tree       processTree
	agyBrain   string

	mu            sync.RWMutex
	sessions      map[string]*sessionState // sessionKey -> state
	sessionsByID  map[string]*sessionState // ACP session id -> state
	capability    CapabilitySnapshot
	models        *acp.SessionModelState
	modes         *acp.SessionModeState
	configOptions []acp.SessionConfigOption
	commands      []acp.AvailableCommand
	stderrHint    stderrHintState
	activePrompt  activePromptState
}

type CapabilitySnapshot struct {
	PromptSupportsAudio   bool
	PromptSupportsImage   bool
	PromptSupportsContext bool
	SupportsSessionClose  bool
	SupportsSessionResume bool
	SupportsHTTPMCP       bool
}

type stderrHintState struct {
	mu            sync.Mutex
	expectMessage bool
	message       string
	messageAt     time.Time
}

type activePromptState struct {
	mu     sync.Mutex
	id     int64
	cancel context.CancelFunc
}

var stderrMessagePattern = regexp.MustCompile(`"message"\s*:\s*"([^"]+)"`)

type sessionState struct {
	ID                acp.SessionId
	readOnly          bool
	models            *acp.SessionModelState
	modes             *acp.SessionModeState
	configOptions     []acp.SessionConfigOption
	commands          []acp.AvailableCommand
	contextWindow     types.ContextWindow
	turnContextWindow types.ContextWindow
	onUpdate          func(SessionUpdate)
	agyTurn           *antigravityTurn
	mu                sync.RWMutex
}

func (s *sessionState) setReadOnly(readOnly bool) {
	s.mu.Lock()
	s.readOnly = readOnly
	s.mu.Unlock()
}

func (s *sessionState) isReadOnly() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.readOnly
}

type qwenSlashCommandNotification struct {
	SessionID   string `json:"sessionId"`
	Command     string `json:"command"`
	MessageType string `json:"messageType"`
	Message     string `json:"message"`
}

type sessionUpdateHandler func(SessionUpdate)

func (s *sessionState) setOnUpdate(onUpdate func(SessionUpdate)) {
	s.mu.Lock()
	s.onUpdate = onUpdate
	s.mu.Unlock()
}

func (s *sessionState) getOnUpdate() func(SessionUpdate) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if turn, handler := s.agyTurn, s.onUpdate; turn != nil && handler != nil {
		return func(update SessionUpdate) {
			turn.read(update.Type, handler)
			handler(update)
		}
	}
	return s.onUpdate
}

func (s *sessionState) setModels(models *acp.SessionModelState) {
	s.mu.Lock()
	s.models = models
	s.mu.Unlock()
}

func (s *sessionState) getModels() *acp.SessionModelState {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.models
}

func (s *sessionState) setModes(modes *acp.SessionModeState) {
	s.mu.Lock()
	s.modes = modes
	s.mu.Unlock()
}

func (s *sessionState) getModes() *acp.SessionModeState {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.modes
}

func (s *sessionState) setConfigOptions(options []acp.SessionConfigOption) {
	s.mu.Lock()
	s.configOptions = cloneConfigOptions(options)
	s.mu.Unlock()
}

func (s *sessionState) getConfigOptions() []acp.SessionConfigOption {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return cloneConfigOptions(s.configOptions)
}

func (s *sessionState) setCommands(commands []acp.AvailableCommand) {
	s.mu.Lock()
	if len(commands) == 0 {
		s.commands = nil
	} else {
		s.commands = append([]acp.AvailableCommand(nil), commands...)
	}
	s.mu.Unlock()
}

func (s *sessionState) getCommands() []acp.AvailableCommand {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if len(s.commands) == 0 {
		return nil
	}
	return append([]acp.AvailableCommand(nil), s.commands...)
}

func (s *sessionState) recordContextWindow(contextWindow types.ContextWindow) {
	s.mu.Lock()
	s.contextWindow = contextWindow
	s.turnContextWindow = contextWindow
	s.mu.Unlock()
}

func (s *sessionState) resetTurnContextWindow() {
	s.mu.Lock()
	s.turnContextWindow = types.ContextWindow{}
	s.mu.Unlock()
}

func (s *sessionState) getContextWindow() types.ContextWindow {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.contextWindow
}

func (s *sessionState) getTurnContextWindow() types.ContextWindow {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.turnContextWindow
}

// SessionUpdate is the internal session update type.
type SessionUpdate struct {
	Type          UpdateType
	SessionID     string
	Raw           acp.SessionUpdate
	ContextWindow types.ContextWindow
	Compact       types.CompactNotice
}

// UpdateType defines the type of session update.
type UpdateType string

const (
	UpdateTypeMessageChunk UpdateType = "message_chunk"
	UpdateTypeUserMessage  UpdateType = "user_message_chunk"
	UpdateTypeThoughtChunk UpdateType = "thought_chunk"
	UpdateTypeToolCall     UpdateType = "tool_call"
	UpdateTypeToolUpdate   UpdateType = "tool_update"
	UpdateTypePlan         UpdateType = "plan_update"
	UpdateTypeCompact      UpdateType = "compact_notice"
	UpdateTypeMessageDone  UpdateType = "message_done"
)

// mindfsClient implements acp.Client interface
type mindfsClient struct {
	proc *Process
}

func (p *Process) agentLabel() string {
	if p == nil || p.agentName == "" {
		return "unknown"
	}
	return p.agentName
}

func (p *Process) getSessionUpdateHandler(sessionID string) sessionUpdateHandler {
	session := p.getSessionByID(sessionID)
	if session == nil {
		return nil
	}
	return session.getOnUpdate()
}

func (c *mindfsClient) SessionUpdate(ctx context.Context, params acp.SessionNotification) error {
	session := c.proc.getSessionByID(string(params.SessionId))
	if session == nil {
		return nil
	}

	internalUpdate := wrapSessionUpdate(string(params.SessionId), params.Update)
	handled := false
	if params.Update.AvailableCommandsUpdate != nil {
		handled = true
		session.setCommands(params.Update.AvailableCommandsUpdate.AvailableCommands)
		c.proc.mu.Lock()
		c.proc.commands = append([]acp.AvailableCommand(nil), params.Update.AvailableCommandsUpdate.AvailableCommands...)
		c.proc.mu.Unlock()
	}
	if params.Update.CurrentModeUpdate != nil {
		handled = true
		current := params.Update.CurrentModeUpdate.CurrentModeId
		if state := session.getModes(); state != nil {
			state.CurrentModeId = current
			session.setModes(state)
			c.proc.mu.Lock()
			c.proc.modes = state
			c.proc.mu.Unlock()
		}
	}
	if params.Update.ConfigOptionUpdate != nil {
		handled = true
		session.setConfigOptions(params.Update.ConfigOptionUpdate.ConfigOptions)
		c.proc.mu.Lock()
		c.proc.configOptions = cloneConfigOptions(params.Update.ConfigOptionUpdate.ConfigOptions)
		c.proc.mu.Unlock()
	}
	if params.Update.UsageUpdate != nil {
		handled = true
		if window, ok := parseACPUsageUpdate(params.Update.UsageUpdate); ok {
			session.recordContextWindow(window)
		}
	}
	if params.Update.SessionInfoUpdate != nil {
		handled = true
	}

	if internalUpdate.Type != "" {
		if handler := session.getOnUpdate(); handler != nil {
			handler(internalUpdate)
		}
	} else if !handled {
		raw, _ := json.Marshal(params.Update)
		log.Printf("[agent/acp] unhandled raw=%s", string(raw))
	}
	return nil
}

func parseACPUsageUpdate(update *acp.SessionUsageUpdate) (types.ContextWindow, bool) {
	if update == nil || update.Used < 0 || update.Size <= 0 {
		return types.ContextWindow{}, false
	}
	return types.ContextWindow{
		TotalTokens:        update.Used,
		ModelContextWindow: update.Size,
	}, true
}

func (c *mindfsClient) RequestPermission(ctx context.Context, params acp.RequestPermissionRequest) (acp.RequestPermissionResponse, error) {
	session := c.proc.getSessionByID(string(params.SessionId))
	readOnly := session != nil && session.isReadOnly()
	// Emit a synthetic tool_call update for permission-gated operations so upper
	// layers can track tool execution and associate file paths immediately.
	if session != nil {
		if handler := session.getOnUpdate(); handler != nil {
			toolCall := &acp.SessionUpdateToolCall{
				Content:    params.ToolCall.Content,
				Locations:  params.ToolCall.Locations,
				RawInput:   params.ToolCall.RawInput,
				RawOutput:  params.ToolCall.RawOutput,
				Title:      "",
				ToolCallId: params.ToolCall.ToolCallId,
				Status:     acp.ToolCallStatusPending,
			}
			if params.ToolCall.Title != nil {
				toolCall.Title = *params.ToolCall.Title
			}
			if params.ToolCall.Kind != nil {
				toolCall.Kind = *params.ToolCall.Kind
			} else {
				toolCall.Kind = acp.ToolKindOther
			}
			if params.ToolCall.Status != nil {
				toolCall.Status = *params.ToolCall.Status
			}
			handler(SessionUpdate{
				Type:      UpdateTypeToolCall,
				SessionID: string(params.SessionId),
				Raw: acp.SessionUpdate{
					ToolCall: toolCall,
				},
			})
		}
	}
	return acp.RequestPermissionResponse{
		Outcome: selectACPPermissionOutcome(readOnly, params.ToolCall.Kind, params.Options),
	}, nil
}

func isACPReadOnlySafeKind(kind *acp.ToolKind) bool {
	if kind == nil {
		return false
	}
	switch *kind {
	case acp.ToolKindRead, acp.ToolKindSearch, acp.ToolKindThink, acp.ToolKindFetch:
		return true
	default:
		return false
	}
}

func selectACPPermissionOutcome(readOnly bool, toolKind *acp.ToolKind, options []acp.PermissionOption) acp.RequestPermissionOutcome {
	if readOnly && !isACPReadOnlySafeKind(toolKind) {
		for _, opt := range options {
			if opt.Kind == acp.PermissionOptionKindRejectOnce {
				return acp.RequestPermissionOutcome{
					Selected: &acp.RequestPermissionOutcomeSelected{OptionId: opt.OptionId},
				}
			}
		}
		for _, opt := range options {
			if opt.Kind == acp.PermissionOptionKindRejectAlways {
				return acp.RequestPermissionOutcome{
					Selected: &acp.RequestPermissionOutcomeSelected{OptionId: opt.OptionId},
				}
			}
		}
		return acp.RequestPermissionOutcome{
			Cancelled: &acp.RequestPermissionOutcomeCancelled{},
		}
	}
	for _, opt := range options {
		if opt.Kind == acp.PermissionOptionKindAllowOnce || opt.Kind == acp.PermissionOptionKindAllowAlways {
			return acp.RequestPermissionOutcome{
				Selected: &acp.RequestPermissionOutcomeSelected{OptionId: opt.OptionId},
			}
		}
	}
	if len(options) > 0 {
		return acp.RequestPermissionOutcome{
			Selected: &acp.RequestPermissionOutcomeSelected{OptionId: options[0].OptionId},
		}
	}
	return acp.RequestPermissionOutcome{
		Cancelled: &acp.RequestPermissionOutcomeCancelled{},
	}
}

func (c *mindfsClient) ReadTextFile(ctx context.Context, params acp.ReadTextFileRequest) (acp.ReadTextFileResponse, error) {
	// Agent handles file operations itself
	return acp.ReadTextFileResponse{Content: ""}, nil
}

func (c *mindfsClient) WriteTextFile(ctx context.Context, params acp.WriteTextFileRequest) (acp.WriteTextFileResponse, error) {
	if sess := c.proc.getSessionByID(string(params.SessionId)); sess != nil && sess.isReadOnly() {
		return acp.WriteTextFileResponse{}, errors.New("read-only session cannot write files")
	}
	return acp.WriteTextFileResponse{}, nil
}

func (c *mindfsClient) CreateTerminal(ctx context.Context, params acp.CreateTerminalRequest) (acp.CreateTerminalResponse, error) {
	if sess := c.proc.getSessionByID(string(params.SessionId)); sess != nil && sess.isReadOnly() {
		return acp.CreateTerminalResponse{}, errors.New("read-only session cannot create terminal")
	}
	return acp.CreateTerminalResponse{}, nil
}

func (c *mindfsClient) TerminalOutput(ctx context.Context, params acp.TerminalOutputRequest) (acp.TerminalOutputResponse, error) {
	return acp.TerminalOutputResponse{}, nil
}

func (c *mindfsClient) ReleaseTerminal(ctx context.Context, params acp.ReleaseTerminalRequest) (acp.ReleaseTerminalResponse, error) {
	return acp.ReleaseTerminalResponse{}, nil
}

func (c *mindfsClient) WaitForTerminalExit(ctx context.Context, params acp.WaitForTerminalExitRequest) (acp.WaitForTerminalExitResponse, error) {
	return acp.WaitForTerminalExitResponse{}, nil
}

func (c *mindfsClient) KillTerminal(ctx context.Context, params acp.KillTerminalRequest) (acp.KillTerminalResponse, error) {
	return acp.KillTerminalResponse{}, nil
}

func (c *mindfsClient) HandleExtensionMethod(_ context.Context, method string, params json.RawMessage) (any, error) {
	switch method {
	case "_qwencode/slash_command":
		return nil, c.handleQwenSlashCommandNotification(params)
	default:
		return nil, acp.NewMethodNotFound(method)
	}
}

func (c *mindfsClient) handleQwenSlashCommandNotification(params json.RawMessage) error {
	var notif qwenSlashCommandNotification
	if err := json.Unmarshal(params, &notif); err != nil {
		return acp.NewInvalidParams(map[string]any{"error": err.Error()})
	}
	if strings.TrimSpace(notif.SessionID) == "" {
		return acp.NewInvalidParams(map[string]any{"error": "sessionId required"})
	}
	handler := c.proc.getSessionUpdateHandler(notif.SessionID)
	if handler == nil {
		return nil
	}
	content := notif.Message
	if content == "" {
		return nil
	}
	log.Printf("[agent/acp] ext.notification agent=%s method=_qwencode/slash_command session_id=%s command=%q message_type=%s", c.proc.agentLabel(), notif.SessionID, notif.Command, notif.MessageType)
	handler(newMessageChunkUpdate(notif.SessionID, content, map[string]any{
		"source":       "_qwencode/slash_command",
		"command":      notif.Command,
		"message_type": notif.MessageType,
	}))
	return nil
}

func newMessageChunkUpdate(sessionID, content string, meta map[string]any) SessionUpdate {
	return SessionUpdate{
		Type:      UpdateTypeMessageChunk,
		SessionID: sessionID,
		Raw: acp.SessionUpdate{
			AgentMessageChunk: &acp.SessionUpdateAgentMessageChunk{
				Content:       acp.TextBlock(content),
				SessionUpdate: "agent_message_chunk",
				Meta:          meta,
			},
		},
	}
}

// Start spawns an agent process with ACP mode.
func Start(ctx context.Context, agentName, command string, args []string, cwd string, env map[string]string) (*Process, error) {
	cmd := exec.CommandContext(ctx, command, args...)
	if cwd != "" {
		cmd.Dir = cwd
	}
	configureProcessCommand(cmd, env)

	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		return nil, err
	}

	tree, err := startProcessCommand(cmd)
	if err != nil {
		_ = stdin.Close()
		_ = stdout.Close()
		_ = stderr.Close()
		// Platform setup can fail before cmd.Start gets a chance to close the
		// child ends of the pipes it owns.
		for _, stream := range []any{cmd.Stdin, cmd.Stdout, cmd.Stderr} {
			if closer, ok := stream.(io.Closer); ok {
				_ = closer.Close()
			}
		}
		return nil, err
	}

	proc := &Process{
		agentName:    agentName,
		cmd:          cmd,
		sessions:     make(map[string]*sessionState),
		sessionsByID: make(map[string]*sessionState),
		waitCh:       make(chan struct{}),
		tree:         tree,
	}
	proc.client = &mindfsClient{proc: proc}
	go streamProcessStderr(proc, stderr)
	waitCh := proc.waitCh
	go func() {
		err := cmd.Wait()
		// Single lifecycle owner: release the process tree after cmd.Wait so
		// wrapper exit and explicit Close share one cleanup path.
		cleanupErr := tree.Close()
		if cleanupErr != nil {
			log.Printf("[agent/acp] process.cleanup_error agent=%s err=%v", agentName, cleanupErr)
		}
		proc.mu.Lock()
		proc.waitErr = err
		proc.cleanupErr = cleanupErr
		proc.mu.Unlock()
		close(waitCh)
	}()

	proc.conn = acp.NewConnection(proc.client.handleMethod, stdin, stdout)

	return proc, nil
}

// Initialize performs ACP handshake.
func (p *Process) Initialize(ctx context.Context) error {
	resp, err := acp.SendRequest[acp.InitializeResponse](p.conn, ctx, acp.AgentMethodInitialize, map[string]any{
		"protocolVersion": acp.ProtocolVersionNumber,
		"clientInfo":      acp.Implementation{Name: "mindfs", Version: "1.0.0"},
		"clientCapabilities": map[string]any{
			"terminal": false,
			"session":  map[string]any{"compaction": struct{}{}},
		},
	})

	if err != nil {
		return err
	}
	if raw, err := json.Marshal(resp); err == nil {
		log.Printf("[agent/acp] initialize.resp.raw agent=%s resp=%s", p.agentLabel(), string(raw))
	}
	if resp.AgentInfo != nil && resp.AgentInfo.Name == "Antigravity ACP Server" {
		p.agyBrain = antigravityBrainDir(p.cmd)
	}
	p.capability = CapabilitySnapshot{
		PromptSupportsAudio:   resp.AgentCapabilities.PromptCapabilities.Audio,
		PromptSupportsImage:   resp.AgentCapabilities.PromptCapabilities.Image,
		PromptSupportsContext: resp.AgentCapabilities.PromptCapabilities.EmbeddedContext,
		SupportsSessionClose:  resp.AgentCapabilities.SessionCapabilities.Close != nil,
		SupportsHTTPMCP:       resp.AgentCapabilities.McpCapabilities.Http,
		SupportsSessionResume: resp.AgentCapabilities.LoadSession,
	}
	return nil
}

// NewSession creates a new ACP session for the given MindFS session key.
func (p *Process) NewSession(ctx context.Context, sessionKey, cwd string, servers []acp.McpServer) error {
	p.mu.Lock()
	if _, ok := p.sessions[sessionKey]; ok {
		p.mu.Unlock()
		return nil
	}
	p.mu.Unlock()

	resp, err := acp.SendRequest[acp.NewSessionResponse](p.conn, ctx, acp.AgentMethodSessionNew, acp.NewSessionRequest{
		Cwd:        cwd,
		McpServers: servers,
	})
	if err != nil {
		return err
	}
	if raw, err := json.Marshal(resp); err == nil {
		log.Printf("[agent/acp] new_session.resp.raw agent=%s session_key=%s resp=%s", p.agentLabel(), sessionKey, string(raw))
	}
	sess := &sessionState{
		ID:            resp.SessionId,
		models:        resp.Models,
		modes:         resp.Modes,
		configOptions: cloneConfigOptions(resp.ConfigOptions),
	}
	p.mu.Lock()
	if _, ok := p.sessions[sessionKey]; ok {
		p.mu.Unlock()
		return nil
	}
	if resp.Models != nil {
		p.models = resp.Models
	}
	if resp.Modes != nil {
		p.modes = resp.Modes
	}
	p.configOptions = cloneConfigOptions(resp.ConfigOptions)
	p.sessions[sessionKey] = sess
	p.sessionsByID[string(resp.SessionId)] = sess
	p.mu.Unlock()
	return nil
}

func (p *Process) ResumeSession(ctx context.Context, sessionKey, sessionID, cwd string, servers []acp.McpServer) error {
	p.mu.Lock()
	if _, ok := p.sessions[sessionKey]; ok {
		p.mu.Unlock()
		return nil
	}
	p.mu.Unlock()

	resp, err := acp.SendRequest[acp.ResumeSessionResponse](p.conn, ctx, acp.AgentMethodSessionResume, acp.ResumeSessionRequest{
		Cwd:        cwd,
		McpServers: servers,
		SessionId:  acp.SessionId(strings.TrimSpace(sessionID)),
	})
	if err != nil {
		return err
	}
	sess := &sessionState{
		ID:            acp.SessionId(strings.TrimSpace(sessionID)),
		models:        resp.Models,
		configOptions: cloneConfigOptions(resp.ConfigOptions),
	}
	if resp.Modes != nil {
		sess.modes = resp.Modes
	}
	p.mu.Lock()
	if _, ok := p.sessions[sessionKey]; ok {
		p.mu.Unlock()
		return nil
	}
	if sess.models != nil {
		p.models = sess.models
	}
	if sess.modes != nil {
		p.modes = sess.modes
	}
	p.configOptions = cloneConfigOptions(resp.ConfigOptions)
	p.sessions[sessionKey] = sess
	p.sessionsByID[string(sess.ID)] = sess
	p.mu.Unlock()
	return nil
}

// SetOnUpdate registers a callback for a specific session.
func (p *Process) SetOnUpdate(sessionKey string, onUpdate func(SessionUpdate)) {
	sess := p.getSessionByKey(sessionKey)
	if sess != nil {
		sess.setOnUpdate(onUpdate)
	}
}

// SetReadOnly marks whether an ACP session must reject write and terminal operations.
func (p *Process) SetReadOnly(sessionKey string, readOnly bool) {
	if sess := p.getSessionByKey(sessionKey); sess != nil {
		sess.setReadOnly(readOnly)
	}
}

// SendMessage sends a prompt to a specific session.
func (p *Process) SendMessage(ctx context.Context, sessionKey, content string) error {
	start := time.Now()
	sess := p.getSessionByKey(sessionKey)

	if sess == nil {
		return nil
	}
	sess.resetTurnContextWindow()
	log.Printf("[agent/acp] send.begin agent=%s session_key=%s bytes=%d", p.agentLabel(), sessionKey, len(content))

	promptCtx, promptCancel := context.WithCancel(ctx)
	promptID := time.Now().UnixNano()
	p.setActivePrompt(promptID, promptCancel)
	defer func() {
		p.clearActivePrompt(promptID)
		promptCancel()
	}()

	checkpoints := sess.beginAntigravityTurn(p.antigravityTranscript(string(sess.ID)))
	_, err := acp.SendRequest[acp.PromptResponse](p.conn, promptCtx, acp.AgentMethodSessionPrompt, acp.PromptRequest{
		SessionId: sess.ID,
		Prompt: []acp.ContentBlock{
			acp.TextBlock(content),
		},
	})
	if checkpoints != nil {
		sess.mu.Lock()
		sess.agyTurn = nil
		handler := sess.onUpdate
		sess.mu.Unlock()
		checkpoints.read(UpdateTypeMessageDone, handler)
	}
	if err != nil {
		if promptCtx.Err() != nil {
			// Cancelling the RPC wait also needs to stop the agent's session turn.
			_ = p.cancelSession(sess.ID)
		}
		return p.wrapPromptError(sessionKey, string(sess.ID), err)
	}
	// ACP PromptResponse.Usage reports cumulative token consumption across model
	// calls in the turn/session, never current context window occupancy. Context
	// occupancy comes exclusively from SessionUsageUpdate (used / size).

	// Signal completion
	if onUpdate := sess.getOnUpdate(); onUpdate != nil {
		onUpdate(SessionUpdate{
			Type:          UpdateTypeMessageDone,
			SessionID:     string(sess.ID),
			ContextWindow: sess.getTurnContextWindow(),
		})
	}
	log.Printf("[agent/acp] send.done agent=%s session_key=%s duration_ms=%d", p.agentLabel(), sessionKey, time.Since(start).Milliseconds())

	return nil
}

func (p *Process) CancelCurrentTurn(sessionKey string) error {
	sess := p.getSessionByKey(sessionKey)
	if sess == nil {
		return nil
	}
	return p.cancelSession(sess.ID)
}

func (p *Process) cancelSession(id acp.SessionId) error {
	return p.conn.SendNotification(context.Background(), acp.AgentMethodSessionCancel, acp.CancelNotification{
		SessionId: id,
	})
}

// ForgetSession removes only MindFS' local bookkeeping for a session.
func (p *Process) ForgetSession(sessionKey string) {
	p.mu.Lock()
	if sess, ok := p.sessions[sessionKey]; ok {
		delete(p.sessionsByID, string(sess.ID))
		delete(p.sessions, sessionKey)
	}
	p.mu.Unlock()
}

// CloseSession asks an ACP agent to cancel outstanding work and release the
// session resources it owns. Local bookkeeping is removed only after the agent
// confirms the close.
func (p *Process) CloseSession(ctx context.Context, sessionKey string) error {
	if !p.capability.SupportsSessionClose {
		return errors.New("ACP agent does not support session/close")
	}
	if !p.capability.SupportsSessionResume {
		return errors.New("ACP agent cannot safely release a resumable session")
	}
	sess := p.getSessionByKey(sessionKey)
	if sess == nil {
		return nil
	}
	if _, err := acp.SendRequest[acp.CloseSessionResponse](p.conn, ctx, acp.AgentMethodSessionClose, acp.CloseSessionRequest{SessionId: sess.ID}); err != nil {
		return err
	}
	p.ForgetSession(sessionKey)
	return nil
}

// Close terminates the process.
func (p *Process) Close() error {
	p.mu.RLock()
	cmd := p.cmd
	waitCh := p.waitCh
	tree := p.tree
	p.mu.RUnlock()

	if cmd == nil || cmd.Process == nil {
		return nil
	}

	pid := cmd.Process.Pid
	log.Printf("[agent/acp] process.close.begin agent=%s pid=%d", p.agentLabel(), pid)
	if err := tree.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
		log.Printf("[agent/acp] process.close.kill_error agent=%s pid=%d err=%v", p.agentLabel(), pid, err)
		return errors.Join(err, tree.Close())
	}

	select {
	case <-waitCh:
		p.mu.Lock()
		err := p.waitErr
		cleanupErr := p.cleanupErr
		p.cmd = nil
		p.waitCh = nil
		p.tree = nil
		p.mu.Unlock()
		if cleanupErr != nil {
			return cleanupErr
		}
		// Forced termination is expected on both Unix and Windows.
		var exitErr *exec.ExitError
		if err != nil && !errors.As(err, &exitErr) && !errors.Is(err, context.Canceled) && !errors.Is(err, context.DeadlineExceeded) {
			log.Printf("[agent/acp] process.close.wait_error agent=%s pid=%d err=%v", p.agentLabel(), pid, err)
			return err
		}
		log.Printf("[agent/acp] process.close.done agent=%s pid=%d", p.agentLabel(), pid)
		return nil
	case <-time.After(10 * time.Second):
		cleanupErr := tree.Close()
		log.Printf("[agent/acp] process.close.timeout agent=%s pid=%d err=%v", p.agentLabel(), pid, cleanupErr)
		return errors.Join(errors.New("ACP process did not exit after kill"), cleanupErr)
	}
}

// SessionID returns the ACP session ID for a MindFS session key.
func (p *Process) SessionID(sessionKey string) string {
	if sess := p.getSessionByKey(sessionKey); sess != nil {
		return string(sess.ID)
	}
	return ""
}

// Capability returns agent capabilities reported by initialize response.
func (p *Process) Capability() CapabilitySnapshot {
	return p.capability
}

func (p *Process) ConfigOptions() []acp.SessionConfigOption {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return cloneConfigOptions(p.configOptions)
}

func (p *Process) ModelState() *acp.SessionModelState {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.models
}

func (p *Process) ModeState() *acp.SessionModeState {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.modes
}

func (p *Process) SetModel(ctx context.Context, sessionKey, model string) error {
	sess := p.getSessionByKey(sessionKey)
	if sess == nil || strings.TrimSpace(model) == "" {
		return nil
	}
	options := sess.getConfigOptions()
	option, ok := findSelectConfigOption(options, acp.SessionConfigOptionCategoryModel)
	if !ok {
		if sess.getModels() == nil {
			return nil
		}
		_, err := acp.SendRequest[acp.UnstableSetSessionModelResponse](p.conn, ctx, acp.AgentMethodSessionSetModel, acp.UnstableSetSessionModelRequest{
			SessionId: sess.ID,
			ModelId:   acp.UnstableModelId(strings.TrimSpace(model)),
		})
		if err == nil {
			if state := sess.getModels(); state != nil {
				state.CurrentModelId = acp.ModelId(strings.TrimSpace(model))
				sess.setModels(state)
				p.mu.Lock()
				p.models = state
				p.mu.Unlock()
			}
		}
		return err
	}
	resp, err := acp.SendRequest[acp.SetSessionConfigOptionResponse](p.conn, ctx, acp.AgentMethodSessionSetConfigOption, acp.SetSessionConfigOptionRequest{
		ValueId: &acp.SetSessionConfigOptionValueId{
			ConfigId:  option.Id,
			SessionId: sess.ID,
			Value:     acp.SessionConfigValueId(strings.TrimSpace(model)),
		},
	})
	if err != nil {
		return err
	}
	sess.setConfigOptions(resp.ConfigOptions)
	p.mu.Lock()
	p.configOptions = cloneConfigOptions(resp.ConfigOptions)
	p.mu.Unlock()
	return nil
}

func (p *Process) SetMode(ctx context.Context, sessionKey, mode string) error {
	sess := p.getSessionByKey(sessionKey)
	if sess == nil || strings.TrimSpace(mode) == "" {
		return nil
	}
	if option, ok := findSelectConfigOption(sess.getConfigOptions(), acp.SessionConfigOptionCategoryMode); ok {
		resp, err := acp.SendRequest[acp.SetSessionConfigOptionResponse](p.conn, ctx, acp.AgentMethodSessionSetConfigOption, acp.SetSessionConfigOptionRequest{
			ValueId: &acp.SetSessionConfigOptionValueId{
				ConfigId:  option.Id,
				SessionId: sess.ID,
				Value:     acp.SessionConfigValueId(strings.TrimSpace(mode)),
			},
		})
		if err != nil {
			return err
		}
		sess.setConfigOptions(resp.ConfigOptions)
		p.mu.Lock()
		p.configOptions = cloneConfigOptions(resp.ConfigOptions)
		p.mu.Unlock()
		return nil
	}
	_, err := acp.SendRequest[acp.SetSessionModeResponse](p.conn, ctx, acp.AgentMethodSessionSetMode, acp.SetSessionModeRequest{
		SessionId: sess.ID,
		ModeId:    acp.SessionModeId(strings.TrimSpace(mode)),
	})
	if err == nil {
		if state := sess.getModes(); state != nil {
			state.CurrentModeId = acp.SessionModeId(strings.TrimSpace(mode))
			sess.setModes(state)
			p.mu.Lock()
			p.modes = state
			p.mu.Unlock()
		}
	}
	return err
}

func (p *Process) SetThoughtLevel(ctx context.Context, sessionKey, effort string) error {
	sess := p.getSessionByKey(sessionKey)
	if sess == nil || strings.TrimSpace(effort) == "" {
		return nil
	}
	option, ok := findSelectConfigOption(sess.getConfigOptions(), acp.SessionConfigOptionCategoryThoughtLevel)
	if !ok {
		return nil
	}
	resp, err := acp.SendRequest[acp.SetSessionConfigOptionResponse](p.conn, ctx, acp.AgentMethodSessionSetConfigOption, acp.SetSessionConfigOptionRequest{
		ValueId: &acp.SetSessionConfigOptionValueId{
			ConfigId:  option.Id,
			SessionId: sess.ID,
			Value:     acp.SessionConfigValueId(strings.TrimSpace(effort)),
		},
	})
	if err != nil {
		return err
	}
	sess.setConfigOptions(resp.ConfigOptions)
	p.mu.Lock()
	p.configOptions = cloneConfigOptions(resp.ConfigOptions)
	p.mu.Unlock()
	return nil
}

func (p *Process) SessionModelState(sessionKey string) *acp.SessionModelState {
	sess := p.getSessionByKey(sessionKey)
	if sess == nil {
		return nil
	}
	return sess.getModels()
}

func (p *Process) SessionConfigOptions(sessionKey string) []acp.SessionConfigOption {
	sess := p.getSessionByKey(sessionKey)
	if sess == nil {
		return nil
	}
	return sess.getConfigOptions()
}

func (p *Process) SessionModeState(sessionKey string) *acp.SessionModeState {
	sess := p.getSessionByKey(sessionKey)
	if sess == nil {
		return nil
	}
	return sess.getModes()
}

func (p *Process) SessionCommands(sessionKey string) []acp.AvailableCommand {
	sess := p.getSessionByKey(sessionKey)
	if sess == nil {
		return nil
	}
	return sess.getCommands()
}

func (p *Process) SessionContextWindow(sessionKey string) types.ContextWindow {
	sess := p.getSessionByKey(sessionKey)
	if sess == nil {
		return types.ContextWindow{}
	}
	return sess.getContextWindow()
}

func (p *Process) RecentStderrHint() (string, bool) {
	return p.recentStderrHint()
}

func (p *Process) getSessionByKey(sessionKey string) *sessionState {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.sessions[sessionKey]
}

func (p *Process) getSessionByID(sessionID string) *sessionState {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.sessionsByID[sessionID]
}

// convertSessionUpdate converts acp-go SessionUpdate to internal format
func wrapSessionUpdate(sessionID string, update acp.SessionUpdate) SessionUpdate {
	result := SessionUpdate{
		SessionID: sessionID,
		Raw:       update,
	}
	switch {
	case update.UserMessageChunk != nil:
		result.Type = UpdateTypeUserMessage
	case update.AgentMessageChunk != nil:
		result.Type = UpdateTypeMessageChunk
	case update.AgentThoughtChunk != nil:
		result.Type = UpdateTypeThoughtChunk
	case update.ToolCall != nil:
		result.Type = UpdateTypeToolCall
	case update.ToolCallUpdate != nil:
		result.Type = UpdateTypeToolUpdate
	case update.Plan != nil || update.PlanUpdate != nil:
		result.Type = UpdateTypePlan
	}
	return result
}

func streamProcessStderr(proc *Process, reader io.Reader) {
	if reader == nil {
		return
	}
	scanner := bufio.NewScanner(reader)
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		log.Printf("[agent/acp][stderr] agent=%s %s", proc.agentLabel(), truncateLogLine(line))
		proc.captureStderrHint(line)
	}
	if err := scanner.Err(); err != nil {
		log.Printf("[agent/acp][stderr] agent=%s stream_error=%v", proc.agentLabel(), err)
	}
}

func configureProcessCommand(cmd *exec.Cmd, env map[string]string) {
	if cmd == nil {
		return
	}
	configurePlatformProcessCommand(cmd)
	if len(env) == 0 {
		return
	}
	cmd.Env = cmd.Environ()
	for key, value := range env {
		cmd.Env = append(cmd.Env, key+"="+value)
	}
}

func (p *Process) wrapPromptError(sessionKey, sessionID string, err error) error {
	if hint, ok := p.recentStderrHint(); ok {
		log.Printf("[agent/acp] send.error agent=%s session_key=%s err=%v hint=%q", p.agentLabel(), sessionKey, err, hint)
		return errors.New(hint)
	}
	log.Printf("[agent/acp] send.error agent=%s session_key=%s err=%v", p.agentLabel(), sessionKey, err)
	return err
}

func (p *Process) captureStderrHint(line string) {
	if p == nil {
		return
	}
	p.stderrHint.mu.Lock()
	defer p.stderrHint.mu.Unlock()

	if strings.Contains(line, `"code":`) {
		p.stderrHint.expectMessage = true
		return
	}
	if !p.stderrHint.expectMessage {
		return
	}
	message, ok := parseStderrHintMessage(line)
	if !ok {
		return
	}
	p.setRecentStderrHintLocked(message)
	p.cancelActivePrompt()
}

func (p *Process) setRecentStderrHintLocked(message string) {
	p.stderrHint.message = message
	p.stderrHint.messageAt = time.Now()
	p.stderrHint.expectMessage = false
}

func parseStderrHintMessage(line string) (string, bool) {
	match := stderrMessagePattern.FindStringSubmatch(line)
	if len(match) < 2 {
		return "", false
	}
	return strings.TrimSpace(match[1]), true
}

func (p *Process) recentStderrHint() (string, bool) {
	if p == nil {
		return "", false
	}
	p.stderrHint.mu.Lock()
	defer p.stderrHint.mu.Unlock()
	if strings.TrimSpace(p.stderrHint.message) == "" {
		return "", false
	}
	if time.Since(p.stderrHint.messageAt) > 5*time.Minute {
		return "", false
	}
	return p.stderrHint.message, true
}

func (p *Process) setActivePrompt(id int64, cancel context.CancelFunc) {
	if p == nil {
		return
	}
	p.activePrompt.mu.Lock()
	p.activePrompt.id = id
	p.activePrompt.cancel = cancel
	p.activePrompt.mu.Unlock()
}

func (p *Process) clearActivePrompt(id int64) {
	if p == nil {
		return
	}
	p.activePrompt.mu.Lock()
	if p.activePrompt.id == id {
		p.activePrompt.id = 0
		p.activePrompt.cancel = nil
	}
	p.activePrompt.mu.Unlock()
}

func (p *Process) cancelActivePrompt() {
	if p == nil {
		return
	}
	p.activePrompt.mu.Lock()
	cancel := p.activePrompt.cancel
	p.activePrompt.id = 0
	p.activePrompt.cancel = nil
	p.activePrompt.mu.Unlock()
	if cancel != nil {
		cancel()
	}
}

func sessionUpdateLogValue(data any) string {
	raw, err := json.Marshal(data)
	if err != nil {
		return `{"marshal_error":true}`
	}
	return string(raw)
}

func truncateLogLine(line string) string {
	if len(line) > 500 {
		return line[:500] + "...(truncated)"
	}
	return line
}
