// 個股（自選股）圖層的主程式：由 app.js 切換圖層時透過 'stockv:layer' 事件啟用。
// 手機：一列一張卡片（左：名稱 / 股價，右：KD 圖），右滑露出 交易記錄 / 策略 / 刪除 / 更多，左滑切換 KD → RSI → K 線；
// 電腦：卡片像監視器牆一樣由上而下、由左而右排列，動作與切換圖表改用卡片上方的按鈕，左上角是 Google 地圖式搜尋框。
import * as store from './store.js';
import * as D from './dialogs.js';
import { openDetail, closeDetail } from './detail.js';
import { openPick } from './views/open.js';
import { closeAllViews } from './views/shell.js';
import { kdSvg, rsiSvg, kSvg } from './charts.js';
import { initReorder, isReordering } from './reorder.js';
import { fetchAllStocks } from './data.js';
import {
    t,
    esc,
    LS,
    num,
    fmtNum,
    fmtPct,
    fmtMoney,
    fmtPriceDate,
    priceHtml,
    dirClass,
    signalClass,
    opOf,
    nameClass,
    nameHtml,
    logoHtml,
    metricsHtml,
    metricVal,
    redUp,
    toast,
    pickRoot,
    closeAllDialogs,
} from './util.js';

const desktop = matchMedia('(min-width:900px)');
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
const CHARTS = ['kd', 'rsi', 'k'];
const CHART_LABEL = { kd: 'KD', rsi: 'RSI', k: t('K線') };
const ACT_W = 230; // 手機右滑露出的動作區寬度（同 iKDx SwipeCell）

const ui = {
    view: LS.get('picksView', 'card'), // 'card' | 'list'
    tab: LS.get('picksTab', 'stock'), // 'stock' 個股 | 'diff' 價差 | 'div' 股利（後兩者之後只有列表）
    sub: LS.get('picksSub', {}), // 各分頁目前選的子篩選 { stock: 'all', diff: 'now', ... }
    fab: LS.get('picksFab', null), // 浮動鈕位置 { side: 'l' | 'r', y }
    chartIdx: LS.get('picksChartIdx', {}),
    sort: LS.get('picksSort', { key: null, dir: -1 }),
    started: false,
    active: false,
    openId: null, // 手機版目前露出動作按鈕的卡片
    timer: 0,
};

// 各分頁的第二層子篩選與摘要卡（版位先做好，篩選條件與摘要數值之後再接資料）
const SUBS = {
    stock: [['all', '全部'], ['long', '長期'], ['left', '左側']],
    diff: [['all', '全'], ['now', '目前'], ['hist', '歷史']],
    div: [['all', '全部'], ['future', '未來'], ['hist', '歷史']],
};
const SUM_LABEL = { stock: '長期推薦', diff: '累計價差', div: '累積股利' };
function subKey() {
    const keys = SUBS[ui.tab].map((x) => x[0]);
    return keys.includes(ui.sub[ui.tab]) ? ui.sub[ui.tab] : keys[0];
}

let el = null; // #picks
let body = null; // 內容區
let searchCtl = null;

const ICON = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>',
    card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
    reload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><polyline points="20 4 20 11 13 11"/></svg>',
    // 舊專案 iKDx Stock.vue 浮動按鈕的圖示：上升趨勢線圖 + 右上角加號
    add: '<svg viewBox="-4 -8 44 44" fill="none"><rect x="2" y="7" width="28" height="24" rx="3.2" fill="#fff" stroke="#333" stroke-width="2.2"/><polyline points="7,26 15,13 22,18 29,9" fill="none" stroke="#333" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><rect x="22" y="-2" width="16" height="16" rx="2" fill="#333"/><line x1="25" y1="6" x2="35" y2="6" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><line x1="30" y1="1" x2="30" y2="11" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg>',
};

