/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 價差 / 股利分頁的資料（移植 iKDx Profit.vue 的 priceDiffTableData、dividendTableData、todayChange、今年股利，
// Dividend.vue 的 settleHistoryDividends，以及 user-stock-list-store 呼叫 calc-stats-worker 算圖表資料的流程）。
// 列表資料在主執行緒即時算（跟著股價更新），圖表資料（走勢、每月、歷年結算、股利直方圖）交給 calc-stats-worker，
// 結果存在 IndexedDB meta 的 'profitCharts'，下次開頁先畫快取再背景重算。
import * as store from './store.js';
import { fetchFundamentals, fetchUsdDaily } from './data.js';
import { createRateLookup } from './workers/utils/exchange-rate.js';
import { getHoldingCategoryKey } from './libs/holding-category.js';
import { getFromDb, putToDb } from './libs/idb-lib.js';

/* ---------- 日期 ---------- */
// 'YYYYMMDD' → 'YYYY-MM-DD'；其它格式原樣
export function normDate(s) {
    const d = String(s || '');
    return /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d;
}
const pad = (n) => String(n).padStart(2, '0');
export const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/* ---------- USD/TWD 匯率（美股股利、已賣出本金換算台幣） ---------- */
let usd = [];
let usdP = null;
export const loadUsd = () => (usdP ||= fetchUsdDaily().then((d) => (usd = Array.isArray(d) ? d : [])).catch(() => []));
const usdRate = (date) => createRateLookup('USD', usd, null)(date);

/* ---------- 各股的配息資料（fundamentals 的 dividend.json，12 小時快取） ---------- */
const NO_DIV = new Set(['crypto', 'currency', 'index']);
const divs = new Map(); // id → dividend[]
let divLoading = null;
/** 載入有持股的股票的配息資料；有新載入的回傳 true */
export function loadDividends() {
    if (divLoading) return divLoading;
    const ids = store
        .all()
        .filter((s) => s.trade?.holding?.length && !NO_DIV.has(s.type) && !divs.has(s.id))
        .map((s) => s.id);
    if (!ids.length) return Promise.resolve(false);
    divLoading = Promise.all(
        ids.map((id) =>
            fetchFundamentals(id)
                .then((f) => divs.set(id, Array.isArray(f?.dividend) ? f.dividend : []))
                .catch(() => divs.set(id, [])),
        ),
    )
        .then(() => true)
        .finally(() => (divLoading = null));
    return divLoading;
}
export const dividendsReady = () => store.all().every((s) => !s.trade?.holding?.length || NO_DIV.has(s.type) || divs.has(s.id));

// 除息日「前」持有的股數（除息日當天買入不算）
function sharesBefore(holding, refDate) {
    let n = 0;
    holding.forEach((r) => {
        if (!r.date || !(r.date < refDate)) return;
        if (!r.type || r.type === 'buy') n += parseFloat(r.shares) || 0;
        else if (r.type === 'sell') n -= parseFloat(r.shares) || 0;
    });
    return Math.max(0, n);
}

/* ================= 價差列表 ================= */
function currentRows() {
    const today = todayStr().replace(/-/g, '');
    return store
        .list()
        .map((s, index) => {
            if (!s.trade?.holding?.length) return null;
            const h = s.trade.holdingStats;
            if (!h) return null;
            const hasShares = h.totalShares > 0 && typeof h.totalCost === 'number' && typeof h.marketValue === 'number';
            if (!hasShares && h.totalShares !== 0) return null; // 0 股也列出來，方便看買賣訊號
            return {
                id: s.id,
                name: s.name,
                type: s.type,
                order: s.order ?? index,
                principal: h.totalCost || 0,
                marketValue: h.marketValue || 0,
                priceDiff: h.profit || 0,
                returnRate: h.returnRate / 100 || 0,
                changePercent: s.lastPriceChangePercent ? s.lastPriceChangePercent / 100 : 0,
                // 區間漲跌幅（小數）：store.refreshOne 算好存在 s.periodReturns，資料不足的是 null
                change1M: s.periodReturns?.change1M ?? null,
                change3M: s.periodReturns?.change3M ?? null,
                changeYtd: s.periodReturns?.changeYtd ?? null,
                change1Y: s.periodReturns?.change1Y ?? null,
                lastPrice: s.lastPrice || 0,
                lastPriceDate: normDate(s.lastPriceDate),
                lastPriceTime: s.lastPriceTime || '',
                avgCostPrice: h.avgCostPrice || 0,
                totalShares: h.totalShares,
                recentChange: h.recentChange || 0,
                todayChange: String(h.lastPriceDate || '').replace(/\D/g, '') >= today ? h.recentChange || 0 : 0,
                signalBadge: s.signalBadge || null,
            };
        })
        .filter(Boolean);
}

