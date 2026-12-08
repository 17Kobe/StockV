const fs=require('fs');let s=fs.readFileSync('watch-dialog.js','utf8');
const crlf=s.includes('\r\n');
const a=s.indexOf('const FORMULA = {');const b=s.indexOf('};',a)+2;
const nl=crlf?'\r\n':'\n';
const neo=[
"const FORMULA = {",
"    left: `<div class=\"rec-kd-formula-title\">📐 ${t('評分公式')}</div><div class=\"rec-kd-formula-body\">${t('<b>小跌</b>：K<span class=\"formula-note\">*</span> ≤ 閾值（預設 30）<br><b>中跌</b>：K<span class=\"formula-note\">*</span> ≤ 閾值×⅔ 或跌幅 ≥ 20%<br><b>大跌</b>：K<span class=\"formula-note\">*</span> ≤ 閾值×⅓ 或跌幅 ≥ 35%<br><b>第二波</b>：前低 → 回升 → 再跌破閾值<br>基礎分 = 閾值 − K<span class=\"formula-note\">*</span>｜中跌 +20｜大跌 +10｜二波 +15<br><span class=\"formula-remark\">*K 代表週線 KD 指標的 K 值</span>')}</div>`,",
"    long: `<div class=\"rec-kd-formula-title\">📐 ${t('排名方式')}</div><div class=\"rec-kd-formula-body\">${t('僅納入觀察清單中有「未來展望」的股票。<br>目標年度 = 今年 + {n} 年（該年無資料則往前取最近一年，不早於今年）。<br>預期漲幅 = 目標年度股價中位數 ÷ 現價 − 1，漲幅最大者排第一。<br>點選個股可查看完整未來展望。<br><span class=\"formula-remark\">*預估值為 AI 整理，非正式預測，不構成投資建議</span>', { n: LONG_TERM_YEARS_AHEAD })}</div>`,",
"    all: `<div class=\"rec-kd-formula-title\">📐 ${t('排名方式')}</div><div class=\"rec-kd-formula-body\">${t('依觀察清單「今日漲跌幅」的絕對值由大到小排名（不含加密貨幣、匯率與指數）。<br>點選個股可前往個股頁。')}</div>`,",
"};"].join(nl);
s=s.slice(0,a)+neo+s.slice(b);
fs.writeFileSync('watch-dialog.js',s);
