package device

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"mindfs/server/internal/fs"
	"mindfs/server/internal/relay"
	"mindfs/server/internal/session"
)

func TestDeviceNames(t *testing.T) {
	targets := []Target{{Name: "Linux", Online: true}, {Name: "Linux Prod", Online: true}, {Name: "MacBook Pro", Online: true}, {Name: "Windows"}}
	for _, test := range []struct {
		text  string
		count int
		fail  bool
	}{
		{"@Linux，检查一下", 1, false}, {"@MacBook Pro 继续", 1, false}, {"@Linux Prod 挂了吗", 0, true}, {"@Windows", 0, true},
		{"x@Linux [file: @Linux ]\n> @Linux\n`@Linux`\n```\n@Linux\n```", 0, false},
		{"@MacBook Pro @Linux", 2, false}, {"@Linuxes", 0, false},
	} {
		got, err := Mentions(test.text, targets)
		if (err != nil) != test.fail || len(got) != test.count {
			t.Errorf("%q -> %v %v", test.text, got, err)
		}
	}
	if _, e := Mentions("@Linux", append(targets, Target{Name: "Linux"})); e == nil {
		t.Fatal("duplicate name")
	}
}

func openDevice(t *testing.T) (*Service, *session.Manager) {
	t.Helper()
	dir := t.TempDir()
	t.Setenv("HOME", dir)
	t.Setenv("IDE_AGENT_DATA_DIR", dir)
	t.Setenv("MINDFS_AGENTS_CONFIG", dir+"/agents.json")
	t.Setenv("IDE_AGENT_REMOTE_HOST_DIR", dir)
	mgr := session.NewManager(fs.NewRootInfo("root", "Demo", t.TempDir()))
	s, e := Open(t.Context(), dir)
	if e != nil {
		t.Fatal(e)
	}
	s.Roots = func() []fs.RootInfo {
		return []fs.RootInfo{mgr.Root(), {ID: "project", Name: "project"}, {ID: "proj", Name: "proj"}}
	}
	s.Manager = func(string) (*session.Manager, error) { return mgr, nil }
	t.Cleanup(func() { s.Close(); mgr.Shutdown() })
	return s, mgr
}

func TestReceiverIdempotenceAndIsolation(t *testing.T) {
	s, mgr := openDevice(t)
	var calls atomic.Int32
	s.Run = func(ctx context.Context, j Job) Result {
		calls.Add(1)
		return Result{Status: "completed", Reply: j.Key}
	}
	run := func(chat, id string) string {
		e := Envelope{Source: "source", Name: "Mac", Payload: Request{Op: "start", ID: id, Chat: Chat{"src", chat}, Message: "query"}}
		r, err := s.receive(t.Context(), "target", Settings{Root: "root"}, e)
		if err != nil || r.Status != "completed" {
			t.Fatalf("%#v %v", r, err)
		}
		return r.Reply
	}
	a := run("A", "1")
	if run("A", "1") != a || run("A", "2") != a || run("B", "1") == a || calls.Load() != 3 {
		t.Fatal("wrong session or duplicate execution")
	}
	if e := mgr.Delete(t.Context(), a); e != nil {
		t.Fatal(e)
	}
	if run("A", "3") == a {
		t.Fatal("reused removed session")
	}
	if _, e := s.receive(t.Context(), "target", Settings{Root: "root"}, Envelope{Source: "source", Payload: Request{ID: "unknown", Op: "get"}}); e == nil || calls.Load() != 4 {
		t.Fatal("query created a turn")
	}
}

func TestReceiverOnlyExplicitStopCancels(t *testing.T) {
	s, _ := openDevice(t)
	stopped := make(chan struct{})
	s.Run = func(ctx context.Context, j Job) Result {
		<-ctx.Done()
		close(stopped)
		return Result{Status: "cancelled"}
	}
	s.Cancel = func(context.Context, string, string, string) error { return nil }
	cfg := Settings{Root: "root"}
	env := Envelope{Source: "source", Name: "Mac", Payload: Request{Op: "start", ID: "1", Chat: Chat{"src", "a"}, Message: "query"}}
	ctx, cancel := context.WithCancel(t.Context())
	r, err := s.receive(ctx, "target", cfg, env)
	cancel()
	if err != nil || r.Status != "running" {
		t.Fatal(r, err)
	}
	select {
	case <-stopped:
		t.Fatal("transport disconnected and cancelled job")
	default:
	}
	env.Payload.Op = "cancel"
	r, err = s.receive(t.Context(), "target", cfg, env)
	if err != nil || r.Status != "cancelled" {
		t.Fatal(r, err)
	}
}

