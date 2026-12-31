# 用法：shot.sh 輸出檔 名稱...
o=$1; shift; L=""
for n in "$@"; do L="$L,out/$n.svg"; done; L=${L#,}
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --allow-file-access-from-files --window-size=1500,680 --screenshot="$(cygpath -w $PWD)\\$o" "file:///$(cygpath -m $PWD)/sheet.html#$L" 2>/dev/null
