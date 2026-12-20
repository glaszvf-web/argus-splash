# ============================================================
#  AEMEATH Boot Launcher · 网页端
#  与桌面版同一套动画，只是最后交接目标改成 DSH 的网页入口。
#  流程：确保 DSH web 起来了 -> 起本服务 -> kiosk 打开 ?target=web
# ============================================================
$ErrorActionPreference = 'SilentlyContinue'

$HERE = Split-Path -Parent $MyInvocation.MyCommand.Path
$PORT = 8952
$URL  = "http://127.0.0.1:$PORT/?target=web"

# ---- 1. 先确保 DSH web 在跑 ----
# 2026-11-22 改：原来拿 last-url 里的 token 去 curl 判活。token 是宿主每次启动新生成的，
# 重启一次 last-url 里那张就是旧票 —— curl 必然 401，被判成"没起来"，启动器再起一个，
# 两个实例抢 3081，桌面端还会报"会话已被占用"。
# 现在只看端口在不在听：端口活 = 宿主活着，token 新旧都无所谓。
$p = 'E:\<assets>\DSH\launcher\last-url.txt'
function Test-WebUp {
    param([string]$U)
    if (-not $U) { return $false }
    $m = [regex]::Match($U, ':(\d+)/')
    if (-not $m.Success) { return $false }
    $pt = [int]$m.Groups[1].Value
    if ($pt -le 0) { return $false }
    return [bool](Get-NetTCPConnection -State Listen -LocalPort $pt -ErrorAction SilentlyContinue)
}

$webUp = $false
$u = ''
try { if (Test-Path -LiteralPath $p) { $u = (Get-Content -LiteralPath $p -Tail 1).Trim() } } catch { }
$webUp = Test-WebUp $u

if (-not $webUp) {
    $starter = 'E:\<assets>\DSH\launcher\start-dsh-web.ps1'
    if (Test-Path -LiteralPath $starter) {
        Start-Process -FilePath 'powershell.exe' -ArgumentList @(
            '-NoProfile','-ExecutionPolicy','Bypass','-File',$starter,'-NoBrowser'
        ) -WindowStyle Hidden
        for ($i = 0; $i -lt 40; $i++) {
            Start-Sleep -Milliseconds 800
            $u = ''
            try { if (Test-Path -LiteralPath $p) { $u = (Get-Content -LiteralPath $p -Tail 1).Trim() } } catch { }
            if (Test-WebUp $u) { $webUp = $true; break }
        }
    }
}

# ---- 2. 起本服务 ----
$up = $false
try { Invoke-WebRequest -Uri "http://127.0.0.1:$PORT/" -UseBasicParsing -TimeoutSec 1 | Out-Null; $up = $true } catch { }
if (-not $up) {
    $node = 'C:\Program Files\nodejs\node.exe'
    if (-not (Test-Path -LiteralPath $node)) { $node = 'node' }
    Start-Process -FilePath $node -ArgumentList 'serve.mjs' -WorkingDirectory $HERE -WindowStyle Hidden
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 300
        try { Invoke-WebRequest -Uri "http://127.0.0.1:$PORT/" -UseBasicParsing -TimeoutSec 1 | Out-Null; break } catch { }
    }
}

# ---- 3. kiosk 打开 ----
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path -LiteralPath $edge)) { $edge = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe' }
if (-not (Test-Path -LiteralPath $edge)) { Write-Host '  ✗ 没找到 Edge。' -ForegroundColor Red; exit 1 }

$profileDir = Join-Path $env:TEMP 'jarvis-kiosk-profile-web'
Start-Process -FilePath $edge -ArgumentList @(
    "--user-data-dir=$profileDir",
    '--kiosk',
    $URL,
    '--autoplay-policy=no-user-gesture-required',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=Translate,msEdgeTranslate'
)
Write-Host '  ✓ AEMEATH 网页端启动中 ...' -ForegroundColor Cyan
