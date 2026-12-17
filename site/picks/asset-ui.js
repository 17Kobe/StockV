// 資產負債圖層的內容區（移植 iKDx Asset.vue 的「我的資產 / 我的負債」列表 + 圖表）。
// 和個股共用 #picks（ui.js 在 balance 圖層時把分頁切到 'asset' 再呼叫這裡），所以卡片沿用 .pk-card 的金框樣式：
//  - 手機：一列一張，右滑露出 屬性 / 計算機 / 明細 / 刪除（同個股卡片的右滑動作）；長按拖曳排序
//  - 圖表位置同 iKDx：四張小圖 2×2 在列表上面，資產配置趨勢 / 歷年結算在列表下面
//  - 電腦：左邊列表（按鈕直接放在列尾），右邊上半四張小圖、下半兩張大圖，一個畫面看完
import * as A from './asset-store.js';
import * as AD from './asset-data.js';
import * as AC from './asset-charts.js';
import * as ADlg from './asset-dialogs.js';
import * as AK from './asset-keypad.js';
import { esc, t, tn, logoSvg, isDark } from './util.js';
import { useCss, actionSheet } from './views/shell.js';

useCss('../assets.css?v=20261209b');

const money = (n) => `$ ${Math.round(Number(n) || 0).toLocaleString('zh-TW')}`;
const ICON = {
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
    redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
    // 新增：粗圓角加號（不加外圈）
    add: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
};

// 電腦版列尾的動作改用圖示（手機右滑露出的仍是文字按鈕）。名稱放在 title / aria-label，滑過去會提示
const ACT_ICON = {
    type: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    calc: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8.5 7h7"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
    hist: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
    del: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>',
};
const iconBtn = ([k, l]) =>
    `<button class="a-${k}" data-aact="${k}" title="${t(l)}" aria-label="${t(l)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ACT_ICON[k]}</svg></button>`;

// 持股自動同步的金額是唯讀按鈕（點了開個股）；手動資產 / 負債的金額是輸入框，編輯行為見 asset-keypad.js（手機下方數字鍵盤、電腦直接打字）
function amtHtml(it, auto) {
    const text = money(it.amount);
    if (auto) return `<button class="as-amt${it.isDebt ? ' debt' : ''}" data-aact="stock" title="${t('自動同步自持股')}">${text}</button>`;
    return `<input class="as-amt${it.isDebt ? ' debt' : ''}" data-aact="amount" value="${esc(text)}" style="--n:${text.length}" inputmode="${AK.isTouch() ? 'none' : 'decimal'}" autocomplete="off" enterkeyhint="done" aria-label="${t(it.isDebt ? '負債金額' : '資產金額')}">`;
}

function cardHtml(it, dark) {
    const auto = !!it.isAutoAdded;
    const color = AD.nameColor(it, dark) || 'var(--pk-text)';
    const actList = auto ? [] : [!it.isDebt && ['type', '屬性'], ['calc', '計算機'], ['hist', '明細'], ['del', '刪除']].filter(Boolean);
    const acts = actList.map(([k, l]) => `<button class="a-${k}" data-aact="${k}">${t(l)}</button>`).join('');
    const name = auto
        ? `<button class="as-nm ro" data-aact="stock" style="color:${color}">${esc(tn(it.name))}</button>`
        : `<input class="as-nm" value="${esc(it.name || '')}" placeholder="${t('名稱')}" maxlength="20" style="color:${color}" aria-label="${t('名稱')}">`;
    return `<article class="pk-card as-card${auto ? ' auto' : ''}${it.isDebt ? ' debt' : ''}" data-id="${esc(it.id)}" style="--as-c:${color}">
      ${auto ? '' : `<div class="pk-acts as-acts${it.isDebt ? ' n3' : ''}">${acts}</div>`}
      <div class="pk-main as-main">
        ${auto ? `<span class="pk-logo">${logoSvg(it.stockId, it.stype, '')}</span>` : ''}${name}
        ${!auto && !it.isDebt ? `<button class="as-tp" data-aact="type" title="${t('屬性')}">${esc(t(it.type || '現金'))}</button>` : ''}
        ${amtHtml(it, auto)}
        ${auto ? '' : `<span class="as-btns">${actList.map(iconBtn).join('')}</span><button class="as-more" data-aact="more" title="${t('更多')}" aria-label="${t('更多')}">⋯</button>`}
      </div></article>`;
}

