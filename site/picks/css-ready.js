/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 動態注入的 <link rel="stylesheet"> 載入追蹤。
// 對話框（openView / embedView / openDialog / openDetail）在樣式還沒下載完時就放進 DOM，
// 會先畫出沒有風格的純文字，CSS 到了才重排。這裡記錄「還在下載的樣式表」，
// 讓對話框用 hideUntilCssReady() 先隱藏（visibility，版面照算），等全部載入完再顯示。
const pending = new Set();

/** 追蹤一個剛建立、還沒載入完的 <link>；載入失敗會報錯（不阻擋顯示，避免對話框永遠藏著） */
export function trackStylesheet(link) {
    const p = new Promise((resolve) => {
        link.addEventListener('load', resolve, { once: true });
        link.addEventListener(
            'error',
            () => {
                console.error(`[css] 樣式表載入失敗：${link.href}（對話框會以缺少樣式的狀態顯示，請檢查網路或檔案路徑）`);
                resolve();
            },
            { once: true }
        );
    });
    pending.add(p);
    p.then(() => pending.delete(p));
}

/** 還有樣式表在下載時，把 el 先隱藏，全部載入完再顯示；都載入完了就什麼都不做 */
export function hideUntilCssReady(el) {
    if (!pending.size) return;
    el.style.visibility = 'hidden';
    Promise.all([...pending]).then(() => {
        el.style.visibility = '';
    });
}
