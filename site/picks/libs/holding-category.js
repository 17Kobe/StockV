/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/**
 * 持股股債金分類（純函式，前端與 Worker 共用）
 */

// 名稱不含「黃金」但屬於黃金類的標的
const GOLD_STOCK_IDS = new Set(['GDX']);

/**
 * 判斷持股屬於 債券 / 黃金 / 股票
 * @param {{ id?: string, stockId?: string, name?: string }} item
 * @returns {'bond'|'gold'|'stock'}
 */
export function getHoldingCategoryKey(item) {
    const name = item?.name || '';
    // 自動資產的 id 為隨機數，股票代碼存於 stockId
    const id = item?.stockId ?? item?.id;
    if (name.includes('債')) return 'bond';
    if (name.includes('黃金') || GOLD_STOCK_IDS.has(id)) return 'gold';
    return 'stock';
}
