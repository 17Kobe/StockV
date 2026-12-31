/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 自選分頁的「全部 / 長期 / 左側」資料：移植自 iKDx（pages/Profit.vue 的 leftCandidates、longTermAll、watchTableRows，
// composables/useOutlookLoader.js 的 getLongTermTarget、getYearTarget、parseOutlookPrice，components/profit/WatchList.vue 的獎牌規則）。
// 這裡只算資料、不碰 DOM：ui.js 用它排序卡片、畫列表欄位、填上方摘要卡。
import { num, metricVal } from './util.js';
import { fetchOutlook } from './data.js';

// 「未來展望」有資料的股票（對應 iKDx useOutlookLoader.OUTLOOK_STOCK_IDS）；其他股票不會去抓 outlook.json
const OUTLOOK_IDS = ['2330', '2454', '2308', '2885', '2317', '2412', 'NVDA', 'TSM', 'MSFT', 'GOOGL', 'AMZN', 'META', 'AAPL', 'TSLA', 'ORCL', 'BRK-B', 'MU', 'MRVL'];
const SKIP_TYPES = new Set(['crypto', 'currency', 'forex', 'index']);
const LONG_TERM_YEARS_AHEAD = 4;
const THIS_YEAR = new Date().getFullYear();
// 上半年看今年年末的漲幅，下半年看明年年末
export const NEAR_YEAR = new Date().getMonth() + 1 <= 6 ? THIS_YEAR : THIS_YEAR + 1;

/* ---------- 未來展望（outlook.json） ---------- */
const outlooks = new Map(); // id → outlook | null（有 key 代表已經載入過，不論有沒有檔案）

/** 把自選清單裡支援展望的股票的 outlook.json 載進來；回傳這次有沒有載到新的 */
export async function loadOutlooks(list) {
    const todo = list.filter((s) => OUTLOOK_IDS.includes(s.id) && !outlooks.has(s.id));
    if (!todo.length) return false;
    await Promise.all(
        todo.map(async (s) => {
            outlooks.set(s.id, await fetchOutlook(s.id));
        }),
    );
    return true;
}

// "5500"、"5,500"、"5000~6000"（範圍取中間值）
function parsePrice(v) {
    if (v == null || v === '' || v === '-') return null;
    const s = String(v).replace(/,/g, '');
    const m = s.match(/([\d.]+)\s*[~～\-–—]\s*([\d.]+)/);
    if (m) return (parseFloat(m[1]) + parseFloat(m[2])) / 2;
    const n = parseFloat(s);
    return Number.isNaN(n) ? null : n;
}
const yearOf = (row) => parseInt(String(row.year).replace(/\D/g, ''), 10) || 0;
const pack = (row, year, mid) => ({
    year,
    mid,
    low: parsePrice(row.priceLow),
    high: parsePrice(row.priceHigh),
    pe: row.pe || '',
    eps: row.eps || '',
});
// 今年起算 4 年內最遠、有股價中位數的年度
function longTarget(o) {
    if (!o || !Array.isArray(o.years)) return null;
    const hit = o.years
        .map((row) => ({ row, year: yearOf(row), mid: parsePrice(row.priceMid) }))
        .filter((c) => c.year >= THIS_YEAR && c.year <= THIS_YEAR + LONG_TERM_YEARS_AHEAD && c.mid && c.mid > 0)
        .sort((a, b) => b.year - a.year)[0];
    return hit ? pack(hit.row, hit.year, hit.mid) : null;
}
// 指定年度（精確比對，沒有就 null）
function yearTarget(o, year) {
    if (!o || !Array.isArray(o.years)) return null;
    const row = o.years.find((r) => yearOf(r) === year);
    const mid = row && parsePrice(row.priceMid);
    return mid && mid > 0 ? pack(row, year, mid) : null;
}

