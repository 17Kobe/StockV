// 個股頁的各種對話框（對應 iKDx 的 SheetStockTrade / SheetStockPolicy / SheetStockMore / DialogSignal /
// DialogPolicyResult / DialogTradeHolding / DialogEps / DialogRoe / DialogPeRiver / DialogDividend / StockSearch）
import * as store from './store.js';
import { kdSvg, rsiSvg, kSvg, seriesSvg } from './charts.js';
import { fetchAllStocks, isUS } from './data.js';
import {
    t,
    esc,
    num,
    fmtNum,
    fmtPct,
    fmtMoney,
    fmtYmd,
    fmtPriceDate,
    priceHtml,
    dirClass,
    signalClass,
    opOf,
    OP,
    METRICS,
    metricVal,
    isETF,
    logoSvg,
    isDark,
    toast,
    openDialog,
    confirmDialog,
} from './util.js';

/* ================= 策略選項（同 iKDx SheetStockPolicy） ================= */
export const BUY_OPTS = [
    ['kd_gold', '週 KD 黃金交叉', 40, '以下'],
    ['kd_w', '週 KD 形成 W 底', 2, '個以上'],
    ['previous_buy_down', '搭配 前買價跌超過', 5, '% 以上'],
    ['kd_k_value', '週 KD 的 K 值', 70, '以下'],
    ['kd_turn_up', '週 KD 往上轉折', 40, '以下'],
    ['rsi_over_sold', '週 RSI 超賣', 5, '以下'],
    ['rsi_w', '週 RSI 形成 W 底', 2, '個以上'],
    ['rsi_turn_up', '週 RSI 往上轉折', 10, '以下'],
    ['cost_down', '搭配 成本價跌超過', 5, '% 以上'],
    ['annual_fixed_date_buy', '每年固定日買', '10/01', '買'],
    ['monthly_fixed_date_buy', '每月定期定額買', 15, '日買入1單位'],
].map(([value, label, def, desc]) => ({ value, label, def, desc }));
export const SELL_OPTS = [
    ['kd_dead', '週 KD 死亡交叉', 80, '以上'],
    ['rsi_over_bought', '週 RSI 超買', 95, '以上'],
    ['rsi_m', '週 RSI 形成 M 頭', 2, '個以上'],
    ['earn', '搭配 絕對正報酬', 0, '% 以上'],
    ['previous_sell_up', '搭配 前賣價漲超過', 5, '% 以上'],
    ['rsi_value', '週 RSI 的值', 88, '以上'],
    ['kd_turn_down', '週 KD 往下轉折', 80, '以上'],
    ['kd_m', '週 KD 形成 M 頭', 2, '個以上'],
    ['rsi_turn_down', '週 RSI 往下轉折', 90, '以上'],
    ['take_profit', '停利', 10, '%'],
    ['stop_loss', '停損', 10, '%'],
    ['annual_fixed_date_sell', '每年固定日賣', '5/01', '賣'],
].map(([value, label, def, desc]) => ({ value, label, def, desc }));
const REASON = Object.fromEntries([...BUY_OPTS, ...SELL_OPTS].map((o) => [o.value, o.label.replace(/^週 |^搭配 /, '')]));
const reasonTags = (arr, cls = '') =>
    (Array.isArray(arr) ? arr : [])
        .map((r) => `<span class="pk-tag ${cls}">${esc(REASON[r] || (typeof r === 'string' ? r : JSON.stringify(r)))}</span>`)
        .join('');

const head = (s) =>
    `${logoSvg(s.id, s.type) ? `<span class="pk-logo">${logoSvg(s.id, s.type)}</span>` : ''}${esc(s.name || s.id)} <small>${esc(s.id)}</small>`;
