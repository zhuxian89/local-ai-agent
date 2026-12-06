package collab

import (
	"strings"
	"testing"
)

// 需求确认文档只写任务本身。需求对话自己的过程（只读限制、操作流程、等待开始、对越权的纠正）
// 一旦被写进文档，就会被所有会议成员当成作者定下的约束。这些断言守住总结提示词里的排除规则。
func TestRequirementSummaryExcludesConversationProcess(t *testing.T) {
	for _, want := range []string{
		"不要写入需求对话自身的过程",
		"只读",
		"开始指令",
		"越权",
		"不是任务约束，也不是未决事项",
		"不要出现“尚未开始”“等待确认”",
	} {
		if !strings.Contains(requirementSummary, want) {
			t.Fatalf("需求总结提示词缺少排除规则 %q:\n%s", want, requirementSummary)
		}
	}
}

// 阶段规则是对需求理解模型的要求，不是任务内容，不能被它写进文档。
func TestRequirementInstructionsAreNotTaskContent(t *testing.T) {
	if !strings.Contains(requirementInstructions, "不是任务内容") || !strings.Contains(requirementInstructions, "不要把这些规则") {
		t.Fatalf("阶段规则没有声明自己不属于需求文档: %s", requirementInstructions)
	}
}

func TestRequirementHandoffNoticeReleasesDownstreamExecutors(t *testing.T) {
	for _, want := range []string{"作者已确认", "不要等待“开始”指令", "只读限制不适用于你"} {
		if !strings.Contains(requirementHandoffNotice, want) {
			t.Fatalf("交接声明缺少 %q: %s", want, requirementHandoffNotice)
		}
	}
	if !strings.HasSuffix(requirementHandoffNotice, "\n\n") {
		t.Fatal("交接声明必须自成段落，否则会和后面的标题粘在一起")
	}
}

// 这次会议的失败形态：成员已经核实的缺陷，被主笔降级成“待核查线索”。
// 主笔提示词必须要求把已共识的具体问题单列并置顶；审查类议题的提案要直接列出具体发现。
func TestMeetingPromptsKeepConfirmedFindingsAndSkipReviewProcess(t *testing.T) {
	run := Run{ID: "r", Snapshot: TemplateSnapshot{Members: []MemberSlot{{SlotID: "a"}, {SlotID: "b"}}}}
	round := MeetingRound{Number: 1, SummaryDoc: "第01轮/03-共识与分歧.md"}

	plan := meetingPrompt(run, round, MeetingTurn{ID: "r-plan", Kind: meetingPlan, SlotID: "a", Doc: "05-正式计划.md"}, "")
	for _, want := range []string{"单列“已确认问题”", "文件与行号", "不要降级为“待核查线索”"} {
		if !strings.Contains(plan, want) {
			t.Fatalf("主笔提示词缺少 %q:\n%s", want, plan)
		}
	}

	proposal := meetingPrompt(run, round, MeetingTurn{ID: "r-p", Kind: meetingProposal, SlotID: "a", Doc: "01-独立提案/成员1.md"}, "")
	for _, want := range []string{"代码审查、缺陷排查或风险审计", "把具体发现逐条列成条目", "不要把审查范围、流程或口径当作条目讨论", "不需要再等待开始指令"} {
		if !strings.Contains(proposal, want) {
			t.Fatalf("提案提示词缺少 %q:\n%s", want, proposal)
		}
	}
}
