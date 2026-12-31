/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 個股詳情頁用的分析（移植自 iKDx StockDetail / DialogSeasonality）
// 週線格式 [date, open, high, low, close, volume]；基金日線 [date, close]

const closeOf = (r) => (r.length === 2 ? r[1] : r[4]);
export const toYmd = (s) => String(s).replace(/\D/g, '').slice(0, 8);
const dash = (s) => {
    const d = toYmd(s);
    return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
};

/* ---------- 布林通道情境（StockDetail.bollingerStatus） ---------- */
export const BB_INFO = {
    squeeze: { title: '帶寬收縮 — 等突破方向', msg: '上下軌越來越窄 = 盤整蓄勢。突破上軌收紅 K → 做多；突破下軌收黑 K → 做空或出場。週K出現此訊號，通常能走 6～12 週。' },
    upperWalk: { title: '上軌走廊 — 強勢不追空', msg: '價格貼著上軌一週週上去，這叫「走廊行情」，不要在這裡放空。等跌回中軌（MA20）才是相對好的回補買點。' },
    lowerTouch: { title: '觸碰下軌 — 超賣反彈', msg: '週K打到下軌又拉回，代表買盤強力承接，是中期低點的重要訊號，搭配成交量縮更可靠。' },
    aboveMa20: { title: '站穩中軌 — 偏多操作', msg: '站上中軌（MA20）= 偏多操作，許多大型股在週K中軌的支撐非常明顯。' },
    belowMa20: { title: '跌破中軌 — 減碼觀望', msg: '跌破中軌（MA20）= 減碼或觀望，需等待收盤回站中軌確認再進場。' },
};
export function bollingerStatus(weekly, bb) {
    if (!bb || bb.length < 4 || !weekly || weekly.length < 3) return null;
    const recent = bb.slice(-5);
    const bw = recent.map(([, u, , l]) => u - l);
    const ma20 = recent.at(-1)[2];
    const close = weekly.at(-1)?.[4];
    if (close == null) return null;
    if (bw.length >= 3 && bw.at(-1) < bw.at(-3) * 0.85) return { label: '帶寬收縮', type: 'squeeze' };
    const byDate = new Map(bb.map((r) => [String(r[0]), r]));
    const recentK = weekly.slice(-3);
    const walking = recentK.slice(-2).every((k) => {
        const p = byDate.get(String(k[0]));
        return p && k[4] > p[2] && k[4] >= p[1] * 0.97;
    });
    if (walking) return { label: '上軌走廊', type: 'upperWalk' };
    const touched = recentK.some((k) => {
        const p = byDate.get(String(k[0]));
        return p && k[3] <= p[3] * 1.01;
    });
    if (touched) return { label: '觸碰下軌', type: 'lowerTouch' };
    return close >= ma20 ? { label: '站穩中軌', type: 'aboveMa20' } : { label: '跌破中軌', type: 'belowMa20' };
}

/* ---------- W底 / M頭（近 16 週的雙底 / 雙頂，突破頸線才算成立） ---------- */
function doublePattern(weekly, top) {
    if (!weekly || weekly.length < 8) return { match: false, desc: '資料不足' };
    const vals = weekly.map((k) => (top ? k[2] : k[3]));
    const closes = weekly.map((k) => k[4]);
    const n = vals.length,
        lookback = Math.min(n, 16),
        offset = n - lookback;
    const sl = vals.slice(-lookback),
        cs = closes.slice(-lookback);
    const ext = [];
    for (let i = 1; i < sl.length - 1; i++) {
        if (top ? sl[i] >= sl[i - 1] && sl[i] >= sl[i + 1] : sl[i] <= sl[i - 1] && sl[i] <= sl[i + 1]) ext.push({ idx: i, val: sl[i] });
    }
    // 顯示文字頂 / 底各用一組完整字串（方便翻譯，不拼接）
    if (ext.length < 2) return { match: false, desc: top ? '尚未出現明確雙頂結構' : '尚未出現明確雙底結構' };
    const [m1, m2] = ext.slice(-2);
    if (m2.idx - m1.idx < 3) return { match: false, desc: top ? '頂部間距不足' : '底部間距不足' };
    const diff = Math.abs(m1.val - m2.val) / (top ? Math.max(m1.val, m2.val) : Math.min(m1.val, m2.val));
    if (diff > 0.05) return { match: false, desc: top ? '兩頂落差過大' : '兩底落差過大' };
    const mid = cs.slice(m1.idx, m2.idx + 1);
    const neck = top ? Math.min(...mid) : Math.max(...mid);
    const avg = (m1.val + m2.val) / 2;
    if ((top ? (avg - neck) / avg : (neck - avg) / avg) < 0.03) return { match: false, desc: top ? '中間回撤幅度不足' : '中間反彈幅度不足' };
    const latest = cs.at(-1);
    const d1 = dash(weekly[offset + m1.idx][0]),
        d2 = dash(weekly[offset + m2.idx][0]);
    if (top ? latest <= neck : latest >= neck)
        return { match: true, desc: top ? '已跌破頸線，M頭確認' : '已突破頸線，W底確認', p1: { date: d1, price: m1.val }, p2: { date: d2, price: m2.val }, neck };
    return { match: false, desc: top ? '形成雙頂雛形，尚未跌破頸線' : '形成雙底雛形，尚未突破頸線', p1: { date: d1, price: m1.val }, p2: { date: d2, price: m2.val }, neck };
}
export const wBottom = (weekly) => doublePattern(weekly, false);
export const mTop = (weekly) => doublePattern(weekly, true);

