[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateRange(1, 2147483647)]
    [int] $ProcessId,

    [ValidateRange(1, 300)]
    [int] $Seconds = 5
)

$ErrorActionPreference = 'Stop'
$process = Get-Process -Id $ProcessId
try {
    $startCpu = $process.TotalProcessorTime
    $clock = [System.Diagnostics.Stopwatch]::StartNew()
    Start-Sleep -Seconds $Seconds
    $process.Refresh()
    if ($process.HasExited) {
        throw "Process $ProcessId exited during sampling."
    }
    $cpu = $process.TotalProcessorTime - $startCpu
    $clock.Stop()
    [pscustomobject]@{
        time = [DateTime]::UtcNow.ToString('o')
        processId = $ProcessId
        intervalSeconds = [Math]::Round($clock.Elapsed.TotalSeconds, 3)
        cpuCores = [Math]::Round($cpu.TotalSeconds / $clock.Elapsed.TotalSeconds, 4)
        workingSetBytes = $process.WorkingSet64
    } | ConvertTo-Json -Compress
} finally {
    $process.Dispose()
}
