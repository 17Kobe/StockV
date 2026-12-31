/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 資產負債圖層的「預算」分頁（移植 iKDx Budget.vue / BudgetCategoryList.vue / Finance.vue 的年度預算預估明細）。
// 和資產分頁共用 #picks 與 .as-* 樣式（卡片、金額欄、數字鍵盤 asset-keypad.js、右滑動作），差異在 budget.css：
//  - 手機（同 iKDx）：收入預算 → 支出預算，一列一張；右滑露出 類型 / 倍數 / 刪除；長按拖曳排序。
//    收入預算第一列是固定的「月薪」列：不能刪除 / 改名 / 換類型 / 設倍數，只能改金額與每月幾日發（倍數項目以它為基準）
//    年度預估放在上方摘要卡（同資產的累計資產），點了開明細
//  - 電腦：左邊 收入 | 支出 兩欄並排（< 1280 改成上下），右邊直接攤開年度預估明細，不用再點
import * as B from './budget-store.js';
import { open } from './profit-dialogs.js';
import { actionSheet, confirmBox, useCss } from './views/shell.js';
import { esc, t, ADD_ICON } from './util.js';
import * as AK from './asset-keypad.js';
import { patchChildren } from './asset-ui.js';

useCss('../budget.css?v=20261230a');

const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('zh-TW');
const money = (n) => `$ ${fmt(n)}`;
export const signed = (v) => (v > 0 ? `$ +${fmt(v)}` : v < 0 ? `$ -${fmt(-v)}` : `$ ${fmt(0)}`);
const COLOR = { in: 'rgb(54,162,235)', out: 'rgb(255,99,132)' };

const ACT_ICON = {
    del: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>',
};
const ACT_LABEL = { del: '刪除' };
// 動作按鈕只剩刪除：類型改點列前面的標籤、倍數改點金額左邊的「×倍數」鈕；月薪列不能刪，所以沒有動作
const acts = (it) => (B.isSalary(it) ? [] : ['del']);
const actLabel = (k) => t(ACT_LABEL[k]);
const iconBtn = (k) =>
    `<button class="a-${k}" data-bact="${k}" title="${actLabel(k)}" aria-label="${actLabel(k)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ACT_ICON[k]}</svg></button>`;

/** 類型標籤：週期性「每月 5 日」/ 一次性「3/15」（iKDx getSubLabel） */
function subLabel(it) {
    if (!B.isOneTime(it)) return it.dayOfMonth > 0 ? t('每月 {d} 日', { d: it.dayOfMonth }) : t('週期性');
    const p = (it.date || '').split('-').slice(-2);
    return p.length === 2 ? `${+p[0]}/${+p[1]}` : t('一次性');
}

function cardHtml(it) {
    const inc = B.isIncome(it);
    const one = B.isOneTime(it);
    const text = money(it.amount);
    // 收入（月薪列除外）都有倍數鈕：設了顯示「×0.5」，沒設顯示虛線的「×」；點了開設定視窗（填 0 = 移除倍數，金額自己填）
    const mult =
        inc && !B.isSalary(it)
            ? it.multiplier > 0
                ? `<button class="bg-mx" data-bact="mult" title="${t('設定月薪倍數')}" aria-label="${t('設定月薪倍數')}">×${it.multiplier}</button>`
                : `<button class="bg-mx empty" data-bact="mult" title="${t('設定月薪倍數')}" aria-label="${t('設定月薪倍數')}">×</button>`
            : '';
    return `<article class="pk-card as-card bg-card${inc ? '' : ' debt'}" data-id="${esc(it.id)}" style="--as-c:${inc ? COLOR.in : COLOR.out}">
      ${acts(it).length ? `<div class="pk-acts as-acts">${acts(it).map((k) => `<button class="a-${k}" data-bact="${k}">${actLabel(k)}</button>`).join('')}</div>` : ''}
      <div class="pk-main as-main">
        <button class="bg-tp ${one ? 'one' : 'per'}" data-bact="type" title="${t(one ? '一次性' : '週期性')}"><span class="ic">${one ? '📌' : '🔄'}</span>${esc(subLabel(it))}</button>
        <input class="as-nm" value="${esc(it.name || '')}" placeholder="${t('名稱')}" maxlength="20" aria-label="${t('名稱')}"${B.isSalary(it) ? ' readonly' : ''}>
        <span class="bg-aw">${mult}<input class="as-amt${inc ? '' : ' debt'}" data-aact="amount" value="${esc(text)}" style="--n:${text.length}" inputmode="${AK.isTouch() ? 'none' : 'decimal'}" autocomplete="off" enterkeyhint="done" aria-label="${t(inc ? '收入金額' : '支出金額')}"></span>
        ${acts(it).length ? `<span class="as-btns">${acts(it).map(iconBtn).join('')}</span><button class="as-more" data-bact="more" title="${t('更多')}" aria-label="${t('更多')}">⋯</button>` : ''}
      </div></article>`;
}

