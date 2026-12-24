package types

import (
	"context"
	"encoding/json"
	"sync"
	"sync/atomic"
	"time"
)

// Session is the interface for all agent sessions.
type Session interface {
	// SendMessage sends a message to the current session.
	SendMessage(ctx context.Context, content string) error

	// AnswerQuestion sends a response for a pending AskUserQuestion tool call.
	AnswerQuestion(ctx context.Context, answer AskUserAnswer) error

	// CurrentModel returns the model currently used by the runtime session.
	CurrentModel() string

	// SetModel updates the model used by the current session.
	SetModel(ctx context.Context, model string) error

	// ListModels returns the models visible to the current session/runtime.
	ListModels(ctx context.Context) (ModelList, error)

	// SetMode updates the mode used by the current session.
	SetMode(ctx context.Context, mode string) error

	// SetPlanMode updates the plan mode used by the current session.
	SetPlanMode(ctx context.Context, enabled bool) error

	// ListModes returns the modes visible to the current session/runtime.
	ListModes(ctx context.Context) (ModeList, error)

	// ListCommands returns the commands visible to the current session/runtime.
	ListCommands(ctx context.Context) (CommandList, error)

	// CancelCurrentTurn cancels the in-flight turn, if any.
	CancelCurrentTurn() error

	// OnUpdate registers a callback for streaming updates.
	OnUpdate(onUpdate func(Event))

	// SessionID returns the current session ID.
	SessionID() string

	// ContextWindow returns the latest known context window usage for the session.
	ContextWindow(ctx context.Context) (ContextWindow, error)

	// Close terminates the session (not the process).
	Close() error
}

// EffortSetter is implemented by sessions that can change thinking effort on a live runtime
// session. Sessions that cannot must be reopened to apply a new effort.
type EffortSetter interface {
	SetEffort(ctx context.Context, effort string) error
}

type ForkPointKind string

const (
	ForkPointClaudeMessageUUID ForkPointKind = "claude_message_uuid"
	ForkPointCodexUserOrdinal  ForkPointKind = "codex_user_ordinal"
)

type ResolveForkPointInput struct {
	RootPath       string
	AgentSessionID string
	AgentTurnIndex int
}

type ResolveForkPointOutput struct {
	Kind              ForkPointKind
	AgentSessionID    string
	ClaudeMessageUUID string
	CodexUserOrdinal  int
}

type ForkPointResolver interface {
	ResolveForkPointByAgentTurnIndex(ctx context.Context, in ResolveForkPointInput) (ResolveForkPointOutput, error)
}

type ForkSessionInput struct {
	SessionKey         string
	AgentName          string
	Model              string
	Mode               string
	Effort             string
	FastService        string
	PlanMode           bool
	RootPath           string
	SourceAgentSession string
	ForkPoint          ResolveForkPointOutput
}

type ForkSessionOutput struct {
	AgentSessionID string
}

type SessionForker interface {
	ForkSession(ctx context.Context, in ForkSessionInput) (ForkSessionOutput, error)
}

type ContextWindow struct {
	TotalTokens        int `json:"totalTokens"`
	ModelContextWindow int `json:"modelContextWindow"`
}

type OpenSessionInput struct {
	DeviceMCPURL          string
	SessionKey            string
	AgentName             string
	Model                 string
	Mode                  string
	Effort                string
	FastService           string
	ModelContextWindow    int
	PlanMode              bool
	ReadOnly              bool
	Probe                 bool
	RootPath              string
	DeveloperInstructions string
	AgentSessionID        string
	AgentCtxSeq           int
	ForkPoint             ResolveForkPointOutput
}

type RuntimeDefaults struct {
	Model       string `json:"model,omitempty"`
	Effort      string `json:"effort,omitempty"`
	FastService string `json:"fast_service,omitempty"`
}

type DefaultsReader interface {
	RuntimeDefaults(ctx context.Context) (RuntimeDefaults, error)
}

type ThreadEventSubscriber interface {
	SubscribeThreadEvents(ctx context.Context) error
}

type ExternalSessionSummary struct {
	Agent          string    `json:"agent"`
	AgentSessionID string    `json:"agent_session_id"`
	Cwd            string    `json:"cwd,omitempty"`
	Title          string    `json:"title,omitempty"`
	FirstUserText  string    `json:"-"`
	UpdatedAt      time.Time `json:"updated_at"`
}

type ListExternalSessionsInput struct {
	RootPath    string
	Agent       string
	BeforeTime  time.Time
	AfterTime   time.Time
	Limit       int
	FilterBound bool
}

