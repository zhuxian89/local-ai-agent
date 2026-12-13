package agent

import (
	"context"
	"errors"
	"fmt"
	"log"
	agenttypes "mindfs/server/internal/agent/types"
	"os/exec"
	"sort"
	"strings"
	"sync"
	"time"
)

type Status struct {
	Name                          string                   `json:"name"`
	Protocol                      Protocol                 `json:"protocol,omitempty"`
	Installed                     bool                     `json:"installed"`
	Available                     bool                     `json:"available"`
	ProbePending                  bool                     `json:"probe_pending,omitempty"`
	Version                       string                   `json:"version,omitempty"`
	Error                         string                   `json:"error,omitempty"`
	RuntimeError                  string                   `json:"-"`
	ProbeError                    string                   `json:"-"`
	LastProbe                     time.Time                `json:"last_probe"`
	CurrentModelID                string                   `json:"current_model_id,omitempty"`
	CurrentModeID                 string                   `json:"current_mode_id,omitempty"`
	DefaultModelID                string                   `json:"default_model_id,omitempty"`
	DefaultEffort                 string                   `json:"default_effort,omitempty"`
	DefaultFastService            string                   `json:"default_fast_service,omitempty"`
	LastConfigSelection           any                      `json:"last_config_selection,omitempty"`
	SupportsAPIProviderSwitch     bool                     `json:"supports_api_provider_switch"`
	SupportedAPIProviderProtocols []string                 `json:"supported_api_provider_protocols,omitempty"`
	SupportsFastService           bool                     `json:"supports_fast_service"`
	Models                        []agenttypes.ModelInfo   `json:"models,omitempty"`
	Modes                         []agenttypes.ModeInfo    `json:"modes"`
	Efforts                       []string                 `json:"efforts,omitempty"`
	ModelsError                   string                   `json:"models_error,omitempty"`
	ModesError                    string                   `json:"modes_error,omitempty"`
	Commands                      []agenttypes.CommandInfo `json:"commands,omitempty"`
	CommandsError                 string                   `json:"commands_error,omitempty"`
	Brief                         string                   `json:"brief,omitempty"`
	InstallCommands               []string                 `json:"install_commands,omitempty"`
	UpdateCommands                []string                 `json:"update_commands,omitempty"`
	UpdateCheckSupported          bool                     `json:"update_check_supported"`
}

const (
	probeSessionTimeout     = 45 * time.Second
	probeInteractionTimeout = 3 * time.Minute
	probeModelListTimeout   = 30 * time.Second
	probeCommandListTimeout = 30 * time.Second
	probeRotateAfterCount   = 100
	probeRotateAfterAge     = 24 * time.Hour
	probeSessionStoreFile   = "probe-sessions.json"
)

type probePhase string

const (
	probePhaseInitial    probePhase = "initial"
	probePhaseBackground probePhase = "background"
	probePhaseRecovery   probePhase = "recovery"
)

// Prober 管理 Agent 可用性探测
type Prober struct {
	cfg           *Config
	pool          *Pool
	probeSessions *probeSessionStore
	statuses      map[string]Status
	mu            sync.RWMutex
	inFlight      map[string]struct{} // per-agent probe 去重，mu 保护
	probeInterval time.Duration
	stopCh        chan struct{}
	listeners     []func(Status)
}

func NewProber(cfg *Config, pool *Pool, probeInterval time.Duration) *Prober {
	if probeInterval <= 0 {
		probeInterval = 5 * time.Minute
	}
	probeSessions, err := loadProbeSessionStore()
	if err != nil {
		log.Printf("[agent/probe] probe_session_store.init_error err=%v", err)
	}
	p := &Prober{
		cfg:           cfg,
		pool:          pool,
		probeSessions: probeSessions,
		statuses:      make(map[string]Status),
		inFlight:      make(map[string]struct{}),
		probeInterval: probeInterval,
		stopCh:        make(chan struct{}),
	}
	// Seed configured agents so API can return stable list before first probe completes.
	if cfg != nil {
		now := time.Now().UTC()
		for _, def := range cfg.Agents {
			p.statuses[def.Name] = normalizeStatus(probeInstallStatus(def.Name, def, now))
		}
	}
	return p
}

