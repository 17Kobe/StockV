/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 資產負債分頁的對話框（移植 iKDx Finance.vue 的累計資產明細 Popup、DialogAssetHistory.vue、Asset.vue 的金額鍵盤 / 計算機 / 屬性選單）
import * as A from './asset-store.js';
import { nameColor, QUICK_TYPES } from './asset-data.js';
import { open } from './profit-dialogs.js';
import { actionSheet, confirmBox } from './views/shell.js';
import { esc, t, tn, LS, logoSvg, isDark } from './util.js';
import { dec, vcls } from './profit-table.js';

const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('zh-TW');
const money = (n) => `$ ${fmt(n)}`;
const signed = (v) => `$ ${v >= 0 ? '+' : '-'}${fmt(Math.abs(v))}`;

/* ================= 累計資產明細 ================= */
// 名稱前的圖示格（固定 28px，名稱才會上下對齊）。--tc = 資產屬性顏色（同圓餅圖）：有 logo 就加一圈屬性色外框；沒有 logo 就留白（空格子佔位，不硬塞圖示）
const icon = (item, dark, logo) =>
    logo ? `<span class="ic has-logo" style="--tc:${nameColor(item, dark)}"><span class="pf-logo">${logo}</span></span>` : `<span class="ic"></span>`;
/** @param {{auto:any[], manual:any[], assets:number}} tot  asset-data.js totals() */
export function sumDialog(tot) {
    const dark = isDark();
    const stocks = tot.auto;
    const manual = tot.manual.map((m) => ({ ...m, amount: Number(m.amount) || 0 })).sort((a, b) => b.amount - a.amount);
    let mode = LS.get('assetDetailStockDisplayMode', 'rate'); // 'rate' 報酬率 / 'gain' 損益金額
    const two = stocks.length && manual.length;
    const v = open(`📊 ${t('累計資產明細')}`, 520, (body) => {
        const paint = () => {
            const stockRows = stocks
                .map((s) => {
                    const badge =
                        mode === 'rate'
                            ? s.returnRate
                                ? `<span class="as-badge ${vcls(s.returnRate)}">${dec(`${s.returnRate > 0 ? '+' : ''}${s.returnRate.toFixed(1)}%`, false, true)}</span>`
                                : ''
                            : `<span class="as-badge ${vcls(s.gainAmount)}">${signed(s.gainAmount)}</span>`;
                    return `<div class="as-row">${icon(s, dark, logoSvg(s.stockId, s.stype, ''))}<span class="nm" style="color:${nameColor(s, dark)}" title="${esc(tn(s.name))}">${esc(tn(s.name))}</span><span class="bd">${badge}</span><span class="am">${money(s.amount)}</span></div>`;
                })
                .join('');
            body.innerHTML = `<div class="pf-dbody as-sum${two ? ' two' : ''}">
              ${
                  stocks.length
                      ? `<div class="a1"><div class="as-sh"><span>📈 ${t('持有股票')}</span><button class="as-tgl" data-mode>${t(mode === 'rate' ? '切換→損益金額' : '切換→報酬率')}</button></div><div class="as-list s">${stockRows}</div>
                <div class="as-subt"><span>${t('小計')}</span><span class="am">${money(A.sum(stocks))}</span></div></div>`
                      : ''
              }<div class="a2">
              ${
                  manual.length
                      ? `<div class="as-sh"><span>🏦 ${t('手動資產')}</span></div><div class="as-list m">${manual
                            .map((m) => {
                                const name = m.name || t('未命名');
                                return `<div class="as-row">${icon(m, dark, '')}<span class="nm" style="color:${nameColor(m, dark)}" title="${esc(name)}">${esc(name)}</span><span class="am">${money(m.amount)}</span></div>`;
                            })
                            .join('')}</div><div class="as-subt"><span>${t('小計')}</span><span class="am">${money(A.sum(manual))}</span></div>`
                      : ''
              }
              ${!stocks.length && !manual.length ? `<div class="pf-nodata">${t('尚未添加任何資產')}</div>` : ''}
              <div class="as-div"></div><div class="as-total"><span>💰 ${t('總資產')}</span><span class="am">${money(tot.assets)}</span></div></div></div>`;
        };
        paint();
        body.addEventListener('click', (e) => {
            if (!e.target.closest('[data-mode]')) return;
            mode = mode === 'rate' ? 'gain' : 'rate';
            LS.set('assetDetailStockDisplayMode', mode);
            paint();
        });
    }, '', two ? 980 : 520);
    v.el.classList.add('as-sum-dlg');
    return v;
}