type ListExternalSessionsResult struct {
	Items []ExternalSessionSummary `json:"items"`
}

type ExternalSessionVisitFunc func(ExternalSessionSummary) (bool, error)

type ImportExternalSessionInput struct {
	RootPath       string
	Agent          string
	AgentSessionID string
	AfterTimestamp time.Time
	Cursor         ExternalSessionCursor
}

type ExternalSessionCursor struct {
	SourcePath      string
	Offset          int64
	ModTimeUnixNano int64
}

type ImportedExchange struct {
	Role          string
	Effort        string
	ContextWindow *ContextWindow
	Content       string
	Timestamp     time.Time
	Aux           []ImportedExchangeAux
}

// ImportedExchangeAux is structured historical content attached to an imported
// exchange. Seq is assigned by the session manager when the exchange is
// persisted; importers only need to preserve its position within the assistant
// text and the normalized payload.
type ImportedExchangeAux struct {
	Line     int
	Column   int // optional UTF-16 column inside Line for an inline checkpoint
	ToolCall *ToolCall
	Plan     *PlanUpdate
	Compact  *CompactNotice
}

type ImportedExternalSession struct {
	Agent          string
	AgentSessionID string
	Cwd            string
	Title          string
	Exchanges      []ImportedExchange
	Subagents      []ImportedSubagentSession
	Cursor         ExternalSessionCursor
}

// ImportedSubagentSession describes an externally persisted child agent session.
// ParentAgentSessionID is empty when the child belongs directly to the imported
// root session; otherwise it references another item in Subagents.
type ImportedSubagentSession struct {
	AgentSessionID       string
	ParentAgentSessionID string
	ParentToolCallID     string
	Title                string
	Model                string
	Exchanges            []ImportedExchange
}

type ExternalSessionImporter interface {
	AgentName() string
	ListExternalSessions(ctx context.Context, in ListExternalSessionsInput) (ListExternalSessionsResult, error)
	ImportExternalSession(ctx context.Context, in ImportExternalSessionInput) (ImportedExternalSession, error)
}

type StreamingExternalSessionImporter interface {
	ExternalSessionImporter
	ScanExternalSessions(ctx context.Context, in ListExternalSessionsInput, visit ExternalSessionVisitFunc) error
}

// ExternalSessionDisplaySnapshot is one intermediate merged state of a
// canonical imported user exchange. Native JSONL files grow between imports,
// so a persisted client cache may hold any earlier state of an exchange; every
// state is recorded as an exact match key together with the display content
// that should be rendered for it.
type ExternalSessionDisplaySnapshot struct {
	// Content is the exact persisted content of the snapshot.
	Content string
	// Timestamp is the canonical exchange timestamp at this state.
	Timestamp time.Time
	// Display is the content to render once segments proven to be native task
	// notifications are removed. Empty means the whole snapshot is hidden.
	Display string
}

// ExternalSessionDisplayProjection maps the indexes of user exchanges in
// ImportedExternalSession.Exchanges (for the same ImportExternalSessionInput)
// to their ordered display snapshots. It never changes the canonical import
// result: entry count, roles, merge behavior, and timestamps stay untouched.
type ExternalSessionDisplayProjection struct {
	AgentSessionID string
	Users          map[int][]ExternalSessionDisplaySnapshot
}

// ExternalSessionDisplayProjector is an optional ExternalSessionImporter
// extension. Implementations derive display-only content overrides from the
// native source so native-generated user entries (background task
// notifications) can be hidden from history views without rewriting the
// persisted session.
type ExternalSessionDisplayProjector interface {
	ProjectExternalSessionDisplay(ctx context.Context, in ImportExternalSessionInput) (ExternalSessionDisplayProjection, error)
}

type ModelInfo struct {
	DefaultContext          int      `json:"defaultContext,omitempty"`
	MaxContext              int      `json:"maxContext,omitempty"`
	EffectiveContextPercent int      `json:"effectiveContextPercent,omitempty"`
	ID                      string   `json:"id"`
	Name                    string   `json:"name"`
	Description             string   `json:"description,omitempty"`
	Hidden                  bool     `json:"hidden,omitempty"`
	SupportEffort           bool     `json:"supportEffort,omitempty"`
	Efforts                 []string `json:"efforts,omitempty"`
}

type ModelList struct {
	CurrentModelID string      `json:"current_model_id,omitempty"`
	Models         []ModelInfo `json:"models,omitempty"`
}

type ModeInfo struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
}