/** 價差「目前」列表裡的股票（有買進記錄，含 0 股）：訊號回顧只看這些 */
export function diffStocks() {
    return currentRows().map((r) => store.get(r.id));
}

/** 股利「全部」列表裡的股票（領過或預期會領股利的），只取還在自選清單裡的 */
export function divStocks() {
    return divRows('all')
        .map((r) => store.get(r.stockId))
        .filter((s) => s && store.has(s.id));
}

// 歷史已賣出（含已隱藏的股票）
function historyRows() {
    const out = [];
    store.all().forEach((s) => {
        const list = s.trade?.priceDiffHistory;
        if (!Array.isArray(list) || !list.length) return;
        const isUSD = (s.currency || 'TWD') === 'USD';
        list.forEach((r) => {
            if (r.type !== 'sell') return;
            const sellPrice = Number(r.price) || 0;
            const sellShares = Number(r.shares) || 0;
            const totalCost = Number(r.cost) || 0;
            const totalRevenue = Number(r.totalRevenue) || sellPrice * sellShares;
            // 美股：本金依各買入批次當時匯率、市值依賣出當日匯率換算台幣
            let principal = totalCost;
            let marketValue = totalRevenue;
            if (isUSD) {
                let costTWD = 0;
                (Array.isArray(r.sources) ? r.sources : []).forEach((raw) => {
                    const src = raw?._custom?.value ?? raw;
                    costTWD += (Number(src?.soldShares) || 0) * (Number(src?.buyPrice) || 0) * (Number(src?.exchangeRate) || 1);
                });
                const sellRate = usdRate(r.date);
                principal = costTWD > 0 ? costTWD : totalCost * sellRate;
                marketValue = totalRevenue * sellRate;
            }
            const profit = marketValue - principal;
            out.push({
                id: `${s.id}-${r.id || r.date}`,
                recKey: String(r.id || r.date),
                stockId: s.id,
                name: s.name,
                type: s.type,
                sellPrice,
                avgCostPrice: Number(r.avgCostPrice) || 0,
                totalShares: sellShares,
                principal: Math.round(principal),
                marketValue: Math.round(marketValue),
                priceDiff: Math.round(profit),
                returnRate: principal > 0 ? profit / principal : 0,
                sellDate: r.date,
            });
        });
    });
    return out;
}

// 全部：目前持股與歷史賣出依股票合併成一列
function allRows() {
    const merged = new Map();
    currentRows().forEach((r) =>
        merged.set(r.id, { ...r, hasHolding: true, currentMarketValue: r.marketValue, currentReturnRate: r.returnRate, soldShares: 0, sellDate: '', costValue: r.avgCostPrice * r.totalShares, sellValue: 0 }),
    );
    historyRows().forEach((rec) => {
        let m = merged.get(rec.stockId);
        if (!m) {
            const s = store.get(rec.stockId);
            m = {
                id: rec.stockId,
                name: rec.name,
                type: rec.type,
                order: s?.order ?? 1e12,
                hasHolding: false,
                currentMarketValue: 0,
                currentReturnRate: 0,
                principal: 0,
                marketValue: 0,
                priceDiff: 0,
                totalShares: 0,
                soldShares: 0,
                recentChange: 0,
                todayChange: 0,
                sellDate: '',
                costValue: 0,
                sellValue: 0,
                signalBadge: s?.signalBadge || null,
            };
            merged.set(rec.stockId, m);
        }
        m.principal += rec.principal;
        m.marketValue += rec.marketValue;
        m.priceDiff += rec.priceDiff;
        m.soldShares += rec.totalShares;
        m.costValue += rec.avgCostPrice * rec.totalShares;
        m.sellValue += rec.sellPrice * rec.totalShares;
        if (rec.sellDate > m.sellDate) m.sellDate = rec.sellDate;
    });
    return [...merged.values()].map(({ costValue, sellValue, ...m }) => {
        const allShares = m.totalShares + m.soldShares;
        return {
            ...m,
            avgCostPrice: allShares > 0 ? costValue / allShares : m.avgCostPrice || 0,
            sellPrice: m.soldShares > 0 ? sellValue / m.soldShares : undefined,
            sellDate: m.sellDate || undefined,
            returnRate: m.principal > 0 ? m.priceDiff / m.principal : 0,
        };
    });
}