/* ---------- 左側交易分數 ---------- */
// 近 20 週最高價到現在的跌幅 %（週線不足 4 根回傳 null）
function dropOf(s) {
    const weekly = s.data?.weekly || [];
    if (weekly.length < 4) return null;
    const high = Math.max(...weekly.slice(-20).map((d) => d[2]));
    const close = weekly[weekly.length - 1][4];
    return high > 0 ? ((high - close) / high) * 100 : null;
}
// 週 KD 的 K 值低於策略的 kd_k_value 門檻（預設 30）才有分數：K 越低、跌越深、出現第二波跌勢分數越高
function leftOf(s) {
    if (SKIP_TYPES.has(s.type)) return null;
    const kdj = s.data?.weeklyKdj;
    if (!kdj?.length) return null;
    const k = parseFloat(kdj[kdj.length - 1]?.[1]);
    if (isNaN(k)) return null;
    const entry = (s.policy?.settings?.buy || []).find((b) => b.method === 'kd_k_value');
    const th = entry ? entry.limit : 30;
    if (k > th) return null;

    const priceDrop = dropOf(s) || 0;
    const isMedium = k <= Math.round((th * 2) / 3) || priceDrop >= 20;
    const isBig = k <= Math.round(th / 3) || priceDrop >= 35;
    // 第二波：近 24 週內先到過低點（K ≤ 門檻+5）→ 回升（K ≥ 門檻+15）→ 再跌破門檻
    let second = false;
    if (kdj.length >= 8) {
        const ks = kdj.map((p) => parseFloat(p[1])).filter((v) => !isNaN(v));
        const start = ks.length - 1 - Math.min(24, ks.length - 1);
        let low = false,
            up = false;
        for (let i = start; i < ks.length - 2; i++) {
            if (!low && ks[i] <= th + 5) low = true;
            else if (low && !up && ks[i] >= th + 15) up = true;
        }
        second = low && up && k <= th;
    }
    const breakdown = { baseScore: Math.round(th - k), mediumDropBonus: isMedium ? 20 : 0, bigDropBonus: isBig ? 10 : 0, secondWaveBonus: second ? 15 : 0 };
    const score = breakdown.baseScore + breakdown.mediumDropBonus + breakdown.bigDropBonus + breakdown.secondWaveBonus;
    const dropType = second ? (isBig ? '第二波大跌' : isMedium ? '第二波中跌' : '第二波小跌') : isBig ? '大跌' : isMedium ? '中跌' : '小跌';
    // 推薦對話框的「基礎 30−12.3=18｜中跌 +20｜跌幅 22.5%」算式要用到 k / 門檻 / 跌幅 / 各項加分
    return { score, dropType, k, th, priceDrop, breakdown };
}

/* ---------- 每支股票一列：基本欄位 + 左側 + 長期 ---------- */
export function buildRows(list) {
    return list.map((s) => {
        const kdj = s.data?.weeklyKdj;
        const lastK = kdj?.length ? parseFloat(kdj[kdj.length - 1]?.[1]) : NaN;
        const th = (s.policy?.settings?.buy || []).find((b) => b.method === 'kd_k_value');
        const left = leftOf(s);
        const price = s.lastPrice;
        const lt = num(price) && price > 0 && OUTLOOK_IDS.includes(s.id) ? longTarget(outlooks.get(s.id)) : null;
        const upside = lt ? lt.mid / price - 1 : null;
        const yrs = lt ? lt.year - THIS_YEAR : 0;
        const near = lt ? yearTarget(outlooks.get(s.id), NEAR_YEAR) : null;
        const st = s.policy?.stats || {};
        return {
            s,
            id: s.id,
            name: s.name || s.id,
            type: s.type,
            changePercent: num(s.lastPriceChangePercent) ? s.lastPriceChangePercent : null,
            lastPrice: num(price) ? price : null,
            // 區間漲跌幅（小數）：store.refreshOne 算好存在 s.periodReturns，資料不足的是 null
            change1M: s.periodReturns?.change1M ?? null,
            change3M: s.periodReturns?.change3M ?? null,
            changeYtd: s.periodReturns?.changeYtd ?? null,
            change1Y: s.periodReturns?.change1Y ?? null,
            per: metricVal(s, 'peRatio') ?? null,
            roe: metricVal(s, 'roe') ?? null,
            eps: metricVal(s, 'eps') ?? null,
            dy: metricVal(s, 'dividendYield') ?? null,
            totalReturn: st.totalReturn ?? null,
            cagr: st.cagr ?? null,
            unitReturn: st.unitReturn ?? null,
            bestReturn: st.bestReturn ?? null,
            worstReturn: st.worstReturn ?? null,
            annualBuyCount: st.annualBuyCount ?? null,
            annualSellCount: st.annualSellCount ?? null,
            leftScore: left ? left.score : null,
            leftDropType: left ? left.dropType : null,
            leftDetail: left,
            leftK: Number.isNaN(lastK) ? null : lastK,
            leftKThreshold: th ? th.limit : 30,
            // 近 20 週高點回落幅度（左側卡片用；不論有沒有左側分數都算）
            weekDrop: SKIP_TYPES.has(s.type) ? null : dropOf(s),
            upside,
            // 平均年漲幅：到目標年度的漲幅 ÷ 年數（展望資料不到 4 年的股票也能用年平均互相比較）
            avgAnnualUpside: lt && yrs > 0 ? upside / yrs : null,
            nearUpside: near ? near.mid / price - 1 : null,
            targetMid: lt ? lt.mid : null,
            targetLow: lt ? lt.low : null,
            targetHigh: lt ? lt.high : null,
            targetYear: lt ? lt.year : null,
            targetPe: lt ? lt.pe : null,
            targetEps: lt ? lt.eps : null,
        };
    });
}

