package button

import (
	"bytes"
	"encoding/binary"
	"testing"
)

func event(kind uint16, value uint32) []byte {
	data := make([]byte, eventSize)
	binary.NativeEndian.PutUint16(data[eventSize-8:], kind)
	binary.NativeEndian.PutUint32(data[eventSize-4:], value)
	return data
}

func TestWatch_ReportsOnlyKeyPresses(t *testing.T) {
	stream := bytes.Join([][]byte{event(1, 1), event(0, 0), event(1, 0), event(1, 2), event(1, 1)}, nil)
	presses := 0

	err := Watch(bytes.NewReader(stream), func() { presses++ })

	if presses != 2 || err == nil {
		t.Errorf("presses %d, err %v, want 2 and the end of the stream", presses, err)
	}
}
