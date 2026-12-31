/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 卡片長按拖曳排序（手機一列一張、電腦卡片牆都適用），行為仿舊專案 iKDx 的 vuedraggable / SortableJS：
//  - 觸控：按住 300 ms 才開始拖（按下後手指移動超過 10px 就視為捲動 / 滑動，不拖）；滑鼠：按住移動超過 8px 就開始拖
//  - 跟著手指 / 滑鼠的是卡片的複製品（ghost），帶 5° 傾斜與黃色半透明；原本那張卡片留在清單裡當「目標位置」，顯示黃色虛線框
//  - 拖到別張卡片上就和它交換位置；靠近捲動區邊緣會自動捲動；按 Esc 或被系統中斷會還原
// 卡片牆（.pk-grid .pk-card）和自選列表（.pk-table tbody tr）都能拖：列表拖的是整列，ghost 是可視範圍內那一段（不傾斜、不橫向捲動）。
// 這個模組只管 DOM 上的拖曳，不碰資料：放開後把新順序（id 陣列）交給 onDrop 去存。

const TOUCH_DELAY = 300; // 觸控長按時間
const TOUCH_TOL = 10; // 長按等待期間可容許的手指飄移
const MOUSE_TOL = 8; // 滑鼠移動超過這個距離才算開始拖
const EDGE = 56; // 離捲動區邊緣多近開始自動捲動
const MAX_SPEED = 18; // 自動捲動每幀最大像素
const TILT = 5; // 拖曳中卡片的傾斜角度（同 iKDx）
const ITEM = '.pk-grid .pk-card, .pk-table tbody tr[data-id]'; // 可以被拖的項目
const ROW = '.pk-table tbody tr[data-id]';

let s = null; // 目前這次按下 / 拖曳的狀態；null = 沒有在處理

/** 是否正在拖曳卡片（拖曳中不能重畫卡片清單，否則被拖的那張會被換掉） */
export const isReordering = () => !!s?.drag;

/**
 * @param {object} opt
 * @param {HTMLElement} opt.root     #picks：ghost 掛在這裡才吃得到主題變數
 * @param {HTMLElement} opt.body     內容區：在這裡監聽 pointerdown
 * @param {() => boolean} opt.canDrag  目前這個畫面能不能拖（只有「個股」分頁的卡片模式）
 * @param {() => void} opt.onStart   開始拖曳時（呼叫端要收掉露出的動作按鈕、取消進行中的滑動手勢）
 * @param {(ids: string[]) => void} opt.onDrop   放開後順序有變：收到整份新順序
 * @param {() => void} opt.onEnd     不論有沒有拖成，只要真的進入過拖曳狀態，結束時呼叫（用來吃掉放開後的 click）
 */
export function initReorder(opt) {
    const { body } = opt;
    body.addEventListener('pointerdown', (e) => {
        if (s) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const card = e.target.closest(ITEM);
        if (!card || e.target.closest('.pk-acts') || !opt.canDrag()) return;
        const touch = e.pointerType !== 'mouse';
        // 輸入框（資產名稱 / 金額）：滑鼠在裡面按住拖是選字，不是排序；觸控且還沒聚焦時，長按算拖曳（點一下仍是編輯、已經在編輯就照常選字），
        // 不然卡片上大半都是輸入框，長按只會跳出放大鏡
        const field = e.target.closest('input,textarea');
        if (field && !(touch && !field.matches(':focus'))) return;
        s = { opt, card, pid: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch, timer: 0, drag: false };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
        if (touch) s.timer = setTimeout(start, TOUCH_DELAY);
    });
    // 圖示 / 圖片會觸發瀏覽器原生拖放，原生拖放一開始就會中斷 pointer 事件
    body.addEventListener('dragstart', (e) => {
        if (e.target.closest?.('.pk-card, .pk-table tbody tr')) e.preventDefault();
    });
    // 長按會開始選字（放大鏡、放開後的全選選單）：觸控按住期間不准開始選取（CSS 的 user-select 是第一道，這裡是保險）
    body.addEventListener('selectstart', (e) => {
        if (s?.touch) e.preventDefault();
    });
    // 手機長按會跳出選單 / 選取文字；拖曳（或長按等待）期間一律擋掉
    body.addEventListener('contextmenu', (e) => {
        if (s && e.target.closest('.pk-card, .pk-table tbody tr')) e.preventDefault();
    });
}

