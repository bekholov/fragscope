# Starts `npm run clip-computer` whenever this Windows user signs in, and again
# when it stops. CS2 needs a real desktop, so a Windows service would not do.
#
#   .\scripts\clip-computer-autostart.ps1            turn on
#   .\scripts\clip-computer-autostart.ps1 -Check     only look, change nothing
#   .\scripts\clip-computer-autostart.ps1 -Remove    turn off
param([switch]$Check, [switch]$Remove)
$ErrorActionPreference = 'Stop'
$name = 'Nishon clip computer'

if ($Remove) {
  Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $name -Confirm:$false
  Write-Output 'Autostart is off.'
  exit 0
}

$backend = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node.exe).Source
foreach ($needed in '.env', 'node_modules\tsx') {
  if (-not (Test-Path (Join-Path $backend $needed))) { throw "Missing: backend\$needed" }
}

$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$task = New-ScheduledTask `
  -Action (New-ScheduledTaskAction -Execute $node -WorkingDirectory $backend `
    -Argument '--import tsx src/background/clipComputer.ts') `
  -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $user) `
  -Principal (New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited) `
  -Settings (New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries)

if ($Check) {
  Write-Output 'Ready. Nothing was changed.'
  exit 0
}
Register-ScheduledTask -TaskName $name -InputObject $task -Force | Out-Null
Start-ScheduledTask -TaskName $name
Write-Output 'Autostart is on. The programs are running now.'
