/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 週線小圖（SVG 字串）：KD、RSI、K 線。配色沿用 iKDx（ChartKdj / ChartRsi / ChartK）
import { t } from './util.js';
export const KD = { k: '#4286f5', d: '#e75c9a' };
export const RSI_C = '#1abc9c';
export const ZONE = {
    light: { over: 'rgba(200,225,30,.8)', under: 'rgba(255,140,110,.8)', axis: '#8a8f98', grid: 'rgba(0,0,0,.08)' },
    dark: { over: 'rgba(52,211,153,.55)', under: 'rgba(255,107,107,.55)', axis: '#9aa0a8', grid: 'rgba(255,255,255,.08)' },
};
export const CANDLE = { up: '#d41c1c', upB: '#af0b0b', dn: '#65b206', dnB: '#4f9900', flat: '#999' };
const BUY = '#ee3333',
    SELL = '#01aa00';

const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
const f2 = (v) => (Math.round(v * 100) / 100).toFixed(2);

export function limitOf(list, method, dflt) {
    const p = (list || []).find((x) => x.method === method);
    return p && p.limit !== '' && p.limit != null && !isNaN(+p.limit) ? +p.limit : dflt;
}

// Y 軸刻度文字直接疊在圖上（同 iKDx ticks.padding 負值），繪圖區吃滿整個寬度；
// padR 為右側留給刻度文字的空白，避免最後一個點被刻度蓋住
function frame(w, h, n, min, max, padT = 4, padB = 4, padR = 10) {
    const pw = w;
    const ix = n > 1 ? (pw - 6 - padR) / (n - 1) : 0;
    return {
        pw,
        x: (i) => 6 + i * ix,
        y: (v) => padT + ((max - v) / (max - min)) * (h - padT - padB),
        ix,
    };
}

// 以 K（或 RSI）折線為邊界，填滿超過門檻的區域（clipPath 只留門檻上方 / 下方）
// 2026-12-06：原本用 <clipPath> 把多邊形裁到門檻上方 / 下方。40 張卡片 × 每張 2～3 張小圖，頁面上有上百個 clip-path，
// 在 Intel UHD 630 上切換個股 / 全球市場時會讓 Chrome 的 GPU 行程反覆當掉（藏起小圖就不會，見 docs/tab-freeze.html）。
// 改成在 JS 裡直接算出裁好的多邊形（Sutherland–Hodgman，只裁一條水平線），畫出來一樣，但不用 clip-path
export function clipY(poly, thrY, above) {
    const inside = (p) => (above ? p[1] <= thrY : p[1] >= thrY);
    const out = [];
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i],
            b = poly[(i + 1) % poly.length],
            ia = inside(a),
            ib = inside(b);
        if (ia) out.push(a);
        if (ia !== ib) {
            const t = (thrY - a[1]) / (b[1] - a[1]);
            out.push([a[0] + (b[0] - a[0]) * t, thrY]);
        }
    }
    return out;
}
// 折線 pts 與門檻線之間、在門檻上方（above）或下方的區域，回傳 <polygon>（個股詳情頁 detail.js 也用這個）
export function zoneFill(pts, thrY, above, color) {
    if (pts.length < 2) return '';
    const poly = clipY([...pts, [pts.at(-1)[0], thrY], [pts[0][0], thrY]], thrY, above);
    if (poly.length < 3) return '';
    return `<polygon points="${poly.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="${color}"/>`;
}

function axisLabels(vals, F, w, color) {
    return vals
        .map(
            (v) =>
                `<text x="${w - 2}" y="${(F.y(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" fill="${color}">${v}</text>`,
        )
        .join('');
}

// 策略的買賣點（policy.rawHistory）對到週線日期，畫在 K（或 RSI）線上
export function signalDots(s, rows, F, valAt, h) {
    const hist = s.policy?.rawHistory;
    if (!Array.isArray(hist) || !rows.length) return '';
    const keys = rows.map((r) => String(r[0]));
    const toT = (d) => {
        const t = String(d).replace(/\D/g, '');
        return Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8));
    };
    const times = keys.map(toT);
    let out = '';
    for (const sig of hist) {
        const any = sig.is_buy || sig.is_sell || sig.is_small_buy || sig.is_small_sell || sig.is_big_sell || sig.is_small_buy_cancel;
        if (!any) continue;
        let i = keys.indexOf(String(sig.date));
        if (i < 0) {
            const t = toT(sig.date);
            let best = -1,
                bd = Infinity;
            times.forEach((tt, k) => {
                const d = Math.abs(tt - t);
                if (d < bd) (bd = d), (best = k);
            });
            if (bd <= 7 * 864e5) i = best;
        }
        if (i < 0) continue;
        const v = valAt(sig, i);
        if (v == null || isNaN(v)) continue;
        const x = F.x(i),
            y = Math.max(7, Math.min(h - 7, F.y(v)));
        const cancel = sig.is_buy_cancel || sig.is_sell_cancel || sig.is_small_buy_cancel;
        const buy = sig.is_buy || sig.is_small_buy || sig.is_small_buy_cancel;
        const r = sig.is_big_buy || sig.is_big_sell ? 6.5 : sig.is_small_buy || sig.is_small_sell || sig.is_small_buy_cancel ? 3.5 : 5;
        const fill = cancel ? 'rgba(150,150,150,.7)' : buy ? BUY : SELL;
        out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}"${cancel ? '' : ' stroke="#fff" stroke-width="1.5"'}/>`;
    }
    return out;
}

