/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/**
 * 共用匯率計算工具
 * 統一所有匯率查找邏輯，確保價差、配息、歷年結算等計算結果一致
 *
 * 匯率查找優先順序：
 * 1. 從日線資料 (dailyData) 精確匹配
 * 2. 從日線資料找最近的（優先找之前的日期）
 * 3. 若日線資料不足（超出範圍），從週線資料 (weeklyData) 查找
 * 4. 最後 fallback 回傳最後已知的匯率值
 *
 * 資料格式：[[YYYYMMDD, open, high, low, close, volume], ...]
 */

/**
 * 將各種日期格式統一為 YYYYMMDD
 * @param {string} dateStr - 日期字串 (YYYY-MM-DD 或 YYYYMMDD)
 * @returns {string} YYYYMMDD 格式
 */
function normalizeDateStr(dateStr) {
    if (!dateStr) return '';
    return String(dateStr).replace(/-/g, '');
}

/**
 * 將 YYYYMMDD 轉為 Date 物件
 * @param {string} yyyymmdd
 * @returns {Date|null}
 */
function parseYMD(yyyymmdd) {
    if (!yyyymmdd || yyyymmdd.length !== 8) return null;
    const d = new Date(
        parseInt(yyyymmdd.substring(0, 4)),
        parseInt(yyyymmdd.substring(4, 6)) - 1,
        parseInt(yyyymmdd.substring(6, 8))
    );
    return isNaN(d.getTime()) ? null : d;
}

/**
 * 從價格資料陣列中查找指定日期的匯率
 * 優先精確匹配，其次找最近的（優先找目標日期之前）
 * @param {Array} priceData - 價格資料 [[YYYYMMDD, o, h, l, c, v], ...]
 * @param {string} targetFormatted - 目標日期 YYYYMMDD
 * @returns {{ rate: number, date: string }|null}
 */
function findRateInData(priceData, targetFormatted) {
    if (!priceData || !Array.isArray(priceData) || priceData.length === 0) {
        return null;
    }

    // 精確匹配
    const exactMatch = priceData.find(item => String(item[0]) === targetFormatted);
    if (exactMatch) {
        return {
            rate: parseFloat(exactMatch[4]) || 0,
            date: targetFormatted,
        };
    }

    // 找最接近的
    const targetTime = parseYMD(targetFormatted)?.getTime();
    if (!targetTime) return null;

    let closestRateBefore = 0;
    let closestDiffBefore = Infinity;
    let closestRateAfter = 0;
    let closestDiffAfter = Infinity;

    for (const item of priceData) {
        const itemDateStr = String(item[0]);
        if (!itemDateStr || itemDateStr.length !== 8) continue;

        const itemTime = parseYMD(itemDateStr)?.getTime();
        if (!itemTime) continue;

        const diff = targetTime - itemTime;
        if (diff >= 0 && diff < closestDiffBefore) {
            closestDiffBefore = diff;
            closestRateBefore = parseFloat(item[4]) || 0;
        } else if (diff < 0 && Math.abs(diff) < closestDiffAfter) {
            closestDiffAfter = Math.abs(diff);
            closestRateAfter = parseFloat(item[4]) || 0;
        }
    }

    // 優先使用之前最近的
    if (closestRateBefore > 0) {
        return { rate: closestRateBefore, date: targetFormatted };
    }
    if (closestRateAfter > 0) {
        return { rate: closestRateAfter, date: targetFormatted };
    }
    return null;
}

/**
 * 統一匯率查找函式（共用）
 * 優先使用日線資料，不足時回退到週線資料
 * @param {Array} dailyData - USD 日線價格資料 [[YYYYMMDD, o, h, l, c, v], ...]
 * @param {Array|null} weeklyData - USD 週線價格資料（可選 fallback）
 * @param {string} targetDateStr - 目標日期 (YYYY-MM-DD 或 YYYYMMDD)
 * @returns {number} 匯率（找不到回傳 0）
 */
export function getExchangeRate(dailyData, weeklyData, targetDateStr) {
    if (!targetDateStr) return 0;
    const targetFormatted = normalizeDateStr(targetDateStr);
    if (targetFormatted.length !== 8) return 0;

    // 1. 先從日線資料查找
    const dailyResult = findRateInData(dailyData, targetFormatted);
    if (dailyResult && dailyResult.rate > 0) {
        return dailyResult.rate;
    }

    // 2. 若日線找不到，從週線資料查找
    if (weeklyData && weeklyData.length > 0) {
        const weeklyResult = findRateInData(weeklyData, targetFormatted);
        if (weeklyResult && weeklyResult.rate > 0) {
            return weeklyResult.rate;
        }
    }

    // 3. 最後 fallback：回傳日線或週線的最後已知值
    return getLatestRate(dailyData, weeklyData);
}

/**
 * 取得最新匯率（最後一筆日線資料的收盤價）
 * @param {Array} dailyData - USD 日線價格資料
 * @param {Array|null} weeklyData - USD 週線價格資料（可選 fallback）
 * @returns {number} 最新匯率
 */
export function getLatestRate(dailyData, weeklyData) {
    // 優先從日線取最新
    if (dailyData && Array.isArray(dailyData) && dailyData.length > 0) {
        const lastItem = dailyData[dailyData.length - 1];
        const rate = parseFloat(lastItem[4]) || 0;
        if (rate > 0) return rate;
    }
    // Fallback 到週線
    if (weeklyData && Array.isArray(weeklyData) && weeklyData.length > 0) {
        const lastItem = weeklyData[weeklyData.length - 1];
        const rate = parseFloat(lastItem[4]) || 0;
        if (rate > 0) return rate;
    }
    return 0;
}

/**
 * 建立 USD 匯率查找器（簡化呼叫端重複傳入 dailyData, weeklyData）
 * @param {string} currency - 貨幣類型 ('TWD' | 'USD')
 * @param {Array} dailyData - USD 日線價格資料
 * @param {Array|null} weeklyData - USD 週線價格資料（可選 fallback）
 * @returns {function(string): number} 匯率查找函式 (dateStr) => rate
 */
export function createRateLookup(currency, dailyData, weeklyData) {
    if (currency !== 'USD') {
        return () => 1;
    }
    return dateStr => {
        const rate = getExchangeRate(dailyData, weeklyData, dateStr);
        return rate > 0 ? rate : 1;
    };
}

/**
 * 建立 USD 最新匯率取得器
 * @param {string} currency - 貨幣類型
 * @param {Array} dailyData - USD 日線價格資料
 * @param {Array|null} weeklyData - USD 週線價格資料
 * @returns {number} 最新匯率（非 USD 回傳 1）
 */
export function getLatestRateForCurrency(currency, dailyData, weeklyData) {
    if (currency !== 'USD') return 1;
    const rate = getLatestRate(dailyData, weeklyData);
    return rate > 0 ? rate : 1;
}
