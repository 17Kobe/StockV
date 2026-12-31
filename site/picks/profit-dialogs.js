/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 價差 / 股利摘要卡點擊後的對話框（移植 iKDx Profit.vue、DialogTodayChange.vue）：
//  - sumDialog：點累計價差 → 📊 累計損益統計（KPI、市值佔比、本金 vs 獲利、各股報酬率 / 價差 / PE 估值、個股明細）
//  - todayDialog：點「今」→ 📅 今日價差明細；點「今年」→ 💰 今年股利明細（同一個元件）
//  - dividendDialog：點累積股利 → 股利明細（總額、各股利來源、最近記錄）
import { openView, useCss } from './views/shell.js';
import { loadChart } from './libs/chart-lib.js';
import { calcValuation, buildAdvice, TIER_CHEAP, TIER_EXPENSIVE, STALE_DAYS } from './libs/valuation-score.js';
import { fetchOutlook } from './data.js';
import * as store from './store.js';
import { esc, t, tn, nameLines, logoSvg, themeStyle, redUp } from './util.js';
import { dec, pctHtml, typeColor, ymdW } from './profit-table.js';

useCss('../profit.css?v=20261230b');

const STOCK_COLORS = ['#FFD700', '#FF6B6B', '#4ECDC4', '#A78BFA', '#F97316', '#06B6D4', '#84CC16', '#FB923C'];
const DIVIDEND_COLORS = ['#3b82f6', '#f97316', '#22c55e', '#a855f7', '#ef4444', '#06b6d4', '#eab308', '#ec4899'];
const fmt = (n) => Math.round(n).toLocaleString('zh-TW');
// 英文名稱換行：依空白分詞，累加到超過 max 個字元就換行
const wrapWords = (str, max) => {
    const out = [];
    for (const w of str.split(' ')) {
        if (out.length && out[out.length - 1].length + 1 + w.length <= max) out[out.length - 1] += ' ' + w;
        else out.push(w);
    }
    return out;
};
const vcls = (v) => (v > 0 ? 'pk-up' : v < 0 ? 'pk-dn' : '');
const signedMoney = (v) => `$ ${v >= 0 ? '+' : '-'}${fmt(Math.abs(v || 0))}`;
const logoBox = (id, type, name, size, color) =>
    `<span class="pf-logo" style="width:${size}px;height:${size}px${color ? `;background:${color}22;border:1.5px solid ${color}66;color:${color}` : ''}">${logoSvg(id, type, (name || '').slice(0, 2))}</span>`;