type ModeList struct {
	CurrentModeID string     `json:"current_mode_id,omitempty"`
	Modes         []ModeInfo `json:"modes,omitempty"`
}

type CommandInfo struct {
	Name         string `json:"name"`
	Description  string `json:"description,omitempty"`
	ArgumentHint string `json:"argument_hint,omitempty"`
}

type CommandList struct {
	Commands []CommandInfo `json:"commands,omitempty"`
}

// EventType defines the type of a session event.
type EventType string

const (
	EventTypeMessageChunk EventType = "message_chunk"
	EventTypeThoughtChunk EventType = "thought_chunk"
	EventTypeToolCall     EventType = "tool_call"
	EventTypeToolUpdate   EventType = "tool_update"
	EventTypeTodoUpdate   EventType = "todo_update"
	EventTypePlanUpdate   EventType = "plan_update"
	EventTypeCompact      EventType = "compact_notice"
	EventTypeTurnDiff     EventType = "turn_diff"
	EventTypeLogin        EventType = "login_notice"
	EventTypeMessageDone  EventType = "message_done"
	EventTypeRecovery     EventType = "recovery"
)

// Event is a normalized session update emitted by any agent backend.
type Event struct {
	Type      EventType
	SessionID string
	Data      any
}

type MessageChunk struct {
	Content         string `json:"content"`
	ParentToolUseID string `json:"parentToolUseId,omitempty"`
	TaskID          string `json:"taskId,omitempty"`
	SubagentType    string `json:"subagentType,omitempty"`
	TaskDescription string `json:"taskDescription,omitempty"`
}

type ThoughtChunk struct {
	ID              string `json:"id,omitempty"`
	Content         string `json:"content"`
	ParentToolUseID string `json:"parentToolUseId,omitempty"`
	TaskID          string `json:"taskId,omitempty"`
	SubagentType    string `json:"subagentType,omitempty"`
	TaskDescription string `json:"taskDescription,omitempty"`
}

type MessageDone struct {
	ContextWindow   ContextWindow `json:"contextWindow"`
	ParentToolUseID string        `json:"parentToolUseId,omitempty"`
	TaskID          string        `json:"taskId,omitempty"`
	SubagentType    string        `json:"subagentType,omitempty"`
	TaskDescription string        `json:"taskDescription,omitempty"`
}

type RecoveryStatus struct {
	Message string `json:"message"`
}

type TodoItem struct {
	Content    string `json:"content"`
	ActiveForm string `json:"activeForm,omitempty"`
	Status     string `json:"status"`
}

type TodoUpdate struct {
	Items []TodoItem `json:"items"`
}

type PlanUpdate struct {
	ID      string `json:"id,omitempty"`
	Content string `json:"content"`
	Delta   bool   `json:"delta,omitempty"`
}

type CompactNotice struct {
	ID           string            `json:"id,omitempty"`
	Status       string            `json:"status,omitempty"`
	Summary      string            `json:"summary,omitempty"`
	Error        *string           `json:"error,omitempty"`
	Blocks       []json.RawMessage `json:"blocks,omitzero"`
	SummaryChunk json.RawMessage   `json:"summaryChunk,omitempty"`
}

// CompactNotices folds streamed updates into one history entry at the position
// where each native compaction first appeared. ID-less notices stand alone.
type CompactNotices map[string]*CompactNotice

func (notices CompactNotices) Update(update CompactNotice) (*CompactNotice, bool) {
	n := notices[update.ID]
	first := n == nil
	if first {
		n = &CompactNotice{}
		if update.ID != "" {
			notices[update.ID] = n
		}
	}
	n.Apply(update)
	return n, first
}

func (n *CompactNotice) Apply(update CompactNotice) {
	if n.ID == "" {
		n.ID = update.ID
		if len(update.SummaryChunk) != 0 {
			n.Status = "in_progress" // ACP initializes a first-seen summary chunk in progress.
		}
	}
	if update.Status != "" {
		n.Status = update.Status
	}
	if update.Summary != "" {
		n.Summary = update.Summary
	}
	if update.Error != nil {
		n.Error = update.Error
	}
	if update.Blocks != nil {
		n.Blocks = update.Blocks
	}
	if len(update.SummaryChunk) != 0 {
		n.Blocks = append(n.Blocks, update.SummaryChunk)
	}
}

