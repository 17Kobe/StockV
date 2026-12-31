/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// ROE 對話框（移植 iKDx src/components/stock/DialogRoe.vue）
// 季 ROE / 4 季 ROE / 股價 / FCF 柱狀圖、FCF 自由現金流列表、統計、ROE 表格（累積 ROE、YOY）。
import { openView, embedView, useCss, makeChart } from './shell.js';
import { loadChart, dayjs } from '../libs/chart-lib.js';
import * as store from '../store.js';
import { isDark, tn, t } from '../util.js';

useCss('./roe.css');

export function open(stockId, opts = {}) {
    const name = tn(store.get(stockId)?.name ?? '');
    return openView({
        title: `${name} - ROE`,
        variant: 'dialog',
        size: 'xl', // 電腦版：表格 / 統計放右欄（見 shell.css），一個畫面看完
        render: (body, api) => render(body, api, stockId, opts),
        onClose: opts.onClose,
    });
}

export function mount(container, stockId, opts = {}) {
    return embedView(container, { render: (body, api) => render(body, api, stockId, opts) });
}

const quarterOf = (d) => Math.ceil((d.month() + 1) / 3);
// 美股判斷：股票代號不以數字開頭
const isUSStockId = (id) => !!id && !/^\d/.test(id);
const validRows = (data) => (Array.isArray(data) ? data.filter((r) => r && typeof r[1] === 'number') : []);

/** 表格資料（新到舊，含累積 ROE 及 YOY） */
function buildTable(roe) {
    if (!roe.length) return [];
    const sorted = [...roe].sort((a, b) => dayjs(a[0]).valueOf() - dayjs(b[0]).valueOf());
    const map = new Map();
    for (const [date, value] of sorted) {
        const d = dayjs(date);
        map.set(`${d.year()}-Q${quarterOf(d)}`, { value });
    }
    let prevYear = null;
    return [...sorted].reverse().map(([date, value]) => {
        const d = dayjs(date);
        const year = d.year();
        const quarter = quarterOf(d);
        let cumulative = 0;
        for (let q = 1; q <= quarter; q++) {
            const it = map.get(`${year}-Q${q}`);
            if (it?.value != null) cumulative += it.value;
        }
        const ly = map.get(`${year - 1}-Q${quarter}`);
        let yoy = null;
        if (ly?.value && ly.value !== 0) yoy = ((value - ly.value) / Math.abs(ly.value)) * 100;
        const isYearStart = prevYear !== null && prevYear !== year;
        prevYear = year;
        return {
            date: d.format('YYYY-MM-DD'),
            roe: value != null ? value.toFixed(2) : '-',
            roeClass: value >= 15 ? 'high' : value >= 10 ? 'medium' : value > 0 ? '' : 'negative',
            cumulative: cumulative ? cumulative.toFixed(2) : '-',
            yoy: yoy != null ? yoy.toFixed(2) : '-',
            yoyClass: yoy > 0 ? 'positive' : yoy < 0 ? 'negative' : '',
            isYearStart,
        };
    });
}

