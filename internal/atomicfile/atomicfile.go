// Package atomicfile replaces a file in one step.
package atomicfile

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
)

// Write puts a file of mode 0600 in place in one step, so a power cut leaves no
// half file. It makes the folder when there is none. A leftover file ends in .tmp.
func Write(folder, name string, data []byte) error {
	if err := os.MkdirAll(folder, 0o700); err != nil {
		return fmt.Errorf("make folder: %w", err)
	}
	file, err := os.CreateTemp(folder, "*.tmp")
	if err != nil {
		return fmt.Errorf("create file: %w", err)
	}
	defer os.Remove(file.Name())
	_, err = file.Write(data)
	if err == nil {
		err = file.Sync()
	}
	if err = errors.Join(err, file.Close()); err != nil {
		return fmt.Errorf("write file: %w", err)
	}
	if err := os.Rename(file.Name(), filepath.Join(folder, name)); err != nil {
		return fmt.Errorf("replace file: %w", err)
	}
	return nil
}
