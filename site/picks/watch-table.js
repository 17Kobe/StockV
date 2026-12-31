/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 自選分頁的列表（表格）：欄位、寬度、數字格式、顏色全部照 iKDx 的 WatchList.vue。
import { esc, t, tn, fmtDay, signalBadgeHtml, logoHtml, nameWrapClass, nameLines } from './util.js';
import { isUS } from './data.js';
import { NEAR_YEAR, MEDAL_KEY, DROP_COLOR } from './watch.js';

const wide = matchMedia('(min-width:768px)');

// [key, 標題, 寬度, 可排序, 靠左（預設靠右）]
const C = {
    name: ['名稱', 0, true],
    changePercent: ['漲跌幅', 71, true],
    // 區間漲跌幅（只在「全」模式）
    change1M: ['1個月', 74, true],
    change3M: ['3個月', 74, true],
    changeYtd: ['今年以來', 88, true],
    change1Y: ['1年', 74, true],
    lastPrice: ['現價', 60, true],
    lastPriceDate: ['日期', 78, false],
    lastPriceTime: ['時間', 50, false],
    per: ['本益比', 60, true],
    roe: ['ROE', 55, true],
    eps: ['EPS', 55, true],
    dy: ['殖利率', 65, true],
    totalReturn: ['累積報酬率', 80, true],
    cagr: ['年化報酬率', 80, true],
    unitReturn: ['單位報酬率', 80, true],
    bestReturn: ['最佳報酬率', 80, true],
    worstReturn: ['最差報酬率', 80, true],
    annualBuyCount: ['年化買進次數', 90, true],
    annualSellCount: ['年化賣出次數', 90, true],
    leftScore: ['左側分數', 72, true],
    leftDropType: ['跌勢', 78, false],
    leftK: ['週K值', 70, true],
    avgAnnualUpside: ['平均年漲幅', 80, true],
    nearUpside: [`${NEAR_YEAR} 漲幅`, 80, true],
    upside: ['目標漲幅', 80, true],
    targetMid: ['目標', 88, true],
    targetRange: ['目標區間', 120, false],
    targetPe: ['目標 P/E', 75, false],
    targetEps: ['預估 EPS', 110, false],
};
const POLICY = ['totalReturn', 'cagr', 'unitReturn', 'bestReturn', 'worstReturn', 'annualBuyCount', 'annualSellCount'];
const BASE = ['name', 'changePercent', 'lastPrice', 'lastPriceDate', 'lastPriceTime', 'change1M', 'change3M', 'changeYtd', 'change1Y', 'per', 'roe', 'eps', 'dy', ...POLICY];
const MODE_COLS = {
    all: BASE,
    left: ['name', 'leftScore', 'leftDropType', 'leftK', 'changePercent', 'lastPrice', 'lastPriceDate', 'lastPriceTime', 'per', 'roe', 'eps', 'dy', ...POLICY],
    long: ['name', 'avgAnnualUpside', 'lastPrice', 'targetMid', 'upside', 'nearUpside', 'targetRange', 'targetPe', 'targetEps', 'changePercent', 'lastPriceDate', 'lastPriceTime', 'per', 'roe', 'eps', 'dy'],
};
const MEDAL_EXTRA = 18; // 獎牌圖示佔的欄寬

/** 欄位是否可排序、是否用名稱（文字）排序；給 ui.js 處理表頭點擊用 */
export const colInfo = (k) => (C[k] ? { sortable: C[k][2], text: k === 'name' } : null);

