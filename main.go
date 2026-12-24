//go:build linux

package main

import (
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"flag"
	"log"
	"net"
	"net/http"
	"net/netip"
	"os"
	"os/signal"
	"sync"
	"sync/atomic"
	"syscall"
	"time"
)

type PeerConfig struct {
	VIP      string `json:"vip"`
	Endpoint string `json:"endpoint"`
}

type Config struct {
	TunName      string       `json:"tun_name"`
	LocalCIDR    string       `json:"local_cidr"`
	ListenAddr   string       `json:"listen_addr"`
	MTU          int          `json:"mtu"`
	PSKHex       string       `json:"psk_hex"`
	Role         string       `json:"role,omitempty"`
	UDPBufMB     int          `json:"udp_buf_mb,omitempty"`
	KeepaliveSec int          `json:"keepalive_sec,omitempty"`
	StatusAddr   string       `json:"status_addr,omitempty"`
	Peers        []PeerConfig `json:"peers"`
}

type peerEntry struct {
	vip       netip.Addr
	mu        sync.RWMutex
	endpoint  *net.UDPAddr
	rttNs     atomic.Int64
	rxPackets atomic.Uint64
	txPackets atomic.Uint64
	lastSeen  atomic.Int64 // Unix 纳秒时间戳
}

func (p *peerEntry) getEndpoint() *net.UDPAddr {
	p.mu.RLock()
	ep := p.endpoint
	p.mu.RUnlock()
	return ep
}

func (p *peerEntry) updateEndpointIfChanged(src *net.UDPAddr) {
	if src == nil {
		return
	}
	p.mu.RLock()
	same := p.endpoint != nil && p.endpoint.IP.Equal(src.IP) && p.endpoint.Port == src.Port
	p.mu.RUnlock()
	if same {
		return
	}
	cloned := &net.UDPAddr{
		IP:   append(net.IP(nil), src.IP...),
		Port: src.Port,
		Zone: src.Zone,
	}
	p.mu.Lock()
	p.endpoint = cloned
	p.mu.Unlock()
}

type peerStatus struct {
	VIP       string  `json:"vip"`
	Endpoint  string  `json:"endpoint"`
	RTTMs     float64 `json:"rtt_ms"`
	RXPackets uint64  `json:"rx_packets"`
	TXPackets uint64  `json:"tx_packets"`
	LastSeen  string  `json:"last_seen,omitempty"`
}

type statusResponse struct {
	Role      string       `json:"role"`
	LocalCIDR string       `json:"local_cidr"`
	Peers     []peerStatus `json:"peers"`
}

