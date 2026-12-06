package collab

import (
	"encoding/json"
	"testing"
)

func controlBlockFrom(t *testing.T, payload string) ControlBlock {
	t.Helper()
	f := NewControlStreamFilter()
	f.Push("正文\n```mindfs-control\n" + payload + "\n```\n")
	f.Flush()
	blocks := f.Blocks()
	if len(blocks) != 1 {
		t.Fatalf("expected one control block, got %#v", blocks)
	}
	return blocks[0]
}

func TestControlBlockRepairsOnlyMissingClosers(t *testing.T) {
	// 围栏闭合但 JSON 少了结尾的 ]}：这是线上遇到的真实形态，应补全并解析成功。
	missing := controlBlockFrom(t, `{"kind":"meeting-positions","items":[{"id":"A","stance":"propose"}`)
	if missing.Err != nil || !missing.Repaired || !json.Valid(missing.Payload) {
		t.Fatalf("expected repaired payload, got err=%v repaired=%t payload=%s", missing.Err, missing.Repaired, missing.Payload)
	}

	// 字符串内部的 ]} 和 { 不参与括号计数，不能把修复位置算错。
	inString := controlBlockFrom(t, `{"quote":"x]}y{","items":[1`)
	if inString.Err != nil || !inString.Repaired {
		t.Fatalf("brackets inside strings broke repair: err=%v raw=%q", inString.Err, inString.Raw)
	}
	if string(inString.Payload) != `{"quote":"x]}y{","items":[1]}` {
		t.Fatalf("unexpected repaired payload: %s", inString.Payload)
	}

	// 完整的 JSON 不需要修复，也不应被标记。
	valid := controlBlockFrom(t, `{"kind":"meeting-positions","items":[]}`)
	if valid.Err != nil || valid.Repaired {
		t.Fatalf("valid block must not be marked repaired: %#v", valid)
	}
}

func TestControlBlockDoesNotRepairTruncatedOrBrokenJSON(t *testing.T) {
	for name, payload := range map[string]string{
		"truncated inside string": `{"kind":"meeting-positions","items":[{"quote":"采用缓`,
		"dangling comma":          `{"items":[1,`,
		"mismatched closer":       `{"items":[1}`,
		"no open brackets":        `{"kind":"x"} trailing`,
	} {
		block := controlBlockFrom(t, payload)
		if block.Err == nil || block.Repaired {
			t.Fatalf("%s: expected an unrepaired parse error, got err=%v repaired=%t", name, block.Err, block.Repaired)
		}
	}
}

func TestMeetingProposalWithMissingClosersIsParsed(t *testing.T) {
	// 与线上一致：结构化提案只差结尾的 ]}，解析后应得到完整条目，不再显示“结论格式有误，未计入”。
	block := controlBlockFrom(t, `{"kind":"meeting-positions","items":[{"id":"A","title":"缓存方案","stance":"propose","quote":"采用缓存","citations":[]}`)
	turn := MeetingTurn{ID: "m-01-003", Kind: meetingProposal, Body: "结论：采用缓存来降低延迟。"}
	positions, _, issue := parseMeetingPositions("", MeetingRound{}, turn, []ControlBlock{block})
	if issue != "" {
		t.Fatalf("repaired proposal reported issue %q", issue)
	}
	if len(positions) != 1 || positions[0].ID != "A" || positions[0].Quote != "采用缓存" {
		t.Fatalf("expected one parsed proposal, got %#v", positions)
	}
}
