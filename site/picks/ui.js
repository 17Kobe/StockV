/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 個股（自選股）圖層的主程式：由 app.js 切換圖層時透過 'stockv:layer' 事件啟用。
// 手機：一列一張卡片（左：名稱 / 股價，右：KD 圖），右滑露出 交易記錄 / 策略 / 刪除 / 更多，左滑切換 KD → RSI → K 線；
// 電腦：卡片像監視器牆一樣由上而下、由左而右排列，動作與切換圖表改用卡片上方的按鈕，左上角是 Google 地圖式搜尋框。
import * as store from './store.js';
import * as D from './dialogs.js';
import { openDetail, closeDetail } from './detail.js';
import { openPick } from './views/open.js';
import { closeAllViews } from './views/shell.js';
import { kdSvg, rsiSvg, kSvg } from './charts.js';
import { wideModel, wideKSvg, wideKdSvg, wideRsiSvg, wideAxisSvg, slotAt, WIDE_WEEKS } from './wide-charts.js';
import { showChartTip, labelHit } from './chart-tip.js';
import { initReorder, isReordering } from './reorder.js?v=20261222c';
import { fetchAllStocks } from './data.js';
import * as W from './watch.js';
import { flashScan, flashReset } from './flash.js';
import { tableHtml as watchTable, colInfo } from './watch-table.js';
import * as P from './profit-data.js';
import * as PT from './profit-table.js?v=20261224a';
import * as PC from './profit-charts.js';
import * as PD from './profit-dialogs.js';
import { recommendDialog } from './watch-dialog.js';
import { signalReviewDialog } from './signal-review.js';
import { useCss, preloadViewCss } from './views/shell.js';
import * as A from './asset-store.js';
import * as AU from './asset-ui.js';
import * as BU from './budget-ui.js';
import * as B from './budget-store.js';
import * as AD from './asset-data.js';
import * as ADlg from './asset-dialogs.js';
import { openXd, XD_HASH } from './xd.js';
import './sync.js?v=20261231a'; // 跨裝置同步（設定面板的開關在 app.js，透過 window.Sync 操作）
import { initRailHide, railReserve, showRail } from './rail-hide.js';
import { beastHtml, initBeasts } from './beasts.js?v=20261230a';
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
    signalBadgeHtml,
    opOf,
    opBadgeText,
    nameClass,
    nameHtml,
    tn,
    logoHtml,
    metricsHtml,
    metricVal,
    redUp,
    isDark,
    toast,
    pickRoot,
    closeAllDialogs,
    confirmDialog,
} from './util.js';

useCss('../profit.css?v=20261230b');
// 頁面閒置時先把各對話框 / 分頁的樣式表抓好，第一次點開就不用等
(window.requestIdleCallback || ((f) => setTimeout(f, 2000)))(preloadViewCss);

const desktop = matchMedia('(min-width:900px)');
const CHARTS = ['kd', 'rsi', 'k'];
const CHART_LABEL = { kd: 'KD', rsi: 'RSI', k: t('K線') };
const ACT_W = 230; // 手機右滑露出的動作區寬度（同 iKDx SwipeCell）
// 電腦版熱鍵（只用左手一區，上下相鄰）：1 2 3 = 主分頁（左到右）、Q W E = 子篩選（左到右）、A S D = 卡片 / 列表 / 大卡片、R = 更新
const HK_TABS = ['1', '2', '3'];
const HK_SUBS = ['Q', 'W', 'E'];
const HK_VIEW = { big: 'A', card: 'S', list: 'D' };
const HK_RELOAD = 'R';
// 主分頁 hover 說明（資產 / 預算沒寫，維持只有名稱 + 熱鍵）
// 自選的子篩選說明：只有「全部」能手動拖曳排序，長期 / 左側是依分數排的（價差、股利的子篩選不加說明）
const SUB_TIP = {
    stock: {
        all: '依你自己排的順序顯示。卡片或列表檢視下，按住卡片 / 整列拖曳就能調整順序（列表套用欄位排序時不能拖）。',
        long: '依推薦分數排序，不能手動拖曳。想自己排順序請切回「全部」。',
        left: '依推薦分數排序，不能手動拖曳。想自己排順序請切回「全部」。',
    },
};
const TAB_TIP = {
    stock: '自選清單裡的全部股票（持有或只追蹤都算）。看即時報價、漲跌、KD / RSI / K 線與買賣訊號；子篩選可看全部、長期展望推薦、左側低點推薦。',
    diff: '持股的買賣價差損益，依交易記錄計算。「目前」是仍持有部位的未實現損益，「歷史」是已賣出結算的已實現損益。',
    div: '股利收入統計。「未來」是持有中、已除息但還沒發放的預計配息，「歷史」是已入帳的股利。',
};

const ui = {
    view: LS.get('picksView', 'card'), // 'card' | 'list' | 'big'（大卡片，只有電腦版；手機記著 big 時當成 card 顯示）。自選與價差共用，股利只有列表
    tab: LS.get('picksTab', 'stock'), // 'stock' 個股 | 'diff' 價差 | 'div' 股利（只有列表）
    sub: LS.get('picksSub', {}), // 各分頁目前選的子篩選 { stock: 'all', diff: 'now', ... }
    fab: LS.get('picksFab', null), // 浮動鈕位置 { side: 'l' | 'r', y }
    chartIdx: LS.get('picksChartIdx', {}),
    sort: LS.get('picksSort', { key: null, dir: -1 }),
    pfSort: LS.get('picksPfSort', {}), // 價差 / 股利列表的排序 { 'diff-now': {key, dir} }
    layer: 'picks', // 'picks' 個股 | 'balance' 資產負債（共用同一個 #picks，資產負債時 tab = 'asset' 資產 | 'budget' 預算）
    balTab: 'asset', // 資產負債圖層目前的分頁（只記在這次開啟的頁面裡，切到別的圖層再回來還原）
    started: false,
    active: false,
    openId: null, // 手機版目前露出動作按鈕的卡片
    timer: 0,
};

// 各分頁的第二層子篩選與摘要卡（版位先做好，篩選條件與摘要數值之後再接資料）
// 「歷史」同時是地圖提示框的分類名稱；外文的分頁用另一個 key（紀錄的意思），中文畫面維持「歷史」
const HIST = /^zh/.test(window.I18n?.lang || 'zh') ? '歷史' : '歷史紀錄';
const SUBS = {
    stock: [['all', '全部'], ['long', '長期'], ['left', '左側']],
    diff: [['all', '全部'], ['now', '目前'], ['hist', HIST]],
    div: [['all', '全部'], ['future', '未來'], ['hist', HIST]],
};
const SUM_LABEL = { stock: '長期推薦', diff: '累計價差', div: '累積股利' };
const DEFAULT_SUB = { stock: 'long', diff: 'now', div: 'future' }; // 預設：自選看長期、價差看目前、股利看未來（同 iKDx）
// 目前實際用的檢視：大卡片只有電腦版，手機（或視窗縮窄）時改用一般卡片
const viewNow = () => (ui.view === 'big' && !desktop.matches ? 'card' : ui.view);
// 自選、價差可切換大卡片 / 小卡片 / 列表（共用同一個 ui.view）；股利只有列表
const hasCards = () => ui.tab === 'stock' || ui.tab === 'diff';
// 價差分頁目前是卡片檢視（大 / 小）
const diffCards = () => ui.tab === 'diff' && viewNow() !== 'list';
// 自選能不能手動拖曳排序：只有「全部」（長期 / 左側是依分數排序）；卡片檢視、或列表沒套用欄位排序時
// 列表檢視要沒有套用欄位排序才能拖（排序後畫面順序不是自選清單的順序，拖完存下去會把順序弄亂）
const stockSortable = () => ui.tab === 'stock' && subKey() === 'all' && (ui.view === 'list' ? !ui.sort.key : true);
// 價差能不能手動拖曳排序：「目前」「全部」（歷史是賣出記錄，不是自選清單的股票）；列表要沒套用欄位排序（理由同自選）。
// 排序和自選清單是同一份：拖完會寫回自選的順序（見 mergeDiffOrder）
const diffSortable = () => ui.tab === 'diff' && subKey() !== 'hist' && (viewNow() === 'list' ? !pfSortNow()?.key : true);
const sortableNow = () => stockSortable() || diffSortable();
// 價差列表裡的股票只是自選清單的一部分（有交易記錄的）：拖完得到的是這一部分的新順序，
// 把它們原本佔的位置依新順序重新填回自選清單的完整順序，沒出現在價差的股票留在原位
function mergeDiffOrder(ids) {
    const full = store.list().map((s) => s.id);
    const moved = ids.filter((id) => full.includes(id)); // 已隱藏（封存）的股票不在自選清單裡
    const slot = new Set(moved);
    let k = 0;
    return full.map((id) => (slot.has(id) ? moved[k++] : id));
}
function subKey() {
    const keys = SUBS[ui.tab].map((x) => x[0]);
    return keys.includes(ui.sub[ui.tab]) ? ui.sub[ui.tab] : DEFAULT_SUB[ui.tab] || keys[0];
}

let el = null; // #picks
let body = null; // 內容區
let searchCtl = null;

