package preferences

import (
	"errors"
	"maps"
	"strings"
)

// A tool is a view of one built-in, read-only data source. No scripts are stored.
type PersonalTool struct {
	Name         string `json:"name"`
	Sort         string `json:"sort"`
	Threshold    int    `json:"threshold"`
	Gigabytes    bool   `json:"gigabytes"`
	CheckVersion bool   `json:"checkVersion"`
	ChangedOnly  bool   `json:"changedOnly"`
	Source       string `json:"source,omitempty"`
}

func (s *Store) Tools(root string) map[string]PersonalTool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return maps.Clone(s.data.Tools[root])
}

func (s *Store) SetTool(root, kind string, tool *PersonalTool) error {
	if root == "" || (kind != "computers" && kind != "git") {
		return errors.New("无效的项目或工具类型")
	}
	if tool != nil {
		if strings.TrimSpace(tool.Name) == "" || len([]rune(tool.Name)) > 40 || len(tool.Source) > 256 ||
			(tool.Sort != "" && tool.Sort != "cpu" && tool.Sort != "memory") || tool.Threshold < 1 || tool.Threshold > 100 {
			return errors.New("工具名称、排序或内存阈值无效")
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.data.Tools == nil {
		s.data.Tools = make(map[string]map[string]PersonalTool)
	}
	old := s.data.Tools[root]
	items := make(map[string]PersonalTool)
	maps.Copy(items, old)
	if tool == nil {
		delete(items, kind)
	} else {
		items[kind] = *tool
	}
	s.data.Tools[root] = items
	if err := s.saveLocked(); err != nil {
		s.data.Tools[root] = old
		return err
	}
	return nil
}
