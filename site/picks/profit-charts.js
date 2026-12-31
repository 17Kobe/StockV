/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 價差 / 股利分頁列表下方的圖表（移植 iKDx PriceDiff.vue、Dividend.vue、StockHeatmap.vue）：
// 價差：市值 / 本金 / 價差走勢（近 6 個月；歷史模式為累計已實現）、每月價差、持倉報酬率熱力圖、持股比例、股債金比例、歷年結算；
// 股利：股利發放紀錄（近 18 個月）。
// 熱力圖原本用 chartjs-chart-treemap，這裡改成自己算 squarified treemap 再用 div 畫，不多載一個外掛。
import { loadChart, dayjs } from './libs/chart-lib.js';
import { getStockLogoSvg } from './libs/stock-logos.js';
import { esc, t, tn, LS, isDark, redUp } from './util.js';
import { openInfo } from './dialogs.js';
import { mergedTrend } from './profit-data.js';

const CLASSIC = [
    'rgba(54, 162, 235, 0.5)', 'rgba(255, 99, 132, 0.5)', 'rgba(255, 159, 64, 0.5)', 'rgba(75, 192, 192, 0.5)', 'rgba(153, 102, 255, 0.5)', 'rgba(201, 203, 207, 0.5)', 'rgba(255, 99, 71, 0.5)', 'rgba(255, 193, 7, 0.5)',
    'rgba(139, 195, 74, 0.5)', 'rgba(0, 188, 212, 0.5)', 'rgba(233, 30, 99, 0.5)', 'rgba(121, 85, 72, 0.5)', 'rgba(255, 205, 86, 0.5)', 'rgba(158, 158, 158, 0.5)', 'rgba(255, 87, 34, 0.5)', 'rgba(63, 81, 181, 0.5)',
];
const EXTENDED = ['#42a5f5', '#ffa726', '#66bb6a', '#ef5350', '#ab47bc', '#26c6da', '#ff7043', '#d4e157', '#8d6e63', '#ec407a', '#5c6bc0', '#ffb300', '#8bc34a', '#00bcd4', '#cddc39', '#607d8b', '#f44336', '#e91e63', '#9c27b0', '#3f51b5'];
const CAT_COLOR = { 股票: 'rgba(54, 162, 235, 0.6)', 債券: 'rgba(255, 159, 64, 0.6)', 黃金: 'rgba(255, 205, 86, 0.6)' };
const zh = (v) => Math.round(v).toLocaleString('zh-TW');
const wan = (v, d = 1) => (Math.abs(v) >= 10000 ? t('{n}萬', { n: (v / 10000).toFixed(d) }) : zh(v));
// 正值紅、負值綠（跟著「紅漲綠跌」設定）
const upColor = () => (redUp() ? 'rgb(238, 51, 51)' : 'rgb(1, 170, 0)');
const dnColor = () => (redUp() ? 'rgb(1, 170, 0)' : 'rgb(238, 51, 51)');
const valColor = (v) => (v > 0 ? upColor() : v < 0 ? dnColor() : '#fff');
const tickColor = () => (isDark() ? '#aaa' : '#666');

/* ================= 版面 ================= */
const show = LS.get('pfTrendShow', { mv: true, pr: true, pd: true });
function checks(key) {
    const box = (k, label, color) => `<label class="pf-ck" style="--c:${color}"><input type="checkbox" data-ck="${k}" data-for="${key}"${show[k] ? ' checked' : ''}><i></i><span>${t(label)}</span></label>`;
    return `<div class="pf-cks">${box('mv', '市值', '#ffa500')}${box('pr', '本金', '#66bb6a')}${box('pd', '價差', '#4fc3f7')}</div>`;
}
const sec = (key, title, inner, cls = '') => `<section class="pf-sec gpanel${cls}" data-chart="${key}" hidden><div class="pf-ttl">${title}</div>${inner}</section>`;
const cv = (cls = '') => `<div class="pf-cv${cls}"><canvas></canvas></div>`;

