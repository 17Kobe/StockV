/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/**
 * 原生週線策略計算 Worker (不使用 Comlink)
 * 專為 iOS Chrome 相容性設計
 */

// 使用統一配置的 dayjs
import dayjs from '../libs/dayjs-lib.js';

// 使用專案的 IndexedDB 模組
import { putToDb, getFromDb } from '../libs/idb-lib.js';
// 自訂策略（custom method）的條件樹評估器
import { buildSeries, evalRule, migrateRule, validateRule } from '../libs/policy-rule.js';

// 除錯日誌開關：預設關閉，避免大量 console.log 拖慢 Worker 計算（開發者工具開啟時尤其明顯）。
const DEBUG_WORKER = false;
if (!DEBUG_WORKER) {
    console.log = () => {};
}

// 訊號徽章判斷用的「現在」：平常就是系統時間；回推過去某一週的訊號（calcSignalAsOf）時，
// 暫時換成那一週最後一個交易日，「最後一筆訊號距今 4 天內」「每年 / 每月固定日買賣」這類看日期的條件才會照當時算
let _nowOverride = null;
const nowDay = () => _nowOverride || dayjs();

// lodash 相關工具函數（避免在 Worker 中引入完整 lodash）
const _ = {
    has: (obj, path) => {
        if (!obj) return false;
        const keys = path.split('.');
        let current = obj;
        for (const key of keys) {
            if (current == null || !(key in current)) return false;
            current = current[key];
        }
        return true;
    },
    find: (arr, predicate) => {
        if (!arr || !Array.isArray(arr)) return undefined;
        if (Array.isArray(predicate)) {
            const [key, value] = predicate;
            return arr.find(item => item && item[key] === value);
        }
        return arr.find(predicate);
    },
    findIndex: (arr, predicate) => {
        if (!arr || !Array.isArray(arr)) return -1;
        if (Array.isArray(predicate)) {
            const [key, value] = predicate;
            return arr.findIndex(item => item && item[key] === value);
        }
        return arr.findIndex(predicate);
    },
    filter: (arr, predicate) => {
        if (!arr || !Array.isArray(arr)) return [];
        if (Array.isArray(predicate)) {
            const [key, value] = predicate;
            return arr.filter(item => item && item[key] === value);
        }
        if (typeof predicate === 'object' && predicate !== null) {
            return arr.filter(
                item => item && Object.keys(predicate).every(k => item[k] === predicate[k])
            );
        }
        return arr.filter(predicate);
    },
};

/**
 * 從 daily 資料計算週線 OHLC
 * @param {Array} dailyData - 日線資料 [[date, open, high, low, close, volume], ...]
 * @returns {Array} 週線資料 [[date, open, high, low, close, tradingVolume], ...]
 */
function calcWeeklyFromDaily(dailyData) {
    console.log('calcWeeklyFromDaily');

    if (!dailyData || dailyData.length === 0) {
        return [];
    }

    // 判斷是否為基金格式（[date, price]）
    const isFundFormat = dailyData[0] && dailyData[0].length === 2;

    // 內建 slice, map, min, max, sum 函數，避免外部依賴
    const slice = (arr, start, end) => arr.slice(start, end);
    const map = (arr, fn) => arr.map(fn);
    const min = arr => Math.min(...arr);
    const max = arr => Math.max(...arr);
    const sum = arr => arr.reduce((acc, val) => acc + val, 0);

    const resData = [];
    let i = dailyData.length - 1; // 從最後一筆資料開始（最舊的）
    let j = i;
    let firstDayOfWeek = dayjs(dailyData[i][0], 'YYYYMMDD').startOf('isoWeek');

    while (i >= 0) {
        if (dayjs(dailyData[i][0], 'YYYYMMDD').isBefore(firstDayOfWeek) || i === 0) {
            // startIndex 值要小於等於 endIndex，for 是由大到小, i<j
            const startIndex = i === 0 ? 0 : i + 1; // 修正：當 i=0 時，startIndex 也是 0
            const endIndex = j; // 因為外層array 是從日期最現在，往以前日期去掃。endIndex應該是最現在日期. i比n大
            const range2dArray = slice(dailyData, startIndex, endIndex + 1);

            // 確保 range2dArray 不為空
            if (range2dArray.length === 0) {
                i -= 1;
                continue;
            }

            const date = dailyData[endIndex][0];

            if (isFundFormat) {
                // 基金格式：計算該週的最高、最低、收盤價
                const weekPrices = map(range2dArray, v => v[1]);
                const open = dailyData[startIndex][1]; // 週開盤：該週第一個價格
                const close = dailyData[endIndex][1]; // 週收盤：該週最後一個價格
                const high = max(weekPrices); // 週最高
                const low = min(weekPrices); // 週最低
                resData.push([date, open, high, low, close, 0]);
            } else {
                // 股票格式：原邏輯
                // 過濾掉即時資料中可能出現的 "-"（盤中尚未有高低價）
                const rangeHighArray = map(range2dArray, v => v[2]).filter(v => v !== '-' && !isNaN(Number(v)));
                const rangeLowArray = map(range2dArray, v => v[3]).filter(v => v !== '-' && !isNaN(Number(v)));
                const rangeTradingVolumeArray = map(range2dArray, v => (v.length >= 6 ? v[5] : 0));

                const open = dailyData[startIndex][1]; // 修正：確保 startIndex 有效
                const close = dailyData[endIndex][4];
                // 若過濾後無有效值（極端情況），退回上一筆 close 避免 NaN
                const low = rangeLowArray.length > 0 ? min(rangeLowArray) : close;
                const high = rangeHighArray.length > 0 ? max(rangeHighArray) : close;
                const tradingVolume = sum(rangeTradingVolumeArray);

                resData.push([date, open, high, low, close, tradingVolume]);
            }

            j = startIndex - 1;

            // 要採用下個i值的該週第一天，不能用firstDayOfWeek-7天，因為有可能該週都沒值
            firstDayOfWeek = dayjs(dailyData[i][0], 'YYYYMMDD').startOf('isoWeek');
        }
        i -= 1;
    }

    return resData.reverse(); // 反轉回正常順序（由舊到新）
}

/**
 * 計算週線 KD 指標
 * @param {Array} weeklyData - 週線資料 [[date, open, high, low, close, volume], ...]
 * @returns {Object} KD 計算結果 { data: [], predictGoldPrice, predictDeadPrice }
 */
function calcWeeklyKdj(weeklyData) {
    if (!weeklyData || weeklyData.length === 0) {
        return { data: [], predictGoldPrice: null, predictDeadPrice: null };
    }

    // 內建工具函數
    const slice = (arr, start, end) => arr.slice(start, end);
    const map = (arr, fn) => arr.map(fn);
    const min = arr => Math.min(...arr);
    const max = arr => Math.max(...arr);

    let weeklyKdData = [];
    let rsv;
    let preK = 0;
    let preD = 0;
    let todayK;
    let todayD;
    let todayJ;
    let predictGoldPrice = null;
    let predictDeadPrice = null;

    for (let k = 0; k <= weeklyData.length - 1; k += 1) {
        const startIndex = k - 8 < 0 ? 0 : k - 8;
        const endIndex = k;
        const range2dArray = slice(weeklyData, startIndex, endIndex + 1);
        const rangeHighArray = map(range2dArray, v => v[2]); // 高
        const rangeLowArray = map(range2dArray, v => v[3]); // 低
        const low = min(rangeLowArray);
        const high = max(rangeHighArray);

        const close = weeklyData[k][4];
        rsv = high - low !== 0 ? ((close - low) / (high - low)) * 100 : 100;
        todayK = (2 / 3) * preK + (1 / 3) * rsv;
        todayD = (2 / 3) * preD + (1 / 3) * todayK;
        todayJ = 3 * todayD - 2 * todayK;
        preK = todayK;
        preD = todayD;
        const date = weeklyData[endIndex][0];

        weeklyKdData.push([date, todayK, todayD, todayJ]);

        // ✅ 如果是最後一週，內部計算黃金交叉 & 死亡交叉收盤價
        const isLast = k === weeklyData.length - 1;
        if (isLast) {
            // === 黃金交叉收盤價 ===
            // predictGoldPrice = calcCrossPrice(preK, preD, pastHighs, pastLows, thisWeekHigh, thisWeekLow, 'gold');
            // === 死亡交叉收盤價 ===
            // predictDeadPrice = calcCrossPrice(preK, preD, pastHighs, pastLows, thisWeekHigh, thisWeekLow, 'dead');
        }
    }

    return {
        data: weeklyKdData,
        predictGoldPrice,
        predictDeadPrice,
    };
}

/**
 * 增量計算週線 KDJ
 *
 * 策略：
 *   - 若「最後已確認週」的日期與 existingKdj 最後一筆吻合，
 *     且 weeklyData 只比 existingKdj 多出 ≤ 2 筆 → 只算新增部分。
 *   - 最後一筆 weeklyData 若屬於「未收盤週」（本週還沒結束），
 *     視為不確定值，每次都重算。
 *   - 其餘情況 fallback 到全量計算。
 *
 * @param {Array} weeklyData    - 完整週線資料 [[date,o,h,l,c,v], ...]
 * @param {Array} existingKdj   - 已儲存的 KDJ 結果 [[date,k,d,j], ...]
 * @param {Object} kdjState     - 已儲存的遞推狀態 { lastConfirmedDate, preK, preD, window9Highs, window9Lows }
 * @returns {{ data: Array, kdjState: Object, predictGoldPrice: null, predictDeadPrice: null }}
 */
function calcWeeklyKdjIncremental(weeklyData, existingKdj, kdjState) {
    // 沒有足夠的舊資料可以增量，退回全量
    if (!existingKdj || existingKdj.length === 0 || !kdjState || !kdjState.lastConfirmedDate) {
        const full = calcWeeklyKdj(weeklyData);
        // 同時建立 kdjState 供下次增量使用
        const newState = _buildKdjState(weeklyData, full.data);
        return { ...full, kdjState: newState };
    }

    const lastConfirmedDate = kdjState.lastConfirmedDate;
    // 找出「最後已確認週」在 weeklyData 的位置
    const confirmedIdx = weeklyData.findIndex(w => w[0] === lastConfirmedDate);

    if (confirmedIdx === -1) {
        // 確認週已不在資料中（資料被截斷等異常），全量重算
        const full = calcWeeklyKdj(weeklyData);
        const newState = _buildKdjState(weeklyData, full.data);
        return { ...full, kdjState: newState };
    }

    // 確認週之後有幾筆新週線（不含確認週本身）
    const newWeeksAfterConfirmed = weeklyData.length - 1 - confirmedIdx;

    if (newWeeksAfterConfirmed <= 0) {
        // 沒有新週線，資料不變
        return {
            data: existingKdj,
            kdjState,
            predictGoldPrice: null,
            predictDeadPrice: null,
        };
    }

    if (newWeeksAfterConfirmed > 2) {
        // 差距太大，全量重算（安全優先）
        const full = calcWeeklyKdj(weeklyData);
        const newState = _buildKdjState(weeklyData, full.data);
        return { ...full, kdjState: newState };
    }

    // ---- 增量計算 ----
    // 已確認部分保留（去掉上次可能的不確定末尾）
    const confirmedKdjCount = existingKdj.findIndex(k => k[0] === lastConfirmedDate);
    // confirmedKdjCount 是 0-based 索引，+1 = 確認週含在內的總筆數
    const keepCount = confirmedKdjCount + 1;
    const baseKdj = existingKdj.slice(0, keepCount);

    let preK = kdjState.preK;
    let preD = kdjState.preD;
    // window9 是確認週當時的9週 high/low 窗口（已儲存）
    let window9Highs = [...kdjState.window9Highs];
    let window9Lows = [...kdjState.window9Lows];

    const newKdjRows = [];

    for (let i = confirmedIdx + 1; i < weeklyData.length; i++) {
        const w = weeklyData[i];
        // 更新滑動窗口（最多9筆）
        window9Highs.push(w[2]);
        window9Lows.push(w[3]);
        if (window9Highs.length > 9) window9Highs.shift();
        if (window9Lows.length > 9) window9Lows.shift();

        const high = Math.max(...window9Highs);
        const low = Math.min(...window9Lows);
        const close = w[4];
        const rsv = high - low !== 0 ? ((close - low) / (high - low)) * 100 : 100;
        const todayK = (2 / 3) * preK + (1 / 3) * rsv;
        const todayD = (2 / 3) * preD + (1 / 3) * todayK;
        const todayJ = 3 * todayD - 2 * todayK;
        preK = todayK;
        preD = todayD;
        newKdjRows.push([w[0], todayK, todayD, todayJ]);
    }

    const mergedData = [...baseKdj, ...newKdjRows];

    // 判斷最後一筆是否為「不確定週」（本週尚未結束：今天在最後一週的週區間內）
    const lastWeekDate = weeklyData[weeklyData.length - 1][0];
    const lastWeekStart = dayjs(lastWeekDate, 'YYYYMMDD').startOf('isoWeek');
    const lastWeekEnd = dayjs(lastWeekDate, 'YYYYMMDD').endOf('isoWeek');
    const isLastWeekUnconfirmed =
        dayjs().isSameOrAfter(lastWeekStart, 'day') && dayjs().isSameOrBefore(lastWeekEnd, 'day');

    // 若最後一週已確認（本週已收盤），把倒數第一筆更新進 kdjState
    // 若未確認，kdjState 只記錄到倒數第二筆
    let newState;
    if (!isLastWeekUnconfirmed && newKdjRows.length > 0) {
        // 最後一筆也確認了，更新 state 到最後一筆
        newState = _buildKdjStateFromTail(
            weeklyData,
            mergedData,
            preK,
            preD,
            window9Highs,
            window9Lows
        );
    } else if (newKdjRows.length >= 2) {
        // 最後一筆不確定，state 停在倒數第二筆（確認週往後第一筆）
        const secondLastWeekIdx = weeklyData.length - 2;
        const slicedWeekly = weeklyData.slice(0, secondLastWeekIdx + 1);
        const slicedKdj = mergedData.slice(0, mergedData.length - 1);
        // 重建該筆前的狀態（用已確認窗口倒退）— 直接全量取前 n-1 筆重算 state 較安全
        newState = _buildKdjState(slicedWeekly, slicedKdj);
    } else {
        // newKdjRows 只有 1 筆且不確定，state 維持原樣（指向上次確認週）
        newState = kdjState;
    }

    return {
        data: mergedData,
        kdjState: newState,
        predictGoldPrice: null,
        predictDeadPrice: null,
    };
}

/**
 * 從完整的 weeklyData + kdjData 建立 KDJ 遞推 state（指向最後一筆確認週）
 * @param {Array} weeklyData
 * @param {Array} kdjData  [[date,k,d,j], ...]
 * @returns {Object} kdjState
 */
function _buildKdjState(weeklyData, kdjData) {
    if (!weeklyData || weeklyData.length === 0 || !kdjData || kdjData.length === 0) {
        return null;
    }

    // 判斷最後一週是否為不確定週
    const lastWeekDate = weeklyData[weeklyData.length - 1][0];
    const lastWeekStart = dayjs(lastWeekDate, 'YYYYMMDD').startOf('isoWeek');
    const lastWeekEnd = dayjs(lastWeekDate, 'YYYYMMDD').endOf('isoWeek');
    const isLastUnconfirmed =
        dayjs().isSameOrAfter(lastWeekStart, 'day') && dayjs().isSameOrBefore(lastWeekEnd, 'day');

    // state 指向的確認週索引（不確定週則指向倒數第二筆）
    const stateIdx = isLastUnconfirmed ? weeklyData.length - 2 : weeklyData.length - 1;
    if (stateIdx < 0) return null;

    const confirmedWeekDate = weeklyData[stateIdx][0];
    const confirmedKdjRow = kdjData.find(r => r[0] === confirmedWeekDate);
    if (!confirmedKdjRow) return null;

    // 重建 preK, preD（即確認週的 K、D 值）
    const preK = confirmedKdjRow[1];
    const preD = confirmedKdjRow[2];

    // 重建 9 週滑動窗口
    const windowStart = Math.max(0, stateIdx - 8);
    const window9Highs = weeklyData.slice(windowStart, stateIdx + 1).map(w => w[2]);
    const window9Lows = weeklyData.slice(windowStart, stateIdx + 1).map(w => w[3]);

    return {
        lastConfirmedDate: confirmedWeekDate,
        preK,
        preD,
        window9Highs,
        window9Lows,
    };
}

/**
 * 增量計算後、最後一筆已確認時直接從計算結果更新 state
 */
function _buildKdjStateFromTail(weeklyData, kdjData, preK, preD, window9Highs, window9Lows) {
    const lastWeekDate = weeklyData[weeklyData.length - 1][0];
    return {
        lastConfirmedDate: lastWeekDate,
        preK,
        preD,
        window9Highs: [...window9Highs],
        window9Lows: [...window9Lows],
    };
}

/**
 * 計算週線布林通道（MA20 ± 2σ）與 MA60
 * 效能優化：只取尾端 max(20,60)+26 = 86 週的資料參與計算，不處理全部 312 週。
 * @param {Array} weeklyData - 週線資料 [[date, open, high, low, close, volume], ...]
 * @returns {Object} { bollinger: [[date, upper, ma20, lower], ...], ma60: [[date, ma60], ...] }
 *   只保留最後 26 週的資料
 */
function calcWeeklyBollingerAndMA(weeklyData) {
    if (!weeklyData || weeklyData.length === 0) {
        return { bollinger: [], ma60: [] };
    }

    // 計算 312 週輸出所需的資料量（312 + MA60 暖機 60 - 1 = 371）
    const NEED = 372;
    const slice = weeklyData.length > NEED ? weeklyData.slice(-NEED) : weeklyData;

    const bollinger = [];
    const ma60 = [];

    for (let i = 0; i < slice.length; i++) {
        const date = slice[i][0];

        // ── MA20 / 布林通道 ──────────────────────────────
        if (i >= 19) {
            const window20 = slice.slice(i - 19, i + 1);
            const closes20 = window20.map(v => v[4]);
            const ma20 = closes20.reduce((s, v) => s + v, 0) / 20;
            const variance = closes20.reduce((s, v) => s + (v - ma20) ** 2, 0) / 20;
            const stdDev = Math.sqrt(variance);
            bollinger.push([date, ma20 + 2 * stdDev, ma20, ma20 - 2 * stdDev]);
        }

        // ── MA60 ────────────────────────────────────────
        if (i >= 59) {
            const window60 = slice.slice(i - 59, i + 1);
            const avg60 = window60.reduce((s, v) => s + v[4], 0) / 60;
            ma60.push([date, avg60]);
        }
    }

    return {
        bollinger: bollinger.slice(-312),
        ma60: ma60.slice(-312),
    };
}