/* ---------- 格式 ---------- */
// DecimalText：小數點與小數位縮小；尾端 % / 萬 可選擇縮小
function dec(text, shrinkDec = true, shrinkUnit = false) {
    const m = /^(.*?\d)(\.\d+)(.*)$/s.exec(text);
    const unit = (tail) => (shrinkUnit ? tail.replace(/([%萬]+)/g, '<small class="u">$1</small>') : tail);
    if (m) return `${m[1]}${shrinkDec ? `<small class="d">${m[2]}</small>` : m[2]}${unit(m[3])}`;
    const n = /^(.*\d)(\D*)$/s.exec(text);
    return n ? `${n[1]}${unit(n[2])}` : text;
}
const fix2 = (v) => (typeof v === 'number' && !isNaN(v) ? v.toFixed(2) : '');
const pctUnit = '<span class="wl-unit">%</span>';
const typeColor = (type) => {
    if (type === 'crypto') return '#f3c60d';
    if (type === 'fund') return '#e6a23c';
    if (isUS(type)) return '#f56c6c';
    if (type === 'index' || type === 'currency') return '#919191';
    return '#409eff';
};
const tgtPrice = (v) => (typeof v === 'number' && !isNaN(v) ? v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 0 : 2 }) : '-');
const upsideText = (v) => `${v >= 0 ? '+' : '-'}${Math.abs(v * 100).toFixed(1)}`;
const upCls = (v) => (v > 0 ? 'pk-up' : v < 0 ? 'pk-dn' : '');
const stat = (v, unit) => (typeof v === 'number' && !isNaN(v) ? `${dec(v.toFixed(2))}${unit}` : '');
const count = (v) => (typeof v === 'number' && !isNaN(v) && v > 0 ? `${dec(v.toFixed(2))}<span class="wl-unit lbl">${t('次/年')}</span>` : '');

function cell(k, r, medal, longYear) {
    const med = medal ? `<span class="wl-medal">${medal}</span>` : '';
    switch (k) {
        case 'name': {
            const sig = r.s.signalBadge ? signalBadgeHtml(r.s.signalBadge, 'wl-sig', 'data-act="signal"') : '';
            // 套用統一的名稱換行規則（stock-name-line-breaks.js）；沒有規則時就只有一行，由 CSS 自動折行
            const nm = nameLines(r.id, r.name).map((x) => `<span class="wl-ln">${esc(x)}</span>`).join('');
            return `<div class="wl-name">${logoHtml(r.s)}<span class="wl-nmw"><span class="wl-nm${nameWrapClass(tn(r.name))}" style="color:${typeColor(r.type)}">${nm}</span>${sig}</span></div>`;
        }
        case 'changePercent': {
            const p = r.changePercent;
            if (typeof p !== 'number' || isNaN(p) || p === 0) return `${med}<span class="wl-pct zero">0.00%</span>`;
            const a = Math.abs(p);
            const arrow = `<svg width="12" height="12" viewBox="0 0 12 12"><path d="${p > 0 ? 'M6 2l4 6H2z' : 'M6 10l4-6H2z'}" fill="currentColor"/></svg>`;
            return `${med}<span class="wl-pct ${p > 0 ? 'pk-up' : 'pk-dn'}${a >= 2 ? ' big' : ''}${a >= 3 ? ' b7' : ''}">${arrow}${dec(`${a.toFixed(2)}%`, false, true)}</span>`;
        }
        case 'lastPrice':
            return typeof r.lastPrice === 'number' ? dec(r.lastPrice.toFixed(2)) : '-';
        case 'lastPriceDate':
            return fmtDay(r.s.lastPriceDate) || '-';
        case 'lastPriceTime':
            return r.s.lastPriceTime ? r.s.lastPriceTime.slice(0, 5) : '-';
        case 'eps':
        case 'per':
        case 'roe':
            return fix2(r[k]) ? dec(fix2(r[k])) : '';
        case 'dy':
            return fix2(r.dy) ? `${dec(fix2(r.dy))}${pctUnit}` : '';
        case 'totalReturn':
        case 'cagr':
        case 'unitReturn':
        case 'bestReturn':
        case 'worstReturn':
            return stat(r[k], pctUnit);
        case 'annualBuyCount':
        case 'annualSellCount':
            return count(r[k]);
        case 'leftScore':
            return typeof r.leftScore === 'number' ? `${med}<span class="wl-score">${r.leftScore}</span><span class="wl-unit lbl">${t('分')}</span>` : '-';
        case 'leftDropType':
            return r.leftDropType ? `<span style="color:${DROP_COLOR[r.leftDropType] || '#60a5fa'};font-weight:600">${t(r.leftDropType)}</span>` : '-';
        case 'leftK':
            return typeof r.leftK === 'number' ? `${dec(r.leftK.toFixed(1))}<span class="wl-unit lbl">/${r.leftKThreshold}</span>` : '-';
        case 'upside':
        case 'avgAnnualUpside':
        case 'nearUpside':
        case 'change1M':
        case 'change3M':
        case 'changeYtd':
        case 'change1Y':
            return typeof r[k] === 'number' ? `${med}<span class="${upCls(r[k])}" style="font-weight:600">${upsideText(r[k])}${pctUnit}</span>` : '-';
        case 'targetMid':
            return typeof r.targetMid === 'number'
                ? `${r.targetYear && r.targetYear !== longYear ? `<span class="wl-unit lbl wl-yr" title="${t('{y} 年目標', { y: r.targetYear })}">'${String(r.targetYear).slice(-2)}</span>` : ''}<span class="wl-mid">${tgtPrice(r.targetMid)}</span>`
                : '-';
        case 'targetRange':
            return typeof r.targetMid === 'number' ? `<span class="wl-range">${tgtPrice(r.targetLow)}<span class="wl-sep">~</span>${tgtPrice(r.targetHigh)}</span>` : '-';
        case 'targetPe':
        case 'targetEps':
            return esc(r[k] || '-');
    }
    return '';
}