/** 列表下方的圖表區骨架（資料到了才顯示各區塊） */
export function chartsHtml(tab, mode) {
    if (tab === 'div') return `<div class="pf-charts">${sec('dividend', t('股利發放紀錄（近18個月）'), cv(' tall'))}</div>`;
    const h = [];
    if (mode !== 'hist') h.push(sec('trend', t(mode === 'all' ? '全部累計市值、本金、價差走勢（含已實現，近6個月）' : '累計市值、本金、價差走勢（近6個月）'), checks('trend') + cv()));
    else h.push(sec('histTrend', t('累計已實現 市值、本金、價差走勢（近6個月）'), checks('histTrend') + cv()));
    h.push(sec('monthly', t('每月價差（近12個月）'), cv()));
    if (mode !== 'hist') {
        h.push(
            sec(
                'heat',
                `${t('持倉報酬率熱力圖')}<button class="pf-help" data-pfhelp="heat" aria-label="${t('圖表說明')}">?</button>`,
                `<div class="pf-heat"></div><div class="pf-legend"><span>${t('跌')}</span>${[-1, -0.5, 0, 0.5, 1].map((x) => `<i style="background:${heatColor(x * 0.3)}"></i>`).join('')}<span>${t('漲')}</span></div>`,
            ),
        );
        h.push(sec('pie', t('目前持股比例'), cv(' pie')));
        h.push(sec('cat', t('目前股債金持股比例'), cv(' pie')));
    }
    h.push(sec('yearly', t('歷年結算'), cv()));
    return `<div class="pf-charts">${h.join('')}</div>`;
}

/* ================= 共用：自訂 tooltip（iKDx 的黑底 HTML tooltip） ================= */
let tipEl = null;
function tip() {
    if (!tipEl) {
        tipEl = document.createElement('div');
        tipEl.className = 'pf-tip';
        document.body.appendChild(tipEl);
    }
    return tipEl;
}
export function hideTip() {
    if (tipEl) tipEl.style.opacity = '0';
}
function placeTip(context, html) {
    const el = tip();
    const m = context.tooltip;
    if (m.opacity === 0) return void (el.style.opacity = '0');
    el.innerHTML = html;
    const r = context.chart.canvas.getBoundingClientRect();
    el.style.left = '-9999px';
    el.style.opacity = '1';
    requestAnimationFrame(() => {
        const w = el.offsetWidth,
            hgt = el.offsetHeight;
        let left = r.left + m.caretX + 10;
        if (left + w > innerWidth - 10) left = r.left + m.caretX - w - 10;
        left = Math.max(10, left);
        const top = Math.max(10, Math.min(r.top + m.caretY, innerHeight - hgt - 10));
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
    });
}
const fmtSlash = (d) => {
    const p = String(d || '').split('-');
    return p.length === 3 ? `${p[0]}/${+p[1]}/${+p[2]}` : d;
};
const signed = (v) => `${v >= 0 ? '+' : ''}${zh(v)}`;
function stockLines(datasets, idx, extra) {
    const list = (datasets || [])
        .map((ds) => {
            const v = ds.data?.[idx];
            return v == null ? null : { name: tn(ds.stockName || ds.stockId), value: v, ds };
        })
        .filter((x) => x && (!extra?.skipZero || x.value !== 0))
        .sort((a, b) => b.value - a.value);
    if (!list.length) return '';
    return `<div class="pf-tip-sep">${list.map((x) => `<div>${esc(x.name)}: <b style="color:${valColor(x.value)}">${signed(x.value)}</b> ${t('元')}${extra?.tail ? extra.tail(x, idx) : ''}</div>`).join('')}</div>`;
}

/* ================= 圖表實例管理 ================= */
const inst = new Map(); // key → { chart, sig }
export function destroyCharts() {
    inst.forEach((v) => v.chart?.destroy?.());
    inst.clear();
    heatRO?.disconnect();
    heatRO = null;
    hideTip();
}

/**
 * 依資料更新圖表；資料沒變的圖表不重畫
 * @param {HTMLElement} root  .pf-charts
 * @param {{tab:string, mode:string, charts:object, pies:{holding:any[],category:any[]}, rows:object[]}} o
 */
