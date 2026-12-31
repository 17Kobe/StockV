/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 簡易策略的說明圖：用這檔股票最近幾年的週線，畫出回測的買賣點，再疊上「這個策略在看什麼」的線
// （停利 / 停損線、移動停利線、均線、平均成本、週 K 的買賣區）。參數一改，線馬上跟著動，回測重算完買賣點也會更新。
// 只輸出 SVG 字串，顏色交給 CSS（.sc-*），暗色模式才跟得上。
import { t } from '../util.js';

const PRICE_H = 190;
const K_H = 70;
const GAP = 16;
const AXIS_H = 18;
const PAD_L = 4;
const PAD_R = 46;
const PAD_T = 10; // 最上方刻度文字的空間

const ymd = (d) => String(d).slice(0, 8);
const isBuy = (h) => h.buy_or_sell === '買' || h.buy_or_sell === '小買';
const isSell = (h) => h.buy_or_sell === '賣' || h.buy_or_sell === '小賣' || h.buy_or_sell === '大賣';

/** 依回測紀錄切出每一段持倉（從空手買進到全部賣光），記錄平均成本的變化 */
function positions(history) {
    const events = history.filter((h) => isBuy(h) || isSell(h)).sort((a, b) => ymd(a.date).localeCompare(ymd(b.date)));
    const segs = [];
    let cur = null;
    let units = 0;
    let cost = 0;
    for (const h of events) {
        if (isBuy(h)) {
            const u = h.number_of_buy || (h.buy_or_sell === '小買' ? 0.5 : 1);
            if (!cur) {
                cur = { start: ymd(h.date), end: null, steps: [] };
                units = 0;
                cost = 0;
            }
            units += u;
            cost += u * h.price;
            cur.steps.push({ date: ymd(h.date), avg: cost / units });
        } else if (cur) {
            const avg = cost / units;
            units -= Math.min(units, h.number_of_sell || units);
            cost = avg * units;
            if (units < 1e-6) {
                cur.end = ymd(h.date);
                segs.push(cur);
                cur = null;
            }
        }
    }
    if (cur) segs.push(cur);
    return segs;
}

/**
 * @param {Object} o
 * @param {Array} o.weekly 完整週線 [[date, o, h, l, c, v], ...]
 * @param {Array} o.kdj 完整週 KD [[date, k, d, j], ...]
 * @param {Array} o.history 回測紀錄（calcSinglePolicy 的 policy.history）
 * @param {Object} o.chart 範本的圖表設定 { overlay, kBands(params) }
 * @param {Object} o.params 目前參數
 * @param {number} [o.weeks] 顯示最近幾週
 * @param {number} [o.width] 畫布寬度（px，用容器實際寬度，文字才不會被縮放）
 * @returns {{ svg: string, legend: Array<[string, string]> }}
 */