// 電腦版熱鍵（同個股頁，左手一區）：Q = 新增資產、W = 新增負債、Z = 還原、X = 重做（主分頁 1 2、更新 R 在 ui.js）。
// 寫在按鈕 HTML 上（data-hk + 提示文字），列表重畫 / patch 時才不會被洗掉；實際觸發在 ui.js 的 onHotkey
const HK = { add: 'Q', addDebt: 'W', undo: 'Z', redo: 'X' };
const hk = (k) => `data-hk="${HK[k]}" aria-keyshortcuts="${HK[k]}"`;
const hkTitle = (label, k) => `${t(label)}（${HK[k]}）`;

function sectionHtml(kind, tot, dark) {
    const debt = kind === 'debt';
    const list = debt ? tot.debts : tot.manual;
    const empty = debt ? !list.length : !list.length && !tot.auto.length;
    const addK = debt ? 'addDebt' : 'add';
    return `<section class="as-sec" data-sec="${kind}"><div class="as-hd"><span class="tt">${t(debt ? '我的負債' : '我的資產')}</span><span class="tot">${money(debt ? tot.debt : tot.assets)}</span>
        ${debt ? '' : `<span class="as-ur"><button data-aact="undo" ${hk('undo')} ${A.canUndo() ? '' : 'disabled'} title="${hkTitle('還原', 'undo')}" aria-label="${t('還原')}">${ICON.undo}</button><button data-aact="redo" ${hk('redo')} ${A.canRedo() ? '' : 'disabled'} title="${hkTitle('重做', 'redo')}" aria-label="${t('重做')}">${ICON.redo}</button></span>`}</div>
      ${!debt && tot.auto.length ? `<div class="as-auto">${tot.auto.map((x) => cardHtml(x, dark)).join('')}</div>` : ''}
      <div class="pk-grid as-grid">${list.map((x) => cardHtml(x, dark)).join('')}</div>
      ${empty ? `<div class="as-empty">${debt ? '💳' : '👛'} ${t(debt ? '尚未添加任何負債' : '尚未添加任何資產')}</div>` : ''}
      <button class="as-add as-add-i" data-aact="${addK}" ${hk(addK)} title="${hkTitle(debt ? '新增負債' : '新增資產', addK)}">${ICON.add}${t(debt ? '新增負債' : '新增資產')}</button></section>`;
}

/**
 * 把 o（畫面上現有的節點）就地更新成 n（新產生的節點）：沒變的元素完全不動，有變的只改屬性 / 文字。
 * 股價更新時整份清單會重畫很多次，直接 innerHTML 會把滑鼠底下的元素換成新的，hover 效果（框線、光暈的過渡）就會一直重播而閃爍
 */
function patch(o, n) {
    for (const a of [...o.attributes]) if (!n.hasAttribute(a.name)) o.removeAttribute(a.name);
    for (const a of [...n.attributes]) if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
    if (o.tagName === 'INPUT') {
        if (o.value !== n.getAttribute('value')) o.value = n.getAttribute('value') ?? '';
        return;
    }
    if (!n.children.length) {
        if (o.textContent !== n.textContent) o.textContent = n.textContent;
        return;
    }
    patchChildren(o, n);
}
// 只更新子元素（根節點本身的屬性不動：呼叫端傳進來的 n 只是個裝新內容的容器）。
// 用 key（標籤 + data-id，沒有 id 的用 class）對應新舊子元素，所以持股載入後在最上方多出一區、列的順序改變時，原本的列仍是同一個元素，只會被移動
const keyOf = (e) => `${e.tagName}|${e.dataset.id ?? e.dataset.sec ?? e.dataset.aact ?? e.className}`;
function patchChildren(o, n) {
    const old = new Map([...o.children].map((e) => [keyOf(e), e]));
    let prev = null;
    for (const nn of [...n.children]) {
        const oo = old.get(keyOf(nn));
        old.delete(keyOf(nn));
        let cur = nn;
        if (oo) {
            if (oo.outerHTML !== nn.outerHTML) patch(oo, nn);
            cur = oo;
        }
        const want = prev ? prev.nextElementSibling : o.firstElementChild;
        if (cur !== want) o.insertBefore(cur, want);
        prev = cur;
    }
    old.forEach((e) => e.remove());
}

