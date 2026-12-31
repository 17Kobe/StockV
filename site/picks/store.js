/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 自選股的狀態與計算流程（對應 iKDx 的 user-stock-list-store）：
// 清單存在 IndexedDB 的 stock-info；股價歷史與週線指標由 calc-weekly-policy-worker 讀寫 stock-data；
// 交易損益、基本面指標分別交給 calc-trade-worker、calc-stats-worker 計算
import { workerPoolManager } from './workers/worker-pool.js';
import { calcPeriodReturns } from './period-returns.js';
import { getAllFromDb, getFromDb, putToDb, deleteFromDb, clearDb, replaceAllInDb, DB_NAME } from './libs/idb-lib.js';
import * as T from './sync-track.js';
import { t as tr } from './util.js';
import {
    fetchNewDaily,
    fetchRealtime,
    fetchCrypto,
    fetchFundamentals,
    fetchUsdDaily,
    lastClose,
    isUS,
    isSettlementTime,
    marketOpen,
    rtDataDate,
    priceTs,
    localStamp,
} from './data.js';

const hc = navigator.hardwareConcurrency || 4;
// Worker 的 name 帶目前身份的資料庫名稱（Worker 裡沒有 localStorage，idb-lib.js 從 self.name 讀）
const mk = (file) => () => new Worker(new URL(`./workers/${file}`, import.meta.url), { type: 'module', name: DB_NAME });
const policyPool = workerPoolManager.getPool('policy', mk('calc-weekly-policy-worker.js'), Math.max(2, Math.min(4, hc - 1)));
const tradePool = workerPoolManager.getPool('trade', mk('calc-trade-worker.js'), 2);
const statsPool = workerPoolManager.getPool('stats', mk('calc-stats-worker.js'), 2);

// 新增股票時的預設策略（同 iKDx addStockToList）
export const DEFAULT_POLICY = () => ({
    buy: [
        { method: 'kd_gold', limit: 60 },
        { method: 'kd_w', limit: 2 },
        { method: 'previous_buy_down', limit: 5 },
        { method: 'kd_k_value', limit: 25 },
    ],
    sell: [
        { method: 'rsi_m', limit: 2 },
        { method: 'kd_dead', limit: 80 },
        { method: 'rsi_over_bought', limit: 90 },
        { method: 'earn', limit: 0 },
        { method: 'previous_sell_up', limit: 5 },
        { method: 'rsi_value', limit: 90 },
    ],
    sell1_ratio: 0,
    sell2_ratio: 0.2,
    operationType: 'long',
});

const CHART_WEEKS = 60; // stock-info 只留圖表會用到的週數，開頁時不用等 worker 就能先畫
const stocks = new Map();
const listeners = new Set();
let usdDaily = null;

export const on = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = (id) => listeners.forEach((fn) => fn(id));

const plain = (s) => JSON.parse(JSON.stringify(s, (k, v) => (k.startsWith('_') ? undefined : v)));
// 跨裝置同步只送使用者自己填的資料（清單、排序、備註、策略設定、交易記錄）；股價、指標、策略歷史都是算出來的，不同步（同 iKDx）
const projectStock = (s) => ({
    name: s.name,
    type: s.type,
    currency: s.currency,
    industryCategory: s.industryCategory,
    addedAt: s.addedAt,
    order: s.order,
    hidden: s.hidden,
    note: s.note,
    policy: s.policy?.settings,
    holding: s.trade?.holding,
    priceDiffHistory: s.trade?.priceDiffHistory,
    dividendHistory: s.trade?.dividendHistory,
});
const save = (s) => {
    T.detectOne('stock', s, projectStock); // 同步用的欄位有變就蓋 syncAt（更新股價這類存檔不會變）
    return putToDb('stock-info', plain(s)).catch((e) => console.warn('[picks] 儲存失敗', s.id, e));
};

export const get = (id) => stocks.get(id);
export const list = () => [...stocks.values()].filter((s) => !s.hidden).sort((a, b) => (a.order || 0) - (b.order || 0));
export const has = (id) => stocks.has(id) && !stocks.get(id).hidden;
/** 含已隱藏（封存）的股票：價差歷史要連已移出清單的賣出記錄一起算（同 iKDx） */
export const all = () => [...stocks.values()];