export function strategyChart({ weekly, kdj, history, chart, params, weeks = 156, width = 640 }) {
    const W = Math.max(280, Math.round(width));
    if (!weekly?.length) return { svg: '', legend: [] };
    const closesAll = weekly.map((r) => Number(r[4]));
    const datesAll = weekly.map((r) => ymd(r[0]));
    const n = Math.min(weeks, weekly.length);
    const start = weekly.length - n;
    const last = weekly.length - 1;
    // 日期 → 週線 index（找第一個 >= 該日期的週）
    const gi = (d) => {
        let lo = 0;
        let hi = last;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (datesAll[mid] < d) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    };

    // ---------- 疊加線（以全部週線的 index 計算，最後只畫視窗內的部分） ----------
    const lines = []; // { cls, pts: [[gi, value], ...] }
    const legend = [];
    const segs = positions(history || []);
    const avgAt = (seg, d) => {
        let a = seg.steps[0].avg;
        for (const s of seg.steps) if (s.date <= d) a = s.avg;
        return a;
    };
    const segRange = (seg) => [gi(seg.start), seg.end ? gi(seg.end) : last];
    const overlay = chart?.overlay;
    if (overlay === 'tp_sl' || overlay === 'tp') {
        for (const seg of segs) {
            const [a, b] = segRange(seg);
            const tp = [];
            const sl = [];
            for (let i = a; i <= b; i++) {
                const avg = avgAt(seg, datesAll[i]);
                tp.push([i, avg * (1 + params.tp / 100)]);
                if (overlay === 'tp_sl') sl.push([i, avg * (1 - params.sl / 100)]);
            }
            lines.push({ cls: 'sc-tp', pts: tp });
            if (sl.length) lines.push({ cls: 'sc-sl', pts: sl });
        }
        legend.push(['sc-tp', t('停利線 +{n}%', { n: params.tp })]);
        if (overlay === 'tp_sl') legend.push(['sc-sl', t('停損線 −{n}%', { n: params.sl })]);
    } else if (overlay === 'trailing') {
        for (const seg of segs) {
            const [a, b] = segRange(seg);
            const wait = [];
            const trail = [];
            let peak = null;
            for (let i = a; i <= b; i++) {
                const avg = avgAt(seg, datesAll[i]);
                if (peak === null && i > a && (closesAll[i] / avg - 1) * 100 >= params.activate) peak = closesAll[i];
                if (peak === null) wait.push([i, avg * (1 + params.activate / 100)]);
                else {
                    peak = Math.max(peak, closesAll[i]);
                    trail.push([i, peak * (1 - params.drop / 100)]);
                }
            }
            lines.push({ cls: 'sc-wait', pts: wait });
            lines.push({ cls: 'sc-trail', pts: trail });
        }
        legend.push(['sc-wait', t('啟動線 +{n}%', { n: params.activate })]);
        legend.push(['sc-trail', t('移動停利線（最高點 −{n}%）', { n: params.drop })]);
    } else if (overlay === 'ma') {
        const p = Math.max(2, Math.round(params.n));
        const pts = [];
        let sum = 0;
        for (let i = 0; i <= last; i++) {
            sum += closesAll[i];
            if (i >= p) sum -= closesAll[i - p];
            if (i >= p - 1 && i >= start - 1) pts.push([i, sum / p]);
        }
        lines.push({ cls: 'sc-ma', pts });
        legend.push(['sc-ma', t('{n} 週均線', { n: p })]);
    } else if (overlay === 'avg') {
        for (const seg of segs) {
            const [a, b] = segRange(seg);
            const pts = [];
            for (let i = a; i <= b; i++) pts.push([i, avgAt(seg, datesAll[i])]);
            lines.push({ cls: 'sc-avg', pts });
        }
        legend.push(['sc-avg', t('平均成本')]);
    }

    // ---------- 座標 ----------
    const inView = (pts) => pts.filter(([i]) => i >= start);
    const visible = lines.map((l) => ({ ...l, pts: inView(l.pts) })).filter((l) => l.pts.length > 0);
    const viewCloses = closesAll.slice(start);
    let lo = Math.min(...viewCloses);
    let hi = Math.max(...viewCloses);
    // 疊加線也要看得到，但不讓太遠的線把股價壓扁
    for (const l of visible) for (const [, v] of l.pts) {
        if (v > hi && v < Math.max(...viewCloses) * 1.4) hi = v;
        if (v < lo && v > Math.min(...viewCloses) * 0.65) lo = v;
    }
    const pad = (hi - lo) * 0.05 || hi * 0.05 || 1;
    lo -= pad;
    hi += pad;
    const plotW = W - PAD_L - PAD_R;
    const x = (i) => PAD_L + ((i - start) / Math.max(1, n - 1)) * plotW;
    const y = (v) => PAD_T + (1 - (v - lo) / (hi - lo)) * (PRICE_H - PAD_T);
    const path = (pts) => pts.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');

    const kBands = chart?.kBands ? chart.kBands(params) : null;
    const kTop = PRICE_H + GAP;
    const H = PRICE_H + (kBands ? GAP + K_H : 0) + AXIS_H;
    const out = [];
    out.push(`<svg class="sc" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('策略示意圖')}">`);
    out.push(`<defs><clipPath id="scClip"><rect x="${PAD_L}" y="0" width="${plotW}" height="${PRICE_H}"/></clipPath></defs>`);

    // 價格格線與右側刻度
    for (let g = 0; g <= 3; g++) {
        const v = lo + ((hi - lo) * g) / 3;
        const yy = y(v);
        out.push(`<line class="sc-grid" x1="${PAD_L}" x2="${W - PAD_R}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}"/>`);
        out.push(`<text class="sc-axis" x="${W - PAD_R + 4}" y="${(yy + 4).toFixed(1)}">${v >= 1000 ? Math.round(v) : v.toFixed(v >= 100 ? 0 : 1)}</text>`);
    }
    // 年份刻度
    let prevYear = null;
    for (let i = start; i <= last; i++) {
        const yr = datesAll[i].slice(0, 4);
        if (prevYear !== null && yr !== prevYear) {
            const xx = x(i).toFixed(1);
            out.push(`<line class="sc-grid v" x1="${xx}" x2="${xx}" y1="0" y2="${H - AXIS_H}"/>`);
            // 年份文字置中在分隔線上，太靠左右邊緣時往內收，避免被裁掉
            const tx = Math.min(W - PAD_R - 14, Math.max(PAD_L + 14, x(i))).toFixed(1);
            out.push(`<text class="sc-axis" x="${tx}" y="${H - 4}" text-anchor="middle">${yr}</text>`);
        }
        prevYear = yr;
    }

    // 股價
    const pricePts = viewCloses.map((v, k) => [start + k, v]);
    out.push(`<g clip-path="url(#scClip)">`);
    out.push(`<path class="sc-area" d="${path(pricePts)}L${x(last).toFixed(1)},${PRICE_H}L${x(start).toFixed(1)},${PRICE_H}Z"/>`);
    out.push(`<path class="sc-price" d="${path(pricePts)}"/>`);
    for (const l of visible) out.push(`<path class="sc-line ${l.cls}" d="${path(l.pts)}"/>`);
    out.push(`</g>`);

    // 買賣點：買 ▲ 在線下、賣 ▼ 在線上；買 2 單位畫大一點
    for (const h of history || []) {
        const buy = isBuy(h);
        if (!buy && !isSell(h)) continue;
        const i = gi(ymd(h.date));
        if (i < start) continue;
        const xx = x(i);
        const yy = y(closesAll[i]);
        const s = buy && (h.number_of_buy || 1) >= 2 ? 7 : 5;
        out.push(
            buy
                ? `<path class="sc-buy" d="M${xx.toFixed(1)},${(yy + 4).toFixed(1)}l${s},${s * 1.6}h${-2 * s}z"/>`
                : `<path class="sc-sell" d="M${xx.toFixed(1)},${(yy - 4).toFixed(1)}l${s},${-s * 1.6}h${-2 * s}z"/>`,
        );
    }

    // 週 K 與買賣區
    if (kBands) {
        const kMap = new Map((kdj || []).map((r) => [ymd(r[0]), Number(r[1])]));
        const ky = (v) => kTop + K_H - (Math.max(0, Math.min(100, v)) / 100) * K_H;
        const kPts = [];
        for (let i = start; i <= last; i++) {
            const k = kMap.get(datesAll[i]);
            if (Number.isFinite(k)) kPts.push([i, k]);
        }
        out.push(`<rect class="sc-kbg" x="${PAD_L}" y="${kTop}" width="${plotW}" height="${K_H}"/>`);
        if (kBands.low != null) {
            out.push(`<rect class="sc-band-low" x="${PAD_L}" y="${ky(kBands.low).toFixed(1)}" width="${plotW}" height="${(kTop + K_H - ky(kBands.low)).toFixed(1)}"/>`);
            out.push(`<text class="sc-axis low" x="${W - PAD_R + 4}" y="${(ky(kBands.low) + 4).toFixed(1)}">${kBands.low}</text>`);
        }
        if (kBands.high != null) {
            out.push(`<rect class="sc-band-high" x="${PAD_L}" y="${kTop}" width="${plotW}" height="${(ky(kBands.high) - kTop).toFixed(1)}"/>`);
            out.push(`<text class="sc-axis high" x="${W - PAD_R + 4}" y="${(ky(kBands.high) + 4).toFixed(1)}">${kBands.high}</text>`);
        }
        out.push(`<path class="sc-k" d="${kPts.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${ky(v).toFixed(1)}`).join('')}"/>`);
        out.push(`<text class="sc-axis klabel" x="${PAD_L + 4}" y="${kTop + 11}">${t('週 K')}</text>`);
        if (kBands.lowLabel) legend.push(['sc-band-low', kBands.lowLabel]);
        if (kBands.highLabel) legend.push(['sc-band-high', kBands.highLabel]);
    }
    out.push(`</svg>`);
    legend.unshift(['sc-buy', t('買進')], ['sc-sell', t('賣出')]);
    return { svg: out.join(''), legend };
}
