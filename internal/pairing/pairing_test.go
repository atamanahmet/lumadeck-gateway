package pairing

import (
	"errors"
	"testing"
	"time"
)

type clock struct{ now time.Time }

func (c *clock) read() time.Time { return c.now }

func newStore(t *testing.T) (*Store, *clock) {
	t.Helper()
	moment := &clock{now: time.Now()}
	return New(t.TempDir(), moment.read), moment
}

func ask(t *testing.T, store *Store, name string) (token, number string) {
	t.Helper()
	token, number, err := store.Ask(name, "")
	if err != nil {
		t.Fatalf("Ask(%s) = %v", name, err)
	}
	return token, number
}

func find(t *testing.T, store *Store, token string) (Device, bool) {
	t.Helper()
	device, found, err := store.Find(token)
	if err != nil {
		t.Fatal(err)
	}
	return device, found
}

func TestStore_TokenWorksOnlyAfterAccept(t *testing.T) {
	store, _ := newStore(t)
	token, number := ask(t, store, "phone")
	if _, found := find(t, store, token); found {
		t.Fatal("token works before Accept")
	}
	if err := store.Accept("x"+number, Admin); !errors.Is(err, ErrNoRequest) {
		t.Errorf("Accept of another number = %v, want ErrNoRequest", err)
	}
	if err := store.Accept(number, User); err != nil {
		t.Fatal(err)
	}
	device, found := find(t, store, token)
	if !found || device.Role != User || device.Name != "phone" {
		t.Errorf("Find = %+v %v", device, found)
	}
	if err := store.Accept(number, Admin); !errors.Is(err, ErrNoRequest) {
		t.Errorf("second Accept = %v, want ErrNoRequest", err)
	}
	if removed, err := store.Unpair("phone"); removed != 1 || err != nil {
		t.Fatalf("Unpair = %d %v", removed, err)
	}
	if _, found := find(t, store, token); found {
		t.Error("removed device still found")
	}
}

func TestStore_OneRequestAtATime(t *testing.T) {
	store, moment := newStore(t)
	token, number := ask(t, store, "first")
	if _, _, err := store.Ask("second", ""); !errors.Is(err, ErrBusy) {
		t.Errorf("Ask while one waits = %v, want ErrBusy", err)
	}
	if _, _, err := store.Ask("first", token); err != nil {
		t.Errorf("Ask again by the same device = %v", err)
	}
	moment.now = moment.now.Add(RequestLifetime)
	if err := store.Accept(number, User); !errors.Is(err, ErrNoRequest) {
		t.Errorf("Accept after expiry = %v, want ErrNoRequest", err)
	}
	ask(t, store, "second")
}

func TestStore_GuestEndsAfterADay(t *testing.T) {
	store, moment := newStore(t)
	token, number := ask(t, store, "visitor")
	if err := store.Accept(number, Guest); err != nil {
		t.Fatal(err)
	}
	moment.now = moment.now.Add(GuestLifetime - time.Second)
	if _, found := find(t, store, token); !found {
		t.Error("guest gone before its time")
	}
	moment.now = moment.now.Add(time.Second)
	if _, found := find(t, store, token); found {
		t.Error("guest still found after its time")
	}
	if devices, err := store.Devices(); len(devices) != 0 || err != nil {
		t.Errorf("Devices = %v %v, want none", devices, err)
	}
}

func TestStore_RefusesBadAndTakenNames(t *testing.T) {
	store, _ := newStore(t)
	if _, _, err := store.Ask("a\nb", ""); !errors.Is(err, ErrName) {
		t.Errorf("Ask with a line break = %v, want ErrName", err)
	}
	_, number := ask(t, store, "phone")
	if err := store.Accept(number, Admin); err != nil {
		t.Fatal(err)
	}
	_, number = ask(t, store, "phone")
	if err := store.Accept(number, User); !errors.Is(err, ErrTaken) {
		t.Errorf("Accept of a used name = %v, want ErrTaken", err)
	}
	if err := store.Reject(number); err != nil {
		t.Errorf("Reject after a refused Accept = %v", err)
	}
}
