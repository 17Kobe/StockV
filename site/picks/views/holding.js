/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 持倉明細（移植 iKDx DialogTradeHolding.vue）：波段分析、市值/本金/價差走勢圖、成本/股價圖、
// 持倉統計與買進明細；有賣出記錄時可切到「賣出記錄」看已實現損益與累計走勢。
// 手機版照 iKDx；容器 ≥720px 時波段卡片 2×2、兩張圖並排、表格加寬。
import { useCss, openView, embedView } from './shell.js';
import * as store from '../store.js';
import { esc, isDark, tn, t } from '../util.js';
import { dayjs, loadChart } from '../libs/chart-lib.js';
import { createRateLookup } from '../workers/utils/exchange-rate.js';

useCss('./holding.css');

export function open(stockId, opts = {}) {
    const name = tn(String(opts.stockName ?? store.get(stockId)?.name ?? '').trim());
    return openView({
        title: name ? `${name} - ${t('持倉明細')}` : t('持倉明細'),
        variant: 'dialog',
        size: 'lg',
        render: (body, api) => render(body, api, stockId, opts),
        onClose: opts.onClose,
    });
}

export function mount(container, stockId, opts = {}) {
    return embedView(container, { render: (body, api) => render(body, api, stockId, opts) });
}

/* ==================== 共用格式化 ==================== */
/** YYYYMMDD → YYYY-MM-DD（其他格式原樣） */
const keyOf = (raw) => {
    const s = String(raw ?? '');
    return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
};
const isBuy = (h) => h.is_buy === true || h.type === 'buy';

/** 1100.00 → 1100、1100.10 → 1100.1 */
function formatPrice(val) {
    if (typeof val !== 'number' || !isFinite(val)) return '-';
    const str = val.toFixed(2);
    if (str.endsWith('.00')) return str.slice(0, -3);
    if (str.endsWith('0')) return str.slice(0, -1);
    return str;
}
const fmtShares = (v) => parseFloat(Number(v).toFixed(3)).toString();

function formatMonthTick(value) {
    const date = dayjs(value);
    if (!date.isValid()) return '';
    return date.month() === 0 ? `${date.year()}` : t('{n}月', { n: date.month() + 1 });
}
function formatYearTick(value) {
    const date = dayjs(value);
    if (!date.isValid()) return '';
    return `${date.year()}`;
}
const wanTick = (v) => (Math.abs(v) >= 10000 ? t('{n}萬', { n: (v / 10000).toFixed(0) }) : v.toLocaleString());
const yuan = (n) => t('$ {n} 元', { n });
const shareText = (n) => t('{n} 股', { n });

// DecimalText（shrink-unit）：尾端 % 單位縮小
function decimalText(text) {
    const raw = String(text ?? '');
    const m = /^(.*\d)(\D*)$/s.exec(raw);
    if (!m) return esc(raw);
    const tail = m[2]
        .split(/([%元股倍])/)
        .filter(Boolean)
        .map((t) => (/^[%元股倍]$/.test(t) ? `<span class="decimal-text__unit">${esc(t)}</span>` : esc(t)))
        .join('');
    return `<span class="decimal-text">${esc(m[1])}${tail}</span>`;
}

/* ==================== 計算（對應 iKDx 的 computed） ==================== */
const WAVE_REVERSAL_THRESHOLD = 0.1;
// 下跌段中的反彈需回補「該段已跌幅度」的此比例，才視為下跌結束（避免長波段下跌被途中反彈切成多段）
const WAVE_DOWN_REBOUND_RETRACE_RATIO = 0.618;
// 下跌段谷底之後超過此天數沒再破低（且已反彈 ≥ 10%），視為底部確認、下跌段結束
const WAVE_DOWN_CONFIRM_DAYS = 90;
const BUY_POSITION_TIER_META = {
    high: { label: '相對高位加碼', class: 'tier-high' },
    mid: { label: '回檔中加碼', class: 'tier-mid' },
    low: { label: '接近深跌加碼', class: 'tier-low' },
};