/**
 * @param {Array} weeklyData - 週線資料 [[date, open, high, low, close, volume], ...]
 * @returns {Array} RSI 計算結果 [[date, rsi], ...]
 */
function calcWeeklyRsi(weeklyData) {
    if (!weeklyData || weeklyData.length === 0) {
        return [];
    }

    const period = 5;
    let weeklyRsiData = [];
    let gains = [];
    let losses = [];
    let avgGain = 0;
    let avgLoss = 0;

    for (let i = 0; i < weeklyData.length; i++) {
        let closePrice = weeklyData[i][4];
        if (i === 0) {
            gains.push(0);
            losses.push(0);
        } else {
            let diff = closePrice - weeklyData[i - 1][4];
            gains.push(Math.max(diff, 0));
            losses.push(Math.max(-diff, 0));
        }

        if (i >= period) {
            avgGain = (avgGain * (period - 1) + gains[i]) / period;
            avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
        } else {
            avgGain = (avgGain * (i + 1) + gains[i]) / (i + 2);
            avgLoss = (avgLoss * (i + 1) + losses[i]) / (i + 2);
        }

        if (i >= period - 1) {
            let rs = avgGain / avgLoss;
            weeklyRsiData.push([weeklyData[i][0], 100 - 100 / (1 + rs)]);
        }
    }

    return weeklyRsiData;
}

/**
 * 增量計算週線 RSI(5)
 *
 * 策略與 calcWeeklyKdjIncremental 對稱：
 *   - 儲存「最後已確認週」的 avgGain、avgLoss、prevClose
 *   - 最後一筆若為不確定週（本週尚未收盤），每次重算該筆；確認週不重算
 *   - 差距 > 2 週時 fallback 全量
 *
 * @param {Array}  weeklyData   - 完整週線資料 [[date,o,h,l,c,v], ...]
 * @param {Array}  existingRsi  - 已儲存的 RSI 結果 [[date, rsi], ...]
 * @param {Object} rsiState     - 已儲存的遞推狀態 { lastConfirmedDate, avgGain, avgLoss, prevClose }
 * @returns {{ data: Array, rsiState: Object }}
 */
function calcWeeklyRsiIncremental(weeklyData, existingRsi, rsiState) {
    // 沒有足夠的舊資料，全量計算
    if (!existingRsi || existingRsi.length === 0 || !rsiState || !rsiState.lastConfirmedDate) {
        const data = calcWeeklyRsi(weeklyData);
        const newState = _buildRsiState(weeklyData, data);
        return { data, rsiState: newState };
    }

    const lastConfirmedDate = rsiState.lastConfirmedDate;
    // 找出確認週在 weeklyData 的位置
    const confirmedIdx = weeklyData.findIndex(w => w[0] === lastConfirmedDate);

    if (confirmedIdx === -1) {
        const data = calcWeeklyRsi(weeklyData);
        const newState = _buildRsiState(weeklyData, data);
        return { data, rsiState: newState };
    }

    const newWeeksAfterConfirmed = weeklyData.length - 1 - confirmedIdx;

    if (newWeeksAfterConfirmed <= 0) {
        return { data: existingRsi, rsiState };
    }

    if (newWeeksAfterConfirmed > 2) {
        const data = calcWeeklyRsi(weeklyData);
        const newState = _buildRsiState(weeklyData, data);
        return { data, rsiState: newState };
    }

    // ---- 增量計算 ----
    const period = 5;
    const confirmedRsiIdx = existingRsi.findIndex(r => r[0] === lastConfirmedDate);
    const keepCount = confirmedRsiIdx + 1;
    const baseRsi = existingRsi.slice(0, keepCount);

    let avgGain = rsiState.avgGain;
    let avgLoss = rsiState.avgLoss;
    let prevClose = rsiState.prevClose;

    const newRsiRows = [];

    for (let i = confirmedIdx + 1; i < weeklyData.length; i++) {
        const close = weeklyData[i][4];
        const diff = close - prevClose;
        const gain = Math.max(diff, 0);
        const loss = Math.max(-diff, 0);

        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;

        const rs = avgLoss === 0 ? Infinity : avgGain / avgLoss;
        const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);
        newRsiRows.push([weeklyData[i][0], rsi]);
        prevClose = close;
    }

    const mergedData = [...baseRsi, ...newRsiRows];

    // 判斷最後一週是否確認
    const lastWeekDate = weeklyData[weeklyData.length - 1][0];
    const lastWeekStart = dayjs(lastWeekDate, 'YYYYMMDD').startOf('isoWeek');
    const lastWeekEnd = dayjs(lastWeekDate, 'YYYYMMDD').endOf('isoWeek');
    const isLastWeekUnconfirmed =
        dayjs().isSameOrAfter(lastWeekStart, 'day') && dayjs().isSameOrBefore(lastWeekEnd, 'day');

    let newState;
    if (!isLastWeekUnconfirmed) {
        // 最後一筆已確認，state 更新到最後一筆
        newState = {
            lastConfirmedDate: lastWeekDate,
            avgGain,
            avgLoss,
            prevClose,
        };
    } else if (newRsiRows.length >= 2) {
        // 最後一筆不確定，state 停在倒數第二筆
        const slicedWeekly = weeklyData.slice(0, weeklyData.length - 1);
        const slicedRsi = mergedData.slice(0, mergedData.length - 1);
        newState = _buildRsiState(slicedWeekly, slicedRsi);
    } else {
        // 只有一筆新增且不確定，維持原 state
        newState = rsiState;
    }

    return { data: mergedData, rsiState: newState };
}

/**
 * 從完整 weeklyData + rsiData 建立 RSI 遞推 state（指向最後已確認週）
 * @param {Array} weeklyData
 * @param {Array} rsiData  [[date, rsi], ...]
 * @returns {Object|null} rsiState
 */
function _buildRsiState(weeklyData, rsiData) {
    if (!weeklyData || weeklyData.length === 0 || !rsiData || rsiData.length === 0) {
        return null;
    }

    const period = 5;

    // 判斷最後一週是否不確定
    const lastWeekDate = weeklyData[weeklyData.length - 1][0];
    const lastWeekStart = dayjs(lastWeekDate, 'YYYYMMDD').startOf('isoWeek');
    const lastWeekEnd = dayjs(lastWeekDate, 'YYYYMMDD').endOf('isoWeek');
    const isLastUnconfirmed =
        dayjs().isSameOrAfter(lastWeekStart, 'day') && dayjs().isSameOrBefore(lastWeekEnd, 'day');

    const stateIdx = isLastUnconfirmed ? weeklyData.length - 2 : weeklyData.length - 1;
    if (stateIdx < 0) return null;

    // 重跑到 stateIdx，還原 avgGain / avgLoss
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 0; i <= stateIdx; i++) {
        const close = weeklyData[i][4];
        const prev = i === 0 ? close : weeklyData[i - 1][4];
        const diff = close - prev;
        const gain = Math.max(diff, 0);
        const loss = Math.max(-diff, 0);

        if (i >= period) {
            avgGain = (avgGain * (period - 1) + gain) / period;
            avgLoss = (avgLoss * (period - 1) + loss) / period;
        } else {
            avgGain = (avgGain * (i + 1) + gain) / (i + 2);
            avgLoss = (avgLoss * (i + 1) + loss) / (i + 2);
        }
    }

    return {
        lastConfirmedDate: weeklyData[stateIdx][0],
        avgGain,
        avgLoss,
        prevClose: weeklyData[stateIdx][4],
    };
}

/**
 * 計算最新價格變化
 * @param {Array} dailyData - 日線資料 [[date, open, high, low, close, volume], ...]
 * @returns {Object} { lastPriceChange, lastPriceChangePercent }
 *   - 當資料不足時回傳 null，UI 可顯示「尚未計算」
 */
// function calcLastPriceChange(dailyData) {
//     if (!dailyData || dailyData.length < 2) {
//         console.warn(
//             '[calcLastPriceChange] 資料不足，無法計算漲跌幅:',
//             dailyData ? dailyData.length : 0,
//             '筆'
//         );

//         return {
//             lastPriceChange: null,
//             lastPriceChangePercent: null,
//         };
//     }

//     // 日線資料是按時間順序排列的，最後一筆是最新的
//     const latestDay = dailyData[dailyData.length - 1];
//     const previousDay = dailyData[dailyData.length - 2];

//     const latestClose = latestDay.length === 2 ? latestDay[1] : latestDay[4]; // 收盤價 or fund NAV
//     const previousClose = previousDay.length === 2 ? previousDay[1] : previousDay[4]; // 前一日收盤價 or fund NAV

//     const priceChange = latestClose - previousClose;
//     const priceChangePercent = previousClose !== 0 ? (priceChange / previousClose) * 100 : 0;

//     return {
//         lastPriceChange: Math.round(priceChange * 100) / 100, // 保留小數點後2位
//         lastPriceChangePercent: Math.round(priceChangePercent * 100) / 100, // 保留小數點後2位
//     };
// }

/**
 * 根據策略設定計算買賣訊號
 * @param {Object} params - 參數物件
 * @param {Array} params.weeklyKdj - 週KDJ資料 [[date, k, d, j], ...]
 * @param {Array} params.weeklyRsi - 週RSI資料 [[date, rsi], ...]
 * @param {Array} params.weekly - 週線資料 [[date, open, high, low, close, volume], ...]
 * @param {Object} params.policySettings - 策略設定 { buy: [...], sell: [...] }
 * @returns {Array} 買賣訊號陣列 [{ date, is_buy, is_sell, k, rsi, price, reason: [...] }, ...]
 */
