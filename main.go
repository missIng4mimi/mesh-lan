//go:build linux

package main

import (
	"encoding/json"
	"flag"
	"log"
	"net"
	"net/netip"
	"os"
	"sync"
	"time"
)

type PeerConfig struct {
	VIP      string `json:"vip"`
	Endpoint string `json:"endpoint"`
}

type Config struct {
	TunName    string       `json:"tun_name"`
	LocalCIDR  string       `json:"local_cidr"`
	ListenAddr string       `json:"listen_addr"`
	MTU        int          `json:"mtu"`
	PSKHex     string       `json:"psk_hex"`
	Peers      []PeerConfig `json:"peers"`
}

type peerEntry struct {
	vip      netip.Addr
	endpoint *net.UDPAddr
}

func main() {
	cfgPath := flag.String("config", "/etc/mesh-lan/config.json", "path to config file")
	flag.Parse()

	raw, err := os.ReadFile(*cfgPath)
	if err != nil {
		log.Fatalf("read config: %v", err)
	}
	var cfg Config
	if err := json.Unmarshal(raw, &cfg); err != nil {
		log.Fatalf("parse config: %v", err)
	}
	if cfg.TunName == "" {
		cfg.TunName = "mesh0"
	}
	if cfg.MTU <= 0 {
		cfg.MTU = 1400
	}
	if cfg.ListenAddr == "" {
		cfg.ListenAddr = "0.0.0.0:51820"
	}

	ciph, err := NewCipherFromHex(cfg.PSKHex)
	if err != nil {
		log.Fatalf("init cipher: %v", err)
	}

	peersByVIP := map[netip.Addr]*peerEntry{}
	var peerList []*peerEntry
	for _, p := range cfg.Peers {
		vip, err := netip.ParseAddr(p.VIP)
		if err != nil || !vip.Is4() {
			log.Fatalf("invalid peer vip %q: %v", p.VIP, err)
		}
		ep, err := net.ResolveUDPAddr("udp", p.Endpoint)
		if err != nil {
			log.Fatalf("invalid peer endpoint %q: %v", p.Endpoint, err)
		}
		entry := &peerEntry{vip: vip, endpoint: ep}
		peersByVIP[vip] = entry
		peerList = append(peerList, entry)
	}

	tun, err := openTUN(cfg.TunName, cfg.LocalCIDR, cfg.MTU)
	if err != nil {
		log.Fatalf("openTUN: %v", err)
	}
	defer tun.Close()

	laddr, err := net.ResolveUDPAddr("udp", cfg.ListenAddr)
	if err != nil {
		log.Fatalf("resolve listen: %v", err)
	}
	udp, err := net.ListenUDP("udp", laddr)
	if err != nil {
		log.Fatalf("listen udp: %v", err)
	}
	defer udp.Close()

	log.Printf("mesh-lan up: tun=%s cidr=%s udp=%s peers=%d", cfg.TunName, cfg.LocalCIDR, cfg.ListenAddr, len(peerList))

	var mu sync.RWMutex

	go func() {
		tick := time.NewTicker(25 * time.Second)
		defer tick.Stop()
		for range tick.C {
			frame, err := ciph.Seal(packetTypeKeepalive, nil)
			if err != nil {
				continue
			}
			mu.RLock()
			for _, p := range peerList {
				_, _ = udp.WriteToUDP(frame, p.endpoint)
			}
			mu.RUnlock()
		}
	}()

	go func() {
		buf := make([]byte, 4096)
		for {
			n, src, err := udp.ReadFromUDP(buf)
			if err != nil {
				log.Printf("udp read err: %v", err)
				return
			}
			pktType, payload, err := ciph.Open(buf[:n])
			if err != nil {
				continue
			}
			if pktType == packetTypeKeepalive || len(payload) < 20 || (payload[0]>>4) != 4 {
				continue
			}
			srcVIP := netip.AddrFrom4([4]byte{payload[12], payload[13], payload[14], payload[15]})
			mu.RLock()
			p := peersByVIP[srcVIP]
			mu.RUnlock()
			if p != nil && src != nil && !p.endpoint.IP.Equal(src.IP) {
				mu.Lock()
				p.endpoint = src
				mu.Unlock()
			}
			_, _ = tun.Write(payload)
		}
	}()

	pkt := make([]byte, 4096)
	for {
		n, err := tun.Read(pkt)
		if err != nil {
			log.Fatalf("tun read err: %v", err)
		}
		if n < 20 || (pkt[0]>>4) != 4 {
			continue
		}
		dstVIP := netip.AddrFrom4([4]byte{pkt[16], pkt[17], pkt[18], pkt[19]})
		mu.RLock()
		p := peersByVIP[dstVIP]
		mu.RUnlock()
		if p == nil {
			continue
		}
		frame, err := ciph.Seal(packetTypeData, pkt[:n])
		if err != nil {
			continue
		}
		_, _ = udp.WriteToUDP(frame, p.endpoint)
	}
}
