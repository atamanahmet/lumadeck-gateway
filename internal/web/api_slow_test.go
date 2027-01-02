package web

import (
	"context"
	"encoding/json"
	"testing"
	"time"
)

// senderFunc is a Commander made of one function.
type senderFunc func() (map[string]json.RawMessage, error)

// Do calls the function.
func (f senderFunc) Do(context.Context, map[string]json.RawMessage) (map[string]json.RawMessage, error) {
	return f()
}

func TestWithSlow_AWaitingSlowCommandHoldsUpNoPlayerCommand(t *testing.T) {
	for _, cmd := range []string{"art.search", "lyrics.get"} {
		t.Run(cmd, func(t *testing.T) {
			started, release := make(chan struct{}), make(chan struct{})
			slow := senderFunc(func() (map[string]json.RawMessage, error) {
				close(started)
				<-release
				return nil, nil
			})
			answered := map[string]json.RawMessage{"ok": json.RawMessage("true")}
			sender := WithSlow(senderFunc(func() (map[string]json.RawMessage, error) { return answered, nil }), slow)
			ask := func(cmd string) <-chan map[string]json.RawMessage {
				done := make(chan map[string]json.RawMessage, 1)
				go func() {
					reply, err := sender.Do(context.Background(), map[string]json.RawMessage{"cmd": json.RawMessage(`"` + cmd + `"`)})
					if err != nil {
						t.Errorf("Do(%s) = %v, want no error", cmd, err)
					}
					done <- reply
				}()
				return done
			}
			waiting := ask(cmd)
			select {
			case <-started:
			case <-time.After(time.Second):
				t.Fatal("the command did not reach the slow sender")
			}
			select {
			case reply := <-ask("player.pause"):
				if string(reply["ok"]) != "true" {
					t.Errorf("player.pause = %v, want the reply of the player sender", reply)
				}
			case <-time.After(time.Second):
				t.Error("player.pause waits for the slow command")
			}
			close(release)
			<-waiting
		})
	}
}
