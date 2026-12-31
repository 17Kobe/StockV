/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 移植 iKDx src/components/stock/DialogPolicyResult.vue：策略結果（操作類型、回測統計、買賣規則、策略回測歷史）
// 手機照 iKDx（左統計 / 右規則、下方 5 欄歷史列表，點列可展開成本 / 持有期間）；
// 電腦（容器 ≥720px）上方改三欄、歷史表加欄位標題與「平均成本 / 持有期間」欄。
import { openView, embedView, useCss } from './shell.js';
import * as store from '../store.js';
import { esc, tn, t } from '../util.js';

useCss('./policy-result.css');

/** 買入策略顯示順序（小買 → 買 → 大買） */
const BUY_ORDER = [
    'kd_k_value',
    'kd_gold',
    'kd_turn_up',
    'rsi_over_sold',
    'rsi_turn_up',
    'rsi_w',
    'annual_fixed_date_buy',
    'monthly_fixed_date_buy',
    'ma_cross_up',
    'custom',
    'cost_down',
    'previous_buy_down',
    'kd_w',
];

/** 賣出策略顯示順序（小賣 → 賣 → 大賣） */
const SELL_ORDER = [
    'rsi_value',
    'kd_dead',
    'kd_turn_down',
    'rsi_over_bought',
    'rsi_turn_down',
    'annual_fixed_date_sell',
    'ma_cross_down',
    'custom',
    'take_profit',
    'stop_loss',
    'trailing_stop',
    'previous_sell_up',
    'earn',
    'kd_m',
    'rsi_m',
];

/** 策略理由中英對照表 */
// 自訂策略的理由尾端帶「(連續 N 週)」「(N 週內)」，拆開翻譯
const reasonText = (r) => {
    const s = REASON_MAP[r] || r;
    const m = /^(.*) \((連續 )?(\d+) 週內?\)$/.exec(s);
    return m ? `${t(m[1])} (${t(m[2] ? '連續 {n} 週' : '{n} 週內', { n: m[3] })})` : t(s);
};

const REASON_MAP = {
    kd_gold: 'KD 黃金交叉',
    kd_turn_up: 'KD 往上轉折',
    kd_w: 'KD W底',
    rsi_over_sold: 'RSI 超賣',
    rsi_turn_up: 'RSI 往上轉折',
    rsi_w: 'RSI W底',
    annual_fixed_date_buy: '每年固定日買',
    monthly_fixed_date_buy: '每月定期買',
    cost_down: '成本價未跌過',
    previous_buy_down: '前買價未跌過',
    previous_sell_up: '前賣價未漲過',
    kd_dead: 'KD 死亡交叉',
    kd_turn_down: 'KD 往下轉折',
    kd_m: 'KD M頭',
    rsi_over_bought: 'RSI 超買',
    rsi_turn_down: 'RSI 往下轉折',
    rsi_m: 'RSI M頭',
    annual_fixed_date_sell: '每年固定日賣',
    kd_k_value: 'KD K值低於',
    kd_k_value_step: '未達加碼間距',
    rsi_value: 'RSI 值高於',
    ma_cross_up: '站上均線',
    ma_cross_down: '跌破均線',
    take_profit: '停利',
    stop_loss: '停損',
    trailing_stop: '移動停利',
    custom: '自訂條件',
    latest: '現在',
};

/** 單位分數符號對照表 */
const FRACTION_MAP = { 2: '½', 3: '⅓', 4: '¼', 5: '⅕', 6: '⅙', 10: '⅒' };

// 買進策略選項對照表（與 SheetStockPolicy.vue 一致）
const buyOptions = [
    { value: 'kd_gold', label: '週 KD 黃金交叉', limit_desc: '以下' },
    { value: 'kd_w', label: '週 KD 形成 W 底', limit_desc: '個以上' },
    { value: 'previous_buy_down', label: '搭配 前買價跌超過', limit_desc: '% 以上' },
    { value: 'kd_turn_up', label: '週 KD 往上轉折', limit_desc: '以下' },
    { value: 'rsi_over_sold', label: '週 RSI 超賣', limit_desc: '以下' },
    { value: 'rsi_w', label: '週 RSI 形成 W 底', limit_desc: '個以上' },
    { value: 'rsi_turn_up', label: '週 RSI 往上轉折', limit_desc: '以下' },
    { value: 'cost_down', label: '搭配 成本價跌超過', limit_desc: '% 以上' },
    { value: 'kd_k_value', label: '週 KD 的 K 值', limit_desc: '以下' },
    { value: 'annual_fixed_date_buy', label: '每年固定日買', limit_desc: '買' },
    { value: 'monthly_fixed_date_buy', label: '每月定期買', limit_desc: '日' },
    { value: 'ma_cross_up', label: '週收盤站上均線', limit_desc: '週均線' },
];