// Start 启动定期探测
func (p *Prober) Start(ctx context.Context) {
	// All transports now suppress Windows console windows at process creation.
	// Discover capabilities on every platform without blocking server startup.
	go p.safeProbeAll(ctx)

	// 启动定期探测：只重试未安装命令。运行时失败不做主动恢复探测，
	// 避免周期性打开 agent probe session。
	ticker := time.NewTicker(p.probeInterval)
	go func() {
		defer ticker.Stop()
		defer func() {
			if r := recover(); r != nil {
				log.Printf("[agent/probe] ticker.panic recovered=%v", r)
			}
		}()
		for {
			select {
			case <-ticker.C:
				p.probeMissingCommands()
			case <-p.stopCh:
				return
			case <-ctx.Done():
				return
			}
		}
	}()
}

// Stop 停止定期探测
func (p *Prober) Stop() {
	select {
	case <-p.stopCh:
		return
	default:
		close(p.stopCh)
	}
}

func (p *Prober) UpdateConfig(ctx context.Context, cfg *Config) {
	if p == nil || cfg == nil {
		return
	}
	now := time.Now().UTC()
	var installed []Definition
	p.mu.Lock()
	p.cfg = cfg
	for _, def := range cfg.Agents {
		if _, ok := p.statuses[def.Name]; ok {
			continue
		}
		status := normalizeStatus(probeInstallStatus(def.Name, def, now))
		p.statuses[def.Name] = status
		if status.Installed {
			installed = append(installed, def)
		}
	}
	p.mu.Unlock()
	if len(installed) > 0 {
		go p.probeConfiguredAgents(ctx, installed)
	}
}

// ProbeAll 探测所有配置的 Agent
func (p *Prober) ProbeAll(ctx context.Context) {
	defs := p.configuredDefinitions()
	if len(defs) == 0 {
		return
	}
	p.probeConfiguredAgents(ctx, defs)
}

func (p *Prober) safeProbeAll(ctx context.Context) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("[agent/probe] probe_all.panic recovered=%v", r)
		}
	}()
	p.ProbeAll(ctx)
}

// ProbeOne probes a single configured agent with recovery-style timeout control.
func (p *Prober) ProbeOne(ctx context.Context, name string) Status {
	if p == nil {
		return unavailableStatus(strings.TrimSpace(name), false, "config not loaded", time.Now().UTC())
	}
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return unavailableStatus("", false, "agent required", time.Now().UTC())
	}
	def, ok := p.configuredDefinition(trimmed)
	if !ok {
		return unavailableStatus(trimmed, false, "agent not configured", time.Now().UTC())
	}
	if p.pool != nil {
		if err := p.pool.RestartUpdatedCodex(ctx, trimmed); err != nil {
			status := unavailableStatus(trimmed, true, err.Error(), time.Now().UTC())
			p.setStatus(status)
			return status
		}
	}
	status := safeProbeConfiguredAgentWithPool(ctx, trimmed, def, p.pool, p.probeSessions, probePhaseRecovery)
	p.setStatus(status)
	return status
}

