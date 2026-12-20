$ErrorActionPreference = 'Continue'
Set-Location 'E:\<workspace>\projects\jarvis-splash'

function KillStale {
    Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" |
        Where-Object { $_.CommandLine -match 'remote-debugging-port' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 3
}

foreach ($i in 1..5) {
    $a = $i * 250
    $b = ($i + 1) * 250
    $out = "build\final\seg$i"
    New-Item -ItemType Directory -Force $out | Out-Null
    KillStale
    Write-Output "=== seg$i $a..$b start ==="
    $p = Start-Process -FilePath 'node' -ArgumentList 'tools\export-final.mjs','--out',$out,'--w','1920','--h','1080','--fps','30','--sec','50','--from',$a,'--to',$b -WorkingDirectory 'E:\<workspace>\projects\jarvis-splash' -RedirectStandardOutput "build\seg$i.log" -RedirectStandardError "build\seg$i.err" -PassThru -WindowStyle Hidden
    $deadline = (Get-Date).AddMinutes(9)
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Seconds 6
        $c = (Get-ChildItem -LiteralPath $out -Filter '*.jpg' -ErrorAction SilentlyContinue | Measure-Object).Count
        if ($c -ge 250) { Write-Output "seg$i frames $c done"; break }
        if ($p.HasExited) { Write-Output "seg$i exited at $c frames"; break }
    }
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
}
Write-Output "ALL SEGS DONE"
