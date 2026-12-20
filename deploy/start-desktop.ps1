# AEMEATH 开屏 · 桌面端一键启动（2026-11-21 部署）
#
# 走 target=desktop：页面演完调 /launch 拉起 DeepSeek Harness.exe，
# /status 探到窗口（MainWindowHandle 非零）→ /focus 提到前台 → 自己淡出并尝试关闭标签页。
#
# 已知边界（实测口径，别当 bug）：
#   · 浏览器多半拒绝关闭"非脚本自己打开"的标签页 → 演完可能停在黑场上，手动关一下就好
#   · 桌面 App 从双击冷启动要十几秒，交接提示会显示"正在启动，请稍候"
#   · ELECTRON_RUN_AS_NODE 必须剔除，否则 Electron 会以 node 模式秒退（见 AGENTS 8.17）

$ErrorActionPreference = 'Continue'

$bootPkg  = 'E:\<assets>\通用AI插件技能资产包\packages\jarvis-splash-generic'
$nodeExe  = 'C:\Program Files\nodejs\node.exe'

# 关键：这个变量会让 spawn 出来的 Electron 变成纯 node 进程，起完立刻退出
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $nodeExe
$psi.UseShellExecute = $false

$port = 8955
try {
    $cfg = Get-Content -LiteralPath (Join-Path $bootPkg 'config.json') -Raw | ConvertFrom-Json
    if ($cfg.server.port) { $port = [int]$cfg.server.port }
} catch { }

$running = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if (-not $running) {
    Write-Host "[开屏] 拉起开屏服务（$port）..."
    $env:ELECTRON_RUN_AS_NODE = $null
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

$bootUrl = "http://127.0.0.1:$port/?target=desktop"
Write-Host "[开屏] $bootUrl"
Write-Host '[开屏] 演完会自动拉起桌面端并切到前台。'
Start-Process $bootUrl
Start-Sleep -Seconds 2
exit 0