// 同一個頁面只載入一次：跨裝置同步（sync.js）與個股圖層都會呼叫
let initP = null;
export function init() {
    if (!initP) {
        initP = initNow().catch((e) => {
            initP = null; // 讓下次可以重試
            throw e;
        });
    }
    return initP;
}
async function initNow() {
    await T.load();
    const rows = await getAllFromDb('stock-info');
    rows.forEach((s) => stocks.set(s.id, s));
    T.prime('stock', rows, projectStock);
    if (!rows.length) {
        const seeded = await getFromDb('meta', 'seeded').catch(() => null);
        if (!seeded) await seedDefaults();
    }
    emit();
}

// 第一次使用：載入 iKDx 的範例清單（default_stock_list_simple.json）
async function seedDefaults() {
    try {
        const r = await fetch(new URL('./default_stock_list.json', import.meta.url));
        const obj = await r.json();
        for (const s of Object.values(obj)) {
            // syncAt 0 = 預設資料，沒被改過就不同步（新裝置自動建立的範例股票不會推上雲端，也會被雲端的清單取代）
            const item = { ...s, policy: { settings: s.policy?.settings || DEFAULT_POLICY() }, addedAt: new Date().toISOString(), syncAt: 0 };
            stocks.set(item.id, item);
            T.markApplied('stock', item, projectStock);
            await save(item);
        }
    } catch (e) {
        console.warn('[picks] 載入預設清單失敗', e);
    }
    await putToDb('meta', { key: 'seeded', at: Date.now() }).catch(() => {});
}

export async function add(stock) {
    const ex = stocks.get(stock.id);
    if (ex && !ex.hidden) return { ok: false, msg: '已在自選清單中' };
    // 免費版 / 訪客最多 Auth.FREE_STOCK_LIMIT 檔（只算清單上看得到的，隱藏的系統股票 USD / TAIEX… 不算），Pro 不限
    const limit = window.Auth ? Auth.stockLimit() : Infinity;
    if (list().length >= limit) return { ok: false, limitReached: true, msg: '免費版最多 {n} 檔自選股，升級 Pro 可無限新增', n: limit };
    const order = Math.max(0, ...[...stocks.values()].map((s) => s.order || 0)) + 1000;
    const item = ex
        ? { ...ex, hidden: false, order }
        : {
              id: stock.id,
              name: stock.name,
              type: stock.type,
              currency: isUS(stock.type) ? 'USD' : 'TWD',
              industryCategory: stock.industryCategory || [],
              addedAt: new Date().toISOString(),
              order,
              policy: { settings: DEFAULT_POLICY() },
          };
    stocks.set(item.id, item);
    await save(item);
    emit();
    refresh([item.id]);
    return { ok: true, msg: '已加入自選清單' };
}

export async function remove(id) {
    stocks.delete(id);
    T.forget('stock', id);
    await deleteFromDb('stock-info', id).catch(() => {});
    await deleteFromDb('stock-data', id).catch(() => {});
    emit();
}

// dir：'top' | 'bottom' | -1（上移）| 1（下移）
export async function move(id, dir) {
    const arr = list();
    const i = arr.findIndex((s) => s.id === id);
    if (i < 0) return;
    const [s] = arr.splice(i, 1);
    const j = dir === 'top' ? 0 : dir === 'bottom' ? arr.length : Math.max(0, Math.min(arr.length, i + dir));
    arr.splice(j, 0, s);
    arr.forEach((x, k) => (x.order = (k + 1) * 1000));
    await Promise.all(arr.map(save));
    emit();
}

// 拖曳排序：ids 是畫面上整份卡片的新順序。不 emit——畫面已經是新順序，重畫只會讓橫向捲動位置跑掉
export async function reorder(ids) {
    const missing = ids.filter((id) => !stocks.has(id));
    if (missing.length) throw new Error(`[picks] reorder 含不存在的股票 id：${missing.join(', ')}`);
    const changed = [];
    ids.forEach((id, k) => {
        const s = stocks.get(id);
        if (s.order !== (k + 1) * 1000) {
            s.order = (k + 1) * 1000;
            changed.push(s);
        }
    });
    await Promise.all(changed.map(save));
}