// 賣出策略選項對照表（與 SheetStockPolicy.vue 一致）
const sellOptions = [
    { value: 'kd_dead', label: '週 KD 死亡交叉', limit_desc: '以上' },
    { value: 'rsi_over_bought', label: '週 RSI 超買', limit_desc: '以上' },
    { value: 'earn', label: '搭配 絕對正報酬', limit_desc: '% 以上' },
    { value: 'previous_sell_up', label: '搭配 前賣價漲超過', limit_desc: '% 以上' },
    { value: 'kd_turn_down', label: '週 KD 往下轉折', limit_desc: '以上' },
    { value: 'kd_m', label: '週 KD 形成 M 頭', limit_desc: '個以上' },
    { value: 'rsi_turn_down', label: '週 RSI 往下轉折', limit_desc: '以上' },
    { value: 'take_profit', label: '停利', limit_desc: '%' },
    { value: 'stop_loss', label: '停損', limit_desc: '%' },
    { value: 'trailing_stop', label: '移動停利', limit_desc: '% 回落' },
    { value: 'ma_cross_down', label: '週收盤跌破均線', limit_desc: '週均線' },
    { value: 'rsi_value', label: '週 RSI 的值', limit_desc: '以上' },
    { value: 'rsi_m', label: '週 RSI 形成 M 頭', limit_desc: '個以上' },
    { value: 'annual_fixed_date_sell', label: '每年固定日賣', limit_desc: '賣' },
];

// 賣出比例對照表
const sellRatioMap = {
    1: '全部 (100%)',
    0.5: '1/2 (50%)',
    0.33: '1/3 (33%)',
    0.25: '1/4 (25%)',
    0.2: '1/5 (20%)',
    0.16: '1/6 (16%)',
    0.1: '1/10 (10%)',
    0: '0 (0%)',
};

const OP_LABELS = {
    long: { text: '存', class: 'op-long' },
    half: { text: '半', class: 'op-half' },
    trade: { text: '差', class: 'op-trade' },
};
const OP_DESC = {
    long: '長期持有，適合 ROE 穩定成長股',
    half: '半長期持有，逢高部分獲利，適合成長不確定股',
    trade: '短線波段，追求快速獲利，適合高波動股',
};

// ===== 格式化（照 iKDx 原樣） =====

/** 拆分賣出比例：主體 / 括號 / 百分比 */
function getSellRatioParts(ratio) {
    if (ratio === null || ratio === undefined) return null;
    const text = sellRatioMap[String(ratio)] || `${Math.round(parseFloat(ratio) * 100)}%`;
    const m = text.match(/^(1\/\d{1,2}) \((\d+%)\)$/) || text.match(/^(全部) \((\d+%)\)$/) || text.match(/^(0) \((\d+%)\)$/);
    if (m) {
        return [
            { type: 'fraction', value: m[1] === '全部' ? t('全部') : m[1] },
            { type: 'paren', value: ' (' },
            { type: 'percent', value: m[2] },
            { type: 'paren', value: ')' },
        ];
    }
    return [{ type: 'percent', value: text }];
}
const PART_CLASS = { fraction: 'sell-ratio-main', paren: 'sell-ratio-paren', percent: 'sell-ratio-percent-blue' };
const sellRatioHtml = (ratio) => (getSellRatioParts(ratio) || []).map((p) => `<span class="${PART_CLASS[p.type]}">${esc(p.value)}</span>`).join('');

