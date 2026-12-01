// 個股頁的資料來源：iKDx-realtime 統一抓取並發佈的 public/data（已開放 CORS）。
// 爬蟲搬到 iKDx-realtime 之前，歷史資料還在 ikdx.pages.dev，所以依序嘗試兩個來源，
// 以 index.json 讀得到的那個為準（之後 index.json 搬過去就自動改用 iKDx-realtime）。
// 本機要改用別的來源時，在 index.html 先設定 window.PICKS_DATA_BASE
import { getFromDb, putToDb } from './libs/idb-lib.js';

const REALTIME_BASE = 'https://ikdx-realtime.pages.dev/data/';
const BASES = [window.PICKS_DATA_BASE || REALTIME_BASE, 'https://ikdx.pages.dev/data/'].filter(
    (b, i, a) => a.indexOf(b) === i,
);
let baseOrder = BASES.slice();

export const isUS = (type) => type === 'us_stock' || type === 'us_etf';
export const lastClose = (row) => (row ? (row.length === 2 ? row[1] : row[4]) : null);

async function getJson(url, { noStore = false } = {}) {
    const r = await fetch(url, noStore ? { cache: 'no-store' } : undefined);
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} ${url}`), { status: r.status });
    const ct = r.headers.get('content-type') || '';
    // Pages 對不存在的路徑可能回 200 + HTML（SPA fallback），當成不存在
    if (!ct.includes('json')) throw Object.assign(new Error(`not json ${url}`), { status: 404 });
    return r.json();
}

// 依目前的來源順序抓 data/ 底下的檔案，第一個成功的為準。
// index.json 已確認的來源回 404 就代表檔案真的不存在，不再去問下一個來源
export async function fetchData(path, opts) {
    let lastErr;
    for (const base of baseOrder) {
        try {
            return await getJson(base + path, opts);
        } catch (e) {
            lastErr = e;
            if (e.status === 404 && indexCache && base === baseOrder[0]) break;
        }
    }
    throw lastErr;
}

/* ---------- master index（每支股票有哪些增量檔） ---------- */
let indexCache = null,
    indexAt = 0;
export async function getMasterIndex(force = false) {
    if (!force && indexCache && Date.now() - indexAt < 5 * 60 * 1000) return indexCache;
    for (const base of BASES) {
        try {
            const idx = await getJson(`${base}index.json?t=${Date.now()}`, { noStore: true });
            if (idx && idx.stocks) {
                baseOrder = [base, ...BASES.filter((b) => b !== base)];
                indexCache = idx;
                indexAt = Date.now();
                return idx;
            }
        } catch (e) {
            /* 換下一個來源 */
        }
    }
    return indexCache;
}

/**
 * 取得比 lastDate 新的日線。沒有快取（lastDate 空）或差距太久時回傳 all.json 全部（full=true，呼叫端要清掉舊快取）
 * @returns {Promise<{rows:Array, full:boolean}>}
 */
export async function fetchNewDaily(id, lastDate) {
    const idx = await getMasterIndex();
    const entry = idx?.stocks?.[id];
    if (lastDate && entry) {
        if (entry.latest && entry.latest <= lastDate) return { rows: [], full: false };
        // files：{"1":"20261130.json","5":"20261126.json",...}，檔名是起始日，內容是起始日到最新的日線；
        // 挑「起始日 <= lastDate 的最新一個」就能完整銜接
        const files = Object.values(entry.files || {})
            .map((f) => String(f))
            .filter((f) => /^\d{8}\.json$/.test(f))
            .sort();
        const pick = files.filter((f) => f.slice(0, 8) <= lastDate).pop();
        if (pick) {
            try {
                const rows = await fetchData(`${id}/${pick}`);
                if (Array.isArray(rows)) return { rows: rows.filter((r) => String(r[0]) > lastDate), full: false };
            } catch (e) {
                /* 改抓 all.json */
            }
        }
    }
    const all = await fetchData(`${id}/all.json`);
    if (!Array.isArray(all) || !all.length) return { rows: [], full: false };
    if (lastDate) {
        const newer = all.filter((r) => String(r[0]) > lastDate);
        // 中間沒有斷層就當增量用；否則整份重算
        return { rows: newer, full: false };
    }
    return { rows: all, full: true };
}

/* ---------- 即時報價（iKDx-realtime 發佈，盤中每 10 分鐘更新）：["20261130",o,h,l,c,vol,"13:30:00"] ---------- */
export async function fetchRealtime(id) {
    try {
        const row = await getJson(`${REALTIME_BASE}${encodeURIComponent(id)}/realtime.json?t=${Date.now()}`, { noStore: true });
        const c = Number(row?.[4]);
        return Array.isArray(row) && row.length >= 5 && isFinite(c) && c > 0 ? row : null;
    } catch (e) {
        return null;
    }
}

/* ---------- 基本面（EPS / ROE / 股利 / 本益比 / 殖利率），12 小時內用快取 ---------- */
const FUND_FILES = ['eps', 'roe', 'dividend', 'per', 'dividend_yield'];
export async function fetchFundamentals(id, force = false) {
    const key = `fund:${id}`;
    const cached = await getFromDb('meta', key).catch(() => null);
    if (!force && cached && Date.now() - cached.at < 12 * 3600 * 1000) return cached.data;
    const data = {};
    await Promise.all(
        FUND_FILES.map(async (f) => {
            try {
                const v = await fetchData(`${id}/${f}.json`);
                if (Array.isArray(v)) data[f] = v;
            } catch (e) {
                /* 這支沒有這種資料 */
            }
        }),
    );
    await putToDb('meta', { key, at: Date.now(), data }).catch(() => {});
    return data;
}

/* ---------- 未來展望（只有部分熱門個股有 outlook.json），12 小時內用快取 ---------- */
export async function fetchOutlook(id) {
    const key = `outlook:${id}`;
    const cached = await getFromDb('meta', key).catch(() => null);
    if (cached && Date.now() - cached.at < 12 * 3600 * 1000) return cached.data;
    let data = null;
    try {
        const v = await fetchData(`${id}/outlook.json`);
        if (v && Array.isArray(v.years)) data = v;
    } catch (e) {
        /* 沒有展望資料 */
    }
    await putToDb('meta', { key, at: Date.now(), data }).catch(() => {});
    return data;
}

/* ---------- 美元匯率（美股持股換算台幣用），一天更新一次 ---------- */
export async function fetchUsdDaily() {
    const cached = await getFromDb('meta', 'usd').catch(() => null);
    if (cached && Date.now() - cached.at < 12 * 3600 * 1000) return cached.daily;
    try {
        const daily = await fetchData('USD/all.json');
        if (Array.isArray(daily)) {
            await putToDb('meta', { key: 'usd', at: Date.now(), daily }).catch(() => {});
            return daily;
        }
    } catch (e) {
        /* 沒有匯率就用 1 */
    }
    return cached?.daily || [];
}

/* ---------- 可加入的股票清單（只列出有資料的代碼，iKDx 的白名單即 index.json 的 stocks） ---------- */
export async function fetchAllStocks() {
    const cached = await getFromDb('meta', 'all-stocks').catch(() => null);
    if (cached && Date.now() - cached.at < 24 * 3600 * 1000 && cached.list?.length) return cached.list;
    const [tw, us, funds, idx] = await Promise.all([
        fetchData('stock_list.json').catch(() => []),
        fetchData('us_stock_list.json').catch(() => []),
        fetchData('fund_list.json').catch(() => []),
        getMasterIndex(),
    ]);
    const has = idx?.stocks ? (id) => !!idx.stocks[id] : () => true;
    const norm = (s, type) => ({ id: String(s.id), name: s.name || String(s.id), type: s.type || type, industryCategory: s.industryCategory || [] });
    const list = [
        ...(Array.isArray(tw) ? tw.map((s) => norm(s, 'twse')) : []),
        ...(Array.isArray(us) ? us.map((s) => norm(s, 'us_stock')) : []),
        ...(Array.isArray(funds) ? funds.map((s) => norm(s, 'fund')) : []),
    ].filter((s) => has(s.id));
    const seen = new Set();
    const uniq = list.filter((s) => !seen.has(s.id) && seen.add(s.id));
    if (uniq.length) await putToDb('meta', { key: 'all-stocks', at: Date.now(), list: uniq }).catch(() => {});
    return uniq.length ? uniq : cached?.list || [];
}

/* ---------- 開盤時段 ---------- */
function zoned(tz) {
    const p = Object.fromEntries(
        new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
            .formatToParts(new Date())
            .map((x) => [x.type, x.value]),
    );
    return { wd: p.weekday, m: (+p.hour % 24) * 60 + +p.minute };
}
const WEEKDAY = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
export function marketOpen(type) {
    if (isUS(type)) {
        const z = zoned('America/New_York');
        return WEEKDAY.has(z.wd) && z.m >= 570 && z.m <= 970;
    }
    if (type === 'fund') return false;
    const z = zoned('Asia/Taipei');
    return WEEKDAY.has(z.wd) && z.m >= 540 && z.m <= 815;
}

// 收盤結算時間（非即時）：台股 13:30，美股以台灣時間 04:00（夏令）/ 05:00（冬令）表示
export function isSettlementTime(type, time) {
    if (!time) return true;
    if (isUS(type)) return time === '04:00:00' || time === '05:00:00' || time >= '16:00:00';
    return time === '13:30:00';
}