func waitStatus(t *testing.T, s *Service, chat Chat, id, status string) Activity {
	t.Helper()
	deadline := time.Now().Add(8 * time.Second)
	var got []Activity
	for time.Now().Before(deadline) {
		var err error
		got, err = s.Activities(t.Context(), "local", chat, id)
		if err != nil {
			t.Fatal(err)
		}
		if len(got) == 1 && got[0].Status == status {
			return got[0]
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("expected %s, got %+v", status, got)
	return Activity{}
}

func TestAsyncPendingAndAutomaticReply(t *testing.T) {
	s, _ := openDevice(t)
	var starts, gets atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var cmd command
		if err := json.NewDecoder(r.Body).Decode(&cmd); err != nil {
			t.Error(err)
			return
		}
		enc := json.NewEncoder(w)
		switch cmd.Op {
		case "list":
			enc.Encode([]Target{{ID: "linux", Name: "Linux", Root: "root", Online: true}})
		case "verify":
			enc.Encode(struct{}{})
		case "dispatch":
			p := cmd.Payload
			if p.Op == "start" {
				starts.Add(1)
				enc.Encode(Result{ID: p.ID, Status: "waiting_for_user"})
				return
			}
			gets.Add(1)
			enc.Encode(Result{ID: p.ID, Status: "completed", Reply: "done"})
		}
	}))
	defer server.Close()
	if err := s.store.Save(relay.Credentials{Relay: relay.RelayCredentials{NodeID: "mac", DeviceToken: "test", Endpoint: "ws" + strings.TrimPrefix(server.URL, "http") + "/ws/connector"}}); err != nil {
		t.Fatal(err)
	}
	begin := func(msg string) *Turn {
		turn, err := s.Begin(t.Context(), "local", Chat{"root", "A"}, msg)
		if err != nil || turn == nil {
			t.Fatal(err)
		}
		return turn
	}
	turn := begin("@Linux check")
	call := func(input string) Result {
		v, err := turn.call(t.Context(), "ask_device", []byte(input))
		if err != nil {
			t.Fatal(err)
		}
		return v.(Result)
	}
	start := `{"target":"linux","message":"test"}`
	first := call(start)
	if first.Status != "submitted" {
		t.Fatal(first)
	}
	turn.Close()
	waitStatus(t, s, turn.chat, first.ID, "waiting_for_user")
	turn = begin("local question")
	defer turn.Close()
	if !strings.Contains(turn.Hint, first.ID) || call(start).ID != first.ID {
		t.Fatal("lost pending request")
	}
	get := "{\"request_id\":\"" + first.ID + "\"}"
	if call(get).Status != "waiting_for_user" || gets.Load() != 0 {
		t.Fatal("MCP must not poll")
	}
	if got := waitStatus(t, s, turn.chat, first.ID, "completed"); got.Reply != "done" || starts.Load() != 1 || gets.Load() != 1 {
		t.Fatal("duplicate start or missing reply", got)
	}
	if call(get).Reply != "done" || starts.Load() != 1 {
		t.Fatal("original result not available")
	}
	links, err := turn.links()
	if err != nil || links[0].Pending != "" {
		t.Fatal(links, err)
	}
}

func TestBridgeConcurrentScopes(t *testing.T) {
	var b Bridge
	defer b.Close()
	open := func(id string) (string, func()) {
		url, close, err := b.Attach(id, func(context.Context, string, json.RawMessage) (any, error) { return id, nil })
		if err != nil {
			t.Fatal(err)
		}
		return url, close
	}
	a, detach := open("session-A")
	bURL, closeB := open("session-B")
	defer closeB()
	request := func(url string) *http.Response {
		resp, e := http.Post(url, "application/json", strings.NewReader(`{"id":1,"method":"tools/call","params":{"name":"list_devices"}}`))
		if e != nil {
			t.Fatal(e)
		}
		return resp
	}
	for u, want := range map[string]string{a: "session-A", bURL: "session-B"} {
		r := request(u)
		var v struct {
			Result struct{ Content []struct{ Text string } }
		}
		if e := json.NewDecoder(r.Body).Decode(&v); e != nil || !strings.Contains(v.Result.Content[0].Text, want) {
			t.Fatal(e)
		}
		r.Body.Close()
	}
	detach()
	r := request(a)
	defer r.Body.Close()
	if r.StatusCode != 404 {
		t.Fatal("inactive tool still accessible")
	}
}

func TestDeviceStopOvertakesStart(t *testing.T) {
	s, _ := openDevice(t)
	cfg := Settings{Root: "root"}
	s.Run = func(context.Context, Job) Result {
		t.Error("cancelled task executed")
		return Result{Status: "completed"}
	}
	e := Envelope{Source: "Mac", Payload: Request{Chat: Chat{"project", "A"}, ID: "task", Message: "do work"}}
	for _, op := range []string{"cancel", "start", "get"} {
		e.Payload.Op = op
		r, err := s.receive(t.Context(), "Linux", cfg, e)
		if err != nil || r.Status != "cancelled" {
			t.Fatal(op, r, err)
		}
	}
}

