package codex

import (
	"context"
	"encoding/json"
	"os/exec"

	"mindfs/server/internal/agent/types"
)

// model/list omits token limits. Read them from the same binary's bundled
// catalog without refreshing the user's cache or contacting a provider.
func loadContextLimits(ctx context.Context, command string, env map[string]string, models []types.ModelInfo) error {
	cmd := exec.CommandContext(ctx, command, "debug", "models", "--bundled")
	for k, v := range env {
		cmd.Env = append(cmd.Env, k+"="+v)
	}
	data, err := cmd.Output()
	if err != nil {
		return err
	}
	return applyContextLimits(data, models)
}

func applyContextLimits(data []byte, models []types.ModelInfo) error {
	var catalog struct {
		Models []struct {
			Slug    string `json:"slug"`
			Default int    `json:"context_window"`
			Max     int    `json:"max_context_window"`
			Percent int    `json:"effective_context_window_percent"`
		} `json:"models"`
	}
	if err := json.Unmarshal(data, &catalog); err != nil {
		return err
	}
	for i := range models {
		for _, entry := range catalog.Models {
			if entry.Slug == models[i].ID && entry.Default > 0 && entry.Max > entry.Default {
				models[i].DefaultContext = entry.Default
				models[i].MaxContext = entry.Max
				models[i].EffectiveContextPercent = entry.Percent
				break
			}
		}
	}
	return nil
}
