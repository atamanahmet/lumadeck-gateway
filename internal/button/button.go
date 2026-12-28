// Package button reports presses of a button from a Linux input device.
package button

import (
	"encoding/binary"
	"fmt"
	"io"
	"strconv"
)

const (
	keyEvent = 1
	pressed  = 1
)

// eventSize is the size of one input event: two machine words of time, then the
// type, the code and the value.
const eventSize = 2*strconv.IntSize/8 + 8

// Watch calls press for each key press read from device, until reading fails.
func Watch(device io.Reader, press func()) error {
	event := make([]byte, eventSize)
	for {
		if _, err := io.ReadFull(device, event); err != nil {
			return fmt.Errorf("read button: %w", err)
		}
		fields := event[eventSize-8:]
		if binary.NativeEndian.Uint16(fields) == keyEvent && binary.NativeEndian.Uint32(fields[4:]) == pressed {
			press()
		}
	}
}