// data-n / data-ix / data-w 讓點擊時（chart-tip.js）能由座標反推是第幾根；x 起點固定 6（見 frame）
const svgOpen = (w, h, cls, F, n) =>
    `<svg class="pk-svg ${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${F ? ` data-n="${n}" data-ix="${F.ix}" data-w="${w}"` : ''} aria-hidden="true">`;

/** 小圖實際畫的那幾根資料（點擊提示框要用同一份）。kind：kd / rsi / k */
export function rowsOf(s, kind, n = 26) {
    if (kind === 'kd') return (s.data?.weeklyKdj || []).filter((r) => r && typeof r[1] === 'number' && typeof r[2] === 'number').slice(-n);
    if (kind === 'rsi') return (s.data?.weeklyRsi || []).filter((r) => r && typeof r[1] === 'number').slice(-n);
    if (kind === 'k') return (s.data?.weekly || []).filter((r) => r && r.length >= 5).slice(-n);
    throw new Error(`rowsOf: unknown chart kind ${kind} (expected kd/rsi/k)`);
}
const empty = (w, h) => `${svgOpen(w, h, 'empty')}<text x="${w / 2}" y="${h / 2 + 4}" text-anchor="middle" font-size="12" fill="#888">${t('無資料')}</text></svg>`;

export function kdSvg(s, w, h, dark, n = 26) {
    const rows = rowsOf(s, 'kd', n);
    if (rows.length < 2 || w < 40) return empty(w, h);
    const Z = dark ? ZONE.dark : ZONE.light;
    const F = frame(w, h, rows.length, -20, 102);
    const sellL = limitOf(s.policy?.settings?.sell, 'kd_dead', 70);
    const buyL = limitOf(s.policy?.settings?.buy, 'kd_gold', 30);
    const kp = rows.map((r, i) => [F.x(i), F.y(r[1])]);
    const dp = rows.map((r, i) => [F.x(i), F.y(r[2])]);
    const line = (p, c) =>
        `<polyline points="${p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`;
    const last = rows.at(-1);
    return (
        svgOpen(w, h, 'kd', F, rows.length) +
        [20, 50, 80].map((v) => `<line x1="0" x2="${F.pw}" y1="${F.y(v).toFixed(1)}" y2="${F.y(v).toFixed(1)}" stroke="${Z.grid}"/>`).join('') +
        zoneFill(kp, F.y(sellL), true, Z.over, w, h) +
        zoneFill(kp, F.y(buyL), false, Z.under, w, h) +
        line(kp, KD.k) +
        line(dp, KD.d) +
        signalDots(s, rows, F, (sig, i) => sig.k ?? rows[i][1], h) +
        axisLabels([80, 50, 20], F, w, Z.axis) +
        `<text class="pk-lbl" x="${F.pw - 4}" y="${h - 4}" text-anchor="end" font-size="11" font-weight="700"><tspan fill="${KD.k}">K: ${f2(last[1])}</tspan><tspan fill="${KD.d}"> D: ${f2(last[2])}</tspan></text>` +
        '</svg>'
    );
}