function start() {
    if (!s || s.drag) return;
    const { opt, card } = s;
    clearTimeout(s.timer);
    if (!card.isConnected) return finish();
    const grid = card.parentElement;
    opt.onStart();

    const isRow = card.matches(ROW);
    let r = card.getBoundingClientRect();
    const pr = opt.root.getBoundingClientRect();
    let ghost;
    if (isRow) {
        // 整列可能比畫面寬很多（欄位多、橫向捲動）：ghost 只取表格目前看得到的那一段，裡面放一份欄寬固定的複製列
        const wrap = card.closest('.pk-tablewrap');
        const wr = wrap.getBoundingClientRect();
        const vis = { left: wr.left + wrap.clientLeft, top: r.top, width: wrap.clientWidth, height: r.height };
        const table = document.createElement('table');
        table.className = 'pk-table';
        table.style.cssText = `table-layout:fixed;width:${r.width}px;margin-left:${r.left - vis.left}px`;
        const tr = card.cloneNode(true);
        tr.removeAttribute('data-id');
        tr.classList.remove('busy', 'err');
        [...card.children].forEach((td, i) => (tr.children[i].style.width = `${td.getBoundingClientRect().width}px`));
        const tb = document.createElement('tbody');
        tb.appendChild(tr);
        table.appendChild(tb);
        ghost = document.createElement('div');
        ghost.className = 'pk-drag-ghost pk-row-ghost';
        ghost.style.width = `${vis.width}px`;
        ghost.style.height = `${vis.height}px`;
        ghost.appendChild(table);
        r = vis;
    } else {
        ghost = card.cloneNode(true);
        ghost.removeAttribute('data-id'); // 避免 [data-id] 選擇器抓到複製品
        ghost.classList.remove('busy', 'err');
        ghost.classList.add('pk-drag-ghost');
        ghost.style.width = `${r.width}px`;
        ghost.style.height = `${r.height}px`;
    }
    opt.root.appendChild(ghost);
    const scrollers = []; // 從格子往上到內容區：靠近邊緣時自動捲動的對象
    for (let e = grid; e; e = e.parentElement) {
        scrollers.push(e);
        if (e === opt.body) break;
    }

    Object.assign(s, {
        drag: true,
        grid,
        ghost,
        isRow,
        scrollers,
        gx: r.left - pr.left, // ghost 起始位置（相對 #picks）
        gy: r.top - pr.top,
        origNext: card.nextElementSibling, // 取消時要放回去的位置
        origIds: [...grid.children].map((c) => c.dataset.id),
        raf: 0,
        stopTouch: (ev) => {
            if (ev.cancelable) ev.preventDefault(); // 擋住手指移動時頁面跟著捲
        },
    });
    card.classList.add('pk-ph');
    opt.root.classList.add('pk-dragging');
    document.addEventListener('touchmove', s.stopTouch, { passive: false });
    document.addEventListener('keydown', onKey);
    getSelection()?.removeAllRanges();
    place();
    s.raf = requestAnimationFrame(tick);
}

function onMove(e) {
    if (!s || e.pointerId !== s.pid) return;
    s.x = e.clientX;
    s.y = e.clientY;
    if (!s.drag) {
        const dist = Math.hypot(s.x - s.x0, s.y - s.y0);
        if (s.touch) {
            if (dist > TOUCH_TOL) finish(); // 長按還沒到就動了 = 使用者在捲動或滑動，不是要拖
        } else if (dist > MOUSE_TOL) start();
        return;
    }
    if (e.cancelable) e.preventDefault();
    place();
    hover();
}

function onUp(e) {
    if (!s || e.pointerId !== s.pid) return;
    if (!s.drag) return finish();
    const { opt, grid } = s;
    const ids = [...grid.children].map((c) => c.dataset.id);
    const changed = ids.some((id, i) => id !== s.origIds[i]);
    finish();
    if (changed) opt.onDrop(ids);
}

function onCancel(e) {
    if (!s || e.pointerId !== s.pid) return;
    revert();
}

function onKey(e) {
    if (e.key === 'Escape' && s?.drag) revert();
}