const findOpt = (opts, method) => (method ? opts.find((o) => o.value === method) : null);
const getBuyMethodLabel = (m) => (m ? t(findOpt(buyOptions, m)?.label || m) : '-');
const getBuyLimitDesc = (m) => t(findOpt(buyOptions, m)?.limit_desc || '');
const getSellMethodLabel = (m) => (m ? t(findOpt(sellOptions, m)?.label || m) : '-');
const getSellLimitDesc = (m) => t(findOpt(sellOptions, m)?.limit_desc || '');

// 自訂條件依 level 顯示買 / 小買、賣 / 小賣 / 大賣
const LEVEL_LABEL = { buy: '買', small_buy: '小買', sell: '賣', small_sell: '小賣', big_sell: '大賣' };
function getBuyBadgeLabel(method, item) {
    if (method === 'custom') return t(LEVEL_LABEL[item?.level] || '買');
    if (method === 'kd_w' || method === 'rsi_w') return t('大買');
    if (method === 'kd_k_value') return t('小買');
    return t('買');
}
function getSellLabel(method, item) {
    if (method === 'custom') return t(LEVEL_LABEL[item?.level] || '賣');
    if (method === 'rsi_value') return t('小賣');
    if (method === 'rsi_m') return t('大賣');
    return t('賣');
}
// 規則列的名稱與門檻：自訂條件顯示名稱、智能定投與移動停利補上額外參數
function conditionParts(it, isB) {
    if (it.method === 'custom') return { label: `${t('自訂')}：${it.name || t('未命名')}`, limit: '', desc: '' };
    let label = isB ? getBuyMethodLabel(it.method) : getSellMethodLabel(it.method);
    let desc = isB ? getBuyLimitDesc(it.method) : getSellLimitDesc(it.method);
    if (it.method === 'monthly_fixed_date_buy' && it.multiplier) label += `（${t('智能')}）`;
    if (it.method === 'trailing_stop') desc += `（${t('啟動 {n}%', { n: it.activate ?? 0 })}）`;
    return { label, limit: it.limit ?? '', desc };
}

function sortBy(list, order) {
    if (!Array.isArray(list)) return [];
    const idx = (m) => {
        const i = order.indexOf(m);
        return i === -1 ? 999 : i;
    };
    return [...list].sort((a, b) => idx(a.method) - idx(b.method));
}

/** 統計報酬率（已是百分比值） */
function formatStatsRate(rate) {
    if (rate === null || rate === undefined) return '-';
    return `${rate > 0 ? '+' : ''}${rate.toFixed(2)}%`;
}
function getReturnClass(rate) {
    if (rate === null || rate === undefined || rate === 0) return '';
    return rate > 0 ? 'positive' : 'negative';
}
function formatDisplayDate(d) {
    if (!d) return '-';
    if (d.length === 8 && !d.includes('-')) return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    return d;
}
const isBuy = (b) => b === '買' || b === '小買';
const isSell = (b) => b === '賣' || b === '小賣' || b === '大賣';
function getActionTagClass(b) {
    if (isBuy(b)) return 'action-buy';
    if (isSell(b)) return 'action-sell';
    return 'action-now';
}
/** 單位符號（2 → x2、0.5 → ½ …） */
function getUnitSymbol(unit) {
    if (unit === 2) return ' x2';
    if (unit === 3) return ' x3';
    if (unit > 0 && unit < 1) {
        const n = Math.round(1 / unit);
        if (Math.abs(unit - 1 / n) < 0.01 && FRACTION_MAP[n]) return ' ' + FRACTION_MAP[n];
        if (Math.abs(unit - 1 / n) < 0.01 && n <= 10) return ` 1/${n}`;
    }
    return '';
}
function getActionLabel(item) {
    const b = item.buy_or_sell;
    const action = t(b === '現在' ? '今' : b);
    const unitSymbol = isBuy(b) || isSell(b) ? getUnitSymbol(item.unit) : '';
    return `${action}${unitSymbol}`;
}
function getActionQty(item) {
    const b = item.buy_or_sell;
    let q = '';
    if (isBuy(b)) q = Math.round((item.number_of_buy || 0) * 100) / 100;
    else if (isSell(b) || b === '現在') q = Math.round((item.number_of_sell || 0) * 100) / 100;
    if (typeof q === 'number') q = q.toFixed(2);
    return q && q !== '0.00' ? `(${q})` : '';
}
function formatItemReturn(rate) {
    if (rate === null || rate === undefined) return '';
    return `${Number((rate * 100).toFixed(1))}%`;
}
function getReturnColorClass(rate) {
    if (rate === null || rate === undefined) return '';
    return rate < 0 ? 'return-negative' : 'return-positive';
}
/** 價格：1000 以上不要小數點，以下保留 2 位 */
function formatPrice(price) {
    if (price === null || price === undefined || price === '-') return '-';
    const n = parseFloat(price);
    if (isNaN(n)) return '-';
    if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    return n.toFixed(2);
}
/** 理由陣列轉中文（多個理由換行，rsi_m 排最前） */
function formatReasonTags(reason) {
    if (!reason) return '-';
    if (Array.isArray(reason)) {
        if (!reason.length) return '-';
        const sorted = reason.includes('rsi_m') ? ['rsi_m', ...reason.filter((r) => r !== 'rsi_m')] : reason;
        return sorted.map(reasonText).join('\n');
    }
    return reasonText(reason);
}
/** 天數 → 年 + 月 + 天 */
function formatPeriod(days) {
    if (days === null || days === undefined) return '-';
    const years = Math.floor(days / 365);
    const remaining = days % 365;
    const months = Math.floor(remaining / 30);
    const restDays = remaining % 30;
    let r = '';
    if (years > 0) r += t('{n}年', { n: years });
    if (months > 0) r += t('{n}月', { n: months });
    if (restDays > 0 || (years === 0 && months === 0)) r += t('{n}天', { n: restDays });
    return r;
}
function formatAnnualCount(c) {
    if (c === null || c === undefined || c === 0) return '-';
    return t('{n} 次/年', { n: Number(c).toFixed(2) });
}

