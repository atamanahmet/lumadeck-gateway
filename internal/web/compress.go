package web

import (
	"compress/gzip"
	"io"
	"log"
	"mime"
	"net/http"
	"strings"
	"sync"
)

// compress gzips text replies of next while on is true and the browser takes it.
// Images, fonts and event streams are sent as they are.
func compress(on func() bool, next http.Handler) http.Handler {
	writers := &sync.Pool{New: func() any { return gzip.NewWriter(io.Discard) }}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodHead || r.Header.Get("Range") != "" || !takesGzip(r) || !on() {
			next.ServeHTTP(w, r)
			return
		}
		packed := &gzipWriter{ResponseWriter: w, writers: writers}
		defer packed.close()
		next.ServeHTTP(packed, r)
	})
}

// takesGzip tells whether the browser accepts a gzip reply.
func takesGzip(r *http.Request) bool {
	for part := range strings.SplitSeq(r.Header.Get("Accept-Encoding"), ",") {
		name, weight, _ := strings.Cut(strings.TrimSpace(part), ";")
		if name == "gzip" {
			return strings.TrimSpace(weight) != "q=0"
		}
	}
	return false
}

// compressible tells whether a content type gets smaller with gzip.
func compressible(contentType string) bool {
	kind, _, err := mime.ParseMediaType(contentType)
	if err != nil || kind == "text/event-stream" {
		return false
	}
	return strings.HasPrefix(kind, "text/") || strings.HasSuffix(kind, "json") || strings.HasSuffix(kind, "javascript")
}

// gzipWriter picks at the first write whether the reply is compressed.
type gzipWriter struct {
	http.ResponseWriter
	writers *sync.Pool
	packer  *gzip.Writer
	started bool
}

// WriteHeader sets the encoding headers before the status leaves.
func (g *gzipWriter) WriteHeader(status int) {
	if !g.started {
		g.started = true
		header := g.Header()
		if status != http.StatusNoContent && status != http.StatusNotModified && compressible(header.Get("Content-Type")) {
			header.Set("Content-Encoding", "gzip")
			header.Add("Vary", "Accept-Encoding")
			header.Del("Content-Length")
			g.packer = g.writers.Get().(*gzip.Writer)
			g.packer.Reset(g.ResponseWriter)
		}
	}
	g.ResponseWriter.WriteHeader(status)
}

// Write compresses data when the reply is compressed.
func (g *gzipWriter) Write(data []byte) (int, error) {
	if !g.started {
		if g.Header().Get("Content-Type") == "" {
			g.Header().Set("Content-Type", http.DetectContentType(data))
		}
		g.WriteHeader(http.StatusOK)
	}
	if g.packer != nil {
		return g.packer.Write(data)
	}
	return g.ResponseWriter.Write(data)
}

// Unwrap lets http.ResponseController reach the connection.
func (g *gzipWriter) Unwrap() http.ResponseWriter {
	return g.ResponseWriter
}

// close ends the compressed data.
func (g *gzipWriter) close() {
	if g.packer == nil {
		return
	}
	if err := g.packer.Close(); err != nil {
		log.Printf("compress: %v", err)
	}
	g.packer.Reset(io.Discard)
	g.writers.Put(g.packer)
}
