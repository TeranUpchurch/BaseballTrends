# Read-only evidence for the publisher. A wake event alone cannot prove its cause.
[CmdletBinding()]
param([switch]$Live, [string]$Data)
$ErrorActionPreference = 'Stop'
if ((Get-TimeZone).Id -ne 'Pacific Standard Time') { throw 'Expected the Pacific publisher.' }
$task = Get-ScheduledTask -TaskName 'Baseball Trends - morning wake' -TaskPath '\'
$info = $task | Get-ScheduledTaskInfo
$start = [datetime]::Today.AddHours(6).AddMinutes(50)
$dispatch = $start.AddMinutes(10)
$ran = $info.LastRunTime -ge $start -and $info.LastRunTime -lt $dispatch
$when = if ($info.LastTaskResult -eq 267011) { 'Never run' } else { $info.LastRunTime.ToString('s') }
$wake = 'No resume event recorded in window'
try {
    $events = Get-WinEvent -FilterHashtable @{
        LogName='System'; ProviderName='Microsoft-Windows-Power-Troubleshooter'
        Id=1; StartTime=$start.AddMinutes(-2); EndTime=$dispatch
    } -MaxEvents 1
    $wake = $events.TimeCreated.ToString('s')
} catch {
    if ($_.FullyQualifiedErrorId -notlike 'NoMatchingEventsFound*') { $wake = 'Event history unavailable' }
}
[pscustomobject]@{
    TaskState=$task.State
    WakeEnabled=$task.Settings.WakeToRun -and $task.Settings.Enabled
    NextRunPacific=$info.NextRunTime.ToString('s')
    LastRunPacific=$when
    LastResult=$info.LastTaskResult
    StartedInWindowToday=$ran
    ResumeEvidencePacific=$wake
} | Format-List
$arguments = @('-B', (Join-Path $PSScriptRoot 'verify_daily.py'), '--coverage', '--wake')
if ((Get-Date) -lt $dispatch) { $arguments += "--before-dispatch" }
if ($Data) { $arguments += @('--data', $Data) }
if ($Live) { $arguments += '--live' }
& python @arguments
if ($LASTEXITCODE) { throw 'Daily archive verification failed.' }
