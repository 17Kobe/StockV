/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 卡片代號左邊的牛 / 熊（2.5D 低多邊形）：漲幅 ≥ 2% 出現牛、跌幅 ≥ 2% 出現熊（與漲跌幅底色加深的門檻相同）。
// 平常站在代號左邊、頭朝右原地呼吸、甩尾巴；排程器不定時挑一隻畫面上看得到的，往右跑一段再轉身跑回原位，
// 或做牛的低頭衝刺 / 後腿踢、熊的站立吼叫。動畫都寫在 picks.css（.pk-beast），這裡只產生 SVG 與切換 data-act。
import { num } from './util.js';

const THRESHOLD = 2;

// 腳：正面（中）+ 右側面（暗）兩個面，底下一截蹄 / 掌
function leg(cls, x, w, top, bottom, front, side, hoof) {
    const s = +(x + w * 0.62).toFixed(2),
        r = +(x + w).toFixed(2),
        h = +(bottom - 1.3).toFixed(2);
    return `<g class="bx-lg ${cls}"><path d="M${x} ${top}H${s}V${h}H${x}Z" fill="${front}"/><path d="M${s} ${top}H${r}V${h}H${s}Z" fill="${side}"/><path d="M${x - 0.1} ${h}H${r + 0.1}V${bottom}H${x - 0.1}Z" fill="${hoof}"/></g>`;
}

// 原圖朝左（畫面上由 picks.css 鏡像成朝右）；光源左上：頂面亮、側面中、腹部 / 背面暗
const BULL = `<svg class="bx-svg" viewBox="0 0 32 24" aria-hidden="true">
${leg('bx-fb', 23.4, 2.7, 14.6, 21.3, '#7a3518', '#5c2610', '#2a1a10')}${leg('bx-ff', 9.8, 2.7, 14.6, 21.3, '#7a3518', '#5c2610', '#2a1a10')}
<g class="bx-tail"><path d="M28.4 10.2L30.9 13.4L30.6 16L29.9 13.9L27.9 11.2Z" fill="#a84e25"/><path d="M29.8 15.2L31.7 18.2L29.3 17.8Z" fill="#3e1d0e"/></g>
<g class="bx-body">
<path d="M9 9.6L14.2 5.4L22 6.9L28.6 8.8L27.6 11.2L19 10.7L11 12.2Z" fill="#dc8752"/>
<path d="M11 12.2L19 10.7L27.6 11.2L28.7 16.3L24 17.7L13 17.7L9.8 15.6Z" fill="#b85a2c"/>
<path d="M27.6 11.2L28.6 8.8L30.1 11.6L28.7 16.3Z" fill="#8c3e1c"/>
<path d="M9.8 15.6L13 17.7L24 17.7L28.7 16.3L26 18.8L14 18.8Z" fill="#6f3016"/>
<path d="M14.2 5.4L18.4 6.1L16.6 8.4L11.6 9.2Z" fill="#e89a66"/>
</g>
${leg('bx-nb', 24.6, 3, 15.4, 22.4, '#9c4722', '#73321a', '#2a1a10')}${leg('bx-nf', 11, 3, 15.4, 22.4, '#9c4722', '#73321a', '#2a1a10')}
<g class="bx-head">
<path d="M8.6 7.2L11.4 5.9L12.6 2.6L13.1 5.6L10.3 8.3Z" fill="#d9b874"/>
<path d="M9.6 9.6L12.8 8.9L11 11.4Z" fill="#7a3518"/>
<path d="M3.4 8.4L9.6 7L11.8 10.2L5 11.4Z" fill="#dc8752"/>
<path d="M5 11.4L11.8 10.2L11.2 15.2L6.6 16.4Z" fill="#b85a2c"/>
<path d="M11.8 10.2L12.9 12.6L11.2 15.2Z" fill="#8c3e1c"/>
<path d="M4.6 9.6L1.6 9.4L4.2 11.2Z" fill="#a84e25"/>
<path d="M4.6 8.6L2 7.6L0.7 4.2L2.6 6.4L5.6 7.8Z" fill="#fff2d2"/>
<path d="M2 7.6L0.7 4.2L1.4 7.9Z" fill="#d9b874"/>
<path d="M1.4 11.8L5.2 11.1L6.1 12.7L2 13.3Z" fill="#f6cfa8"/>
<path d="M2 13.3L6.1 12.7L6.5 16L2.4 16.6Z" fill="#e2a780"/>
<circle cx="3.2" cy="14.5" r=".45" fill="#5a2a18"/><circle cx="5" cy="14.2" r=".45" fill="#5a2a18"/><circle cx="4.1" cy="16.4" r=".85" fill="none" stroke="#f3c44e" stroke-width=".5"/>
<circle cx="7.8" cy="11.8" r="1.1" fill="#fff"/><circle cx="7.5" cy="11.9" r=".62" fill="#1c120c"/><circle cx="7.3" cy="11.6" r=".22" fill="#fff"/>
</g>
<g class="bx-steam"><circle cx="1.2" cy="15" r="1"/><circle cx="1.6" cy="15.6" r=".8"/></g>
<g class="bx-dust"><circle cx="28" cy="21.6" r="1.2"/><circle cx="25" cy="22" r="1"/><circle cx="30" cy="22" r=".9"/></g>
</svg>`;

