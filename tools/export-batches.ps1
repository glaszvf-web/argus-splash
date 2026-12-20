# 分批导出 1080p60 全片（4200 帧）。
# 为什么要分批：页面连跑六百来帧，CDP 就会 unsettled（WebGL 上下文被榨干），
# 每批换一个干净浏览器才稳。每批从头 tick 到起点（不截图，很快），再截自己那一段。
$ErrorActionPreference = 'Continue'
cd 'E:\<workspace>\projects\jarvis-splash'

$dir = 'build\final\frames1080'
New-Item -ItemType Directory -Force -Path $dir | Out-Null

$batches = @(
  @(0,600), @(600,1200), @(1200,1800), @(1800,2400),
  @(2400,3000), @(3000,3600), @(3600,4200)
)

foreach ($b in $batches) {
  $from = $b[0]; $to = $b[1]
  $have = (Get-ChildItem $dir -Filter '*.jpg' -ErrorAction SilentlyContinue |
           Where-Object { [int]($_.BaseName.Substring(1)) -ge $from -and [int]($_.BaseName.Substring(1)) -lt $to }).Count
  if ($have -ge ($to - $from)) { Write-Output "skip $from..$to (done)"; continue }

  Write-Output "batch $from..$to  $(Get-Date -Format 'HH:mm:ss')"
  node tools\export-final.mjs --out $dir --w 1920 --h 1080 --fps 60 --sec 70 --from $from --to $to 2>&1 | Select-Object -Last 4

  # 清掉这一批的浏览器，别让下一批跟它抢
  Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match '9333' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2
}

$n = (Get-ChildItem $dir -Filter '*.jpg').Count
Write-Output "TOTAL $n / 4200  $(Get-Date -Format 'HH:mm:ss')"
