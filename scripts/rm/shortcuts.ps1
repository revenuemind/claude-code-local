# Desktop icon and start at sign-in. ASCII only, so every PowerShell version reads it the same way.
param([Parameter(Mandatory = $true)][string]$Node, [Parameter(Mandatory = $true)][string]$Root, [switch]$NoStartup, [switch]$Remove)
$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
$startup = [Environment]::GetFolderPath('Startup')
$icon = Join-Path $desktop 'RM Video Studio.lnk'
$auto = Join-Path $startup 'RM Video Studio.lnk'
if ($Remove) {
  foreach ($f in @($icon, $auto)) { if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f } }
  Write-Output 'Shortcuts removed.'
  exit 0
}
$shell = New-Object -ComObject WScript.Shell
function New-Link([string]$Path, [string]$Extra) {
  $l = $shell.CreateShortcut($Path)
  $l.TargetPath = $Node
  $l.Arguments = '"' + (Join-Path $Root 'scripts\rm\open.mjs') + '"' + $Extra
  $l.WorkingDirectory = $Root
  $l.WindowStyle = 7
  $l.IconLocation = (Join-Path $Root 'public\brand\studio.ico')
  $l.Description = 'Revenue Mind Video Studio'
  $l.Save()
  Write-Output $Path
}
New-Link $icon ''
if (-not $NoStartup) { New-Link $auto ' --quiet' }
