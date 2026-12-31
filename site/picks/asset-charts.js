/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 資產負債分頁列表下方的圖表（移植 iKDx Asset.vue 的 6 張 Chart.js 圖）：
// 資產負債直方圖、資產負債走勢（近 6 個月）、資產配置圓餅、資產分類金額、資產配置趨勢（近 6 個月）、歷年資產負債結算。
import { loadChart, dayjs } from './libs/chart-lib.js';
import { t, isDark } from './util.js';

const wan1 = (v) => (v / 10000).toFixed(1);
const zh = (v) => Math.round(v).toLocaleString('zh-TW');
const sec = (key, title, inner, cls = '') => `<section class="pf-sec gpanel${cls}" data-achart="${key}" hidden><div class="pf-ttl">${title}</div>${inner}</section>`;
const cv = (cls = '') => `<div class="pf-cv${cls}"><canvas></canvas></div>`;

/** 上方四張小圖（同 iKDx 排在列表上面 2×2）、下方兩張（列表下面） */
export function chartsHtml(where) {
    if (where === 'top')
        return `<div class="pf-charts as-charts as-top">${[
            sec('bar', '<span class="as-bt"></span>', cv(' as-sm')),
            sec('trend', `${t('資產負債走勢')}<span class="as-per">${t('近6個月')}</span>`, cv(' as-sm')),
            sec('alloc', t('資產配置'), cv(' as-sm')),
            sec('cat', t('資產分類金額'), cv(' as-sm')),
        ].join('')}</div>`;
    return `<div class="pf-charts as-charts as-bot">${[
        sec(
            'atrend',
            t('資產配置趨勢（近6個月）'),
            `<div class="as-lg">${[
                ['stock', '股票'],
                ['bond', '債券'],
                ['gold', '黃金'],
                ['cash', '現金'],
            ]
                .map(([k, l]) => `<span class="${k}">${t(l)}</span>`)
                .join('')}</div>${cv()}`,
        ),
        sec('yearly', t('歷年資產負債結算'), cv()),
    ].join('')}</div>`;
}

const inst = new Map(); // key → { chart, sig, el }
export function destroyCharts() {
    inst.forEach((v) => v.chart?.destroy?.());
    inst.clear();
}

/**
 * @param {HTMLElement} root 包住上下兩組圖表的 .as-wrap
 * @param {{totals:object, trend:object, alloc:any[], atrend:object, yearly:object}} d
 */
export async function updateCharts(root, d) {
    if (!root) return;
    const { Chart, ChartDataLabels } = await loadChart();
    if (!root.isConnected) return;
    const dark = isDark();
    const bt = root.querySelector('.as-bt');
    if (bt) bt.innerHTML = `${t('淨資產')}: $${wan1(d.totals.net)}<small>${t('{n}萬', { n: '' })}</small>・${t('負債率')}: ${d.totals.leverage.toFixed(1)}<small>%</small>`;
    const specs = {
        bar: { has: d.totals.assets > 0 || d.totals.debt > 0, data: [d.totals.assets, d.totals.debt] },
        trend: { has: d.trend.labels.length > 0, data: d.trend },
        alloc: { has: d.alloc.length > 0, data: d.alloc },
        cat: { has: d.alloc.length > 0, data: d.alloc },
        atrend: { has: d.atrend.has, data: d.atrend },
        yearly: { has: d.yearly.labels.length > 0, data: d.yearly },
    };
    for (const [key, sp] of Object.entries(specs)) {
        const el = root.querySelector(`[data-achart="${key}"]`);
        if (!el) continue;
        el.hidden = !sp.has;
        if (!sp.has) {
            inst.get(key)?.chart?.destroy?.();
            inst.delete(key);
            continue;
        }
        const sig = JSON.stringify([sp.data, dark]);
        const cur = inst.get(key);
        if (cur && cur.sig === sig && cur.el?.isConnected) continue;
        const canvas = el.querySelector('canvas');
        // 資料變了但圖已經在：直接換資料，不重播進場動畫
        if (cur?.chart && cur.el === canvas && UPDATE[key]) {
            UPDATE[key](cur.chart, sp.data);
            cur.sig = sig;
            continue;
        }
        cur?.chart?.destroy?.();
        const chart = BUILD[key](Chart, ChartDataLabels, canvas, sp.data, dark);
        inst.set(key, { chart, sig, el: canvas });
    }
}

