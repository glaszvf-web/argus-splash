$ErrorActionPreference = 'Continue'
Set-Location 'E:\<workspace>\projects\jarvis-splash'
foreach ($i in @(0, 1, 3, 4, 5)) {
    $a = $i * 250
    $b = ($i + 1) * 250
    $out = "build\final\seg$i"
    if (Test-Path $out) { Remove-Item -LiteralPath $out -Recurse -Force -ErrorAction SilentlyContinue }
    New-Item -ItemType Directory -Force $out | Out-Null
    Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" |
        Where-Object { $_.CommandLine -match 'remote-debugging-port' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 3
    Write-Output "=== seg$i $a..$b ==="
    $p = Start-Process -FilePath 'node' -ArgumentList 'tools\export-final.mjs','--out',$out,'--w','1600','--h','900','--fps','30','--sec','50','--from',$a,'--to',$b,'--port','9333','--headed' -WorkingDirectory 'E:\<workspace>\projects\jarvis-splash' -RedirectStandardOutput "build\hd$i.log" -RedirectStandardError "build\hd$i.err" -PassThru -WindowStyle Hidden
    $deadline = (Get-Date).AddMinutes(10)
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Seconds 8
        $c = (Get-ChildItem -LiteralPath $out -Filter '*.jpg' -ErrorAction SilentlyContinue | Measure-Object).Count
        if ($c -ge 250) { break }
        if ($p.HasExited) { break }
    }
    $c = (Get-ChildItem -LiteralPath $out -Filter '*.jpg' -ErrorAction SilentlyContinue | Measure-Object).Count
    Write-Output "seg$i frames $c"
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
}
Write-Output "HEADED EXPORT DONE"