func findPeerByEndpoint(peers []*peerEntry, src *net.UDPAddr) *peerEntry {
	if src == nil {
		return nil
	}
	for _, p := range peers {
		ep := p.getEndpoint()
		if ep != nil && ep.IP.Equal(src.IP) && ep.Port == src.Port {
			return p
		}
	}
	return nil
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
	if cfg.UDPBufMB <= 0 {
		cfg.UDPBufMB = 4
	}
	if cfg.KeepaliveSec <= 0 {
		cfg.KeepaliveSec = 20
	}
	if cfg.Role == "" {
		cfg.Role = "peer"
	}

	localPrefix, err := netip.ParsePrefix(cfg.LocalCIDR)
	if err != nil || !localPrefix.Addr().Is4() {
		log.Fatalf("invalid local_cidr %q: %v", cfg.LocalCIDR, err)
	}
	localVIP4 := localPrefix.Addr().As4()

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

	bufBytes := cfg.UDPBufMB * 1024 * 1024
	if err := udp.SetReadBuffer(bufBytes); err != nil {
		log.Printf("warn: set udp read buffer (%d MB): %v", cfg.UDPBufMB, err)
	}
	if err := udp.SetWriteBuffer(bufBytes); err != nil {
		log.Printf("warn: set udp write buffer (%d MB): %v", cfg.UDPBufMB, err)
	}

	log.Printf("mesh-lan up: role=%s tun=%s cidr=%s udp=%s peers=%d keepalive=%ds",
		cfg.Role, cfg.TunName, cfg.LocalCIDR, cfg.ListenAddr, len(peerList), cfg.KeepaliveSec)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	var statusSrv *http.Server
	if cfg.StatusAddr != "" {
		mux := http.NewServeMux()
		mux.HandleFunc("/status", func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet {
				http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
				return
			}
			resp := statusResponse{
				Role:      cfg.Role,
				LocalCIDR: cfg.LocalCIDR,
				Peers:     make([]peerStatus, 0, len(peerList)),
			}
			for _, p := range peerList {
				ep := p.getEndpoint()
				epStr := ""
				if ep != nil {
					epStr = ep.String()
				}
				var lastSeenStr string
				if ls := p.lastSeen.Load(); ls > 0 {
					lastSeenStr = time.Unix(0, ls).UTC().Format(time.RFC3339)
				}
				resp.Peers = append(resp.Peers, peerStatus{
					VIP:       p.vip.String(),
					Endpoint:  epStr,
					RTTMs:     float64(p.rttNs.Load()) / 1e6,
					RXPackets: p.rxPackets.Load(),
					TXPackets: p.txPackets.Load(),
					LastSeen:  lastSeenStr,
				})
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(resp)
		})
		statusSrv = &http.Server{
			Addr:              cfg.StatusAddr,
			Handler:           mux,
			ReadHeaderTimeout: 3 * time.Second,
		}
		go func() {
			if err := statusSrv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
				log.Printf("status server err: %v", err)
			}
		}()
	}

	// 优雅退出协程：收到信号后关闭 TUN、UDP 与状态服务
	go func() {
		<-ctx.Done()
		log.Printf("shutting down mesh-lan...")
		if statusSrv != nil {
			shutCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			_ = statusSrv.Shutdown(shutCtx)
			cancel()
		}
		_ = udp.Close()
		_ = tun.Close()
	}()

	// 心跳 Ping 协程：周期性发送携带本机 VIP 与纳秒时间戳的 Ping
	go func() {
		tick := time.NewTicker(time.Duration(cfg.KeepaliveSec) * time.Second)
		defer tick.Stop()
		var pingPayload [12]byte
		copy(pingPayload[:4], localVIP4[:])
		var frameBuf []byte
		for {
			select {
			case <-ctx.Done():
				return
			case now := <-tick.C:
				binary.BigEndian.PutUint64(pingPayload[4:12], uint64(now.UnixNano()))
				var err error
				frameBuf, err = ciph.SealTo(frameBuf, packetTypePing, pingPayload[:])
				if err != nil {
					continue
				}
				for _, p := range peerList {
					if ep := p.getEndpoint(); ep != nil {
						_, _ = udp.WriteToUDP(frameBuf, ep)
					}
				}
			}
		}
	}()

	// UDP 收包协程：解密并分发 Data / Ping / Pong
	go func() {
		buf := make([]byte, 4096)
		var openBuf []byte
		var pongBuf []byte
		var pongPayload [12]byte
		copy(pongPayload[:4], localVIP4[:])

		for {
			n, src, err := udp.ReadFromUDP(buf)
			if err != nil {
				if ctx.Err() != nil {
					return
				}
				log.Printf("udp read err: %v", err)
				return
			}
			var pktType byte
			var payload []byte
			pktType, payload, err = ciph.OpenTo(openBuf, buf[:n])
			if err != nil {
				continue
			}
			openBuf = payload[:0]

			nowNs := time.Now().UnixNano()
			switch pktType {
			case packetTypeKeepalive:
				if p := findPeerByEndpoint(peerList, src); p != nil {
					p.lastSeen.Store(nowNs)
				}
			case packetTypePing:
				var p *peerEntry
				var tsBytes []byte
				if len(payload) >= 12 {
					srcVIP := netip.AddrFrom4([4]byte{payload[0], payload[1], payload[2], payload[3]})
					p = peersByVIP[srcVIP]
					tsBytes = payload[4:12]
				} else if len(payload) >= 8 {
					p = findPeerByEndpoint(peerList, src)
					tsBytes = payload[:8]
				}
				if p != nil {
					p.updateEndpointIfChanged(src)
					p.lastSeen.Store(nowNs)
				}
				if len(tsBytes) == 8 && src != nil {
					copy(pongPayload[4:12], tsBytes)
					if frame, err := ciph.SealTo(pongBuf, packetTypePong, pongPayload[:]); err == nil {
						pongBuf = frame
						_, _ = udp.WriteToUDP(frame, src)
					}
				}
			case packetTypePong:
				var p *peerEntry
				var tsNs int64
				if len(payload) >= 12 {
					srcVIP := netip.AddrFrom4([4]byte{payload[0], payload[1], payload[2], payload[3]})
					p = peersByVIP[srcVIP]
					tsNs = int64(binary.BigEndian.Uint64(payload[4:12]))
				} else if len(payload) >= 8 {
					p = findPeerByEndpoint(peerList, src)
					tsNs = int64(binary.BigEndian.Uint64(payload[:8]))
				}
				if p != nil {
					p.updateEndpointIfChanged(src)
					p.lastSeen.Store(nowNs)
					if rtt := nowNs - tsNs; rtt >= 0 && rtt < int64(time.Minute) {
						p.rttNs.Store(rtt)
					}
				}
			case packetTypeData:
				if len(payload) < 20 || (payload[0]>>4) != 4 {
					continue
				}
				srcVIP := netip.AddrFrom4([4]byte{payload[12], payload[13], payload[14], payload[15]})
				if p := peersByVIP[srcVIP]; p != nil {
					p.updateEndpointIfChanged(src)
					p.rxPackets.Add(1)
					p.lastSeen.Store(nowNs)
				}
				_, _ = tun.Write(payload)
			}
		}
	}()

	// TUN 收包主循环：读取 IPv4 包并加密发送给对应 Peer
	pkt := make([]byte, 4096)
	var sealBuf []byte
	for {
		n, err := tun.Read(pkt)
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			log.Fatalf("tun read err: %v", err)
		}
		if n < 20 || (pkt[0]>>4) != 4 {
			continue
		}
		dstVIP := netip.AddrFrom4([4]byte{pkt[16], pkt[17], pkt[18], pkt[19]})
		p := peersByVIP[dstVIP]
		if p == nil {
			continue
		}
		ep := p.getEndpoint()
		if ep == nil {
			continue
		}
		frame, err := ciph.SealTo(sealBuf, packetTypeData, pkt[:n])
		if err != nil {
			continue
		}
		sealBuf = frame
		if _, err := udp.WriteToUDP(frame, ep); err == nil {
			p.txPackets.Add(1)
		}
	}
}