const theme = (dark) => ({
    tick: dark ? '#d0d0d0' : '#888',
    grid: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)',
    label: dark ? '#ddd' : '#222',
});

/* ---------- 資產負債直方圖 ---------- */
function barChart(Chart, DL, canvas, data, dark) {
    const th = theme(dark);
    const c = new Chart(canvas, {
        type: 'bar',
        plugins: [DL],
        data: {
            labels: [t('資產'), t('負債')],
            datasets: [{ data: data.map((v) => +wan1(v)), backgroundColor: ['rgba(54, 162, 235, 0.2)', 'rgba(255, 99, 132, 0.2)'], borderColor: ['rgb(54, 162, 235)', 'rgb(255, 99, 132)'], borderWidth: 2, borderRadius: 5 }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 22 } },
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: (ctx) => ` ${t('$ {n} 元', { n: zh(c._raw?.[ctx.dataIndex] ?? ctx.parsed.y * 10000) })}` } },
                datalabels: { anchor: 'end', align: 'top', offset: 1, color: dark ? '#ccc' : '#444', font: { weight: 'bold', size: 11 }, formatter: (v) => `$ ${t('{n}萬', { n: v })}` },
            },
            scales: {
                x: { grid: { display: false }, ticks: { color: dark ? '#d0d0d0' : '#444', font: { size: 12, weight: '600' } } },
                y: { beginAtZero: true, grid: { color: th.grid }, ticks: { color: th.tick, font: { size: 10 }, callback: (v) => `$ ${t('{n}萬', { n: v })}` } },
            },
        },
    });
    c._raw = data;
    return c;
}

