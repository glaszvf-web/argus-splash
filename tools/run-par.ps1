$ErrorActionPreference = 'Continue'
Set-Location 'E:\<workspace>\projects\jarvis-splash'

function Count($d) {
    if (Test-Path $d) { return (Get-ChildItem -LiteralPath $d -Filter '*.jpg' -ErrorAction SilentlyContinue | Measure-Object).Count }
    return 0
}

function RunBatch($list) {
    $procs = @()
    $ports = @{}
    foreach ($s in $list) {
        $port = 9333 + $s
        $out = "build\final\seg$s"
        New-Item -ItemType Directory -Force $out | Out-Null
        $a = $s * 250
        $b = ($s + 1) * 250
        $p = Start-Process -FilePath 'node' -ArgumentList 'tools\export-final.mjs','--out',$out,'--w','1920','--h','1080','--fps','30','--sec','50','--from',$a,'--to',$b,'--port',$port -WorkingDirectory 'E:\<workspace>\projects\jarvis-splash' -RedirectStandardOutput "build\p$s.log" -RedirectStandardError "build\p$s.err" -PassThru -WindowStyle Hidden
        $procs += $p
        $ports[$s] = $port
        Write-Output "launch seg$s port $port pid $($p.Id)"
        Start-Sleep -Seconds 4
    }
    $deadline = (Get-Date).AddMinutes(50)
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Seconds 10
        $done = $true
        foreach ($s in $list) {
            if ((Count "build\final\seg$s") -lt 250) { $done = $false }
        }
        if ($done) { break }
    }
    foreach ($p in $procs) {
        if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
    }
    foreach ($s in $list) {
        Write-Output "seg$s final frames $(Count ('build\final\seg' + $s))"
    }
}

RunBatch @(0, 1, 2)
RunBatch @(3, 4, 5)
Write-Output "PARALLEL EXPORT DONE"
