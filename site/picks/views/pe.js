/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 本益比河流圖（移植 iKDx components/stock/DialogPeRiver.vue）
// 河流：近 5 年每月最後一週收盤，依當時近 4 季 EPS × 各本益比倍數畫出 6 條色帶；白線為實際股價。
// 有 outlook.json 的個股再用下一年度預估 EPS 延伸一段淡色河流與股價虛線。
import { openView, embedView, useCss, makeChart } from './shell.js';
import * as store from '../store.js';
import { fetchOutlook } from '../data.js';
import { dayjs } from '../libs/chart-lib.js';
import { esc, isDark, tn, t } from '../util.js';

useCss('./pe.css');

export function open(stockId, opts = {}) {
    const s = store.get(stockId);
    return openView({
        title: `${tn(s?.name ?? '')} - ${t('本益比')}`,
        variant: 'dialog',
        size: 'xl', // 電腦版：表格 / 統計放右欄（見 shell.css），一個畫面看完
        render: (body, api) => render(body, api, stockId, opts),
    });
}

export function mount(container, stockId, opts = {}) {
    return embedView(container, { render: (body, api) => render(body, api, stockId, opts) });
}

/** 依 iKDx 的資料形狀重算指標（iKDx 用 312 週週線 + 一年日線算 metric；自選清單存的週線較短） */
async function calcMetric(st) {
    try {
        const d = st.data || {};
        const r = await store.runTask('stats', 'calcSingleMeticData', {
            stock: {
                id: st.id,
                name: st.name,
                type: st.type,
                lastPrice: st.lastPrice,
                data: { eps: d.eps, roe: d.roe, dividend: d.dividend, daily: d.daily || [], weekly: d.weekly || [] },
            },
        });
        if (r?.success && r.data) return r.data;
    } catch (e) {
        console.warn('[pe] 指標計算失敗', e);
    }
    return st.metric || {};
}

/** 解析數字字串（支援 "90~98"、"2,500"、"90" 等格式），取中間值 */
function parseMidNumber(str) {
    if (str == null || str === '' || str === '-' || str === '—') return null;
    const s = String(str).replace(/,/g, '');
    const m = s.match(/(-?[\d.]+)\s*[~～\-–—]\s*(-?[\d.]+)/);
    if (m) return (parseFloat(m[1]) + parseFloat(m[2])) / 2;
    const n = parseFloat(s);
    return isNaN(n) ? null : n;
}
const yearNum = (y) => parseInt(String(y).replace(/\D/g, ''), 10) || 0;

/** 判斷 segment 是否屬於「預估延伸段」（歷史最後一點 → 預估點） */
const isForecastSegment = (ctx, histLength) => ctx.p0DataIndex >= histLength - 1;

/** 依數值量級把 Y 軸上下界取整，避免 737.0000000000001 之類的長小數 */
function roundAxisBound(value, direction) {
    if (!Number.isFinite(value)) return value;
    const abs = Math.abs(value);
    let step;
    if (abs >= 1000) step = 100;
    else if (abs >= 100) step = 10;
    else if (abs >= 10) step = 1;
    else step = 0.1;
    const fn = direction === 'up' ? Math.ceil : Math.floor;
    return fn(value / step) * step;
}

function formatAxisValue(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return value;
    const abs = Math.abs(n);
    if (abs >= 100) return n.toFixed(0);
    if (abs >= 10) return n.toFixed(1);
    return n.toFixed(2);
}

/** rgba 的透明度乘上 factor（預估河流段用的淡色） */
function lightenRgba(rgba, factor) {
    if (!rgba) return rgba;
    const m = rgba.match(/rgba?\(([^)]+)\)/);
    if (!m) return rgba;
    const parts = m[1].split(',').map((s) => s.trim());
    const [r, g, b] = parts;
    const a = parts[3] != null ? parseFloat(parts[3]) : 1;
    return `rgba(${r}, ${g}, ${b}, ${(a * factor).toFixed(2)})`;
}

/** 本益比區間：以中位數為中心，範圍 > 10 時 step 5，否則 1，左右各擴兩格 */
function calculatePEZones(max, min, median) {
    const center = Math.round(median);
    const range = max - min;
    const step = range > 10 ? 5 : 1;
    return [center - 2 * step, center - step, center, center + step, center + 2 * step];
}