export async function setNote(id, note) {
    const s = stocks.get(id);
    if (!s) return;
    s.note = note;
    await save(s);
    emit(id);
}

export async function setPolicy(id, settings) {
    const s = stocks.get(id);
    if (!s) return;
    s.policy = { ...(s.policy || {}), settings };
    await save(s);
    emit(id);
    await refreshOne(id, { force: true });
}

// 已實現損益統計（賣出歷史的股數、成本、收入、損益、報酬率）
function diffStats(priceDiffHistory) {
    const sum = (f) => priceDiffHistory.reduce((a, t) => a + f(t), 0);
    const st = {
        totalShares: sum((t) => +t.shares || 0),
        totalCost: sum((t) => t.cost || 0),
        totalRevenue: sum((t) => (+t.price || 0) * (+t.shares || 0)),
    };
    st.profit = st.totalRevenue - st.totalCost;
    st.returnRate = st.totalCost > 0 ? (st.profit / st.totalCost) * 100 : 0;
    return st;
}

/**
 * 用一份清單整個取代目前的自選股（iKDx loadDefaultStockListWithTrade）：清掉 stock-info、寫入新清單，
 * 含賣出記錄卻缺統計欄位的補算，最後在背景更新價格與指標。回傳載入的股票數與含交易記錄的股票數
 * @param {object[]} entries default_stock_list_*.json 的各支股票
 */
export async function replaceAll(entries) {
    if (!Array.isArray(entries) || !entries.length) throw new Error(`replaceAll: 清單必須是非空陣列（收到 ${JSON.stringify(entries)?.slice(0, 40)}）`);
    const bad = entries.find((e) => !e?.id);
    if (bad) throw new Error(`replaceAll: 有股票缺少 id：${JSON.stringify(bad).slice(0, 80)}`);
    const now = new Date().toISOString();
    let withTrade = 0;
    const next = new Map();
    for (const e of entries) {
        const s = { ...e, policy: { settings: e.policy?.settings || DEFAULT_POLICY() }, addedAt: now };
        if (stocks.get(s.id)?.syncAt !== undefined) s.syncAt = stocks.get(s.id).syncAt; // 內容沒變的股票保留原本的同步時間
        T.detectOne('stock', s, projectStock);
        const hist = s.trade?.priceDiffHistory;
        if (Array.isArray(hist) && hist.length && !s.trade.priceDiffHistoryStats) s.trade = { ...s.trade, priceDiffHistoryStats: diffStats(hist) };
        if (s.trade && Object.keys(s.trade).length) withTrade++;
        next.set(s.id, s);
    }
    for (const id of stocks.keys()) if (!next.has(id)) T.forget('stock', id);
    await replaceAllInDb('stock-info', [...next.values()].map(plain)); // 寫入成功才換記憶體裡的清單
    stocks.clear();
    next.forEach((s, id) => stocks.set(id, s));
    emit();
    refresh([...stocks.keys()]); // 背景更新價格與指標，不阻塞回傳（refreshOne 內部已處理並記錄錯誤）
    return { count: stocks.size, withTrade };
}

/**
 * 強制重建所有股票的技術指標（iKDx forceRebuildAllStockData）：清空 stock-data 快取，
 * 再從完整歷史資料重新計算週線 KD / RSI / 策略。回傳股票數與更新失敗的股票
 */
export async function rebuildAll() {
    const ids = list().map((s) => s.id);
    await clearDb('stock-data');
    await refresh(ids, { force: true });
    const failed = ids.filter((id) => stocks.get(id)?._err).map((id) => ({ id, err: stocks.get(id)._err }));
    return { count: ids.length, failed };
}

// 交易記錄：holding（買進）、priceDiffHistory（賣出，含成本與來源批次）
export async function setTrade(id, holding, priceDiffHistory) {
    const s = stocks.get(id);
    if (!s) return;
    s.trade = { ...(s.trade || {}), holding, priceDiffHistory, priceDiffHistoryStats: diffStats(priceDiffHistory) };
    await calcHolding(s);
    await save(s);
    emit(id);
}

