/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// ???鞈?靘?嚗KDx-realtime 蝯曹???銝衣雿? public/data嚗歇? CORS嚗?
// ?祈?砍 iKDx-realtime 銋?嚗風?脰?????ikdx.pages.dev嚗?隞乩?摨?閰血??皞?
// 隞?index.json 霈敺??皞?銋? index.json ?祇??餃停?芸??寧 iKDx-realtime嚗?
// ?祆?閬?典??皞?嚗 index.html ?身摰?window.PICKS_DATA_BASE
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
    // Pages 撠?摮?楝敺?賢? 200 + HTML嚗PA fallback嚗??嗆?銝???
    if (!ct.includes('json')) throw Object.assign(new Error(`not json ${url}`), { status: 404 });
    return r.json();
}

// 靘??靘?????data/ 摨???獢?蝚砌??????箸???
// index.json 撌脩Ⅱ隤?靘???404 撠曹誨銵冽?獢???摮嚗????銝??皞?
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

/* ---------- master index嚗??航蟡冽??芯?憓?瑼? ---------- */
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
            /* ??銝??皞?*/
        }
    }
    return indexCache;
}

/**
 * ??瘥?lastDate ?啁??亦????翰??lastDate 蝛綽??榆頝云銋?? all.json ?券嚗ull=true嚗?怎垢閬???敹怠?嚗?
 * @returns {Promise<{rows:Array, full:boolean}>}
 */
export async function fetchNewDaily(id, lastDate) {
    const idx = await getMasterIndex();
    const entry = idx?.stocks?.[id];
    if (lastDate && entry) {
        if (entry.latest && entry.latest <= lastDate) return { rows: [], full: false };
        // files嚗"1":"20261130.json","5":"20261126.json",...}嚗??韏瑕??伐??批捆?航絲憪?唳??啁??亦?嚗?
        // ?絲憪 <= lastDate ???唬??停?賢??湧???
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
                /* ?寞? all.json */
            }
        }
    }
    const all = await fetchData(`${id}/all.json`);
    if (!Array.isArray(all) || !all.length) return { rows: [], full: false };
    if (lastDate) {
        const newer = all.filter((r) => String(r[0]) > lastDate);
        // 銝剝?瘝??瑕惜撠梁憓??剁??血??港遢??
        return { rows: newer, full: false };
    }
    return { rows: all, full: true };
}

/* ---------- ?單??勗嚗KDx-realtime ?潔?嚗銝剜? 10 ???湔嚗?["20261130",o,h,l,c,vol,"13:30:00"] ---------- */
export async function fetchRealtime(id) {
    try {
        const row = await getJson(`${REALTIME_BASE}${encodeURIComponent(id)}/realtime.json?t=${Date.now()}`, { noStore: true });
        const c = Number(row?.[4]);
        return Array.isArray(row) && row.length >= 5 && isFinite(c) && c > 0 ? row : null;
    } catch (e) {
        return null;
    }
}

/* ---------- ?箸?ｇ?EPS / ROE / ?∪ / ?祉?瘥?/ 畾??嚗?2 撠??抒敹怠? ---------- */
const FUND_FILES = ['eps', 'roe', 'dividend', 'per', 'dividend_yield', 'revenue', 'gross_margin', 'net_margin', 'fcf', 'pbr'];
export async function fetchFundamentals(id, force = false) {
    const key = `fund2:${id}`;
    const cached = await getFromDb('meta', key).catch(() => null);
    if (!force && cached && Date.now() - cached.at < 12 * 3600 * 1000) return cached.data;
    const data = {};
    await Promise.all(
        FUND_FILES.map(async (f) => {
            try {
                const v = await fetchData(`${id}/${f}.json`);
                if (Array.isArray(v)) data[f] = v;
            } catch (e) {
                /* ?瘝??車鞈? */
            }
        }),
    );
    await putToDb('meta', { key, at: Date.now(), data }).catch(() => {});
    return data;
}