function calcPolicyIndicatorSignals({ weeklyKdj, weeklyRsi, weekly, policySettings }) {
    console.log('[calcPolicyIndicatorSignals] 開始計算，weeklyKdj筆數:', weeklyKdj?.length);
    console.log('[calcPolicyIndicatorSignals] policySettings:', JSON.stringify(policySettings));

    if (!weeklyKdj || weeklyKdj.length === 0) {
        console.log('[calcPolicyIndicatorSignals] 無 weeklyKdj 資料，回傳空陣列');
        return [];
    }

    // 若無策略設定，回傳空陣列
    if (!policySettings) {
        console.log('[calcPolicyIndicatorSignals] 無 policySettings，回傳空陣列');
        return [];
    }

    // 確保 buy 和 sell 陣列存在
    if (!policySettings.buy) policySettings.buy = [];
    if (!policySettings.sell) policySettings.sell = [];

    const policyResult = [];

    // 取得買進策略設定 (使用 'method' 屬性)
    const foundKdGold = _.find(policySettings.buy, ['method', 'kd_gold']);
    const foundKdTurnUp = _.find(policySettings.buy, ['method', 'kd_turn_up']);
    const foundRsiOverSold = _.find(policySettings.buy, ['method', 'rsi_over_sold']);
    const foundRsiTurnUp = _.find(policySettings.buy, ['method', 'rsi_turn_up']);
    const foundKdKValue = _.find(policySettings.buy, ['method', 'kd_k_value']);
    const foundRsiW = _.find(policySettings.buy, ['method', 'rsi_w']);

    // 取得賣出策略設定 (使用 'method' 屬性)
    const foundKdDead = _.find(policySettings.sell, ['method', 'kd_dead']);
    const foundKdTurnDown = _.find(policySettings.sell, ['method', 'kd_turn_down']);
    const foundRsiOverBought = _.find(policySettings.sell, ['method', 'rsi_over_bought']);
    const foundRsiTurnDown = _.find(policySettings.sell, ['method', 'rsi_turn_down']);
    const foundRsiValue = _.find(policySettings.sell, ['method', 'rsi_value']);
    const foundRsiDivergence = _.find(policySettings.sell, ['method', 'rsi_m']);

    console.log('[calcPolicyIndicatorSignals] 策略搜尋結果:');
    console.log('  foundKdGold:', foundKdGold);
    console.log('  foundKdDead:', foundKdDead);
    console.log('  foundKdTurnUp:', foundKdTurnUp);
    console.log('  foundKdTurnDown:', foundKdTurnDown);
    console.log('  foundRsiOverSold:', foundRsiOverSold);
    console.log('  foundRsiOverBought:', foundRsiOverBought);
    console.log('  foundRsiTurnUp:', foundRsiTurnUp);
    console.log('  foundRsiTurnDown:', foundRsiTurnDown);
    console.log('  foundKdKValue:', foundKdKValue);
    console.log('  foundRsiValue:', foundRsiValue);
    console.log('  foundRsiDivergence:', foundRsiDivergence);
    console.log('  foundRsiW:', foundRsiW);
    console.log('  原始 policySettings.buy:', JSON.stringify(policySettings.buy));
    console.log('  原始 policySettings.sell:', JSON.stringify(policySettings.sell));

    // 若無任何策略，回傳空陣列
    if (
        !foundKdGold &&
        !foundKdTurnUp &&
        !foundRsiOverSold &&
        !foundRsiTurnUp &&
        !foundKdDead &&
        !foundKdTurnDown &&
        !foundRsiOverBought &&
        !foundRsiTurnDown &&
        !foundKdKValue &&
        !foundRsiValue &&
        !foundRsiDivergence &&
        !foundRsiW &&
        !_.find(policySettings.buy, ['method', 'monthly_fixed_date_buy']) &&
        !_.find(policySettings.buy, ['method', 'annual_fixed_date_buy']) &&
        !_.find(policySettings.buy, ['method', 'ma_cross_up']) &&
        !_.find(policySettings.sell, ['method', 'ma_cross_down']) &&
        !_.find(policySettings.buy, ['method', 'custom']) &&
        !_.find(policySettings.sell, ['method', 'custom'])
    ) {
        console.log('[calcPolicyIndicatorSignals] 無任何有效策略，回傳空陣列');
        return [];
    }

    // KD 相關狀態變數
    let kdGoldReady = false;
    let kdDeadReady = false;
    let kdTurnUpReady = false;
    let kdTurnDownReady = false;
    let preK = 0;

    // 遍歷 weeklyKdj 計算 KD 相關訊號
    weeklyKdj.forEach((item, dataIndex) => {
        const date = item[0];
        const k = item[1];
        const d = item[2];
        const dataWeeklyPrice = weekly[dataIndex] ? weekly[dataIndex][4] : null;

        // ========== 買進訊號 ==========

        // 週 KD 黃金交叉 買進訊號
        if (foundKdGold) {
            if (k < d) {
                kdGoldReady = true;
            }
            if (k <= foundKdGold.limit && k >= d && kdGoldReady) {
                const index = _.findIndex(policyResult, ['date', date]);
                if (index === -1) {
                    policyResult.push({
                        date,
                        is_buy: true,
                        k,
                        price: dataWeeklyPrice,
                        reason: ['kd_gold'],
                    });
                } else {
                    policyResult[index].is_buy = true;
                    policyResult[index].k = k;
                    policyResult[index].reason.push('kd_gold');
                }
                kdGoldReady = false;
            }
        }

        // 週 KD 往上轉折 小買訊號（1/2 單位）
        if (foundKdTurnUp) {
            if (k < preK) {
                kdTurnUpReady = true;
            }
            if (k <= foundKdTurnUp.limit && k >= preK && kdTurnUpReady) {
                const index = _.findIndex(policyResult, ['date', date]);
                if (index === -1) {
                    policyResult.push({
                        date,
                        is_small_buy: true,
                        k,
                        price: dataWeeklyPrice,
                        reason: ['kd_turn_up'],
                    });
                } else {
                    // 買 > 小買：若已有確定買進訊號，不覆蓋
                    if (!policyResult[index].is_buy) {
                        policyResult[index].is_small_buy = true;
                    }
                    policyResult[index].k = k;
                    if (!policyResult[index].reason.includes('kd_turn_up')) {
                        policyResult[index].reason.push('kd_turn_up');
                    }
                }
                kdTurnUpReady = false;
            }
        }

        // ========== 賣出訊號 ==========

        // 週 KD 死亡交叉 賣出訊號
        if (foundKdDead) {
            if (k > d) {
                kdDeadReady = true;
            }
            if (k >= foundKdDead.limit && k <= d && kdDeadReady) {
                const index = _.findIndex(policyResult, ['date', date]);
                if (index === -1) {
                    policyResult.push({
                        date,
                        is_sell: true,
                        k,
                        price: dataWeeklyPrice,
                        reason: ['kd_dead'],
                    });
                } else {
                    policyResult[index].is_sell = true;
                    policyResult[index].k = k;
                    policyResult[index].reason.push('kd_dead');
                }
                kdDeadReady = false;
            }
        }

        // 週 KD 往下轉折 小賣訊號（1/10 單位）
        if (foundKdTurnDown) {
            if (k > preK) {
                kdTurnDownReady = true;
            }
            if (k >= foundKdTurnDown.limit && k <= preK && kdTurnDownReady) {
                const index = _.findIndex(policyResult, ['date', date]);
                if (index === -1) {
                    policyResult.push({
                        date,
                        is_small_sell: true,
                        k,
                        price: dataWeeklyPrice,
                        reason: ['kd_turn_down'],
                    });
                } else {
                    // 賣 > 小賣：若已有確定賣出訊號，不覆蓋
                    if (!policyResult[index].is_sell) {
                        policyResult[index].is_small_sell = true;
                    }
                    policyResult[index].k = k;
                    if (!policyResult[index].reason.includes('kd_turn_down')) {
                        policyResult[index].reason.push('kd_turn_down');
                    }
                }
                kdTurnDownReady = false;
            }
        }

        // 記錄上一個 K 值，用於下一輪轉折判斷
        preK = k;
    });

    // 週 KD 的 K 值「小買」訊號（遍歷 weeklyKdj，在 KD 主訊號之後處理）
    // 階梯加碼：第一次跌破 limit 才買，之後需 K 再往下跌 step 點才加碼；
    //          K 回到 limit 以上（離開買區）時重置，反彈雜訊不重複觸發。
    if (foundKdKValue) {
        const kStep = Number(foundKdKValue.step) || 5; // 加碼間距，預設 5
        let lastBuyK = null; // 上次小買時的 K，null 代表尚未在買區買過
        weeklyKdj.forEach((item, dataIndex) => {
            const date = item[0];
            const k = item[1];
            const dataWeeklyPrice = weekly[dataIndex] ? weekly[dataIndex][4] : null;

            // K 高於 limit → 離開買區，重置階梯
            if (k > foundKdKValue.limit) {
                lastBuyK = null;
                return;
            }

            // 第一次跌破，或比上次小買再低 step 點才加碼
            if (lastBuyK === null || k <= lastBuyK - kStep) {
                lastBuyK = k;
                const index = _.findIndex(policyResult, ['date', date]);
                if (index === -1) {
                    policyResult.push({
                        date,
                        is_small_buy: true,
                        k,
                        price: dataWeeklyPrice,
                        reason: ['kd_k_value'],
                    });
                } else {
                    // 若已有確定買訊號，不覆蓋（買 > 小買）
                    if (!policyResult[index].is_buy) {
                        policyResult[index].is_small_buy = true;
                    }
                    policyResult[index].k = k;
                    if (!policyResult[index].reason.includes('kd_k_value')) {
                        policyResult[index].reason.push('kd_k_value');
                    }
                }
            } else {
                // 已在買區但未達加碼間距 → 標記「取消小買」，讓使用者知道未加碼的原因
                // （K 需低於 lastBuyK - kStep 才會再次觸發小買）
                const index = _.findIndex(policyResult, ['date', date]);
                if (index === -1) {
                    policyResult.push({
                        date,
                        is_small_buy_cancel: true,
                        k,
                        price: dataWeeklyPrice,
                        reason: ['kd_k_value', 'kd_k_value_step'],
                        k_step_target: +(lastBuyK - kStep).toFixed(2),
                    });
                } else if (!policyResult[index].is_buy && !policyResult[index].is_small_buy) {
                    policyResult[index].is_small_buy_cancel = true;
                    policyResult[index].k_step_target = +(lastBuyK - kStep).toFixed(2);
                    if (!policyResult[index].reason.includes('kd_k_value')) {
                        policyResult[index].reason.push('kd_k_value');
                    }
                    if (!policyResult[index].reason.includes('kd_k_value_step')) {
                        policyResult[index].reason.push('kd_k_value_step');
                    }
                }
            }
        });
    }

    // RSI 相關狀態變數
    let preRsi = 0;
    let rsiTurnUpReady = false;
    let rsiTurnDownReady = false;

    // 遍歷 weeklyRsi 計算 RSI 相關訊號
    if (weeklyRsi && weeklyRsi.length > 0) {
        weeklyRsi.forEach((item, dataIndex) => {
            const date = item[0];
            const rsi = item[1];

            // RSI 與 weekly 長度可能不同，需計算對應的週線 index
            const weeklyDataIndex = weekly.length - (weeklyRsi.length - dataIndex);
            const dataWeeklyPrice =
                weeklyDataIndex >= 0 && weekly[weeklyDataIndex] ? weekly[weeklyDataIndex][4] : null;

            // 找到對應日期的 K 值，用於顯示在 KDJ 圖上
            const mappedKdj = weeklyKdj.find(kdj => kdj[0] === date);
            const mappedK = mappedKdj ? mappedKdj[1] : null;

            // ========== RSI 買進訊號 ==========

            // 週 RSI 超賣 買進訊號
            if (foundRsiOverSold) {
                if (rsi <= foundRsiOverSold.limit) {
                    const index = _.findIndex(policyResult, ['date', date]);
                    if (index === -1) {
                        policyResult.push({
                            date,
                            is_buy: true,
                            rsi,
                            k: mappedK,
                            price: dataWeeklyPrice,
                            reason: ['rsi_over_sold'],
                        });
                    } else {
                        policyResult[index].is_buy = true;
                        policyResult[index].rsi = rsi;
                        if (mappedK) policyResult[index].k = mappedK;
                        policyResult[index].reason.push('rsi_over_sold');
                    }
                }
            }

            // 週 RSI 往上轉折 買進訊號
            if (foundRsiTurnUp) {
                if (rsi < preRsi) {
                    rsiTurnUpReady = true;
                }
                if (preRsi <= foundRsiTurnUp.limit && rsi >= preRsi && rsiTurnUpReady) {
                    const index = _.findIndex(policyResult, ['date', date]);
                    if (index === -1) {
                        policyResult.push({
                            date,
                            is_buy: true,
                            rsi,
                            k: mappedK,
                            price: dataWeeklyPrice,
                            reason: ['rsi_turn_up'],
                        });
                    } else {
                        policyResult[index].is_buy = true;
                        policyResult[index].rsi = rsi;
                        if (mappedK) policyResult[index].k = mappedK;
                        policyResult[index].reason.push('rsi_turn_up');
                    }
                    rsiTurnUpReady = false;
                }
            }

            // ========== RSI 賣出訊號 ==========

            // 週 RSI 超買 賣出訊號
            if (foundRsiOverBought) {
                if (rsi >= foundRsiOverBought.limit) {
                    const index = _.findIndex(policyResult, ['date', date]);
                    if (index === -1) {
                        policyResult.push({
                            date,
                            is_sell: true,
                            rsi,
                            k: mappedK,
                            price: dataWeeklyPrice,
                            reason: ['rsi_over_bought'],
                        });
                    } else {
                        policyResult[index].is_sell = true;
                        policyResult[index].rsi = rsi;
                        if (mappedK) policyResult[index].k = mappedK;
                        policyResult[index].reason.push('rsi_over_bought');
                    }
                }
            }

            // 週 RSI 往下轉折 賣出訊號
            if (foundRsiTurnDown) {
                if (rsi > preRsi) {
                    rsiTurnDownReady = true;
                }
                if (preRsi >= foundRsiTurnDown.limit && rsi <= preRsi && rsiTurnDownReady) {
                    const index = _.findIndex(policyResult, ['date', date]);
                    if (index === -1) {
                        policyResult.push({
                            date,
                            is_sell: true,
                            rsi,
                            k: mappedK,
                            price: dataWeeklyPrice,
                            reason: ['rsi_turn_down'],
                        });
                    } else {
                        policyResult[index].is_sell = true;
                        policyResult[index].rsi = rsi;
                        if (mappedK) policyResult[index].k = mappedK;
                        policyResult[index].reason.push('rsi_turn_down');
                    }
                    rsiTurnDownReady = false;
                }
            }

            // 記錄上一個 RSI 值
            preRsi = rsi;
        });
    }

    // 週 RSI 的值「小賣」訊號（遍歷 weeklyRsi，在 RSI 主訊號之後處理）
    // 邏輯：每次進入高點區間只能觸發一次小賣，觸發過後直到回落才能再次觸發。
    // 特例：若進入時同週恰有 rsi_over_bought (is_sell)，則不視為小賣已使用，
    //       仍保留機會，直到高點區間中出現不含 is_sell 的週才觸發小賣。
    if (foundRsiValue && weeklyRsi && weeklyRsi.length > 0) {
        let rsiValueIsAbove = false; // 目前是否在高點區間
        let rsiValueSmallSellUsed = false; // 本波高點是否已觸發過小賣

        weeklyRsi.forEach((item, dataIndex) => {
            const date = item[0];
            const rsi = item[1];

            const weeklyDataIndex = weekly.length - (weeklyRsi.length - dataIndex);
            const dataWeeklyPrice =
                weeklyDataIndex >= 0 && weekly[weeklyDataIndex] ? weekly[weeklyDataIndex][4] : null;

            const mappedKdj = weeklyKdj.find(kdj => kdj[0] === date);
            const mappedK = mappedKdj ? mappedKdj[1] : null;

            if (rsi >= foundRsiValue.limit) {
                // 剛從低點進入高點區間
                if (!rsiValueIsAbove) {
                    rsiValueIsAbove = true;
                }

                // 本波尚未觸發小賣，嘗試觸發
                if (!rsiValueSmallSellUsed) {
                    const index = _.findIndex(policyResult, ['date', date]);
                    // 若該週已有 rsi_over_bought 觸發的 is_sell，保留小賣機會，不觸發
                    const hasSellSignal = index !== -1 && policyResult[index].is_sell;
                    if (!hasSellSignal) {
                        if (index === -1) {
                            policyResult.push({
                                date,
                                is_small_sell: true,
                                rsi,
                                k: mappedK,
                                price: dataWeeklyPrice,
                                reason: ['rsi_value'],
                            });
                        } else {
                            // 若已有確定賣訊號，不覆蓋（賣 > 小賣）
                            if (!policyResult[index].is_sell) {
                                policyResult[index].is_small_sell = true;
                            }
                            policyResult[index].rsi = rsi;
                            if (mappedK) policyResult[index].k = mappedK;
                            if (!policyResult[index].reason.includes('rsi_value')) {
                                policyResult[index].reason.push('rsi_value');
                            }
                        }
                        // 標記本波已使用小賣機會
                        rsiValueSmallSellUsed = true;
                    }
                }
            } else {
                // RSI 回落至閾值以下，重置本波狀態
                if (rsiValueIsAbove) {
                    rsiValueIsAbove = false;
                    rsiValueSmallSellUsed = false;
                }
            }
        });
    }

    // 週 RSI M頭「大賣」訊號
    // 判斷：在 24 週內，RSI 超過閾值（rsi_over_bought 或 rsi_value 的 limit 取較低者，
    //       若皆未設定則預設 85）出現 limit 次以上（需有至少 1 週回落），觸發大賣（賣 1/5 持股）
    if (foundRsiDivergence && weeklyRsi && weeklyRsi.length > 0) {
        // 取得 RSI 閾值：取兩者中較低的值，讓任一訊號觸發都計入M頭；若無則預設 85
        const rsiThresholdCandidates = [];
        if (foundRsiOverBought) rsiThresholdCandidates.push(Number(foundRsiOverBought.limit));
        if (foundRsiValue) rsiThresholdCandidates.push(Number(foundRsiValue.limit));
        const rsiThreshold =
            rsiThresholdCandidates.length > 0 ? Math.min(...rsiThresholdCandidates) : 85;

        const divergenceLimit = Number(foundRsiDivergence.limit) || 2;
        // 只掃描最近 24 週
        const startIdx = Math.max(0, weeklyRsi.length - 24);

        let peakCount = 0; // 累計超過閾值的次數
        let isAbove = false; // 目前是否在閾值之上
        let pullbackWeeks = 0; // 回落的週數
        let hasPulledBack = false; // 是否已完成回落（至少 1 週）

        for (let i = startIdx; i < weeklyRsi.length; i++) {
            const date = weeklyRsi[i][0];
            const rsi = weeklyRsi[i][1];

            const weeklyDataIndex = weekly.length - (weeklyRsi.length - i);
            const dataWeeklyPrice =
                weeklyDataIndex >= 0 && weekly[weeklyDataIndex] ? weekly[weeklyDataIndex][4] : null;
            const mappedKdj = weeklyKdj.find(kdj => kdj[0] === date);
            const mappedK = mappedKdj ? mappedKdj[1] : null;

            if (rsi >= rsiThreshold) {
                if (!isAbove) {
                    // 從低處升到閾值以上
                    if (peakCount === 0) {
                        // 第一次超過閾值
                        peakCount = 1;
                    } else if (hasPulledBack) {
                        // 回落後再次超過閾值 = 新的一次 peak
                        peakCount += 1;
                    }
                    isAbove = true;
                    pullbackWeeks = 0;
                    hasPulledBack = false;
                }

                // 當 peakCount 達到 limit，觸發大賣訊號
                if (peakCount >= divergenceLimit && hasPulledBack === false && peakCount > 1) {
                    const index = _.findIndex(policyResult, ['date', date]);
                    if (index === -1) {
                        policyResult.push({
                            date,
                            is_big_sell: true,
                            rsi,
                            k: mappedK,
                            price: dataWeeklyPrice,
                            reason: ['rsi_m'],
                        });
                    } else {
                        policyResult[index].is_big_sell = true;
                        policyResult[index].rsi = rsi;
                        if (mappedK) policyResult[index].k = mappedK;
                        if (!policyResult[index].reason.includes('rsi_m')) {
                            policyResult[index].reason.push('rsi_m');
                        }
                    }
                    // 重設計數器，允許後續再次偵測
                    peakCount = 1;
                    hasPulledBack = false;
                }
            } else {
                // RSI 低於閾值
                if (isAbove) {
                    // 剛從高處回落
                    isAbove = false;
                    pullbackWeeks = 1;
                } else if (peakCount > 0) {
                    pullbackWeeks += 1;
                }
                // 回落至少 1 週即滿足條件
                if (pullbackWeeks >= 1) {
                    hasPulledBack = true;
                }
            }
        }
    }

    // 週 RSI W底「大買」訊號
    // 判斷：在 24 週內，RSI 低於閾值（rsi_over_sold 的 limit，若未設定則預設 15）
    // 出現 limit 次以上（需有至少 1 週回升），觸發大買（買 x2 單位）
    if (foundRsiW && weeklyRsi && weeklyRsi.length > 0) {
        // 取得 RSI 閾值：取 rsi_over_sold 的 limit，若無則預設 15
        const rsiWThreshold = foundRsiOverSold ? Number(foundRsiOverSold.limit) : 15;
        const wLimit = Number(foundRsiW.limit) || 2;
        // 只掃描最近 24 週
        const startIdx = Math.max(0, weeklyRsi.length - 24);

        let valleyCount = 0; // 累計低於閾值的次數
        let isBelow = false; // 目前是否在閾值之下
        let pullupWeeks = 0; // 回升的週數
        let hasPulledUp = false; // 是否已完成回升（至少 1 週）

        for (let i = startIdx; i < weeklyRsi.length; i++) {
            const date = weeklyRsi[i][0];
            const rsi = weeklyRsi[i][1];

            const weeklyDataIndex = weekly.length - (weeklyRsi.length - i);
            const dataWeeklyPrice =
                weeklyDataIndex >= 0 && weekly[weeklyDataIndex] ? weekly[weeklyDataIndex][4] : null;
            const mappedKdj = weeklyKdj.find(kdj => kdj[0] === date);
            const mappedK = mappedKdj ? mappedKdj[1] : null;

            if (rsi <= rsiWThreshold) {
                if (!isBelow) {
                    // 從高處降到閾值以下
                    if (valleyCount === 0) {
                        valleyCount = 1;
                    } else if (hasPulledUp) {
                        valleyCount += 1;
                    }
                    isBelow = true;
                    pullupWeeks = 0;
                    hasPulledUp = false;
                }

                // 當 valleyCount 達到 limit，觸發大買訊號
                if (valleyCount >= wLimit && hasPulledUp === false && valleyCount > 1) {
                    const index = _.findIndex(policyResult, ['date', date]);
                    if (index === -1) {
                        policyResult.push({
                            date,
                            is_buy: true,
                            rsi,
                            k: mappedK,
                            price: dataWeeklyPrice,
                            reason: ['rsi_w'],
                        });
                    } else {
                        policyResult[index].is_buy = true;
                        policyResult[index].rsi = rsi;
                        if (mappedK) policyResult[index].k = mappedK;
                        if (!policyResult[index].reason.includes('rsi_w')) {
                            policyResult[index].reason.push('rsi_w');
                        }
                    }
                    // 重設計數器，允許後續再次偵測
                    valleyCount = 1;
                    hasPulledUp = false;
                }
            } else {
                // RSI 高於閾值
                if (isBelow) {
                    isBelow = false;
                    pullupWeeks = 1;
                } else if (valleyCount > 0) {
                    pullupWeeks += 1;
                }
                // 回升至少 1 週即滿足條件
                if (pullupWeeks >= 1) {
                    hasPulledUp = true;
                }
            }
        }
    }

    // 新增或合併一筆訊號（新 method 共用）：
    //   flag 為 is_buy / is_small_buy / is_sell / is_small_sell / is_big_sell；
    //   優先度同既有規則：買 > 小買、賣 > 小賣（已有較高等級時不覆蓋旗標，只補 reason）
    const upsertSignal = (date, flag, reasonKey, extra = {}) => {
        const index = _.findIndex(policyResult, ['date', date]);
        if (index === -1) {
            policyResult.push({ date, [flag]: true, ...extra, reason: [reasonKey] });
            return;
        }
        const obj = policyResult[index];
        if (flag === 'is_small_buy') {
            if (!obj.is_buy) obj.is_small_buy = true;
        } else if (flag === 'is_small_sell') {
            if (!obj.is_sell) obj.is_small_sell = true;
        } else obj[flag] = true;
        for (const [key, value] of Object.entries(extra)) {
            if (value !== null && value !== undefined && (obj[key] === undefined || obj[key] === null)) obj[key] = value;
        }
        if (!obj.reason.includes(reasonKey)) obj.reason.push(reasonKey);
    };
    const kdjByDate = new Map(weeklyKdj.map(kdj => [kdj[0], kdj]));

    // 週收盤站上 / 跌破 N 週均線（ma_cross_up 買、ma_cross_down 賣，limit = 均線週數）
    // 向上穿越：上週收盤 <= 上週均線，且本週收盤 > 本週均線；向下穿越相反
    const foundMaCrossUp = _.find(policySettings.buy, ['method', 'ma_cross_up']);
    const foundMaCrossDown = _.find(policySettings.sell, ['method', 'ma_cross_down']);
    if ((foundMaCrossUp || foundMaCrossDown) && weekly && weekly.length > 1) {
        const series = buildSeries(weekly, weeklyKdj, weeklyRsi);
        const close = series.get('PRICE.close');
        const check = (found, dir) => {
            const n = Math.max(2, Math.round(Number(found.limit) || 20));
            const ma = series.get('MA', n);
            for (let i = 1; i < weekly.length; i++) {
                if (ma[i] == null || ma[i - 1] == null || close[i] == null || close[i - 1] == null) continue;
                const hit =
                    dir === 'up'
                        ? close[i - 1] <= ma[i - 1] && close[i] > ma[i]
                        : close[i - 1] >= ma[i - 1] && close[i] < ma[i];
                if (!hit) continue;
                const date = weekly[i][0];
                upsertSignal(date, dir === 'up' ? 'is_buy' : 'is_sell', dir === 'up' ? 'ma_cross_up' : 'ma_cross_down', {
                    k: kdjByDate.get(date)?.[1] ?? null,
                    price: close[i],
                    ma: +ma[i].toFixed(2),
                    ma_n: n,
                });
            }
        };
        if (foundMaCrossUp) check(foundMaCrossUp, 'up');
        if (foundMaCrossDown) check(foundMaCrossDown, 'down');
    }

    // 自訂策略（custom）：每條 rule 逐週評估，成立就依 level 產生訊號，
    // 之後照常經過搭配過濾、分批賣出、統計。rule 不合法時略過（不讓整個策略計算失敗）
    const customList = [
        ...(policySettings.buy || []).filter(item => item && item.method === 'custom').map(item => ({ item, side: 'buy' })),
        ...(policySettings.sell || []).filter(item => item && item.method === 'custom').map(item => ({ item, side: 'sell' })),
    ];
    if (customList.length > 0 && weekly && weekly.length > 0) {
        const series = buildSeries(weekly, weeklyKdj, weeklyRsi);
        const close = series.get('PRICE.close');
        const LEVEL_FLAG = {
            buy: 'is_buy',
            small_buy: 'is_small_buy',
            sell: 'is_sell',
            small_sell: 'is_small_sell',
            big_sell: 'is_big_sell',
        };
        for (const { item, side } of customList) {
            const rule = migrateRule(item.rule);
            if (validateRule(rule).length > 0) continue;
            const defaultLevel = side === 'buy' ? 'buy' : 'sell';
            const level = side === 'buy'
                ? (['buy', 'small_buy'].includes(item.level) ? item.level : defaultLevel)
                : (['sell', 'small_sell', 'big_sell'].includes(item.level) ? item.level : defaultLevel);
            for (let i = 0; i < weekly.length; i++) {
                const { hit, reason } = evalRule(rule, series, i);
                if (!hit) continue;
                const date = weekly[i][0];
                upsertSignal(date, LEVEL_FLAG[level], 'custom', {
                    k: kdjByDate.get(date)?.[1] ?? null,
                    price: close[i],
                });
                const obj = _.find(policyResult, ['date', date]);
                obj.custom_detail = [...(obj.custom_detail || []), { id: item.id || null, name: item.name || '', reason }];
            }
        }
    }

    // 每年固定日買進訊號
    const foundAnnualFixedDateBuy = _.find(policySettings.buy, ['method', 'annual_fixed_date_buy']);
    if (foundAnnualFixedDateBuy && weekly && weekly.length > 0) {
        weekly.forEach(item => {
            const itemDate = dayjs(item[0], 'YYYYMMDD');
            const weekStart = itemDate.startOf('isoWeek');
            const weekEnd = itemDate.endOf('isoWeek');
            const targetDate = dayjs(
                `${itemDate.year()}/${foundAnnualFixedDateBuy.limit}`,
                'YYYY/MM/DD'
            );
            if (!targetDate.isBefore(weekStart) && !targetDate.isAfter(weekEnd)) {
                const dataWeeklyPrice = item[4];
                const existingKdjItem = weeklyKdj.find(kdj => kdj[0] === item[0]);
                const mappedK = existingKdjItem ? existingKdjItem[1] : null;
                const index = _.findIndex(policyResult, ['date', item[0]]);
                if (index === -1) {
                    policyResult.push({
                        date: item[0],
                        is_buy: true,
                        k: mappedK,
                        price: dataWeeklyPrice,
                        reason: ['annual_fixed_date_buy'],
                    });
                } else {
                    policyResult[index].is_buy = true;
                    if (mappedK) policyResult[index].k = mappedK;
                    if (!policyResult[index].reason.includes('annual_fixed_date_buy')) {
                        policyResult[index].reason.push('annual_fixed_date_buy');
                    }
                }
            }
        });
    }

    // 每月定期買進訊號（可多條）
    const monthlyFixedBuyList = _.filter(policySettings.buy, ['method', 'monthly_fixed_date_buy']);
    if (monthlyFixedBuyList.length > 0 && weekly && weekly.length > 0) {
        monthlyFixedBuyList.forEach(monthlyBuy => {
            const targetDay = Number(monthlyBuy.limit) || 1;
            // 智能定投：multiplier = { low, lowX, high, highX }，週 K < low 買 lowX 單位、K > high 買 highX 單位（0 = 跳過）
            const mult = monthlyBuy.multiplier && typeof monthlyBuy.multiplier === 'object' ? monthlyBuy.multiplier : null;
            const unitsByK = k => {
                if (!mult || k === null || k === undefined) return null;
                if (mult.low != null && k < Number(mult.low)) return Math.max(0, Number(mult.lowX ?? 1));
                if (mult.high != null && k > Number(mult.high)) return Math.max(0, Number(mult.highX ?? 1));
                return 1;
            };
            weekly.forEach(item => {
                const itemDate = dayjs(item[0], 'YYYYMMDD');
                const weekStart = itemDate.startOf('isoWeek');
                const weekEnd = itemDate.endOf('isoWeek');
                for (let d = 0; d < 7; d++) {
                    const checkDate = weekStart.add(d, 'day');
                    if (checkDate.isAfter(weekEnd)) break;
                    if (checkDate.date() === targetDay) {
                        const dataWeeklyPrice = item[4];
                        const existingKdjItem = weeklyKdj.find(kdj => kdj[0] === item[0]);
                        const mappedK = existingKdjItem ? existingKdjItem[1] : null;
                        const index = _.findIndex(policyResult, ['date', item[0]]);
                        const units = unitsByK(mappedK);
                        if (units !== null) {
                            // 已有其他「買」訊號的週不改單位；高檔跳過（0 單位）就不產生定投買進
                            if (index !== -1 && policyResult[index].is_buy) {
                                if (!policyResult[index].reason.includes('monthly_fixed_date_buy')) {
                                    policyResult[index].reason.push('monthly_fixed_date_buy');
                                }
                                break;
                            }
                            if (units === 0) break;
                            if (index === -1) {
                                policyResult.push({
                                    date: item[0],
                                    is_buy: true,
                                    k: mappedK,
                                    price: dataWeeklyPrice,
                                    buy_units: units,
                                    reason: ['monthly_fixed_date_buy'],
                                });
                            } else {
                                policyResult[index].is_buy = true;
                                policyResult[index].buy_units = units;
                                if (mappedK) policyResult[index].k = mappedK;
                                policyResult[index].reason.push('monthly_fixed_date_buy');
                            }
                            break;
                        }
                        if (index === -1) {
                            policyResult.push({
                                date: item[0],
                                is_buy: true,
                                k: mappedK,
                                price: dataWeeklyPrice,
                                reason: ['monthly_fixed_date_buy'],
                            });
                        } else {
                            policyResult[index].is_buy = true;
                            if (mappedK) policyResult[index].k = mappedK;
                            if (!policyResult[index].reason.includes('monthly_fixed_date_buy')) {
                                policyResult[index].reason.push('monthly_fixed_date_buy');
                            }
                        }
                        break;
                    }
                }
            });
        });
    }

    // 依日期排序後回傳
    const sortedResult = policyResult.sort((a, b) => a.date.localeCompare(b.date));
    console.log('[calcPolicyIndicatorSignals] 計算完成，訊號筆數:', sortedResult.length);
    if (sortedResult.length > 0) {
        console.log('[calcPolicyIndicatorSignals] 最後 3 筆訊號:', sortedResult.slice(-3));
    }
    return sortedResult;
}

