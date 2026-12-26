package device

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Each authorized session gets its own unguessable URL on a loopback-only listener.
// A URL has no execution authority between turns.
type Bridge struct {
	mu       sync.Mutex
	listener net.Listener
	urls     map[string]string
	calls    map[string]ToolCall
}

type ToolCall func(context.Context, string, json.RawMessage) (any, error)

func (b *Bridge) Attach(session string, call ToolCall) (string, func(), error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.listener == nil {
		l, err := net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			return "", nil, err
		}
		b.listener = l
		b.urls = make(map[string]string)
		b.calls = make(map[string]ToolCall)
		srv := http.Server{Handler: b, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second}
		go srv.Serve(l)
	}
	path := b.urls[session]
	if path == "" {
		path = "/" + rand.Text()
		b.urls[session] = path
	}
	if b.calls[path] != nil {
		return "", nil, errors.New("设备协作正在执行")
	}
	b.calls[path] = call
	return "http://" + b.listener.Addr().String() + path, func() { b.mu.Lock(); delete(b.calls, path); b.mu.Unlock() }, nil
}

func (b *Bridge) Close() {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.listener != nil {
		b.listener.Close()
		clear(b.calls)
	}
}

const tools = `{"tools":[
 {"name":"list_devices","description":"List only devices linked to this chat. Check pending_request_id before continuing.","inputSchema":{"type":"object","properties":{},"additionalProperties":false}},
 {"name":"ask_device","description":"Send target and message once. When the remote device finishes, this chat is woken automatically with the reply so you can continue analyzing. Do not wait, poll or resubmit. Use request_id alone to read a previous result when needed.","inputSchema":{"type":"object","properties":{"target":{"type":"string"},"message":{"type":"string"},"request_id":{"type":"string"}},"additionalProperties":false}}
]}`

func (b *Bridge) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		w.WriteHeader(405)
		return
	}
	if r.Host != b.listener.Addr().String() || r.Header.Get("Origin") != "" {
		w.WriteHeader(403)
		return
	}
	b.mu.Lock()
	call := b.calls[r.URL.Path]
	b.mu.Unlock()
	if call == nil {
		w.WriteHeader(404)
		return
	}
	var in struct {
		ID     json.RawMessage
		Method string
		Params struct {
			ProtocolVersion, Name string
			Arguments             json.RawMessage
		}
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&in) != nil {
		w.WriteHeader(400)
		return
	}
	if len(in.ID) == 0 {
		w.WriteHeader(202)
		return
	}
	result := map[string]any{"jsonrpc": "2.0", "id": in.ID}
	switch in.Method {
	case "initialize":
		result["result"] = map[string]any{"protocolVersion": in.Params.ProtocolVersion, "serverInfo": map[string]string{"name": "mindfs_devices", "version": "1"}, "capabilities": map[string]any{"tools": struct{}{}}}
	case "ping":
		result["result"] = struct{}{}
	case "tools/list":
		result["result"] = json.RawMessage(tools)
	case "tools/call":
		data, err := call(r.Context(), in.Params.Name, in.Params.Arguments)
		var output string
		if err != nil {
			output = err.Error()
		} else {
			encoded, e := json.Marshal(data)
			if e != nil {
				err = e
				output = e.Error()
			} else {
				output = string(encoded)
			}
		}
		result["result"] = map[string]any{"content": []map[string]string{{"type": "text", "text": output}}, "isError": err != nil}
	default:
		if strings.HasPrefix(in.Method, "notifications/") {
			w.WriteHeader(202)
			return
		}
		result["error"] = map[string]any{"code": -32601, "message": "Method not found"}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}
