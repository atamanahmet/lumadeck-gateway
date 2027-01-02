// Package units reports and controls the systemd user units of the deck.
package units

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"slices"
	"strconv"
	"strings"
)

const (
	// Gateway is the name of the unit that runs this program.
	Gateway = "gateway"
	// ticks is the unit of the times in /proc, per second.
	ticks = 100
)

// State tells whether a service runs.
type State int

const (
	// Live is a running service.
	Live State = iota + 1
	// Dropped is an installed service that does not run.
	Dropped
	// Missing is a service whose unit is not installed.
	Missing
)

// String is the name of the state.
func (s State) String() string {
	switch s {
	case Live:
		return "live"
	case Dropped:
		return "dropped"
	case Missing:
		return "missing"
	default:
		return ""
	}
}

// MarshalText writes the name of the state.
func (s State) MarshalText() ([]byte, error) {
	name := s.String()
	if name == "" {
		return nil, fmt.Errorf("unknown state %d", int(s))
	}
	return []byte(name), nil
}

// Action is what systemd is asked to do with a service.
type Action int

const (
	// Restart stops a service and starts it again.
	Restart Action = iota + 1
	// Stop stops a service until it is started.
	Stop
	// Start starts a stopped service.
	Start
)

// String is the systemctl verb of the action.
func (a Action) String() string {
	switch a {
	case Restart:
		return "restart"
	case Stop:
		return "stop"
	case Start:
		return "start"
	default:
		return ""
	}
}

// ErrUnknown is a name that is not in the list.
var ErrUnknown = errors.New("unknown service")

var list = []struct{ name, unit string }{
	{"player", "lumadeckd.service"},
	{"mpv", "lumadeck-mpv.service"},
	{"screen", "lumadeck-screen.service"},
	{Gateway, "lumadeck-gateway.service"},
}

// Report is the state of all services at one time.
type Report struct {
	At       float64   `json:"at_s"`
	Services []Service `json:"services"`
}

// Service is the state of one service. Usage is nil unless it is live.
type Service struct {
	Name  string `json:"name"`
	State State  `json:"state"`
	*Usage
	Restarts int `json:"restarts"`
}

// Usage is what the process of a live service has used.
type Usage struct {
	Up  int64   `json:"up_s"`
	CPU float64 `json:"cpu_s"`
	RSS int64   `json:"rss_bytes"`
}

// Units asks systemd and /proc.
type Units struct {
	proc fs.FS
	page int64
	run  func(ctx context.Context, args ...string) ([]byte, error)
}

// New returns Units that uses systemctl and /proc.
func New() *Units {
	return &Units{proc: os.DirFS("/proc"), page: int64(os.Getpagesize()),
		run: func(ctx context.Context, args ...string) ([]byte, error) {
			return exec.CommandContext(ctx, "systemctl", args...).Output()
		}}
}

/**
 * Has tells whether name is one of the services.
 */
func (u *Units) Has(name string) bool {
	_, ok := unitOf(name)
	return ok
}

/**
 * Control asks systemd to do action on the service name and does not wait for it.
 */
func (u *Units) Control(ctx context.Context, action Action, name string) error {
	unit, ok := unitOf(name)
	if !ok {
		return ErrUnknown
	}
	verb := action.String()
	if verb == "" {
		return fmt.Errorf("unknown action %d", int(action))
	}
	if _, err := u.run(ctx, "--user", verb, "--no-block", unit); err != nil {
		return fmt.Errorf("systemctl %s %s: %w", verb, unit, err)
	}
	return nil
}

/**
 * Status reads the state and use of every service.
 */
