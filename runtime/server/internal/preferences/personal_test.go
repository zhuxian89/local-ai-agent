package preferences

import (
	"os"
	"path/filepath"
	"testing"
)

func TestPersonalToolsPersist(t *testing.T) {
	path := filepath.Join(t.TempDir(), preferencesFileName)
	if err := os.WriteFile(path, []byte(`{"idle_session_resource_release_hours":12}`), 0600); err != nil {
		t.Fatal(err)
	}
	load := func() *Store {
		s := &Store{path: path}
		if err := s.load(); err != nil {
			t.Fatal(err)
		}
		return s
	}
	s := load()
	spec := PersonalTool{Name: "三台电脑", Threshold: 80, Sort: "memory", Gigabytes: true}
	if len(s.Tools("a")) != 0 {
		t.Fatal("unexpected data")
	}
	if err := s.SetTool("a", "computers", &spec); err != nil {
		t.Fatal(err)
	}
	if s.SetTool("a", "command", &spec) == nil || s.SetTool("a", "git", &PersonalTool{Name: "bad", Threshold: 101}) == nil {
		t.Fatal("invalid tool accepted")
	}
	s = load()
	if s.Tools("a")["computers"] != spec || len(s.Tools("b")) != 0 || s.IdleSessionResourceReleaseHours() != 12 {
		t.Fatal("reopening lost settings")
	}
	if err := s.SetTool("a", "computers", nil); err != nil || len(load().Tools("a")) != 0 {
		t.Fatal("not removed", err)
	}
}
