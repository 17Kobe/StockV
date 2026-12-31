#!/bin/bash
# 用法：bash bis.sh <名稱> <PRE 的 JS>
cd "$(dirname "$0")"
PRE="$2" timeout 100 /c/nvm4w/nodejs/node.exe gpucrash.mjs 8123 "" "x" > "bis-$1.out" 2>&1
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { \$_.CommandLine -like '*stockv-gpu*' } | ForEach-Object { Stop-Process -Id \$_.ProcessId -Force -ErrorAction SilentlyContinue }"
sleep 2
echo "== $1: $(grep -E '^pre' bis-$1.out | cut -c1-80) | 4s: $(grep -E '^after 4s' bis-$1.out | cut -c1-90)" >> bis-results.txt
