package music

import "syscall"

/**
 * diskSpace returns the bytes a normal user can still write in the file system of
 * folder, and its total size.
 */
func diskSpace(folder string) (free, total uint64, err error) {
	var stat syscall.Statfs_t
	if err := syscall.Statfs(folder, &stat); err != nil {
		return 0, 0, err
	}
	size := uint64(stat.Bsize)
	return uint64(stat.Bavail) * size, uint64(stat.Blocks) * size, nil
}