const BEAR = `<svg class="bx-svg" viewBox="0 0 32 24" aria-hidden="true">
${leg('bx-fb', 23, 3.2, 15.2, 21.3, '#4f331f', '#3b2516', '#22150c')}${leg('bx-ff', 10.4, 3.2, 15.2, 21.3, '#4f331f', '#3b2516', '#22150c')}
<path class="bx-tail" d="M29.3 10.6L31.1 11.4L30 12.9Z" fill="#5d3c25"/>
<g class="bx-body">
<path d="M9 9.8L15 6.4L23 6.9L29.4 10L27.8 12.2L18 11.4L10.6 12.8Z" fill="#9c6b45"/>
<path d="M10.6 12.8L18 11.4L27.8 12.2L29 17.2L24 18.6L13 18.6L10 16.6Z" fill="#7a4f31"/>
<path d="M27.8 12.2L29.4 10L30.6 13.6L29 17.2Z" fill="#5a3822"/>
<path d="M10 16.6L13 18.6L24 18.6L29 17.2L26 19.4L14 19.4Z" fill="#43291a"/>
<path d="M15 6.4L19.6 6.7L17.4 8.8L12 9.4Z" fill="#ad7d55"/>
</g>
${leg('bx-nb', 25, 3.6, 16, 22.4, '#6a4329', '#4d301d', '#22150c')}${leg('bx-nf', 11.8, 3.6, 16, 22.4, '#6a4329', '#4d301d', '#22150c')}
<g class="bx-head">
<path d="M9.6 6.6L10.2 3.8L12.4 4.2L12.3 7.4Z" fill="#5a3822"/>
<path d="M5 7.4L4.6 4.4L7 4L8.2 6.2Z" fill="#8a5c3a"/><path d="M5.6 6.6L5.4 5.1L6.8 4.9L7.3 6.2Z" fill="#4a2e1c"/>
<path d="M3 9L6.4 6.2L11 6.6L12.8 9.6L6 11Z" fill="#9c6b45"/>
<path d="M3 9L6 11L12.8 9.6L12.2 14.6L7.4 16L3.6 14Z" fill="#7a4f31"/>
<path d="M12.8 9.6L13.6 12L12.2 14.6Z" fill="#5a3822"/>
<path d="M0.8 11.9L4 10.8L5.4 12.4L1.6 13.4Z" fill="#dcb48c"/>
<path d="M1.6 13.4L5.4 12.4L5.8 15.2L2.2 15.6Z" fill="#bf916b"/>
<path d="M0.5 11.5L2.2 11L2.5 12.5L1 12.8Z" fill="#20130b"/>
<circle cx="7.4" cy="10.4" r=".8" fill="#1a0f08"/><circle cx="7.2" cy="10.1" r=".26" fill="#fff"/>
</g>
<g class="bx-roar"><path d="M-1.2 9.4L-3 8.2M-1.4 12.2L-3.6 12.2M-1.2 15L-3 16.2" fill="none" stroke="#ffd36b" stroke-width=".9" stroke-linecap="round"/></g>
<g class="bx-dust"><circle cx="28" cy="21.6" r="1.3"/><circle cx="25" cy="22" r="1.1"/><circle cx="30.2" cy="22" r="1"/></g>
</svg>`;

// 每張卡片的呼吸 / 甩尾節奏錯開，整面卡片牆才不會同步晃動
function phase(id) {
    let h = 0;
    for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return ((h % 1000) / 1000) * 3;
}

/** 漲跌幅超過門檻才回傳牛 / 熊的 HTML（放在 .pk-idrow 裡，站在代號左邊） */
export function beastHtml(pct, id) {
    if (!num(pct) || Math.abs(pct) < THRESHOLD) return '';
    const kind = pct > 0 ? 'bull' : 'bear';
    return `<span class="pk-beast ${kind}" data-kind="${kind}" style="--bx-d:-${phase(id).toFixed(2)}s" aria-hidden="true"><span class="bx-mv"><i class="bx-shadow"></i><span class="bx-hop"><span class="bx-flip">${kind === 'bull' ? BULL : BEAR}</span></span></span></span>`;
}

// 動作與長度（ms，需和 picks.css 的動畫秒數一致）；跑步出現機率較高
const ACTS = {
    bull: [
        ['run', 4600],
        ['run', 4600],
        ['charge', 2400],
        ['buck', 1600],
    ],
    bear: [
        ['run', 5800],
        ['run', 5800],
        ['roar', 2800],
    ],
};
const MAX_ACTIVE = 2;

/** 啟動不定時動作：每 2.5～6.5 秒挑一隻畫面上看得到、正在發呆的牛 / 熊做一個動作 */
export function initBeasts(root) {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const tick = () => {
        setTimeout(tick, 2500 + Math.random() * 4000);
        if (document.hidden || reduce?.matches) return;
        if (root.querySelectorAll('.pk-beast[data-act]').length >= MAX_ACTIVE) return;
        const vr = root.getBoundingClientRect();
        if (!vr.width || !vr.height) return; // 圖層隱藏中
        const idle = [...root.querySelectorAll('.pk-beast:not([data-act])')].filter((b) => {
            const r = b.getBoundingClientRect();
            return r.width && r.bottom > vr.top && r.top < vr.bottom && r.right > vr.left && r.left < vr.right;
        });
        if (!idle.length) return;
        const b = idle[Math.floor(Math.random() * idle.length)];
        const list = ACTS[b.dataset.kind] || [];
        const [act, ms] = list[Math.floor(Math.random() * list.length)] || [];
        if (!act) return;
        b.dataset.act = act;
        setTimeout(() => b.dataset.act === act && delete b.dataset.act, ms + 80);
    };
    setTimeout(tick, 1500);
}
