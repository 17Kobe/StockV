/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 全站 hover 提示框：把瀏覽器原生的 title 提示（白底黑字小方塊）換成和介面一致的金框深藍面板。
 * 做法：滑鼠移到有 title 的元素上時，先把 title 暫時拿掉（不然原生提示會同時跳出來），改在 #tip 顯示；離開時再把 title 放回去，
 * 所以各處照舊用 title="…" 寫提示文字，不用改任何呼叫端。只在有滑鼠的裝置啟用（手機沒有 hover，原生也不會出現）。
 * 文字格式：
 *   「名稱：說明」   → 第一行金色名稱、下面一行說明（例：個股：個股報價、走勢與公司資訊）
 *   「名稱（X）」    → 名稱右邊多一顆熱鍵鍵帽（例：自選（1）、新增資產（Q））
 *   其餘            → 單行文字；含換行就照換行顯示 */
(function () {
    'use strict';
    const SHOW_DELAY = 280; // 毫秒：和原生提示差不多，避免滑鼠快速掃過時一直閃
    const GAP = 10; // 提示框和目標元素的距離
    const EDGE = 8; // 離視窗邊緣的最小距離
    const hoverable = window.matchMedia('(hover:hover) and (pointer:fine)');

    const tip = document.createElement('div');
    tip.id = 'tip';
    tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);

    let cur = null; // 目前提示的目標元素
    let curText = ''; // 它被我們暫時拿掉的 title
    let timer = 0;
    let watcher = null; // 提示顯示期間盯著目標有沒有被重畫掉

    function build(text) {
        tip.textContent = '';
        let head = text.trim();
        let key = '';
        const km = head.match(/^([\s\S]*?)\s*[（(]([A-Za-z0-9])[）)]$/);
        if (km && km[1]) {
            head = km[1];
            key = km[2];
        }
        let desc = '';
        const nl = head.indexOf('\n');
        if (nl >= 0) {
            desc = head.slice(nl + 1).trim();
            head = head.slice(0, nl).trim();
        } else {
            const ci = head.indexOf('：');
            if (ci > 0 && ci <= 12) {
                desc = head.slice(ci + 1).trim();
                head = head.slice(0, ci).trim();
            }
        }
        const h = document.createElement('div');
        h.className = 'tp-h';
        const hn = document.createElement('span');
        hn.textContent = head;
        h.appendChild(hn);
        if (key) {
            const k = document.createElement('kbd');
            k.textContent = key.toUpperCase();
            h.appendChild(k);
        }
        tip.appendChild(h);
        tip.classList.toggle('has-d', !!desc);
        if (desc) {
            const d = document.createElement('div');
            d.className = 'tp-d';
            d.textContent = desc;
            tip.appendChild(d);
        }
    }

    function place(el) {
        tip.style.left = '0px';
        tip.style.top = '0px';
        const r = el.getBoundingClientRect();
        const w = tip.offsetWidth;
        const h = tip.offsetHeight;
        const vw = document.documentElement.clientWidth;
        const vh = document.documentElement.clientHeight;
        const rail = el.closest('#rail');
        const rr = rail?.getBoundingClientRect();
        let left, top;
        if (rr && rr.height > rr.width && r.right + GAP + w + EDGE <= vw) {
            // 直式側欄（電腦版左邊的圖層列）：提示放在按鈕右側，不遮住下一顆按鈕
            left = r.right + GAP;
            top = r.top + r.height / 2 - h / 2;
        } else {
            left = r.left + r.width / 2 - w / 2;
            top = r.bottom + GAP;
            if (top + h + EDGE > vh) top = r.top - GAP - h; // 下面放不下就翻到上面
        }
        left = Math.max(EDGE, Math.min(left, vw - w - EDGE));
        top = Math.max(EDGE, Math.min(top, vh - h - EDGE));
        tip.style.left = `${Math.round(left)}px`;
        tip.style.top = `${Math.round(top)}px`;
    }

    function show() {
        timer = 0;
        if (!cur || !cur.isConnected) return hide();
        build(curText);
        place(cur);
        tip.classList.add('show');
        watcher = new MutationObserver(() => {
            if (!cur || !cur.isConnected) hide();
        });
        watcher.observe(document.body, { childList: true, subtree: true });
    }

    function hide() {
        clearTimeout(timer);
        timer = 0;
        watcher?.disconnect();
        watcher = null;
        tip.classList.remove('show');
        if (cur) {
            // 提示期間如果程式自己又設了新的 title，以新的為準，不要蓋回舊的
            if (curText && !cur.hasAttribute('title')) cur.setAttribute('title', curText);
            cur = null;
            curText = '';
        }
    }

    document.addEventListener('mouseover', (e) => {
        if (!hoverable.matches || !(e.target instanceof Element)) return;
        const el = e.target.closest('[title]');
        if (el === cur) return;
        if (!el && cur && cur.contains(e.target)) return; // 還在目前目標裡面（它的 title 已被我們拿掉，所以 closest 找不到它）
        hide();
        if (!el) return;
        const text = el.getAttribute('title');
        if (!text || !text.trim()) return;
        cur = el;
        curText = text;
        el.removeAttribute('title');
        timer = setTimeout(show, SHOW_DELAY);
    });
    document.addEventListener('mouseout', (e) => {
        if (cur && !cur.contains(e.relatedTarget)) hide();
    });
    // 點擊、滾輪、捲動、按鍵、視窗失焦：提示都該收起來（點下去通常會換畫面）
    ['pointerdown', 'wheel', 'keydown', 'blur'].forEach((n) => window.addEventListener(n, hide, true));
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
})();
