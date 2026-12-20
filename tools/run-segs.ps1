$ErrorActionPreference = 'Continue'
Set-Location 'E:\<workspace>\projects\jarvis-splash'
foreach ($i in 0..5) {
    $a = $i * 250
    $b = ($i + 1) * 250
    $out = "build\final\seg$i"
    Write-Output "=== seg$i $a..$b ==="
    & node tools\export-final.mjs --out $out --w 1920 --h 1080 --fps 30 --sec 50 --from $a --to $b 2>&1 | Select-Object -Last 6
    Start-Sleep -Seconds 2
}
Write-Output "ALL SEGS DONE"