export async function updateCharts(root, o) {
    if (!root) return;
    const { Chart, ChartDataLabels } = await loadChart();
    if (!root.isConnected) return;
    const dark = isDark();
    const c = o.charts;
    const specs = {};
    if (o.tab === 'div') specs.dividend = c.dividend;
    else {
        if (o.mode !== 'hist') {
            specs.trend = o.mode === 'all' ? mergedTrend(c.trend, c.histTrend) : c.trend;
            specs.heat = heatItems(o.rows);
            specs.pie = o.pies.holding;
            specs.cat = o.pies.category;
        } else specs.histTrend = c.histTrend;
        specs.monthly = c.monthly;
        specs.yearly = c.yearly;
    }
    for (const [key, data] of Object.entries(specs)) {
        const sec = root.querySelector(`[data-chart="${key}"]`);
        if (!sec) continue;
        const has = Array.isArray(data) ? data.length > 0 : data?.labels?.length > 0;
        sec.hidden = !has;
        if (!has) {
            inst.get(key)?.chart?.destroy?.();
            inst.delete(key);
            continue;
        }
        const sig = JSON.stringify([data, dark, redUp(), key.includes('rend') ? show : 0]);
        const cur = inst.get(key);
        if (cur && cur.sig === sig && cur.el?.isConnected) continue;
        cur?.chart?.destroy?.();
        if (key === 'heat') {
            renderHeat(sec.querySelector('.pf-heat'), data);
            inst.set(key, { sig, el: sec, chart: null });
            continue;
        }
        const canvas = sec.querySelector('canvas');
        const chart = BUILD[key](Chart, ChartDataLabels, canvas, data, dark, sec);
        inst.set(key, { chart, sig, el: canvas });
    }
}
/** 勾選 市值 / 本金 / 價差（回傳 true 表示是這個模組的勾選框） */
export function onCheck(input, root, o) {
    if (!input?.dataset.ck) return false;
    show[input.dataset.ck] = input.checked;
    LS.set('pfTrendShow', show);
    updateCharts(root, o);
    return true;
}
export function onHelp(btn) {
    if (btn?.dataset.pfhelp !== 'heat') return false;
    openInfo(
        t('持倉報酬率熱力圖'),
        `${t('此圖一眼呈現「目前持股」的整體獲利分布：')}<br><br>• <b>${t('方塊大小')}</b>：${t('代表該股票的持有市值，市值越高方塊越大。')}<br>• <b>${t('顏色')}</b>：${t('代表該股票的整體報酬率（自持有以來的累積損益比例）。紅色為獲利、綠色為虧損，顏色越深表示報酬率絕對值越大（飽和上限約 ±30%）。')}`,
    );
    return true;
}

/* ================= 走勢圖（目前 / 全部 / 歷史） ================= */
function trendChart(Chart, DL, canvas, d, dark, sec, hist) {
    const { labels, totalTrend, datasets, totalMarketValueTrend, totalPrincipalTrend } = d;
    const pre = hist ? '累計' : '總';
    const line = (label, data, color, bg) => ({ label, data: data || [], borderColor: color, backgroundColor: bg, borderWidth: 2.5, fill: true, tension: 0.4, pointRadius: 0, pointHoverRadius: 5, pointBackgroundColor: color, pointBorderColor: '#fff', pointBorderWidth: 2 });
    const ds = [];
    if (show.pd) ds.push(line(t(`${pre}價差`), totalTrend, '#4fc3f7', 'rgba(79, 195, 247, 0.3)'));
    if (show.mv) ds.push(line(t(`${pre}市值`), totalMarketValueTrend, '#ff9800', 'rgba(255, 152, 0, 0.15)'));
    if (show.pr) ds.push(line(t(`${pre}本金`), totalPrincipalTrend, '#66bb6a', 'rgba(102, 187, 106, 0.15)'));
    return new Chart(canvas, {
        type: 'line',
        data: { labels, datasets: ds },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: 0 },
            clip: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { display: false },
                datalabels: { display: false },
                tooltip: {
                    enabled: false,
                    external(context) {
                        const idx = context.tooltip.dataPoints?.[0]?.dataIndex;
                        if (idx === undefined) return placeTip(context, '');
                        const tot = totalTrend[idx] || 0;
                        const html =
                            `<div class="pf-tip-h">${fmtSlash(labels[idx])}</div>` +
                            `<div>${t('累計價差')}: <b style="color:${valColor(tot)}">${signed(tot)}</b> ${t('元')}</div>` +
                            `<div>${t(`${pre}市值`)}: <b style="color:#ff9800">${zh(totalMarketValueTrend?.[idx] || 0)}</b> ${t('元')}</div>` +
                            `<div>${t(`${pre}本金`)}: <b style="color:#66bb6a">${zh(totalPrincipalTrend?.[idx] || 0)}</b> ${t('元')}</div>` +
                            stockLines(datasets, idx);
                        placeTip(context, html);
                    },
                },
            },
            scales: {
                x: {
                    offset: true,
                    grid: { display: false },
                    ticks: {
                        maxRotation: 0,
                        autoSkip: true,
                        maxTicksLimit: 8,
                        font: { size: 11 },
                        color: tickColor(),
                        callback: (v, i) => {
                            const p = String(labels[i] || '').split('-');
                            return p.length === 3 ? (+p[1] === 1 ? p[0] : t('{n}月', { n: +p[1] })) : labels[i];
                        },
                    },
                },
                y: {
                    position: 'right',
                    min: 0,
                    grid: { color: dark ? 'rgba(255,255,255,0.1)' : '#f0f0f0' },
                    afterFit: (s) => (s.width = 0), // 刻度畫在圖內（mirror），右側不留空白
                    ticks: { mirror: true, align: 'inner', crossAlign: 'near', padding: -2, font: { size: 11 }, color: tickColor(), callback: (v) => wan(v) },
                },
            },
        },
    });
}