/** 取消：把卡片放回原位 */
function revert() {
    if (s?.drag) {
        const { card, grid, origNext } = s;
        if (origNext?.parentElement === grid) grid.insertBefore(card, origNext);
        else grid.appendChild(card);
    }
    finish();
}

/** ghost 跟著指標：位置 = 起始位置 + 指標位移，再加傾斜 */
function place() {
    const { ghost, gx, gy, x, y, x0, y0, isRow } = s;
    ghost.style.transform = `translate3d(${gx + x - x0}px,${gy + y - y0}px,0)${isRow ? '' : ` rotate(${TILT}deg)`}`;
}

/** 指標底下是別張卡片就交換位置（要越過對方中線才換，避免來回跳） */
function hover() {
    const { card, grid, x, y } = s;
    const t = document.elementFromPoint(x, y)?.closest(s.isRow ? ROW : '.pk-grid .pk-card');
    if (!t || t === card || t.parentElement !== grid) return;
    const kids = [...grid.children];
    const fwd = kids.indexOf(card) < kids.indexOf(t); // 往後（下 / 右）拖
    const cr = card.getBoundingClientRect(),
        tr = t.getBoundingClientRect();
    const sameCol = Math.abs(tr.left - cr.left) < tr.width / 2;
    const pass = sameCol
        ? fwd
            ? y > tr.top + tr.height / 2
            : y < tr.top + tr.height / 2
        : fwd
          ? x > tr.left + tr.width / 2
          : x < tr.left + tr.width / 2;
    if (!pass) return;
    if (fwd) t.after(card);
    else t.before(card);
}

/** 靠近捲動區邊緣時自動捲動（電腦版卡片牆與手機版清單都是直向），手指不動也會持續捲 */
function tick() {
    if (!s?.drag) return;
    const { x, y, scrollers, isRow } = s;
    let moved = false;
    for (const sc of scrollers) {
        const cs = getComputedStyle(sc);
        const r = sc.getBoundingClientRect();
        if (!isRow && /auto|scroll/.test(cs.overflowX) && sc.scrollWidth > sc.clientWidth + 1) {
            const d = edgeSpeed(x, r.left, r.right);
            if (d) {
                const before = sc.scrollLeft;
                sc.scrollLeft += d;
                moved ||= sc.scrollLeft !== before;
            }
        }
        if (/auto|scroll/.test(cs.overflowY) && sc.scrollHeight > sc.clientHeight + 1) {
            const d = edgeSpeed(y, r.top, r.bottom);
            if (d) {
                const before = sc.scrollTop;
                sc.scrollTop += d;
                moved ||= sc.scrollTop !== before;
            }
        }
    }
    if (moved) hover(); // 捲動後指標底下換成別張卡片了
    s.raf = requestAnimationFrame(tick);
}
function edgeSpeed(p, lo, hi) {
    if (p < lo + EDGE) return -Math.min(MAX_SPEED, ((lo + EDGE - p) / EDGE) * MAX_SPEED);
    if (p > hi - EDGE) return Math.min(MAX_SPEED, ((p - (hi - EDGE)) / EDGE) * MAX_SPEED);
    return 0;
}

/** 手指放開後瀏覽器會補發 mousedown / mouseup / click：按在輸入框上拖完不能讓它順便聚焦（會跳出鍵盤），所以短時間內全部吃掉 */
function swallowMouse() {
    const names = ['mousedown', 'mouseup', 'click'];
    const swallow = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
    };
    names.forEach((n) => window.addEventListener(n, swallow, true));
    setTimeout(() => names.forEach((n) => window.removeEventListener(n, swallow, true)), 500);
}

/** 收尾：移除 ghost、事件，並通知呼叫端（只有真的進入過拖曳才通知） */
function finish() {
    if (!s) return;
    const { opt, card, ghost, drag } = s;
    clearTimeout(s.timer);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    if (drag) {
        cancelAnimationFrame(s.raf);
        document.removeEventListener('touchmove', s.stopTouch);
        document.removeEventListener('keydown', onKey);
        ghost.remove();
        card.classList.remove('pk-ph');
        opt.root.classList.remove('pk-dragging');
    }
    const touch = s.touch;
    s = null;
    if (drag && touch) swallowMouse();
    if (drag) opt.onEnd();
}
