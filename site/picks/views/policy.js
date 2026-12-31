/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 移植 iKDx SheetStockPolicy.vue（投資策略）：持有策略、買進 / 賣出策略、目前策略試算、最佳策略計算
// 手機照 iKDx 的 ActionSheet；電腦（容器 ≥720px）持有策略在上、買賣策略並排、試算與最佳策略並排
import { openView, embedView, useCss } from './shell.js';
import * as store from '../store.js';
import { esc, toast, tn, t } from '../util.js';
import { createSimpleTab } from './policy-simple.js';
import { createCustomTab } from './policy-custom.js';

useCss('./policy.css');

// 操作方式選項
const OPERATION_OPTIONS = [
    { value: '', label: '無', colorClass: 'op-none' },
    { value: 'long', label: '長存', colorClass: 'op-long' },
    { value: 'half', label: '半存', colorClass: 'op-half' },
    { value: 'trade', label: '賺差', colorClass: 'op-trade' },
];

// 交易頻率選項（以年化次數衡量）
const FREQ_OPTIONS = [
    { value: 'low', label: '低頻', colorClass: 'freq-low' },
    { value: 'mid', label: '中頻', colorClass: 'freq-mid' },
    { value: 'high', label: '高頻', colorClass: 'freq-high' },
];
// 每個頻率的預設年化次數範圍（次/年，硬性頻率帶）
const FREQ_DEFAULTS = {
    low: { buyMin: 0.5, buyMax: 2, sellMin: 0.5, sellMax: 1 },
    mid: { buyMin: 1.5, buyMax: 5, sellMin: 0.8, sellMax: 4 },
    high: { buyMin: 2, buyMax: null, sellMin: 1, sellMax: null },
};
const DEFAULT_TRADE_FREQ = 'high';

const RATIO_OPTIONS = [
    ['1', '全部 (100%)'],
    ['0.5', '1/2 (50%)'],
    ['0.33', '1/3 (33%)'],
    ['0.25', '1/4 (25%)'],
    ['0.2', '1/5 (20%)'],
    ['0.16', '1/6 (16%)'],
    ['0.1', '1/10 (10%)'],
    ['0', '0 (0%)'],
];

// 買進策略選項（按優先順序排列：KD黃金交叉 → KD W底 → 前買價跌超過 → 其他）
const BUY_OPTIONS = [
    { value: 'kd_gold', label: '週 KD 黃金交叉', default_limit: 40, default_limit_desc: '以下', limit_type: 'kd' },
    { value: 'kd_w', label: '週 KD 形成 W 底', default_limit: 2, default_limit_desc: '個以上', limit_type: 'count' },
    { value: 'previous_buy_down', label: '搭配 前買價跌超過', default_limit: 5, default_limit_desc: '% 以上', limit_type: 'percent' },
    { value: 'kd_k_value', label: '週 KD 的 K 值', default_limit: 70, default_limit_desc: '以下', limit_type: 'kd' },
    { value: 'kd_turn_up', label: '週 KD 往上轉折', default_limit: 40, default_limit_desc: '以下', limit_type: 'kd' },
    { value: 'rsi_over_sold', label: '週 RSI 超賣', default_limit: 5, default_limit_desc: '以下', limit_type: 'rsi_low' },
    { value: 'rsi_w', label: '週 RSI 形成 W 底', default_limit: 2, default_limit_desc: '個以上', limit_type: 'count' },
    { value: 'rsi_turn_up', label: '週 RSI 往上轉折', default_limit: 10, default_limit_desc: '以下', limit_type: 'rsi_low' },
    { value: 'cost_down', label: '搭配 成本價跌超過', default_limit: 5, default_limit_desc: '% 以上', limit_type: 'percent' },
    { value: 'annual_fixed_date_buy', label: '每年固定日買', default_limit: '10/01', default_limit_desc: '買', limit_type: 'date' },
    { value: 'monthly_fixed_date_buy', label: '每月定期定額買', default_limit: 15, default_limit_desc: '日買入1單位', limit_type: 'monthly_day' },
    { value: 'ma_cross_up', label: '週收盤站上均線', default_limit: 20, default_limit_desc: '週均線', limit_type: 'ma' },
];

// 賣出策略選項（按優先順序排列：KD死亡交叉 → RSI超買 → 絕對正報酬 → 前賣價漲超過 → 其他）
const SELL_OPTIONS = [
    { value: 'kd_dead', label: '週 KD 死亡交叉', default_limit: 80, default_limit_desc: '以上', limit_type: 'kd' },
    { value: 'rsi_over_bought', label: '週 RSI 超買', default_limit: 95, default_limit_desc: '以上', limit_type: 'rsi_high' },
    { value: 'rsi_m', label: '週 RSI 形成 M 頭', default_limit: 2, default_limit_desc: '個以上', limit_type: 'count' },
    { value: 'earn', label: '搭配 絕對正報酬', default_limit: 0, default_limit_desc: '% 以上', limit_type: 'percent' },
    { value: 'previous_sell_up', label: '搭配 前賣價漲超過', default_limit: 5, default_limit_desc: '% 以上', limit_type: 'percent' },
    { value: 'rsi_value', label: '週 RSI 的值', default_limit: 88, default_limit_desc: '以上', limit_type: 'rsi_high' },
    { value: 'kd_turn_down', label: '週 KD 往下轉折', default_limit: 80, default_limit_desc: '以上', limit_type: 'kd' },
    { value: 'kd_m', label: '週 KD 形成 M 頭', default_limit: 2, default_limit_desc: '個以上', limit_type: 'count' },
    { value: 'rsi_turn_down', label: '週 RSI 往下轉折', default_limit: 90, default_limit_desc: '以上', limit_type: 'rsi_high' },
    { value: 'take_profit', label: '停利', default_limit: 10, default_limit_desc: '%', limit_type: 'percent' },
    { value: 'stop_loss', label: '停損', default_limit: 10, default_limit_desc: '%', limit_type: 'percent' },
    // 移動停利：limit = 從持有期間最高點回落 %，extra.activate = 獲利達多少 % 才啟動
    {
        value: 'trailing_stop',
        label: '移動停利',
        default_limit: 10,
        default_limit_desc: '% 回落',
        limit_type: 'percent',
        extra: { key: 'activate', label: '啟動', default: 10, desc: '%', limit_type: 'percent' },
    },
    { value: 'ma_cross_down', label: '週收盤跌破均線', default_limit: 20, default_limit_desc: '週均線', limit_type: 'ma' },
    { value: 'annual_fixed_date_sell', label: '每年固定日賣', default_limit: '5/01', default_limit_desc: '賣', limit_type: 'date' },
];

