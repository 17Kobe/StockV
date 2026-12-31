/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 電腦版「大卡片」的週線圖：K 線（含成交量）、KD、RSI 上下疊放，三張圖共用同一條時間軸。
// 對齊方式：以 K 線（週線）最近 n 週的日期當「格位」，KD / RSI 依日期對到同一個格位，
// 三張圖的寬度、左邊起點、右側刻度欄都一樣，所以同一週在三張圖上的 x 座標完全相同。
// 點圖的提示框（chart-tip.js）靠 data-n / data-ix / data-off 由座標反推是哪一週（data-off = 第一筆資料所在的格位）。
import { t } from './util.js';
import { KD, RSI_C, ZONE, CANDLE, limitOf, zoneFill, signalDots, rowsOf } from './charts.js';

export const WIDE_WEEKS = 52; // 近一年
const L = 6; // 左邊起點（同 charts.js 的 frame，提示框用同一個常數反推）
const GUT = 42; // 右側刻度欄寬
const f2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
const fmtP = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toString() : Math.abs(v) >= 100 ? v.toFixed(1) : f2(v));
const ymd = (v) => String(v).replace(/\D/g, '').slice(0, 8);
const pts = (p) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** 三張圖共用的時間格位：K 線最近 n 週的日期 */
export function wideModel(s, n = WIDE_WEEKS) {
    const k = rowsOf(s, 'k', n);
    return { k, dates: k.map((r) => ymd(r[0])) };
}

// KD / RSI 對到 K 線的格位：以最後一筆的日期定位，往前取連續的幾筆（指標是由週線算出來的，日期與週線一一對應）
function aligned(s, kind, M) {
    const all = rowsOf(s, kind, Infinity);
    if (!all.length || !M.dates.length) return null;
    const last = M.dates.indexOf(ymd(all.at(-1)[0]));
    if (last < 0) return null;
    const cnt = Math.min(all.length, last + 1);
    return { rows: all.slice(-cnt), off: last - cnt + 1 };
}

// x 軸：n 個格位平均分布在 [L, w - GUT - 4]；off 是這張圖第一筆資料的格位
function frame(w, h, n, off, min, max, padT, padB) {
    const ix = n > 1 ? (w - GUT - 4 - L) / (n - 1) : 0;
    return { ix, off, x: (i) => L + (i + off) * ix, y: (v) => padT + ((max - v) / (max - min)) * (h - padT - padB), right: w - GUT };
}
const svgOpen = (w, h, cls, F, cnt) =>
    `<svg class="pk-svg ${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${F ? ` data-n="${cnt}" data-ix="${F.ix}" data-w="${w}" data-off="${F.off}"` : ''} aria-hidden="true">`;
const empty = (w, h, cls) => `${svgOpen(w, h, `${cls} empty`)}<text x="${w / 2}" y="${h / 2 + 4}" text-anchor="middle" font-size="12" fill="#888">${t('無資料')}</text></svg>`;

// 季初（1、4、7、10 月的第一週）的格位：畫成三張圖共用的垂直分隔線與下方的時間刻度
function quarterSlots(M) {
    const out = [];
    for (let i = 1; i < M.dates.length; i++) {
        const m = +M.dates[i].slice(4, 6);
        if (m !== +M.dates[i - 1].slice(4, 6) && m % 3 === 1) out.push(i);
    }
    return out;
}
function vGrid(M, F, h, Z) {
    return quarterSlots(M)
        .map((i) => `<line x1="${(L + i * F.ix).toFixed(1)}" x2="${(L + i * F.ix).toFixed(1)}" y1="0" y2="${h}" stroke="${Z.grid}" stroke-dasharray="2,3"/>`)
        .join('');
}
// 右側刻度欄：底色 + 刻度文字（不疊在線上，最新一週不會被蓋住）
function gutter(w, h, Z, dark) {
    return `<rect x="${w - GUT}" y="0" width="${GUT}" height="${h}" fill="${dark ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,.03)'}"/><line x1="${w - GUT}" x2="${w - GUT}" y1="0" y2="${h}" stroke="${Z.grid}"/>`;
}
const tick = (w, y, v, color) => `<text x="${w - 4}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" fill="${color}">${v}</text>`;
// 最新值標籤：刻度欄裡一塊有底色的小牌子，位置跟著最新值
function lastTag(w, h, y, text, bg) {
    const yy = Math.max(8, Math.min(h - 8, y));
    return `<rect x="${w - GUT + 2}" y="${(yy - 8).toFixed(1)}" width="${GUT - 4}" height="16" rx="4" fill="${bg}"/><text x="${w - GUT / 2}" y="${(yy + 4).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#fff">${text}</text>`;
}
// 左上角圖例（點它開大圖對話框：class 用 pk-lbl，同小卡片右下角的「K: D:」）
const legend = (inner) => `<text class="pk-lbl" x="${L + 2}" y="12" font-size="11.5" font-weight="700">${inner}</text>`;