const ZONE_COLORS = ['#299ddb', '#37a34a', '#d4c355', '#e08250', '#c5373c'];
const ZONE_BADGES = ['便宜', '合理偏低', '合理', '合理偏高', '昂貴'];
const RIVER_COLORS = [
    { borderColor: 'rgba(38, 100, 170, 0.7)', backgroundColor: 'rgba(130, 70, 100, 0.7)' },
    { borderColor: 'rgba(38, 100, 170, 1)', backgroundColor: 'rgba(38, 100, 170, 0.7)' },
    { borderColor: 'rgba(28, 140, 110, 1)', backgroundColor: 'rgba(28, 140, 110, 0.7)' },
    { borderColor: 'rgba(200, 170, 40, 1)', backgroundColor: 'rgba(200, 170, 40, 0.7)' },
    { borderColor: 'rgba(210, 110, 35, 1)', backgroundColor: 'rgba(210, 110, 35, 0.7)' },
    { borderColor: 'rgba(170, 60, 70, 1)', backgroundColor: 'rgba(170, 60, 70, 0.7)' },
];

/** 把 iKDx 的 computed 全部算成一份畫面資料 */
export function computePe(stockId, stockData, peRatio, outlook, dark) {
    const weeklyData = Array.isArray(stockData?.weekly) ? stockData.weekly : [];
    const epsData = stockData?.eps;

    // outlook 年度排序
    const outlookYears = [...(Array.isArray(outlook?.years) ? outlook.years : [])].sort((a, b) => yearNum(a.year) - yearNum(b.year));

    let lastHistoricalYear = null;
    if (weeklyData.length) {
        const lastRow = weeklyData[weeklyData.length - 1];
        if (lastRow && lastRow[0]) lastHistoricalYear = dayjs(String(lastRow[0]), 'YYYYMMDD').year();
    }

    // 下一年度預估列：優先「最後歷史年度 + 1」，找不到就取最近一筆預估
    let nextForecastRow = null;
    if (outlookYears.length && lastHistoricalYear) {
        const targetYear = lastHistoricalYear + 1;
        nextForecastRow =
            outlookYears.find((r) => yearNum(r.year) === targetYear && r.status !== 'actual') ||
            outlookYears.find((r) => r.status !== 'actual' && yearNum(r.year) >= lastHistoricalYear) ||
            null;
    }
    const nextForecastEps = parseMidNumber(nextForecastRow?.eps);
    const nextForecastPriceMid = parseMidNumber(nextForecastRow?.priceMid);
    const nextForecastYearNum = nextForecastRow ? yearNum(nextForecastRow.year) || null : null;
    const hasForecastExtension = nextForecastEps != null && nextForecastEps > 0;

    // 近四季 EPS（直接取最新四筆）
    let trailing4QEPS = null;
    if (Array.isArray(epsData) && epsData.length >= 4) {
        let sum = 0;
        for (const row of epsData.slice(-4)) if (typeof row[1] === 'number') sum += row[1];
        trailing4QEPS = sum > 0 ? parseFloat(sum.toFixed(2)) : null;
    }

    // 指定日期當時可用的最近四筆 EPS
    function getTrailing4QEPSAtDateSimple(dateStr) {
        const date = dayjs(dateStr, 'YYYYMMDD');
        if (!Array.isArray(epsData) || epsData.length < 4) return null;
        const availableEps = epsData.filter((row) => row && row[0] && dayjs(row[0]).isSameOrBefore(date));
        if (availableEps.length < 4) return null;
        let sum = 0;
        for (const row of availableEps.slice(-4)) if (typeof row[1] === 'number') sum += row[1];
        return sum > 0 ? parseFloat(sum.toFixed(2)) : null;
    }

    const stat = peRatio || {};
    const peStats = { median: stat.median, avg: stat.avg ?? stat.mean, max: stat.max, min: stat.min };
    const peZones = calculatePEZones(peStats.max, peStats.min, peStats.median);

    // 最新本益比：台股有 per 用近 5 年內最新一筆，否則最新股價 / 近四季 EPS
    const latestPeInfo = (() => {
        const perArr = stockData?.per;
        const isTW = stockId && /^\d{4}$/.test(stockId);
        let pe;
        if (isTW && Array.isArray(perArr) && perArr.length > 0) {
            const fiveYearsAgo = dayjs().subtract(5, 'year');
            const filtered = perArr.filter((row) => row && row[0] && typeof row[1] === 'number' && dayjs(row[0], 'YYYY-MM-DD').isAfter(fiveYearsAgo));
            if (filtered.length === 0) return { value: '-', color: '' };
            pe = filtered[filtered.length - 1][1];
        } else {
            if (!weeklyData.length || !trailing4QEPS) return { value: '-', color: '' };
            const lastPrice = weeklyData[weeklyData.length - 1][4];
            if (!lastPrice || lastPrice <= 0) return { value: '-', color: '' };
            pe = lastPrice / trailing4QEPS;
        }
        if (!pe || pe <= 0) return { value: '-', color: '', badge: '' };
        let color = '';
        let badge = '';
        for (let i = 0; i < peZones.length; i++) {
            const lower = i === 0 ? -Infinity : (peZones[i - 1] + peZones[i]) / 2;
            const upper = i === peZones.length - 1 ? Infinity : (peZones[i] + peZones[i + 1]) / 2;
            if (pe >= lower && pe < upper) {
                color = ZONE_COLORS[i] || '';
                badge = ZONE_BADGES[i] || '';
                break;
            }
        }
        return { value: pe.toFixed(2), color, badge };
    })();

    const epsEstimates = trailing4QEPS
        ? peZones.map((pe, index) => ({ pe: pe.toString(), price: (trailing4QEPS * pe).toFixed(2), color: ZONE_COLORS[index] || '#fff' }))
        : [];

    // ===== 河流圖資料 =====
    const chartData = (() => {
        if (!weeklyData.length) return { datasets: [] };
        // 近 5 年，每月只取最後一週
        const fiveYearsAgo = dayjs().subtract(5, 'year').startOf('day');
        const monthlyMap = new Map();
        for (const row of weeklyData) {
            if (!row || !row[0] || typeof row[4] !== 'number') continue;
            const date = dayjs(String(row[0]));
            if (!date.isSameOrAfter(fiveYearsAgo)) continue;
            const ym = date.format('YYYY-MM');
            if (!monthlyMap.has(ym) || date.isAfter(dayjs(monthlyMap.get(ym).date))) {
                monthlyMap.set(ym, { date: String(row[0]), close: row[4] });
            }
        }
        const sorted = [...monthlyMap.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
        const monthlyDataArr = [];
        for (const [, { date, close }] of sorted) {
            const eps = getTrailing4QEPSAtDateSimple(date);
            if (eps && eps > 0) monthlyDataArr.push({ date, close, eps, pe: close / eps });
        }
        if (monthlyDataArr.length < 3) return { datasets: [] };
        const timestamps = monthlyDataArr.map((d) => dayjs(d.date, 'YYYYMMDD').valueOf());

        // 下一年度預估延伸：預估點固定畫在該年度 12/31
        const forecastEps = nextForecastEps;
        let forecastPriceTarget = null;
        let forecastTs = null;
        if (forecastEps && forecastEps > 0 && nextForecastYearNum) {
            forecastTs = dayjs(`${nextForecastYearNum}-12-31`).valueOf();
            const midZonePe = peZones[Math.floor(peZones.length / 2)];
            forecastPriceTarget = nextForecastPriceMid ?? forecastEps * midZonePe;
        }
        const histCount = monthlyDataArr.length;

        const datasets = [];
        for (let i = 0; i <= peZones.length; i++) {
            const pe = i < peZones.length ? peZones[i] : peZones[peZones.length - 1] + (peZones[1] - peZones[0]);
            const data = monthlyDataArr.map((d, idx) => ({ x: timestamps[idx], y: d.eps * pe }));
            if (forecastEps) data.push({ x: forecastTs, y: forecastEps * pe });
            const segment = forecastEps
                ? {
                      backgroundColor: (ctx) => (isForecastSegment(ctx, histCount) ? lightenRgba(RIVER_COLORS[i]?.backgroundColor, 0.5) : undefined),
                      borderColor: (ctx) => (isForecastSegment(ctx, histCount) ? lightenRgba(RIVER_COLORS[i]?.borderColor, 0.5) : undefined),
                      borderDash: (ctx) => (isForecastSegment(ctx, histCount) ? [4, 3] : undefined),
                  }
                : undefined;
            datasets.push({
                label: t('{n}倍', { n: pe.toFixed(0) }),
                data,
                backgroundColor: RIVER_COLORS[i]?.backgroundColor || 'rgba(128, 128, 128, 0.4)',
                borderColor: RIVER_COLORS[i]?.borderColor || 'rgba(128, 128, 128, 1)',
                borderWidth: 1.5,
                segment,
                fill: i === 0 ? false : '-1',
                pointRadius: 0,
                pointHoverRadius: 0,
                tension: 0.4,
                order: peZones.length + 1 - i,
            });
        }
        // 實際股價線（暗色白、亮色深灰，最上層）；預估段用虛線
        const priceData = monthlyDataArr.map((d, idx) => ({ x: timestamps[idx], y: d.close }));
        if (forecastEps && forecastPriceTarget != null) priceData.push({ x: forecastTs, y: forecastPriceTarget });
        datasets.push({
            label: forecastEps ? t('股價（含明年預估）') : t('股價'),
            data: priceData,
            borderColor: dark ? 'rgba(255, 255, 255, 0.95)' : 'rgba(40, 40, 40, 0.9)',
            backgroundColor: 'transparent',
            borderWidth: 2.5,
            segment: forecastEps
                ? {
                      borderDash: (ctx) => (isForecastSegment(ctx, histCount) ? [7, 4] : undefined),
                      borderColor: (ctx) =>
                          isForecastSegment(ctx, histCount) ? (dark ? 'rgba(255, 255, 255, 0.6)' : 'rgba(40, 40, 40, 0.55)') : undefined,
                  }
                : undefined,
            fill: false,
            pointRadius: (ctx) => (forecastEps && ctx.dataIndex === priceData.length - 1 ? 4 : 0),
            pointHoverRadius: 5,
            pointBackgroundColor: dark ? 'rgba(255, 255, 255, 0.9)' : 'rgba(40, 40, 40, 0.9)',
            tension: 0.2,
            order: 0,
        });
        return { datasets, minTs: timestamps[0], maxTs: forecastTs ?? timestamps[timestamps.length - 1] };
    })();

    // ===== 圖表設定 =====
    let minY = 0;
    let maxY = 0;
    if (chartData.datasets.length) {
        const all = chartData.datasets.flatMap((ds) => ds.data.map((v) => (v && typeof v === 'object' ? v.y : v)).filter((v) => typeof v === 'number'));
        if (all.length) {
            minY = Math.min(...all);
            maxY = Math.max(...all);
        }
    }
    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
            datalabels: { display: false },
            legend: { display: false },
            tooltip: {
                enabled: true,
                mode: 'index',
                intersect: false,
                backgroundColor: dark ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.95)',
                titleColor: dark ? '#fff' : '#333',
                bodyColor: dark ? '#fff' : '#555',
                borderColor: dark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)',
                borderWidth: 1,
                padding: 10,
                titleFont: { size: 11 },
                bodyFont: { size: 11 },
                callbacks: {
                    title: (items) => (items.length ? dayjs(items[0].parsed.x).format('YYYY-MM-DD') : ''),
                    label: (context) => {
                        const label = context.dataset.label || '';
                        const value = context.parsed.y;
                        if (label.startsWith(t('股價'))) return `${label}: ${value.toFixed(2)}`;
                        return `PE ${label}: ${value.toFixed(2)}`;
                    },
                },
            },
        },
        scales: {
            x: {
                type: 'time',
                display: true,
                min: chartData.minTs,
                max: chartData.maxTs,
                bounds: 'data',
                time: { unit: 'year' },
                grid: { display: false },
                ticks: { color: '#888', font: { size: 12 }, maxRotation: 0, autoSkip: false, callback: (value) => dayjs(value).year() },
            },
            y: {
                display: true,
                min: roundAxisBound(minY * 0.9, 'down'),
                max: roundAxisBound(maxY * 1.1, 'up'),
                grid: { color: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)', drawBorder: false },
                ticks: { color: dark ? '#aaa' : '#666', font: { size: 12 }, callback: (value) => formatAxisValue(value) },
                title: { display: true, text: t('股價'), color: dark ? '#aaa' : '#666', font: { size: 12 } },
            },
        },
    };

    return { latestPeInfo, epsEstimates, chartData, chartOptions, hasForecastExtension, nextForecastYearNum, peStats, trailing4QEPS };
}

