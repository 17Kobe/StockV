/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/**
 * 週線 KD / RSI 「本週所需收盤價」即時推算
 *
 * 三個推算函式：
 *   1. calcWeeklyKdCrossPrice(weeklyData)
 *      — 週 KD 黃金 / 死亡交叉臨界收盤價（K = D）
 *   2. calcWeeklyKValueTargetPrice(weeklyData, targetK)
 *      — 週 KD 的 K 值達到指定門檻的臨界收盤價（K = targetK）
 *      — 用於「準小買」提示：收盤 ≤ 此價 → K ≤ targetK
 *   3. calcWeeklyRsiTargetPrice(weeklyData, targetRsi)
 *      — 週 RSI 達到指定門檻的臨界收盤價（RSI = targetRsi）
 *      — 用於「準小賣」提示：收盤 ≥ 此價 → RSI ≥ targetRsi
 *
 * 週 KD 公式（9 週 RSV，遞推）：
 *   K = (2/3)·Kₚ + (1/3)·RSV
 *   D = (2/3)·Dₚ + (1/3)·K
 *   RSV = ((close − low₉) / (high₉ − low₉))·100
 * 其中 Kₚ、Dₚ 為「上一週（已確認）」的 K、D 值。
 *
 * 週 RSI 公式（Wilder 平滑，period = 5）：
 *   gain = max(close − prevClose, 0)
 *   loss = max(prevClose − close, 0)
 *   avgGain = (avgGainₚ·4 + gain) / 5
 *   avgLoss = (avgLossₚ·4 + loss) / 5
 *   RSI = 100 − 100 / (1 + avgGain/avgLoss)
 *
 * 三個函式共用 weeklyData 遞推邏輯，僅在最後一步「解本週臨界值」不同。
 */

// ============================================================================
// 內部工具：遞推週 KD，回傳「上一週」的 K、D 與「本週」近 9 週高低
// ============================================================================

function _recurWeeklyKd(weeklyData) {
    const lastIndex = weeklyData.length - 1;
    let preK = 0;
    let preD = 0;
    let prevWeekK = 0;
    let prevWeekD = 0;

    for (let k = 0; k <= lastIndex; k += 1) {
        const startIndex = k - 8 < 0 ? 0 : k - 8;
        const range = weeklyData.slice(startIndex, k + 1);
        const high = Math.max(...range.map(v => v[2]));
        const low = Math.min(...range.map(v => v[3]));
        const close = weeklyData[k][4];
        const rsv = high - low !== 0 ? ((close - low) / (high - low)) * 100 : 100;

        if (k === lastIndex) {
            prevWeekK = preK;
            prevWeekD = preD;
        }

        const todayK = (2 / 3) * preK + (1 / 3) * rsv;
        const todayD = (2 / 3) * preD + (1 / 3) * todayK;
        preK = todayK;
        preD = todayD;
    }

    const windowStart = lastIndex - 8 < 0 ? 0 : lastIndex - 8;
    const window = weeklyData.slice(windowStart, lastIndex + 1);
    const high9 = Math.max(...window.map(v => v[2]));
    const low9 = Math.min(...window.map(v => v[3]));

    return { prevWeekK, prevWeekD, high9, low9 };
}

// ============================================================================
// 1. 週 KD 黃金 / 死亡交叉臨界收盤價
// ============================================================================

/**
 * 週 KD 黃金交叉 / 死亡交叉「該週所需收盤價」即時推算
 *
 * 令本週 K = D，可解得交叉臨界 RSV：
 *   RSV* = 3·Dₚ − 2·Kₚ
 * 再由 RSV 反推本週收盤價（近 9 週高低換算）：
 *   price = low₉ + (RSV* / 100)·(high₉ − low₉)
 *
 * 由於 K 對 RSV 的斜率（1/3）大於 D 對 RSV 的斜率（1/9），
 * 收盤價「高於」此臨界價 → K 上穿 D（黃金交叉）；
 * 收盤價「低於」此臨界價 → K 下穿 D（死亡交叉）。
 * 因此黃金 / 死亡交叉共用同一個臨界收盤價。
 *
 * @param {Array<Array<number>>} weeklyData 週線 OHLC [[date, open, high, low, close, volume], ...]
 * @returns {{ crossPrice: number|null, crossRsv: number|null }}
 */
