//go:build !linux

package music

import "math"

/**
 * diskSpace does not limit uploads outside Linux, where the gateway is only tried.
 */
func diskSpace(string) (free, total uint64, err error) {
	return math.MaxUint64, math.MaxUint64, nil
}