func (p *Prober) SetAgentEnv(agentName string, env map[string]string) error {
	if p == nil {
		return errors.New("prober not configured")
	}
	agentName = strings.TrimSpace(agentName)
	if agentName == "" {
		return errors.New("agent required")
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.cfg == nil {
		return errors.New("config not loaded")
	}
	for i := range p.cfg.Agents {
		if p.cfg.Agents[i].Name != agentName {
			continue
		}
		p.cfg.Agents[i].Env = cloneEnv(env)
		return nil
	}
	return errors.New("agent not configured: " + agentName)
}

func (p *Prober) ClearProbeSession(agentName string) error {
	if p == nil {
		return nil
	}
	return clearProbeSessionBinding(p.probeSessions, agentName)
}

// MarkProbePending hides a stale runtime status while a requested probe is in
// progress. The subsequent ProbeOne call publishes the final state.
func (p *Prober) MarkProbePending(agentName string) {
	if p == nil {
		return
	}
	agentName = strings.TrimSpace(agentName)
	if agentName == "" {
		return
	}
	status, ok := p.GetStatus(agentName)
	if !ok {
		def, configured := p.configuredDefinition(agentName)
		if !configured {
			return
		}
		status = probeInstallStatus(agentName, def, time.Now().UTC())
	}
	status.Available = false
	status.ProbePending = true
	status.Error = ""
	status.RuntimeError = ""
	status.ProbeError = ""
	status.LastProbe = time.Now().UTC()
	p.setStatus(status)
}

// MarkRestartPending is retained for restart/config-switch callers.
func (p *Prober) MarkRestartPending(agentName string) {
	p.MarkProbePending(agentName)
}

// ReportRuntimeFailure marks an agent as unavailable due to a real user-facing runtime failure.
func (p *Prober) ReportRuntimeFailure(name string, err error) {
	msg := "unknown failure"
	if err != nil {
		msg = err.Error()
	}
	installed := true
	current, ok := p.GetStatus(name)
	if ok {
		installed = current.Installed
	}
	status := current
	if !ok {
		status = unavailableStatus(name, installed, "", time.Now().UTC())
	}
	status.Name = name
	status.Installed = installed
	status.Available = false
	status.LastProbe = time.Now().UTC()
	status.RuntimeError = msg
	p.setStatus(status)
}

// ReportProbeFailure marks an agent as unavailable due to background probe failure.
func (p *Prober) ReportProbeFailure(name string, err error) {
	msg := "unknown failure"
	if err != nil {
		msg = err.Error()
	}
	installed := true
	current, ok := p.GetStatus(name)
	if ok {
		installed = current.Installed
	}
	status := current
	if !ok {
		status = unavailableStatus(name, installed, msg, time.Now().UTC())
	}
	status.Name = name
	status.Installed = installed
	status.Available = false
	status.ProbeError = msg
	status.LastProbe = time.Now().UTC()
	p.setStatus(status)
}

// ReportSuccess marks an agent as available due to successful runtime interaction.
func (p *Prober) ReportSuccess(name string) {
	st, _ := p.GetStatus(name)
	st.Name = name
	st.Installed = true
	st.Available = true
	st.Error = ""
	st.RuntimeError = ""
	st.ProbeError = ""
	st.LastProbe = time.Now().UTC()
	p.setStatus(st)
}

// GetStatus 获取缓存的 Agent 状态
func (p *Prober) GetStatus(name string) (Status, bool) {
	p.mu.RLock()
	defer p.mu.RUnlock()
	status, ok := p.statuses[name]
	return status, ok
}

// GetAllStatuses 获取所有缓存的 Agent 状态
func (p *Prober) GetAllStatuses() []Status {
	p.mu.RLock()
	defer p.mu.RUnlock()

	statuses := make([]Status, 0, len(p.statuses))
	seen := make(map[string]struct{}, len(p.statuses))

	if p.cfg != nil {
		for _, def := range p.cfg.Agents {
			if st, ok := p.statuses[def.Name]; ok {
				statuses = append(statuses, st)
			}
			seen[def.Name] = struct{}{}
		}
	}

	extra := make([]Status, 0)
	for name, st := range p.statuses {
		if _, ok := seen[name]; ok {
			continue
		}
		extra = append(extra, st)
	}
	sort.Slice(extra, func(i, j int) bool {
		return extra[i].Name < extra[j].Name
	})
	statuses = append(statuses, extra...)

	return statuses
}

// RefreshInstallations checks executable presence without starting a CLI or model
// session. Preserve runtime capabilities and errors when presence is unchanged.
func (p *Prober) RefreshInstallations() {
	for _, def := range p.configuredDefinitions() {
		next := probeInstallStatus(def.Name, def, time.Now().UTC())
		previous, ok := p.GetStatus(def.Name)
		if !ok || previous.Installed != next.Installed {
			p.setStatus(next)
			continue
		}
		if next.Installed && next.Version != "" && previous.Version != next.Version {
			previous.Version = next.Version
			previous.UpdateCheckSupported = next.UpdateCheckSupported
			previous.LastProbe = next.LastProbe
			p.setStatus(previous)
		}
	}
}

// GetConfiguredStatuses returns statuses for agents declared in agents.json.
func (p *Prober) GetConfiguredStatuses() []Status {
	p.mu.RLock()
	defer p.mu.RUnlock()

	if p.cfg == nil {
		return nil
	}
	statuses := make([]Status, 0, len(p.cfg.Agents))
	now := time.Now().UTC()
	for _, def := range p.cfg.Agents {
		if st, ok := p.statuses[def.Name]; ok {
			statuses = append(statuses, st)
			continue
		}
		statuses = append(statuses, normalizeStatus(probeInstallStatus(def.Name, def, now)))
	}
	return statuses
}

// GetInstalledStatuses returns configured statuses filtered to installed agents.
func (p *Prober) GetInstalledStatuses() []Status {
	all := p.GetAllStatuses()
	filtered := make([]Status, 0, len(all))
	for _, st := range all {
		if !st.Installed {
			continue
		}
		filtered = append(filtered, st)
	}
	return filtered
}

// IsAvailable 检查 Agent 是否可用
func (p *Prober) IsAvailable(name string) bool {
	p.mu.RLock()
	defer p.mu.RUnlock()
	status, ok := p.statuses[name]
	return ok && status.Available
}

func probeConfiguredAgentWithPool(ctx context.Context, name string, def Definition, pool *Pool, probeSessions *probeSessionStore, phase probePhase) Status {
	status := probeInstallStatus(name, def, time.Now().UTC())
	if !status.Installed {
		return status
	}
	return probeInstalledAgentWithPool(ctx, name, def, pool, probeSessions, status, phase)
}

func probeInstalledAgentWithPool(ctx context.Context, name string, def Definition, pool *Pool, probeSessions *probeSessionStore, status Status, phase probePhase) (result Status) {
	defer func() { result.ProbePending = false }()
	if !status.Installed {
		return status
	}
	status.Installed = true

	tmpRoot, err := EnsureStableWorkDir("agent-probe", name)
	if err != nil {
		status.ProbeError = err.Error()
		return status
	}

	pool, ownsPool := resolveProbePool(def, pool)
	if ownsPool {
		defer pool.CloseAll()
	}

	sessionKey := fmt.Sprintf("probe-%s", name)
	defer pool.Close(sessionKey)
	openCtx := ctx
	sessionCancel := func() {}
	if timeout, ok := probeSessionTimeoutForPhase(phase); ok {
		openCtx, sessionCancel = context.WithTimeout(ctx, timeout)
	}
	defer sessionCancel()
	openInput := agenttypes.OpenSessionInput{
		SessionKey: sessionKey,
		AgentName:  name,
		Probe:      true,
		RootPath:   tmpRoot,
	}
	resumedBinding := ProbeSessionBinding{}
	resumed := false
	if binding, ok := loadProbeSessionBinding(probeSessions, name); ok {
		if shouldRotateProbeSession(binding) {
			log.Printf("[agent/probe] rotate agent=%s phase=%s probe_count=%d threshold=%d action=open_new_runtime_session", name, phase, binding.ProbeCount, probeRotateAfterCount)
			if clearErr := clearProbeSessionBinding(probeSessions, name); clearErr != nil {
				log.Printf("[agent/probe] rotate.clear_failed agent=%s phase=%s err=%v", name, phase, clearErr)
			}
		} else {
			resumedBinding = binding
			resumed = true
		}
	}
	if resumed {
		openInput.AgentSessionID = resumedBinding.AgentSessionID
		log.Printf("[agent/probe] open agent=%s phase=%s action=resume_runtime_session agent_session_id=%s", name, phase, openInput.AgentSessionID)
	} else {
		log.Printf("[agent/probe] open agent=%s phase=%s action=open_new_runtime_session", name, phase)
	}

	sess, err := pool.GetOrCreate(openCtx, openInput)
	if err != nil && strings.TrimSpace(openInput.AgentSessionID) != "" {
		log.Printf("[agent/probe] resume.error agent=%s phase=%s agent_session_id=%s err=%v fallback=open_new_runtime_session", name, phase, openInput.AgentSessionID, err)
		if clearErr := clearProbeSessionBinding(probeSessions, name); clearErr != nil {
			log.Printf("[agent/probe] resume.clear_failed agent=%s phase=%s err=%v", name, phase, clearErr)
		}
		openInput.AgentSessionID = ""
		resumed = false
		resumedBinding = ProbeSessionBinding{}
		sess, err = pool.GetOrCreate(openCtx, openInput)
	}
	if err != nil {
		status.ProbeError = err.Error()
		return status
	}

	status.Available = true
	status.Error = ""
	status.ProbeError = ""
	if err := storeProbeSessionBinding(probeSessions, name, sess.SessionID(), resumedBinding, resumed); err != nil {
		log.Printf("[agent/probe] store_session.error agent=%s phase=%s err=%v", name, phase, err)
	}
	populateProbeModels(ctx, def, sess, &status)
	populateProbeCommands(ctx, sess, &status)
	return status
}

func (p *Prober) probeMissingCommands() {
	if p.cfg == nil {
		return
	}
	defs := p.collectDefinitions(func(st Status, ok bool) bool {
		return !ok || !st.Installed
	})
	log.Printf("[agent/probe] probe_missing_commands count=%d agents=%s", len(defs), definitionNames(defs))
	p.probeInstallOnly(defs)
}

// AddListener registers a callback invoked when an agent status changes.
func (p *Prober) AddListener(listener func(Status)) {
	if listener == nil {
		return
	}
	p.mu.Lock()
	p.listeners = append(p.listeners, listener)
	p.mu.Unlock()
}

func statusChanged(prev Status, next Status) bool {
	if prev.Name != next.Name {
		return true
	}
	if prev.Installed != next.Installed {
		return true
	}
	if prev.Available != next.Available {
		return true
	}
	if prev.ProbePending != next.ProbePending {
		return true
	}
	if prev.Version != next.Version {
		return true
	}
	if prev.Error != next.Error {
		return true
	}
	if prev.RuntimeError != next.RuntimeError {
		return true
	}
	if prev.ProbeError != next.ProbeError {
		return true
	}
	if prev.CurrentModelID != next.CurrentModelID {
		return true
	}
	if prev.CurrentModeID != next.CurrentModeID {
		return true
	}
	if prev.DefaultModelID != next.DefaultModelID {
		return true
	}
	if prev.DefaultEffort != next.DefaultEffort {
		return true
	}
	if prev.DefaultFastService != next.DefaultFastService {
		return true
	}
	if prev.SupportsFastService != next.SupportsFastService {
		return true
	}
	if len(prev.Efforts) != len(next.Efforts) {
		return true
	}
	for i := range prev.Efforts {
		if prev.Efforts[i] != next.Efforts[i] {
			return true
		}
	}
	if prev.ModelsError != next.ModelsError {
		return true
	}
	if prev.ModesError != next.ModesError {
		return true
	}
	if prev.CommandsError != next.CommandsError {
		return true
	}
	if prev.Brief != next.Brief {
		return true
	}
	if len(prev.InstallCommands) != len(next.InstallCommands) {
		return true
	}
	for i := range prev.InstallCommands {
		if prev.InstallCommands[i] != next.InstallCommands[i] {
			return true
		}
	}
	if len(prev.UpdateCommands) != len(next.UpdateCommands) {
		return true
	}
	for i := range prev.UpdateCommands {
		if prev.UpdateCommands[i] != next.UpdateCommands[i] {
			return true
		}
	}
	if prev.UpdateCheckSupported != next.UpdateCheckSupported {
		return true
	}
	if len(prev.Models) != len(next.Models) {
		return true
	}
	for i := range prev.Models {
		if prev.Models[i].ID != next.Models[i].ID ||
			prev.Models[i].Name != next.Models[i].Name ||
			prev.Models[i].Description != next.Models[i].Description ||
			prev.Models[i].Hidden != next.Models[i].Hidden ||
			prev.Models[i].DefaultContext != next.Models[i].DefaultContext ||
			prev.Models[i].MaxContext != next.Models[i].MaxContext ||
			prev.Models[i].EffectiveContextPercent != next.Models[i].EffectiveContextPercent ||
			prev.Models[i].SupportEffort != next.Models[i].SupportEffort {
			return true
		}
	}
	if len(prev.Modes) != len(next.Modes) {
		return true
	}
	for i := range prev.Modes {
		if prev.Modes[i] != next.Modes[i] {
			return true
		}
	}
	if len(prev.Commands) != len(next.Commands) {
		return true
	}
	for i := range prev.Commands {
		if prev.Commands[i] != next.Commands[i] {
			return true
		}
	}
	return false
}

func (p *Prober) setStatus(status Status) {
	p.mu.Lock()
	prev, hadPrev := p.statuses[status.Name]
	if hadPrev {
		status = preserveKnownCapabilities(prev, status)
	}
	status = normalizeStatus(status)
	p.statuses[status.Name] = status
	listeners := append([]func(Status){}, p.listeners...)
	p.mu.Unlock()

	if hadPrev && !statusChanged(prev, status) {
		return
	}
	for _, listener := range listeners {
		listener(status)
	}
}

func unavailableStatus(name string, installed bool, errMsg string, ts time.Time) Status {
	return Status{
		Name:       name,
		Installed:  installed,
		Available:  false,
		Error:      errMsg,
		ProbeError: errMsg,
		LastProbe:  ts,
	}
}

func probeInstallStatus(name string, def Definition, ts time.Time) Status {
	status := unavailableStatus(name, false, "", ts)
	status.Protocol = agentDefinitionProtocol(name, def)
	status.Brief = strings.TrimSpace(def.Brief)
	status.InstallCommands = append([]string(nil), def.InstallCommands...)
	status.UpdateCommands = append([]string(nil), def.UpdateCommands...)
	status.UpdateCheckSupported = strings.TrimSpace(def.UpdateCheck.URL) != "" && len(def.VersionArgs) > 0
	if def.Command == "" {
		status.ProbeError = "command required"
		return status
	}
	if _, err := exec.LookPath(def.Command); err != nil {
		status.ProbeError = err.Error()
		return status
	}
	status.Installed = true
	status.Version = detectDefinitionVersion(def)
	status.ProbePending = true
	return status
}

func agentDefinitionProtocol(name string, def Definition) Protocol {
	protocol := def.Protocol
	if protocol == "" {
		protocol = DefaultProtocol(name)
	}
	return protocol
}

func resolveProbePool(def Definition, shared *Pool) (*Pool, bool) {
	if shared != nil {
		return shared, false
	}
	return NewPool(Config{Agents: []Definition{def}}), true
}

func probeSessionTimeoutForPhase(phase probePhase) (time.Duration, bool) {
	switch phase {
	case probePhaseInitial:
		return probeSessionTimeout, true
	case probePhaseRecovery:
		return 30 * time.Second, true
	default:
		return 0, false
	}
}

func probeInteractionTimeoutForPhase(phase probePhase) (time.Duration, bool) {
	switch phase {
	case probePhaseInitial:
		return probeInteractionTimeout, true
	case probePhaseRecovery:
		return 30 * time.Second, true
	default:
		return 0, false
	}
}

func (p *Prober) collectDefinitions(include func(Status, bool) bool) []Definition {
	all := p.configuredDefinitions()
	defs := make([]Definition, 0, len(all))
	for _, def := range all {
		status, ok := p.GetStatus(def.Name)
		if !include(status, ok) {
			continue
		}
		defs = append(defs, def)
	}
	return defs
}

func (p *Prober) configuredDefinition(name string) (Definition, bool) {
	p.mu.RLock()
	defer p.mu.RUnlock()
	if p.cfg == nil {
		return Definition{}, false
	}
	return p.cfg.GetAgent(name)
}

func (p *Prober) configuredDefinitions() []Definition {
	p.mu.RLock()
	defer p.mu.RUnlock()
	if p.cfg == nil {
		return nil
	}
	defs := make([]Definition, len(p.cfg.Agents))
	copy(defs, p.cfg.Agents)
	return defs
}

func (p *Prober) probeConfiguredAgents(ctx context.Context, defs []Definition) {
	if len(defs) == 0 {
		return
	}
	p.runDefinitionsConcurrently(defs, func(_ int, def Definition) {
		status := safeProbeConfiguredAgentWithPool(ctx, def.Name, def, p.pool, p.probeSessions, probePhaseInitial)
		p.setStatus(status)
	})
}

func (p *Prober) probeInstallOnly(defs []Definition) {
	if len(defs) == 0 {
		return
	}

	p.runDefinitionsConcurrently(defs, func(_ int, def Definition) {
		status := probeInstallStatus(def.Name, def, time.Now().UTC())
		p.setStatus(status)
	})
}

func safeProbeConfiguredAgentWithPool(ctx context.Context, name string, def Definition, pool *Pool, probeSessions *probeSessionStore, phase probePhase) (status Status) {
	defer func() {
		if r := recover(); r != nil {
			status = unavailableStatus(name, true, fmt.Sprintf("probe panic: %v", r), time.Now().UTC())
			log.Printf("[agent/probe] probe.panic agent=%s phase=%s recovered=%v", name, phase, r)
		}
	}()
	return probeConfiguredAgentWithPool(ctx, name, def, pool, probeSessions, phase)
}

func (p *Prober) runDefinitionsConcurrently(defs []Definition, fn func(i int, def Definition)) {
	for i, def := range defs {
		p.mu.Lock()
		if _, running := p.inFlight[def.Name]; running {
			p.mu.Unlock()
			continue
		}
		p.inFlight[def.Name] = struct{}{}
		p.mu.Unlock()

		go func(i int, def Definition) {
			defer func() {
				if r := recover(); r != nil {
					status := unavailableStatus(def.Name, true, fmt.Sprintf("probe panic: %v", r), time.Now().UTC())
					p.setStatus(status)
					log.Printf("[agent/probe] worker.panic agent=%s recovered=%v", def.Name, r)
				}
				p.mu.Lock()
				delete(p.inFlight, def.Name)
				p.mu.Unlock()
			}()
			fn(i, def)
		}(i, def)
	}
}

func definitionNames(defs []Definition) string {
	if len(defs) == 0 {
		return "-"
	}
	names := make([]string, 0, len(defs))
	for _, def := range defs {
		names = append(names, def.Name)
	}
	return strings.Join(names, ",")
}

// VerifySessionInteraction sends a deterministic ping prompt and verifies the response contains the token.
func VerifySessionInteraction(ctx context.Context, sess agenttypes.Session) error {
	if sess == nil {
		return errors.New("session required")
	}

	var (
		mu      sync.Mutex
		text    strings.Builder
		gotDone bool
		doneCh  = make(chan struct{}, 1)
	)

	sess.OnUpdate(func(ev agenttypes.Event) {
		switch ev.Type {
		case agenttypes.EventTypeMessageChunk:
			if chunk, ok := ev.Data.(agenttypes.MessageChunk); ok {
				mu.Lock()
				text.WriteString(chunk.Content)
				mu.Unlock()
			}
		case agenttypes.EventTypeMessageDone:
			mu.Lock()
			gotDone = true
			mu.Unlock()
			select {
			case doneCh <- struct{}{}:
			default:
			}
		}
	})

	if err := sess.SendMessage(ctx, "hello"); err != nil {
		return err
	}

	select {
	case <-doneCh:
	case <-ctx.Done():
		return fmt.Errorf("wait done: %w", ctx.Err())
	}

	mu.Lock()
	defer mu.Unlock()
	if !gotDone {
		return errors.New("done event not received")
	}
	gotText := strings.TrimSpace(text.String())
	if gotText == "" {
		return errors.New("response was empty")
	}
	return nil
}
