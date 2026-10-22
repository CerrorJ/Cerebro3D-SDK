$ErrorActionPreference = 'Stop'
$snapshotClock = [Diagnostics.Stopwatch]::StartNew()
function Write-SnapshotDiagnostic([string] $stage, [int] $rows = -1) {
    $ownProcess = [Diagnostics.Process]::GetCurrentProcess()
    try {
        $diagnostic = @{ stage = $stage; elapsedMs = $snapshotClock.ElapsedMilliseconds;
            cpuMs = $ownProcess.TotalProcessorTime.TotalMilliseconds; processId = $PID }
        if ($rows -ge 0) { $diagnostic.rows = $rows }
        [Console]::Error.WriteLine(($diagnostic | ConvertTo-Json -Compress))
    } finally { $ownProcess.Dispose() }
}
Write-SnapshotDiagnostic 'PS-body-start'

# Only Toolhelp32 is used. Do not replace this with CIM/WMI: its cold-start
# latency is unbounded on some hosted Windows workers.
$snapshotSource = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'windows-process-snapshot.cs'))
Add-Type -TypeDefinition $snapshotSource | Out-Null
Write-SnapshotDiagnostic 'Add-Type-complete'

$snapshotRows = [CerebroProcessSnapshot]::Capture()
Write-SnapshotDiagnostic 'native-capture-complete' $snapshotRows.Length
$snapshotRows | ForEach-Object { [Console]::WriteLine($_) }