/**
 * @param {object[]} rows  已排序的列
 * @param {'all'|'left'|'long'} mode
 * @param {{key:string|null, dir:number}} sort  目前實際生效的排序（含預設）
 * @param {Map<string,string>} medals  id → 🥇🥈🥉
 */
export function tableHtml(rows, mode, sort, medals) {
    const longYear = rows.filter((r) => r.upside != null).sort((a, b) => b.upside - a.upside)[0]?.targetYear ?? new Date().getFullYear() + 4;
    const mk = MEDAL_KEY[mode];
    const keys = MODE_COLS[mode];
    const width = (k) => (k === 'name' ? (wide.matches ? 240 : 88) : C[k][1]) + (k === mk ? MEDAL_EXTRA : 0);
    const title = (k) => (k === 'upside' ? t('{y} 漲幅', { y: longYear }) : k === 'nearUpside' ? t('{y} 漲幅', { y: NEAR_YEAR }) : k === 'targetMid' ? t('{y} 目標', { y: longYear }) : t(C[k][0]));
    const total = keys.reduce((n, k) => n + width(k), 0);
    return `<div class="pk-tablewrap"><table class="pk-table" style="width:${total}px"><colgroup>${keys.map((k) => `<col style="width:${width(k)}px">`).join('')}</colgroup><thead><tr>${keys
        .map((k) => {
            const sortable = C[k][2];
            const on = sort.key === k;
            return `<th${sortable ? ` data-sort="${k}"` : ''} class="${k === 'name' ? 'nm ' : ''}${on ? 'sorted' : ''}${sortable ? '' : ' ns'}">${title(k)}${sortable ? `<i class="so">${on ? (sort.dir > 0 ? '▲' : '▼') : '⇅'}</i>` : ''}</th>`;
        })
        .join('')}</tr></thead><tbody>${rows
        .map((r) => `<tr data-id="${esc(r.id)}"${r.s._busy ? ' class="busy"' : ''}>${keys.map((k) => `<td class="${k === 'name' ? 'nm' : ''}"${k === 'name' ? '' : ` data-fk="${esc(r.id)}|${k}" data-fv="${typeof r[k] === 'number' ? r[k] : ''}"${k === 'lastPrice' || k === 'changePercent' ? ' data-fp' : ''}`}>${cell(k, r, k === mk ? medals.get(r.id) : '', longYear)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table></div>`;
}
