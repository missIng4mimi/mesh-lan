# mesh-lan

Zero-dependency, ultra-lightweight (~5 MB RSS) encrypted Layer-3 mesh VPN written in pure Go using Linux `/dev/net/tun` and AES-256-GCM over UDP.

## Features
- **Zero external dependencies**: 100% Go standard library.
- **Strong encryption**: AES-256-GCM authenticated encryption per packet with random 96-bit nonces.
- **Ultra-low memory**: ~4–7 MB RSS per node.
- **Full mesh**: Direct peer-to-peer UDP forwarding based on virtual IPv4 destination.

## Build (Linux amd64)
```powershell
$env:GOOS = "linux"; $env:GOARCH = "amd64"; $env:CGO_ENABLED = "0"
go build -ldflags="-s -w" -o mesh-lan .
```

## Configuration (`/etc/mesh-lan/config.json`)
```json
{
  "tun_name": "mesh0",
  "local_cidr": "10.99.0.1/24",
  "listen_addr": "0.0.0.0:51820",
  "mtu": 1400,
  "psk_hex": "<64-hex-chars-32-bytes-key>",
  "peers": [
    { "vip": "10.99.0.2", "endpoint": "120.25.220.226:51820" },
    { "vip": "10.99.0.3", "endpoint": "124.222.216.139:51820" }
  ]
}
```
