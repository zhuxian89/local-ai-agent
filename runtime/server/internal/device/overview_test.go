package device

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"mindfs/server/internal/relay"
	"mindfs/server/internal/sysstats"
)

func TestComputerOverviewThroughRelay(t *testing.T) {
	from, _ := openDevice(t)
	to, _ := openDevice(t)
	// A read must never open a project session or submit a job.
	to.Manager = nil
	to.ReadComputer = func() *Computer {
		return &Computer{Version: "0.1.89-standalone.5", Target: "0.1.89-standalone.5", Stats: &sysstats.Sample{Host: "private-host", CPUPercent: 18, MemPercent: 81}}
	}
	set := func(s *Service, node, endpoint string) {
		if e := s.store.Save(relay.Credentials{Relay: relay.RelayCredentials{NodeID: node, DeviceToken: "test", Endpoint: endpoint}}); e != nil {
			t.Fatal(e)
		}
	}
	set(to, "linux", "wss://localhost/ws/connector")
	if _, err := to.db.Exec("INSERT INTO settings(node,config,secret) VALUES(?,?,?)", "linux", `{"enabled":true,"root":"demo"}`, "key"); err != nil {
		t.Fatal(err)
	}
	relayServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var cmd command
		if e := json.NewDecoder(r.Body).Decode(&cmd); e != nil {
			t.Error(e)
			return
		}
		if cmd.Browser != "owner" {
			http.Error(w, "login", 403)
			return
		}
		if cmd.Op == "list" {
			json.NewEncoder(w).Encode([]Target{{ID: "linux", Name: "221", Root: "demo", Online: true}, {ID: "win", Name: "PC"}, {ID: "old", Name: "old", Online: true, Root: "demo"}})
			return
		}
		if cmd.Target == "old" {
			json.NewEncoder(w).Encode(Result{ID: cmd.Payload.ID, Status: "failed", Reply: "未找到原请求"})
			return
		}
		if cmd.Op != "dispatch" || cmd.Target != "linux" || cmd.Payload.Op != "overview" {
			t.Error("unexpected operation")
			return
		}
		payload, _ := json.Marshal(Envelope{Source: "mac", Root: cmd.Root, Payload: *cmd.Payload})
		req := httptest.NewRequest("POST", "/api/device-collaboration/receive", strings.NewReader(string(payload)))
		req.Header.Set("X-MindFS-Dispatch-Key", "key")
		to.Receive(w, req)
	}))
	defer relayServer.Close()
	set(from, "mac", "ws"+strings.TrimPrefix(relayServer.URL, "http")+"/ws/connector")
	for _, browser := range []string{"", "foreign"} {
		if _, e := from.Computers(t.Context(), browser); e == nil {
			t.Fatal("unverified browser accepted")
		}
	}
	rows, e := from.Computers(t.Context(), "owner")
	if e != nil || len(rows) != 3 || rows[0].Computer == nil || rows[0].Computer.Stats == nil || rows[0].Computer.Stats.MemPercent != 81 || rows[0].Computer.Stats.Host != "" || rows[1].Online || rows[2].Error == "" {
		t.Fatalf("%+v %v", rows, e)
	}
	var count int
	if e := to.db.QueryRow("SELECT count(*) FROM replies").Scan(&count); e != nil || count != 0 {
		t.Fatalf("replies %d %v", count, e)
	}
	if _, e := to.db.Exec("DELETE FROM settings"); e != nil {
		t.Fatal(e)
	}
	rows, e = from.Computers(t.Context(), "owner")
	if e != nil || len(rows) != 3 || rows[0].Computer != nil || rows[0].Error == "" {
		t.Fatalf("disabled peer returned data: %+v %v", rows, e)
	}
}
