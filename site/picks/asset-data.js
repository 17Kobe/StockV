/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 資產負債分頁的計算（移植 iKDx Asset.vue、Finance.vue、calc-stats-worker 的 calcAssetLiabilityTrendData）：
// 持股市值當作自動資產、資產分類（股票 / 債券 / 黃金 / 現金）、資產負債走勢、資產配置趨勢、歷年資產負債結算。
import * as A from './asset-store.js';
import * as P from './profit-data.js';
import { getHoldingCategoryKey } from './libs/holding-category.js';

export const QUICK_TYPES = [
    ['無', '無（不計入圓餅圖）'],
    ['現金', '現金'],
    ['股票', '股票'],
    ['黃金', '黃金'],
    ['債券', '債券'],
];
export const CATEGORY_COLORS = { stock: 'rgba(75, 192, 192, 0.4)', bond: 'rgba(255, 159, 64, 0.4)', gold: 'rgba(255, 205, 86, 0.4)', cash: 'rgba(153, 102, 255, 0.4)' };
const CAT_KEY = { 股票: 'stock', 債券: 'bond', 黃金: 'gold', 現金: 'cash' };
export const categoryColor = (name) => CATEGORY_COLORS[CAT_KEY[name] || 'stock'];

/** 名稱顏色：對應資產配置圓餅圖的顏色（iKDx getAssetNameColor；亮色用深一點的版本才看得清楚） */
export function nameColor(item, dark) {
    const c = {
        stock: dark ? 'rgb(75, 192, 192)' : 'rgb(0, 140, 140)',
        bond: dark ? 'rgb(255, 159, 64)' : 'rgb(190, 100, 0)',
        gold: dark ? 'rgb(255, 205, 86)' : 'rgb(160, 120, 0)',
        cash: dark ? 'rgb(153, 102, 255)' : 'rgb(100, 60, 200)',
    };
    if (item.isAutoAdded) return c[getHoldingCategoryKey(item)] || c.stock;
    if (item.type === '無') return dark ? '#e0e0e0' : '#000000';
    if (item.type === '現金') return c.cash;
    if (item.type === '股票' || item.type === 'ETF' || item.type === '基金') return c.stock;
    if (item.type === '黃金') return c.gold;
    if (item.type === '債券') return c.bond;
    return item.isDebt ? '' : c.cash; // 沒設屬性的資產當現金
}

/** 目前持股（自選清單順序），每檔一筆自動資產 */
export function autoAssets() {
    return P.diffRows('now')
        .filter((r) => r.totalShares > 0 && r.marketValue > 0)
        .map((r) => ({ id: `stk:${r.id}`, stockId: r.id, name: r.name || r.id, stype: r.type, type: '股票', amount: Math.round(r.marketValue), returnRate: (r.returnRate || 0) * 100, gainAmount: Math.round(r.priceDiff || 0), isAutoAdded: true }));
}

export function totals() {
    const auto = autoAssets();
    const manual = A.assets();
    const debts = A.debts();
    const assets = A.sum(auto) + A.sum(manual);
    const debt = A.sum(debts);
    return { auto, manual, debts, assets, debt, net: assets - debt, leverage: assets > 0 ? (debt * 100) / assets : 0 };
}

/** 今日資產增減：股票今日價差 + 手動資產今天的變動 */
export function todayChange() {
    const stocks = P.todayItems('now').map((r) => ({ id: r.id, name: r.name, type: r.type, isAutoAdded: true, todayChange: r.todayChange, changePercent: r.changePercent ?? null })); // 小數（0.0132 = 1.32%），同價差的今日明細
    const manual = A.todayManualChanges();
    const st = stocks.reduce((n, x) => n + x.todayChange, 0);
    const mt = manual.reduce((n, x) => n + x.delta, 0);
    return { stocks, manual, stockTotal: st, manualTotal: mt, total: st + mt };
}

/** 資產配置（股票 / 債券 / 黃金 / 現金）：持股依名稱分類 + 手動資產依屬性分類（iKDx assetAllocationData） */
export function allocation() {
    const base = P.pieData().category.map((c) => ({ name: c.name, value: c.value, color: categoryColor(c.name) }));
    const manualType = { 股票: 0, 債券: 0, 黃金: 0, 現金: 0 };
    A.assets().forEach((a) => {
        const v = Number(a.amount) || 0;
        if (v <= 0 || a.type === '無') return;
        const t = a.type || '現金';
        if (t === '股票' || t === 'ETF' || t === '基金') manualType['股票'] += v;
        else if (t === '債券' || t === '黃金') manualType[t] += v;
        else manualType['現金'] += v;
    });
    const merged = base.filter((x) => x.name !== '現金');
    const cash = manualType['現金'] + (base.find((x) => x.name === '現金')?.value || 0);
    if (cash > 0) merged.push({ name: '現金', value: cash, color: CATEGORY_COLORS.cash });
    ['債券', '黃金', '股票'].forEach((cat) => {
        if (manualType[cat] <= 0) return;
        const ex = merged.find((m) => m.name === cat);
        if (ex) ex.value += manualType[cat];
        else merged.push({ name: cat, value: manualType[cat], color: categoryColor(cat) });
    });
    return merged.filter((x) => x.value > 0);
}

