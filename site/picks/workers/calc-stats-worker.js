/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/**
 * 原生趨勢圖表計算 Worker (不使用 Comlink)
 * 專為 iOS Chrome 相容性設計
 */

import { createRateLookup } from './utils/exchange-rate.js';
import { getHoldingCategoryKey } from '../libs/holding-category.js';

// 除錯日誌開關：預設關閉。Worker 內大量 console.log 在開發者工具開啟時會嚴重拖慢計算，
// 甚至使 calcAllTradeData 這類重任務逼近 30 秒超時。需要除錯時改為 true。
const DEBUG_WORKER = false;
if (!DEBUG_WORKER) {
    console.log = () => {};
}

// dayjs 精簡實現（Worker 中不能直接使用外部套件）
const dayjsLite = {
    parse(dateStr) {
        // 處理多種日期格式
        if (!dateStr) return null;
        if (dateStr instanceof Date) return dateStr;
        const str = String(dateStr);
        // YYYYMMDD
        if (/^\d{8}$/.test(str)) {
            return new Date(
                parseInt(str.substring(0, 4)),
                parseInt(str.substring(4, 6)) - 1,
                parseInt(str.substring(6, 8))
            );
        }
        // YYYY-MM-DD or YYYY/MM/DD
        return new Date(str);
    },
    format(date, fmt = 'YYYY-MM-DD') {
        if (!date) return '';
        const d = date instanceof Date ? date : this.parse(date);
        if (!d || isNaN(d.getTime())) return '';
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        if (fmt === 'YYYY-MM') return `${year}-${month}`;
        return `${year}-${month}-${day}`;
    },
    subtractMonths(date, months) {
        const d = new Date(date);
        d.setMonth(d.getMonth() - months);
        d.setDate(1);
        return d;
    },
    isBefore(date1, date2) {
        return this.parse(date1) < this.parse(date2);
    },
    isAfter(date1, date2) {
        return this.parse(date1) > this.parse(date2);
    },
};

// 內建工具函數
function calculateMovingAverage(stockData, period) {
    const result = [];

    for (let i = period - 1; i < stockData.length; i++) {
        const slice = stockData.slice(i - period + 1, i + 1);
        // 處理陣列格式: [日期, 開盤, 最高, 最低, 收盤, 成交量]
        const sum = slice.reduce((acc, item) => acc + parseFloat(item[4]), 0); // 收盤價
        const average = sum / period;

        result.push({
            date: stockData[i][0], // 日期
            value: Number(average.toFixed(2)),
        });
    }

    return result;
}

function calculateBollingerBands(stockData, period = 20, stdDev = 2) {
    const ma = calculateMovingAverage(stockData, period);
    const bands = [];

    for (let i = 0; i < ma.length; i++) {
        const dataIndex = i + period - 1;
        const slice = stockData.slice(dataIndex - period + 1, dataIndex + 1);

        // 計算標準差
        const prices = slice.map(item => parseFloat(item[4])); // 收盤價
        const mean = ma[i].value;
        const variance = prices.reduce((acc, price) => acc + Math.pow(price - mean, 2), 0) / period;
        const standardDeviation = Math.sqrt(variance);

        bands.push({
            date: ma[i].date,
            upper: Number((mean + stdDev * standardDeviation).toFixed(2)),
            middle: mean,
            lower: Number((mean - stdDev * standardDeviation).toFixed(2)),
        });
    }

    return bands;
}

// 統計計算輔助函數（需定義在 workerMethods 之前）
function calcStats(values) {
    if (!values || values.length === 0) {
        return { mean: null, median: null, last: null, max: null, min: null };
    }

    const sorted = [...values].sort((a, b) => a - b);
    const mean = sorted.reduce((sum, v) => sum + v, 0) / sorted.length;
    const median =
        sorted.length % 2 === 1
            ? sorted[Math.floor(sorted.length / 2)]
            : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    const last = values[values.length - 1];
    const max = sorted[sorted.length - 1];
    const min = sorted[0];

    return {
        mean: parseFloat(mean.toFixed(2)),
        median: parseFloat(median.toFixed(2)),
        last: parseFloat(last.toFixed(2)),
        max: parseFloat(max.toFixed(2)),
        min: parseFloat(min.toFixed(2)),
    };
}

// 計算 EPS 統計值
function calcEpsStats(epsData) {
    if (!epsData || !Array.isArray(epsData)) {
        return { mean: null, median: null, last: null, max: null, min: null };
    }
    const values = epsData.filter(row => row && typeof row[1] === 'number').map(row => row[1]);
    return calcStats(values);
}

// 計算 ROE 統計值
function calcRoeStats(roeData) {
    if (!roeData || !Array.isArray(roeData)) {
        return { mean: null, median: null, last: null, max: null, min: null };
    }
    const values = roeData.filter(row => row && typeof row[1] === 'number').map(row => row[1]);
    return calcStats(values);
}

// 計算本益比統計值（從歷史週線股價 / 近四季 EPS）
function calcPeRatioStats(epsData, weeklyData) {
    if (
        !epsData ||
        !Array.isArray(epsData) ||
        epsData.length === 0 ||
        !weeklyData ||
        !Array.isArray(weeklyData) ||
        weeklyData.length === 0
    ) {
        console.log('[Worker] calcPeRatioStats: 資料不足', {
            epsData: epsData?.length,
            weeklyData: weeklyData?.length,
        });
        return { mean: null, median: null, last: null, max: null, min: null };
    }

    const peRatioValues = [];
    const fiveYearsAgo = new Date();
    fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);
    const fiveYearsAgoTime = fiveYearsAgo.getTime();

    console.log('[Worker] calcPeRatioStats: 開始計算', {
        epsDataLength: epsData.length,
        weeklyDataLength: weeklyData.length,
        fiveYearsAgo: dayjsLite.format(fiveYearsAgo),
    });

    // 遍歷週線股價，計算當時的本益比
    for (let i = 0; i < weeklyData.length; i++) {
        const row = weeklyData[i];
        if (!row || !row[0]) continue;
        const [date, , , , close] = row;
        if (!close || close <= 0) continue;

        // 只計算近 5 年的資料
        const dateObj = dayjsLite.parse(date);
        if (!dateObj || dateObj.getTime() < fiveYearsAgoTime) continue;

        // 找到該日期之前最近的四季 EPS
        let trailing4QEPS = 0;
        let foundCount = 0;
        const dateTime = dateObj.getTime();

        // 向前找最近四季的 EPS
        for (let j = epsData.length - 1; j >= 0; j--) {
            const [epsDate, epsValue] = epsData[j];
            if (!epsDate || epsValue == null) continue;

            const epsDateObj = dayjsLite.parse(epsDate);
            if (epsDateObj && epsDateObj.getTime() <= dateTime) {
                trailing4QEPS += epsValue;
                foundCount++;
                if (foundCount >= 4) break;
            }
        }

        if (foundCount === 4 && trailing4QEPS > 0) {
            const peRatio = close / trailing4QEPS;
            if (peRatio > 0 && peRatio < 1000) {
                // 過濾異常值
                peRatioValues.push(peRatio);
            }
        }
    }

    console.log('[Worker] calcPeRatioStats: 計算完成', {
        peRatioValuesLength: peRatioValues.length,
    });
    const result = calcStats(peRatioValues);
    console.log('[Worker] calcPeRatioStats: 結果', result);
    return result;
}