// 已發放股利（iKDx Dividend.vue settleHistoryDividends 結算後寫入 trade.dividendHistory）
export async function setDividendHistory(id, list) {
    const s = stocks.get(id);
    if (!s) return;
    s.trade = { ...(s.trade || {}), dividendHistory: list };
    await save(s);
    emit(id);
}

async function calcHolding(s) {
    if (!s.trade?.holding?.length) {
        if (s.trade) s.trade.holdingStats = null;
        return;
    }
    const usd = s.currency === 'USD';
    if (usd && !usdDaily) usdDaily = await fetchUsdDaily();
    try {
        const r = await tradePool.executeTask('calcHoldingMetrics', {
            holding: plain(s.trade.holding),
            lastPrice: s.lastPrice || 0,
            lastPriceChange: s.lastPriceChange || 0,
            lastPriceDate: s.lastPriceDate || '',
            lastPriceTime: s.lastPriceTime || '',
            currency: s.currency || 'TWD',
            usdDailyData: usd ? usdDaily || [] : [],
            usdWeeklyData: [],
        });
        if (r?.success) s.trade.holdingStats = r.result;
    } catch (e) {
        console.warn('[picks] 持股計算失敗', s.id, e);
    }
}

// weekly 要用完整的 312 週（同 iKDx），只用 stock-info 的 60 週會讓「近 5 年」統計失真
async function calcMetric(s, daily, weekly) {
    if (['crypto', 'currency', 'index'].includes(s.type)) return;
    try {
        const fund = await fetchFundamentals(s.id);
        const r = await statsPool.executeTask('calcSingleMeticData', {
            stock: {
                id: s.id,
                type: s.type,
                lastPrice: s.lastPrice,
                data: { eps: fund.eps, roe: fund.roe, dividend: fund.dividend, daily: daily || [], weekly: weekly?.length ? weekly : s.data?.weekly || [] },
            },
        });
        if (r?.success) s.metric = r.data;
    } catch (e) {
        console.warn('[picks] 指標計算失敗', s.id, e);
    }
}

// 區間漲跌幅（1 個月 / 3 個月 / 今年以來 / 1 年）：要看一年以上的日線，但 result.daily 只有近 252 筆，
// 所以接在 IndexedDB 的完整日線後面；第一次抓（refreshOne 開頭還沒有 rec）才重讀 IndexedDB
async function updatePeriodReturns(s, rec, result) {
    const hist = rec ?? (await getStockData(s.id));
    const recent = result?.daily?.length ? result.daily : s.data?.dailyTail;
    s.periodReturns = calcPeriodReturns(tailMerge(hist?.daily, recent), s.lastPrice);
}

// iKDx-realtime 的即時報價沒有的欄位是 "-"（例如 ["20261201","-","-","-",2330,"-","11:03:00"]）：
// 同一天就用當天日線補開高低與成交量，新的一天就用收盤價當開高低，否則週線會被字串弄壞
function cleanRealtime(rt, sameDay, date = String(rt[0])) {
    const n = (v) => {
        const x = Number(String(v ?? '').replace(/,/g, ''));
        return isFinite(x) && String(v).trim() !== '' && v !== '-' ? x : null;
    };
    const c = n(rt[4]);
    const o = n(rt[1]) ?? (sameDay ? n(sameDay[1]) : null) ?? c;
    const h = Math.max(n(rt[2]) ?? (sameDay ? n(sameDay[2]) : null) ?? c, c);
    const l = Math.min(n(rt[3]) ?? (sameDay ? n(sameDay[3]) : null) ?? c, c);
    const v = n(rt[5]) ?? (sameDay ? n(sameDay[5]) : null) ?? 0;
    return [date, o, h, l, c, v];
}