/* ================= 每月價差 ================= */
function monthlyChart(Chart, DL, canvas, d, dark, sec) {
    const { labels, monthlyData, realizedData, unrealizedData, datasets } = d;
    const avg = monthlyData.reduce((n, v) => n + (Number(v) || 0), 0) / (monthlyData.length || 1);
    const avgText = Math.abs(avg) >= 10000 ? `${avg < 0 ? '-' : ''}${t('{n}萬', { n: (Math.abs(avg) / 10000).toFixed(1) })}` : `${avg < 0 ? '-' : ''}${zh(Math.abs(avg))}`;
    sec.querySelector('.pf-ttl').textContent = monthlyData.length ? t('每月價差（近12個月，平均 {avg}/月）', { avg: avgText }) : t('每月價差（近12個月）');
    const pos = 'rgba(79, 195, 247, 0.3)',
        neg = 'rgba(255, 99, 132, 0.2)';
    return new Chart(canvas, {
        type: 'bar',
        plugins: [DL],
        data: {
            labels,
            datasets: [
                {
                    label: t('每月價差'),
                    data: monthlyData,
                    backgroundColor: monthlyData.map((v) => (v > 0 ? pos : v < 0 ? neg : 'rgba(201, 203, 207, 0.2)')),
                    borderColor: monthlyData.map((v) => (v > 0 ? '#4fc3f7' : v < 0 ? 'rgb(255, 99, 132)' : 'rgb(201, 203, 207)')),
                    borderWidth: 1,
                    barThickness: 14,
                    maxBarThickness: 18,
                    minBarLength: 6,
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false, axis: 'x' },
            layout: { padding: { top: 24 } },
            plugins: {
                legend: { display: false },
                tooltip: {
                    enabled: false,
                    external(context) {
                        const idx = context.tooltip.dataPoints?.[0]?.dataIndex;
                        if (idx === undefined) return placeTip(context, '');
                        const p = String(labels[idx] || '').split('-');
                        const v = monthlyData[idx] || 0;
                        const rv = realizedData?.[idx] || 0,
                            uv = unrealizedData?.[idx] || 0;
                        let html = `<div class="pf-tip-h">${p.length >= 2 ? t('{y}年{m}月', { y: p[0], m: +p[1] }) : labels[idx]}</div><div>${t('每月價差')}: <b style="color:${valColor(v)}">${signed(v)}</b> ${t('元')}</div>`;
                        if (rv || uv) html += `<div class="pf-tip-s"><span style="color:${valColor(uv)}">${t('未賣')}: ${signed(uv)} ${t('元')}</span>${rv ? `&nbsp;│&nbsp;<span style="color:${valColor(rv)}">${t('已賣')}: ${signed(rv)} ${t('元')}</span>` : ''}</div>`;
                        html += stockLines(datasets, idx, {
                            skipZero: true,
                            tail: (x) => {
                                const r = x.ds.realizedData?.[idx] || 0,
                                    u = x.ds.unrealizedData?.[idx] || 0;
                                if (r && u) return `<br><small style="color:${valColor(u)}">${t('未賣')}:${signed(u)}</small><small> │ </small><small style="color:${valColor(r)}">${t('已賣')}:${signed(r)}</small>`;
                                if (r) return ` <small style="color:${valColor(r)}">(${t('已賣')})</small>`;
                                if (u) return ` <small style="color:#aaa">(${t('持倉')})</small>`;
                                return '';
                            },
                        });
                        placeTip(context, html);
                    },
                },
                datalabels: {
                    anchor: 'end',
                    align: 'top',
                    offset: 2,
                    font: { size: 11, weight: 550 },
                    color: dark ? '#ccc' : '#222',
                    formatter: (v) => (v === 0 ? '' : Math.abs(v) >= 10000 ? t('{n}萬', { n: (Math.abs(v) / 10000).toFixed(1) }) : zh(Math.abs(v))),
                },
            },
            scales: {
                x: {
                    type: 'time',
                    time: { unit: 'month', displayFormats: { month: 'M' }, tooltipFormat: 'YYYY-MM' },
                    grid: { display: false },
                    ticks: {
                        autoSkip: false,
                        maxRotation: 0,
                        minRotation: 0,
                        font: { size: 11 },
                        color: tickColor(),
                        callback: (v) => {
                            const d0 = new Date(v);
                            return d0.getMonth() === 0 ? String(d0.getFullYear()) : t('{n}月', { n: d0.getMonth() + 1 });
                        },
                    },
                },
                y: {
                    beginAtZero: true,
                    grid: { color: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' },
                    ticks: { font: { size: 11 }, color: tickColor(), callback: (v) => (Math.abs(v) >= 10000 ? t('{n}萬', { n: (v / 10000).toFixed(0) }) : zh(v)) },
                },
            },
        },
    });
}

/* ================= 圓餅圖（持股比例 / 股債金比例），扇形標籤旁畫 logo ================= */
const logoCache = new Map();
function logoImg(key, svg, chart) {
    if (!svg) return null;
    if (logoCache.has(key)) return logoCache.get(key);
    const img = new Image();
    img.onload = () => {
        try {
            chart?.draw();
        } catch (e) {
            /* 圖表可能已銷毀 */
        }
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    logoCache.set(key, img);
    return img;
}
// 左上象限（9～12 點）的 logo 沿「圓心 → 質心」往外放；其它方位放在文字左側（同 iKDx createPieLogoPlugin）
function pieLogoPlugin(Chart, cfg) {
    return {
        id: 'pieLogoLabels',
        afterDatasetsDraw(chart) {
            const items = cfg.items;
            const meta = chart.getDatasetMeta(0);
            const total = items.reduce((s, it) => s + (Number(it.value) || 0), 0);
            if (!items.length || !meta?.data || total <= 0) return;
            const ctx = chart.ctx;
            const size = cfg.logoSize;
            const lh = cfg.fontSize * 1.2;
            items.forEach((item, i) => {
                const arc = meta.data[i];
                const pct = ((Number(item.value) || 0) / total) * 100;
                if (!arc || pct <= (cfg.minPercent ?? 0)) return;
                const { key, svg } = cfg.logo(item);
                const img = logoImg(key, svg, chart);
                if (!img || !img.complete || !img.naturalWidth) return;
                const c = arc.getCenterPoint();
                ctx.save();
                ctx.font = `bold ${cfg.fontSize}px ${Chart.defaults.font.family}`;
                const lines = cfg.lines(item, pct);
                const mw = Math.max(...lines.map((l) => ctx.measureText(String(l)).width));
                const bh = lines.length * lh;
                const dx = c.x - arc.x,
                    dy = c.y - arc.y;
                let x, y;
                if (dx < 0 && dy < 0) {
                    const r = Math.hypot(dx, dy) || 1;
                    const ux = dx / r,
                        uy = dy / r;
                    const dist = Math.min(Math.abs(ux) > 1e-6 ? mw / 2 / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-6 ? bh / 2 / Math.abs(uy) : Infinity);
                    const off = dist + cfg.gap + size / 2;
                    x = c.x + ux * off - size / 2;
                    y = c.y + uy * off - size / 2;
                } else {
                    x = c.x - mw / 2 - cfg.gap - size;
                    y = c.y - size / 2;
                }
                ctx.drawImage(img, x, y, size, size);
                ctx.restore();
            });
        },
    };
}
const split7 = (s) => {
    const out = [];
    for (let i = 0; i < s.length; i += 7) out.push(s.slice(i, i + 7));
    return out;
};
function pieChart(Chart, DL, canvas, items, dark, sec, cat) {
    const total = items.reduce((s, x) => s + x.value, 0);
    const pal = [...CLASSIC, ...EXTENDED];
    const fs = cat ? 16 : 14;
    const nm = (it) => (cat ? t(it.name || '') : tn(it.name || ''));
    const lines = (it, pct) => (cat ? [nm(it), `${pct.toFixed(1)}%`] : [...split7(nm(it)), `${pct.toFixed(1)}%`]);
    return new Chart(canvas, {
        type: 'doughnut',
        plugins: [
            DL,
            pieLogoPlugin(Chart, {
                items,
                logo: (it) =>
                    cat ? { key: `cat:${it.name}|${dark}`, svg: getStockLogoSvg(it.name, '', '', dark) } : { key: `${it.id}|${dark}`, svg: getStockLogoSvg(it.id, '', '', dark) },
                lines,
                fontSize: fs,
                logoSize: cat ? 20 : 18,
                gap: cat ? 16 : 14,
                minPercent: cat ? 0 : 3,
            }),
        ],
        data: {
            labels: items.map((x) => nm(x)),
            datasets: [{ data: items.map((x) => x.value), backgroundColor: cat ? items.map((x) => CAT_COLOR[x.name] || CLASSIC[0]) : items.map((_, i) => pal[i % pal.length]), borderWidth: 3, borderColor: dark ? '#1e1e1e' : '#fff' }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '50%',
            animation: cat ? { duration: 800 } : undefined,
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => `${c.label || ''}: $ ${zh(c.parsed || 0)} ${t('元')} (${(((c.parsed || 0) / total) * 100).toFixed(1)}%)` } },
                datalabels: {
                    display: cat ? true : (c) => (c.dataset.data[c.dataIndex] / total) * 100 > 3,
                    color: '#222',
                    backgroundColor: 'rgba(255, 255, 255, 0.5)',
                    borderRadius: cat ? 6 : 4,
                    padding: cat ? { top: 8, right: 12, bottom: 8, left: 12 } : { top: 6, right: 10, bottom: 6, left: 10 },
                    font: { size: fs, weight: 'bold' },
                    formatter: (v, c) => lines(items[c.dataIndex], (v / total) * 100),
                    anchor: 'center',
                    align: 'center',
                    offset: 0,
                    textAlign: 'center',
                    clip: false,
                },
            },
        },
    });
}

/* ================= 歷年結算（堆疊長條） ================= */
function yearlyChart(Chart, DL, canvas, d, dark) {
    const { labels, assetRealizedPriceDiff: r = [], assetUnrealizedPriceDiff: u = [], assetDividend: dv = [] } = d;
    const net = (i) => (r[i] || 0) + (u[i] || 0) + (dv[i] || 0);
    const bar = (label, data, bg, bd) => ({ label, data, backgroundColor: bg, borderColor: bd, borderWidth: 2, stack: 'settlement', barPercentage: 0.6, categoryPercentage: 0.7 });
    return new Chart(canvas, {
        type: 'bar',
        plugins: [DL],
        data: {
            labels,
            datasets: [bar(t('已賣價差'), r, 'rgba(102, 187, 106, 0.7)', '#4caf50'), bar(t('未賣價差'), u, 'rgba(79, 195, 247, 0.3)', '#4fc3f7'), bar(t('已結算股利'), dv, 'rgba(255, 167, 38, 0.7)', '#fb8c00')],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 24 } },
            plugins: {
                legend: { display: true, position: 'top', labels: { usePointStyle: true, pointStyle: 'rect', padding: 12, font: { size: 11 }, color: dark ? '#ccc' : '#666' } },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        title: (it) => (it[0]?.label ? t('{n} 年', { n: it[0].label }) : ''),
                        label: (c) => `${c.dataset.label}: ${signed(c.parsed.y || 0)} ${t('元')}`,
                        afterBody: (it) => (it?.length ? `\n${t('淨結算')}: ${signed(net(it[0].dataIndex))} ${t('元')}` : ''),
                    },
                },
                datalabels: {
                    display: (c) => c.datasetIndex === 2,
                    align: 'end',
                    anchor: 'end',
                    offset: 4,
                    font: { size: 10, weight: 'bold' },
                    color: dark ? '#ccc' : '#222',
                    formatter: (v, c) => {
                        const tot = net(c.dataIndex);
                        return Math.abs(tot) < 1 ? '' : Math.abs(tot) >= 10000 ? t('{n}萬', { n: (tot / 10000).toFixed(1) }) : zh(tot);
                    },
                },
            },
            scales: {
                x: { stacked: true, grid: { display: false }, ticks: { font: { size: 12 }, color: tickColor() } },
                y: { stacked: true, grid: { color: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 11 }, color: tickColor(), callback: (v) => (Math.abs(v) >= 10000 ? t('{n}萬', { n: (v / 10000).toFixed(0) }) : zh(v)) } },
            },
        },
    });
}