// 計算殖利率統計值（從歷史週線股價 / 近四季股利）
// fallbackLastPrice：當 priceData 為空時，使用此最新股價計算 trailing yield
function calcDividendYieldStats(dividendData, priceData, fallbackLastPrice = null) {
    if (!dividendData || !Array.isArray(dividendData) || dividendData.length === 0) {
        console.log('[Worker] calcDividendYieldStats: 股利資料不足', {
            dividendData: dividendData?.length,
        });
        return {
            mean: null,
            median: null,
            last: null,
            max: null,
            min: null,
            trailing4q: null,
            value: null,
        };
    }

    const hasPriceData = Array.isArray(priceData) && priceData.length > 0;

    // 無 priceData 但有 fallbackLastPrice：僅計算 trailing yield 與 dividendYieldMap
    if (!hasPriceData && fallbackLastPrice && fallbackLastPrice > 0) {
        console.log(
            '[Worker] calcDividendYieldStats: 無價格資料，使用 fallbackLastPrice',
            fallbackLastPrice
        );

        const getExDate = item =>
            item?.CashExDividendTradingDate ||
            item?.cashExDividendDate ||
            item?.cashExDividendTradingDate ||
            item?.CashExDate ||
            item?.date ||
            item?.exDate ||
            null;
        const getCashAmountFallback = item => {
            const a =
                item?.CashEarningsDistribution ??
                item?.cashEarningsDistribution ??
                item?.cashDividend ??
                item?.CashDividendAmount ??
                0;
            return typeof a === 'number' ? a : parseFloat(a) || 0;
        };
        const getStockAmountFallback = item => {
            const a =
                item?.StockEarningsDistribution ??
                item?.stockEarningsDistribution ??
                item?.StockDividendAmount ??
                0;
            return typeof a === 'number' ? a : parseFloat(a) || 0;
        };
        const toFixedFallback = (value, digits = 2) => {
            if (value == null || !isFinite(value)) return null;
            return parseFloat(value.toFixed(digits));
        };

        const oneYearAgo = new Date();
        oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

        let trailingSum = 0;
        const dividendYieldMap = {};

        for (const item of dividendData) {
            const exDate = getExDate(item);
            if (!exDate) continue;
            const cash = getCashAmountFallback(item);
            const stock = getStockAmountFallback(item);
            const amount = cash + stock * 10;
            if (amount <= 0) continue;

            const yieldRate = toFixedFallback((amount / fallbackLastPrice) * 100);
            const dateKey = item?.date || exDate;
            dividendYieldMap[dateKey] = {
                yieldRate,
                price: toFixedFallback(fallbackLastPrice),
                amount: toFixedFallback(amount),
            };

            const exDateObj = new Date(exDate);
            if (exDateObj >= oneYearAgo) {
                trailingSum += amount;
            }
        }

        const trailingYield =
            trailingSum > 0 ? toFixedFallback((trailingSum / fallbackLastPrice) * 100) : null;

        console.log('[Worker] calcDividendYieldStats (fallback): trailingYield', trailingYield);
        return {
            mean: null,
            median: null,
            last: trailingYield,
            max: null,
            min: null,
            trailing4q: trailingYield,
            value: trailingYield,
            yearlyDetails: [],
            dividendYieldMap,
        };
    }

    if (!hasPriceData) {
        console.log('[Worker] calcDividendYieldStats: 資料不足', {
            dividendData: dividendData?.length,
            priceData: priceData?.length,
        });
        return {
            mean: null,
            median: null,
            last: null,
            max: null,
            min: null,
            trailing4q: null,
            value: null,
        };
    }

    const getCashAmount = item => {
        const a =
            item?.CashEarningsDistribution ??
            item?.cashEarningsDistribution ??
            item?.cashDividend ??
            item?.CashDividendAmount ??
            0;
        return typeof a === 'number' ? a : parseFloat(a) || 0;
    };
    const getStockAmount = item => {
        const a =
            item?.StockEarningsDistribution ??
            item?.stockEarningsDistribution ??
            item?.StockDividendAmount ??
            0;
        return typeof a === 'number' ? a : parseFloat(a) || 0;
    };
    const getClose = row => {
        if (!Array.isArray(row)) return null;
        const close = row[4] ?? row[1];
        return typeof close === 'number' ? close : parseFloat(close) || null;
    };
    const toFixedNumber = (value, digits = 2) => {
        if (value == null || !isFinite(value)) return null;
        return parseFloat(value.toFixed(digits));
    };

    // 建立日期到股價的映射（priceData: [[date, open, high, low, close, volume], ...]）
    const priceMap = new Map();
    for (const row of priceData) {
        if (!row || !row[0]) continue;
        const dateObj = dayjsLite.parse(row[0]);
        if (!dateObj || isNaN(dateObj.getTime())) continue;
        const close = getClose(row);
        if (close && close > 0) {
            const dateStr = dayjsLite.format(dateObj, 'YYYY-MM-DD');
            priceMap.set(dateStr, close);
        }
    }

    // 找最接近日期的股價
    const findNearestPrice = targetDateStr => {
        if (!targetDateStr) return null;
        const targetDate = dayjsLite.parse(targetDateStr);
        if (!targetDate || isNaN(targetDate.getTime())) return null;

        // 先試精確匹配
        const exactMatch = priceMap.get(dayjsLite.format(targetDate, 'YYYY-MM-DD'));
        if (exactMatch) return exactMatch;

        // 找前後最近的
        let nearestPrice = null;
        let minDiff = Infinity;
        for (const [dateStr, price] of priceMap) {
            const date = dayjsLite.parse(dateStr);
            const diff = Math.abs(date.getTime() - targetDate.getTime());
            if (diff < minDiff) {
                minDiff = diff;
                nearestPrice = price;
            }
        }
        return nearestPrice;
    };

    // 處理每筆配息/配股，計算該次殖利率
    const processedDividends = [];
    for (const item of dividendData) {
        const cashEx = item?.CashExDividendTradingDate || null;
        const stockEx = item?.StockExDividendTradingDate || null;
        const date = item?.date || cashEx || stockEx;
        if (!date) continue;

        const cash = getCashAmount(item);
        const stock = getStockAmount(item);
        if (cash === 0 && stock === 0) continue;

        // 用除息日或除權日找股價
        const exDate = cashEx || stockEx;
        const price = findNearestPrice(exDate);
        if (!price || price <= 0) continue;

        const amount = cash + stock * 10;
        const yieldRate = (amount / price) * 100;

        const yearDateObj = dayjsLite.parse(date);
        if (!yearDateObj || isNaN(yearDateObj.getTime())) continue;
        const year = yearDateObj.getFullYear();

        processedDividends.push({
            date: date,
            exDate: exDate,
            year: year,
            cash: cash,
            stock: stock,
            amount: amount,
            price: price,
            yieldRate: yieldRate,
        });

        console.log(
            `[殖利率debug] 配息: ${date} 現金:${cash} 股票:${stock} 股價:${price} 殖利率:${yieldRate.toFixed(2)}%`
        );
    }

    // 按年度分組，計算該年度配息總和與平均股價
    const fiveYearsAgo = new Date();
    fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);
    const fiveYearsAgoTime = fiveYearsAgo.getTime();
    const currentYear = new Date().getFullYear();

    const yearData = new Map();
    for (const item of processedDividends) {
        const yearDateObj = dayjsLite.parse(item.date);
        if (!yearDateObj || yearDateObj.getTime() < fiveYearsAgoTime) continue;

        const year = item.year;
        if (!yearData.has(year)) {
            yearData.set(year, { total: 0, count: 0 });
        }
        const data = yearData.get(year);
        data.total += item.amount;
        data.count++;
    }

    // 計算每年的平均股價（從 priceData）
    const yearAvgPriceMap = new Map();
    for (const row of priceData) {
        if (!row || !row[0]) continue;
        const dateObj = dayjsLite.parse(row[0]);
        if (!dateObj || isNaN(dateObj.getTime())) continue;
        const year = dateObj.getFullYear();
        const close = getClose(row);
        if (!close || close <= 0) continue;

        if (!yearAvgPriceMap.has(year)) {
            yearAvgPriceMap.set(year, { sum: 0, count: 0 });
        }
        const data = yearAvgPriceMap.get(year);
        data.sum += close;
        data.count++;
    }

    // 計算年度殖利率
    const yearlyYields = [];
    for (let year = currentYear - 4; year <= currentYear; year++) {
        const divData = yearData.get(year);
        const priceData = yearAvgPriceMap.get(year);

        if (!divData || divData.total <= 0) {
            console.log(`[殖利率debug] 年:${year} 無配息`);
            continue;
        }

        if (!priceData || priceData.count === 0) {
            console.log(`[殖利率debug] 年:${year} 無股價資料`);
            continue;
        }

        const avgPrice = priceData.sum / priceData.count;
        const yieldValue = (divData.total / avgPrice) * 100;

        yearlyYields.push({ year, value: yieldValue, total: divData.total, avgPrice });
        console.log(
            `[殖利率debug] 年:${year} 配息總額:${divData.total.toFixed(2)} 平均股價:${avgPrice.toFixed(2)} 殖利率:${yieldValue.toFixed(2)}%`
        );
    }

    // 計算 last/trailing4q（近一年）
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    const trailingDividends = processedDividends.filter(d => {
        const dateObj = dayjsLite.parse(d.date);
        return dateObj && dateObj >= oneYearAgo;
    });
    const trailingSum = trailingDividends.reduce((sum, d) => sum + d.amount, 0);

    // 用最新股價計算近一年殖利率
    let lastPrice = null;
    if (priceData.length > 0) {
        const lastRow = priceData[priceData.length - 1];
        lastPrice = getClose(lastRow);
    }
    const trailingYield =
        lastPrice && trailingSum > 0 ? toFixedNumber((trailingSum / lastPrice) * 100) : null;

    console.log(
        `[殖利率debug] 近一年配息:${trailingSum.toFixed(2)} 最新股價:${lastPrice} trailing:${trailingYield}%`
    );

    // 統計近5年
    const yieldValues = yearlyYields.map(item => item.value).sort((a, b) => a - b);
    console.log('[殖利率debug] yieldValues:', yieldValues);

    const mean = yieldValues.length
        ? yieldValues.reduce((sum, v) => sum + v, 0) / yieldValues.length
        : null;
    const median = yieldValues.length
        ? yieldValues.length % 2 === 1
            ? yieldValues[Math.floor(yieldValues.length / 2)]
            : (yieldValues[yieldValues.length / 2 - 1] + yieldValues[yieldValues.length / 2]) / 2
        : null;
    const max = yieldValues.length ? Math.max(...yieldValues) : null;
    const min = yieldValues.length ? Math.min(...yieldValues) : null;

    // 計算 value（優先使用近 12 個月追蹤殖利率，避免年初只有部分月份導致偏低）
    let value = null;
    if (trailingYield != null) {
        value = trailingYield;
    } else {
        const currentYearData = yearlyYields.find(y => y.year === currentYear);
        const lastYearData = yearlyYields.find(y => y.year === currentYear - 1);
        if (currentYearData) {
            value = toFixedNumber(currentYearData.value);
        } else if (lastYearData) {
            value = toFixedNumber(lastYearData.value);
        }
    }

    // 整理年度詳細資料
    const yearlyDetails = yearlyYields.map(y => ({
        year: y.year,
        total: toFixedNumber(y.total),
        avgPrice: toFixedNumber(y.avgPrice),
        yieldRate: toFixedNumber(y.value),
    }));

    // 建立每筆配息的殖利率映射（用 date 作為 key，讓前端可以合併回 data.dividend）
    const dividendYieldMap = {};
    for (const d of processedDividends) {
        // 使用 date 作為唯一識別，因為每筆配息的 date 應該是唯一的
        dividendYieldMap[d.date] = {
            yieldRate: toFixedNumber(d.yieldRate),
            price: toFixedNumber(d.price),
            amount: toFixedNumber(d.amount),
        };
    }

    const result = {
        mean: toFixedNumber(mean),
        median: toFixedNumber(median),
        last: trailingYield,
        max: toFixedNumber(max),
        min: toFixedNumber(min),
        trailing4q: trailingYield,
        value,
        yearlyDetails, // 年度詳細資料
        dividendYieldMap, // 每筆配息的殖利率映射（用 date 作為 key）
    };

    console.log('[殖利率debug] mean:', mean, 'median:', median, 'max:', max, 'min:', min);
    console.log('[Worker] calcDividendYieldStats: 結果', result);
    return result;
}

