/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 週線小圖（KD / RSI / K 線）的點擊提示框，照 iKDx（ChartKdj / ChartRsi / ChartK 的 external tooltip）：
//  日期(星期)、數值、股價、策略標籤。點圖上任一處 → 抓最近的那一週；提示框掛在 body、z-index 最高，不會被卡片上的 EPS / 本益比 / ROE / 殖利率 標籤蓋住。
//  卡片上的小圖：點右下角的「K: D:」「RSI:」「MA60 收」文字才開大圖對話框（labelHit），其它地方只出提示框；對話框裡的圖也一樣。
import { rowsOf, limitOf } from './charts.js';
import { esc, num, t } from './util.js';

const KD = { k: '#4286f5', d: '#e75c9a' };
const RED = '#ee3333',
    GREEN = '#01aa00',
    GRAY = '#999';
// 策略原因的簡稱與顏色（同 iKDx getReasonDisplay）
const REASON = {
    kd_gold: ['KD黃金', RED],
    kd_dead: ['KD死亡', GREEN],
    kd_w: ['KD W底', RED],
    kd_m: ['KD M頭', GREEN],
    kd_turn_up: ['KD上折', GREEN],
    kd_turn_down: ['KD下折', RED],
    rsi_over_sold: ['RSI超賣', RED],
    rsi_over_bought: ['RSI超買', GREEN],
    rsi_turn_up: ['RSI上折', GREEN],
    rsi_turn_down: ['RSI下折', RED],
    cost_down: ['成本未跌過', GRAY],
    previous_buy_down: ['前買未跌過', GRAY],
    previous_sell_up: ['前賣未漲過', GRAY],
    no_position: ['無持倉', GRAY],
    earn: ['絕對正報酬', GRAY],
    annual_fixed_date_buy: ['每年固定日買', RED],
    monthly_fixed_date_buy: ['每月定期買', RED],
    annual_fixed_date_sell: ['每年固定日賣', GREEN],
    removed_by_ratio: ['賣出比例0', GRAY],
    kd_k_value: ['K值低於', RED],
    rsi_value: ['RSI值高於', GREEN],
    rsi_m: ['RSI M頭', GREEN],
    rsi_w: ['RSI W底', RED],
    kd_k_value_step: ['未達加碼間距', GRAY],
    ma_cross_up: ['站上均線', RED],
    ma_cross_down: ['跌破均線', GREEN],
    take_profit: ['停利', GREEN],
    stop_loss: ['停損', GREEN],
    trailing_stop: ['移動停利', GREEN],
    custom: ['自訂條件', GRAY],
};
const KIND = { kd: 'kd', rsi: 'rsi', kline: 'k' };