/* ---------- ?芯?撅?嚗??????outlook.json嚗?12 撠??抒敹怠? ---------- */
export async function fetchOutlook(id) {
    const key = `outlook:${id}`;
    const cached = await getFromDb('meta', key).catch(() => null);
    if (cached && Date.now() - cached.at < 12 * 3600 * 1000) return cached.data;
    let data = null;
    try {
        const v = await fetchData(`${id}/outlook.json`);
        if (v && Array.isArray(v.years)) data = v;
    } catch (e) {
        /* 瘝?撅?鞈? */
    }
    await putToDb('meta', { key, at: Date.now(), data }).catch(() => {});
    return data;
}

/* ---------- 蝢??舐?嚗??⊥??⊥?蝞撟?嚗?銝憭拇?唬?甈?---------- */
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
        /* 瘝??舐?撠梁 1 */
    }
    return cached?.daily || [];
}

/* ---------- ?臬??亦??∠巨皜嚗?????隞?Ⅳ嚗KDx ????index.json ??stocks嚗?---------- */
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

/* ---------- ??挾 ---------- */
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
    if (type === 'crypto') return true; // 24 小時交易，不看台股 / 美股時段，隨時都可以抓
    const z = zoned('Asia/Taipei');
    return WEEKDAY.has(z.wd) && z.m >= 540 && z.m <= 815;
}

// ?嗥蝯???嚗??單?嚗??啗 13:30嚗??∩誑?啁?? 04:00嚗?隞歹?/ 05:00嚗隞歹?銵函內
export function isSettlementTime(type, time) {
    if (!time) return true;
    if (type === 'crypto') return false; // 24 小時交易，有時間就代表是盤中價（時間 = 抓取當下）
    if (isUS(type)) return time === '04:00:00' || time === '05:00:00' || time >= '16:00:00';
    return time === '13:30:00';
}

/* ---------- 時區：資料維持市場時間，畫面一律轉成使用者本地時間 ----------
 * 資料來源（iKDx-realtime）的日期與時間約定：
 *   - 台股 / 基金 / 其他：日期與時間都是台北時間（Asia/Taipei），收盤 13:30
 *   - 美股日線：日期 = 美東交易日 + 1 天（沿用 iKDx 格式，等於台灣收盤日）
 *   - 美股即時價：日期與時間都是美東當地（America/New_York），收盤 16:00
 * 這裡把「資料日期 + 市場時間」換成絕對時間（UTC epoch ms），再轉成本地日期與時間，
 * 之後要支援其他國家只要在 marketOf 加市場即可。
 */
const marketOf = (type) =>
    isUS(type)
        ? { tz: 'America/New_York', close: '16:00:00', dateShift: -1 }
        : type === 'crypto' // 日 K 日期 D = 台北 D 08:00 ~ D+1 08:00，收盤 = D+1 08:00
          ? { tz: 'Asia/Taipei', close: '08:00:00', dateShift: 1 }
          : { tz: 'Asia/Taipei', close: '13:30:00', dateShift: 0 };