// Worker 方法映射
const workerMethods = {
    ping: async function () {
        return 'Trend Worker Pong! ' + new Date().toISOString();
    },

    calcSingleStockPriceStats: async function (params) {
        try {
            const { stockData, trendParams = {} } = params;

            if (!stockData || stockData.length === 0) {
                throw new Error('股價資料為空');
            }

            const { maPeriod = 20, bbPeriod = 20, bbStdDev = 2 } = trendParams;

            // 計算移動平均線
            const ma = calculateMovingAverage(stockData, maPeriod);

            // 計算布林通道
            const bollingerBands = calculateBollingerBands(stockData, bbPeriod, bbStdDev);

            return {
                success: true,
                movingAverage: ma,
                bollingerBands,
                processedAt: new Date().toISOString(),
            };
        } catch (error) {
            return {
                success: false,
                error: error.message,
                processedAt: new Date().toISOString(),
            };
        }
    },

    /**
     * 計算持股比例圓餅圖資料
     * @param {Object} params - { stockList: Array<{name, marketValue}> }
     * @returns {Array} 持股比例圖資料（不含 color，由 Vue 元件自行定義）
     */
    calcAllStockHoldingPieData: async function (params) {
        try {
            const { stockList = [] } = params;

            // 新增 log：顯示收到的 stockList
            console.log(
                '[worker] calcAllStockHoldingPieData stockList:',
                JSON.stringify(stockList)
            );

            const filtered = stockList.filter(item => item.marketValue > 0);
            // 新增 log：顯示過濾後的資料
            console.log('[worker] calcAllStockHoldingPieData filtered:', JSON.stringify(filtered));

            const result = filtered
                .map(item => ({
                    id: item.id,
                    name: item.name,
                    value: item.marketValue,
                }))
                .sort((a, b) => b.value - a.value);

            return {
                success: true,
                data: result,
            };
        } catch (error) {
            return { success: false, error: error.message, data: [] };
        }
    },

    /**
     * 計算股債金比例圓餅圖資料
     * @param {Object} params - { stockList: Array<{name, marketValue}> }
     * @returns {Array} 股債金比例圖資料（不含 color，由 Vue 元件自行定義）
     */
    calcAllStockHoldingCategoryPieData: async function (params) {
        try {
            const { stockList = [] } = params;

            const categories = {
                stock: { name: '股票', value: 0 },
                bond: { name: '債券', value: 0 },
                gold: { name: '黃金', value: 0 },
            };

            stockList.forEach(item => {
                if (item.marketValue <= 0) return;
                categories[getHoldingCategoryKey(item)].value += item.marketValue;
            });

            const result = Object.values(categories).filter(cat => cat.value > 0);
            return { success: true, data: result };
        } catch (error) {
            return { success: false, error: error.message, data: [] };
        }
    },

    /**
     * 計算股利走勢圖資料（近15個月）
     * @param {Object} params - { stockList: Array<{data, trade}> }
     * @returns {Object} { labels, historyData, futureData }
     */
    calcAllStockDividendHistogramData: async function (params) {
        try {
            const { stockList = [], usdDailyData = [], usdWeeklyData = [] } = params;
            console.log('stockList', stockList);

            const fifteenMonthsAgo = dayjsLite.subtractMonths(new Date(), 15);
            const today = dayjsLite.format(new Date());

            const monthMap = {};

            console.log(
                '[worker] calcAllStockDividendHistogramData stockList.length:',
                stockList.length
            );
            stockList.forEach((stock, stockIdx) => {
                const dividendData = stock.data?.dividend || [];
                const holding = stock.trade?.holding || [];

                console.log(
                    `[worker] stock[${stockIdx}] ${stock.name} dividendData.length:`,
                    dividendData.length,
                    'holding.length:',
                    holding.length
                );

                if (!holding.length || !dividendData.length) return;

                dividendData.forEach((div, divIdx) => {
                    const paymentDate = div.CashDividendPaymentDate || div.paymentDate || '';
                    const exDividendDate =
                        div.CashExDividendTradingDate || div.exDividendDate || '';
                    const cashDividend =
                        parseFloat(div.CashEarningsDistribution || div.cashDividend) || 0;

                    if (!paymentDate || cashDividend <= 0) {
                        console.log(
                            `[worker]  skip div[${divIdx}] paymentDate:`,
                            paymentDate,
                            'cashDividend:',
                            cashDividend
                        );
                        return;
                    }

                    // 標準化日期格式
                    const normalizeDate = dateStr => {
                        if (!dateStr) return '';
                        if (dateStr.length === 8 && /^\d{8}$/.test(dateStr)) {
                            return `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`;
                        }
                        return dateStr;
                    };

                    const normalizedPaymentDate = normalizeDate(paymentDate);
                    const normalizedExDividendDate = normalizeDate(exDividendDate);

                    if (dayjsLite.isBefore(normalizedPaymentDate, fifteenMonthsAgo)) {
                        console.log(
                            `[worker]  skip div[${divIdx}] paymentDate(${normalizedPaymentDate}) < fifteenMonthsAgo(${dayjsLite.format(fifteenMonthsAgo)})`
                        );
                        return;
                    }

                    // 計算持股數
                    let sharesOnDate = 0;
                    const refDate = normalizedExDividendDate || normalizedPaymentDate;
                    holding.forEach(record => {
                        const recordDate = record.date || '';
                        // 需在除息日「前」持有才能領息，除息日當天買入不算
                        if (!recordDate || recordDate >= refDate) return;

                        if (!record.type || record.type === 'buy') {
                            sharesOnDate += parseFloat(record.shares) || 0;
                        } else if (record.type === 'sell') {
                            sharesOnDate -= parseFloat(record.shares) || 0;
                        }
                    });

                    sharesOnDate = Math.max(0, sharesOnDate);
                    if (sharesOnDate <= 0) {
                        console.log(`[worker]  skip div[${divIdx}] sharesOnDate <= 0`);
                        return;
                    }

                    // USD 股票需過小數點日匤率換算為 TWD
                    const currency = stock.currency || 'TWD';
                    const getRateByDate = createRateLookup(currency, usdDailyData, usdWeeklyData);
                    const exchangeRate = getRateByDate(
                        normalizedExDividendDate || normalizedPaymentDate
                    );
                    const dividendIncome = Math.round(sharesOnDate * cashDividend * exchangeRate);
                    const isFuture = normalizedPaymentDate > today;

                    // 按月彙總
                    const month = dayjsLite.format(normalizedPaymentDate, 'YYYY-MM');
                    if (!monthMap[month]) monthMap[month] = { history: 0, future: 0 };

                    if (isFuture) {
                        monthMap[month].future += dividendIncome;
                    } else {
                        monthMap[month].history += dividendIncome;
                    }

                    console.log(
                        `[worker]  add div[${divIdx}] month: ${month}, isFuture: ${isFuture}, dividendIncome: ${dividendIncome}`
                    );
                });
            });

            // 取得排序後的月份列表
            const months = Object.keys(monthMap)
                .filter(m => dayjsLite.isAfter(m + '-01', fifteenMonthsAgo))
                .sort();

            // 轉換為圖表格式
            const labels = months.map(m => m + '-01');
            const historyData = months.map(m => monthMap[m].history);
            const futureData = months.map(m => monthMap[m].future);

            console.log('[worker] calcAllStockDividendHistogramData result:', {
                labels,
                historyData,
                futureData,
            });

            return {
                success: true,
                data: { labels, historyData, futureData },
            };
        } catch (error) {
            return {
                success: false,
                error: error.message,
                data: { labels: [], historyData: [], futureData: [] },
            };
        }
    },

    /**
     * 計算所有股票每週價差走勢圖資料（近6個月）
     * 根據 trade.holding 計算每週價差，已賣出則從 priceDiffHistory 計算
     * 使用 weekly 資料以提升效能並避免美股台股交易日不同步問題
     * @param {Object} params - { stockList: Array<{id, name, trade, data}> }
     * @returns {Object} { labels: string[], datasets: Array }
     */
    calcAllStockPriceDiffTrendData: async function (params) {
        try {
            const { stockList = [] } = params;
            const sixMonthsAgo = new Date();
            sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
            sixMonthsAgo.setHours(0, 0, 0, 0);

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            // 收集所有有持股或有賣出記錄的股票
            const stocksWithTrade = stockList.filter(
                stock =>
                    stock.trade?.holding?.length > 0 || stock.trade?.priceDiffHistory?.length > 0
            );
            console.log(
                '[PD-Worker] stocksWithTrade:',
                stocksWithTrade.map(s => ({
                    id: s.id,
                    name: s.name,
                    holding: s.trade?.holding?.length,
                    priceDiffHistory: s.trade?.priceDiffHistory?.length,
                }))
            );

            if (stocksWithTrade.length === 0) {
                console.log('[PD-Worker] 無持股或賣出記錄，直接回傳空');
                return { success: true, data: { labels: [], datasets: [], totalTrend: [] } };
            }

            // 建立週範圍（6個月，每週一到週日，週key為週一）
            const weekRange = [];
            let weekStart = new Date(sixMonthsAgo);
            // 將 weekStart 調整到最近的週一
            while (weekStart.getDay() !== 1) {
                weekStart.setDate(weekStart.getDate() + 1);
            }
            while (weekStart <= today) {
                weekRange.push(dayjsLite.format(weekStart, 'YYYY-MM-DD'));
                weekStart.setDate(weekStart.getDate() + 7);
            }
            // 若最後一個週期不是今天，則補一個 today
            if (
                weekRange.length === 0 ||
                weekRange[weekRange.length - 1] !== dayjsLite.format(today, 'YYYY-MM-DD')
            ) {
                weekRange.push(dayjsLite.format(today, 'YYYY-MM-DD'));
            }
            console.log(
                '[PD-Worker] weekRange:',
                weekRange[0],
                '~',
                weekRange[weekRange.length - 1],
                '共',
                weekRange.length,
                '週 (週一到週日)'
            );

            // 每支股票的每週價差資料
            const stockWeeklyPriceDiff = {};
            // 總價差走勢
            const totalWeeklyPriceDiff = {};
            // 每支股票的每週市值資料
            const stockWeeklyMarketValue = {};
            // 總市值走勢
            const totalWeeklyMarketValue = {};
            // 每支股票的每週本金資料
            const stockWeeklyPrincipal = {};
            // 總本金走勢
            const totalWeeklyPrincipal = {};
            weekRange.forEach(week => {
                totalWeeklyPriceDiff[week] = 0;
                totalWeeklyMarketValue[week] = 0;
                totalWeeklyPrincipal[week] = 0;
            });

            // 處理每支股票

            for (const stock of stocksWithTrade) {
                const stockId = stock.id;
                const holding = stock.trade?.holding || [];
                const priceDiffHistory = stock.trade?.priceDiffHistory || [];
                const dailyData = stock.data?.daily || [];
                const weeklyData = stock.data?.weekly || [];
                const currency = stock.currency || 'TWD';
                const stockLastPrice = stock.lastPrice || 0; // 即時最新價
                const usdDailyData = stock.usdDailyData || [];
                const usdWeeklyData = stock.usdWeeklyData || [];

                // 取得指定日期的 USD/TWD 匯率（使用共用匯率工具，日線優先、週線 fallback）
                const getUsdRate = createRateLookup(currency, usdDailyData, usdWeeklyData);

                // 建立日期->收盤價映射（統一 key 為 YYYY-MM-DD，優先用日線）
                const priceData = dailyData.length > 0 ? dailyData : weeklyData;
                const priceMap = {};
                priceData.forEach(item => {
                    // 判斷資料格式：基金格式為 [date, close]，股票格式為 [date, open, high, low, close, volume]
                    let dateRaw = item[0];
                    const close = item.length === 2 ? item[1] : item[4];
                    let dateKey;
                    if (
                        typeof dateRaw === 'string' &&
                        dateRaw.length === 8 &&
                        /^\d{8}$/.test(dateRaw)
                    ) {
                        // 20250715 -> 2025-07-15
                        dateKey = `${dateRaw.substring(0, 4)}-${dateRaw.substring(4, 6)}-${dateRaw.substring(6, 8)}`;
                    } else if (typeof dateRaw === 'string' && dateRaw.includes('/')) {
                        // 2025/07/15 -> 2025-07-15
                        dateKey = dateRaw.replace(/\//g, '-');
                    } else {
                        dateKey = String(dateRaw);
                    }
                    // 最終 key 統一為 YYYY-MM-DD
                    dateKey = dayjsLite.format(dateKey, 'YYYY-MM-DD');
                    const closePrice = parseFloat(close) || 0;
                    priceMap[dateKey] = closePrice;
                });
                console.log(
                    `[PD-Worker][${stockId}] priceMap keys:`,
                    Object.keys(priceMap).length,
                    'sample:',
                    Object.keys(priceMap).slice(0, 3)
                );

                // 建立賣出記錄映射（按日期）
                const sellMap = {};
                priceDiffHistory.forEach(record => {
                    if (record.type === 'sell' && record.date) {
                        if (!sellMap[record.date]) {
                            sellMap[record.date] = [];
                        }
                        sellMap[record.date].push({
                            date: record.date,
                            shares: parseFloat(record.shares) || 0,
                            price: parseFloat(record.price) || 0,
                            cost: parseFloat(record.cost) || 0,
                            avgCostPrice: parseFloat(record.avgCostPrice) || 0,
                            sources: record.sources || [],
                        });
                    }
                });
                console.log(`[PD-Worker][${stockId}] sellMap keys:`, Object.keys(sellMap));

                stockWeeklyPriceDiff[stockId] = {};
                stockWeeklyMarketValue[stockId] = {};
                stockWeeklyPrincipal[stockId] = {};

                // 用於追蹤目前持股狀態（先進先出）
                // holding 已扣除所有賣出，需從 priceDiffHistory sources 加回賣出股份
                // 才能正確計算歷史各週的持股狀態，避免 FIFO 雙重扣除
                const originalHoldings = holding.map(h => ({
                    date: h.date || '',
                    price: parseFloat(h.price) || 0,
                    shares: parseFloat(h.shares) || 0,
                }));
                priceDiffHistory.forEach(record => {
                    if (record.type !== 'sell' || !record.sources) return;
                    record.sources.forEach(rawSource => {
                        // 相容 Vue DevTools 匯出的 _custom 包裝格式
                        const source = rawSource?._custom?.value ?? rawSource;
                        const buyDate = source.buyDate;
                        const soldShares = parseFloat(source.soldShares) || 0;
                        if (!buyDate || soldShares <= 0) return;
                        const lot = originalHoldings.find(h => h.date === buyDate);
                        if (lot) {
                            lot.shares += soldShares;
                        } else {
                            // 此批次已全部賣出，不在 holding 中，需重新加入
                            originalHoldings.push({
                                date: buyDate,
                                price: parseFloat(source.buyPrice) || 0,
                                shares: soldShares,
                            });
                        }
                    });
                });
                originalHoldings.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
                let currentHoldings = originalHoldings.map(h => ({ ...h }));
                console.log(
                    `[PD-Worker][${stockId}] 重建後初始持股`,
                    JSON.stringify(currentHoldings)
                );

                // 逐週計算價差
                for (const week of weekRange) {
                    // 判斷是否為最後一週且 week === today
                    let weekClosePrice = null;
                    let foundDate = null;
                    const weekIdx = weekRange.indexOf(week);
                    const isLastWeek = weekIdx === weekRange.length - 1;
                    const todayStr = dayjsLite.format(new Date(), 'YYYY-MM-DD');
                    if (isLastWeek && week === todayStr) {
                        // 最後一週只統計週一到 today
                        for (let i = 0; i <= 6; i++) {
                            const checkDate = new Date(week);
                            checkDate.setDate(checkDate.getDate() - (6 - i));
                            // 週一到 today
                            if (checkDate > new Date(todayStr)) continue;
                            const checkDateStr = dayjsLite.format(checkDate, 'YYYY-MM-DD');
                            if (priceMap[checkDateStr]) {
                                weekClosePrice = priceMap[checkDateStr];
                                foundDate = checkDateStr;
                            }
                        }
                        // 若有即時最新價，最後一週直接使用 lastPrice
                        // 確保圖表最後一點與列表顯示的價差一致（避免日線 close 與即時價不同）
                        if (stockLastPrice > 0) {
                            weekClosePrice = stockLastPrice;
                            foundDate = todayStr;
                            console.log(
                                `[PD-Worker][${stockId}][${week}] 最後一週使用即時最新價: ${stockLastPrice}`
                            );
                        } else if (weekClosePrice != null) {
                            console.log(
                                `[PD-Worker][${stockId}][${week}] 最後一週價格來源: ${foundDate} = ${weekClosePrice}`
                            );
                        } else {
                            // 若最後一週找不到價格，則自動帶入上一週的週價格
                            if (weekIdx > 0) {
                                const prevWeek = weekRange[weekIdx - 1];
                                if (
                                    stockWeeklyPriceDiff[stockId][prevWeek + '_closePrice'] !==
                                    undefined
                                ) {
                                    weekClosePrice =
                                        stockWeeklyPriceDiff[stockId][prevWeek + '_closePrice'];
                                    foundDate =
                                        stockWeeklyPriceDiff[stockId][prevWeek + '_closeDate'] ||
                                        null;
                                    console.log(
                                        `[PD-Worker][${stockId}][${week}] 最後一週價格遞延自上一週: ${foundDate} = ${weekClosePrice}`
                                    );
                                }
                            }
                        }
                    } else {
                        // 一般週期，週一到週日
                        for (let i = 6; i >= 0; i--) {
                            const checkDate = new Date(week);
                            checkDate.setDate(checkDate.getDate() + i);
                            const checkDateStr = dayjsLite.format(checkDate, 'YYYY-MM-DD');
                            if (priceMap[checkDateStr]) {
                                weekClosePrice = priceMap[checkDateStr];
                                foundDate = checkDateStr;
                                break;
                            }
                        }
                        if (weekClosePrice != null) {
                            console.log(
                                `[PD-Worker][${stockId}][${week}] 週價格來源: ${foundDate} = ${weekClosePrice}`
                            );
                        }
                        // 若本週找不到價格，則自動帶入上一週的週價格
                        if (weekClosePrice == null) {
                            if (weekIdx > 0) {
                                const prevWeek = weekRange[weekIdx - 1];
                                if (
                                    stockWeeklyPriceDiff[stockId][prevWeek + '_closePrice'] !==
                                    undefined
                                ) {
                                    weekClosePrice =
                                        stockWeeklyPriceDiff[stockId][prevWeek + '_closePrice'];
                                    foundDate =
                                        stockWeeklyPriceDiff[stockId][prevWeek + '_closeDate'] ||
                                        null;
                                    console.log(
                                        `[PD-Worker][${stockId}][${week}] 週價格遞延自上一週: ${foundDate} = ${weekClosePrice}`
                                    );
                                }
                            }
                        }
                    }
                    // 記錄本週週價格與日期，供下週遞延
                    stockWeeklyPriceDiff[stockId][week + '_closePrice'] = weekClosePrice;
                    stockWeeklyPriceDiff[stockId][week + '_closeDate'] = foundDate;

                    const valuationDate = foundDate || week;

                    // 檢查這週是否有賣出（查找這週7天內）
                    let weekSellRecords = [];
                    for (let i = 0; i < 7; i++) {
                        const checkDate = new Date(week);
                        checkDate.setDate(checkDate.getDate() - i);
                        const checkDateStr = dayjsLite.format(checkDate, 'YYYY-MM-DD');
                        if (sellMap[checkDateStr]) {
                            weekSellRecords = weekSellRecords.concat(sellMap[checkDateStr]);
                        }
                    }

                    if (weekSellRecords.length > 0) {
                        for (const sellRecord of weekSellRecords) {
                            // 賣出當天：用賣出價計算價差
                            let sharesToSell = sellRecord.shares;
                            let sellPriceDiff = 0;
                            const sellDate = sellRecord.date || week; // 使用賣出日期，若無則使用週日期

                            // 先進先出賣出
                            const newHoldings = [];
                            for (const h of currentHoldings) {
                                if (sharesToSell <= 0) {
                                    newHoldings.push(h);
                                    continue;
                                }

                                // 只處理在賣出日期前買入的持股
                                if (h.date > sellDate) {
                                    newHoldings.push(h);
                                    continue;
                                }

                                if (h.shares <= sharesToSell) {
                                    // 全部賣出這筆（匯率：賣出收入用賣出日匯率，成本用買入日匯率）
                                    if (currency === 'USD') {
                                        sellPriceDiff +=
                                            sellRecord.price * h.shares * getUsdRate(sellDate) -
                                            h.price * h.shares * getUsdRate(h.date);
                                    } else {
                                        sellPriceDiff += (sellRecord.price - h.price) * h.shares;
                                    }
                                    sharesToSell -= h.shares;
                                } else {
                                    // 部分賣出
                                    if (currency === 'USD') {
                                        sellPriceDiff +=
                                            sellRecord.price * sharesToSell * getUsdRate(sellDate) -
                                            h.price * sharesToSell * getUsdRate(h.date);
                                    } else {
                                        sellPriceDiff +=
                                            (sellRecord.price - h.price) * sharesToSell;
                                    }
                                    newHoldings.push({
                                        ...h,
                                        shares: h.shares - sharesToSell,
                                    });
                                    sharesToSell = 0;
                                }
                            }
                            currentHoldings = newHoldings;

                            // 匯率已在上方各 lot 計算時分別處理，不再統一乘算

                            // 賣出已實現損益不加入圖表（圖表僅顯示未實現價差，與持股 table 一致）
                            // FIFO 更新 currentHoldings 仍繼續執行，以正確追蹤歷史各週持股狀態
                            void sellPriceDiff;
                        }
                    }

                    // 計算當週持有部位的未實現價差
                    if (weekClosePrice && weekClosePrice > 0) {
                        let unrealizedPriceDiff = 0;

                        for (const h of currentHoldings) {
                            // 使用實際估值日，避免週中買入的部位被延到下一週才反映在圖表。
                            if (h.date && h.date <= valuationDate && h.shares > 0) {
                                // USD 股票：市值用當週匯率，成本用買入日匯率（與 calcHoldingMetrics 一致）
                                if (currency === 'USD') {
                                    const marketVal =
                                        weekClosePrice * h.shares * getUsdRate(valuationDate);
                                    const costVal = h.price * h.shares * getUsdRate(h.date);
                                    unrealizedPriceDiff += marketVal - costVal;
                                } else {
                                    unrealizedPriceDiff += (weekClosePrice - h.price) * h.shares;
                                }
                            }
                        }

                        if (!stockWeeklyPriceDiff[stockId][week]) {
                            stockWeeklyPriceDiff[stockId][week] = 0;
                        }
                        stockWeeklyPriceDiff[stockId][week] += Math.round(unrealizedPriceDiff);

                        // 計算市值：持股數量 × 週收盤價 × 匯率（若為美股）
                        let marketValue = 0;
                        const totalShares = currentHoldings.reduce((sum, h) => {
                            if (h.date && h.date <= valuationDate && h.shares > 0) {
                                return sum + h.shares;
                            }
                            return sum;
                        }, 0);
                        marketValue = totalShares * weekClosePrice;

                        // 匯率換算
                        if (currency === 'USD') {
                            const usdRate = getUsdRate(valuationDate);
                            marketValue = marketValue * usdRate;
                        }

                        stockWeeklyMarketValue[stockId][week] = Math.round(marketValue);

                        // 計算本金：每筆持股用買入日匯率（與 calcHoldingMetrics 一致）
                        let principal = 0;
                        for (const h of currentHoldings) {
                            if (h.date && h.date <= valuationDate && h.shares > 0) {
                                if (currency === 'USD') {
                                    principal += h.shares * h.price * getUsdRate(h.date);
                                } else {
                                    principal += h.shares * h.price;
                                }
                            }
                        }

                        stockWeeklyPrincipal[stockId][week] = Math.round(principal);

                        // 加入詳細 log：記錄每週的價格和持股狀態
                        console.log(
                            `[PD-Worker][${stockId}][${week}] 估值日=${valuationDate}, 週價格=${weekClosePrice}, 持股=${currentHoldings.length}筆, 總股數=${totalShares}, 市值=${Math.round(marketValue)}, 未實現價差=${Math.round(unrealizedPriceDiff)}, 週總價差=${stockWeeklyPriceDiff[stockId][week]}`
                        );
                    } else {
                        console.log(
                            `[PD-Worker][${stockId}][${week}] 無週價格資料 weekClosePrice=${weekClosePrice}`
                        );
                    }

                    // 累加到總價差
                    if (stockWeeklyPriceDiff[stockId][week] !== undefined) {
                        totalWeeklyPriceDiff[week] += stockWeeklyPriceDiff[stockId][week];
                        console.log(
                            `[PD-Worker][${week}] 累加後總價差=${totalWeeklyPriceDiff[week]}`
                        );
                    }
                    // 累加到總市值
                    if (stockWeeklyMarketValue[stockId][week] !== undefined) {
                        totalWeeklyMarketValue[week] += stockWeeklyMarketValue[stockId][week];
                        console.log(
                            `[PD-Worker][${week}] 累加後總市值=${totalWeeklyMarketValue[week]}`
                        );
                    }
                    // 累加到總本金
                    if (stockWeeklyPrincipal[stockId][week] !== undefined) {
                        totalWeeklyPrincipal[week] += stockWeeklyPrincipal[stockId][week];
                        console.log(
                            `[PD-Worker][${week}] 累加後總本金=${totalWeeklyPrincipal[week]}`
                        );
                    }

                    // 印出最後一週的持股狀態與累積股數
                    if (week === weekRange[weekRange.length - 1]) {
                        const totalShares = currentHoldings.reduce((sum, h) => sum + h.shares, 0);
                        console.log(
                            `[PD-Worker][${stockId}][${week}] 最後一週持股狀態:`,
                            JSON.stringify(currentHoldings),
                            '累積股數:',
                            totalShares
                        );
                    }
                }
            }

            // 過濾掉沒有資料的週（只保留有交易的週）
            const validWeeks = weekRange.filter(week => {
                // 檢查是否有任何股票在這週有資料
                return stocksWithTrade.some(
                    stock => stockWeeklyPriceDiff[stock.id]?.[week] !== undefined
                );
            });
            console.log('[PD-Worker] validWeeks:', validWeeks.length);

            // 轉換為圖表格式（每週一個資料點，不需要補值）
            // labels 改為每週最後一天（週日或 today）
            const todayStr = dayjsLite.format(new Date(), 'YYYY-MM-DD');

            /**
             * 計算某週的 label（週日日期或 today）
             * 若週日 >= today 且非最後一週的 today 條目，返回 null（不顯示）
             */
            const getWeekLabel = week => {
                const weekIdx = weekRange.indexOf(week);
                const isLastWeek = weekIdx === weekRange.length - 1;
                if (isLastWeek && week === todayStr) {
                    return todayStr;
                }
                const weekEndDate = new Date(week);
                weekEndDate.setDate(weekEndDate.getDate() + 6);
                const weekEndStr = dayjsLite.format(weekEndDate, 'YYYY-MM-DD');
                // 若週日 >= today，代表這週尚未完成，且已有另一個 today 條目代表它 → 排除
                if (weekEndStr >= todayStr) {
                    return null;
                }
                return weekEndStr;
            };

            // 同時過濾 validWeeks，確保 labels、datasets、totalTrend 長度完全一致
            // 避免 labels.filter(Boolean) 濾掉某些週後與 datasets 陣列長度不一致，導致 tooltip 錯位
            const finalWeeks = validWeeks.filter(week => getWeekLabel(week) !== null);
            console.log('[PD-Worker] finalWeeks (顯示用):', finalWeeks.length);

            const labels = finalWeeks.map(week => getWeekLabel(week));

            const totalTrend = finalWeeks.map((week, idx) => {
                // 印出最新一週的詳細資訊
                if (idx === finalWeeks.length - 1) {
                    const detail = stocksWithTrade.map(stock => ({
                        stockId: stock.id,
                        stockName: stock.name,
                        priceDiff: stockWeeklyPriceDiff[stock.id]?.[week] || 0,
                    }));
                    console.log('[PD-Worker] 最新一週', {
                        week,
                        total: totalWeeklyPriceDiff[week] || 0,
                        detail,
                    });
                }
                return totalWeeklyPriceDiff[week] || 0;
            });

            // 總市值走勢
            const totalMarketValueTrend = finalWeeks.map((week, idx) => {
                if (idx === finalWeeks.length - 1) {
                    console.log('[PD-Worker] 最新一週市值', {
                        week,
                        totalMarketValue: totalWeeklyMarketValue[week] || 0,
                    });
                }
                return totalWeeklyMarketValue[week] || 0;
            });

            // 總本金走勢
            const totalPrincipalTrend = finalWeeks.map((week, idx) => {
                if (idx === finalWeeks.length - 1) {
                    console.log('[PD-Worker] 最新一週本金', {
                        week,
                        totalPrincipal: totalWeeklyPrincipal[week] || 0,
                    });
                }
                return totalWeeklyPrincipal[week] || 0;
            });

            // 每支股票的資料集（每週一個資料點，不需要補值）
            const datasets = stocksWithTrade.map(stock => {
                const data = finalWeeks.map(week => stockWeeklyPriceDiff[stock.id]?.[week] || 0);
                return {
                    stockId: stock.id,
                    stockName: stock.name,
                    data,
                };
            });
            console.log(
                '[PD-Worker] datasets:',
                datasets.map(d => ({ stockId: d.stockId, dataLen: d.data.length }))
            );

            return {
                success: true,
                data: {
                    labels,
                    datasets,
                    totalTrend,
                    totalMarketValueTrend,
                    totalPrincipalTrend,
                },
            };
        } catch (error) {
            console.error('[worker] calcAllStockPriceDiffTrendData error:', error);
            return {
                success: false,
                error: error.message,
                data: {
                    labels: [],
                    datasets: [],
                    totalTrend: [],
                    totalMarketValueTrend: [],
                    totalPrincipalTrend: [],
                },
            };
        }
    },

    /**
     * 計算歷史賣出價差趨勢圖資料（累計已實現損益）
     * 使用 priceDiffHistory 中的賣出紀錄，按週計算累計市值（賣出總額）、本金（成本）、價差（損益）
     * @param {Object} params - { stockList: Array<{id, name, trade, currency, usdDailyData}> }
     * @returns {Object} { labels, totalTrend, totalMarketValueTrend, totalPrincipalTrend, datasets }
     */
    calcHistoryPriceDiffTrendData: async function (params) {
        try {
            const { stockList = [] } = params;

            // 收集所有有賣出紀錄的股票
            const stocksWithSell = stockList.filter(
                stock => stock.trade?.priceDiffHistory?.length > 0
            );

            if (stocksWithSell.length === 0) {
                return {
                    success: true,
                    data: {
                        labels: [],
                        datasets: [],
                        totalTrend: [],
                        totalMarketValueTrend: [],
                        totalPrincipalTrend: [],
                    },
                };
            }

            // 收集所有賣出紀錄並排序
            const allSellRecords = [];
            for (const stock of stocksWithSell) {
                const priceDiffHistory = stock.trade?.priceDiffHistory || [];
                const currency = stock.currency || 'TWD';
                const usdDailyData = stock.usdDailyData || [];
                const usdWeeklyData = stock.usdWeeklyData || [];
                const getRateByDate = createRateLookup(currency, usdDailyData, usdWeeklyData);

                for (const record of priceDiffHistory) {
                    if (record.type !== 'sell' || !record.date) continue;

                    const shares = parseFloat(record.shares) || 0;
                    const price = parseFloat(record.price) || 0;
                    const cost = parseFloat(record.cost) || 0;
                    if (shares <= 0) continue;

                    // 美股匯率換算（使用共用匯率工具）
                    const usdRate = getRateByDate(record.date);
                    let revenue = shares * price * usdRate;
                    let costVal = cost * usdRate;

                    allSellRecords.push({
                        stockId: stock.id,
                        stockName: stock.name,
                        date: record.date,
                        revenue: Math.round(revenue),
                        cost: Math.round(costVal),
                        profit: Math.round(revenue - costVal),
                    });
                }
            }

            if (allSellRecords.length === 0) {
                return {
                    success: true,
                    data: {
                        labels: [],
                        datasets: [],
                        totalTrend: [],
                        totalMarketValueTrend: [],
                        totalPrincipalTrend: [],
                    },
                };
            }

            allSellRecords.sort((a, b) => a.date.localeCompare(b.date));

            // 建立週範圍（6個月）
            const sixMonthsAgo = new Date();
            sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
            sixMonthsAgo.setHours(0, 0, 0, 0);
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const weekRange = [];
            let weekStart = new Date(sixMonthsAgo);
            while (weekStart.getDay() !== 1) {
                weekStart.setDate(weekStart.getDate() + 1);
            }
            while (weekStart <= today) {
                weekRange.push(dayjsLite.format(weekStart, 'YYYY-MM-DD'));
                weekStart.setDate(weekStart.getDate() + 7);
            }
            const todayStr = dayjsLite.format(today, 'YYYY-MM-DD');
            if (weekRange.length === 0 || weekRange[weekRange.length - 1] !== todayStr) {
                weekRange.push(todayStr);
            }

            // 計算 6 個月前的累計基礎值
            let baseRevenue = 0;
            let baseCost = 0;
            let baseProfit = 0;
            const firstWeek = weekRange[0];

            for (const record of allSellRecords) {
                if (record.date < firstWeek) {
                    baseRevenue += record.revenue;
                    baseCost += record.cost;
                    baseProfit += record.profit;
                }
            }

            // 每支股票的個別累計
            const stockBase = {};
            for (const stock of stocksWithSell) {
                stockBase[stock.id] = { revenue: 0, cost: 0, profit: 0 };
            }
            for (const record of allSellRecords) {
                if (record.date < firstWeek) {
                    stockBase[record.stockId].profit += record.profit;
                }
            }

            // 逐週累計
            let runRevenue = baseRevenue;
            let runCost = baseCost;
            let runProfit = baseProfit;
            const runStock = {};
            for (const stock of stocksWithSell) {
                runStock[stock.id] = stockBase[stock.id]?.profit || 0;
            }

            const weeklyRevenue = [];
            const weeklyCost = [];
            const weeklyProfit = [];
            const stockWeeklyProfit = {};
            for (const stock of stocksWithSell) {
                stockWeeklyProfit[stock.id] = [];
            }

            for (const week of weekRange) {
                const weekEnd = new Date(week);
                weekEnd.setDate(weekEnd.getDate() + 6);
                const weekEndStr = dayjsLite.format(weekEnd, 'YYYY-MM-DD');

                // 累加本週的賣出紀錄
                for (const record of allSellRecords) {
                    if (record.date >= week && record.date <= weekEndStr) {
                        runRevenue += record.revenue;
                        runCost += record.cost;
                        runProfit += record.profit;
                        if (runStock[record.stockId] !== undefined) {
                            runStock[record.stockId] += record.profit;
                        }
                    }
                }

                weeklyRevenue.push(runRevenue);
                weeklyCost.push(runCost);
                weeklyProfit.push(runProfit);
                for (const stock of stocksWithSell) {
                    stockWeeklyProfit[stock.id].push(runStock[stock.id] || 0);
                }
            }

            // 轉換 labels（顯示週日或 today）
            const labels = weekRange
                .map((week, idx) => {
                    const isLastWeek = idx === weekRange.length - 1;
                    if (isLastWeek && week === todayStr) {
                        return todayStr;
                    }
                    const weekEndDate = new Date(week);
                    weekEndDate.setDate(weekEndDate.getDate() + 6);
                    const weekEndStr = dayjsLite.format(weekEndDate, 'YYYY-MM-DD');
                    if (weekEndStr >= todayStr) return null;
                    return weekEndStr;
                })
                .filter(Boolean);

            // 截斷資料至 labels 長度
            const len = labels.length;
            const totalMarketValueTrend = weeklyRevenue.slice(0, len);
            const totalPrincipalTrend = weeklyCost.slice(0, len);
            const totalTrend = weeklyProfit.slice(0, len);

            const datasets = stocksWithSell.map(stock => ({
                stockId: stock.id,
                stockName: stock.name,
                data: (stockWeeklyProfit[stock.id] || []).slice(0, len),
            }));

            console.log('[HistPD-Worker] 歷史價差趨勢計算完成', {
                sells: allSellRecords.length,
                weeks: labels.length,
                lastProfit: totalTrend[totalTrend.length - 1],
            });

            return {
                success: true,
                data: {
                    labels,
                    datasets,
                    totalTrend,
                    totalMarketValueTrend,
                    totalPrincipalTrend,
                },
            };
        } catch (error) {
            console.error('[worker] calcHistoryPriceDiffTrendData error:', error);
            return {
                success: false,
                error: error.message,
                data: {
                    labels: [],
                    datasets: [],
                    totalTrend: [],
                    totalMarketValueTrend: [],
                    totalPrincipalTrend: [],
                },
            };
        }
    },

    /**
     * 計算所有股票每月價差直方圖資料（近12個月）
     *
     * 計算邏輯：
     * 1. 對於每支股票，計算每個月1日到月底最後一日的價差（當月賺賠，不累計）
     * 2. 對於持股中的股票：
     *    - 計算公式：(月底收盤價 - 月初收盤價) × 持股數量 × 匯率（若為美股）
     *    - 若當月有買進賣出交易，會根據交易日期調整持股數量
     * 3. 對於已賣出的股票：
     *    - 從 priceDiffHistory 找出該月份的已實現損益記錄
     * 4. 所有股票的當月價差加總後，得到該月的總價差
     *
     * @param {Object} params - { stockList: Array<{id, name, trade, data}> }
     * @returns {Object} { labels: string[], monthlyData: number[] }
     */
    calcAllStockPriceDiffMonthlyHistogramData: async function (params) {
        try {
            const { stockList = [] } = params;
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            // 收集近12個月的月份範圍（YYYY-MM格式）
            // 使用 day=1 避免月份溢位（如 3/31 setMonth 到 2 月會溢出為 3/3）
            const monthRange = [];
            for (let i = 11; i >= 0; i--) {
                const date = new Date(today.getFullYear(), today.getMonth() - i, 1);
                const yearMonth = dayjsLite.format(date, 'YYYY-MM');
                monthRange.push(yearMonth);
            }

            console.log('[PD-Monthly-Worker] ===== 開始計算每月價差 =====');
            console.log('[PD-Monthly-Worker] 月份範圍:', monthRange);
            console.log('[PD-Monthly-Worker] 計算股票數:', stockList.length);

            // 收集所有有持股或賣出記錄的股票
            const stocksWithTrade = stockList.filter(
                stock =>
                    stock.trade?.holding?.length > 0 || stock.trade?.priceDiffHistory?.length > 0
            );

            if (stocksWithTrade.length === 0) {
                console.log('[PD-Monthly-Worker] 無持股或賣出記錄');
                return { success: true, data: { labels: [], monthlyData: [], datasets: [] } };
            }

            // 每月總價差映射
            const monthlyPriceDiff = {};
            // 每月已實現（已賣）價差
            const monthlyRealizedPriceDiff = {};
            // 每月未實現（持倉）價差
            const monthlyUnrealizedPriceDiff = {};
            monthRange.forEach(month => {
                monthlyPriceDiff[month] = 0;
                monthlyRealizedPriceDiff[month] = 0;
                monthlyUnrealizedPriceDiff[month] = 0;
            });

            // 每支股票的每月價差資料（用於 tooltip 顯示）
            const stockMonthlyDataMap = {};

            // 處理每支股票
            for (const stock of stocksWithTrade) {
                const stockId = stock.id;
                const stockName = stock.name;
                const holding = stock.trade?.holding || [];
                const priceDiffHistory = stock.trade?.priceDiffHistory || [];
                const dailyData = stock.data?.daily || [];
                const weeklyData = stock.data?.weekly || [];
                const currency = stock.currency || 'TWD';
                const usdDailyData = stock.usdDailyData || [];
                const usdWeeklyData = stock.usdWeeklyData || [];

                console.log(`\n[PD-Monthly-Worker][${stockName}(${stockId})] ----- 開始計算 -----`);
                console.log(`[PD-Monthly-Worker][${stockId}] 持股記錄: ${holding.length} 筆`);
                console.log(
                    `[PD-Monthly-Worker][${stockId}] 已賣出記錄: ${priceDiffHistory.length} 筆`
                );

                // 初始化該股票的每月價差資料
                stockMonthlyDataMap[stockId] = {
                    stockId,
                    stockName,
                    data: {},
                    realizedData: {},
                    unrealizedData: {},
                };
                monthRange.forEach(month => {
                    stockMonthlyDataMap[stockId].data[month] = 0;
                    stockMonthlyDataMap[stockId].realizedData[month] = 0;
                    stockMonthlyDataMap[stockId].unrealizedData[month] = 0;
                });

                // 優先使用日線資料，若無則使用週線資料
                const priceData = dailyData.length > 0 ? dailyData : weeklyData;
                const dataType = dailyData.length > 0 ? 'daily' : 'weekly';
                console.log(
                    `[PD-Monthly-Worker][${stockId}] 使用 ${dataType} 資料，筆數: ${priceData.length}`
                );

                // 取得指定日期的 USD/TWD 匯率（使用共用匯率工具）
                const getUsdRate = createRateLookup(currency, usdDailyData, usdWeeklyData);

                // 建立日期->收盤價映射（優先使用日線資料）
                const priceMap = {};
                priceData.forEach(item => {
                    let dateRaw, close;
                    if (Array.isArray(item)) {
                        dateRaw = item[0];
                        // 判斷資料格式：基金格式為 [date, close]，股票格式為 [date, open, high, low, close, volume]
                        close = item.length === 2 ? item[1] : item[4];
                    } else {
                        dateRaw = item.date;
                        close = item.close;
                    }
                    if (dateRaw && close != null) {
                        // 處理各種日期格式，參考 calcAllStockPriceDiffTrendData
                        let dateKey;
                        if (
                            typeof dateRaw === 'string' &&
                            dateRaw.length === 8 &&
                            /^\d{8}$/.test(dateRaw)
                        ) {
                            // 20250715 -> 2025-07-15
                            dateKey = `${dateRaw.substring(0, 4)}-${dateRaw.substring(4, 6)}-${dateRaw.substring(6, 8)}`;
                        } else if (typeof dateRaw === 'string' && dateRaw.includes('/')) {
                            // 2025/07/15 -> 2025-07-15
                            dateKey = dateRaw.replace(/\//g, '-');
                        } else {
                            dateKey = String(dateRaw);
                        }
                        // 最終統一為 YYYY-MM-DD 格式
                        dateKey = dayjsLite.format(dateKey, 'YYYY-MM-DD');
                        priceMap[dateKey] = close;
                    }
                });
                console.log(
                    `[PD-Monthly-Worker][${stockId}] priceMap keys:`,
                    Object.keys(priceMap).length,
                    'sample:',
                    Object.keys(priceMap).slice(0, 5)
                );

                // 處理每個月份
                for (const month of monthRange) {
                    const monthStart = month + '-01';
                    const monthEndDate = new Date(month + '-01');
                    monthEndDate.setMonth(monthEndDate.getMonth() + 1);
                    monthEndDate.setDate(0); // 設為上月最後一天
                    const monthEnd = dayjsLite.format(monthEndDate, 'YYYY-MM-DD');

                    console.log(
                        `[PD-Monthly-Worker][${stockId}][${month}] 月初: ${monthStart}, 月底: ${monthEnd}`
                    );

                    // 找到該月的持股狀態（根據 holding 和 priceDiffHistory）
                    let monthlyPriceDiffForStock = 0;

                    // ... 計算邏輯 ...

                    if (monthlyPriceDiffForStock !== 0) {
                        console.log(
                            `[PD-Monthly-Worker][${stockId}][${month}] 當月價差: ${monthlyPriceDiffForStock.toFixed(2)}`
                        );
                        monthlyPriceDiff[month] += monthlyPriceDiffForStock;
                    }
                }

                console.log(`[PD-Monthly-Worker][${stockId}] ----- 計算完成 -----`);

                // 取得某日最近的股價（改進：優先找當日或之前最近的價格）
                function getNearestPrice(targetDateStr) {
                    if (priceMap[targetDateStr]) return priceMap[targetDateStr];

                    const targetTime = new Date(targetDateStr).getTime();
                    let nearestPrice = null;
                    let minDiff = Infinity;

                    // 優先尋找目標日期當天或之前的最近價格
                    Object.entries(priceMap).forEach(([dateStr, price]) => {
                        const priceTime = new Date(dateStr).getTime();
                        const diff = targetTime - priceTime; // 正數表示過去的日期

                        // 優先選擇目標日期當天或之前的價格（diff >= 0）
                        if (diff >= 0 && diff < minDiff) {
                            minDiff = diff;
                            nearestPrice = price;
                        }
                    });

                    // 若找不到過去的價格，再找未來最近的價格
                    if (nearestPrice === null) {
                        Object.entries(priceMap).forEach(([dateStr, price]) => {
                            const priceTime = new Date(dateStr).getTime();
                            const diff = Math.abs(priceTime - targetTime);
                            if (diff < minDiff) {
                                minDiff = diff;
                                nearestPrice = price;
                            }
                        });
                    }

                    return nearestPrice;
                }

                // 處理目前持股（計算每月的價差變化）
                if (holding.length > 0) {
                    // 計算每筆交易在各月的成本和持股
                    for (let i = 0; i < monthRange.length; i++) {
                        const month = monthRange[i];
                        const monthStart = new Date(month + '-01');
                        const monthEnd = new Date(monthStart);
                        monthEnd.setMonth(monthEnd.getMonth() + 1);
                        monthEnd.setDate(0); // 設為該月最後一天

                        const monthStartStr = dayjsLite.format(monthStart, 'YYYY-MM-DD');
                        const monthEndStr = dayjsLite.format(monthEnd, 'YYYY-MM-DD');

                        // 上個月最後一天（作為月初參考基準，避免當月 1 日 start==end 問題）
                        const prevMonthEnd = new Date(month + '-01');
                        prevMonthEnd.setDate(0);
                        const prevMonthEndStr = dayjsLite.format(prevMonthEnd, 'YYYY-MM-DD');

                        // 計算月初和月底的持股成本與市值
                        let startShares = 0;
                        let startCost = 0;
                        let endShares = 0;
                        let endCost = 0;

                        // 計算到月初（不含當日）為止的持股，作為本月開始持倉
                        // 當天買入的交易屬於本月新增，不計入月初持倉
                        for (const record of holding) {
                            const recordDate = record.date;
                            if (!recordDate || recordDate >= monthStartStr) continue;

                            const shares = parseFloat(record.shares) || 0;
                            const price = parseFloat(record.price) || 0;
                            const type = record.type || 'buy';

                            if (type === 'buy') {
                                startShares += shares;
                                startCost += shares * price;
                            } else if (type === 'sell') {
                                startShares -= shares;
                                const avgCost =
                                    startShares > 0 ? startCost / (startShares + shares) : 0;
                                startCost -= shares * avgCost;
                            }
                        }

                        // 計算到月底為止的持股
                        for (const record of holding) {
                            const recordDate = record.date;
                            if (!recordDate || recordDate > monthEndStr) continue;

                            const shares = parseFloat(record.shares) || 0;
                            const price = parseFloat(record.price) || 0;
                            const type = record.type || 'buy';

                            if (type === 'buy') {
                                endShares += shares;
                                endCost += shares * price;
                            } else if (type === 'sell') {
                                endShares -= shares;
                                const avgCost = endShares > 0 ? endCost / (endShares + shares) : 0;
                                endCost -= shares * avgCost;
                            }
                        }

                        // 月初參考價用「上個月最後一天」的收盤，避免月初 1 日時
                        // startPrice == endPrice（兩者都抓到同一天收盤）導致當月變化為 0
                        const startPrice = getNearestPrice(prevMonthEndStr);
                        const endPrice = getNearestPrice(monthEndStr);
                        console.log(
                            `[PD-Monthly-Worker][${stockId}] 月份: ${month}, startShares: ${startShares}, endShares: ${endShares}, startCost: ${startCost}, endCost: ${endCost}, startPrice(${prevMonthEndStr}): ${startPrice}, endPrice(${monthEndStr}): ${endPrice}`
                        );
                        if (!startPrice || !endPrice) continue;

                        // 計算月初和月底的市值（匯率也對應使用上個月底 vs 月底）
                        const startRate = getUsdRate(prevMonthEndStr);
                        const endRate = getUsdRate(monthEndStr);
                        const startMarketValue = startShares * startPrice * startRate;
                        const endMarketValue = endShares * endPrice * endRate;
                        // 計算月初和月底的損益（成本也需要匯率轉換）
                        const startPriceDiff = startMarketValue - startCost * startRate;
                        const endPriceDiff = endMarketValue - endCost * endRate;

                        // 當月價差變化 = 月底損益 - 月初損益
                        const monthlyChange = endPriceDiff - startPriceDiff;
                        console.log(
                            `[PD-Monthly-Worker][${stockId}] 月份: ${month}, startPriceDiff: ${startPriceDiff}, endPriceDiff: ${endPriceDiff}, monthlyChange: ${monthlyChange}`
                        );
                        monthlyPriceDiff[month] += monthlyChange;
                        monthlyUnrealizedPriceDiff[month] += monthlyChange;
                        // 記錄該股票該月的價差（含未實現分拆）
                        stockMonthlyDataMap[stockId].data[month] += monthlyChange;
                        stockMonthlyDataMap[stockId].unrealizedData[month] += monthlyChange;
                        console.log(
                            `[PD-Monthly-Worker] ${stockId} ${month}: startShares=${startShares.toFixed(
                                2
                            )}, endShares=${endShares.toFixed(
                                2
                            )}, startPrice=${startPrice}, endPrice=${endPrice}, monthlyChange=${monthlyChange.toFixed(
                                0
                            )}`
                        );
                    }
                }

                // 處理歷史賣出（只計算當月賣出的實現損益）
                for (const record of priceDiffHistory) {
                    if (record.type !== 'sell') continue;

                    const sellDate = record.date;
                    if (!sellDate) continue;

                    const sellMonth = dayjsLite.format(new Date(sellDate), 'YYYY-MM');
                    if (!Object.prototype.hasOwnProperty.call(monthlyPriceDiff, sellMonth))
                        continue;

                    const profit = parseFloat(record.profit) || 0;
                    const sellRate = getUsdRate(sellDate);
                    const profitTWD = profit * sellRate;

                    monthlyPriceDiff[sellMonth] += profitTWD;
                    monthlyRealizedPriceDiff[sellMonth] += profitTWD;
                    // 記錄該股票該月的價差（賣出損益，含已實現分拆）
                    if (stockMonthlyDataMap[stockId]?.data) {
                        stockMonthlyDataMap[stockId].data[sellMonth] += profitTWD;
                        stockMonthlyDataMap[stockId].realizedData[sellMonth] += profitTWD;
                    }

                    console.log(
                        `[PD-Monthly-Worker][${stockId}] 賣出於 ${sellDate}, sellMonth: ${sellMonth}, profit: ${profit}, profitTWD: ${profitTWD}`
                    );
                    console.log(
                        `[PD-Monthly-Worker] ${stockId} 賣出於 ${sellDate}: profit=${profitTWD.toFixed(0)}`
                    );
                }
            }

            // 轉換為圖表格式
            const labels = monthRange.map(m => m + '-01');
            const monthlyData = monthRange.map(m => Math.round(monthlyPriceDiff[m]));
            const realizedData = monthRange.map(m => Math.round(monthlyRealizedPriceDiff[m]));
            const unrealizedData = monthRange.map(m => Math.round(monthlyUnrealizedPriceDiff[m]));

            // 建立 datasets 陣列（每支股票的每月價差資料，含已賣/未賣分拆）
            const datasets = Object.values(stockMonthlyDataMap).map(stockData => ({
                stockId: stockData.stockId,
                stockName: stockData.stockName,
                data: monthRange.map(m => Math.round(stockData.data[m] || 0)),
                realizedData: monthRange.map(m => Math.round(stockData.realizedData?.[m] || 0)),
                unrealizedData: monthRange.map(m => Math.round(stockData.unrealizedData?.[m] || 0)),
            }));

            console.log('[PD-Monthly-Worker] 計算完成:', {
                labels,
                monthlyData,
                datasetsCount: datasets.length,
            });

            return {
                success: true,
                data: { labels, monthlyData, realizedData, unrealizedData, datasets },
            };
        } catch (error) {
            console.error('[PD-Monthly-Worker] error:', error);
            return {
                success: false,
                error: error.message,
                data: { labels: [], monthlyData: [], datasets: [] },
            };
        }
    },

    /**
     * 計算單一股票的完整指標資料（Badge 值 + 統計值）
     * @param {Object} params - { stock: Object }
     * @returns {Object} { eps: {value, mean, median, last, max, min}, peRatio: {...}, roe: {...}, dividendYield: {...} }
     */
    calcSingleMeticData: async function (params) {
        try {
            const { stock } = params;
            if (!stock) return { success: false, data: {} };

            const data = stock?.data || {};
            const basicInfo = data.basicInfo || {};
            const lastPrice = stock.lastPrice || null;

            // 判斷是否為 ETF（台股 00 開頭或美股 ETF 或基金）
            const isTWETF = stock.id?.startsWith('00');
            const isETF = isTWETF || stock.type === 'us_etf' || stock.type === 'fund';

            // ETF 只返回殖利率
            if (isETF) {
                // 計算殖利率的統計值
                const dividendYieldStats = calcDividendYieldStats(
                    data.dividend,
                    data.daily || data.weekly || [],
                    lastPrice
                );
                return {
                    success: true,
                    data: {
                        dividendYield: {
                            ...dividendYieldStats,
                        },
                    },
                };
            }

            // 計算今年累積 EPS
            let currentYearEps = null;
            let trailing4QEps = null; // 新增 trailing4q
            if (data.eps && Array.isArray(data.eps)) {
                const currentYear = new Date().getFullYear();
                const lastYear = currentYear - 1;

                const currentYearData = data.eps.filter(item => {
                    if (!item || !item[0]) return false;
                    const year = new Date(item[0]).getFullYear();
                    return year === currentYear;
                });

                if (currentYearData.length > 0) {
                    const total = currentYearData.reduce((sum, item) => {
                        const value = item[1];
                        return sum + (typeof value === 'number' ? value : 0);
                    }, 0);
                    currentYearEps = total > 0 ? parseFloat(total.toFixed(1)) : null;
                } else {
                    const lastYearData = data.eps.filter(item => {
                        if (!item || !item[0]) return false;
                        const year = new Date(item[0]).getFullYear();
                        return year === lastYear;
                    });
                    if (lastYearData.length > 0) {
                        const total = lastYearData.reduce((sum, item) => {
                            const value = item[1];
                            return sum + (typeof value === 'number' ? value : 0);
                        }, 0);
                        currentYearEps = total > 0 ? parseFloat(total.toFixed(1)) : null;
                    }
                }
                // 新增 trailing4q 計算：近四季合計 EPS
                if (data.eps.length >= 4) {
                    const latest4 = data.eps.slice(-4);
                    const sum4 = latest4.reduce(
                        (sum, item) => sum + (typeof item[1] === 'number' ? item[1] : 0),
                        0
                    );
                    trailing4QEps = sum4 > 0 ? parseFloat(sum4.toFixed(1)) : null;
                }
            }

            // 計算今年累積 ROE
            let currentYearRoe = null;
            let trailing4QRoe = null; // 新增 trailing4q
            if (data.roe && Array.isArray(data.roe)) {
                const currentYear = new Date().getFullYear();
                const lastYear = currentYear - 1;

                const currentYearData = data.roe.filter(item => {
                    if (!item || !item[0]) return false;
                    const year = new Date(item[0]).getFullYear();
                    return year === currentYear;
                });

                if (currentYearData.length > 0) {
                    const total = currentYearData.reduce((sum, item) => {
                        const value = item[1];
                        return sum + (typeof value === 'number' ? value : 0);
                    }, 0);
                    currentYearRoe = total > 0 ? parseFloat(total.toFixed(1)) : null;
                } else {
                    const lastYearData = data.roe.filter(item => {
                        if (!item || !item[0]) return false;
                        const year = new Date(item[0]).getFullYear();
                        return year === lastYear;
                    });
                    if (lastYearData.length > 0) {
                        const total = lastYearData.reduce((sum, item) => {
                            const value = item[1];
                            return sum + (typeof value === 'number' ? value : 0);
                        }, 0);
                        currentYearRoe = total > 0 ? parseFloat(total.toFixed(1)) : null;
                    }
                }
                // 新增 trailing4q 計算：近四季合計 ROE
                if (data.roe.length >= 4) {
                    const latest4 = data.roe.slice(-4);
                    const sum4 = latest4.reduce(
                        (sum, item) => sum + (typeof item[1] === 'number' ? item[1] : 0),
                        0
                    );
                    trailing4QRoe = sum4 > 0 ? parseFloat(sum4.toFixed(1)) : null;
                }
            }

            // 計算本益比：使用最新股價 / 近四季 EPS
            let peRatio = null;
            if (lastPrice && data.eps && data.eps.length >= 4) {
                const latest4 = [...data.eps].slice(-4);
                let sum = 0;
                for (const row of latest4) {
                    sum += row[1] || 0;
                }
                const trailing4QEPS = sum > 0 ? sum : null;
                if (trailing4QEPS && trailing4QEPS > 0) {
                    peRatio = parseFloat((lastPrice / trailing4QEPS).toFixed(1));
                }
            }

            // 取得最新值
            const getLatestValue = arr => {
                if (!Array.isArray(arr) || arr.length === 0) return null;
                const last = arr[arr.length - 1];
                return last?.[1] != null ? parseFloat(last[1].toFixed(1)) : null;
            };

            // 計算各指標的統計值（參考 DialogDividend.vue 與 DialogPeRiver.vue 使用 weekly）
            const epsStats = calcEpsStats(data.eps);
            const roeStats = calcRoeStats(data.roe);
            const peRatioStats = calcPeRatioStats(data.eps, data.weekly);
            const dividendYieldStats = calcDividendYieldStats(
                data.dividend,
                data.weekly || data.daily || [],
                lastPrice
            );

            const epsValue =
                currentYearEps ?? getLatestValue(data.eps) ?? basicInfo.eps?.toFixed?.(1) ?? null;
            const roeValue =
                currentYearRoe ?? getLatestValue(data.roe) ?? basicInfo.roe?.toFixed?.(1) ?? null;

            // 若 peRatioStats 或 dividendYieldStats 的 mean, median, last, max, min 為 null，log 詳細資料
            const peStatsNull = Object.values(peRatioStats).every(v => v === null);
            const dyStatsNull = Object.values(dividendYieldStats).every(v => v === null);
            if (peStatsNull) {
                console.log('[Worker][metric] peRatioStats 為 null', {
                    stockId: stock.id,
                    stockName: stock.name,
                    type: stock.type,
                    epsLen: Array.isArray(data.eps) ? data.eps.length : null,
                    weeklyLen: Array.isArray(data.weekly) ? data.weekly.length : null,
                    peRatioStats,
                    epsSample: Array.isArray(data.eps) ? data.eps.slice(-5) : null,
                    weeklySample: Array.isArray(data.weekly) ? data.weekly.slice(-5) : null,
                });
            }
            if (dyStatsNull) {
                console.log('[Worker][metric] dividendYieldStats 為 null', {
                    stockId: stock.id,
                    stockName: stock.name,
                    type: stock.type,
                    dividendLen: Array.isArray(data.dividend) ? data.dividend.length : null,
                    weeklyLen: Array.isArray(data.weekly) ? data.weekly.length : null,
                    dividendYieldStats,
                    dividendSample: Array.isArray(data.dividend) ? data.dividend.slice(-5) : null,
                    weeklySample: Array.isArray(data.weekly) ? data.weekly.slice(-5) : null,
                });
            }
            return {
                success: true,
                data: {
                    eps: {
                        value: epsValue,
                        trailing4q: trailing4QEps, // 近四季合計 EPS
                        ...epsStats,
                    },
                    peRatio: {
                        value: peRatio ?? basicInfo.peRatio?.toFixed?.(1) ?? null,
                        ...peRatioStats,
                    },
                    roe: {
                        value: roeValue,
                        trailing4q: trailing4QRoe, // 近四季合計 ROE
                        ...roeStats,
                    },
                    dividendYield: { ...dividendYieldStats },
                },
            };
        } catch (error) {
            return {
                success: false,
                error: error.message,
                data: {},
            };
        }
    },

    /**
     * 計算歷年結算 stacked bar 圖資料
     * X軸：年份（每年最終結算）
     * 每年一根 stacked bar：已賣價差、未賣價差、已結算股利
     * 資料來源：trade.holding, trade.priceDiffHistory, trade.dividendHistory, data.daily/weekly
     * @param {Object} params - { stockList: Array<{id, name, trade, data, currency, usdDailyData}> }
     * @returns {Object} { labels, assetRealizedPriceDiff, assetUnrealizedPriceDiff,
     *   assetDividend }
     */
    calcYearlySettlementData: async function (params) {
        try {
            const { stockList = [], assetSnapshots = {} } = params;
            const currentYear = new Date().getFullYear();

            // 收集所有有交易記錄的股票
            const stocksWithTrade = stockList.filter(
                stock =>
                    stock.trade?.holding?.length > 0 ||
                    stock.trade?.priceDiffHistory?.length > 0 ||
                    stock.trade?.dividendHistory?.length > 0
            );

            if (stocksWithTrade.length === 0) {
                // 即使沒有股票交易，也要檢查是否有手動資產快照
                const snapshotYears = Object.keys(assetSnapshots).sort();
                if (snapshotYears.length > 0) {
                    const labels = snapshotYears;
                    return {
                        success: true,
                        data: {
                            labels,
                            assetRealizedPriceDiff: labels.map(() => 0),
                            assetUnrealizedPriceDiff: labels.map(() => 0),
                            assetDividend: labels.map(() => 0),
                            assetStockPrincipal: labels.map(() => 0),
                            assetManual: labels.map(y => assetSnapshots[y]?.manualAssetTotal || 0),
                            liabilityManual: labels.map(
                                y => assetSnapshots[y]?.liabilityTotal || 0
                            ),
                        },
                    };
                }
                return {
                    success: true,
                    data: {
                        labels: [],
                        assetRealizedPriceDiff: [],
                        assetUnrealizedPriceDiff: [],
                        assetDividend: [],
                        assetStockPrincipal: [],
                        assetManual: [],
                        liabilityManual: [],
                    },
                };
            }

            // 找出所有交易年份範圍
            let minYear = currentYear;
            let maxYear = currentYear;
            for (const stock of stocksWithTrade) {
                const holding = stock.trade?.holding || [];
                const priceDiffHistory = stock.trade?.priceDiffHistory || [];
                const dividendHistory = stock.trade?.dividendHistory || [];

                for (const h of holding) {
                    if (h.date) {
                        const y = parseInt(h.date.substring(0, 4));
                        if (y && y < minYear) minYear = y;
                    }
                }
                for (const r of priceDiffHistory) {
                    if (r.date) {
                        const y = parseInt(r.date.substring(0, 4));
                        if (y && y < minYear) minYear = y;
                        if (y && y > maxYear) maxYear = y;
                    }
                }
                for (const d of dividendHistory) {
                    const dateStr = d.paymentDate || d.exDividendDate || '';
                    if (dateStr) {
                        const y = parseInt(dateStr.substring(0, 4));
                        if (y && y < minYear) minYear = y;
                        if (y && y > maxYear) maxYear = y;
                    }
                }
            }

            // 建立年份範圍
            const yearRange = [];
            for (let y = minYear; y <= maxYear; y++) {
                yearRange.push(y);
            }

            console.log('[YS-Worker] 年份範圍:', yearRange);

            // 初始化每年的結算資料
            const yearlyData = {};
            yearRange.forEach(y => {
                yearlyData[y] = {
                    realizedPriceDiff: 0, // 已賣價差（含虧損）
                    unrealizedPriceDiff: 0, // 未賣價差（含虧損）
                    dividend: 0, // 已結算股利
                    stockPrincipal: 0, // 未賣股票本金（持股成本）
                };
            });

            // 處理每支股票
            for (const stock of stocksWithTrade) {
                const stockId = stock.id;
                const holding = stock.trade?.holding || [];
                const priceDiffHistory = stock.trade?.priceDiffHistory || [];
                const dividendHistory = stock.trade?.dividendHistory || [];
                const dailyData = stock.data?.daily || [];
                const weeklyData = stock.data?.weekly || [];
                const currency = stock.currency || 'TWD';
                const usdDailyData = stock.usdDailyData || [];
                const usdWeeklyData = stock.usdWeeklyData || [];

                // 匯率查找（使用共用匯率工具）
                const getUsdRate = createRateLookup(currency, usdDailyData, usdWeeklyData);

                // 建立日期->收盤價映射
                const priceData = dailyData.length > 0 ? dailyData : weeklyData;
                const priceMap = {};
                priceData.forEach(item => {
                    let dateRaw = item[0];
                    const close = item.length === 2 ? item[1] : item[4];
                    let dateKey;
                    if (
                        typeof dateRaw === 'string' &&
                        dateRaw.length === 8 &&
                        /^\d{8}$/.test(dateRaw)
                    ) {
                        dateKey = `${dateRaw.substring(0, 4)}-${dateRaw.substring(4, 6)}-${dateRaw.substring(6, 8)}`;
                    } else if (typeof dateRaw === 'string' && dateRaw.includes('/')) {
                        dateKey = dateRaw.replace(/\//g, '-');
                    } else {
                        dateKey = String(dateRaw);
                    }
                    dateKey = dayjsLite.format(dateKey, 'YYYY-MM-DD');
                    priceMap[dateKey] = parseFloat(close) || 0;
                });

                // 找年底最近的收盤價
                function getYearEndPrice(year) {
                    // 從 12/31 往前找最近的交易日
                    for (let d = 31; d >= 1; d--) {
                        const dateStr = `${year}-12-${String(d).padStart(2, '0')}`;
                        if (priceMap[dateStr]) return priceMap[dateStr];
                    }
                    // 若 12 月找不到，往前找 11 月
                    for (let d = 30; d >= 1; d--) {
                        const dateStr = `${year}-11-${String(d).padStart(2, '0')}`;
                        if (priceMap[dateStr]) return priceMap[dateStr];
                    }
                    return null;
                }

                // 找今年最近的收盤價（用於當年度計算）
                function getLatestPrice() {
                    const keys = Object.keys(priceMap).sort();
                    if (keys.length === 0) return null;
                    return priceMap[keys[keys.length - 1]];
                }

                // 1. 已賣價差：按賣出年份歸入對應年度
                for (const record of priceDiffHistory) {
                    if (record.type !== 'sell' || !record.date) continue;
                    const sellYear = parseInt(record.date.substring(0, 4));
                    if (!yearlyData[sellYear]) continue;

                    const shares = parseFloat(record.shares) || 0;
                    const price = parseFloat(record.price) || 0;
                    const cost = parseFloat(record.cost) || 0;
                    let profit = shares * price - cost;

                    // 匯率換算
                    if (currency === 'USD') {
                        profit *= getUsdRate(record.date);
                    }

                    yearlyData[sellYear].realizedPriceDiff += Math.round(profit);
                }

                // 2. 已結算股利：按發放日年份歸入
                // 注意：dividendIncome 已在 calcDividendMetrics 中乘以匯率轉為 TWD
                // 不需要再次匯率轉換
                for (const record of dividendHistory) {
                    const dateStr = record.paymentDate || record.exDividendDate || '';
                    if (!dateStr) continue;
                    const year = parseInt(dateStr.substring(0, 4));
                    if (!yearlyData[year]) continue;

                    const income = parseFloat(record.dividendIncome) || 0;
                    yearlyData[year].dividend += Math.round(income);
                }

                // 3. 未賣價差：每個年度的年底，計算帳上持股的未實現損益
                //    需要模擬 FIFO，從買入開始到年底為止仍持有的股票
                if (holding.length > 0) {
                    // 重建原始持股（把已賣出的份額加回來），避免 FIFO 雙重扣除
                    const originalHoldings = holding.map(h => ({
                        date: h.date || '',
                        price: parseFloat(h.price) || 0,
                        shares: parseFloat(h.shares) || 0,
                    }));
                    priceDiffHistory.forEach(record => {
                        if (record.type !== 'sell' || !record.sources) return;
                        record.sources.forEach(rawSource => {
                            // 相容 Vue DevTools 匯出的 _custom 包裝格式
                            const source = rawSource?._custom?.value ?? rawSource;
                            const buyDate = source.buyDate;
                            const soldShares = parseFloat(source.soldShares) || 0;
                            if (!buyDate || soldShares <= 0) return;
                            const lot = originalHoldings.find(h => h.date === buyDate);
                            if (lot) {
                                lot.shares += soldShares;
                            } else {
                                originalHoldings.push({
                                    date: buyDate,
                                    price: parseFloat(source.buyPrice) || 0,
                                    shares: soldShares,
                                });
                            }
                        });
                    });
                    originalHoldings.sort((a, b) => (a.date || '').localeCompare(b.date || ''));

                    // 建立所有賣出紀錄（按日期排序）
                    const allSells = priceDiffHistory
                        .filter(r => r.type === 'sell' && r.date)
                        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

                    for (const year of yearRange) {
                        const yearEndStr =
                            year === currentYear
                                ? dayjsLite.format(new Date(), 'YYYY-MM-DD')
                                : `${year}-12-31`;

                        // 年底收盤價
                        // 當年度優先使用 store 持有的即時最新股價（與 calcHoldingMetrics 一致）
                        const endPrice =
                            year === currentYear
                                ? stock.lastPrice || getLatestPrice()
                                : getYearEndPrice(year);
                        if (!endPrice || endPrice <= 0) continue;

                        // 計算年底仍持有的持股
                        // 從重建後的原始持股中篩選年底前所有買入
                        const buysBeforeYearEnd = originalHoldings
                            .filter(h => h.date && h.date <= yearEndStr)
                            .map(h => ({
                                date: h.date,
                                price: parseFloat(h.price) || 0,
                                shares: parseFloat(h.shares) || 0,
                            }));

                        // 模擬 FIFO 扣掉年底前的賣出
                        let currentHoldings = buysBeforeYearEnd;

                        for (const sellRecord of allSells) {
                            if (sellRecord.date > yearEndStr) break;
                            let sharesToSell = parseFloat(sellRecord.shares) || 0;
                            const newHoldings = [];
                            for (const h of currentHoldings) {
                                if (sharesToSell <= 0) {
                                    newHoldings.push(h);
                                    continue;
                                }
                                if (h.date > (sellRecord.date || '')) {
                                    newHoldings.push(h);
                                    continue;
                                }
                                if (h.shares <= sharesToSell) {
                                    sharesToSell -= h.shares;
                                } else {
                                    newHoldings.push({
                                        ...h,
                                        shares: h.shares - sharesToSell,
                                    });
                                    sharesToSell = 0;
                                }
                            }
                            currentHoldings = newHoldings;
                        }

                        // 計算未實現損益與持股本金
                        // USD 股票：市值用年底匯率，成本用買入日匯率（與 calcHoldingMetrics 一致）
                        let unrealized = 0;
                        let principal = 0;
                        for (const h of currentHoldings) {
                            if (currency === 'USD') {
                                const marketVal = endPrice * h.shares * getUsdRate(yearEndStr);
                                const costVal = h.price * h.shares * getUsdRate(h.date);
                                unrealized += marketVal - costVal;
                                principal += costVal;
                            } else {
                                unrealized += (endPrice - h.price) * h.shares;
                                principal += h.price * h.shares;
                            }
                        }

                        yearlyData[year].unrealizedPriceDiff += Math.round(unrealized);
                        yearlyData[year].stockPrincipal += Math.round(principal);
                    }
                }

                console.log(`[YS-Worker][${stockId}] 歷年結算完成`);
            }

            // 過濾掉全為 0 的年份（也考慮手動資產快照）
            // 今年永遠保留：即使當下快照為 0（手機端 loadFromDb 還沒完成），
            // 之後 Asset.vue 完成載入後會再觸發一次重算覆蓋正確值
            const filteredYears = yearRange.filter(y => {
                if (y === currentYear) return true; // 今年永遠包含
                const d = yearlyData[y];
                const snap = assetSnapshots[String(y)];
                return (
                    d.realizedPriceDiff !== 0 ||
                    d.unrealizedPriceDiff !== 0 ||
                    d.dividend !== 0 ||
                    d.stockPrincipal !== 0 ||
                    (snap && (snap.manualAssetTotal !== 0 || snap.liabilityTotal !== 0))
                );
            });

            const labels = filteredYears.map(y => String(y));
            const assetRealizedPriceDiff = filteredYears.map(y => yearlyData[y].realizedPriceDiff);
            const assetUnrealizedPriceDiff = filteredYears.map(
                y => yearlyData[y].unrealizedPriceDiff
            );
            const assetDividend = filteredYears.map(y => yearlyData[y].dividend);
            const assetStockPrincipal = filteredYears.map(y => yearlyData[y].stockPrincipal);
            const assetManual = filteredYears.map(
                y => assetSnapshots[String(y)]?.manualAssetTotal || 0
            );
            const liabilityManual = filteredYears.map(
                y => assetSnapshots[String(y)]?.liabilityTotal || 0
            );

            console.log('[YS-Worker] 歷年結算計算完成', {
                years: labels,
                realized: assetRealizedPriceDiff,
                unrealized: assetUnrealizedPriceDiff,
                dividend: assetDividend,
                stockPrincipal: assetStockPrincipal,
                manual: assetManual,
                liability: liabilityManual,
            });

            return {
                success: true,
                data: {
                    labels,
                    assetRealizedPriceDiff,
                    assetUnrealizedPriceDiff,
                    assetDividend,
                    assetStockPrincipal,
                    assetManual,
                    liabilityManual,
                },
            };
        } catch (error) {
            console.error('[YS-Worker] calcYearlySettlementData error:', error);
            return {
                success: false,
                error: error.message,
                data: {
                    labels: [],
                    assetRealizedPriceDiff: [],
                    assetUnrealizedPriceDiff: [],
                    assetDividend: [],
                    assetStockPrincipal: [],
                    assetManual: [],
                    liabilityManual: [],
                },
            };
        }
    },

    /**
     * 一次計算所有圖表資料
     * @param {Object} params - { stockList }
     * @returns {Object} { holdingPieData, categoryPieData, dividendChartData, priceDiffTrendData }
     */
    calcAllTradeData: async function (params) {
        try {
            const { stockList = [], assetSnapshots = {} } = params;
            console.log('params', params);

            // 準備持股比例資料
            const stockDataForPie = stockList
                .filter(s => s.trade?.holdingStats?.totalShares > 0)
                .map(s => ({
                    id: s.id,
                    name: s.name,
                    marketValue: s.trade?.holdingStats?.marketValue || 0,
                }));

            // log 傳入 pie 的資料
            console.log(
                '[worker] calcAllTradeData stockDataForPie:',
                JSON.stringify(stockDataForPie)
            );

            // 並行計算所有圖表資料
            const [
                holdingResult,
                categoryResult,
                priceDiffTrendResult,
                priceDiffMonthlyResult,
                historyTrendResult,
                yearlySettlementResult,
            ] = await Promise.all([
                workerMethods.calcAllStockHoldingPieData({ stockList: stockDataForPie }),
                workerMethods.calcAllStockHoldingCategoryPieData({
                    stockList: stockDataForPie,
                }),
                workerMethods.calcAllStockPriceDiffTrendData({ stockList }),
                workerMethods.calcAllStockPriceDiffMonthlyHistogramData({ stockList }),
                workerMethods.calcHistoryPriceDiffTrendData({ stockList }),
                workerMethods.calcYearlySettlementData({ stockList, assetSnapshots }),
            ]);

            // log worker 回傳的 holdingPieData
            console.log('[worker] calcAllTradeData holdingPieData:', JSON.stringify(holdingResult));

            return {
                success: true,
                holdingPieData: holdingResult.success ? holdingResult.data : [],
                categoryPieData: categoryResult.success ? categoryResult.data : [],
                priceDiffTrendData: priceDiffTrendResult.success
                    ? priceDiffTrendResult.data
                    : { labels: [], datasets: [], totalTrend: [], totalMarketValueTrend: [] },
                priceDiffMonthlyData: priceDiffMonthlyResult.success
                    ? priceDiffMonthlyResult.data
                    : { labels: [], monthlyData: [] },
                priceDiffHistoryTrendData: historyTrendResult.success
                    ? historyTrendResult.data
                    : {
                          labels: [],
                          datasets: [],
                          totalTrend: [],
                          totalMarketValueTrend: [],
                          totalPrincipalTrend: [],
                      },
                yearlySettlementData: yearlySettlementResult.success
                    ? yearlySettlementResult.data
                    : {
                          labels: [],
                          assetRealizedPriceDiff: [],
                          assetUnrealizedPriceDiff: [],
                          assetDividend: [],
                          assetStockPrincipal: [],
                          assetManual: [],
                          liabilityManual: [],
                      },
            };
        } catch (error) {
            return {
                success: false,
                error: error.message,
                holdingPieData: [],
                categoryPieData: [],
                priceDiffTrendData: {
                    labels: [],
                    datasets: [],
                    totalTrend: [],
                    totalMarketValueTrend: [],
                },
                priceDiffMonthlyData: { labels: [], monthlyData: [] },
                priceDiffHistoryTrendData: {
                    labels: [],
                    datasets: [],
                    totalTrend: [],
                    totalMarketValueTrend: [],
                    totalPrincipalTrend: [],
                },
                yearlySettlementData: {
                    labels: [],
                    assetRealizedPriceDiff: [],
                    assetUnrealizedPriceDiff: [],
                    assetDividend: [],
                    assetStockPrincipal: [],
                    assetManual: [],
                    liabilityManual: [],
                },
            };
        }
    },

    /**
     * 計算資產負債走勢圖資料（近6個月）
     * 資產走勢 = 手動資產 + 持有股票市值
     * 負債走勢 = 手動負債
     * @param {Object} params - { manualAssets: Array, manualDebts: Array, priceDiffTrendData: Object, stockTotalCost: number }
     *   - manualAssets: 手動資產清單 [{ id, name, amount, updatedAt }, ...]
     *   - manualDebts: 手動負債清單 [{ id, name, amount, updatedAt }, ...]
     *   - priceDiffTrendData: 持股市值走勢 { labels, datasets, totalTrend, totalMarketValueTrend }
     *   - stockTotalCost: 持有股票總成本
     * @returns {Object} { labels: string[], datasets: Array, totalAssetTrend: number[], totalDebtTrend: number[] }
     */
    calcAssetLiabilityTrendData: async function (params) {
        try {
            const {
                manualAssets = [],
                manualDebts = [],
                priceDiffTrendData = {},
                stockTotalCost = 0,
                existingTrendData = {},
                assetHistory = [],
            } = params;

            console.log('[AL-Worker] 開始計算資產負債走勢');
            console.log('[AL-Worker] manualAssets:', manualAssets.length);
            console.log('[AL-Worker] manualDebts:', manualDebts.length);
            console.log('[AL-Worker] stockTotalCost:', stockTotalCost);
            console.log(
                '[AL-Worker] priceDiffTrendData labels:',
                priceDiffTrendData?.labels?.length
            );
            console.log('[AL-Worker] existingTrendData labels:', existingTrendData?.labels?.length);

            // 計算手動資產總額
            const totalManualAssets = manualAssets.reduce((sum, item) => {
                return sum + (parseFloat(item.amount) || 0);
            }, 0);

            // 計算手動負債總額
            const totalManualDebts = manualDebts.reduce((sum, item) => {
                return sum + (parseFloat(item.amount) || 0);
            }, 0);

            console.log('[AL-Worker] totalManualAssets:', totalManualAssets);
            console.log('[AL-Worker] totalManualDebts:', totalManualDebts);

            // 取得持股市值走勢的 labels
            const labels = priceDiffTrendData?.labels || [];

            // 如果沒有持股走勢資料，生成預設的近6個月週標籤
            let finalLabels = labels;

            if (labels.length === 0) {
                // 生成近6個月的每週標籤
                const sixMonthsAgo = new Date();
                sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
                sixMonthsAgo.setHours(0, 0, 0, 0);

                const today = new Date();
                today.setHours(0, 0, 0, 0);

                // 調整到最近的週一
                let weekStart = new Date(sixMonthsAgo);
                while (weekStart.getDay() !== 1) {
                    weekStart.setDate(weekStart.getDate() + 1);
                }

                finalLabels = [];
                while (weekStart <= today) {
                    // 週日（週末）作為該週的標籤
                    const weekEnd = new Date(weekStart);
                    weekEnd.setDate(weekEnd.getDate() + 6);
                    if (weekEnd <= today) {
                        finalLabels.push(dayjsLite.format(weekEnd, 'YYYY-MM-DD'));
                    }
                    weekStart.setDate(weekStart.getDate() + 7);
                }
                // 加入今天
                const todayStr = dayjsLite.format(today, 'YYYY-MM-DD');
                if (finalLabels.length === 0 || finalLabels[finalLabels.length - 1] !== todayStr) {
                    finalLabels.push(todayStr);
                }

                console.log('[AL-Worker] 生成預設標籤:', finalLabels.length);
            }

            // 計算當前週起始日（週一），用於判斷是否為過去週
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const currentWeekStart = new Date(today);
            while (currentWeekStart.getDay() !== 1) {
                currentWeekStart.setDate(currentWeekStart.getDate() - 1);
            }

            console.log('[AL-Worker] today:', dayjsLite.format(today, 'YYYY-MM-DD'));
            console.log(
                '[AL-Worker] currentWeekStart:',
                dayjsLite.format(currentWeekStart, 'YYYY-MM-DD')
            );

            // 從歷史快照中找到指定日期當日或之前最近的記錄（carry-forward）
            // assetHistory 已按日期升序排列
            function findHistoryAt(dateStr) {
                let best = null;
                for (const entry of assetHistory) {
                    if (entry.date <= dateStr) {
                        best = entry;
                    } else {
                        break;
                    }
                }
                return best;
            }

            // 計算每週的總資產走勢
            // 總資產（手動部分） = 歷史快照值；當前週及之後 = 當前手動資產總額
            // 股票市值在 priceDiffTrendData.totalMarketValueTrend 中，由 renderTrendChart 疊加
            const totalAssetTrend = finalLabels.map(label => {
                const labelDate = new Date(label);
                const isCurrentOrFuture = labelDate >= currentWeekStart;

                if (isCurrentOrFuture) {
                    return totalManualAssets;
                }

                // 過去週：從 assetHistory 取 carry-forward 值
                if (assetHistory.length > 0) {
                    const histEntry = findHistoryAt(label);
                    if (histEntry !== null) {
                        return histEntry.manualAssetTotal || 0;
                    }
                }

                return 0;
            });

            // 計算每週的總負債走勢（與 totalAssetTrend 邏輯相同）
            const totalDebtTrend = finalLabels.map(label => {
                const labelDate = new Date(label);
                const isCurrentOrFuture = labelDate >= currentWeekStart;

                if (isCurrentOrFuture) {
                    return totalManualDebts;
                }

                // 過去週：從 assetHistory 取 carry-forward 值
                if (assetHistory.length > 0) {
                    const histEntry = findHistoryAt(label);
                    if (histEntry !== null) {
                        return histEntry.liabilityTotal || 0;
                    }
                }

                return 0;
            });

            // 建立 datasets（與 priceDiffTrendData 格式一致）
            // datasets 包含：資產走勢、負債走勢
            const datasets = [
                {
                    id: 'assets',
                    name: '總資產',
                    data: totalAssetTrend,
                },
                {
                    id: 'debts',
                    name: '總負債',
                    data: totalDebtTrend,
                },
            ];

            console.log('[AL-Worker] 計算完成');
            console.log('[AL-Worker] totalAssetTrend 範例:', totalAssetTrend.slice(-3));
            console.log('[AL-Worker] totalDebtTrend 範例:', totalDebtTrend.slice(-3));

            return {
                success: true,
                data: {
                    labels: finalLabels,
                    datasets,
                    totalAssetTrend,
                    totalDebtTrend,
                    totalManualAssets,
                    totalManualDebts,
                    stockTotalCost,
                },
            };
        } catch (error) {
            console.error('[worker] calcAssetLiabilityTrendData error:', error);
            return {
                success: false,
                error: error.message,
                data: {
                    labels: [],
                    datasets: [],
                    totalAssetTrend: [],
                    totalDebtTrend: [],
                    totalManualAssets: 0,
                    totalManualDebts: 0,
                    stockTotalCost: 0,
                },
            };
        }
    },
};

// 原生 Worker 訊息處理
self.onmessage = async function (event) {
    const { messageId, method, params } = event.data;

    try {
        if (workerMethods[method]) {
            const result = await workerMethods[method](params);
            self.postMessage({
                messageId,
                result,
                error: null,
            });
        } else {
            throw new Error(`未知的方法: ${method}`);
        }
    } catch (error) {
        self.postMessage({
            messageId,
            result: null,
            error: error.message,
        });
    }
};
