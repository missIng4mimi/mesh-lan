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
	packetTypePing      byte = 0x03
	packetTypePong      byte = 0x04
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

// Seal 将数据包类型与载荷加密为新分配的帧切片。
func (c *Cipher) Seal(pktType byte, payload []byte) ([]byte, error) {
	return c.SealTo(nil, pktType, payload)
}

// SealTo 将数据包类型与载荷加密并追加到 dst（复用 dst[:0] 缓冲以减少堆分配）。
func (c *Cipher) SealTo(dst []byte, pktType byte, payload []byte) ([]byte, error) {
	var nonce [12]byte
	if _, err := io.ReadFull(rand.Reader, nonce[:]); err != nil {
		return nil, err
	}
	var stackPlain [2048]byte
	var plain []byte
	if 1+len(payload) <= len(stackPlain) {
		plain = stackPlain[:1+len(payload)]
	} else {
		plain = make([]byte, 1+len(payload))
	}
	plain[0] = pktType
	copy(plain[1:], payload)

	need := 12 + len(plain) + c.aead.Overhead()
	if cap(dst) < need {
		dst = make([]byte, 12, need)
	} else {
		dst = dst[:12]
	}
	copy(dst, nonce[:])
	return c.aead.Seal(dst, nonce[:], plain, nil), nil
}

// Open 解密帧并返回包类型与载荷。
func (c *Cipher) Open(frame []byte) (pktType byte, payload []byte, err error) {
	return c.OpenTo(nil, frame)
}

// OpenTo 解密帧并将明文写入 dst[:0]（复用缓冲以减少堆分配）。
func (c *Cipher) OpenTo(dst []byte, frame []byte) (pktType byte, payload []byte, err error) {
	if len(frame) < 12+1+c.aead.Overhead() {
		return 0, nil, errors.New("frame too short")
	}
	nonce := frame[:12]
	plain, err := c.aead.Open(dst[:0], nonce, frame[12:], nil)
	if err != nil || len(plain) < 1 {
		return 0, nil, errors.New("decryption failed")
	}
	return plain[0], plain[1:], nil
}