/* ================= 單一項目的變動歷史 ================= */
const TYPE_LABEL = { manual_edit: '手動修改', income: '收入', expense: '支出', transfer: '轉帳', initial_load: '初始載入' };
export function historyDialog(item) {
    const recs = A.itemRecords(item.id);
    return open(`${item.name || t('明細')} - ${t('變動歷史')}`, 420, (body) => {
        body.innerHTML = `<div class="pf-dbody as-hist">${
            recs.length
                ? recs
                      .map(
                          (r) => `<div class="as-hi"><div class="hh"><span class="tb ${esc(r.type)}">${t(TYPE_LABEL[r.type] || r.type)}</span><span class="tm">${esc(r.timestamp)}</span></div>
              <div class="hb"><span class="o">${fmt(r.oldAmount)}</span><span class="ar">→</span><span class="n">${fmt(r.newAmount)}</span><span class="d ${vcls(r.delta)}">(${r.delta >= 0 ? '+' : ''}${fmt(r.delta)})</span></div>
              ${r.description ? `<div class="ds">${esc(t(r.description))}</div>` : ''}</div>`,
                      )
                      .join('')
                : `<div class="pf-nodata">${t('尚無變動記錄')}</div>`
        }</div>`;
    }, '', 560);
}

/* ================= 計算機 ================= */
// 金額本身改在列上直接編輯（下方數字鍵盤，見 asset-keypad.js）；這裡是右滑 / 列尾的「計算機」：打算式（例如 12000+3500*2），按「完成」才把結果存成金額
const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '-', '0', '00', '.', '+', 'C', '⌫', '(', ')'];
function evalExpr(expr) {
    const s = String(expr).replace(/[×x]/g, '*').replace(/÷/g, '/').replace(/,/g, '').trim();
    if (!s) return 0;
    if (!/^[0-9+\-*/(). ]+$/.test(s)) return null; // 只允許數字、四則運算、括號與小數點
    try {
        const v = new Function(`'use strict';return (${s})`)();
        return typeof v === 'number' && isFinite(v) ? Math.round(v) : null;
    } catch {
        return null;
    }
}
export function calcDialog(item) {
    // 帶入目前金額（資產、負債共用這個對話框）；金額是 0 就留空白，直接打新算式
    let expr = item.amount ? String(Math.round(item.amount)) : '';
    const v = open(`🧮 ${t('計算機')}・${item.name || t('未命名')}`, 360, (body, api) => {
        body.innerHTML = `<div class="pf-dbody as-calc"><input class="as-expr" inputmode="none" autocomplete="off" spellcheck="false" aria-label="${t('金額或算式')}">
          <div class="as-res"></div><div class="as-keys">${KEYS.map((k) => `<button data-k="${k}" class="${/[0-9.]/.test(k) ? 'n' : k === 'C' ? 'c' : 'o'}">${k}</button>`).join('')}</div>
          <div class="as-cbtns"><button class="as-cancel" data-x="0">${t('取消')}</button><button class="as-ok" data-x="1">${t('完成')}</button></div></div>`;
        const inp = body.querySelector('.as-expr');
        const res = body.querySelector('.as-res');
        const show = () => {
            inp.value = expr;
            const r = evalExpr(expr);
            res.textContent = r == null ? t('算式有誤') : `= $ ${fmt(r)}`;
            res.classList.toggle('err', r == null);
        };
        show();
        // 電腦可以直接打字；手機用下面的按鍵（inputmode=none 不叫出系統鍵盤）
        if (matchMedia('(pointer:fine)').matches) inp.removeAttribute('inputmode');
        inp.addEventListener('input', () => ((expr = inp.value), show()));
        const done = () => {
            const r = evalExpr(expr);
            if (r == null) return show();
            A.update(item.id, { amount: r });
            api.close();
        };
        inp.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), done()));
        body.addEventListener('click', (e) => {
            const k = e.target.closest('[data-k]')?.dataset.k;
            if (k) {
                if (k === 'C') expr = '';
                else if (k === '⌫') expr = expr.slice(0, -1);
                else expr = expr === '0' && /[0-9]/.test(k) ? k : expr + k;
                return show();
            }
            const x = e.target.closest('[data-x]');
            if (x) return x.dataset.x === '1' ? done() : api.close();
        });
        setTimeout(() => {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }, 50);
    }, '', 380);
    v.el.classList.add('as-calc-dlg');
    return v;
}

/* ================= 屬性 / 刪除 ================= */
export async function typeSheet(item) {
    const cur = item.type || '';
    const dark = isDark();
    const pick = await actionSheet(
        // color = 該屬性在列表 / 圓餅圖的顏色；active = 目前選的（整列填上該顏色的底色）
        QUICK_TYPES.map(([value, name]) => ({ value, name: t(name), subname: value === cur ? t('目前') : '', color: nameColor({ type: value }, dark), active: value === cur })),
        { title: t('資產屬性'), cancel: t('取消') },
    );
    if (pick) A.update(item.id, { type: pick.value });
}
export async function removeItem(item) {
    // 剛新增、名稱和金額都還沒填的空白項目：不用問，直接刪
    if (!String(item.name ?? '').trim() && !Number(item.amount)) return A.remove(item.id);
    const ok = await confirmBox(t('確定要刪除「{name}」嗎？', { name: esc(item.name || t('未命名')) }), { title: t(item.isDebt ? '刪除負債' : '刪除資產'), ok: t('刪除'), cancel: t('取消'), danger: true });
    if (ok) A.remove(item.id);
}
