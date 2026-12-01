// 個股詳情頁用的分析（移植自 iKDx StockDetail / DialogTradeHolding / DialogSeasonality / DialogPeRiver）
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
    const nm = top ? '頂' : '底';
    if (ext.length < 2) return { match: false, desc: `尚未出現明確雙${nm}結構` };
    const [m1, m2] = ext.slice(-2);
    if (m2.idx - m1.idx < 3) return { match: false, desc: `${nm}部間距不足` };
    const diff = Math.abs(m1.val - m2.val) / (top ? Math.max(m1.val, m2.val) : Math.min(m1.val, m2.val));
    if (diff > 0.05) return { match: false, desc: `兩${nm}落差過大` };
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

/* ---------- 波段分析（DialogTradeHolding）：歷史最大跌幅、ZigZag 10% 反轉的此波漲 / 跌幅 ---------- */
export function priceSeries(weekly, daily) {
    const m = new Map();
    const fill = (r) => {
        if (!Array.isArray(r) || r.length < 2) return;
        const c = Number(closeOf(r));
        if (c) m.set(dash(r[0]), c);
    };
    (weekly || []).forEach(fill);
    (daily || []).forEach(fill);
    return [...m.entries()].map(([date, close]) => ({ date, close })).sort((a, b) => a.date.localeCompare(b.date));
}
export function maxDrawdown(series) {
    if (series.length < 2) return null;
    let peak = series[0],
        max = 0,
        res = null;
    for (const p of series) {
        if (p.close > peak.close) peak = p;
        const dd = (peak.close - p.close) / peak.close;
        if (dd > max) {
            max = dd;
            res = { peakDate: peak.date, peakPrice: peak.close, troughDate: p.date, troughPrice: p.close, pct: dd * 100 };
        }
    }
    return res;
}
export function waveSegments(series, th = 0.1) {
    if (series.length < 2) return { lastDown: null, lastUp: null };
    let dir = null,
        start = series[0],
        ext = series[0],
        lastDown = null,
        lastUp = null;
    const commit = (d, s, e, ongoing) => {
        const pct = d === 'down' ? ((s.close - e.close) / s.close) * 100 : ((e.close - s.close) / s.close) * 100;
        const seg = { startDate: s.date, startPrice: s.close, endDate: e.date, endPrice: e.close, pct, ongoing };
        if (d === 'down') lastDown = seg;
        else lastUp = seg;
    };
    for (let i = 1; i < series.length; i++) {
        const p = series[i];
        if (dir === null) {
            const c = (p.close - start.close) / start.close;
            if (Math.abs(c) >= th) {
                dir = c > 0 ? 'up' : 'down';
                ext = p;
            }
            continue;
        }
        if (dir === 'up') {
            if (p.close > ext.close) ext = p;
            else if ((ext.close - p.close) / ext.close >= th) {
                commit('up', start, ext, false);
                start = ext;
                dir = 'down';
                ext = p;
            }
        } else if (p.close < ext.close) ext = p;
        else if ((p.close - ext.close) / ext.close >= th) {
            commit('down', start, ext, false);
            start = ext;
            dir = 'up';
            ext = p;
        }
    }
    if (dir) commit(dir, start, ext, true);
    return { lastDown, lastUp };
}
// 最近一次買進價落在歷史最大跌幅區間（谷 ~ 峰）的百分位
export function lastBuyPosition(dd, holding) {
    if (!dd) return null;
    const buys = (holding || [])
        .filter((h) => !h.type || h.type === 'buy')
        .map((h) => ({ date: String(h.date || ''), price: +h.price }))
        .filter((h) => h.price > 0)
        .sort((a, b) => a.date.localeCompare(b.date));
    if (!buys.length) return null;
    const last = buys.at(-1);
    const range = dd.peakPrice - dd.troughPrice;
    if (range <= 0) return null;
    const pct = Math.max(0, Math.min(100, ((last.price - dd.troughPrice) / range) * 100));
    return { ...last, pct, tier: pct >= 66 ? 'high' : pct >= 33 ? 'mid' : 'low' };
}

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

