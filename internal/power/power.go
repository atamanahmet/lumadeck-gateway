// Package power puts the deck to sleep, wakes it, restarts it and shuts it down.
package power

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os/exec"
	"sync"
)

// Service takes one request of a player or screen protocol.
type Service interface {
	Do(ctx context.Context, request map[string]json.RawMessage) (map[string]json.RawMessage, error)
}

// Power does the power actions.
type Power struct {
	player Service
	screen Service
	run    func(ctx context.Context, name string, args ...string) error

	mutex    sync.Mutex
	sleeping bool
}

// New returns Power that talks to the two services and uses systemctl.
func New(player, screen Service) *Power {
	return &Power{player: player, screen: screen, run: func(ctx context.Context, name string, args ...string) error {
		return exec.CommandContext(ctx, name, args...).Run()
	}}
}

// Standby stops the music and turns the screen off. Linux stays on.
func (p *Power) Standby(ctx context.Context) error {
	p.mutex.Lock()
	defer p.mutex.Unlock()
	return p.standby(ctx)
}

// Wake turns the screen on again.
func (p *Power) Wake(ctx context.Context) error {
	p.mutex.Lock()
	defer p.mutex.Unlock()
	return p.wake(ctx)
}

// Toggle wakes from standby, or enters it.
func (p *Power) Toggle(ctx context.Context) error {
	p.mutex.Lock()
	defer p.mutex.Unlock()
	if p.sleeping {
		return p.wake(ctx)
	}
	return p.standby(ctx)
}

// Restart reboots the Pi.
func (p *Power) Restart(ctx context.Context) error {
	return p.system(ctx, "reboot")
}

// Shutdown halts the Pi.
func (p *Power) Shutdown(ctx context.Context) error {
	return p.system(ctx, "poweroff")
}

// standby tries both services, so one that is down does not keep the other on.
func (p *Power) standby(ctx context.Context) error {
	p.sleeping = true
	return errors.Join(
		ask(ctx, p.player, "player.stop", nil),
		ask(ctx, p.screen, "screen.set_mode", map[string]string{"mode": "off"}),
	)
}

func (p *Power) wake(ctx context.Context) error {
	p.sleeping = false
	return ask(ctx, p.screen, "screen.set_mode", map[string]string{"mode": "auto"})
}

func (p *Power) system(ctx context.Context, action string) error {
	if err := p.run(ctx, "systemctl", action); err != nil {
		return fmt.Errorf("systemctl %s: %w", action, err)
	}
	return nil
}

// ask sends one command and returns an error when it did not succeed.
func ask(ctx context.Context, service Service, cmd string, args any) error {
	request := map[string]json.RawMessage{"v": json.RawMessage("1"), "id": json.RawMessage(`"power"`)}
	for key, value := range map[string]any{"cmd": cmd, "args": args} {
		if value == nil {
			continue
		}
		data, err := json.Marshal(value)
		if err != nil {
			return fmt.Errorf("%s: %w", cmd, err)
		}
		request[key] = data
	}
	reply, err := service.Do(ctx, request)
	if err != nil {
		return fmt.Errorf("%s: %w", cmd, err)
	}
	if string(reply["ok"]) != "true" {
		return fmt.Errorf("%s was refused: %s", cmd, reply["error"])
	}
	return nil
}