const optionsOf = (type) => (type === 'buy' ? BUY_OPTIONS : SELL_OPTIONS);
const getOptionLabel = (options, value) => t(options.find((o) => o.value === value)?.label || '選擇策略');
// 一筆策略的顯示名稱：自訂條件顯示自訂名稱、智能定投加註
const getItemLabel = (options, item) => {
    if (item.method === 'custom') return `🧩 ${t('自訂')}：${item.name || t('未命名')}`;
    const label = getOptionLabel(options, item.method);
    return item.method === 'monthly_fixed_date_buy' && item.multiplier ? `${label}（${t('智能')}）` : label;
};
// 一筆策略的門檻文字（名稱以外的部分），例如「40 以下」、「10 % 回落（啟動 10%）」
const getItemLimitText = (options, item, defaultDesc) => {
    if (item.method === 'custom') return '';
    let text = `${item.limit}${getOptionDesc(options, item.method, defaultDesc)}`;
    const extra = options.find((o) => o.value === item.method)?.extra;
    if (extra) text += `（${t(extra.label)} ${item[extra.key] ?? extra.default}${descText(extra.desc)}）`;
    return text;
};
const getOptionDesc = (options, value, defaultDesc) => descText(options.find((o) => o.value === value)?.default_limit_desc || defaultDesc);
// 限制值後面的說明：英文譯文開頭是字母時補一個空格（中日韓不需要）
const descText = (d) => { const s = t(d); return /^[A-Za-z]/.test(s) ? ' ' + s : s; };
// 取得未使用的策略選項（monthly_fixed_date_buy 可重複使用）
const getUnusedOption = (options, usedMethods) =>
    options.find((opt) => opt.value === 'monthly_fixed_date_buy' || !usedMethods.includes(opt.value));

// 根據 limit_type 產生對應的數值選項（由大到小顯示）
function generateLimitOptions(limitType) {
    const range = (n, from = 0, text = String) => Array.from({ length: n }, (_, i) => ({ text: text(from + i), value: from + i })).reverse();
    switch (limitType) {
        case 'kd':
            return range(101);
        case 'rsi_low':
            return range(51);
        case 'rsi_high':
            return range(51, 50);
        case 'percent':
            return range(51);
        case 'count':
            return range(5, 1);
        case 'date':
            return Array.from({ length: 12 }, (_, i) => {
                const m = `${String(i + 1).padStart(2, '0')}/01`;
                return { text: m, value: m };
            }).reverse();
        case 'monthly_day':
            return range(30, 1, (d) => t('每月 {d} 日', { d }));
        case 'ma':
            return [5, 10, 13, 20, 26, 30, 40, 52, 60, 120].map((n) => ({ text: t('{n} 週', { n }), value: n })).reverse();
        default:
            return range(101);
    }
}

// 格式化報酬率（已是百分比）
function formatRate(rate) {
    if (rate === null || rate === undefined) return '-';
    return `${rate > 0 ? '+' : ''}${Number(rate).toFixed(2)}%`;
}
// 報酬率顏色 class（紅漲綠跌）
function returnClass(rate) {
    if (rate === null || rate === undefined || rate === 0) return '';
    return rate > 0 ? 'positive' : 'negative';
}
// 格式化期間（天數 → 年月天）
function formatPeriod(days) {
    if (days === null || days === undefined) return '-';
    if (days === 0) return t('{n} 天', { n: 0 });
    const years = Math.floor(days / 365);
    const remainAfterYear = days % 365;
    const months = Math.floor(remainAfterYear / 30);
    const restDays = remainAfterYear % 30;
    const parts = [];
    if (years > 0) parts.push(t('{n} 年', { n: years }));
    if (months > 0) parts.push(t('{n} 月', { n: months }));
    if (restDays > 0 && years === 0) parts.push(t('{n} 天', { n: restDays }));
    return parts.length > 0 ? parts.join(' ') : t('{n} 天', { n: days });
}
function formatAnnualCount(count) {
    if (count === null || count === undefined || count === 0) return '-';
    return t('{n} 次/年', { n: Number(count).toFixed(2) });
}
function formatYearSpan(buyYears, sellYears) {
    const b = buyYears === null || buyYears === undefined ? '-' : t('{n} 年', { n: buyYears });
    const s = sellYears === null || sellYears === undefined ? '-' : t('{n} 年', { n: sellYears });
    return t('買 {b} / 賣 {s}', { b, s });
}

const CHECK_ICON = '<svg class="check-icon" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M4.5 12.5l4.8 4.8L19.5 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SPIN = '<i class="spin-icon" aria-hidden="true"></i>';

// ========== 選擇器（取代 Vant Picker：滾輪式單欄，取消 / 確認） ==========
const ITEM_H = 44;
const VISIBLE = 6;
function pickValue({ columns, value, title = '' }) {
    return new Promise((resolve) => {
        let done = false;
        let idx = Math.max(
            0,
            columns.findIndex((c) => String(c.value) === String(value)),
        );
        const v = openView({
            variant: 'sheet',
            size: 'sm',
            title: title || t('選擇'),
            render(body, api) {
                body.innerHTML = `<div class="ikx-pol-picker">
                  <div class="pp-toolbar"><button type="button" class="pp-cancel">${t('取消')}</button><div class="pp-title">${esc(title)}</div><button type="button" class="pp-confirm">${t('確認')}</button></div>
                  <div class="pp-columns" style="height:${ITEM_H * VISIBLE}px">
                    <div class="pp-list" tabindex="0" style="padding:${(ITEM_H * (VISIBLE - 1)) / 2}px 0">${columns
                        .map((c, i) => `<div class="pp-opt" data-i="${i}">${esc(c.text)}</div>`)
                        .join('')}</div>
                    <div class="pp-mask"></div><div class="pp-frame" style="top:${(ITEM_H * (VISIBLE - 1)) / 2}px;height:${ITEM_H}px"></div>
                  </div></div>`;
                const list = body.querySelector('.pp-list');
                const opts = [...list.children];
                const mark = () => opts.forEach((o, i) => o.classList.toggle('sel', i === idx));
                const go = (i, smooth = true) => {
                    idx = Math.max(0, Math.min(columns.length - 1, i));
                    mark();
                    list.scrollTo({ top: idx * ITEM_H, behavior: smooth ? 'smooth' : 'auto' });
                };
                list.scrollTop = idx * ITEM_H;
                mark();
                list.addEventListener(
                    'scroll',
                    () => {
                        const i = Math.max(0, Math.min(columns.length - 1, Math.round(list.scrollTop / ITEM_H)));
                        if (i !== idx) {
                            idx = i;
                            mark();
                        }
                    },
                    { passive: true },
                );
                list.addEventListener('click', (e) => {
                    const o = e.target.closest('.pp-opt');
                    if (o) go(+o.dataset.i);
                });
                const confirm = () => {
                    done = true;
                    resolve(columns[idx]?.value);
                    api.close();
                };
                list.addEventListener('keydown', (e) => {
                    if (e.key === 'ArrowDown') go(idx + 1);
                    else if (e.key === 'ArrowUp') go(idx - 1);
                    else if (e.key === 'Enter') confirm();
                    else return;
                    e.preventDefault();
                });
                body.querySelector('.pp-cancel').onclick = () => api.close();
                body.querySelector('.pp-confirm').onclick = confirm;
                requestAnimationFrame(() => list.focus({ preventScroll: true }));
            },
            onClose: () => !done && resolve(undefined),
        });
        v.el.classList.add('ikx-pol-pick');
    });
}