/** 持股比例 / 股債金比例（同 calc-stats-worker 的 calcAllStockHoldingPieData / CategoryPieData） */
export function pieData() {
    const items = currentRows()
        .filter((r) => r.totalShares > 0 && r.marketValue > 0)
        .map((r) => ({ id: r.id, name: r.name, value: r.marketValue }));
    const holding = [...items].sort((a, b) => b.value - a.value);
    const cats = { stock: { name: '股票', value: 0 }, bond: { name: '債券', value: 0 }, gold: { name: '黃金', value: 0 } };
    items.forEach((it) => (cats[getHoldingCategoryKey(it)].value += it.value));
    return { holding, category: Object.values(cats).filter((c) => c.value > 0) };
}

/**
 * 價差列表
 * @param {'all'|'now'|'hist'} mode
 */
export function diffRows(mode) {
    if (mode === 'hist') return historyRows();
    const data = mode === 'now' ? currentRows() : allRows();
    const { holding, category } = pieData();
    const total = holding.reduce((n, x) => n + x.value, 0);
    const catRatio = new Map(category.map((c) => [c.name, total > 0 ? c.value / total : 0]));
    const catName = (r) => ({ bond: '債券', gold: '黃金' })[getHoldingCategoryKey(r)] || '股票';
    return data.map((r) => {
        const mv = Number(r.currentMarketValue ?? r.marketValue) || 0; // 全部模式的 marketValue 含已賣出金額
        const none = r.hasHolding === false;
        return { ...r, holdingRatio: none ? undefined : total > 0 ? mv / total : 0, categoryRatio: none ? undefined : catRatio.get(catName(r)) || 0 };
    });
}

export function diffSummary(rows) {
    const principal = rows.reduce((n, r) => n + (r.principal || 0), 0);
    const value = rows.reduce((n, r) => n + (r.priceDiff || 0), 0);
    return { value, returnRate: principal > 0 ? value / principal : 0, ready: rows.some((r) => r.marketValue > 0) };
}
/** 今日各股價差（只留有變動的，依絕對值排序）；歷史模式沒有今日價差 */
export function todayItems(mode) {
    if (mode === 'hist') return [];
    return diffRows(mode)
        .filter((r) => r.todayChange)
        .sort((a, b) => Math.abs(b.todayChange) - Math.abs(a.todayChange));
}

/* ================= 股利列表 ================= */
function futureRecords() {
    const today = todayStr();
    const out = [];
    store.list().forEach((s) => {
        const holding = s.trade?.holding || [];
        const dv = divs.get(s.id) || [];
        if (!holding.length || !dv.length) return;
        dv.forEach((d) => {
            const cash = parseFloat(d.CashEarningsDistribution) || 0;
            const pay = normDate(d.CashDividendPaymentDate);
            const ex = normDate(d.CashExDividendTradingDate);
            if (!pay || cash <= 0 || !(pay > today)) return;
            const shares = sharesBefore(holding, ex || pay);
            if (shares <= 0) return;
            const rate = s.currency === 'USD' ? usdRate(ex || pay) : 1;
            out.push({ id: `${s.id}-${pay}-${ex}`, stockId: s.id, stockName: s.name, type: s.type, exDividendDate: ex, paymentDate: pay, cashDividend: cash, totalShares: shares, dividendIncome: Math.round(shares * cash * rate) });
        });
    });
    return out;
}
function historyRecords() {
    const out = [];
    store.list().forEach((s) => {
        const isUSD = s.currency === 'USD';
        (s.trade?.dividendHistory || []).forEach((r) => {
            let income = r.dividendIncome;
            if (isUSD && r.cashDividend && r.totalShares) income = Math.round(r.totalShares * r.cashDividend * usdRate(r.exDividendDate || r.paymentDate));
            out.push({ id: r.id || r.dividendId, stockId: s.id, stockName: s.name, type: s.type, exDividendDate: r.exDividendDate, paymentDate: r.paymentDate, cashDividend: r.cashDividend, totalShares: r.totalShares, dividendIncome: income });
        });
    });
    return out;
}
/**
 * 股利列表
 * @param {'all'|'future'|'hist'} mode
 */
