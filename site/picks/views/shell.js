/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 移植 iKDx 對話框用的外殼：同一份內容可以
//  1. 開成視窗（openView）：手機是底部滑出的 sheet / 置中 dialog（照 iKDx），電腦是置中的大視窗；
//  2. 嵌在個股詳情頁的分頁裡（embedView），沒有標題列與關閉鈕（iKDx 的 embedded 模式）。
// 內容根節點帶 .ikx（iKDx 主題變數與 dialog-common 樣式，見 ikdx-base.css）與暗色時的 .dark，
// 內容區是 CSS container（container-name: ikx），各畫面用 @container ikx (min-width: …) 隨寬度改排版，
// 不管在手機、電腦視窗或詳情頁分頁都用同一份程式。
import { isDark, esc, t } from '../util.js';
import { trackStylesheet, hideUntilCssReady } from '../css-ready.js';

const desktop = matchMedia('(min-width:900px)');
const cssLoaded = new Set();
/** 載入 views/ 底下的 css（每個只載一次） */
export function useCss(file) {
    const href = new URL(file, import.meta.url).href;
    if (cssLoaded.has(href)) return;
    cssLoaded.add(href);
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    trackStylesheet(l); // 對話框會等到所有動態樣式表載入完才顯示，避免先看到沒有風格的純文字
    document.head.appendChild(l);
}
useCss('./ikdx-base.css');
useCss('./shell.css');

/** 預先載入所有移植畫面的樣式表（第一次點開才下載會讓對話框晚幾百毫秒才顯示）；在頁面閒置時呼叫 */
export function preloadViewCss() {
    ['trade', 'policy', 'policy-result', 'holding', 'eps', 'pe', 'roe', 'dividend'].forEach((n) => useCss(`./${n}.css`));
}

const SIZES = { sm: 480, md: 640, lg: 860, xl: 1120 };
const stack = [];

/**
 * 開一個視窗
 * @param {object} o
 * @param {string} [o.title] 標題文字（會跳脫）；或 o.titleHtml
 * @param {'dialog'|'sheet'} [o.variant] dialog：iKDx Dialog 樣式（標題列 + 圓形 ✕）；sheet：iKDx ActionSheet（底部滑出，最下面「關閉」列）
 * @param {'sm'|'md'|'lg'|'xl'} [o.size] 電腦版最大寬度
 * @param {boolean} [o.header] sheet 預設不畫標題列（內容自己畫 sheet-header），dialog 預設畫
 * @param {(body:HTMLElement, api:object) => (void|Function)} o.render 畫內容；可回傳清理函式
 * @param {Function} [o.onClose]
 */
export function openView(o) {
    const variant = o.variant || 'dialog';
    const showHeader = o.header ?? variant === 'dialog';
    const wrap = document.createElement('div');
    wrap.className = `ikx-ov ikx-${variant}${isDark() ? ' dark' : ''}`;
    wrap.style.setProperty('--ikx-w', `${SIZES[o.size || 'md']}px`);
    wrap.innerHTML = `<div class="ikx-bk"></div>
      <div class="ikx-box ikx${isDark() ? ' dark' : ''}" role="dialog" aria-modal="true">
        ${showHeader ? `<div class="dialog-header"><span class="dialog-title">${o.titleHtml || esc(o.title || '')}</span><span class="dialog-close" role="button" tabindex="0" aria-label="${esc(t('關閉'))}">✕</span></div>` : ''}
        <div class="ikx-body"></div>
        ${variant === 'sheet' ? `<button class="ikx-cancel" type="button">${esc(t('關閉'))}</button><span class="dialog-close ikx-xfloat" role="button" tabindex="0" aria-label="${esc(t('關閉'))}">✕</span>` : ''}
      </div>`;
    hideUntilCssReady(wrap);
    document.body.appendChild(wrap);
    const body = wrap.querySelector('.ikx-body');
    let cleanup = null;
    const api = {
        el: wrap,
        body,
        embedded: false,
        isDesktop: () => desktop.matches,
        dark: isDark(),
        close() {
            if (!wrap.isConnected) return;
            try {
                cleanup && cleanup();
            } catch (e) {
                console.warn(e);
            }
            wrap.remove();
            const i = stack.indexOf(api);
            if (i >= 0) stack.splice(i, 1);
            o.onClose && o.onClose();
        },
        setTitle(html) {
            const t = wrap.querySelector('.dialog-title');
            if (t) t.innerHTML = html;
        },
    };
    wrap.querySelector('.ikx-bk').onclick = api.close;
    wrap.querySelectorAll('.dialog-close').forEach((x) => x.addEventListener('click', api.close));
    wrap.querySelector('.ikx-cancel')?.addEventListener('click', api.close);
    stack.push(api);
    const r = o.render(body, api);
    if (r && typeof r.then === 'function') r.then((fn) => (cleanup = typeof fn === 'function' ? fn : null)).catch((e) => fail(body, e));
    else cleanup = typeof r === 'function' ? r : null;
    return api;
}

