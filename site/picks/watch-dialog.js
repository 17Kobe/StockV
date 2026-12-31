/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 自選分頁上方摘要卡點開的推薦對話框（移植 iKDx Profit.vue 的 showRecommendedDialog）：
//  - 全部：📊 今日漲跌幅排行（點個股 → 個股詳情）
//  - 長期：🔭 長期展望推薦（點個股 → 個股詳情的「未來展望」分頁，對應 iKDx 的 DialogOutlook）
//  - 左側：📈 左側交易推薦（K 值量規、跌勢標籤、分數算式）
import { useCss } from './views/shell.js';
import { esc, t, tn, logoSvg, signalText } from './util.js';
import { open } from './profit-dialogs.js';
import { isUS } from './data.js';
import { recommendList, LONG_TERM_YEARS_AHEAD } from './watch.js';
import { dec } from './profit-table.js';

useCss('../profit.css?v=20261230b');

const TITLE = { all: '📊 今日漲跌幅排行', left: '📈 左側交易推薦（低點買入）', long: '🔭 長期展望推薦（目標價漲幅）' };
const EMPTY = { all: '今日自選清單無漲跌異動', left: '目前無符合低點條件的股票', long: '自選清單中暫無可評估的長期展望股票' };
const DROP_CLS = { 第二波大跌: 'drop-second-wave-big', 第二波中跌: 'drop-second-wave-med', 第二波小跌: 'drop-second-wave', 大跌: 'drop-very-large', 中跌: 'drop-large', 小跌: 'drop-medium' };
const rankCls = (n) => ['', 'rank-gold', 'rank-silver', 'rank-bronze'][n] || '';
function chipCls(type) {
    if (type === 'crypto') return 'bg-crypto';
    if (type === 'fund') return 'bg-fund';
    if (isUS(type)) return 'bg-us-stock';
    if (type === 'currency') return 'bg-currency';
    if (type === 'index') return 'bg-default';
    return 'bg-tw-stock';
}
const price = (v) => (typeof v === 'number' && !Number.isNaN(v) ? v.toLocaleString('zh-TW', { maximumFractionDigits: 2 }) : '-');
// 長期的 upside 是小數（1.2 = +120%）；全部的 changePercent 是百分比數字（1.54 = +1.54%）
const upText = (pct) => `${pct >= 0 ? '+' : '-'}${Math.abs(pct).toFixed(1)}%`;
// K 值量規：K ≤ 10 紅、≤ 20 橘、其他綠，長度 = K / 門檻
function kFill(k, th) {
    const bg = k <= 10 ? '#ee3333' : k <= 20 ? '#f97316' : '#22c55e';
    return `width:${Math.max(0, Math.min(k / th, 1)) * 100}%;background:${bg}`;
}
function nameChip(r) {
    return `<div class="rec-name-chip ${chipCls(r.type)}"><span class="rec-logo">${logoSvg(r.id, r.type, tn(r.name || '').slice(0, 2))}</span><span class="rec-name-text">${esc(tn(r.name))}</span></div>`;
}
function card(r, i, mode) {
    const n = i + 1;
    let mid, right;
    if (mode === 'left') {
        const d = r.leftDetail;
        const b = d.breakdown;
        const extra = [
            b.mediumDropBonus > 0 ? `｜${t('中跌')} +${b.mediumDropBonus}` : '',
            b.bigDropBonus > 0 ? `｜${t('大跌')} +${b.bigDropBonus}` : '',
            b.secondWaveBonus > 0 ? `｜${t('二波')} +${b.secondWaveBonus}` : '',
            d.priceDrop > 0 ? `｜${t('跌幅')} ${dec(`${d.priceDrop.toFixed(1)}%`, false, true)}` : '',
        ].join('');
        mid = `<div class="rec-metrics"><span class="rec-drop-tag ${DROP_CLS[d.dropType] || 'drop-medium'}">${esc(t(d.dropType))}</span>
          <div class="rec-k-gauge-wrap"><span class="rec-k-label">K</span><div class="rec-k-track"><div class="rec-k-fill" style="${kFill(d.k, d.th)}"></div></div><span class="rec-k-value">${d.k.toFixed(1)}/${d.th}</span></div></div>
          <div class="rec-formula-detail">${t('基礎')} ${d.th}−${d.k.toFixed(1)}=${b.baseScore}${extra}</div>`;
        right = `<span class="rec-score-num">${r.leftScore}</span><span class="rec-score-label">${t('分')}</span>`;
    } else if (mode === 'long') {
        mid = `<div class="rec-metrics"><span class="rec-drop-tag drop-medium">${r.targetYear} ${t('目標')}</span>
          <span class="rec-long-prices">${t('現價')} ${price(r.lastPrice)}<span class="rec-long-arrow">→</span>${t('中位')} <b>${price(r.targetMid)}</b></span></div>
          <div class="rec-formula-detail">${t('區間')} ${price(r.targetLow)}~${price(r.targetHigh)}${r.targetPe ? `｜P/E ${esc(r.targetPe)}` : ''}${r.targetEps ? `｜EPS ${esc(r.targetEps)}` : ''}</div>`;
        right = `<span class="rec-score-num rec-upside-num${r.upside < 0 ? ' is-down' : ''}">${dec(upText(r.upside * 100), false, true)}</span><span class="rec-score-label">${t('預期漲幅')}</span>`;
    } else {
        const d = String(r.s.lastPriceDate || '');
        const date = /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d;
        mid = `<div class="rec-formula-detail">${t('現價')} ${price(r.lastPrice)}${date ? `｜${esc(date)}` : ''}${r.s.signalBadge ? `｜${t('訊號')} ${esc(signalText(r.s.signalBadge))}` : ''}</div>`;
        right = `<span class="rec-score-num rec-upside-num${r.changePercent < 0 ? ' is-down' : ''}">${dec(upText(r.changePercent), false, true)}</span><span class="rec-score-label">${t(r.changePercent >= 0 ? '今日上漲' : '今日下跌')}</span>`;
    }
    const click = mode !== 'left';
    return `<div class="rec-card${click ? ' rec-card--clickable' : ''}"${click ? ` data-rid="${esc(r.id)}" role="button" tabindex="0"` : ''}><div class="rec-rank-badge ${rankCls(n)}">${n}</div><div class="rec-main">${nameChip(r)}${mid}</div><div class="rec-score-col">${right}</div></div>`;
}
const FORMULA = {
    left: `<div class="rec-kd-formula-title">📐 ${t('評分公式')}</div><div class="rec-kd-formula-body">${t('<b>小跌</b>：K<span class="formula-note">*</span> ≤ 閾值（預設 30）<br><b>中跌</b>：K<span class="formula-note">*</span> ≤ 閾值×⅔ 或跌幅 ≥ 20%<br><b>大跌</b>：K<span class="formula-note">*</span> ≤ 閾值×⅓ 或跌幅 ≥ 35%<br><b>第二波</b>：前低 → 回升 → 再跌破閾值<br>基礎分 = 閾值 − K<span class="formula-note">*</span>｜中跌 +20｜大跌 +10｜二波 +15<br><span class="formula-remark">*K 代表週線 KD 指標的 K 值</span>')}</div>`,
    long: `<div class="rec-kd-formula-title">📐 ${t('排名方式')}</div><div class="rec-kd-formula-body">${t('僅納入自選清單中有「未來展望」的股票。<br>目標年度 = 今年 + {n} 年（該年無資料則往前取最近一年，不早於今年）。<br>預期漲幅 = 目標年度股價中位數 ÷ 現價 − 1，漲幅最大者排第一。<br>點選個股可查看完整未來展望。<br><span class="formula-remark">*預估值為 AI 整理，非正式預測，不構成投資建議</span>', { n: LONG_TERM_YEARS_AHEAD })}</div>`,
    all: `<div class="rec-kd-formula-title">📐 ${t('排名方式')}</div><div class="rec-kd-formula-body">${t('依自選清單「今日漲跌幅」的絕對值由大到小排名（不含加密貨幣、匯率與指數）。<br>點選個股可前往個股頁。')}</div>`,
};

/**
 * @param {object[]} rows watch.buildRows 的結果
 * @param {'all'|'long'|'left'} mode
 * @param {(row:object, mode:string) => void} onPick 點了某支股票（全部 / 長期）
 */
export function recommendDialog(rows, mode, onPick) {
    const list = recommendList(rows, mode);
    // 電腦版：清單排成兩欄、說明放右側，10～15 名一個畫面看完
    const api = open(
        t(TITLE[mode]),
        680,
        (body) => {
            body.innerHTML = `<div class="pf-dbody rec-body"><div class="rec-l">${list.length ? '' : `<div class="pf-nodata">${t(EMPTY[mode])}</div>`}<div class="rec-list-scroll">${list.map((r, i) => card(r, i, mode)).join('')}</div></div><div class="rec-kd-formula">${FORMULA[mode]}</div></div>`;
            const pick = (e) => {
                const c = e.target.closest('[data-rid]');
                if (!c) return;
                const r = list.find((x) => x.id === c.dataset.rid);
                if (!r) return;
                api.close();
                onPick(r, mode);
            };
            body.addEventListener('click', pick);
            body.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-rid]') && (e.preventDefault(), pick(e)));
        },
        '',
        list.length > 1 ? 1320 : 680,
    );
    return api;
}
