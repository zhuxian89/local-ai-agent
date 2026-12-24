package usecase

import (
	"context"
	"errors"
	"testing"
	"time"

	"mindfs/server/internal/fs"
	"mindfs/server/internal/session"
)

func TestDeviceBusyDuringRegistration(t *testing.T) {
	svc := Service{Registry: &commandTestRegistry{}}
	lock := getSessionSendLock("device-busy")
	lock.Lock()
	defer lock.Unlock()
	done := make(chan error, 1)
	go func() {
		done <- svc.SendMessage(t.Context(), SendMessageInput{RootID: "device-test", Key: "device-busy", DeviceRequestID: "other"})
	}()
	select {
	case err := <-done:
		if !errors.Is(err, ErrDeviceTargetBusy) {
			t.Fatal(err)
		}
	case <-time.After(time.Second):
		t.Fatal("incoming device task was queued behind local work")
	}
}

func TestDeviceLateCancellation(t *testing.T) {
	root := fs.NewRootInfo("test", "root", t.TempDir())
	m := session.NewManager(root)
	defer m.Shutdown()
	sess, err := m.Create(t.Context(), session.CreateInput{Type: session.TypeChat, Source: session.SourceDevice})
	if err != nil {
		t.Fatal(err)
	}
	svc := Service{Registry: &commandTestRegistry{root: root, manager: m}}
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	registerTurn(root.ID, sess.Key, cancel, "current")
	defer unregisterActiveTurn(root.ID, sess.Key)
	for _, id := range []string{"previous", "current"} {
		err = svc.CancelSessionTurn(t.Context(), CancelSessionTurnInput{RootID: root.ID, Key: sess.Key, DeviceRequestID: id})
		if err != nil || (ctx.Err() != nil) != (id == "current") {
			t.Fatalf("%s: %v %v", id, ctx.Err(), err)
		}
	}
}
