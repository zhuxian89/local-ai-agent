package collab

import (
	"strings"
	"testing"
)

// 提示词里提到的按钮名必须与界面文案一致（RequirementPane.tsx）。改任一处时同步另一处。
func TestRequirementInstructionsNameTheRealButtons(t *testing.T) {
	for _, label := range []string{"整理需求文档", "确认并开始"} {
		if !strings.Contains(requirementInstructions, label) {
			t.Fatalf("requirement instructions must name the real button %q: %s", label, requirementInstructions)
		}
	}
	if strings.Contains(requirementInstructions, "确认需求") {
		t.Fatalf("requirement instructions still use the retired button name: %s", requirementInstructions)
	}
}
