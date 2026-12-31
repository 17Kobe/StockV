/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 移植 iKDx SheetStockTrade.vue（交易記錄 / 設定成本）
// 手機（pointer: coarse）照 iKDx 用自製數字鍵盤輸入；電腦（pointer: fine）直接在欄位打字。
// 容器 ≥720px 時買進、賣出兩欄並排。存檔走 store.setTrade（會用 calc-trade-worker 重算 holdingStats）。
import { useCss, openView, embedView, confirmBox, actionSheet } from './shell.js';
import { toast, esc, isDark, tn, t } from '../util.js';
import * as store from '../store.js';
import { createRateLookup } from '../workers/utils/exchange-rate.js';

useCss('./trade.css');

const MAX_HISTORY = 10;
const KB_MAXLENGTH = 10;
const coarseMq = matchMedia('(pointer: coarse)');
const isTouch = () => coarseMq.matches;
const pad = (n) => String(n).padStart(2, '0');
const clone = (o) => JSON.parse(JSON.stringify(o));
// 支援小數股數；四捨五入到 6 位消除浮點誤差
const roundShares = (n) => parseFloat(Number(n).toFixed(6));
const normDate = (s) => String(s || '').replace(/-/g, '');
const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
function parseDate(s) {
    const t = normDate(s);
    if (!/^\d{8}$/.test(t)) return null;
    const d = new Date(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8));
    return isNaN(d.getTime()) ? null : d;
}
/** YYYY/MM/DD(週) */
function formatTradeDate(s) {
    const d = parseDate(s);
    if (!d) return '';
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}(${I18n.weekday(d.getDay())})`;
}
const loc = (v) => Number(v || 0).toLocaleString();

const ICON_CAL =
    '<svg class="date-icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
const ICON_EDIT =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="M17.6 3.4a1.9 1.9 0 0 1 2.7 2.7L12 14.4 8.6 15.4l1-3.4z"/></svg>';
const ICON_DOC =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>';
const ICON_DEL =
    '<svg viewBox="0 0 32 22" width="30" height="20" fill="currentColor"><path d="M28.016 0A3.991 3.991 0 0132 3.987v14.026c0 2.2-1.787 3.987-3.98 3.987H10.382c-.509 0-.996-.206-1.374-.585L.89 13.09C.33 12.62 0 11.84 0 11.006c0-.86.325-1.62.887-2.08L9.01.585A1.936 1.936 0 0110.383 0zm0 1.947H10.368L2.24 10.28c-.224.226-.312.432-.312.73 0 .287.094.51.312.729l8.128 8.333h17.648a2.041 2.041 0 002.037-2.04V3.987c0-1.127-.915-2.04-2.037-2.04zM23.028 5.3a.976.976 0 011.414 1.377L20.82 10.4l3.63 3.72a.976.976 0 01-1.4 1.364l-3.627-3.72-3.646 3.738a.976.976 0 01-1.398-1.364l3.649-3.738-3.635-3.724a.976.976 0 011.4-1.364l3.626 3.721z"/></svg>';
const ICON_CHECK =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5l3 3 6-7"/></svg>';

export function open(stockId, opts = {}) {
    const s = store.get(stockId);
    return openView({
        variant: 'sheet',
        size: 'lg',
        title: s ? `${tn(s.name)}(${s.id}) ${t('設定成本')}` : t('設定成本'),
        render: (body, api) => render(body, api, stockId, opts),
        onClose: opts.onClose,
    });
}

export function mount(container, stockId, opts = {}) {
    return embedView(container, { render: (body, api) => render(body, api, stockId, opts) });
}

function render(body, api, stockId) {
    const stock = store.get(stockId);
    if (!stock) {
        body.innerHTML = `<div class="no-data" style="padding:24px">${esc(t('找不到這支股票'))}</div>`;
        return;
    }
    const currency = stock.currency || 'TWD';
    const root = document.createElement('div');
    root.className = `ikx-trade sheet-content${isDark() ? ' dark' : ''}${api.embedded ? ' embedded' : ''}`;
    body.appendChild(root);

    // ===== 狀態 =====
    let buy = [];
    let sell = [];
    const sellForm = { price: '', shares: 0 };
    let sellSources = [];
    let lastAddedBuyId = null;
    // 本次開啟期間新增的買進記錄初始值（id → {price, shares, date}），用來判斷是否被修改過
    const newBuyBaseline = new Map();
    let historyStack = [];
    let lastKeyboardBlurAt = 0;
    // 目前輸入中的欄位（手機：數字鍵盤目標；電腦：focus 中的欄位）
    const kb = { show: false, type: '', index: -1, field: '', value: '', selected: false, snap: null, orig: '' };
    let kbEl = null;
    let calcEl = null;
    let dateEl = null;
    let saveChain = Promise.resolve();
    let disposed = false;

    // ===== 買進 / 賣出計算 =====
    const sortedBuyForSource = () =>
        buy.map((item, idx) => ({ ...item, _originIndex: idx })).sort((a, b) => normDate(a.date).localeCompare(normDate(b.date)));
    const totalBuyShares = () => parseFloat(buy.reduce((a, t) => a + (parseFloat(t.shares) || 0), 0).toFixed(10));
    const totalBuyCost = () => buy.reduce((s, t) => s + (parseFloat(t.price) || 0) * (parseFloat(t.shares) || 0), 0);
    const buyAvgCost = () => (totalBuyShares() > 0 ? totalBuyCost() / totalBuyShares() : 0);
    const maxSellShares = () => buy.reduce((s, t) => s + (parseFloat(t.shares) || 0), 0);
    const totalSellShares = () => sell.reduce((s, t) => s + (parseFloat(t.shares) || 0), 0);
    const totalSellCost = () => sell.reduce((s, t) => s + (t.cost || 0), 0);
    const totalSellRevenue = () => sell.reduce((s, t) => s + (parseFloat(t.price) || 0) * (parseFloat(t.shares) || 0), 0);
    const sellAvgCost = () => (totalSellShares() > 0 ? totalSellCost() / totalSellShares() : 0);
    const sellAvgPrice = () => (totalSellShares() > 0 ? totalSellRevenue() / totalSellShares() : 0);
    const sellProfit = () => totalSellRevenue() - totalSellCost();
    const sellReturnRate = () => (totalSellCost() > 0 ? (sellProfit() / totalSellCost()) * 100 : 0);
    const canSell = () => parseFloat(sellForm.price) > 0 && parseFloat(sellForm.shares) > 0 && sellSources.some(Boolean);

    /** 每個來源要賣出多少股（依先買先賣順序分配） */
    function getSellAmount(index) {
        if (!sellSources[index]) return 0;
        const totalToSell = parseFloat(sellForm.shares) || 0;
        const selected = sortedBuyForSource()
            .map((t) => t._originIndex)
            .filter((i) => sellSources[i]);
        let remaining = totalToSell;
        for (const i of selected) {
            const available = parseFloat(buy[i].shares) || 0;
            if (i === index) return roundShares(Math.min(remaining, available));
            remaining = roundShares(remaining - Math.min(remaining, available));
        }
        return 0;
    }

    // 自動勾選 FIFO 來源（先進先出）
    function autoSelectFifoSources(targetShares) {
        const shares = parseFloat(targetShares) || 0;
        if (shares <= 0) {
            sellSources = buy.map(() => false);
            return;
        }
        let remaining = shares;
        const next = buy.map(() => false);
        for (const t of sortedBuyForSource()) {
            if (remaining <= 0) break;
            const available = parseFloat(t.shares) || 0;
            if (available > 0) {
                next[t._originIndex] = true;
                remaining -= available;
            }
        }
        sellSources = next;
    }

    // 預設賣出最早一筆有持股的來源
    function selectFifoSourceAndShares() {
        if (buy.length > 0) {
            const first = sortedBuyForSource().find((t) => (parseFloat(t.shares) || 0) > 0);
            const shares = first ? parseFloat(first.shares) || 0 : 0;
            sellForm.shares = shares;
            autoSelectFifoSources(shares);
        } else {
            sellSources = [];
            sellForm.shares = 0;
        }
    }

    // 手動勾選／取消來源：可打破先買先賣，股數自動等於勾選來源持股加總
    function onSourceToggle(originIndex, checked) {
        // 點來源同時會收起鍵盤，這次點擊只用來收鍵盤，避免誤勾
        if (kb.show || Date.now() - lastKeyboardBlurAt < 400) return;
        const next = [...sellSources];
        next[originIndex] = !!checked;
        sellSources = next;
        const total = next.reduce((sum, sel, i) => (sel ? sum + (parseFloat(buy[i]?.shares) || 0) : sum), 0);
        sellForm.shares = roundShares(total);
        updateDerived();
    }

    // ===== 還原 =====
    const snapshot = () => ({ buy: clone(buy), sell: clone(sell), timestamp: Date.now() });
    function pushHistory(snap) {
        historyStack.push(snap);
        if (historyStack.length > MAX_HISTORY) historyStack.shift();
    }
    const saveToHistory = () => pushHistory(snapshot());

    function undoLastChange() {
        if (!historyStack.length) {
            toast(t('無可還原的操作'));
            return;
        }
        const last = historyStack.pop();
        buy = clone(last.buy);
        sell = clone(last.sell);
        sellSources = buy.map(() => false);
        selectFifoSourceAndShares();
        saveTradeRecords();
        renderAll();
        toast(t('已還原'));
    }

    // ===== 載入 / 儲存 =====
    function loadTradeRecords() {
        const t = stock.trade || {};
        buy = clone(t.holding || []).sort((a, b) => normDate(b.date).localeCompare(normDate(a.date)));
        sell = clone(Array.isArray(t.priceDiffHistory) ? t.priceDiffHistory : []).sort((a, b) =>
            normDate(b.date).localeCompare(normDate(a.date)),
        );
        sellSources = buy.map(() => false);
        sellForm.price = stock.lastPrice || '';
        historyStack = [];
        selectFifoSourceAndShares();
    }

    // price / shares 一律存成數值；依序存，避免兩次 worker 計算互相蓋掉
    function saveTradeRecords() {
        const holding = buy.map((t) => ({ ...t, price: parseFloat(t.price) || 0, shares: parseFloat(t.shares) || 0 }));
        const priceDiffHistory = sell.map((t) => ({ ...t, price: parseFloat(t.price) || 0, shares: parseFloat(t.shares) || 0 }));
        saveChain = saveChain
            .then(() => store.setTrade(stockId, holding, priceDiffHistory))
            .catch((e) => console.error('儲存交易記錄失敗:', e));
        return saveChain;
    }

    // ===== 買進操作 =====
    function addBuyTrade() {
        saveToHistory();
        buy.unshift({ id: Date.now(), price: parseFloat(stock.lastPrice) || 0, shares: 1000, type: 'buy', date: todayStr() });
        sellSources.unshift(false);
        // 新增時若沒有任何來源被勾選，預設勾第一筆
        if (!sellSources.some(Boolean)) sellSources[0] = true;
        lastAddedBuyId = buy[0].id;
        newBuyBaseline.set(buy[0].id, { price: buy[0].price, shares: buy[0].shares, date: buy[0].date });
        saveTradeRecords();
        renderAll();
        if (isTouch()) showNumberKeyboard('buy', 0, 'price');
        else {
            const input = fieldInput('buy', 0, 'price');
            input?.focus();
            input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }

    function removeBuyTrade(index) {
        saveToHistory();
        buy.splice(index, 1);
        sellSources.splice(index, 1);
        saveTradeRecords();
        renderAll();
    }

    async function showTradeActions(index) {
        const trade = buy[index];
        if (!trade) return;
        const it = await actionSheet(
            [
                { name: t('修改買進日期'), value: 'editDate' },
                { name: t('成交價（計算機）'), value: 'calcPrice' },
                { name: t('股數（計算機）'), value: 'calcShares' },
                { name: t('刪除'), value: 'delete', danger: true },
            ],
            { cancel: t('取消') },
        );
        if (!it || disposed) return;
        if (it.value === 'editDate') openDatePicker(trade);
        else if (it.value === 'calcPrice' || it.value === 'calcShares') openCalc(index, it.value === 'calcPrice' ? 'price' : 'shares');
        else if (it.value === 'delete') {
            // 新增後完全沒修改過的買進記錄，直接刪除不再詢問
            const base = newBuyBaseline.get(trade.id);
            const unmodified =
                !!base &&
                (parseFloat(trade.price) || 0) === base.price &&
                (parseFloat(trade.shares) || 0) === base.shares &&
                trade.date === base.date;
            const ok = unmodified || (await confirmBox(t('確定要刪除此筆買進記錄嗎？'), { title: t('確認刪除'), ok: t('刪除'), cancel: t('取消') }));
            if (ok && !disposed) {
                newBuyBaseline.delete(trade.id);
                const i = buy.indexOf(trade);
                if (i >= 0) removeBuyTrade(i);
            }
        }
    }

    // ===== 賣出 =====
    async function submitSell() {
        if (!canSell()) {
            toast(t('請填寫賣出資訊並選擇來源'));
            return;
        }
        const ok = await confirmBox(t('確定要賣出 {shares} 股，賣價 {price} 元嗎？', { shares: esc(sellForm.shares), price: esc(sellForm.price) }), {
            title: t('賣出確認'),
            ok: t('確定'),
            cancel: t('取消'),
        });
        if (!ok || disposed) return;
        saveToHistory();

        const sellPrice = parseFloat(sellForm.price);
        let remainingShares = parseFloat(sellForm.shares);
        let totalCost = 0;
        const sources = [];
        const isUSD = currency === 'USD';
        let rateOf = () => 1;
        if (isUSD) {
            try {
                rateOf = createRateLookup('USD', await store.fetchUsdDaily(), []);
            } catch (e) {
                console.warn('取得 USD 匯率資料失敗:', e);
            }
        }

        sortedBuyForSource().forEach(({ _originIndex: index }) => {
            if (!sellSources[index] || remainingShares <= 0) return;
            const trade = buy[index];
            const available = parseFloat(trade.shares) || 0;
            const toSell = roundShares(Math.min(remainingShares, available));
            const costPrice = parseFloat(trade.price) || 0;
            totalCost += costPrice * toSell;
            sources.push({
                buyDate: trade.date,
                buyPrice: costPrice,
                totalBuyShares: available,
                soldShares: toSell,
                exchangeRate: isUSD && trade.date ? rateOf(trade.date) : 1,
            });
            trade.shares = roundShares(available - toSell);
            remainingShares = roundShares(remainingShares - toSell);
        });

        buy = buy.filter((t) => t.shares > 0);

        const soldShares = parseFloat(sellForm.shares);
        const avgCostPrice = soldShares > 0 ? totalCost / soldShares : 0;
        const totalRevenue = sellPrice * soldShares;
        const profit = totalRevenue - totalCost;
        const returnRate = totalCost > 0 ? (profit / totalCost) * 100 : 0;
        sell.push({
            id: Date.now(),
            price: sellPrice,
            shares: soldShares,
            cost: totalCost,
            avgCostPrice,
            totalRevenue,
            profit,
            returnRate,
            type: 'sell',
            date: todayStr(),
            sources,
        });

        sellForm.price = stock.lastPrice || '';
        selectFifoSourceAndShares();
        saveTradeRecords();
        renderAll();
        toast(t('賣出記錄已新增'));
    }

    /** 複製最新一筆賣出記錄，格式為 `"priceDiffHistory": [ {...} ]` */
    async function copyLatestSellJson() {
        if (!sell.length) return;
        const latest = sell.reduce((a, b) => ((b.id || 0) > (a.id || 0) ? b : a));
        const text = `"priceDiffHistory": ${JSON.stringify([clone(latest)], null, 4)}`;
        try {
            if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
            await navigator.clipboard.writeText(text);
            toast(t('已複製賣出記錄 JSON'));
        } catch (e) {
            console.warn('複製賣出記錄失敗:', e);
            toast(t('複製失敗'));
        }
    }

    // ===== 欄位輸入（數字鍵盤 / 直接輸入） =====
    const tradeKey = (type, index, field) => (type === 'buy' ? `buy-${index}-${field}` : `sell-${field}`);
    const fieldInput = (type, index, field) => root.querySelector(`[data-trade-key="${tradeKey(type, index, field)}"] input`);
    const modelValue = (type, index, field) => (type === 'buy' ? buy[index]?.[field] : sellForm[field]);
    function setModel(type, index, field, v) {
        if (type === 'buy') {
            if (buy[index]) buy[index][field] = v;
        } else sellForm[field] = v;
    }
    const caretEnd = (input) => {
        try {
            input.selectionStart = input.selectionEnd = input.value.length;
        } catch {
            /* 不支援 selection 的欄位 */
        }
    };

    // 開始編輯某欄位：記下原值與快照，值有變才放進還原堆疊
    function activateField(type, index, field) {
        kb.type = type;
        kb.index = index;
        kb.field = field;
        kb.orig = String(modelValue(type, index, field) ?? '');
        kb.snap = type === 'buy' ? snapshot() : null;
        kb.value = kb.orig;
        kb.selected = false;
    }

    function showNumberKeyboard(type, index, field) {
        if (kb.show && kb.field && tradeKey(kb.type, kb.index, kb.field) === tradeKey(type, index, field)) return;
        if (kb.show && kb.field) commitField();
        activateField(type, index, field);
        kb.show = true;
        ensureKeyboard();
        kbEl.classList.add('show');
        root.classList.add('kb-open');
        markActive();
        setTimeout(() => {
            const input = fieldInput(type, index, field);
            if (!input || !kb.show) return;
            input.focus({ preventScroll: true });
            input.select();
            kb.selected = true;
            setTimeout(() => input.scrollIntoView({ behavior: 'smooth', block: type === 'sell' ? 'start' : 'center', inline: 'nearest' }), 100);
        }, 50);
    }

    // 把欄位的字串值轉成數值存回；買進欄位會存檔
    function commitField() {
        const { type, index, field } = kb;
        if (!field) return;
        const rawStr = String(modelValue(type, index, field) ?? '');
        let value;
        if (field === 'price') value = parseFloat(rawStr) || 0;
        else value = rawStr === '' ? '' : parseFloat(rawStr) || 0;
        setModel(type, index, field, value);
        if (type === 'buy' && buy[index]) {
            if (String(value) !== kb.orig) {
                if (kb.snap) pushHistory(kb.snap);
                saveTradeRecords();
            }
        } else if (type === 'sell' && field === 'shares') {
            autoSelectFifoSources(value);
        }
        const input = fieldInput(type, index, field);
        if (input) input.value = String(value);
        kb.type = '';
        kb.index = -1;
        kb.field = '';
        kb.value = '';
        kb.selected = false;
        kb.snap = null;
        updateDerived();
    }

    function onKeyboardBlur() {
        if (!kb.show) return;
        kb.show = false;
        lastKeyboardBlurAt = Date.now();
        clearHighlight();
        kbEl?.classList.remove('show');
        root.classList.remove('kb-open');
        const input = kb.field ? fieldInput(kb.type, kb.index, kb.field) : null;
        commitField();
        input?.blur();
        markActive();
    }

    function clearHighlight() {
        lastAddedBuyId = null;
        root.querySelectorAll('.trade-group-new').forEach((g) => g.classList.remove('trade-group-new'));
    }

    function markActive() {
        const key = kb.show && kb.field ? tradeKey(kb.type, kb.index, kb.field) : '';
        root.querySelectorAll('.tr-field').forEach((f) => f.classList.toggle('keyboard-active', f.dataset.tradeKey === key));
    }

    // 欄位值改變（鍵盤 / 實體鍵盤）→ 即時更新統計；賣出股數即時依先買先賣勾選來源
    function syncValueToField(v, input) {
        setModel(kb.type, kb.index, kb.field, v);
        if (kb.type === 'sell' && kb.field === 'shares') autoSelectFifoSources(v);
        if (input && input.value !== v) input.value = v;
        if (input) setTimeout(() => caretEnd(input), 0);
        updateDerived();
    }

    function kbPress(key) {
        if (!kb.show || !kb.field) return;
        if (key === 'close') return onKeyboardBlur();
        let next;
        if (kb.selected) {
            // 全選狀態下第一次輸入取代整個值
            kb.selected = false;
            next = key === 'del' ? '' : key;
        } else if (key === 'del') next = kb.value.slice(0, -1);
        else {
            if (kb.value.length >= KB_MAXLENGTH) return;
            next = kb.value + key;
        }
        kb.value = next;
        syncValueToField(next, fieldInput(kb.type, kb.index, kb.field));
    }

    function ensureKeyboard() {
        if (kbEl) return;
        kbEl = document.createElement('div');
        kbEl.className = `ikx-trade-kb${isDark() ? ' dark' : ''}`;
        const key = (k, cls = '', html = k) => `<div class="kb-wrap${cls.includes('wider') ? ' wider' : ''}"><div class="kb-key ${cls}" data-k="${k}" role="button">${html}</div></div>`;
        kbEl.innerHTML = `<div class="kb-body"><div class="kb-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => key(String(n))).join('')}${key('0', 'wider')}${key('.')}</div>
          <div class="kb-sidebar">${key('del', 'large del', ICON_DEL)}${key('close', 'large blue', t('完成'))}</div></div>`;
        const up = () => kbEl.querySelectorAll('.kb-key.active').forEach((k) => k.classList.remove('active'));
        kbEl.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            const k = e.target.closest('[data-k]');
            if (!k) return;
            k.classList.add('active');
            kbPress(k.dataset.k);
        });
        kbEl.addEventListener('mousedown', (e) => e.preventDefault());
        kbEl.addEventListener('pointerup', up);
        kbEl.addEventListener('pointercancel', up);
        kbEl.addEventListener('pointerleave', up);
        document.body.appendChild(kbEl);
    }

    // ===== 計算機 =====
    const calc = { expr: '', error: false, field: '', index: -1 };
    const SAFE_EXPR = /^[0-9+\-*/(). ]+$/;
    function evalExpr(expr) {
        if (!SAFE_EXPR.test(expr)) throw new Error('bad expr');
        return new Function(`'use strict'; return (${expr})`)();
    }
    function calcPreview() {
        const expr = calc.expr;
        if (!expr) return '';
        try {
            const r = evalExpr(expr);
            if (typeof r === 'number' && isFinite(r)) return r.toLocaleString('zh-TW');
        } catch {
            /* 表達式未完整，不顯示預覽 */
        }
        return '';
    }
    function calcInput(key) {
        calc.error = false;
        calc.expr += key;
        drawCalc();
    }
    function calcBackspace() {
        calc.error = false;
        calc.expr = calc.expr.slice(0, -1);
        drawCalc();
    }
    function calcClear() {
        calc.error = false;
        calc.expr = '';
        drawCalc();
    }
    function calcConfirmTrade() {
        const expr = calc.expr;
        if (!expr) return;
        try {
            const result = evalExpr(expr);
            if (typeof result !== 'number' || !isFinite(result) || result < 0) {
                calc.error = true;
                return drawCalc();
            }
            const idx = calc.index;
            if (idx >= 0 && buy[idx]) {
                saveToHistory();
                if (calc.field === 'price') buy[idx].price = parseFloat(result.toFixed(4));
                else buy[idx].shares = parseFloat(result.toFixed(10));
                saveTradeRecords();
                renderAll();
            }
            closeCalc();
        } catch {
            calc.error = true;
            drawCalc();
        }
    }
    function openCalc(index, field) {
        if (!buy[index]) return;
        calc.field = field;
        calc.index = index;
        calc.expr = String(buy[index][field] || 0);
        calc.error = false;
        closeCalc();
        calcEl = document.createElement('div');
        calcEl.className = 'ikx-trade-calc calc-overlay';
        const k = (cls, act, label) => `<button type="button" class="calc-key ${cls}" data-c="${esc(act)}">${label}</button>`;
        calcEl.innerHTML = `<div class="calc-panel${isDark() ? ' dark' : ''}" role="dialog" aria-modal="true">
          <div class="calc-header"><span class="calc-title">${field === 'price' ? t('成交價計算機') : t('股數計算機')}</span><span class="calc-close" role="button" data-c="close">✕</span></div>
          <div class="calc-display"><div class="calc-expr"></div><div class="calc-preview"></div></div>
          <div class="calc-keys">
            ${k('func', 'C', 'C')}${k('func', '(', '(')}${k('func', ')', ')')}${k('op', '/', '÷')}
            ${k('', '7', '7')}${k('', '8', '8')}${k('', '9', '9')}${k('op', '*', '×')}
            ${k('', '4', '4')}${k('', '5', '5')}${k('', '6', '6')}${k('op', '-', '−')}
            ${k('', '1', '1')}${k('', '2', '2')}${k('', '3', '3')}${k('op', '+', '+')}
            ${k('', '0', '0')}${k('', '.', '.')}${k('func', 'back', '⌫')}${k('equal', '=', '=')}
          </div></div>`;
        calcEl.addEventListener('click', (e) => {
            if (e.target === calcEl) return closeCalc();
            const b = e.target.closest('[data-c]');
            if (!b) return;
            const c = b.dataset.c;
            if (c === 'close') closeCalc();
            else if (c === 'C') calcClear();
            else if (c === 'back') calcBackspace();
            else if (c === '=') calcConfirmTrade();
            else calcInput(c);
        });
        document.body.appendChild(calcEl);
        drawCalc();
    }
    function drawCalc() {
        if (!calcEl) return;
        const ex = calcEl.querySelector('.calc-expr');
        ex.textContent = calc.expr || '0';
        ex.classList.toggle('is-error', calc.error);
        const p = calcPreview();
        const pv = calcEl.querySelector('.calc-preview');
        pv.textContent = p ? `= ${p}` : '';
        pv.hidden = !p;
    }
    function closeCalc() {
        calcEl?.remove();
        calcEl = null;
    }

    // ===== 日期選擇器（仿 Vant DatePicker：年 / 月 / 日 三欄滾輪） =====
    const OPT_H = 44;
    function openDatePicker(trade) {
        closeDate();
        const now = new Date();
        const minY = 2000;
        const maxY = now.getFullYear();
        const d0 = parseDate(trade.date) || now;
        const sel = { y: Math.min(Math.max(d0.getFullYear(), minY), maxY), m: d0.getMonth() + 1, d: d0.getDate() };
        dateEl = document.createElement('div');
        dateEl.className = `ikx-trade-date${isDark() ? ' dark' : ''}`;
        dateEl.innerHTML = `<div class="dp-mask"></div><div class="dp-popup" role="dialog" aria-modal="true">
          <div class="dp-toolbar"><button type="button" class="dp-cancel">${t('取消')}</button><div class="dp-title">${t('選擇買進日期')}</div><button type="button" class="dp-confirm">${t('確認')}</button></div>
          <div class="dp-columns"><div class="dp-col" data-col="y"></div><div class="dp-col" data-col="m"></div><div class="dp-col" data-col="d"></div>
            <div class="dp-shade"></div><div class="dp-frame"></div></div></div>`;
        document.body.appendChild(dateEl);
        const cols = { y: dateEl.querySelector('[data-col="y"]'), m: dateEl.querySelector('[data-col="m"]'), d: dateEl.querySelector('[data-col="d"]') };
        const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
        const options = () => {
            const maxM = sel.y === maxY ? now.getMonth() + 1 : 12;
            sel.m = Math.min(sel.m, maxM);
            const dim = new Date(sel.y, sel.m, 0).getDate();
            const maxD = sel.y === maxY && sel.m === now.getMonth() + 1 ? Math.min(dim, now.getDate()) : dim;
            sel.d = Math.min(sel.d, maxD);
            return { y: range(minY, maxY), m: range(1, maxM), d: range(1, maxD) };
        };
        const fill = (c, vals) => {
            const col = cols[c];
            const sig = vals.join(',');
            if (col.dataset.sig !== sig) {
                col.dataset.sig = sig;
                col.innerHTML = `<div class="dp-pad"></div>${vals.map((v) => `<div class="dp-opt" data-v="${v}">${c === 'y' ? v : pad(v)}</div>`).join('')}<div class="dp-pad"></div>`;
            }
            const idx = Math.max(0, vals.indexOf(sel[c]));
            col.querySelectorAll('.dp-opt').forEach((o, i) => o.classList.toggle('selected', i === idx));
            if (Math.round(col.scrollTop / OPT_H) !== idx) col.scrollTop = idx * OPT_H;
        };
        const refresh = () => {
            const o = options();
            fill('y', o.y);
            fill('m', o.m);
            fill('d', o.d);
        };
        Object.entries(cols).forEach(([c, col]) => {
            let t = null;
            col.addEventListener('scroll', () => {
                clearTimeout(t);
                t = setTimeout(() => {
                    const opts = [...col.querySelectorAll('.dp-opt')];
                    const i = Math.min(opts.length - 1, Math.max(0, Math.round(col.scrollTop / OPT_H)));
                    const v = +opts[i]?.dataset.v;
                    if (v && v !== sel[c]) {
                        sel[c] = v;
                        refresh();
                    } else opts.forEach((o, k) => o.classList.toggle('selected', k === i));
                }, 90);
            });
            col.addEventListener('click', (e) => {
                const o = e.target.closest('.dp-opt');
                if (!o) return;
                const i = [...col.querySelectorAll('.dp-opt')].indexOf(o);
                col.scrollTo({ top: i * OPT_H, behavior: 'smooth' });
            });
        });
        refresh();
        dateEl.querySelector('.dp-mask').onclick = closeDate;
        dateEl.querySelector('.dp-cancel').onclick = closeDate;
        dateEl.querySelector('.dp-confirm').onclick = () => {
            const y = String(sel.y);
            const m = pad(sel.m);
            const d = pad(sel.d);
            if (buy.includes(trade)) {
                saveToHistory();
                trade.date = `${y}-${m}-${d}`;
                saveTradeRecords();
                renderAll();
                toast(t('日期已更新為 {date}', { date: `${y}-${m}-${d}` }));
            }
            closeDate();
        };
    }
    function closeDate() {
        dateEl?.remove();
        dateEl = null;
    }

    // ===== 畫面 =====
    function fieldHtml(type, index, field, value, placeholder, label, unit) {
        const key = tradeKey(type, index, field);
        return `<div class="input-group field-group"><span class="input-label">${label}</span>
          <div class="tr-field ${field}-field" data-trade-key="${key}"><input type="text" inputmode="${isTouch() ? 'none' : 'decimal'}" autocomplete="off" enterkeyhint="done"
            aria-label="${label}" placeholder="${esc(placeholder)}" value="${esc(value ?? '')}" data-type="${type}" data-index="${index}" data-field="${field}"></div>
          <span class="input-unit">${unit}</span></div>`;
    }

    const buySummaryHtml = () => `
        <div class="summary-row"><span>${t('買進平均成本價：')}</span><span class="summary-value">${t('{n} 元', { n: buyAvgCost().toFixed(2) })}</span></div>
        <div class="summary-row"><span>${t('買進股數：')}</span><span class="summary-value">${t('{n} 股 / {m} 張', { n: totalBuyShares(), m: (totalBuyShares() / 1000).toFixed(0) })}</span></div>
        <div class="summary-row"><span>${t('買進金額：')}</span><span class="summary-value">${t('{n} 元', { n: loc(totalBuyCost()) })}</span></div>`;

    // 這幾個樣板在 .map((t) => …) 裡會被 t 參數蓋掉，所以先在外面包成函式
    const srcLabel = (price, held, sold) =>
        t('{price} 元 ( 持有 {held} 股, 賣出 {sold} 股 )', {
            price: `<span class="src-price">${esc(price)}</span>`,
            held: `<span class="src-held">${esc(held)}</span>`,
            sold: `<span class="src-sold">${sold}</span>`,
        });
    const recAmount = (amount, rate) => t('{n} 元（{r} %）', { n: amount, r: rate });
    const recSub = (shares, price, cost) => t('賣 {shares} 股 @ {price} 元・成本 {cost} 元', { shares: esc(shares), price: esc(price), cost });
    const sourcesHtml = () =>
        sortedBuyForSource()
            .map((t) => {
                const on = !!sellSources[t._originIndex];
                return `<div class="tr-checkbox${on ? ' checked' : ''}" role="checkbox" tabindex="0" aria-checked="${on}" data-src="${t._originIndex}">
                  <span class="tr-cb-icon">${ICON_CHECK}</span>
                  <span class="tr-cb-label">${srcLabel(t.price, t.shares, getSellAmount(t._originIndex))}</span></div>`;
            })
            .join('');

    const pl = (v) => (v > 0 ? ' profit' : v < 0 ? ' loss' : '');
    const sellSummaryHtml = () =>
        !sell.length
            ? ''
            : `<div class="section-summary">
        <div class="summary-row"><span>${t('賣出平均成本價：')}</span><span class="summary-value">${t('{n} 元', { n: sellAvgCost().toFixed(2) })}</span></div>
        <div class="summary-row"><span>${t('賣出成交價：')}</span><span class="summary-value">${t('{n} 元', { n: sellAvgPrice().toFixed(1) })}</span></div>
        <div class="summary-row"><span>${t('賣出股數：')}</span><span class="summary-value">${t('{n} 股 / {m} 張', { n: totalSellShares(), m: (totalSellShares() / 1000).toFixed(0) })}</span></div>
        <div class="summary-row"><span>${t('賣出本金：')}</span><span class="summary-value">${t('{n} 元', { n: loc(totalSellCost()) })}</span></div>
        <div class="summary-row"><span>${t('賣出金額：')}</span><span class="summary-value">${t('{n} 元', { n: loc(totalSellRevenue()) })}</span></div>
        <div class="summary-row highlight"><span>${t('賣出報酬率：')}</span><span class="summary-value${pl(sellReturnRate())}">${sellReturnRate().toFixed(1)} %</span></div>
        <div class="summary-row highlight"><span>${t('賣出價差：')}</span><span class="summary-value${pl(sellProfit())}">${t('{n} 元', { n: loc(sellProfit()) })}</span></div>
      </div>
      <details class="sell-records"><summary>${t('賣出明細（{n} 筆）', { n: sell.length })}</summary>
        ${[...sell]
            .sort((a, b) => normDate(b.date).localeCompare(normDate(a.date)) || (b.id || 0) - (a.id || 0))
            .map(
                (t) => `<div class="sell-record">
            <div class="sr-top"><span class="sr-date">${esc(formatTradeDate(t.date) || t.date || '')}</span><span class="summary-value${pl(t.profit)}">${recAmount(loc(Math.round((t.profit || 0) * 100) / 100), (t.returnRate || 0).toFixed(1))}</span></div>
            <div class="sr-sub">${recSub(t.shares, t.price, (t.avgCostPrice || 0).toFixed(2))}</div></div>`,
            )
            .join('')}
      </details>
      <button type="button" class="copy-sell-btn" data-act="copy">${ICON_DOC}<span>${t('複製最新賣出記錄 JSON')}</span></button>`;

    function renderAll() {
        if (disposed) return;
        // .map((t, i) => …) 裡的 t 會蓋掉翻譯函式，標籤先在外面翻好
        const lblPrice = t('成交價');
        const lblShares = t('股數');
        const lblYuan = t('元');
        const lblShare = t('股');
        const lblEdit = esc(t('編輯'));
        const buyHtml = buy
            .map(
                (t, i) => `<div class="trade-group${t.id === lastAddedBuyId ? ' trade-group-new' : ''}">
              ${t.date ? `<div class="trade-date-badge" data-act="row" data-i="${i}">${ICON_CAL}<span>${formatTradeDate(t.date)}</span></div>` : ''}
              <div class="trade-row${t.date ? '' : ' no-date'}"><div class="trade-inputs">
                ${fieldHtml('buy', i, 'price', t.price, '0', lblPrice, lblYuan)}
                ${fieldHtml('buy', i, 'shares', t.shares, '0', lblShares, lblShare)}
              </div><button type="button" class="more-btn" data-act="row" data-i="${i}" aria-label="${lblEdit}">${ICON_EDIT}</button></div></div>`,
            )
            .join('');
        const sellBody = buy.length
            ? `<button type="button" class="add-btn sell" data-act="sell" data-part="sell-btn"><span class="add-icon">+</span><span>${t('新增賣出股票')}</span></button>
              <div class="trade-items"><div class="trade-row sell-row no-date"><div class="trade-inputs">
                ${fieldHtml('sell', -1, 'price', sellForm.price, '0', lblPrice, lblYuan)}
                ${fieldHtml('sell', -1, 'shares', sellForm.shares, t('最多 {n} 股', { n: maxSellShares() }), lblShares, lblShare)}
              </div></div>
              <div class="source-selection"><span class="source-label">${t('來源')}</span><div class="source-options" data-part="sources"></div></div></div>
              <div data-part="sell-summary"></div>`
            : `<div class="no-holding-tip">${t('尚無可賣出持股，請先新增買進記錄。')}</div>`;
        root.innerHTML = `<div class="sheet-header"><div class="header-icon">💰</div><div class="header-info"><h3>${esc(tn(stock.name))}(${esc(stock.id)}) ${t('設定成本')}</h3></div>
            <button type="button" class="undo-btn" data-act="undo"><span class="undo-icon">↶</span><span class="undo-text">${t('還原')}</span></button></div>
          <div class="trade-grid">
            <div class="trade-section buy-section"><div class="section-header"><span class="section-title">📈 ${t('買進股票')}</span></div>
              <button type="button" class="add-btn buy" data-act="add"><span class="add-icon">+</span><span>${t('新增買進股票')}</span></button>
              <div class="trade-items">${buyHtml}</div>
              <div class="section-summary" data-part="buy-summary"></div></div>
            <div class="trade-section sell-section"><div class="section-header"><span class="section-title">📉 ${t('賣出股票')}</span></div>${sellBody}</div>
          </div>`;
        root.classList.toggle('kb-open', kb.show);
        updateDerived();
        markActive();
    }

    // 只更新統計 / 來源 / 按鈕狀態，不動輸入中的欄位
    function updateDerived() {
        if (disposed) return;
        const undo = root.querySelector('.undo-btn');
        if (undo) {
            undo.disabled = historyStack.length === 0;
            undo.classList.toggle('disabled', historyStack.length === 0);
        }
        const bs = root.querySelector('[data-part="buy-summary"]');
        if (bs) bs.innerHTML = buySummaryHtml();
        const sb = root.querySelector('[data-part="sell-btn"]');
        if (sb) {
            sb.disabled = !canSell();
            sb.classList.toggle('disabled', !canSell());
        }
        const src = root.querySelector('[data-part="sources"]');
        if (src) src.innerHTML = sourcesHtml();
        const ss = root.querySelector('[data-part="sell-summary"]');
        if (ss) {
            const open = ss.querySelector('details')?.open;
            ss.innerHTML = sellSummaryHtml();
            if (open) ss.querySelector('details').open = true;
        }
        const sharesIn = fieldInput('sell', -1, 'shares');
        if (sharesIn) sharesIn.placeholder = t('最多 {n} 股', { n: maxSellShares() });
        // 非輸入中的欄位跟著資料更新（例如勾選來源改了賣出股數）
        root.querySelectorAll('.tr-field input').forEach((input) => {
            if (input === document.activeElement) return;
            const v = String(modelValue(input.dataset.type, +input.dataset.index, input.dataset.field) ?? '');
            if (input.value !== v) input.value = v;
        });
    }

    // ===== 事件 =====
    const target = (e) => e.target.closest?.('.tr-field input');
    root.addEventListener('click', (e) => {
        const cb = e.target.closest('.tr-checkbox');
        if (cb) {
            const i = +cb.dataset.src;
            onSourceToggle(i, !sellSources[i]);
            return;
        }
        const b = e.target.closest('[data-act]');
        if (!b || b.disabled) return;
        const act = b.dataset.act;
        if (act === 'undo') undoLastChange();
        else if (act === 'add') addBuyTrade();
        else if (act === 'row') showTradeActions(+b.dataset.i);
        else if (act === 'sell') submitSell();
        else if (act === 'copy') copyLatestSellJson();
    });
    root.addEventListener('keydown', (e) => {
        const cb = e.target.closest?.('.tr-checkbox');
        if (cb && (e.key === ' ' || e.key === 'Enter')) {
            e.preventDefault();
            cb.click();
            return;
        }
        const input = target(e);
        if (!input || e.key !== 'Enter') return;
        e.preventDefault();
        if (kb.show) onKeyboardBlur();
        else input.blur();
    });
    root.addEventListener('pointerdown', (e) => {
        const input = target(e);
        if (!input || !isTouch()) return;
        showNumberKeyboard(input.dataset.type, +input.dataset.index, input.dataset.field);
    });
    root.addEventListener('focusin', (e) => {
        const input = target(e);
        if (!input || isTouch() || kb.show) return;
        activateField(input.dataset.type, +input.dataset.index, input.dataset.field);
        setTimeout(() => document.activeElement === input && input.select(), 0);
    });
    root.addEventListener('focusout', (e) => {
        const input = target(e);
        if (!input || kb.show || !kb.field) return;
        const group = input.closest('.trade-group');
        const stay = group && e.relatedTarget && group.contains(e.relatedTarget);
        commitField();
        if (!stay && lastAddedBuyId) clearHighlight();
    });
    root.addEventListener('input', (e) => {
        const input = target(e);
        if (!input) return;
        if (!kb.field) activateField(input.dataset.type, +input.dataset.index, input.dataset.field);
        kb.selected = false;
        kb.value = input.value;
        syncValueToField(input.value, null);
    });

    // 點鍵盤以外的地方收起鍵盤（同 Vant NumberKeyboard hideOnClickOutside）
    const onDocDown = (e) => {
        if (!kb.show) return;
        if (kbEl && kbEl.contains(e.target)) return;
        if (e.target.closest?.('.ikx-trade [data-trade-key]')) return;
        onKeyboardBlur();
    };
    document.addEventListener('pointerdown', onDocDown, true);

    // 計算機 / 日期選擇器開著時，Esc 與按鍵先給它們
    const onKey = (e) => {
        if (calcEl) {
            const k = e.key;
            if (k === 'Escape') closeCalc();
            else if (/^[0-9+\-*/().]$/.test(k)) calcInput(k);
            else if (k === 'Backspace') calcBackspace();
            else if (k === 'Enter' || k === '=') calcConfirmTrade();
            else if (k === 'Delete' || k === 'c' || k === 'C') calcClear();
            else return;
            e.preventDefault();
            e.stopPropagation();
        } else if (dateEl && e.key === 'Escape') {
            closeDate();
            e.stopPropagation();
        } else if (kb.show && e.key === 'Escape') {
            onKeyboardBlur();
            e.stopPropagation();
        }
    };
    window.addEventListener('keydown', onKey, true);
    const onMq = () => renderAll();
    coarseMq.addEventListener?.('change', onMq);

    loadTradeRecords();
    renderAll();

    return () => {
        disposed = true;
        if (kb.field) commitField();
        kbEl?.remove();
        closeCalc();
        closeDate();
        document.removeEventListener('pointerdown', onDocDown, true);
        window.removeEventListener('keydown', onKey, true);
        coarseMq.removeEventListener?.('change', onMq);
    };
}