export function divRows(mode) {
    if (mode === 'future') return futureRecords();
    if (mode === 'hist') return historyRecords();
    const groups = new Map();
    const add = (rec, future) => {
        let g = groups.get(rec.stockId);
        if (!g) groups.set(rec.stockId, (g = { id: rec.stockId, stockId: rec.stockId, stockName: rec.stockName, type: rec.type, dividendIncome: 0, receivedIncome: 0, expectedIncome: 0, cashDividend: 0, records: [] }));
        const inc = rec.dividendIncome || 0;
        g.dividendIncome += inc;
        if (future) g.expectedIncome += inc;
        else g.receivedIncome += inc;
        g.cashDividend += Number(rec.cashDividend) || 0;
        g.records.push(rec);
    };
    futureRecords().forEach((r) => add(r, true));
    historyRecords().forEach((r) => add(r, false));
    return [...groups.values()].map((g) => {
        const latest = g.records.reduce((a, b) => ((b.paymentDate || '') > (a.paymentDate || '') ? b : a));
        return { ...g, totalShares: latest.totalShares, exDividendDate: latest.exDividendDate, paymentDate: latest.paymentDate };
    });
}
export const divTotal = (rows) => rows.reduce((n, r) => n + (r.dividendIncome || 0), 0);

/** 今年累計股利（已領 + 今年還沒發的預期），依股票加總 */
export function thisYearItems() {
    const year = String(new Date().getFullYear());
    const today = todayStr();
    const items = [];
    store.list().forEach((s) => {
        const isUSD = s.currency === 'USD';
        let sum = 0;
        (s.trade?.dividendHistory || []).forEach((r) => {
            if (!normDate(r.paymentDate).startsWith(year)) return;
            let inc = r.dividendIncome;
            if (isUSD && r.cashDividend && r.totalShares) inc = Math.round(r.totalShares * r.cashDividend * usdRate(r.exDividendDate || r.paymentDate));
            sum += inc || 0;
        });
        const holding = s.trade?.holding || [];
        if (holding.length)
            (divs.get(s.id) || []).forEach((d) => {
                const cash = parseFloat(d.CashEarningsDistribution) || 0;
                const pay = normDate(d.CashDividendPaymentDate);
                const ex = normDate(d.CashExDividendTradingDate);
                if (!pay || cash <= 0 || !pay.startsWith(year) || pay <= today) return;
                const shares = sharesBefore(holding, ex || pay);
                if (shares > 0) sum += Math.round(shares * cash * (isUSD ? usdRate(ex || pay) : 1));
            });
        if (sum > 0) items.push({ id: s.id, name: s.name, type: s.type, change: sum });
    });
    return items.sort((a, b) => b.change - a.change);
}

/** 股利明細對話框：各股加總、最近 6 筆 */
export function divByStock(rows) {
    const map = {};
    rows.forEach((r) => {
        const k = r.stockId || r.id;
        (map[k] ||= { stockId: k, name: r.stockName, type: r.type, total: 0 }).total += r.dividendIncome || 0;
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
}
export function divRecent(rows, mode) {
    const list = mode === 'all' ? rows.flatMap((r) => r.records || []) : rows.filter((r) => (mode === 'hist' ? r.paymentDate : true));
    return [...list].sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || '')).slice(0, 6);
}