func TestDeviceLostReceiptRestartAndReplay(t *testing.T) {
	s, _ := openDevice(t)
	var starts atomic.Int32
	relayServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var in command
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			t.Error(err)
			return
		}
		switch in.Op {
		case "list":
			json.NewEncoder(w).Encode([]Target{{ID: "linux", Name: "Linux", Root: "test", Online: true}})
		case "verify", "configure":
			json.NewEncoder(w).Encode(struct{}{})
		case "dispatch":
			if in.Payload.Op == "start" {
				starts.Add(1)
				// End the response before delivering the receipt.
				return
			}
			json.NewEncoder(w).Encode(Result{ID: in.Payload.ID, Status: "completed", Reply: "original"})
		}
	}))
	defer relayServer.Close()
	err := s.store.Save(relay.Credentials{Relay: relay.RelayCredentials{NodeID: "test", DeviceToken: "test", Endpoint: "ws" + strings.TrimPrefix(relayServer.URL, "http") + "/ws/connector"}})
	if err != nil {
		t.Fatal(err)
	}
	ctx := t.Context()
	if err = s.Configure(ctx, "local", "local project", Settings{Enabled: true, Root: "original-root", Agent: "codex"}); err != nil {
		t.Fatal(err)
	}
	a := Chat{"project", "A"}
	turn, err := s.Begin(ctx, "local", a, "@Linux test")
	if err != nil {
		t.Fatal(err)
	}
	result, err := turn.call(ctx, "ask_device", []byte(`{"target":"linux","message":"run once"}`))
	if err != nil || result.(Result).Status != "submitted" {
		t.Fatal(result, err)
	}
	turn.Close()
	waitStatus(t, s, a, result.(Result).ID, "unknown")
	s.Close()
	reopened, err := Open(ctx, os.Getenv("IDE_AGENT_DATA_DIR"))
	if err != nil {
		t.Fatal(err)
	}
	defer reopened.Close()
	settings, err := reopened.Settings(ctx, "local")
	if err != nil || settings.Root != "original-root" {
		t.Fatal(settings, err)
	}
	again, err := reopened.Begin(ctx, "local", a, "continue")
	if err != nil || again == nil {
		t.Fatal(err)
	}
	defer again.Close()
	req, _ := json.Marshal(map[string]string{"request_id": result.(Result).ID})
	other, err := reopened.Begin(ctx, "local", Chat{"project", "B"}, "@Linux unrelated")
	if err != nil {
		t.Fatal(err)
	}
	defer other.Close()
	if _, err = other.call(ctx, "ask_device", req); err == nil {
		t.Fatal("cross-session request accepted")
	}
	waitStatus(t, reopened, a, result.(Result).ID, "completed")
	got, err := again.call(ctx, "ask_device", req)
	if err != nil || got.(Result).Reply != "original" || starts.Load() != 1 {
		t.Fatal(got, err, starts.Load())
	}
	if err = reopened.Forget(ctx, a.Root, a.Key); err != nil {
		t.Fatal(err)
	}
	if _, err = again.call(ctx, "ask_device", req); err == nil {
		t.Fatal("deleted link still usable")
	}
}

func TestOrdinaryMentionsWithoutCollaboration(t *testing.T) {
	s, _ := openDevice(t)
	ctx := t.Context()
	check := func() {
		t.Helper()
		if items, err := s.ResolveMentions(ctx, "local", "@Override"); err != nil || len(items) != 0 {
			t.Fatal(items, err)
		}
		if turn, err := s.Begin(ctx, "local", Chat{"test", "A"}, "解释 @scope/package"); err != nil || turn != nil {
			t.Fatal(turn, err)
		}
		if _, err := s.List(ctx, "local"); err == nil {
			t.Fatal("device list should report unsupported access")
		}
	}
	check()
	server := httptest.NewServer(http.NotFoundHandler())
	defer server.Close()
	if err := s.store.Save(relay.Credentials{Relay: relay.RelayCredentials{NodeID: "mac", DeviceToken: "test", Endpoint: "ws" + strings.TrimPrefix(server.URL, "http") + "/ws/connector"}}); err != nil {
		t.Fatal(err)
	}
	check()
}