/** 圖表資料：季 ROE、4 季 ROE（Q4 與最新一季的四季加總）、股價與 FCF */
function buildChartData(roe, fcf, weekly, dark) {
    const empty = { labels: [], datasets: [] };
    if (!roe.length) return empty;
    const sorted = [...roe].sort((a, b) => dayjs(a[0]).valueOf() - dayjs(b[0]).valueOf());
    const fiveYearsAgo = dayjs().subtract(5, 'year');
    const weeklyPriceMap = new Map();
    for (const row of weekly) {
        if (!row || !row[0]) continue;
        weeklyPriceMap.set(row[0], row[4]);
    }
    const weeklyDays = [...weeklyPriceMap.entries()].map(([d, c]) => [dayjs(d), c]);
    const fcfMap = new Map();
    for (const [date, value] of fcf) {
        const d = dayjs(date);
        fcfMap.set(`${d.year()}-Q${quarterOf(d)}`, value);
    }

    const points = [];
    for (const [date, value] of sorted) {
        const d = dayjs(date);
        if (d.isBefore(fiveYearsAgo)) continue;
        // 找 roeDate 之前（含）最接近的一週收盤價
        let price = null;
        let minDiff = Infinity;
        for (const [wd, wc] of weeklyDays) {
            const diff = d.diff(wd, 'day');
            if (diff >= 0 && diff < minDiff) {
                minDiff = diff;
                price = wc;
            }
        }
        points.push({ date, roe: value, price, fcf: fcfMap.get(`${d.year()}-Q${quarterOf(d)}`) ?? null });
    }

    const yearly = [];
    const firstMonth = dayjs(sorted[0][0]).month() + 1;
    const isUSTW = [1, 4, 7, 10].includes(firstMonth); // 美股用 1, 4, 7, 10
    for (let i = sorted.length - 1; i >= 3; i--) {
        const d = dayjs(sorted[i][0]);
        if (d.isBefore(fiveYearsAgo)) continue;
        const month = d.month() + 1;
        const isQ4 = isUSTW ? month === 10 : month === 12;
        if (isQ4 || i === sorted.length - 1) {
            yearly.push({ date: sorted[i][0], roe: sorted.slice(i - 3, i + 1).reduce((s, r) => s + (r[1] || 0), 0) });
        }
    }
    yearly.reverse();
    if (points.length < 4) return empty;

    const labels = points.map((p) => p.date);
    const datasets = [
        {
            label: t('4季ROE (%)'),
            data: labels.map((l) => yearly.find((p) => p.date === l)?.roe ?? null),
            borderColor: 'rgba(66, 165, 245, 1)',
            backgroundColor: 'rgba(66, 165, 245, 0.2)',
            borderWidth: 2,
            tension: 0.3,
            pointRadius: 6,
            pointBackgroundColor: 'rgba(66, 165, 245, 1)',
            spanGaps: true,
            yAxisID: 'y',
            type: 'line',
        },
        {
            label: t('季ROE (%)'),
            data: points.map((p) => p.roe),
            borderColor: 'rgba(237, 172, 15, 1)',
            backgroundColor: 'rgba(237, 172, 15, 0.2)',
            borderWidth: 2,
            tension: 0.3,
            pointRadius: 4,
            pointBackgroundColor: 'rgba(237, 172, 15, 1)',
            yAxisID: 'y',
            type: 'line',
        },
        {
            label: t('股價'),
            data: points.map((p) => p.price),
            borderColor: dark ? '#ffffff' : '#333333',
            backgroundColor: 'transparent',
            borderWidth: 2,
            tension: 0.3,
            pointRadius: 0,
            yAxisID: 'y1',
            type: 'line',
        },
    ];
    if (points.some((p) => p.fcf !== null)) {
        datasets.push({
            label: 'FCF',
            data: points.map((p) => p.fcf),
            backgroundColor: points.map((p) => (p.fcf >= 0 ? 'rgba(102, 187, 106, 0.6)' : 'rgba(239, 83, 80, 0.6)')),
            borderColor: points.map((p) => (p.fcf >= 0 ? 'rgba(102, 187, 106, 1)' : 'rgba(239, 83, 80, 1)')),
            borderWidth: 1,
            barPercentage: 0.6,
            categoryPercentage: 0.8,
            yAxisID: 'y2',
            type: 'bar',
            order: 1, // 柱狀圖在線圖下方
        });
    }
    return { labels, datasets };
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

function chartOptions(dark, hasFcf, isUS, fcfUnit, getLabels) {
    const options = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
            legend: { display: true, position: 'top', labels: { color: dark ? '#ccc' : '#333', font: { size: 12 }, boxWidth: 12, padding: 8 } },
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
                        if (value === null || value === undefined) return null;
                        if (label === t('季ROE (%)')) return t('季ROE: {v} %', { v: value.toFixed(2) });
                        if (label === t('4季ROE (%)')) return t('4季ROE: {v} %', { v: value.toFixed(2) });
                        if (label === 'FCF') {
                            // 台股單位千元 → 億元；美股百萬美元
                            if (isUS) return `FCF: ${value.toLocaleString()} ${fcfUnit}`;
                            return t('FCF: {v} 億元', { v: (value / 100000).toFixed(2) });
                        }
                        return t('股價: {v}', { v: value.toFixed(2) });
                    },
                },
            },
        },
        scales: {
            x: {
                type: 'category',
                ticks: { color: dark ? '#888' : '#666', maxRotation: 0, autoSkip: false, callback: yearTick(getLabels) },
                grid: { display: false },
            },
            y: {
                type: 'linear',
                position: 'left',
                title: { display: true, text: 'ROE (%)', color: 'rgba(237, 172, 15, 0.8)', font: { size: 12 } },
                ticks: { font: { size: 12 }, color: 'rgba(237, 172, 15, 0.8)', callback: (v) => v.toFixed(1) },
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
    // 有 FCF 資料時新增隱藏的 Y2 軸（避免過於擁擠）
    if (hasFcf) options.scales.y2 = { type: 'linear', position: 'right', display: false, grid: { display: false } };
    return options;
}

/** FCF 列表（近 8 筆，新到舊）：台股千元 → 億元，美股保持百萬美元 */
function buildFcfTable(fcf, isUS) {
    if (!fcf.length) return [];
    return [...fcf]
        .sort((a, b) => dayjs(b[0]).valueOf() - dayjs(a[0]).valueOf())
        .slice(0, 8)
        .map(([date, value]) => ({
            date: dayjs(date).format('YYYY-MM'),
            value: value == null ? '-' : isUS ? value.toLocaleString() : (value / 100000).toFixed(2),
            valueClass: value >= 0 ? 'positive' : 'negative',
        }));
}

const fx = (v) => (v != null && typeof v === 'number' ? v.toFixed(2) : null);
function statPair(key, label, v, cls = '') {
    const s = fx(v);
    return `<span class="stats-label left" data-k="${key}">${label}</span><span class="stats-value ${cls} right" data-k="${key}"><span style="font-size: 14px">${s ?? '-'}</span>${s != null ? '<span style="font-size: 12px"> %</span>' : ''}</span>`;
}

function statsHtml(m) {
    m = m || {};
    return `<div class="stats-row">${statPair('last', t('最新 ROE：'), m.last, 'highlight-yellow')}<span class="stats-label left"></span><span class="stats-value"></span></div>
      <div class="stats-row">${statPair('median', t('近 5 年 中位數 ROE：'), m.median)}${statPair('max', t('近 5 年 最大 ROE：'), m.max)}</div>
      <div class="stats-row">${statPair('mean', t('近 5 年 平均 ROE：'), m.mean)}${statPair('min', t('近 5 年 最小 ROE：'), m.min)}</div>
      <div class="stats-row">${statPair('value', t('累積 ROE：'), m.value, 'highlight')}${statPair('t4q', t('近四季 ROE：'), m.trailing4q, 'highlight-yellow')}</div>`;
}

function tableHtml(rows) {
    if (!rows.length) return `<tr><td colspan="4" class="no-data">${t('暫無資料')}</td></tr>`;
    const cell = (v, cls) => `<td class="col-value ${cls}"><span style="font-size: 14px">${v}</span>${v && v !== '-' ? '<span style="font-size: 12px"> %</span>' : ''}</td>`;
    return rows
        .map(
            (r) => `<tr class="${r.isYearStart ? 'year-separator' : ''}"><td class="col-date">${r.date}</td>${cell(r.roe, r.roeClass)}${cell(r.cumulative, 'col-cumulative')}${cell(r.yoy, r.yoyClass)}</tr>`,
        )
        .join('');
}

async function render(body, api, stockId, opts) {
    body.innerHTML = `<div class="ikx-roe"><div class="chart-section roe-chart"><div class="loading">${t('載入中...')}</div></div></div>`;
    await loadChart();
    let stock = await store.getIkdxStock(stockId);
    if (!body.isConnected) return;
    const root = body.querySelector('.ikx-roe');
    if (!stock) {
        root.innerHTML = `<div class="no-data" style="padding:24px">${t('找不到這檔股票')}</div>`;
        return;
    }
    const dark = api.dark ?? isDark();
    const isUS = isUSStockId(stockId);
    const fcfUnit = isUS ? t('百萬美元') : t('億元');
    let chart = null;
    let labels = [];
    let destroyed = false;

    async function draw() {
        const d = stock.data || {};
        const weekly = Array.isArray(d.weekly) ? d.weekly : [];
        const roe = validRows(d.roe);
        const fcf = validRows(d.fcf);
        const metricRoe = stock.metric?.roe ?? {};
        const cd = buildChartData(roe, fcf, weekly, dark);
        labels = cd.labels;
        const fcfRows = buildFcfTable(fcf, isUS);
        let badge = { label: '-', cls: '' };
        if (fcf.length) {
            const latest = [...fcf].sort((a, b) => dayjs(b[0]).valueOf() - dayjs(a[0]).valueOf())[0][1];
            badge = latest >= 0 ? { label: t('正向'), cls: 'positive' } : { label: t('負向'), cls: 'negative' };
        }

        const scroller = root.querySelector('.scrollable-content');
        const scrollTop = scroller?.scrollTop || 0;
        if (chart) {
            chart.destroy();
            chart = null;
        }
        root.innerHTML = `
          <div class="chart-section roe-chart">${cd.datasets.length ? '<canvas></canvas>' : `<div class="no-data">${t('暫無足夠資料繪製圖表')}</div>`}</div>
          <div class="scrollable-content">
            ${
                fcfRows.length
                    ? `<div class="fcf-stats-section">
                <div class="fcf-header"><span class="fcf-title">${t('FCF 自由現金流 ({unit})', { unit: fcfUnit })}</span><span class="fcf-badge ${badge.cls}">${badge.label}</span></div>
                <div class="fcf-info">${t('營運現金流 - 資本支出，正值代表公司有能力自由運用資金。')}</div>
                <div class="fcf-list">${fcfRows.map((it) => `<div class="fcf-item"><span class="fcf-date">${it.date}</span><span class="fcf-value ${it.valueClass}">${it.value}</span></div>`).join('')}</div>
              </div>`
                    : ''
            }
            <div class="info-section">
              <div class="info-title">${t('ROE：股東權益報酬率，衡量公司運用股東資金的獲利能力。')}</div>
              <div class="info-subtitle">${t('數值越高代表公司為股東創造利潤的效率越高。')}</div>
            </div>
            <div class="stats-section">${statsHtml(metricRoe)}</div>
            <div class="table-section">
              <table class="table-base roe-table">
                <thead><tr><th class="col-date">${t('日期')}</th><th class="col-value">ROE (%)</th><th class="col-value">${t('累積ROE')}</th><th class="col-value">YOY (%)</th></tr></thead>
                <tbody>${tableHtml(buildTable(roe))}</tbody>
              </table>
            </div>
          </div>`;
        const sc = root.querySelector('.scrollable-content');
        if (sc && scrollTop) sc.scrollTop = scrollTop;
        const canvas = root.querySelector('.roe-chart canvas');
        if (canvas) {
            const hasFcf = fcf.length > 0;
            chart = await makeChart(canvas, { type: 'line', data: cd, options: chartOptions(dark, hasFcf, isUS, fcfUnit, () => labels) });
            if (destroyed) chart.destroy();
        }
    }
    await draw();
    if (!body.isConnected) {
        chart && chart.destroy();
        return;
    }

    // 個股更新（報價、重算指標）時重畫
    let pending = false;
    const unsub = store.on(async (id) => {
        if (id !== stockId || destroyed || pending) return;
        pending = true;
        try {
            await new Promise((r) => setTimeout(r, 300));
            const s = await store.getIkdxStock(stockId);
            if (!s || destroyed) return;
            stock = s;
            await draw();
        } catch (e) {
            console.warn('[roe] 更新失敗', e);
        } finally {
            pending = false;
        }
    });

    return () => {
        destroyed = true;
        unsub();
        chart && chart.destroy();
    };
}