// TurnDiffUpdate is the latest complete diff snapshot for a single agent turn.
// Codex may emit several snapshots while a turn is running; callers should
// retain only the last one.
type TurnDiffUpdate struct {
	TurnID       string   `json:"turnId,omitempty"`
	Diff         string   `json:"diff"`
	SnapshotID   string   `json:"snapshotId,omitempty"`
	ComparePaths []string `json:"comparePaths,omitempty"`
	// Workspace indicates read-only before/after observation, which may also
	// include concurrent manual edits. Partial means some files were skipped.
	Workspace bool `json:"workspace,omitempty"`
	Partial   bool `json:"partial,omitempty"`
}

type LoginNotice struct {
	Status          string `json:"status"`
	LoginID         string `json:"loginId,omitempty"`
	VerificationURL string `json:"verificationUrl,omitempty"`
	UserCode        string `json:"userCode,omitempty"`
	Error           string `json:"error,omitempty"`
	AuthMode        string `json:"authMode,omitempty"`
	PlanType        string `json:"planType,omitempty"`
}

type AskUserQuestionOption struct {
	Label       string `json:"label"`
	Description string `json:"description,omitempty"`
}

type AskUserQuestionItem struct {
	Question    string                  `json:"question"`
	Header      string                  `json:"header,omitempty"`
	Options     []AskUserQuestionOption `json:"options,omitempty"`
	MultiSelect bool                    `json:"multiSelect,omitempty"`
}

type AskUserAnswer struct {
	ToolUseID string            `json:"toolUseId"`
	Answers   map[string]string `json:"answers"`
}

type ToolKind string

const (
	ToolKindRead       ToolKind = "read"
	ToolKindList       ToolKind = "list"
	ToolKindEdit       ToolKind = "edit"
	ToolKindDelete     ToolKind = "delete"
	ToolKindMove       ToolKind = "move"
	ToolKindSearch     ToolKind = "search"
	ToolKindWebSearch  ToolKind = "web_search"
	ToolKindExecute    ToolKind = "execute"
	ToolKindThink      ToolKind = "think"
	ToolKindFetch      ToolKind = "fetch"
	ToolKindTask       ToolKind = "task"
	ToolKindAskUser    ToolKind = "ask_user"
	ToolKindTodo       ToolKind = "todo"
	ToolKindSwitchMode ToolKind = "switch_mode"
	ToolKindOther      ToolKind = "other"
)

type ToolCallLocation struct {
	Path string `json:"path"`
	Line *int   `json:"line,omitempty"`
}

type ToolCallContentItem struct {
	Type       string  `json:"type"`
	Text       string  `json:"text,omitempty"`
	Path       string  `json:"path,omitempty"`
	ChangeKind string  `json:"changeKind,omitempty"`
	OldText    *string `json:"oldText,omitempty"`
	NewText    string  `json:"newText,omitempty"`
}

type ToolCall struct {
	CallID    string                `json:"callId"`
	Title     string                `json:"title,omitempty"`
	Status    string                `json:"status"`
	Kind      ToolKind              `json:"kind"`
	Content   []ToolCallContentItem `json:"content,omitempty"`
	Locations []ToolCallLocation    `json:"locations,omitempty"`
	RawType   string                `json:"rawType,omitempty"`
	Meta      map[string]any        `json:"meta,omitempty"`
	Activity  *ActivityFactsV1      `json:"activity,omitempty"`
}

func (tc ToolCall) IsWriteOperation() bool {
	switch tc.Kind {
	case ToolKindEdit, ToolKindDelete, ToolKindMove:
		return true
	default:
		return false
	}
}

func (tc ToolCall) GetAffectedPaths() []string {
	paths := make([]string, 0, len(tc.Locations))
	for _, loc := range tc.Locations {
		if loc.Path != "" {
			paths = append(paths, loc.Path)
		}
	}
	return paths
}

type TurnCanceler struct {
	mu     sync.RWMutex
	cancel context.CancelFunc
	turnID uint64
}

func (t *TurnCanceler) Begin(parent context.Context) (context.Context, uint64) {
	turnCtx, cancel := context.WithCancel(parent)
	turnID := atomic.AddUint64(&t.turnID, 1)

	t.mu.Lock()
	t.cancel = cancel
	t.turnID = turnID
	t.mu.Unlock()

	return turnCtx, turnID
}

func (t *TurnCanceler) Cancel() {
	t.mu.RLock()
	cancel := t.cancel
	t.mu.RUnlock()
	if cancel != nil {
		cancel()
	}
}

func (t *TurnCanceler) End(turnID uint64) {
	t.mu.Lock()
	if t.turnID == turnID {
		t.cancel = nil
	}
	t.mu.Unlock()
}
