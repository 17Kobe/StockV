import sys
sys.path.insert(0, 'D:/Code/Other/StockV/.tmp_work')
from c_edit import apply
E = [
("import { esc, isDark, tn } from '../util.js';", "import { esc, isDark, tn, t } from '../util.js';"),
("title: `${tn(s?.name ?? '')} - 本益比`,", "title: `${tn(s?.name ?? '')} - ${t('本益比')}`,"),
("label: `${pe.toFixed(0)}倍`,", "label: t('{n}倍', { n: pe.toFixed(0) }),"),
("label: forecastEps ? '股價（含明年預估）' : '股價',", "label: forecastEps ? t('股價（含明年預估）') : t('股價'),"),
("if (label.startsWith('股價')) return", "if (label.startsWith(t('股價'))) return"),
("text: '股價'", "text: t('股價')"),
("""'<span style="font-size: 12px"> 倍</span>'""", """`<span style="font-size: 12px">${t(' 倍')}</span>`"""),
('<div class="loading">載入中...</div></div>`;', '<div class="loading">${t(\'載入中...\')}</div></div>`;'),
("""'<div class="chart-section"><div class="no-data">無資料</div></div>'""", """`<div class="chart-section"><div class="no-data">${t('無資料')}</div></div>`"""),
("""'<div class="pe-canvas"><canvas></canvas></div>' : '<div class="no-data">無資料</div>'}""", """'<div class="pe-canvas"><canvas></canvas></div>' : `<div class="no-data">${t('無資料')}</div>`}"""),
("""<div class="info-title">PE 本益比河流圖：顯示不同本益比區間的股價範圍。</div>""", """<div class="info-title">${t('PE 本益比河流圖：顯示不同本益比區間的股價範圍。')}</div>"""),
("""<div class="info-subtitle">河流顏色由深藍(低估)到深紅(高估),白線為實際股價。</div>""", """<div class="info-subtitle">${t('河流顏色由深藍(低估)到深紅(高估),白線為實際股價。')}</div>"""),
("""info-subtitle-forecast">淡色河流段與虛線為 ${esc(v.nextForecastYearNum)} 年 EPS 預估延伸，非實際歷史資料。</div>`""", """info-subtitle-forecast">${t('淡色河流段與虛線為 {year} 年 EPS 預估延伸，非實際歷史資料。', { year: esc(v.nextForecastYearNum) })}</div>`"""),
("""<span class="stats-label left">最新 PE：</span>""", """<span class="stats-label left">${t('最新 PE：')}</span>"""),
("""${esc(lp.badge)}</span>""", """${esc(t(lp.badge))}</span>"""),
("""<span class="stats-label left">近 5 年 中位數：</span>""", """<span class="stats-label left">${t('近 5 年 中位數：')}</span>"""),
("""<span class="stats-label left">近 5 年 最大：</span>""", """<span class="stats-label left">${t('近 5 年 最大：')}</span>"""),
("""<span class="stats-label left">近 5 年 平均：</span>""", """<span class="stats-label left">${t('近 5 年 平均：')}</span>"""),
("""<span class="stats-label left">近 5 年 最小：</span>""", """<span class="stats-label left">${t('近 5 年 最小：')}</span>"""),
("""<div class="eps-section-title">基於近 4 季 EPS 的本益比估算股價</div>""", """<div class="eps-section-title">${t('基於近 4 季 EPS 的本益比估算股價')}</div>"""),
("""${esc(it.pe)} 倍</span><span class="eps-text">本益比</span>""", """${t('{n} 倍', { n: esc(it.pe) })}</span><span class="eps-text">${t('本益比')}</span>"""),
("""<span style="font-size: 12px"> 元</span></div>""", """<span style="font-size: 12px">${t(' 元')}</span></div>"""),
("""<span class="stats-label">計算日期:</span>""", """<span class="stats-label">${t('計算日期:')}</span>"""),
]
apply('D:/Code/Other/StockV/site/picks/views/pe.js', E)