/* ---------- 自動結算已發放的股利（iKDx Dividend.vue settleHistoryDividends） ---------- */
let settling = null;
export function settleDividends() {
    if (settling) return settling;
    settling = (async () => {
        await loadUsd();
        const today = todayStr();
        let changed = false;
        for (const s of store.all()) {
            const holding = s.trade?.holding || [];
            if (!holding.length) continue;
            let total = 0;
            holding.forEach((r) => {
                if (!r.type || r.type === 'buy') total += parseFloat(r.shares) || 0;
                else if (r.type === 'sell') total -= parseFloat(r.shares) || 0;
            });
            if (total <= 0) continue;
            const dv = divs.get(s.id) || [];
            if (!dv.length) continue;
            const existing = s.trade?.dividendHistory || [];
            const settled = new Set(existing.map((h) => h.dividendId));
            const added = [];
            dv.forEach((d) => {
                const payRaw = d.CashDividendPaymentDate || '';
                const exRaw = d.CashExDividendTradingDate || '';
                const cash = parseFloat(d.CashEarningsDistribution) || 0;
                const dividendId = `${s.id}-${payRaw}-${exRaw}`;
                if (!payRaw || !exRaw || cash <= 0) return;
                const pay = normDate(payRaw);
                const ex = normDate(exRaw);
                if (!(pay <= today) || settled.has(dividendId)) return;
                const shares = sharesBefore(holding, ex);
                if (shares <= 0) return;
                const rate = s.currency === 'USD' ? usdRate(ex) : 1;
                added.push({ id: dividendId, dividendId, stockId: s.id, stockName: s.name, exDividendDate: ex, paymentDate: pay, cashDividend: cash, totalShares: shares, dividendIncome: Math.round(shares * cash * rate), settledAt: new Date().toISOString() });
            });
            if (added.length) {
                changed = true;
                await store.setDividendHistory(s.id, [...existing, ...added]);
            }
        }
        return changed;
    })().finally(() => (settling = null));
    return settling;
}

/* ================= 圖表資料（calc-stats-worker） ================= */
const EMPTY = {
    trend: { labels: [], datasets: [], totalTrend: [], totalMarketValueTrend: [], totalPrincipalTrend: [] },
    histTrend: { labels: [], datasets: [], totalTrend: [], totalMarketValueTrend: [], totalPrincipalTrend: [] },
    monthly: { labels: [], monthlyData: [], datasets: [] },
    yearly: { labels: [], assetRealizedPriceDiff: [], assetUnrealizedPriceDiff: [], assetDividend: [] },
    dividend: { labels: [], historyData: [], futureData: [] },
};
let charts = null; // 目前的圖表資料
let chartSig = '';
let chartJob = null;
const chartListeners = new Set();
export const onCharts = (fn) => (chartListeners.add(fn), () => chartListeners.delete(fn));
export const chartData = () => charts || EMPTY;

export async function loadCachedCharts() {
    if (charts) return charts;
    const c = await getFromDb('meta', 'profitCharts').catch(() => null);
    if (c?.data && !charts) {
        charts = { ...EMPTY, ...c.data };
        chartSig = c.sig || '';
        chartListeners.forEach((fn) => fn());
    }
    return charts;
}

// 交易、股價、配息有變才重算
function signature() {
    return JSON.stringify(
        store
            .all()
            .filter((s) => s.trade?.holding?.length || s.trade?.priceDiffHistory?.length || s.trade?.dividendHistory?.length)
            .map((s) => [s.id, s.trade.holding, s.trade.priceDiffHistory, (s.trade.dividendHistory || []).length, s.lastPrice, s.lastPriceDate, (divs.get(s.id) || []).length]),
    );
}

let chartT = 0;
/** 排程重算圖表資料（store 一直更新時合併成一次） */
export function scheduleCharts(delay = 1500) {
    clearTimeout(chartT);
    chartT = setTimeout(() => computeCharts().catch((e) => console.warn('[picks] 價差圖表計算失敗', e)), delay);
}

