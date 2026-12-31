/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 數值變動時的高亮特效（移植並加強 iKDx 的 v-change-flash 指令）：
//  - 卡片 / 列表裡要閃的元素標上 data-fk="股票代號|欄位"（資料值用 data-fv，重點欄位另加 data-fp）
//  - 每次畫完呼叫 flashScan(root)：和上一次記下的文字比較，變了就播動畫
//  - 重點欄位（股價、漲跌幅）依漲跌方向閃兩下紅 / 綠光；一般欄位閃一下淡藍光
//  - 以「畫面上的文字」是否改變為準；原本是空值（- / 空白）的不閃（剛載入資料）；分頁在背景不閃
import { cssVar } from './util.js';

const PRIMARY_MS = 1300;
const SECONDARY_MS = 1800;
const SOFT = '64, 158, 255';
const NEUTRAL = '255, 170, 0';

const last = new Map(); // data-fk → { text, v }
const anims = new WeakMap();

const norm = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
const empty = (t) => t === '' || t === '-';
function rgb(varName, fallback) {
    const c = cssVar(varName);
    const m = /^#([0-9a-f]{6})$/i.exec(c);
    return m ? [1, 3, 5].map((i) => parseInt(m[1].slice(i - 1, i + 1), 16)).join(', ') : fallback;
}

// 發光：外圈柔光 + 內側半透明色塊（不蓋掉元素原本的背景 / 圓角，文字還是在最上層）；表格儲存格整組改畫在內側
function frames(el, color, primary) {
    const cs = getComputedStyle(el);
    const base = cs.boxShadow && cs.boxShadow !== 'none' ? `, ${cs.boxShadow}` : '';
    const radius = parseFloat(cs.borderTopLeftRadius) > 0 ? {} : { borderRadius: '4px' };
    // 表格儲存格：外圈會被右邊 / 下一列儲存格的背景和 sticky 欄位蓋住（缺邊），所以改畫在格子內側
    const ins = el.tagName === 'TD' || el.tagName === 'TH' ? 'inset ' : '';
    const shade = (k, offset) => ({
        boxShadow:
            `${ins}0 0 0 ${primary ? 2 : 1}px rgba(${color}, ${0.85 * k}), ${ins}0 0 ${primary ? 12 : 8}px ${primary ? 3 : 2}px rgba(${color}, ${0.55 * k}), ` +
            `inset 0 0 0 999px rgba(${color}, ${(primary ? 0.3 : 0.16) * k})${base}`,
        ...radius,
        ...(offset === undefined ? {} : { offset }),
    });
    return primary ? [shade(1, 0), shade(0.25, 0.3), shade(0.9, 0.45), shade(0, 1)] : [shade(1), shade(0)];
}

function play(el, primary, dir) {
    anims.get(el)?.cancel();
    const color = !primary ? SOFT : dir > 0 ? rgb('--pk-up', '238, 51, 51') : dir < 0 ? rgb('--pk-dn', '1, 170, 0') : NEUTRAL;
    anims.set(el, el.animate(frames(el, color, primary), { duration: primary ? PRIMARY_MS : SECONDARY_MS, easing: 'ease-out' }));
}

/** 掃描 root 底下所有 data-fk 元素，和上次的文字比較，變了就閃 */
export function flashScan(root) {
    if (!root) return;
    for (const el of root.querySelectorAll('[data-fk]')) {
        const key = el.dataset.fk;
        const text = norm(el);
        const v = el.dataset.fv === undefined ? NaN : parseFloat(el.dataset.fv);
        const prev = last.get(key);
        last.set(key, { text, v });
        if (!prev || prev.text === text || empty(prev.text) || empty(text)) continue;
        if (document.hidden || typeof el.animate !== 'function') continue;
        play(el, el.dataset.fp !== undefined, isNaN(v) || isNaN(prev.v) || v === prev.v ? 0 : v > prev.v ? 1 : -1);
    }
}

/** 畫面換了（分頁 / 檢視 / 子篩選）：忘掉上次的文字，下一次掃描只記錄、不閃 */
export const flashReset = () => last.clear();
