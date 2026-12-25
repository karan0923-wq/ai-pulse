$startupLnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'AI Pulse Auto-Sync.lnk'
$desktopLnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'AI Pulse.lnk'

if (Test-Path $startupLnk) {
  Remove-Item $startupLnk -Force
  Write-Host "Removed Startup shortcut: $startupLnk"
}
if (Test-Path $desktopLnk) {
  Remove-Item $desktopLnk -Force
  Write-Host "Removed Desktop shortcut: $desktopLnk"
}

& (Join-Path $PSScriptRoot 'stop-ai-pulse.ps1')
Write-Host 'Auto-start removed. Your project files remain untouched.'