function sectionHtml(kind, d) {
    const inc = kind === 'in';
    const list = inc ? B.incomeList() : B.expenseList();
    return `<section class="as-sec bg-sec" data-sec="${kind}"><div class="as-hd"><span class="tt">${inc ? '💰' : '💸'} ${t(inc ? '收入預算' : '支出預算')}</span><span class="tot" title="${t('全年')}">${money(inc ? d.income : d.expense)}</span></div>
      <div class="pk-grid as-grid">${list.map(cardHtml).join('')}</div>
      ${list.length ? '' : `<div class="as-empty">${t('尚未添加任何項目')}</div>`}
      <button class="as-add as-add-i" data-bact="${inc ? 'addIn' : 'addOut'}">${ADD_ICON}${t(inc ? '新增收入預算' : '新增支出預算')}</button></section>`;
}

/** 年度預估明細（iKDx Finance.vue onSummaryClick 的內容）：手機在對話框、電腦直接放在右欄 */
export function detailHtml() {
    const all = B.detail(false);
    const rest = B.detail(true);
    const inA = (v) => `<span class="amt-in">$ ${fmt(v)}</span>`;
    const outA = (v) => `<span class="amt-out">$ ${fmt(v)}</span>`;
    const sg = (v) => `<span class="${v < 0 ? 'amt-out' : 'amt-in'}">${signed(v)}</span>`;
    const md = (d) => {
        const p = (d || '').split('-').slice(-2);
        return p.length === 2 ? t('{m}月{d}日', { m: +p[0], d: +p[1] }) : d;
    };
    const sec = (icon, label, total, rows, a, sign) =>
        rows.length
            ? `<div class="bd-sh ${sign > 0 ? 'in' : 'out'}"><span>${icon} ${t(label)}</span><span class="${sign > 0 ? 'amt-in' : 'amt-out'}">$ ${sign > 0 ? '+' : '-'}${fmt(total)}</span></div>${rows
                  .map(
                      (r) =>
                          `<div class="bd-row"><span class="nm">${esc(r.name)}${r.date ? ` <small>(${esc(md(r.date))})</small>` : ''}</span><span class="calc">${r.months ? `${a(r.amount)}×${r.months}${t('月')} = ${a(r.subtotal)}` : a(r.amount)}</span></div>`,
                  )
                  .join('')}`
            : '';
    const inBody = sec('💰', '固定收入', all.fiT, all.fi, inA, 1) + sec('🎁', '一次性收入', all.oiT, all.oi, inA, 1);
    const outBody = sec('💸', '固定支出', all.feT, all.fe, outA, -1) + sec('🏷', '一次性支出', all.oeT, all.oe, outA, -1);
    // 收入 / 支出各包一欄：手機與右欄照舊直排；電腦版對話框（budget.css）並排成兩欄，一個畫面看完
    return `<div class="bd">${inBody || outBody ? `<div class="bd-cols"><div class="bd-c">${inBody}</div><div class="bd-c">${outBody}</div></div>` : `<div class="pf-nodata">${t('尚未添加任何項目')}</div>`}<div class="as-div"></div>
      <div class="bd-sums"><div class="bd-sum"><span>💰 ${t('全年總收入')}</span>${inA(all.income)}</div>
      <div class="bd-sum"><span>💸 ${t('全年總支出')}</span>${outA(all.expense)}</div>
      <div class="bd-sum tot"><span>📊 ${t('全年結餘')}</span>${sg(all.net)}</div>
      <div class="bd-sum tot"><span>📅 ${t('今年餘期')} (${esc(rest.periodLabel)})</span>${sg(rest.net)}</div></div></div>`;
}
export const sumDialog = () => open(`📊 ${t('年度預算預估')}`, 460, (body) => (body.innerHTML = `<div class="pf-dbody bd-dlg">${detailHtml()}</div>`), '', 1100);