export function calcWeeklyKdCrossPrice(weeklyData) {
    if (!Array.isArray(weeklyData) || weeklyData.length < 2) {
        return { crossPrice: null, crossRsv: null };
    }

    const { prevWeekK, prevWeekD, high9, low9 } = _recurWeeklyKd(weeklyData);
    const priceRange = high9 - low9;
    if (priceRange === 0) {
        return { crossPrice: null, crossRsv: null };
    }

    const crossRsv = 3 * prevWeekD - 2 * prevWeekK;
    if (crossRsv < 0 || crossRsv > 100) {
        return { crossPrice: null, crossRsv };
    }

    const crossPrice = Number((low9 + (crossRsv / 100) * priceRange).toFixed(2));
    return { crossPrice, crossRsv };
}

// ============================================================================
// 2. 週 KD 的 K 值達到指定門檻的臨界收盤價
// ============================================================================

/**
 * 週 KD 的 K 值等於 targetK 的「該週所需收盤價」即時推算
 *
 * 令本週 K = targetK：
 *   targetK = (2/3)·Kₚ + (1/3)·RSV*
 *   → RSV* = 3·targetK − 2·Kₚ
 * 再由 RSV 反推本週收盤價：
 *   price = low₉ + (RSV* / 100)·(high₉ − low₉)
 *
 * 由於 K 對 close 是正斜率：
 *   收盤價「≤ 此臨界價」→ 本週 K「≤ targetK」
 *
 * @param {Array<Array<number>>} weeklyData 週線 OHLC
 * @param {number} targetK 目標 K 值（例如策略設定的 kd_k_value.limit）
 * @returns {{ targetPrice: number|null, targetRsv: number|null }}
 *   targetPrice：本週收盤達此價，K 值就會等於 targetK；null 代表本週無法達成
 */
export function calcWeeklyKValueTargetPrice(weeklyData, targetK) {
    if (!Array.isArray(weeklyData) || weeklyData.length < 2) {
        return { targetPrice: null, targetRsv: null };
    }
    if (typeof targetK !== 'number' || Number.isNaN(targetK)) {
        return { targetPrice: null, targetRsv: null };
    }

    const { prevWeekK, high9, low9 } = _recurWeeklyKd(weeklyData);
    const priceRange = high9 - low9;
    if (priceRange === 0) {
        return { targetPrice: null, targetRsv: null };
    }

    const targetRsv = 3 * targetK - 2 * prevWeekK;
    if (targetRsv < 0 || targetRsv > 100) {
        return { targetPrice: null, targetRsv };
    }

    const targetPrice = Number((low9 + (targetRsv / 100) * priceRange).toFixed(2));
    return { targetPrice, targetRsv };
}

// ============================================================================
// 3. 週 RSI 達到指定門檻的臨界收盤價
// ============================================================================

/**
 * 週 RSI 等於 targetRsi 的「該週所需收盤價」即時推算
 *
 * 沿用 worker 中的週 RSI 演算法（Wilder 平滑，period = 5，前 5 週用平均逐步收斂）：
 *   若 i < period：avgGain = (avgGainₚ·(i+1) + gain) / (i+2)
 *                 avgLoss = (avgLossₚ·(i+1) + loss) / (i+2)
 *   若 i ≥ period：avgGain = (avgGainₚ·(p−1) + gain) / p
 *                 avgLoss = (avgLossₚ·(p−1) + loss) / p
 *
 * 反推本週收盤價（假設本週為上漲，因準小賣是 RSI 上升逼近閾值）：
 *   diff = close − prevClose，gain = diff, loss = 0（diff ≥ 0）
 *   avgGain_new = α·avgGainₚ + β·diff
 *   avgLoss_new = α·avgLossₚ
 *   欲令 RSI = targetRsi ⇒ avgGain_new / avgLoss_new = targetRsi / (100 − targetRsi)
 *
 * 其中 (α, β) 依本週遞推階段而定（見 worker calcWeeklyRsi 迴圈第 i 週的公式）。
 * 因為此函式是「即時推算本週收盤」，本週 i = weeklyData.length − 1；
 * 遞推公式在 i ≥ 5 之後都用 (α, β) = (4/5, 1/5)。
 *
 * 特殊情況：
 *   − avgLossₚ = 0（近 5 週皆漲）：RS = ∞，RSI 恆為 100，只要不跌都達標；
 *     此時本週稍跌就會讓 RSI 降下來，但這已超過賣訊觸發區，回傳 null。
 *   − 解出的 diff < 0：代表就算本週不漲、甚至下跌，RSI 也會 ≥ targetRsi，
 *     此時 targetPrice 會小於 prevClose；為避免「跌了才會達到」造成語意混淆，
 *     實務上這代表 RSI 已超過門檻，也回傳 null（此情境通常已觸發真賣訊）。
 *
 * @param {Array<Array<number>>} weeklyData 週線 OHLC
 * @param {number} targetRsi 目標 RSI 值（例如策略設定的 rsi_value.limit）
 * @returns {{ targetPrice: number|null, targetAvgGain: number|null, targetAvgLoss: number|null }}
 */