// ========== 最佳策略搜尋（移植 iKDx store optimizeStockPolicy） ==========
/**
 * 由粗到細的網格搜尋（步距 15 → 10 → 5 → 2 → 1），組合切 chunk 分散到 policy worker 平行運算
 * @returns {Promise<{success, best, stats, evaluated, isFrequencyFallback, message}>}
 */
async function optimizeStockPolicy(stockId, options = {}) {
    const stock = store.get(stockId);
    if (!stock) return { success: false, message: t('找不到股票') };

    const baseSettings = {
        operationType: options.baseSettings?.operationType ?? '',
        sell1_ratio: options.baseSettings?.sell1_ratio ?? 1,
        sell2_ratio: options.baseSettings?.sell2_ratio ?? 1,
    };
    const freqFilter = options.freqFilter || null;
    const star = stock.star || 0;
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
    const cancelled = typeof options.isCancelled === 'function' ? options.isCancelled : () => false;

    // 各變數允許範圍（黃金交叉 20~60、死亡交叉 ≥40 等剪枝）
    const DIMS = {
        x1: { min: 20, max: 60 }, // kd_gold 以下
        x2: { min: 20, max: 55 }, // kd_k_value 以下
        y1: { min: 40, max: 100 }, // kd_dead 以上
        y2: { min: 50, max: 98 }, // rsi_over_bought 以上
        y3: { min: 50, max: 100 }, // rsi_value 以上
    };
    const buildBuy = (x1, x2) => [
        { method: 'kd_gold', limit: x1 },
        { method: 'kd_w', limit: 2 },
        { method: 'previous_buy_down', limit: 5 },
        { method: 'kd_k_value', limit: x2 },
    ];
    const buildSell = (y1, y2, y3) => [
        { method: 'kd_dead', limit: y1 },
        { method: 'rsi_m', limit: 2 },
        { method: 'rsi_over_bought', limit: y2 },
        { method: 'rsi_value', limit: y3 },
        { method: 'earn', limit: 0 },
        { method: 'previous_sell_up', limit: 5 },
    ];
    const fullRange = (dim, step) => {
        const vals = [];
        for (let v = dim.min; v <= dim.max; v += step) vals.push(v);
        if (vals[vals.length - 1] !== dim.max) vals.push(dim.max);
        return [...new Set(vals)];
    };
    const windowRange = (dim, center, step) => {
        const vals = [center - step, center, center + step].map((v) => Math.min(dim.max, Math.max(dim.min, v))).filter((v) => Number.isFinite(v));
        return [...new Set(vals)].sort((a, b) => a - b);
    };
    const comboCount = (vs) => vs.x1.length * vs.x2.length * vs.y1.length * vs.y2.length * vs.y3.length;

    let processedCombos = 0;
    let grandTotal = 1;
    const CHUNK_SIZE = 120;
    const evaluate = async (valueSets, phaseLabel) => {
        const combos = [];
        let idx = 0;
        for (const x1 of valueSets.x1)
            for (const x2 of valueSets.x2)
                for (const y1 of valueSets.y1)
                    for (const y2 of valueSets.y2)
                        for (const y3 of valueSets.y3)
                            combos.push({ index: idx++, vars: { x1, x2, y1, y2, y3 }, buy: buildBuy(x1, x2), sell: buildSell(y1, y2, y3) });

        const chunks = [];
        for (let i = 0; i < combos.length; i += CHUNK_SIZE) chunks.push(combos.slice(i, i + CHUNK_SIZE));

        let doneChunks = 0;
        let next = 0;
        const statMap = new Map();
        // 一次最多丟 poolSize 個 chunk，避免塞滿 worker 佇列卡住其他股票的更新
        const lanes = Math.max(1, Math.min(store.poolSize('policy'), chunks.length));
        await Promise.all(
            Array.from({ length: lanes }, async () => {
                while (next < chunks.length) {
                    if (cancelled()) throw new Error('已取消');
                    const chunk = chunks[next++];
                    const res = await store.runTask(
                        'policy',
                        'optimizePolicy',
                        { stockId, baseSettings, star, combos: chunk.map((c) => ({ index: c.index, buy: c.buy, sell: c.sell })) },
                        120000,
                    );
                    if (res && Array.isArray(res.results)) res.results.forEach((item) => statMap.set(item.index, item));
                    doneChunks++;
                    processedCombos += chunk.length;
                    const percent = Math.min(100, Math.round((processedCombos / grandTotal) * 100));
                    onProgress?.({ phase: phaseLabel, done: doneChunks, total: chunks.length, evaluated: combos.length, processed: processedCombos, grandTotal, percent });
                }
            }),
        );
        combos.forEach((c) => (c.result = statMap.get(c.index) || null));
        return combos;
    };

    // 評分：CAGR × 交易次數折扣 × 最差報酬率折扣 × 年度分散度 × 零觸發懲罰 × 後段冷清懲罰 × 頻率帶偏離懲罰
    const MIN_SELL_COUNT = 5;
    const scoreOf = (combo) => {
        const r = combo.result;
        const invalid = { score: -Infinity, total: -Infinity, valid: false, passFreq: false };
        if (!r || !r.stats) return invalid;
        if ((r.sellCount || 0) < 1) return invalid;
        const cagr = typeof r.stats.cagr === 'number' ? r.stats.cagr : -Infinity;
        if (!Number.isFinite(cagr)) return invalid;

        // 年化次數範圍（硬性）：買進逐年檢查中間完整年、賣出看平均年化
        let passFreq = true;
        if (freqFilter) {
            const buyCount = r.stats.annualBuyCount;
            const sellCnt = r.stats.annualSellCount;
            if (freqFilter.minBuyCount != null) {
                const yearlyBuy = r.stats.yearlyBuyCounts || {};
                const yearlySell = r.stats.yearlySellCounts || {};
                const buyYears = Object.keys(yearlyBuy).map(Number);
                const sellYears = Object.keys(yearlySell).map(Number);
                if (buyYears.length > 0) {
                    const firstBuyYear = Math.min(...buyYears);
                    const lastActiveYear = Math.max(...buyYears, ...(sellYears.length > 0 ? sellYears : [firstBuyYear]));
                    for (let y = firstBuyYear + 1; y <= lastActiveYear - 1; y++) {
                        if ((yearlyBuy[String(y)] || 0) < freqFilter.minBuyCount) {
                            passFreq = false;
                            break;
                        }
                    }
                } else if (buyCount != null && buyCount < freqFilter.minBuyCount) {
                    passFreq = false;
                }
            }
            if (freqFilter.maxBuyCount != null && buyCount != null && buyCount > freqFilter.maxBuyCount) passFreq = false;
            if (freqFilter.minSellCount != null && sellCnt != null && sellCnt < freqFilter.minSellCount) passFreq = false;
            if (freqFilter.maxSellCount != null && sellCnt != null && sellCnt > freqFilter.maxSellCount) passFreq = false;
        }

        const sellCount = r.sellCount || 0;
        const freqFactor = Math.min(1.0, sellCount / MIN_SELL_COUNT);
        const worst = typeof r.stats.worstReturn === 'number' ? r.stats.worstReturn : 0;
        const worstFactor = worst >= -10 ? 1.0 : Math.max(0.5, 1 + (worst + 10) / 20);
        const totalYears = Math.max(1, Math.round((r.stats.tradingPeriodDays || 0) / 365));
        const buyCoverage = Math.min(1, (r.stats.distinctBuyYears || 0) / totalYears);
        const dispersionFactor = 0.4 + 0.6 * buyCoverage;
        // 零觸發懲罰：門檻被推到極端（≤1 次觸發）等同關閉規則
        const triggers = r.methodTriggerCounts || {};
        let zeroTriggerFactor = 1;
        if ((triggers.kd_gold || 0) <= 1) zeroTriggerFactor *= 0.85;
        if ((triggers.kd_dead || 0) <= 1) zeroTriggerFactor *= 0.85;
        if ((triggers.rsi_over_bought || 0) <= 1) zeroTriggerFactor *= 0.85;
        // 後段冷清懲罰（只針對賣出）
        const recentSells = r.stats.recentHalfSellCount || 0;
        let recentActivityFactor = 1;
        if (recentSells === 0) recentActivityFactor *= 0.7;
        else if (recentSells === 1) recentActivityFactor *= 0.85;
        // 頻率帶偏離懲罰（軟性，給 fallback 排序用）
        let freqDeviationFactor = 1;
        if (freqFilter) {
            const penalizeExp = (val, min, max, k) => {
                if (val == null) return 1;
                let dev = 0;
                if (max != null && val > max) dev = (val - max) / Math.max(max, 1e-6);
                else if (min != null && val < min) dev = (min - val) / Math.max(min, 1e-6);
                if (dev <= 0) return 1;
                return Math.exp(-k * dev);
            };
            freqDeviationFactor *= penalizeExp(r.stats.annualBuyCount, freqFilter.minBuyCount, freqFilter.maxBuyCount, 1.2);
            freqDeviationFactor *= penalizeExp(r.stats.annualSellCount, freqFilter.minSellCount, freqFilter.maxSellCount, 0.5);
        }

        const score = cagr * freqFactor * worstFactor * dispersionFactor * zeroTriggerFactor * recentActivityFactor * freqDeviationFactor;
        const total = typeof r.stats.totalReturn === 'number' ? r.stats.totalReturn : -Infinity;

        let buyDev = 0;
        if (freqFilter) {
            const buyCnt = r.stats.annualBuyCount;
            if (buyCnt != null) {
                if (freqFilter.maxBuyCount != null && buyCnt > freqFilter.maxBuyCount) buyDev = (buyCnt - freqFilter.maxBuyCount) / Math.max(freqFilter.maxBuyCount, 1e-6);
                else if (freqFilter.minBuyCount != null && buyCnt < freqFilter.minBuyCount) buyDev = (freqFilter.minBuyCount - buyCnt) / Math.max(freqFilter.minBuyCount, 1e-6);
            }
        }
        return { score, total, valid: true, passFreq, buyDev };
    };
    const better = (s, b) => !b || s.score > b.score || (s.score === b.score && s.total > b.total);
    // 頻率帶內最佳 → 買進偏離 <1 的次保底 → 全保底
    const pickBest = (combos) => {
        let best = null,
            bestScore = null,
            nearMiss = null,
            nearScore = null,
            fallback = null,
            fbScore = null;
        for (const c of combos) {
            const s = scoreOf(c);
            if (!s.valid) continue;
            if (!fallback || better(s, fbScore)) {
                fallback = c;
                fbScore = s;
            }
            if (s.buyDev < 1 && (!nearMiss || better(s, nearScore))) {
                nearMiss = c;
                nearScore = s;
            }
            if (s.passFreq && (!best || better(s, bestScore))) {
                best = c;
                bestScore = s;
            }
        }
        return best || nearMiss || fallback;
    };

    try {
        let totalEvaluated = 0;
        let overallBest = null;
        const STEPS = [15, 10, 5, 2, 1];
        let center = null;
        const coarseSets = {
            x1: fullRange(DIMS.x1, STEPS[0]),
            x2: fullRange(DIMS.x2, STEPS[0]),
            y1: fullRange(DIMS.y1, STEPS[0]),
            y2: fullRange(DIMS.y2, STEPS[0]),
            y3: fullRange(DIMS.y3, STEPS[0]),
        };
        const REFINE_EST = 3 ** 5;
        grandTotal = comboCount(coarseSets) + REFINE_EST * (STEPS.length - 1);

        for (let p = 0; p < STEPS.length; p++) {
            const step = STEPS[p];
            let valueSets;
            if (p === 0) valueSets = coarseSets;
            else {
                valueSets = {
                    x1: windowRange(DIMS.x1, center.x1, step),
                    x2: windowRange(DIMS.x2, center.x2, step),
                    y1: windowRange(DIMS.y1, center.y1, step),
                    y2: windowRange(DIMS.y2, center.y2, step),
                    y3: windowRange(DIMS.y3, center.y3, step),
                };
                grandTotal += comboCount(valueSets) - REFINE_EST;
                if (grandTotal < processedCombos + 1) grandTotal = processedCombos + 1;
            }
            const phaseLabel = p === 0 ? t('快速掃描') : t('精算 (步距{step})', { step });
            const combos = await evaluate(valueSets, phaseLabel);
            totalEvaluated += combos.length;

            const passBest = pickBest(combos);
            if (!passBest) {
                if (p === 0) return { success: false, message: t('找不到任何有效交易組合，請確認資料是否足夠'), evaluated: totalEvaluated };
                break;
            }
            center = passBest.vars;
            if (!overallBest || better(scoreOf(passBest), scoreOf(overallBest))) overallBest = passBest;
        }

        if (!overallBest) return { success: false, message: t('找不到任何有效交易組合'), evaluated: totalEvaluated };
        const v = overallBest.vars;
        return {
            success: true,
            evaluated: totalEvaluated,
            stats: overallBest.result.stats,
            isFrequencyFallback: !scoreOf(overallBest).passFreq,
            best: {
                vars: v,
                operationType: baseSettings.operationType,
                sell1_ratio: baseSettings.sell1_ratio,
                sell2_ratio: baseSettings.sell2_ratio,
                buy: buildBuy(v.x1, v.x2),
                sell: buildSell(v.y1, v.y2, v.y3),
            },
        };
    } catch (error) {
        if (cancelled()) return { success: false, cancelled: true, message: t('已取消') };
        console.error(`[optimizeStockPolicy] ${stockId} 計算失敗:`, error);
        return { success: false, message: t('計算失敗：{msg}', { msg: error.message }) };
    }
}