/* ---------- 本益比河流圖（DialogPeRiver）：近 5 年每月最後一週收盤 ÷ 當時近四季 EPS ---------- */
export function peRiver(weekly, eps) {
    if (!weekly?.length || !Array.isArray(eps) || eps.length < 4) return null;
    const since = new Date();
    since.setFullYear(since.getFullYear() - 5);
    const sinceKey = `${since.getFullYear()}${String(since.getMonth() + 1).padStart(2, '0')}${String(since.getDate()).padStart(2, '0')}`;
    const monthly = new Map();
    for (const r of weekly) {
        const d = toYmd(r[0]);
        if (d < sinceKey || typeof r[4] !== 'number') continue;
        monthly.set(d.slice(0, 6), { date: d, close: r[4] });
    }
    const epsRows = eps.filter((r) => r && r[0] && typeof r[1] === 'number').map((r) => [toYmd(r[0]), r[1]]);
    const ttm = (date) => {
        const av = epsRows.filter((r) => r[0] <= date);
        if (av.length < 4) return null;
        const s = av.slice(-4).reduce((a, r) => a + r[1], 0);
        return s > 0 ? s : null;
    };
    const pts = [];
    for (const [, v] of [...monthly.entries()].sort()) {
        const e = ttm(v.date);
        if (e) pts.push({ ...v, eps: e, pe: v.close / e });
    }
    if (pts.length < 3) return null;
    const pes = pts.map((p) => p.pe).sort((a, b) => a - b);
    const median = pes[Math.floor(pes.length / 2)];
    const min = pes[0],
        max = pes.at(-1);
    const center = Math.round(median),
        step = max - min > 10 ? 5 : 1;
    const zones = [center - 2 * step, center - step, center, center + step, center + 2 * step].filter((z) => z > 0);
    const cur = pts.at(-1);
    const pct = (pes.filter((v) => v <= cur.pe).length / pes.length) * 100;
    return { pts, zones, median, min, max, cur, pct, step };
}

/* ---------- 每季資料（EPS / ROE）：年累計、去年同期、近四季 ---------- */
export function quarterTable(rows) {
    const data = (rows || []).filter((r) => r && r[0] && typeof r[1] === 'number').map((r) => ({ date: String(r[0]).slice(0, 10), v: r[1] }));
    const byKey = new Map(data.map((d) => [d.date.slice(0, 7), d.v]));
    const out = data.map((d) => {
        const y = +d.date.slice(0, 4);
        const ytd = data.filter((x) => x.date.startsWith(String(y)) && x.date <= d.date).reduce((a, x) => a + x.v, 0);
        const prev = byKey.get(`${y - 1}${d.date.slice(4, 7)}`);
        return { ...d, ytd, yoy: prev ? ((d.v - prev) / Math.abs(prev)) * 100 : null };
    });
    const cy = new Date().getFullYear();
    const sumYear = (y) => data.filter((x) => x.date.startsWith(String(y))).reduce((a, x) => a + x.v, 0);
    const ttm = data.length >= 4 ? data.slice(-4).reduce((a, x) => a + x.v, 0) : null;
    return { rows: out, ttm, thisYear: sumYear(cy), lastYear: sumYear(cy - 1), latest: data.at(-1) };
}

/* ---------- 股利：每筆除息、當時殖利率（除息前一個交易日收盤）、每年合計 ---------- */
export function dividendTable(dividend, daily) {
    const exOf = (x) => x.CashExDividendTradingDate || x.cashExDividendDate || x.CashExDate || x.exDate || x.date;
    const amtOf = (x) => +(x.CashEarningsDistribution ?? x.cashEarningsDistribution ?? x.cashDividend ?? x.CashDividendAmount ?? 0) || 0;
    const closes = (daily || []).map((r) => [toYmd(r[0]), Number(closeOf(r))]).sort((a, b) => a[0].localeCompare(b[0]));
    const priceBefore = (d) => {
        let lo = 0,
            hi = closes.length - 1,
            ans = null;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (closes[mid][0] < d) {
                ans = closes[mid][1];
                lo = mid + 1;
            } else hi = mid - 1;
        }
        return ans;
    };
    const rows = (dividend || [])
        .filter((x) => exOf(x) && amtOf(x) > 0)
        .map((x) => {
            const ex = toYmd(exOf(x));
            const p = priceBefore(ex);
            return { ex, pay: x.CashDividendPaymentDate || '', amt: amtOf(x), stock: +x.StockEarningsDistribution || 0, price: p, yld: p ? (amtOf(x) / p) * 100 : null };
        })
        .sort((a, b) => b.ex.localeCompare(a.ex));
    const years = {};
    rows.forEach((r) => {
        const y = r.ex.slice(0, 4);
        years[y] = years[y] || { amt: 0, yld: 0 };
        years[y].amt += r.amt;
        if (r.yld) years[y].yld += r.yld;
    });
    return { rows, years: Object.entries(years).sort((a, b) => a[0].localeCompare(b[0])) };
}

export const parseMid = (s) => {
    if (s == null || s === '' || s === '-' || s === '—') return null;
    const t = String(s).replace(/,/g, '');
    const m = t.match(/(-?[\d.]+)\s*[~～\-–—]\s*(-?[\d.]+)/);
    if (m) return (parseFloat(m[1]) + parseFloat(m[2])) / 2;
    const n = parseFloat(t);
    return isNaN(n) ? null : n;
};
export const parseRange = (s) => {
    if (s == null) return [null, null];
    const t = String(s).replace(/,/g, '');
    const m = t.match(/(-?[\d.]+)\s*[~～\-–—]\s*(-?[\d.]+)/);
    if (m) return [parseFloat(m[1]), parseFloat(m[2])];
    const n = parseFloat(t);
    return isNaN(n) ? [null, null] : [n, n];
};
