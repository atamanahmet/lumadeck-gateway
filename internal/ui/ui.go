// Package ui holds the files of the web page.
package ui

import "embed"

// Files is the page.
//
//go:embed index.html style.css *.js
var Files embed.FS