/** 嵌進某個容器（詳情頁分頁）；回傳 { destroy } */
export function embedView(container, o) {
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = `ikx ikx-embed${isDark() ? ' dark' : ''}`;
    root.innerHTML = '<div class="ikx-body"></div>';
    hideUntilCssReady(root);
    container.appendChild(root);
    const body = root.querySelector('.ikx-body');
    let cleanup = null;
    const api = { el: root, body, embedded: true, isDesktop: () => desktop.matches, dark: isDark(), close() {}, setTitle() {} };
    const r = o.render(body, api);
    if (r && typeof r.then === 'function') r.then((fn) => (cleanup = typeof fn === 'function' ? fn : null)).catch((e) => fail(body, e));
    else cleanup = typeof r === 'function' ? r : null;
    return {
        destroy() {
            try {
                cleanup && cleanup();
            } catch (e) {
                console.warn(e);
            }
            root.remove();
        },
    };
}

function fail(body, e) {
    console.error('[picks view]', e);
    body.innerHTML = `<div class="no-data" style="padding:24px">${esc(t('載入失敗：{msg}', { msg: e?.message || e }))}</div>`;
}

export const closeAllViews = () => [...stack].forEach((v) => v.close());
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !stack.length) return;
    if (document.querySelector('.pk-dlg')) return; // 上面還有確認框，先關確認框
    e.stopPropagation();
    stack.at(-1).close();
});

/** 簡單的確認框（取代 Vant showConfirmDialog），回傳 Promise<boolean> */
export function confirmBox(message, { title = t('確認'), ok = t('確定'), cancel = t('取消'), danger = false } = {}) {
    return new Promise((resolve) => {
        let done = false;
        const v = openView({
            title,
            size: 'sm',
            render(body, api) {
                body.innerHTML = `<div class="ikx-confirm"><p>${message}</p><div class="ikx-confirm-btns"><button class="ikx-btn" data-v="0">${esc(cancel)}</button><button class="ikx-btn ${danger ? 'danger' : 'primary'}" data-v="1">${esc(ok)}</button></div></div>`;
                body.onclick = (e) => {
                    const b = e.target.closest('[data-v]');
                    if (!b) return;
                    done = true;
                    resolve(b.dataset.v === '1');
                    api.close();
                };
            },
            onClose: () => !done && resolve(false),
        });
        v.el.classList.add('ikx-confirm-ov');
    });
}

/** 由下往上的選單（取代 Vant ActionSheet 的 actions），回傳 Promise<選到的 item | null> */
export function actionSheet(items, { title = '', cancel = t('取消') } = {}) {
    return new Promise((resolve) => {
        let done = false;
        openView({
            variant: 'sheet',
            size: 'sm',
            render(body, api) {
                body.innerHTML = `${title ? `<div class="ikx-as-title">${esc(title)}</div>` : ''}${items
                    .map((it, i) => `<button class="ikx-as-item${it.danger ? ' danger' : ''}${it.color ? ' colored' : ''}${it.active ? ' active' : ''}" data-i="${i}" ${it.color ? `style="--ic:${esc(it.color)}"` : ''} ${it.disabled ? 'disabled' : ''}>${esc(it.name)}${it.subname ? `<small>${esc(it.subname)}</small>` : ''}</button>`)
                    .join('')}`;
                const c = api.el.querySelector('.ikx-cancel');
                if (c) c.textContent = cancel;
                body.onclick = (e) => {
                    const b = e.target.closest('[data-i]');
                    if (!b) return;
                    done = true;
                    resolve(items[+b.dataset.i]);
                    api.close();
                };
            },
            onClose: () => !done && resolve(null),
        });
    });
}

/** 依目前主題回傳 Chart.js 常用顏色（iKDx 對話框的格線 / 文字色） */
export function chartTheme() {
    const dark = isDark();
    return {
        dark,
        text: dark ? '#aaa' : '#666',
        grid: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
        tooltipBg: dark ? 'rgba(30,30,30,0.95)' : 'rgba(255,255,255,0.95)',
        tooltipText: dark ? '#e0e0e0' : '#333',
    };
}

/** 在 el 上建立 Chart.js 圖並在 cleanup 時銷毀：const chart = await makeChart(canvas, config) */
export async function makeChart(canvas, config) {
    const { loadChart } = await import('../libs/chart-lib.js');
    const { Chart } = await loadChart();
    const old = Chart.getChart(canvas);
    if (old) old.destroy();
    return new Chart(canvas, config);
}