/* ---------- 走勢（近 6 個月，每週一點） ---------- */
const ymd = A.todayYmd;
function weeklyLabels() {
    const start = new Date();
    start.setMonth(start.getMonth() - 6);
    start.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const ws = new Date(start);
    while (ws.getDay() !== 1) ws.setDate(ws.getDate() + 1);
    const out = [];
    while (ws <= today) {
        const we = new Date(ws);
        we.setDate(we.getDate() + 6);
        if (we <= today) out.push(ymd(we));
        ws.setDate(ws.getDate() + 7);
    }
    const t = ymd(today);
    if (out.at(-1) !== t) out.push(t);
    return out;
}
/** 資產負債走勢：手動部分用每日快照往前帶（carry-forward），本週用目前金額；再疊加持股市值走勢 */
export function trend() {
    const pd = P.chartData().trend || {};
    const labels = pd.labels?.length ? [...pd.labels] : weeklyLabels();
    const mv = pd.totalMarketValueTrend || [];
    // 持股走勢是快取的（交易 / 股價沒變就不重算，假日或隔天開啟時最後一個標籤停在上次計算那天），
    // 手動資產 / 負債只要有改，最後一個點就必須是今天，不然會落到「過去週」讀不到剛改的金額
    const todayLabel = ymd(new Date());
    const appendedToday = pd.labels?.length > 0 && labels.at(-1) < todayLabel;
    if (appendedToday) labels.push(todayLabel);
    const hist = A.assetHistory();
    const curManual = A.sum(A.assets());
    const curDebt = A.sum(A.debts());
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const wk = new Date(today);
    while (wk.getDay() !== 1) wk.setDate(wk.getDate() - 1);
    const weekStart = ymd(wk);
    const at = (d) => {
        let best = null;
        for (const h of hist) {
            if (h.date <= d) best = h;
            else break;
        }
        return best;
    };
    const manual = labels.map((l) => (l >= weekStart ? curManual : at(l)?.manualAssetTotal || 0));
    const debt = labels.map((l) => (l >= weekStart ? curDebt : at(l)?.liabilityTotal || 0));
    const stockAt = (i) => {
        if (appendedToday && i === labels.length - 1) return A.sum(autoAssets()); // 補上的今天：用目前持股市值
        if (!mv.length) return 0;
        const j = pd.labels?.indexOf(labels[i]) ?? -1;
        return j >= 0 && mv[j] !== undefined ? Number(mv[j]) || 0 : i < mv.length ? Number(mv[i]) || 0 : 0;
    };
    return { labels, assets: manual.map((m, i) => m + stockAt(i)), debts: debt, manual, stock: labels.map((_, i) => stockAt(i)) };
}

/** 資產配置趨勢：用目前的分類比例回推各週（同 iKDx allocationTrendData，不是真的歷史分類） */
export function allocationTrend(tr = trend()) {
    const manualList = A.assets();
    const included = manualList.filter((a) => a.type !== '無');
    const totalManual = A.sum(manualList);
    const totalIncluded = A.sum(included);
    const includedRatio = totalManual > 0 ? totalIncluded / totalManual : 1;
    let bondR = 0,
        goldR = 0;
    if (totalIncluded > 0) {
        let b = 0,
            g = 0;
        included.forEach((a) => (a.type === '債券' ? (b += Number(a.amount) || 0) : a.type === '黃金' ? (g += Number(a.amount) || 0) : 0));
        bondR = b / totalIncluded;
        goldR = g / totalIncluded;
    }
    const cashR = Math.max(0, 1 - bondR - goldR);
    const cat = P.pieData().category;
    const autoTotal = cat.reduce((n, c) => n + (c.value || 0), 0);
    const aBond = autoTotal > 0 ? (cat.find((c) => c.name === '債券')?.value || 0) / autoTotal : 0;
    const aGold = autoTotal > 0 ? (cat.find((c) => c.name === '黃金')?.value || 0) / autoTotal : 0;
    const aStock = Math.max(0, 1 - aBond - aGold);
    const WEEKS = 26;
    const from = Math.max(0, tr.labels.length - WEEKS);
    const out = { labels: [], stock: [], bond: [], gold: [], cash: [] };
    const toP = (v, total) => Math.round((v / total) * 1000) / 10;
    for (let i = from; i < tr.labels.length; i++) {
        const stockVal = tr.stock[i];
        const man = tr.manual[i] * includedRatio;
        const total = man + stockVal;
        out.labels.push(tr.labels[i]);
        if (total <= 0) {
            ['stock', 'bond', 'gold', 'cash'].forEach((k) => out[k].push(null));
            continue;
        }
        out.stock.push(toP(stockVal * aStock, total));
        out.bond.push(toP(stockVal * aBond + man * bondR, total));
        out.gold.push(toP(stockVal * aGold + man * goldR, total));
        out.cash.push(toP(man * cashR, total));
    }
    out.has = out.stock.some((v) => v != null);
    return out;
}

/** 歷年資產負債結算：股票部分取價差圖表的歷年結算，手動資產 / 負債取每年最後一筆快照 */
export function yearly() {
    const y = P.chartData().yearly || {};
    const snaps = A.yearlySnapshots();
    const years = [...new Set([...(y.labels || []).map(String), ...Object.keys(snaps)])].sort();
    const idx = (k, yr) => {
        const i = (y.labels || []).map(String).indexOf(yr);
        return i >= 0 ? Number(y[k]?.[i]) || 0 : 0;
    };
    const d = {
        labels: years,
        assetRealizedPriceDiff: years.map((yr) => idx('assetRealizedPriceDiff', yr)),
        assetUnrealizedPriceDiff: years.map((yr) => idx('assetUnrealizedPriceDiff', yr)),
        assetDividend: years.map((yr) => idx('assetDividend', yr)),
        assetStockPrincipal: years.map((yr) => idx('assetStockPrincipal', yr)),
        assetManual: years.map((yr) => snaps[yr]?.manualAssetTotal || 0),
        liabilityManual: years.map((yr) => snaps[yr]?.liabilityTotal || 0),
    };
    return d;
}