/**
 * 根據基礎訊號計算最終買賣結果（包含成本、報酬率等進階邏輯）
 * 實現原系統 SAVE_STOCK_POLICY_RETURN_RESULT 的邏輯
 * @param {Object} params - 參數物件
 * @param {Array} params.policyIndicatorSignals - 基礎買賣訊號 [{ date, is_buy, is_sell, price, reason }, ...]
 * @param {Object} params.policySettings - 策略設定 { buy: [...], sell: [...], sell1_ratio, sell2_ratio }
 * @param {Array} params.daily - 日線資料 [[date, open, high, low, close, volume], ...]
 * @param {Array} [params.weekly] - 週線資料 [[date, open, high, low, close, volume], ...]；停利 / 停損 / 移動停利需要逐週檢查持倉時使用
 * @param {Array} params.weeklyKdj - 週KDJ資料 [[date, k, d, j], ...]
 * @param {Array} params.weeklyRsi - 週RSI資料 [[date, rsi], ...]
 * @param {number} params.star - 股票星級評分 (可選)
 * @returns {Object} { result: Array, history: Array, signalBadge: string|null, signalBadgeReason: Array }
 */
function calcPolicyFinalSignals({
    policyIndicatorSignals,
    policySettings,
    daily,
    weekly = null,
    weeklyKdj,
    weeklyRsi,
    star = 0,
}) {
    console.log('[calcPolicyFinalSignals] 開始計算，訊號筆數:', policyIndicatorSignals?.length);

    if (!policyIndicatorSignals || policyIndicatorSignals.length === 0) {
        return { rawHistory: [], history: [], signalBadge: null, signalBadgeReason: [] };
    }

    // 深拷貝訊號陣列，避免修改原始資料
    let policyRawHistory = policyIndicatorSignals.map(item => ({
        ...item,
        reason: [...item.reason],
    }));

    // 取得分批賣出設定，確保為數字（政策可能為字串），並處理 NaN
    let sell1_ratio = Number(policySettings?.sell1_ratio ?? 1);
    let sell2_ratio = Number(policySettings?.sell2_ratio ?? 1);
    if (Number.isNaN(sell1_ratio)) sell1_ratio = 1;
    if (Number.isNaN(sell2_ratio)) sell2_ratio = 1;

    // 取得進階策略設定
    let foundCostDown = false;
    let foundPreviousBuyDown = false;
    let foundPreviousSellUp = false;
    let foundEarn = false;
    let foundRsiOverBought = false;

    if (policySettings?.buy) {
        foundCostDown = _.find(policySettings.buy, ['method', 'cost_down']);
        foundPreviousBuyDown = _.find(policySettings.buy, ['method', 'previous_buy_down']);
    }
    if (policySettings?.sell) {
        foundPreviousSellUp = _.find(policySettings.sell, ['method', 'previous_sell_up']);
        foundEarn = _.find(policySettings.sell, ['method', 'earn']);
        foundRsiOverBought = _.find(policySettings.sell, ['method', 'rsi_over_bought']);
    }

    // 出場模組（停利 / 停損 / 移動停利）：依持倉狀態判斷，需要逐週檢查，
    // 所以把沒有訊號的週也補成「檢查點」(_tick) 放進流程，觸發時轉成賣出；沒觸發的檢查點最後會移除。
    // 沒設定出場模組時完全不補檢查點，既有策略的結果不受影響。
    const foundTakeProfit = _.find(policySettings?.sell, ['method', 'take_profit']);
    const foundStopLoss = _.find(policySettings?.sell, ['method', 'stop_loss']);
    const foundTrailingStop = _.find(policySettings?.sell, ['method', 'trailing_stop']);
    const hasExitModule = !!(foundTakeProfit || foundStopLoss || foundTrailingStop);
    if (hasExitModule && Array.isArray(weekly) && weekly.length > 0) {
        const signalDates = new Set(policyRawHistory.map(item => item.date));
        const firstSignalDate = policyRawHistory[0].date;
        for (const row of weekly) {
            if (row[0] > firstSignalDate && !signalDates.has(row[0]) && Number.isFinite(Number(row[4]))) {
                policyRawHistory.push({ date: row[0], price: Number(row[4]), reason: [], _tick: true });
            }
        }
        policyRawHistory.sort((a, b) => a.date.localeCompare(b.date));
    }

    // 取得日線最後日期
    let dataDailyLastDate = null;
    if (daily && daily.length > 0) {
        dataDailyLastDate = dayjs(daily[daily.length - 1][0], 'YYYYMMDD');
        const closeValueIndex = daily[0].length === 2 ? 1 : 4;

        // 檢查是否需要加入最新日期作為 is_latest
        if (policyRawHistory.length > 0) {
            const lastRawEntry = policyRawHistory[policyRawHistory.length - 1];
            const policyResultLastDate = dayjs(lastRawEntry.date, 'YYYYMMDD');
            const isSameLatestDate = dataDailyLastDate.isSame(policyResultLastDate);
            // 最後一筆訊號是否為「真正的買賣動作」（非取消類訊號）
            const lastEntryIsActionable =
                lastRawEntry.is_buy ||
                lastRawEntry.is_small_buy ||
                lastRawEntry.is_sell ||
                lastRawEntry.is_big_sell ||
                lastRawEntry.is_small_sell;

            // 補上「現在」快照的情境：
            //   1) 日線最新日期在最後一筆訊號之後（原有邏輯）
            //   2) 日線最新日期恰好與最後一筆訊號同一天，但該訊號並非真正的買賣
            //      （例如被 kd_k_value_step 取消的小買）→ 仍要補上，
            //      否則目前持倉的即時損益會因為該訊號被 history 過濾掉而完全消失
            if (
                dataDailyLastDate.isAfter(policyResultLastDate) ||
                (isSameLatestDate && !lastEntryIsActionable)
            ) {
                policyRawHistory.push({
                    date: dataDailyLastDate.format('YYYYMMDD'),
                    is_latest: true,
                    price: daily[daily.length - 1][closeValueIndex],
                    reason: ['latest'],
                });
            }
        }
    }

    // 狀態變數
    let isReadyToSell = false;
    let dateOfFirstBuy = '';
    let buyList = [];
    let preSellObj = { reason: [] };
    let continuouSalesCount = 0; // 已經連續賣的次數
    let signalBadge = null;
    let signalBadgeReason = [];
    // 記錄最後一次「買」（非小買）與「賣」（非小賣）的訊號，供 previous_buy_down / previous_sell_up 使用
    let lastFullBuyObj = null;
    let lastFullSellObj = null;

    // 工具函數：取得單位符號
    const getUnitSymbol = unit => {
        if (!unit || unit === 1) return '';
        if (Math.abs(unit - 0.5) < 0.01) return '½';
        if (Math.abs(unit - 1 / 3) < 0.01) return '⅓';
        if (Math.abs(unit - 0.25) < 0.01) return '¼';
        if (Math.abs(unit - 0.2) < 0.01) return '⅕';
        if (Math.abs(unit - 1 / 6) < 0.01) return '⅙';
        if (Math.abs(unit - 0.1) < 0.01) return '⅒';
        return `${Math.round(unit * 100)}%`;
    };

    // 工具函數：統計一份買入清單的總股數與總成本
    const sumBuyList = list => ({
        count: list.reduce((sum, b) => sum + b.numberOfBuy, 0),
        cost: list.reduce((sum, b) => sum + b.numberOfBuy * b.price, 0),
    });

    // 工具函數：FIFO 消耗持倉，計算本次賣出對應的買入成本與剩餘持倉
    // 回傳 { remainingBuyList, totalPrice }
    //   remainingBuyList：賣出後剩下的買入清單
    //   totalPrice：本次賣出對應消耗掉的買入成本（用於計算報酬率）
    const consumeBuyListForSell = (currBuyList, thisNumberOfSell) => {
        let remainingNumberOfSell = thisNumberOfSell;
        let totalPrice = 0;
        const remainingBuyList = currBuyList.reduce((result, buyItem) => {
            const { date, numberOfBuy, price } = buyItem;
            let realNumberOfBuy = numberOfBuy;
            let remainingNumberOfBuy = numberOfBuy;

            if (remainingNumberOfSell > 0) {
                if (numberOfBuy > remainingNumberOfSell) {
                    realNumberOfBuy = remainingNumberOfSell;
                    remainingNumberOfBuy = numberOfBuy - remainingNumberOfSell;
                    remainingNumberOfSell = 0;
                } else {
                    remainingNumberOfBuy = numberOfBuy - remainingNumberOfSell;
                    remainingNumberOfSell -= numberOfBuy;
                }
                totalPrice += realNumberOfBuy * price;
            }

            if (remainingNumberOfSell === 0 && remainingNumberOfBuy > 0) {
                result.push({ date, numberOfBuy: remainingNumberOfBuy, price });
            }

            return result;
        }, []);

        return { remainingBuyList, totalPrice };
    };

    // 工具函數：判斷本次賣出是否因「絕對正報酬 (earn)」而取消
    // 當報酬率未達設定門檻（含負報酬）時取消賣出。RSI M頭大賣享有豁免，永不取消。
    const shouldCancelByEarn = (rateOfReturn, isRsiDivBigSell) =>
        !!foundEarn && rateOfReturn * 100 <= foundEarn.limit && !isRsiDivBigSell;

    // 出場模組狀態：移動停利在「週收盤報酬率達啟動門檻」那一週啟動，之後追蹤最高收盤（exitPeak），空手時重置；
    // exitSnapshot 是「現在」那一刻的持倉（給準賣預測用）
    let exitPeak = null;
    let exitSnapshot = null;
    const trailActivate = Number(foundTrailingStop?.activate ?? 0) || 0;
    const trailDrop = Number(foundTrailingStop?.limit) || 0;
    // 依目前持倉判斷是否觸發出場，回傳觸發的 method（stop_loss > take_profit > trailing_stop）或 null
    const checkExit = price => {
        const { count, cost } = sumBuyList(buyList);
        if (!(count > 0) || !(cost > 0) || !Number.isFinite(price)) return null;
        const ratePct = (price / (cost / count) - 1) * 100;
        if (foundStopLoss && Number(foundStopLoss.limit) > 0 && ratePct <= -Number(foundStopLoss.limit)) return 'stop_loss';
        if (foundTakeProfit && Number(foundTakeProfit.limit) > 0 && ratePct >= Number(foundTakeProfit.limit)) return 'take_profit';
        if (trailDrop > 0) {
            if (exitPeak === null && ratePct >= trailActivate) exitPeak = price;
            if (exitPeak !== null) {
                exitPeak = Math.max(exitPeak, price);
                if (price <= exitPeak * (1 - trailDrop / 100)) return 'trailing_stop';
            }
        }
        return null;
    };

    // 遍歷每個訊號計算最終結果
    policyRawHistory.forEach((obj, index, array) => {
        // ========== 出場模組（停利 / 停損 / 移動停利） ==========
        // 有持倉、且這一週不是買進週時檢查；觸發就把這一週轉成「全部賣出」的賣訊（is_exit），不受分批比例與搭配條件取消
        if (hasExitModule) {
            if (buyList.length === 0) {
                exitPeak = null;
            } else if (obj.is_latest) {
                const { count, cost } = sumBuyList(buyList);
                exitSnapshot = count > 0 ? { avg: cost / count, peak: exitPeak === null ? null : Math.max(exitPeak, obj.price), price: obj.price } : null;
            } else if (!obj.is_buy && !obj.is_small_buy) {
                const exitReason = checkExit(obj.price);
                if (exitReason) {
                    obj.is_sell = true;
                    obj.is_exit = true;
                    delete obj.is_big_sell;
                    delete obj.is_small_sell;
                    delete obj._tick;
                    obj.reason.push(exitReason);
                }
            }
        }
        // ========== 買進邏輯（含小買） ==========
        // 優先度：買 > 小買。
        //   is_buy：完整買進，可被 cost_down / previous_buy_down 取消，kd_w / rsi_w 觸發則買 2 單位
        //   僅 is_small_buy：小買，固定買 1/2 單位，且不做任何取消判斷
        if ((obj.is_buy || obj.is_small_buy) && !obj.is_sell && !obj.is_buy_cancel) {
            const isSmallBuy = !obj.is_buy && obj.is_small_buy;
            let isCancelToBuy = false;

            // 只有正常買進才套用取消條件（小買不檢查）
            if (!isSmallBuy) {
                const currBuyList = [...buyList];
                const { count: currSumNumberOfBuy, cost: currAccPriceOfBuy } =
                    sumBuyList(currBuyList);

                // 搭配成本價跌超過 (cost_down)
                if (foundCostDown && currSumNumberOfBuy >= 1) {
                    const rateOfReturn =
                        (obj.price * currSumNumberOfBuy - currAccPriceOfBuy) / currAccPriceOfBuy;

                    // 計算限制報酬率
                    let limitRateOfReturn = 0;
                    for (let x = 1; x <= currSumNumberOfBuy; x++) {
                        limitRateOfReturn += Math.round(foundCostDown.limit / x);
                    }

                    if (
                        rateOfReturn * 100 > -limitRateOfReturn &&
                        !obj.reason.includes('kd_w') &&
                        !obj.reason.includes('rsi_w') &&
                        !obj.reason.includes('annual_fixed_date_buy') &&
                        !obj.reason.includes('monthly_fixed_date_buy')
                    ) {
                        isCancelToBuy = true;
                        obj.is_buy_cancel = true;
                        obj.reason.push('cost_down');
                    }
                }

                // 搭配前買價跌超過 (previous_buy_down)
                // 只參考前一次「買」訊號的價格，不參考「小買」訊號
                if (foundPreviousBuyDown && lastFullBuyObj && !isCancelToBuy) {
                    const previousBuyPrice = lastFullBuyObj.price;
                    const previousBuyDate = lastFullBuyObj.date;
                    const dropPercent = ((obj.price - previousBuyPrice) / previousBuyPrice) * 100;
                    const daysDiff = dayjs(obj.date, 'YYYYMMDD').diff(
                        dayjs(previousBuyDate, 'YYYYMMDD'),
                        'day'
                    );

                    if (
                        dropPercent > -foundPreviousBuyDown.limit &&
                        daysDiff < 120 &&
                        !obj.reason.includes('kd_w') &&
                        !obj.reason.includes('rsi_w') &&
                        !obj.reason.includes('annual_fixed_date_buy') &&
                        !obj.reason.includes('monthly_fixed_date_buy')
                    ) {
                        console.log('取消買入，因為價格沒有跌超過設定的 limit % 且三個月內');
                        isCancelToBuy = true;
                        obj.is_buy_cancel = true;
                        obj.reason.push('previous_buy_down');
                    }
                }
            }

            // 確定買入
            if (!isCancelToBuy) {
                // 小買固定 1/2 單位；正常買進 kd_w / rsi_w 觸發則買 2 單位
                // 智能定投（monthly_fixed_date_buy 的 multiplier）由訊號帶入 buy_units
                const numberOfBuy = isSmallBuy
                    ? 0.5
                    : obj.reason.includes('kd_w') || obj.reason.includes('rsi_w')
                      ? 2
                      : obj.buy_units > 0
                        ? obj.buy_units
                        : 1;

                buyList.push({
                    date: obj.date,
                    numberOfBuy,
                    price: obj.price,
                });

                const currBuyList2 = [...buyList];
                const { count: currSumNumberOfBuy2, cost: currAccPriceOfBuy2 } =
                    sumBuyList(currBuyList2);

                if (currBuyList2.length === 1) dateOfFirstBuy = obj.date;
                obj.number_of_buy = numberOfBuy;
                obj.is_sure_buy = true;
                if (isSmallBuy) {
                    obj.unit = numberOfBuy; // 小買標記單位 ½
                } else if (numberOfBuy === 2) {
                    // kd_w / rsi_w 觸發的買入（單位x2），標記為大買
                    obj.is_big_buy = true;
                }
                isReadyToSell = true;
                preSellObj = { reason: [] };
                continuouSalesCount = 0;
                // 記錄最後一次確定「買」訊號（供 previous_buy_down 使用）；小買不更新
                if (!isSmallBuy) lastFullBuyObj = { date: obj.date, price: obj.price };

                const lastBadge = isSmallBuy ? '小買½' : numberOfBuy > 1 ? '買x2' : '買';

                // 如果最後一天剛好也是買 / 小買
                if (dataDailyLastDate && dataDailyLastDate.format('YYYYMMDD') === obj.date) {
                    obj.date_of_first_buy = dateOfFirstBuy;
                    obj.rate_of_return =
                        (obj.price * currSumNumberOfBuy2 - currAccPriceOfBuy2) / currAccPriceOfBuy2;
                    obj.number_of_sell = currSumNumberOfBuy2;
                    obj.total_unit_cost = currAccPriceOfBuy2;
                    // 大買以累計持倉為單位；小買維持 ½（不覆寫）
                    if (!isSmallBuy) obj.unit = currSumNumberOfBuy2;
                    signalBadge = lastBadge;
                    signalBadgeReason = [...obj.reason];
                }

                // 最後一筆離今天是在5天內
                if (
                    index === array.length - 1 &&
                    nowDay().diff(dayjs(obj.date, 'YYYYMMDD'), 'day') <= 4
                ) {
                    signalBadge = lastBadge;
                    signalBadgeReason = [...obj.reason];
                }
            } else if (
                index === array.length - 1 &&
                nowDay().diff(dayjs(obj.date, 'YYYYMMDD'), 'day') <= 4
            ) {
                signalBadge =
                    obj.reason.includes('kd_w') || obj.reason.includes('rsi_w')
                        ? '取消買x2'
                        : '取消買';
                signalBadgeReason = [...obj.reason];
            }
        }
        // ========== 賣出邏輯 ==========
        // 如果遇到任何賣出訊號（賣 / 大賣 / 小賣）但當時沒有持倉，直接標記為已取消並加入 reason
        else if (
            !isReadyToSell &&
            (obj.is_sell || ((obj.is_big_sell || obj.is_small_sell) && !obj.is_buy))
        ) {
            obj.is_sell_cancel = true;
            if (!obj.reason) obj.reason = [];
            if (!obj.reason.includes('no_position')) obj.reason.push('no_position');
        } else if (
            isReadyToSell &&
            (!preSellObj.reason.includes('kd_dead') ||
                obj.reason.includes('rsi_over_bought') ||
                obj.reason.includes('kd_m') ||
                obj.is_exit ||
                obj.is_latest) &&
            ((obj.is_sell && !obj.is_buy && !obj.is_sell_cancel) || obj.is_latest)
        ) {
            const currBuyList = [...buyList];
            buyList = [];
            const totalNumberOfBuy = currBuyList.reduce((sum, b) => sum + b.numberOfBuy, 0);

            // 若分批賣出設定中有將第1次或第2次賣出設為 0，
            // 則在賣出邏輯一開始就把對應次數的賣出標記為取消，並還原 buyList（不消耗持倉）。
            // RSI M頭大賣：最高優先權，不受 ratio=0 取消影響
            const isRsiDivBigSell = obj.is_big_sell && (obj.reason || []).includes('rsi_m');
            if (
                !obj.is_latest &&
                obj.is_sell &&
                !obj.is_buy &&
                !obj.is_sell_cancel &&
                !isRsiDivBigSell &&
                !obj.is_exit
            ) {
                // 第一個賣（continuouSalesCount === 0）
                if (sell1_ratio === 0 && continuouSalesCount === 0) {
                    obj.is_sell_cancel = true;
                    if (!obj.reason) obj.reason = [];
                    if (!obj.reason.includes('removed_by_ratio'))
                        obj.reason.push('removed_by_ratio');
                    // 還原 buyList 並跳過這次賣出處理
                    buyList = [...currBuyList, ...buyList];
                    // 將已取消的賣出視為已消化一次賣的次序，避免下一個賣仍被視為第一次賣並再次被移除
                    continuouSalesCount += 1;
                    return;
                }

                // 第二個賣（continuouSalesCount === 1）
                if (sell2_ratio === 0 && continuouSalesCount >= 1) {
                    obj.is_sell_cancel = true;
                    if (!obj.reason) obj.reason = [];
                    if (!obj.reason.includes('removed_by_ratio'))
                        obj.reason.push('removed_by_ratio');
                    buyList = [...currBuyList, ...buyList];
                    // 同上，視為已消化一次賣的次序，避免重複移除
                    continuouSalesCount += 1;
                    return;
                }
            }

            let thisNumberOfSell = totalNumberOfBuy;
            let unit = 1;

            // 決定賣出單位數
            // 出場模組（停利 / 停損 / 移動停利）一律全部賣出
            // RSI M頭大賣優先：不論其他條件，強制使用 1/5 單位
            if (obj.is_exit) {
                // 全部賣出（thisNumberOfSell = totalNumberOfBuy、unit = 1）
            } else if (obj.is_big_sell && obj.reason.includes('rsi_m')) {
                unit = 0.2;
                thisNumberOfSell = totalNumberOfBuy * 0.2;
            } else if (obj.is_latest && obj.reason.length === 1) {
                // 現在的話都是全賣
            } else if (
                foundRsiOverBought &&
                (obj.reason.includes('kd_dead') || obj.reason.includes('kd_turn_down')) &&
                !obj.reason.includes('rsi_over_bought') &&
                !obj.reason.includes('kd_m')
            ) {
                // KD 死亡、KD 下折、沒有RSI、也沒有KD M頭
                if (continuouSalesCount >= 1) {
                    thisNumberOfSell = totalNumberOfBuy * sell2_ratio;
                    unit = sell2_ratio;
                } else {
                    thisNumberOfSell = totalNumberOfBuy * sell1_ratio;
                    unit = sell1_ratio;
                }
            } else if (continuouSalesCount === 0) {
                thisNumberOfSell = totalNumberOfBuy * sell1_ratio;
                unit = sell1_ratio;
            } else {
                thisNumberOfSell = totalNumberOfBuy * sell2_ratio;
                unit = sell2_ratio;
            }

            // // 當計算出的賣出數量為 0 時，視為取消賣出（避免產生 is_sure_sell 且 number_of_sell 為 0 的紀錄）
            // if (thisNumberOfSell === 0) {
            //     obj.is_sell_cancel = true;
            //     if (!obj.reason) obj.reason = [];
            //     if (!obj.reason.includes('removed_by_ratio')) obj.reason.push('removed_by_ratio');
            //     // 還原 buyList 並跳過這次賣出處理
            //     buyList = [...currBuyList, ...buyList];
            //     // 視為已消化一次賣的次序，避免下一個賣仍被視為同一次賣
            //     continuouSalesCount += 1;
            //     return;
            // }

            // 計算賣出金額與剩餘買入（FIFO 消耗持倉）
            const { remainingBuyList, totalPrice } = consumeBuyListForSell(
                currBuyList,
                thisNumberOfSell
            );

            // 計算報酬率
            const rateOfReturn = (obj.price * thisNumberOfSell - totalPrice) / totalPrice;

            let isCancelToSell = false;

            // 搭配前賣價漲超過 (previous_sell_up)
            // 只參考前一次「賣」訊號的價格，不參考「小賣」訊號
            // RSI M頭大賣擁有最高優先權，不受任何取消條件影響
            if (foundPreviousSellUp && obj.is_sell && lastFullSellObj && !isRsiDivBigSell && !obj.is_exit) {
                const previousSellPrice = lastFullSellObj.price;
                const previousSellDate = lastFullSellObj.date;
                const dropPercent = ((obj.price - previousSellPrice) / previousSellPrice) * 100;
                const daysDiff = dayjs(obj.date, 'YYYYMMDD').diff(
                    dayjs(previousSellDate, 'YYYYMMDD'),
                    'day'
                );

                if (dropPercent > -foundPreviousSellUp.limit && daysDiff < 120) {
                    console.log('取消賣出，因為價格沒有漲超過設定的 limit % 且三個月內');
                    isCancelToSell = true;
                    obj.is_sell_cancel = true;
                    obj.reason.push('previous_sell_up');
                    buyList = [...currBuyList, ...buyList];
                }
            }
            // 搭配絕對正報酬 (earn)：報酬率未達門檻則取消賣出（與大賣、小賣共用 shouldCancelByEarn）
            // 注意：獨立判斷，不使用 else if，避免 previous_sell_up 外層條件成立卻沒取消時跳過此判斷
            if (
                !isCancelToSell &&
                obj.is_sell &&
                !obj.is_exit &&
                shouldCancelByEarn(rateOfReturn, isRsiDivBigSell)
            ) {
                isCancelToSell = true;
                obj.is_sell_cancel = true;
                obj.reason.push('earn');
                buyList = [...currBuyList, ...buyList];
            }
            // 星級3特殊邏輯
            if (
                !isCancelToSell &&
                !isRsiDivBigSell &&
                !obj.is_exit &&
                star === 3 &&
                continuouSalesCount >= 1 &&
                rateOfReturn < preSellObj.rate_of_return + 0.03 &&
                (obj.price - preSellObj.price) / preSellObj.price < 0.03
            ) {
                isCancelToSell = true;
                obj.is_sell_cancel = true;
                obj.reason.push('star3');
                buyList = [...currBuyList, ...buyList];
            }

            if (!isCancelToSell || obj.is_latest) {
                buyList = [...remainingBuyList, ...buyList];

                obj.rate_of_return = rateOfReturn;
                obj.number_of_sell = thisNumberOfSell;
                obj.date_of_first_buy = dateOfFirstBuy;
                obj.total_unit_cost = totalPrice;
                obj.unit = unit;

                if (unit !== 1) dateOfFirstBuy = obj.date;
                else dateOfFirstBuy = '';

                if (obj.is_sell) obj.is_sure_sell = true;

                continuouSalesCount += 1;
                isReadyToSell = remainingBuyList.length > 0;
                preSellObj = obj;
                // 記錄最後一次確定「賣」訊號（供 previous_sell_up 使用）
                if (obj.is_sell && !isCancelToSell) {
                    lastFullSellObj = { date: obj.date, price: obj.price };
                }

                // 如果最後一天剛好也是賣
                if (
                    obj.is_sure_sell &&
                    dataDailyLastDate &&
                    (dataDailyLastDate.format('YYYYMMDD') === obj.date ||
                        nowDay().diff(dayjs(obj.date, 'YYYYMMDD'), 'day') <= 4)
                ) {
                    if (!isCancelToSell) {
                        const unitSymbol = getUnitSymbol(unit);
                        signalBadge = unitSymbol ? `賣${unitSymbol}` : '賣';
                    } else {
                        const unitSymbol = getUnitSymbol(unit);
                        signalBadge = unitSymbol ? `取消賣${unitSymbol}` : '取消賣';
                    }
                    signalBadgeReason = [...obj.reason];
                }
            }
        }
        // ========== 固定單位賣出邏輯（大賣 ⅕、小賣 ⅒） ==========
        // 優先度：賣 > 大賣 > 小賣，只在沒有正常賣出訊號時處理
        //   大賣 (is_big_sell)：RSI M頭，賣 1/5 單位
        //   小賣 (is_small_sell)：RSI 超過限制，賣 1/10 單位
        else if (
            isReadyToSell &&
            (obj.is_big_sell || obj.is_small_sell) &&
            !obj.is_sell &&
            !obj.is_buy &&
            !obj.is_small_buy &&
            !obj.is_sell_cancel
        ) {
            const isBigSell = obj.is_big_sell; // 同時具備大賣與小賣時以大賣優先
            const unit = isBigSell ? 0.2 : 0.1;
            const sellLabel = isBigSell ? '大賣⅕' : '小賣⅒';
            // RSI M頭大賣享有 earn 取消豁免（最高優先權）
            const isRsiDivBigSell = isBigSell && (obj.reason || []).includes('rsi_m');

            const currBuyList = [...buyList];
            buyList = [];
            const { count: totalNumberOfBuy } = sumBuyList(currBuyList);
            const thisNumberOfSell = totalNumberOfBuy * unit;

            // 計算賣出金額與剩餘買入（FIFO 消耗持倉）
            const { remainingBuyList, totalPrice } = consumeBuyListForSell(
                currBuyList,
                thisNumberOfSell
            );

            // 計算報酬率
            const rateOfReturn =
                totalPrice > 0 ? (obj.price * thisNumberOfSell - totalPrice) / totalPrice : 0;

            // 搭配絕對正報酬 (earn)：報酬率未達門檻則取消賣出（負報酬如 -21.1% 不賣）
            let isCancelToSell = false;
            if (shouldCancelByEarn(rateOfReturn, isRsiDivBigSell)) {
                isCancelToSell = true;
                obj.is_sell_cancel = true;
                if (!obj.reason) obj.reason = [];
                obj.reason.push('earn');
                buyList = [...currBuyList, ...buyList]; // 還原 buyList，視為未賣出
            }

            if (!isCancelToSell || obj.is_latest) {
                buyList = [...remainingBuyList, ...buyList];

                obj.rate_of_return = rateOfReturn;
                obj.number_of_sell = thisNumberOfSell;
                obj.date_of_first_buy = dateOfFirstBuy;
                obj.total_unit_cost = totalPrice;
                obj.unit = unit;
                if (!isCancelToSell) obj.is_sure_sell = true;

                if (unit !== 1) dateOfFirstBuy = obj.date;
                else dateOfFirstBuy = '';

                continuouSalesCount += 1;
                isReadyToSell = remainingBuyList.length > 0;
                preSellObj = obj;
            }

            // 如果最後一天剛好也是大賣/小賣
            if (
                dataDailyLastDate &&
                (dataDailyLastDate.format('YYYYMMDD') === obj.date ||
                    nowDay().diff(dayjs(obj.date, 'YYYYMMDD'), 'day') <= 4)
            ) {
                signalBadge = isCancelToSell ? `取消${sellLabel}` : sellLabel;
                signalBadgeReason = [...obj.reason];
            }
        }
        // 如果最新日期，但是前面沒有買，而且也沒有賣
        else if (!isReadyToSell && obj.is_latest) {
            // 若最新項是賣訊，標為已取消並加入 reason，保留在 rawHistory
            const last = policyRawHistory[policyRawHistory.length - 1];
            if (last && last.is_sell) {
                last.is_sell_cancel = true;
                if (!last.reason) last.reason = [];
                if (!last.reason.includes('no_position')) last.reason.push('no_position');
            } else {
                // 否則仍然移除（保留原行為）
                policyRawHistory.pop();
            }
        }
    });

    // 產生 policy.history
    const history = policyRawHistory
        .filter(
            obj =>
                nowDay().diff(dayjs(obj.date, 'YYYYMMDD'), 'year') <= 9 &&
                (obj.is_sure_buy || obj.is_sure_sell || obj.is_latest)
        )
        .reverse()
        .map(obj => {
            let buyOrSell = '現在';
            if (obj.is_sure_sell) {
                if (obj.is_big_sell) {
                    // is_big_sell 優先，不論是否同時有 is_sell/is_small_sell
                    buyOrSell = '大賣';
                } else if (obj.is_small_sell && !obj.is_sell) {
                    buyOrSell = '小賣';
                } else {
                    buyOrSell = '賣';
                }
            } else if (obj.is_sure_buy) {
                buyOrSell = obj.is_small_buy && !obj.is_buy ? '小買' : '買';
            }

            const result = {
                date: obj.date,
                buy_or_sell: buyOrSell,
                price: obj.price,
                rate_of_return: obj.rate_of_return,
                reason: obj.reason,
            };

            if (obj.number_of_sell) result.number_of_sell = obj.number_of_sell;
            if (obj.number_of_buy) result.number_of_buy = obj.number_of_buy;
            if (obj.unit) result.unit = obj.unit;
            if (obj.total_unit_cost) result.total_unit_cost = obj.total_unit_cost;
            if (obj.date_of_first_buy) result.date_of_first_buy = obj.date_of_first_buy;

            return result;
        });

    // ========== 預測 badge（準買、準賣） ==========
    // 如果沒有確定的 badge，且有 KDJ/RSI 資料，計算預測
    if (!signalBadge && weeklyKdj && weeklyKdj.length >= 2 && policySettings) {
        const lastKdj = weeklyKdj[weeklyKdj.length - 1];
        const lastSecondKdj = weeklyKdj[weeklyKdj.length - 2];
        const lastK = lastKdj[1];
        const lastD = lastKdj[2];
        const lastSecondK = lastSecondKdj[1];

        // 取得策略設定
        const foundKdGold = _.find(policySettings.buy, ['method', 'kd_gold']);
        const foundKdW = _.find(policySettings.buy, ['method', 'kd_w']);
        const foundRsiWPred = _.find(policySettings.buy, ['method', 'rsi_w']);
        const foundKdTurnUp = _.find(policySettings.buy, ['method', 'kd_turn_up']);
        const foundAnnualFixedDateBuy = _.find(policySettings.buy, [
            'method',
            'annual_fixed_date_buy',
        ]);
        const foundKdKValue = _.find(policySettings.buy, ['method', 'kd_k_value']);
        const foundKdDead = _.find(policySettings.sell, ['method', 'kd_dead']);
        const foundKdTurnDown = _.find(policySettings.sell, ['method', 'kd_turn_down']);
        const foundRsiOverBought = _.find(policySettings.sell, ['method', 'rsi_over_bought']);
        const foundRsiValue = _.find(policySettings.sell, ['method', 'rsi_value']);
        const foundRsiDivergence = _.find(policySettings.sell, ['method', 'rsi_m']);
        const foundAnnualFixedDateSell = _.find(policySettings.sell, [
            'method',
            'annual_fixed_date_sell',
        ]);

        // ===== 預測買入訊號 =====
        // KD 黃金交叉準備
        if (foundKdGold && lastK <= foundKdGold.limit && lastK < lastD) {
            signalBadge = '準買';
            signalBadgeReason.push('kd_gold');
        }

        // KD 上折準備（小買½）
        if (foundKdTurnUp && lastK <= foundKdTurnUp.limit && lastK < lastSecondK) {
            // 買 > 小買：只在沒有更高優先度的準買訊號時才設定
            if (!signalBadge || !signalBadge.startsWith('準買')) {
                signalBadge = '準小買½';
            }
            signalBadgeReason.push('kd_turn_up');
        }

        // KD W底準備（簡化版）
        if (foundKdW && lastK <= 20) {
            // 檢查是否有 W 底形態準備
            let preK = 0;
            let kdWTurnUpTimes = 0;
            let kdWReady = false;
            let kdWReady2 = false;
            let preKdWTurnUpDate = '';

            const twoYearsAgo = nowDay().subtract(2, 'year');
            const filteredKdj = weeklyKdj.filter(entry => {
                const entryDate = dayjs(entry[0], 'YYYYMMDD');
                return entryDate.isAfter(twoYearsAgo);
            });

            filteredKdj.forEach((item, index, array) => {
                const k = item[1];

                if (k < preK) kdWReady = true;
                if (k > 30) kdWReady2 = true;

                if (kdWReady2 && k <= 20 && k >= preK && kdWReady) {
                    kdWTurnUpTimes += 1;
                    if (
                        preKdWTurnUpDate !== '' &&
                        dayjs(item[0], 'YYYYMMDD').diff(
                            dayjs(preKdWTurnUpDate, 'YYYYMMDD'),
                            'days'
                        ) > 330
                    ) {
                        kdWTurnUpTimes = 1; // 大於330天則重新來
                    }
                    preKdWTurnUpDate = item[0];
                    kdWReady = false;
                    kdWReady2 = false;
                }

                if (index === array.length - 1) {
                    if (
                        kdWReady2 &&
                        k <= 20 &&
                        kdWReady &&
                        kdWTurnUpTimes >= foundKdW.limit - 1 &&
                        preKdWTurnUpDate !== '' &&
                        dayjs(item[0], 'YYYYMMDD').diff(
                            dayjs(preKdWTurnUpDate, 'YYYYMMDD'),
                            'days'
                        ) <= 330
                    ) {
                        signalBadge = '準買x2';
                        signalBadgeReason.push('kd_w');
                    }
                }

                preK = k;
            });
        }

        // 每年固定日買準備
        if (foundAnnualFixedDateBuy) {
            const today = nowDay().startOf('day');
            const limit = dayjs(foundAnnualFixedDateBuy.limit, 'MM/DD').year(today.year());
            if (limit.diff(today, 'day') <= 3 && limit.diff(today, 'day') >= 0) {
                signalBadge = '準買';
                signalBadgeReason.push('annual_fixed_date_buy');
            }
        }

        // 每月定期買入準備（可有多條，分別檢查）
        const monthlyFixedBuyList = _.filter(policySettings.buy, [
            'method',
            'monthly_fixed_date_buy',
        ]);
        if (monthlyFixedBuyList.length > 0) {
            const today = nowDay().startOf('day');
            const todayDay = today.date(); // 今天是幾號
            const nearList = monthlyFixedBuyList.filter(entry => {
                const targetDay = Number(entry.limit) || 1;
                const diff = targetDay - todayDay;
                return diff >= 0 && diff <= 3; // 距離目標日 0~3 天內
            });
            // 智能定投：依目前週 K 推算這次要買幾單位（高檔 0 單位 = 這次跳過，不顯示準買）
            const unitsOf = entry => {
                const m = entry.multiplier;
                if (!m || typeof m !== 'object') return 1;
                if (m.low != null && lastK < Number(m.low)) return Math.max(0, Number(m.lowX ?? 1));
                if (m.high != null && lastK > Number(m.high)) return Math.max(0, Number(m.highX ?? 1));
                return 1;
            };
            const nearUnits = nearList.length > 0 ? Math.max(...nearList.map(unitsOf)) : 0;
            if (nearUnits > 0 && !signalBadge) {
                signalBadge = nearUnits === 2 ? '準買x2' : '準買';
                signalBadgeReason.push('monthly_fixed_date_buy');
            }
        }

        // RSI W底準備（大買x2）
        if (foundRsiWPred && weeklyRsi && weeklyRsi.length > 0) {
            const foundRsiOverSoldForPred = _.find(policySettings.buy, ['method', 'rsi_over_sold']);
            const rsiWThresholdPred = foundRsiOverSoldForPred
                ? Number(foundRsiOverSoldForPred.limit)
                : 15;
            const wLimitPred = Number(foundRsiWPred.limit) || 2;
            const predStartIdx = Math.max(0, weeklyRsi.length - 180);

            let valleyCountPred = 0;
            let isPredBelow = false;
            let hasPulledUpPred = false;
            let pullupWeeksPred = 0;

            for (let i = predStartIdx; i < weeklyRsi.length; i++) {
                const rsi = weeklyRsi[i][1];
                if (rsi <= rsiWThresholdPred) {
                    if (!isPredBelow) {
                        if (valleyCountPred === 0) {
                            valleyCountPred = 1;
                        } else if (hasPulledUpPred) {
                            valleyCountPred += 1;
                        }
                        isPredBelow = true;
                        pullupWeeksPred = 0;
                        hasPulledUpPred = false;
                    }
                } else {
                    if (isPredBelow) {
                        isPredBelow = false;
                        pullupWeeksPred = 1;
                    } else if (valleyCountPred > 0) {
                        pullupWeeksPred += 1;
                    }
                    if (pullupWeeksPred >= 1) hasPulledUpPred = true;
                }
            }
            // 若已接近觸發（差 1 次 valley），且目前 RSI 接近閾值
            const lastRsiWVal = weeklyRsi[weeklyRsi.length - 1][1];
            if (
                valleyCountPred >= wLimitPred - 1 &&
                hasPulledUpPred &&
                lastRsiWVal <= rsiWThresholdPred + 3
            ) {
                signalBadge = '準買x2';
                signalBadgeReason.push('rsi_w');
            }
        }

        // ===== 小買 / 準小買（kd_k_value 依 K 值判斷） =====
        // K <= limit           → 已進入買區，顯示「小買」
        // limit < K <= limit+5 → 尚未進入買區、僅接近，顯示「準小買」
        // 若最新一週已被標記 is_small_buy_cancel（在買區但未達階梯加碼間距），顯示「取消小買」
        // 優先權最低：只在完全沒有任何準買訊號時才設定
        if (foundKdKValue && !signalBadge) {
            const kdKLimit = Number(foundKdKValue.limit);
            const lastRawObj = _.find(policyRawHistory, ['date', lastKdj[0]]);
            if (lastRawObj && lastRawObj.is_small_buy_cancel) {
                signalBadge = '取消小買';
                signalBadgeReason = [...lastRawObj.reason];
            } else if (lastK <= kdKLimit) {
                signalBadge = '小買';
                signalBadgeReason.push('kd_k_value');
            } else if (lastK <= kdKLimit + 5) {
                signalBadge = '準小買';
                signalBadgeReason.push('kd_k_value');
            }
        }

        // ===== 預測賣出訊號（只有在有持倉時才預測） =====
        // 需要檢查最後一筆 result 的狀態來確認是否有持倉
        const lastResult = policyRawHistory[policyRawHistory.length - 1];
        const hasPosition = lastResult && (lastResult.is_latest || isReadyToSell);

        if (hasPosition) {
            // KD 死亡交叉準備
            console.log(
                `[準賣診斷] hasPosition=${hasPosition}, lastK=${lastK?.toFixed(2)}, lastD=${lastD?.toFixed(2)}`
            );
            console.log(`  foundKdDead=${JSON.stringify(foundKdDead)}`);
            console.log(
                `  條件: lastK(${lastK?.toFixed(2)}) >= limit(${foundKdDead?.limit}) = ${lastK >= foundKdDead?.limit}`
            );
            console.log(
                `  條件: lastK(${lastK?.toFixed(2)}) > lastD(${lastD?.toFixed(2)}) = ${lastK > lastD}`
            );
            if (foundKdDead && lastK >= foundKdDead.limit && lastK > lastD) {
                const sell1_symbol = getUnitSymbol(sell1_ratio);
                signalBadge = foundRsiOverBought ? `準賣${sell1_symbol}` : '準賣';
                signalBadgeReason.push('kd_dead');
            }

            // KD 下折準備（小賣⅒）
            if (foundKdTurnDown && lastK >= foundKdTurnDown.limit && lastK > lastSecondK) {
                // 賣 > 小賣：只在沒有更高優先度的準賣訊號時才設定
                if (!signalBadge || !signalBadge.startsWith('準賣')) {
                    signalBadge = '準小賣⅒';
                }
                signalBadgeReason.push('kd_turn_down');
            }

            // RSI 超買準備
            if (foundRsiOverBought && weeklyRsi && weeklyRsi.length > 0) {
                const lastRsi = weeklyRsi[weeklyRsi.length - 1][1];
                // RSI 接近超買閾值（差3以內）
                if (lastRsi >= foundRsiOverBought.limit - 3) {
                    const sell2_symbol = getUnitSymbol(sell2_ratio);
                    signalBadge = `準賣${sell2_symbol}`;
                    signalBadgeReason.push('rsi_over_bought');
                }
            }

            // RSI M頭準備（大賣⅕）
            if (foundRsiDivergence && weeklyRsi && weeklyRsi.length > 0) {
                const foundRsiValueForPred = _.find(policySettings.sell, ['method', 'rsi_value']);
                const predCandidates = [];
                if (foundRsiOverBought) predCandidates.push(Number(foundRsiOverBought.limit));
                if (foundRsiValueForPred) predCandidates.push(Number(foundRsiValueForPred.limit));
                const rsiThreshold = predCandidates.length > 0 ? Math.min(...predCandidates) : 85;
                {
                    const divergenceLimit = Number(foundRsiDivergence.limit) || 2;
                    const startIdx = Math.max(0, weeklyRsi.length - 180);
                    let peakCount = 0;
                    let isAbove = false;
                    let hasPulledBack = false;
                    let pullbackWeeks = 0;

                    for (let i = startIdx; i < weeklyRsi.length; i++) {
                        const rsi = weeklyRsi[i][1];
                        if (rsi >= rsiThreshold) {
                            if (!isAbove) {
                                if (peakCount === 0) {
                                    peakCount = 1;
                                } else if (hasPulledBack) {
                                    peakCount += 1;
                                }
                                isAbove = true;
                                pullbackWeeks = 0;
                                hasPulledBack = false;
                            }
                        } else {
                            if (isAbove) {
                                isAbove = false;
                                pullbackWeeks = 1;
                            } else if (peakCount > 0) {
                                pullbackWeeks += 1;
                            }
                            if (pullbackWeeks >= 1) hasPulledBack = true;
                        }
                    }
                    // 若已接近觸發（差 1 次 peak），且目前 RSI 接近閾值
                    const lastRsiVal = weeklyRsi[weeklyRsi.length - 1][1];
                    if (
                        peakCount >= divergenceLimit - 1 &&
                        hasPulledBack &&
                        lastRsiVal >= rsiThreshold - 3
                    ) {
                        signalBadge = '準大賣⅕';
                        signalBadgeReason.push('rsi_m');
                    }
                }
            }

            // 每年固定日賣準備
            if (foundAnnualFixedDateSell) {
                const today = nowDay().startOf('day');
                const limit = dayjs(foundAnnualFixedDateSell.limit, 'MM/DD').year(today.year());
                if (limit.diff(today, 'day') <= 3 && limit.diff(today, 'day') >= 0) {
                    const sell1_symbol = getUnitSymbol(sell1_ratio);
                    signalBadge = sell1_symbol ? `準賣${sell1_symbol}` : '準賣';
                    signalBadgeReason.push('annual_fixed_date_sell');
                }
            }

            // ===== 出場模組準賣（距離停利 / 停損 / 移動停利觸發點 2% 以內） =====
            if (hasExitModule && exitSnapshot && exitSnapshot.avg > 0) {
                const { avg, peak, price } = exitSnapshot;
                const ratePct = (price / avg - 1) * 100;
                const near = [];
                const sl = Number(foundStopLoss?.limit);
                const tp = Number(foundTakeProfit?.limit);
                const ts = Number(foundTrailingStop?.limit);
                if (sl > 0 && ratePct <= -(sl - Math.min(2, sl / 2))) near.push('stop_loss');
                if (tp > 0 && ratePct >= tp - Math.min(2, tp / 2)) near.push('take_profit');
                // 移動停利：已啟動且離高點的回落距離觸發點 2% 以內
                if (ts > 0 && peak !== null && price <= peak * (1 - (ts - Math.min(2, ts / 2)) / 100)) near.push('trailing_stop');
                if (near.length > 0) {
                    if (!signalBadge || !/^準(大)?賣/.test(signalBadge)) signalBadge = '準賣';
                    signalBadgeReason.push(...near);
                }
            }

            // ===== 準小賣（rsi_value 接近閾值，需有持倉） =====
            // 條件：策略有設定 rsi_value，且目前 RSI >= limit - 5
            // 優先權：準賣 > 準小賣，只在沒有更高優先度準賣系列訊號時才設定
            if (foundRsiValue && weeklyRsi && weeklyRsi.length > 0) {
                const lastRsiVal = weeklyRsi[weeklyRsi.length - 1][1];
                const rsiLimit = Number(foundRsiValue.limit);
                if (lastRsiVal >= rsiLimit - 5) {
                    const isHigherPriority =
                        signalBadge &&
                        (signalBadge.startsWith('準賣') || signalBadge.startsWith('準大賣'));
                    if (!isHigherPriority) {
                        signalBadge = '準小賣';
                        signalBadgeReason.push('rsi_value');
                    }
                }
            }
        }
    }

    console.log('[calcPolicyFinalSignals] 計算完成，result筆數:', policyRawHistory.length);
    console.log('[calcPolicyFinalSignals] history筆數:', history.length);
    console.log('[calcPolicyFinalSignals] signalBadge:', signalBadge);

    // ========== 計算策略統計資訊 ==========
    const stats = calcPolicyStats(history);
    console.log('[calcPolicyFinalSignals] stats:', stats);

    // 移除沒有觸發出場的週檢查點（只在有出場模組時才會有）
    if (hasExitModule) policyRawHistory = policyRawHistory.filter(item => !item._tick);

    return {
        rawHistory: policyRawHistory,
        history,
        signalBadge,
        signalBadgeReason,
        stats,
    };
}

