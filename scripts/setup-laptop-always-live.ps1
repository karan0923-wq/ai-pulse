$ErrorActionPreference = 'Stop'
$dir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dataDir = Join-Path $dir 'data'
if (-not (Test-Path $dataDir)) {
  New-Item -ItemType Directory -Path $dataDir | Out-Null
}

$ws = New-Object -ComObject WScript.Shell

# 1. Silent auto-start shortcut in current user's Windows Startup folder
$startup = [Environment]::GetFolderPath('Startup')
$startupLnk = Join-Path $startup 'AI Pulse Auto-Sync.lnk'
$vbsPath = Join-Path $dir 'Start-AI-Pulse-Silent.vbs'

$s1 = $ws.CreateShortcut($startupLnk)
$s1.TargetPath = 'wscript.exe'
$s1.Arguments = '"' + $vbsPath + '"'
$s1.WorkingDirectory = $dir
$s1.Description = 'Starts AI Pulse private live auto-sync server silently at Windows login'
$s1.Save()

# 2. Standalone app window shortcut on Desktop (Chrome or Edge --app mode)
$desktop = [Environment]::GetFolderPath('Desktop')
$desktopLnk = Join-Path $desktop 'AI Pulse.lnk'

$chromeCandidates = @(
  'C:\Program Files\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'
)
$edgeCandidates = @(
  'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
  'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
)
$browser = ($chromeCandidates + $edgeCandidates) | Where-Object { Test-Path $_ } | Select-Object -First 1

$s2 = $ws.CreateShortcut($desktopLnk)
if ($browser) {
  $s2.TargetPath = $browser
  $s2.Arguments = '--app=http://127.0.0.1:4173'
} else {
  $s2.TargetPath = 'http://127.0.0.1:4173'
}
$s2.WorkingDirectory = $dir
$s2.Description = 'Open AI Pulse (Private Always-Live Desktop App)'
$s2.Save()

Write-Host "Created Startup shortcut: $startupLnk"
Write-Host "Created Desktop shortcut: $desktopLnk"
Write-Host 'Starting AI Pulse silently in the background (127.0.0.1 only)...'
Start-Process -FilePath 'wscript.exe' -ArgumentList ('"' + $vbsPath + '"') -WorkingDirectory $dir
Start-Sleep -Seconds 2
Start-Process 'http://127.0.0.1:4173'
