/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// EPS 對話框（移植 iKDx src/components/stock/DialogEps.vue）
// 季 EPS / 4 季 EPS / 股價走勢、營收 & 利率趨勢、最新月（季）營收、年度營收、統計與可編輯的 EPS 表格。
// iKDx 的編輯會寫回 IndexedDB stock-data 並重算指標；這裡改存在 localStorage（LS：ikx-eps-edits:<id>），
// 開啟時套用到 data.eps，統計值用 calc-stats-worker 的 calcSingleMeticData 重算（不改動 store）。
import { openView, embedView, useCss, makeChart, confirmBox } from './shell.js';
import { loadChart, dayjs } from '../libs/chart-lib.js';
import * as store from '../store.js';
import { esc, isDark, toast, LS, tn, t } from '../util.js';

useCss('./eps.css');

export function open(stockId, opts = {}) {
    const name = tn(store.get(stockId)?.name ?? '');
    return openView({
        title: `${name} - EPS`,
        variant: 'dialog',
        size: 'xl', // 電腦版：表格 / 統計放右欄（見 shell.css），一個畫面看完
        render: (body, api) => render(body, api, stockId, opts),
        onClose: opts.onClose,
    });
}

export function mount(container, stockId, opts = {}) {
    return embedView(container, { render: (body, api) => render(body, api, stockId, opts) });
}

/* ---------- 本機編輯（取代 iKDx 的 update-eps 寫回） ---------- */
const editKey = (id) => `ikx-eps-edits:${id}`;
const loadEdits = (id) => {
    const e = LS.get(editKey(id), null);
    return { set: e?.set && typeof e.set === 'object' ? e.set : {}, del: Array.isArray(e?.del) ? e.del : [] };
};
function applyEdits(eps, edits) {
    const del = new Set(edits.del);
    const out = (Array.isArray(eps) ? eps : []).filter((r) => Array.isArray(r) && !del.has(r[0]) && !(r[0] in edits.set));
    for (const [d, v] of Object.entries(edits.set)) out.push([d, v]);
    return out.sort((a, b) => dayjs(a[0]).valueOf() - dayjs(b[0]).valueOf());
}

/* ---------- 計算（照 iKDx） ---------- */
const quarterOf = (d) => Math.ceil((d.month() + 1) / 3);

