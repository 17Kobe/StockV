/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 資產負債列的金額編輯（移植 iKDx Asset.vue 的 editAssetAmount / NumberKeyboard，行為同個股「交易記錄」的成交價 / 股數欄位）
//  - 手機（pointer: coarse）：點金額欄 → 從畫面下方滑出自製數字鍵盤（不叫出系統鍵盤），金額欄全選、捲到鍵盤上方；
//    按鍵盤會即時改欄位內的值（全選狀態下第一個鍵取代整個值），按「完成」或點鍵盤外面才存
//  - 電腦（pointer: fine）：直接在欄位打字，Enter 或離開欄位時存
// 存檔只在結束編輯時寫一筆（A.update 會記一筆變動歷史、可還原）

import * as A from './asset-store.js';
import * as B from './budget-store.js';
import { t, isDark } from './util.js';

const MAX_LEN = 12;
const coarseMq = matchMedia('(pointer: coarse)');
export const isTouch = () => coarseMq.matches;

const ICON_DEL =
    '<svg viewBox="0 0 32 22" width="30" height="20" fill="currentColor"><path d="M28.016 0A3.991 3.991 0 0132 3.987v14.026c0 2.2-1.787 3.987-3.98 3.987H10.382c-.509 0-.996-.206-1.374-.585L.89 13.09C.33 12.62 0 11.84 0 11.006c0-.86.325-1.62.887-2.08L9.01.585A1.936 1.936 0 0110.383 0zm0 1.947H10.368L2.24 10.28c-.224.226-.312.432-.312.73 0 .287.094.51.312.729l8.128 8.333h17.648a2.041 2.041 0 002.037-2.04V3.987c0-1.127-.915-2.04-2.037-2.04zM23.028 5.3a.976.976 0 011.414 1.377L20.82 10.4l3.63 3.72a.976.976 0 01-1.4 1.364l-3.627-3.72-3.646 3.738a.976.976 0 01-1.398-1.364l3.649-3.738-3.635-3.724a.976.976 0 011.4-1.364l3.626 3.721z"/></svg>';

let body = null; // .pk-body
let format = null; // 金額 → 顯示字串（"$ 1,234"）
let kbEl = null;
/** 目前編輯中的欄位：{ input, id, orig（開始時的金額字串）, display（開始時的顯示字串）, value（目前輸入的字串）, selected（還沒打字、整個值被全選） } */
let cur = null;

function ensureKeyboard() {
    if (kbEl) return;
    kbEl = document.createElement('div');
    kbEl.className = 'as-kb';
    const key = (k, cls = '', html = k) => `<div class="kb-wrap${cls.includes('wider') ? ' wider' : ''}"><div class="kb-key ${cls}" data-k="${k}" role="button">${html}</div></div>`;
    kbEl.innerHTML = `<div class="kb-body"><div class="kb-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => key(String(n))).join('')}${key('0', 'wider')}${key('.')}</div>
      <div class="kb-sidebar">${key('del', 'large del', ICON_DEL)}${key('close', 'large blue', t('完成'))}</div></div>`;
    const up = () => kbEl.querySelectorAll('.kb-key.active').forEach((k) => k.classList.remove('active'));
    // preventDefault：按鍵盤時金額欄不能失焦
    kbEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const k = e.target.closest('[data-k]');
        if (!k) return;
        k.classList.add('active');
        press(k.dataset.k);
    });
    kbEl.addEventListener('mousedown', (e) => e.preventDefault());
    kbEl.addEventListener('pointerup', up);
    kbEl.addEventListener('pointercancel', up);
    kbEl.addEventListener('pointerleave', up);
    document.body.appendChild(kbEl);
}

function showKeyboard() {
    ensureKeyboard();
    kbEl.classList.toggle('dark', isDark());
    body.style.setProperty('--as-kb', `${kbEl.offsetHeight}px`);
    body.classList.add('as-kb-open'); // 清單底部多留鍵盤的高度，最後幾列才捲得到鍵盤上方
    kbEl.classList.add('show');
}
function hideKeyboard() {
    kbEl?.classList.remove('show');
    body?.classList.remove('as-kb-open');
}