let pending = false; // 名稱輸入中先不重畫（會把游標弄掉），離開輸入框再補畫
let lastBody = null;
/** 畫列表 + 圖表；回傳 totals 給摘要卡用 */
export function render(body) {
    const tot = AD.totals();
    lastBody = body;
    const focused = body.querySelector('.as-lists input:focus');
    if (focused) {
        pending = true;
        return tot;
    }
    pending = false;
    let wrap = body.querySelector('.as-wrap');
    if (!wrap) {
        AC.destroyCharts();
        body.innerHTML = `<div class="as-wrap">${AC.chartsHtml('top')}<div class="as-lists"></div>${AC.chartsHtml('bottom')}</div>`;
        wrap = body.querySelector('.as-wrap');
    }
    const dark = isDark();
    const lists = wrap.querySelector('.as-lists');
    const st = lists.scrollTop;
    const html = sectionHtml('asset', tot, dark) + sectionHtml('debt', tot, dark);
    if (!lists.firstElementChild) lists.innerHTML = html;
    else {
        const next = document.createElement('div');
        next.innerHTML = html;
        patchChildren(lists, next);
    }
    lists.scrollTop = st;
    const tr = AD.trend();
    AC.updateCharts(wrap, { totals: tot, trend: tr, alloc: AD.allocation(), atrend: AD.allocationTrend(tr), yearly: AD.yearly() });
    return tot;
}
export const destroy = () => (AK.close(), AC.destroyCharts());
/** 掛上金額欄的編輯行為（body = .pk-body，只需呼叫一次） */
export const attach = (body) => AK.attach(body, money);
export const closeKeypad = AK.close;
export function onFocusOut(body) {
    // 焦點移到另一個名稱框時不用重畫；真的離開列表才補畫
    setTimeout(() => pending && !body.querySelector('.as-lists input:focus') && render(body), 0);
}

/** 名稱輸入框：離開或按 Enter 時存 */
export function onChange(e) {
    const inp = e.target.closest('.as-nm');
    if (!inp || inp.tagName !== 'INPUT') return false;
    const id = inp.closest('.as-card')?.dataset.id;
    A.update(id, { name: inp.value.trim().slice(0, 20) });
    return true;
}
export function onKeyDown(e) {
    if (e.key === 'Enter' && e.target.matches?.('.as-nm')) e.target.blur();
}

/**
 * 列表上的點擊
 * @param {Event} e
 * @param {{openStock:(id:string)=>void, closeActs:()=>void}} h
 * @returns {boolean} 有處理就回傳 true
 */
export function onClick(e, h) {
    const b = e.target.closest('[data-aact]');
    if (!b) return false;
    const act = b.dataset.aact;
    const id = b.closest('.as-card')?.dataset.id;
    const it = id && A.get(id);
    h.closeActs();
    if (act === 'amount') return true; // 金額欄的編輯由 asset-keypad.js 的 focusin 處理
    switch (act) {
        case 'undo':
            return A.undo(), true;
        case 'redo':
            return A.redo(), true;
        case 'add':
        case 'addDebt': {
            const n = A.add(act === 'addDebt');
            // 馬上畫出新的那列並把游標放到名稱（之後 store 通知的重畫遇到輸入中會先跳過）
            if (lastBody) render(lastBody);
            const inp = lastBody?.querySelector(`.as-card[data-id="${CSS.escape(n.id)}"] .as-nm`);
            inp?.focus();
            inp?.scrollIntoView({ block: 'nearest' });
            return true;
        }
        case 'stock':
            return id && h.openStock(id.replace(/^stk:/, '')), true;
    }
    if (!it) return true;
    if (act === 'more') {
        // 電腦版視窗較窄時，列尾按鈕收成一顆「⋯」選單
        const list = [!it.isDebt && ['type', '屬性'], ['calc', '計算機'], ['hist', '明細'], ['del', '刪除']].filter(Boolean);
        actionSheet(list.map(([k, l]) => ({ k, name: t(l), danger: k === 'del' })), { title: it.stockId ? tn(it.name) : it.name || t('未命名'), cancel: t('取消') }).then((p) => p && run(p.k, it));
        return true;
    }
    run(act, it);
    return true;
}
function run(act, it) {
    if (act === 'calc') ADlg.calcDialog(it);
    else if (act === 'type') ADlg.typeSheet(it);
    else if (act === 'hist') ADlg.historyDialog(it);
    else if (act === 'del') ADlg.removeItem(it);
}
