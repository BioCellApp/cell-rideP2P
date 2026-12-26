$ProjectRoot = Resolve-Path "$PSScriptRoot\.."
$BinDir      = Join-Path $ProjectRoot "bin"
$ExePath     = Join-Path $BinDir "ConsoleApp.exe"

if (-not (Test-Path $ExePath)) {
    Write-Host "[ERROR] ConsoleApp.exe not found at $ExePath" -ForegroundColor Red
    exit 1
}

# --- Relay Server ---
$relayProc = $null
function Start-RelayServer {
    $srv = Start-Process -FilePath $ExePath `
        -ArgumentList "RelayServer/RelayServer.scxml" `
        -WorkingDirectory $BinDir `
        -PassThru -NoNewWindow:$false
    $deadline = (Get-Date).AddSeconds(10)
    while ((Get-Date) -lt $deadline) {
        if ((netstat -ano 2>$null) | Select-String ":8161.*LISTENING") { return $srv }
        Start-Sleep -Milliseconds 300
    }
    Write-Host "[WARN] RelayServer did not start within 10s" -ForegroundColor Yellow
    return $srv
}

function Stop-RelayServer($srv) {
    if ($srv -and -not $srv.HasExited) {
        Stop-Process -Id $srv.Id -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
    }
}

Write-Host "[Relay] Starting RelayServer..." -ForegroundColor Cyan
$relayProc = Start-RelayServer