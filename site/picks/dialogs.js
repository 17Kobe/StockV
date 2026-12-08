// 個股頁的小對話框（刪除、更多、訊號、圖表數值、說明、搜尋新增）。
// 交易記錄、策略、策略回測、持倉明細、EPS / 本益比 / ROE / 殖利率改用從 iKDx 移植的 views/*.js
import * as store from './store.js';
import { kdSvg, rsiSvg, kSvg } from './charts.js';
import { showChartTip, hideChartTip } from './chart-tip.js';
import { fetchAllStocks, isUS } from './data.js';
import { t, tn, esc, fmtNum, fmtYmd, signalClass, signalText, logoSvg, isDark, toast, openDialog, confirmDialog } from './util.js';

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
        .map((r) => `<span class="pk-tag ${cls}">${esc(REASON[r] ? t(REASON[r]) : typeof r === 'string' ? r : JSON.stringify(r))}</span>`)
        .join('');

const head = (s) =>
    `${logoSvg(s.id, s.type) ? `<span class="pk-logo">${logoSvg(s.id, s.type)}</span>` : ''}${esc(tn(s.name || s.id))} <small>${esc(s.id)}</small>`;
const kv = (pairs) =>
    `<div class="pk-kv">${pairs.map(([k, v, cls = '']) => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`).join('')}</div>`;

/* ================= 刪除 / 更多 ================= */
export async function deleteDialog(s) {
    if (await confirmDialog(t('確定從自選清單移除「{name}」？交易記錄也會一起刪除。', { name: esc(tn(s.name || s.id)) }), { ok: '刪除', danger: true })) {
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
            toast(t('重新計算 {name}…', { name: tn(s.name || s.id) }));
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
        html: `<div class="pk-sec"><span class="pk-tag ${signalClass(b)}" style="font-size:16px;padding:3px 10px">${esc(b ? signalText(b) : t('目前沒有訊號'))}</span></div>
        <div class="pk-sec"><h4>${t('觸發條件')}</h4>${reasonTags(s.signalBadgeReason) || `<p class="pk-note">-</p>`}</div>
        <p class="pk-note">${t('「準」表示本週尚未收盤、條件可能成立；收盤後才確定。「取消」表示條件已不成立。')}</p>`,
    });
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
    const d = openDialog({ title: `📉 ${head(s)}`, cls: 'wide', onClose: hideChartTip });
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
    // 大圖也一樣：點圖出提示框
    d.body.addEventListener('click', (e) => {
        const svg = e.target.closest('svg.pk-svg');
        if (svg && !svg.classList.contains('empty')) showChartTip(e, svg, s);
    });
}

/* ================= 說明小視窗（布林情境、W底 / M頭…） ================= */
export function openInfo(title, html) {
    return openDialog({ title: esc(title), html: `<p style="margin:4px 0 8px;font-size:14px;line-height:1.7">${html}</p>` });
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
        ? `<span class="tp us">${x.type === 'us_etf' ? 'US ETF' : t('美股')}</span>`
        : x.type === 'fund'
          ? `<span class="tp fund">${t('基金')}</span>`
          : x.id.startsWith('00')
            ? '<span class="tp etf">ETF</span>'
            : `<span class="tp">${t(x.type === 'tpex' ? '上櫃' : '台股')}</span>`;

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
        return x.id.toLowerCase().includes(q) || x.name.toLowerCase().includes(q) || tn(x.name).toLowerCase().includes(q);
    };
    const score = (x) => (!q ? 0 : x.id.toLowerCase() === q ? 0 : x.id.toLowerCase().startsWith(q) ? 1 : x.name.toLowerCase().startsWith(q) || tn(x.name).toLowerCase().startsWith(q) ? 2 : 3);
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
                      const lg = logoSvg(x.id, x.type, tn(x.name));
                      return `<li data-id="${esc(x.id)}" class="${added ? 'added' : ''}"><span class="lg">${lg}</span>${typeTag(x)}<span class="pk-snm">${esc(tn(x.name))}</span><span class="id">${esc(x.id)}</span><button class="add" aria-label="${t('加入')}">${added ? t('已新增') : '＋'}</button></li>`;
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
        toast(`${r.ok ? '✅' : 'ℹ️'} ${tn(x.name)} ${t(r.msg)}`);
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

