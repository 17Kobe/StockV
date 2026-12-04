// 資產負債圖層的內容區（移植 iKDx Asset.vue 的「我的資產 / 我的負債」列表 + 圖表）。
// 和個股共用 #picks（ui.js 在 balance 圖層時把分頁切到 'asset' 再呼叫這裡），所以卡片沿用 .pk-card 的金框樣式：
//  - 手機：一列一張，右滑露出 屬性 / 計算機 / 明細 / 刪除（同個股卡片的右滑動作）；長按拖曳排序
//  - 圖表位置同 iKDx：四張小圖 2×2 在列表上面，資產配置趨勢 / 歷年結算在列表下面
//  - 電腦：左邊列表（按鈕直接放在列尾），右邊上半四張小圖、下半兩張大圖，一個畫面看完
import * as A from './asset-store.js';
import * as AD from './asset-data.js';
import * as AC from './asset-charts.js';
import * as ADlg from './asset-dialogs.js';
import { esc, t, logoSvg, isDark } from './util.js';
import { useCss, actionSheet } from './views/shell.js';

useCss('../assets.css');

const money = (n) => `$ ${Math.round(Number(n) || 0).toLocaleString('zh-TW')}`;
const ICON = {
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
    redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
};

function cardHtml(it, dark) {
    const auto = !!it.isAutoAdded;
    const color = AD.nameColor(it, dark) || 'var(--pk-text)';
    const acts = auto
        ? ''
        : [!it.isDebt && ['type', '屬性'], ['calc', '計算機'], ['hist', '明細'], ['del', '刪除']]
              .filter(Boolean)
              .map(([k, l]) => `<button class="a-${k}" data-aact="${k}">${t(l)}</button>`)
              .join('');
    const name = auto
        ? `<button class="as-nm ro" data-aact="stock" style="color:${color}">${esc(it.name)}</button>`
        : `<input class="as-nm" value="${esc(it.name || '')}" placeholder="${t('名稱')}" maxlength="20" style="color:${color}" aria-label="${t('名稱')}">`;
    return `<article class="pk-card as-card${auto ? ' auto' : ''}${it.isDebt ? ' debt' : ''}" data-id="${esc(it.id)}" style="--as-c:${color}">
      ${auto ? '' : `<div class="pk-acts as-acts${it.isDebt ? ' n3' : ''}">${acts}</div>`}
      <div class="pk-main as-main">
        ${auto ? `<span class="pk-logo">${logoSvg(it.stockId, it.stype, '')}</span>` : ''}${name}
        ${!auto && !it.isDebt ? `<button class="as-tp" data-aact="type" title="${t('屬性')}">${esc(t(it.type || '現金'))}</button>` : ''}
        <button class="as-amt${it.isDebt ? ' debt' : ''}" data-aact="${auto ? 'stock' : 'amount'}"${auto ? ` title="${t('自動同步自持股')}"` : ''}>${money(it.amount)}</button>
        ${auto ? '' : `<span class="as-btns">${acts}</span><button class="as-more" data-aact="more" title="${t('更多')}" aria-label="${t('更多')}">⋯</button>`}
      </div></article>`;
}

function sectionHtml(kind, tot, dark) {
    const debt = kind === 'debt';
    const list = debt ? tot.debts : tot.manual;
    const empty = debt ? !list.length : !list.length && !tot.auto.length;
    return `<section class="as-sec" data-sec="${kind}"><div class="as-hd"><span class="tt">${t(debt ? '我的負債' : '我的資產')}</span><span class="tot">${money(debt ? tot.debt : tot.assets)}</span>
        ${debt ? '' : `<span class="as-ur"><button data-aact="undo" ${A.canUndo() ? '' : 'disabled'} title="${t('還原')}" aria-label="${t('還原')}">${ICON.undo}</button><button data-aact="redo" ${A.canRedo() ? '' : 'disabled'} title="${t('重做')}" aria-label="${t('重做')}">${ICON.redo}</button></span>`}</div>
      ${!debt && tot.auto.length ? `<div class="as-auto">${tot.auto.map((x) => cardHtml(x, dark)).join('')}</div>` : ''}
      <div class="pk-grid as-grid">${list.map((x) => cardHtml(x, dark)).join('')}</div>
      ${empty ? `<div class="as-empty">${debt ? '💳' : '👛'} ${t(debt ? '尚未添加任何負債' : '尚未添加任何資產')}</div>` : ''}
      <button class="as-add" data-aact="${debt ? 'addDebt' : 'add'}">＋ ${t(debt ? '新增負債' : '新增資產')}</button></section>`;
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
    lists.innerHTML = sectionHtml('asset', tot, dark) + sectionHtml('debt', tot, dark);
    lists.scrollTop = st;
    const tr = AD.trend();
    AC.updateCharts(wrap, { totals: tot, trend: tr, alloc: AD.allocation(), atrend: AD.allocationTrend(tr), yearly: AD.yearly() });
    return tot;
}
export const destroy = () => AC.destroyCharts();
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
        actionSheet(list.map(([k, l]) => ({ k, name: t(l), danger: k === 'del' })), { title: it.name || t('未命名'), cancel: t('取消') }).then((p) => p && run(p.k, it));
        return true;
    }
    run(act, it);
    return true;
}
function run(act, it) {
    if (act === 'amount') ADlg.amountDialog(it);
    else if (act === 'calc') ADlg.amountDialog(it, true);
    else if (act === 'type') ADlg.typeSheet(it);
    else if (act === 'hist') ADlg.historyDialog(it);
    else if (act === 'del') ADlg.removeItem(it);
}
