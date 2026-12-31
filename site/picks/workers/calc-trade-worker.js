/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/**
 * 原生交易計算 Worker (不使用 Comlink)
 * 專為 iOS Chrome 相容性設計
 *
 * 計算持股相關指標：
 * - principal: 本金（投入成本，USD 需乘以買入當天匯率）
 * - returnRate: 報酬率
 * - priceDiff: 價差（未實現損益）
 * - marketValue: 市值（USD 需乘以最新匯率）
 * - avgCostPrice: 平均成本價
 * - totalShares: 累積股數
 * - todayChange: 最近增減
 * - lastPrice: 最新收盤價
 * - lastPriceDate: 最新收盤日期
 * - lastPriceTime: 最新收盤時間
 */

import { createRateLookup, getLatestRateForCurrency } from './utils/exchange-rate.js';

// 除錯日誌開關：預設關閉，避免大量 console.log 拖慢 Worker 計算（開發者工具開啟時尤其明顯）。
const DEBUG_WORKER = false;
if (!DEBUG_WORKER) {
    console.log = () => {};
}

// Worker 方法映射
const workerMethods = {
    /**
     * 計算持股指標（完整版本，支援 USD 匯率轉換）
     * @param {Object} params - 參數
     * @param {Array} params.holding - 持股記錄 [{ price, shares, type, date }, ...]
     * @param {number} params.lastPrice - 最新收盤價
     * @param {number} params.lastPriceChange - 今日漲跌
     * @param {string} params.lastPriceDate - 最新收盤日期
     * @param {string} params.lastPriceTime - 最新收盤時間
     * @param {string} params.currency - 貨幣類型 ('TWD' | 'USD')
     * @param {Array} params.usdDailyData - USD 匯率日線歷史資料（僅 currency='USD' 時需要）
     * @param {Array} params.usdWeeklyData - USD 匯率週線歷史資料（日線不足時 fallback）
     */
    calcHoldingMetrics: async function (params) {
        try {
            const {
                holding = [],
                lastPrice = 0,
                lastPriceChange = 0,
                lastPriceDate = '',
                lastPriceTime = '',
                currency = 'TWD',
                usdDailyData = [],
                usdWeeklyData = [],
            } = params;

            // 空持股處理
            if (!holding || holding.length === 0) {
                return {
                    success: true,
                    result: {
                        principal: 0,
                        returnRate: 0,
                        priceDiff: 0,
                        marketValue: 0,
                        avgCostPrice: 0,
                        totalShares: 0,
                        recentChange: 0,
                        recentChangeCalcDate: new Date().toISOString().split('T')[0],
                        lastPrice: 0,
                        lastPriceDate: '',
                        lastPriceTime: '',
                        totalCost: 0,
                        profit: 0,
                    },
                    processedAt: new Date().toISOString(),
                };
            }

            const isUSD = currency === 'USD';
            const latestExchangeRate = getLatestRateForCurrency(
                currency,
                usdDailyData,
                usdWeeklyData
            );
            const getRateByDate = createRateLookup(currency, usdDailyData, usdWeeklyData);

            // 計算買進總股數和總成本（原始貨幣計）
            let totalShares = 0;
            let totalCostInOriginalCurrency = 0;
            // 計算本金（TWD）：USD 需乘以買入當天匯率
            let totalCostInTWD = 0;

            holding.forEach(record => {
                // 沒有 type 或 type='buy' 都視為買入
                if (!record.type || record.type === 'buy') {
                    const shares = parseFloat(record.shares) || 0;
                    const price = parseFloat(record.price) || 0;
                    totalShares += shares;
                    totalCostInOriginalCurrency += shares * price;

                    // USD 貨幣：使用共用匯率函式查找買入當天匯率
                    if (isUSD && record.date) {
                        const buyDateRate = getRateByDate(record.date);
                        if (buyDateRate <= 1 && isUSD) {
                            console.warn(
                                `[Worker] USD 匯率查找異常: date=${record.date}, rate=${buyDateRate}`
                            );
                        }
                        totalCostInTWD += shares * price * buyDateRate;
                    } else {
                        totalCostInTWD += shares * price;
                    }
                } else if (record.type === 'sell') {
                    const shares = parseFloat(record.shares) || 0;
                    totalShares -= shares;
                    // 賣出時按比例減少成本（簡化處理）
                }
            });

            // 防止負數
            totalShares = Math.max(0, totalShares);

            // 平均成本價（原始貨幣）
            const avgCostPrice = totalShares > 0 ? totalCostInOriginalCurrency / totalShares : 0;

            // 本金（TWD）：對於 USD，已在上方依買入日匯率計算
            const principal = totalCostInTWD;

            // 市值（TWD）：USD 需乘以最新匯率
            const marketValueInOriginalCurrency = totalShares * lastPrice;
            const marketValue = isUSD
                ? marketValueInOriginalCurrency * latestExchangeRate
                : marketValueInOriginalCurrency;

            // 價差（未實現損益 TWD）
            const priceDiff = marketValue - principal;

            // 報酬率
            const returnRate = principal > 0 ? (priceDiff / principal) * 100 : 0;

            // 最近增減（TWD）
            const recentChangeInOriginalCurrency = totalShares * lastPriceChange;
            const recentChange = isUSD
                ? recentChangeInOriginalCurrency * latestExchangeRate
                : recentChangeInOriginalCurrency;

            // 最近增減日期：使用股價資料日期，而非當前日期
            const recentChangeCalcDate = lastPriceDate || new Date().toISOString().split('T')[0];

            return {
                success: true,
                result: {
                    principal: Math.round(principal),
                    returnRate,
                    priceDiff: Math.round(priceDiff),
                    marketValue: Math.round(marketValue),
                    avgCostPrice,
                    totalShares,
                    recentChange: Math.round(recentChange),
                    recentChangeCalcDate,
                    lastPrice,
                    lastPriceDate,
                    lastPriceTime,
                    totalCost: Math.round(principal), // 相容舊欄位
                    profit: Math.round(priceDiff), // 相容舊欄位
                },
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
     * 計算每日價差趨勢（用於走勢圖）
     * @param {Object} params - 參數
     * @param {Array} params.tradeSettings - 交易設定 { buy: [], sell: [] }
     * @param {Array} params.priceHistory - 股價歷史 [[date, open, high, low, close, volume], ...]
     * @param {string} params.fromDate - 起始日期（可選，YYYY-MM-DD）
     */
    calcDailyPriceDiffTrend: async function (params) {
        try {
            const { tradeSettings, priceHistory = [], fromDate } = params;

            if (!tradeSettings || !priceHistory.length) {
                return {
                    success: true,
                    result: {
                        trend: [],
                    },
                    processedAt: new Date().toISOString(),
                };
            }

            const buyRecords = tradeSettings.buy || [];

            // 計算買進總股數和平均成本
            let totalBuyShares = 0;
            let totalBuyCost = 0;

            buyRecords.forEach(record => {
                const shares = parseInt(record.shares) || 0;
                const price = parseFloat(record.price) || 0;
                totalBuyShares += shares;
                totalBuyCost += shares * price;
            });

            // 賣出處理（暫時簡化，只計算目前持股）
            const sellRecords = tradeSettings.sell || [];
            let totalSellShares = 0;
            sellRecords.forEach(record => {
                totalSellShares += parseInt(record.shares) || 0;
            });

            const totalShares = totalBuyShares - totalSellShares;
            const avgCostPrice = totalBuyShares > 0 ? totalBuyCost / totalBuyShares : 0;
            const principal = totalShares > 0 ? totalShares * avgCostPrice : 0;

            if (totalShares <= 0 || principal <= 0) {
                return {
                    success: true,
                    result: { trend: [] },
                    processedAt: new Date().toISOString(),
                };
            }

            // 過濾日期
            let filteredHistory = priceHistory;
            if (fromDate) {
                filteredHistory = priceHistory.filter(item => item[0] >= fromDate);
            }

            // 計算每日價差
            const trend = filteredHistory.map(item => {
                const date = item[0];
                const closePrice = parseFloat(item[4]) || 0;
                const marketValue = totalShares * closePrice;
                const priceDiff = marketValue - principal;
                const returnRate = principal > 0 ? priceDiff / principal : 0;

                return {
                    date,
                    closePrice,
                    marketValue: Math.round(marketValue),
                    priceDiff: Math.round(priceDiff),
                    returnRate,
                };
            });

            return {
                success: true,
                result: {
                    trend,
                    totalShares,
                    avgCostPrice,
                    principal: Math.round(principal),
                },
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

    calcSingleTrade: async function (params) {
        try {
            const { stockData } = params;

            if (!stockData || stockData.length === 0) {
                throw new Error('股價資料為空');
            }

            // 處理陣列格式資料: [日期, 開盤, 最高, 最低, 收盤, 成交量]
            const firstData = stockData[0];
            const lastData = stockData[stockData.length - 1];

            // 模擬交易計算邏輯
            const result = {
                entryPrice: parseFloat(firstData[4]), // 收盤價
                exitPrice: parseFloat(lastData[4]), // 收盤價
                trades: stockData.length,
                profit: 0,
                profitRate: 0,
                startDate: firstData[0],
                endDate: lastData[0],
            };

            result.profit = result.exitPrice - result.entryPrice;
            result.profitRate = (result.profit / result.entryPrice) * 100;

            return {
                success: true,
                result,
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

    ping: async function () {
        return 'Trade Worker Pong! ' + new Date().toISOString();
    },

    /**
     * 計算股利資料（歷史已發放 + 未來預期）
     * @param {Object} params - 參數
     * @param {string} params.stockId - 股票 ID
     * @param {string} params.stockName - 股票名稱
     * @param {Array} params.holding - 持股記錄 [{ price, shares, type, date }, ...]
     * @param {Array} params.dividendData - 股利資料 [{ CashDividendPaymentDate, CashEarningsDistribution, CashExDividendTradingDate, ... }, ...]
     * @param {Array} params.dividendHistory - 已結算的歷史股利記錄（用來避免重複結算）
     * @param {string} params.today - 今天日期 (YYYY-MM-DD)
     * @param {string} params.currency - 貨幣類型 ('TWD' | 'USD')
     * @param {Array} params.usdDailyData - USD 匯率日線歷史資料（僅 currency='USD' 時需要）
     * @param {Array} params.usdWeeklyData - USD 匯率週線歷史資料（日線不足時 fallback）
     */
    calcDividendMetrics: async function (params) {
        try {
            const {
                stockId = '',
                stockName = '',
                holding = [],
                priceDiffHistory = [],
                dividendData = [],
                dividendHistory = [],
                today = new Date().toISOString().split('T')[0],
                currency = 'TWD',
                usdDailyData = [],
                usdWeeklyData = [],
            } = params;

            // 空股利資料處理
            if (!dividendData || dividendData.length === 0) {
                return {
                    success: true,
                    result: {
                        expectedDividend: [],
                        newDividendHistory: [],
                        totalExpected: 0,
                        totalHistory: 0,
                    },
                    processedAt: new Date().toISOString(),
                };
            }

            // 已結算股利的 ID Set（用來避免重複）
            const settledIds = new Set(dividendHistory.map(h => h.dividendId));

            const expectedDividend = []; // 未來預期股利
            const newDividendHistory = []; // 新增的已結算股利

            dividendData.forEach(div => {
                const paymentDate = div.CashDividendPaymentDate || '';
                const exDividendDate = div.CashExDividendTradingDate || '';
                const cashDividend = parseFloat(div.CashEarningsDistribution) || 0;
                const dividendId = `${stockId}-${paymentDate}-${exDividendDate}`;

                if (!paymentDate || !exDividendDate || cashDividend <= 0) return;

                console.log(`[Worker] ${stockName} 股利檢查:`, {
                    除息日: exDividendDate,
                    發放日: paymentDate,
                    現金股利: cashDividend,
                });

                // 計算除息日當時的持股數（從 holding）
                let sharesOnExDate = 0;
                const tradeLogs = [];

                // 1. 計算 holding 的持股數
                if (holding && holding.length > 0) {
                    holding.forEach(record => {
                        const recordDate = record.date || '';
                        if (!recordDate) return;

                        // 需在除息日「前」持有才能領息，除息日當天買入不算
                        const isBeforeOrOnExDate = recordDate < exDividendDate;

                        tradeLogs.push({
                            交易日期: recordDate,
                            股數: record.shares,
                            類型: record.type || 'buy',
                            是否在除息日前: isBeforeOrOnExDate,
                            來源: 'holding',
                        });

                        // 只計算除息日之前或當天的交易（日期已是 YYYY-MM-DD 格式）
                        if (isBeforeOrOnExDate) {
                            if (!record.type || record.type === 'buy') {
                                sharesOnExDate += parseFloat(record.shares) || 0;
                            } else if (record.type === 'sell') {
                                sharesOnExDate -= parseFloat(record.shares) || 0;
                            }
                        }
                    });
                }

                // 2. 計算 priceDiffHistory 中在除息日當時持有的股數
                if (priceDiffHistory && priceDiffHistory.length > 0) {
                    priceDiffHistory.forEach(record => {
                        const buyDate = record.buyDate || '';
                        const sellDate = record.sellDate || '';

                        if (!buyDate || !sellDate) return;

                        // 判斷除息日是否在買入和賣出期間
                        const isBoughtBeforeOrOnExDate = buyDate <= exDividendDate;
                        const isSoldAfterExDate = sellDate > exDividendDate;

                        // 只有在買入後且尚未賣出時，才持有該股票
                        if (isBoughtBeforeOrOnExDate && isSoldAfterExDate) {
                            const shares = parseFloat(record.shares) || 0;
                            sharesOnExDate += shares;

                            tradeLogs.push({
                                買入日期: buyDate,
                                賣出日期: sellDate,
                                股數: shares,
                                除息日在持有期間: true,
                                來源: 'priceDiffHistory',
                            });
                        }
                    });
                }

                sharesOnExDate = Math.max(0, sharesOnExDate);

                console.log(`[Worker] ${stockName} 除息日 ${exDividendDate} 持股計算:`, {
                    交易記錄: tradeLogs,
                    除息日持股數: sharesOnExDate,
                });

                // 如果除息日當時沒有持股，跳過該筆股利
                if (sharesOnExDate <= 0) {
                    console.log(`[Worker] ${stockName} 跳過 ${exDividendDate} - 當時無持股`);
                    return;
                }

                // 計算股利所得（USD 股票需乘以除息日匯率，使用共用匯率函式）
                const isUSD = currency === 'USD';
                const getRateByDate = createRateLookup(currency, usdDailyData, usdWeeklyData);
                const exchangeRate = getRateByDate(exDividendDate);
                const dividendIncome = Math.round(sharesOnExDate * cashDividend * exchangeRate);
                console.log(`[Worker] ${stockName} 股利計算:`, {
                    除息日: exDividendDate,
                    發放日: paymentDate,
                    持股數: sharesOnExDate,
                    現金股利: cashDividend,
                    股利所得: dividendIncome,
                    ...(isUSD ? { 匯率: exchangeRate } : {}),
                });

                // 判斷是未來還是歷史
                const isFuture = paymentDate > today;
                console.log(`[Worker] ${stockName} 判斷時間:`, {
                    發放日: paymentDate,
                    今天: today,
                    是否未來: isFuture,
                });

                if (isFuture) {
                    // 未來：發放日還沒到
                    expectedDividend.push({
                        dividendId,
                        stockId,
                        stockName,
                        exDividendDate,
                        paymentDate,
                        cashDividend,
                        totalShares: sharesOnExDate,
                        dividendIncome,
                    });
                } else {
                    // 歷史：發放日已到或已過
                    // 檢查是否已結算過
                    if (!settledIds.has(dividendId)) {
                        newDividendHistory.push({
                            dividendId,
                            stockId,
                            stockName,
                            exDividendDate,
                            paymentDate,
                            cashDividend,
                            totalShares: sharesOnExDate,
                            dividendIncome,
                            settledAt: new Date().toISOString(),
                        });
                    }
                }
            });

            // 計算總額
            const totalExpected = expectedDividend.reduce((sum, d) => sum + d.dividendIncome, 0);
            const totalNewHistory = newDividendHistory.reduce(
                (sum, d) => sum + d.dividendIncome,
                0
            );
            const totalHistory =
                dividendHistory.reduce((sum, d) => sum + (d.dividendIncome || 0), 0) +
                totalNewHistory;

            return {
                success: true,
                result: {
                    expectedDividend,
                    newDividendHistory,
                    totalExpected,
                    totalHistory,
                },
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
