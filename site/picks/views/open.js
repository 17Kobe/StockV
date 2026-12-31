/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 開啟從 iKDx 移植的畫面（views/*.js），第一次用到才載入該模組
const VIEWS = {
    trade: 'trade', // 交易記錄（設定成本）
    policy: 'policy', // 投資策略
    result: 'policy-result', // 策略回測（點 存 / 半 / 差）
    holding: 'holding', // 持倉明細（點損益條）
    eps: 'eps',
    peRatio: 'pe',
    roe: 'roe',
    dividendYield: 'dividend',
};
export async function openPick(kind, stockId) {
    const file = VIEWS[kind];
    if (!file) throw new Error(`未知的畫面：${kind}`);
    const m = await import(`./${file}.js`);
    return m.open(stockId);
}