/* ---------- 季節性（DialogSeasonality）：近 5 年 + 今年的年初至今累計報酬、各月份平均報酬與勝率 ---------- */
export const YEAR_COLORS = ['#9c27b0', '#e91e63', '#26c6da', '#ff9800', '#66bb6a', '#2962ff'];
export function seasonality(daily) {
    if (!daily?.length) return null;
    const rows = [...daily].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const cy = new Date().getFullYear();
    const doy = (ds) => {
        const d = toYmd(ds);
        const t = Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8));
        return Math.floor((t - Date.UTC(+d.slice(0, 4), 0, 1)) / 864e5) + 1;
    };
    const series = [];
    for (let y = cy - 5; y <= cy; y++) {
        const yr = rows.filter((r) => toYmd(r[0]).startsWith(String(y)));
        if (yr.length < 2) continue;
        const base = Number(closeOf(yr[0]));
        if (!base) continue;
        const pts = yr.map((r) => [doy(r[0]), (Number(closeOf(r)) / base - 1) * 100]);
        series.push({ year: y, pts, final: pts.at(-1)[1], current: y === cy, color: YEAR_COLORS[y - (cy - 5)] });
    }
    const startY = cy - 5,
        endY = cy - 1;
    const mc = {};
    for (const r of rows) {
        const d = toYmd(r[0]);
        const y = +d.slice(0, 4),
            m = +d.slice(4, 6);
        if (y >= startY - 1 && y <= endY) mc[`${y}-${m}`] = Number(closeOf(r));
    }
    const months = [];
    for (let m = 1; m <= 12; m++) {
        const rets = [],
            byYear = {};
        for (let y = startY; y <= endY; y++) {
            const cur = mc[`${y}-${m}`],
                prev = m === 1 ? mc[`${y - 1}-12`] : mc[`${y}-${m - 1}`];
            if (cur != null && prev) {
                const r = (cur / prev - 1) * 100;
                rets.push(r);
                byYear[y] = r;
            } else byYear[y] = null;
        }
        const total = rets.length;
        const avg = total ? rets.reduce((a, b) => a + b, 0) / total : 0;
        const pos = rets.filter((v) => v > 0).length;
        const strong = total >= 4 && ((avg > 1.5 && pos / total >= 0.8) || (avg < -1.5 && (total - pos) / total >= 0.8));
        months.push({ m, avg, pos, total, strong, byYear });
    }
    const years = [];
    for (let y = startY; y <= endY; y++) years.push(y);
    return { series, months, years, range: `${startY}–${endY}` };
}

export const parseMid = (s) => {
    if (s == null || s === '' || s === '-' || s === '—') return null;
    const t = String(s).replace(/,/g, '');
    const m = t.match(/(-?[\d.]+)\s*[~～\-–—]\s*(-?[\d.]+)/);
    if (m) return (parseFloat(m[1]) + parseFloat(m[2])) / 2;
    const n = parseFloat(t);
    return isNaN(n) ? null : n;
};