function applyPolicyResult(s, r, rtTime, rtTs = null) {
    const daily = r.daily || [];
    const last = daily.at(-1),
        prev = daily.at(-2);
    if (last) {
        const c = lastClose(last),
            p = lastClose(prev);
        s.lastPrice = c;
        s.lastPriceChange = p != null ? Math.round((c - p) * 10000) / 10000 : 0;
        s.lastPriceChangePercent = p ? Math.round(((c - p) / p) * 10000) / 100 : 0;
        // 資料保留市場時間，畫面與「今日價差」一律用本地日期時間（美股週五收盤 = 台灣週六 05:00）
        // 加密貨幣的即時價沒有「市場時間」，時間就是抓取當下（rtTs）
        const ts = rtTs ?? priceTs(s.type, last[0], rtTime);
        const lp = ts == null ? { date: String(last[0]), time: rtTime || '' } : localStamp(ts);
        s.lastPriceTs = ts;
        s.lastPriceDate = lp.date;
        s.lastPriceTime = lp.time;
        s.lastPriceFinal = !rtTime || isSettlementTime(s.type, rtTime); // true = 已收盤的價格，畫面顯示日期；false = 盤中，顯示時間
    }
    const w = (a) => (Array.isArray(a) ? a.slice(-CHART_WEEKS) : []);
    s.data = {
        weekly: w(r.weekly),
        weeklyKdj: w(r.weeklyKdj),
        weeklyRsi: w(r.weeklyRsi),
        weeklyBollinger: w(r.weeklyBollinger),
        weeklyMA60: w(r.weeklyMA60),
        dailyTail: Array.isArray(r.daily) ? r.daily.slice(-5) : [], // 含盤中即時價的最近幾天日線
        maxWeeklyRsi: r.maxWeeklyRsi ?? null,
    };
    if (r.policy) s.policy = { ...(s.policy || {}), rawHistory: r.policy.rawHistory, history: r.policy.history, stats: r.policy.stats };
    s.signalBadge = r.signalBadge || null;
    s.signalBadgeReason = r.signalBadgeReason || [];
}

/**
 * 更新一支股票：抓新日線 → worker 算週線 KD/RSI/策略 → 疊上即時價 → 持股損益 → 基本面指標
 * force：策略設定改了，沒有新資料也要重算
 */
// 同一檔同時只能跑一次：兩個 refreshOne 同時讀到同樣的 lastDate、各自抓到同一天的新日線，
// worker 會把同一天附加兩次進 IndexedDB（最後兩筆同日 → 漲跌幅 0%）。所以同一檔排隊依序執行
const refreshQueue = new Map();
export function refreshOne(id, opts = {}) {
    const prev = refreshQueue.get(id) ?? Promise.resolve();
    const p = prev.then(() => refreshOneNow(id, opts));
    refreshQueue.set(id, p);
    p.finally(() => {
        if (refreshQueue.get(id) === p) refreshQueue.delete(id);
    });
    return p;
}