/* ================= 建立 DOM ================= */
function build() {
    el = document.createElement('section');
    el.id = 'picks';
    el.hidden = true;
    el.setAttribute('aria-label', t('個股'));
    el.innerHTML = `
    <div class="pk-top">
      <div class="pk-search">
        <div class="pk-search-box"><input type="search" placeholder="${t('搜尋股票代碼或名稱，加入自選')}" autocomplete="off" aria-label="${t('搜尋股票')}">
          <button class="pk-sclear" aria-label="${t('清除')}" hidden>${ICON.close}</button><button class="pk-sgo" aria-label="${t('搜尋')}">${ICON.search}</button></div>
        <div class="pk-results" hidden></div>
      </div>
      <nav class="pk-chips" aria-label="${t('個股篩選')}">
        <div class="pk-tabs">
          <button class="chip gbtn" data-tab="stock" aria-pressed="false"><span class="ci">📊</span>${t('觀察')}</button>
          <button class="chip gbtn" data-tab="diff" aria-pressed="false"><span class="ci">💹</span>${t('價差')}</button>
          <button class="chip gbtn" data-tab="div" aria-pressed="false"><span class="ci">💰</span>${t('股利')}</button>
        </div>
        <div class="pk-tools">
          <span class="csep pk-vsep" aria-hidden="true"></span>
          <button class="chip gbtn" data-view="card" aria-pressed="false" aria-label="${t('卡片')}" title="${t('卡片')}"><span class="ci">${ICON.card}</span></button>
          <button class="chip gbtn" data-view="list" aria-pressed="false" aria-label="${t('列表')}" title="${t('列表')}"><span class="ci">${ICON.list}</span></button>
          <span class="csep" aria-hidden="true"></span>
          <button class="chip gbtn" data-act="reload" aria-label="${t('更新')}" title="${t('更新')}"><span class="ci">${ICON.reload}</span></button>
          <span class="pk-status" aria-live="polite"></span>
        </div>
      </nav>
      <div class="pk-sum" aria-live="polite"><span class="sl"></span><span class="sr"></span><b class="sv">—</b></div>
      <div class="pk-sub" role="group" aria-label="${t('子篩選')}"></div>
    </div>
    <div class="pk-body"></div>
    <button class="pk-fab" aria-label="${t('新增股票')}">${ICON.add}<span>${t('股票')}</span></button>`;
    const stage = document.getElementById('stage');
    stage.insertBefore(el, document.getElementById('loading'));
    body = el.querySelector('.pk-body');

    el.querySelector('.pk-chips').addEventListener('click', onChips);
    el.querySelector('.pk-sub').addEventListener('click', onSub);
    initFab();
    body.addEventListener('click', onBodyClick);
    body.addEventListener('pointerdown', onPointerDown);
    initReorder({
        root: el,
        body,
        canDrag: () => ui.view === 'card' && ui.tab === 'stock',
        onStart: () => {
            cleanup(); // 長按已經成立，放掉進行中的左右滑動手勢
            closeActs();
        },
        onDrop: (ids) =>
            store.reorder(ids).catch((e) => {
                console.error('[picks] 儲存排序失敗', e);
                toast(t('排序儲存失敗，請重新整理後再試'));
            }),
        onEnd: () => {
            suppressClick = true; // 吃掉放開後瀏覽器補發的那一下 click，避免開到詳情頁
            setTimeout(() => (suppressClick = false), 50);
            if (dirtyDuringDrag) {
                dirtyDuringDrag = false;
                render(); // 拖曳期間有股票更新被擋住，現在補畫
            }
        },
    });
    body.addEventListener(
        'wheel',
        (e) => {
            // 電腦版卡片牆是橫向捲動：滾輪上下改成左右
            const g = body.querySelector('.pk-grid');
            if (!desktop.matches || !g || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
            if (g.scrollWidth <= g.clientWidth) return;
            g.scrollLeft += e.deltaY;
            e.preventDefault();
        },
        { passive: false },
    );
    initSearch();
    applyTheme();
    desktop.addEventListener?.('change', () => render());
    let rt = 0;
    new ResizeObserver(() => {
        clearTimeout(rt);
        rt = setTimeout(() => ui.active && (layoutGrid(), drawAllCharts()), 120);
    }).observe(body);
    document.addEventListener('pointerdown', (e) => {
        if (ui.openId && !e.target.closest(`.pk-card[data-id="${CSS.escape(ui.openId)}"]`)) closeActs();
        if (!e.target.closest('.pk-search')) hideResults();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && ui.active && !document.querySelector('.pk-dlg')) hideResults();
    });
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && ui.active) store.refreshOpen();
    });
    store.on(onStoreChange);
}