const scrollerOf = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const oy = getComputedStyle(p).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
    }
    return null;
};
/** 把這一列捲到「捲動區上緣 ~ 鍵盤上緣」的正中間，不會被鍵盤蓋住 */
function scrollAboveKeyboard(input) {
    const sc = scrollerOf(input);
    if (!sc) return;
    const top = sc.getBoundingClientRect().top;
    const kbTop = window.innerHeight - kbEl.offsetHeight;
    const r = input.getBoundingClientRect();
    sc.scrollBy({ top: r.top + r.height / 2 - (top + (kbTop - top) / 2), behavior: 'smooth' });
}

function start(input) {
    const id = input.closest('.as-card')?.dataset.id;
    const S = input.closest('.bg-card') ? B : A; // 預算列（budget-ui.js）共用同一套金額編輯
    const it = id && S.get(id);
    if (!it) throw new Error(`[asset-keypad] 找不到金額欄對應的項目：id=${id}`);
    const orig = String(Number(it.amount) || 0);
    cur = { S, input, id, orig, display: input.value, value: orig, selected: true };
    input.value = orig;
    if (isTouch()) showKeyboard();
    setTimeout(() => {
        if (cur?.input !== input) return;
        input.select();
        if (isTouch()) setTimeout(() => cur?.input === input && scrollAboveKeyboard(input), 100);
    }, 0);
}

/**
 * 結束目前欄位的編輯並存檔
 * @param {boolean} keepKeyboard 手機從一格直接點到另一格時為 true：鍵盤不收
 */
function finish(keepKeyboard = false) {
    if (!cur) return;
    const { S, input, id, orig, display, value } = cur;
    cur = null;
    if (!keepKeyboard) hideKeyboard();
    const amount = parseFloat(value) || 0;
    input.value = amount === Number(orig) ? display : format(amount); // 重畫列表前先顯示正確的值，避免閃一下原始數字
    input.blur();
    // 預算項目手動改金額時，倍數連結就失效（同 iKDx：金額以使用者輸入為準）
    S.update(id, S === B && amount !== Number(orig) ? { amount, multiplier: null } : { amount });
}

function press(k) {
    if (!cur) return;
    if (k === 'close') return finish();
    let v;
    if (cur.selected) {
        // 全選狀態下第一個鍵取代整個值
        v = k === 'del' ? '' : k;
    } else if (k === 'del') {
        v = cur.value.slice(0, -1);
    } else {
        if (cur.value.length >= MAX_LEN) return;
        if (k === '.' && cur.value.includes('.')) return;
        v = cur.value === '0' && k !== '.' ? k : cur.value + k;
    }
    cur.selected = false;
    cur.value = v;
    cur.input.value = v;
    cur.input.setSelectionRange(v.length, v.length);
}

/** 在資產負債內容區（.pk-body）掛上金額欄的編輯行為；format：金額 → 顯示字串 */
export function attach(el, fmt) {
    body = el;
    format = fmt;
    const amt = (e) => e.target.closest?.('input.as-amt');
    body.addEventListener('focusin', (e) => {
        const input = amt(e);
        if (!input || cur?.input === input) return;
        if (cur) finish(true);
        start(input);
    });
    body.addEventListener('focusout', (e) => {
        // 手機由鍵盤的「完成」/ 點外面結束；電腦離開欄位就存
        if (amt(e) && cur?.input === e.target && !isTouch()) finish();
    });
    body.addEventListener('input', (e) => {
        const input = amt(e);
        if (!input || cur?.input !== input) return;
        const v = input.value.replace(/[^0-9.]/g, '');
        cur.value = v;
        cur.selected = false;
        if (input.value !== v) input.value = v;
    });
    body.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && amt(e)) {
            e.preventDefault();
            finish();
        }
    });
    // 已經在編輯又點同一格：還沒打字就維持全選
    body.addEventListener('click', (e) => {
        const input = amt(e);
        if (input && cur?.input === input && cur.selected) input.select();
    });
    // 點鍵盤與金額欄以外的地方收起鍵盤（同 Vant NumberKeyboard hideOnClickOutside）
    document.addEventListener(
        'pointerdown',
        (e) => {
            if (!cur || !isTouch() || kbEl?.contains(e.target) || e.target.closest?.('input.as-amt')) return;
            finish();
        },
        true,
    );
}

/** 離開資產負債分頁 / 重畫整個內容區前：把編輯中的值存起來並收起鍵盤 */
export function close() {
    finish();
    hideKeyboard();
}