async function refreshOneNow(id, { force = false } = {}) {
    const s = stocks.get(id);
    if (!s) return;
    s._busy = true;
    s._err = null;
    emit(id);
    try {
        let rec = await getFromDb('stock-data', id).catch(() => null);
        // 修復已經被寫壞的快取：日線有重複日期（舊版競態造成）→ 整份丟掉重抓，週線與 KD 狀態一併重算
        if (rec?.daily?.length && new Set(rec.daily.map((r) => String(r[0]).slice(0, 8))).size !== rec.daily.length) {
            console.warn('[picks] 日線有重複日期，清除快取重抓', id);
            await deleteFromDb('stock-data', id);
            rec = null;
        }
        const lastDate = rec?.daily?.length ? String(rec.daily.at(-1)[0]) : '';
        // 加密貨幣直接向 Binance 取日 K（一次同時拿到已收的日線與還在走的那根）；其他走 iKDx-realtime
        const crypto = s.type === 'crypto' ? await fetchCrypto(id, lastDate) : null;
        const { rows, full } = crypto || (await fetchNewDaily(id, lastDate));
        if (full && rec) {
            await deleteFromDb('stock-data', id);
            rec = null;
        }
        const settings = s.policy?.settings || null;
        let result = null;
        if (rows.length || force || !rec?.weekly?.length || !s.data?.weeklyKdj?.length) {
            if (!rows.length && !rec?.daily?.length) throw new Error(tr('沒有股價資料'));
            result = await policyPool.executeTask(
                'calcSinglePolicy',
                { stockId: id, newDailyData: rows, policySettings: settings, type: 'priceChange', star: 0 },
                120000,
            );
            if (!result?.success) throw new Error(result?.error || tr('計算失敗'));
        }
        // 即時價：比最後一根日線新（或同一天但還在盤中）才疊上去，不寫入 stock-data
        const dailyNow = result?.daily || rec?.daily || [];
        const lastD = String(dailyNow.at(-1)?.[0] || '');
        const rt = crypto ? crypto.live : await fetchRealtime(id);
        let rtTime = '';
        let rtTs = null;
        if (rt && lastD) {
            const d = rtDataDate(s.type, rt[0]); // 美股即時價是美東日期，換成日線的日期約定才能和 lastD 比較
            const t = rt[6] || '';
            if (d > lastD || (d === lastD && !isSettlementTime(s.type, t))) {
                const r2 = await policyPool.executeTask('calcSinglePolicy', {
                    stockId: id,
                    newDailyData: [cleanRealtime(rt, d === lastD ? dailyNow.at(-1) : null, d)],
                    policySettings: settings,
                    isRealtime: true,
                    skipSave: true,
                });
                if (r2?.success) {
                    result = r2;
                    rtTime = t;
                    rtTs = crypto ? crypto.ts : null;
                }
            }
        }
        // 畫面還停在盤中價（lastPriceFinal === false），但市場已收盤、沒有新日線、也沒有要疊的即時價：
        // 用已存的日線重算一次，否則昨晚盤中的價格、漲跌與 KD 會一直留在畫面上
        if (!result && s.lastPriceFinal === false && !marketOpen(s.type)) {
            result = await policyPool.executeTask(
                'calcSinglePolicy',
                { stockId: id, newDailyData: [], policySettings: settings, type: 'priceChange', star: 0 },
                120000,
            );
            if (!result?.success) throw new Error(result?.error || tr('收盤後重算失敗'));
        }
        if (result) applyPolicyResult(s, result, rtTime, rtTs);
        await updatePeriodReturns(s, rec, result);
        await calcHolding(s);
        await calcMetric(s, result?.daily || rec?.daily?.slice(-252), result?.weekly || rec?.weekly?.slice(-312));
        s._at = Date.now();
        await save(s);
    } catch (e) {
        console.warn('[picks] 更新失敗', id, e);
        s._err = e.message || String(e);
    } finally {
        s._busy = false;
        emit(id);
    }
}

// 同時最多更新 3 支，避免一次塞爆網路與 worker
let running = null;
export function refresh(ids, opts) {
    const queue = (ids || list().map((s) => s.id)).slice();
    const run = async () => {
        const next = async () => {
            const id = queue.shift();
            if (!id) return;
            await refreshOne(id, opts);
            await next();
        };
        await Promise.all([next(), next(), next()]);
    };
    if (!ids) {
        if (running) return running;
        running = run().finally(() => (running = null));
        return running;
    }
    return run();
}

// 盤中只更新開盤中市場的股票（即時價）
export function refreshOpen() {
    const ids = list()
        .filter((s) => marketOpen(s.type) || s.lastPriceFinal === false) // 已收盤但畫面還是盤中價的，補抓最終收盤價
        .map((s) => s.id);
    return ids.length ? refresh(ids) : Promise.resolve();
}

export function anyMarketOpen() {
    return list().some((s) => marketOpen(s.type));
}

// 給詳情對話框用：完整的 stock-data（日線、週線、指標）
export const getStockData = (id) => getFromDb('stock-data', id).catch(() => null);
export { fetchFundamentals };

/**
 * 跨裝置同步的轉接器（sync-track.js 的 applyRemote / collect 用）：
 * 遠端資料只覆蓋使用者填的欄位，本機的價格、指標快取保留；新股票套完後在背景抓價格，策略設定變了就重算訊號
 */
