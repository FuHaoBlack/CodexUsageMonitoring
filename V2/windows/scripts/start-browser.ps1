$ErrorActionPreference = 'Stop'
$entry = Join-Path $PSScriptRoot '..\src\standalone.mjs'
$sessionId = (Get-Process -Id $PID).SessionId
$desktop = Get-CimInstance Win32_Process -Filter "Name='ChatGPT.exe' AND SessionId=$sessionId" |
    Where-Object {
        $_.ExecutablePath -like '*\OpenAI.Codex_*\app\ChatGPT.exe' -and
        $_.CommandLine -and $_.CommandLine -notmatch '\s--type='
    } | Select-Object -First 1

if ($desktop) {
    Start-Process -FilePath 'node.exe' -WindowStyle Hidden -ArgumentList @(
        ('"{0}"' -f $entry), '--open', '--owner-pid', $desktop.ProcessId
    )
} else {
    & node.exe $entry --open
    exit $LASTEXITCODE
}
