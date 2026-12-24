# mesh-lan

Zero-dependency, ultra-lightweight (~5 MB RSS) encrypted Layer-3 mesh VPN written in pure Go using Linux `/dev/net/tun` and AES-256-GCM over UDP.

## Features
- **Zero external dependencies**: 100% Go standard library.
- **Strong encryption**: AES-256-GCM authenticated encryption per packet with random 96-bit nonces.
- **Ultra-low memory**: ~4–7 MB RSS per node (`GOMEMLIMIT=16MiB`).
- **Full mesh & public-network optimized**:
  - Configurable UDP socket send/receive buffers (`udp_buf_mb`) for high-throughput public links.
  - Zero/low-allocation `SealTo` / `OpenTo` packet path to minimize GC pauses.
  - Active Ping/Pong keepalive with per-peer RTT measurement and `IP:Port` endpoint roaming.
  - Optional local HTTP status endpoint (`status_addr`, e.g. `127.0.0.1:51821`) exposing `GET /status` JSON.

## Topology (Master / Compute / Nodes)
- **Master (`10.99.0.1`, `ratkin-aliyun`)**: Control/business hub (`role: "master"`).
- **Proxy Gateway (`10.99.0.2`, `ratkin-aliyun2`)**: Cluster `mihomo` gateway (`role: "proxy"`).
- **Compute Worker (`10.99.0.3`, `ratkin-tencent`)**: High-memory compute node (`role: "compute"`).
- **Edge Node (`10.99.0.4`, `ratkin-huawei`)**: HSK hub node (`role: "node"`).

## Build (Linux amd64)
```powershell
$env:GOOS = "linux"; $env:GOARCH = "amd64"; $env:CGO_ENABLED = "0"
go build -ldflags="-s -w" -o mesh-lan .
```

## Automated Deployment (`scripts/deploy.ps1`)
Supports both local Go cross-compilation and automatic remote build fallback on `ratkin-aliyun`:
```powershell
.\scripts\deploy.ps1
```

## Configuration (`/etc/mesh-lan/config.json`)
```json
{
  "tun_name": "mesh0",
  "local_cidr": "10.99.0.1/24",
  "listen_addr": "0.0.0.0:51820",
  "mtu": 1400,
  "psk_hex": "<64-hex-chars-32-bytes-key>",
  "role": "master",
  "udp_buf_mb": 4,
  "keepalive_sec": 20,
  "status_addr": "127.0.0.1:51821",
  "peers": [
    { "vip": "10.99.0.2", "endpoint": "120.25.220.226:51820" },
    { "vip": "10.99.0.3", "endpoint": "124.222.216.139:51820" }
  ]
}
```
