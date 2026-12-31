/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 手機版個股 / 資產負債：內容往下捲（看下面的資料）時收起底部導覽列，往上捲再顯示（仿 Facebook App）。
// 只負責偵測捲動方向並切換 <html class="rail-hidden">；導覽列怎麼滑出去、內容底部留多少空間都寫在 CSS（style.css、picks.css）。
// 導覽列只有在個股 / 資產負債圖層才會浮在內容上（見 style.css 的 data-layer 規則），其它圖層與電腦版完全不動。

const HIDDEN_CLS = 'rail-hidden';
const HIDE_AFTER = 12; // 連續往下捲超過這麼多 px 才收起（避免手指輕微抖動）
const SHOW_AFTER = 8; // 連續往上捲超過這麼多 px 就顯示
const LOCK_MS = 350; // 切換後暫時不判斷：版面高度改變（列表模式底部留白變化）會讓捲動位置被夾住，不能把它當成使用者往上捲

const desktop = matchMedia('(min-width:900px)');
const rail = document.getElementById('rail');
if (!rail) throw new Error('rail-hide: 找不到 #rail，index.html 的導覽列 id 被改掉了？');

const lastTop = new WeakMap(); // 每個捲動容器上次的 scrollTop
let root = null;
let onChange = null;
let acc = 0; // 同一方向累計捲動量（往下為正）
let lockUntil = 0;

function isHidden() {
    return document.documentElement.classList.contains(HIDDEN_CLS);
}

function setHidden(v) {
    if (isHidden() === v) return;
    document.documentElement.classList.toggle(HIDDEN_CLS, v);
    acc = 0;
    lockUntil = performance.now() + LOCK_MS;
    onChange?.();
}

// 目前導覽列佔住的高度（顯示中才佔）：浮動按鈕等要避開它
export function railReserve() {
    return desktop.matches || isHidden() ? 0 : rail.offsetHeight;
}

// 圖層切換 / 離開時還原成顯示
export function showRail() {
    setHidden(false);
}

function onScroll(e) {
    if (desktop.matches) return;
    const t = e.target;
    if (!(t instanceof Element)) return;
    const max = t.scrollHeight - t.clientHeight;
    if (max <= 1) return; // 沒有垂直捲動空間（例如只會橫向捲動的區塊）
    const top = Math.max(0, Math.min(t.scrollTop, max)); // iOS 邊緣回彈會超出範圍，夾回來
    const prev = lastTop.get(t);
    lastTop.set(t, top);
    if (prev === undefined || performance.now() < lockUntil) return;
    const d = top - prev;
    if (d === 0) return;
    if (top <= 0) return setHidden(false); // 回到最上面一定要看得到導覽列
    if (acc * d < 0) acc = 0; // 換方向就重算
    acc += d;
    if (acc > HIDE_AFTER) setHidden(true);
    else if (acc < -SHOW_AFTER) setHidden(false);
}

// scrollRoot：個股 / 資產負債圖層的根節點（#picks）；scroll 事件不會冒泡，所以用 capture 一次接住裡面所有捲動容器。
// changed：導覽列顯示狀態改變時呼叫（浮動按鈕要跟著上下移動）
export function initRailHide(scrollRoot, changed) {
    if (root) throw new Error('rail-hide: initRailHide 被呼叫了兩次');
    root = scrollRoot;
    onChange = changed;
    root.addEventListener('scroll', onScroll, { capture: true, passive: true });
    // 導覽列高度（含 iPhone 底部安全區）給 CSS 的 --rail-h：內容底部留白、浮動按鈕、提示訊息都靠它避開導覽列
    new ResizeObserver(() => document.documentElement.style.setProperty('--rail-h', `${rail.offsetHeight}px`)).observe(rail);
    // 轉成電腦版寬度時不能留著隱藏狀態
    desktop.addEventListener('change', () => desktop.matches && setHidden(false));
}
