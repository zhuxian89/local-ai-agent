package acp

import (
	"context"
	"encoding/json"
	"testing"

	"mindfs/server/internal/agent/types"
)

func TestNativeCompactionLiveAndLoad(t *testing.T) {
	st := &sessionState{ID: "native"}
	p := &Process{sessionsByID: map[string]*sessionState{"native": st}}
	collector := &importCollector{compactions: make(types.CompactNotices)}
	var live []types.CompactNotice
	st.setOnUpdate(func(update SessionUpdate) {
		collector.handle(update)
		if event := convertEvent(update); event.Type == types.EventTypeCompact {
			live = append(live, event.Data.(types.CompactNotice))
		}
	})
	client := &mindfsClient{proc: p}
	send := func(update string) {
		t.Helper()
		if _, err := client.handleMethod(context.Background(), "session/update", json.RawMessage(`{"sessionId":"native","update":`+update+`}`)); err != nil {
			t.Fatal(err)
		}
	}
	send(`{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"Context compacted"}}`)
	send(`{"sessionUpdate":"usage_update","used":95,"size":100}`)
	send(`{"sessionUpdate":"usage_update","used":2,"size":100}`)
	if len(live) != 0 {
		t.Fatal("text or usage produced a compaction", live)
	}
	send(`{"sessionUpdate":"compaction_update","compactionId":"a","status":"in_progress"}`)
	send(`{"sessionUpdate":"compaction_summary_chunk","compactionId":"a","content":{"type":"text","text":"partial"}}`)
	send(`{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"after"}}`)
	send(`{"sessionUpdate":"compaction_update","compactionId":"b","status":"completed"}`)
	send(`{"sessionUpdate":"compaction_update","compactionId":"a","status":"completed","summary":[{"type":"text","text":"retained"}]}`)
	send(`{"sessionUpdate":"compaction_summary_chunk","compactionId":"a","content":{"type":"text","text":"!"}}`)
	exchanges := collector.snapshot()
	if len(exchanges) != 3 || exchanges[0].Content != "Context compacted" || exchanges[1].Content != "after" {
		t.Fatalf("replayed timeline: %#v", exchanges)
	}
	a, b := exchanges[1].Aux[0].Compact, exchanges[2].Aux[0].Compact
	if len(live) != 5 || a.ID != `acp:"native":"a"` || a.Status != "completed" || len(a.Blocks) != 2 || string(a.Blocks[0]) != `{"type":"text","text":"retained"}` {
		t.Fatalf("live %#v, replay %#v", live, a)
	}
	if b.ID != `acp:"native":"b"` || b.Status != "completed" || b.Blocks != nil {
		t.Fatalf("completed-only update: %#v", b)
	}
	send(`{"sessionUpdate":"compaction_update","compactionId":"a","status":"failed","summary":null,"error":"quota"}`)
	if a.Error == nil || *a.Error != "quota" || a.Blocks == nil || len(a.Blocks) != 0 {
		t.Fatalf("native error and clear: %#v", a)
	}
	send(`{"sessionUpdate":"compaction_update","compactionId":"a","status":"cancelled","error":null}`)
	if a.Status != "cancelled" || a.Error == nil || *a.Error != "" {
		t.Fatalf("cancelled: %#v", a)
	}
	send(`{"sessionUpdate":"compaction_update","compactionId":"c","status":"_queued","summary":[null,{"type":"resource","resource":null},{"type":"resource","resource":{"uri":null,"blob":"YQ=="}},{"type":"text","text":"kept"}]}`)
	c := collector.compactions[`acp:"native":"c"`]
	if c.Status != "_queued" || len(c.Blocks) != 1 {
		t.Fatalf("native extension status: %#v", c)
	}
}