export function rsiSvg(s, w, h, dark, n = 26) {
    const rows = rowsOf(s, 'rsi', n);
    if (rows.length < 2 || w < 40) return empty(w, h);
    const Z = dark ? ZONE.dark : ZONE.light;
    const F = frame(w, h, rows.length, -20, 102);
    const hi = limitOf(s.policy?.settings?.sell, 'rsi_over_bought', 70);
    const lo = limitOf(s.policy?.settings?.buy, 'rsi_over_sold', 30);
    const p = rows.map((r, i) => [F.x(i), F.y(r[1])]);
    const last = rows.at(-1);
    return (
        svgOpen(w, h, 'rsi', F, rows.length) +
        [lo, 50, hi].map((v) => `<line x1="0" x2="${F.pw}" y1="${F.y(v).toFixed(1)}" y2="${F.y(v).toFixed(1)}" stroke="${Z.grid}"/>`).join('') +
        zoneFill(p, F.y(hi), true, Z.over, w, h) +
        zoneFill(p, F.y(lo), false, Z.under, w, h) +
        `<polyline points="${p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="none" stroke="${RSI_C}" stroke-width="2" stroke-linejoin="round"/>` +
        signalDots(s, rows, F, (sig, i) => sig.rsi ?? rows[i][1], h) +
        axisLabels([...new Set([Math.round(hi), 50, Math.round(lo)])], F, w, Z.axis) +
        `<text class="pk-lbl" x="${F.pw - 4}" y="${h - 4}" text-anchor="end" font-size="11" font-weight="700" fill="${RSI_C}">RSI: ${f2(last[1])}</text>` +
        '</svg>'
    );
}

export function kSvg(s, w, h, dark, n = 26) {
    const rows = rowsOf(s, 'k', n);
    if (rows.length < 2 || w < 40) return empty(w, h);
    const Z = dark ? ZONE.dark : ZONE.light;
    const keys = new Set(rows.map((r) => String(r[0])));
    const bb = (s.data?.weeklyBollinger || []).filter((r) => keys.has(String(r[0])));
    const ma60 = (s.data?.weeklyMA60 || []).filter((r) => keys.has(String(r[0])));
    const vals = rows.flatMap((r) => [r[2], r[3]]);
    bb.forEach((r) => vals.push(r[1], r[3]));
    ma60.forEach((r) => vals.push(r[1]));
    let min = Math.min(...vals),
        max = Math.max(...vals);
    const pad = (max - min) * 0.06 || 1;
    min -= pad;
    max += pad;
    const F = frame(w, h, rows.length, min, max, 6, 14, 8);
    const idx = new Map(rows.map((r, i) => [String(r[0]), i]));
    const bw = Math.max(2, Math.min(10, F.ix * 0.62));
    let out = svgOpen(w, h, 'kline', F, rows.length);
    const poly = (arr, k, attrs) => {
        const pts = arr
            .map((r) => [idx.get(String(r[0])), r[k]])
            .filter(([i, v]) => i != null && typeof v === 'number')
            .map(([i, v]) => `${F.x(i).toFixed(1)},${F.y(v).toFixed(1)}`)
            .join(' ');
        return pts ? `<polyline points="${pts}" fill="none" ${attrs}/>` : '';
    };
    if (bb.length > 1) {
        out += poly(bb, 1, 'stroke="#4286f5" stroke-width="1" stroke-dasharray="3,2" opacity=".7"');
        out += poly(bb, 3, 'stroke="#4286f5" stroke-width="1" stroke-dasharray="3,2" opacity=".7"');
    }
    rows.forEach((r, i) => {
        const [, o, hi, lo, c] = r;
        const up = c > o,
            dn = c < o;
        const fill = up ? CANDLE.up : dn ? CANDLE.dn : CANDLE.flat;
        const st = up ? CANDLE.upB : dn ? CANDLE.dnB : CANDLE.flat;
        const x = F.x(i);
        const yo = F.y(o),
            yc = F.y(c);
        out += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${F.y(hi).toFixed(1)}" y2="${F.y(lo).toFixed(1)}" stroke="${st}"/>`;
        out += `<rect x="${(x - bw / 2).toFixed(1)}" y="${Math.min(yo, yc).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, Math.abs(yc - yo)).toFixed(1)}" fill="${fill}" stroke="${st}" stroke-width=".6"/>`;
    });
    if (bb.length > 1) out += poly(bb, 2, 'stroke="#4286f5" stroke-width="1.4"');
    if (ma60.length > 1) out += poly(ma60, 1, 'stroke="#e67e22" stroke-width="1.5"');
    const lastC = rows.at(-1)[4];
    const fmt = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toString() : f2(v));
    out += axisLabels([], F, w, Z.axis);
    out += `<text x="${w - 2}" y="12" text-anchor="end" font-size="10" fill="${Z.axis}">${fmt(max - pad)}</text>`;
    out += `<text x="${w - 2}" y="${h - 16}" text-anchor="end" font-size="10" fill="${Z.axis}">${fmt(min + pad)}</text>`;
    const m60 = ma60.at(-1)?.[1];
    out += `<text class="pk-lbl" x="${F.pw - 4}" y="${h - 2}" text-anchor="end" font-size="10.5" font-weight="700">${m60 != null ? `<tspan fill="#e67e22">MA60 ${fmt(m60)}</tspan> ` : ''}<tspan fill="${Z.axis}">${t('收')} ${fmt(lastC)}</tspan></text>`;
    return out + '</svg>';
}