/* ================= 新增股票浮動鈕（手機）：可拖曳，放開後吸附到左 / 右邊（同 iKDx 的 FloatingBubble axis="xy" magnetic="x"） ================= */
const FAB = { size: 60, gapX: 20, gapY: 20, minY: 8 };
function fabPlace() {
    const fab = el?.querySelector('.pk-fab');
    const W = el?.clientWidth,
        H = el?.clientHeight;
    if (!fab || !W || !H) return; // 圖層隱藏時沒有尺寸，等 activate 再排
    const p = ui.fab || { side: 'r', y: H - FAB.size - FAB.gapY };
    const y = Math.max(FAB.minY, Math.min(p.y, H - FAB.size - FAB.gapY));
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
    fab.style.top = `${y}px`;
    fab.style.left = `${p.side === 'l' ? FAB.gapX : W - FAB.size - FAB.gapX}px`;
}
function initFab() {
    const fab = el.querySelector('.pk-fab');
    let drag = null;
    let moved = false;
    fab.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const r = fab.getBoundingClientRect(),
            pr = el.getBoundingClientRect();
        drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, l0: r.left - pr.left, t0: r.top - pr.top };
        moved = false;
        fab.setPointerCapture(e.pointerId);
        fab.classList.remove('snap');
    });
    fab.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x0,
            dy = e.clientY - drag.y0;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        moved = true;
        const W = el.clientWidth,
            H = el.clientHeight;
        fab.style.left = `${Math.max(0, Math.min(drag.l0 + dx, W - FAB.size))}px`;
        fab.style.top = `${Math.max(FAB.minY, Math.min(drag.t0 + dy, H - FAB.size))}px`;
    });
    const end = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        drag = null;
        if (!moved) return;
        const W = el.clientWidth;
        const left = parseFloat(fab.style.left),
            top = parseFloat(fab.style.top);
        ui.fab = { side: left + FAB.size / 2 < W / 2 ? 'l' : 'r', y: top };
        LS.set('picksFab', ui.fab);
        fab.classList.add('snap'); // 吸附到邊緣時有動畫
        fabPlace();
    };
    fab.addEventListener('pointerup', end);
    fab.addEventListener('pointercancel', end);
    fab.addEventListener('click', () => {
        if (moved) return (moved = false); // 拖曳結束那一下不算點擊
        D.searchDialog();
    });
    window.addEventListener('resize', fabPlace);
}

/* ================= 主題（設定裡的亮暗模式，app.js 寫在 <html data-theme>） ================= */
function themeNow() {
    return document.documentElement.dataset.theme || (darkMQ.matches ? 'dark' : 'light');
}
function applyTheme() {
    el.dataset.theme = themeNow();
    el.classList.toggle('greenup', !redUp());
}

/* ================= 篩選列 ================= */
function onChips(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) {
        ui.tab = b.dataset.tab;
        LS.set('picksTab', ui.tab);
        return render();
    }
    if (b.dataset.view) {
        ui.view = b.dataset.view;
        LS.set('picksView', ui.view);
        return render();
    }
    if (b.dataset.act === 'reload') {
        toast(t('更新中…'));
        store.refresh().then(() => toast(t('已更新')));
    }
}
function onSub(e) {
    const b = e.target.closest('button[data-sub]');
    if (!b) return;
    ui.sub[ui.tab] = b.dataset.sub;
    LS.set('picksSub', ui.sub);
    updSub();
}
// 第二層子篩選 + 左側摘要卡：三個分頁共用同一份 DOM，內容由 SUBS / SUM_LABEL 決定
function updSub() {
    const cur = subKey();
    const list = SUBS[ui.tab];
    el.querySelector('.pk-sub').innerHTML = list
        .map(([k, label]) => `<button data-sub="${k}" class="${k === cur ? 'on' : ''}" aria-pressed="${k === cur}">${t(label)}</button>`)
        .join('');
    const sum = el.querySelector('.pk-sum');
    sum.dataset.tab = ui.tab;
    sum.querySelector('.sl').textContent = t(SUM_LABEL[ui.tab]);
    sum.querySelector('.sr').textContent = t(list.find((x) => x[0] === cur)[1]);
}
function updChips() {
    updSub();
    const mark = (sel, on) =>
        el.querySelectorAll(sel).forEach((b) => {
            const v = on(b);
            b.classList.toggle('on', v);
            b.setAttribute('aria-pressed', v);
        });
    mark('[data-tab]', (b) => b.dataset.tab === ui.tab);
    mark('[data-view]', (b) => b.dataset.view === ui.view);
    // 價差、股利只有列表，不顯示卡片 / 列表切換
    const stock = ui.tab === 'stock';
    el.querySelectorAll('[data-view],.pk-vsep').forEach((x) => (x.hidden = !stock));
}
function updStatus() {
    const st = el.querySelector('.pk-status');
    const arr = store.list();
    const busy = arr.filter((s) => s._busy).length;
    if (busy) st.textContent = `⏳ ${t('更新中')} ${arr.length - busy}/${arr.length}`;
    else {
        const at = Math.max(0, ...arr.map((s) => s._at || 0));
        st.textContent = at ? `🕒 ${new Date(at).toLocaleTimeString(I18n?.intl, { hour: '2-digit', minute: '2-digit' })}` : '';
    }
}

