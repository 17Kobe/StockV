/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 區間漲跌幅：1 個月、3 個月、今年以來、1 年（自選「全部」與價差「目前」列表的欄位）
// 算法同 iKDx composables/usePeriodReturns.js：(現價 ÷ 基準日收盤價) − 1，以小數表示（0.0614 = 6.14%）。
// 基準日 = 區間起點（含）以前最近一個交易日；今年以來的起點是去年最後一天。
// 日線沒有涵蓋到區間起點（例如上市未滿 1 年）的欄位是 null，畫面顯示「-」。

export const PERIOD_KEYS = ['change1M', 'change3M', 'changeYtd', 'change1Y'];

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;

// 往前推 n 個月；當月沒有該日（例如 3/31 推 1 個月）取當月最後一天
function monthsAgo(d, n) {
    const r = new Date(d.getFullYear(), d.getMonth() - n, 1);
    const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
    r.setDate(Math.min(d.getDate(), last));
    return r;
}

// daily 列：股票 [date, o, h, l, c, v]、基金 [date, close]；date 可能帶時間，只取前 8 碼
const rowDate = (row) => String(row[0]).substring(0, 8);
const rowClose = (row) => Number(row.length === 2 ? row[1] : row[4]);

// cutoff（含）以前最近一個交易日的收盤價；日線沒涵蓋到 cutoff 或收盤價無效回傳 null
function baseClose(daily, cutoff) {
    for (let i = daily.length - 1; i >= 0; i--) {
        if (rowDate(daily[i]) <= cutoff) {
            const c = rowClose(daily[i]);
            return Number.isFinite(c) && c > 0 ? c : null;
        }
    }
    return null;
}

/**
 * @param {Array} daily 依日期遞增的日線
 * @param {number} lastPrice 現價
 * @param {Date} [today] 基準日（預設今天，測試用）
 * @returns {{change1M:number|null, change3M:number|null, changeYtd:number|null, change1Y:number|null}}
 */
export function calcPeriodReturns(daily, lastPrice, today = new Date()) {
    const out = { change1M: null, change3M: null, changeYtd: null, change1Y: null };
    const price = Number(lastPrice);
    if (!Array.isArray(daily) || !daily.length || !Number.isFinite(price) || price <= 0) return out;
    const cutoffs = {
        change1M: ymd(monthsAgo(today, 1)),
        change3M: ymd(monthsAgo(today, 3)),
        changeYtd: `${today.getFullYear() - 1}1231`,
        change1Y: ymd(monthsAgo(today, 12)),
    };
    for (const k of PERIOD_KEYS) {
        const base = baseClose(daily, cutoffs[k]);
        if (base !== null) out[k] = price / base - 1;
    }
    return out;
}
