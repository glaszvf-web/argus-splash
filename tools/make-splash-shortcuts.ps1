$ErrorActionPreference = 'Stop'
$root = 'C:\Users\<user>\Desktop\爱弥斯的纸飞机\贾维斯开屏'
$deploy = 'E:\<workspace>\projects\jarvis-splash\deploy'
$icon = 'E:\<assets>\DSH\launcher\deepseek-whale-blue.ico'
New-Item -ItemType Directory -Path $root -Force | Out-Null

$ws = New-Object -ComObject WScript.Shell
$pairs = @(
  @{ name = '贾维斯开屏（网页端）.lnk'; cmd = Join-Path $deploy '开屏-网页端.cmd'; desc = 'AEMEATH 开屏 → 淡出跳进 DSH 网页端' },
  @{ name = '贾维斯开屏（桌面端）.lnk'; cmd = Join-Path $deploy '开屏-桌面端.cmd'; desc = 'AEMEATH 开屏 → 拉起 DeepSeek Harness 桌面端并切前台' }
)
foreach ($p in $pairs) {
  $lnkPath = Join-Path $root $p.name
  $sc = $ws.CreateShortcut($lnkPath)
  $sc.TargetPath = "$env:SystemRoot\System32\cmd.exe"
  $sc.Arguments = '/c ""' + $p.cmd + '""'
  $sc.WorkingDirectory = $deploy
  $sc.IconLocation = $icon
  $sc.Description = $p.desc
  $sc.WindowStyle = 7
  $sc.Save()
  Write-Output ("made: " + $p.name)
}

# 文件夹图标（§8.14 硬规矩）
$ini = @"
[.ShellClassInfo]
IconResource=$icon,0
InfoTip=AEMEATH 开屏动画 · 网页端与桌面端入口
"@
Set-Content -LiteralPath (Join-Path $root 'desktop.ini') -Value $ini -Encoding Unicode
(Get-Item -LiteralPath (Join-Path $root 'desktop.ini') -Force).Attributes = 'Hidden, System'
(Get-Item -LiteralPath $root).Attributes = 'ReadOnly, Directory'
Write-Output 'desktop.ini ok'

Write-Output '=== 核验 ==='
Get-ChildItem -LiteralPath $root -Force | Select-Object Name,Length | Format-Table -AutoSize | Out-String
foreach ($p in $pairs) {
  $lnkPath = Join-Path $root $p.name
  $sc = $ws.CreateShortcut($lnkPath)
  $okT = Test-Path -LiteralPath $sc.TargetPath
  $okC = Test-Path -LiteralPath $p.cmd
  $okI = Test-Path -LiteralPath ($sc.IconLocation -replace ',\d+$','')
  Write-Output ($p.name + '  target=' + $okT + '  script=' + $okC + '  icon=' + $okI)
}