let pending = false;
let lastBody = null;
/** 畫內容；回傳 { all, rest } 給摘要卡用 */
export function render(body) {
    const res = { all: B.detail(false), rest: B.detail(true) };
    lastBody = body;
    if (body.querySelector('.bg-lists input:focus')) {
        pending = true; // 輸入中先不重畫（游標會掉），離開輸入框再補畫
        return res;
    }
    pending = false;
    let wrap = body.querySelector('.bg-wrap');
    if (!wrap) {
        body.innerHTML = `<div class="as-wrap bg-wrap"><div class="as-lists bg-lists"></div><aside class="bg-det gpanel"></aside></div>`;
        wrap = body.querySelector('.bg-wrap');
    }
    const lists = wrap.querySelector('.bg-lists');
    const st = lists.scrollTop;
    const html = `${sectionHtml('in', res.all)}${sectionHtml('out', res.all)}`;
    // 就地更新而不是 innerHTML：新增後馬上按刪除時，失焦補畫若把刪除鈕換成新元素，這次 click 會被吃掉（同資產分頁的作法）
    if (!lists.firstElementChild) lists.innerHTML = html;
    else {
        const next = document.createElement('div');
        next.innerHTML = html;
        patchChildren(lists, next);
    }
    lists.scrollTop = st;
    wrap.querySelector('.bg-det').innerHTML = `<div class="bg-dt">📊 ${t('年度預算預估')}</div>${detailHtml()}`;
    return res;
}
export function onFocusOut(body) {
    setTimeout(() => pending && !body.querySelector('.bg-lists input:focus') && render(body), 0);
}
export function onChange(e) {
    const inp = e.target.closest('.bg-card .as-nm');
    if (!inp) return false;
    B.update(inp.closest('.bg-card').dataset.id, { name: inp.value.trim().slice(0, 20) });
    return true;
}
export function onKeyDown(e) {
    if (e.key === 'Enter' && e.target.matches?.('.as-nm')) e.target.blur();
}

/** 列表上的點擊；有處理就回傳 true */
export function onClick(e, h) {
    const b = e.target.closest('[data-bact]');
    if (!b) return false;
    const act = b.dataset.bact;
    h.closeActs();
    if (act === 'addIn' || act === 'addOut') {
        const n = B.add(act === 'addIn');
        if (lastBody) render(lastBody);
        const inp = lastBody?.querySelector(`.bg-card[data-id="${CSS.escape(n.id)}"] .as-nm`);
        inp?.focus();
        inp?.scrollIntoView({ block: 'nearest' });
        return true;
    }
    const it = B.get(b.closest('.bg-card')?.dataset.id);
    if (!it) return true;
    if (act === 'more') {
        actionSheet(acts(it).map((k) => ({ k, name: actLabel(k), danger: k === 'del' })), { title: it.name || t('未命名'), cancel: t('取消') }).then((p) => p && run(p.k, it));
        return true;
    }
    run(act, it);
    return true;
}
function run(act, it) {
    if (act === 'type') B.isSalary(it) ? dateDialog(it) : typeSheet(it);
    else if (act === 'mult') multiplierDialog(it);
    else if (act === 'del') removeItem(it);
}

/* ================= 對話框 ================= */
async function removeItem(it) {
    // 剛新增、名稱和金額都還沒填的空白項目：不用問，直接刪
    if (!String(it.name ?? '').trim() && !Number(it.amount)) return B.remove(it.id);
    const ok = await confirmBox(t('確定要刪除「{name}」嗎？', { name: esc(it.name || t('此項目')) }), { title: t('確認刪除'), ok: t('刪除'), cancel: t('取消'), danger: true });
    if (ok) B.remove(it.id);
}

/** 類型：週期性 / 一次性 → 接著選日期（iKDx onToggleType + Picker） */
async function typeSheet(it) {
    const inc = B.isIncome(it);
    const one = B.isOneTime(it);
    const pick = await actionSheet(
        [
            // 顏色同列表上的類型標籤（週期性綠、一次性橘）；目前選的整列填上同色底
            { one: false, color: '#27ae60', active: !one, name: `🔄 ${t('週期性')}${one ? '' : ' ✓'}`, subname: !one && it.dayOfMonth > 0 ? t('每月重複·已設 {d} 日', { d: it.dayOfMonth }) : t('每月重複的收支（選擇幾號）') },
            { one: true, color: '#e67e22', active: one, name: `📌 ${t('一次性')}${one ? ' ✓' : ''}`, subname: one && it.date ? t('單次日期·已設 {d}', { d: subLabel(it) }) : t('單次日期的收支（選擇月日）') },
        ],
        { title: it.name || t('類型'), cancel: t('取消') },
    );
    if (!pick) return;
    const category = pick.one ? (inc ? B.CAT.OI : B.CAT.OE) : inc ? B.CAT.FI : B.CAT.FE;
    if (category !== it.category) B.update(it.id, { category });
    dateDialog(B.get(it.id));
}