// iKDx DecimalText（shrink-decimal=false、shrink-unit）：把尾端的 % / 萬 縮小
const DECIMAL_PATTERN = /^(.*?\d)(\.\d+)(.*)$/s;
const UNIT_PATTERN = /^(.*\d)(\D*)$/s;
const UNIT_CHARS = /([%萬]+)/;
function decimalText(text) {
    const raw = text === null || text === undefined ? '' : String(text);
    let int = raw;
    let dec = '';
    let tail = '';
    const d = DECIMAL_PATTERN.exec(raw);
    const u = d ? null : UNIT_PATTERN.exec(raw);
    if (d) [, int, dec, tail] = d;
    else if (u) [, int, tail] = u;
    const tailHtml = tail
        .split(UNIT_CHARS)
        .filter(Boolean)
        .map((t) => (UNIT_CHARS.test(t) ? `<span class="decimal-text__unit">${esc(t)}</span>` : esc(t)))
        .join('');
    return `<span class="decimal-text">${esc(int)}${dec ? `<span>${esc(dec)}</span>` : ''}${tailHtml}</span>`;
}

const ymdToDate = (s) => (s && /^\d{8}$/.test(s) ? new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) : null);
/** 這筆的計算區間天數（date_of_first_buy：首買日；部分賣出後改從前一筆賣出日起算） */
function holdDays(item) {
    const a = ymdToDate(item.date_of_first_buy);
    const b = ymdToDate(item.date);
    return a && b ? Math.round((b - a) / 864e5) : null;
}
/** 這筆賣出（或「現在」）的平均單位成本 */
function avgCost(item) {
    const n = item.number_of_sell;
    return item.total_unit_cost && n ? item.total_unit_cost / n : null;
}

// ===== 畫面 =====