/* ================= 卡片 ================= */
function chartIdx(id) {
    return Math.max(0, Math.min(2, ui.chartIdx[id] || 0));
}
function setChartIdx(id, i) {
    ui.chartIdx[id] = i;
    LS.set('picksChartIdx', ui.chartIdx);
}
let rateRange = { min: 0, max: 0 };
function profitHtml(s) {
    const h = s.trade?.holdingStats;
    if (!h?.totalShares) return '';
    const rr = h.returnRate || 0;
    const absMax = Math.max(Math.abs(rateRange.min), Math.abs(rateRange.max), 0.01);
    const w = Math.min((Math.abs(rr) / absMax) * 50, 50);
    const style = rr >= 0 ? `left:50%;width:${w}%` : `right:50%;width:${w}%`;
    return `<button class="pk-profit" data-act="holding"><i class="${rr >= 0 ? 'pos' : 'neg'}" style="${style}"></i><span>${t('損益')}</span><b class="${dirClass(h.profit)}">${fmtMoney(h.profit)}</b><em class="${dirClass(rr)}">${rr < 0 ? '-' : ''}${Math.abs(rr).toFixed(1)}%</em></button>`;
}
function cardHtml(s) {
    const pct = s.lastPriceChangePercent;
    const dir = num(pct) && pct > 0 ? 'up' : num(pct) && pct < 0 ? 'dn' : '';
    const nm = nameHtml(s);
    const op = opOf(s);
    const ci = chartIdx(s.id);
    const sig = s.signalBadge ? `<span class="pk-sig ${signalClass(s.signalBadge)}" data-act="signal">${esc(s.signalBadge)}</span>` : '';
    const arrow = dir === 'up' ? '▲' : dir === 'dn' ? '▼' : '';
    const big = num(pct) && Math.abs(pct) >= 2 ? ' big' : '';
    return `<article class="pk-card ${dir}${s._busy ? ' busy' : ''}${s._err ? ' err' : ''}" data-id="${esc(s.id)}">
      <div class="pk-acts"><button class="a-trade" data-act="trade">${t('交易')}<br>${t('記錄')}</button><button class="a-policy" data-act="policy">${t('策略')}</button><button class="a-del" data-act="del">${t('刪除')}</button><button class="a-more" data-act="more">${t('更多')}</button></div>
      <div class="pk-cardbar"><button class="cb a-trade" data-act="trade" title="${t('交易記錄')}">📒 ${t('交易')}</button><button class="cb a-policy" data-act="policy" title="${t('策略')}">🎯 ${t('策略')}</button><button class="cb a-del" data-act="del" title="${t('刪除')}">🗑️</button><button class="cb a-more" data-act="more" title="${t('更多')}">⋯</button><span class="sp"></span>
        <span class="cbtabs">${CHARTS.map((k, i) => `<button class="cb${i === ci ? ' on' : ''}" data-act="tab" data-i="${i}">${CHART_LABEL[k]}</button>`).join('')}</span></div>
      <div class="pk-main">
        <div class="pk-ncol"><div class="pk-nrow">
          <div class="pk-nl"><div class="pk-nmrow">${logoHtml(s)}<button class="pk-name ${nameClass(s.type)} ${nm.cls}" data-act="detail">${nm.html}${sig}</button></div>
            <div class="pk-idrow"><span class="pk-id${s.id.length > 6 ? ' long' : ''}">${esc(s.id)}</span><button class="pk-op ${op.cls}" data-act="result" title="${t(op.label)}">${op.text}</button></div></div>
          <div class="pk-nr"><div class="pk-price ${dirClass(pct)}">${priceHtml(s.lastPrice)}</div>
            <div class="pk-chg ${dirClass(pct)}${big}">${arrow}${num(pct) ? `${Math.abs(pct).toFixed(2)}%` : '-'}</div>
            <div class="pk-date">${esc(fmtPriceDate(s) || (s._busy ? t('載入中') : ''))}</div></div></div>
          ${profitHtml(s)}</div>
        <div class="pk-ccol"><div class="pk-chart" data-act="chart"><div class="pk-track" style="transform:translateX(${-ci * 100}%)">${CHARTS.map((k) => `<div class="pk-pane" data-k="${k}"></div>`).join('')}</div>
          ${metricsHtml(s)}<div class="pk-dots">${CHARTS.map((k, i) => `<i class="${i === ci ? 'on' : ''}"></i>`).join('')}</div></div></div>
      </div></article>`;
}
function drawCharts(card) {
    const s = store.get(card.dataset.id);
    const ch = card.querySelector('.pk-chart');
    if (!s || !ch) return;
    const w = Math.floor(ch.clientWidth),
        h = Math.floor(ch.clientHeight);
    if (!w || !h) return;
    const dark = el.dataset.theme === 'dark';
    const fn = { kd: kdSvg, rsi: rsiSvg, k: kSvg };
    // 只畫目前那頁 + 相鄰頁（滑動時看得到），其它等切過去再畫
    const ci = chartIdx(s.id);
    card.querySelectorAll('.pk-pane').forEach((p, i) => {
        if (Math.abs(i - ci) > 1 && !desktop.matches) return (p.innerHTML = '');
        if (desktop.matches && i !== ci) return (p.innerHTML = '');
        p.innerHTML = fn[p.dataset.k](s, w, h, dark);
    });
}
function drawAllCharts() {
    body.querySelectorAll('.pk-card').forEach(drawCharts);
}

