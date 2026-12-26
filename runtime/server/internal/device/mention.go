package device

import (
	"context"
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

// Old names can keep a request in the draft, never authorize a dispatch.
func (s *Service) checkOfflineMention(ctx context.Context, c client, text string, outage error) error {
	s.mu.Lock()
	last := s.lastList
	s.mu.Unlock()
	names := last.names
	if last.node != c.node || last.base != c.base {
		if startsWithDeviceRequest(text) {
			return outage
		}
		// A restart clears the last list, but prior conversations still have links.
		rows, err := s.db.QueryContext(ctx, "SELECT DISTINCT name FROM links WHERE node=?", c.node)
		if err != nil {
			return err
		}
		defer rows.Close()
		names = nil
		for rows.Next() {
			var name string
			if err := rows.Scan(&name); err != nil {
				return err
			}
			names = append(names, Target{Name: name, Online: true})
		}
		if err := rows.Err(); err != nil {
			return err
		}
	}
	if matches, err := Mentions(text, names); err != nil || len(matches) != 0 {
		return outage
	}
	return nil
}

// Before the first successful list, keep a leading "@name task" in the draft.
// Inline mentions, bare annotations and scoped package names can be sent locally.
func startsWithDeviceRequest(text string) bool {
	text = strings.TrimSpace(text)
	if !strings.HasPrefix(text, "@") {
		return false
	}
	end := strings.IndexFunc(text, mentionBoundary)
	return end > 1 && !strings.Contains(text[:end], "/") && strings.TrimFunc(text[end:], mentionBoundary) != ""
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