const times = (v) =>
    `<span style="font-size: 14px">${v != null ? v.toFixed(2) : '-'}</span>${v != null ? `<span style="font-size: 12px">${t(' 倍')}</span>` : ''}`;

async function render(body, api, stockId) {
    body.classList.add('ikx-pe');
    body.innerHTML = `<div class="chart-section"><div class="loading">${t('載入中...')}</div></div>`;
    let chart = null;
    let alive = true;
    let seq = 0;

    async function draw() {
        const my = ++seq;
        const [st, outlook] = await Promise.all([store.getIkdxStock(stockId), fetchOutlook(stockId).catch(() => null)]);
        if (!alive || my !== seq) return;
        if (!st) {
            body.innerHTML = `<div class="chart-section"><div class="no-data">${t('無資料')}</div></div>`;
            return;
        }
        const metric = await calcMetric(st);
        if (!alive || my !== seq) return;
        const peRatio = metric?.peRatio ?? {};
        const dark = api.dark ?? isDark();
        const v = computePe(stockId, st.data || {}, peRatio, outlook, dark);
        const lp = v.latestPeInfo;
        const scrollTop = body.querySelector('.scrollable-content')?.scrollTop || 0;
        chart?.destroy();
        chart = null;
        body.innerHTML = `
          <div class="chart-section">${v.chartData.datasets.length ? '<div class="pe-canvas"><canvas></canvas></div>' : `<div class="no-data">${t('無資料')}</div>`}</div>
          <div class="scrollable-content">
            <div class="info-section">
              <div class="info-title">${t('PE 本益比河流圖：顯示不同本益比區間的股價範圍。')}</div>
              <div class="info-subtitle">${t('河流顏色由深藍(低估)到深紅(高估),白線為實際股價。')}</div>
              ${v.hasForecastExtension ? `<div class="info-subtitle info-subtitle-forecast">${t('淡色河流段與虛線為 {year} 年 EPS 預估延伸，非實際歷史資料。', { year: esc(v.nextForecastYearNum) })}</div>` : ''}
            </div>
            <div class="pe-grid">
              <div class="stats-section">
                <div class="stats-row">
                  <span class="stats-label left">${t('最新 PE：')}</span>
                  <span class="stats-value highlight right" style="color:${lp.color || ''}">${times(peRatio?.last)}</span>
                  ${
                      lp.badge
                          ? `<span class="pe-badge left" style="background-color:${lp.color}22;color:${lp.color}">${esc(t(lp.badge))}</span>`
                          : '<span class="stats-label left"></span><span class="stats-value right"></span>'
                  }
                </div>
                <div class="stats-row">
                  <span class="stats-label left">${t('近 5 年 中位數：')}</span><span class="stats-value right">${times(peRatio?.median)}</span>
                  <span class="stats-label left">${t('近 5 年 最大：')}</span><span class="stats-value right">${times(peRatio?.max)}</span>
                </div>
                <div class="stats-row">
                  <span class="stats-label left">${t('近 5 年 平均：')}</span><span class="stats-value right">${times(peRatio?.mean)}</span>
                  <span class="stats-label left">${t('近 5 年 最小：')}</span><span class="stats-value right">${times(peRatio?.min)}</span>
                </div>
              </div>
              <div class="eps-section">
                <div class="eps-section-title">${t('基於近 4 季 EPS 的本益比估算股價')}</div>
                ${v.epsEstimates
                    .slice()
                    .reverse()
                    .map(
                        (it) => `<div class="eps-row">
                  <div class="eps-label"><span class="eps-pe" style="color:${it.color}">${t('{n} 倍', { n: esc(it.pe) })}</span><span class="eps-text">${t('本益比')}</span></div>
                  <div class="eps-price" style="color:${it.color}"><span style="font-size: 14px">${esc(it.price)}</span><span style="font-size: 12px">${t(' 元')}</span></div>
                </div>`,
                    )
                    .join('')}
              </div>
            </div>
            <div class="date-section"><span class="stats-label">${t('計算日期:')}</span><span class="date-value">${dayjs().format('YYYY-MM-DD')}</span></div>
          </div>`;
        const sc = body.querySelector('.scrollable-content');
        if (sc && scrollTop) sc.scrollTop = scrollTop;
        const canvas = body.querySelector('canvas');
        if (canvas) {
            const c = await makeChart(canvas, { type: 'line', data: { datasets: v.chartData.datasets }, options: v.chartOptions });
            if (!alive || my !== seq) c.destroy();
            else chart = c;
        }
    }

    await draw();
    // 股票資料更新（即時價、重算）後重畫
    let timer = 0;
    const off = store.on((id) => {
        if (id !== stockId || store.get(stockId)?._busy) return;
        clearTimeout(timer);
        timer = setTimeout(() => alive && draw().catch((e) => console.warn('[pe]', e)), 300);
    });
    return () => {
        alive = false;
        clearTimeout(timer);
        off();
        chart?.destroy();
    };
}