/* ================= 股利發放紀錄（近 18 個月，歷史 + 未來堆疊） ================= */
function dividendChart(Chart, DL, canvas, d, dark) {
    const from = dayjs().subtract(18, 'month').startOf('month');
    const labels = d.labels.filter((m) => dayjs(m).isAfter(from));
    const hist = d.historyData.slice(-labels.length);
    const fut = d.futureData.slice(-labels.length);
    const tot = hist.map((v, i) => v + (fut[i] || 0));
    const mx = Math.max(...tot, 0);
    const yMax = mx > 0 ? Math.ceil((mx * 1.25) / 100) * 100 : undefined;
    let maxDate = labels.length ? labels.at(-1) : dayjs().add(1, 'month').format('YYYY-MM-DD');
    if (maxDate < dayjs().format('YYYY-MM-DD')) maxDate = dayjs().format('YYYY-MM-DD');
    const tc = dark ? '#bbb' : '#666',
        ttl = dark ? '#aaa' : '#666';
    const ds = (label, data, c) => ({ label, data, backgroundColor: `rgba(${c}, 0.7)`, borderColor: `rgba(${c}, 1)`, borderWidth: 2, barPercentage: 0.9, categoryPercentage: 0.8, stack: 'dividend' });
    return new Chart(canvas, {
        type: 'bar',
        plugins: [DL],
        data: { labels, datasets: [ds(t('歷史配息'), hist, '54, 162, 235'), ds(t('未來配息'), fut, '255, 159, 64')] },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 0, right: 20 } },
            plugins: {
                legend: { display: true, position: 'top', labels: { color: dark ? '#ccc' : '#666' } },
                tooltip: { mode: 'index', intersect: false, callbacks: { label: (c) => `${c.dataset.label}: $ ${zh(c.parsed.y || 0)} ${t('元')}` } },
                datalabels: {
                    display: (c) => c.datasetIndex === 1,
                    anchor: 'end',
                    align: 'end',
                    clamp: true,
                    color: dark ? '#ddd' : '#333',
                    font: { weight: 'bold', size: 11 },
                    formatter: (v, c) => (tot[c.dataIndex] ? `$${zh(tot[c.dataIndex])}` : ''),
                },
            },
            scales: {
                x: {
                    type: 'time',
                    time: { unit: 'month', displayFormats: { month: 'YYYY-MM' } },
                    min: labels[0],
                    max: maxDate,
                    offset: true,
                    title: { display: true, text: t('發放日期'), color: ttl },
                    ticks: { color: tc, font: { weight: '600', size: 11 }, callback: (v) => (dayjs(v).month() === 0 ? String(dayjs(v).year()) : t('{n}月', { n: dayjs(v).month() + 1 })) },
                },
                y: {
                    beginAtZero: true,
                    stacked: true,
                    max: yMax,
                    title: { display: true, text: t('股利所得 ($)'), color: ttl },
                    grid: { color: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)' },
                    ticks: { color: tc, font: { weight: '600', size: 11 }, callback: (v) => `$${zh(v)}` },
                },
            },
        },
    });
}

