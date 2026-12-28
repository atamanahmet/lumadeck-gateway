//go:build !linux

package music

import "math"

// freeSpace does not limit uploads outside Linux, where the gateway is only tried.
func freeSpace(string) (uint64, error) {
	return math.MaxUint64, nil
}
