// 投資策略「簡易」分頁：範本卡片（每張卡片直接顯示這檔股票的回測結果）、調整 1～3 個參數、一鍵最佳化、套用。
// 套用後就是一般的 policySettings，可以再按「在進階中編輯」切到進階分頁微調（單向）。
import * as store from '../store.js';
import { esc, t } from '../util.js';
import { TEMPLATES, templateById, normalizeParams, buildSettings, gridCombos } from './policy-templates.js';

const SPIN = '<i class="spin-icon" aria-hidden="true"></i>';
const PREVIEW_DELAY = 800;
const CHUNK_SIZE = 60;
const MIN_SELLS = 3; // 一鍵最佳化：有賣出的範本至少要有幾次賣出才不打折（避免挑到只靠一兩筆運氣的參數）

/**
 * @param {HTMLElement} el 分頁容器
 * @param {Object} ctx
 * @param {string} ctx.stockId
 * @param {() => ({id, params}|null)} ctx.getTemplate 目前策略套用的範本
 * @param {(settings, stats, opts?: {advanced?: boolean}) => void} ctx.apply 套用範本產生的設定
 * @param {() => boolean} ctx.isDisposed
 * @param {Object} ctx.fmt { rate, rateClass, annual }
 */
export function createSimpleTab(el, ctx) {
    const { fmt } = ctx;
    const saved = ctx.getTemplate();
    // 每張卡片的狀態
    const cards = TEMPLATES.map((tpl) => ({
        tpl,
        params: normalizeParams(tpl, saved?.id === tpl.id ? saved.params : null),
        stats: null,
        loading: false,
        again: false,
        timer: null,
        optimizing: false,
        optText: '',
        optNote: '',
    }));
    const cardOf = (id) => cards.find((c) => c.tpl.id === id);
    let started = false;

    // 參數輸入框
    function paramHtml(card, p) {
        const v = card.params[p.key];
        const input =
            p.type === 'choice'
                ? `<select class="tpl-input" data-tpl="${card.tpl.id}" data-key="${p.key}">${p.choices
                      .map((c) => `<option value="${esc(c.value)}"${c.value === v ? ' selected' : ''}>${esc(t(c.label))}</option>`)
                      .join('')}</select>`
                : `<input class="tpl-input" type="number" inputmode="numeric" data-tpl="${card.tpl.id}" data-key="${p.key}" value="${esc(v)}" min="${p.min}" max="${p.max}" step="${p.step}">`;
        return `<label class="tpl-param"><span class="tpl-param-label">${esc(t(p.label))}</span>${input}${p.unit ? `<span class="tpl-param-unit">${esc(t(p.unit))}</span>` : ''}</label>`;
    }
    function statsHtml(card) {
        if (card.loading || (!card.stats && !started)) return `<div class="tpl-stats loading">${SPIN}${t('回測中...')}</div>`;
        const st = card.stats;
        if (!st) return `<div class="tpl-stats empty">${t('尚無回測資料')}</div>`;
        const cell = (label, value, cls = '', wide = false) => `<div class="tpl-stat${wide ? ' wide' : ''}"><span>${label}</span><b class="${cls}">${esc(value)}</b></div>`;
        return `<div class="tpl-stats">
          ${cell(t('年化報酬率'), fmt.rate(st.cagr), fmt.rateClass(st.cagr))}
          ${cell(t('累積報酬率'), fmt.rate(st.totalReturn), fmt.rateClass(st.totalReturn))}
          ${cell(t('最差報酬率'), fmt.rate(st.worstReturn), fmt.rateClass(st.worstReturn))}
          ${cell(t('買 / 賣次數'), `${fmt.annual(st.annualBuyCount)} / ${fmt.annual(st.annualSellCount)}`, '', true)}
        </div>`;
    }
    function cardHtml(card) {
        const { tpl } = card;
        const active = ctx.getTemplate()?.id === tpl.id;
        return `<div class="tpl-card${active ? ' active' : ''}" data-card="${tpl.id}">
          <div class="tpl-head"><span class="tpl-icon">${tpl.icon}</span><span class="tpl-name">${esc(t(tpl.name))}</span>
            ${tpl.recommended ? `<span class="tpl-tag rec">${t('推薦')}</span>` : ''}${active ? `<span class="tpl-tag on">${t('使用中')}</span>` : ''}</div>
          <p class="tpl-desc">${esc(t(tpl.desc))}</p>
          <div class="tpl-params">${tpl.params.map((p) => paramHtml(card, p)).join('')}</div>
          <div data-ref="stats">${statsHtml(card)}</div>
          <div class="tpl-opt-note" data-ref="note"${card.optNote ? '' : ' hidden'}>${esc(card.optNote)}</div>
          <div class="tpl-actions">
            <button type="button" class="tpl-btn apply" data-act="tpl-apply" data-tpl="${tpl.id}">${active ? t('更新套用') : t('套用')}</button>
            <button type="button" class="tpl-btn opt" data-act="tpl-opt" data-tpl="${tpl.id}"${card.optimizing ? ' disabled' : ''}>${card.optimizing ? `${SPIN}${esc(card.optText)}` : `🔍 ${t('最佳化')}`}</button>
            <button type="button" class="tpl-btn adv" data-act="tpl-adv" data-tpl="${tpl.id}">${t('在進階中編輯')}</button>
          </div>
        </div>`;
    }
    function render() {
        el.innerHTML = `<div class="policy-section simple-section">
            <div class="section-header"><span class="section-title">🧩 ${t('策略範本')}</span></div>
            <p class="simple-hint">${t('每張卡片都是用這檔股票的全部歷史週線回測的結果。調整參數會自動重算，滿意就按「套用」。')}</p>
            <div class="tpl-grid">${cards.map(cardHtml).join('')}</div>
          </div>`;
    }
    // 只重畫單張卡片的回測 / 按鈕（避免打字時輸入框被重建而失去焦點）
    function refreshCard(card) {
        const box = el.querySelector(`[data-card="${card.tpl.id}"]`);
        if (!box) return;
        box.querySelector('[data-ref="stats"]').innerHTML = statsHtml(card);
        const note = box.querySelector('[data-ref="note"]');
        note.hidden = !card.optNote;
        note.textContent = card.optNote;
        const opt = box.querySelector('[data-act="tpl-opt"]');
        opt.disabled = card.optimizing;
        opt.innerHTML = card.optimizing ? `${SPIN}${esc(card.optText)}` : `🔍 ${t('最佳化')}`;
    }

    async function backtest(card) {
        if (ctx.isDisposed()) return;
        if (card.loading) {
            card.again = true;
            return;
        }
        card.loading = true;
        refreshCard(card);
        try {
            const s = buildSettings(card.tpl, card.params);
            const policySettings = { ...s, sell1_ratio: Number(s.sell1_ratio), sell2_ratio: Number(s.sell2_ratio) };
            const result = await store.runTask(
                'policy',
                'calcSinglePolicy',
                { stockId: ctx.stockId, newDailyData: [], policySettings, type: 'priceChange', skipSave: true, star: store.get(ctx.stockId)?.star || 0 },
                120000,
            );
            card.stats = result?.success && result.policy?.stats ? result.policy.stats : null;
        } catch (error) {
            console.error(`範本回測失敗 ${card.tpl.id}:`, error);
            card.stats = null;
        } finally {
            card.loading = false;
            if (!ctx.isDisposed()) {
                refreshCard(card);
                if (card.again) {
                    card.again = false;
                    backtest(card);
                }
            }
        }
    }

    // 一鍵最佳化：只掃描這個範本的 1～3 個參數（重用 worker 的 optimizePolicy，近 6 年資料）
    async function optimize(card) {
        if (card.optimizing) return;
        const { tpl } = card;
        const combos = gridCombos(tpl, card.params);
        const base = tpl.build(card.params);
        const payload = combos.map((params, index) => {
            const s = tpl.build(params);
            return { index, buy: s.buy, sell: s.sell };
        });
        const chunks = [];
        for (let i = 0; i < payload.length; i += CHUNK_SIZE) chunks.push(payload.slice(i, i + CHUNK_SIZE));
        card.optimizing = true;
        card.optNote = '';
        card.optText = '0%';
        refreshCard(card);
        const results = new Map();
        try {
            let next = 0;
            let done = 0;
            const lanes = Math.max(1, Math.min(store.poolSize('policy'), chunks.length));
            await Promise.all(
                Array.from({ length: lanes }, async () => {
                    while (next < chunks.length) {
                        if (ctx.isDisposed()) throw new Error('已取消');
                        const chunk = chunks[next++];
                        const res = await store.runTask(
                            'policy',
                            'optimizePolicy',
                            {
                                stockId: ctx.stockId,
                                baseSettings: { operationType: base.operationType, sell1_ratio: base.sell1_ratio, sell2_ratio: base.sell2_ratio },
                                star: store.get(ctx.stockId)?.star || 0,
                                combos: chunk,
                            },
                            120000,
                        );
                        if (res && Array.isArray(res.results)) res.results.forEach((r) => results.set(r.index, r));
                        else if (res?.error) throw new Error(res.error);
                        done += chunk.length;
                        card.optText = `${Math.round((done / payload.length) * 100)}%`;
                        refreshCard(card);
                    }
                }),
            );
            // 評分：年化報酬率；有賣出的範本賣出次數太少時打折
            let best = null;
            let bestScore = -Infinity;
            combos.forEach((params, i) => {
                const r = results.get(i);
                const cagr = r?.stats?.cagr;
                if (typeof cagr !== 'number' || !Number.isFinite(cagr)) return;
                if (!tpl.noSell && !(r.sellCount >= 1)) return;
                const factor = tpl.noSell ? 1 : Math.min(1, r.sellCount / MIN_SELLS);
                const score = cagr >= 0 ? cagr * factor : cagr / Math.max(factor, 0.1);
                if (score > bestScore) {
                    bestScore = score;
                    best = { params, stats: r.stats };
                }
            });
            if (!best) {
                card.optNote = t('找不到有效的參數組合（資料可能不足）');
            } else {
                card.params = { ...best.params };
                card.optNote = t('近 6 年回測最佳：年化 {rate}（試算 {n} 組），已填入參數', { rate: fmt.rate(best.stats.cagr), n: combos.length });
                // 參數改了 → 整張卡片重畫（輸入框要換值），再用全部歷史重新回測
                const box = el.querySelector(`[data-card="${tpl.id}"]`);
                if (box) box.outerHTML = cardHtml(card);
                backtest(card);
            }
        } catch (error) {
            if (!ctx.isDisposed()) {
                console.error(`範本最佳化失敗 ${tpl.id}:`, error);
                card.optNote = t('計算失敗：{msg}', { msg: error.message });
            }
        } finally {
            card.optimizing = false;
            if (!ctx.isDisposed()) refreshCard(card);
        }
    }

    function onInput(e) {
        const inp = e.target.closest('.tpl-input');
        if (!inp) return;
        const card = cardOf(inp.dataset.tpl);
        const p = card?.tpl.params.find((x) => x.key === inp.dataset.key);
        if (!p) return;
        if (p.type === 'number') {
            const v = Number(inp.value);
            if (inp.value === '' || !Number.isFinite(v)) return;
            card.params[p.key] = Math.min(p.max, Math.max(p.min, v));
        } else card.params[p.key] = inp.value;
        card.optNote = '';
        clearTimeout(card.timer);
        card.timer = setTimeout(() => backtest(card), PREVIEW_DELAY);
    }
    // 離開輸入框時把超出範圍的值改回夾住後的值
    function onBlur(e) {
        const inp = e.target.closest('input.tpl-input');
        if (!inp) return;
        const card = cardOf(inp.dataset.tpl);
        if (card) inp.value = card.params[inp.dataset.key];
    }
    function onClick(e) {
        const a = e.target.closest('[data-act^="tpl-"]');
        if (!a) return;
        const card = cardOf(a.dataset.tpl);
        if (!card) return;
        const act = a.dataset.act;
        if (act === 'tpl-opt') return optimize(card);
        const settings = buildSettings(card.tpl, card.params);
        ctx.apply(settings, card.loading ? null : card.stats, { advanced: act === 'tpl-adv' });
        render();
    }
    el.addEventListener('input', onInput);
    el.addEventListener('change', onInput);
    el.addEventListener('focusout', onBlur);
    el.addEventListener('click', onClick);

    return {
        /** 第一次切到簡易分頁時才開始回測（避免進階使用者白跑 7 次回測） */
        show() {
            render();
            if (started) return;
            started = true;
            cards.forEach((c) => backtest(c));
        },
        /** 目前策略改了（例如在進階分頁編輯），重畫「使用中」標記 */
        refresh() {
            if (started) render();
        },
        dispose() {
            cards.forEach((c) => clearTimeout(c.timer));
        },
    };
}

export { templateById };
