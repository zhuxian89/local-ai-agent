package device

import (
	"context"
	"crypto/rand"
	"errors"
	"sync"

	"mindfs/server/internal/sysstats"
)

// Computer contains only the public reading, never installer logs or paths.
type Computer struct {
	Version string           `json:"version"`
	Target  string           `json:"target,omitempty"`
	OS      string           `json:"os"`
	Stats   *sysstats.Sample `json:"stats,omitempty"`
	Error   string           `json:"error,omitempty"`
}

type ComputerRow struct {
	ID       string    `json:"id"`
	Name     string    `json:"name"`
	Online   bool      `json:"online"`
	Computer *Computer `json:"computer,omitempty"`
	Error    string    `json:"error,omitempty"`
}

// The Relay list validates the browser's owner and determines all eligible targets.
func (s *Service) Computers(ctx context.Context, browser string) ([]ComputerRow, error) {
	c, err := s.client(browser)
	if errors.Is(err, errUnbound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	targets, err := s.list(ctx, c)
	if err != nil {
		return nil, err
	}
	rows := make([]ComputerRow, len(targets))
	var wg sync.WaitGroup
	for i, t := range targets {
		rows[i] = ComputerRow{ID: t.ID, Name: t.Name, Online: t.Online}
		if !t.Online {
			continue
		}
		wg.Add(1)
		go func() {
			defer wg.Done()
			r, e := c.dispatch(ctx, &t, Request{Op: "overview", ID: rand.Text(), Chat: Chat{Root: t.Root, Key: "overview"}})
			switch {
			case e != nil:
				rows[i].Error = e.Error()
			case r.Status == "overview" && r.Computer != nil:
				rows[i].Computer = r.Computer
			case r.Status == "failed" && r.Reply != "":
				rows[i].Error = r.Reply
			default:
				rows[i].Error = "设备未返回状态，请检查对端版本"
			}
		}()
	}
	wg.Wait()
	return rows, nil
}