/**
 * 計算策略統計資訊（只用 history）
 * @param {Array} history - 歷史買賣記錄 [{ date, buy_or_sell, price, rate_of_return, number_of_buy/sell, total_unit_cost, date_of_first_buy }, ...]
 * @returns {Object} 統計資訊
 *   - totalReturn: 累積報酬率 (%) - (總賣出金額 - 總買入成本) / 總買入成本
 *   - unitReturn: 單位報酬率 (%) - 每次賣出的報酬率平均
 *   - cagr: 年化報酬率 (%) - A+ 權益型 CAGR = (期末權益 / 期初成本)^(1/年)-1，
 *           報酬基準含已實現賣出 + 終端未實現持倉市值（不採用 XIRR，詳見 step 3 註解）
 *   - tradingPeriodDays: 交易期間天數（第一個買進到最後賣出的期間）
 *   - annualBuyCount: 年化買進次數（買進次數 ÷ 交易年數，次/年）
 *   - annualSellCount: 年化賣出次數（賣出次數 ÷ 交易年數，次/年）
 *   - distinctBuyYears: 買進橫跨的不同年份數（偵測集中度）
 *   - distinctSellYears: 賣出橫跨的不同年份數（偵測集中度）
 */
function calcPolicyStats(history) {
    if (!history || history.length === 0) {
        return {
            totalReturn: 0,
            unitReturn: 0,
            cagr: 0,
            tradingPeriodDays: 0,
            annualBuyCount: 0,
            annualSellCount: 0,
            distinctBuyYears: 0,
            distinctSellYears: 0,
            recentHalfBuyCount: 0,
            recentHalfSellCount: 0,
            yearlyBuyCounts: {},
            yearlySellCounts: {},
        };
    }

    // 從 history 篩選買進和賣出記錄
    const buyRecords = history.filter(
        item => item.buy_or_sell === '買' || item.buy_or_sell === '小買'
    );

    // 是否存在明確的 '賣' 或 '小賣' 或 '大賣' 紀錄
    const hasExplicitSell = history.some(
        item =>
            item.buy_or_sell === '賣' || item.buy_or_sell === '小賣' || item.buy_or_sell === '大賣'
    );
    // 是否存在以 '現在' 表示且含賣出欄位的紀錄
    const hasNowSell = history.some(
        item =>
            item.buy_or_sell === '現在' &&
            (item.number_of_sell || item.total_unit_cost || item.unit)
    );
    // 只有在沒有任何明確 '賣' 的情況下，才把 '現在' 計入賣出統計
    const includeNow = !hasExplicitSell && hasNowSell;

    const sellRecords = history.filter(item => {
        if (item.buy_or_sell === '賣' || item.buy_or_sell === '小賣' || item.buy_or_sell === '大賣')
            return true;
        if (
            includeNow &&
            item.buy_or_sell === '現在' &&
            (item.number_of_sell || item.total_unit_cost || item.unit)
        ) {
            return true;
        }
        return false;
    });

    // 若無買賣記錄，回傳預設值
    if (buyRecords.length === 0 && sellRecords.length === 0) {
        return {
            totalReturn: 0,
            unitReturn: 0,
            cagr: 0,
            tradingPeriodDays: 0,
            annualBuyCount: 0,
            annualSellCount: 0,
            distinctBuyYears: 0,
            distinctSellYears: 0,
            recentHalfBuyCount: 0,
            recentHalfSellCount: 0,
            yearlyBuyCounts: {},
            yearlySellCounts: {},
        };
    }

    // 1. 計算累積報酬率：只用賣出記錄
    let totalSellAmount = 0; // 賣出總金額
    let totalBuyCost = 0; // 買入總成本（對應賣出的部分）

    sellRecords.forEach(item => {
        totalSellAmount += item.price * item.number_of_sell;
        totalBuyCost += item.total_unit_cost;
    });

    // 累積報酬率 = (賣出總額 - 買入總成本) / 買入總成本
    const totalReturn = totalBuyCost > 0 ? (totalSellAmount - totalBuyCost) / totalBuyCost : 0;

    // includeNow 已在上方計算，此處不需重複定義

    // 2. 計算交易期間（從第一個買進到最後一個賣出）
    let tradingPeriodDays = 0;
    if (buyRecords.length > 0 && sellRecords.length > 0) {
        // history 是倒序（最新在前），所以最後一個買進是最早的
        const firstBuyDate = dayjs(buyRecords[buyRecords.length - 1].date, 'YYYYMMDD');
        // 最後一個賣出是最新的（在陣列前面）
        const lastSellDate = dayjs(sellRecords[0].date, 'YYYYMMDD');
        tradingPeriodDays = lastSellDate.diff(firstBuyDate, 'day');
    }

    // 3. 計算年化報酬率 (CAGR)：採用 A+ 權益型 CAGR
    //    公式：(期末權益 / 期初成本) ^ (1 / 年) - 1
    //    報酬基準除了已實現賣出，另把終端「未實現持倉」的市值一併計入（A+ 口徑），
    //    以反映「已落袋 + 帳上未實現」的整體年化。
    //    為何不用 XIRR：彙總後的 history 在「部分賣出」時會把 date_of_first_buy
    //    重設並鏈結到前一筆賣出，total_unit_cost 是結轉成本而非當下投入的新資金，
    //    使 XIRR 把連續部分賣出當成背靠背來回單、解出反映股價動能的爆表值
    //    （實測曾出現 +983% / +493%）。權益型 CAGR 數值有界且與累積報酬率口徑一致。
    let cagr = 0;
    {
        // 報酬基準（A+）：已實現賣出 + 終端未實現持倉
        let cagrProceeds = totalSellAmount; // 期末權益（賣出金額）
        let cagrCost = totalBuyCost; // 期初成本
        // 估值截止日：預設為最後一筆賣出日；納入終端持倉時延伸到該紀錄日期
        let cagrEndDate = sellRecords.length > 0 ? dayjs(sellRecords[0].date, 'YYYYMMDD') : null;
        if (!includeNow) {
            const nowRecord = history.find(
                item => item.buy_or_sell === '現在' && item.number_of_sell && item.price
            );
            if (nowRecord && nowRecord.total_unit_cost) {
                cagrProceeds += nowRecord.price * nowRecord.number_of_sell; // 未實現市值
                cagrCost += nowRecord.total_unit_cost; // 未實現成本
                const nowDate = dayjs(nowRecord.date, 'YYYYMMDD');
                if (!cagrEndDate || nowDate.isAfter(cagrEndDate)) cagrEndDate = nowDate;
            }
        }
        const firstBuyDate =
            buyRecords.length > 0
                ? dayjs(buyRecords[buyRecords.length - 1].date, 'YYYYMMDD')
                : null;
        const cagrYears =
            firstBuyDate && cagrEndDate ? cagrEndDate.diff(firstBuyDate, 'day') / 365 : 0;
        if (cagrYears > 0 && cagrCost > 0 && cagrProceeds > 0) {
            cagr = Math.pow(cagrProceeds / cagrCost, 1 / cagrYears) - 1;
        }
    }

    // 4. 計算年化買進次數（買進次數 ÷ 交易年數，次/年）
    //    用整體交易期間（首次買進 → 最後賣出）做年化基準，避免被「某段時期密集」誤導
    let annualBuyCount = 0;
    if (buyRecords.length > 0) {
        const years = tradingPeriodDays > 0 ? tradingPeriodDays / 365 : 0;
        annualBuyCount = years > 0 ? buyRecords.length / years : buyRecords.length;
        annualBuyCount = Math.round(annualBuyCount * 100) / 100;
    }

    // 5. 計算年化賣出次數（賣出次數 ÷ 交易年數，次/年）
    let annualSellCount = 0;
    if (sellRecords.length > 0) {
        const years = tradingPeriodDays > 0 ? tradingPeriodDays / 365 : 0;
        annualSellCount = years > 0 ? sellRecords.length / years : sellRecords.length;
        annualSellCount = Math.round(annualSellCount * 100) / 100;
    }

    // 5b. 計算買進/賣出橫跨的「不同年份數」（偵測交易是否集中在少數幾年）
    //     年化次數是整段期間的平均，無法反映「只在 2018、2022 等少數年份交易」；
    //     此指標數出交易橫跨幾個日曆年，配合 tradingPeriodDays 可在評分中算出年度涵蓋率
    const distinctYearCount = records => {
        const years = new Set();
        for (const r of records) {
            years.add(String(r.date).substring(0, 4)); // YYYYMMDD → YYYY
        }
        return years.size;
    };
    const distinctBuyYears = distinctYearCount(buyRecords);
    const distinctSellYears = distinctYearCount(sellRecords);

    // 5b'. 計算逐年買/賣次數（偵測「某些年份完全沒買」的極端集中）
    //      distinctBuyYears 只能看到「橫跨幾年」但看不到「哪幾年 0 次」；
    //      逐年統計可讓 scoreOf 做「每年必達 minBuyCount」的硬性檢查（用於長存 + 高頻）。
    //      key 為 YYYY（西元年份字串），value 為該年買/賣次數。
    const yearlyCount = records => {
        const map = {};
        for (const r of records) {
            const y = String(r.date).substring(0, 4);
            map[y] = (map[y] || 0) + 1;
        }
        return map;
    };
    const yearlyBuyCounts = yearlyCount(buyRecords);
    const yearlySellCounts = yearlyCount(sellRecords);

    // 5c. 計算「回測期間後半段」的買/賣次數（偵測交易是否集中在前段而後段空白）
    //     年度分散度（distinctBuyYears / totalYears）能反映「橫跨幾年」，但無法反映
    //     「橫跨的是前段還是後段」——例如 2012~2020 天天有訊號、2021~2026 完全沒動作，
    //     distinctBuyYears 可能 5/7≈0.71 看起來還不錯，但實際上策略在最近 6 年完全躺平。
    //     用「後半段有無交易」作為 scoreOf 的額外硬性檢查（後段冷清懲罰）。
    let recentHalfBuyCount = 0;
    let recentHalfSellCount = 0;
    if (buyRecords.length > 0 && sellRecords.length > 0 && tradingPeriodDays > 0) {
        const firstBuyDate = dayjs(buyRecords[buyRecords.length - 1].date, 'YYYYMMDD');
        const midDate = firstBuyDate.add(Math.floor(tradingPeriodDays / 2), 'day');
        const midStr = midDate.format('YYYYMMDD');
        recentHalfBuyCount = buyRecords.filter(r => String(r.date) >= midStr).length;
        recentHalfSellCount = sellRecords.filter(r => String(r.date) >= midStr).length;
    }

    // 6. 計算單位報酬率（每次賣出的報酬率平均）
    let unitReturn = 0;
    let bestReturn = null;
    let worstReturn = null;
    if (sellRecords.length > 0) {
        const sellReturns = sellRecords
            .filter(item => item.rate_of_return !== undefined && item.rate_of_return !== null)
            .map(item => item.rate_of_return);
        if (sellReturns.length > 0) {
            const sumReturn = sellReturns.reduce((acc, val) => acc + val, 0);
            unitReturn = sumReturn / sellReturns.length;
            bestReturn = Math.max(...sellReturns) * 100;
            worstReturn = Math.min(...sellReturns) * 100;
        }
    }

    return {
        totalReturn: Math.round(totalReturn * 10000) / 100, // 轉為百分比，保留2位小數
        unitReturn: Math.round(unitReturn * 10000) / 100, // 轉為百分比，保留2位小數
        cagr: Math.round(cagr * 10000) / 100, // 轉為百分比，保留2位小數
        tradingPeriodDays,
        annualBuyCount,
        annualSellCount,
        distinctBuyYears,
        distinctSellYears,
        recentHalfBuyCount,
        recentHalfSellCount,
        yearlyBuyCounts,
        yearlySellCounts,
        bestReturn: bestReturn !== null ? Math.round(bestReturn * 100) / 100 : null,
        worstReturn: worstReturn !== null ? Math.round(worstReturn * 100) / 100 : null,
        includeNow,
    };
}