function statsHtml(st) {
    if (!st) return '';
    const rate = (label, v) =>
        `<div class="stats-row"><span class="stats-label">${label}</span><span class="stats-value ${getReturnClass(v)}">${decimalText(formatStatsRate(v))}</span></div>`;
    const plain = (label, v) => `<div class="stats-row"><span class="stats-label">${label}</span><span class="stats-value">${esc(v)}</span></div>`;
    return `<div class="policy-stats-info">
        ${plain(t('期間'), formatPeriod(st.tradingPeriodDays))}
        ${rate(t('累積報酬率'), st.totalReturn)}
        ${rate(t('年化報酬率'), st.cagr)}
        ${rate(t('單位報酬率'), st.unitReturn)}
        ${rate(t('最佳報酬率'), st.bestReturn)}
        ${rate(t('最差報酬率'), st.worstReturn)}
        ${plain(t('年化買進次數'), formatAnnualCount(st.annualBuyCount))}
        ${plain(t('年化賣出次數'), formatAnnualCount(st.annualSellCount))}
        ${plain(t('計入「現在」'), st.includeNow ? t('是') : t('否'))}
    </div>`;
}

function conditionGroupHtml(kind, list) {
    const isB = kind === 'buy';
    const rows = list
        .map(
            (it) => `<div class="condition-row">
            <span class="condition-badge ${kind}">${isB ? getBuyBadgeLabel(it.method, it) : getSellLabel(it.method, it)}</span>
            <span class="condition-label">${esc(conditionParts(it, isB).label)}</span>
            <span class="condition-limit">${esc(conditionParts(it, isB).limit)}</span>
            <span class="condition-desc">${esc(conditionParts(it, isB).desc)}</span>
        </div>`
        )
        .join('');
    return `<div class="condition-group ${kind}">
        <div class="condition-title ${kind}">${isB ? t('買入策略') : t('賣出策略')}</div>
        ${list.length ? `<div>${rows}</div>` : `<div class="condition-empty">${t('無')}</div>`}
    </div>`;
}

function historyHtml(history, openSet) {
    const head = `<div class="history-row history-head">
        <span class="history-col">${t('日期')}</span><span class="history-col">${t('動作')}</span><span class="history-col">${t('價格')}</span>
        <span class="history-col">${t('報酬率')}</span><span class="history-col history-col-extra">${t('平均成本')}</span>
        <span class="history-col history-col-extra">${t('區間')}</span><span class="history-col">${t('理由')}</span>
    </div>`;
    if (!history.length) return `${head}<div class="no-history">${t('暫無策略回測紀錄')}</div>`;
    const rows = history
        .map((item, i) => {
            const tag = getActionTagClass(item.buy_or_sell);
            const cost = avgCost(item);
            const days = holdDays(item);
            const hasDetail = cost !== null || days !== null;
            const key = `${item.date}|${item.buy_or_sell}`;
            const open = hasDetail && openSet.has(key);
            const detail = hasDetail
                ? `<div class="history-detail${open ? ' open' : ''}">
                    ${days !== null ? `<span>${t('區間 <b>{from}</b> 起 <b>{period}</b>', { from: esc(formatDisplayDate(item.date_of_first_buy)), period: esc(formatPeriod(days)) })}</span>` : ''}
                    ${cost !== null ? `<span>${t('平均成本 <b>{v}</b>', { v: esc(formatPrice(cost)) })}</span>` : ''}
                    ${item.number_of_sell ? `<span>${t(item.buy_or_sell === '現在' ? '持有單位 <b>{v}</b>' : '賣出單位 <b>{v}</b>', { v: esc(Math.round(item.number_of_sell * 100) / 100) })}</span>` : ''}
                  </div>`
                : '';
            return `<div class="history-row${i % 2 === 0 ? ' row-even' : ''}${hasDetail ? ' has-detail' : ''}${open ? ' open' : ''}" data-key="${esc(key)}">
                <span class="history-col history-col-date">${esc(formatDisplayDate(item.date))}</span>
                <span class="history-col history-col-action ${tag}"><span class="action-label">${esc(getActionLabel(item))}</span><span class="action-qty">${esc(getActionQty(item))}</span></span>
                <span class="history-col history-col-price">${esc(formatPrice(item.price))}</span>
                <span class="history-col history-col-return ${getReturnColorClass(item.rate_of_return)}">${decimalText(formatItemReturn(item.rate_of_return))}</span>
                <span class="history-col history-col-extra history-col-cost">${cost !== null ? esc(formatPrice(cost)) : ''}</span>
                <span class="history-col history-col-extra history-col-hold">${days !== null ? esc(formatPeriod(days)) : ''}</span>
                <span class="history-col history-col-reason ${tag}">${esc(formatReasonTags(item.reason))}</span>
            </div>${detail}`;
        })
        .join('');
    return head + rows;
}