/* ================= 列表模式（仿 iKDx WatchList 表格） ================= */
const COLS = [
    { k: 'name', l: '名稱', v: (s) => s.name || s.id, text: true },
    { k: 'pct', l: '漲跌幅', v: (s) => s.lastPriceChangePercent, f: (v) => fmtPct(v), c: true },
    { k: 'price', l: '股價', v: (s) => s.lastPrice, f: (v) => fmtNum(v) },
    { k: 'date', l: '日期', v: (s) => s.lastPriceDate, f: (v, s) => fmtPriceDate(s) },
    { k: 'pe', l: '本益比', v: (s) => metricVal(s, 'peRatio'), f: (v) => (num(v) ? v.toFixed(1) : '-') },
    { k: 'roe', l: 'ROE', v: (s) => metricVal(s, 'roe'), f: (v) => (num(v) ? `${v.toFixed(1)}%` : '-') },
    { k: 'eps', l: 'EPS', v: (s) => metricVal(s, 'eps'), f: (v) => (num(v) ? v.toFixed(1) : '-') },
    { k: 'dy', l: '殖利率', v: (s) => metricVal(s, 'dividendYield'), f: (v) => (num(v) ? `${v.toFixed(1)}%` : '-') },
    { k: 'kd', l: '週K', v: (s) => s.data?.weeklyKdj?.at(-1)?.[1], f: (v) => fmtNum(v, 1) },
    { k: 'rsi', l: '週RSI', v: (s) => s.data?.weeklyRsi?.at(-1)?.[1], f: (v) => fmtNum(v, 1) },
    { k: 'pnl', l: '損益', v: (s) => s.trade?.holdingStats?.profit, f: (v) => (num(v) && v !== 0 ? fmtMoney(v) : '-'), c: true },
    { k: 'tr', l: '累積報酬', v: (s) => s.policy?.stats?.totalReturn, f: (v) => fmtPct(v), c: true },
    { k: 'cagr', l: '年化', v: (s) => s.policy?.stats?.cagr, f: (v) => fmtPct(v), c: true },
    { k: 'ur', l: '單位報酬', v: (s) => s.policy?.stats?.unitReturn, f: (v) => fmtPct(v), c: true },
    { k: 'best', l: '最佳', v: (s) => s.policy?.stats?.bestReturn, f: (v) => fmtPct(v), c: true },
    { k: 'worst', l: '最差', v: (s) => s.policy?.stats?.worstReturn, f: (v) => fmtPct(v), c: true },
    { k: 'buy', l: '年買', v: (s) => s.policy?.stats?.annualBuyCount, f: (v) => fmtNum(v, 2) },
    { k: 'sell', l: '年賣', v: (s) => s.policy?.stats?.annualSellCount, f: (v) => fmtNum(v, 2) },
];
function tableHtml(arr) {
    const col = COLS.find((c) => c.k === ui.sort.key && c.v);
    if (col) {
        arr = arr.slice().sort((a, b) => {
            const x = col.v(a),
                y = col.v(b);
            const nx = x == null || (typeof x === 'number' && isNaN(x)),
                ny = y == null || (typeof y === 'number' && isNaN(y));
            if (nx || ny) return nx - ny; // 沒有值的排最後
            if (col.text) return String(x).localeCompare(String(y), 'zh-Hant') * ui.sort.dir;
            return (x > y ? 1 : x < y ? -1 : 0) * ui.sort.dir;
        });
    }
    return `<div class="pk-tablewrap"><table class="pk-table"><thead><tr>${COLS.map(
        (c) =>
            `<th data-sort="${c.k}" class="${ui.sort.key === c.k ? 'sorted' : ''}">${t(c.l)}<i class="so">${ui.sort.key === c.k ? (ui.sort.dir > 0 ? '▲' : '▼') : '⇅'}</i></th>`,
    ).join('')}</tr></thead><tbody>${arr
        .map(
            (s) =>
                `<tr data-id="${esc(s.id)}">${COLS.map((c) => {
                    if (c.k === 'name')
                        return `<td><div class="tn">${logoHtml(s)}<b>${esc(s.name || s.id)}</b><small>${esc(s.id)}</small>${s.signalBadge ? `<span class="sigt ${signalClass(s.signalBadge)}">${esc(s.signalBadge)}</span>` : ''}</div></td>`;
                    const v = c.v(s);
                    return `<td class="${c.c ? dirClass(v) : ''}">${c.f(v, s)}</td>`;
                }).join('')}</tr>`,
        )
        .join('')}</tbody></table></div>`;
}

