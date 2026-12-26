package device

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	agent "mindfs/server/internal/agent/types"
	"mindfs/server/internal/fs"
	"mindfs/server/internal/relay"
	"mindfs/server/internal/session"
)

func gitRoot(t *testing.T, id, name, remote string) fs.RootInfo {
	t.Helper()
	root := fs.NewRootInfo(id, name, t.TempDir())
	for _, args := range [][]string{{"init", "-q"}, {"config", "remote.origin.url", remote}} {
		if out, err := exec.Command("git", append([]string{"-C", root.RootPath}, args...)...).CombinedOutput(); err != nil {
			t.Fatal(err, string(out))
		}
	}
	return root
}

func TestDeviceProjectSelection(t *testing.T) {
	s, _ := openDevice(t)
	ctx := t.Context()
	src := gitRoot(t, "mac", "Demo", "https://account:password@EXAMPLE.org/team/repo.git")
	dest := gitRoot(t, "repo", "another-name", "git@example.org:team/repo.git")
	conflict := gitRoot(t, "conflict", "Demo", "https://example.org/team/other.git")
	origin, err := projectInfo(ctx, src)
	if err != nil || len(origin.Repository) != 64 || strings.Contains(origin.Repository, "password") {
		t.Fatal(origin, err)
	}
	def := fs.RootInfo{ID: "default", Name: "workspace"}
	same := fs.RootInfo{ID: "same", Name: "dEMo"}
	copies := projectConflict{
		{ID: "a", RootPath: filepath.Join("private-a", "src", "Lib")},
		{ID: "b", RootPath: filepath.Join("private-b", "src", "Lib")},
	}.choices()
	if copies[0].Name == copies[1].Name || strings.Contains(copies[0].Name, "private-a") {
		t.Fatal(copies)
	}
	for _, tc := range []struct {
		roots       []fs.RootInfo
		want, match string
	}{
		{[]fs.RootInfo{same, conflict, dest, def}, "repo", "repository"},
		{[]fs.RootInfo{same, conflict, def}, "same", "name"},
		{[]fs.RootInfo{conflict, def}, "default", "default"},
		{[]fs.RootInfo{same, {ID: "other", Name: "demo"}, def}, "", "ambiguous"},
		{[]fs.RootInfo{dest, {ID: "copy", Name: "copy", RootPath: dest.RootPath}, def}, "", "ambiguous"},
		{[]fs.RootInfo{conflict}, "", "missing"},
	} {
		root, kind, err := matchProject(ctx, tc.roots, origin, def.ID)
		if root.ID != tc.want || kind != tc.match || (err != nil) != (tc.want == "") {
			t.Fatal(tc, root, kind, err)
		}
	}
	s.Roots = func() []fs.RootInfo { return []fs.RootInfo{dest, def, same} }
	s.Run = func(_ context.Context, j Job) Result { return Result{Status: "completed", Reply: j.Key} }
	env := Envelope{Source: "mac", Payload: Request{Chat: Chat{"mac", "A"}, Message: "work", Origin: origin, Op: "start", ID: "1"}}
	call := func(project string) Result {
		t.Helper()
		res, err := s.receive(ctx, "linux", Settings{Root: def.ID}, env)
		if err != nil || res.Project != project {
			t.Fatal(res, err)
		}
		return res
	}
	first := call(dest.Name)
	env.Payload.ID = "2"
	env.Payload.Origin = Project{Name: "demo"}
	def.ID = "new-default"
	env.Payload.Choice = same.ID
	if _, err := s.receive(ctx, "linux", Settings{Root: def.ID}, env); err == nil {
		t.Fatal("a stale selection overrode the linked project")
	}
	env.Payload.Choice = ""
	if next := call(dest.Name); next.Reply != first.Reply || next.Match != "linked" {
		t.Fatal(next)
	}
	env.Payload.Chat.Key = "B"
	if next := call(same.Name); next.Reply == first.Reply {
		t.Fatal(next)
	}
	env.Payload.Chat.Key = "C"
	env.Payload.Op = "cancel"
	if res, err := s.receive(ctx, "linux", Settings{Root: def.ID}, env); err != nil || res.Status != "cancelled" {
		t.Fatal(res, err)
	}
	env.Payload.Op = "start"
	if res := call(def.Name); res.Status != "cancelled" {
		t.Fatal(res)
	}
}

