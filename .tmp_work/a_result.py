import sys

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

P = r'D:/Code/Other/StockV/site/picks/views/policy-result.js'
reps = [
 ("import { esc, tn } from '../util.js';", "import { esc, tn, t } from '../util.js';", 1),
 ("{ type: 'fraction', value: m[1] },", "{ type: 'fraction', value: m[1] === '全部' ? t('全部') : m[1] },", 1),
 ("const getBuyMethodLabel = (m) => (m ? findOpt(buyOptions, m)?.label || m : '-');", "const getBuyMethodLabel = (m) => (m ? t(findOpt(buyOptions, m)?.label || m) : '-');", 1),
 ("const getBuyLimitDesc = (m) => findOpt(buyOptions, m)?.limit_desc || '';", "const getBuyLimitDesc = (m) => t(findOpt(buyOptions, m)?.limit_desc || '');", 1),
 ("const getSellMethodLabel = (m) => (m ? findOpt(sellOptions, m)?.label || m : '-');", "const getSellMethodLabel = (m) => (m ? t(findOpt(sellOptions, m)?.label || m) : '-');", 1),
 ("const getSellLimitDesc = (m) => findOpt(sellOptions, m)?.limit_desc || '';", "const getSellLimitDesc = (m) => t(findOpt(sellOptions, m)?.limit_desc || '');", 1),
 ("return '大買';", "return t('大買');", 1),
 ("return '小買';", "return t('小買');", 1),
 ("    return '買';\r\n", "    return t('買');\r\n", 1),
 ("return '小賣';", "return t('小賣');", 1),
 ("return '大賣';", "return t('大賣');", 1),
 ("    return '賣';\r\n", "    return t('賣');\r\n", 1),
 ("const action = b === '現在' ? '今' : b;", "const action = t(b === '現在' ? '今' : b);", 1),
 ("sorted.map((r) => REASON_MAP[r] || r).join('\\n')", "sorted.map((r) => t(REASON_MAP[r] || r)).join('\\n')", 1),
 ("return REASON_MAP[reason] || reason;", "return t(REASON_MAP[reason] || reason);", 1),
 ("r += `${years}年`;", "r += t('{n}年', { n: years });", 1),
 ("r += `${months}月`;", "r += t('{n}月', { n: months });", 1),
 ("r += `${restDays}天`;", "r += t('{n}天', { n: restDays });", 1),
 ("return `${Number(c).toFixed(2)} 次/年`;", "return t('{n} 次/年', { n: Number(c).toFixed(2) });", 1),
 ("plain('期間',", "plain(t('期間'),", 1),
 ("rate('累積報酬率',", "rate(t('累積報酬率'),", 1),
 ("rate('年化報酬率',", "rate(t('年化報酬率'),", 1),
 ("rate('單位報酬率',", "rate(t('單位報酬率'),", 1),
 ("rate('最佳報酬率',", "rate(t('最佳報酬率'),", 1),
 ("rate('最差報酬率',", "rate(t('最差報酬率'),", 1),
 ("plain('年化買進次數',", "plain(t('年化買進次數'),", 1),
 ("plain('年化賣出次數',", "plain(t('年化賣出次數'),", 1),
 ("plain('計入「現在」', st.includeNow ? '是' : '否')", "plain(t('計入「現在」'), st.includeNow ? t('是') : t('否'))", 1),
 ("${isB ? '買入策略' : '賣出策略'}</div>", "${isB ? t('買入策略') : t('賣出策略')}</div>", 1),
 ("'<div class=\"condition-empty\">無</div>'", "`<div class=\"condition-empty\">${t('無')}</div>`", 1),
 ('<span class="history-col">日期</span><span class="history-col">動作</span><span class="history-col">價格</span>',
  '<span class="history-col">${t(\'日期\')}</span><span class="history-col">${t(\'動作\')}</span><span class="history-col">${t(\'價格\')}</span>', 1),
 ('<span class="history-col">報酬率</span><span class="history-col history-col-extra">平均成本</span>',
  '<span class="history-col">${t(\'報酬率\')}</span><span class="history-col history-col-extra">${t(\'平均成本\')}</span>', 1),
 ('<span class="history-col history-col-extra">區間</span><span class="history-col">理由</span>',
  '<span class="history-col history-col-extra">${t(\'區間\')}</span><span class="history-col">${t(\'理由\')}</span>', 1),
 ("`${head}<div class=\"no-history\">暫無策略回測紀錄</div>`", "`${head}<div class=\"no-history\">${t('暫無策略回測紀錄')}</div>`", 1),
 ("`<span>區間 <b>${esc(formatDisplayDate(item.date_of_first_buy))}</b> 起 <b>${esc(formatPeriod(days))}</b></span>`",
  "`<span>${t('區間 <b>{from}</b> 起 <b>{period}</b>', { from: esc(formatDisplayDate(item.date_of_first_buy)), period: esc(formatPeriod(days)) })}</span>`", 1),
 ("`<span>平均成本 <b>${esc(formatPrice(cost))}</b></span>`", "`<span>${t('平均成本 <b>{v}</b>', { v: esc(formatPrice(cost)) })}</span>`", 1),
 ("`<span>${item.buy_or_sell === '現在' ? '持有' : '賣出'}單位 <b>${esc(Math.round(item.number_of_sell * 100) / 100)}</b></span>`",
  "`<span>${t(item.buy_or_sell === '現在' ? '持有單位 <b>{v}</b>' : '賣出單位 <b>{v}</b>', { v: esc(Math.round(item.number_of_sell * 100) / 100) })}</span>`", 1),
 ("api.setTitle(`${esc(tn(s.name || stockId))} - 策略`);", "api.setTitle(`${esc(tn(s.name || stockId))} - ${t('策略')}`);", 1),
 ("${op?.text || '無'}</div>", "${t(op?.text || '無')}</div>", 1),
 ("${OP_DESC[operationType] || '尚未設定操作策略'}</div>", "${t(OP_DESC[operationType] || '尚未設定操作策略')}</div>", 1),
 ('<div class="sell-ratio-title">賣出比例</div>', "<div class=\"sell-ratio-title\">${t('賣出比例')}</div>", 1),
 ('class="sell-ratio-label">首次訊號</span>', 'class="sell-ratio-label">${t(\'首次訊號\')}</span>', 1),
 ('class="sell-ratio-label">再次訊號</span>', 'class="sell-ratio-label">${t(\'再次訊號\')}</span>', 1),
 ('<span class="history-title">策略回測歷史</span>', "<span class=\"history-title\">${t('策略回測歷史')}</span>", 1),
 ('<span class="history-count">${history.length} 筆</span>', "<span class=\"history-count\">${t('{n} 筆', { n: history.length })}</span>", 1),
 ("title: `${tn(s?.name || stockId)} - 策略`,", "title: `${tn(s?.name || stockId)} - ${t('策略')}`,", 1),
]
apply(P, reps)
print('ok')
