/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 移植自 iKDx src/composables/valuationScore.js（原樣）
/**
 * 估值分數（0–100，越高越便宜）
 *
 * 以 outlook.json 的 EPS／目標價預估，加上歷史 PE，評估目前股價相對便宜或昂貴。
 * 純函式，不依賴 Vue／DOM，方便單元測試。
 *
 * 分數組成（缺項時自動重新分配權重）：
 *   40% 目標價位置：現價在「未來 12 個月」目標價 Low～High 區間的位置
 *   40% 歷史 PE：目前（過去 4 季）PE 相對歷史中位數
 *   20% PEG：預估 PE ÷ EPS 成長率
 */

export const VALUATION_WEIGHTS = { target: 0.4, hist: 0.4, peg: 0.2 };
export const TIER_CHEAP = 70;
export const TIER_EXPENSIVE = 40;
export const STALE_DAYS = 90;

const DAY_MS = 86400000;

const clamp = (v, min = 0, max = 100) => Math.min(max, Math.max(min, v));

/**
 * 解析 outlook 欄位字串（"14.2~15.5"、"~27.1"、"1,330"、"$1~3（估算）"），回傳平均值；無法解析回傳 null
 * @param {string|number|null|undefined} text
 * @returns {number|null}
 */
export function parseRangeMid(text) {
    if (typeof text === 'number') return Number.isFinite(text) ? text : null;
    if (typeof text !== 'string') return null;
    const nums = text.replace(/,/g, '').match(/(?<!\d)-?\d+(?:\.\d+)?/g);
    if (!nums?.length) return null;
    const values = nums.slice(0, 2).map(Number);
    return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * 從 outlook.note 取得財年結束月份（如「財年 6 月底結算」），預設 12（曆年）
 */
function fiscalEndMonth(outlook) {
    const m = /財年\s*(\d{1,2})\s*月底/.exec(outlook?.note || '');
    const month = m ? Number(m[1]) : 12;
    return month >= 1 && month <= 12 ? month : 12;
}

/**
 * 以時間重疊比例，把各財年的數值混合成指定期間的數值
 * 例：10 月時「未來 12 個月 EPS」≈ 今年 EPS × 剩餘比例 + 明年 EPS × 其餘比例
 * @returns {number|null} 期間涵蓋不足 95% 時回傳 null
 */
function blendOverWindow(rows, field, winStart, winEnd, endMonth) {
    let sum = 0;
    let covered = 0;
    for (const row of rows) {
        const pEnd = Date.UTC(row.year, endMonth, 0);
        const pStart = Date.UTC(row.year - 1, endMonth, 0);
        const overlap = Math.min(winEnd, pEnd) - Math.max(winStart, pStart);
        if (overlap <= 0) continue;
        const value = row[field];
        if (value == null) return null;
        sum += overlap * value;
        covered += overlap;
    }
    if (covered / (winEnd - winStart) < 0.95) return null;
    return sum / covered;
}

/**
 * 計算單一股票估值
 * @param {Object} params
 * @param {number} params.price - 現價（需與 outlook 同幣別）
 * @param {Object} params.outlook - outlook.json 內容
 * @param {number|string} [params.trailingPe] - 目前過去 4 季 PE
 * @param {number|string} [params.medianPe] - 歷史 PE 中位數
 * @param {Date} [params.now]
 * @returns {Object|null} 無法評估時回傳 null
 */
export function calcValuation({ price, outlook, trailingPe, medianPe, now = new Date() }) {
    const p = Number(price);
    if (!(p > 0) || !Array.isArray(outlook?.years)) return null;

    const endMonth = fiscalEndMonth(outlook);
    const rows = outlook.years
        .map(y => ({
            year: parseInt(String(y.year).replace(/\D/g, ''), 10),
            eps: parseRangeMid(y.eps),
            low: parseRangeMid(y.priceLow),
            mid: parseRangeMid(y.priceMid),
            high: parseRangeMid(y.priceHigh),
        }))
        .filter(r => Number.isFinite(r.year));

    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const ntmEnd = today + 365 * DAY_MS;
    const ttmStart = today - 365 * DAY_MS;

    const ntmEps = blendOverWindow(rows, 'eps', today, ntmEnd, endMonth);
    if (!(ntmEps > 0)) return null;
    const ttmEps = blendOverWindow(rows, 'eps', ttmStart, today, endMonth);

    const forwardPe = p / ntmEps;
    const parts = {};

    const low = blendOverWindow(rows, 'low', today, ntmEnd, endMonth);
    const mid = blendOverWindow(rows, 'mid', today, ntmEnd, endMonth);
    const high = blendOverWindow(rows, 'high', today, ntmEnd, endMonth);
    if (low != null && high != null && high > low) {
        parts.target = clamp(100 * (1 - (p - low) / (high - low)));
    }
    const upsidePct = mid != null ? (mid / p - 1) * 100 : null;

    const tPe = Number(trailingPe);
    const mPe = Number(medianPe);
    if (tPe > 0 && mPe > 0) parts.hist = clamp(50 + (1 - tPe / mPe) * 100);

    let growthPct = null;
    let peg = null;
    if (ttmEps > 0) {
        growthPct = (ntmEps / ttmEps - 1) * 100;
        if (growthPct > 0) {
            peg = forwardPe / growthPct;
            parts.peg = clamp((100 * (2 - peg)) / 1.5);
        } else {
            parts.peg = 0;
        }
    }

    let weightSum = 0;
    let weighted = 0;
    for (const key of Object.keys(parts)) {
        weightSum += VALUATION_WEIGHTS[key];
        weighted += VALUATION_WEIGHTS[key] * parts[key];
    }
    if (!weightSum) return null;
    const score = Math.round(weighted / weightSum);

    const updated = outlook.updatedAt ? Date.parse(outlook.updatedAt) : NaN;
    const stale = Number.isFinite(updated) ? (today - updated) / DAY_MS > STALE_DAYS : false;

    return {
        score,
        tier: scoreTier(score),
        forwardPe,
        ntmEps,
        growthPct,
        peg,
        upsidePct,
        trailingPe: tPe > 0 ? tPe : null,
        medianPe: mPe > 0 ? mPe : null,
        parts,
        stale,
        updatedAt: outlook.updatedAt || '',
    };
}

/**
 * @param {number|null} score
 * @returns {'cheap'|'fair'|'expensive'|null}
 */
export function scoreTier(score) {
    if (score == null) return null;
    if (score >= TIER_CHEAP) return 'cheap';
    if (score >= TIER_EXPENSIVE) return 'fair';
    return 'expensive';
}

/**
 * 依估值分數、持股佔比、報酬率，產生「有錢先買」與「缺錢先賣」建議
 * @param {Array<{id:string,name:string,score:number|null,marketValue:number,returnRate:number}>} items - returnRate 為小數（1.2 = 120%）
 * @param {number} [limit]
 * @returns {{buy: Array, sell: Array}}
 */
export function buildAdvice(items, limit = 3) {
    const total = items.reduce((sum, s) => sum + (s.marketValue || 0), 0);
    const scored = items
        .filter(s => s.score != null)
        .map(s => ({ ...s, weightPct: total > 0 ? (s.marketValue / total) * 100 : 0 }));

    const buy = scored
        .filter(s => s.score >= 55)
        .map(s => ({
            ...s,
            priority: s.score * 0.7 + (100 - Math.min(100, s.weightPct * 2)) * 0.3,
        }))
        .sort((a, b) => b.priority - a.priority)
        .slice(0, limit);

    const sell = scored
        .filter(s => s.score < 50 && s.marketValue > 0)
        .map(s => ({
            ...s,
            priority:
                (100 - s.score) * 0.5 +
                clamp(s.returnRate * 100) * 0.3 +
                Math.min(100, s.weightPct * 2) * 0.2,
        }))
        .sort((a, b) => b.priority - a.priority)
        .slice(0, limit);

    return { buy, sell };
}