// ========== 畫面 ==========
function policiesHtml(buy, sell, showEmpty) {
    const rows = (list, options, desc) =>
        list
            .map(
                (item) =>
                    `<div class="result-policy-row"><span class="result-policy-name">${esc(getItemLabel(options, item))}</span><span class="result-policy-limit">${esc(getItemLimitText(options, item, desc))}</span></div>`,
            )
            .join('');
    const empty = (list) => (showEmpty && list.length === 0 ? `<div class="result-policy-empty">${t('無')}</div>` : '');
    return `<div class="result-policies">
      <div class="result-policy-col"><div class="result-col-title buy">${t('買進策略')}</div>${empty(buy)}${rows(buy, BUY_OPTIONS, '以下')}</div>
      <div class="result-policy-col"><div class="result-col-title sell">${t('賣出策略')}</div>${empty(sell)}${rows(sell, SELL_OPTIONS, '以上')}</div>
    </div>`;
}

function statsHtml(st, note) {
    const row = (label, value, cls = '') => `<div class="result-stat-row"><span class="result-stat-label">${label}</span><span class="result-stat-value ${cls}">${esc(value)}</span></div>`;
    return `<div class="result-stats">
      ${note ? `<div class="result-stats-note">${t('套用後回測涵蓋<b>全歷史</b>資料（含股票上市以來全部週線）；「最佳策略」計算則固定使用<b>近 6 年</b>資料，因此兩處的年化次數、報酬率可能會有落差。')}</div>` : ''}
      ${row(t('期間'), formatPeriod(st.tradingPeriodDays))}
      ${row(t('累積報酬率'), formatRate(st.totalReturn), returnClass(st.totalReturn))}
      ${row(t('年化報酬率'), formatRate(st.cagr), returnClass(st.cagr))}
      ${row(t('單位報酬率'), formatRate(st.unitReturn), returnClass(st.unitReturn))}
      ${row(t('最佳報酬率'), formatRate(st.bestReturn), returnClass(st.bestReturn))}
      ${row(t('最差報酬率'), formatRate(st.worstReturn), returnClass(st.worstReturn))}
      ${row(t('年化買進次數'), formatAnnualCount(st.annualBuyCount))}
      ${row(t('年化賣出次數'), formatAnnualCount(st.annualSellCount))}
      ${row(t('買賣涵蓋年數'), formatYearSpan(st.distinctBuyYears, st.distinctSellYears))}
      ${row(t('計入「現在」'), st.includeNow ? t('是') : t('否'))}
    </div>`;
}

