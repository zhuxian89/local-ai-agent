package api

import (
	"mindfs/server/internal/device"
	"net/http"
	"runtime"
)

func (h *HTTPHandler) computer() *device.Computer {
	result := &device.Computer{Version: h.Version, OS: runtime.GOOS}
	if h.Standalone {
		updater, err := h.selfUpdater()
		if err == nil {
			result.Target = updater.LastTarget()
		}
	}
	sample, err := systemStats.Read()
	if err != nil {
		result.Error = err.Error()
	} else {
		result.Stats = &sample
	}
	return result
}

func (h *HTTPHandler) computers(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	local := h.computer()
	name := "本机"
	if local.Stats != nil && local.Stats.Host != "" {
		name = local.Stats.Host
	}
	rows := []device.ComputerRow{{ID: "local", Name: name, Online: true, Computer: local}}
	var problem string
	if h.AppContext != nil && h.AppContext.Devices != nil {
		peers, err := h.AppContext.Devices.Computers(r.Context(), deviceBrowser(r))
		if err != nil {
			problem = err.Error()
		}
		rows = append(rows, peers...)
	}
	respondJSON(w, 200, map[string]any{"items": rows, "error": problem})
}
