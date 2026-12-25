$procs = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
  Where-Object { $_.CommandLine -like '*scripts*serve.mjs*' }

if ($procs) {
  foreach ($p in $procs) {
    Stop-Process -Id $p.ProcessId -Force
    Write-Host "Stopped AI Pulse background server (PID $($p.ProcessId))."
  }
} else {
  Write-Host 'AI Pulse background server is not currently running.'
}
