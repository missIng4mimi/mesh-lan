param(
    [string]$BuildHost = "ratkin-tencent",
    [string]$ServerHost = "ratkin-aliyun",
    [int]$ServerPort = 8090
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$BuildDir = Join-Path $RepoRoot "build"
$KeysDir = Join-Path $RepoRoot "deploy\control-plane"
$KeysFile = Join-Path $KeysDir "keys.json"
$BinPath = Join-Path $BuildDir "mesh-control-plane"

function Write-RemoteText {
    param([string]$HostAlias, [string]$RemotePath, [string]$Content)
    $b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Content))
    ssh -o BatchMode=yes $HostAlias "mkdir -p `$(dirname '$RemotePath') && echo '$b64' | base64 -d > '$RemotePath'"
    if ($LASTEXITCODE -ne 0) { throw "写入远端文件 $HostAlias`:$RemotePath 失败" }
}

if (-not (Test-Path $BuildDir)) { New-Item -ItemType Directory -Path $BuildDir | Out-Null }
if (-not (Test-Path $KeysDir)) { New-Item -ItemType Directory -Path $KeysDir | Out-Null }

# 1. 加载或生成访问密钥（纳入 Git 管理）
Write-Progress -Activity "部署 mesh-control-plane" -Status "[1/5] 准备访问密钥" -PercentComplete 5
if (-not (Test-Path $KeysFile)) {
    $keysObj = [ordered]@{
        access_key  = "mlk_" + [Guid]::NewGuid().ToString("N")
        auth_secret = [Guid]::NewGuid().ToString("N") + [Guid]::NewGuid().ToString("N")
        agent_token = "mla_" + [Guid]::NewGuid().ToString("N")
    }
    $keysObj | ConvertTo-Json -Depth 4 | Set-Content -Path $KeysFile -Encoding UTF8
    Write-Host "==> [1/5] 已生成新密钥文件: $KeysFile" -ForegroundColor Yellow
} else {
    Write-Host "==> [1/5] 使用已有密钥文件: $KeysFile" -ForegroundColor Cyan
}
$Keys = Get-Content -Path $KeysFile -Raw | ConvertFrom-Json

# 2. 构建前端 web/dist
Write-Progress -Activity "部署 mesh-control-plane" -Status "[2/5] 构建前端 Web UI" -PercentComplete 15
Write-Host "==> [2/5] 构建前端 (web/dist)..." -ForegroundColor Cyan
Push-Location (Join-Path $RepoRoot "web")
try {
    if (-not (Test-Path "node_modules")) {
        npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install 失败" }
    }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build 失败" }
} finally {
    Pop-Location
}

# 3. 在 ratkin-tencent 上编译 Rust control-plane
Write-Progress -Activity "部署 mesh-control-plane" -Status "[3/5] 远端编译 Rust 控制面" -PercentComplete 35
Write-Host "==> [3/5] 在 $BuildHost 上运行 cargo test & cargo build --release..." -ForegroundColor Cyan
$RemoteBuild = "/tmp/mesh-control-build"
ssh -o BatchMode=yes $BuildHost "rm -rf $RemoteBuild && mkdir -p $RemoteBuild/src"
if ($LASTEXITCODE -ne 0) { throw "连接构建机 $BuildHost 失败" }

scp -o BatchMode=yes (Join-Path $RepoRoot "control-plane\Cargo.toml") "${BuildHost}:${RemoteBuild}/"
scp -o BatchMode=yes -r (Join-Path $RepoRoot "control-plane\src\*") "${BuildHost}:${RemoteBuild}/src/"
if ($LASTEXITCODE -ne 0) { throw "上传源码到 $BuildHost 失败" }

ssh -o BatchMode=yes $BuildHost "export PATH=`$HOME/.cargo/bin:`$PATH RUSTUP_DIST_SERVER=https://rsproxy.cn RUSTUP_UPDATE_ROOT=https://rsproxy.cn/rustup && (which musl-gcc >/dev/null 2>&1 || (apt-get update && apt-get install -y musl-tools)) && rustup target add x86_64-unknown-linux-musl && cd $RemoteBuild && cargo test && CC_x86_64_unknown_linux_musl=musl-gcc cargo build --release --target x86_64-unknown-linux-musl"
if ($LASTEXITCODE -ne 0) { throw "Rust 测试或编译失败" }

scp -o BatchMode=yes "${BuildHost}:${RemoteBuild}/target/x86_64-unknown-linux-musl/release/mesh-control-plane" $BinPath
if ($LASTEXITCODE -ne 0) { throw "拉取二进制失败" }

