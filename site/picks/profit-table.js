/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 價差 / 股利分頁的列表（表格）：欄位、寬度、格式照 iKDx 的 PriceDiff.vue / Dividend.vue。
// 排序：點表頭第一次降冪（股利為升冪，同 iKDx）、再點一次反向；沒選排序時價差依自選清單順序、歷史依賣出日期、股利依發放日。
import { esc, t, tn, signalBadgeHtml, logoHtml, nameWrapClass } from './util.js';
import { isUS } from './data.js';

const wide = matchMedia('(min-width:768px)');
const wdOf = (y, m, d) => I18n.weekday(new Date(y, m, d).getDay());
// 「2026-12-10(四)」這種日期＋星期欄的寬度：Inter 14px 下文字實測約 113px（使用者截圖），加左右內距 6px 要 119px；iKDx 的 105 / 110 在這裡會溢出到隔壁欄（table-layout:fixed 不會自動撐寬）。留一點字型差異的餘裕取 128
const DATE_W = 128;

/* ---------- 格式 ---------- */
// DecimalText：小數點與小數位縮小；尾端 % / 萬 可選擇縮小
export function dec(text, shrinkDec = true, shrinkUnit = false) {
    text = String(text);
    const m = /^(.*?\d)(\.\d+)(.*)$/s.exec(text);
    const unit = (tail) => (shrinkUnit ? tail.replace(/([%萬]+)/g, '<small class="u">$1</small>') : tail);
    if (m) return `${m[1]}${shrinkDec ? `<small class="d">${m[2]}</small>` : m[2]}${unit(m[3])}`;
    const n = /^(.*\d)(\D*)$/s.exec(text);
    return n ? `${n[1]}${unit(n[2])}` : text;
}
const isNum = (v) => typeof v === 'number' && !isNaN(v);
export const money = (v) => (isNum(v) ? `$ ${Math.round(v).toLocaleString('en-US')}` : '-');
export const signedMoney = (v) => `$ ${v >= 0 ? '+' : '-'}${Math.abs(Math.round(v || 0)).toLocaleString('en-US')}`;
const price = (v) => (isNum(v) ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-');
const shares = (v) => (isNum(v) ? v.toLocaleString('en-US') : '-');
export const vcls = (v) => (isNum(v) && v > 0 ? 'pk-up' : isNum(v) && v < 0 ? 'pk-dn' : '');
const rateText = (v) => `${(Number(v) || 0) < 0 ? '-' : ''}${Math.abs((Number(v) || 0) * 100).toFixed(2)}%`;
const ratio = (v) => (isNum(v) ? `${(v * 100).toFixed(1)}<span class="wl-unit">%</span>` : '-');
function md(v) {
    const p = String(v || '').split('-');
    if (p.length !== 3) return v || '-';
    return `${+p[1]}/${+p[2]}(${wdOf(+p[0], +p[1] - 1, +p[2])})`;
}
export function ymdW(v, sep = '-') {
    const p = String(v || '').split('-');
    if (p.length !== 3) return '-';
    return `${p.join(sep)}(${wdOf(+p[0], +p[1] - 1, +p[2])})`;
}
export const typeColor = (type) => {
    if (type === 'crypto') return '#f3c60d';
    if (type === 'fund') return '#e6a23c';
    if (isUS(type)) return '#f56c6c';
    if (type === 'index' || type === 'currency') return '#919191';
    return '#409eff';
};
/** 漲跌幅（小數）：箭頭 + 百分比，超過 2% 加底色（同 watch-table / iKDx getPctBadgeStyle） */
export function pctHtml(p) {
    if (!isNum(p) || p === 0) return '<span class="wl-pct zero">0%</span>';
    const a = Math.abs(p * 100);
    const arrow = `<svg width="12" height="12" viewBox="0 0 12 12"><path d="${p > 0 ? 'M6 2l4 6H2z' : 'M6 10l4-6H2z'}" fill="currentColor"/></svg>`;
    return `<span class="wl-pct ${p > 0 ? 'pk-up' : 'pk-dn'}${a >= 2 ? ' big' : ''}${a >= 3 ? ' b7' : ''}">${arrow}${dec(`${a.toFixed(2)}%`, false, true)}</span>`;
}

/* ---------- 欄位：[標題, 寬度, 可排序] ---------- */
const NAME = ['名稱', 0, true];
const DIFF_C = {
    name: NAME,
    priceDiff: ['價差', 80, true],
    // 報酬率在 StockV 的 14px 字級下（如 208.00%、-23.57%）超過 iKDx 的 54px，會溢出欄位而不靠右；加寬到 66
    returnRate: ['報酬率', 66, true],
    marketValue: ['市值', 78, true],
    changePercent: ['漲跌幅', 71, true],
    // 區間漲跌幅（只在「目前」模式）。StockV 14px 字級下 "-12.34%" 比 iKDx 預設寬，同報酬率欄加寬
    change1M: ['1個月', 72, true],
    change3M: ['3個月', 72, true],
    changeYtd: ['今年以來', 88, true],
    change1Y: ['1年', 72, true],
    principal: ['本金', 78, true],
    lastPrice: ['現價', 60, true],
    avgCostPrice: ['成本價', 60, true],
    // 「12/16(三)」在 StockV 的 14px 字級下約 60px + 內距 6px，iKDx 的 56 會溢出而黏到時間欄；日期加寬到 70，時間欄 64 讓兩欄之間留出空隙
    lastPriceDate: ['日期', 70, true],
    lastPriceTime: ['時間', 64, false],
    totalShares: ['累積股數', 80, true],
    holdingRatio: ['持股比', 60, true],
    categoryRatio: ['股債金比', 68, true],
    recentChange: ['最近增減', 78, true],
    todayChange: ['今日增減', 78, true],
    detail: ['', 84, false],
    actions: ['', 156, false],
    sellPrice: ['賣價', 60, true],
    sellDate: ['賣出日期', DATE_W, true],
    soldShares: ['賣出股數', 70, true],
    action: ['', 64, false],
};
const DIFF_COLS = {
    now: ['name', 'priceDiff', 'returnRate', 'marketValue', 'changePercent', 'change1M', 'change3M', 'changeYtd', 'change1Y', 'principal', 'lastPrice', 'avgCostPrice', 'lastPriceDate', 'lastPriceTime', 'totalShares', 'holdingRatio', 'categoryRatio', 'recentChange', 'todayChange', 'detail', 'actions'],
    hist: ['name', 'priceDiff', 'returnRate', 'marketValue', 'principal', 'sellPrice', 'avgCostPrice', 'totalShares', 'sellDate', 'action'],
    all: ['name', 'priceDiff', 'returnRate', 'marketValue', 'changePercent', 'principal', 'lastPrice', 'avgCostPrice', 'lastPriceDate', 'lastPriceTime', 'totalShares', 'soldShares', 'sellPrice', 'sellDate', 'holdingRatio', 'categoryRatio', 'recentChange', 'todayChange', 'detail', 'actions'],
};
// 模式不同時標題 / 寬度不同的欄位
const DIFF_OVERRIDE = {
    hist: { totalShares: ['賣出股數', 70, true] },
    all: { totalShares: ['持有股數', 80, true], sellPrice: ['平均賣價', 80, true], sellDate: ['最近賣出', DATE_W, true] },
};
const DIV_C = {
    name: NAME,
    dividendIncome: ['股利所得', 90, true],
    receivedIncome: ['已領', 85, true],
    expectedIncome: ['預期', 85, true],
    cashDividend: ['現金股利', 80, true],
    totalShares: ['累積股數', 80, true],
    exDividendDate: ['除息日', DATE_W, true],
    paymentDate: ['發放日', DATE_W, true],
};
const DIV_COLS = {
    future: ['name', 'dividendIncome', 'cashDividend', 'totalShares', 'exDividendDate', 'paymentDate'],
    hist: ['name', 'dividendIncome', 'cashDividend', 'totalShares', 'paymentDate'],
    all: ['name', 'dividendIncome', 'receivedIncome', 'expectedIncome', 'cashDividend', 'totalShares', 'exDividendDate', 'paymentDate'],
};
const DIV_OVERRIDE = {
    future: { dividendIncome: ['股利所得', 85, true] },
    all: { cashDividend: ['累計現金股利', 104, true], exDividendDate: ['最近除息日', DATE_W, true], paymentDate: ['最近發放日', DATE_W, true] },
};
const colDef = (tab, mode, k) => (tab === 'diff' ? DIFF_OVERRIDE[mode]?.[k] || DIFF_C[k] : DIV_OVERRIDE[mode]?.[k] || DIV_C[k]);
const colsOf = (tab, mode) => (tab === 'diff' ? DIFF_COLS[mode] : DIV_COLS[mode]);

/* ---------- 排序 ---------- */
export const DEFAULT_SORT = { diff: { now: null, all: null, hist: { key: 'sellDate', dir: -1 } }, div: { all: { key: 'paymentDate', dir: -1 }, future: { key: 'paymentDate', dir: -1 }, hist: { key: 'paymentDate', dir: -1 } } };
/** 表頭點擊：換欄位時價差先降冪、股利先升冪（同 iKDx）→ 再點同欄位反向 → 再點取消排序（null = 不排序，回到自選清單的原順序；同自選列表的三段式） */
export function nextSort(tab, cur, key) {
    const first = tab === 'div' ? 1 : -1;
    if (cur?.key !== key) return { key, dir: first };
    if (cur.dir === first) return { key, dir: -first };
    return null;
}
export function sortRows(tab, rows, sort) {
    if (!sort?.key) return [...rows].sort((a, b) => (a.order ?? 1e12) - (b.order ?? 1e12));
    const k = tab === 'div' && sort.key === 'name' ? 'stockName' : sort.key;
    return [...rows].sort((a, b) => {
        let x = a[k],
            y = b[k];
        if (x == null && y == null) return 0;
        if (x == null) return 1; // 沒有值的排最後
        if (y == null) return -1;
        if (typeof x === 'string' || typeof y === 'string') return String(x).localeCompare(String(y), 'zh-Hant') * sort.dir;
        return (x - y) * sort.dir;
    });
}

/* ---------- 儲存格 ---------- */
function nameCell(r, rawName, withSig) {
    const name = tn(rawName);
    const s = { id: r.stockId || r.id, type: r.type };
    const sig = withSig && r.signalBadge ? signalBadgeHtml(r.signalBadge, 'wl-sig', 'data-pf="signal"') : '';
    return `<div class="wl-name">${logoHtml(s)}<span class="wl-nmw"><span class="wl-nm pf-link${nameWrapClass(name)}" data-pf="detail" style="color:${typeColor(r.type)}">${esc(name)}</span>${sig}</span></div>`;
}
function diffCell(k, r) {
    switch (k) {
        case 'name':
            return nameCell(r, r.name, true);
        case 'changePercent':
            return r.hasHolding === false ? '-' : pctHtml(r.changePercent);
        case 'principal':
            return `<span class="pf-blue">${money(r.principal)}</span>`;
        case 'marketValue':
            return money(r.marketValue);
        case 'priceDiff':
            return `<span class="pf-badge ${vcls(r.priceDiff)}">${money(r.priceDiff)}</span>`;
        case 'returnRate':
            return `<span class="${vcls(r.returnRate)}">${dec(rateText(r.returnRate), false, true)}</span>`;
        case 'change1M':
        case 'change3M':
        case 'changeYtd':
        case 'change1Y':
            return isNum(r[k]) ? `<span class="${vcls(r[k])}">${dec(rateText(r[k]), false, true)}</span>` : '-';
        case 'avgCostPrice':
            return `<span class="pf-blue">${dec(price(r.avgCostPrice))}</span>`;
        case 'lastPrice':
            return dec(price(r.lastPrice));
        case 'sellPrice':
            return dec(price(r.sellPrice));
        case 'lastPriceDate':
            return md(r.lastPriceDate);
        case 'lastPriceTime':
            return r.lastPriceTime ? r.lastPriceTime.slice(0, 5) : '-';
        case 'totalShares':
            return `${shares(r.totalShares)}<span class="wl-unit lbl">${t('股')}</span>`;
        case 'soldShares':
            return r.soldShares > 0 ? `${shares(r.soldShares)}<span class="wl-unit lbl">${t('股')}</span>` : '-';
        case 'sellDate':
            return r.sellDate ? ymdW(r.sellDate, '/') : '-';
        case 'holdingRatio':
        case 'categoryRatio':
            return ratio(r[k]);
        case 'recentChange':
        case 'todayChange':
            return `<span class="${vcls(r[k])}">${money(r[k])}</span>`;
        case 'detail':
            return r.hasHolding === false ? '' : `<button class="pf-chip hold" data-pf="holding">📋 ${t('持倉明細')}</button>`;
        case 'actions':
            return `<button class="pf-chip trade" data-pf="trade">📒 ${t('交易記錄')}</button><button class="pf-chip policy" data-pf="policy">🎯 ${t('策略')}</button>`;
        case 'action':
            return `<button class="pf-ib" data-pf="restore" title="${t('還原')}" aria-label="${t('還原')}">↺</button><button class="pf-ib del" data-pf="delete" title="${t('刪除')}" aria-label="${t('刪除')}">🗑</button>`;
    }
    return '';
}
function divCell(k, r) {
    switch (k) {
        case 'name':
            return nameCell(r, r.stockName, false);
        case 'exDividendDate':
        case 'paymentDate':
            return ymdW(r[k]);
        case 'cashDividend':
            return isNum(r.cashDividend) ? `$ ${r.cashDividend.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-';
        case 'totalShares':
            return `${shares(r.totalShares)}<span class="wl-unit lbl">${t('股')}</span>`;
        case 'receivedIncome':
        case 'expectedIncome':
            return r[k] > 0 ? `<span class="pf-divb">$ ${Math.round(r[k]).toLocaleString('en-US')}</span>` : '-';
        case 'dividendIncome':
            return `<span class="pf-divb">$ ${isNum(r.dividendIncome) ? Math.round(r.dividendIncome).toLocaleString('en-US') : '-'}</span>`;
    }
    return '';
}

/**
 * @param {'diff'|'div'} tab
 * @param {string} mode 子篩選
 * @param {object[]} rows 已排序的列
 * @param {{key:string|null, dir:number}|null} sort 目前生效的排序
 */
export function tableHtml(tab, mode, rows, sort) {
    const keys = colsOf(tab, mode);
    const width = (k) => (k === 'name' ? (wide.matches ? 240 : 76) : colDef(tab, mode, k)[1]);
    const PAD = 12; // 最右側的留白欄，讓表頭底色與列的分隔線延伸到卡片右邊框前
    const total = keys.reduce((n, k) => n + width(k), PAD);
    const cell = tab === 'diff' ? diffCell : divCell;
    const body = rows.length
        ? rows
              .map((r) => `<tr data-pfid="${esc(r.id)}" data-sid="${esc(r.stockId || r.id)}"${tab === 'diff' ? ` data-id="${esc(r.id)}"` : ''}>${keys.map((k) => `<td class="${k === 'name' ? 'nm' : ''}${['detail', 'actions', 'action'].includes(k) ? ' ac' : ''}">${cell(k, r)}</td>`).join('')}<td class="pf-pad"></td></tr>`)
              .join('')
        : `<tr class="pf-emptyrow"><td class="nm"></td><td colspan="${keys.length}">${t(tab === 'diff' ? (mode === 'hist' ? '還沒有賣出記錄' : '還沒有持股，可在卡片的「交易記錄」設定') : '目前沒有股利資料')}</td><td class="pf-pad"></td></tr>`;
    return `<div class="pk-tablewrap pf-tablewrap"><table class="pk-table pf-table" style="width:${total}px"><colgroup>${keys.map((k) => `<col style="width:${width(k)}px">`).join('')}<col style="width:${PAD}px"></colgroup><thead><tr>${keys
        .map((k) => {
            const [title, , sortable] = colDef(tab, mode, k);
            const on = sort?.key === k;
            return `<th${sortable ? ` data-pfsort="${k}"` : ''} class="${k === 'name' ? 'nm ' : ''}${on ? 'sorted' : ''}${sortable ? '' : ' ns'}">${esc(t(title)).replace('\n', '<br>')}${sortable ? `<i class="so">${on ? (sort.dir > 0 ? '▲' : '▼') : '⇅'}</i>` : ''}</th>`;
        })
        .join('')}<th class="pf-pad ns"></th></tr></thead><tbody>${body}</tbody></table></div>`;
}