/* ---------- 資產負債走勢 ---------- */
const monthTick = function (_v, i) {
    const l = this.chart.data.labels[i];
    const dt = dayjs(l);
    if (!l || !dt.isValid()) return l || '';
    return dt.month() === 0 ? `${dt.year()}` : t('{n}月', { n: dt.month() + 1 });
};
function trendChart(Chart, DL, canvas, d, dark) {
    const th = theme(dark);
    const line = (data, color, bg, order) => ({ data, borderColor: color, backgroundColor: bg, fill: 'origin', tension: 0.18, borderWidth: 2, pointRadius: 0, order });
    return new Chart(canvas, {
        type: 'line',
        data: { labels: d.labels, datasets: [{ label: t('總資產'), ...line(d.assets, 'rgb(54, 162, 235)', 'rgba(54, 162, 235, 0.2)', 1) }, { label: t('總負債'), ...line(d.debts, 'rgba(255, 99, 132, 1)', 'rgba(255, 99, 132, 0.2)', 2) }] },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { display: false }, datalabels: { display: false }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: $ ${t('{n}萬', { n: wan1(c.parsed.y) })}` } } },
            scales: {
                x: { grid: { color: th.grid }, ticks: { autoSkip: true, maxTicksLimit: 4, color: th.tick, font: { size: 10 }, callback: monthTick } },
                y: {
                    position: 'right',
                    beginAtZero: true,
                    grid: { color: th.grid },
                    ticks: { color: th.tick, font: { size: 10 }, maxTicksLimit: 4, mirror: true, align: 'inner', crossAlign: 'near', padding: -2, callback: (v) => `$ ${t('{n}萬', { n: (v / 10000).toFixed(0) })}` },
                },
            },
        },
    });
}

/* ---------- 資產配置圓餅 ---------- */
function allocChart(Chart, DL, canvas, data, dark) {
    const pct = (v, arr) => ((v / arr.reduce((s, x) => s + x, 0)) * 100).toFixed(1);
    return new Chart(canvas, {
        type: 'pie',
        plugins: [DL],
        data: { labels: data.map((x) => t(x.name)), datasets: [{ data: data.map((x) => x.value), backgroundColor: data.map((x) => x.color), borderWidth: dark ? 2 : 1, borderColor: dark ? '#1e1e1e' : 'rgba(255,255,255,0.5)' }] },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 800 },
            layout: { padding: { left: 5, right: 5 } },
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => `${c.label}: ${pct(c.parsed, c.dataset.data)}% (${t('$ {n} 元', { n: c.parsed.toLocaleString() })})` } },
                datalabels: {
                    color: dark ? '#fff' : '#222',
                    backgroundColor: dark ? 'rgba(0, 0, 0, 0.5)' : 'rgba(255, 255, 255, 0.6)',
                    borderRadius: 4,
                    padding: { top: 1, right: 4, bottom: 1, left: 4 },
                    font: { size: 12, weight: 'bold' },
                    formatter: (v, c) => {
                        const all = c.dataset.data;
                        const p = pct(v, all);
                        const l = c.chart.data.labels[c.dataIndex];
                        return v / all.reduce((s, x) => s + x, 0) < 0.02 ? `${l} ${p}%` : `${l}\n${p}%`; // 小於 2% 的扇形改單行，減少重疊
                    },
                    anchor: 'start',
                    align: 'end',
                    offset: 50,
                    textAlign: 'center',
                    clip: false,
                    clamp: true,
                },
            },
        },
    });
}

/* ---------- 資產分類金額（橫向長條） ---------- */
function catChart(Chart, DL, canvas, data, dark) {
    const th = theme(dark);
    return new Chart(canvas, {
        type: 'bar',
        plugins: [DL],
        data: {
            labels: data.map((x) => t(x.name)),
            datasets: [{ data: data.map((x) => Math.round(x.value)), backgroundColor: data.map((x) => x.color.replace(', 0.4)', ', 0.2)')), borderColor: data.map((x) => x.color.replace(/rgba\((.+), 0\.4\)/, 'rgb($1)')), borderWidth: 2, borderRadius: 4, borderSkipped: 'left' }],
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { right: 56 } },
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => ` ${t('$ {n} 元', { n: zh(c.parsed.x) })}` } },
                datalabels: { anchor: 'end', align: 'end', color: th.label, font: { weight: 'bold', size: 12 }, formatter: (v) => `$ ${t('{n}萬', { n: wan1(v) })}` },
            },
            scales: {
                x: { grid: { color: th.grid }, ticks: { color: th.tick, callback: (v) => t('{n}萬', { n: wan1(v).replace(/\.0$/, '') }) } },
                y: { ticks: { color: dark ? '#d0d0d0' : '#555' } },
            },
        },
    });
}

/* ---------- 資產配置趨勢 ---------- */
const ALLOC_LINES = [
    ['stock', '股票', 'rgb(75, 192, 192)'],
    ['bond', '債券', 'rgb(255, 159, 64)'],
    ['gold', '黃金', 'rgb(255, 205, 86)'],
    ['cash', '現金', 'rgb(153, 102, 255)'],
];
function atrendChart(Chart, DL, canvas, d, dark) {
    const th = theme(dark);
    return new Chart(canvas, {
        type: 'line',
        data: { labels: d.labels, datasets: ALLOC_LINES.map(([k, l, c]) => ({ label: t(l), data: d[k], borderColor: c, backgroundColor: c, borderWidth: 2, pointRadius: 0, tension: 0.25, spanGaps: true })) },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { display: false }, datalabels: { display: false }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${c.parsed.y ?? '-'}%` } } },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: {
                        color: th.tick,
                        font: { size: 10 },
                        autoSkip: false,
                        maxRotation: 0,
                        // 只在每月第一週標月份
                        callback(_v, i) {
                            const dt = dayjs(this.chart.data.labels[i]);
                            return dt.isValid() && dt.date() <= 7 ? t('{n}月', { n: dt.month() + 1 }) : '';
                        },
                    },
                },
                y: { min: 0, max: 100, grid: { color: th.grid }, ticks: { color: th.tick, font: { size: 10 }, stepSize: 25, callback: (v) => `${v}%` } },
            },
        },
    });
}