func TestDeviceAsyncBridgeAndReceiver(t *testing.T) {
	from, _ := openDevice(t)
	to, manager := openDevice(t)
	ctx := t.Context()
	from.Roots = func() []fs.RootInfo { return []fs.RootInfo{{ID: "src", Name: "Demo"}, {ID: "duplicate", Name: "Lib"}} }
	to.Roots = func() []fs.RootInfo {
		return []fs.RootInfo{{ID: "entry", Name: "workspace"}, {ID: "root", Name: "Demo"},
			{ID: "one", Name: "Lib", RootPath: filepath.Join("branch-a", "Lib")},
			{ID: "two", Name: "Lib", RootPath: filepath.Join("branch-b", "Lib")}}
	}
	var starts, selections atomic.Int32
	stop := make(chan struct{})
	answered := make(chan struct{})
	to.Run = func(ctx context.Context, j Job) Result {
		if j.Message == "choose" {
			selections.Add(1)
			return Result{Status: "completed", Reply: j.Root}
		}
		if j.Root != "root" || j.Model != "collab-model" {
			t.Errorf("unexpected destination %s %s", j.Root, j.Model)
		}
		if j.Message == "stop" {
			<-ctx.Done()
			close(stop)
			return Result{Status: "cancelled"}
		}
		j.Progress(agent.Event{Type: agent.EventTypeToolCall, Data: agent.ToolCall{Kind: agent.ToolKindExecute, Status: "running", Meta: map[string]any{"command": "/bin/git status --token=private"}}})
		q := agent.ToolCall{Kind: agent.ToolKindAskUser, CallID: "question", Status: "running", Meta: map[string]any{"questions": []agent.AskUserQuestionItem{{Question: "Which file?"}}, "internal": "private"}}
		if err := manager.UpsertPendingExchangeAux(ctx, j.Key, session.ExchangeAux{ToolCall: &q}); err != nil {
			t.Error(err)
		}
		select {
		case <-answered:
			return Result{Status: "completed", Reply: "Auto reply"}
		case <-ctx.Done():
			return Result{Status: "cancelled"}
		}
	}
	to.Answer = func(ctx context.Context, root, key, agentName, tool string, answers map[string]string) error {
		if root != "root" || tool != "question" || answers["q_0"] != "file" || agentName != "codex" {
			t.Error("wrong question")
		}
		if err := manager.MarkPendingAskUserAnswered(ctx, key, tool, answers, time.Now()); err != nil {
			return err
		}
		close(answered)
		return nil
	}
	to.Cancel = func(context.Context, string, string, string) error { return nil }
	var secret string
	// Forward the same envelope as Relay, including the configured entry root.
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var cmd command
		if err := json.NewDecoder(r.Body).Decode(&cmd); err != nil {
			t.Error(err)
			return
		}
		switch cmd.Op {
		case "configure":
			secret = cmd.Key
			json.NewEncoder(w).Encode(struct{}{})
		case "verify":
			json.NewEncoder(w).Encode(struct{}{})
		case "list":
			json.NewEncoder(w).Encode([]Target{{ID: "linux", Name: "Linux", Online: true, Root: "entry", Project: "workspace"}})
		case "dispatch":
			if cmd.Payload.Op == "start" {
				starts.Add(1)
			}
			raw, _ := json.Marshal(Envelope{Source: "mac", Name: "Mac", Root: cmd.Root, Payload: *cmd.Payload})
			req := httptest.NewRequestWithContext(r.Context(), "POST", "/api/device-collaboration/receive", bytes.NewReader(raw))
			req.Header.Set("X-MindFS-Dispatch-Key", secret)
			to.Receive(w, req)
		default:
			t.Error("bad command")
		}
	}))
	defer server.Close()
	for s, node := range map[*Service]string{from: "mac", to: "linux"} {
		if err := s.store.Save(relay.Credentials{Relay: relay.RelayCredentials{NodeID: node, DeviceToken: "test", Endpoint: "ws" + strings.TrimPrefix(server.URL, "http") + "/ws/connector"}}); err != nil {
			t.Fatal(err)
		}
	}
	if err := to.Configure(ctx, "local", "workspace", Settings{Enabled: true, Root: "entry", Agent: "codex", Model: "collab-model"}); err != nil {
		t.Fatal(err)
	}
	chat := Chat{"src", "A"}
	if targets, err := from.Preview(ctx, "local", chat); err != nil || len(targets) != 1 || targets[0].Project != "Demo" || targets[0].Match != "name" {
		t.Fatal(targets, err)
	}
	begin := func(text string) *Turn {
		t.Helper()
		turn, err := from.Begin(ctx, "local", chat, text)
		if err != nil || turn == nil {
			t.Fatal(err)
		}
		return turn
	}
	ask := func(turn *Turn, text string) string {
		t.Helper()
		turn.SetSourceSeq(7)
		defer turn.Close()
		resp, err := http.Post(turn.URL, "application/json", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"ask_device","arguments":{"target":"linux","message":"`+text+`"}}}`))
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		var out struct {
			Result struct{ Content []struct{ Text string } }
		}
		var res Result
		if err = json.NewDecoder(resp.Body).Decode(&out); err != nil || len(out.Result.Content) != 1 || json.Unmarshal([]byte(out.Result.Content[0].Text), &res) != nil || res.Status != "submitted" {
			t.Fatal(out, err)
		}
		return res.ID
	}
	id := ask(begin("@Linux check"), "check")
	a := waitStatus(t, from, chat, id, "waiting_for_user")
	body, _ := json.Marshal(a)
	if a.Seq != 7 || a.Question == nil || a.Progress == nil || a.Progress.Subject != "git" || strings.Contains(string(body), "private") {
		t.Fatal(string(body))
	}
	local := begin("本机继续聊天")
	local.Close()
	if err := from.Control(ctx, "local", Chat{"src", "B"}, Request{Op: "cancel", ID: id}); err == nil {
		t.Fatal("cross-session stop")
	}
	if err := from.Control(ctx, "local", chat, Request{Op: "answer", ID: id, ToolID: "wrong", Answers: map[string]string{"q_0": "file"}}); err == nil {
		t.Fatal("wrong question accepted")
	}
	if err := from.Control(ctx, "local", chat, Request{Op: "answer", ID: id, ToolID: "question", Answers: map[string]string{"q_0": "file"}}); err != nil {
		t.Fatal(err)
	}
	final := waitStatus(t, from, chat, id, "completed")
	if final.Reply != "Auto reply" || starts.Load() != 1 || final.Finished == 0 || final.Project != "Demo" {
		t.Fatal(final, starts.Load())
	}
	other := ask(begin("再做一次"), "stop")
	waitStatus(t, from, chat, other, "running")
	if err := from.Control(ctx, "local", chat, Request{Op: "cancel", ID: other}); err != nil {
		t.Fatal(err)
	}
	waitStatus(t, from, chat, other, "cancelled")
	select {
	case <-stop:
	default:
		t.Fatal("remote task still running")
	}
	if err := from.Forget(ctx, chat.Root, chat.Key); err != nil {
		t.Fatal(err)
	}
	var count int
	if err := from.db.QueryRow("SELECT COUNT(*) FROM device_activity").Scan(&count); err != nil || count != 0 {
		t.Fatal(err, count)
	}

	chat = Chat{"duplicate", "B"}
	id = ask(begin("@Linux 选项目"), "choose")
	choice := waitStatus(t, from, chat, id, "needs_project")
	if len(choice.Choices) != 2 || choice.Choices[0].Name == choice.Choices[1].Name || selections.Load() != 0 {
		t.Fatal(choice)
	}
	if _, err := from.Activities(ctx, "local", chat, ""); err != nil {
		t.Fatal(err)
	}
	selectCopy := func(root string) error {
		return from.Control(ctx, "local", chat, Request{Op: "select", ID: id, Choice: root})
	}
	if selectCopy("entry") == nil {
		t.Fatal("unrelated choice")
	}
	if err := selectCopy("two"); err != nil {
		t.Fatal(err)
	}
	if selectCopy("one") == nil {
		t.Fatal("late choice changed selected copy")
	}
	if got := waitStatus(t, from, chat, id, "completed"); got.Reply != "two" || selections.Load() != 1 {
		t.Fatal(got)
	}
	id = ask(begin("追问"), "choose")
	if got := waitStatus(t, from, chat, id, "completed"); got.Reply != "two" || selections.Load() != 2 {
		t.Fatal(got)
	}
	chat.Key = "C"
	id = ask(begin("@Linux 先不选"), "choose")
	waitStatus(t, from, chat, id, "needs_project")
	if err := from.Control(ctx, "local", chat, Request{Op: "cancel", ID: id}); err != nil {
		t.Fatal(err)
	}
	waitStatus(t, from, chat, id, "cancelled")
	if selectCopy("one") == nil || selections.Load() != 2 {
		t.Fatal("cancelled choice ran")
	}
}

func TestDeviceActivityMigration(t *testing.T) {
	s, _ := openDevice(t)
	dir := os.Getenv("IDE_AGENT_DATA_DIR")
	s.Close()
	db, err := sql.Open("sqlite", filepath.Join(dir, "old", "device-collaboration.db"))
	if err != nil {
		t.Fatal(err)
	}
	if err = os.Mkdir(filepath.Join(dir, "old"), 0700); err != nil {
		t.Fatal(err)
	}
	_, err = db.Exec(`CREATE TABLE links(node TEXT,root TEXT,chat TEXT,target TEXT,dest TEXT,name TEXT,project TEXT,pending TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT '',PRIMARY KEY(node,root,chat,target));
 CREATE TABLE outgoing(id TEXT PRIMARY KEY,node TEXT,root TEXT,chat TEXT,target TEXT,dest TEXT);
 CREATE TABLE replies(node TEXT,root TEXT,source TEXT,id TEXT,chat TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(node,root,source,id));
 INSERT INTO links VALUES('mac','project','chat','linux','entry','Linux','demo','legacy','running');
 INSERT INTO outgoing VALUES('legacy','mac','project','chat','linux','entry');
 INSERT INTO replies VALUES('mac','project','src','old','dest','{"status":"completed","reply":"original"}');`)
	if err != nil {
		t.Fatal(err)
	}
	db.Close()
	var polls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var cmd command
		if err := json.NewDecoder(r.Body).Decode(&cmd); err != nil || cmd.Payload == nil || cmd.Payload.Op != "get" || cmd.Payload.ID != "legacy" {
			t.Error("legacy request restarted")
			return
		}
		polls.Add(1)
		json.NewEncoder(w).Encode(Result{ID: "legacy", Status: "completed", Reply: "legacy result"})
	}))
	defer server.Close()
	if err = s.store.Save(relay.Credentials{Relay: relay.RelayCredentials{NodeID: "mac", DeviceToken: "test", Endpoint: "ws" + strings.TrimPrefix(server.URL, "http") + "/ws/connector"}}); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		reopened, err := Open(t.Context(), filepath.Join(dir, "old"))
		if err != nil {
			t.Fatal(err)
		}
		chat := Chat{"project", "chat"}
		if _, err := reopened.Activities(t.Context(), "local", chat, ""); err != nil {
			t.Fatal(err)
		}
		got := waitStatus(t, reopened, chat, "legacy", "completed")
		var raw string
		if err := reopened.db.QueryRow("SELECT result FROM replies WHERE id='old' AND chat='dest'").Scan(&raw); err != nil || !strings.Contains(raw, "original") || got.Reply != "legacy result" || polls.Load() != 1 {
			t.Fatal(raw, got, err)
		}
		reopened.Close()
	}
}

func TestDeviceIdleClockAndNativePrompt(t *testing.T) {
	a := newActivity(Target{}, "task", "message", 1)
	now := time.UnixMilli(a.Started).Add(time.Second)
	r := Result{Status: "running", ID: a.ID, Progress: &Progress{Version: 1, Operation: "read"}}
	if !a.apply(r, now) {
		t.Fatal("first update lost")
	}
	r.Progress = &Progress{Version: 1, Operation: "read", IdleMS: 120000}
	if a.apply(r, now.Add(120*time.Second)) || a.Updated != now.UnixMilli() {
		t.Fatal("poll reset the last event")
	}
	if ordinaryQuestion(&agent.ToolCall{CallID: "approval", Meta: map[string]any{"nativeInteraction": map[string]any{}, "input": `{"questions":[{"question":"allow?"}]}`}}) != nil {
		t.Fatal("forwarded native interaction")
	}
}

func TestDeviceExpiredNodeDoesNotRestartWatch(t *testing.T) {
	s, _ := openDevice(t)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]string{"error": "设备绑定已失效"})
	}))
	defer server.Close()
	_, err := s.db.Exec("INSERT INTO links(node,root,chat,target,pending) VALUES('mac','src','A','linux','req')")
	if err != nil {
		t.Fatal(err)
	}
	events := make(chan string, 1)
	s.Notify = func(_ Chat, id string) { events <- id }
	c := client{node: "mac", base: server.URL, browser: "local"}
	if err := s.resume(t.Context(), c, Chat{"src", "A"}, []Target{{ID: "linux", Pending: "req"}}); err != nil {
		t.Fatal(err)
	}
	select {
	case id := <-events:
		if id != "req" {
			t.Fatal("an invalid device triggered a full snapshot and would restart the same watch")
		}
	case <-time.After(3 * time.Second):
		t.Fatal("no notice of expired credentials")
	}
}

func TestDeviceRefreshAfterExpiredBrowser(t *testing.T) {
	s, _ := openDevice(t)
	ctx := t.Context()
	poll, release, refresh := make(chan struct{}), make(chan struct{}), make(chan struct{}, 1)
	var starts atomic.Int32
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
				enc.Encode(Result{ID: p.ID, Status: "running"})
			} else if cmd.Browser == "old" {
				close(poll)
				select {
				case <-release:
				case <-r.Context().Done():
					return
				}
				w.WriteHeader(http.StatusForbidden)
				enc.Encode(map[string]string{"error": "expired"})
			} else {
				enc.Encode(Result{ID: p.ID, Status: "completed", Reply: "original"})
			}
		}
	}))
	defer server.Close()
	if err := s.store.Save(relay.Credentials{Relay: relay.RelayCredentials{NodeID: "mac", DeviceToken: "test", Endpoint: "ws" + strings.TrimPrefix(server.URL, "http") + "/ws/connector"}}); err != nil {
		t.Fatal(err)
	}
	chat := Chat{"root", "A"}
	s.Notify = func(_ Chat, id string) {
		if id == "" {
			refresh <- struct{}{}
		}
	}
	turn, err := s.Begin(ctx, "old", chat, "@Linux check")
	if err != nil {
		t.Fatal(err)
	}
	result, err := turn.call(ctx, "ask_device", []byte(`{"target":"linux","message":"check"}`))
	turn.Close()
	if err != nil {
		t.Fatal(err)
	}
	select {
	case <-poll:
	case <-time.After(5 * time.Second):
		t.Fatal("missing get")
	}
	_, err = s.Activities(ctx, "new", chat, "")
	close(release)
	if err != nil {
		t.Fatal(err)
	}
	select {
	case <-refresh:
	case <-time.After(5 * time.Second):
		t.Fatal("no refresh after expired browser")
	}
	if _, err = s.Activities(ctx, "new", chat, ""); err != nil {
		t.Fatal(err)
	}
	if got := waitStatus(t, s, chat, result.(Result).ID, "completed"); got.Reply != "original" || starts.Load() != 1 {
		t.Fatal(got)
	}
}
