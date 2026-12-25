# AGENTS.md — mesh-lan 项目协作与运维规范

> 本文件供 AI Agent 与开发者在本仓库协作时遵循。  
> **安全红线**：严禁在本文件、日志或代码提交中写入明文服务器密码、私钥、Token 或 `.env` 内容。

---

## 1. 项目结构

- 根目录 Go 程序（`main.go`、`crypto.go`、`tun_linux.go`）：零依赖加密局域网组网工具 `mesh-lan`，创建虚拟网卡 `mesh0`（`10.99.0.0/24`），底层走 `UDP 51820`。
- `control-plane/`：Rust 集群控制面（`server` + `agent`），包含节点状态聚合、Pod/systemd 生命周期管控、日志查看、健康探针、网关与 TLS 证书监控、防 DDoS 安全加固。
- `web/`：React 18 + TypeScript + Vite + Tailwind CSS 前端控制台（**紧凑运维 Compact Ops 风格**：左侧可折叠导航栏 + 44px 单行状态顶栏 + 高密度仪表盘，支持 `aurora` / `obsidian` 双暗色主题与中英文 i18n）。
- `scripts/deploy-control-plane.ps1`：一键构建并部署四台节点 Agent 与控制面 Server/Web UI。
- `deploy/control-plane/`：控制面部署密钥配置（本私有仓库按规范纳入 Git 管理，禁止在对话输出中打印明文）。
- `docs/SERVICES.md`：对外服务链接、四机 `mesh0` 拓扑与完整端口/防火墙清单。

---

## 2. 一主三从架构与内外网隔离原则

| 节点 | 角色 | SSH 别名 | 公网 IP | `mesh0` VIP | 公网开放策略 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 阿里云一号 | `master` | `ratkin-aliyun` | `101.132.123.15` | `10.99.0.1` | 唯一对外业务入口，运行 Nginx、控制面 Server 与业务后端 |
| 阿里云二号 | `proxy` | `ratkin-aliyun2` | `120.25.220.226` | `10.99.0.2` | 公网仅开 `22/tcp` + `51820/udp`；`mihomo:7890` 仅走 `mesh0` |
| 腾讯云 | `compute` | `ratkin-tencent` | `124.222.216.139` | `10.99.0.3` | 公网仅开 `22/tcp` + `51820/udp` |
| 华为云 | `edge` | `ratkin-huawei` | `123.249.108.91` | `10.99.0.4` | 公网仅开 `22/tcp` + `51820/udp` |

- 所有节点 Agent（`:9100`）仅监听各自 `mesh0` IP（`10.99.0.x`），公网不可见。
- 内部代理网关（`10.99.0.2:7890`）仅对 `mesh0` 放行。
- 主节点数据库（`5432`）、HSK 后端（`8001`）仅监听 `127.0.0.1`。

---

## 3. 对外服务端口速查（主节点 `ratkin-aliyun`）

| 服务 | 对外端口 | 当前可用入口（备案期间） | 备案通过后域名入口 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| **Mesh 集群控制台** | **`8444/tcp`**（HTTPS）<br>**`8090/tcp`**（HTTP 备用） | `https://101.132.123.15:8444`<br>`http://101.132.123.15:8090` | `https://mesh.packhub.bond`（443） | Nginx `8444` 反代至 `127.0.0.1:8090` |
| **HSK 发布站** | **`443/tcp`**（HTTPS）<br>**`80/tcp`**（HTTP 跳转） | `https://101.132.123.15` | `https://packhub.bond`<br>`https://www.packhub.bond`<br>`https://hsk.packhub.bond` | Nginx 反代至本机 `127.0.0.1:8001` |
| **personal-hub**（账本+便签） | **`8765/tcp`** | `http://101.132.123.15:8765` | `https://hub.packhub.bond`（443） | 合并业务后端 |
| **星桥（StarBridge）** | **`8443/tcp`**、`3478/udp` | `101.132.123.15:8443` (TLS/WS)<br>`101.132.123.15:3478/udp` (STUN) | — | 内建于 `personal-hub-server` |
| **mesh-lan 隧道** | **`51820/udp`** | 四台节点公网 UDP `51820` | — | 虚拟网卡 `mesh0` 加密底层隧道 |

> **ICP 备案提示**：阿里云国内节点会对未备案域名按 HTTP `Host` / TLS `SNI` 拦截（无论 80/443 或其他端口），因此备案完成前对外统一使用上述 **纯 IP 入口**。备案通过后即可使用 `acme.sh` 签发 `packhub.bond` 全家桶多域名证书并切回 `443`。

---

## 4. 开发、部署与提交约定

**每次完成修改后，默认直接执行“构建 → 部署 → 校验 → 提交并推送 Git”**：

1. **前端构建与校验**：
   ```powershell
   Push-Location web; npm run build; Pop-Location
   ```
   确保 `tsc -b && vite build` 0 错误通过。
2. **部署前端 Web UI（仅改 `web/` 时）**：
   - 将 `web/dist/*` 同步至 `ratkin-aliyun:/opt/mesh-control-plane/web/`。
   - 校验 `systemctl is-active mesh-server.service` 与 `http://127.0.0.1:8090/api/health` 返回 `{"ok":true}`。
3. **部署控制面与 Agent（改 `control-plane/` 时）**：
   - 执行 `scripts/deploy-control-plane.ps1`（在 `ratkin-tencent` 编译 musl 静态二进制并分发四台节点）。
4. **Git 提交与推送**：
   - 提交信息使用简洁中文前缀风格（如 `[feat]`、`[fix]`、`[chore]`、`[docs]`）。
   - 不要提交 `web/tsconfig.tsbuildinfo` 等无关构建缓存改动。
   - 提交后直接 `git push origin main`。

## 5. UI 设计规范（`web/`）

- 保持 **紧凑运维（Compact Ops）** 风格：实色低噪点深色面板、`.ops-panel` / `.ops-panel-header` / `.ops-table`、等宽数字对齐（`tabular-nums`）。
- 禁止回归大面积径向光晕与重度毛玻璃（`backdrop-blur`）堆砌风格。
- 所有文案需兼顾 `i18n.ts`（中英文），配色兼顾 `aurora` 与 `obsidian` 双主题变量。
