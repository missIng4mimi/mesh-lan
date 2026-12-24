package main

import (
	"bytes"
	"testing"
)

func TestCipherRoundTrip(t *testing.T) {
	psk := "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	c, err := NewCipherFromHex(psk)
	if err != nil {
		t.Fatalf("NewCipherFromHex: %v", err)
	}
	payload := []byte("hello-mesh-lan-ipv4-packet")
	frame, err := c.Seal(packetTypeData, payload)
	if err != nil {
		t.Fatalf("Seal: %v", err)
	}
	pt, got, err := c.Open(frame)
	if err != nil || pt != packetTypeData || !bytes.Equal(got, payload) {
		t.Fatalf("Open mismatch: pt=%d err=%v", pt, err)
	}

	frame[len(frame)-1] ^= 0xff
	if _, _, err := c.Open(frame); err == nil {
		t.Fatalf("expected tampered frame to fail")
	}

	ka, err := c.Seal(packetTypeKeepalive, nil)
	if err != nil {
		t.Fatalf("Seal keepalive: %v", err)
	}
	pt, got, err = c.Open(ka)
	if err != nil || pt != packetTypeKeepalive || len(got) != 0 {
		t.Fatalf("Open keepalive mismatch: pt=%d len=%d err=%v", pt, len(got), err)
	}
}
