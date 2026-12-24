param(
    [string[]]$Nodes = @("ratkin-aliyun", "ratkin-aliyun2", "ratkin-tencent", "ratkin-huawei"),
    [string]$BuildHost = "ratkin-aliyun",
    [switch]$SkipPing
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$BuildDir = Join-Path $RepoRoot "build"
$BinPath = Join-Path $BuildDir "mesh-lan"

if (-not (Test-Path $BuildDir)) {
    New-Item -ItemType Directory -Path $BuildDir | Out-Null
}

Write-Host "==> [1/4] 编译 linux/amd64 静态二进制..." -ForegroundColor Cyan
$LocalGo = Get-Command go -ErrorAction SilentlyContinue
if ($LocalGo) {
    Push-Location $RepoRoot
    try {
        go test -v ./...
        if ($LASTEXITCODE -ne 0) { throw "本地单元测试失败" }
        $env:GOOS = "linux"
        $env:GOARCH = "amd64"
        $env:CGO_ENABLED = "0"
        go build -ldflags="-s -w" -o $BinPath .
        if ($LASTEXITCODE -ne 0) { throw "本地交叉编译失败" }
    } finally {
        Remove-Item Env:GOOS, Env:GOARCH, Env:CGO_ENABLED -ErrorAction SilentlyContinue
        Pop-Location
    }
} else {
    Write-Host "本机未检测到 Go，使用远端构建机 $BuildHost 进行编译..." -ForegroundColor Yellow
    $RemoteDir = "/tmp/mesh-lan-build"
    ssh -o BatchMode=yes $BuildHost "rm -rf $RemoteDir && mkdir -p $RemoteDir"
    if ($LASTEXITCODE -ne 0) { throw "无法连接构建机 $BuildHost" }

    $SrcFiles = @(Join-Path $RepoRoot "go.mod") + (Get-ChildItem -Path $RepoRoot -Filter "*.go" | ForEach-Object { $_.FullName })
    scp -o BatchMode=yes @SrcFiles "${BuildHost}:${RemoteDir}/"
    if ($LASTEXITCODE -ne 0) { throw "上传源码到 $BuildHost 失败" }

    ssh -o BatchMode=yes $BuildHost "export PATH=/usr/local/go/bin:`$PATH GOTOOLCHAIN=local; cd $RemoteDir && go test -v ./... && GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -ldflags='-s -w' -o mesh-lan ."
    if ($LASTEXITCODE -ne 0) { throw "远端测试或编译失败" }

    scp -o BatchMode=yes "${BuildHost}:${RemoteDir}/mesh-lan" $BinPath
    if ($LASTEXITCODE -ne 0) { throw "从 $BuildHost 拉取二进制失败" }

    ssh -o BatchMode=yes $BuildHost "rm -rf $RemoteDir" | Out-Null
}

Write-Host "==> [2/4] 二进制已就绪: $BinPath" -ForegroundColor Green

Write-Host "==> [3/4] 分发并原子重启四台节点..." -ForegroundColor Cyan
$TotalNodes = $Nodes.Count
for ($i = 0; $i -lt $TotalNodes; $i++) {
    $Node = $Nodes[$i]
    $Pct = [int](($i / $TotalNodes) * 100)
    Write-Progress -Activity "部署 mesh-lan 到四台节点" -Status "正在部署 $Node ($($i + 1)/$TotalNodes)" -PercentComplete $Pct
    Write-Host "  -> 部署 $Node ..." -ForegroundColor White
    scp -o BatchMode=yes $BinPath "${Node}:/usr/local/bin/mesh-lan.new"
    if ($LASTEXITCODE -ne 0) { throw "上传二进制到 $Node 失败" }

    $Status = ssh -o BatchMode=yes $Node "chmod +x /usr/local/bin/mesh-lan.new && mv -f /usr/local/bin/mesh-lan.new /usr/local/bin/mesh-lan && systemctl restart mesh-lan.service && sleep 1 && systemctl is-active mesh-lan.service"
    if ($LASTEXITCODE -ne 0 -or ($Status | Out-String).Trim() -ne "active") {
        throw "$Node 重启 mesh-lan.service 失败，状态: $Status"
    }
    Write-Host "     $Node : active" -ForegroundColor Green
}
Write-Progress -Activity "部署 mesh-lan 到四台节点" -Completed

if (-not $SkipPing) {
    Write-Host "==> [4/4] 从主节点 ratkin-aliyun 验证四机内网互通..." -ForegroundColor Cyan
    $PingIPs = @("10.99.0.1", "10.99.0.2", "10.99.0.3", "10.99.0.4")
    for ($j = 0; $j -lt $PingIPs.Count; $j++) {
        $ip = $PingIPs[$j]
        Write-Progress -Activity "验证四机内网互通" -Status "正在 ping $ip ($($j + 1)/$($PingIPs.Count))" -PercentComplete ([int](($j / $PingIPs.Count) * 100))
        ssh -o BatchMode=yes ratkin-aliyun "echo -n 'ping ${ip}: '; ping -c 3 -W 2 -q $ip | tail -n 2 | tr '\n' ' '; echo"
        if ($LASTEXITCODE -ne 0) { throw "ping $ip 失败" }
    }
    Write-Progress -Activity "验证四机内网互通" -Completed
}

Write-Host "==> 全部部署与校验完成！" -ForegroundColor Green
