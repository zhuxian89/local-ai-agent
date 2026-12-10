package acp

import (
	"context"
	"encoding/json"
	"errors"

	sdk "github.com/coder/acp-go-sdk"
)

// Use the SDK's ordered JSON-RPC connection. Its legacy model selector is
// still used by installed agents, but its session/update union predates compaction.
func (c *mindfsClient) handleMethod(ctx context.Context, method string, params json.RawMessage) (any, *sdk.RequestError) {
	switch method {
	case sdk.ClientMethodSessionUpdate:
		return nil, c.readSessionUpdate(ctx, params)
	case sdk.ClientMethodSessionRequestPermission:
		return callClient(ctx, params, c.RequestPermission)
	case sdk.ClientMethodFsReadTextFile:
		return callClient(ctx, params, c.ReadTextFile)
	case sdk.ClientMethodFsWriteTextFile:
		return callClient(ctx, params, c.WriteTextFile)
	case sdk.ClientMethodTerminalCreate:
		return callClient(ctx, params, c.CreateTerminal)
	case sdk.ClientMethodTerminalKill:
		return callClient(ctx, params, c.KillTerminal)
	case sdk.ClientMethodTerminalOutput:
		return callClient(ctx, params, c.TerminalOutput)
	case sdk.ClientMethodTerminalRelease:
		return callClient(ctx, params, c.ReleaseTerminal)
	case sdk.ClientMethodTerminalWaitForExit:
		return callClient(ctx, params, c.WaitForTerminalExit)
	default:
		result, err := c.HandleExtensionMethod(ctx, method, params)
		return result, clientError(err)
	}
}

func callClient[P, R any, V interface {
	*P
	Validate() error
}](ctx context.Context, raw json.RawMessage, handle func(context.Context, P) (R, error)) (any, *sdk.RequestError) {
	var params P
	if err := json.Unmarshal(raw, &params); err != nil {
		return nil, sdk.NewInvalidParams(map[string]any{"error": err.Error()})
	}
	if err := V(&params).Validate(); err != nil {
		return nil, sdk.NewInvalidParams(map[string]any{"error": err.Error()})
	}
	result, err := handle(ctx, params)
	return result, clientError(err)
}

func clientError(err error) *sdk.RequestError {
	if err == nil {
		return nil
	}
	var rpcErr *sdk.RequestError
	if errors.As(err, &rpcErr) {
		return rpcErr
	}
	detail := map[string]any{"error": err.Error()}
	if errors.Is(err, context.Canceled) {
		return sdk.NewRequestCancelled(detail)
	}
	return sdk.NewInternalError(detail)
}