function render(body, api, stockId) {
    const stock = store.get(stockId);
    if (!stock) {
        body.innerHTML = `<div class="no-data" style="padding:24px">${t('找不到股票資料')}</div>`;
        return;
    }
    const settings = stock.policy?.settings;
    const fd = FREQ_DEFAULTS[DEFAULT_TRADE_FREQ];
    // 深拷貝每一筆策略（保留 multiplier / activate / rule 等額外欄位）
    const clone = (a) => (Array.isArray(a) ? a.filter((x) => x && x.method !== undefined).map((x) => JSON.parse(JSON.stringify(x))) : []);
    const form = {
        // 目前策略來自哪個簡易範本（{ id, params }）；在進階 / 自訂分頁改過就清掉
        template: settings?.template ? JSON.parse(JSON.stringify(settings.template)) : null,
        operationType: settings?.operationType || '',
        buy: clone(settings?.buy),
        sell: clone(settings?.sell),
        sell1_ratio: String(settings?.sell1_ratio ?? '1'),
        sell2_ratio: String(settings?.sell2_ratio ?? '1'),
        // 交易頻率每次開啟重置為預設
        tradeFreq: DEFAULT_TRADE_FREQ,
        freqBuyCountMin: fd.buyMin,
        freqBuyCountMax: fd.buyMax,
        freqSellCountMin: fd.sellMin,
        freqSellCountMax: fd.sellMax,
    };
    // 儲存用的設定（去掉臨時標記 _new，欄位與 iKDx savePolicy 相同）
    const cleanSettings = () => ({
        buy: form.buy.map(({ _new, ...rest }) => rest),
        sell: form.sell.map(({ _new, ...rest }) => rest),
        sell1_ratio: form.sell1_ratio,
        sell2_ratio: form.sell2_ratio,
        operationType: form.operationType,
        ...(form.template ? { template: form.template } : {}),
    });
    let savedSnap = JSON.stringify(cleanSettings());
    // 開啟時的分頁：簡易範本 → 簡易；只有自訂條件 → 自訂；有其他策略 → 進階；完全沒有策略 → 簡易
    const allItems = [...form.buy, ...form.sell];
    let mode = form.template || allItems.length === 0 ? 'simple' : allItems.every((x) => x.method === 'custom') ? 'custom' : 'advanced';

    let currentStats = null;
    let previewing = false;
    let previewAgain = false;
    let previewTimer = null;
    let saveTimer = null;
    let optimizing = false;
    let optimizeProgressText = t('計算中...');
    let optimizeResult = null;
    let disposed = false;

    const root = document.createElement('div');
    root.className = `ikx-pol sheet-content${api.embedded ? ' is-embedded' : ''}`;
    const ratioSelect = (field) =>
        `<select class="ratio-select" data-field="${field}">${RATIO_OPTIONS.map(([v, label]) => `<option value="${v}">${t(label)}</option>`).join('')}</select>`;
    const freqInputs = (min, max) =>
        `<div class="freq-days-inputs"><input type="number" class="freq-days-input" data-field="${min}" placeholder="${t('最少')}" min="0" step="0.1" inputmode="decimal"><span class="freq-days-sep">～</span><input type="number" class="freq-days-input" data-field="${max}" placeholder="${t('最多')}" min="0" step="0.1" inputmode="decimal"></div>`;
    root.innerHTML = `
      ${api.embedded ? '' : `<div class="sheet-header"><div class="header-icon">📊</div><div class="header-info"><h3>${esc(tn(stock.name))}(${esc(stock.id)}) ${t('投資策略')}</h3></div></div>`}
      <div class="pol-tabs" role="tablist" data-ref="tabs">
        <button type="button" role="tab" data-tab="simple">${t('簡易')}</button>
        <button type="button" role="tab" data-tab="advanced">${t('進階')}</button>
        <button type="button" role="tab" data-tab="custom">${t('自訂')}</button>
      </div>
      <div class="simple-only tab-pane" data-ref="simple"></div>
      <div class="custom-only tab-pane" data-ref="custom"></div>
      <div class="policy-section operation-section adv-only">
        <div class="section-header"><span class="section-title">🎯 ${t('持有策略')}</span></div>
        <div class="operation-body">
          <div class="operation-options" data-ref="ops"></div>
          <div class="ratio-row">
            <div class="ratio-item"><span class="ratio-label">${t('首次賣訊賣出比例')}</span>${ratioSelect('sell1_ratio')}</div>
            <div class="ratio-item"><span class="ratio-label">${t('再次賣訊賣出比例')}</span>${ratioSelect('sell2_ratio')}</div>
          </div>
        </div>
      </div>
      <div class="policy-section buy-section adv-only">
        <div class="section-header"><span class="section-title">📈 ${t('買進策略')}</span></div>
        <button type="button" class="add-btn buy" data-act="add" data-type="buy"><span class="add-icon">+</span><span>${t('新增買進策略')}</span></button>
        <div class="policy-items" data-ref="buy"></div>
      </div>
      <div class="policy-section sell-section adv-only">
        <div class="section-header"><span class="section-title">📉 ${t('賣出策略')}</span></div>
        <button type="button" class="add-btn sell" data-act="add" data-type="sell"><span class="add-icon">+</span><span>${t('新增賣出策略')}</span></button>
        <div class="policy-items" data-ref="sell"></div>
      </div>
      <div class="policy-section current-section">
        <div class="section-header"><span class="section-title">📋 ${t('目前策略')}</span><span class="current-loading" data-ref="curLoading" hidden>${SPIN}${t('試算中...')}</span></div>
        <div data-ref="cur"></div>
      </div>
      <div class="policy-section optimize-section adv-only">
        <div class="section-header"><span class="section-title">🧮 ${t('最佳策略')}</span></div>
        <div class="freq-section">
          <div class="freq-label">${t('交易頻率')}</div>
          <div class="freq-options" data-ref="freq"></div>
          <div class="freq-days-row">
            <div class="freq-days-item"><span class="freq-days-label">${t('買進次數（次/年）')}</span>${freqInputs('freqBuyCountMin', 'freqBuyCountMax')}</div>
            <div class="freq-days-item"><span class="freq-days-label">${t('賣出次數（次/年）')}</span>${freqInputs('freqSellCountMin', 'freqSellCountMax')}</div>
          </div>
        </div>
        <button type="button" class="optimize-btn" data-act="optimize"></button>
        <p class="optimize-hint">${t('以近 6 年週線資料、年化報酬率為目標，平行運算掃描 KD/RSI 各門檻值，先粗算再於最佳點附近細算。')}</p>
        <div data-ref="opt"></div>
      </div>`;
    body.appendChild(root);
    const $ = (r) => root.querySelector(`[data-ref="${r}"]`);

    function renderOperation() {
        $('ops').innerHTML = OPERATION_OPTIONS.map(
            (o) =>
                `<div class="operation-item ${o.colorClass}${form.operationType === o.value ? ' active' : ''}" data-op="${o.value}" role="button" tabindex="0"><span class="operation-label">${t(o.label)}</span>${form.operationType === o.value ? CHECK_ICON : ''}</div>`,
        ).join('');
        root.querySelector('[data-field="sell1_ratio"]').value = form.sell1_ratio;
        root.querySelector('[data-field="sell2_ratio"]').value = form.sell2_ratio;
    }
    function renderList(type) {
        const options = optionsOf(type);
        const desc = type === 'buy' ? '以下' : '以上';
        const removeBtn = (i) => `<button type="button" class="remove-btn" data-act="remove" data-type="${type}" data-i="${i}" aria-label="${t('移除')}"><span>−</span></button>`;
        $(type).innerHTML = form[type]
            .map((item, i) => {
                // 自訂條件在進階分頁只顯示名稱，點了切到自訂分頁編輯
                if (item.method === 'custom') {
                    return `<div class="policy-row policy-row-custom">
                      <div class="policy-inputs"><div class="input-group policy-select" data-act="edit-custom" role="button" tabindex="0"><span class="policy-name">${esc(getItemLabel(options, item))}</span><span class="policy-arrow">✎</span></div></div>
                      ${removeBtn(i)}
                    </div>`;
                }
                const extra = options.find((o) => o.value === item.method)?.extra;
                const extraGroup = extra
                    ? `<div class="input-group limit-group" data-act="extra" data-type="${type}" data-i="${i}" role="button" tabindex="0"><span class="input-label">${esc(t(extra.label))}</span><span class="limit-value">${esc(item[extra.key] ?? extra.default)}</span><span class="input-unit">${esc(descText(extra.desc))}</span></div>`
                    : '';
                return `<div class="policy-row${item._new ? ' policy-row-new' : ''}">
                  <div class="policy-inputs">
                    <div class="input-group policy-select" data-act="method" data-type="${type}" data-i="${i}" role="button" tabindex="0"><span class="policy-name">${esc(getItemLabel(options, item))}</span><span class="policy-arrow">›</span></div>
                    <div class="input-group limit-group" data-act="limit" data-type="${type}" data-i="${i}" role="button" tabindex="0"><span class="input-label">${t('限制')}</span><span class="limit-value">${esc(item.limit)}</span><span class="input-unit">${esc(getOptionDesc(options, item.method, desc))}</span></div>
                    ${extraGroup}
                  </div>
                  ${removeBtn(i)}
                </div>`;
            })
            .join('');
    }
    function renderCurrent() {
        $('curLoading').hidden = !previewing;
        if (previewing) {
            $('cur').innerHTML = '<div class="current-skeleton"><div class="skeleton-line wide"></div><div class="skeleton-line medium"></div><div class="skeleton-line wide"></div></div>';
            return;
        }
        // 目前顯示的統計：即時試算結果 > 已儲存的統計
        const activeStats = currentStats || store.get(stockId)?.policy?.stats || null;
        $('cur').innerHTML = `<div class="current-result">${policiesHtml(form.buy, form.sell, true)}${
            activeStats ? statsHtml(activeStats, true) : `<div class="current-no-stats">${t('尚無試算資料，請稍候...')}</div>`
        }</div>`;
    }
    function renderFreq() {
        $('freq').innerHTML = FREQ_OPTIONS.map(
            (o) =>
                `<div class="freq-item ${o.colorClass}${form.tradeFreq === o.value ? ' active' : ''}" data-freq="${o.value}" role="button" tabindex="0"><span class="freq-item-label">${t(o.label)}</span>${form.tradeFreq === o.value ? CHECK_ICON : ''}</div>`,
        ).join('');
        root.querySelectorAll('.freq-days-input').forEach((inp) => (inp.value = form[inp.dataset.field] ?? ''));
    }
    function renderOptimize() {
        const btn = root.querySelector('.optimize-btn');
        btn.disabled = optimizing;
        btn.innerHTML = optimizing ? `<span class="optimize-loading">${SPIN}${esc(optimizeProgressText)}</span>` : `<span>🔍 ${t('計算最佳策略')}</span>`;
        const r = optimizeResult;
        $('opt').innerHTML = r
            ? `<div class="optimize-result">
                <div class="result-title">${t('最佳策略結果')}<span class="result-evaluated">${t('已試算 {n} 組', { n: r.evaluated })}</span></div>
                ${policiesHtml(r.best.buy, r.best.sell, false)}
                ${statsHtml(r.stats || {}, false)}
                <button type="button" class="apply-btn" data-act="apply">✅ ${t('套用計算出最佳策略')}</button>
              </div>`
            : '';
    }

    // 使用者在進階 / 自訂分頁手動改過 → 目前策略不再等同簡易範本
    function touched() {
        if (!form.template) return;
        form.template = null;
        simpleTab.refresh();
    }
    // 買賣策略改了 → 重畫、800ms 後即時試算（同 iKDx 只監聽 buy / sell）
    function listChanged(type) {
        if (type) renderList(type);
        else {
            renderList('buy');
            renderList('sell');
        }
        renderCurrent();
        clearTimeout(previewTimer);
        previewTimer = setTimeout(calcCurrentPreview, 800);
        settingsChanged();
    }
    // 嵌入模式沒有「關閉」，改成異動後自動儲存
    function settingsChanged() {
        if (!api.embedded) return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(savePolicy, 1200);
    }

    async function savePolicy() {
        const s = cleanSettings();
        const snap = JSON.stringify(s);
        if (snap === savedSnap) return;
        savedSnap = snap;
        try {
            await store.setPolicy(stockId, s);
        } catch (error) {
            console.error('儲存策略失敗:', error);
            toast(t('儲存失敗，請稍後再試'));
        }
    }

    async function calcCurrentPreview() {
        if (disposed) return;
        if (previewing) {
            previewAgain = true;
            return;
        }
        if (form.buy.length === 0 && form.sell.length === 0) {
            currentStats = null;
            renderCurrent();
            return;
        }
        previewing = true;
        currentStats = null;
        renderCurrent();
        try {
            const s = cleanSettings();
            const policySettings = { ...s, sell1_ratio: Number(s.sell1_ratio), sell2_ratio: Number(s.sell2_ratio) };
            const result = await store.runTask(
                'policy',
                'calcSinglePolicy',
                { stockId, newDailyData: [], policySettings, type: 'priceChange', skipSave: true, star: store.get(stockId)?.star || 0 },
                120000,
            );
            if (result?.success && result.policy?.stats) currentStats = result.policy.stats;
        } catch (error) {
            console.error('即時試算失敗:', error);
        } finally {
            previewing = false;
            if (!disposed) {
                renderCurrent();
                if (previewAgain) {
                    previewAgain = false;
                    calcCurrentPreview();
                }
            }
        }
    }

    async function calcBestPolicy() {
        if (optimizing) return;
        optimizing = true;
        optimizeProgressText = t('準備中...');
        optimizeResult = null;
        renderOptimize();
        try {
            const result = await optimizeStockPolicy(stockId, {
                baseSettings: { operationType: form.operationType, sell1_ratio: Number(form.sell1_ratio), sell2_ratio: Number(form.sell2_ratio) },
                freqFilter: {
                    minBuyCount: form.freqBuyCountMin || null,
                    maxBuyCount: form.freqBuyCountMax || null,
                    minSellCount: form.freqSellCountMin || null,
                    maxSellCount: form.freqSellCountMax || null,
                },
                onProgress: ({ phase, percent, done, total }) => {
                    optimizeProgressText = typeof percent === 'number' ? `${phase} ${percent}%` : `${phase} ${done}/${total}`;
                    const sp = root.querySelector('.optimize-loading');
                    if (sp) sp.innerHTML = `${SPIN}${esc(optimizeProgressText)}`;
                },
                isCancelled: () => disposed,
            });
            if (disposed) return;
            if (result?.success) optimizeResult = result;
            else toast(result?.message || t('計算失敗'));
        } catch (error) {
            console.error('計算最佳策略失敗:', error);
            if (!disposed) toast(t('計算失敗，請稍後再試'));
        } finally {
            optimizing = false;
            if (!disposed) renderOptimize();
        }
    }

    function applyBestPolicy() {
        if (!optimizeResult?.best) return;
        // 只取代 KD / RSI 相關條件，保留自訂條件
        form.buy = [...optimizeResult.best.buy.map((item) => ({ ...item })), ...form.buy.filter((x) => x.method === 'custom')];
        form.sell = [...optimizeResult.best.sell.map((item) => ({ ...item })), ...form.sell.filter((x) => x.method === 'custom')];
        touched();
        listChanged();
        toast(api.embedded ? t('已套用最佳策略') : t('已套用最佳策略，關閉後自動儲存'));
    }

    // 選擇操作方式（並設定預設賣出比例）
    function selectOperation(value) {
        form.operationType = value;
        const preset = { '': ['0.33', '1'], long: ['0', '0.2'], half: ['0.25', '0.33'], trade: ['0.33', '1'] }[value];
        if (preset) [form.sell1_ratio, form.sell2_ratio] = preset;
        touched();
        renderOperation();
        settingsChanged();
    }
    function selectFreq(value) {
        form.tradeFreq = value;
        const d = FREQ_DEFAULTS[value] || FREQ_DEFAULTS[DEFAULT_TRADE_FREQ];
        form.freqBuyCountMin = d.buyMin;
        form.freqBuyCountMax = d.buyMax;
        form.freqSellCountMin = d.sellMin;
        form.freqSellCountMax = d.sellMax;
        renderFreq();
    }

    // 新增策略：預設填入第一個未使用的策略，插到最前面
    function addPolicy(type) {
        const used = form[type].map((item) => item.method);
        const opt = getUnusedOption(optionsOf(type), used);
        const item = opt ? { method: opt.value, limit: opt.default_limit, _new: true } : { method: '', limit: '', _new: true };
        if (opt?.extra) item[opt.extra.key] = opt.extra.default;
        form[type].unshift(item);
        touched();
        listChanged(type);
    }

    // 打開選擇器前把該列捲到畫面中間，避免被底部彈窗擋住
    const revealRow = (el) => {
        if (!api.isDesktop()) setTimeout(() => el.isConnected && el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' }), 100);
    };
    async function showMethodPicker(type, index, el) {
        const options = optionsOf(type);
        revealRow(el);
        const v = await pickValue({ columns: options.map((o) => ({ text: t(o.label), value: o.value })), value: form[type][index]?.method });
        if (disposed || v === undefined) return;
        const option = options.find((o) => o.value === v);
        if (!option || !form[type][index]) return;
        // 換 method 時整筆重建，舊 method 的額外欄位（multiplier、activate…）不帶過去
        const item = { method: option.value, limit: option.default_limit };
        if (option.extra) item[option.extra.key] = option.extra.default;
        form[type][index] = item;
        touched();
        listChanged(type);
    }
    async function showLimitPicker(type, index, el) {
        const item = form[type][index];
        if (!item) return;
        const option = optionsOf(type).find((o) => o.value === item.method);
        revealRow(el);
        const v = await pickValue({ columns: generateLimitOptions(option?.limit_type || 'default'), value: item.limit });
        if (disposed || v === undefined || !form[type][index]) return;
        form[type][index].limit = v;
        touched();
        listChanged(type);
    }
    // 額外參數（例如移動停利的啟動門檻）
    async function showExtraPicker(type, index, el) {
        const item = form[type][index];
        const extra = optionsOf(type).find((o) => o.value === item?.method)?.extra;
        if (!extra) return;
        revealRow(el);
        const v = await pickValue({ columns: generateLimitOptions(extra.limit_type), value: item[extra.key] ?? extra.default, title: t(extra.label) });
        if (disposed || v === undefined || form[type][index] !== item) return;
        item[extra.key] = v;
        touched();
        listChanged(type);
    }

    const onClick = (e) => {
        const op = e.target.closest('[data-op]');
        if (op) return selectOperation(op.dataset.op);
        const fq = e.target.closest('[data-freq]');
        if (fq) return selectFreq(fq.dataset.freq);
        const a = e.target.closest('[data-act]');
        if (!a) return;
        const { act, type } = a.dataset;
        const i = +a.dataset.i;
        if (act === 'add') addPolicy(type);
        else if (act === 'remove') {
            form[type].splice(i, 1);
            touched();
            listChanged(type);
            customTab.refresh();
        } else if (act === 'method') showMethodPicker(type, i, a);
        else if (act === 'limit') showLimitPicker(type, i, a);
        else if (act === 'extra') showExtraPicker(type, i, a);
        else if (act === 'edit-custom') setMode('custom');
        else if (act === 'optimize') calcBestPolicy();
        else if (act === 'apply') applyBestPolicy();
    };
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"]')) {
            e.preventDefault();
            e.target.click();
        }
    });
    root.addEventListener('change', (e) => {
        const f = e.target.dataset.field;
        if (f === 'sell1_ratio' || f === 'sell2_ratio') {
            form[f] = e.target.value;
            touched();
            settingsChanged();
        }
    });
    root.addEventListener('input', (e) => {
        const f = e.target.dataset.field;
        if (f && f.startsWith('freq')) form[f] = e.target.value === '' ? '' : Number(e.target.value);
    });
    // 已儲存的統計更新時（例如嵌入模式自動儲存後重算完成）刷新目前策略
    const off = store.on((id) => {
        if (!disposed && (id === stockId || id === undefined) && !currentStats && !previewing) renderCurrent();
    });

    // ========== 簡易 / 自訂分頁 ==========
    const fmt = { rate: formatRate, rateClass: returnClass, annual: formatAnnualCount };
    const simpleTab = createSimpleTab($('simple'), {
        stockId,
        getTemplate: () => form.template,
        isDisposed: () => disposed,
        fmt,
        // 套用範本：整份策略換成範本產生的設定（自訂條件不保留，範本就是完整策略）
        apply(next, stats, { advanced } = {}) {
            form.operationType = next.operationType;
            form.sell1_ratio = next.sell1_ratio;
            form.sell2_ratio = next.sell2_ratio;
            form.buy = clone(next.buy);
            form.sell = clone(next.sell);
            form.template = advanced ? null : next.template;
            renderOperation();
            renderList('buy');
            renderList('sell');
            customTab.refresh();
            clearTimeout(previewTimer);
            if (stats) currentStats = stats;
            else previewTimer = setTimeout(calcCurrentPreview, 0);
            renderCurrent();
            settingsChanged();
            if (advanced) setMode('advanced');
            toast(api.embedded ? t('已套用範本') : t('已套用範本，關閉後自動儲存'));
        },
    });
    const customTab = createCustomTab($('custom'), {
        getForm: () => form,
        describe: (side, item) => {
            const options = optionsOf(side);
            const limit = getItemLimitText(options, item, side === 'buy' ? '以下' : '以上');
            return limit ? `${getItemLabel(options, item)} ${limit}` : getItemLabel(options, item);
        },
        changed() {
            touched();
            listChanged();
        },
        gotoAdvanced: () => setMode('advanced'),
    });
    function setMode(next) {
        mode = next;
        root.classList.remove('mode-simple', 'mode-advanced', 'mode-custom');
        root.classList.add(`mode-${mode}`);
        $('tabs').querySelectorAll('[data-tab]').forEach((b) => {
            const on = b.dataset.tab === mode;
            b.classList.toggle('active', on);
            b.setAttribute('aria-selected', String(on));
        });
        if (mode === 'simple') simpleTab.show();
        else if (mode === 'custom') customTab.show();
    }
    $('tabs').addEventListener('click', (e) => {
        const b = e.target.closest('[data-tab]');
        if (b && b.dataset.tab !== mode) setMode(b.dataset.tab);
    });

    renderOperation();
    renderList('buy');
    renderList('sell');
    renderCurrent();
    renderFreq();
    renderOptimize();
    setMode(mode);

    // 關閉（或嵌入模式卸載）時儲存
    return () => {
        disposed = true;
        simpleTab.dispose();
        off();
        clearTimeout(previewTimer);
        clearTimeout(saveTimer);
        savePolicy();
    };
}

export function open(stockId, opts = {}) {
    const s = store.get(stockId);
    return openView({
        variant: 'sheet',
        size: 'lg',
        title: s ? `${tn(s.name)}(${s.id}) ${t('投資策略')}` : t('投資策略'),
        render: (body, api) => render(body, api, stockId, opts),
        onClose: opts.onClose,
    });
}

export function mount(container, stockId, opts = {}) {
    return embedView(container, { render: (body, api) => render(body, api, stockId, opts) });
}