/* ---------- 排序 / 獎牌 ---------- */
// 各檢視沒手動排序時的預設排序欄位（全 = 自選清單的自訂順序）
export const DEFAULT_SORT = { all: null, left: 'leftScore', long: 'avgAnnualUpside' };
// 各檢視最重要的欄位：前三名顯示金銀銅牌
export const MEDAL_KEY = { all: 'changePercent', left: 'leftScore', long: 'avgAnnualUpside' };
const MEDALS = ['🥇', '🥈', '🥉'];

/** 依欄位排序；沒有值的永遠排最後。text = 用中文名稱排序 */
export function sortRows(rows, key, dir, text = false) {
    if (!key) return rows;
    const has = (v) => v != null && v !== '' && !(typeof v === 'number' && isNaN(v));
    return rows.slice().sort((a, b) => {
        const x = a[key],
            y = b[key];
        if (!has(x) || !has(y)) return (has(x) ? 0 : 1) - (has(y) ? 0 : 1);
        const c = text ? String(x).localeCompare(String(y), 'zh-Hant') : x > y ? 1 : x < y ? -1 : 0;
        return c * dir;
    });
}

/** 名次（只算正值；同值同名次），回傳 id → 🥇🥈🥉；只有前三名有 */
export function medalMap(rows, mode) {
    const key = MEDAL_KEY[mode] || MEDAL_KEY.all;
    const vals = rows.map((r) => r[key]).filter((v) => typeof v === 'number' && !isNaN(v) && v > 0);
    const out = new Map();
    for (const r of rows) {
        const v = r[key];
        if (typeof v !== 'number' || isNaN(v) || v <= 0) continue;
        const rank = vals.filter((x) => x > v).length + 1;
        if (rank <= MEDALS.length) out.set(r.id, MEDALS[rank - 1]);
    }
    return out;
}

/* ---------- 上方摘要卡 ---------- */
export const DROP_COLOR = { 第二波大跌: '#f97316', 第二波中跌: '#fb923c', 第二波小跌: '#a855f7', 大跌: '#ff6b6b', 中跌: '#ff6b6b', 小跌: '#60a5fa' };

/** 全 = 今日漲跌幅最大、長期 = 預期漲幅最大、左側 = 左側分數最高 */
export function panelOf(rows, mode) {
    if (mode === 'long') {
        const top = rows.filter((r) => r.upside != null).sort((a, b) => b.upside - a.upside)[0];
        return top
            ? { label: '長期推薦', row: top, sub: `${top.targetYear} 目標`, val: `${top.upside >= 0 ? '+' : '-'}${Math.abs(top.upside * 100).toFixed(1)}%`, dir: top.upside }
            : { label: '長期推薦', empty: '尚無長期推薦' };
    }
    if (mode === 'left') {
        const top = rows.filter((r) => r.leftScore != null).sort((a, b) => b.leftScore - a.leftScore)[0];
        return top
            ? { label: '左側推薦', row: top, sub: top.leftDropType, subColor: DROP_COLOR[top.leftDropType], k: top.leftK.toFixed(1), dir: 0 }
            : { label: '左側推薦', empty: '今日無推薦' };
    }
    const top = rows
        .filter((r) => !SKIP_TYPES.has(r.type) && r.lastPrice > 0 && r.changePercent)
        .sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent))[0];
    return top
        ? { label: '漲跌焦點', row: top, sub: top.changePercent >= 0 ? '漲幅' : '跌幅', val: `${top.changePercent >= 0 ? '+' : '-'}${Math.abs(top.changePercent).toFixed(1)}%`, dir: top.changePercent }
        : { label: '漲跌焦點', empty: '今日無異動' };
}

/**
 * 摘要卡點開的推薦對話框清單（iKDx Profit.vue 的 watchMovers / longTermStocks / recommendedStocks）：
 * 全 = 今日漲跌幅絕對值前 10、長期 = 預期漲幅前 10、左側 = 左側分數前 15
 */
export function recommendList(rows, mode) {
    if (mode === 'long')
        return rows
            .filter((r) => r.upside != null)
            .sort((a, b) => b.upside - a.upside)
            .slice(0, 10);
    if (mode === 'left')
        return rows
            .filter((r) => r.leftScore != null)
            .sort((a, b) => b.leftScore - a.leftScore)
            .slice(0, 15);
    return rows
        .filter((r) => !SKIP_TYPES.has(r.type) && r.lastPrice > 0 && r.changePercent)
        .sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent))
        .slice(0, 10);
}
export { LONG_TERM_YEARS_AHEAD };
/** 自選清單裡還有支援展望、但 outlook.json 尚未載完的股票（載完前上方摘要卡先不顯示「無推薦」） */
export const outlookPending = (list) => list.some((s) => OUTLOOK_IDS.includes(s.id) && !outlooks.has(s.id));