/* ================= 版面 ================= */
function layoutGrid() {
    const g = body.querySelector('.pk-grid');
    if (!g || !desktop.matches) return;
    // 卡片高度 = 工具列 28 + 上下框 2 + 內容 88（與手機版 .pk-main 同高）
    const cardH = 118,
        gap = 10;
    const h = body.clientHeight - 14;
    const rows = Math.max(1, Math.floor((h + gap) / (cardH + gap)));
    g.style.setProperty('--pk-rows', rows);
    g.style.setProperty('--pk-card-h', `${cardH}px`);
}
function render() {
    if (!el || !ui.active) return;
    applyTheme();
    updChips();
    const arr = store.list();
    const rates = arr.map((s) => s.trade?.holdingStats?.returnRate).filter(num);
    rateRange = { min: Math.min(0, ...rates), max: Math.max(0, ...rates) };
    body.classList.toggle('list', ui.view === 'list' || ui.tab !== 'stock');
    if (ui.tab !== 'stock') {
        const nm = ui.tab === 'diff' ? t('價差') : t('股利');
        body.innerHTML = `<div class="pk-empty gpanel"><p>🚧 ${nm}${t('（列表）即將推出')}</p><p>${t('會從 iKDx 的「價差股利」移過來，只有列表模式。')}</p></div>`;
    } else if (!arr.length) {
        body.innerHTML = `<div class="pk-empty gpanel"><p>📭 ${t('自選清單是空的')}</p><p>${desktop.matches ? t('用左上角的搜尋框加入股票') : t('點右下角的「股票」加入')}</p></div>`;
    } else if (ui.view === 'list') {
        body.innerHTML = tableHtml(arr);
    } else {
        body.innerHTML = `<div class="pk-grid">${arr.map(cardHtml).join('')}</div>`;
        layoutGrid();
        drawAllCharts();
    }
    ui.openId = null;
    updStatus();
}
// 單支股票更新：只換那張卡片（或那一列）
let dirtyDuringDrag = false;
function onStoreChange(id) {
    if (!ui.active) return;
    updStatus();
    // 拖曳中不能換掉 / 重畫卡片（被拖的那張一換掉就拖不下去了），放開後再補畫
    if (isReordering()) return void (dirtyDuringDrag = true);
    if (!id) return render();
    const s = store.get(id);
    const sel = `[data-id="${CSS.escape(id)}"]`;
    if (ui.view === 'list') {
        if (!s?._busy) scheduleRender();
        return;
    }
    const old = body.querySelector(`.pk-card${sel}`);
    if (!s || !old) return scheduleRender();
    // 開始更新時只加上 busy 樣式，不換掉整張卡片（避免使用者正在點的按鈕被換掉）
    if (s._busy) return old.classList.add('busy');
    if (ui.openId === id) return; // 動作按鈕露出中，先不重畫
    const tmp = document.createElement('div');
    tmp.innerHTML = cardHtml(s);
    const card = tmp.firstElementChild;
    old.replaceWith(card);
    drawCharts(card);
}
let rrT = 0;
function scheduleRender() {
    clearTimeout(rrT);
    rrT = setTimeout(() => (isReordering() ? (dirtyDuringDrag = true) : render()), 150);
}

