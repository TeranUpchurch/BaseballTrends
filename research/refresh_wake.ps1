# Preview is read-only. This helper never starts a refresh or accesses credentials.
[CmdletBinding(SupportsShouldProcess)]
param(
    [ValidateSet('Preview', 'Install', 'Hold', 'Test')]
    [string]$Mode = 'Preview'
)
$ErrorActionPreference = 'Stop'
$name = 'Baseball Trends - morning wake'
$duration = 35

function Get-WindowSeconds([datetime]$Now) {
    $start = $Now.Date.AddHours(6).AddMinutes(50)
    if ($Now -lt $start) { return 0 }
    return [math]::Max(0.0, [math]::Floor(($start.AddMinutes($duration) - $Now).TotalSeconds))
}

# Local evidence only. A forced stop can skip finally. Each entry is flushed
# separately and a diagnostic failure must never prevent the power request.
function Write-WakeCheckpoint([string]$Event) {
    if (-not $checkpointPath) { return }
    try {
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($checkpointPath)) | Out-Null
        [IO.File]::AppendAllText($checkpointPath, ([datetimeoffset]::Now.ToString('o') + " $Event" + [Environment]::NewLine))
    } catch {
        Write-Warning 'Wake checkpoint unavailable.'
    }
}

function Request-RefreshWindow([int]$Seconds) {
    if (-not ('BaseballTrends.Power' -as [type])) {
        Add-Type -Namespace BaseballTrends -Name Power -MemberDefinition @"
[System.Runtime.InteropServices.DllImport("kernel32.dll")]
public static extern uint SetThreadExecutionState(uint flags);
"@
    }
    # ES_CONTINUOUS | ES_SYSTEM_REQUIRED. Do not request the display or unlock the session.
    $prior = [BaseballTrends.Power]::SetThreadExecutionState(2147483649)
    if ($prior -eq 0) { throw 'Windows could not hold the refresh window.' }
    try {
        Write-WakeCheckpoint 'held'
        $end = (Get-Date).AddSeconds($Seconds)
        $dispatch = (Get-Date).Date.AddHours(7)
        if ($Mode -eq 'Hold' -and (Get-Date) -lt $dispatch -and $dispatch -lt $end) {
            Start-Sleep -Milliseconds ([math]::Max(0, [math]::Ceiling(($dispatch - (Get-Date)).TotalMilliseconds)))
            Write-WakeCheckpoint 'dispatch-window'
        }
        Start-Sleep -Milliseconds ([math]::Max(0, [math]::Ceiling(($end - (Get-Date)).TotalMilliseconds)))
    } finally {
        if (-not [BaseballTrends.Power]::SetThreadExecutionState($prior)) {
            throw 'Cannot restore the previous thread power request.'
        }
    }
}

if ($Mode -eq 'Hold') {
    # Do not keep the PC awake if a missed trigger runs much later.
    $remaining = Get-WindowSeconds (Get-Date)
    $checkpointPath = Join-Path $PSScriptRoot ("..\data\wake\" + (Get-Date -Format 'yyyy-MM-dd') + '.log')
    Write-WakeCheckpoint 'started'
    if ($remaining -gt 0) {
        try {
            Request-RefreshWindow $remaining
            Write-WakeCheckpoint 'released'
        } catch {
            Write-WakeCheckpoint 'failed'
            throw
        }
    } else {
        Write-WakeCheckpoint 'outside-window'
    }
    return
}

if ((Get-TimeZone).Id -ne 'Pacific Standard Time') {
    throw 'Expected Pacific local time. Review the publisher schedule before installing.'
}
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
$trigger = New-ScheduledTaskTrigger -Daily -At ([datetime]::Today.AddHours(6).AddMinutes(50))
# A floating local start follows Pacific daylight saving changes.
$trigger.StartBoundary = [datetime]::Today.ToString("yyyy-MM-dd'T'06:50:00", [Globalization.CultureInfo]::InvariantCulture)
$action = New-ScheduledTaskAction -Execute (Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe') -Argument (
    '-NoProfile -NonInteractive -WindowStyle Hidden -File "{0}" -Mode Hold' -f $PSCommandPath)
$settings = New-ScheduledTaskSettingsSet -WakeToRun -MultipleInstances IgnoreNew -ExecutionTimeLimit (
    New-TimeSpan -Minutes ($duration + 2))
$task = New-ScheduledTask -Action $action -Trigger $trigger -Settings $settings -Principal $principal

$registration = @{ TaskName = $name; InputObject = $task }
if ($Mode -eq 'Install') {
    if ($PSCmdlet.ShouldProcess($name, 'Register a local wake timer at 06:50 Pacific')) {
        # Never replace an existing task.
        Register-ScheduledTask @registration | Out-Null
    }
    return
}
if ($Mode -eq 'Test') {
    # Check the same arguments as Install without invoking the cmdlet.
    $parameters = (Get-Command Register-ScheduledTask).Parameters
    foreach ($key in $registration.Keys) {
        if (-not $parameters.ContainsKey($key)) { throw "Unsupported registration parameter: $key" }
    }
    if (-not (Test-Path -LiteralPath $action.Execute -PathType Leaf) -or
        $task.Actions.Count -ne 1 -or $task.Actions[0].Arguments -notlike '*-Mode Hold' -or
        ([datetime]$task.Triggers[0].StartBoundary).ToString('HH:mm') -ne '06:50' -or
        $task.Triggers[0].StartBoundary -notmatch 'T06:50:00$' -or
        $task.Triggers[0].DaysInterval -ne 1 -or -not $task.Settings.WakeToRun -or
        -not $task.Settings.DisallowStartIfOnBatteries -or -not $task.Settings.StopIfGoingOnBatteries -or
        $task.Settings.StartWhenAvailable -or $task.Principal.RunLevel -ne 'Limited' -or
        $task.Principal.LogonType -ne 'Interactive') { throw 'Unexpected task definition.' }
    foreach ($day in @('2026-12-18','2027-03-14','2027-11-07')) {
        foreach ($case in @{'06:49'=0;'06:50'=2100;'07:00'=1500;'07:25'=0;'11:09'=0}.GetEnumerator()) {
            $when = [datetime]::ParseExact("$day $($case.Key)", 'yyyy-MM-dd HH:mm', [Globalization.CultureInfo]::InvariantCulture)
            if ((Get-WindowSeconds $when) -ne $case.Value) { throw "Unexpected hold at $when" }
        }
    }
    $checkpointPath = [IO.Path]::GetTempFileName()
    try {
        Request-RefreshWindow 1
        if ([IO.File]::ReadAllText($checkpointPath).Trim() -notmatch ' held$') {
            throw 'Missing wake checkpoint.'
        }
    } finally {
        Remove-Item -LiteralPath $checkpointPath
    }
    'Task definition and one-second power request passed. No task registered.'
    return
}
[pscustomobject]@{
    Task = $name
    Schedule = 'Daily 06:50 to 07:25 Pacific, signed in on AC power'
    Wake = $task.Settings.WakeToRun
    RegisteredByPreview = $false
}
