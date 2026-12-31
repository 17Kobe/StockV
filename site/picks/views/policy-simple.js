/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 投資策略「簡易」分頁（照派網 / 幣安策略機器人的流程）：
//   第一層：策略清單，每個策略只有圖示、名稱、一句話和這檔股票的回測年化報酬，點一下進詳情。
//   第二層：策略詳情，一張用這檔股票週線畫的說明圖（買賣點 + 策略在看的線，參數一拉就跟著變）、
//           一句白話說明、1～3 個拉桿、三個大數字和「套用」按鈕。
// 套用後就是一般的 policySettings，可以按「在進階中編輯」切到進階分頁微調（單向）。
import * as store from '../store.js';
import { esc, t } from '../util.js';
import { TEMPLATES, normalizeParams, buildSettings, gridCombos } from './policy-templates.js';
import { strategyChart } from './policy-sim-chart.js';

const SPIN = '<i class="spin-icon" aria-hidden="true"></i>';
const PREVIEW_DELAY = 600;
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
    const cards = TEMPLATES.map((tpl) => ({
        tpl,
        params: normalizeParams(tpl, saved?.id === tpl.id ? saved.params : null),
        stats: null,
        history: [],
        loading: false,
        again: false,
        timer: null,
        optimizing: false,
        optText: '',
        note: '',
    }));
    const cardOf = (id) => cards.find((c) => c.tpl.id === id);
    let started = false;
    let openId = null; // 目前開著詳情的範本；null = 清單
    let data = null; // { weekly, kdj }：說明圖用的週線
    let resizeObs = null;

    const active = () => ctx.getTemplate();
    const isActive = (card) => active()?.id === card.tpl.id;
    const sameParams = (card) => isActive(card) && JSON.stringify(normalizeParams(card.tpl, active().params)) === JSON.stringify(card.params);
    const explainText = (card) => {
        const [text, p] = card.tpl.explain(card.params);
        return t(text, p);
    };

    // ---------- 第一層：清單 ----------
    function rateHtml(card) {
        if (card.loading && !card.stats) return `<span class="sp-rate">${SPIN}</span>`;
        const v = card.stats?.cagr;
        if (typeof v !== 'number') return `<span class="sp-rate">-</span>`;
        return `<span class="sp-rate ${fmt.rateClass(v)}">${esc(fmt.rate(v))}<small>${t('年化')}</small></span>`;
    }
    function listHtml() {
        return `<div class="policy-section simple-section">
            <div class="sp-head"><b>${t('選一個策略')}</b><span>${t('右邊是這檔股票過去的回測年化報酬')}</span></div>
            <div class="sp-list">${cards
                .map(
                    (card) => `<button type="button" class="sp-tile${isActive(card) ? ' active' : ''}" data-act="sp-open" data-tpl="${card.tpl.id}">
                  <span class="sp-ic">${card.tpl.icon}</span>
                  <span class="sp-main"><span class="sp-name">${esc(t(card.tpl.name))}${card.tpl.recommended ? `<i class="sp-tag rec">${t('推薦')}</i>` : ''}${isActive(card) ? `<i class="sp-tag on">${t('使用中')}</i>` : ''}</span>
                  <span class="sp-tagline">${esc(t(card.tpl.tagline))}</span></span>
                  <span data-ref="rate-${card.tpl.id}">${rateHtml(card)}</span>
                  <span class="sp-go">›</span>
                </button>`,
                )
                .join('')}</div>
          </div>`;
    }

    // ---------- 第二層：詳情 ----------
    function paramHtml(card, p) {
        const v = card.params[p.key];
        if (p.type === 'choice') {
            return `<div class="sp-param"><div class="sp-param-top"><span>${esc(t(p.label))}</span></div>
              <div class="sp-seg">${p.choices
                  .map((c) => `<button type="button" class="${c.value === v ? 'on' : ''}" data-act="sp-choice" data-key="${p.key}" data-value="${esc(c.value)}">${esc(t(c.label))}</button>`)
                  .join('')}</div></div>`;
        }
        return `<div class="sp-param"><div class="sp-param-top"><span>${esc(t(p.label))}</span><b data-ref="val-${p.key}">${esc(v)}<small>${esc(t(p.unit || ''))}</small></b></div>
          <input class="sp-range" type="range" data-key="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${esc(v)}">
          <div class="sp-range-ends"><span>${p.min}</span><span>${p.max}</span></div></div>`;
    }
    function resultHtml(card) {
        const st = card.stats;
        if (!st) return `<div class="sp-result loading">${card.loading ? `${SPIN}${t('回測中...')}` : t('尚無回測資料')}</div>`;
        const big = (label, v) => `<div class="sp-big"><b class="${fmt.rateClass(v)}">${esc(fmt.rate(v))}</b><span>${label}</span></div>`;
        return `<div class="sp-result${card.loading ? ' stale' : ''}">
            <div class="sp-bigs">${big(t('年化報酬率'), st.cagr)}${big(t('累積報酬率'), st.totalReturn)}${
                // 只買不賣的定投沒有「一筆」交易可比，改顯示每年買幾次
                card.tpl.noSell
                    ? `<div class="sp-big"><b>${esc(fmt.annual(st.annualBuyCount))}</b><span>${t('每年買進')}</span></div>`
                    : big(t('最差一筆'), st.worstReturn)
            }</div>
            ${card.tpl.noSell ? '' : `<div class="sp-sub">${t('平均每年買 {b}、賣 {s}', { b: fmt.annual(st.annualBuyCount), s: fmt.annual(st.annualSellCount) })}</div>`}
          </div>`;
    }
    function applyBtnHtml(card) {
        if (sameParams(card)) return `<button type="button" class="sp-apply done" data-act="sp-apply">✓ ${t('使用中')}</button>`;
        return `<button type="button" class="sp-apply" data-act="sp-apply">${isActive(card) ? t('更新為這組參數') : t('套用此策略')}</button>`;
    }
    function detailHtml(card) {
        const { tpl } = card;
        return `<div class="policy-section simple-section sp-detail" data-card="${tpl.id}">
            <button type="button" class="sp-back" data-act="sp-back">‹ ${t('全部策略')}</button>
            <div class="sp-title"><span class="sp-ic">${tpl.icon}</span><span>${esc(t(tpl.name))}</span>${isActive(card) ? `<i class="sp-tag on">${t('使用中')}</i>` : ''}</div>
            <p class="sp-explain" data-ref="explain">${esc(explainText(card))}</p>
            <div class="sp-chart" data-ref="chart"></div>
            <div class="sp-legend" data-ref="legend"></div>
            <div class="sp-params">${tpl.params.map((p) => paramHtml(card, p)).join('')}</div>
            <div data-ref="result">${resultHtml(card)}</div>
            <div data-ref="apply">${applyBtnHtml(card)}</div>
            <div class="sp-links">
              <button type="button" data-act="sp-opt"${card.optimizing ? ' disabled' : ''}>${card.optimizing ? `${SPIN}${esc(card.optText)}` : `🔍 ${t('幫我找最佳參數')}`}</button>
              <button type="button" data-act="sp-adv">${t('在進階中編輯')} ›</button>
            </div>
            <div class="sp-note" data-ref="note"${card.note ? '' : ' hidden'}>${esc(card.note)}</div>
          </div>`;
    }
    const $ = (ref) => el.querySelector(`[data-ref="${ref}"]`);
    function drawChart(card) {
        const box = $('chart');
        if (!box) return;
        if (!data) {
            box.innerHTML = `<div class="sp-chart-empty">${SPIN}${t('載入走勢中...')}</div>`;
            return;
        }
        const { svg, legend } = strategyChart({
            weekly: data.weekly,
            kdj: data.kdj,
            history: card.history,
            chart: card.tpl.chart,
            params: card.params,
            width: box.clientWidth || 600,
        });
        box.innerHTML = svg || `<div class="sp-chart-empty">${t('沒有週線資料')}</div>`;
        $('legend').innerHTML = legend.map(([cls, label]) => `<span class="sp-lg"><i class="${cls}"></i>${esc(label)}</span>`).join('');
    }
    // 只更新詳情中會變的部分（拉桿拖曳時不重建整個畫面）
    function refreshDetail(card, { chart = true } = {}) {
        if (openId !== card.tpl.id || !$('result')) return;
        $('explain').textContent = explainText(card);
        $('result').innerHTML = resultHtml(card);
        $('apply').innerHTML = applyBtnHtml(card);
        const note = $('note');
        note.hidden = !card.note;
        note.textContent = card.note;
        const opt = el.querySelector('[data-act="sp-opt"]');
        opt.disabled = card.optimizing;
        opt.innerHTML = card.optimizing ? `${SPIN}${esc(card.optText)}` : `🔍 ${t('幫我找最佳參數')}`;
        if (chart) drawChart(card);
    }

    function render() {
        resizeObs?.disconnect();
        const card = openId && cardOf(openId);
        el.innerHTML = card ? detailHtml(card) : listHtml();
        if (!card) return;
        drawChart(card);
        // 容器寬度改變（旋轉手機、拉視窗）就重畫，圖上的字才不會被縮放
        let lastW = $('chart')?.clientWidth;
        resizeObs = new ResizeObserver(() => {
            const w = $('chart')?.clientWidth;
            if (w && w !== lastW) {
                lastW = w;
                drawChart(card);
            }
        });
        resizeObs.observe($('chart'));
    }

    // ---------- 回測與最佳化 ----------
    async function backtest(card) {
        if (ctx.isDisposed()) return;
        if (card.loading) {
            card.again = true;
            return;
        }
        card.loading = true;
        refreshDetail(card, { chart: false });
        try {
            const s = buildSettings(card.tpl, card.params);
            const policySettings = { ...s, sell1_ratio: Number(s.sell1_ratio), sell2_ratio: Number(s.sell2_ratio) };
            const result = await store.runTask(
                'policy',
                'calcSinglePolicy',
                { stockId: ctx.stockId, newDailyData: [], policySettings, type: 'priceChange', skipSave: true, star: store.get(ctx.stockId)?.star || 0 },
                120000,
            );
            const ok = result?.success && result.policy;
            card.stats = ok ? result.policy.stats || null : null;
            card.history = ok ? result.policy.history || [] : [];
            // 順便拿回測用的週線畫說明圖（第一次）
            if (!data && result?.weekly?.length) data = { weekly: result.weekly, kdj: result.weeklyKdj || [] };
        } catch (error) {
            console.error(`範本回測失敗 ${card.tpl.id}:`, error);
            card.stats = null;
            card.history = [];
        } finally {
            card.loading = false;
            if (!ctx.isDisposed()) {
                const rate = $(`rate-${card.tpl.id}`);
                if (rate) rate.innerHTML = rateHtml(card);
                refreshDetail(card);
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
        card.note = '';
        card.optText = '0%';
        refreshDetail(card, { chart: false });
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
                        refreshDetail(card, { chart: false });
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
            if (!best) card.note = t('找不到有效的參數組合（資料可能不足）');
            else {
                card.params = { ...best.params };
                card.note = t('近 6 年回測最佳：年化 {rate}（試算 {n} 組），已調好參數', { rate: fmt.rate(best.stats.cagr), n: combos.length });
                card.optimizing = false;
                if (openId === tpl.id) render(); // 拉桿要換位置
                backtest(card);
            }
        } catch (error) {
            if (!ctx.isDisposed()) {
                console.error(`範本最佳化失敗 ${tpl.id}:`, error);
                card.note = t('計算失敗：{msg}', { msg: error.message });
            }
        } finally {
            card.optimizing = false;
            if (!ctx.isDisposed()) refreshDetail(card, { chart: false });
        }
    }

    // ---------- 事件 ----------
    function paramChanged(card) {
        card.note = '';
        refreshDetail(card); // 說明文字、線馬上更新，買賣點等回測完再更新
        clearTimeout(card.timer);
        card.timer = setTimeout(() => backtest(card), PREVIEW_DELAY);
    }
    el.addEventListener('input', (e) => {
        const inp = e.target.closest('.sp-range');
        const card = openId && cardOf(openId);
        if (!inp || !card) return;
        const p = card.tpl.params.find((x) => x.key === inp.dataset.key);
        card.params[p.key] = Number(inp.value);
        const val = $(`val-${p.key}`);
        if (val) val.firstChild.textContent = inp.value;
        paramChanged(card);
    });
    el.addEventListener('click', (e) => {
        const a = e.target.closest('[data-act^="sp-"]');
        if (!a) return;
        const act = a.dataset.act;
        if (act === 'sp-open') {
            openId = a.dataset.tpl;
            render();
            el.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
            return;
        }
        if (act === 'sp-back') {
            openId = null;
            return render();
        }
        const card = openId && cardOf(openId);
        if (!card) return;
        if (act === 'sp-choice') {
            card.params[a.dataset.key] = a.dataset.value;
            a.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === a));
            paramChanged(card);
        } else if (act === 'sp-opt') optimize(card);
        else if (act === 'sp-apply' || act === 'sp-adv') {
            if (act === 'sp-apply' && sameParams(card)) return;
            ctx.apply(buildSettings(card.tpl, card.params), card.loading ? null : card.stats, { advanced: act === 'sp-adv' });
            if (act === 'sp-apply') render();
        }
    });

    return {
        /** 切到簡易分頁：有套用中的範本就直接開它的詳情；第一次才開始回測 */
        show() {
            if (!started) {
                started = true;
                openId = active()?.id || null;
                render();
                // 目前開著的那張先算，清單其他的接著算
                const first = openId && cardOf(openId);
                if (first) backtest(first);
                cards.filter((c) => c !== first).forEach((c) => backtest(c));
                return;
            }
            render();
        },
        /** 目前策略改了（例如在進階分頁編輯），重畫「使用中」標記 */
        refresh() {
            if (started) render();
        },
        dispose() {
            resizeObs?.disconnect();
            cards.forEach((c) => clearTimeout(c.timer));
        },
    };
}