const BUILD = {
    trend: (C, DL, cv, d, dark, sec) => trendChart(C, DL, cv, d, dark, sec, false),
    histTrend: (C, DL, cv, d, dark, sec) => trendChart(C, DL, cv, d, dark, sec, true),
    monthly: monthlyChart,
    pie: (C, DL, cv, d, dark, sec) => pieChart(C, DL, cv, d, dark, sec, false),
    cat: (C, DL, cv, d, dark, sec) => pieChart(C, DL, cv, d, dark, sec, true),
    yearly: yearlyChart,
    dividend: dividendChart,
};

/* ================= 持倉報酬率熱力圖（方塊大小 = 市值^0.5，顏色 = 報酬率，±30% 飽和） ================= */
function heatItems(rows) {
    return (rows || [])
        .filter((r) => (r.currentMarketValue ?? r.marketValue ?? 0) > 0 && r.hasHolding !== false)
        .map((r) => ({ id: r.id, name: tn(r.name), value: typeof (r.currentReturnRate ?? r.returnRate) === 'number' ? (r.currentReturnRate ?? r.returnRate) : 0, weight: r.currentMarketValue ?? r.marketValue ?? 0 }));
}
function heatColor(v) {
    const k = Math.min(Math.abs(v || 0) / 0.3, 1);
    const up = redUp() ? 2 : 140,
        dn = redUp() ? 140 : 2;
    if (v > 0) return `hsl(${up}, ${up === 2 ? 72 : 52}%, ${(up === 2 ? 58 : 54) - (up === 2 ? 20 : 18) * k}%)`;
    if (v < 0) return `hsl(${dn}, ${dn === 2 ? 72 : 52}%, ${(dn === 2 ? 58 : 54) - (dn === 2 ? 20 : 18) * k}%)`;
    return isDark() ? 'hsl(0, 0%, 42%)' : 'hsl(0, 0%, 60%)';
}
// Squarified treemap（Bruls 等人）：items 的 area 總和 = w*h
function squarify(items, x, y, w, h) {
    const out = [];
    const rest = items.slice();
    while (rest.length) {
        const short = Math.min(w, h);
        let row = [],
            best = Infinity;
        while (rest.length) {
            const cand = [...row, rest[0]];
            const s = cand.reduce((n, it) => n + it.area, 0);
            const mx = Math.max(...cand.map((it) => it.area)),
                mn = Math.min(...cand.map((it) => it.area));
            const worst = Math.max((short * short * mx) / (s * s), (s * s) / (short * short * mn));
            if (row.length && worst > best) break;
            row = cand;
            best = worst;
            rest.shift();
        }
        const s = row.reduce((n, it) => n + it.area, 0);
        if (w >= h) {
            const cw = s / h;
            let cy = y;
            row.forEach((it) => {
                const ch = it.area / cw;
                out.push({ ...it, x, y: cy, w: cw, h: ch });
                cy += ch;
            });
            x += cw;
            w -= cw;
        } else {
            const rh = s / w;
            let cx = x;
            row.forEach((it) => {
                const rw = it.area / rh;
                out.push({ ...it, x: cx, y, w: rw, h: rh });
                cx += rw;
            });
            y += rh;
            h -= rh;
        }
    }
    return out;
}
const units = (ch) => (/[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]/.test(ch) ? 1 : 0.55);
function fit(str, max) {
    let u = 0,
        r = '';
    for (const ch of Array.from(str)) {
        if (u + units(ch) > max) return r ? `${r}…` : ch;
        u += units(ch);
        r += ch;
    }
    return r;
}
let heatRO = null;
function renderHeat(box, items) {
    const n = items.length;
    const H = n <= 4 ? 200 : n <= 8 ? 260 : n <= 16 ? 340 : n <= 30 ? 420 : 500;
    box.style.height = `${H}px`;
    const draw = () => {
        const W = box.clientWidth;
        if (!W) return;
        const ws = items.map((it) => Math.pow(Math.max(Number(it.weight) || 0, 0.0001), 0.5));
        const sum = ws.reduce((a, b) => a + b, 0);
        const list = items.map((it, i) => ({ ...it, area: (ws[i] / sum) * W * H })).sort((a, b) => b.area - a.area);
        box.innerHTML = squarify(list, 0, 0, W, H)
            .map((r) => {
                const pct = `${r.value > 0 ? '+' : r.value < 0 ? '-' : ''}${Math.abs(r.value * 100).toFixed(2)}%`;
                const big = r.w >= 28 && r.h >= 16;
                const label = big ? `<b>${esc(fit(String(r.name || ''), (r.w - 6) / 12))}</b>${r.h >= 32 ? `<span>${pct}</span>` : ''}` : '';
                return `<div class="pf-hc" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;background:${heatColor(r.value)}" title="${esc(r.name)}　${t('報酬率')}：${pct}">${label}</div>`;
            })
            .join('');
    };
    draw();
    heatRO?.disconnect();
    let w0 = box.clientWidth;
    heatRO = new ResizeObserver(() => {
        if (box.clientWidth !== w0) {
            w0 = box.clientWidth;
            draw();
        }
    });
    heatRO.observe(box);
}