/** 共用外殼：iKDx 的置中 dialog，配色變數從 #picks 帶過來 */
// width：手機 / 窄視窗的最大寬度（同 iKDx）；wide：電腦版（≥1000px）的寬度，內容改成多欄，一個畫面看完不用捲
export function open(title, width, render, extraTitle = '', wide = width) {
    const api = openView({ titleHtml: `<span class="pf-dttl">${esc(title)}</span>${extraTitle}`, size: 'md', render });
    api.el.classList.add('pf-dlg');
    api.el.style.cssText += `;${themeStyle()};--pf-w:${width}px;--pf-wd:${wide}px`;
    if (!redUp()) api.el.classList.add('greenup');
    return api;
}
/** 數字從 0 跑到目標值（iKDx 的 easeInOutCubic 動畫） */
export function animateNum(el, end, fmtFn, from = 0, duration = 1100) {
    if (!el) return;
    cancelAnimationFrame(el._raf);
    const t0 = performance.now();
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const step = (now) => {
        const p = Math.min((now - t0) / duration, 1);
        el.innerHTML = fmtFn(Math.round(from + (end - from) * ease(p)));
        if (p < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
}

/* ================= 今日價差 / 今年股利明細 ================= */
/**
 * @param {{title:string,totalLabel?:string,barLabel?:string,total:number,items:{id,name,type,todayChange?,change?,changePercent?}[],manual?:{id,name,delta}[]}} o
 *   manual：手動資產今天的變動（資產負債的「今日資產增減明細」才有，同 iKDx DialogTodayChange 的 manualItems）
 */
export function todayDialog(o) {
    const items = o.items || [];
    const manual = o.manual || [];
    const chg = (it) => it.todayChange ?? it.change ?? 0;
    // 沒有商標的股票不畫圖示（留空格子，名稱仍對齊）；資產負債的「今日資產增減明細」會帶 nameColor：名稱依資產屬性上色（同資產清單）
    const typed = typeof o.nameColor === 'function';
    // 沒帶 nameColor（價差 / 股利）就和個股頁表格一樣依市場上色：台股藍、美股紅、基金橘…
    const nameCol = typed ? o.nameColor : (it) => typeColor(it.type);
    const nmStyle = (it) => ` style="color:${nameCol(it)}"`;
    const stockLogo = (it) => `<span class="pf-logo" style="width:34px;height:34px">${logoSvg(it.id, it.type, '')}</span>`;
    const any = items.length || manual.length;
    const subtotal = (v) => `<div class="pf-tsub"><span>${t('小計')}</span><span class="${vcls(v)}">${signedMoney(v)}</span></div>`;
    const stockSum = items.reduce((n, it) => n + chg(it), 0);
    const manualSum = manual.reduce((n, it) => n + (it.delta || 0), 0);
    let chart = null;
    return open(o.title, 420, (body) => {
        const stockList = items.length
            ? `<div class="pf-stitle pf-wonly">${t('個股明細')}</div><div class="pf-tlist">${items
                  .map(
                      (it) => `<div class="pf-trow">${stockLogo(it)}<div class="nm"${nmStyle(it)}>${esc(tn(it.name))}</div>${
                          it.changePercent != null ? `<div class="pc">${pctHtml(it.changePercent)}</div>` : ''
                      }<div class="ch"><span class="pf-badge ${vcls(chg(it))}">${signedMoney(chg(it))}</span></div></div>`,
                  )
                  .join('')}</div>${manual.length ? subtotal(stockSum) : ''}`
            : '';
        const manualList = manual.length
            ? `<div class="pf-stitle">🏦 ${t('手動資產變動')}</div><div class="pf-tlist">${manual
                  .map((it) => `<div class="pf-trow"><div class="nm"${nmStyle(it)}>${esc(it.name)}</div><div class="ch ${vcls(it.delta)}">${signedMoney(it.delta)}</div></div>`)
                  .join('')}</div>${subtotal(manualSum)}`
            : '';
        body.innerHTML = `<div class="pf-dbody pf-today${any ? '' : ' empty'}${items.length ? '' : ' nobar'}"><div class="t1">
          <div class="pf-total"><div class="l">${esc(t(o.totalLabel || '今日總增減'))}</div><div class="v ${vcls(o.total)}">$ ${o.total >= 0 ? '+' : '-'}0</div></div>
          ${
              items.length
                  ? `<div class="pf-stitle">${esc(t(o.barLabel || '各股今日增減'))}</div>
          <div class="pf-hbar" style="height:${Math.min(items.length, 10) * 36 + 16}px"><canvas></canvas></div>`
                  : ''
          }${any ? '' : `<div class="pf-nodata">${t('今日尚無資產變動')}</div>`}</div>
          ${any ? `<div class="t2">${stockList}${manualList}</div>` : ''}</div>`;
        animateNum(body.querySelector('.pf-total .v'), o.total, (v) => `$ ${o.total >= 0 ? '+' : '-'}${fmt(Math.abs(v))}`);
        if (items.length) drawHBar(body.querySelector('.pf-hbar canvas'), items.slice(0, 10), chg, nameCol).then((c) => (chart = c));
        return () => chart?.destroy();
    }, '', items.length > 4 ? 900 : any ? 760 : 420);
}
const deltaLabel = (v) => `$ ${Number(v) >= 0 ? '+' : '-'}${Math.abs(Number(v) || 0).toLocaleString()}`;
async function drawHBar(canvas, items, chg, nameColorFn) {
    const { Chart, ChartDataLabels } = await loadChart();
    if (!canvas.isConnected) return null;
    const dark = !!canvas.closest('.dark');
    const tick = dark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.55)';
    const grid = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    const ctx = canvas.getContext('2d');
    ctx.save();
    const yFont = window.matchMedia('(min-width:1000px)').matches ? 14 : 11; // 電腦版（dialog 的 wide 版面）Y 軸股名放大
    ctx.font = `600 ${yFont}px sans-serif`;
    const yW =Math.max(56, Math.ceil(Math.max(...items.map((s) => ctx.measureText(tn(s.name)).width))) + 8);
    ctx.font = '600 13px sans-serif';
    const maxPos = Math.max(0, ...items.map(chg));
    ctx.restore();
    const rightPad = Math.min(maxPos > 0 ? Math.ceil(ctx.measureText(deltaLabel(maxPos)).width) + 4 + 8 : 12, 80);
    const real = items.map(chg);
    const up = redUp() ? 'rgba(255, 107, 107, 0.75)' : 'rgba(34, 197, 94, 0.75)';
    const dn = redUp() ? 'rgba(34, 197, 94, 0.75)' : 'rgba(255, 107, 107, 0.75)';
    // 金額標籤統一畫在長條外側（放不下時改畫在長條內）
    const labels = {
        id: 'fixedRightLabels',
        afterDraw(c) {
            const g = c.ctx,
                area = c.chartArea,
                zero = c.scales.x.getPixelForValue(0);
            g.save();
            g.font = '600 13px sans-serif';
            g.textBaseline = 'middle';
            c.getDatasetMeta(0).data.forEach((bar, i) => {
                const v = Number(c.data.datasets[0].data[i]) || 0;
                const lb = deltaLabel(v);
                const w = g.measureText(lb).width;
                let x, al;
                if (v >= 0) {
                    x = bar.x + 6;
                    al = 'left';
                    if (x + w > area.right + rightPad) (x = bar.x - 6), (al = 'right');
                    if (al === 'left' && x < zero + 6) x = zero + 6;
                } else {
                    x = bar.x - 6;
                    al = 'right';
                    if (x - w < area.left) (x = bar.x + 6), (al = 'left');
                    if (al === 'right' && x > zero - 6) x = zero - 6;
                }
                g.fillStyle = dark ? '#ddd' : '#333';
                g.textAlign = al;
                g.fillText(lb, x, bar.y);
            });
            g.restore();
        },
    };
    const chart = new Chart(canvas, {
        type: 'bar',
        plugins: [ChartDataLabels, labels],
        data: { labels: items.map((s) => tn(s.name)), datasets: [{ data: items.map(() => 0), backgroundColor: real.map((v) => (v > 0 ? up : dn)), borderRadius: 4, borderSkipped: false }] },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 900, easing: 'easeOutElastic' },
            layout: { padding: { right: rightPad, left: 0 } },
            scales: {
                x: {
                    grid: { color: grid },
                    ticks: {
                        color: tick,
                        font: { size: 10 },
                        callback: (v) => {
                            const n = Number(v);
                            if (!n) return '0';
                            const a = Math.abs(n);
                            const s = a >= 10000 ? t('{n}萬', { n: (a / 10000).toFixed(0) }) : a.toLocaleString();
                            return n >= 0 ? `+${s}` : `-${s}`;
                        },
                    },
                },
                y: { grid: { display: false }, ticks: { color: (c) => nameColorFn(items[c.index]), font: { size: yFont } }, afterFit: (a) => (a.width = yW) },
            },
            plugins: { legend: { display: false }, datalabels: { display: false }, tooltip: { callbacks: { label: (c) => deltaLabel(c.raw) } } },
        },
    });
    // 先用全 0 建圖，下一幀換成真實值，長條從 0 彈出來
    requestAnimationFrame(() => {
        chart.data.datasets[0].data = real;
        chart.update();
    });
    return chart;
}