function tzOffset(ts, tz) {
    const p = Object.fromEntries(
        new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
            .formatToParts(new Date(ts))
            .map((x) => [x.type, x.value]),
    );
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ts / 1000) * 1000;
}
function zonedTs(y, m, d, hh, mm, ss, tz) {
    const guess = Date.UTC(y, m - 1, d, hh, mm, ss);
    return guess - tzOffset(guess - tzOffset(guess, tz), tz);
}
const p2 = (n) => String(n).padStart(2, '0');
/** 即時價的日期換成日線的日期約定（美股：美東日期 + 1 天；其他不變），讓兩者能直接比較 */
export function rtDataDate(type, date) {
    const d = String(date || '');
    const sh = type === 'crypto' ? 0 : -marketOf(type).dateShift; // 加密貨幣的即時價日期本來就是日 K 日期
    if (!sh || !/^\d{8}$/.test(d)) return d;
    const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + sh));
    return `${t.getUTCFullYear()}${p2(t.getUTCMonth() + 1)}${p2(t.getUTCDate())}`;
}
/** 資料日期（日線約定）+ 市場時間（沒給就當收盤）→ 絕對時間 epoch ms；格式不對回傳 null */
export function priceTs(type, dataDate, marketTime) {
    const d = String(dataDate || '').replace(/\D/g, '');
    if (d.length < 8) return null;
    const mk = marketOf(type);
    const [hh, mm, ss] = String(marketTime || mk.close).split(':').map((x) => parseInt(x, 10) || 0);
    return zonedTs(+d.slice(0, 4), +d.slice(4, 6), +d.slice(6, 8) + mk.dateShift, hh, mm, ss || 0, mk.tz);
}
/** 絕對時間 → 本地日期 'YYYYMMDD' 與時間 'HH:MM:SS' */
export function localStamp(ts) {
    const d = new Date(ts);
    return { date: `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`, time: `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}` };
}

/* ---------- 加密貨幣（比特幣）：iKDx-realtime 沒有這類資料，直接向 Binance 取日 K ----------
 * api.binance.com 在公司網路會被擋，改用 Binance 官方公開行情站 data-api.binance.vision
 * （同樣的 /api/v3/klines 格式、CORS 全開、只提供行情）。
 * 日 K 以 UTC 00:00 切日（= 台北 08:00），日期取開盤那天的 UTC 日期，和舊 iKDx 存的日線一致。
 * 最後一根還沒收完 → 當作即時價疊上去（不寫進日線），時間用「抓取當下」，不再固定 23:59:59。
 * 失敗直接拋錯，由 store 記到 s._err。
 */
const CRYPTO_KLINES = 'https://data-api.binance.vision/api/v3/klines';
const CRYPTO_PAGE = 1000; // Binance 單次上限
const CRYPTO_INIT_DAYS = 3650; // 沒有歷史資料時往前抓 10 年（同舊 iKDx）
const DAY_MS = 86400000;
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
const klineRow = (k) => [utcDay(k[0]), +k[1], +k[2], +k[3], +k[4], +k[5]];

/**
 * @param {string} symbol 交易對，如 BTCUSDT
 * @param {string} lastDate 本機日線最後一根的日期 YYYYMMDD（沒有就抓完整歷史）
 * @returns {Promise<{rows:Array, full:boolean, live:Array|null, ts:number}>}
 *   rows = 已收完的新日 K；live = 還在走的那根，格式同 realtime.json（最後一欄是抓取當下的本地時間）；ts = 抓取當下的 epoch ms
 */
export async function fetchCrypto(symbol, lastDate) {
    const now = Date.now();
    let cursor = lastDate
        ? Date.UTC(+lastDate.slice(0, 4), +lastDate.slice(4, 6) - 1, +lastDate.slice(6, 8)) + DAY_MS
        : now - CRYPTO_INIT_DAYS * DAY_MS;
    const klines = [];
    for (;;) {
        const batch = await getJson(
            `${CRYPTO_KLINES}?symbol=${encodeURIComponent(symbol)}&interval=1d&startTime=${cursor}&limit=${CRYPTO_PAGE}`,
            { noStore: true },
        );
        if (!Array.isArray(batch)) throw new Error(`${window.I18n ? I18n.t('Binance klines 回傳格式不對') : 'Binance klines 回傳格式不對'}: ${symbol} ${JSON.stringify(batch).slice(0, 100)}`);
        klines.push(...batch);
        if (batch.length < CRYPTO_PAGE) break;
        cursor = batch.at(-1)[0] + 1;
    }
    const cur = klines.find((k) => k[6] >= now); // closeTime 還沒到 = 還在走的那根
    return {
        rows: klines.filter((k) => k[6] < now).map(klineRow),
        full: !lastDate,
        live: cur ? [...klineRow(cur), localStamp(now).time] : null,
        ts: now,
    };
}
