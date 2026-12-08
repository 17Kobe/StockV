import sys
sys.path.insert(0, 'D:/Code/Other/StockV/.tmp_work')
from c_edit import apply
TIMER = [
("    let t = 0;\n", "    let timer = 0;\n"),
("        clearTimeout(t);\n        t = setTimeout(", "        clearTimeout(timer);\n        timer = setTimeout("),
("        clearTimeout(t);\n        off();", "        clearTimeout(timer);\n        off();"),
]
apply('D:/Code/Other/StockV/site/picks/views/pe.js', TIMER)
E = TIMER + [
("import { esc, isDark, tn } from '../util.js';", "import { esc, isDark, tn, t } from '../util.js';"),
("title: `${tn(s?.name ?? '')} - 殖利率`,", "title: `${tn(s?.name ?? '')} - ${t('殖利率')}`,"),
("label: (context) => `殖利率: ${context.parsed.y.toFixed(2)} %`", "label: (context) => t('殖利率: {v} %', { v: context.parsed.y.toFixed(2) })"),
("text: '殖利率 (%)'", "text: t('殖利率 (%)')"),
("""function dividendCell(row) {
    const t = row.dividendText;
    let inner;
    if (t.includes('元')) {
        const m = t.match(/\\d+\\.\\d+/);
        inner = `${esc(t.split('(')[0])} <span>( </span><span style="font-size: 14px">${esc(m ? m[0] : '')}</span><span style="font-size: 12px"> 元 </span><span>)</span>`;
    } else inner = esc(t);""",
"""function dividendCell(row) {
    const text = row.dividendText;
    let inner;
    if (text.includes('元')) {
        const m = text.match(/\\d+\\.\\d+/);
        inner = `${esc(t(text.split('(')[0].trim()))} <span>( </span><span style="font-size: 14px">${esc(m ? m[0] : '')}</span><span style="font-size: 12px">${t(' 元')} </span><span>)</span>`;
    } else inner = esc(text);"""),
("""return '<tr><td colspan="4" class="no-data">暫無資料</td></tr>';""", """return `<tr><td colspan="4" class="no-data">${t('暫無資料')}</td></tr>`;"""),
('<div class="loading">載入中...</div></div>`;', '<div class="loading">${t(\'載入中...\')}</div></div>`;'),
("""'<div class="chart-section"><div class="no-data">暫無足夠資料繪製圖表</div></div>'""", """`<div class="chart-section"><div class="no-data">${t('暫無足夠資料繪製圖表')}</div></div>`"""),
("""'<div class="dv-canvas"><canvas></canvas></div>' : '<div class="no-data">暫無足夠資料繪製圖表</div>'}""", """'<div class="dv-canvas"><canvas></canvas></div>' : `<div class="no-data">${t('暫無足夠資料繪製圖表')}</div>`}"""),
("""info-title--highlight">DY：殖利率，該日的年化股息收益率。</div>""", """info-title--highlight">${t('DY：殖利率，該日的年化股息收益率。')}</div>"""),
("""<div class="info-subtitle">數值越高代表投資該股票的股息回報率越高。</div>""", """<div class="info-subtitle">${t('數值越高代表投資該股票的股息回報率越高。')}</div>"""),
("""<span class="stats-label left">最新 年殖利率(最新價)：</span>""", """<span class="stats-label left">${t('最新 年殖利率(最新價)：')}</span>"""),
("""<span class="stats-label left">近 5 年 中位數：</span>""", """<span class="stats-label left">${t('近 5 年 中位數：')}</span>"""),
("""<span class="stats-label left">近 5 年 最大：</span>""", """<span class="stats-label left">${t('近 5 年 最大：')}</span>"""),
("""<span class="stats-label left">近 5 年 平均：</span>""", """<span class="stats-label left">${t('近 5 年 平均：')}</span>"""),
("""<span class="stats-label left">近 5 年 最小：</span>""", """<span class="stats-label left">${t('近 5 年 最小：')}</span>"""),
("""<span class="stats-label">計算日期：</span>""", """<span class="stats-label">${t('計算日期：')}</span>"""),
("""<th class="col-date">除息日</th><th class="col-dividend">股利</th><th class="col-date">發放日/除權日</th><th class="col-yield">殖利率 (%)</th>""",
 """<th class="col-date">${t('除息日')}</th><th class="col-dividend">${t('股利')}</th><th class="col-date">${t('發放日/除權日')}</th><th class="col-yield">${t('殖利率 (%)')}</th>"""),
]
# pe.js 的 TIMER 已先套用；dividend.js 套同一組
apply('D:/Code/Other/StockV/site/picks/views/dividend.js', E)