export function calcWeeklyRsiTargetPrice(weeklyData, targetRsi) {
    if (!Array.isArray(weeklyData) || weeklyData.length < 2) {
        return { targetPrice: null, targetAvgGain: null, targetAvgLoss: null };
    }
    if (typeof targetRsi !== 'number' || Number.isNaN(targetRsi)) {
        return { targetPrice: null, targetAvgGain: null, targetAvgLoss: null };
    }
    if (targetRsi <= 0 || targetRsi >= 100) {
        return { targetPrice: null, targetAvgGain: null, targetAvgLoss: null };
    }

    const period = 5;
    const lastIndex = weeklyData.length - 1;

    // 遞推至「上一週」為止的 avgGain / avgLoss（本週遞推前值）
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 0; i < lastIndex; i += 1) {
        const close = weeklyData[i][4];
        let gain = 0;
        let loss = 0;
        if (i > 0) {
            const diff = close - weeklyData[i - 1][4];
            gain = Math.max(diff, 0);
            loss = Math.max(-diff, 0);
        }
        if (i >= period) {
            avgGain = (avgGain * (period - 1) + gain) / period;
            avgLoss = (avgLoss * (period - 1) + loss) / period;
        } else {
            avgGain = (avgGain * (i + 1) + gain) / (i + 2);
            avgLoss = (avgLoss * (i + 1) + loss) / (i + 2);
        }
    }

    // 本週遞推的權重 (α, β)：avgX_new = α·avgXₚ + β·x
    let alpha;
    let beta;
    if (lastIndex >= period) {
        alpha = (period - 1) / period; // 4/5
        beta = 1 / period; // 1/5
    } else {
        // i = lastIndex < period 時使用 (i+1)/(i+2)、1/(i+2)
        alpha = (lastIndex + 1) / (lastIndex + 2);
        beta = 1 / (lastIndex + 2);
    }

    const prevClose = weeklyData[lastIndex - 1][4];

    // avgLossₚ = 0：RS = ∞，只要本週不跌 RSI 就是 100；此情境已超過賣訊門檻
    if (avgLoss === 0) {
        return { targetPrice: null, targetAvgGain: avgGain, targetAvgLoss: avgLoss };
    }

    // 假設本週上漲（diff ≥ 0，因準小賣是 RSI 逼近門檻）：
    //   avgGain_new = α·avgGainₚ + β·diff
    //   avgLoss_new = α·avgLossₚ
    //   欲 avgGain_new / avgLoss_new = targetRsi / (100 − targetRsi) = RS*
    //   α·avgGainₚ + β·diff = RS*·α·avgLossₚ
    //   diff = (RS*·α·avgLossₚ − α·avgGainₚ) / β
    const rsTarget = targetRsi / (100 - targetRsi);
    const diff = (rsTarget * alpha * avgLoss - alpha * avgGain) / beta;

    // diff < 0：本週不用漲、甚至跌也已達標 → RSI 已超過門檻，不屬於「準」訊號情境
    if (diff < 0) {
        return { targetPrice: null, targetAvgGain: avgGain, targetAvgLoss: avgLoss };
    }

    const targetPrice = Number((prevClose + diff).toFixed(2));
    // 合理性：本週收盤總不會是負數
    if (targetPrice <= 0) {
        return { targetPrice: null, targetAvgGain: avgGain, targetAvgLoss: avgLoss };
    }

    return { targetPrice, targetAvgGain: avgGain, targetAvgLoss: avgLoss };
}