// Worker 方法映射
const workerMethods = {
    calcSinglePolicy: async function (params) {
        console.log('calcSinglePolicy');

        try {
            const { stockId, newDailyData, policySettings, ...options } = params;

            if (!stockId) {
                throw new Error('stockId 參數必須提供');
            }

            // 從 IndexedDB 讀取現有的股票資料
            let existingData = await getFromDb('stock-data', stockId);
            let allDailyData = [];
            let existingWeeklyData = [];

            console.log(`[${stockId}] 開始處理股票資料`);
            console.log(`[${stockId}] 新增日線資料筆數:`, newDailyData ? newDailyData.length : 0);

            if (existingData && existingData.daily) {
                allDailyData = [...existingData.daily];
                existingWeeklyData = existingData.weekly || [];
                console.log(`[${stockId}] 現有日線資料筆數:`, allDailyData.length);
                console.log(`[${stockId}] 現有週線資料筆數:`, existingWeeklyData.length);
            } else {
                console.log(`[${stockId}] 無現有資料，從零開始計算`);
            }

            // 合併新的日線資料（即時模式需處理同一天取代）
            if (newDailyData && newDailyData.length > 0) {
                const isRealtime = options?.isRealtime === true;

                if (isRealtime && allDailyData.length > 0) {
                    // 即時模式：同一天的資料要取代，不是新增
                    newDailyData.forEach(newRow => {
                        const newDate = newRow[0].substring(0, 8); // 取 YYYYMMDD（忽略時間部分）
                        const existingIndex = allDailyData.findIndex(
                            row => row[0].substring(0, 8) === newDate
                        );

                        if (existingIndex !== -1) {
                            // 同一天：取代現有資料
                            console.log(`[${stockId}] 即時取代: ${newDate}`);
                            allDailyData[existingIndex] = newRow;
                        } else {
                            // 不同天：新增
                            allDailyData.push(newRow);
                        }
                    });
                    console.log(`[${stockId}] 即時模式合併後日線資料筆數:`, allDailyData.length);
                } else {
                    // 一般模式：合併，但同一天（含已存在的）以新資料取代，不能重複附加
                    // （重複日期會讓最後兩筆同日 → 漲跌幅 0%）
                    const byDate = new Map(allDailyData.map(row => [String(row[0]).substring(0, 8), row]));
                    newDailyData.forEach(row => byDate.set(String(row[0]).substring(0, 8), row));
                    allDailyData = [...byDate.values()].sort((a, b) =>
                        String(a[0]).substring(0, 8).localeCompare(String(b[0]).substring(0, 8))
                    );
                    console.log(`[${stockId}] 合併後總日線資料筆數:`, allDailyData.length);
                }
            }

            // 優化週線計算：只計算新增或需要更新的週線
            let weeklyData = [];
            if (newDailyData && newDailyData.length > 0 && existingWeeklyData.length > 0) {
                console.log(`[${stockId}] 執行增量週線計算`);

                // 找出需要重新計算的週線起始點
                const lastExistingDate = existingWeeklyData[existingWeeklyData.length - 1][0];
                const lastExistingWeek = dayjs(lastExistingDate, 'YYYYMMDD').startOf('isoWeek');
                console.log(
                    `[${stockId}] 最後現有週線日期:`,
                    lastExistingDate,
                    '週開始:',
                    lastExistingWeek.format('YYYY-MM-DD')
                );

                // 找出新資料中第一筆可能影響週線的日期
                console.log('newDailyData', newDailyData);
                // newDailyData = [
                //     [
                //         "20250827",
                //         1190,
                //         1190,
                //         1180,
                //         1190,
                //         21880
                //     ],
                //     [
                //         "20250828",
                //         1185,
                //         1185,
                //         1160,
                //         1160,
                //         19818
                //     ],
                // ]
                const firstNewDate = newDailyData[0][0];
                console.log('firstNewDate', firstNewDate);

                const firstNewWeek = dayjs(firstNewDate, 'YYYYMMDD').startOf('isoWeek');
                console.log(
                    `[${stockId}] 第一筆新資料日期:`,
                    firstNewDate,
                    '週開始:',
                    firstNewWeek.format('YYYY-MM-DD')
                );

                if (firstNewWeek.isSameOrBefore(lastExistingWeek)) {
                    console.log(`[${stockId}] 新資料會影響最後一週，重新計算受影響週線`);

                    // 新資料會影響最後一週，需要重新計算最後幾週
                    const weekDataToRecalc = allDailyData.filter(item => {
                        const itemWeek = dayjs(item[0], 'YYYYMMDD').startOf('isoWeek');
                        return itemWeek.isSameOrAfter(lastExistingWeek);
                    });

                    console.log(
                        `[${stockId}] 需要重新計算的日線資料筆數:`,
                        weekDataToRecalc.length
                    );
                    console.log(
                        `[${stockId}] 重新計算範圍: ${weekDataToRecalc[0][0]} ~ ${weekDataToRecalc[weekDataToRecalc.length - 1][0]}`
                    );

                    const newWeeklyData = calcWeeklyFromDaily(weekDataToRecalc);
                    console.log(`[${stockId}] 重新計算得到週線筆數:`, newWeeklyData.length);

                    // 移除舊的最後一週，加入新計算的週線
                    weeklyData = [...existingWeeklyData.slice(0, -1), ...newWeeklyData];
                    console.log(
                        `[${stockId}] 保留現有週線:`,
                        existingWeeklyData.length - 1,
                        '筆，新增:',
                        newWeeklyData.length,
                        '筆'
                    );
                } else {
                    // 新資料的第一週在現有週線之後，檢查是否有週線缺口
                    const weekGap = firstNewWeek.diff(lastExistingWeek, 'week');
                    if (weekGap > 1) {
                        // 有缺口：使用 allDailyData 從下一週起重新計算，補足中間缺失的週線
                        console.log(
                            `[${stockId}] 偵測到週線缺口（${weekGap} 週），使用全部日線補算`
                        );
                        const gapStartWeek = lastExistingWeek.add(1, 'week');
                        const weekDataToFill = allDailyData.filter(item => {
                            const itemWeek = dayjs(item[0], 'YYYYMMDD').startOf('isoWeek');
                            return itemWeek.isSameOrAfter(gapStartWeek);
                        });
                        const newWeeklyData = calcWeeklyFromDaily(weekDataToFill);
                        console.log(`[${stockId}] 補缺口完成，新增週線筆數:`, newWeeklyData.length);
                        weeklyData = [...existingWeeklyData, ...newWeeklyData];
                    } else {
                        console.log(`[${stockId}] 新資料不影響現有週線，只計算新週線`);
                        // 新資料不影響現有週線，只需計算新週線
                        const newWeeklyData = calcWeeklyFromDaily(newDailyData);
                        console.log(`[${stockId}] 新週線資料筆數:`, newWeeklyData.length);
                        weeklyData = [...existingWeeklyData, ...newWeeklyData];
                        console.log(
                            `[${stockId}] 現有週線:`,
                            existingWeeklyData.length,
                            '筆，新增:',
                            newWeeklyData.length,
                            '筆'
                        );
                    }
                }
            } else if (
                newDailyData.length === 0 &&
                existingWeeklyData &&
                existingWeeklyData.length > 0
            ) {
                // 只重算策略，不重算週線
                weeklyData = existingWeeklyData;
                // 這裡可以直接進入策略計算流程
            } else {
                console.log(`[${stockId}] 執行完整週線計算 (無現有資料或無新資料)`);

                // 沒有現有週線資料或沒有新資料，重新計算全部
                console.log('allDailyData', allDailyData);

                weeklyData = calcWeeklyFromDaily(allDailyData);
                console.log(`[${stockId}] 完整計算得到週線筆數:`, weeklyData.length);
            }

            console.log(`[${stockId}] 最終週線資料筆數:`, weeklyData.length);

            if (weeklyData.length === 0) {
                // 增加診斷資訊：實際拿到的 dailyData 情況
                const dailyLen = allDailyData?.length || 0;
                const firstRow = allDailyData?.[0];
                const lastRow = allDailyData?.[dailyLen - 1];
                throw new Error(
                    `無法產生週線資料 [${stockId}]: allDailyData.length=${dailyLen}, ` +
                        `newDailyData.length=${newDailyData?.length || 0}, ` +
                        `existingWeekly.length=${existingWeeklyData?.length || 0}, ` +
                        `first=${JSON.stringify(firstRow)}, last=${JSON.stringify(lastRow)}`
                );
            }

            // 優化技術指標計算：只重新計算受影響的部分
            let weeklyKdj, weeklyRsi;

            console.log(`[${stockId}] 開始計算技術指標`);

            if (
                existingData &&
                existingData.weeklyKdj &&
                existingData.weeklyRsi &&
                existingWeeklyData.length > 0 &&
                weeklyData.length >= existingWeeklyData.length
            ) {
                console.log(`[${stockId}] 嘗試增量計算技術指標`);
                console.log(`[${stockId}] 現有KDJ資料筆數:`, existingData.weeklyKdj.length);
                console.log(`[${stockId}] 現有RSI資料筆數:`, existingData.weeklyRsi.length);

                // 增量計算 KDJ（內部自動判斷是否需要全量）
                const kdjResult = calcWeeklyKdjIncremental(
                    weeklyData,
                    existingData.weeklyKdj,
                    existingData.kdjState || null
                );
                weeklyKdj = {
                    data: kdjResult.data,
                    predictGoldPrice: null,
                    predictDeadPrice: null,
                };
                // 把新 state 暫存，後面一起寫入 IndexedDB
                existingData._newKdjState = kdjResult.kdjState;

                // 增量計算 RSI（內部自動判斷是否需要全量）
                const rsiResult = calcWeeklyRsiIncremental(
                    weeklyData,
                    existingData.weeklyRsi,
                    existingData.rsiState || null
                );
                weeklyRsi = rsiResult.data;
                existingData._newRsiState = rsiResult.rsiState;

                console.log(
                    `[${stockId}] 增量KDJ完成，輸出筆數:`,
                    kdjResult.data.length,
                    '(原有:',
                    existingData.weeklyKdj.length,
                    ')'
                );
                console.log(
                    `[${stockId}] 增量RSI完成，輸出筆數:`,
                    rsiResult.data.length,
                    '(原有:',
                    existingData.weeklyRsi.length,
                    ')'
                );
            } else {
                console.log(`[${stockId}] 無現有技術指標資料，重新計算全部`);
                // 沒有現有指標資料，重新計算全部
                weeklyKdj = calcWeeklyKdj(weeklyData);
                weeklyRsi = calcWeeklyRsi(weeklyData);
                // 同步建立 state 供下次增量使用
                if (!existingData) existingData = {};
                existingData._newKdjState = _buildKdjState(weeklyData, weeklyKdj.data);
                existingData._newRsiState = _buildRsiState(weeklyData, weeklyRsi);
            }

            console.log(
                `[${stockId}] KDJ計算完成，資料筆數:`,
                weeklyKdj.data ? weeklyKdj.data.length : 0
            );
            console.log(`[${stockId}] RSI計算完成，資料筆數:`, weeklyRsi ? weeklyRsi.length : 0);

            console.log(
                `[${stockId}] KDJ計算完成，資料筆數:`,
                weeklyKdj.data ? weeklyKdj.data.length : 0,
                weeklyKdj.data
            );
            console.log(`[${stockId}] RSI計算完成，資料筆數:`, weeklyRsi ? weeklyRsi.length : 0);

            // 計算週線布林通道與 MA60
            const weeklyBollingerResult = calcWeeklyBollingerAndMA(weeklyData);
            const weeklyBollinger = weeklyBollingerResult.bollinger;
            const weeklyMA60 = weeklyBollingerResult.ma60;

            console.log(
                `[${stockId}] 布林通道計算完成，資料筆數:`,
                weeklyBollinger.length,
                'MA60筆數:',
                weeklyMA60.length
            );

            // 即時更新時，跳過 IndexedDB 寫入（避免記憶體爆炸）
            if (!options?.skipSave) {
                // 更新資料到 IndexedDB
                let dataToSave = {
                    id: stockId,
                    daily: allDailyData,
                    weekly: weeklyData,
                    weeklyKdj: weeklyKdj.data,
                    weeklyRsi,
                    weeklyBollinger,
                    weeklyMA60,
                    // 儲存增量計算所需的遞推狀態
                    kdjState: existingData?._newKdjState || null,
                    rsiState: existingData?._newRsiState || null,
                    lastUpdated: dayjs().format('YYYY-MM-DD HH:mm:ss'),
                    fetchedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
                };

                console.log(`[${stockId}] 準備儲存資料到 IndexedDB`);
                console.log(
                    `[${stockId}] 儲存資料摘要: 日線${dataToSave.daily.length}筆, 週線${dataToSave.weekly.length}筆, KDJ${dataToSave.weeklyKdj.length}筆, RSI${dataToSave.weeklyRsi.length}筆`
                );

                // 如果原本有其他資料，保留它們（但以新計算的資料為主）
                if (existingData) {
                    console.log(`[${stockId}] 合併現有資料`);
                    dataToSave = { ...existingData, ...dataToSave };
                }

                await putToDb('stock-data', dataToSave);
                console.log(`[${stockId}] 資料已成功儲存到 IndexedDB`);
            } else {
                console.log(`[${stockId}] ⚡ 即時模式：跳過 IndexedDB 寫入，避免記憶體爆炸`);
            }

            // 計算最新價格變化
            // const { lastPriceChange, lastPriceChangePercent } = calcLastPriceChange(allDailyData);

            // 計算買賣訊號（若有策略設定）
            let policyRawHistory = null;
            let policyHistory = [];
            let signalBadge = null;
            let signalBadgeReason = [];
            let policyStats = null; // 儲存由 calcPolicyFinalSignals 計算出的 stats

            if (policySettings) {
                console.log(`[${stockId}] 開始計算買賣訊號，策略設定:`, policySettings);

                // 先計算基礎訊號
                const policyIndicatorSignals = calcPolicyIndicatorSignals({
                    weeklyKdj: weeklyKdj.data,
                    weeklyRsi,
                    weekly: weeklyData,
                    policySettings,
                });
                console.log(
                    `[${stockId}] 基礎買賣訊號計算完成，訊號筆數:`,
                    policyIndicatorSignals.length
                );

                // 計算最終買賣結果（包含 cost_down, earn 等進階邏輯）
                const policyFinalSignals = calcPolicyFinalSignals({
                    policyIndicatorSignals,
                    policySettings,
                    daily: allDailyData,
                    weekly: weeklyData,
                    weeklyKdj: weeklyKdj.data,
                    weeklyRsi,
                    star: options?.star || 0,
                });

                policyRawHistory = policyFinalSignals.rawHistory;
                policyHistory = policyFinalSignals.history;
                policyStats = policyFinalSignals.stats;
                signalBadge = policyFinalSignals.signalBadge;
                signalBadgeReason = policyFinalSignals.signalBadgeReason;

                console.log(
                    `[${stockId}] 最終訊號計算完成，rawHistory筆數:`,
                    policyRawHistory.length
                );
                console.log(`[${stockId}] history筆數:`, policyHistory.length);
                console.log(`[${stockId}] signalBadge:`, signalBadge);
                console.log(`[${stockId}] stats:`, policyFinalSignals.stats);
            }

            // 保留一年的每日資料（約 252 個交易日）
            const oneYearDailyData = allDailyData.slice(-252);

            // 判斷是否為基金格式
            const isFundFormat = oneYearDailyData.length > 0 && oneYearDailyData[0].length === 2;

            // 格式化 daily 資料
            const formattedDailyData = oneYearDailyData.map(item => {
                if (isFundFormat) {
                    // 基金格式：只保留 [date, close]
                    return [item[0], item[1]];
                } else {
                    // 股票格式：保留 [date, open, high, low, close, volume]
                    return [item[0], item[1], item[2], item[3], item[4], item[5] || 0];
                }
            });

            // 計算近3年最高週線 RSI 值
            let maxWeeklyRsi = null;
            if (weeklyRsi && weeklyRsi.length > 0) {
                const threeYearsAgo = dayjs().subtract(3, 'year');
                const recentRsiData = weeklyRsi.filter(item => {
                    const itemDate = dayjs(item[0], 'YYYYMMDD');
                    return itemDate.isAfter(threeYearsAgo);
                });
                if (recentRsiData.length > 0) {
                    maxWeeklyRsi = Math.max(...recentRsiData.map(item => item[1]));
                    maxWeeklyRsi = Math.round(maxWeeklyRsi * 100) / 100; // 保留兩位小數
                }
            }

            const result = {
                success: true,
                stockId,
                daily: formattedDailyData, // 新增：一年內的每日資料
                weekly: weeklyData.slice(-312), // 改為 6 年約 312 週
                weeklyKdj: weeklyKdj.data.slice(-312),
                weeklyRsi: weeklyRsi.slice(-312),
                weeklyBollinger, // 已是最後 312 週（6 年）
                weeklyMA60, // 已是最後 312 週（6 年）
                maxWeeklyRsi, // 近3年最高週線 RSI 值
                // 改用 policy 結構：以 policySettings 為存在判斷，並提供安全預設值
                policy: policySettings
                    ? {
                          rawHistory: Array.isArray(policyRawHistory)
                              ? policyRawHistory.slice(-100)
                              : [], // 保留更多歷史訊號用於顯示
                          history: Array.isArray(policyHistory) ? policyHistory : [],
                          stats: policyStats || {}, // 使用已由 calcPolicyFinalSignals 計算的統計資訊，若無則空物件
                      }
                    : null,
                signalBadge,
                signalBadgeReason,
                // lastPriceChange,
                // lastPriceChangePercent,
                processedAt: new Date().toISOString(),
            };

            console.log('result', result);

            console.log(
                `[${stockId}] 回傳結果: 週線${result.weekly.length}筆, KDJ${result.weeklyKdj.length}筆, RSI${result.weeklyRsi.length}筆, policy.result${result.policy?.result?.length || 0}筆`
            );

            return result;
        } catch (error) {
            return {
                success: false,
                error: error.message,
                processedAt: new Date().toISOString(),
            };
        }
    },

    /**
     * 最佳策略搜尋：對一組策略組合進行回測，回傳每個組合的統計結果。
     *
     * 重點優化：週線指標（weekly / weeklyKdj / weeklyRsi）只與股價有關、與策略參數無關，
     * 因此只從 IndexedDB 讀取一次，後續所有組合共用，僅重新計算買賣訊號與統計，
     * 大幅降低運算量。組合會由主執行緒切成多個 chunk 分散到多個 Worker 平行運算。
     *
     * @param {Object} params
     * @param {string} params.stockId - 股票代碼
     * @param {Array<{index:number, buy:Array, sell:Array}>} params.combos - 策略組合清單
     * @param {Object} params.baseSettings - 共用設定（operationType / sell1_ratio / sell2_ratio）
     * @param {number} [params.star] - 星級評分
     * @returns {Promise<{success:boolean, results:Array, error?:string}>}
     */
    optimizePolicy: async function (params) {
        const { stockId, combos, baseSettings = {}, star = 0 } = params;

        if (!stockId) {
            return { success: false, error: 'stockId 參數必須提供', results: [] };
        }
        if (!Array.isArray(combos) || combos.length === 0) {
            return { success: true, results: [] };
        }

        // 只讀取一次股票資料，所有組合共用週線指標
        const existingData = await getFromDb('stock-data', stockId);
        if (!existingData || !existingData.weekly || existingData.weekly.length === 0) {
            return { success: false, error: '無股票週線資料，請先計算策略', results: [] };
        }

        // 最佳化回測期間固定為近 6 年（312 週）
        // IDB 內的 weekly/weeklyKdj/weeklyRsi 為完整歷史資料（可能 10+ 年），
        // 若不切片，早期低價位的訊號（如 NVDA 拆股後 0.3 美元時期）會主導評分，
        // 導致最佳化偏袒「早期進場、後期躺平」的策略，且與 UI「近 6 年」說明不符。
        const BACKTEST_WEEKS = 312;
        const weekly = (existingData.weekly || []).slice(-BACKTEST_WEEKS);
        const weeklyKdj = (existingData.weeklyKdj || []).slice(-BACKTEST_WEEKS);
        const weeklyRsi = (existingData.weeklyRsi || []).slice(-BACKTEST_WEEKS);
        // daily 用於 rsi_over_sold 等日內策略回查、以及 previous_buy_down / previous_sell_up
        // 的日期比對；日線切齊週線起點即可（保守多留 30 天緩衝，因日→週對齊會有幾天前後）
        const weeklyStartDate = weekly.length > 0 ? weekly[0][0] : null;
        const daily = weeklyStartDate
            ? (existingData.daily || []).filter(d => d[0] >= weeklyStartDate)
            : existingData.daily || [];

        const results = [];

        for (let i = 0; i < combos.length; i++) {
            const combo = combos[i];
            const policySettings = {
                operationType: baseSettings.operationType ?? '',
                sell1_ratio: baseSettings.sell1_ratio ?? 1,
                sell2_ratio: baseSettings.sell2_ratio ?? 1,
                buy: combo.buy,
                sell: combo.sell,
            };

            try {
                const indicatorSignals = calcPolicyIndicatorSignals({
                    weeklyKdj,
                    weeklyRsi,
                    weekly,
                    policySettings,
                });

                // 統計每個訊號方法在整段回測期間被觸發的次數（原始訊號、未經 FIFO/過濾）
                // 用於 scoreOf 判斷「該方法在回測期間 0 次觸發 → 等同關閉」，做零觸發懲罰
                const methodTriggerCounts = {};
                for (const s of indicatorSignals) {
                    if (!s || !Array.isArray(s.reason)) continue;
                    for (const m of s.reason) {
                        methodTriggerCounts[m] = (methodTriggerCounts[m] || 0) + 1;
                    }
                }

                const finalSignals = calcPolicyFinalSignals({
                    policyIndicatorSignals: indicatorSignals,
                    policySettings,
                    daily,
                    weekly,
                    weeklyKdj,
                    weeklyRsi,
                    star,
                });

                const history = finalSignals.history || [];
                const stats = finalSignals.stats || calcPolicyStats(history);

                const sellCount = history.filter(
                    h =>
                        h.buy_or_sell === '賣' ||
                        h.buy_or_sell === '小賣' ||
                        h.buy_or_sell === '大賣'
                ).length;
                const buyCount = history.filter(
                    h => h.buy_or_sell === '買' || h.buy_or_sell === '小買'
                ).length;

                results.push({
                    index: combo.index,
                    stats,
                    sellCount,
                    buyCount,
                    methodTriggerCounts,
                });
            } catch (e) {
                results.push({
                    index: combo.index,
                    stats: null,
                    sellCount: 0,
                    buyCount: 0,
                    error: e.message,
                });
            }
        }

        return { success: true, results };
    },

    /**
     * 回推某一週收盤當下的買賣訊號徽章（訊號回顧的「上週」用）。
     * 週線 KD / RSI 都是往後遞推、不會看到未來，所以只要把 stock-data 的日線與週線指標切到 weekEnd 為止，
     * 再用同一套 calcPolicyIndicatorSignals + calcPolicyFinalSignals 算一次，就等於那一週最後一天看到的徽章。
     * 不寫入 IndexedDB。
     * @param {Object} params
     * @param {string} params.stockId
     * @param {Object} params.policySettings 策略設定 { buy, sell, sell1_ratio, sell2_ratio, operationType }
     * @param {string} params.weekStart 那一週第一天 YYYYMMDD（週一）；切完後最後一根日線早於它 = 那一週沒有交易資料
     * @param {string} params.weekEnd 那一週最後一天 YYYYMMDD（週日）；之後的資料全部排除
     * @returns {Promise<{success:true, stockId:string, hasData:boolean, pending?:true, asOf:string|null, signalBadge:string|null, signalBadgeReason:string[]}>}
     *   pending：這檔的 stock-data（日線 / 週線 / KD / RSI）還沒算好（剛新增、剛重建、更新中），不是錯誤；呼叫端要等它更新完再問一次
     */
    calcSignalAsOf: async function (params) {
        const { stockId, policySettings, weekStart, weekEnd } = params;
        if (!stockId) throw new Error('calcSignalAsOf: stockId 必須提供');
        if (!policySettings) throw new Error(`calcSignalAsOf: ${stockId} 沒有策略設定，無法回推訊號`);
        if (!/^\d{8}$/.test(String(weekStart)) || !/^\d{8}$/.test(String(weekEnd))) {
            throw new Error(`calcSignalAsOf: weekStart / weekEnd 必須是 YYYYMMDD（收到 ${weekStart}, ${weekEnd}）`);
        }

        const rec = await getFromDb('stock-data', stockId);
        // RSI 要滿 6 週才有值，剛上市的股票可以是空陣列（calcSinglePolicy 也是這樣），所以只要求它是陣列
        if (!rec?.daily?.length || !rec.weekly?.length || !rec.weeklyKdj?.length || !Array.isArray(rec.weeklyRsi)) {
            return { success: true, stockId, hasData: false, pending: true, asOf: null, signalBadge: null, signalBadgeReason: [] };
        }

        const upTo = rows => rows.filter(r => String(r[0]).slice(0, 8) <= weekEnd);
        const daily = upTo(rec.daily);
        const weekly = upTo(rec.weekly);
        const weeklyKdj = upTo(rec.weeklyKdj);
        const weeklyRsi = upTo(rec.weeklyRsi);

        // 那一週沒有任何交易日（停牌、還沒上市、資料斷了）：沒有「那一週的訊號」可講，不拿更早的資料充數
        const asOf = daily.length ? String(daily[daily.length - 1][0]).slice(0, 8) : null;
        if (!asOf || asOf < weekStart) {
            return { success: true, stockId, hasData: false, asOf, signalBadge: null, signalBadgeReason: [] };
        }

        // 沒有 await：設定與還原 _nowOverride 之間不會被別的任務插進來
        _nowOverride = dayjs(asOf, 'YYYYMMDD');
        try {
            const policyIndicatorSignals = calcPolicyIndicatorSignals({ weeklyKdj, weeklyRsi, weekly, policySettings });
            const final = calcPolicyFinalSignals({
                policyIndicatorSignals,
                policySettings,
                daily,
                weekly,
                weeklyKdj,
                weeklyRsi,
                star: params.star || 0,
            });
            return {
                success: true,
                stockId,
                hasData: true,
                asOf,
                signalBadge: final.signalBadge || null,
                signalBadgeReason: final.signalBadgeReason || [],
            };
        } finally {
            _nowOverride = null;
        }
    },

    ping: async function () {
        return 'Native Worker Pong! ' + new Date().toISOString();
    },
};

// 原生 Worker 訊息處理
self.onmessage = async function (event) {
    const { messageId, method, params } = event.data;

    try {
        if (workerMethods[method]) {
            const result = await workerMethods[method](params);
            // result = {
            //     success: true, // 是否成功
            //     stockId: '股票代碼',
            //     weekly: [      // 週線資料，最多26筆
            //         [date, open, high, low, close, tradingVolume],
            //         // ...
            //     ],
            //     weeklyKdj: [   // 週線KD資料，最多26筆
            //         [date, K, D, J],
            //         // ...
            //     ],
            //     weeklyRsi: [   // 週線RSI資料，最多26筆
            //         [date, rsi],
            //         // ...
            //     ],
            //     policyIndicatorSignals: [ // 買賣訊號，最多26筆
            //         { date, is_buy, is_sell, k, rsi, price, reason: ['kd_gold', ...] },
            //         // ...
            //     ],
            //     lastPriceChange: 12.5,        // 最新價格變化（金額）
            //     lastPriceChangePercent: 2.34, // 最新價格變化（百分比）
            //     processedAt: '2025-08-27T12:34:56.789Z', // 處理完成時間
            // }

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
