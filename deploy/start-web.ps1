# AEMEATH 开屏 · 网页端一键启动（2026-11-21 部署）
#
# 顺序很重要：必须先确保 DSH 网页端活着、last-url.txt 里是新 token，
# 再去开开屏页。反过来会跳到上一次的旧 token，浏览器直接 401。
#
#   1) 验 last-url.txt（只看首跳状态码，跟随跳转会拿到假 401）
#   2) 不行就调 DSH 自己的启动器 -NoBrowser 把它拉起来并刷新入口
#   3) 确保开屏服务在 listen（端口从包里的 config.json 读，当前 8955）
#   4) 默认浏览器打开 http://127.0.0.1:<port>/?target=web

$ErrorActionPreference = 'Continue'

$bootPkg   = 'E:\<assets>\通用AI插件技能资产包\packages\jarvis-splash-generic'
$urlFile   = 'E:\<assets>\DSH\launcher\last-url.txt'
$dshStart  = 'E:\<assets>\DSH\launcher\start-dsh-web.ps1'
$nodeExe   = 'C:\Program Files\nodejs\node.exe'

# 端口以包里的 config.json 为准，不在这里写死第二份
$port = 8955
try {
    $cfg = Get-Content -LiteralPath (Join-Path $bootPkg 'config.json') -Raw | ConvertFrom-Json
    if ($cfg.server.port) { $port = [int]$cfg.server.port }
} catch { }

function Test-UrlOk([string] $u) {
    if (-not $u) { return $false }
    $code = (& curl.exe -s -o NUL -w '%{http_code}' --max-time 6 $u) 2>$null
    return (@('200', '302', '303') -contains "$code".Trim())
}

function Get-HostUrl {
    if (Test-Path $urlFile) { return (Get-Content -LiteralPath $urlFile -Raw).Trim() }
    return ''
}

Write-Host '[开屏] 检查 DSH 网页端...'
$u = Get-HostUrl
if (-not (Test-UrlOk $u)) {
    Write-Host '[开屏] 没跑或地址过期，先把它拉起来（这会花十几秒）...'
    # 独立进程跑，避免它内部的 exit 把本脚本一起带走
    Start-Process powershell -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $dshStart, '-NoBrowser') -Wait -WindowStyle Minimized
    $u = Get-HostUrl
    if (-not (Test-UrlOk $u)) {
        Write-Host '[开屏] 网页端还是没起来。先跑 DSH-急救 再来，或者直接双击「启动开屏.cmd」看开屏本身。'
        Read-Host '按回车关闭'
        exit 1
    }
}
Write-Host "[开屏] 宿主入口：$u"

$listen = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if (-not $listen) {
    Write-Host "[开屏] 拉起开屏服务（$port）..."
    Start-Process -FilePath $nodeExe -ArgumentList (Join-Path $bootPkg 'boot\serve.mjs') -WorkingDirectory $bootPkg -WindowStyle Hidden
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 250
        if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { break }
    }
}
if (-not (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) {
    Write-Host "[开屏] 开屏服务没起来，端口 $port 可能被占了。"
    Read-Host '按回车关闭'
    exit 1
}

$bootUrl = "http://127.0.0.1:$port/?target=web"
Write-Host "[开屏] $bootUrl"
Write-Host '[开屏] 演完会自动淡出并跳到上面的宿主入口。'
Start-Process $bootUrl
Start-Sleep -Seconds 2
exit 0