const ymdOf = (v) => String(v).replace(/\D/g, '').slice(0, 8);
const f2 = (v) => (num(v) ? v.toFixed(2) : '-');
const fmtP = (v) => (!num(v) ? '' : Math.abs(v) >= 1000 ? String(Math.round(v)) : String(Math.round(v * 100) / 100));
function dateLine(ymd) {
    const y = +ymd.slice(0, 4),
        m = +ymd.slice(4, 6),
        d = +ymd.slice(6, 8);
    return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}(${I18n.weekday(new Date(y, m - 1, d).getDay())})`;
}

// 同一週的策略訊號（date 對得上才算，同 iKDx：找同一天的 policySignals）
function reasonsAt(s, ymd) {
    const out = [];
    let cancelTarget = null;
    for (const sig of s.policy?.rawHistory || []) {
        if (ymdOf(sig.date) !== ymd) continue;
        const any = sig.is_buy || sig.is_sell || sig.is_small_buy || sig.is_small_sell || sig.is_big_sell || sig.is_small_buy_cancel;
        if (!any || !Array.isArray(sig.reason)) continue;
        for (const r of sig.reason) if (!out.includes(r)) out.push(r);
        if (sig.is_small_buy_cancel && sig.k_step_target != null) cancelTarget = sig.k_step_target;
    }
    return { out, cancelTarget };
}
function reasonHtml(s, ymd) {
    const { out, cancelTarget } = reasonsAt(s, ymd);
    if (!out.length) return '';
    const tags = out
        .map((r) => {
            const [text, bg] = REASON[r] || [typeof r === 'string' ? r : JSON.stringify(r), GRAY];
            return `<span class="tg" style="background:${bg}">${esc(t(text))}</span>`;
        })
        .join(' ');
    return `<div class="rs">${t('策略')}: ${tags}</div>${cancelTarget != null ? `<div class="nt">${esc(t('小買採階梯加碼，K 需低於 {n} 才會再次觸發', { n: cancelTarget }))}</div>` : ''}`;
}
const closeOf = (s, ymd) => s.data?.weekly?.find((r) => ymdOf(r[0]) === ymd)?.[4];
const byDate = (arr, ymd) => (arr || []).find((r) => ymdOf(r[0]) === ymd);

function contentHtml(s, kind, r) {
    const ymd = ymdOf(r[0]);
    const head = `<div class="dt">${dateLine(ymd)}</div>`;
    if (kind === 'kd') {
        const px = closeOf(s, ymd);
        return `${head}<div><b style="color:${KD.k}">K: ${f2(r[1])}</b><b style="color:${KD.d};margin-left:8px">D: ${f2(r[2])}</b></div>${
            num(px) ? `<div>${t('股價')}: <b style="color:var(--ct-px)">${fmtP(px)}</b></div>` : ''
        }${reasonHtml(s, ymd)}`;
    }
    if (kind === 'rsi') {
        const hi = limitOf(s.policy?.settings?.sell, 'rsi_over_bought', 70);
        const lo = limitOf(s.policy?.settings?.buy, 'rsi_over_sold', 30);
        const [st, c] = r[1] > hi ? [t('超買'), '#e74c3c'] : r[1] < lo ? [t('超賣'), '#27ae60'] : [t('正常'), 'var(--ct-norm)'];
        return `${head}<div><b style="color:#1abc9c">RSI: ${f2(r[1])}</b></div><div>${t('狀態')}: <b style="color:${c}">${st}</b></div>${reasonHtml(s, ymd)}`;
    }
    const all = s.data?.weekly || [];
    const i = all.findIndex((x) => ymdOf(x[0]) === ymd);
    const prev = i > 0 ? all[i - 1][4] : null;
    const chg = num(prev) ? r[4] - prev : 0;
    const cc = chg >= 0 ? '#e74c3c' : '#27ae60';
    const bb = byDate(s.data?.weeklyBollinger, ymd);
    const ma = byDate(s.data?.weeklyMA60, ymd);
    const BL = 'rgba(66,134,245,.9)';
    return `${head}<div class="ln">${t('開')}: <b>${f2(r[1])}</b></div><div class="ln">${t('高')}: <b style="color:#e74c3c">${f2(r[2])}</b></div><div class="ln">${t('低')}: <b style="color:#27ae60">${f2(r[3])}</b></div>
      <div class="ln">${t('收')}: <b style="color:${cc}">${f2(r[4])}</b> <small style="color:${cc}">(${chg >= 0 ? '+' : ''}${chg.toFixed(2)})</small></div>${
          bb
              ? `<div class="bb"><div class="ln">${t('布林通道上軌')}: <b style="color:${BL}">${f2(bb[1])}</b></div><div class="ln">${t('布林通道中軌(MA20)')}: <b style="color:${BL}">${f2(bb[2])}</b></div><div class="ln">${t('布林通道下軌')}: <b style="color:${BL}">${f2(bb[3])}</b></div></div>`
              : ''
      }${ma ? `<div>MA60: <b style="color:rgba(230,126,34,.95)">${f2(ma[1])}</b></div>` : ''}`;
}

/* ================= 提示框本體 ================= */
let tipEl = null,
    anchor = null, // 提示框對應的 svg（被重畫掉就收起來）
    line = null,
    watch = 0;

function ensure() {
    if (tipEl) return tipEl;
    tipEl = document.createElement('div');
    tipEl.className = 'pk-ctip';
    document.body.appendChild(tipEl);
    // 點圖以外的地方、捲動、縮放、按鍵都收起來（點圖本身由 click 換成新的那一週）
    document.addEventListener('pointerdown', (e) => !e.target.closest?.('svg.pk-svg') && hideChartTip(), true);
    document.addEventListener('scroll', hideChartTip, true);
    document.addEventListener('wheel', hideChartTip, { passive: true });
    document.addEventListener('touchmove', hideChartTip, { passive: true });
    document.addEventListener('keydown', hideChartTip);
    window.addEventListener('resize', hideChartTip);
    return tipEl;
}

export function hideChartTip() {
    if (tipEl) tipEl.classList.remove('on');
    line?.remove();
    line = anchor = null;
    clearInterval(watch);
}

/** 點到右下角「K: D:」那串文字（含周圍一點點）→ true，呼叫端改開大圖對話框 */
export function labelHit(e, svg) {
    const lb = svg.querySelector('.pk-lbl');
    if (!lb) return false;
    const r = lb.getBoundingClientRect();
    const pad = 6;
    return e.clientX >= r.left - pad && e.clientX <= r.right + pad && e.clientY >= r.top - pad && e.clientY <= r.bottom + pad;
}

/** 在點到的 svg 圖上顯示最近一週的提示框 */
export function showChartTip(e, svg, s) {
    const kind = KIND[[...svg.classList].find((c) => c in KIND)];
    if (!kind) throw new Error(`showChartTip: svg has no chart kind class (class="${svg.getAttribute('class')}")`);
    const n = +svg.dataset.n,
        ix = +svg.dataset.ix,
        w = +svg.dataset.w;
    if (!(n >= 2) || !(w > 0)) throw new Error(`showChartTip: svg missing data-n/data-w (n=${svg.dataset.n}, w=${svg.dataset.w})`);
    const rows = rowsOf(s, kind, n);
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * w) / rect.width;
    // data-off：大卡片的 KD / RSI 對齊 K 線的時間軸，第一筆資料不一定在最左邊的格位（wide-charts.js）
    const off = +svg.dataset.off || 0;
    const i = Math.max(0, Math.min(rows.length - 1, Math.round((px - 6) / ix) - off));
    const r = rows[i];
    if (!r) return;

    // 選中那週的垂直虛線
    hideChartTip();
    const x = 6 + (i + off) * ix;
    line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    const h = +svg.getAttribute('height');
    line.setAttribute('x1', x.toFixed(1));
    line.setAttribute('x2', x.toFixed(1));
    line.setAttribute('y1', 0);
    line.setAttribute('y2', h);
    line.setAttribute('stroke', 'rgba(120,120,120,.75)');
    line.setAttribute('stroke-dasharray', '4 3');
    line.setAttribute('pointer-events', 'none');
    svg.appendChild(line);
    anchor = svg;

    const el = ensure();
    el.innerHTML = contentHtml(s, kind, r);
    // 先量尺寸再定位：預設在點擊處右下，超出就翻到左 / 上（同 iKDx positionTooltip）
    el.style.left = '0px';
    el.style.top = '0px';
    el.classList.add('on');
    const tw = el.offsetWidth,
        th = el.offsetHeight;
    let left = e.clientX + 10,
        top = e.clientY + 10;
    if (left + tw > innerWidth - 10) left = e.clientX - tw - 10;
    if (top + th > innerHeight - 10) top = e.clientY - th - 10;
    el.style.left = `${Math.max(10, left)}px`;
    el.style.top = `${Math.max(10, top)}px`;
    clearInterval(watch);
    watch = setInterval(() => anchor && !anchor.isConnected && hideChartTip(), 400);
}