/* ================= 股利明細 ================= */
export const DIV_LABELS = {
    all: { summary: '全部累計股利', dialogTitle: '🧮 全部累計股利明細', total: '全部總股利', recent: '最近股利記錄' },
    future: { summary: '預期累計股利', dialogTitle: '📅 預期累計股利明細', total: '預期總股利', recent: '最近預期項目' },
    hist: { summary: '已領累計股利', dialogTitle: '💰 已領股利明細', total: '已領總股利', recent: '最近領息記錄' },
};
/**
 * @param {{mode:string,total:number,thisYear:number,byStock:any[],recent:any[]}} o
 */
export function dividendDialog(o) {
    const L = DIV_LABELS[o.mode];
    const max = Math.max(1, ...o.byStock.map((s) => s.total));
    return open(t(L.dialogTitle), 680, (body) => {
        body.innerHTML = `<div class="pf-dbody pf-divd"><div class="d1">
          <div class="pf-total"><div class="l">${esc(t(L.total))}</div><div class="v"><span class="pf-divbig">$&nbsp;+${fmt(o.total)}</span></div>
            ${o.thisYear > 0 ? `<div class="yr">${t('今年累計')} $&nbsp;+${fmt(o.thisYear)}</div>` : ''}</div>
          ${
              o.mode !== 'future' && o.byStock.length
                  ? `<div class="pf-stitle">${t('各股利來源')}</div><div class="pf-dbars">${o.byStock
                        .map(
                            (it, i) =>
                                `<div class="pf-dbar">${logoBox(it.stockId, it.type, it.name, 28, typeColor(it.type))}<div class="nm" style="color:${typeColor(it.type)}">${esc(tn(it.name))}</div><div class="tr"><i style="width:${(it.total / max) * 100}%;background:${DIVIDEND_COLORS[i % DIVIDEND_COLORS.length]}"></i></div><div class="am">$ ${fmt(it.total)}</div></div>`,
                        )
                        .join('')}</div>`
                  : ''
          }</div><div class="d2">
          ${
              o.recent.length
                  ? `<div class="pf-stitle">${esc(t(L.recent))}</div><div class="pf-rlist">${o.recent
                        .map(
                            (r) =>
                                `<div class="pf-rcard" style="border-color:${typeColor(r.type)}33">${logoBox(r.stockId, r.type, r.stockName, 36, typeColor(r.type))}<div class="in"><div class="nm" style="color:${typeColor(r.type)}">${esc(r.stockName)}</div><div class="dt">${ymdW(r.paymentDate)}</div></div><div class="am">$ ${fmt(r.dividendIncome || 0)}</div></div>`,
                        )
                        .join('')}</div>`
                  : `<div class="pf-nodata">${t('目前沒有股利資料')}</div>`
          }</div></div>`;
    }, '', 980);
}