/* ---------- 歷年資產負債結算（資產 / 負債兩組堆疊長條） ---------- */
function yearlyChart(Chart, DL, canvas, y, dark) {
    const th = theme(dark);
    const bp = { barPercentage: 0.7, categoryPercentage: 0.85 };
    // 已賣價差、已結算股利：資料填 0 不佔高度（可能已轉成現金，避免重複計算），真實值只放在 tooltip
    const ghost = (label) => ({ label: t(label), data: y.labels.map(() => 0), backgroundColor: 'rgba(0,0,0,0)', borderColor: 'rgba(0,0,0,0)', borderWidth: 0, stack: 'asset', ...bp });
    const ds = (label, data, rgb, stack = 'asset') => ({ label: t(label), data, backgroundColor: `rgba(${rgb}, 0.2)`, borderColor: `rgb(${rgb})`, borderWidth: 2, stack, ...bp });
    const totalAsset = (i) => (y.assetUnrealizedPriceDiff[i] || 0) + (y.assetStockPrincipal[i] || 0) + (y.assetManual[i] || 0);
    const fmtV = (v) => (Math.abs(v) >= 10000 ? t('{n}萬', { n: (Math.abs(v) / 10000).toFixed(1) }) : Math.abs(v).toLocaleString('zh-TW'));
    const hide = new Set([t('已賣價差'), t('已結算股利')]);
    return new Chart(canvas, {
        type: 'bar',
        plugins: [DL],
        data: {
            labels: y.labels,
            datasets: [
                ghost('已賣價差'),
                ghost('已結算股利'),
                ds('未賣價差', y.assetUnrealizedPriceDiff, '201, 203, 207'),
                ds('股票本金', y.assetStockPrincipal, '75, 192, 192'),
                ds('手動資產', y.assetManual, '54, 162, 235'),
                ds('負債', y.liabilityManual.map((v) => Math.abs(v)), '255, 99, 132', 'liability'),
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 6 } },
            plugins: {
                legend: { position: 'top', labels: { usePointStyle: true, pointStyle: 'rect', padding: 8, font: { size: 10 }, color: dark ? '#ccc' : '#666', filter: (it) => !hide.has(it.text) } },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        title: (it) => (it[0]?.label ? t('{n} 年', { n: it[0].label }) : ''),
                        label: (c) => {
                            const i = c.dataIndex;
                            const v = c.datasetIndex === 0 ? y.assetRealizedPriceDiff[i] || 0 : c.datasetIndex === 1 ? y.assetDividend[i] || 0 : c.parsed.y || 0;
                            const line = `${c.dataset.label}: ${t('$ {n} 元', { n: v.toLocaleString('zh-TW') })}`;
                            return c.datasetIndex === 1 ? [line, '──────────────────'] : line;
                        },
                        afterBody: (it) => {
                            if (!it?.length) return '';
                            const i = it[0].dataIndex;
                            const ta = totalAsset(i);
                            const li = y.liabilityManual[i] || 0;
                            return `\n${t('總資產')}: ${t('$ {n} 元', { n: zh(ta) })}\n${t('總負債')}: ${t('$ {n} 元', { n: zh(li) })}\n${t('淨資產')}: ${t('$ {n} 元', { n: zh(ta - li) })}`;
                        },
                    },
                },
                datalabels: {
                    // 手動資產那段（最上面）標總資產、負債標總負債
                    display: (c) => c.datasetIndex === 4 || c.datasetIndex === 5,
                    align: 'end',
                    anchor: 'end',
                    offset: 4,
                    font: { size: 10, weight: 'bold' },
                    color: dark ? '#ccc' : '#333',
                    formatter: (_v, c) => {
                        const v = c.datasetIndex === 5 ? Math.abs(y.liabilityManual[c.dataIndex] || 0) : totalAsset(c.dataIndex);
                        return v < 1 ? '' : fmtV(v);
                    },
                },
            },
            scales: {
                x: { stacked: true, grid: { display: false }, ticks: { font: { size: 12 }, color: dark ? '#bbb' : '#888' } },
                y: { stacked: true, grace: '8%', grid: { color: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 11 }, color: th.tick, callback: (v) => (Math.abs(v) >= 10000 ? t('{n}萬', { n: (v / 10000).toFixed(0) }) : v.toLocaleString('zh-TW')) } },
            },
        },
    });
}

const BUILD = { bar: barChart, trend: trendChart, alloc: allocChart, cat: catChart, atrend: atrendChart, yearly: yearlyChart };
const UPDATE = {
    bar(c, data) {
        c._raw = data;
        c.data.datasets[0].data = data.map((v) => +wan1(v));
        c.update();
    },
    alloc(c, data) {
        c.data.labels = data.map((x) => t(x.name));
        c.data.datasets[0].data = data.map((x) => x.value);
        c.data.datasets[0].backgroundColor = data.map((x) => x.color);
        c.update('none');
    },
};
