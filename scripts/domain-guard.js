/*! 股市村 StockV 網域鎖 — 只在建置輸出（dist/）注入，原始碼 site/ 與本機開發不含這段 */
(function () {
    'use strict';
    // ⚠️ 允許執行的網域清單。Cloudflare 的預覽部署（<branch>.stockv.pages.dev）會自動符合。
    //    換自訂網域（例如 stockv.com）時，務必把新網域加進來，否則正式站會被自己擋掉變空白。
    var ALLOW = ['stockv.pages.dev', 'ikdx.pages.dev', 'localhost', '127.0.0.1'];
    var h = location.hostname;
    var ok =
        !h /* file:// 等沒有 host 的情境不擋 */ ||
        ALLOW.some(function (d) {
            return h === d || h.endsWith('.' + d);
        });
    if (ok) return;
    try {
        document.documentElement.innerHTML =
            '<body style="margin:0;font:16px/1.7 system-ui,sans-serif;padding:2.5rem;color:#243b55;background:#f4f7fb">' +
            '本網站內容與程式碼版權所有，未經授權不得部署、複製或散布。<br>' +
            'This site is proprietary. Unauthorized deployment, copying or redistribution is prohibited.' +
            '</body>';
    } catch (e) {}
    try {
        window.stop && window.stop();
    } catch (e) {}
    throw new Error('StockV: unauthorized host "' + h + '"');
})();