/* ================= 累計損益統計 ================= */
const SUM_VIEW_MODES = [
    ['rate', '報酬率'],
    ['diff', '價差'],
    ['pe', 'PE 估值'],
];
const SUM_VAL_FILTERS = [
    ['all', '全部'],
    ['cheap', '便宜'],
    ['fair', '合理'],
    ['expensive', '偏貴'],
];
const TIER_LABELS = { cheap: '便宜', fair: '合理', expensive: '偏貴' };
const PART_LABELS = { target: '目標價位置', hist: '歷史PE', peg: 'PEG' };
const TIER_COLORS = { cheap: '#3b82f6', fair: '#94a3b8', expensive: '#f97316' }; // 估值用藍 / 灰 / 橘，避免和漲跌色混淆
const BAR_TITLE = { rate: '各股報酬率對比', diff: '各股價差對比', pe: '各股估值分數（越高越便宜）' };
const outlooks = {}; // id → outlook.json（null = 沒有）
const wanLabel = (v) => {
    const r = Math.round((Math.abs(v) / 10000) * 10) / 10;
    return `${v >= 0 ? '+' : '-'}${t('{n}萬', { n: Number.isInteger(r) ? r.toFixed(0) : r.toFixed(1) })}`;
};

/** @param {object[]} rows 價差列表目前模式的列 */
export function sumDialog(rows) {
    const all = rows;
    const sumOf = (arr) => {
        const principal = arr.reduce((n, r) => n + (r.principal || 0), 0);
        const value = arr.reduce((n, r) => n + (r.marketValue || 0), 0);
        const gain = arr.reduce((n, r) => n + (r.priceDiff || 0), 0);
        return { cost: principal, value, gain, rate: principal > 0 ? (gain / principal) * 100 : 0 };
    };
    const stocks = all
        .filter((r) => (r.marketValue || 0) > 0 || (r.principal || 0) > 0)
        .map((r) => ({ id: r.stockId || r.id, type: r.type || '', name: r.name || '', principal: r.principal || 0, marketValue: r.marketValue || 0, priceDiff: r.priceDiff || 0, returnRate: r.returnRate || 0, changePercent: r.changePercent || 0, isBond: (r.name || '').includes('債') }));
    const S = { exBond: false, mode: 'rate', filter: 'all', sort: 'default', expanded: null };
    let charts = [];
    let body = null;
    const items = () => (S.exBond ? stocks.filter((s) => !s.isBond) : stocks);
    const valMap = () => {
        const m = {};
        items().forEach((s) => {
            const o = outlooks[s.id];
            if (!o) return;
            const st = store.get(s.id);
            const pe = st?.metric?.peRatio;
            const v = calcValuation({ price: st?.lastPrice, outlook: o, trailingPe: pe?.value ?? pe?.last, medianPe: pe?.median });
            if (v) m[s.id] = v;
        });
        return m;
    };
    const display = (vm) => {
        let list = items().map((s, colorIdx) => ({ ...s, colorIdx, val: vm[s.id] || null }));
        if (S.mode === 'pe' && S.filter !== 'all') list = list.filter((s) => s.val?.tier === S.filter);
        if (S.sort !== 'default') {
            const metric = (s) => (S.mode === 'rate' ? s.returnRate : S.mode === 'diff' ? s.priceDiff : s.val?.score);
            const dir = S.sort === 'desc' ? -1 : 1;
            list = [...list].sort((a, b) => {
                const x = metric(a),
                    y = metric(b);
                if (x == null && y == null) return 0;
                if (x == null) return 1;
                if (y == null) return -1;
                return (x - y) * dir;
            });
        }
        return list;
    };
    const sortLabel = () => (S.sort === 'default' ? t('預設排序') : `${t({ rate: '報酬率', diff: '價差', pe: '分數' }[S.mode])} ${S.sort === 'desc' ? t('高→低') : t('低→高')}`);
    const u = (s) => dec(s, false, true);

    function kpis() {
        const d = sumOf(items());
        const w = (n) => (Math.abs(n) >= 10000 ? `$${t('{n}萬', { n: (n / 10000).toFixed(1) })}` : `$${fmt(n)}`);
        const sign = d.gain >= 0 ? '+' : '';
        return {
            d,
            cards: [
                ['總報酬率', `${d.rate.toFixed(2)}%`, `${sign}$${fmt(d.gain)} ${t('元')}`, '#FFD700'],
                ['目前市值', w(d.value), `$${fmt(d.value)} ${t('元')}`, '#60a5fa'],
                ['累計本金', w(d.cost), `$${fmt(d.cost)} ${t('元')}`, '#a78bfa'],
                ['累計獲利', w(d.gain), `${sign}${d.rate.toFixed(2)}%`, '#22c55e'],
            ],
        };
    }
    function stockCard(s) {
        const c = STOCK_COLORS[s.colorIdx % STOCK_COLORS.length];
        let right;
        if (S.mode === 'rate') right = `<div class="rt ${vcls(s.returnRate)}">${u(`${(s.returnRate * 100).toFixed(2)}%`)}</div><div class="cp">${pctHtml(s.changePercent)}</div>`;
        else if (S.mode === 'pe')
            right = s.val ? `<div class="sc" style="color:${TIER_COLORS[s.val.tier]}">${s.val.score}</div><div class="tier" style="color:${TIER_COLORS[s.val.tier]}">${t(TIER_LABELS[s.val.tier])}</div>` : '<div class="sc none">—</div>';
        else right = `<span class="pf-badge big ${vcls(s.priceDiff)}">$ ${fmt(s.priceDiff)}</span>`;
        const peLine =
            S.mode === 'pe' ? `<div class="mv">${s.val ? `${t('預估PE')} ${s.val.forwardPe.toFixed(1)}x${s.val.medianPe ? ` · ${t('歷史中位')} ${s.val.medianPe.toFixed(1)}x` : ''}` : t('無預估資料')}</div>` : '';
        const v = s.val;
        const detail =
            S.mode === 'pe' && v && S.expanded === s.id
                ? `<div class="pf-vdet"><div class="g"><span>${t('未來12月預估EPS')}</span><b>${v.ntmEps.toFixed(2)}</b><span>${t('預估PE')}</span><b>${v.forwardPe.toFixed(1)}x</b><span>${t('目前PE（近4季）')}</span><b>${v.trailingPe?.toFixed(1) ?? '-'}x</b><span>${t('歷史中位PE')}</span><b>${v.medianPe?.toFixed(1) ?? '-'}x</b><span>${t('EPS成長')}</span><b>${u(`${v.growthPct?.toFixed(0) ?? '-'}%`)}</b><span>PEG</span><b>${v.peg?.toFixed(2) ?? '-'}</b><span>${t('目標價中值空間')}</span><b>${v.upsidePct != null ? u(`${v.upsidePct >= 0 ? '+' : ''}${v.upsidePct.toFixed(0)}%`) : '-'}</b></div>
              <div class="pt">${t('分數拆解：')}${Object.entries(PART_LABELS)
                  .map(([k, l]) => `<span>${t(l)} ${v.parts[k] != null ? Math.round(v.parts[k]) : '—'}</span>`)
                  .join('')}</div><div class="pt${v.stale ? ' stale' : ''}">${t('預估資料更新：')}${esc(v.updatedAt || '-')}${v.stale ? t('（已逾 {n} 天）', { n: STALE_DAYS }) : ''}</div></div>`
                : '';
        return `<div class="pf-sitem"><div class="pf-scard${S.mode === 'pe' && v ? ' click' : ''}" data-sx="${esc(s.id)}" style="border-color:${c}44">${logoBox(s.id, s.type, s.name, 32, c)}<div class="in"><div class="nm">${esc(tn(s.name))}</div><div class="mv">${t('市值')} $${fmt(s.marketValue)}</div>${peLine}</div><div class="rr">${right}</div></div>${detail}</div>`;
    }
    function advice(vm) {
        const a = buildAdvice(items().map((s) => ({ ...s, val: vm[s.id] || null, score: vm[s.id]?.score ?? null })));
        const col = (title, list, empty, note) =>
            `<div class="col"><p class="tt">${title}</p>${list.length ? list.map((s) => `<div class="it"><div class="ln"><span class="nm">${esc(tn(s.name))}</span><span class="sc" style="color:${TIER_COLORS[s.val.tier]}">${s.score}</span></div><div class="nt">${note(s)}</div></div>`).join('') : `<p class="em">${t(empty)}</p>`}</div>`;
        return `<div class="pf-adv">${col(`🛒 ${t('有錢先買')}`, a.buy, '目前沒有明顯便宜的標的', (s) => `${t('預估PE')} ${s.val.forwardPe.toFixed(1)}x · ${t('佔比')} ${u(`${s.weightPct.toFixed(0)}%`)}`)}${col(
            `💸 ${t('缺錢先賣')}`,
            a.sell,
            '目前沒有明顯偏貴的持股',
            (s) => `${t('預估PE')} ${s.val.forwardPe.toFixed(1)}x · ${t('報酬')} ${u(`${(s.returnRate * 100).toFixed(0)}%`)} · ${t('佔比')} ${u(`${s.weightPct.toFixed(0)}%`)}`,
        )}</div>`;
    }
    const FORMULA = `<div class="pf-formula"><p class="tt">📖 ${t('分數怎麼算')}</p>
      <p>${t('<b>預估PE</b> = 現價 ÷ 未來 12 個月 EPS。未來 12 個月 EPS 取 outlook 的今年與明年 EPS 區間中值，依剩餘時間加權（例如 10 月時今年約 21%、明年約 79%）；非曆年財年依財年結束月份換算。')}</p>
      <p>${t('<b>估值分數（0–100，越高越便宜）</b> = 三項加權平均：')}</p>
      <ul><li>${t('<b>目標價位置 40%</b>：現價在未來 12 個月目標價 Low～High 區間的位置。貼近 Low 為 100 分，貼近 High 為 0 分。')}</li>
      <li>${t('<b>歷史PE 40%</b>：目前 PE（近 4 季）相對歷史中位數。等於中位數 50 分，低一半為 100 分，高 50% 為 0 分。')}</li>
      <li>${t('<b>PEG 20%</b>：預估PE ÷ 預估EPS成長率(%)。PEG ≤ 0.5 為 100 分，≥ 2 為 0 分；EPS 沒有成長為 0 分。')}</li></ul>
      <p>${t('缺少某一項資料時，其餘項目的權重會自動重新分配。')}</p>
      <p>${t('<b>等級</b>：≥ {cheap} 便宜、{exp}～{mid} 合理、&lt; {exp} 偏貴。', { cheap: TIER_CHEAP, exp: TIER_EXPENSIVE, mid: TIER_CHEAP - 1 })}</p>
      <p>${t('<b>🛒 有錢先買</b>：分數 ≥ 55，依「分數 70% + 持股佔比低 30%」排序。<br><b>💸 缺錢先賣</b>：分數 &lt; 50，依「偏貴程度 50% + 報酬率 30% + 持股佔比 20%」排序，優先賣出偏貴、已獲利且佔比高的。')}</p>
      <p class="nt">${t('※ 沒有預估資料的標的（如 ETF、債券）不計分。預估資料來自 outlook.json 的 AI 整理，未經逐筆查證，僅供參考，不構成投資建議。')}</p></div>`;

    function paint() {
        if (!body?.isConnected) return;
        const keep = [...body.querySelectorAll('.pf-sum > div')].map((c) => c.scrollTop);
        const vm = valMap();
        const hasVal = Object.keys(vm).length > 0;
        const list = display(vm);
        const { d, cards } = kpis();
        const pie = items().slice(0, 8);
        const pieTotal = pie.reduce((n, s) => n + s.marketValue, 0);
        body.innerHTML = `<div class="pf-dbody pf-sum${S.mode === 'pe' ? ' pe' : ''}"><div class="c1">
          <div class="pf-kpis">${cards
              .map(([l, v, s, c]) => `<div class="k" style="border-color:${c}33"><div class="gl" style="background:radial-gradient(circle,${c}22,transparent 70%)"></div><p class="l">${t(l)}</p><p class="v" style="color:${c}">${u(v)}</p><p class="s">${u(s)}</p></div>`)
              .join('')}</div>
          <div class="pf-crow">
            <div class="box"><p class="ct">${t('市值佔比')}</p><div class="pw"><canvas data-c="pie"></canvas></div><div class="lg">${pie
                .map((s, i) => `<div><i style="background:${STOCK_COLORS[i % 8]}"></i><span class="n">${esc(tn(s.name))}</span><span class="p" style="color:${STOCK_COLORS[i % 8]}">${u(pieTotal > 0 ? `${((s.marketValue / pieTotal) * 100).toFixed(1)}%` : '-')}</span></div>`)
                .join('')}</div></div>
            <div class="box"><p class="ct">${t('本金 vs 獲利')}</p><div class="pw dn"><canvas data-c="donut"></canvas><div class="cen"><div class="r">${u(cards[0][1])}</div><div class="rl">${t('報酬率')}</div></div></div>
              <div class="lg"><div><i style="background:#334155"></i><span class="n">${t('本金')}</span><span class="p" style="color:#a78bfa">${u(cards[2][1])}</span></div><div><i style="background:#ffd700"></i><span class="n">${t('獲利')}</span><span class="p" style="color:#22c55e">${u(cards[3][1])}</span></div></div></div>
          </div></div><div class="c2">
          ${
              items().length
                  ? `<div class="pf-ctl"><div class="seg">${SUM_VIEW_MODES.map(([k, l]) => `<button data-sm="${k}" class="${S.mode === k ? 'on' : ''}">${t(l)}</button>`).join('')}</div>
            <div class="fr">${S.mode === 'pe' ? SUM_VAL_FILTERS.map(([k, l]) => `<button class="chip${S.filter === k ? ' on' : ''}" data-sf="${k}">${t(l)}</button>`).join('') : ''}<button class="chip sort" data-ss="1">${sortLabel()}</button></div></div>
          <div class="pf-bbox"><p class="ct">${t(BAR_TITLE[S.mode])}</p><div class="bw"><canvas data-c="bar"></canvas></div>${
              S.mode === 'pe' ? `<div class="tl"><span style="color:${TIER_COLORS.cheap}">● ${t('便宜')} ≥${TIER_CHEAP}</span><span style="color:${TIER_COLORS.fair}">● ${t('合理')}</span><span style="color:${TIER_COLORS.expensive}">● ${t('偏貴')} &lt;${TIER_EXPENSIVE}</span></div>` : ''
          }</div>
          ${S.mode === 'pe' && hasVal ? advice(vm) : ''}`
                  : ''
          }</div><div class="c3">
          ${items().length ? `<p class="pf-stt">${t('個股明細')}</p>` : ''}
          ${S.mode === 'pe' && !list.length ? `<p class="pf-em">${t('沒有符合篩選條件的股票')}</p>` : ''}
          <div class="pf-slist">${list.map(stockCard).join('')}</div></div>
          ${S.mode === 'pe' ? `<div class="c4">${FORMULA}</div>` : ''}</div>`;
        body.querySelectorAll('.pf-sum > div').forEach((c, i) => (c.scrollTop = keep[i] || 0));
        drawSumCharts(d, pie, list);
    }
    async function drawSumCharts(d, pie, list) {
        charts.forEach((c) => c.destroy());
        charts = [];
        const { Chart, ChartDataLabels } = await loadChart();
        if (!body?.isConnected) return;
        const dark = !!body.closest('.dark');
        const tick = dark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.55)';
        const grid = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
        const off = { legend: { display: false }, tooltip: { enabled: false }, datalabels: { display: false } };
        const pc = body.querySelector('[data-c="pie"]');
        if (pc)
            charts.push(
                new Chart(pc, {
                    type: 'doughnut',
                    data: { labels: pie.map((s) => tn(s.name)), datasets: [{ data: pie.map((s) => s.marketValue), backgroundColor: pie.map((_, i) => STOCK_COLORS[i % 8]), borderWidth: 0 }] },
                    options: { responsive: true, maintainAspectRatio: true, cutout: '55%', animation: { animateRotate: true, animateScale: true, duration: 700, easing: 'easeOutQuart' }, plugins: off },
                }),
            );
        const dc = body.querySelector('[data-c="donut"]');
        if (dc)
            charts.push(
                new Chart(dc, {
                    type: 'doughnut',
                    data: { labels: [t('本金'), t('獲利')], datasets: [{ data: [Math.max(0, d.cost), Math.max(0, d.gain)], backgroundColor: ['#334155', '#FFD700'], borderWidth: 0 }] },
                    options: { responsive: true, maintainAspectRatio: true, cutout: '60%', rotation: -90, animation: { animateRotate: true, animateScale: true, duration: 900, easing: 'easeOutQuart' }, plugins: off },
                }),
            );
        const bc = body.querySelector('[data-c="bar"]');
        const bars = list.filter((s) => s.principal > 0).slice(0, 8);
        if (!bc || !bars.length) return;
        const pe = S.mode === 'pe',
            diff = S.mode === 'diff';
        const data = pe ? bars.map((s) => s.val?.score ?? 0) : diff ? bars.map((s) => Math.round(s.priceDiff)) : bars.map((s) => +(s.returnRate * 100).toFixed(2));
        const upBar = dark ? 'rgba(255,80,80,0.85)' : 'rgba(220,38,38,0.82)';
        const dnBar = dark ? 'rgba(34,180,34,0.85)' : 'rgba(1,150,0,0.80)';
        const [pos, neg] = redUp() ? [upBar, dnBar] : [dnBar, upBar];
        const upTxt = dark ? '#ff8080' : '#cc1111',
            dnTxt = dark ? '#44dd44' : '#007700';
        const [posT, negT] = redUp() ? [upTxt, dnTxt] : [dnTxt, upTxt];
        const tierLines = {
            id: 'sumTierLines',
            beforeDatasetsDraw(c) {
                if (!pe) return;
                const { ctx, chartArea, scales } = c;
                ctx.save();
                ctx.setLineDash([4, 4]);
                ctx.lineWidth = 1;
                [
                    [TIER_CHEAP, TIER_COLORS.cheap],
                    [TIER_EXPENSIVE, TIER_COLORS.expensive],
                ].forEach(([v, col]) => {
                    const y = scales.y.getPixelForValue(v);
                    ctx.strokeStyle = col;
                    ctx.beginPath();
                    ctx.moveTo(chartArea.left, y);
                    ctx.lineTo(chartArea.right, y);
                    ctx.stroke();
                });
                ctx.restore();
            },
        };
        // X 軸標籤：套用名稱換行設定，再依每根長條寬度切段，最多 3 行
        const per = Math.max(2, Math.floor((bc.parentElement.clientWidth - 40) / bars.length / 10));
        const lbl = (s) => {
            const lines = nameLines(s.id, s.name).flatMap((p) =>
                /[⺀-鿿]/.test(p) ? p.match(new RegExp(`.{1,${per}}`, 'gu')) ?? [] : wrapWords(p, Math.max(per * 2, 6))
            );
            if (lines.length <= 3) return lines;
            const k = lines.slice(0, 3);
            k[2] += '…';
            return k;
        };
        charts.push(
            new Chart(bc, {
                type: 'bar',
                plugins: [ChartDataLabels, tierLines],
                data: { labels: bars.map(lbl), datasets: [{ data, backgroundColor: pe ? bars.map((s) => (s.val ? TIER_COLORS[s.val.tier] : 'rgba(148,163,184,0.3)')) : data.map((v) => (v >= 0 ? pos : neg)), borderRadius: 5, borderSkipped: false }] },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 800, easing: 'easeOutQuart' },
                    layout: { padding: { top: pe ? 34 : 20, bottom: 4 } },
                    scales: {
                        x: { grid: { display: false }, ticks: { color: tick, font: { size: 10 }, autoSkip: false, maxRotation: 0, minRotation: 0 } },
                        y: { ...(pe ? { min: 0, max: 100 } : {}), grid: { color: grid }, ticks: { color: tick, font: { size: 10 }, callback: (v) => (pe ? v : diff ? `$${v.toLocaleString('zh-TW')}` : `${v}%`) } },
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: { callbacks: { label: (c) => (pe ? ` ${bars[c.dataIndex].val ? t('{n} 分', { n: c.raw }) : t('無預估資料')}` : diff ? ` $${c.raw.toLocaleString('zh-TW')}` : ` ${c.raw.toFixed(2)}%`) } },
                        datalabels: {
                            color: (c) => (pe ? (bars[c.dataIndex].val ? TIER_COLORS[bars[c.dataIndex].val.tier] : tick) : data[c.dataIndex] >= 0 ? posT : negT),
                            font: { size: 10, weight: 'bold' },
                            textAlign: 'center',
                            formatter: (v, c) => (pe ? (bars[c.dataIndex].val ? `${bars[c.dataIndex].val.score}\n${bars[c.dataIndex].val.forwardPe.toFixed(1)}x` : '—') : diff ? wanLabel(v) : `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`),
                            anchor: 'end',
                            align: (c) => (c.dataset.data[c.dataIndex] >= 0 ? 'top' : 'bottom'),
                            offset: 2,
                            clamp: true,
                        },
                    },
                },
            }),
        );
    }

    const toggle = `<span class="pf-tg" role="switch" aria-checked="false" tabindex="0"><span class="pill"><span class="th"></span></span><span class="lb">${t('排除債券')}</span></span>`;
    const api = open(
        `📊 ${t('累計損益統計')}`,
        680,
        (b) => {
            body = b;
            paint();
            b.addEventListener('click', (e) => {
                const m = e.target.closest('[data-sm]');
                if (m) {
                    S.mode = m.dataset.sm;
                    S.sort = S.mode === 'pe' ? 'desc' : 'default'; // 估值模式預設分數高→低（最便宜在前）
                    S.expanded = null;
                    return paint();
                }
                const f = e.target.closest('[data-sf]');
                if (f) return (S.filter = f.dataset.sf), paint();
                if (e.target.closest('[data-ss]')) {
                    const order = ['default', 'desc', 'asc'];
                    S.sort = order[(order.indexOf(S.sort) + 1) % 3];
                    return paint();
                }
                const card = e.target.closest('[data-sx]');
                if (card && S.mode === 'pe' && card.classList.contains('click')) {
                    S.expanded = S.expanded === card.dataset.sx ? null : card.dataset.sx;
                    return paint();
                }
            });
            // 載入 outlook.json（ETF、債券等沒有的為 null），到了就重畫估值
            const ids = stocks.map((s) => s.id).filter((id) => !(id in outlooks));
            if (ids.length)
                Promise.all(ids.map((id) => fetchOutlook(id).then((o) => (outlooks[id] = o)).catch(() => (outlooks[id] = null)))).then(() => {
                    if (S.mode === 'pe') paint();
                });
            return () => charts.forEach((c) => c.destroy());
        },
        toggle,
        1240,
    );
    const tg = api.el.querySelector('.pf-tg');
    const flip = () => {
        S.exBond = !S.exBond;
        tg.classList.toggle('on', S.exBond);
        tg.setAttribute('aria-checked', S.exBond);
        paint();
    };
    tg.addEventListener('click', flip);
    tg.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), flip()));
    return api;
}