const kv = (pairs) =>
    `<div class="pk-kv">${pairs.map(([k, v, cls = '']) => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`).join('')}</div>`;
const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const round4 = (v) => Math.round(v * 10000) / 10000;

/* ================= 交易記錄 ================= */
export function tradeDialog(s) {
    let buy = JSON.parse(JSON.stringify(s.trade?.holding || [])).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    let sell = JSON.parse(JSON.stringify(s.trade?.priceDiffHistory || [])).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const unit = isUS(s.type) ? 1 : 1000;
    const d = openDialog({ title: `📒 ${t('交易記錄')}　${head(s)}`, cls: 'wide' });
    let saveT = 0;
    const persist = () => {
        clearTimeout(saveT);
        saveT = setTimeout(() => store.setTrade(s.id, buy, sell).then(render), 250);
    };
    const totals = () => {
        const sh = buy.reduce((a, b) => a + (+b.shares || 0), 0);
        const cost = buy.reduce((a, b) => a + (+b.shares || 0) * (+b.price || 0), 0);
        return { sh, cost, avg: sh ? cost / sh : 0 };
    };
    function render() {
        const cur = store.get(s.id) || s;
        const hs = cur.trade?.holdingStats;
        const tt = totals();
        const ps = cur.trade?.priceDiffHistoryStats;
        const sellShares = tt.sh;
        d.body.innerHTML = `
        <div class="pk-sec">${kv([
            [t('持有股數'), fmtNum(tt.sh, 4)],
            [t('平均成本'), fmtNum(tt.avg, 2)],
            [t('現價'), fmtNum(cur.lastPrice, 2)],
            [t('市值'), hs ? fmtNum(hs.marketValue, 0) : '-'],
            [t('未實現損益'), hs ? fmtMoney(hs.profit) : '-', dirClass(hs?.profit)],
            [t('報酬率'), hs ? fmtPct(hs.returnRate) : '-', dirClass(hs?.returnRate)],
            [t('已實現價差'), ps ? fmtMoney(ps.profit) : '-', dirClass(ps?.profit)],
        ])}</div>
        <div class="pk-sec"><h4>🟥 ${t('買進記錄')}<button class="pk-btn sm brand" data-a="addbuy">＋ ${t('新增買進')}</button></h4>
          <div class="pk-rows">${
              buy.length
                  ? buy
                        .map(
                            (b, i) => `<div class="pk-row" data-i="${i}">
                <label>${t('日期')}<input type="date" data-f="date" value="${esc(b.date || '')}"></label>
                <label>${t('成交價')}<input type="number" inputmode="decimal" step="any" data-f="price" value="${esc(b.price)}"></label>
                <label>${t('股數')}<input type="number" inputmode="decimal" step="any" data-f="shares" value="${esc(b.shares)}"></label>
                <button class="del" data-a="delbuy" aria-label="${t('刪除')}">✕</button></div>`,
                        )
                        .join('')
                  : `<p class="pk-note">${t('還沒有買進記錄')}</p>`
          }</div></div>
        ${
            sellShares > 0
                ? `<div class="pk-sec"><h4>🟩 ${t('賣出')}（${t('依先進先出扣除買進批次')}）</h4>
          <div class="pk-row">
            <label>${t('賣價')}<input type="number" inputmode="decimal" step="any" id="pkSellP" value="${esc(cur.lastPrice ?? '')}"></label>
            <label>${t('股數')}（${t('最多')} ${fmtNum(sellShares, 4)}）<input type="number" inputmode="decimal" step="any" id="pkSellS" value="${esc(Math.min(sellShares, unit))}"></label>
            <label>${t('日期')}<input type="date" id="pkSellD" value="${today()}"></label>
            <button class="pk-btn sm warn" data-a="sell" style="align-self:flex-end">${t('賣出')}</button>
          </div><p class="pk-note" id="pkSellEst"></p></div>`
                : ''
        }
        <div class="pk-sec"><h4>📜 ${t('賣出記錄')}</h4>${
            sell.length
                ? `<table class="pk-tbl"><thead><tr><th>${t('日期')}</th><th>${t('賣價')}</th><th>${t('股數')}</th><th>${t('成本價')}</th><th>${t('價差')}</th><th>${t('報酬率')}</th><th></th></tr></thead><tbody>${sell
                      .map(
                          (r, i) =>
                              `<tr><td>${esc(r.date || '')}</td><td>${fmtNum(r.price)}</td><td>${fmtNum(r.shares, 4)}</td><td>${fmtNum(r.avgCostPrice)}</td><td class="${dirClass(r.profit)}">${fmtMoney(r.profit)}</td><td class="${dirClass(r.returnRate)}">${fmtPct(r.returnRate)}</td><td><button class="del pk-btn sm" data-a="delsell" data-i="${i}">✕</button></td></tr>`,
                      )
                      .join('')}</tbody></table>`
                : `<p class="pk-note">${t('還沒有賣出記錄')}</p>`
        }</div>`;
        updEst();
    }
    // 依先進先出算這次賣出的成本與來源批次
    function fifo(shares) {
        const order = buy.map((b, i) => ({ b, i })).sort((x, y) => String(x.b.date || '').localeCompare(String(y.b.date || '')));
        let left = shares,
            cost = 0;
        const sources = [];
        for (const { b, i } of order) {
            if (left <= 0) break;
            const av = +b.shares || 0;
            const take = round4(Math.min(av, left));
            if (take <= 0) continue;
            cost += take * (+b.price || 0);
            sources.push({ i, buyDate: b.date, buyPrice: +b.price || 0, totalBuyShares: av, soldShares: take, exchangeRate: 1 });
            left = round4(left - take);
        }
        return { cost, sources, left };
    }
    function updEst() {
        const el = d.body.querySelector('#pkSellEst');
        if (!el) return;
        const p = +d.body.querySelector('#pkSellP').value,
            sh = +d.body.querySelector('#pkSellS').value;
        if (!(p > 0 && sh > 0)) return (el.textContent = '');
        const { cost } = fifo(sh);
        const profit = p * sh - cost;
        el.innerHTML = `${t('預估價差')} <b class="${dirClass(profit)}">${fmtMoney(profit)}</b>（${fmtPct(cost ? (profit / cost) * 100 : 0)}）`;
    }
    d.body.addEventListener('input', (e) => {
        if (e.target.id === 'pkSellP' || e.target.id === 'pkSellS') return updEst();
        const row = e.target.closest('.pk-row[data-i]');
        const f = e.target.dataset.f;
        if (!row || !f) return;
        const b = buy[+row.dataset.i];
        b[f] = f === 'date' ? e.target.value : parseFloat(e.target.value) || 0;
    });
    d.body.addEventListener('change', (e) => {
        if (e.target.dataset.f) persist();
    });
    d.body.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (!a) return;
        if (a === 'addbuy') {
            buy.unshift({ id: Date.now(), price: (store.get(s.id) || s).lastPrice || 0, shares: unit, type: 'buy', date: today() });
            render();
            persist();
            d.body.querySelector('.pk-row[data-i="0"] input[data-f="price"]')?.focus();
        } else if (a === 'delbuy') {
            const i = +e.target.closest('.pk-row').dataset.i;
            if (!(await confirmDialog(t('確定刪除這筆買進記錄？'), { ok: '刪除', danger: true }))) return;
            buy.splice(i, 1);
            render();
            persist();
        } else if (a === 'delsell') {
            const i = +e.target.closest('[data-i]').dataset.i;
            if (!(await confirmDialog(t('確定刪除這筆賣出記錄？（不會把股數加回買進記錄）'), { ok: '刪除', danger: true }))) return;
            sell.splice(i, 1);
            render();
            persist();
        } else if (a === 'sell') {
            const p = +d.body.querySelector('#pkSellP').value,
                sh = +d.body.querySelector('#pkSellS').value,
                date = d.body.querySelector('#pkSellD').value || today();
            const total = totals().sh;
            if (!(p > 0 && sh > 0) || sh > total + 1e-9) return toast(t('請填寫正確的賣價與股數'));
            if (!(await confirmDialog(t('確定要賣出 {n} 股，賣價 {p} 元嗎？', { n: fmtNum(sh, 4), p: fmtNum(p) })))) return;
            const { cost, sources } = fifo(sh);
            sources.forEach((x) => (buy[x.i].shares = round4((+buy[x.i].shares || 0) - x.soldShares)));
            buy = buy.filter((b) => (+b.shares || 0) > 0);
            const revenue = p * sh,
                profit = revenue - cost;
            sell.unshift({
                id: Date.now(),
                price: p,
                shares: sh,
                cost,
                avgCostPrice: sh ? cost / sh : 0,
                totalRevenue: revenue,
                profit,
                returnRate: cost ? (profit / cost) * 100 : 0,
                type: 'sell',
                date,
                sources: sources.map(({ i, ...x }) => x),
            });
            render();
            persist();
            toast(t('賣出記錄已新增'));
        }
    });
    render();
    return d;
}

/* ================= 策略 ================= */
export function policyDialog(s) {
    const cur = s.policy?.settings || store.DEFAULT_POLICY();
    const form = JSON.parse(JSON.stringify({ operationType: '', buy: [], sell: [], sell1_ratio: 0, sell2_ratio: 0.2, ...cur }));
    const d = openDialog({
        title: `🎯 ${t('策略')}　${head(s)}`,
        cls: 'wide',
        foot: `<button class="pk-btn" data-a="cancel">${t('取消')}</button><button class="pk-btn pri" data-a="apply">${t('套用並重新計算')}</button>`,
    });
    const optSel = (opts, v) =>
        `<select data-f="method">${opts.map((o) => `<option value="${o.value}"${o.value === v ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
    const rows = (kind) => {
        const opts = kind === 'buy' ? BUY_OPTS : SELL_OPTS;
        return form[kind]
            .map((r, i) => {
                const o = opts.find((x) => x.value === r.method) || opts[0];
                return `<div class="pk-row" data-k="${kind}" data-i="${i}"><label style="flex:2">${t('條件')}${optSel(opts, r.method)}</label>
                <label>${t('門檻')}（${esc(o.desc)}）<input data-f="limit" value="${esc(r.limit ?? '')}"></label>
                <button class="del" data-a="del" aria-label="${t('刪除')}">✕</button></div>`;
            })
            .join('');
    };
    const st = s.policy?.stats || {};
    function render() {
        d.body.innerHTML = `
        <div class="pk-sec"><h4>${t('操作方式')}</h4><div class="pk-seg" data-g="op">${[
            ['', '無'],
            ['long', '長存'],
            ['half', '半存'],
            ['trade', '賺差'],
        ]
            .map(([v, l]) => `<button data-v="${v}" class="${(form.operationType || '') === v ? 'on' : ''}">${t(l)}</button>`)
            .join('')}</div>
          <p class="pk-note">${t('長存：賣出訊號只賣一部分；半存：賣出一半；賺差：訊號出現就全部賣出。')}</p></div>
        <div class="pk-sec"><h4>🟥 ${t('買進條件')}<button class="pk-btn sm" data-a="add" data-k="buy">＋ ${t('新增')}</button></h4><div class="pk-rows">${rows('buy')}</div></div>
        <div class="pk-sec"><h4>🟩 ${t('賣出條件')}<button class="pk-btn sm" data-a="add" data-k="sell">＋ ${t('新增')}</button></h4><div class="pk-rows">${rows('sell')}</div></div>
        <div class="pk-sec"><h4>${t('賣出比例')}</h4><div class="pk-row">
          <label>${t('第一次賣出訊號（%）')}<input type="number" min="0" max="100" step="1" data-r="sell1_ratio" value="${Math.round((+form.sell1_ratio || 0) * 100)}"></label>
          <label>${t('第二次賣出訊號（%）')}<input type="number" min="0" max="100" step="1" data-r="sell2_ratio" value="${Math.round((+form.sell2_ratio || 0) * 100)}"></label></div></div>
        <div class="pk-sec"><h4>📊 ${t('目前策略回測')}</h4>${kv([
            [t('累積報酬'), fmtPct(st.totalReturn), dirClass(st.totalReturn)],
            [t('年化報酬'), fmtPct(st.cagr), dirClass(st.cagr)],
            [t('單位報酬'), fmtPct(st.unitReturn), dirClass(st.unitReturn)],
            [t('最佳'), fmtPct(st.bestReturn), dirClass(st.bestReturn)],
            [t('最差'), fmtPct(st.worstReturn), dirClass(st.worstReturn)],
            [t('年買次數'), fmtNum(st.annualBuyCount, 2)],
            [t('年賣次數'), fmtNum(st.annualSellCount, 2)],
        ])}<p class="pk-note">${t('以週線 KD、RSI 回測（iKDx 同一套 Worker 計算）。最佳策略搜尋之後會移過來。')}</p></div>`;
    }
    d.body.addEventListener('click', (e) => {
        const seg = e.target.closest('[data-g="op"] button');
        if (seg) {
            form.operationType = seg.dataset.v;
            return render();
        }
        const a = e.target.closest('[data-a]');
        if (!a) return;
        if (a.dataset.a === 'add') {
            const k = a.dataset.k;
            const opts = k === 'buy' ? BUY_OPTS : SELL_OPTS;
            const o = opts.find((x) => !form[k].some((r) => r.method === x.value)) || opts[0];
            form[k].push({ method: o.value, limit: o.def });
            render();
        } else if (a.dataset.a === 'del') {
            const row = a.closest('.pk-row');
            form[row.dataset.k].splice(+row.dataset.i, 1);
            render();
        }
    });
    d.body.addEventListener('change', (e) => {
        const row = e.target.closest('.pk-row[data-k]');
        if (e.target.dataset.r) form[e.target.dataset.r] = Math.max(0, Math.min(100, +e.target.value || 0)) / 100;
        if (!row) return;
        const r = form[row.dataset.k][+row.dataset.i];
        if (e.target.dataset.f === 'method') {
            const o = (row.dataset.k === 'buy' ? BUY_OPTS : SELL_OPTS).find((x) => x.value === e.target.value);
            r.method = e.target.value;
            r.limit = o?.def ?? '';
            render();
        } else if (e.target.dataset.f === 'limit') {
            const v = e.target.value.trim();
            r.limit = /^\d+(\.\d+)?$/.test(v) ? +v : v;
        }
    });
    d.foot.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'cancel') return d.close();
        if (a === 'apply') {
            e.target.disabled = true;
            e.target.textContent = t('計算中…');
            await store.setPolicy(s.id, form);
            toast(t('策略已更新'));
            d.close();
        }
    });
    render();
    return d;
}

/* ================= 刪除 / 更多 ================= */
export async function deleteDialog(s) {
    if (await confirmDialog(t('確定從自選清單移除「{name}」？交易記錄也會一起刪除。', { name: esc(s.name || s.id) }), { ok: '刪除', danger: true })) {
        await store.remove(s.id);
        toast(t('已移除'));
    }
}

export function moreDialog(s) {
    const d = openDialog({ title: `⋯ ${t('更多')}　${head(s)}` });
    d.body.innerHTML = `
      <div class="pk-sec"><h4>📝 ${t('備註')}</h4><textarea maxlength="200" rows="3" id="pkNote" placeholder="${t('寫點筆記（最多 200 字，離開欄位自動儲存）')}">${esc(s.note || '')}</textarea></div>
      <div class="pk-sec"><h4>↕️ ${t('排序')}</h4><div class="pk-seg">
        <button data-m="top">${t('移到最前')}</button><button data-m="-1">${t('上移')}</button><button data-m="1">${t('下移')}</button><button data-m="bottom">${t('移到最後')}</button></div></div>
      <div class="pk-sec pk-menu"><button class="pk-btn" data-a="reload">🔄 ${t('重新抓取並計算')}</button>
        <button class="pk-btn" data-a="export">💾 ${t('匯出歷史資料 JSON')}</button></div>`;
    d.body.querySelector('#pkNote').addEventListener('blur', (e) => store.setNote(s.id, e.target.value.slice(0, 200)));
    d.body.addEventListener('click', async (e) => {
        const m = e.target.closest('[data-m]')?.dataset.m;
        if (m) {
            await store.move(s.id, m === 'top' || m === 'bottom' ? m : +m);
            return toast(t('已調整順序'));
        }
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'reload') {
            d.close();
            toast(t('重新計算 {name}…', { name: s.name || s.id }));
            await store.refreshOne(s.id, { force: true });
        } else if (a === 'export') {
            const data = await store.getStockData(s.id);
            const blob = new Blob([JSON.stringify(data || {}, null, 0)], { type: 'application/json' });
            const u = URL.createObjectURL(blob);
            const link = Object.assign(document.createElement('a'), { href: u, download: `${s.id}-stock-data.json` });
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(u), 1000);
        }
    });
    return d;
}

/* ================= 訊號 / 策略結果 / 持股 ================= */
export function signalDialog(s) {
    const b = s.signalBadge;
    openDialog({
        title: `🚦 ${t('買賣訊號')}　${head(s)}`,
        html: `<div class="pk-sec"><span class="pk-tag ${signalClass(b)}" style="font-size:16px;padding:3px 10px">${esc(b || t('目前沒有訊號'))}</span></div>
        <div class="pk-sec"><h4>${t('觸發條件')}</h4>${reasonTags(s.signalBadgeReason) || `<p class="pk-note">-</p>`}</div>
        <p class="pk-note">${t('「準」表示本週尚未收盤、條件可能成立；收盤後才確定。「取消」表示條件已不成立。')}</p>`,
    });
}

export function policyResultDialog(s) {
    const st = s.policy?.stats || {};
    const hist = s.policy?.history || [];
    const op = opOf(s);
    openDialog({
        title: `📈 ${t('策略回測')}　${head(s)}`,
        cls: 'wide',
        html: `<div class="pk-sec"><span class="pk-tag">${t('操作方式')}：${t(op.label)}</span></div>
        <div class="pk-sec">${kv([
            [t('累積報酬'), fmtPct(st.totalReturn), dirClass(st.totalReturn)],
            [t('年化報酬'), fmtPct(st.cagr), dirClass(st.cagr)],
            [t('單位報酬'), fmtPct(st.unitReturn), dirClass(st.unitReturn)],
            [t('最佳'), fmtPct(st.bestReturn), dirClass(st.bestReturn)],
            [t('最差'), fmtPct(st.worstReturn), dirClass(st.worstReturn)],
            [t('年買次數'), fmtNum(st.annualBuyCount, 2)],
            [t('年賣次數'), fmtNum(st.annualSellCount, 2)],
        ])}</div>
        <div class="pk-sec"><h4>${t('近 9 年買賣點')}</h4>${
            hist.length
                ? `<table class="pk-tbl"><thead><tr><th>${t('日期')}</th><th>${t('動作')}</th><th>${t('價格')}</th><th>${t('報酬率')}</th><th style="text-align:left">${t('條件')}</th></tr></thead><tbody>${hist
                      .map((h) => {
                          const act = h.buy_or_sell || '';
                          const cls = act.includes('買') ? 'buy' : act.includes('賣') ? 'sell' : '';
                          const rr = typeof h.rate_of_return === 'number' ? h.rate_of_return * 100 : null;
                          return `<tr><td>${fmtYmd(h.date)}</td><td><span class="pk-tag ${cls}">${esc(act)}</span></td><td>${fmtNum(h.price)}</td><td class="${dirClass(rr)}">${rr == null ? '-' : fmtPct(rr)}</td><td style="text-align:left">${reasonTags(h.reason)}</td></tr>`;
                      })
                      .join('')}</tbody></table>`
                : `<p class="pk-note">${t('沒有回測資料（可能還在計算或沒有設定策略）')}</p>`
        }</div>`,
    });
}

export function holdingDialog(s) {
    const h = s.trade?.holdingStats;
    if (!h?.totalShares) return tradeDialog(s);
    openDialog({
        title: `💰 ${t('持股')}　${head(s)}`,
        html: `<div class="pk-sec">${kv([
            [t('持有股數'), fmtNum(h.totalShares, 4)],
            [t('平均成本'), fmtNum(h.avgCostPrice, 2)],
            [t('現價'), fmtNum(h.lastPrice, 2)],
            [t('本金'), fmtNum(h.principal, 0)],
            [t('市值'), fmtNum(h.marketValue, 0)],
            [t('未實現損益'), fmtMoney(h.profit), dirClass(h.profit)],
            [t('報酬率'), fmtPct(h.returnRate), dirClass(h.returnRate)],
            [t('今日增減'), fmtMoney(h.recentChange), dirClass(h.recentChange)],
        ])}</div>${s.currency === 'USD' ? `<p class="pk-note">${t('美股以買進當天與最新的美元匯率換算成台幣。')}</p>` : ''}
        <button class="pk-btn" data-a="trade" style="width:100%">📒 ${t('交易記錄')}</button>`,
    }).body.addEventListener('click', (e) => e.target.closest('[data-a="trade"]') && tradeDialog(s));
}

/* ================= 圖表 / 指標詳情 ================= */
function chartsHtml(s, w, kinds = ['k', 'kd', 'rsi'], n = 52) {
    const dark = isDark();
    const cap = { k: t('週 K 線（藍：MA20 / 布林，橘：MA60）'), kd: t('週 KD'), rsi: t('週 RSI(5)') };
    const fn = { k: kSvg, kd: kdSvg, rsi: rsiSvg };
    return kinds.map((k) => `<div class="pk-chartbox"><span class="cap">${cap[k]}</span>${fn[k](s, w, k === 'k' ? 200 : 130, dark, n)}</div>`).join('');
}
const boxW = (d) => Math.max(260, (d.body.clientWidth || 480) - 44);

export function chartDialog(s, kind) {
    const d = openDialog({ title: `📉 ${head(s)}`, cls: 'wide' });
    const kd = s.data?.weeklyKdj?.at(-1),
        rsi = s.data?.weeklyRsi?.at(-1),
        wk = s.data?.weekly?.at(-1),
        bb = s.data?.weeklyBollinger?.at(-1),
        ma = s.data?.weeklyMA60?.at(-1);
    const info = {
        kd: kv([
            ['K', fmtNum(kd?.[1])],
            ['D', fmtNum(kd?.[2])],
            ['J', fmtNum(kd?.[3])],
            [t('週'), fmtYmd(kd?.[0])],
        ]),
        rsi: kv([
            ['RSI', fmtNum(rsi?.[1])],
            [t('近 3 年最高'), fmtNum(s.data?.maxWeeklyRsi)],
            [t('週'), fmtYmd(rsi?.[0])],
        ]),
        k: kv([
            [t('開'), fmtNum(wk?.[1])],
            [t('高'), fmtNum(wk?.[2])],
            [t('低'), fmtNum(wk?.[3])],
            [t('收'), fmtNum(wk?.[4])],
            ['MA20', fmtNum(bb?.[2])],
            ['MA60', fmtNum(ma?.[1])],
            [t('布林上軌'), fmtNum(bb?.[1])],
            [t('布林下軌'), fmtNum(bb?.[3])],
        ]),
    };
    const order = kind === 'rsi' ? ['rsi', 'kd', 'k'] : kind === 'k' ? ['k', 'kd', 'rsi'] : ['kd', 'rsi', 'k'];
    d.body.innerHTML = `<div class="pk-sec">${info[kind] || info.kd}</div><div id="pkCh"></div>`;
    requestAnimationFrame(() => (d.body.querySelector('#pkCh').innerHTML = chartsHtml(s, boxW(d), order)));
}

const MET_INFO = {
    eps: { file: 'eps', color: 'rgb(62,207,188)', bars: true, note: '每季 EPS（標籤數字是今年累計，今年還沒公布時用去年全年）' },
    peRatio: { file: 'per', color: 'rgb(81,177,35)', note: '本益比 = 股價 ÷ 近四季 EPS 合計' },
    roe: { file: 'roe', color: 'rgb(237,172,15)', bars: true, unit: '%', note: '每季 ROE（標籤數字是今年累計）' },
    dividendYield: { file: 'dividend_yield', color: 'rgb(48,152,241)', unit: '%', note: '殖利率 = 近 12 個月現金股利 ÷ 股價' },
};
export async function metricDialog(s, key) {
    const m = METRICS.find((x) => x.key === key) || METRICS[0];
    const info = MET_INFO[key] || MET_INFO.eps;
    const v = metricVal(s, key);
    const d = openDialog({ title: `${esc(m.label)}　${head(s)}`, cls: 'wide' });
    d.body.innerHTML = `<div class="pk-sec">${kv([[m.label, num(v) ? `${v.toFixed(1)}${m.pct ? '%' : ''}` : '-']])}</div><div id="pkMet"><p class="pk-note">${t('載入中…')}</p></div>`;
    const fund = await store.fetchFundamentals(s.id).catch(() => ({}));
    let rows = fund[info.file] || [];
    if (key === 'dividendYield' && !rows.length && Array.isArray(fund.dividend)) {
        rows = fund.dividend
            .map((x) => [x.CashExDividendTradingDate || x.date || x.exDate, +(x.CashEarningsDistribution ?? x.cashDividend ?? 0)])
            .filter((x) => x[0]);
    }
    rows = rows.slice(key === 'eps' || key === 'roe' ? -24 : -120);
    const el = d.body.querySelector('#pkMet');
    if (!el) return;
    el.innerHTML = rows.length
        ? `<div class="pk-chartbox">${seriesSvg(rows, boxW(d), 200, info.color, { bars: info.bars, unit: info.unit || '' })}</div>
           <table class="pk-tbl"><thead><tr><th>${t('日期')}</th><th>${esc(m.label)}</th></tr></thead><tbody>${rows
               .slice(-12)
               .reverse()
               .map((r) => `<tr><td>${esc(r[0])}</td><td>${fmtNum(r[1])}${info.unit || ''}</td></tr>`)
               .join('')}</tbody></table><p class="pk-note">${t(info.note)}</p>`
        : `<p class="pk-note">${t('這支股票沒有這項資料')}</p>`;
}

/* ================= 個股詳情（點名稱） ================= */
export function detailDialog(s) {
    const d = openDialog({ title: head(s), cls: 'wide full' });
    const etf = isETF(s);
    d.body.innerHTML = `
      <div class="pk-sec">${kv([
          [t('股價'), priceHtml(s.lastPrice), dirClass(s.lastPriceChange)],
          [t('漲跌'), `${fmtNum(s.lastPriceChange)}（${fmtPct(s.lastPriceChangePercent)}）`, dirClass(s.lastPriceChange)],
          [t('日期'), fmtPriceDate(s) || '-'],
          ...METRICS.filter((m) => !etf || m.key === 'dividendYield').map((m) => {
              const v = metricVal(s, m.key);
              return [m.label, num(v) ? `${v.toFixed(1)}${m.pct ? '%' : ''}` : '-'];
          }),
          [t('訊號'), s.signalBadge ? `<span class="pk-tag ${signalClass(s.signalBadge)}">${esc(s.signalBadge)}</span>` : '-'],
          [t('操作方式'), t(opOf(s).label)],
      ])}</div>
      ${s.note ? `<div class="pk-sec"><h4>📝 ${t('備註')}</h4><p class="pk-note" style="font-size:14px;color:inherit">${esc(s.note)}</p></div>` : ''}
      <div id="pkCh"></div>
      <div class="pk-sec pk-seg"><button data-a="trade">📒 ${t('交易記錄')}</button><button data-a="policy">🎯 ${t('策略')}</button><button data-a="result">📈 ${t('策略回測')}</button><button data-a="more">⋯ ${t('更多')}</button></div>`;
    requestAnimationFrame(() => {
        const el = d.body.querySelector('#pkCh');
        if (el) el.innerHTML = chartsHtml(s, boxW(d), ['k', 'kd', 'rsi'], 78);
    });
    d.body.addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        const cur = store.get(s.id) || s;
        if (a === 'trade') tradeDialog(cur);
        else if (a === 'policy') policyDialog(cur);
        else if (a === 'result') policyResultDialog(cur);
        else if (a === 'more') moreDialog(cur);
    });
}

/* ================= 搜尋 / 新增股票 ================= */
const TABS = [
    ['all', '全部'],
    ['tw', '台股'],
    ['us', '美股'],
    ['fund', '基金'],
];
const typeTag = (x) =>
    isUS(x.type)
        ? `<span class="tp us">${x.type === 'us_etf' ? 'US ETF' : '美股'}</span>`
        : x.type === 'fund'
          ? '<span class="tp fund">基金</span>'
          : x.id.startsWith('00')
            ? '<span class="tp etf">ETF</span>'
            : `<span class="tp">${x.type === 'tpex' ? '上櫃' : '台股'}</span>`;

/** 把搜尋結果畫進 container；回傳 setQuery(q) */
export function mountSearch(container, { onAdded } = {}) {
    let all = null,
        tab = 'all',
        q = '',
        limit = 50;
    container.innerHTML = `<div class="pk-stabs">${TABS.map(([k, l]) => `<button class="pk-stab${k === tab ? ' on' : ''}" data-t="${k}">${t(l)}</button>`).join('')}</div><ul class="pk-sres"></ul>`;
    const ul = container.querySelector('.pk-sres');
    const match = (x) => {
        if (tab === 'tw' && (isUS(x.type) || x.type === 'fund')) return false;
        if (tab === 'us' && !isUS(x.type)) return false;
        if (tab === 'fund' && x.type !== 'fund') return false;
        if (!q) return true;
        return x.id.toLowerCase().includes(q) || x.name.toLowerCase().includes(q);
    };
    const score = (x) => (!q ? 0 : x.id.toLowerCase() === q ? 0 : x.id.toLowerCase().startsWith(q) ? 1 : x.name.toLowerCase().startsWith(q) ? 2 : 3);
    function draw() {
        if (!all) {
            ul.innerHTML = `<li class="pk-sempty">${t('載入股票清單…')}</li>`;
            return;
        }
        const res = all.filter(match).sort((a, b) => score(a) - score(b) || a.id.localeCompare(b.id));
        ul.innerHTML = res.length
            ? res
                  .slice(0, limit)
                  .map((x) => {
                      const added = store.has(x.id);
                      const lg = logoSvg(x.id, x.type, x.name);
                      return `<li data-id="${esc(x.id)}" class="${added ? 'added' : ''}"><span class="lg">${lg}</span>${typeTag(x)}<span class="pk-snm">${esc(x.name)}</span><span class="id">${esc(x.id)}</span><button class="add" aria-label="${t('加入')}">${added ? t('已新增') : '＋'}</button></li>`;
                  })
                  .join('') + (res.length > limit ? `<li class="pk-sempty" data-more="1">${t('還有 {n} 筆，點這裡顯示更多', { n: res.length - limit })}</li>` : '')
            : `<li class="pk-sempty">${t('找不到符合的股票（只列出有資料的代碼）')}</li>`;
    }
    container.addEventListener('click', async (e) => {
        const tb = e.target.closest('.pk-stab');
        if (tb) {
            tab = tb.dataset.t;
            container.querySelectorAll('.pk-stab').forEach((b) => b.classList.toggle('on', b === tb));
            limit = 50;
            return draw();
        }
        if (e.target.closest('[data-more]')) {
            limit += 100;
            return draw();
        }
        const li = e.target.closest('li[data-id]');
        if (!li || li.classList.contains('added')) return;
        const x = all.find((y) => y.id === li.dataset.id);
        const r = await store.add(x);
        toast(`${r.ok ? '✅' : 'ℹ️'} ${x.name} ${t(r.msg)}`);
        draw();
        r.ok && onAdded && onAdded(x);
    });
    fetchAllStocks()
        .then((l) => {
            all = l;
            draw();
        })
        .catch(() => (ul.innerHTML = `<li class="pk-sempty">${t('股票清單載入失敗，請稍後再試')}</li>`));
    draw();
    return {
        setQuery(v) {
            q = String(v || '')
                .trim()
                .toLowerCase();
            limit = 50;
            draw();
        },
        redraw: draw,
    };
}

export function searchDialog() {
    const d = openDialog({
        title: `＋ ${t('新增股票')}`,
        cls: 'full',
        html: `<div class="pk-search-box" style="margin-bottom:4px"><input type="search" placeholder="${t('輸入代碼或名稱，例如 2330、台積電、NVDA')}" autocomplete="off"></div><div class="pk-sr"></div>`,
    });
    const s = mountSearch(d.body.querySelector('.pk-sr'));
    const inp = d.body.querySelector('input');
    inp.addEventListener('input', () => s.setQuery(inp.value));
    setTimeout(() => inp.focus(), 50);
    return d;
}

export { OP };