func TestDeviceMentionsDuringRelayOutage(t *testing.T) {
	s, _ := openDevice(t)
	ctx := t.Context()
	chat := Chat{"root", "local-only"}
	var status atomic.Int32
	status.Store(http.StatusServiceUnavailable)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch code := int(status.Load()); code {
		case http.StatusOK:
			json.NewEncoder(w).Encode([]Target{{ID: "mac", Name: "MacBook Pro", Online: true}, {ID: "linux", Name: "Linux", Online: true}})
		case http.StatusServiceUnavailable:
			http.Error(w, "service down", code)
		default:
			w.WriteHeader(code)
			json.NewEncoder(w).Encode(map[string]string{"error": "relay error"})
		}
	}))
	defer server.Close()
	if err := s.store.Save(relay.Credentials{Relay: relay.RelayCredentials{
		NodeID: "source", DeviceToken: "test", Endpoint: "ws" + strings.TrimPrefix(server.URL, "http") + "/ws/connector",
	}}); err != nil {
		t.Fatal(err)
	}

	check := func(text string, wantError bool) {
		t.Helper()
		targets, err := s.ResolveMentions(ctx, "local", text)
		if (err != nil) != wantError || len(targets) != 0 {
			t.Errorf("preflight %q: targets=%v err=%v", text, targets, err)
		}
		turn, err := s.Begin(ctx, "local", chat, text)
		if turn != nil {
			turn.Close()
		}
		if (err != nil) != wantError || turn != nil {
			t.Errorf("send %q: turn=%t err=%v", text, turn != nil, err)
		}
	}
	check("解释 @Override", false)
	check("解释 @scope/package", false)
	check("@scope/package 怎么安装", false)
	check("@Override", false)
	check("@Linux 读日志", true)
	check("@Linux服务器，查日志", true)

	status.Store(http.StatusOK)
	if targets, err := s.List(ctx, "local"); err != nil || len(targets) != 2 {
		t.Fatalf("list: %v %v", targets, err)
	}
	status.Store(http.StatusBadGateway)
	check("帮我问 @MacBook Pro", true)
	check("解释 @Override，再问 @Linux，检查日志", true)
	check("解释 @Linuxes 和 `@Linux`", false)
	check("@Override public String toString()", false)
	if _, err := s.List(ctx, "local"); err == nil {
		t.Fatal("explicit discovery should report the outage")
	}
	status.Store(http.StatusForbidden)
	check("请联系 @Linux", true)
	status.Store(http.StatusOK)
	if targets, err := s.ResolveMentions(ctx, "local", "问 @Linux"); err != nil || len(targets) != 1 || targets[0].ID != "linux" {
		t.Fatalf("after recovery: %v %v", targets, err)
	}
	turn, err := s.Begin(ctx, "local", Chat{"root", "linked"}, "@Linux 读日志")
	if err != nil || turn == nil {
		t.Fatalf("link after recovery: %v", err)
	}
	turn.Close()
	server.Close()
	check("解释 @Override", false)
	check("请联系 @Linux", true)
	restarted, err := Open(ctx, os.Getenv("IDE_AGENT_DATA_DIR"))
	if err != nil {
		t.Fatal(err)
	}
	defer restarted.Close()
	if _, err := restarted.ResolveMentions(ctx, "local", "请联系 @Linux"); err == nil {
		t.Fatal("a previously linked device became plain text after restart")
	}
	if linked, err := s.HasLinks(ctx, chat); err != nil || linked {
		t.Fatalf("unexpected link: %t %v", linked, err)
	}
}

func TestStopTargetsOnlyOriginalTurn(t *testing.T) {
	s, _ := openDevice(t)
	var stopped []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var cmd command
		if err := json.NewDecoder(r.Body).Decode(&cmd); err != nil {
			t.Error(err)
			return
		}
		switch cmd.Op {
		case "dispatch":
			if cmd.Payload.Op != "cancel" {
				t.Error(cmd.Payload.Op)
			}
			stopped = append(stopped, cmd.Payload.ID)
			json.NewEncoder(w).Encode(Result{ID: cmd.Payload.ID, Status: "cancelled"})
		case "list":
			json.NewEncoder(w).Encode([]Target{{ID: "lin", Root: "x", Name: "Linux", Online: true}})
		case "verify":
			json.NewEncoder(w).Encode(struct{}{})
		}
	}))
	defer server.Close()
	if err := s.store.Save(relay.Credentials{Relay: relay.RelayCredentials{NodeID: "mac", DeviceToken: "test", Endpoint: "ws" + strings.TrimPrefix(server.URL, "http") + "/ws/connector"}}); err != nil {
		t.Fatal(err)
	}
	chat := Chat{"proj", "a"}
	old, err := s.Begin(t.Context(), "local", chat, "@Linux check")
	if err != nil {
		t.Fatal(err)
	}
	old.active["old"] = Target{ID: "lin", Root: "x"}
	stop, err := s.PrepareStop(t.Context(), "local", chat)
	if err != nil {
		t.Fatal(err)
	}
	old.Close()
	next, err := s.Begin(t.Context(), "local", chat, "continue")
	if err != nil {
		t.Fatal(err)
	}
	defer next.Close()
	next.active["new"] = Target{ID: "lin", Root: "x"}
	if err = stop(); err != nil || len(stopped) != 1 || stopped[0] != "old" || next.stopped {
		t.Fatal(err, stopped)
	}
}
