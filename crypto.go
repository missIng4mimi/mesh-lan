package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
)

const (
	packetTypeData      byte = 0x01
	packetTypeKeepalive byte = 0x02
)

type Cipher struct {
	aead cipher.AEAD
}

func NewCipherFromHex(pskHex string) (*Cipher, error) {
	key, err := hex.DecodeString(pskHex)
	if err != nil || len(key) != 32 {
		return nil, errors.New("psk_hex must be 64 hex characters (32 bytes)")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return &Cipher{aead: aead}, nil
}

func (c *Cipher) Seal(pktType byte, payload []byte) ([]byte, error) {
	nonce := make([]byte, 12)
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	plain := make([]byte, 1+len(payload))
	plain[0] = pktType
	copy(plain[1:], payload)

	out := make([]byte, 12, 12+len(plain)+c.aead.Overhead())
	copy(out, nonce)
	return c.aead.Seal(out, nonce, plain, nil), nil
}

func (c *Cipher) Open(frame []byte) (pktType byte, payload []byte, err error) {
	if len(frame) < 12+1+c.aead.Overhead() {
		return 0, nil, errors.New("frame too short")
	}
	nonce := frame[:12]
	plain, err := c.aead.Open(nil, nonce, frame[12:], nil)
	if err != nil || len(plain) < 1 {
		return 0, nil, errors.New("decryption failed")
	}
	return plain[0], plain[1:], nil
}