function formatRevenueInBillion(value, isUsd = false) {
    if (typeof value !== 'number' || Number.isNaN(value)) return '-';
    const n = (value / 100000000).toLocaleString('zh-TW', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return isUsd ? t('{n}億美元', { n }) : t('{n}億', { n });
}

function calculatePercentChange(cur, prev) {
    if (typeof cur !== 'number' || typeof prev !== 'number' || Number.isNaN(cur) || Number.isNaN(prev) || prev === 0) return null;
    return ((cur - prev) / Math.abs(prev)) * 100;
}

const getRevenueChangeClass = (v) => (v == null ? 'neutral' : v > 0 ? 'positive' : v < 0 ? 'negative' : 'neutral');

function cleanRevenue(raw) {
    const arr = Array.isArray(raw) ? raw : [];
    const valid = arr.filter((r) => Array.isArray(r) && typeof r[0] === 'string' && typeof r[1] === 'number');
    valid.sort((a, b) => a[0].localeCompare(b[0]));
    return valid;
}

/** 最新營收摘要（台股月：同比/環比；美股季：同比/季比） */
function latestRevenueStats(revenue, isQuarterly) {
    if (!revenue.length) return null;
    const [latestDate, latestRevenue] = revenue[revenue.length - 1];
    if (isQuarterly) {
        const idx = revenue.length - 1;
        const prevQ = idx - 1 >= 0 ? revenue[idx - 1][1] : null;
        const prevY = idx - 4 >= 0 ? revenue[idx - 4][1] : null;
        const qoq = calculatePercentChange(latestRevenue, prevQ);
        const yoy = calculatePercentChange(latestRevenue, prevY);
        const d = dayjs(latestDate);
        return {
            title: t('最新季營收'),
            label: `${d.year()} Q${quarterOf(d)}`,
            revenue: formatRevenueInBillion(latestRevenue, true),
            yoy: yoy != null ? `${yoy.toFixed(2)}%` : '-',
            mom: qoq != null ? `${qoq.toFixed(2)}%` : '-',
            momLabel: t('季比'),
            yoyClass: getRevenueChangeClass(yoy),
            momClass: getRevenueChangeClass(qoq),
        };
    }
    const m = dayjs(latestDate, 'YYYY-MM');
    const map = new Map(revenue);
    const mom = calculatePercentChange(latestRevenue, map.get(m.subtract(1, 'month').format('YYYY-MM')));
    const yoy = calculatePercentChange(latestRevenue, map.get(m.subtract(1, 'year').format('YYYY-MM')));
    return {
        title: t('最新月營收'),
        label: m.format('YYYY/MM'),
        revenue: formatRevenueInBillion(latestRevenue, false),
        yoy: yoy != null ? `${yoy.toFixed(2)}%` : '-',
        mom: mom != null ? `${mom.toFixed(2)}%` : '-',
        momLabel: t('環比'),
        yoyClass: getRevenueChangeClass(yoy),
        momClass: getRevenueChangeClass(mom),
    };
}

/** 年度營收（近 5 年，新到舊） */
function yearlyRevenue(revenue, isQuarterly) {
    if (!revenue.length) return [];
    const cur = dayjs().year();
    const out = [];
    for (let i = 0; i < 5; i++) {
        const year = cur - i;
        let sum = 0;
        let has = false;
        for (const [date, value] of revenue) {
            const d = isQuarterly ? dayjs(date) : dayjs(date, 'YYYY-MM');
            if (d.year() === year) {
                sum += value;
                has = true;
            }
        }
        if (has) out.push({ year, revenue: isQuarterly ? t('{n}億美元', { n: Math.round(sum / 100000000).toLocaleString() }) : t('{n}億', { n: Math.round(sum / 100000000).toLocaleString() }) });
    }
    return out;
}

/** EPS 圖：季 EPS、4 季 EPS（Q4 與最新一季的四季加總）、當時股價 */
function buildEpsChartData(eps, weekly, dark) {
    const empty = { labels: [], datasets: [] };
    if (!eps?.length) return empty;
    const sorted = [...eps].sort((a, b) => dayjs(a[0]).valueOf() - dayjs(b[0]).valueOf());
    const fiveYearsAgo = dayjs().subtract(5, 'year');
    const weeklyPriceMap = new Map();
    for (const row of weekly) {
        if (!row || !row[0]) continue;
        weeklyPriceMap.set(row[0], row[4]);
    }
    const weeklyDays = [...weeklyPriceMap.entries()].map(([d, c]) => [dayjs(d), c]);

    const quarterlyPoints = [];
    for (const [date, value] of sorted) {
        const d = dayjs(date);
        if (d.isBefore(fiveYearsAgo)) continue;
        // 找 epsDate 之前（含）最接近的一週收盤價
        let price = null;
        let minDiff = Infinity;
        for (const [wd, wc] of weeklyDays) {
            const diff = d.diff(wd, 'day');
            if (diff >= 0 && diff < minDiff) {
                minDiff = diff;
                price = wc;
            }
        }
        quarterlyPoints.push({ date, eps: value, price });
    }

    const yearlyPoints = [];
    const firstMonth = dayjs(sorted[0][0]).month() + 1;
    const isUSTW = [1, 4, 7, 10].includes(firstMonth); // 美股用 1, 4, 7, 10
    for (let i = sorted.length - 1; i >= 3; i--) {
        const d = dayjs(sorted[i][0]);
        if (d.isBefore(fiveYearsAgo)) continue;
        const month = d.month() + 1;
        const isQ4 = isUSTW ? month === 10 : month === 12;
        if (isQ4 || i === sorted.length - 1) {
            const sum = sorted.slice(i - 3, i + 1).reduce((s, r) => s + (r[1] || 0), 0);
            yearlyPoints.push({ date: sorted[i][0], eps: sum });
        }
    }
    yearlyPoints.reverse();
    if (quarterlyPoints.length < 4) return empty;

    const labels = quarterlyPoints.map((p) => p.date);
    const yearlyData = labels.map((l) => yearlyPoints.find((p) => p.date === l)?.eps ?? null);
    return {
        labels,
        datasets: [
            {
                label: t('4季EPS'),
                data: yearlyData,
                borderColor: 'rgba(66, 165, 245, 1)',
                backgroundColor: 'rgba(66, 165, 245, 0.2)',
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 6,
                pointBackgroundColor: 'rgba(66, 165, 245, 1)',
                spanGaps: true,
                yAxisID: 'y',
            },
            {
                label: t('季EPS'),
                data: quarterlyPoints.map((p) => p.eps),
                borderColor: 'rgba(81, 207, 102, 1)',
                backgroundColor: 'rgba(81, 207, 102, 0.2)',
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 4,
                pointBackgroundColor: 'rgba(81, 207, 102, 1)',
                yAxisID: 'y',
            },
            {
                label: t('股價'),
                data: quarterlyPoints.map((p) => p.price),
                borderColor: dark ? '#ffffff' : '#333333',
                backgroundColor: 'transparent',
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 0,
                yAxisID: 'y1',
            },
        ],
    };
}

/** x 軸只在年份切換點標年份（首筆若緊接著又換年就讓給下一個） */
function yearTick(getLabels) {
    return function (value, index) {
        const labels = getLabels();
        if (!labels[index]) return '';
        const date = dayjs(labels[index]);
        if (!date.isValid()) return '';
        const prev = index > 0 ? dayjs(labels[index - 1]) : null;
        const prevYear = prev && prev.isValid() ? prev.year() : null;
        if (date.year() === prevYear) return '';
        const MIN_GAP = 3;
        for (let j = index + 1; j <= Math.min(labels.length - 1, index + MIN_GAP); j++) {
            const dj = dayjs(labels[j]);
            if (!labels[j] || !dj.isValid()) continue;
            const pj = dayjs(labels[j - 1]);
            if (dj.year() !== (pj.isValid() ? pj.year() : null)) return '';
        }
        return date.year();
    };
}

function epsChartOptions(dark, getLabels) {
    return {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
            legend: { display: true, position: 'top', labels: { color: dark ? '#ccc' : '#333', font: { size: 12 }, boxWidth: 12, padding: 6 } },
            datalabels: { display: false },
            tooltip: {
                backgroundColor: dark ? 'rgba(30,30,30,0.95)' : 'rgba(255,255,255,0.95)',
                titleColor: dark ? '#fff' : '#333',
                bodyColor: dark ? '#ccc' : '#555',
                borderColor: dark ? '#555' : '#ddd',
                borderWidth: 1,
                padding: 10,
                callbacks: {
                    title: (items) => {
                        const orig = getLabels()[items[0]?.dataIndex];
                        if (!orig) return '';
                        const d = dayjs(orig);
                        return d.isValid() ? d.format('YYYY-MM-DD') : orig;
                    },
                    label: (ctx) => {
                        const label = ctx.dataset.label;
                        const value = ctx.parsed.y;
                        if (value == null) return null;
                        if (label === t('季EPS')) return t('季EPS: {v} 元', { v: value.toFixed(2) });
                        // iKDx 這裡比對的是舊名稱「年度EPS」，4季EPS 會被當成股價；改成目前的 label
                        if (label === t('4季EPS')) return t('4季EPS: {v} 元', { v: value.toFixed(2) });
                        return t('股價: {v}', { v: value.toFixed(2) });
                    },
                },
            },
        },
        scales: {
            x: { type: 'category', ticks: { color: '#888', maxRotation: 0, autoSkip: false, callback: yearTick(getLabels) }, grid: { display: false } },
            y: {
                type: 'linear',
                position: 'left',
                title: { display: true, text: t('EPS (元)'), color: 'rgba(81, 207, 102, 0.8)', font: { size: 12 } },
                ticks: { font: { size: 12 }, color: 'rgba(81, 207, 102, 0.8)', callback: (v) => v.toFixed(1) },
                grid: { color: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' },
            },
            y1: {
                type: 'linear',
                position: 'right',
                title: { display: true, text: t('股價'), color: dark ? '#888' : '#666', font: { size: 12 } },
                ticks: { font: { size: 12 }, color: dark ? '#888' : '#666' },
                grid: { display: false },
            },
        },
    };
}

/** 營收 & 利率：台股月營收 + 季毛利率/淨利率依季對應；美股季營收依 fiscalDateEnding 對齊 */
function buildRevenueChartData(revenue, gross, net, isQuarterly) {
    const threeYearsAgo = dayjs().subtract(3, 'year');
    const parse = (date) => (isQuarterly ? dayjs(date) : dayjs(date, 'YYYY-MM'));
    const sortedRevenue = revenue.filter(([date]) => parse(date).isAfter(threeYearsAgo));
    const prep = (arr) =>
        [...(Array.isArray(arr) ? arr : [])]
            .filter((r) => Array.isArray(r) && dayjs(r[0]).isAfter(threeYearsAgo))
            .sort((a, b) => dayjs(a[0]).valueOf() - dayjs(b[0]).valueOf());
    const sortedGross = prep(gross);
    const sortedNet = prep(net);
    if (!sortedRevenue.length) return { labels: [], datasets: [] };

    const labels = sortedRevenue.map(([d]) => d);
    let grossByLabel;
    let netByLabel;
    if (isQuarterly) {
        const gm = new Map(sortedGross);
        const nm = new Map(sortedNet);
        grossByLabel = labels.map((d) => gm.get(d) ?? null);
        netByLabel = labels.map((d) => nm.get(d) ?? null);
    } else {
        const qKey = (d) => `${d.year()}-Q${quarterOf(d)}`;
        const gm = new Map(sortedGross.map(([d, v]) => [qKey(dayjs(d)), v]));
        const nm = new Map(sortedNet.map(([d, v]) => [qKey(dayjs(d)), v]));
        grossByLabel = labels.map((d) => gm.get(qKey(dayjs(d, 'YYYY-MM'))) ?? null);
        netByLabel = labels.map((d) => nm.get(qKey(dayjs(d, 'YYYY-MM'))) ?? null);
    }
    return {
        labels,
        datasets: [
            {
                type: 'line',
                label: t('毛利率(%)'),
                data: grossByLabel,
                borderColor: 'rgba(81, 207, 102, 1)',
                backgroundColor: 'transparent',
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 0,
                spanGaps: true,
                yAxisID: 'y1',
                order: 1,
            },
            {
                type: 'line',
                label: t('淨利率(%)'),
                data: netByLabel,
                borderColor: 'rgba(255, 167, 38, 1)',
                backgroundColor: 'transparent',
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 0,
                spanGaps: true,
                yAxisID: 'y1',
                order: 0,
            },
            {
                type: 'bar',
                label: isQuarterly ? t('季營收(億美元)') : t('月營收(億)'),
                data: sortedRevenue.map(([, v]) => Number((v / 100000000).toFixed(2))),
                backgroundColor: 'rgba(100, 181, 246, 0.6)',
                borderColor: 'rgba(100, 181, 246, 1)',
                borderWidth: 1,
                yAxisID: 'y',
                order: 2,
            },
        ],
    };
}

function revenueChartOptions(dark, isQuarterly, getLabels) {
    const barLabel = isQuarterly ? t('季營收(億美元)') : t('月營收(億)');
    return {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
            legend: { display: true, position: 'top', labels: { color: dark ? '#ccc' : '#333', font: { size: 12 }, boxWidth: 10, padding: 4 } },
            datalabels: { display: false },
            tooltip: {
                backgroundColor: dark ? 'rgba(30,30,30,0.95)' : 'rgba(255,255,255,0.95)',
                titleColor: dark ? '#fff' : '#333',
                bodyColor: dark ? '#ccc' : '#555',
                borderColor: dark ? '#555' : '#ddd',
                borderWidth: 1,
                padding: 8,
                callbacks: {
                    title: (items) => {
                        const orig = getLabels()[items[0]?.dataIndex];
                        if (!orig) return '';
                        if (isQuarterly) {
                            const d = dayjs(orig);
                            return `${d.year()} Q${quarterOf(d)} (${d.format('YYYY-MM-DD')})`;
                        }
                        return dayjs(orig).format('YYYY-MM');
                    },
                    label: (ctx) => {
                        const value = ctx.parsed.y;
                        if (value === null) return null;
                        if (ctx.dataset.label === barLabel) return isQuarterly ? t('營收: {v} 億美元', { v: value?.toFixed(2) }) : t('營收: {v} 億', { v: value?.toFixed(2) });
                        return `${ctx.dataset.label}: ${value?.toFixed(2)}%`;
                    },
                },
            },
        },
        scales: {
            x: {
                type: 'category',
                ticks: {
                    color: dark ? '#888' : '#666',
                    maxRotation: 0,
                    font: { size: 12 },
                    autoSkip: false,
                    callback(value, index) {
                        const labels = getLabels();
                        if (!labels[index]) return '';
                        const date = dayjs(labels[index]);
                        if (isQuarterly) {
                            // 美股：只在該年 Q1（1~3 月）且同年最早那筆標年份
                            if (date.month() > 2) return '';
                            const y = date.year();
                            for (let i = 0; i < index; i++) if (dayjs(labels[i]).year() === y) return '';
                            return String(y);
                        }
                        return date.month() === 0 ? date.format('YYYY') : '';
                    },
                },
                grid: { display: false },
            },
            y: {
                type: 'linear',
                position: 'left',
                title: { display: true, text: isQuarterly ? t('營收(億美元)') : t('營收(億)'), color: 'rgba(100, 181, 246, 0.8)', font: { size: 12 } },
                ticks: { color: 'rgba(100, 181, 246, 0.8)', font: { size: 12 } },
                grid: { color: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' },
            },
            y1: {
                type: 'linear',
                position: 'right',
                title: { display: true, text: t('利率(%)'), color: 'rgba(81, 207, 102, 0.8)', font: { size: 12 } },
                ticks: { color: 'rgba(81, 207, 102, 0.8)', font: { size: 12 }, callback: (v) => v + '%' },
                grid: { display: false },
            },
        },
    };
}

/** 表格（新到舊）：累積 EPS（Q1 到當季）、YOY（去年同季） */
function buildTable(eps) {
    if (!eps?.length) return [];
    const sorted = [...eps].sort((a, b) => dayjs(a[0]).valueOf() - dayjs(b[0]).valueOf());
    const map = new Map();
    for (const [date, value] of sorted) {
        const d = dayjs(date);
        map.set(`${d.year()}-Q${quarterOf(d)}`, { value });
    }
    let prevYear = null;
    return sorted.reverse().map(([date, value]) => {
        const d = dayjs(date);
        const year = d.year();
        const quarter = quarterOf(d);
        let cumulative = 0;
        for (let q = 1; q <= quarter; q++) {
            const it = map.get(`${year}-Q${q}`);
            if (it?.value != null) cumulative += it.value;
        }
        const ly = map.get(`${year - 1}-Q${quarter}`);
        const yoy = ly?.value ? ((value - ly.value) / Math.abs(ly.value)) * 100 : null;
        const isYearStart = prevYear !== null && prevYear !== year;
        prevYear = year;
        return {
            date: d.format('YYYY-MM-DD'),
            value: value != null ? value.toFixed(2) : '-',
            epsClass: value > 0 ? 'positive' : value < 0 ? 'negative' : '',
            cumulative: cumulative != null && cumulative !== 0 ? cumulative.toFixed(2) : '-',
            yoy: yoy != null ? yoy.toFixed(2) : '-',
            yoyClass: yoy > 0 ? 'positive' : yoy < 0 ? 'negative' : '',
            isYearStart,
        };
    });
}

/** 依最近 4 筆的平均間隔預測下一季發布日 */
function predictNextQuarterDate(eps) {
    if (!eps?.length) return dayjs().format('YYYY-MM-DD');
    const recent = [...eps].sort((a, b) => dayjs(b[0]).valueOf() - dayjs(a[0]).valueOf()).slice(0, 4);
    let total = 0;
    let count = 0;
    for (let i = 0; i < recent.length - 1; i++) {
        total += dayjs(recent[i][0]).diff(dayjs(recent[i + 1][0]), 'day');
        count++;
    }
    const avg = count > 0 ? Math.round(total / count) : 90;
    return dayjs(recent[0][0]).add(avg, 'day').format('YYYY-MM-DD');
}

/* ---------- 畫面 ---------- */
const fx = (v) => (v != null && typeof v === 'number' ? v.toFixed(2) : null);
function statPair(key, label, v, cls = '', unit = t(' 元')) {
    const s = fx(v);
    return `<span class="stats-label left" data-k="${key}">${label}</span><span class="stats-value ${cls} right" data-k="${key}"><span style="font-size: 14px">${s ?? '-'}</span>${s != null ? `<span style="font-size: 12px">${unit}</span>` : ''}</span>`;
}

function statsHtml(m) {
    m = m || {};
    return `<div class="stats-row">${statPair('last', t('最新 EPS：'), m.last, 'highlight-yellow')}<span class="stats-label left"></span><span class="stats-value"></span></div>
      <div class="stats-row">${statPair('median', t('近 5 年 中位數：'), m.median)}${statPair('max', t('近 5 年 最大：'), m.max)}</div>
      <div class="stats-row">${statPair('mean', t('近 5 年 平均：'), m.mean)}${statPair('min', t('近 5 年 最小：'), m.min)}</div>
      <div class="stats-row">${statPair('value', t('累積 EPS：'), m.value, 'highlight')}${statPair('t4q', t('近四季 EPS：'), m.trailing4q, 'highlight-yellow')}</div>`;
}

async function render(body, api, stockId, opts) {
    body.innerHTML = `<div class="ikx-eps"><div class="chart-section eps-chart"><div class="loading">${t('載入中...')}</div></div></div>`;
    await loadChart();
    let stock = await store.getIkdxStock(stockId);
    if (!body.isConnected) return;
    const root = body.querySelector('.ikx-eps');
    if (!stock) {
        root.innerHTML = `<div class="no-data" style="padding:24px">${t('找不到這檔股票')}</div>`;
        return;
    }
    const dark = api.dark ?? isDark();
    const charts = [];
    let unsub = null;
    let destroyed = false;

    // 狀態
    let edits = loadEdits(stockId);
    let epsData = [];
    let metricEps = {};
    let editingRow = null; // null | 'new' | 原日期
    let isAdding = false;
    let editForm = { date: '', value: 0 };
    let epsChart = null;
    let epsLabels = [];
    let revLabels = [];

    const hasEdits = () => Object.keys(edits.set).length > 0 || edits.del.length > 0;

    async function computeMetric() {
        if (!hasEdits()) return stock.metric?.eps ?? {};
        try {
            const d = stock.data || {};
            const r = await store.runTask('stats', 'calcSingleMeticData', {
                stock: { id: stock.id, type: stock.type, lastPrice: stock.lastPrice, data: { eps: epsData, roe: d.roe, dividend: d.dividend, daily: d.daily || [], weekly: d.weekly || [] } },
            });
            if (r?.success && r.data?.eps) return r.data.eps;
        } catch (e) {
            console.warn('[eps] 重算指標失敗', e);
        }
        return stock.metric?.eps ?? {};
    }

    async function loadState() {
        epsData = applyEdits(stock.data?.eps || [], edits);
        metricEps = await computeMetric();
    }
    await loadState();
    if (!body.isConnected) return;

    const d = stock.data || {};
    const weekly = Array.isArray(d.weekly) ? d.weekly : [];
    const revenue = cleanRevenue(d.revenue);
    const isQuarterly = typeof revenue[0]?.[0] === 'string' && revenue[0][0].length > 7;
    const gross = d.gross_margin || [];
    const net = d.net_margin || [];
    const showRevChart = revenue.length > 0 || gross.length > 0 || net.length > 0;
    const revStats = latestRevenueStats(revenue, isQuarterly);
    const yearly = yearlyRevenue(revenue, isQuarterly);

    const epsCd = buildEpsChartData(epsData, weekly, dark);
    const revCd = buildRevenueChartData(revenue, gross, net, isQuarterly);
    epsLabels = epsCd.labels;
    revLabels = revCd.labels;

    root.classList.toggle('has-rev-chart', showRevChart);
    root.innerHTML = `
      <div class="chart-section eps-chart">${epsCd.datasets.length ? '<canvas></canvas>' : `<div class="no-data">${t('暫無足夠資料繪製圖表')}</div>`}</div>
      <div class="scrollable-content">
        ${
            showRevChart
                ? `<div class="chart-section revenue-chart"><div class="chart-title">${t('營收 & 利率趨勢')}</div>${revCd.datasets.length ? '<canvas></canvas>' : `<div class="no-data">${t('暫無營收或利率資料')}</div>`}</div>`
                : ''
        }
        ${
            yearly.length
                ? `<div class="revenue-stats-section">
              ${
                  revStats
                      ? `<div class="monthly-revenue-summary">
                  <div class="monthly-revenue-main">
                    <span class="monthly-revenue-label">${revStats.title}</span>
                    <span class="monthly-revenue-date">${esc(revStats.label)}</span>
                    <span class="monthly-revenue-value">${esc(revStats.revenue)}</span>
                  </div>
                  <div class="monthly-revenue-metrics">
                    <div class="monthly-revenue-metric"><span class="metric-label">${t('同比')}</span><span class="metric-value ${revStats.yoyClass}">${revStats.yoy}</span></div>
                    <div class="monthly-revenue-metric"><span class="metric-label">${revStats.momLabel}</span><span class="metric-value ${revStats.momClass}">${revStats.mom}</span></div>
                  </div>
                </div>`
                      : ''
              }
              <div class="revenue-header"><span class="revenue-title">${isQuarterly ? t('年度營收 (億美元)') : t('年度營收 (億元)')}</span></div>
              <div class="revenue-info">${t('營收金額，數值越高代表公司營運越穩健。')}</div>
              <div class="revenue-list">${yearly.map((it) => `<div class="revenue-item"><span class="revenue-year">${it.year}</span><span class="revenue-value">${it.revenue}</span></div>`).join('')}</div>
            </div>`
                : ''
        }
        <div class="info-section">
          <div class="info-title">${t('EPS：每股盈餘，衡量公司每股普通股的獲利能力。')}</div>
          <div class="info-subtitle">${t('數值越高代表公司每股賺取的利潤越多。')}</div>
        </div>
        <div class="stats-section"></div>
        <div class="table-section">
          <div class="table-actions"></div>
          <table class="table-base">
            <thead><tr><th class="col-date">${t('日期')}</th><th class="col-value">EPS</th><th class="col-value">${t('累積EPS')}</th><th class="col-value">YOY(%)</th><th class="col-actions">${t('操作')}</th></tr></thead>
            <tbody></tbody>
          </table>
        </div>
      </div>`;

    const statsEl = root.querySelector('.stats-section');
    const actionsEl = root.querySelector('.table-actions');
    const tbody = root.querySelector('tbody');

    function renderStats() {
        statsEl.innerHTML = statsHtml(metricEps);
    }

    function renderActions() {
        if (!editingRow) {
            actionsEl.innerHTML = `<button class="btn-add" type="button" data-act="add"><span style="font-size: 16px; margin-right: 4px">+</span> ${t('新增最新一季 EPS')}</button>`;
            return;
        }
        actionsEl.innerHTML = `<div class="edit-form">
            <input type="date" class="input-date" placeholder="${t('日期')}" value="${esc(editForm.date)}" />
            <input type="number" step="0.01" class="input-value" placeholder="EPS" value="${esc(editForm.value)}" />
            <button class="btn-save" type="button" data-act="save">${t('儲存')}</button>
            <button class="btn-cancel" type="button" data-act="cancel">${t('取消')}</button>
          </div>`;
    }

    function renderTable() {
        const rows = buildTable(epsData);
        tbody.innerHTML = rows.length
            ? rows
                  .map(
                      (r) => `<tr class="${r.isYearStart ? 'year-separator' : ''}">
              <td class="col-date">${r.date}</td>
              <td class="col-value ${r.epsClass}"><span style="font-size: 13px">${r.value}</span><span style="font-size: 12px">${t(' 元')}</span></td>
              <td class="col-value col-cumulative"><span style="font-size: 13px">${r.cumulative}</span><span style="font-size: 12px">${t(' 元')}</span></td>
              <td class="col-value ${r.yoyClass}"><span style="font-size: 13px">${r.yoy}</span>${r.yoy !== '-' ? '<span style="font-size: 12px"> %</span>' : ''}</td>
              <td class="col-actions">${
                  editingRow
                      ? ''
                      : `<button class="btn-edit" type="button" title="${t('編輯')}" data-act="edit" data-date="${r.date}" data-value="${r.value}">✎</button><button class="btn-delete" type="button" title="${t('刪除')}" data-act="del" data-date="${r.date}">✕</button>`
              }</td>
            </tr>`,
                  )
                  .join('')
            : `<tr><td colspan="5" class="no-data">${t('暫無資料')}</td></tr>`;
    }

    function renderDynamic() {
        renderStats();
        renderActions();
        renderTable();
    }
    renderDynamic();

    // 圖表
    const epsCanvas = root.querySelector('.eps-chart canvas');
    if (epsCanvas) {
        epsChart = await makeChart(epsCanvas, { type: 'line', data: epsCd, options: epsChartOptions(dark, () => epsLabels) });
        charts.push(epsChart);
    }
    const revCanvas = root.querySelector('.revenue-chart canvas');
    if (revCanvas) {
        charts.push(await makeChart(revCanvas, { type: 'bar', data: revCd, options: revenueChartOptions(dark, isQuarterly, () => revLabels) }));
    }
    if (destroyed || !body.isConnected) {
        charts.forEach((c) => c.destroy());
        return;
    }

    async function updateEpsChart() {
        const cd = buildEpsChartData(epsData, weekly, dark);
        epsLabels = cd.labels;
        const host = root.querySelector('.eps-chart');
        if (!cd.datasets.length) {
            if (epsChart) {
                epsChart.destroy();
                charts.splice(charts.indexOf(epsChart), 1);
                epsChart = null;
            }
            host.innerHTML = `<div class="no-data">${t('暫無足夠資料繪製圖表')}</div>`;
            return;
        }
        if (epsChart) {
            epsChart.data = cd;
            epsChart.update();
            return;
        }
        host.innerHTML = '<canvas></canvas>';
        epsChart = await makeChart(host.querySelector('canvas'), { type: 'line', data: cd, options: epsChartOptions(dark, () => epsLabels) });
        charts.push(epsChart);
    }

    async function afterDataChange() {
        metricEps = await computeMetric();
        if (destroyed) return;
        renderDynamic();
        await updateEpsChart();
    }

    // 原始資料有的日期才需要記成刪除；自己新增的直接拿掉
    function markDeleted(date) {
        delete edits.set[date];
        const inOrig = (stock.data?.eps || []).some((r) => Array.isArray(r) && r[0] === date);
        if (inOrig && !edits.del.includes(date)) edits.del.push(date);
    }

    function cancelEdit() {
        editingRow = null;
        isAdding = false;
        editForm = { date: '', value: 0 };
        renderActions();
        renderTable();
    }

    function startAddEps() {
        editForm = { date: predictNextQuarterDate(epsData), value: 0 };
        editingRow = 'new';
        isAdding = true;
        renderActions();
        renderTable();
        const input = actionsEl.querySelector('.input-value');
        if (input) {
            input.focus();
            input.select();
        }
    }

    function startEditRow(date, value) {
        editForm = { date, value: parseFloat(value) || 0 };
        editingRow = date;
        isAdding = false;
        renderActions();
        renderTable();
    }

    async function saveEdit() {
        editForm.date = actionsEl.querySelector('.input-date')?.value || '';
        editForm.value = actionsEl.querySelector('.input-value')?.value;
        if (!editForm.date) {
            toast(t('請輸入日期'));
            return;
        }
        try {
            const value = parseFloat(editForm.value) || 0;
            if (!isAdding) {
                const exists = epsData.some((r) => r[0] === editingRow);
                if (!exists) {
                    cancelEdit();
                    return;
                }
                if (editingRow !== editForm.date) markDeleted(editingRow);
            }
            edits.set[editForm.date] = value;
            edits.del = edits.del.filter((x) => x !== editForm.date);
            LS.set(editKey(stockId), edits);
            epsData = applyEdits(stock.data?.eps || [], edits);
            editingRow = null;
            isAdding = false;
            editForm = { date: '', value: 0 };
            await afterDataChange();
            toast(t('EPS 資料已更新'));
        } catch (e) {
            console.error('儲存 EPS 失敗:', e);
            toast(t('儲存失敗，請稍後再試'));
        }
    }

    async function deleteRow(date) {
        const ok = await confirmBox(t('確定要刪除 {date} 的 EPS 資料嗎？', { date: esc(date) }), { danger: true });
        if (!ok || destroyed) return;
        try {
            markDeleted(date);
            LS.set(editKey(stockId), edits);
            epsData = applyEdits(stock.data?.eps || [], edits);
            await afterDataChange();
            toast(t('EPS 資料已更新'));
        } catch (e) {
            console.error('刪除 EPS 失敗:', e);
            toast(t('刪除失敗，請稍後再試'));
        }
    }

    root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b || !root.contains(b)) return;
        const act = b.dataset.act;
        if (act === 'add') startAddEps();
        else if (act === 'cancel') cancelEdit();
        else if (act === 'save') saveEdit();
        else if (act === 'edit') startEditRow(b.dataset.date, b.dataset.value);
        else if (act === 'del') deleteRow(b.dataset.date);
    });
    root.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.closest('.edit-form input')) saveEdit();
    });

    // 個股更新（報價、重算指標）時同步統計；編輯中先不打斷
    let pending = false;
    unsub = store.on(async (id) => {
        if (id !== stockId || destroyed || pending) return;
        pending = true;
        try {
            await new Promise((r) => setTimeout(r, 300));
            const s = await store.getIkdxStock(stockId);
            if (!s || destroyed || editingRow) return;
            stock = s;
            await loadState();
            if (destroyed) return;
            renderDynamic();
            await updateEpsChart();
        } catch (e) {
            console.warn('[eps] 更新失敗', e);
        } finally {
            pending = false;
        }
    });

    return () => {
        destroyed = true;
        unsub && unsub();
        charts.forEach((c) => c.destroy());
    };
}