const opts = (n, cur, unit) => Array.from({ length: n }, (_, i) => `<option value="${i + 1}"${i + 1 === cur ? ' selected' : ''}>${i + 1} ${t(unit)}</option>`).join('');
function dateDialog(it) {
    const one = B.isOneTime(it);
    const sal = B.isSalary(it); // 月薪列只能選每月幾日，起訖月份不開放
    const now = new Date();
    const [m0, d0] = (it.date || '').split('-').slice(-2).map(Number);
    return open(one ? `📌 ${t('選擇月日')}` : `🔄 ${t('每月幾日')}`, 360, (body, api) => {
        body.innerHTML = `<div class="pf-dbody bg-form">
          ${
              one
                  ? `<div class="bg-sel"><select data-f="m">${opts(12, m0 || now.getMonth() + 1, '月')}</select><select data-f="d">${opts(31, d0 || now.getDate(), '日')}</select></div>`
                  : `<div class="bg-sel"><select data-f="dom">${opts(31, it.dayOfMonth || 1, '日')}</select></div>
                 ${
                     sal
                         ? ''
                         : `<label class="bg-fl">${t('起始月份')}<input type="month" data-f="sm" value="${esc(it.startMonth || '')}"></label>
                 <label class="bg-fl">${t('結束月份')}<input type="month" data-f="em" value="${esc(it.endMonth || '')}"></label>
                 <div class="bg-hint">${t('留空代表不限，年度預估只計入範圍內的月份')}</div>`
                 }`
          }
          <div class="bg-btns"><button class="c" data-x="0">${t('取消')}</button><button class="ok" data-x="1">${t('確認')}</button></div></div>`;
        const f = (k) => body.querySelector(`[data-f="${k}"]`)?.value;
        body.addEventListener('click', (e) => {
            const x = e.target.closest('[data-x]');
            if (!x) return;
            if (x.dataset.x === '1') {
                const pad = (n) => String(n).padStart(2, '0');
                B.update(it.id, one ? { date: `${pad(f('m'))}-${pad(f('d'))}` } : sal ? { dayOfMonth: +f('dom') } : { dayOfMonth: +f('dom'), startMonth: f('sm') || '', endMonth: f('em') || '' });
            }
            api.close();
        });
    });
}

/** 數字輸入對話框（月薪倍數） */
function numberDialog({ title, sub = '', value, placeholder, prefix = '', suffix = '', step, hint = '', preview, onOk }) {
    return open(title, 360, (body, api) => {
        body.innerHTML = `<div class="pf-dbody bg-form">${sub ? `<div class="bg-sub">${esc(sub)}</div>` : ''}
          <div class="bg-in">${prefix ? `<span>${prefix}</span>` : ''}<input type="number" min="0" step="${step}" inputmode="decimal" value="${esc(value)}" placeholder="${esc(placeholder)}">${suffix ? `<span>${suffix}</span>` : ''}</div>
          <div class="bg-pv"></div>${hint ? `<div class="bg-hint">${hint}</div>` : ''}
          <div class="bg-btns"><button class="c" data-x="0">${t('取消')}</button><button class="ok" data-x="1">${t('確認')}</button></div></div>`;
        const inp = body.querySelector('input');
        const pv = body.querySelector('.bg-pv');
        const upd = () => (pv.textContent = preview?.(parseFloat(inp.value) || 0) || '');
        upd();
        inp.addEventListener('input', upd);
        const ok = () => onOk(parseFloat(inp.value) || 0) !== false && api.close();
        inp.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), ok()));
        body.addEventListener('click', (e) => {
            const x = e.target.closest('[data-x]');
            if (x) x.dataset.x === '1' ? ok() : api.close();
        });
        setTimeout(() => (inp.focus(), inp.select()), 50);
    });
}
function multiplierDialog(it) {
    const s = B.getSalary();
    numberDialog({
        title: `🔢 ${t('設定月薪倍數')}`,
        sub: it.name || t('未命名'),
        value: it.multiplier > 0 ? it.multiplier : '',
        placeholder: t('例: 1.5'),
        suffix: t('× 月薪'),
        step: 0.1,
        hint: t('支援小數，例如 0.3、1.6 等；設為 0 可移除倍數連結'),
        // 月薪列還是 0 也能設倍數：金額先是 $ 0，月薪列填了金額就自動算
        preview: (m) => (m > 0 ? (s > 0 ? `≈ ${money(s * m)}` : t('月薪還是 $ 0，填入月薪後會自動計算')) : ''),
        onOk: (m) => B.update(it.id, m > 0 ? { multiplier: m, amount: Math.round(s * m) } : { multiplier: null }),
    });
}
