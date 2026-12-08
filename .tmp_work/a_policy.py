import sys, io

def apply(path, reps):
    with open(path, 'rb') as f:
        s = f.read().decode('utf-8')
    for old, new, cnt in reps:
        c = s.count(old)
        if c != cnt:
            print('COUNT MISMATCH', c, 'expected', cnt, ':', old[:90])
            sys.exit(1)
        s = s.replace(old, new)
    with open(path, 'wb') as f:
        f.write(s.encode('utf-8'))

P = r'D:/Code/Other/StockV/site/picks/views/policy.js'
reps = [
 ("import { esc, toast, tn } from '../util.js';", "import { esc, toast, tn, t } from '../util.js';", 1),
 ("const getOptionLabel = (options, value) => options.find((o) => o.value === value)?.label || '選擇策略';",
  "const getOptionLabel = (options, value) => t(options.find((o) => o.value === value)?.label || '選擇策略');", 1),
 ("const getOptionDesc = (options, value, defaultDesc) => options.find((o) => o.value === value)?.default_limit_desc || defaultDesc;",
  "const getOptionDesc = (options, value, defaultDesc) => descText(options.find((o) => o.value === value)?.default_limit_desc || defaultDesc);\n".replace('\n','\r\n').rstrip('\r\n')
  + "\r\n// 限制值後面的說明：英文譯文開頭是字母時補一個空格（中日韓不需要）\r\nconst descText = (d) => { const s = t(d); return /^[A-Za-z]/.test(s) ? ' ' + s : s; };", 1),
 ("(d) => `每月 ${d} 日`", "(d) => t('每月 {d} 日', { d })", 1),
 ("if (days === 0) return '0 天';", "if (days === 0) return t('{n} 天', { n: 0 });", 1),
 ("parts.push(`${years} 年`)", "parts.push(t('{n} 年', { n: years }))", 1),
 ("parts.push(`${months} 月`)", "parts.push(t('{n} 月', { n: months }))", 1),
 ("parts.push(`${restDays} 天`)", "parts.push(t('{n} 天', { n: restDays }))", 1),
 ("parts.join(' ') : `${days} 天`;", "parts.join(' ') : t('{n} 天', { n: days });", 1),
 ("return `${Number(count).toFixed(2)} 次/年`;", "return t('{n} 次/年', { n: Number(count).toFixed(2) });", 1),
 ("const b = buyYears === null || buyYears === undefined ? '-' : `${buyYears} 年`;", "const b = buyYears === null || buyYears === undefined ? '-' : t('{n} 年', { n: buyYears });", 1),
 ("const s = sellYears === null || sellYears === undefined ? '-' : `${sellYears} 年`;", "const s = sellYears === null || sellYears === undefined ? '-' : t('{n} 年', { n: sellYears });", 1),
 ("return `買 ${b} / 賣 ${s}`;", "return t('買 {b} / 賣 {s}', { b, s });", 1),
 ("title: title || '選擇',", "title: title || t('選擇'),", 1),
 ('class="pp-cancel">取消</button>', 'class="pp-cancel">${t(\'取消\')}</button>', 1),
 ('class="pp-confirm">確認</button>', 'class="pp-confirm">${t(\'確認\')}</button>', 1),
 ("return { success: false, message: '找不到股票' };", "return { success: false, message: t('找不到股票') };", 1),
 ("const phaseLabel = p === 0 ? '快速掃描' : `精算 (步距${step})`;", "const phaseLabel = p === 0 ? t('快速掃描') : t('精算 (步距{step})', { step });", 1),
 ("message: '找不到任何有效交易組合，請確認資料是否足夠'", "message: t('找不到任何有效交易組合，請確認資料是否足夠')", 1),
 ("message: '找不到任何有效交易組合'", "message: t('找不到任何有效交易組合')", 1),
 ("cancelled: true, message: '已取消' }", "cancelled: true, message: t('已取消') }", 1),
 ("message: '計算失敗：' + error.message }", "message: t('計算失敗：{msg}', { msg: error.message }) }", 1),
 ("'<div class=\"result-policy-empty\">無</div>'", "`<div class=\"result-policy-empty\">${t('無')}</div>`", 1),
 ('result-col-title buy">買進策略</div>', 'result-col-title buy">${t(\'買進策略\')}</div>', 1),
 ('result-col-title sell">賣出策略</div>', 'result-col-title sell">${t(\'賣出策略\')}</div>', 1),
 ("note ? '<div class=\"result-stats-note\">套用後回測涵蓋<b>全歷史</b>資料（含股票上市以來全部週線）；「最佳策略」計算則固定使用<b>近 6 年</b>資料，因此兩處的年化次數、報酬率可能會有落差。</div>' : ''",
  "note ? `<div class=\"result-stats-note\">${t('套用後回測涵蓋<b>全歷史</b>資料（含股票上市以來全部週線）；「最佳策略」計算則固定使用<b>近 6 年</b>資料，因此兩處的年化次數、報酬率可能會有落差。')}</div>` : ''", 1),
 ("row('期間',", "row(t('期間'),", 1),
 ("row('累積報酬率',", "row(t('累積報酬率'),", 1),
 ("row('年化報酬率',", "row(t('年化報酬率'),", 1),
 ("row('單位報酬率',", "row(t('單位報酬率'),", 1),
 ("row('最佳報酬率',", "row(t('最佳報酬率'),", 1),
 ("row('最差報酬率',", "row(t('最差報酬率'),", 1),
 ("row('年化買進次數',", "row(t('年化買進次數'),", 1),
 ("row('年化賣出次數',", "row(t('年化賣出次數'),", 1),
 ("row('買賣涵蓋年數',", "row(t('買賣涵蓋年數'),", 1),
 ("row('計入「現在」', st.includeNow ? '是' : '否')", "row(t('計入「現在」'), st.includeNow ? t('是') : t('否'))", 1),
 ("'<div class=\"no-data\" style=\"padding:24px\">找不到股票資料</div>'", "`<div class=\"no-data\" style=\"padding:24px\">${t('找不到股票資料')}</div>`", 1),
 ("let optimizeProgressText = '計算中...';", "let optimizeProgressText = t('計算中...');", 1),
 ("RATIO_OPTIONS.map(([v, t]) => `<option value=\"${v}\">${t}</option>`)", "RATIO_OPTIONS.map(([v, label]) => `<option value=\"${v}\">${t(label)}</option>`)", 1),
 ('placeholder="最少"', 'placeholder="${t(\'最少\')}"', 1),
 ('placeholder="最多"', 'placeholder="${t(\'最多\')}"', 1),
 ("(${esc(stock.id)}) 投資策略</h3>", "(${esc(stock.id)}) ${t('投資策略')}</h3>", 1),
 ('class="section-title">🎯 持有策略</span>', 'class="section-title">🎯 ${t(\'持有策略\')}</span>', 1),
 ('class="ratio-label">首次賣訊賣出比例</span>', 'class="ratio-label">${t(\'首次賣訊賣出比例\')}</span>', 1),
 ('class="ratio-label">再次賣訊賣出比例</span>', 'class="ratio-label">${t(\'再次賣訊賣出比例\')}</span>', 1),
 ('class="section-title">📈 買進策略</span>', 'class="section-title">📈 ${t(\'買進策略\')}</span>', 1),
 ('<span>新增買進策略</span>', "<span>${t('新增買進策略')}</span>", 1),
 ('class="section-title">📉 賣出策略</span>', 'class="section-title">📉 ${t(\'賣出策略\')}</span>', 1),
 ('<span>新增賣出策略</span>', "<span>${t('新增賣出策略')}</span>", 1),
 ('class="section-title">📋 目前策略</span>', 'class="section-title">📋 ${t(\'目前策略\')}</span>', 1),
 ('hidden>${SPIN}試算中...</span>', "hidden>${SPIN}${t('試算中...')}</span>", 1),
 ('class="section-title">🧮 最佳策略</span>', 'class="section-title">🧮 ${t(\'最佳策略\')}</span>', 1),
 ('<div class="freq-label">交易頻率</div>', "<div class=\"freq-label\">${t('交易頻率')}</div>", 1),
 ('class="freq-days-label">買進次數（次/年）</span>', 'class="freq-days-label">${t(\'買進次數（次/年）\')}</span>', 1),
 ('class="freq-days-label">賣出次數（次/年）</span>', 'class="freq-days-label">${t(\'賣出次數（次/年）\')}</span>', 1),
 ('<p class="optimize-hint">以近 6 年週線資料、年化報酬率為目標，平行運算掃描 KD/RSI 各門檻值，先粗算再於最佳點附近細算。</p>',
  "<p class=\"optimize-hint\">${t('以近 6 年週線資料、年化報酬率為目標，平行運算掃描 KD/RSI 各門檻值，先粗算再於最佳點附近細算。')}</p>", 1),
 ('<span class="operation-label">${o.label}</span>', '<span class="operation-label">${t(o.label)}</span>', 1),
 ('<span class="input-label">限制</span>', "<span class=\"input-label\">${t('限制')}</span>", 1),
 ('aria-label="移除"', 'aria-label="${t(\'移除\')}"', 1),
 ("'<div class=\"current-no-stats\">尚無試算資料，請稍候...</div>'", "`<div class=\"current-no-stats\">${t('尚無試算資料，請稍候...')}</div>`", 1),
 ('<span class="freq-item-label">${o.label}</span>', '<span class="freq-item-label">${t(o.label)}</span>', 1),
 (": '<span>🔍 計算最佳策略</span>';", ": `<span>🔍 ${t('計算最佳策略')}</span>`;", 1),
 ('class="result-title">最佳策略結果<span class="result-evaluated">已試算 ${r.evaluated} 組</span>', 'class="result-title">${t(\'最佳策略結果\')}<span class="result-evaluated">${t(\'已試算 {n} 組\', { n: r.evaluated })}</span>', 1),
 ('data-act="apply">✅ 套用計算出最佳策略</button>', 'data-act="apply">✅ ${t(\'套用計算出最佳策略\')}</button>', 1),
 ("toast('儲存失敗，請稍後再試');", "toast(t('儲存失敗，請稍後再試'));", 1),
 ("optimizeProgressText = '準備中...';", "optimizeProgressText = t('準備中...');", 1),
 ("toast(result?.message || '計算失敗');", "toast(result?.message || t('計算失敗'));", 1),
 ("toast('計算失敗，請稍後再試');", "toast(t('計算失敗，請稍後再試'));", 1),
 ("toast(api.embedded ? '已套用最佳策略' : '已套用最佳策略，關閉後自動儲存');", "toast(api.embedded ? t('已套用最佳策略') : t('已套用最佳策略，關閉後自動儲存'));", 1),
 ("columns: options.map((o) => ({ text: o.label, value: o.value }))", "columns: options.map((o) => ({ text: t(o.label), value: o.value }))", 1),
 ("title: s ? `${tn(s.name)}(${s.id}) 投資策略` : '投資策略',", "title: s ? `${tn(s.name)}(${s.id}) ${t('投資策略')}` : t('投資策略'),", 1),
]
apply(P, reps)
print('ok')
