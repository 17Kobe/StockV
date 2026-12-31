/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 投資策略「自訂」分頁：造句式條件編輯器。
//   當 [週K] [向上穿越] [週D]
//   且 [週K] [小於] [25]
//   且（ [週RSI] [小於] [30]  或  [週收盤] [小於] [布林下軌] ）
//   → 訊號：[買]
// 每條自訂條件就是 policySettings 裡的一筆 { method: 'custom', id, name, level, rule }，
// 和其他 method 一樣產生訊號，之後照常經過搭配過濾、分批賣出、統計（見 libs/policy-rule.js）。
import { esc, t, toast } from '../util.js';
import { INDICATORS, OPERATORS, RULE_VERSION, validateRule, methodToRule } from '../libs/policy-rule.js';

const LEVELS = {
    buy: [
        { value: 'buy', label: '買（1 單位）' },
        { value: 'small_buy', label: '小買（½ 單位）' },
    ],
    sell: [
        { value: 'sell', label: '賣（依分批比例）' },
        { value: 'small_sell', label: '小賣（⅒）' },
        { value: 'big_sell', label: '大賣（⅕）' },
    ],
};
const UNARY = new Set(OPERATORS.filter((o) => o.unary).map((o) => o.key));
const NUM = '#num';

const newCond = () => ({ left: { ind: 'KD.K' }, op: '<', right: 20 });
const newId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
function newItem(side, n) {
    const K = { ind: 'KD.K' };
    const D = { ind: 'KD.D' };
    return side === 'buy'
        ? { method: 'custom', id: newId(), name: t('自訂買進 {n}', { n }), level: 'buy', rule: { v: RULE_VERSION, all: [{ left: K, op: 'cross_up', right: D }, { left: K, op: '<', right: 25 }] } }
        : { method: 'custom', id: newId(), name: t('自訂賣出 {n}', { n }), level: 'sell', rule: { v: RULE_VERSION, all: [{ left: K, op: 'cross_down', right: D }, { left: K, op: '>', right: 75 }] } };
}
const isGroup = (node) => node && (Array.isArray(node.any) || Array.isArray(node.all));

/**
 * @param {HTMLElement} el 分頁容器
 * @param {Object} ctx
 * @param {() => {buy: Array, sell: Array}} ctx.getForm 進階分頁共用的 form（直接修改其中的 custom 項目）
 * @param {() => void} ctx.changed 自訂條件改了（重新試算、自動儲存）
 * @param {(side: string, item: Object) => string} ctx.describe 進階條件的顯示文字（名稱 + 門檻）
 * @param {() => void} ctx.gotoAdvanced
 */
