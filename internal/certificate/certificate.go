// Package certificate makes and loads the TLS certificate of the gateway.
package certificate

import (
	"crypto"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"errors"
	"fmt"
	"io/fs"
	"math/big"
	"net"
	"path/filepath"
	"slices"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/atomicfile"
)

const (
	lifetime = 824 * 24 * time.Hour
	backdate = 24 * time.Hour

	authorityFile = "ca.crt"
	serverFile    = "server.crt"
	keyFile       = "server.key"
)

// Names are what a client can call the gateway.
type Names struct {
	Hosts     []string
	Addresses []net.IP
}

// Load returns the certificate in folder. It makes one when there is none, but
// only with an IPv4 address, as the network may not be up yet after a boot.
func Load(folder string, names Names, now time.Time) (tls.Certificate, error) {
	server, key := filepath.Join(folder, serverFile), filepath.Join(folder, keyFile)
	loaded, err := tls.LoadX509KeyPair(server, key)
	if errors.Is(err, fs.ErrNotExist) {
		if !slices.ContainsFunc(names.Addresses, func(address net.IP) bool { return address.To4() != nil }) {
			return tls.Certificate{}, errors.New("no private IPv4 address for a new certificate, is the network up?")
		}
		if err := create(folder, names, now); err != nil {
			return tls.Certificate{}, err
		}
		loaded, err = tls.LoadX509KeyPair(server, key)
	}
	if err != nil {
		return tls.Certificate{}, fmt.Errorf("load certificate: %w", err)
	}
	if now.After(loaded.Leaf.NotAfter) {
		return tls.Certificate{}, fmt.Errorf("certificate expired, delete %s, %s and %s in %s", authorityFile, serverFile, keyFile, folder)
	}
	return loaded, nil
}

// Missing returns the names that leaf does not cover.
func Missing(leaf *x509.Certificate, names Names) []string {
	all := append([]string{}, names.Hosts...)
	for _, address := range names.Addresses {
		all = append(all, address.String())
	}
	var missing []string
	for _, name := range all {
		if leaf.VerifyHostname(name) != nil {
			missing = append(missing, name)
		}
	}
	return missing
}

// create makes an authority and one server certificate. The authority key is never
// stored. The lifetime stays under the 825 days Apple devices accept, and starts one
// day back for clocks that are behind. The server certificate is written last, so
// Load makes all files again when it is missing.
func create(folder string, names Names, now time.Time) error {
	authorityKey, err := newKey()
	if err != nil {
		return err
	}
	key, err := newKey()
	if err != nil {
		return err
	}
	authority := &x509.Certificate{
		Subject:               pkix.Name{CommonName: "Lumadeck gateway " + now.Format(time.DateOnly)},
		NotBefore:             now.Add(-backdate),
		NotAfter:              now.Add(-backdate).Add(lifetime),
		KeyUsage:              x509.KeyUsageCertSign,
		IsCA:                  true,
		MaxPathLenZero:        true,
		BasicConstraintsValid: true,
	}
	authorityBytes, err := sign(authority, authority, &authorityKey.PublicKey, authorityKey)
	if err != nil {
		return err
	}
	server := &x509.Certificate{
		Subject:               pkix.Name{CommonName: "lumadeck-gateway"},
		NotBefore:             authority.NotBefore,
		NotAfter:              authority.NotAfter,
		KeyUsage:              x509.KeyUsageDigitalSignature,
		ExtKeyUsage:           []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		BasicConstraintsValid: true,
		DNSNames:              names.Hosts,
		IPAddresses:           names.Addresses,
	}
	serverBytes, err := sign(server, authority, &key.PublicKey, authorityKey)
	if err != nil {
		return err
	}
	keyBytes, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		return fmt.Errorf("encode key: %w", err)
	}
	for _, file := range []struct {
		name, kind string
		data       []byte
	}{
		{name: authorityFile, kind: "CERTIFICATE", data: authorityBytes},
		{name: keyFile, kind: "PRIVATE KEY", data: keyBytes},
		{name: serverFile, kind: "CERTIFICATE", data: serverBytes},
	} {
		if err := atomicfile.Write(folder, file.name, pem.EncodeToMemory(&pem.Block{Type: file.kind, Bytes: file.data})); err != nil {
			return err
		}
	}
	return nil
}

func newKey() (*ecdsa.PrivateKey, error) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, fmt.Errorf("make key: %w", err)
	}
	return key, nil
}

func sign(template, parent *x509.Certificate, public crypto.PublicKey, signer crypto.Signer) ([]byte, error) {
	serial, err := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 127))
	if err != nil {
		return nil, fmt.Errorf("make serial number: %w", err)
	}
	template.SerialNumber = serial
	der, err := x509.CreateCertificate(rand.Reader, template, parent, public, signer)
	if err != nil {
		return nil, fmt.Errorf("sign certificate: %w", err)
	}
	return der, nil
}
