# 列出 stockv-gpu 的 Chrome 各行程 3 秒內用了多少 CPU（看卡住的分頁是在空轉還是在等）
$ps = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*stockv-gpu*' }
$a = @{}
foreach ($p in $ps) { $t = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue; if ($t) { $a[$p.ProcessId] = $t.TotalProcessorTime.TotalSeconds } }
Start-Sleep 3
foreach ($p in $ps) {
  $t = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue
  if (-not $t) { continue }
  $type = 'browser'
  if ($p.CommandLine -match '--type=(\S+)') { $type = $matches[1] }
  '{0,-14} {1,-7} cpu3s={2:N2} mem={3}MB' -f $type, $p.ProcessId, ($t.TotalProcessorTime.TotalSeconds - $a[$p.ProcessId]), [math]::Round($t.WorkingSet64 / 1MB)
}
