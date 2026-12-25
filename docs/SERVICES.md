# 集群对外服务链接与端口总览

> **安全说明**：本文档仅记录服务拓扑、访问入口与端口策略，不包含任何明文密码、私钥或访问 Token。  
> 最后更新：2026-12-25

---

## 1. 对外服务访问链接（主节点 `ratkin-aliyun` · `101.132.123.15`）

| 服务名称 | 当前可用入口（备案期间） | 备案通过后统一域名入口 | 说明 |
| :--- | :--- | :--- | :--- |
| **Mesh 集群控制台** | `https://101.132.123.15:8444`（推荐 HTTPS）<br>`http://101.132.123.15:8090`（备用 HTTP） | `https://mesh.packhub.bond` | 集群监控、节点管理、Pod 管控、日志与网关安全 |
| **HSK 发布站** | `https://101.132.123.15` | `https://packhub.bond`<br>`https://www.packhub.bond`<br>`https://hsk.packhub.bond` | HSK 发布站前端与管理后台（后端 `127.0.0.1:8001`） |
| **personal-hub** | `http://101.132.123.15:8765` | `https://hub.packhub.bond` | 日日账本 + 灵动便签合并后端 |
| **星桥服务（StarBridge）** | `101.132.123.15:8443`（TLS / WebSocket）<br>`101.132.123.15:3478/udp`（STUN） | — | 内建于 `personal-hub-server` |

> **说明**：目前 `packhub.bond` 及其子域名 DNS `A` 记录均已解析至 `101.132.123.15`，待阿里云 ICP 备案完成后即可签发覆盖全部 5 个域名的 Let's Encrypt 多域名证书并切回 443 端口；在此之前，纯 IP 入口（`https://101.132.123.15:8444` 与 `https://101.132.123.15`）使用现有自动续期的纯 IP TLS 证书。

---

## 2. 内网虚拟网卡（`mesh0` · `10.99.0.0/24`）拓扑与内部服务

四台服务器通过 `mesh-lan`（底层加密隧道 `UDP 51820`）组成一主三从加密局域网，内部管控与代理流量仅走 `mesh0`，公网不可见。

| 节点名称 | 角色 | SSH 别名 | 公网 IP | `mesh0` VIP | 内网专用服务 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **阿里云一号** | 主节点 (`master`) | `ratkin-aliyun` | `101.132.123.15` | `10.99.0.1` | Agent `10.99.0.1:9100`；本机 `127.0.0.1:5432` (PostgreSQL)、`127.0.0.1:8001` (`hsk-hub-server`) |
| **阿里云二号** | 代理从节点 (`proxy`) | `ratkin-aliyun2` | `120.25.220.226` | `10.99.0.2` | Agent `10.99.0.2:9100`；全集群共享代理网关 `http://10.99.0.2:7890` |
| **腾讯云** | 算力从节点 (`compute`) | `ratkin-tencent` | `124.222.216.139` | `10.99.0.3` | Agent `10.99.0.3:9100` |
| **华为云** | 边缘从节点 (`edge`) | `ratkin-huawei` | `123.249.108.91` | `10.99.0.4` | Agent `10.99.0.4:9100`；本机 `127.0.0.1:5432`、`127.0.0.1:8001`（旧 HSK 服务） |

---

## 3. 四台服务器端口与防火墙隔离清单

### 阿里云一号（`ratkin-aliyun` · UFW `active`）

| 端口 / 协议 | 监听地址 | 进程 / 服务 | 公网可达 | 用途说明 |
| :--- | :--- | :--- | :---: | :--- |
| `22/tcp` | `0.0.0.0` | `sshd` | 是 | SSH 运维登录 |
| `80/tcp` | `0.0.0.0` | `nginx` | 是 | HTTP 入口（301 跳转 HTTPS / ACME 验证） |
| `443/tcp` | `0.0.0.0` | `nginx` | 是 | HTTPS 主入口（HSK 发布站 / 备案后承接 `packhub.bond`） |
| `8444/tcp` | `0.0.0.0` | `nginx` | 是 | Mesh 控制台临时 HTTPS 入口 |
| `8090/tcp` | `0.0.0.0` | `mesh-control-plane` | 是 | Mesh 控制台明文 HTTP 备用入口 |
| `8765/tcp` | `*` | `personal-hub-server` | 是 | 日日账本 + 灵动便签后端 |
| `8443/tcp` | `*` | `personal-hub-server` | 是 | 星桥 TLS / WebSocket |
| `3478/udp` | `*` | `personal-hub-server` | 是 | 星桥 STUN |
| `51820/udp` | `*` | `mesh-lan` | 是 | 加密虚拟网卡 `mesh0` 隧道 |
| `9100/tcp` | `10.99.0.1` | `mesh-control-plane` | 仅 `mesh0` | 控制面 Agent |
| `5432/tcp` | `127.0.0.1` | `postgres` | 仅本机 | PostgreSQL 数据库 |
| `8001/tcp` | `127.0.0.1` | `hsk-hub-server` | 仅本机 | HSK 发布站后端（Nginx 反代） |
| `7890/7891/9090` | `127.0.0.1` | `mihomo` | 仅本机 | 本地残留 mihomo 实例 |

### 阿里云二号（`ratkin-aliyun2` · firewalld `active`）

- 公网 (`public` zone)：仅开放 `22/tcp` (`ssh`)、`51820/udp`（`http`/`https` 已关闭）。
- 内网 (`trusted` zone)：`mesh0` 全放行，承载 `10.99.0.2:9100` (Agent) 与 `7890/tcp,udp` (全集群共享代理网关)。
- 本机：`127.0.0.1:9090` (`mihomo` 控制 API)。

### 腾讯云（`ratkin-tencent` · UFW `active`）

- 公网：仅开放 `22/tcp`、`51820/udp`（`80/tcp`、`443/tcp` 已关闭）。
- 内网：`mesh0` 全放行，承载 `10.99.0.3:9100` (Agent)。

### 华为云（`ratkin-huawei` · UFW `active`）

- 公网：仅开放 `22/tcp`、`51820/udp`（`80/tcp`、`443/tcp` 已关闭）。
- 内网：`mesh0` 全放行，承载 `10.99.0.4:9100` (Agent)。
- 本机/已拦截：旧 HSK `nginx` (`80/443`) 已被 UFW 拦截，`hsk-hub-server` (`127.0.0.1:8001`) 与 `postgres` (`127.0.0.1:5432`) 仅监听本机。

---

## 4. 后续可优化项

1. 备案通过后：签发覆盖 `packhub.bond` 全家桶的 Let's Encrypt 多域名证书并切回 443 端口，清理临时 `8444` 端口与 `mesh-alt-https` 配置。
2. 收口明文 `8090/tcp`：`mesh-server` 仅监听 `127.0.0.1:8090` 并从 UFW 删除 `8090/tcp`。
3. 清理冗余进程：停用 `ratkin-aliyun` 本地残留 `mihomo`；确认数据迁移完成后停用 `ratkin-huawei` 上的旧 HSK 服务以释放内存。