async function computeCharts() {
    if (chartJob) return chartJob.then(() => computeCharts());
    const sig = signature();
    if (sig === chartSig && charts) return;
    chartJob = (async () => {
        await loadUsd();
        const tradeStocks = store.all().filter((s) => s.trade?.holding?.length || s.trade?.priceDiffHistory?.length || s.trade?.dividendHistory?.length);
        // 完整的日線 / 週線（含盤中即時價）：同 iKDx 傳給 calcAllTradeData 的 stock.data
        const full = await Promise.all(tradeStocks.map((s) => store.getIkdxStock(s.id).catch(() => null)));
        const stockList = tradeStocks.map((s, i) => {
            const isUSD = (s.currency || 'TWD') === 'USD';
            const d = full[i]?.data || {};
            return {
                id: s.id,
                name: s.name,
                trade: JSON.parse(JSON.stringify(s.trade || null)),
                data: { daily: d.daily || [], weekly: d.weekly || [], dividend: divs.get(s.id) || d.dividend || [] },
                lastPrice: s.lastPrice || 0,
                currency: s.currency || 'TWD',
                usdDailyData: isUSD ? usd : undefined,
                usdWeeklyData: isUSD ? [] : undefined,
            };
        });
        const divList = store.list().map((s) => ({
            name: s.name,
            currency: s.currency || 'TWD',
            trade: s.trade ? JSON.parse(JSON.stringify(s.trade)) : null,
            data: { dividend: divs.get(s.id) || [] },
        }));
        const [all, dv] = await Promise.all([
            store.runTask('stats', 'calcAllTradeData', { stockList, assetSnapshots: {} }, 120000).catch((e) => ({ success: false, error: e })),
            store.runTask('stats', 'calcAllStockDividendHistogramData', { stockList: divList, usdDailyData: usd, usdWeeklyData: [] }, 60000).catch(() => null),
        ]);
        if (!all?.success) throw all?.error || new Error('calcAllTradeData 失敗');
        charts = {
            trend: all.priceDiffTrendData || EMPTY.trend,
            histTrend: all.priceDiffHistoryTrendData || EMPTY.histTrend,
            monthly: all.priceDiffMonthlyData || EMPTY.monthly,
            yearly: all.yearlySettlementData || EMPTY.yearly,
            dividend: dv?.success ? dv.data : charts?.dividend || EMPTY.dividend,
        };
        chartSig = sig;
        putToDb('meta', { key: 'profitCharts', at: Date.now(), sig, data: charts }).catch(() => {});
        chartListeners.forEach((fn) => fn());
    })().finally(() => (chartJob = null));
    return chartJob;
}

/** 全部模式：目前（未實現）與歷史（已實現累計）走勢依日期標籤逐點相加（PriceDiff.vue mergedTrendData） */
export function mergedTrend(cur, his) {
    cur ||= {};
    his ||= {};
    const labels = [...new Set([...(cur.labels || []), ...(his.labels || [])])].sort();
    const align = (src, values) => {
        const m = new Map((src || []).map((l, i) => [l, Number(values?.[i]) || 0]));
        return labels.map((l) => m.get(l) ?? 0);
    };
    const sum = (a, b) => a.map((v, i) => v + b[i]);
    const series = (k) => sum(align(cur.labels, cur[k]), align(his.labels, his[k]));
    const map = new Map();
    const addDs = (src) =>
        (src.datasets || []).forEach((ds) => {
            const data = align(src.labels, ds.data);
            const ex = map.get(ds.stockId);
            if (ex) ex.data = sum(ex.data, data);
            else map.set(ds.stockId, { ...ds, data });
        });
    addDs(cur);
    addDs(his);
    return { labels, datasets: [...map.values()], totalTrend: series('totalTrend'), totalMarketValueTrend: series('totalMarketValueTrend'), totalPrincipalTrend: series('totalPrincipalTrend') };
}

/** 刪除 / 還原一筆歷史賣出記錄（Profit.vue handleDeleteHistoryRecord / handleRestoreHistoryRecord） */
export async function removeHistory(row, restore) {
    const s = store.get(row.stockId);
    if (!s?.trade?.priceDiffHistory) return;
    const orig = s.trade.priceDiffHistory.find((r) => String(r.id || r.date) === row.recKey);
    if (!orig) return;
    const holding = [...(s.trade.holding || [])];
    if (restore) {
        if (Array.isArray(orig.sources) && orig.sources.length) orig.sources.forEach((src) => holding.push({ date: src.buyDate, price: src.buyPrice, shares: src.soldShares }));
        else holding.push({ date: orig.date, price: orig.avgCostPrice || 0, shares: parseFloat(orig.shares) || 0 });
    }
    await store.setTrade(
        s.id,
        holding,
        s.trade.priceDiffHistory.filter((r) => r !== orig),
    );
}
