package upstream

import (
	"context"
	"encoding/json"
	"log"
	"slices"
	"sync"
	"time"
)

const linkName = "link"

// order is the order in which a browser gets events. Other names are ignored.
var order = []string{"state", "disc", "position", "library", "screen", "animations", linkName}

// Event is the newest line of one event name.
type Event struct {
	Source string
	Data   []byte
}

// Feed shares the events of the services with all subscribers. It connects only
// while there is a subscriber.
type Feed struct {
	sources     []Source
	after       func(time.Duration) <-chan time.Time
	mutex       sync.Mutex
	subscribers map[*Subscription]bool
	kept        map[string]Event
	up          map[string]bool
	stop        context.CancelFunc
	running     sync.WaitGroup
}

// Subscription holds the names of the events one subscriber has not taken yet, so
// a slow subscriber only gets the newest of each.
type Subscription struct {
	Ready   chan struct{}
	feed    *Feed
	pending map[string]bool
}

// NewFeed returns a feed of sources. after gives the channel of each reconnect wait.
func NewFeed(sources []Source, after func(time.Duration) <-chan time.Time) *Feed {
	return &Feed{sources: sources, after: after, subscribers: map[*Subscription]bool{}}
}

// Subscribe returns a subscription that starts with all kept events.
func (f *Feed) Subscribe() *Subscription {
	f.mutex.Lock()
	defer f.mutex.Unlock()
	if len(f.subscribers) == 0 {
		f.start()
	}
	added := &Subscription{Ready: make(chan struct{}, 1), feed: f, pending: map[string]bool{}}
	f.subscribers[added] = true
	for _, name := range order {
		added.mark(name)
	}
	return added
}

// Close ends all connections and waits for them.
func (f *Feed) Close() {
	f.mutex.Lock()
	if f.stop != nil {
		f.stop()
	}
	f.mutex.Unlock()
	f.running.Wait()
}

// start follows every source. The caller holds the mutex.
func (f *Feed) start() {
	ctx, stop := context.WithCancel(context.Background())
	f.stop, f.kept, f.up = stop, map[string]Event{}, map[string]bool{}
	for _, source := range f.sources {
		f.running.Go(func() {
			follow(ctx, source, f.after, sink{
				connected: func() { f.update(ctx, func() { f.setUp(source.Name, true) }) },
				event:     func(name string, line []byte) { f.update(ctx, func() { f.keep(source.Name, name, line) }) },
				lost:      func() { f.update(ctx, func() { f.setUp(source.Name, false) }) },
			})
		})
	}
}

// update runs change, unless the connection that reports it was stopped.
func (f *Feed) update(ctx context.Context, change func()) {
	f.mutex.Lock()
	defer f.mutex.Unlock()
	if ctx.Err() == nil {
		change()
	}
}

func (f *Feed) keep(source, name string, line []byte) {
	if name == linkName || !slices.Contains(order, name) {
		return
	}
	f.kept[name] = Event{Source: source, Data: line}
	f.markAll(name)
}

// setUp records the link of a source. The events of a lost source are forgotten.
func (f *Feed) setUp(source string, up bool) {
	f.up[source] = up
	if !up {
		for name, event := range f.kept {
			if event.Source == source {
				delete(f.kept, name)
			}
		}
	}
	f.markAll(linkName)
}

func (f *Feed) markAll(name string) {
	for subscriber := range f.subscribers {
		subscriber.mark(name)
	}
}

func (s *Subscription) mark(name string) {
	s.pending[name] = true
	select {
	case s.Ready <- struct{}{}:
	default:
	}
}

// Take returns the events that are new since the last call, in order.
func (s *Subscription) Take() []Event {
	s.feed.mutex.Lock()
	defer s.feed.mutex.Unlock()
	var events []Event
	for _, name := range order {
		if !s.pending[name] {
			continue
		}
		if name == linkName {
			events = append(events, s.feed.link())
		} else if event, ok := s.feed.kept[name]; ok {
			events = append(events, event)
		}
	}
	clear(s.pending)
	return events
}

// link tells which sources are connected. The caller holds the mutex.
func (f *Feed) link() Event {
	states := map[string]string{}
	for _, source := range f.sources {
		states[source.Name] = "down"
		if f.up[source.Name] {
			states[source.Name] = "up"
		}
	}
	data, err := json.Marshal(states)
	if err != nil {
		log.Printf("encode link: %v", err)
	}
	return Event{Source: linkName, Data: data}
}

// Close ends the subscription. The last one also ends the connections.
func (s *Subscription) Close() {
	s.feed.mutex.Lock()
	defer s.feed.mutex.Unlock()
	delete(s.feed.subscribers, s)
	if len(s.feed.subscribers) == 0 {
		s.feed.stop()
	}
}