/* ================= 點擊 ================= */
let suppressClick = false;
function onBodyClick(e) {
    if (suppressClick) {
        suppressClick = false;
        e.preventDefault();
        return;
    }
    const th = e.target.closest('th[data-sort]');
    if (th) {
        const k = th.dataset.sort;
        // 每個欄位：第一次點 = 降冪（名稱為升冪）、第二次 = 反向、第三次 = 取消排序（回到自選清單的原順序）
        const first = COLS.find((c) => c.k === k).text ? 1 : -1;
        if (ui.sort.key !== k) ui.sort = { key: k, dir: first };
        else if (ui.sort.dir === first) ui.sort = { key: k, dir: -first };
        else ui.sort = { key: null, dir: -1 };
        LS.set('picksSort', ui.sort);
        return render();
    }
    const tr = e.target.closest('tr[data-id]');
    if (tr) return openDetail(store.get(tr.dataset.id));
    const card = e.target.closest('.pk-card');
    if (!card) return;
    const s = store.get(card.dataset.id);
    if (!s) return;
    const a = e.target.closest('[data-act]');
    const act = a?.dataset.act;
    if (ui.openId && act !== 'trade' && act !== 'policy' && act !== 'del' && act !== 'more') return closeActs();
    switch (act) {
        case 'trade':
            closeActs();
            return openPick('trade', s.id);
        case 'policy':
            closeActs();
            return openPick('policy', s.id);
        case 'del':
            closeActs();
            return D.deleteDialog(s);
        case 'more':
            closeActs();
            return D.moreDialog(s);
        case 'tab':
            return gotoChart(card, +a.dataset.i);
        case 'signal':
            e.stopPropagation();
            return D.signalDialog(s);
        case 'detail':
            return openDetail(s);
        case 'result':
            return openPick('result', s.id);
        case 'holding':
            return openPick(s.trade?.holdingStats?.totalShares ? 'holding' : 'trade', s.id);
        case 'metric':
            return openPick(a.dataset.m, s.id);
        case 'chart':
            return D.chartDialog(s, CHARTS[chartIdx(s.id)]);
    }
}

function gotoChart(card, i) {
    const id = card.dataset.id;
    i = Math.max(0, Math.min(CHARTS.length - 1, i));
    setChartIdx(id, i);
    const tr = card.querySelector('.pk-track');
    tr.classList.remove('drag');
    tr.style.transform = `translateX(${-i * 100}%)`;
    card.querySelectorAll('.pk-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
    card.querySelectorAll('.pk-cardbar [data-act="tab"]').forEach((b, k) => b.classList.toggle('on', k === i));
    drawCharts(card);
}
function closeActs() {
    if (!ui.openId) return;
    const card = body.querySelector(`.pk-card[data-id="${CSS.escape(ui.openId)}"]`);
    if (card) {
        card.querySelector('.pk-main').style.transform = '';
        hideActsLater(card);
    }
    ui.openId = null;
}
// 動作按鈕平常是 visibility:hidden（見 picks.css），只有右滑露出時才顯示；收回的動畫跑完（.22s）後再藏起來
function hideActsLater(card) {
    setTimeout(() => {
        if (ui.openId !== card.dataset.id) card.classList.remove('acts-on');
    }, 260);
}

/* ================= 手機手勢：右滑露出動作、左滑換圖 ================= */
let g = null;
function onPointerDown(e) {
    if (desktop.matches || ui.view !== 'card' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const card = e.target.closest('.pk-card');
    if (!card || e.target.closest('.pk-acts')) return;
    g = { card, id: card.dataset.id, x0: e.clientX, y0: e.clientY, mode: null, pid: e.pointerId, dx: 0 };
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
}
function onPointerMove(e) {
    if (!g || e.pointerId !== g.pid) return;
    const dx = e.clientX - g.x0,
        dy = e.clientY - g.y0;
    if (!g.mode) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return cleanup();
        if (Math.abs(dx) < 10) return;
        const open = ui.openId === g.id;
        if (ui.openId && !open) closeActs();
        const ci = chartIdx(g.id);
        g.mode = open ? 'acts' : dx > 0 && ci === 0 ? 'acts' : 'chart';
        g.tm = e.timeStamp; // 手勢開始的時間（用事件的硬體時間戳，主執行緒卡頓不會讓速度算慢），放開時用來算甩動速度
        g.base = open ? ACT_W : 0;
        g.main = g.card.querySelector('.pk-main');
        g.track = g.card.querySelector('.pk-track');
        g.w = g.track.parentElement.clientWidth;
        (g.mode === 'acts' ? g.main : g.track).classList.add('drag');
        if (g.mode === 'acts') g.card.classList.add('acts-on');
        // 先把相鄰的圖畫好
        if (g.mode === 'chart') drawCharts(g.card);
    }
    e.preventDefault();
    g.dx = dx;
    if (g.mode === 'acts') {
        let x = g.base + dx;
        if (x > ACT_W) x = ACT_W + (x - ACT_W) * 0.25;
        g.main.style.transform = `translateX(${Math.max(0, x)}px)`;
    } else {
        const ci = chartIdx(g.id);
        let x = -ci * g.w + dx;
        const min = -(CHARTS.length - 1) * g.w;
        if (x > 0) x *= 0.3;
        if (x < min) x = min + (x - min) * 0.3;
        g.track.style.transform = `translateX(${x}px)`;
    }
}
function onPointerUp(e) {
    if (!g) return;
    // 快速甩動時 pointermove 只來得及送幾筆，用放開當下的座標當最終位移，不然會少算一大段
    if (g.mode && e?.type === 'pointerup' && e.pointerId === g.pid) g.dx = e.clientX - g.x0;
    const { mode, dx, card, id } = g;
    // 甩動：位移夠大（>30px）且速度夠快（>0.5px/ms）就依方向決定，不必拖過一半
    const flick = g.mode && Math.abs(dx) > 30 && Math.abs(dx) / Math.max(1, e.timeStamp - g.tm) > 0.5;
    if (mode) {
        suppressClick = true;
        setTimeout(() => (suppressClick = false), 50);
    }
    if (mode === 'acts') {
        g.main.classList.remove('drag');
        const open = flick ? dx > 0 : g.base + dx > ACT_W / 2;
        g.main.style.transform = open ? `translateX(${ACT_W}px)` : '';
        ui.openId = open ? id : null;
        if (!open) hideActsLater(card);
    } else if (mode === 'chart') {
        const ci = chartIdx(id);
        const next = flick || Math.abs(dx) > Math.min(60, g.w * 0.18) ? ci + (dx < 0 ? 1 : -1) : ci;
        gotoChart(card, next);
    }
    cleanup();
}
function cleanup() {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    g = null;
}

/* ================= 電腦版搜尋框 ================= */
function initSearch() {
    const box = el.querySelector('.pk-search');
    const inp = box.querySelector('input');
    const res = box.querySelector('.pk-results');
    const clr = box.querySelector('.pk-sclear');
    const show = () => {
        if (!searchCtl) searchCtl = D.mountSearch(res);
        res.hidden = false;
    };
    inp.addEventListener('focus', show);
    inp.addEventListener('input', () => {
        show();
        clr.hidden = !inp.value;
        searchCtl.setQuery(inp.value);
    });
    inp.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            inp.value = '';
            searchCtl?.setQuery('');
            hideResults();
            inp.blur();
        }
    });
    clr.addEventListener('click', () => {
        inp.value = '';
        clr.hidden = true;
        searchCtl?.setQuery('');
        inp.focus();
    });
    box.querySelector('.pk-sgo').addEventListener('click', () => {
        show();
        inp.focus();
    });
}
function hideResults() {
    const res = el?.querySelector('.pk-results');
    if (res) res.hidden = true;
}