/** K 線 + 布林 / MA20 / MA60，下方 22% 疊成交量 */
export function wideKSvg(s, w, h, dark, M) {
    const rows = M.k;
    if (rows.length < 2 || w < 80) return empty(w, h, 'kline');
    const Z = dark ? ZONE.dark : ZONE.light;
    const keys = new Set(M.dates);
    const bb = (s.data?.weeklyBollinger || []).filter((r) => keys.has(ymd(r[0])));
    const ma60 = (s.data?.weeklyMA60 || []).filter((r) => keys.has(ymd(r[0])));
    const vals = rows.flatMap((r) => [r[2], r[3]]);
    bb.forEach((r) => vals.push(r[1], r[3]));
    ma60.forEach((r) => vals.push(r[1]));
    let min = Math.min(...vals),
        max = Math.max(...vals);
    const pad = (max - min) * 0.04 || 1;
    const volH = Math.round(h * 0.22);
    const F = frame(w, h, rows.length, 0, min - pad, max + pad, 18, volH + 4);
    const idx = new Map(M.dates.map((d, i) => [d, i]));
    const bw = Math.max(2, Math.min(12, F.ix * 0.64));
    const poly = (arr, k, attrs) => {
        const p = arr.map((r) => [idx.get(ymd(r[0])), r[k]]).filter(([i, v]) => i != null && typeof v === 'number');
        return p.length > 1 ? `<polyline points="${pts(p.map(([i, v]) => [F.x(i), F.y(v)]))}" fill="none" ${attrs}/>` : '';
    };
    let out = svgOpen(w, h, 'kline', F, rows.length) + gutter(w, h, Z, dark) + vGrid(M, F, h, Z);
    // 價格刻度：上、中、下三條淡線
    const ticks = [max, (max + min) / 2, min];
    out += ticks.map((v) => `<line x1="0" x2="${F.right}" y1="${F.y(v).toFixed(1)}" y2="${F.y(v).toFixed(1)}" stroke="${Z.grid}"/>`).join('');
    // 成交量：底部一條基準線 + 半透明量柱（漲紅跌綠，同 K 棒）
    const vols = rows.map((r) => (typeof r[5] === 'number' ? r[5] : 0));
    const vmax = Math.max(...vols);
    const vy0 = h - 2;
    out += `<line x1="0" x2="${F.right}" y1="${h - volH - 2}" y2="${h - volH - 2}" stroke="${Z.grid}"/>`;
    if (vmax > 0)
        rows.forEach((r, i) => {
            const vh = (vols[i] / vmax) * (volH - 4);
            const c = r[4] > r[1] ? CANDLE.up : r[4] < r[1] ? CANDLE.dn : CANDLE.flat;
            out += `<rect x="${(F.x(i) - bw / 2).toFixed(1)}" y="${(vy0 - vh).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, vh).toFixed(1)}" fill="${c}" opacity=".45"/>`;
        });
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
        const x = F.x(i),
            yo = F.y(o),
            yc = F.y(c);
        out += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${F.y(hi).toFixed(1)}" y2="${F.y(lo).toFixed(1)}" stroke="${st}"/>`;
        out += `<rect x="${(x - bw / 2).toFixed(1)}" y="${Math.min(yo, yc).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, Math.abs(yc - yo)).toFixed(1)}" fill="${fill}" stroke="${st}" stroke-width=".6"/>`;
    });
    if (bb.length > 1) out += poly(bb, 2, 'stroke="#4286f5" stroke-width="1.4"');
    if (ma60.length > 1) out += poly(ma60, 1, 'stroke="#e67e22" stroke-width="1.6"');
    out += ticks.map((v) => tick(w, F.y(v), fmtP(v), Z.axis)).join('');
    const last = rows.at(-1);
    out += lastTag(w, h - volH, F.y(last[4]), fmtP(last[4]), last[4] >= last[1] ? CANDLE.up : CANDLE.dn);
    const m20 = bb.at(-1)?.[2],
        m60 = ma60.at(-1)?.[1];
    out += legend(
        `<tspan fill="${Z.axis}">${t('週K')}</tspan>` +
            (m20 != null ? `<tspan fill="#4286f5" dx="8">MA20 ${fmtP(m20)}</tspan>` : '') +
            (m60 != null ? `<tspan fill="#e67e22" dx="8">MA60 ${fmtP(m60)}</tspan>` : ''),
    );
    out += `<text x="${L + 2}" y="${h - volH + 9}" font-size="10" font-weight="700" fill="${Z.axis}" opacity=".85">${t('成交量')}</text>`;
    return out + '</svg>';
}