export function createCustomTab(el, ctx) {
    const customOf = (side) => ctx.getForm()[side].map((item, idx) => ({ item, idx })).filter((x) => x.item.method === 'custom');

    // ---------- 畫面 ----------
    const option = (value, label, cur) => `<option value="${esc(value)}"${String(value) === String(cur) ? ' selected' : ''}>${esc(t(label))}</option>`;
    const indSelect = (f, cur, withNum) =>
        `<select class="cr-sel" data-f="${f}">${withNum ? option(NUM, '數值', cur) : ''}${INDICATORS.map((d) => option(d.key, d.label, cur)).join('')}</select>`;
    const numInput = (f, v, cls = '') => `<input class="cr-num ${cls}" type="number" step="any" inputmode="decimal" data-f="${f}" value="${esc(v ?? '')}">`;
    const maInput = (f, operand) => (operand?.ind === 'MA' ? `${numInput(f, operand.n ?? 20, 'short')}<span class="cr-unit">${t('週')}</span>` : '');

    function condHtml(c, path, prefix) {
        const rightIsNum = typeof c.right === 'number';
        const mod = c.consecutive ? 'consecutive' : c.within ? 'within' : '';
        let right = '';
        if (c.op === 'between') {
            const [a, b] = Array.isArray(c.right) ? c.right : [0, 0];
            right = `${numInput('right.a', a, 'short')}<span class="cr-unit">～</span>${numInput('right.b', b, 'short')}`;
        } else if (!UNARY.has(c.op)) {
            right = `${indSelect('right.kind', rightIsNum ? NUM : c.right?.ind, true)}${rightIsNum ? numInput('right.num', c.right) : maInput('right.n', c.right)}`;
        }
        return `<div class="cr-cond" data-path="${path}">
            <span class="cr-prefix">${esc(prefix)}</span>
            ${indSelect('left.ind', c.left?.ind, false)}${maInput('left.n', c.left)}
            <select class="cr-sel op" data-f="op">${OPERATORS.map((o) => option(o.key, o.label, c.op)).join('')}</select>
            ${right}
            <select class="cr-sel mod" data-f="mod">${option('', '本週', mod)}${option('within', 'N 週內曾經', mod)}${option('consecutive', '連續 N 週', mod)}</select>
            ${mod ? `${numInput('modN', c[mod], 'short')}<span class="cr-unit">${t('週')}</span>` : ''}
            <button type="button" class="cr-x" data-act="cr-del" aria-label="${t('移除')}">✕</button>
        </div>`;
    }
    function itemHtml(side, item, idx) {
        const list = Array.isArray(item.rule?.all) ? item.rule.all : [];
        const rows = list
            .map((node, i) => {
                const prefix = i === 0 ? t('當') : t('且');
                if (!isGroup(node)) return condHtml(node, String(i), prefix);
                const inner = (node.any || node.all).map((c, j) => condHtml(c, `${i}.${j}`, j === 0 ? '' : t('或'))).join('');
                return `<div class="cr-group" data-path="${i}"><div class="cr-group-head"><span class="cr-prefix">${esc(prefix)}</span><span>${t('以下任一成立')}</span>
                    <button type="button" class="cr-x" data-act="cr-del-group" aria-label="${t('移除')}">✕</button></div>${inner}
                    <button type="button" class="cr-add-or" data-act="cr-add-or">+ ${t('或')}</button></div>`;
            })
            .join('');
        const errors = validateRule(item.rule, t);
        return `<div class="cr-item ${side}" data-side="${side}" data-idx="${idx}">
            <div class="cr-top">
              <input class="cr-name" data-f="name" maxlength="40" value="${esc(item.name || '')}" placeholder="${t('條件名稱')}">
              <button type="button" class="cr-x" data-act="cr-remove" aria-label="${t('移除')}">✕</button>
            </div>
            <div class="cr-body">${rows || `<div class="cr-empty">${t('還沒有條件')}</div>`}</div>
            <div class="cr-add">
              <button type="button" data-act="cr-add-and">+ ${t('且')}</button>
              <button type="button" data-act="cr-add-group">+ ${t('或（群組）')}</button>
            </div>
            <div class="cr-level"><span>→ ${t('訊號')}</span><select class="cr-sel" data-f="level">${LEVELS[side].map((l) => option(l.value, l.label, item.level || LEVELS[side][0].value)).join('')}</select></div>
            ${errors.length ? `<div class="cr-err">${errors.map((e) => esc(e)).join('<br>')}</div>` : ''}
        </div>`;
    }
    function colHtml(side) {
        const items = customOf(side);
        return `<div class="custom-col ${side}">
            <div class="result-col-title ${side}">${side === 'buy' ? t('自訂買進條件') : t('自訂賣出條件')}</div>
            ${items.map(({ item, idx }) => itemHtml(side, item, idx)).join('') || `<div class="cr-none">${t('無')}</div>`}
            <button type="button" class="add-btn ${side}" data-act="cr-new" data-side="${side}"><span class="add-icon">+</span><span>${side === 'buy' ? t('新增自訂買進') : t('新增自訂賣出')}</span></button>
        </div>`;
    }
    function othersHtml() {
        const form = ctx.getForm();
        const chips = ['buy', 'sell'].flatMap((side) =>
            form[side].filter((item) => item.method !== 'custom').map((item) => `<span class="cr-chip ${side}">${esc(ctx.describe(side, item))}</span>`),
        );
        const copyOpts = ['buy', 'sell'].flatMap((side) =>
            form[side]
                .map((item, idx) => ({ item, idx }))
                .filter(({ item }) => item.method !== 'custom' && methodToRule(item))
                .map(({ item, idx }) => `<option value="${side}:${idx}">${esc(ctx.describe(side, item))}</option>`),
        );
        return `<div class="custom-others">
            <div class="cr-others-title">${t('同時生效的進階條件')}<button type="button" class="cr-link" data-act="cr-goto-adv">${t('到進階分頁編輯')} ›</button></div>
            <div class="cr-chips">${chips.join('') || `<span class="cr-none">${t('無')}</span>`}</div>
            ${copyOpts.length ? `<label class="cr-copy"><span>${t('複製成自訂')}</span><select class="cr-sel" data-act="cr-copy"><option value="">${t('選擇進階條件…')}</option>${copyOpts.join('')}</select></label>` : ''}
        </div>`;
    }
    function render() {
        el.innerHTML = `<div class="policy-section custom-section">
            <div class="section-header"><span class="section-title">🧪 ${t('自訂策略')}</span></div>
            <p class="simple-hint">${t('用「當…且…或…」組出條件，條件成立的那一週就產生訊號；之後一樣經過「搭配」條件、分批賣出比例與回測統計。')}</p>
            <div class="custom-cols">${colHtml('buy')}${colHtml('sell')}</div>
            ${othersHtml()}
          </div>`;
    }
    // 只重畫一張條件卡（保留其他卡片的輸入狀態）
    function rerenderItem(side, idx) {
        const box = el.querySelector(`.cr-item[data-side="${side}"][data-idx="${idx}"]`);
        const item = ctx.getForm()[side][idx];
        if (box && item) box.outerHTML = itemHtml(side, item, idx);
        else render();
    }

    // ---------- 資料操作 ----------
    const locate = (target) => {
        const box = target.closest('.cr-item');
        if (!box) return null;
        const side = box.dataset.side;
        const idx = +box.dataset.idx;
        const item = ctx.getForm()[side]?.[idx];
        if (!item) return null;
        if (!item.rule || !Array.isArray(item.rule.all)) item.rule = { v: RULE_VERSION, all: [] };
        const pathEl = target.closest('[data-path]');
        const path = pathEl ? pathEl.dataset.path.split('.').map(Number) : null;
        return { side, idx, item, path };
    };
    const nodeAt = (item, path) => {
        const top = item.rule.all[path[0]];
        return path.length > 1 ? (top.any || top.all)[path[1]] : top;
    };
    // 依欄位更新條件；回傳 true 代表結構改變（需要重畫）
    function setField(c, f, raw) {
        const n = Number(raw);
        switch (f) {
            case 'left.ind':
                c.left = raw === 'MA' ? { ind: 'MA', n: c.left?.n || 20 } : { ind: raw };
                return true;
            case 'left.n':
                if (Number.isInteger(n) && n >= 2) c.left.n = n;
                return false;
            case 'op': {
                const wasUnary = UNARY.has(c.op);
                const wasBetween = c.op === 'between';
                c.op = raw;
                if (raw === 'between') c.right = [0, 50];
                else if (UNARY.has(raw)) delete c.right;
                else if (wasUnary || wasBetween) c.right = 20;
                return true;
            }
            case 'right.kind':
                c.right = raw === NUM ? 20 : raw === 'MA' ? { ind: 'MA', n: 20 } : { ind: raw };
                return true;
            case 'right.num':
                if (raw !== '' && Number.isFinite(n)) c.right = n;
                return false;
            case 'right.n':
                if (Number.isInteger(n) && n >= 2) c.right.n = n;
                return false;
            case 'right.a':
            case 'right.b':
                if (raw !== '' && Number.isFinite(n)) c.right[f === 'right.a' ? 0 : 1] = n;
                return false;
            case 'mod':
                delete c.within;
                delete c.consecutive;
                if (raw) c[raw] = 2;
                return true;
            case 'modN': {
                const key = c.consecutive ? 'consecutive' : 'within';
                if (Number.isInteger(n) && n >= 1) c[key] = n;
                return false;
            }
            default:
                return false;
        }
    }

    function onChangeOrInput(e) {
        const target = e.target;
        if (target.dataset.act === 'cr-copy') {
            if (e.type === 'change' && target.value) copyFromAdvanced(target.value);
            return;
        }
        const f = target.dataset.f;
        if (!f) return;
        const loc = locate(target);
        if (!loc) return;
        const isSelect = target.tagName === 'SELECT';
        // select 只處理 change；輸入框只處理 input（避免同一次修改處理兩次）
        if (isSelect !== (e.type === 'change')) return;
        if (f === 'name') loc.item.name = target.value.slice(0, 40);
        else if (f === 'level') loc.item.level = target.value;
        else if (loc.path) {
            const structural = setField(nodeAt(loc.item, loc.path), f, target.value);
            if (structural) rerenderItem(loc.side, loc.idx);
            else refreshErrors(loc);
        }
        ctx.changed();
    }
    function refreshErrors(loc) {
        const box = el.querySelector(`.cr-item[data-side="${loc.side}"][data-idx="${loc.idx}"]`);
        if (!box) return;
        const errors = validateRule(loc.item.rule, t);
        let err = box.querySelector('.cr-err');
        if (!errors.length) return err?.remove();
        if (!err) {
            err = document.createElement('div');
            err.className = 'cr-err';
            box.appendChild(err);
        }
        err.innerHTML = errors.map((x) => esc(x)).join('<br>');
    }
    function copyFromAdvanced(value) {
        const [side, idxStr] = value.split(':');
        const form = ctx.getForm();
        const src = form[side]?.[+idxStr];
        const conv = src && methodToRule(src);
        if (!conv) return;
        const level = LEVELS[side].some((l) => l.value === conv.level) ? conv.level : LEVELS[side][0].value;
        form[side].push({ method: 'custom', id: newId(), name: ctx.describe(side, src), level, rule: conv.rule });
        toast(conv.exact ? t('已複製成自訂條件；原本的進階條件仍保留，要取代請到進階分頁移除') : t('已複製成自訂條件（語意為近似）；原本的進階條件仍保留，要取代請到進階分頁移除'));
        render();
        ctx.changed();
    }
    function onClick(e) {
        const a = e.target.closest('[data-act^="cr-"]');
        if (!a || a.tagName === 'SELECT') return;
        const act = a.dataset.act;
        const form = ctx.getForm();
        if (act === 'cr-new') {
            const side = a.dataset.side;
            form[side].push(newItem(side, customOf(side).length + 1));
            render();
            return ctx.changed();
        }
        if (act === 'cr-goto-adv') return ctx.gotoAdvanced();
        const loc = locate(a);
        if (!loc) return;
        const all = loc.item.rule.all;
        if (act === 'cr-remove') {
            form[loc.side].splice(loc.idx, 1);
            render();
        } else if (act === 'cr-add-and') {
            all.push(newCond());
            rerenderItem(loc.side, loc.idx);
        } else if (act === 'cr-add-group') {
            all.push({ any: [newCond(), { left: { ind: 'RSI' }, op: '<', right: 30 }] });
            rerenderItem(loc.side, loc.idx);
        } else if (act === 'cr-add-or') {
            const g = all[loc.path[0]];
            (g.any || g.all).push(newCond());
            rerenderItem(loc.side, loc.idx);
        } else if (act === 'cr-del-group') {
            all.splice(loc.path[0], 1);
            rerenderItem(loc.side, loc.idx);
        } else if (act === 'cr-del') {
            if (loc.path.length > 1) {
                const g = all[loc.path[0]];
                const list = g.any || g.all;
                list.splice(loc.path[1], 1);
                if (list.length === 0) all.splice(loc.path[0], 1);
            } else all.splice(loc.path[0], 1);
            rerenderItem(loc.side, loc.idx);
        } else return;
        ctx.changed();
    }
    el.addEventListener('input', onChangeOrInput);
    el.addEventListener('change', onChangeOrInput);
    el.addEventListener('click', onClick);

    return { show: render, refresh: render };
}