/* ================= 啟用 / 停用 ================= */
async function activate() {
    if (!el) build();
    el.hidden = false;
    ui.active = true;
    applyTheme();
    fabPlace();
    if (!ui.started) {
        ui.started = true;
        body.innerHTML = `<div class="pk-empty gpanel"><p>⏳ ${t('載入自選股…')}</p></div>`;
        try {
            await store.init();
        } catch (e) {
            console.error(e);
            body.innerHTML = `<div class="pk-empty gpanel"><p>😵 ${t('IndexedDB 無法使用（無痕模式？）')}</p></div>`;
            return;
        }
        render();
        store.refresh();
        fetchAllStocks().catch(() => {}); // 先在背景載入搜尋用的股票清單
    } else {
        render();
        store.refreshOpen();
    }
    clearInterval(ui.timer);
    // 盤中每分鐘更新一次即時價（iKDx-realtime 約 10 分鐘更新一次）
    ui.timer = setInterval(() => {
        if (!document.hidden && ui.active && store.anyMarketOpen()) store.refreshOpen();
    }, 60000);
}
function deactivate() {
    ui.active = false;
    clearInterval(ui.timer);
    closeAllDialogs();
    closeAllViews();
    closeDetail();
    if (el) el.hidden = true;
}

function onLayer(layer) {
    if (layer === 'picks') activate();
    else if (ui.active) deactivate();
}
window.addEventListener('stockv:layer', (e) => onLayer(e.detail?.layer));
// 「紅漲綠跌」在設定裡切換（同一頁用 stockv:prefs，其它分頁用 storage 事件）
window.addEventListener('stockv:prefs', () => ui.active && render());
window.addEventListener('storage', (e) => e.key === 'redUp' && ui.active && render());
if (document.documentElement.dataset.layer) onLayer(document.documentElement.dataset.layer);
window.StockVPicks = { refresh: () => store.refresh(), store };