export const syncAdapter = {
    kind: 'stock',
    project: projectStock,
    items: () => [...stocks.values()],
    get: (id) => stocks.get(id),
    upsert(id, d, syncAt) {
        const cur = stocks.get(id);
        const s = {
            ...(cur || {}),
            id,
            name: d.name,
            type: d.type,
            currency: d.currency,
            industryCategory: d.industryCategory,
            addedAt: d.addedAt,
            order: d.order,
            hidden: d.hidden,
            note: d.note,
            syncAt,
        };
        s.policy = { ...(cur?.policy || {}), settings: d.policy || cur?.policy?.settings || DEFAULT_POLICY() };
        const trade = Object.fromEntries(Object.entries({ holding: d.holding, priceDiffHistory: d.priceDiffHistory, dividendHistory: d.dividendHistory }).filter(([, v]) => v !== undefined));
        if (Object.keys(trade).length) {
            s.trade = { ...(cur?.trade || {}), ...trade };
            if (trade.priceDiffHistory === undefined) delete s.trade.priceDiffHistory;
            if (trade.holding === undefined) delete s.trade.holding;
            if (trade.dividendHistory === undefined) delete s.trade.dividendHistory;
            if (s.trade.priceDiffHistory) s.trade.priceDiffHistoryStats = diffStats(s.trade.priceDiffHistory);
            else delete s.trade.priceDiffHistoryStats;
        } else delete s.trade;
        s._syncNew = !cur;
        s._syncPolicy = !!cur && JSON.stringify(cur.policy?.settings) !== JSON.stringify(s.policy.settings);
        stocks.set(id, s);
        return s;
    },
    async persist(s) {
        const isNew = s._syncNew;
        const policyChanged = s._syncPolicy;
        delete s._syncNew;
        delete s._syncPolicy;
        await calcHolding(s);
        await save(s);
        if (isNew) refresh([s.id]);
        else if (policyChanged) refreshOne(s.id, { force: true });
    },
    async remove(id) {
        stocks.delete(id);
        await deleteFromDb('stock-info', id);
        await deleteFromDb('stock-data', id);
    },
    commit: () => emit(),
};

/** 直接叫 Worker（移植 iKDx 對話框用）：pool = 'policy' | 'trade' | 'stats' */
export function runTask(pool, method, params, timeout) {
    const p = { policy: policyPool, trade: tradePool, stats: statsPool }[pool];
    if (!p) throw new Error(`沒有 ${pool} worker pool`);
    return p.executeTask(method, params, timeout);
}
/** Worker pool 的同時執行數（最佳策略搜尋分批用） */
export const poolSize = (pool) => ({ policy: policyPool, trade: tradePool, stats: statsPool })[pool]?.maxWorkers || 1;

export { fetchUsdDaily };

const tailMerge = (full, recent) => {
    if (!recent?.length) return full || [];
    const cut = String(recent[0][0]);
    return [...(full || []).filter((r) => String(r[0]) < cut), ...recent];
};
/**
 * 組出跟 iKDx store 的 stock 物件同樣形狀的資料（移植的對話框直接讀 stock.data.xxx）：
 * data.daily（近一年日線）、weekly / weeklyKdj / weeklyRsi / weeklyBollinger / weeklyMA60（近 6 年）、
 * eps / roe / dividend / per / dividend_yield / revenue / gross_margin / net_margin / fcf / pbr（public/data/<id>/*.json 原樣）
 */
export async function getIkdxStock(id) {
    const s = stocks.get(id);
    if (!s) return null;
    const [rec, fund] = await Promise.all([getStockData(id), fetchFundamentals(id).catch(() => ({}))]);
    const d = s.data || {};
    const w = (k) => tailMerge(rec?.[k], d[k]).slice(-312);
    return {
        ...JSON.parse(JSON.stringify(s, (k, v) => (k.startsWith('_') ? undefined : v))),
        data: {
            daily: tailMerge(rec?.daily, d.dailyTail).slice(-252),
            weekly: w('weekly'),
            weeklyKdj: w('weeklyKdj'),
            weeklyRsi: w('weeklyRsi'),
            weeklyBollinger: w('weeklyBollinger'),
            weeklyMA60: w('weeklyMA60'),
            maxWeeklyRsi: d.maxWeeklyRsi ?? null,
            ...fund,
        },
    };
}
