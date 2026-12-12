package agent

import (
	"context"
	"log"
	"net/url"
	"strings"
	"time"

	"mindfs/server/internal/agent/codex"
	agenttypes "mindfs/server/internal/agent/types"
)

const (
	RelayProtocolOpenAI    = "openai-compatible"
	RelayProtocolAnthropic = "anthropic-compatible"
	RelayProtocolGemini    = "gemini-compatible"

	relayModelsFetchTimeout   = 6 * time.Second
	codexBuiltinModelsTimeout = 5 * time.Second
)

var codexBuiltinModelsLoader = codex.ListBuiltinModels

// RelayEndpoint describes the third-party relay currently active for an agent.
type RelayEndpoint struct {
	BaseURL  string
	APIKey   string
	Protocol string
}

// SupplementActiveRelayModels preserves built-in, session and relay order, first source wins.
func SupplementActiveRelayModels(
	ctx context.Context,
	agentName string,
	def Definition,
	native []agenttypes.ModelInfo,
) []agenttypes.ModelInfo {
	native = restoreCodexOfficialNativeModels(ctx, agentName, def, native)
	endpoint, ok := DiscoverActiveRelayEndpoint(agentName, def)
	if !ok {
		return native
	}

	fetchCtx, cancel := context.WithTimeout(ctx, relayModelsFetchTimeout)
	defer cancel()

	relayModels, err := FetchActiveRelayModels(fetchCtx, endpoint)
	if err != nil {
		log.Printf("[agent/relay-models] fetch.skip agent=%s host=%s protocol=%s err=%v",
			strings.TrimSpace(agentName), safeHostForLog(endpoint.BaseURL), endpoint.Protocol, sanitizeRelayError(err))
		return native
	}
	merged := MergeRelayModels(native, relayModels)
	log.Printf("[agent/relay-models] fetch.done agent=%s host=%s native=%d relay=%d merged=%d",
		strings.TrimSpace(agentName), safeHostForLog(endpoint.BaseURL), len(native), len(relayModels), len(merged))
	return merged
}

func restoreCodexOfficialNativeModels(
	ctx context.Context,
	agentName string,
	def Definition,
	reported []agenttypes.ModelInfo,
) []agenttypes.ModelInfo {
	if !strings.EqualFold(strings.TrimSpace(agentName), "codex") {
		return reported
	}
	if strings.TrimSpace(def.Command) == "" {
		return reported
	}
	builtinCtx, cancel := context.WithTimeout(ctx, codexBuiltinModelsTimeout)
	defer cancel()

	builtin, err := codexBuiltinModelsLoader(builtinCtx, def.Command, def.Args, def.Env)
	if err != nil {
		log.Printf("[agent/relay-models] codex.builtin.skip err=%v", err)
		return reported
	}
	if len(builtin) == 0 {
		return reported
	}
	merged := MergeOfficialNativeModels(builtin, reported)
	log.Printf("[agent/relay-models] codex.builtin.merged builtin=%d reported=%d merged=%d",
		len(builtin), len(reported), len(merged))
	return merged
}

// MergeOfficialNativeModels places official built-in models (with their full
// authentic metadata such as display name, description, and reasoning efforts)
// ahead of session-reported models, overriding degraded relay cache entries for
// matching model IDs while keeping additional models reported by the session.
func MergeOfficialNativeModels(builtin []agenttypes.ModelInfo, reported []agenttypes.ModelInfo) []agenttypes.ModelInfo {
	if len(builtin) == 0 {
		return reported
	}
	out := append([]agenttypes.ModelInfo(nil), builtin...)
	seen := make(map[string]bool, len(builtin)+len(reported))
	for _, model := range builtin {
		seen[strings.TrimSpace(model.ID)] = true
	}
	for _, model := range reported {
		id := strings.TrimSpace(model.ID)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, model)
	}
	return out
}

// MergeRelayModels keeps all native models (and their official metadata) first
// in their original order, deduplicates relay model IDs against native models
// and against themselves, and appends extra relay models at the end.
func MergeRelayModels(native []agenttypes.ModelInfo, relayModelIDs []string) []agenttypes.ModelInfo {
	if len(relayModelIDs) == 0 {
		return native
	}
	out := append([]agenttypes.ModelInfo(nil), native...)
	seen := make(map[string]bool, len(out)+len(relayModelIDs))
	for _, model := range out {
		if id := strings.TrimSpace(model.ID); id != "" {
			seen[id] = true
		}
	}
	for _, raw := range relayModelIDs {
		id := strings.TrimSpace(raw)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, agenttypes.ModelInfo{ID: id, Name: id})
	}
	return out
}

func safeHostForLog(raw string) string {
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Host == "" {
		return ""
	}
	return parsed.Host
}