# 4. 部署四台节点 Agent
$NodeDefs = @(
    @{
        name = "ratkin-aliyun"; role = "master"; vip = "10.99.0.1"; mesh_status = "http://127.0.0.1:51821/status"
        services = @(
            @{
                name = "personal-hub"; unit = "personal-hub.service"; namespace = "business"; kind = "backend"
                labels = @{ app = "personal-hub"; tier = "business"; stack = "merged" }
                probe = @{ kind = "tcp"; target = "127.0.0.1:8765"; interval_sec = 15; timeout_ms = 2000 }
                restart_policy = "Always"
            },
            @{
                name = "gemini-qq-bot"; unit = "gemini-qq-bot.service"; namespace = "bot"; kind = "backend"
                labels = @{ app = "gemini-qq-bot"; tier = "bot"; proxy = "aliyun2" }
                restart_policy = "Always"
            },
            @{
                name = "postgresql"; unit = "postgresql@14-main.service"; namespace = "database"; kind = "db"
                labels = @{ app = "postgresql"; tier = "data" }
                probe = @{ kind = "tcp"; target = "127.0.0.1:5432"; interval_sec = 15; timeout_ms = 2000 }
                restart_policy = "Always"
            },
            @{
                name = "hsk-admin"; unit = "hsk-admin.service"; namespace = "web"; kind = "backend"
                labels = @{ app = "hsk-admin"; tier = "web" }
                probe = @{ kind = "tcp"; target = "127.0.0.1:8001"; interval_sec = 15; timeout_ms = 2000 }
                restart_policy = "Always"
            },
            @{
                name = "nginx"; unit = "nginx.service"; namespace = "web"; kind = "gateway"
                labels = @{ app = "nginx"; tier = "ingress" }
                probe = @{ kind = "tcp"; target = "127.0.0.1:443"; interval_sec = 15; timeout_ms = 2000 }
                restart_policy = "Always"
            },
            @{
                name = "mesh-lan"; unit = "mesh-lan.service"; namespace = "kube-system"; kind = "network"
                labels = @{ app = "mesh-lan"; role = "hub" }
                restart_policy = "Always"
            }
        )
    },
    @{
        name = "ratkin-aliyun2"; role = "proxy"; vip = "10.99.0.2"; mesh_status = $null
        services = @(
            @{
                name = "mihomo"; unit = "mihomo.service"; namespace = "network"; kind = "proxy"
                labels = @{ app = "mihomo"; tier = "gateway" }
                probe = @{ kind = "tcp"; target = "127.0.0.1:7890"; interval_sec = 15; timeout_ms = 2000 }
                restart_policy = "Always"
            },
            @{
                name = "mesh-lan"; unit = "mesh-lan.service"; namespace = "kube-system"; kind = "network"
                labels = @{ app = "mesh-lan"; role = "peer" }
                restart_policy = "Always"
            }
        )
    },
    @{
        name = "ratkin-tencent"; role = "compute"; vip = "10.99.0.3"; mesh_status = $null
        services = @(
            @{
                name = "mesh-lan"; unit = "mesh-lan.service"; namespace = "kube-system"; kind = "network"
                labels = @{ app = "mesh-lan"; role = "peer" }
                restart_policy = "Always"
            }
        )
    },
    @{
        name = "ratkin-huawei"; role = "edge"; vip = "10.99.0.4"; mesh_status = $null
        services = @(
            @{
                name = "nginx"; unit = "nginx.service"; namespace = "web"; kind = "gateway"
                labels = @{ app = "nginx"; tier = "ingress"; role = "redirect" }
                probe = @{ kind = "tcp"; target = "127.0.0.1:80"; interval_sec = 15; timeout_ms = 2000 }
                restart_policy = "Always"
            },
            @{
                name = "mesh-lan"; unit = "mesh-lan.service"; namespace = "kube-system"; kind = "network"
                labels = @{ app = "mesh-lan"; role = "peer" }
                restart_policy = "Always"
            }
        )
    }
)

Write-Host "==> [4/5] 分发 Agent 到四台节点..." -ForegroundColor Cyan
for ($i = 0; $i -lt $NodeDefs.Count; $i++) {
    $nd = $NodeDefs[$i]
    $pct = 50 + [int](($i / $NodeDefs.Count) * 30)
    Write-Progress -Activity "部署 mesh-control-plane" -Status "[4/5] 部署 Agent 到 $($nd.name) ($($i + 1)/$($NodeDefs.Count))" -PercentComplete $pct
    Write-Host "  -> 部署 Agent: $($nd.name) ($($nd.vip):9100)..." -ForegroundColor White

    scp -o BatchMode=yes $BinPath "$($nd.name):/usr/local/bin/mesh-control-plane.new"
    if ($LASTEXITCODE -ne 0) { throw "上传二进制到 $($nd.name) 失败" }

    $agentCfg = [ordered]@{
        node_name   = $nd.name
        role        = $nd.role
        vip         = $nd.vip
        bind_addr   = "$($nd.vip):9100"
        agent_token = $Keys.agent_token
        services    = $nd.services
    }
    if ($nd.mesh_status) { $agentCfg["mesh_status_url"] = $nd.mesh_status }
    Write-RemoteText -HostAlias $nd.name -RemotePath "/etc/mesh-control-plane/agent.json" -Content ($agentCfg | ConvertTo-Json -Depth 6)

    $unitText = @"
[Unit]
Description=mesh-control-plane Node Agent
After=network-online.target mesh-lan.service
Wants=network-online.target

[Service]
Type=simple
ExecStart=/usr/local/bin/mesh-control-plane agent --config /etc/mesh-control-plane/agent.json
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
"@
    Write-RemoteText -HostAlias $nd.name -RemotePath "/etc/systemd/system/mesh-agent.service" -Content $unitText

    $st = ssh -o BatchMode=yes $nd.name "chmod 600 /etc/mesh-control-plane/agent.json && chmod +x /usr/local/bin/mesh-control-plane.new && mv -f /usr/local/bin/mesh-control-plane.new /usr/local/bin/mesh-control-plane && systemctl daemon-reload && systemctl enable --now mesh-agent.service && systemctl restart mesh-agent.service && sleep 1 && systemctl is-active mesh-agent.service"
    if ($LASTEXITCODE -ne 0 -or ($st | Out-String).Trim() -ne "active") {
        throw "$($nd.name) 启动 mesh-agent.service 失败: $st"
    }
    Write-Host "     $($nd.name) mesh-agent: active" -ForegroundColor Green
}