const ICON = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>',
    card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
    // 大卡片：一張卡片裡上 K 線（下方量柱）、下兩條指標線
    big: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3" width="19" height="18" rx="2"/><path d="M7 6v6M11 7.5v4M15 5.5v5.5"/><path d="M6 8h2v2.5H6zM10 8.5h2v2h-2zM14 6.5h2v3h-2z" fill="currentColor" stroke="none"/><path d="M5 17.5l3.5-2 3 1.5 3.5-2.5 3.5 1.5"/></svg>',
    reload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><polyline points="20 4 20 11 13 11"/></svg>',
    // 子篩選列最前面的「訊號回顧」：中間一點、左右各兩道電波
    signal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/><path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6M4.6 4.6a10.5 10.5 0 0 0 0 14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8"/></svg>',
    // 上方分頁「自選」：放大鏡看著一段上漲走勢
    tabStock: '<svg viewBox="0 0 24 24"><path d="M15.2 15.2 21 21" stroke="#7a4a1c" stroke-width="4.2" stroke-linecap="round"/><path d="M15.2 15.2 21 21" stroke="#c98a3a" stroke-width="2.2" stroke-linecap="round"/><circle cx="10" cy="10" r="7.3" fill="#e9f6ff" stroke="#f2b632" stroke-width="2.2"/><path d="M5.6 12.6 8.4 9.8 10.6 11.6 14.4 7.4" fill="none" stroke="#e5413a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 7.2h2.6v2.6" fill="none" stroke="#e5413a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.2 6.6a5 5 0 0 1 2.6-1.8" stroke="#fff" stroke-width="1.3" stroke-linecap="round" fill="none"/></svg>',
    // 上方分頁「價差」：低點的綠 K 買進、高點的紅 K 賣出，加一支上升箭頭
    tabDiff: '<svg viewBox="0 0 24 24"><rect x="2.5" y="2.5" width="19" height="19" rx="4.5" fill="#f4fbf6" stroke="#2f9e5b" stroke-width="1.6"/><path d="M7.5 10.5v8" stroke="#2f9e5b" stroke-width="1.4" stroke-linecap="round"/><rect x="5.6" y="12.5" width="3.8" height="4.5" rx=".8" fill="#2f9e5b"/><path d="M16.5 5v9" stroke="#e5413a" stroke-width="1.4" stroke-linecap="round"/><rect x="14.6" y="6.5" width="3.8" height="6" rx=".8" fill="#e5413a"/><path d="M6.5 8.6 11.8 5.2" stroke="#f2a71b" stroke-width="1.8" stroke-linecap="round"/><path d="M9.6 4.6l2.4.5-.9 2.2" fill="none" stroke="#f2a71b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    // 卡片「交易記錄」：紅色封面記帳本，左側裝訂環、內頁記錄線
    trade: '<svg viewBox="0 0 24 24"><rect x="4.5" y="2.5" width="15.5" height="19" rx="2.4" fill="#e5413a"/><rect x="7.6" y="4.4" width="10.6" height="15.2" rx="1.2" fill="#fff8ec"/><path d="M10 8.4h6M10 11.6h6M10 14.8h3.8" stroke="#e9a29d" stroke-width="1.4" stroke-linecap="round"/><path d="M3.2 6.6h3.2M3.2 12h3.2M3.2 17.4h3.2" stroke="#f6d27a" stroke-width="1.8" stroke-linecap="round"/></svg>',
    // 卡片「策略」：箭靶 + 射中紅心的飛鏢
    policy: '<svg viewBox="0 0 24 24"><circle cx="11" cy="13" r="9" fill="#e5413a"/><circle cx="11" cy="13" r="6.3" fill="#fff8ec"/><circle cx="11" cy="13" r="3.6" fill="#e5413a"/><circle cx="11" cy="13" r="1.3" fill="#fff8ec"/><path d="M11 13 20 4" stroke="#4a5568" stroke-width="1.8" stroke-linecap="round"/><path d="M18 2.6v3.4h3.4z" fill="#f2a71b" stroke="#f2a71b" stroke-width="1.2" stroke-linejoin="round"/></svg>',
    // 卡片「刪除」：垃圾桶
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 4.5V3.6c0-.6.4-1 1-1h3c.6 0 1 .4 1 1v.9" stroke="#8e9bb0" stroke-width="1.8"/><path d="M5.6 7.6h12.8l-1.1 12.1a1.8 1.8 0 0 1-1.8 1.7H8.5a1.8 1.8 0 0 1-1.8-1.7z" fill="#b7c2d3" stroke="#8e9bb0" stroke-width="1.6"/><path d="M3.8 5.2h16.4" stroke="#8e9bb0" stroke-width="2.2"/><path d="M10 10.8v7.4M14 10.8v7.4" stroke="#6f7d93" stroke-width="1.6"/></svg>',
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
        <div class="pk-search-box"><input type="search" placeholder="${t('搜尋股票代碼或名稱')}" autocomplete="off" aria-label="${t('搜尋股票')}">
          <button class="pk-sclear" aria-label="${t('清除')}" hidden>${ICON.close}</button><button class="pk-sgo" aria-label="${t('搜尋')}">${ICON.search}</button></div>
        <div class="pk-results" hidden></div>
      </div>
      <nav class="pk-chips" aria-label="${t('個股篩選')}">
        <div class="pk-tabs">
          <button class="chip gbtn" data-tab="stock" aria-pressed="false"><span class="ci">${ICON.tabStock}</span>${t('自選')}</button>
          <button class="chip gbtn" data-tab="diff" aria-pressed="false"><span class="ci">${ICON.tabDiff}</span>${t('價差')}</button>
          <button class="chip gbtn" data-tab="div" aria-pressed="false"><span class="ci">💰</span>${t('股利')}</button>
          <button class="chip gbtn" data-tab="asset" aria-pressed="false" hidden><span class="ci">💼</span>${t('資產')}</button>
          <button class="chip gbtn" data-tab="budget" aria-pressed="false" hidden><span class="ci">📒</span>${t('預算')}</button>
        </div>
        <div class="pk-tools">
          <span class="csep pk-vsep" aria-hidden="true"></span>
          <button class="chip gbtn" data-view="big" aria-pressed="false" aria-label="${t('大卡片')}" title="${t('大卡片')}"><span class="ci">${ICON.big}</span></button>
          <button class="chip gbtn" data-view="card" aria-pressed="false" aria-label="${t('小卡片')}" title="${t('小卡片')}"><span class="ci">${ICON.card}</span></button>
          <button class="chip gbtn" data-view="list" aria-pressed="false" aria-label="${t('列表')}" title="${t('列表')}"><span class="ci">${ICON.list}</span></button>
          <span class="csep" aria-hidden="true"></span>
          <button class="chip gbtn" data-act="reload" aria-label="${t('更新')}" title="${t('更新')}"><span class="ci">${ICON.reload}</span></button>
          <span class="pk-status" aria-live="polite"></span>
          <button class="pk-sg" data-act="signal" aria-label="${t('上週 / 本週訊號')}" title="${t('上週 / 本週訊號')}">${ICON.signal}</button>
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
    el.querySelector('.pk-sum').addEventListener('click', onSumClick);
    el.querySelector('.pk-sum').addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && e.target.dataset.sum === 'rec' && (e.preventDefault(), onSumClick(e)));
    body.addEventListener('change', (e) => {
        if (ui.tab === 'asset') return AU.onChange(e);
        if (ui.tab === 'budget') return BU.onChange(e);
        if (ui.tab !== 'stock') PC.onCheck(e.target, body.querySelector('.pf-charts'), pfChartOpts());
    });
    body.addEventListener('keydown', (e) => (ui.tab === 'asset' ? AU.onKeyDown(e) : ui.tab === 'budget' && BU.onKeyDown(e)));
    body.addEventListener('focusout', () => (ui.tab === 'asset' ? AU.onFocusOut(body) : ui.tab === 'budget' && BU.onFocusOut(body)));
    AU.attach(body);
    body.addEventListener('scroll', PC.hideTip, { capture: true, passive: true });
    P.onCharts(() => ui.active && (ui.tab === 'asset' ? scheduleRender() : ui.tab !== 'stock' && renderProfit()));
    A.on(() => ui.active && ui.tab === 'asset' && scheduleRender());
    B.on(() => ui.active && ui.tab === 'budget' && scheduleRender());
    initFab();
    initTabSwipe();
    initPullRefresh();
    body.addEventListener('click', onBodyClick);
    body.addEventListener('pointerdown', onPointerDown);
    body.addEventListener('mousemove', onBigHover);
    body.addEventListener('mouseout', offBigHover);
    initReorder({
        root: el,
        body,
        canDrag: () => ui.tab === 'asset' || ui.tab === 'budget' || sortableNow(),
        onStart: () => {
            cleanup(); // 長按已經成立，放掉進行中的左右滑動手勢
            closeActs();
        },
        onDrop: (ids) =>
            ui.tab === 'asset' ? A.reorder(ids) : ui.tab === 'budget' ? B.reorder(ids) : store.reorder(ui.tab === 'diff' ? mergeDiffOrder(ids) : ids).catch((e) => {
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
    initSearch();
    initBeasts(body);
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
    document.addEventListener('keydown', onHotkey);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && ui.active) store.refreshOpen();
    });
    store.on(onStoreChange);
    // 手機：往下捲收起底部導覽列、往上捲再顯示；導覽列升降時浮動鈕跟著移動（有動畫）
    initRailHide(el, () => {
        const fab = el.querySelector('.pk-fab');
        fab.classList.add('snap');
        fabPlace();
    });
}

/* ================= 新增股票浮動鈕（手機）：可拖曳，放開後吸附到左 / 右邊（同 iKDx 的 FloatingBubble axis="xy" magnetic="x"） ================= */
const FAB = { size: 60, gapX: 20, gapY: 20, minY: 8 };
function fabPlace() {
    const fab = el?.querySelector('.pk-fab');
    const W = el?.clientWidth,
        H = el?.clientHeight;
    if (!fab || !W || !H) return; // 圖層隱藏時沒有尺寸，等 activate 再排
    // 手機版導覽列浮在內容上（顯示時佔住底部 railReserve() 高），浮動鈕要停在它上面
    const bottom = H - railReserve();
    const p = ui.fab || { side: 'r', y: bottom - FAB.size - FAB.gapY };
    const y = Math.max(FAB.minY, Math.min(p.y, bottom - FAB.size - FAB.gapY));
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
        fab.style.top = `${Math.max(FAB.minY, Math.min(drag.t0 + dy, H - railReserve() - FAB.size))}px`;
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
    return document.documentElement.dataset.theme;
}
function applyTheme() {
    el.dataset.theme = themeNow();
    el.classList.toggle('greenup', !redUp());
}