func (u *Units) Status(ctx context.Context) (Report, error) {
	args := []string{"--user", "show", "--property=Id,LoadState,ActiveState,SubState,MainPID,NRestarts"}
	for _, entry := range list {
		args = append(args, entry.unit)
	}
	output, err := u.run(ctx, args...)
	if err != nil {
		return Report{}, fmt.Errorf("systemctl show: %w", err)
	}
	shown := parseShow(string(output))
	uptime, err := u.uptime()
	if err != nil {
		return Report{}, err
	}
	report := Report{At: uptime}
	for _, entry := range list {
		values, ok := shown[entry.unit]
		if !ok {
			return Report{}, fmt.Errorf("systemctl show: no reply for %s", entry.unit)
		}
		service, err := u.service(entry.name, values, uptime)
		if err != nil {
			return Report{}, err
		}
		report.Services = append(report.Services, service)
	}
	return report, nil
}

// service makes the entry of name from the values that systemd shows.
func (u *Units) service(name string, values map[string]string, uptime float64) (Service, error) {
	if values["LoadState"] == "not-found" {
		return Service{Name: name, State: Missing}, nil
	}
	restarts, err := strconv.Atoi(values["NRestarts"])
	if err != nil {
		return Service{}, fmt.Errorf("read restarts of %s: %w", name, err)
	}
	pid, err := strconv.Atoi(values["MainPID"])
	if err != nil {
		return Service{}, fmt.Errorf("read process of %s: %w", name, err)
	}
	service := Service{Name: name, State: Dropped, Restarts: restarts}
	if values["SubState"] != "running" || pid <= 0 {
		return service, nil
	}
	usage, err := u.usage(pid, uptime)
	if errors.Is(err, fs.ErrNotExist) {
		return service, nil
	}
	if err != nil {
		return Service{}, fmt.Errorf("read %s: %w", name, err)
	}
	service.State, service.Usage = Live, &usage
	return service, nil
}

// usage reads /proc/<pid>/stat. The name of the process can hold spaces and
// brackets, so the fields are counted from the last bracket.
func (u *Units) usage(pid int, uptime float64) (Usage, error) {
	data, err := fs.ReadFile(u.proc, strconv.Itoa(pid)+"/stat")
	if err != nil {
		return Usage{}, err
	}
	text := string(data)
	fields := strings.Fields(text[strings.LastIndexByte(text, ')')+1:])
	if len(fields) < 22 {
		return Usage{}, errors.New("short process stat")
	}
	var numbers [4]int64
	for i, field := range []int{11, 12, 19, 21} {
		if numbers[i], err = strconv.ParseInt(fields[field], 10, 64); err != nil {
			return Usage{}, fmt.Errorf("parse process stat: %w", err)
		}
	}
	user, system, start, pages := numbers[0], numbers[1], numbers[2], numbers[3]
	return Usage{
		Up:  max(0, int64(uptime-float64(start)/ticks)),
		CPU: float64(user+system) / ticks,
		RSS: pages * u.page,
	}, nil
}

// uptime reads the seconds since the Pi started.
func (u *Units) uptime() (float64, error) {
	data, err := fs.ReadFile(u.proc, "uptime")
	if err != nil {
		return 0, fmt.Errorf("read uptime: %w", err)
	}
	fields := strings.Fields(string(data))
	if len(fields) == 0 {
		return 0, errors.New("read uptime: empty")
	}
	seconds, err := strconv.ParseFloat(fields[0], 64)
	if err != nil {
		return 0, fmt.Errorf("read uptime: %w", err)
	}
	return seconds, nil
}

// parseShow splits the output of systemctl show into the values of each unit.
func parseShow(output string) map[string]map[string]string {
	units := map[string]map[string]string{}
	for block := range strings.SplitSeq(strings.TrimSpace(output), "\n\n") {
		values := map[string]string{}
		for line := range strings.SplitSeq(block, "\n") {
			if key, value, ok := strings.Cut(line, "="); ok {
				values[key] = value
			}
		}
		units[values["Id"]] = values
	}
	return units
}

// unitOf returns the unit of the service name.
func unitOf(name string) (string, bool) {
	i := slices.IndexFunc(list, func(entry struct{ name, unit string }) bool { return entry.name == name })
	if i < 0 {
		return "", false
	}
	return list[i].unit, true
}
