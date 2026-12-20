# ============================================================
#  AEMEATH Boot Launcher
#  双击即播：起本地服务 -> 用 Edge 应用模式开窗 -> 播完交接给 DSH
#
#  为什么用 --app 而不是普通标签页：
#    应用模式没有地址栏和标签条，看起来就是一个独立窗口，
#    和「同一套系统正在启动」这个观感一致。
#  --autoplay-policy=no-user-gesture-required 是为了让 Miss. / I'm here
#    这些台词不需要用户先点一下才出声。
# ============================================================
$ErrorActionPreference = 'SilentlyContinue'

$HERE = Split-Path -Parent $MyInvocation.MyCommand.Path
$PORT = 8952
$URL  = "http://127.0.0.1:$PORT/"

# ---- 1. 服务在不在 ----
$up = $false
try {
    Invoke-WebRequest -Uri $URL -UseBasicParsing -TimeoutSec 1 | Out-Null
    $up = $true
} catch { }

if (-not $up) {
    $node = 'C:\Program Files\nodejs\node.exe'
    if (-not (Test-Path -LiteralPath $node)) { $node = 'node' }
    Start-Process -FilePath $node -ArgumentList 'serve.mjs' -WorkingDirectory $HERE -WindowStyle Hidden
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 300
        try {
            Invoke-WebRequest -Uri $URL -UseBasicParsing -TimeoutSec 1 | Out-Null
            $up = $true
            break
        } catch { }
    }
}

if (-not $up) {
    Write-Host '  ✗ 本地服务没起来，看看端口 8952 是不是被占了。' -ForegroundColor Red
    exit 1
}

# ---- 2. 打开应用窗口 ----
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path -LiteralPath $edge)) {
    $edge = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
}
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'

$exe = $null
if (Test-Path -LiteralPath $edge) { $exe = $edge }
elseif (Test-Path -LiteralPath $chrome) { $exe = $chrome }

if (-not $exe) {
    Write-Host '  ✗ 没找到 Edge 或 Chrome。' -ForegroundColor Red
    exit 1
}

# 独立配置目录：否则参数会被已经在跑的 Edge 实例吞掉，变成开标签页
$profileDir = Join-Path $env:TEMP 'jarvis-kiosk-profile'

$args = @(
    "--user-data-dir=$profileDir",
    '--kiosk',
    $URL,
    '--autoplay-policy=no-user-gesture-required',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=Translate,msEdgeTranslate'
)

Start-Process -FilePath $exe -ArgumentList $args
Write-Host '  ✓ AEMEATH 启动中 ...' -ForegroundColor Cyan