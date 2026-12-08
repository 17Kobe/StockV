import sys
sys.path.insert(0, 'D:/Code/Other/StockV/.tmp_work')
from c_edit import apply
E = [
("import { isDark, tn } from '../util.js';", "import { isDark, tn, t } from '../util.js';"),
("label: '4季ROE (%)',", "label: t('4季ROE (%)'),"),
("label: '季ROE (%)',", "label: t('季ROE (%)'),"),
("label: '股價',", "label: t('股價'),"),
("""if (label === '季ROE (%)') return `季ROE: ${value.toFixed(2)} %`;""", """if (label === t('季ROE (%)')) return t('季ROE: {v} %', { v: value.toFixed(2) });"""),
("""if (label === '4季ROE (%)') return `4季ROE: ${value.toFixed(2)} %`;""", """if (label === t('4季ROE (%)')) return t('4季ROE: {v} %', { v: value.toFixed(2) });"""),
("""return `FCF: ${(value / 100000).toFixed(2)} 億元`;""", """return t('FCF: {v} 億元', { v: (value / 100000).toFixed(2) });"""),
("""return `股價: ${value.toFixed(2)}`;""", """return t('股價: {v}', { v: value.toFixed(2) });"""),
("text: '股價'", "text: t('股價')"),
("statPair('last', '最新 ROE：',", "statPair('last', t('最新 ROE：'),"),
("statPair('median', '近 5 年 中位數 ROE：',", "statPair('median', t('近 5 年 中位數 ROE：'),"),
("statPair('max', '近 5 年 最大 ROE：',", "statPair('max', t('近 5 年 最大 ROE：'),"),
("statPair('mean', '近 5 年 平均 ROE：',", "statPair('mean', t('近 5 年 平均 ROE：'),"),
("statPair('min', '近 5 年 最小 ROE：',", "statPair('min', t('近 5 年 最小 ROE：'),"),
("statPair('value', '累積 ROE：',", "statPair('value', t('累積 ROE：'),"),
("statPair('t4q', '近四季 ROE：',", "statPair('t4q', t('近四季 ROE：'),"),
("""return '<tr><td colspan="4" class="no-data">暫無資料</td></tr>';""", """return `<tr><td colspan="4" class="no-data">${t('暫無資料')}</td></tr>`;"""),
('<div class="loading">載入中...</div></div></div>`;', '<div class="loading">${t(\'載入中...\')}</div></div></div>`;'),
("""'<div class="no-data" style="padding:24px">找不到這檔股票</div>'""", """`<div class="no-data" style="padding:24px">${t('找不到這檔股票')}</div>`"""),
("const fcfUnit = isUS ? '百萬美元' : '億元';", "const fcfUnit = isUS ? t('百萬美元') : t('億元');"),
("{ label: '正向', cls: 'positive' } : { label: '負向', cls: 'negative' }", "{ label: t('正向'), cls: 'positive' } : { label: t('負向'), cls: 'negative' }"),
("""${cd.datasets.length ? '<canvas></canvas>' : '<div class="no-data">暫無足夠資料繪製圖表</div>'}""", """${cd.datasets.length ? '<canvas></canvas>' : `<div class="no-data">${t('暫無足夠資料繪製圖表')}</div>`}"""),
("""<span class="fcf-title">FCF 自由現金流 (${fcfUnit})</span>""", """<span class="fcf-title">${t('FCF 自由現金流 ({unit})', { unit: fcfUnit })}</span>"""),
("""<div class="fcf-info">營運現金流 - 資本支出，正值代表公司有能力自由運用資金。</div>""", """<div class="fcf-info">${t('營運現金流 - 資本支出，正值代表公司有能力自由運用資金。')}</div>"""),
("""<div class="info-title">ROE：股東權益報酬率，衡量公司運用股東資金的獲利能力。</div>""", """<div class="info-title">${t('ROE：股東權益報酬率，衡量公司運用股東資金的獲利能力。')}</div>"""),
("""<div class="info-subtitle">數值越高代表公司為股東創造利潤的效率越高。</div>""", """<div class="info-subtitle">${t('數值越高代表公司為股東創造利潤的效率越高。')}</div>"""),
("""<th class="col-date">日期</th><th class="col-value">ROE (%)</th><th class="col-value">累積ROE</th>""", """<th class="col-date">${t('日期')}</th><th class="col-value">ROE (%)</th><th class="col-value">${t('累積ROE')}</th>"""),
]
apply('D:/Code/Other/StockV/site/picks/views/roe.js', E)