# 5. 部署 Server + Web UI 到阿里云一号
Write-Progress -Activity "部署 mesh-control-plane" -Status "[5/5] 部署控制面 Server 与 Web UI 到 $ServerHost" -PercentComplete 85
Write-Host "==> [5/5] 部署控制面 Server 与 Web UI 到 $ServerHost`:$ServerPort..." -ForegroundColor Cyan

ssh -o BatchMode=yes $ServerHost "rm -rf /opt/mesh-control-plane/web && mkdir -p /opt/mesh-control-plane/web"
scp -o BatchMode=yes -r (Join-Path $RepoRoot "web\dist\*") "${ServerHost}:/opt/mesh-control-plane/web/"
if ($LASTEXITCODE -ne 0) { throw "上传 Web UI 到 $ServerHost 失败" }

$serverNodes = @()
foreach ($nd in $NodeDefs) {
    $serverNodes += [ordered]@{
        name        = $nd.name
        role        = $nd.role
        vip         = $nd.vip
        agent_url   = "http://$($nd.vip):9100"
        agent_token = $Keys.agent_token
    }
}
$serverCfg = [ordered]@{
    bind_addr   = "0.0.0.0:$ServerPort"
    web_dir     = "/opt/mesh-control-plane/web"
    access_key  = $Keys.access_key
    auth_secret = $Keys.auth_secret
    nodes       = $serverNodes
}
Write-RemoteText -HostAlias $ServerHost -RemotePath "/etc/mesh-control-plane/server.json" -Content ($serverCfg | ConvertTo-Json -Depth 6)

$serverUnit = @"
[Unit]
Description=mesh-control-plane Cluster Server & Web UI
After=network-online.target mesh-agent.service
Wants=network-online.target

[Service]
Type=simple
ExecStart=/usr/local/bin/mesh-control-plane server --config /etc/mesh-control-plane/server.json
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
"@
Write-RemoteText -HostAlias $ServerHost -RemotePath "/etc/systemd/system/mesh-server.service" -Content $serverUnit

$srvStatus = ssh -o BatchMode=yes $ServerHost "chmod 600 /etc/mesh-control-plane/server.json && ufw allow ${ServerPort}/tcp >/dev/null 2>&1 || true && systemctl daemon-reload && systemctl enable --now mesh-server.service && systemctl restart mesh-server.service && sleep 1 && systemctl is-active mesh-server.service"
if ($LASTEXITCODE -ne 0 -or ($srvStatus | Out-String).Trim() -ne "active") {
    throw "$ServerHost 启动 mesh-server.service 失败: $srvStatus"
}

Write-Progress -Activity "部署 mesh-control-plane" -Status "校验集群聚合接口" -PercentComplete 95
$verifyPy = @"
import urllib.request, json
h = urllib.request.urlopen('http://127.0.0.1:${ServerPort}/api/health').read().decode()
print(h)
req = urllib.request.Request('http://127.0.0.1:${ServerPort}/api/login', data=json.dumps({'key': '$($Keys.access_key)'}).encode(), headers={'Content-Type': 'application/json'})
token = json.loads(urllib.request.urlopen(req).read())['token']
req2 = urllib.request.Request('http://127.0.0.1:${ServerPort}/api/cluster/overview', headers={'Authorization': 'Bearer ' + token})
d = json.loads(urllib.request.urlopen(req2).read())
print('nodes_online:', sum(1 for n in d['nodes'] if n['online']), '/', len(d['nodes']), 'pods:', len(d['pods']))
"@
$verifyB64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($verifyPy))
ssh -o BatchMode=yes $ServerHost "echo '$verifyB64' | base64 -d | python3"
if ($LASTEXITCODE -ne 0) { throw "控制面接口校验失败" }

Write-Progress -Activity "部署 mesh-control-plane" -Completed
Write-Host "==> 全部部署与实测校验完成！统一域名入口: https://mesh.packhub.bond (备用直连: http://101.132.123.15:$ServerPort)" -ForegroundColor Green
