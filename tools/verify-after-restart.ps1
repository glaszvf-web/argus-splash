param(
    [int] $DelaySeconds = 45,
    [int] $Port = 55755
)
# 重启看门狗（2026-11-21）：先等一会儿让回答送出去，再重启 web 宿主加载新插件。
# 重启后自检首页注入；一旦宿主起不来，立刻摘掉插件再重启一次 —— 绝不把人关在门外。

$ErrorActionPreference = 'Continue'
$launcher = 'E:\<assets>\DSH\launcher'
$restart  = Join-Path $launcher 'restart-dsh-web.ps1'
$urlFile  = Join-Path $launcher 'last-url.txt'
$log      = 'E:\<workspace>\projects\jarvis-splash\plugin\.verify-result.txt'
$out      = @()

Start-Sleep -Seconds $DelaySeconds
$out += '=== verify-after-restart ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' ==='

function Get-HostUrl {
    if (Test-Path $urlFile) { return (Get-Content -LiteralPath $urlFile -Raw).Trim() }
    return ''
}
function Test-Usable([string] $u) {
    if (-not $u) { return $false }
    $code = (& curl.exe -s -o NUL -w '%{http_code}' --max-time 8 $u) 2>$null
    return (@('200', '302', '303') -contains "$code".Trim())
}

$before = Get-HostUrl
$out += 'before=' + $before

& powershell -NoProfile -ExecutionPolicy Bypass -File $restart -Port $Port | Out-Null
Start-Sleep -Seconds 8

$after = Get-HostUrl
$out += 'after=' + $after
$ok = Test-Usable $after
$out += 'usable=' + $ok

if (-not $ok) {
    $out += 'RESTART-FAILED -> 摘掉插件再重启'
    node 'E:\<workspace>\projects\jarvis-splash\tools\uninstall-profile-web.mjs' 2>&1 | ForEach-Object { $out += ('  uninstall: ' + $_) }
    & powershell -NoProfile -ExecutionPolicy Bypass -File $restart -Port $Port | Out-Null
    Start-Sleep -Seconds 8
    $after = Get-HostUrl
    $out += 'after-rollback=' + $after
    $out += 'rollback-usable=' + (Test-Usable $after)
    $out += 'ROLLBACK-DONE'
} else {
    $tmp = 'E:\<workspace>\projects\jarvis-splash\plugin\.verify-index.html'
    & curl.exe -s --max-time 25 -o $tmp $after
    $len = 0
    if (Test-Path $tmp) { $len = (Get-Item $tmp).Length }
    $out += 'index_bytes=' + $len
    $c = ''
    if (Test-Path $tmp -ErrorAction SilentlyContinue) { $c = Get-Content -LiteralPath $tmp -Raw -ErrorAction SilentlyContinue }
    if (-not $c) { $c = '' }
    $out += 'has_djs_stage=' + ($c -match 'djs-stage')
    $out += 'has_jarvis_splash=' + ($c -match 'jarvis-splash')
    $out += 'has_djs_critical=' + ($c -match 'djs-critical')
    $out += 'has_early_boot=' + ($c -match 'djs-boot')
    Remove-Item $tmp -ErrorAction SilentlyContinue
    $s = (& curl.exe -s -o NUL -w '%{http_code}' --max-time 10 ('http://127.0.0.1:' + $Port + '/jarvis-splash/index.html')) 2>$null
    $out += 'static_index=' + $s
}

$out += '=== end ==='
$out | Set-Content -LiteralPath $log -Encoding UTF8