/* ================= 篩選列 ================= */
// 切換主分頁：個股記在 localStorage（下次開啟還原），資產負債只記在 ui.balTab
function setTab(tab) {
    ui.tab = tab;
    if (ui.layer === 'balance') ui.balTab = tab;
    else LS.set('picksTab', tab);
    render();
}
// 手機：在整個頂部區域（左邊摘要卡 + 主分頁 + 子篩選 + 檢視按鈕；搜尋框除外）左右滑動切換主分頁：左滑 = 下一個、右滑 = 上一個（順序同按鈕排列）
// 電腦版與滑鼠不處理（按鈕就在旁邊）；要搭配 CSS 的 touch-action:pan-y，不然瀏覽器會把橫向滑動吃掉
function initTabSwipe() {
    const MIN_DX = 40;
    const top = el.querySelector('.pk-top');
    let sw = null;
    let swallowClick = false;
    top.addEventListener('pointerdown', (e) => {
        sw = null;
        if (desktop.matches || e.pointerType === 'mouse' || !e.isPrimary) return;
        if (e.target.closest('.pk-search')) return;
        sw = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
    });
    top.addEventListener('pointerup', (e) => {
        if (!sw || e.pointerId !== sw.id) return;
        const dx = e.clientX - sw.x0,
            dy = e.clientY - sw.y0;
        sw = null;
        if (Math.abs(dx) < MIN_DX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        // 滑動結束在同一顆按鈕上時，瀏覽器接著會補發 click，吃掉它才不會多觸發一次按鈕
        swallowClick = true;
        setTimeout(() => (swallowClick = false), 400);
        const order = [...el.querySelectorAll('.pk-tabs [data-tab]')].filter((b) => !b.hidden).map((b) => b.dataset.tab);
        const next = order[order.indexOf(ui.tab) + (dx < 0 ? 1 : -1)];
        if (next) setTab(next);
    });
    top.addEventListener('pointercancel', () => (sw = null));
    top.addEventListener(
        'click',
        (e) => {
            if (!swallowClick) return;
            swallowClick = false;
            e.stopPropagation();
            e.preventDefault();
        },
        true,
    );
}
// 手機：捲到最上面再往下拉 → 重新整理整個網頁（等同瀏覽器的下拉重新整理）。
// iPhone 的 Chrome 要靠「網頁本身能被橡皮筋拉動」才有原生下拉重新整理，但這個站 body 是 overflow:hidden 鎖滿螢幕，所以自己偵測手勢，
// 外觀仿原生：整個頁面（body）跟著手指往下位移，上方露出淺灰底、圓形重新載入圖示和文字。
// 只在手機、個股 / 資產負債圖層（#picks 顯示時）有效；對話框 / 詳情頁開著、拖曳排序中、手指起點在捲動中的區塊或不可平移的區塊（圖表拖曳等）時不啟動；
// 橫向滑動（切分頁、卡片左右滑）超過縱向就放棄
function initPullRefresh() {
    const START = 10; // 縱向位移超過這個才算開始下拉
    const READY = 72; // 頁面位移（已套用阻尼）到這個距離放開才會重新整理
    const MAX = 110;
    const body = document.body;
    // 放在 body 外面（html 底下）、z-index:-1：body 位移後露出來的區域看到的就是這一塊；放在 body 裡面的話會跟著一起位移
    const bg = document.createElement('div');
    bg.style.cssText =
        'position:fixed;left:0;right:0;top:0;height:0;z-index:-1;background:#f2f3f5;color:#444;display:none;overflow:hidden;pointer-events:none;' +
        'font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-size:12px;text-align:center';
    bg.innerHTML =
        '<div data-ptr="box" style="position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top) + 18px)">' +
        '<div data-ptr="ic" style="width:48px;height:48px;margin:0 auto 6px;border-radius:50%;background:#e1e3e7;display:grid;place-items:center">' +
        '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>' +
        '</div><div>' +
        t('重新載入') +
        '</div></div>';
    document.documentElement.appendChild(bg);
    const ic = bg.querySelector('[data-ptr="ic"]');
    let st = null;
    const setD = (d, anim) => {
        const tr = anim ? 'transform .2s ease' : 'none';
        body.style.transition = tr;
        body.style.transform = d ? `translateY(${d}px)` : '';
        bg.style.height = d + 'px';
        // 圖示隨拉的距離淡入、轉動；放開時才會真的重新整理
        const p = Math.min(1, d / READY);
        ic.style.opacity = String(p);
        ic.style.transform = `rotate(${p * 270}deg)`;
    };
    const hide = () => {
        st = null;
        setD(0, true);
        setTimeout(() => {
            if (!st) {
                bg.style.display = 'none';
                body.style.transition = '';
            }
        }, 220);
    };
    // 起點往上走到 #picks，只要有一層是「已經往下捲過」的捲動區，或是 touch-action:none，就不啟動
    const canStart = (target) => {
        if (document.querySelector('.pk-dlg,.ikx-ov,.pk-detail,#sheet:not([hidden])')) return false;
        if (target.closest('input,textarea,select,[contenteditable]')) return false;
        for (let n = target; n && n !== el; n = n.parentElement) {
            if (n.scrollTop > 0) return false;
            if (getComputedStyle(n).touchAction === 'none') return false;
        }
        return true;
    };
    el.addEventListener(
        'touchstart',
        (e) => {
            st = null;
            if (desktop.matches || e.touches.length !== 1 || isReordering() || !canStart(e.target)) return;
            st = { x: e.touches[0].clientX, y: e.touches[0].clientY, pulling: false, d: 0 };
        },
        { passive: true },
    );
    el.addEventListener(
        'touchmove',
        (e) => {
            if (!st) return;
            if (e.touches.length !== 1 || isReordering()) return hide();
            const dx = e.touches[0].clientX - st.x,
                dy = e.touches[0].clientY - st.y;
            if (!st.pulling) {
                if (Math.abs(dx) > START && Math.abs(dx) >= Math.abs(dy)) return (st = null); // 橫向滑動
                if (dy < -START) return (st = null); // 往上滑
                if (dy < START) return;
                st.pulling = true;
                bg.style.display = 'block';
            }
            if (dy <= 0) return hide();
            st.d = Math.min(MAX, dy * 0.5);
            setD(st.d, false);
        },
        { passive: true },
    );
    el.addEventListener('touchend', () => {
        if (st?.pulling && st.d >= READY) {
            st = null;
            setD(READY, true);
            ic.style.animation = 'ptr-spin .8s linear infinite';
            location.reload();
            return;
        }
        if (st?.pulling) hide();
        else st = null;
    });
    el.addEventListener('touchcancel', () => st?.pulling && hide());
}
function onChips(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) return setTab(b.dataset.tab);
    if (b.dataset.view) {
        ui.view = b.dataset.view;
        LS.set('picksView', ui.view);
        return render();
    }
    if (b.dataset.act === 'signal') return openSignalReview();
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
    // 切換全部 / 長期 / 左側：列表欄位、卡片排序、獎牌、摘要卡都跟著換；手動排序重設為該檢視的預設排序
    ui.sort = { key: null, dir: -1 };
    LS.set('picksSort', ui.sort);
    render();
}
// 第二層子篩選 + 左側摘要卡：三個分頁共用同一份 DOM，內容由 SUBS / SUM_LABEL 決定
function updSub() {
    if (ui.tab === 'asset' || ui.tab === 'budget') return; // 資產負債沒有子篩選（updAssetSum / renderBudget 會清空並由 CSS 隱藏）
    const cur = subKey();
    const list = SUBS[ui.tab];
    el.querySelector('.pk-sub').innerHTML = list
        .map(([k, label]) => `<button data-sub="${k}" class="${k === cur ? 'on' : ''}" aria-pressed="${k === cur}">${t(label)}</button>`)
        .join('');
    const sum = el.querySelector('.pk-sum');
    sum.dataset.tab = ui.tab;
    if (ui.tab !== 'stock') return; // 價差 / 股利的摘要卡由 updProfitSum 更新（不要每次重畫都清掉，數字動畫會被打斷）
    sum.querySelector('.sl').textContent = t(SUM_LABEL[ui.tab]);
    sum.querySelector('.sr').textContent = t(list.find((x) => x[0] === cur)[1]);
    sum.querySelector('.sv').className = 'sv';
    sum.querySelector('.sv').textContent = '—';
}
// 訊號回顧：自選 = 自選清單全部、價差 = 價差「目前」列表裡的股票（有買進記錄，含 0 股）
function openSignalReview() {
    const tab = ui.tab;
    const stocks = tab === 'diff' ? P.diffStocks() : tab === 'div' ? P.divStocks() : store.list();
    if (!stocks.length) return toast(t({ stock: '自選清單是空的', diff: '價差列表沒有股票', div: '股利列表沒有股票' }[tab]));
    signalReviewDialog({
        title: `📡 ${t({ stock: '自選清單・上週 / 本週訊號', diff: '價差持股・上週 / 本週訊號', div: '股利持股・上週 / 本週訊號' }[tab])}`,
        stocks,
        onPick: (s) => openDetail(s),
        onBadge: (s, badge, reasons, isLast) => {
            // 上週的「準」訊號不做價位推算（那是用現在的週線算的），所以上週不帶 data
            const d = D.signalDialog({ ...s, signalBadge: badge, signalBadgeReason: reasons, ...(isLast ? { data: {} } : {}) }, { lastWeek: isLast });
            d.el.style.zIndex = 50; // 要蓋在訊號回顧對話框（z-index 40）上面
        },
    });
}
// 自選分頁的摘要卡：全 = 今日漲跌焦點、長期 = 長期展望推薦、左側 = 左側交易推薦（內容見 watch.js panelOf）
function updSum(rows, list) {
    const mode = subKey();
    const p = W.panelOf(rows, mode);
    const sum = el.querySelector('.pk-sum');
    sum.querySelector('.sl').textContent = t(p.label);
    const sr = sum.querySelector('.sr');
    sr.textContent = '';
    const sv = sum.querySelector('.sv');
    sv.className = 'sv rec';
    clearSumClick(sv);
    if (mode === 'long' && W.outlookPending(list)) return void (sv.innerHTML = ''); // 展望還在載，先留白
    // 資料到了才能點：點名稱（整塊推薦內容）開推薦對話框（iKDx openWatchRecommendDialog）
    sv.classList.add('click');
    sv.dataset.sum = 'rec';
    sv.setAttribute('role', 'button');
    sv.tabIndex = 0;
    if (p.empty) return void (sv.innerHTML = `<span class="re">${esc(t(p.empty))}</span>`);
    // 右上角小標籤（像價差分頁的「今 +$350」）：全 = 漲幅 / 跌幅 +2.7%、長期 = 2030 +374.6%、左側 = 跌勢 K 值
    sr.innerHTML =
        mode === 'left'
            ? `<span class="rc"><span style="color:${p.subColor || '#60a5fa'}">${esc(t(p.sub))}</span> <i>K</i> <b class="bl">${p.k}</b></span>`
            : `<span class="rc"><span class="bl">${esc(mode === 'long' ? String(p.row.targetYear) : t(p.sub))}</span> <b class="${p.dir >= 0 ? 'pk-up' : 'pk-dn'}">${esc(p.val)}</b></span>`;
    // 名稱整行都給它：名稱越長字越小（不再被截成 3 個字）
    // 依「視覺寬度」決定字級，不是字數：英數字寬度約中文字的 0.6 倍，用字數算的話 9 個字母的 Anthropic 會縮成 12px，比 2 個字的輝達（17px）小很多
    const dn = tn(p.row.name);
    const n = [...dn].reduce((w, ch) => w + (ch.charCodeAt(0) < 0x2e80 ? 0.6 : 1), 0);
    const fs = n <= 4 ? 22 : n <= 6 ? 20 : n <= 8 ? 17 : 14;
    sv.innerHTML = `<span class="rn ${nameClass(p.row.type)}" style="font-size:${fs}px">${esc(dn)}</span>`;
}
function clearSumClick(sv) {
    delete sv.dataset.sum;
    sv.removeAttribute('role');
    sv.removeAttribute('tabindex');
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
    mark('[data-view]', (b) => b.dataset.view === viewNow());
    // 股利、資產只有列表，不顯示卡片 / 列表切換
    el.querySelectorAll('[data-view],.pk-vsep').forEach((x) => (x.hidden = !hasCards()));
    // 訊號回顧：自選 / 價差 / 股利都有，資產負債沒有
    el.querySelector('.pk-sg').hidden = !['stock', 'diff', 'div'].includes(ui.tab);
    // 個股：自選 / 價差 / 股利；資產負債：資產 / 預算
    const bal = ui.layer === 'balance';
    el.querySelectorAll('.pk-tabs [data-tab]').forEach((x) => (x.hidden = (x.dataset.tab === 'asset' || x.dataset.tab === 'budget') !== bal));
    el.classList.toggle('bal', bal);
    el.setAttribute('aria-label', t(bal ? '資產負債' : '個股'));
    applyHotkeys();
}
// 把熱鍵標在按鈕上（data-hk），電腦版 hover 的提示文字附上熱鍵；手機維持原本的提示
function applyHotkeys() {
    const on = desktop.matches;
    const label = (b) =>
        b.getAttribute('aria-label') ||
        [...b.childNodes]
            .filter((n) => n.nodeType === Node.TEXT_NODE)
            .map((n) => n.textContent)
            .join('')
            .trim();
    const set = (b, k, desc) => {
        if (k) b.dataset.hk = k;
        else delete b.dataset.hk;
        if (k && on) {
            // 有說明的按鈕（主分頁）：第一行名稱、下面是說明，熱鍵放最後（格式見 tip-ui.js）
            b.title = desc ? `${label(b)}\n${t(desc)}（${k}）` : `${label(b)}（${k}）`;
            b.setAttribute('aria-keyshortcuts', k);
            return;
        }
        b.removeAttribute('aria-keyshortcuts');
        if (b.hasAttribute('aria-label')) b.title = label(b);
        else b.removeAttribute('title');
    };
    // 主分頁依「目前看得到的」順序編號（個股 1 2 3、資產負債 1 2）
    let i = 0;
    el.querySelectorAll('.pk-tabs [data-tab]').forEach((b) => set(b, b.hidden ? '' : HK_TABS[i++], TAB_TIP[b.dataset.tab]));
    el.querySelectorAll('.pk-sub [data-sub]').forEach((b, j) => set(b, HK_SUBS[j], SUB_TIP[ui.tab]?.[b.dataset.sub]));
    el.querySelectorAll('[data-view]').forEach((b) => set(b, HK_VIEW[b.dataset.view]));
    set(el.querySelector('[data-act="reload"]'), HK_RELOAD);
}
// 熱鍵 = 直接點對應的按鈕（行為與滑鼠點擊完全一致）。用 e.code，不受輸入法 / 大小寫影響
function onHotkey(e) {
    if (!ui.active || !desktop.matches || e.defaultPrevented || e.isComposing || e.repeat) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (e.target.closest('input,textarea,select,[contenteditable]')) return;
    // 對話框 / 詳情頁 / 設定面板開著、或正在拖曳排序時不處理
    if (isReordering() || document.querySelector('.pk-dlg,.ikx-ov,.pk-detail,#sheet:not([hidden])')) return;
    const m = /^(?:Digit|Numpad|Key)([0-9A-Z])$/.exec(e.code);
    if (!m) return;
    // offsetParent 為 null = 被 CSS 隱藏（例如資產負債沒有子篩選），不觸發
    const b = [...el.querySelectorAll('[data-hk]')].find((x) => x.dataset.hk === m[1] && !x.hidden && x.offsetParent);
    if (!b) return;
    e.preventDefault();
    b.click();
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
// 價差分頁卡片：stockId → { profit, principal, rate(%) }，依列表目前的排序；同一檔股票有多筆賣出記錄（歷史）時合併成一張卡片
let pfCardVals = new Map();
function profitHtml(s) {
    let profit, rr;
    if (ui.tab === 'diff') {
        // 價差分頁的卡片：損益用列表那一列的數字（目前 / 全部 / 歷史模式各自的價差與報酬率），不是目前持股的損益
        const v = pfCardVals.get(s.id);
        if (!v || (!v.principal && !v.profit)) return '';
        profit = v.profit;
        rr = v.rate;
    } else {
        const h = s.trade?.holdingStats;
        if (!h?.totalShares) return '';
        profit = h.profit;
        rr = h.returnRate || 0;
    }
    const absMax = Math.max(Math.abs(rateRange.min), Math.abs(rateRange.max), 0.01);
    const w = Math.min((Math.abs(rr) / absMax) * 50, 50);
    const style = rr >= 0 ? `left:50%;width:${w}%` : `right:50%;width:${w}%`;
    return `<button class="pk-profit" data-act="holding"><i class="${rr >= 0 ? 'pos' : 'neg'}" style="${style}"></i><span>${t('損益')}</span><b class="${dirClass(profit)}" data-fk="${esc(s.id)}|pnl" data-fv="${profit}">${fmtMoney(profit)}</b><em class="${dirClass(rr)}" data-fk="${esc(s.id)}|rr" data-fv="${rr}">${rr < 0 ? '-' : ''}${Math.abs(rr).toFixed(1)}%</em></button>`;
}
// 獎牌：前三名的卡片左上角（名稱 / 代號正上方的空位）
const MEDAL_TIP = { all: '今日漲幅', long: '長期預期漲幅', left: '左側分數' };
function medalHtml(s) {
    const m = ui.tab === 'stock' ? wMedals.get(s.id) : '';
    return m ? `<span class="pk-medal" title="${t(MEDAL_TIP[subKey()])}">${m}</span>` : '';
}
// 卡片圖表左上角的指標標籤：全部 = EPS / 本益比 / ROE / 殖利率；
// 長期 = 平均年漲幅 / 目標價 / 目標漲幅 / 殖利率（未來展望）；左側 = 左側分數 / 跌勢 / 週 K / 20 週高點回落
const pctTxt = (v, frac = true) => (num(v) ? `${v >= 0 && frac ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 1)}<small>%</small>` : '-');
const tgtTxt = (v) => (num(v) ? v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 0 : 2 }) : '-');
function pill(s, cls, label, html, fk, fv, tip) {
    return `<button class="pk-mt ${cls}" data-act="wmetric"${tip ? ` title="${esc(tip)}"` : ''}>${label ? `<span class="l">${label}</span>` : ''}<span class="v"${fk ? ` data-fk="${esc(s.id)}|${fk}" data-fv="${num(fv) ? fv : ''}"` : ''}>${html}</span></button>`;
}
function cardMetricsHtml(s) {
    const mode = ui.tab === 'stock' ? subKey() : 'all';
    if (mode === 'all' || ['crypto', 'currency', 'index'].includes(s.type)) return metricsHtml(s);
    const r = W.buildRows([s])[0];
    let pills;
    if (mode === 'long') {
        const yy = r.targetYear ? `'${String(r.targetYear).slice(-2)}` : '';
        pills = [
            pill(s, 'lt-avg', t('年均'), pctTxt(num(r.avgAnnualUpside) ? r.avgAnnualUpside * 100 : null), 'avgUp', r.avgAnnualUpside, t('平均年漲幅')),
            pill(s, 'lt-tgt', `${yy}${t('目標')}`, tgtTxt(r.targetMid), 'tgt', r.targetMid, r.targetYear ? t('{y} 年目標', { y: r.targetYear }) : t('目標')),
            pill(s, 'lt-up', t('漲幅'), pctTxt(num(r.upside) ? r.upside * 100 : null), 'up', r.upside, t('目標漲幅')),
            pill(s, 'dividendYield', t('殖利率'), pctTxt(r.dy, false), 'dy', r.dy),
        ];
    } else {
        const drop = r.leftDropType;
        pills = [
            pill(s, 'lf-score', t('分數'), num(r.leftScore) ? String(r.leftScore) : '-', 'lscore', r.leftScore, t('左側分數')),
            drop ? `<button class="pk-mt lf-drop solo" data-act="wmetric" style="color:${W.DROP_COLOR[drop] || '#60a5fa'}"><span class="v">${esc(t(drop))}</span></button>` : pill(s, 'lf-drop', t('跌勢'), '-'),
            pill(s, 'lf-k', t('週K'), num(r.leftK) ? `${r.leftK.toFixed(1)}<small>/${r.leftKThreshold}</small>` : '-', 'lk', r.leftK, t('週K值')),
            pill(s, 'lf-fall', t('回落'), pctTxt(r.weekDrop, false), 'fall', r.weekDrop, t('近 20 週高點回落')),
        ];
    }
    return `<div class="pk-metrics">${pills.join('')}</div>`;
}
function cardHtml(s) {
    const pct = s.lastPriceChangePercent;
    const dir = num(pct) && pct > 0 ? 'up' : num(pct) && pct < 0 ? 'dn' : '';
    const nm = nameHtml(s);
    const op = opOf(s);
    const ci = chartIdx(s.id);
    const sig = s.signalBadge ? signalBadgeHtml(s.signalBadge, 'pk-sig', 'data-act="signal"') : '';
    const arrow = dir === 'up' ? '▲' : dir === 'dn' ? '▼' : '';
    const big = num(pct) && Math.abs(pct) >= 2 ? ' big' : '';
    return `<article class="pk-card ${dir}${s._busy ? ' busy' : ''}${s._err ? ' err' : ''}" data-id="${esc(s.id)}">
      <div class="pk-acts"><button class="a-trade" data-act="trade">${t('交易')}<br>${t('記錄')}</button><button class="a-policy" data-act="policy">${t('策略')}</button><button class="a-del" data-act="del">${t('刪除')}</button><button class="a-more" data-act="more">${t('更多')}</button></div>
      <div class="pk-cardbar"><button class="cb a-trade" data-act="trade" title="${t('交易記錄')}">${ICON.trade}${t('交易')}</button><button class="cb a-policy" data-act="policy" title="${t('策略')}">${ICON.policy}${t('策略')}</button><button class="cb a-del" data-act="del" title="${t('刪除')}" aria-label="${t('刪除')}">${ICON.trash}</button><button class="cb a-more" data-act="more" title="${t('更多')}">⋯</button><span class="sp"><i class="cb-grip" title="${t('拖曳排序：按住卡片空白處拖曳，可以調整自選股的順序。')}" aria-hidden="true"></i></span>
        <span class="cbtabs">${CHARTS.map((k, i) => `<button class="cb${i === ci ? ' on' : ''}" data-act="tab" data-i="${i}">${CHART_LABEL[k]}</button>`).join('')}</span></div>
      <div class="pk-main">
        ${medalHtml(s)}
        <div class="pk-ncol"><div class="pk-nrow">
          <div class="pk-nl"><div class="pk-nmrow">${logoHtml(s)}<button class="pk-name ${nameClass(s.type)} ${nm.cls}" data-act="detail">${nm.html}${sig}</button></div>
            <div class="pk-idrow"><span class="pk-id${s.id.length > 6 ? ' long' : ''}">${esc(s.id)}</span><button class="pk-op ${op.cls}" data-act="result" title="${t(op.label)}">${opBadgeText(op)}</button>${beastHtml(pct, s.id)}</div></div>
          <div class="pk-nr"><div class="pk-price ${dirClass(pct)}" data-fk="${esc(s.id)}|price" data-fv="${s.lastPrice ?? ''}" data-fp>${priceHtml(s.lastPrice)}</div>
            <div class="pk-chg ${dirClass(pct)}${big}" data-fk="${esc(s.id)}|chg" data-fv="${pct ?? ''}" data-fp>${arrow}${num(pct) ? `${Math.abs(pct).toFixed(2)}%` : '-'}</div>
            <div class="pk-date" data-fk="${esc(s.id)}|date">${esc(fmtPriceDate(s) || (s._busy ? t('載入中') : ''))}</div></div></div>
          ${profitHtml(s)}</div>
        <div class="pk-ccol"><div class="pk-chart" data-act="chart"><div class="pk-track" style="transform:translateX(${-ci * 100}%)">${CHARTS.map((k) => `<div class="pk-pane" data-k="${k}"></div>`).join('')}</div>
          ${cardMetricsHtml(s)}<div class="pk-dots">${CHARTS.map((k, i) => `<i class="${i === ci ? 'on' : ''}"></i>`).join('')}</div></div></div>
      </div></article>`;
}
function drawCharts(card) {
    const s = store.get(card.dataset.id);
    if (s && card.classList.contains('pk-big')) return drawBig(card, s);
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

/* ================= 大卡片（電腦版）：上方資訊列 + K 線（含成交量）/ KD / RSI 三張圖共用時間軸 ================= */
function bigCardHtml(s) {
    const pct = s.lastPriceChangePercent;
    const dir = num(pct) && pct > 0 ? 'up' : num(pct) && pct < 0 ? 'dn' : '';
    const nm = nameHtml(s);
    const op = opOf(s);
    const sig = s.signalBadge ? signalBadgeHtml(s.signalBadge, 'pk-sig', 'data-act="signal"') : '';
    const arrow = dir === 'up' ? '▲' : dir === 'dn' ? '▼' : '';
    const big = num(pct) && Math.abs(pct) >= 2 ? ' big' : '';
    return `<article class="pk-card pk-big ${dir}${s._busy ? ' busy' : ''}${s._err ? ' err' : ''}" data-id="${esc(s.id)}">
      <div class="pk-cardbar"><button class="cb a-trade" data-act="trade" title="${t('交易記錄')}">${ICON.trade}${t('交易')}</button><button class="cb a-policy" data-act="policy" title="${t('策略')}">${ICON.policy}${t('策略')}</button><button class="cb a-del" data-act="del" title="${t('刪除')}" aria-label="${t('刪除')}">${ICON.trash}</button><button class="cb a-more" data-act="more" title="${t('更多')}">⋯</button><span class="sp"><i class="cb-grip" title="${t('拖曳排序：按住卡片空白處拖曳，可以調整自選股的順序。')}" aria-hidden="true"></i></span>
        <span class="bk-cap">${t('週線')}・${t('近 {n} 週', { n: WIDE_WEEKS })}</span></div>
      <div class="pk-main bk-main">
        <div class="bk-head">
          ${medalHtml(s)}
          <div class="pk-ncol"><div class="pk-nrow">
            <div class="pk-nl"><div class="pk-nmrow">${logoHtml(s)}<button class="pk-name ${nameClass(s.type)} ${nm.cls}" data-act="detail">${nm.html}${sig}</button></div>
              <div class="pk-idrow"><span class="pk-id${s.id.length > 6 ? ' long' : ''}">${esc(s.id)}</span><button class="pk-op ${op.cls}" data-act="result" title="${t(op.label)}">${opBadgeText(op)}</button>${beastHtml(pct, s.id)}</div></div>
            <div class="pk-nr"><div class="pk-price ${dirClass(pct)}" data-fk="${esc(s.id)}|price" data-fv="${s.lastPrice ?? ''}" data-fp>${priceHtml(s.lastPrice)}</div>
              <div class="pk-chg ${dirClass(pct)}${big}" data-fk="${esc(s.id)}|chg" data-fv="${pct ?? ''}" data-fp>${arrow}${num(pct) ? `${Math.abs(pct).toFixed(2)}%` : '-'}</div>
              <div class="pk-date" data-fk="${esc(s.id)}|date">${esc(fmtPriceDate(s) || (s._busy ? t('載入中') : ''))}</div></div></div>
            ${profitHtml(s)}</div>
          ${cardMetricsHtml(s)}
        </div>
        <div class="bk-charts" data-act="chart">
          <div class="bk-pane bk-k" data-k="k"></div><div class="bk-pane" data-k="kd"></div><div class="bk-pane" data-k="rsi"></div><div class="bk-pane bk-axis" data-k="axis"></div>
          <i class="bk-cross" hidden></i>
        </div>
      </div></article>`;
}
const WIDE_FN = { k: wideKSvg, kd: wideKdSvg, rsi: wideRsiSvg, axis: wideAxisSvg };
function drawBig(card, s) {
    const dark = el.dataset.theme === 'dark';
    const M = wideModel(s);
    card.querySelectorAll('.bk-pane').forEach((p) => {
        const w = Math.floor(p.clientWidth),
            h = Math.floor(p.clientHeight);
        p.innerHTML = w && h ? WIDE_FN[p.dataset.k](s, w, h, dark, M) : '';
    });
}
// 三張圖共用的十字線：滑鼠在圖上移動時，同一週的位置畫一條貫穿 K 線 / KD / RSI 的垂直線，下方時間軸標出日期
function onBigHover(e) {
    const ch = e.target.closest?.('.bk-charts');
    const cross = ch?.querySelector('.bk-cross');
    if (!cross) return;
    const s = store.get(ch.closest('.pk-card')?.dataset.id);
    const r = ch.getBoundingClientRect();
    const hit = s && slotAt(wideModel(s), Math.floor(ch.clientWidth), e.clientX - r.left);
    if (!hit) return void (cross.hidden = true);
    cross.hidden = false;
    cross.style.left = `${hit.x}px`;
    cross.dataset.d = `${hit.date.slice(0, 4)}/${+hit.date.slice(4, 6)}/${+hit.date.slice(6, 8)}`;
}
function offBigHover(e) {
    const ch = e.target.closest?.('.bk-charts');
    if (ch && !ch.contains(e.relatedTarget)) ch.querySelector('.bk-cross').hidden = true;
}

/* ================= 自選分頁：全部 / 長期 / 左側 ================= */
let wMedals = new Map(); // id → 🥇🥈🥉（只有前三名）；卡片和列表共用
// 列表目前實際生效的排序：使用者點過表頭就用那個，沒有就用該檢視的預設排序（長期 = 平均年漲幅、左側 = 左側分數）。
// ui.sort.none = 使用者在表頭第三次點擊「取消排序」：長期 / 左側也不套預設排序，回到自選清單的原順序
function wSort(mode) {
    if (ui.sort.key) return ui.sort;
    return { key: ui.sort.none ? null : W.DEFAULT_SORT[mode], dir: -1 };
}

/* ================= 價差 / 股利分頁（移植 iKDx 的 PriceDiff.vue / Dividend.vue；價差可切換大卡片 / 小卡片 / 列表，股利只有列表；都有下方圖表） ================= */
let pfRows = new Map(); // 目前列表的列（id → row），點擊時用
const pfKey = () => `${ui.tab}-${subKey()}`;
const pfSortNow = () => (pfKey() in ui.pfSort ? ui.pfSort[pfKey()] : PT.DEFAULT_SORT[ui.tab][subKey()]);
const pfRowsNow = () => (ui.tab === 'diff' ? P.diffRows(subKey()) : P.divRows(subKey()));
function pfChartOpts(rows = pfRowsNow()) {
    return { tab: ui.tab, mode: subKey(), charts: P.chartData(), pies: P.pieData(), rows };
}
// 列表與摘要卡每次重畫；圖表區只在換分頁 / 子篩選時重建，資料沒變的圖表不重畫
function renderProfit() {
    if (!el || !ui.active || (ui.tab !== 'diff' && ui.tab !== 'div')) return;
    const tab = ui.tab,
        mode = subKey();
    let wrap = body.querySelector('.pf-wrap');
    if (!wrap || wrap.dataset.k !== pfKey()) {
        PC.destroyCharts();
        body.innerHTML = `<div class="pf-wrap" data-k="${pfKey()}"><div class="pf-tbl"></div>${PC.chartsHtml(tab, mode)}</div>`;
        wrap = body.querySelector('.pf-wrap');
    }
    const rows = pfRowsNow();
    pfRows = new Map(rows.map((r) => [String(r.id), r]));
    const sort = pfSortNow();
    const box = wrap.querySelector('.pf-tbl');
    body.classList.toggle('can-sort', sortableNow()); // 點表頭換排序不會走 render()，這裡也要更新
    if (diffCards()) renderDiffCards(box, mode, rows, sort);
    else {
        const sl = box.querySelector('.pk-tablewrap')?.scrollLeft || 0;
        box.innerHTML = PT.tableHtml(tab, mode, PT.sortRows(tab, rows, sort), sort);
        if (sl) box.querySelector('.pk-tablewrap').scrollLeft = sl;
    }
    updProfitSum(rows);
    PC.updateCharts(wrap.querySelector('.pf-charts'), pfChartOpts(rows));
}
// 價差卡片：和自選「全部」同樣的大 / 小卡片，一檔股票一張。
// 目前 / 全部：順序就是自選清單的順序（和自選「全部」的卡片一樣不受列表表頭排序影響，可拖曳，拖了自選也跟著動）；歷史：照列表的排序
function renderDiffCards(box, mode, rows, sort) {
    pfCardVals = new Map();
    for (const r of PT.sortRows('diff', rows, mode === 'hist' ? sort : null)) {
        const id = r.stockId || r.id;
        const v = pfCardVals.get(id);
        if (!v) pfCardVals.set(id, { profit: r.priceDiff || 0, principal: r.principal || 0, rate: (r.returnRate || 0) * 100 });
        else {
            v.profit += r.priceDiff || 0;
            v.principal += r.principal || 0;
            v.rate = v.principal > 0 ? (v.profit / v.principal) * 100 : 0;
        }
    }
    const vals = [...pfCardVals.values()];
    rateRange = { min: Math.min(0, ...vals.map((v) => v.rate)), max: Math.max(0, ...vals.map((v) => v.rate)) };
    if (!pfCardVals.size) {
        box.innerHTML = `<div class="pk-empty gpanel"><p>📭 ${t(mode === 'hist' ? '還沒有賣出記錄' : '還沒有持股，可在卡片的「交易記錄」設定')}</p></div>`;
        return;
    }
    const big = viewNow() === 'big';
    const stocks = [...pfCardVals.keys()].map((id) => store.get(id));
    box.innerHTML = `<div class="pk-grid${big ? ' big' : ''}">${stocks.map(big ? bigCardHtml : cardHtml).join('')}</div>`;
    layoutGrid();
    drawAllCharts();
}
// 匯率、配息資料、圖表快取：第一次進價差 / 股利分頁時載入，到了再重畫
let pfInit = false;
function ensureProfit() {
    if (!pfInit) {
        pfInit = true;
        P.loadUsd().then(() => ui.active && (ui.tab === 'asset' ? scheduleRender() : ui.tab !== 'stock' && renderProfit()));
        P.loadCachedCharts();
    }
    P.loadDividends().then((got) => {
        if (!got) return;
        P.settleDividends().catch((e) => console.warn('[picks] 股利結算失敗', e));
        P.scheduleCharts(300);
        if (ui.active && ui.tab !== 'stock') renderProfit();
    });
    P.scheduleCharts(800);
}

/* ================= 資產負債（移植 iKDx Finance.vue 的資產分頁；內容區見 asset-ui.js） ================= */
// iKDx 的「累計資產」在頁面最下方；這裡放到和「目前價差」同一個摘要卡位置：累計資產 = 持股市值 + 手動資產（不扣負債）
let asInit = false;
function ensureAssets() {
    if (!asInit) {
        asInit = true;
        A.init()
            .then(() => ui.active && ui.tab === 'asset' && render())
            .catch((e) => {
                console.error('[picks] 載入資產失敗', e);
                toast(t('資產資料載入失敗'));
                ui.active && ui.tab === 'asset' && render(); // 改畫「載入失敗」面板（不畫清單，避免使用者在空畫面上新增 / 修改而覆蓋 IndexedDB 內既有資料）
            });
    }
    ensureProfit(); // 持股市值、走勢、歷年結算都來自價差的資料
}
// 資產 / 預算的資料還沒成功從 IndexedDB 讀進來（讀取中或失敗）：不畫清單與圖表、摘要卡也不顯示數字。
// 否則畫面會是「只有持股、沒有手動資產負債」的半成品，使用者若在這時新增 / 修改，存檔就會把 IndexedDB 內既有的整份資料蓋掉
function renderGate(tab, store) {
    const status = store.status();
    const key = `${tab}:${status}`;
    let g = body.querySelector('.as-gate');
    if (!g || g.dataset.k !== key) {
        AU.destroy(); // 收數字鍵盤、銷毀圖表
        const what = t(tab === 'asset' ? '資產負債資料' : '預算資料');
        const err = store.lastError();
        body.innerHTML =
            status === 'error'
                ? `<div class="pk-empty gpanel as-gate" data-k="${key}"><p>⚠️ ${esc(what)}${t('載入失敗')}</p><p>${t('為避免覆蓋已儲存的資料，已暫停顯示與編輯。')}</p><p style="opacity:.6;font-size:12px;word-break:break-all">${esc(err?.message ?? '')}</p><button class="as-add" data-gate="retry">${t('重新載入')}</button></div>`
                : `<div class="pk-empty gpanel as-gate" data-k="${key}"><p>⏳ ${t('載入中…')}</p></div>`;
    }
    const sum = el.querySelector('.pk-sum');
    sum.dataset.tab = tab;
    sum.querySelector('.sl').textContent = t(tab === 'asset' ? '累計資產' : '年度預算預估');
    clearSumClick(sum.querySelector('.sv'));
    sum.querySelector('.sv').className = 'sv';
    sum.querySelector('.sv').textContent = status === 'error' ? '⚠️' : '…';
    sum.querySelector('.sr').innerHTML = '';
    el.querySelector('.pk-sub').innerHTML = '';
    pfShown = { k: '', v: 0 };
}
function retryGate() {
    if (ui.tab === 'asset') asInit = false;
    else bgInit = false;
    render();
}
function renderAssets() {
    if (A.status() !== 'ready') return renderGate('asset', A);
    const tot = AU.render(body);
    updAssetSum(tot);
}
function updAssetSum(tot) {
    const sum = el.querySelector('.pk-sum');
    sum.dataset.tab = 'asset';
    sum.querySelector('.sl').textContent = t('累計資產');
    const sv = sum.querySelector('.sv');
    clearSumClick(sv);
    if (!sv.querySelector('.pf-sv')) {
        sv.className = 'sv pf';
        sv.innerHTML = '<button class="pf-sv" data-sum="total"></button>';
        pfShown = { k: '', v: 0 };
    }
    const btn = sv.querySelector('.pf-sv');
    const today = AD.todayChange().total;
    sum.querySelector('.sr').innerHTML = `<button class="pf-chip-t" data-sum="today">${t('今')} <b class="${PT.vcls(today)}">${esc(fmtMoney(today))}</b></button>`;
    el.querySelector('.pk-sub').innerHTML = ''; // 淨資產・負債率下方圖表已有，資產負債不放子篩選（回到個股時 updSub 會重畫）
    btn.className = 'pf-sv as-sv';
    const value = tot.assets;
    const text = `$ ${Math.round(value).toLocaleString('en-US')}`;
    fitSum(btn, text);
    if (pfShown.k !== 'asset' || pfShown.v !== value) {
        PD.animateNum(btn, value, (v) => esc(`$ ${Math.round(v).toLocaleString('en-US')}`), pfShown.k === 'asset' ? pfShown.v : 0);
        pfShown = { k: 'asset', v: value };
    }
}
function onAssetSumClick(b) {
    if (b.dataset.sum === 'today') {
        const d = AD.todayChange();
        return PD.todayDialog({ title: `📅 ${t('今日資產增減明細')}`, total: d.total, items: d.stocks, manual: d.manual, nameColor: (it) => AD.nameColor(it, isDark()) });
    }
    ADlg.sumDialog(AD.totals());
}

// 預算分頁（內容區見 budget-ui.js）：iKDx 的「年度預算預估」放在和累計資產同位置的摘要卡；右側「餘」= 今年餘期（本月 ~ 12 月）
let bgInit = false;
function renderBudget() {
    if (!bgInit) {
        bgInit = true;
        B.init()
            .then(() => ui.active && ui.tab === 'budget' && render())
            .catch((e) => {
                console.error('[picks] 載入預算失敗', e);
                toast(t('預算資料載入失敗'));
                ui.active && ui.tab === 'budget' && render();
            });
    }
    if (B.status() !== 'ready') return renderGate('budget', B);
    const { all, rest } = BU.render(body);
    const sum = el.querySelector('.pk-sum');
    sum.dataset.tab = 'budget';
    sum.querySelector('.sl').textContent = t('年度預算預估');
    const sv = sum.querySelector('.sv');
    clearSumClick(sv);
    if (!sv.querySelector('.pf-sv')) {
        sv.className = 'sv pf';
        sv.innerHTML = '<button class="pf-sv" data-sum="total"></button>';
        pfShown = { k: '', v: 0 };
    }
    sum.querySelector('.sr').innerHTML = `<button class="pf-chip-t" data-sum="rest" title="${t('今年餘期')}">${t('餘')} <b class="${rest.net < 0 ? 'bg-n' : 'bg-p'}">${esc(BU.signed(rest.net))}</b></button>`;
    el.querySelector('.pk-sub').innerHTML = '';
    const btn = sv.querySelector('.pf-sv');
    const value = all.net;
    btn.className = `pf-sv as-sv${value < 0 ? ' bg-neg' : ''}`;
    fitSum(btn, BU.signed(value));
    if (pfShown.k !== 'budget' || pfShown.v !== value) {
        // 符號依最終值決定，數字跑動畫（同 iKDx formattedAnimatedSummaryValue）；正負號縮小，手機窄的摘要卡才放得下
        const sign = value > 0 ? '+' : value < 0 ? '-' : '';
        PD.animateNum(
            btn,
            Math.abs(value),
            (v) => `$ ${sign ? `<small class="sg">${sign}</small>` : ''}${esc(Math.round(v).toLocaleString('zh-TW'))}`,
            pfShown.k === 'budget' ? Math.abs(pfShown.v) : 0,
        );
        pfShown = { k: 'budget', v: value };
        // 動畫跑完、字型載入後再量一次：摘要卡的寬度會隨內容變，動畫前量的結果可能不準，會讓金額被截成「…」
        const refit = () => ui.active && ui.tab === 'budget' && btn.isConnected && fitSum(btn, BU.signed(value));
        setTimeout(refit, 1250);
        document.fonts?.ready.then(refit);
    }
}
// 摘要卡：價差 = 累計價差 / 報酬率 / 今日價差；股利 = 累積股利 / 今年股利（點金額、點「今」「今年」都會開明細）
const PF_LABEL = {
    diff: { all: ['全部', '價差'], now: ['目前', '價差'], hist: ['已實現損益', ''] },
    div: { all: ['全部', '股利'], future: ['預期', '股利'], hist: ['已領', '股利'] },
};
let pfShown = { k: '', v: 0 };
const pfMoney = (v) => `$ ${v >= 0 ? '+' : '-'}${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
function updProfitSum(rows) {
    const sum = el.querySelector('.pk-sum');
    const mode = subKey();
    const [a, b] = PF_LABEL[ui.tab][mode];
    // 摘要卡很窄：iKDx 的「目前累計價差」縮成「目前價差」（子篩選已經標出目前 / 全部 / 歷史）
    sum.querySelector('.sl').textContent = t(a + b);
    const sv = sum.querySelector('.sv');
    clearSumClick(sv);
    if (!sv.querySelector('.pf-sv')) {
        sv.className = 'sv pf';
        sv.innerHTML = '<button class="pf-sv" data-sum="total"></button>';
        pfShown = { k: '', v: 0 }; // 按鈕是剛重建的（例如從自選切過來），是空的；不清掉記錄的話下面會當成「數值沒變」而不填數字
    }
    const btn = sv.querySelector('.pf-sv');
    // 第一列右側的小標籤：價差 = 報酬率 + 今日價差，股利 = 今年股利（都和資產的「今」同款）
    let value,
        ready = true,
        chips = '';
    if (ui.tab === 'diff') {
        const s = P.diffSummary(rows);
        value = s.value;
        ready = mode === 'hist' || s.ready || !rows.length; // 股價還沒載入前不顯示 $0（iKDx priceDiffPanelReady）
        if (s.returnRate) chips += `<span class="pf-chip-t"><b class="${PT.vcls(s.returnRate)}">${PT.dec(`${(s.returnRate * 100).toFixed(2)}%`, false, true)}</b></span>`;
        if (mode !== 'hist') {
            const today = rows.reduce((n, r) => n + (r.todayChange || 0), 0);
            chips += `<button class="pf-chip-t" data-sum="today">${t('今')} <b class="${PT.vcls(today)}">${esc(fmtMoney(today))}</b></button>`;
        }
    } else {
        value = P.divTotal(rows);
        const year = P.thisYearItems().reduce((n, x) => n + x.change, 0);
        if (year > 0) chips = `<button class="pf-chip-t" data-sum="year">${t('今年')} <b class="pk-up">${esc(fmtMoney(year))}</b></button>`;
    }
    sum.querySelector('.sr').innerHTML = ready ? chips : '';
    btn.className = `pf-sv${ui.tab === 'div' ? ' div' : ''} ${ui.tab === 'div' ? (value > 0 ? 'pk-up' : '') : PT.vcls(value)}`;
    if (!ready) {
        btn.textContent = '—';
        pfShown = { k: '', v: 0 };
        return;
    }
    fitSum(btn, pfMoney(value));
    const k = pfKey();
    if (pfShown.k !== k || pfShown.v !== value) {
        PD.animateNum(btn, value, (v) => esc(pfMoney(v)), pfShown.k === k ? pfShown.v : 0);
        pfShown = { k, v: value };
    }
}
// 金額完整顯示不截斷：依摘要卡寬度縮小字級（22→13px，最小 13px）
// 用藏起來的 <span> 實際排版量寬度（等寬數字、字型都算得進去）；不用 canvas.measureText，也不看 <button> 的 scrollWidth：
// iOS Safari 上兩者都量不準（canvas 量到的偏窄、button 的 scrollWidth 不反映溢出），導致大金額沒有縮小而被截成「…」
function fitSum(btn, text) {
    btn.style.fontSize = '';
    const sv = btn.parentElement;
    const cs = getComputedStyle(btn);
    const max = parseFloat(cs.fontSize) || 22;
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0); // 徽章底色的左右內距也要算進去
    const room = sv.clientWidth - padX - 4;
    const probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    Object.assign(probe.style, {
        position: 'absolute',
        left: '0',
        top: '0',
        visibility: 'hidden',
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
        fontFamily: cs.fontFamily,
        fontWeight: cs.fontWeight,
        fontVariantNumeric: cs.fontVariantNumeric,
        letterSpacing: cs.letterSpacing,
    });
    probe.textContent = text;
    sv.appendChild(probe);
    let px = max;
    for (; px > 13; px--) {
        probe.style.fontSize = `${px}px`;
        if (probe.getBoundingClientRect().width <= room) break;
    }
    probe.remove();
    btn.style.fontSize = `${px}px`;
}
function onSumClick(e) {
    const b = e.target.closest('[data-sum]');
    if (!b) return;
    if (ui.tab === 'asset') return A.status() === 'ready' && onAssetSumClick(b);
    if (ui.tab === 'budget') return B.status() === 'ready' && BU.sumDialog();
    if (ui.tab === 'stock') {
        if (b.dataset.sum !== 'rec') return;
        // 全部 → 個股詳情；長期 → 個股詳情的「未來展望」分頁；左側只看清單
        return recommendDialog(W.buildRows(store.list()), subKey(), (r, mode) => openDetail(r.s, mode === 'long' ? 'outlook' : undefined));
    }
    const mode = subKey();
    const rows = pfRowsNow();
    if (ui.tab === 'diff') {
        if (b.dataset.sum === 'today')
            return PD.todayDialog({ title: `📅 ${t('今日價差明細')}`, total: rows.reduce((n, r) => n + (r.todayChange || 0), 0), items: P.todayItems(mode) });
        if (!rows.length) return toast(t('無資料可顯示'));
        return PD.sumDialog(rows);
    }
    const year = P.thisYearItems();
    const yearTotal = year.reduce((n, x) => n + x.change, 0);
    if (b.dataset.sum === 'year') return PD.todayDialog({ title: `💰 ${t('今年股利明細')}`, totalLabel: '今年累計股利', barLabel: '各股今年股利', total: yearTotal, items: year });
    PD.dividendDialog({ mode, total: P.divTotal(rows), thisYear: yearTotal, byStock: P.divByStock(rows), recent: P.divRecent(rows, mode) });
}
async function onProfitClick(e) {
    if (PC.onHelp(e.target.closest('[data-pfhelp]'))) return;
    const th = e.target.closest('th[data-pfsort]');
    if (th) {
        ui.pfSort[pfKey()] = PT.nextSort(ui.tab, pfSortNow(), th.dataset.pfsort);
        LS.set('picksPfSort', ui.pfSort);
        return renderProfit();
    }
    const a = e.target.closest('[data-pf]');
    const tr = e.target.closest('tr[data-pfid]');
    if (!a || !tr) return;
    const row = pfRows.get(tr.dataset.pfid);
    const s = store.get(tr.dataset.sid);
    const act = a.dataset.pf;
    if (act === 'restore' || act === 'delete') {
        if (!row) return;
        const restore = act === 'restore';
        const nm = esc(tn(row.name)),
            dt = esc(row.sellDate);
        const msg = restore ? `${t('確定要還原 {name} 在 {date} 的賣出記錄嗎？', { name: nm, date: dt })}<br>${t('將刪除此筆歷史並還原為持有狀態。')}` : t('確定要刪除 {name} 在 {date} 的賣出記錄嗎？', { name: nm, date: dt });
        if (!(await confirmDialog(msg, { ok: restore ? '還原' : '刪除', danger: !restore }))) return;
        try {
            await P.removeHistory(row, restore);
            toast(t(restore ? '已還原' : '已刪除'));
        } catch (err) {
            console.error('[picks] 修改賣出記錄失敗', err);
            toast(t('儲存失敗，請稍後再試'));
        }
        return;
    }
    if (!s) return toast(t('這支股票已不在自選清單'));
    switch (act) {
        case 'detail':
            return openDetail(s);
        case 'signal':
            return D.signalDialog(s);
        case 'holding':
            return openPick('holding', s.id);
        case 'trade':
            return openPick('trade', s.id);
        case 'policy':
            return openPick('policy', s.id);
    }
}

/* ================= 版面 ================= */
function layoutGrid() {
    // 資產 / 預算列表的 .as-grid 也掛 .pk-grid class，但它不是卡片牆（寬度由 assets.css 的 width:auto 決定），不能在這裡被設 inline width / 欄數
    const g = body.querySelector('.pk-grid:not(.as-grid)');
    if (!g || !desktop.matches) return;
    const gap = 10,
        padX = 12, // 格子左右內距 6 + 6
        padY = 14, // 格子上下內距 6 + 8
        sb = 22; // 直向捲軸寬（--pk-sb）
    const bcs = getComputedStyle(body);
    const innerW = body.clientWidth - parseFloat(bcs.paddingLeft) - parseFloat(bcs.paddingRight);
    const availW = innerW - padX; // .pk-body 左右內距（自選 12 + 12；價差 / 股利右邊是 0，見 profit.css）
    const availH = body.clientHeight - 16; // 16：.pk-body 上下內距
    const big = g.classList.contains('big');
    // 價差的卡片牆沒有自己的捲軸（整個內容區捲動，捲軸在 .pk-body 上，clientWidth 已經扣掉了），所以不能再預留一份，不然右邊會多出一條空白、卡片比自選窄
    const sbw = g.closest('.pf-tbl') ? 0 : sb;
    // 卡片高度：一般卡片 = 工具列 28 + 上下框 2 + 內容 88（與手機版 .pk-main 同高）；大卡片固定高度
    const cardH = big ? BIG_H : 118;
    // 卡片寬度：先用最小寬度（一般 390；大卡片 430，剛好放下資訊列，視窗太窄時縮到放得下）算出放得下幾欄，
    // 再把剩下的空間平均分給每張卡片，右邊就不會留一大塊空白；放大最多 MAX_STRETCH 倍，免得欄數少時卡片變得過寬
    const minW = big ? Math.min(BIG_W, availW - sbw) : 390;
    // 欄數：預留捲軸寬度，捲軸出現與否才不會讓欄數來回跳
    const fit = Math.max(1, Math.floor((availW - sbw + gap) / (minW + gap)));
    const cardW = Math.min(Math.floor((availW - sbw - gap * (fit - 1)) / fit), Math.floor(minW * MAX_STRETCH));
    const n = g.children.length;
    const cols = Math.min(n, fit);
    const rows = Math.ceil(n / cols);
    // 價差分頁的卡片牆和下方圖表一起放在 .pf-wrap 裡，由整個內容區捲動，卡片牆自己不捲
    const needScroll = !g.closest('.pf-tbl') && rows * cardH + (rows - 1) * gap + padY > availH;
    g.style.setProperty('--pk-cols', cols);
    g.style.setProperty('--pk-card-w', `${cardW}px`);
    g.style.setProperty('--pk-card-h', `${cardH}px`);
    // 有自己的捲軸時，格子填滿整個內容區寬度（欄寬無條件捨去的零頭留在卡片和捲軸之間），捲軸才會和價差頁（捲軸在 .pk-body 邊緣）在同一條線上
    g.style.width = needScroll ? `${innerW}px` : `${cols * cardW + (cols - 1) * gap + padX}px`;
}
const BIG_H = 390;
const BIG_W = 430;
const MAX_STRETCH = 1.4;
function render() {
    if (!el || !ui.active) return;
    applyTheme();
    updChips();
    body.classList.toggle('can-sort', sortableNow()); // 可拖曳時卡片顯示抓取游標與握把（picks.css 的 .cb-grip）
    if (ui.tab === 'asset' || ui.tab === 'budget') {
        const bg = ui.tab === 'budget';
        // 資產 ↔ 預算：內容區整個換掉（圖表、鍵盤先收）
        if (body.classList.contains('as') && body.classList.contains('bg') !== bg) {
            AU.destroy();
            body.innerHTML = '';
        }
        body.classList.add('list', 'pf', 'as');
        body.classList.toggle('bg', bg);
        if (bg) renderBudget();
        else {
            ensureAssets();
            renderAssets();
        }
        ui.openId = null;
        updStatus();
        return;
    }
    if (body.classList.contains('as')) {
        body.classList.remove('as', 'bg');
        AU.destroy();
        body.innerHTML = '';
    }
    const arr = store.list();
    const rates = arr.map((s) => s.trade?.holdingStats?.returnRate).filter(num);
    rateRange = { min: Math.min(0, ...rates), max: Math.max(0, ...rates) };
    body.classList.toggle('list', ui.view === 'list' || ui.tab !== 'stock');
    const mode = subKey();
    let rows = [];
    if (ui.tab === 'stock') {
        rows = W.buildRows(arr);
        wMedals = W.medalMap(rows, mode);
        updSum(rows, arr);
        // 長期要用 outlook.json：載到新的就重畫一次
        W.loadOutlooks(arr).then((got) => got && ui.active && scheduleRender());
    }
    body.classList.toggle('pf', ui.tab !== 'stock');
    if (ui.tab !== 'stock') {
        renderProfit();
        ensureProfit();
    } else if (!arr.length) {
        body.innerHTML = `<div class="pk-empty gpanel"><p>📭 ${t('自選清單是空的')}</p><p>${desktop.matches ? t('用左上角的搜尋框加入股票') : t('點右下角的「股票」加入')}</p></div>`;
    } else if (ui.view === 'list') {
        const so = wSort(mode);
        body.innerHTML = watchTable(W.sortRows(rows, so.key, so.dir, so.key === 'name'), mode, so, wMedals);
    } else {
        // 卡片：全部 = 自選清單的自訂順序（可拖曳排序）；長期 / 左側 = 依該檢視的預設分數排序，前三名卡片上有獎牌
        const ordered = W.sortRows(rows, W.DEFAULT_SORT[mode], -1).map((r) => r.s);
        const big = viewNow() === 'big';
        body.innerHTML = `<div class="pk-grid${big ? ' big' : ''}">${ordered.map(big ? bigCardHtml : cardHtml).join('')}</div>`;
        layoutGrid();
        drawAllCharts();
    }
    ui.openId = null;
    updStatus();
    const fc = `${ui.tab}|${viewNow()}|${subKey()}`;
    if (fc !== flashCtx) (flashCtx = fc), flashReset(); // 換了畫面的第一次只記錄，不閃
    flashScan(body);
}
let flashCtx = '';
// 單支股票更新：只換那張卡片（或那一列）
let dirtyDuringDrag = false;
function onStoreChange(id) {
    if (!ui.active) return;
    updStatus();
    // 拖曳中不能換掉 / 重畫卡片（被拖的那張一換掉就拖不下去了），放開後再補畫
    if (isReordering()) return void (dirtyDuringDrag = true);
    if (!id) return render();
    if (ui.tab === 'budget') return; // 預算和股價無關，不用跟著重畫
    const s = store.get(id);
    const sel = `[data-id="${CSS.escape(id)}"]`;
    if (ui.tab !== 'stock') {
        // 價差 / 股利 / 資產：更新完才重畫；交易、股價變了要重算下方圖表
        // 價差 / 股利：更新完才重畫列表；交易、股價變了要重算下方圖表
        if (!s?._busy) {
            P.scheduleCharts();
            scheduleRender();
        }
        return;
    }
    if (ui.view === 'list') {
        // 更新中：那一列先加上 busy（淡淡閃爍）；更新完才重畫，重畫時有變動的格子會發光
        body.querySelector(`tr${sel}`)?.classList.toggle('busy', !!s?._busy);
        if (!s?._busy) scheduleRender();
        return;
    }
    // 長期 / 左側是依分數排序，價格一變順序可能就變了，整份重排比單張換卡片正確
    if (ui.tab === 'stock' && subKey() !== 'all' && !s?._busy) return scheduleRender();
    const old = body.querySelector(`.pk-card${sel}`);
    if (!s || !old) return scheduleRender();
    // 開始更新時只加上 busy 樣式，不換掉整張卡片（避免使用者正在點的按鈕被換掉）
    if (s._busy) return old.classList.add('busy');
    if (ui.openId === id) return; // 動作按鈕露出中，先不重畫
    const tmp = document.createElement('div');
    tmp.innerHTML = (viewNow() === 'big' ? bigCardHtml : cardHtml)(s);
    const card = tmp.firstElementChild;
    old.replaceWith(card);
    drawCharts(card);
    flashScan(card);
    // 只換了一張卡片，上方摘要卡（今日漲跌焦點等）也要跟著新股價更新
    if (ui.tab === 'stock') {
        const list = store.list();
        updSum(W.buildRows(list), list);
    }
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
    if (e.target.closest('[data-gate="retry"]')) return retryGate();
    if (ui.tab === 'asset') {
        // 右滑露出的動作按鈕以外的地方：先收回
        if (ui.openId && !e.target.closest('.pk-acts')) return closeActs();
        return AU.onClick(e, { closeActs, openStock: (id) => store.get(id) && openDetail(store.get(id)) });
    }
    if (ui.tab === 'budget') {
        if (ui.openId && !e.target.closest('.pk-acts')) return closeActs();
        return BU.onClick(e, { closeActs });
    }
    if (ui.tab !== 'stock') {
        if (!diffCards()) return onProfitClick(e);
        // 價差的卡片檢視：圖表區的說明鈕自己處理，其餘照自選卡片的點擊
        if (PC.onHelp(e.target.closest('[data-pfhelp]'))) return;
    }
    const th = e.target.closest('th[data-sort]');
    if (th) {
        const k = th.dataset.sort;
        // 每個欄位：第一次點 = 降冪（名稱為升冪）、第二次 = 反向、第三次 = 取消排序（回到自選清單的原順序）
        // 以「目前實際生效的排序」為起點（長期 / 左側沒點過表頭時，生效的是預設排序欄位），取消要記成 none，不然會又退回預設排序而看不出取消
        const first = colInfo(k).text ? 1 : -1;
        const cur = wSort(subKey());
        if (cur.key !== k) ui.sort = { key: k, dir: first };
        else if (cur.dir === first) ui.sort = { key: k, dir: -first };
        else ui.sort = { key: null, dir: -1, none: true };
        LS.set('picksSort', ui.sort);
        return render();
    }
    const sg = e.target.closest('.wl-sig');
    if (sg) {
        const sd = store.get(sg.closest('tr[data-id]')?.dataset.id);
        return sd && D.signalDialog(sd);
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
        case 'wmetric':
            // 長期 → 個股詳情的「未來展望」；左側 → 週 KD 大圖
            return subKey() === 'long' ? openDetail(s, 'outlook') : D.chartDialog(s, 'kd');
        case 'chart': {
            // 點右下角的「K: D:」文字才開大圖對話框；點圖的其它地方是提示框（同 iKDx）
            const svg = e.target.closest('svg.pk-svg');
            if (!svg || svg.classList.contains('empty')) return;
            if (labelHit(e, svg)) return D.chartDialog(s, svg.classList.contains('kd') ? 'kd' : svg.classList.contains('rsi') ? 'rsi' : 'k');
            return showChartTip(e, svg, s);
        }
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
    if (desktop.matches || (viewNow() !== 'card' && ui.tab !== 'asset' && ui.tab !== 'budget') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const card = e.target.closest('.pk-card');
    if (!card) return;
    if (card.classList.contains('auto')) return; // 持股自動資產沒有動作按鈕
    // 動作按鈕區（交易記錄 / 策略 / 刪除 / 更多）只有在露出的狀態下才能從它上面左滑收回；沒露出時它在卡片後面，本來就按不到
    if (e.target.closest('.pk-acts') && ui.openId !== card.dataset.id) return;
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
        // 資產卡片沒有圖表可換：只有右滑露出動作按鈕
        if (g.card.classList.contains('as-card') && !open && dx < 0) return cleanup();
        g.mode = open ? 'acts' : dx > 0 && ci === 0 ? 'acts' : 'chart';
        g.tm = e.timeStamp; // 手勢開始的時間（用事件的硬體時間戳，主執行緒卡頓不會讓速度算慢），放開時用來算甩動速度
        g.aw = g.card.querySelector('.pk-acts')?.offsetWidth || ACT_W; // 動作區寬度依卡片的按鈕數而定（預算列只有一顆刪除，比較窄）
        g.base = open ? g.aw : 0;
        g.main = g.card.querySelector('.pk-main');
        g.track = g.card.querySelector('.pk-track');
        g.w = g.track?.parentElement.clientWidth || 0; // 資產卡片沒有圖表軌道
        (g.mode === 'acts' ? g.main : g.track).classList.add('drag');
        if (g.mode === 'acts') g.card.classList.add('acts-on');
        // 先把相鄰的圖畫好
        if (g.mode === 'chart') drawCharts(g.card);
    }
    e.preventDefault();
    g.dx = dx;
    if (g.mode === 'acts') {
        let x = g.base + dx;
        if (x > g.aw) x = g.aw + (x - g.aw) * 0.25;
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
        const open = flick ? dx > 0 : g.base + dx > g.aw / 2;
        g.main.style.transform = open ? `translateX(${g.aw}px)` : '';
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
    showRail();
    clearInterval(ui.timer);
    AU.closeKeypad();
    closeAllDialogs();
    closeAllViews();
    closeDetail();
    PC.hideTip();
    if (el) el.hidden = true;
}

// 個股（picks）與資產負債（balance）共用這個圖層：資產負債時分頁固定為 'asset'，回到個股時還原上次的分頁
function onLayer(layer) {
    if (layer === 'picks' || layer === 'balance') {
        const changed = ui.layer !== layer;
        ui.layer = layer;
        const tabs = layer === 'balance' ? ['asset', 'budget'] : ['stock', 'diff', 'div'];
        ui.tab = layer === 'balance' ? ui.balTab : LS.get('picksTab', 'stock');
        if (!tabs.includes(ui.tab)) ui.tab = tabs[0];
        if (changed) showRail(); // 切換個股 / 資產負債時導覽列一定要先顯示
        if (changed && ui.active) {
            closeAllDialogs();
            closeAllViews();
            closeDetail();
            PC.hideTip();
        }
        activate();
    } else if (ui.active) deactivate();
}
// 開發者工具（iKDx 的 #/xd）：網址是 #/xd 時開對話框。對話框的配色變數掛在 #picks 上，所以還沒建過 #picks 要先建
function syncXd() {
    if (location.hash !== XD_HASH) return;
    if (!el) build();
    applyTheme();
    openXd();
}
window.addEventListener('hashchange', syncXd);
syncXd();
window.addEventListener('stockv:layer', (e) => onLayer(e.detail?.layer));
// 「紅漲綠跌」在設定裡切換（同一頁用 stockv:prefs，其它分頁用 storage 事件）
window.addEventListener('stockv:prefs', () => ui.active && render());
window.addEventListener('storage', (e) => e.key === 'redUp' && ui.active && render());
if (document.documentElement.dataset.layer) onLayer(document.documentElement.dataset.layer);
// 切換身份（site/profiles.js）前先關掉所有對話框 / 分頁：嵌在詳情頁的策略編輯等會在關閉時把還沒存的修改送出，
// 之後各 store 才把延遲存檔寫完、idb-lib 等全部寫入完成，最後重新載入
window.Profiles?.beforeSwitch(() => {
    AU.closeKeypad();
    closeAllDialogs();
    closeAllViews();
    closeDetail();
}, -1);
window.StockVPicks = { refresh: () => store.refresh(), store, assets: A };