// KD / RSI 共用：0～100 區間、門檻上下著色、策略買賣點
function oscSvg(s, w, h, dark, M, kind) {
    const cls = kind === 'kd' ? 'kd' : 'rsi';
    const A = aligned(s, kind, M);
    if (!A || A.rows.length < 2 || w < 80) return empty(w, h, cls);
    const Z = dark ? ZONE.dark : ZONE.light;
    const F = frame(w, h, M.dates.length, A.off, 0, 100, 16, 4);
    const rows = A.rows;
    const [hi, lo] =
        kind === 'kd'
            ? [limitOf(s.policy?.settings?.sell, 'kd_dead', 70), limitOf(s.policy?.settings?.buy, 'kd_gold', 30)]
            : [limitOf(s.policy?.settings?.sell, 'rsi_over_bought', 70), limitOf(s.policy?.settings?.buy, 'rsi_over_sold', 30)];
    const ticks = kind === 'kd' ? [80, 50, 20] : [...new Set([Math.round(hi), 50, Math.round(lo)])];
    const main = rows.map((r, i) => [F.x(i), F.y(r[1])]);
    let out = svgOpen(w, h, cls, F, rows.length) + gutter(w, h, Z, dark) + vGrid(M, F, h, Z);
    out += ticks.map((v) => `<line x1="0" x2="${F.right}" y1="${F.y(v).toFixed(1)}" y2="${F.y(v).toFixed(1)}" stroke="${Z.grid}"/>`).join('');
    out += zoneFill(main, F.y(hi), true, Z.over) + zoneFill(main, F.y(lo), false, Z.under);
    const line = (p, c) => `<polyline points="${pts(p)}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`;
    const last = rows.at(-1);
    if (kind === 'kd') {
        out += line(main, KD.k) + line(rows.map((r, i) => [F.x(i), F.y(r[2])]), KD.d);
        out += signalDots(s, rows, F, (sig, i) => sig.k ?? rows[i][1], h);
        out += ticks.map((v) => tick(w, F.y(v), v, Z.axis)).join('');
        // 最新的 K、D 各一塊牌子；太近就錯開，避免疊在一起
        let yk = F.y(last[1]),
            yd = F.y(last[2]);
        if (Math.abs(yk - yd) < 16) {
            const mid = (yk + yd) / 2,
                up = yk <= yd ? -8 : 8;
            yk = mid + up;
            yd = mid - up;
        }
        out += lastTag(w, h, yd, f2(last[2]).slice(0, 5), KD.d) + lastTag(w, h, yk, f2(last[1]).slice(0, 5), KD.k);
        out += legend(`<tspan fill="${Z.axis}">KD</tspan><tspan fill="${KD.k}" dx="8">K ${f2(last[1])}</tspan><tspan fill="${KD.d}" dx="8">D ${f2(last[2])}</tspan>`);
    } else {
        out += line(main, RSI_C);
        out += signalDots(s, rows, F, (sig, i) => sig.rsi ?? rows[i][1], h);
        out += ticks.map((v) => tick(w, F.y(v), v, Z.axis)).join('');
        out += lastTag(w, h, F.y(last[1]), f2(last[1]).slice(0, 5), RSI_C);
        out += legend(`<tspan fill="${Z.axis}">RSI</tspan><tspan fill="${RSI_C}" dx="8">${f2(last[1])}</tspan>`);
    }
    return out + '</svg>';
}
export const wideKdSvg = (s, w, h, dark, M) => oscSvg(s, w, h, dark, M, 'kd');
export const wideRsiSvg = (s, w, h, dark, M) => oscSvg(s, w, h, dark, M, 'rsi');

/** 最下方的共用時間軸：季初標月份（1 月標年份），最右邊標最新一週的日期 */
export function wideAxisSvg(s, w, h, dark, M) {
    const Z = dark ? ZONE.dark : ZONE.light;
    const n = M.dates.length;
    if (n < 2 || w < 80) return '';
    const ix = (w - GUT - 4 - L) / (n - 1);
    const mf = new Intl.DateTimeFormat(globalThis.I18n?.intl, { month: 'short' });
    const lab = (d) => (+d.slice(4, 6) === 1 ? d.slice(0, 4) : mf.format(new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, 1)));
    const y = h - 4;
    let out = `<svg class="bk-ax" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">`;
    out += quarterSlots(M)
        .map((i) => {
            const x = L + i * ix;
            return `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="0" y2="4" stroke="${Z.axis}"/><text x="${x.toFixed(1)}" y="${y}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${Z.axis}">${lab(M.dates[i])}</text>`;
        })
        .join('');
    const d = M.dates.at(-1);
    out += `<text x="${w - GUT / 2}" y="${y}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${Z.axis}">${+d.slice(4, 6)}/${+d.slice(6, 8)}</text>`;
    return out + '</svg>';
}

/** 依滑鼠 x（svg 內座標）回傳最近的格位與日期，給三張圖共用的十字線用 */
export function slotAt(M, w, px) {
    const n = M.dates.length;
    if (n < 2) return null;
    const ix = (w - GUT - 4 - L) / (n - 1);
    const i = Math.max(0, Math.min(n - 1, Math.round((px - L) / ix)));
    return { i, x: L + i * ix, date: M.dates[i] };
}
