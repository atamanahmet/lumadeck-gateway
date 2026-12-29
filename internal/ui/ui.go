// Package ui holds the files of the web page.
package ui

import (
	"embed"
	"io/fs"
)

//go:embed page
var embedded embed.FS

// Files is the page.
var Files = sub(embedded, "page")

// sub returns the folder dir of files. It fails only on a bad dir name.
func sub(files fs.FS, dir string) fs.FS {
	folder, err := fs.Sub(files, dir)
	if err != nil {
		panic(err)
	}
	return folder
}