function render(body, api, stockId, opts = {}) {
    const root = document.createElement('div');
    root.className = 'scrollable-content ikx-pr';
    body.appendChild(root);
    const openSet = new Set();
    let sig = '';

    const getStock = () => store.get(stockId) || opts.stock || { id: stockId, name: stockId };

    function draw(force) {
        const s = getStock();
        const policy = s.policy || {};
        const history = policy.history || [];
        const settings = policy.settings || {};
        // StockName（視窗）傳 stats || {}；StockDetail（嵌入）傳 stats || null
        const stats = policy.stats || (api.embedded ? null : {});
        const operationType = settings.operationType || '';
        const next = JSON.stringify([s.name, settings, stats, history.length, history[0], history.at(-1)]);
        if (!force && next === sig) return;
        sig = next;

        api.setTitle(`${esc(tn(s.name || stockId))} - ${t('策略')}`);
        const op = !operationType || operationType === 'none' ? null : OP_LABELS[operationType] || null;
        root.innerHTML = `<div class="policy-summary-section policy-summary-split">
            <div class="policy-summary-left">
                <div class="policy-op">
                    <div class="operation-badge-display ${op?.class || ''}">${t(op?.text || '無')}</div>
                    <div class="operation-description">${t(OP_DESC[operationType] || '尚未設定操作策略')}</div>
                </div>
                ${statsHtml(stats)}
            </div>
            <div class="policy-summary-right">
                <div class="sell-ratio-block">
                    <div class="sell-ratio-title">${t('賣出比例')}</div>
                    <div class="sell-ratio-row"><span class="sell-ratio-label">${t('首次訊號')}</span><span class="sell-ratio-value">${sellRatioHtml(settings.sell1_ratio)}</span></div>
                    <div class="sell-ratio-row"><span class="sell-ratio-label">${t('再次訊號')}</span><span class="sell-ratio-value">${sellRatioHtml(settings.sell2_ratio)}</span></div>
                </div>
                <div class="policy-conditions">
                    ${conditionGroupHtml('buy', sortBy(settings.buy, BUY_ORDER))}
                    ${conditionGroupHtml('sell', sortBy(settings.sell, SELL_ORDER))}
                </div>
            </div>
        </div>
        <div class="policy-history-section">
            <div class="history-header">
                <span class="history-title">${t('策略回測歷史')}</span>
                <span class="history-count">${t('{n} 筆', { n: history.length })}</span>
            </div>
            <div class="history-list">${historyHtml(history, openSet)}</div>
        </div>`;
    }

    // 點歷史列：展開 / 收合區間、平均成本、單位數（手機；電腦版這些在欄位裡）
    root.addEventListener('click', (e) => {
        const row = e.target.closest('.history-row.has-detail');
        if (!row) return;
        const key = row.dataset.key;
        const detail = row.nextElementSibling;
        const open = !openSet.has(key);
        if (open) openSet.add(key);
        else openSet.delete(key);
        row.classList.toggle('open', open);
        if (detail?.classList.contains('history-detail')) detail.classList.toggle('open', open);
    });

    draw(true);
    let raf = 0;
    const off = store.on((id) => {
        if (id && id !== stockId) return;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => draw(false));
    });
    return () => {
        cancelAnimationFrame(raf);
        off();
    };
}

/** 開成視窗（iKDx StockName 點「策略」開的 Dialog） */
export function open(stockId, opts = {}) {
    const s = store.get(stockId) || opts.stock;
    const api = openView({
        title: `${tn(s?.name || stockId)} - ${t('策略')}`,
        variant: 'dialog',
        size: 'lg',
        render: (body, a) => render(body, a, stockId, opts),
        onClose: opts.onClose,
    });
    api.el.querySelector('.ikx-box')?.classList.add('dialog-policy-result');
    return api;
}

/** 嵌入（個股詳情頁「策略回測」分頁），沒有標題列也不自己捲動 */
export function mount(container, stockId, opts = {}) {
    return embedView(container, { render: (body, api) => render(body, api, stockId, opts) });
}