/** weekly + daily 合併成 日期 → 收盤 序列（基金格式 [日期, 價格]） */
function fullPriceSeries(weekly, daily) {
    if (!weekly.length && !daily.length) return [];
    const priceMap = {};
    const fill = (item) => {
        if (!Array.isArray(item) || item.length < 2) return;
        const close = Number(item.length === 2 ? item[1] : item[4]);
        if (!close) return;
        priceMap[keyOf(item[0])] = close;
    };
    weekly.forEach(fill);
    daily.forEach(fill);
    return Object.entries(priceMap)
        .map(([date, close]) => ({ date, close }))
        .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * ①② 歷史最大跌幅 / 此波跌幅 / 此波漲幅：ZigZag 切出所有波段，
 *   歷史最大跌幅 = 所有下跌波中跌幅最大的一波（與此波跌幅同一套切法，中途漲回 61.8% 以上就算中斷）；
 *   此波跌幅 / 此波漲幅 = 各自保留最近一段。
 * - 上漲段：自高點回檔 ≥ 10% 即結束（轉為下跌段）。
 * - 下跌段：下跌途中的中繼反彈仍算同一波下跌，直到「底部確認」才結束，底部確認條件二擇一：
 *   ① 反彈回補已跌幅度的 61.8% 以上（且 ≥ 10%）；
 *   ② 谷底之後超過 90 天沒有再破低，且已自谷底反彈 ≥ 10%。
 */
function calcWaveSegments(series) {
    if (series.length < 2) return { lastDown: null, lastUp: null, maxDown: null };
    let direction = null;
    let waveStart = series[0];
    let waveExtreme = series[0];
    let reboundPeak = series[0]; // 下跌段中，自谷底（waveExtreme）之後出現過的最高收盤
    let lastDown = null;
    let lastUp = null;
    let maxDown = null; // 所有下跌波中跌幅最大的一段（歷史最大跌幅）
    const commit = (dir, start, extreme, ongoing) => {
        const pct = dir === 'down' ? ((start.close - extreme.close) / start.close) * 100 : ((extreme.close - start.close) / start.close) * 100;
        const seg = { startDate: start.date, startPrice: start.close, extremeDate: extreme.date, extremePrice: extreme.close, pct, ongoing };
        if (dir === 'down') {
            lastDown = seg;
            if (!maxDown || seg.pct > maxDown.pct) maxDown = seg;
        } else lastUp = seg;
    };
    const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 86400000;
    for (let i = 1; i < series.length; i++) {
        const point = series[i];
        if (direction === null) {
            const chg = (point.close - waveStart.close) / waveStart.close;
            if (Math.abs(chg) >= WAVE_REVERSAL_THRESHOLD) {
                direction = chg > 0 ? 'up' : 'down';
                waveExtreme = point;
                reboundPeak = point;
            }
            continue;
        }
        if (direction === 'up') {
            if (point.close > waveExtreme.close) waveExtreme = point;
            else if ((waveExtreme.close - point.close) / waveExtreme.close >= WAVE_REVERSAL_THRESHOLD) {
                commit('up', waveStart, waveExtreme, false);
                waveStart = waveExtreme;
                direction = 'down';
                waveExtreme = point;
                reboundPeak = point;
            }
            continue;
        }
        // direction === 'down'
        if (point.close < waveExtreme.close) {
            waveExtreme = point;
            reboundPeak = point;
            continue;
        }
        if (point.close > reboundPeak.close) reboundPeak = point;
        const rebound = (point.close - waveExtreme.close) / waveExtreme.close;
        const retraceNeeded = (WAVE_DOWN_REBOUND_RETRACE_RATIO * (waveStart.close - waveExtreme.close)) / waveExtreme.close;
        const retraceConfirmed = rebound >= Math.max(WAVE_REVERSAL_THRESHOLD, retraceNeeded);
        const timeConfirmed = rebound >= WAVE_REVERSAL_THRESHOLD && daysBetween(waveExtreme.date, point.date) >= WAVE_DOWN_CONFIRM_DAYS;
        if (retraceConfirmed || timeConfirmed) {
            commit('down', waveStart, waveExtreme, false);
            waveStart = waveExtreme;
            direction = 'up';
            waveExtreme = reboundPeak;
            // 上漲段的高點可能早於當天（時間確認時），回頭用同一天重新判斷上漲段是否已回檔結束
            if (reboundPeak !== point) i--;
        }
    }
    if (direction !== null) commit(direction, waveStart, waveExtreme, true);
    return { lastDown, lastUp, maxDown };
}

/** ③ 加碼位置提示：最近一次買進價位於最大跌幅區間（谷~峰）的百分位 */
function calcLastBuyPosition(dd, holdings) {
    if (!dd) return null;
    const buys = holdings
        .filter(isBuy)
        .map((h) => ({ date: dayjs(keyOf(h.date)).format('YYYY-MM-DD'), price: Number(h.price) }))
        .filter((h) => isFinite(h.price) && h.price > 0)
        .sort((a, b) => a.date.localeCompare(b.date));
    if (!buys.length) return null;
    const lastBuy = buys[buys.length - 1];
    const range = dd.peakPrice - dd.troughPrice;
    if (range <= 0) return null;
    const percentile = Math.max(0, Math.min(100, ((lastBuy.price - dd.troughPrice) / range) * 100));
    const tier = percentile >= 66 ? 'high' : percentile >= 33 ? 'mid' : 'low';
    return { buyDate: lastBuy.date, buyPrice: lastBuy.price, percentile, tier };
}

/** 單筆賣出記錄換算 TWD：收入用賣出日匯率，成本依各來源買入日匯率 */
function convertHistoryRecordToTWD(item, getRateByDate) {
    const shares = parseFloat(item.shares) || 0;
    const price = parseFloat(item.price) || 0;
    const sellRate = getRateByDate(item.date);
    const rawRevenue = typeof item.totalRevenue === 'number' ? item.totalRevenue : price * shares;
    const revenue = rawRevenue * sellRate;
    const sources = Array.isArray(item.sources) ? item.sources : [];
    let cost;
    if (sources.length > 0) {
        cost = sources.reduce((sum, s) => sum + (parseFloat(s?.buyPrice) || 0) * (parseFloat(s?.soldShares) || 0) * getRateByDate(s?.buyDate), 0);
    } else {
        cost = (typeof item.cost === 'number' ? item.cost : 0) * sellRate;
    }
    return { date: item.date, shares, revenue, cost, profit: revenue - cost };
}

/** 市值、本金、價差週走勢（從第一筆買入當週至今；USD 市值用當週匯率、本金用買入日匯率） */
function calcTrendData(p, getRateByDate) {
    const holding = p.trade?.holding || [];
    const { weekly, daily } = p;
    if ((!weekly.length && !daily.length) || !holding.length) return null;
    const isUSD = p.currency === 'USD';
    const priceMap = {};
    const fill = (item) => {
        if (!Array.isArray(item) || item.length < 5) return;
        const close = Number(item[4]);
        if (!close) return;
        priceMap[keyOf(item[0])] = close;
    };
    weekly.forEach(fill);
    daily.forEach(fill);

    const buyRecords = holding
        .map((h) => ({ date: dayjs(keyOf(h.date)).format('YYYY-MM-DD'), shares: Number(h.shares) || 0, price: Number(h.price) || 0 }))
        .filter((h) => h.shares > 0)
        .sort((a, b) => a.date.localeCompare(b.date));
    if (!buyRecords.length) return null;
    // 先換算好每筆本金（USD 用買入日匯率）
    buyRecords.forEach((b) => (b.cost = isUSD ? b.shares * b.price * getRateByDate(b.date) : b.shares * b.price));

    const first = dayjs(buyRecords[0].date);
    let weekStart = first.subtract(first.day() === 0 ? 6 : first.day() - 1, 'day');
    const today = dayjs();
    const todayMonday = today.subtract(today.day() === 0 ? 6 : today.day() - 1, 'day');
    const weeks = [];
    while (!weekStart.isAfter(todayMonday)) {
        weeks.push(weekStart.format('YYYY-MM-DD'));
        weekStart = weekStart.add(7, 'day');
    }
    const todayStr = today.format('YYYY-MM-DD');
    if (weeks[weeks.length - 1] !== todayStr) weeks.push(todayStr);

    const labels = [];
    const marketValueTrend = [];
    const principalTrend = [];
    const priceDiffTrend = [];
    for (const week of weeks) {
        let weekClose = null;
        for (let i = 0; i <= 7; i++) {
            const k = dayjs(week).subtract(i, 'day').format('YYYY-MM-DD');
            if (priceMap[k] !== undefined) {
                weekClose = priceMap[k];
                break;
            }
        }
        if (weekClose === null) continue;
        let totalShares = 0;
        let totalCost = 0;
        for (const b of buyRecords) {
            if (b.date <= week) {
                totalShares += b.shares;
                totalCost += b.cost;
            }
        }
        if (totalShares <= 0) continue;
        const rawMv = totalShares * weekClose;
        const mv = Math.round(isUSD ? rawMv * getRateByDate(week) : rawMv);
        const principal = Math.round(totalCost);
        labels.push(week);
        marketValueTrend.push(mv);
        principalTrend.push(principal);
        priceDiffTrend.push(mv - principal);
    }
    return labels.length ? { labels, marketValueTrend, principalTrend, priceDiffTrend } : null;
}

/** 近 4 年股價，每月取最後一點；日線補當月最新收盤 */
function calcWeeklyPriceData(weekly, daily) {
    if (!weekly.length && !daily.length) return [];
    const fourYearsAgo = dayjs().subtract(4, 'year');
    const monthlyMap = {};
    weekly
        .filter((item) => Array.isArray(item) && item.length >= 5)
        .map((item) => {
            const date = dayjs(keyOf(item[0]));
            return { date: date.format('YYYY-MM-DD'), price: Number(item[4]), yearMonth: date.format('YYYY-MM') };
        })
        .filter((item) => dayjs(item.date).isAfter(fourYearsAgo) && item.price)
        .sort((a, b) => a.date.localeCompare(b.date))
        .forEach((item) => (monthlyMap[item.yearMonth] = item));
    let latest = null;
    for (const item of daily) {
        if (!Array.isArray(item) || item.length < 5) continue;
        const key = keyOf(item[0]);
        const close = Number(item[4]);
        if (!close) continue;
        if (!latest || key >= latest.date) latest = { date: key, price: close, yearMonth: key.slice(0, 7) };
    }
    if (latest) monthlyMap[latest.yearMonth] = latest;
    return Object.values(monthlyMap).sort((a, b) => a.date.localeCompare(b.date));
}

/** 每次買進後的平均成本 */
function calcAvgCostLine(holdings) {
    const buys = holdings.filter(isBuy).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    let totalShares = 0;
    let totalCost = 0;
    const pts = [];
    buys.forEach((item) => {
        const shares = Number(item.shares) || 0;
        const price = Number(item.price) || 0;
        if (shares > 0) {
            totalShares += shares;
            totalCost += shares * price;
            pts.push({ date: dayjs(keyOf(item.date)).format('YYYY-MM-DD'), avgCost: totalCost / totalShares });
        }
    });
    return pts;
}

function compute(p) {
    const trade = p.trade || {};
    const hs = trade.holdingStats || {};
    const holdings = trade.holding || [];
    const history = trade.priceDiffHistory || [];
    const getRateByDate = createRateLookup(p.currency, p.usdDailyData, p.usdWeeklyData);

    const series = fullPriceSeries(p.weekly, p.daily);
    const waves = calcWaveSegments(series);
    const dd = waves.maxDown && {
        peakDate: waves.maxDown.startDate,
        peakPrice: waves.maxDown.startPrice,
        troughDate: waves.maxDown.extremeDate,
        troughPrice: waves.maxDown.extremePrice,
        drawdownPct: waves.maxDown.pct,
    };
    const lastBuy = calcLastBuyPosition(dd, holdings);
    const fmtWave = (seg) =>
        seg && {
            ongoing: seg.ongoing,
            pct: seg.pct.toFixed(1),
            startDate: seg.startDate,
            startPrice: formatPrice(seg.startPrice),
            extremeDate: seg.extremeDate,
            extremePrice: formatPrice(seg.extremePrice),
        };

    const shares = Number(hs.totalShares);
    const m = {
        hasPos: isFinite(shares) && shares > 0,
        hasHist: history.length > 0,
        maxDD: dd && {
            pct: dd.drawdownPct.toFixed(1),
            peakDate: dd.peakDate,
            peakPrice: formatPrice(dd.peakPrice),
            troughDate: dd.troughDate,
            troughPrice: formatPrice(dd.troughPrice),
        },
        lastDown: fmtWave(waves.lastDown),
        lastUp: fmtWave(waves.lastUp),
        lastBuy: lastBuy && {
            buyDate: lastBuy.buyDate,
            buyPrice: formatPrice(lastBuy.buyPrice),
            percentile: lastBuy.percentile.toFixed(0),
            ...BUY_POSITION_TIER_META[lastBuy.tier],
        },
    };

    // 持倉統計
    const rate = hs.returnRate;
    const profit = hs.profit;
    m.stats = {
        returnRate: typeof rate === 'number' ? `${rate.toFixed(2)}%` : '-',
        returnRateClass: typeof rate === 'number' ? (rate >= 0 ? 'positive' : 'negative') : '',
        profit: typeof profit === 'number' ? yuan(`${profit >= 0 ? '+' : ''}${profit.toLocaleString()}`) : '-',
        profitClass: typeof profit === 'number' ? (profit >= 0 ? 'positive' : 'negative') : '',
        avgCost: typeof hs.avgCostPrice === 'number' && isFinite(hs.avgCostPrice) ? formatPrice(hs.avgCostPrice) : '-',
        lastPrice: typeof hs.lastPrice === 'number' ? `${hs.lastPrice}` : '-',
        totalCost: hs.totalCost ? yuan(hs.totalCost.toLocaleString()) : '-',
        marketValue: typeof hs.marketValue === 'number' ? yuan(hs.marketValue.toLocaleString()) : '-',
        totalShares: hs.totalShares ? shareText(fmtShares(hs.totalShares)) : '-',
    };

    // 買進明細（日期新到舊，逐筆報酬率 = (現價 - 買價) / 買價）
    const currentPrice = Number(hs.lastPrice);
    m.tableData = [...holdings]
        .filter(isBuy)
        .sort((a, b) => String(b.date).replace(/-/g, '').localeCompare(String(a.date).replace(/-/g, '')))
        .map((item) => {
            const buyPrice = Number(item.price);
            const rv = buyPrice > 0 && currentPrice > 0 ? ((currentPrice - buyPrice) / buyPrice) * 100 : null;
            return {
                date: dayjs(keyOf(item.date)).format('YYYY-MM-DD'),
                price: isFinite(buyPrice) ? formatPrice(buyPrice) : '-',
                shares: isFinite(Number(item.shares)) ? fmtShares(item.shares) : '-',
                rate: rv === null ? '-' : `${rv >= 0 ? '+' : ''}${rv.toFixed(2)}%`,
                rateClass: rv === null ? '' : rv >= 0 ? 'positive' : 'negative',
            };
        });

    // 賣出記錄（換算 TWD）
    if (history.length) {
        const recs = history.map((it) => convertHistoryRecordToTWD(it, getRateByDate));
        const tShares = recs.reduce((s, r) => s + r.shares, 0);
        const tCost = recs.reduce((s, r) => s + r.cost, 0);
        const tRev = recs.reduce((s, r) => s + r.revenue, 0);
        const pf = tRev - tCost;
        const rr = tCost > 0 ? (pf / tCost) * 100 : 0;
        m.historyStats = {
            profit: yuan(`${pf >= 0 ? '+' : ''}${Math.round(pf).toLocaleString()}`),
            profitClass: pf >= 0 ? 'positive' : 'negative',
            returnRate: `${rr.toFixed(2)}%`,
            returnRateClass: rr >= 0 ? 'positive' : 'negative',
            totalCost: yuan(Math.round(tCost).toLocaleString()),
            totalRevenue: yuan(Math.round(tRev).toLocaleString()),
            totalShares: shareText(fmtShares(tShares)),
        };
        const sorted = history
            .filter((it) => it.date)
            .map((it) => convertHistoryRecordToTWD(it, getRateByDate))
            .sort((a, b) => String(a.date).localeCompare(String(b.date)));
        const ht = { labels: [], marketValueTrend: [], principalTrend: [], priceDiffTrend: [] };
        let cMV = 0;
        let cP = 0;
        let cD = 0;
        for (const r of sorted) {
            cMV += r.revenue;
            cP += r.cost;
            cD += r.profit;
            ht.labels.push(dayjs(keyOf(r.date)).format('YYYY-MM-DD'));
            ht.marketValueTrend.push(Math.round(cMV));
            ht.principalTrend.push(Math.round(cP));
            ht.priceDiffTrend.push(Math.round(cD));
        }
        m.historyTrend = ht.labels.length ? ht : null;
    } else {
        m.historyStats = { profit: '-', profitClass: '', returnRate: '-', returnRateClass: '', totalCost: '-', totalRevenue: '-', totalShares: '-' };
        m.historyTrend = null;
    }
    m.historyTable = [...history]
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .map((item) => {
            const { profit: pf } = convertHistoryRecordToTWD(item, getRateByDate);
            return {
                date: item.date ? dayjs(keyOf(item.date)).format('YYYY-MM-DD') : '-',
                price: isFinite(Number(item.price)) ? formatPrice(Number(item.price)) : '-',
                shares: isFinite(Number(item.shares)) ? fmtShares(item.shares) : '-',
                profit: `${pf >= 0 ? '+' : ''}${Math.round(pf).toLocaleString()}`,
                profitClass: pf >= 0 ? 'positive' : 'negative',
            };
        });

    m.trendData = calcTrendData(p, getRateByDate);
    m.weeklyPriceData = calcWeeklyPriceData(p.weekly, p.daily);
    m.avgCostLine = calcAvgCostLine(holdings);
    return m;
}

/* ==================== 畫面 ==================== */
const SERIES = [
    { key: 'mv', label: '市值', color: '#ff9800', bg: 'rgba(255,152,0,0.12)', cls: 'market-value-label', field: 'marketValueTrend' },
    { key: 'p', label: '本金', color: '#66bb6a', bg: 'rgba(102,187,106,0.10)', cls: 'principal-label', field: 'principalTrend' },
    { key: 'd', label: '價差', color: '#4fc3f7', bg: 'rgba(79,195,247,0.12)', cls: 'price-diff-label', field: 'priceDiffTrend' },
];
// Vant Checkbox（圓形，勾選時填滿 checked-color）
const checkboxes = (group, show) =>
    `<div class="trend-radio-group">${SERIES.map(
        (s) =>
            `<label class="hold-cb" style="--cb:${s.color}"><input type="checkbox" data-cb="${group}:${s.key}"${show[s.key] ? ' checked' : ''}><span class="hold-cb-icon"></span><span class="hold-cb-label"><span class="trend-label ${s.cls}">${t(s.label)}</span></span></label>`
    ).join('')}</div>`;

function waveHtml(m) {
    const card = (label, value, cls, sub) =>
        `<div class="wave-card"><div class="wave-card-top"><span class="wave-card-label">${label}</span><span class="wave-card-value ${cls}">${value}</span></div><div class="wave-card-sub">${sub}</div></div>`;
    const seg = (w) => `${esc(w.startDate)}（${w.startPrice}） → ${esc(w.extremeDate)}（${w.extremePrice}）`;
    const tag = (w) => (w.ongoing ? `<span class="wave-ongoing-tag">${t('（進行中）')}</span>` : '');
    const cards = [];
    if (m.maxDD) cards.push(card(t('歷史最大跌幅'), `-${m.maxDD.pct}%`, 'negative', `${esc(m.maxDD.peakDate)}（${m.maxDD.peakPrice}） → ${esc(m.maxDD.troughDate)}（${m.maxDD.troughPrice}）`));
    if (m.lastDown) cards.push(card(`${t('此波跌幅')}${tag(m.lastDown)}`, `-${m.lastDown.pct}%`, 'negative', seg(m.lastDown)));
    if (m.lastUp) cards.push(card(`${t('此波漲幅')}${tag(m.lastUp)}`, `+${m.lastUp.pct}%`, 'positive', seg(m.lastUp)));
    if (m.lastBuy)
        cards.push(
            card(t('加碼位置提示'), t(m.lastBuy.label), `tier-badge ${m.lastBuy.class}`, t('最近一次買進 {date}（{price}） ── 位於歷史最大跌幅區間第 {pct} 百分位', { date: esc(m.lastBuy.buyDate), price: m.lastBuy.buyPrice, pct: m.lastBuy.percentile }))
        );
    return `<div class="wave-analysis-section"><div class="wave-section-title">${t('波段分析')}</div><div class="wave-cards">${cards.join('')}</div></div>`;
}

const statCell = (label, value) => `<div class="stats-cell"><span class="sc-label">${label}</span><span class="sc-value">${value}</span></div>`;
const highlight = (label, value, cls) => `<div class="stats-highlight-card ${cls}"><span class="shc-label">${label}</span><span class="shc-value">${value}</span></div>`;

function currentHtml(m, ui) {
    const s = m.stats;
    const rows = m.tableData
        .map(
            (r, i) => `<div class="table-row${i % 2 === 0 ? ' row-even' : ''}">
              <span class="td-date">${r.date}</span>
              <span class="td-action"><span class="action-badge action-buy">${t('買')}</span></span>
              <span class="td-val">${r.price}${r.price !== '-' ? `<span class="unit-text"> ${t('元')}</span>` : ''}</span>
              <span class="td-val">${r.shares}${r.shares !== '-' ? `<span class="unit-text"> ${t('股')}</span>` : ''}</span>
              <span class="td-val td-rate ${r.rateClass}">${decimalText(r.rate)}</span>
            </div>`
        )
        .join('');
    return `
      <div class="hold-charts">
        ${
            m.trendData
                ? `<div class="trend-chart-section">
            <div class="trend-chart-header">
              <span class="trend-chart-title">${t('市值、本金、價差走勢')}<span class="trend-date-range"></span></span>
              ${checkboxes('trend', ui.trend)}
            </div>
            <div class="trend-chart-canvas-wrap" data-trend-wrap><canvas data-chart="trend"></canvas></div>
          </div>`
                : ''
        }
        <div class="chart-section chart-sticky"><div class="cost-canvas-wrap"><canvas data-chart="cost"></canvas></div></div>
      </div>
      <div class="stats-section">
        <div class="stats-highlight-row">${highlight(t('報酬率'), s.returnRate, s.returnRateClass)}${highlight(t('損益'), s.profit, s.profitClass)}</div>
        <div class="stats-grid">
          ${statCell(t('成本價'), s.avgCost)}${statCell(t('現價'), s.lastPrice)}${statCell(t('本金'), s.totalCost)}${statCell(t('市值'), s.marketValue)}${statCell(t('累積股數'), s.totalShares)}
        </div>
      </div>
      <div class="table-section holding-table">
        <div class="table-header-row"><span class="th-date">${t('日期')}</span><span class="th-action">${t('買/賣')}</span><span class="th-val">${t('價格')}</span><span class="th-val">${t('股數')}</span><span class="th-val th-rate">${t('報酬率')}</span></div>
        <div class="table-body">${rows || `<div class="no-data">${t('暫無資料')}</div>`}</div>
      </div>`;
}

function historyHtml(m, ui) {
    const h = m.historyStats;
    const rows = m.historyTable
        .map(
            (r, i) => `<div class="table-row${i % 2 === 0 ? ' row-even' : ''}">
              <span class="td-date">${r.date}</span>
              <span class="td-val">${r.price}<span class="unit-text"> ${t('元')}</span></span>
              <span class="td-val">${r.shares}<span class="unit-text"> ${t('股')}</span></span>
              <span class="td-val ${r.profitClass}">${r.profit}</span>
            </div>`
        )
        .join('');
    return `<div class="history-view">
      <div class="stats-section">
        <div class="stats-highlight-row">${highlight(t('已實現損益'), h.profit, h.profitClass)}${highlight(t('報酬率'), h.returnRate, h.returnRateClass)}</div>
        <div class="stats-grid">${statCell(t('總成本'), h.totalCost)}${statCell(t('總收入'), h.totalRevenue)}${statCell(t('已賣股數'), h.totalShares)}</div>
      </div>
      ${
          m.historyTrend
              ? `<div class="trend-chart-section">
          <div class="trend-chart-header"><span class="trend-chart-title">${t('累計市值、本金、價差趨勢')}</span>${checkboxes('hist', ui.hist)}</div>
          <div class="trend-chart-canvas-wrap"><canvas data-chart="hist"></canvas></div>
        </div>`
              : ''
      }
      <div class="table-section">
        <div class="table-header-row hist-header-row"><span class="th-date">${t('日期')}</span><span class="th-val">${t('賣價')}</span><span class="th-val">${t('股數')}</span><span class="th-val">${t('損益')}</span></div>
        <div class="table-body">${rows || `<div class="no-data">${t('暫無賣出記錄')}</div>`}</div>
      </div>
    </div>`;
}

function pageHtml(m, ui) {
    const mode = ui.mode;
    return `${
        m.hasHist
            ? `<div class="holding-view-toggle">
          <button type="button" class="hvt-btn${mode === 'current' ? ' active' : ''}" data-mode="current"${m.hasPos ? '' : ' disabled'}>${t('目前持倉')}</button>
          <button type="button" class="hvt-btn${mode === 'history' ? ' active' : ''}" data-mode="history">${t('賣出記錄')}</button>
        </div>`
            : ''
    }
    <div class="scrollable-content">
      ${mode === 'current' && m.maxDD ? waveHtml(m) : ''}
      ${
          mode === 'current'
              ? m.hasPos
                  ? currentHtml(m, ui)
                  : `<div class="empty-holding-state"><div class="empty-holding-title">${t('目前無持倉')}</div><div class="empty-holding-desc">${t('尚未建立可顯示的持倉成本、市值與買進明細。')}</div></div>`
              : ''
      }
      ${mode === 'history' ? historyHtml(m, ui) : ''}
    </div>`;
}

/* ==================== Chart.js 設定 ==================== */
function trendTooltip(dark) {
    return {
        backgroundColor: dark ? 'rgba(30,30,30,0.95)' : 'rgba(255,255,255,0.95)',
        titleColor: dark ? '#fff' : '#333',
        bodyColor: dark ? '#ccc' : '#555',
        borderColor: dark ? '#555' : '#ddd',
        borderWidth: 1,
        callbacks: {
            title: (items) => {
                const d = dayjs(items[0]?.parsed?.x);
                return d.isValid() ? d.format('YYYY/M/D') : '';
            },
            label: (c) => `${c.dataset.label}: ${t('{n} 元', { n: c.parsed.y.toLocaleString('zh-TW') })}`,
        },
    };
}
function trendDatasets(data, show, pointRadius, pointHoverRadius) {
    return SERIES.filter((s) => show[s.key]).map((s) => ({
        label: t(s.label),
        data: data.labels.map((x, i) => ({ x, y: data[s.field][i] })),
        borderColor: s.color,
        backgroundColor: s.bg,
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointRadius,
        pointHoverRadius,
        yAxisID: 'y',
    }));
}
function trendXAxis(count, tickColor) {
    const xUnit = count > 104 ? 'year' : 'month';
    return {
        type: 'time',
        bounds: 'data',
        offset: false,
        time: { unit: xUnit, stepSize: 1 },
        ticks: { color: tickColor, maxRotation: 0, autoSkip: xUnit === 'year', font: { size: 11 }, callback: xUnit === 'year' ? formatYearTick : formatMonthTick },
        grid: { display: false },
    };
}

/* ==================== 主程式 ==================== */
const TREND_MIN_VISIBLE = 8;
const TREND_MAX_VISIBLE = 520;

async function render(body, api, stockId, opts) {
    const root = document.createElement('div');
    root.className = `ikx-hold${api.embedded ? ' is-embedded' : ''}`;
    root.innerHTML = `<div class="no-data hold-loading">${t('載入中…')}</div>`;
    body.appendChild(root);

    const ui = {
        mode: 'current',
        trend: { mv: true, p: true, d: true },
        hist: { mv: true, p: true, d: true },
        visibleCount: window.innerWidth >= 768 ? 156 : 26,
        pan: 0,
    };
    const charts = { trend: null, cost: null, hist: null };
    let m = null;
    let sig = '';
    let alive = true;
    let Chart = null;

    async function loadProps() {
        const st = await store.getIkdxStock(stockId);
        if (!st) return null;
        const currency = st.currency || (String(st.type || '').startsWith('us_') ? 'USD' : 'TWD');
        const usdDailyData = currency === 'USD' ? (await store.fetchUsdDaily().catch(() => [])) || [] : [];
        return {
            trade: st.trade || {},
            stockName: st.name,
            weekly: st.data?.weekly || [],
            daily: st.data?.daily || [],
            currency,
            usdDailyData,
            // USD 日線已是完整歷史，週線只是 fallback，不另外抓
            usdWeeklyData: [],
        };
    }

    function destroyCharts() {
        for (const k of Object.keys(charts)) {
            charts[k]?.destroy();
            charts[k] = null;
        }
    }

    // ---- 市值/本金/價差走勢（可見視窗） ----
    const trendMaxOffset = () => Math.max(0, (m?.trendData?.labels?.length ?? 0) - ui.visibleCount);
    function visibleTrend() {
        const data = m?.trendData;
        if (!data) return null;
        const end = data.labels.length - ui.pan;
        const start = Math.max(0, end - ui.visibleCount);
        const labels = data.labels.slice(start, end);
        if (!labels.length) return null;
        return {
            labels,
            marketValueTrend: data.marketValueTrend.slice(start, end),
            principalTrend: data.principalTrend.slice(start, end),
            priceDiffTrend: data.priceDiffTrend.slice(start, end),
        };
    }
    function updateTrendRange(vd) {
        const el = root.querySelector('.trend-date-range');
        if (!el) return;
        const fmt = (d) => dayjs(d).format('YYYY/MM');
        el.textContent = vd?.labels?.length ? `${fmt(vd.labels[0])} ~ ${fmt(vd.labels[vd.labels.length - 1])}` : '';
    }
    function renderTrendChart() {
        charts.trend?.destroy();
        charts.trend = null;
        const canvas = root.querySelector('canvas[data-chart="trend"]');
        const vd = visibleTrend();
        updateTrendRange(vd);
        if (!m?.hasPos || !canvas || !vd) return;
        const dark = isDark();
        charts.trend = new Chart(canvas, {
            type: 'line',
            data: { datasets: trendDatasets(vd, ui.trend, 0, 4) },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: { legend: { display: false }, datalabels: { display: false }, tooltip: trendTooltip(dark) },
                scales: {
                    x: trendXAxis(vd.labels.length, dark ? '#888' : '#666'),
                    y: {
                        beginAtZero: true,
                        ticks: { color: dark ? '#888' : '#666', font: { size: 11 }, callback: wanTick },
                        grid: { color: dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)' },
                    },
                },
            },
        });
    }
    // 平移 / 縮放時只換資料，不重建圖（避免每一格都重跑進場動畫）
    let trendRaf = 0;
    function scheduleTrendUpdate() {
        if (trendRaf) return;
        trendRaf = requestAnimationFrame(() => {
            trendRaf = 0;
            const c = charts.trend;
            const vd = visibleTrend();
            if (!c || !vd) return renderTrendChart();
            updateTrendRange(vd);
            c.data.datasets = trendDatasets(vd, ui.trend, 0, 4);
            c.options.scales.x = trendXAxis(vd.labels.length, isDark() ? '#888' : '#666');
            c.update('none');
        });
    }
    const setPan = (v) => {
        const nv = Math.max(0, Math.min(trendMaxOffset(), v));
        if (nv === ui.pan) return;
        ui.pan = nv;
        scheduleTrendUpdate();
    };

    // 觸控平移 + 雙指縮放
    let touchStartX = 0;
    let touchStartOffset = 0;
    let pinchStartDist = 0;
    let pinchStartCount = 0;
    const dist = (t) => Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY);
    function onTouchStart(e) {
        if (e.touches.length === 2) {
            pinchStartDist = dist(e.touches);
            pinchStartCount = ui.visibleCount;
            return;
        }
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartOffset = ui.pan;
    }
    function onTouchMove(e) {
        e.preventDefault();
        if (e.touches.length === 2) {
            if (pinchStartDist === 0) return;
            const newCount = Math.round(pinchStartCount * (pinchStartDist / dist(e.touches)));
            const maxCount = Math.min(TREND_MAX_VISIBLE, m?.trendData?.labels?.length ?? TREND_MAX_VISIBLE);
            const nc = Math.max(TREND_MIN_VISIBLE, Math.min(maxCount, newCount));
            if (nc !== ui.visibleCount) {
                ui.visibleCount = nc;
                scheduleTrendUpdate();
            }
            return;
        }
        if (e.touches.length !== 1) return;
        // 每 6px 對應 1 週
        setPan(touchStartOffset - Math.round((touchStartX - e.touches[0].clientX) / 6));
    }
    const onTouchEnd = () => (pinchStartDist = 0);
    // 滑鼠拖曳平移
    let dragging = false;
    let dragStartX = 0;
    let dragStartOffset = 0;
    function onDocMouseMove(e) {
        if (!dragging) return;
        setPan(dragStartOffset - Math.round((dragStartX - e.clientX) / 6));
    }
    function onDocMouseUp() {
        dragging = false;
        document.removeEventListener('mousemove', onDocMouseMove);
        document.removeEventListener('mouseup', onDocMouseUp);
    }
    function onMouseDown(e) {
        if (e.button !== 0) return;
        dragging = true;
        dragStartX = e.clientX;
        dragStartOffset = ui.pan;
        document.addEventListener('mousemove', onDocMouseMove);
        document.addEventListener('mouseup', onDocMouseUp);
    }

    // ---- 歷史賣出 累計走勢 ----
    function renderHistoryTrendChart() {
        charts.hist?.destroy();
        charts.hist = null;
        const canvas = root.querySelector('canvas[data-chart="hist"]');
        const data = m?.historyTrend;
        if (!canvas || !data) return;
        const dark = isDark();
        const tickColor = dark ? '#888' : '#666';
        charts.hist = new Chart(canvas, {
            type: 'line',
            data: { datasets: trendDatasets(data, ui.hist, 3, 5) },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: { legend: { display: false }, datalabels: { display: false }, tooltip: trendTooltip(dark) },
                scales: {
                    x: {
                        type: 'time',
                        bounds: 'data',
                        time: { unit: 'month' },
                        ticks: { color: tickColor, maxRotation: 0, autoSkip: true, font: { size: 11 }, callback: formatMonthTick },
                        grid: { display: false },
                    },
                    y: {
                        beginAtZero: true,
                        ticks: { color: tickColor, font: { size: 11 }, callback: wanTick },
                        grid: { color: dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)' },
                    },
                },
            },
        });
    }

    // ---- 成本 / 股價圖 ----
    function renderCostChart() {
        charts.cost?.destroy();
        charts.cost = null;
        const canvas = root.querySelector('canvas[data-chart="cost"]');
        if (!m?.hasPos || !canvas) return;
        const weeklyData = m.weeklyPriceData;
        if (!weeklyData.length) {
            console.warn('[holding] 無 weekly 資料，無法繪製圖表');
            return;
        }
        const dark = isDark();
        const labels = weeklyData.map((p) => p.date);
        const priceData = weeklyData.map((p) => ({ x: p.date, y: p.price }));
        // 成本線以買進日為節點（階梯），最後補一點延伸到最新日期
        const costPoints = m.avgCostLine;
        const costSeries = costPoints.map((pt) => ({ x: pt.date, y: pt.avgCost, isBuy: true }));
        if (costPoints.length > 0) {
            const lastLabel = labels[labels.length - 1];
            const lastCost = costPoints[costPoints.length - 1];
            if (lastLabel && lastLabel > lastCost.date) costSeries.push({ x: lastLabel, y: lastCost.avgCost });
        }
        const fg = dark ? '#fff' : '#666';
        charts.cost = new Chart(canvas, {
            type: 'line',
            data: {
                datasets: [
                    {
                        label: t('股價'),
                        data: priceData,
                        borderColor: dark ? 'rgba(255,255,255,0.75)' : 'rgba(100,100,100,0.65)',
                        backgroundColor: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                        fill: false,
                        tension: 0.4,
                        pointRadius: 0,
                        borderWidth: 2,
                        yAxisID: 'y',
                    },
                    costPoints.length > 0
                        ? {
                              label: t('平均成本'),
                              data: costSeries,
                              borderColor: '#409eff',
                              backgroundColor: 'rgba(64,158,255,0.25)',
                              fill: true,
                              tension: 0,
                              stepped: 'before',
                              pointRadius: (c) => (c.raw?.isBuy ? 1.5 : 0),
                              pointBackgroundColor: '#409eff',
                              pointBorderWidth: 0,
                              borderWidth: 2,
                              yAxisID: 'y',
                          }
                        : null,
                ].filter(Boolean),
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: true, position: 'top', labels: { color: dark ? '#fff' : '#333', font: { size: 12 }, boxWidth: 12, padding: 4 } },
                    datalabels: { display: false },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        enabled: true,
                        backgroundColor: dark ? 'rgba(0,0,0,0.9)' : 'rgba(255,255,255,0.95)',
                        titleColor: dark ? '#fff' : '#333',
                        bodyColor: dark ? '#ccc' : '#555',
                        borderColor: dark ? '#555' : '#ddd',
                        borderWidth: 1,
                        padding: 8,
                        callbacks: {
                            title: (c) => dayjs(c[0]?.parsed?.x).format('YYYY-MM-DD'),
                            label: (c) => `${c.dataset.label}: ${t('{n} 元', { n: c.parsed.y?.toFixed(2) })}`,
                        },
                    },
                },
                elements: { point: { radius: 0, hitRadius: 10, hoverRadius: 4 } },
                scales: {
                    x: {
                        type: 'time',
                        bounds: 'data',
                        offset: false,
                        time: { unit: 'year', stepSize: 1 },
                        ticks: { color: fg, font: { size: 12 }, maxRotation: 0, autoSkip: false, callback: formatYearTick },
                        grid: { display: false },
                    },
                    y: {
                        beginAtZero: false,
                        ticks: { color: fg, font: { size: 12 } },
                        grid: { color: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' },
                    },
                },
            },
        });
    }

    function drawCharts() {
        if (ui.mode === 'current' && m.hasPos) {
            renderCostChart();
            renderTrendChart();
        } else if (ui.mode === 'history') renderHistoryTrendChart();
    }

    function paint() {
        const oldSc = root.querySelector('.scrollable-content');
        const scrollTop = oldSc?.scrollTop || 0;
        const bodyTop = body.scrollTop;
        destroyCharts();
        root.innerHTML = pageHtml(m, ui);
        const wrap = root.querySelector('[data-trend-wrap]');
        if (wrap) {
            wrap.addEventListener('touchstart', onTouchStart, { passive: true });
            wrap.addEventListener('touchmove', onTouchMove, { passive: false });
            wrap.addEventListener('touchend', onTouchEnd, { passive: true });
            wrap.addEventListener('mousedown', onMouseDown);
        }
        drawCharts();
        const sc = root.querySelector('.scrollable-content');
        if (sc && scrollTop) sc.scrollTop = scrollTop;
        if (bodyTop) body.scrollTop = bodyTop;
    }

    // 有/無持倉、有/無賣出記錄 → 決定目前/賣出記錄模式（同 iKDx watch）
    function syncMode() {
        if (!m.hasPos && m.hasHist) ui.mode = 'history';
        else if (m.hasPos && ui.mode === 'history' && !m.hasHist) ui.mode = 'current';
        else if (!m.hasHist) ui.mode = 'current';
    }

    async function refresh() {
        const p = await loadProps();
        if (!alive) return;
        if (!p) {
            destroyCharts();
            root.innerHTML = `<div class="no-data hold-loading">${t('找不到這檔股票')}</div>`;
            return;
        }
        const last = p.daily[p.daily.length - 1];
        const nsig = JSON.stringify([p.trade.holding, p.trade.priceDiffHistory, p.trade.holdingStats, p.weekly.length, last, p.currency, p.usdDailyData.length]);
        if (nsig === sig) return;
        const firstPaint = !sig;
        sig = nsig;
        m = compute(p);
        const prevMax = trendMaxOffset();
        if (ui.pan > prevMax) ui.pan = prevMax;
        if (firstPaint) {
            ui.mode = 'current';
            syncMode();
        } else syncMode();
        paint();
    }

    root.addEventListener('click', (e) => {
        const b = e.target.closest('.hvt-btn');
        if (!b || b.disabled) return;
        if (ui.mode === b.dataset.mode) return;
        ui.mode = b.dataset.mode;
        paint();
    });
    root.addEventListener('change', (e) => {
        const k = e.target?.dataset?.cb;
        if (!k) return;
        const [group, key] = k.split(':');
        ui[group][key] = e.target.checked;
        if (group === 'trend') renderTrendChart();
        else renderHistoryTrendChart();
    });

    ({ Chart } = await loadChart());
    await refresh();

    // 交易編輯 / 報價更新後重畫（內容沒變就略過）
    let timer = 0;
    const off = store.on((id) => {
        if (id !== stockId) return;
        clearTimeout(timer);
        timer = setTimeout(() => refresh().catch((e) => console.warn('[holding] 更新失敗', e)), 250);
    });

    return () => {
        alive = false;
        off();
        clearTimeout(timer);
        if (trendRaf) cancelAnimationFrame(trendRaf);
        onDocMouseUp();
        destroyCharts();
    };
}
