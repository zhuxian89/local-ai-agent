package device

import (
	"fmt"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

var quoted = regexp.MustCompile("(?ms)^\\s*>[^\\n]*|```.*?(?:```|\\z)|~~~.*?(?:~~~|\\z)|`[^`\\n]*`|\\[(?:read file|file|use skill):[^\\]]*\\]")

var devicePrefix = regexp.MustCompile(`(?:^|[\s(（\[，。！？,!?;；、：:）)\]])@\S`)

func HasMention(text string) bool {
	return strings.Contains(text, "@") && devicePrefix.MatchString(quoted.ReplaceAllString(text, " "))
}

func mentionBoundary(r rune) bool {
	return unicode.IsSpace(r) || strings.ContainsRune("，。！？,!?;；、：:）)]", r)
}

func Mentions(text string, targets []Target) ([]Target, error) {
	text = quoted.ReplaceAllString(text, " ")
	var chosen []Target
	for i, c := range text {
		if c != '@' {
			continue
		}
		prev, _ := utf8.DecodeLastRuneInString(text[:i])
		if i > 0 && !mentionBoundary(prev) && !strings.ContainsRune("([（", prev) {
			continue
		}
		tail := text[i+1:]
		var found *Target
		for j := range targets {
			t := &targets[j]
			if t.Name == "" || !strings.HasPrefix(tail, t.Name) {
				continue
			}
			rest := tail[len(t.Name):]
			next, _ := utf8.DecodeRuneInString(rest)
			if rest != "" && !mentionBoundary(next) {
				continue
			}
			if found != nil {
				return nil, fmt.Errorf("设备名有歧义（%s、%s），请使用逗号分隔或修改设备名", found.Name, t.Name)
			}
			found = t
		}
		if found != nil {
			if !found.Online {
				return nil, fmt.Errorf("%s 已离线", found.Name)
			}
			chosen = append(chosen, *found)
		}
	}
	return chosen, nil
}
