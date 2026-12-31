/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 訊號回顧：自選 / 價差分頁子篩選列最前面的訊號按鈕點開的對話框，一次看「上週」與「本週」哪些股票有買賣訊號（買 / 賣 / 準買 / 準賣…）。
//  - 本週 = 目前的即時訊號（stock.signalBadge，卡片上看到的那個）
//  - 上週 = 上週最後一個交易日收盤當下的訊號：交給 calc-weekly-policy-worker 的 calcSignalAsOf，
//    把日線與週線指標切到上週日為止再算一次（美股的週五收盤記在台灣週六，仍落在同一週，所以週一～週日整週算）
//  - 「取消」不算訊號（同 iKDx 今日訊號對話框）
import * as store from './store.js';
import { open } from './profit-dialogs.js';
import { useCss } from './views/shell.js';
import { LOGOS } from './libs/stock-logos.js';
import { esc, t, tn, logoSvg, nameClass, signalClass, signalText, signalAnim } from './util.js';

useCss('../profit.css?v=20261230b');

const pad2 = (n) => String(n).padStart(2, '0');
const ymd8 = (d) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
const md = (d) => `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;

/** 本週一、上週一、上週日（本機日期；週一～週日為一週） */
export function weekRanges(now = new Date()) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const thisStart = new Date(day);
    thisStart.setDate(day.getDate() - ((day.getDay() + 6) % 7));
    const lastStart = new Date(thisStart);
    lastStart.setDate(thisStart.getDate() - 7);
    const lastEnd = new Date(thisStart);
    lastEnd.setDate(thisStart.getDate() - 1);
    return { thisStart, lastStart, lastEnd };
}

export const isSignal = (b) => !!b && !b.includes('取消');
// 確定訊號（買 / 賣 / 小買 / 大賣…）= 1，準訊號 = 2，沒有 = 9（排序用）
const rank = (b) => (!isSignal(b) ? 9 : b.startsWith('準') ? 2 : 1);
const kind = (b) => (b.startsWith('準') ? 'pre' : b.includes('買') ? 'buy' : 'sell');

// 上週的訊號算完就不會變（除非策略改了或資料補齊），同一次開啟網頁內不重算；key 帶策略內容，改策略自然換新的
const memo = new Map();
function lastWeekSignal(s, { weekStart, weekEnd }) {
    const settings = s.policy.settings;
    const key = `${s.id}|${weekEnd}|${JSON.stringify(settings)}`;
    let p = memo.get(key);
    if (!p) {
        p = store.runTask(
            'policy',
            'calcSignalAsOf',
            { stockId: s.id, policySettings: JSON.parse(JSON.stringify(settings)), weekStart, weekEnd },
            120000,
        );
        memo.set(key, p);
        // 失敗、或那一週沒有資料（之後更新股價可能補齊）都不留著，下次開啟再算；錯誤仍由呼叫端的 await 處理
        p.then((r) => !r.hasData && memo.delete(key)).catch(() => memo.delete(key));
    }
    return p;
}

function badgeHtml(b, which) {
    if (!isSignal(b)) return '<span class="sg-none">—</span>';
    const a = signalAnim(b);
    return `<span class="sg-bd ${signalClass(b)}" data-sgb="${which}" role="button" tabindex="0">${a.icon ? `<i class="sig-ico">${a.icon}</i>` : ''}${esc(signalText(b))}</span>`;
}

function countsHtml(badges) {
    const n = { buy: 0, sell: 0, pre: 0 };
    badges.filter(isSignal).forEach((b) => n[kind(b)]++);
    return `<span class="sg-n buy">${t('買')} <b>${n.buy}</b></span><span class="sg-n sell">${t('賣')} <b>${n.sell}</b></span><span class="sg-n pre">${t('準')} <b>${n.pre}</b></span>`;
}

const anyBusy = () => store.list().some((s) => s._busy);

/* ---------- 近期交易：有買訊就看近期有沒有買過，有賣訊就看近期有沒有賣過（提醒自己不用重複操作） ---------- */
const RECENT_DAYS = 30; // 最近一筆同方向交易在幾天內才列出
const NEAR_DAYS = 14; // 幾天內用醒目色標示
const dayNum = (s) => {
    const d = String(s ?? '').replace(/-/g, '');
    return /^\d{8}$/.test(d) ? Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)) / 864e5 : null;
};
const today = () => {
    const n = new Date();
    return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5;
};
const fmtPrice = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

/**
 * 這檔所有的買進 / 賣出記錄（只留日期、價格、股數都正常的）。
 * 買進 = 目前持有的批次（trade.holding）＋已賣出批次的來源（priceDiffHistory[].sources）；賣出 = priceDiffHistory
 */
function tradeLots(s) {
    const buys = [];
    const sells = [];
    const add = (list, date, price, shares, from) => {
        const day = dayNum(date);
        if (day === null) return console.warn('[picks] 訊號回顧：交易記錄日期格式不正確，已略過', s.id, from, date);
        const p = Number(price);
        const n = Number(shares);
        if (p > 0 && n > 0) list.push({ day, price: p, shares: n });
    };
    (s.trade?.holding || []).forEach((r) => add(r.type === 'sell' ? sells : buys, r.date, r.price, r.shares, 'holding'));
    (s.trade?.priceDiffHistory || []).forEach((r) => {
        if (r.type !== 'sell') return;
        add(sells, r.date, r.price, r.shares, 'sell');
        (Array.isArray(r.sources) ? r.sources : []).forEach((raw) => {
            const src = raw?._custom?.value ?? raw;
            add(buys, src?.buyDate, src?.buyPrice, src?.soldShares, 'source');
        });
    });
    return { buys, sells };
}
const hasTrades = (s) => {
    const { buys, sells } = tradeLots(s);
    return buys.length + sells.length > 0;
};

/** 最近一天的同方向交易（同一天多筆合併：股數加總、價格以股數加權平均）；超過 RECENT_DAYS 天回傳 null */
function recentTrade(lots) {
    if (!lots.length) return null;
    const day = Math.max(...lots.map((l) => l.day));
    const days = today() - day;
    if (days > RECENT_DAYS) return null;
    const same = lots.filter((l) => l.day === day);
    const shares = same.reduce((a, l) => a + l.shares, 0);
    return { day, days, shares, price: same.reduce((a, l) => a + l.price * l.shares, 0) / shares };
}

/** 近期交易欄：只看跟訊號同方向的交易（買訊看買進、賣訊看賣出） */
function tradeCell(it) {
    const dirs = new Set();
    [it.now, it.state === 'ok' ? it.last : null].filter(isSignal).forEach((b) => dirs.add(b.includes('買') ? 'buy' : 'sell'));
    const lots = tradeLots(it.s);
    const last = Number(it.s.lastPrice);
    const parts = ['buy', 'sell'].filter((d) => dirs.has(d)).flatMap((d) => {
        const r = recentTrade(d === 'buy' ? lots.buys : lots.sells);
        if (!r) return [];
        const dt = new Date(r.day * 864e5);
        const date = `${pad2(dt.getUTCMonth() + 1)}/${pad2(dt.getUTCDate())}`;
        const pct = last > 0 ? `${last >= r.price ? '+' : '-'}${(Math.abs(last / r.price - 1) * 100).toFixed(1)}%` : '';
        const act = t(d === 'buy' ? '買' : '賣');
        const tip = t('{d} {act} {n} 股 @{p}・{days} 天前・現價 {pct}', { d: date, act: t(d === 'buy' ? '買進' : '賣出'), n: +r.shares.toFixed(4), p: fmtPrice(r.price), days: r.days, pct: pct || '—' });
        return [{ head: `✓${act} ${date}`, sub: `@${fmtPrice(r.price)}${pct ? ` ${pct}` : ''}`, tip, near: r.days <= NEAR_DAYS }];
    });
    if (!parts.length) return '<div class="sg-tr none"><span class="sg-none">—</span></div>';
    return `<div class="sg-tr${parts.some((p) => p.near) ? ' near' : ''}" title="${esc(parts.map((p) => p.tip).join('\n'))}">${parts.map((p) => `<b>${esc(p.head)}</b>`).join('')}${parts.length === 1 ? `<small>${esc(parts[0].sub)}</small>` : ''}</div>`;
}

/**
 * @param {object} o
 * @param {string} o.title 對話框標題
 * @param {object[]} o.stocks 要看的股票（store 裡的 stock 物件）
 * @param {(s:object) => void} o.onPick 點股票列（開個股詳情）
 * @param {(s:object, badge:string, reasons:string[], isLastWeek:boolean) => void} o.onBadge 點訊號徽章（看觸發條件）
 *
 * 每一檔的上週訊號有四種狀態（it.state）：
 *   calc 計算中 → ok 完成（it.last 是徽章或 null）
 *            ↘ wait 這檔的股價資料還沒算好（剛載入 / 新增 / 重建、正在更新）：不是錯誤，等它更新完自動補算
 *            ↘ err 真的失敗：it.lastErr 寫明原因，顯示在對話框上方
 */
export function signalReviewDialog({ title, stocks, onPick, onBadge }) {
    const wk = weekRanges();
    const range = { weekStart: ymd8(wk.lastStart), weekEnd: ymd8(wk.lastEnd) };
    // 沒有策略設定的股票（例如匯率）不會有訊號，也無從回推
    const items = stocks
        .filter((s) => s?.policy?.settings)
        .map((s) => ({ s, now: s.signalBadge || null, nowReasons: s.signalBadgeReason || [], state: 'calc', last: undefined, lastReasons: [], lastErr: null }));
    const byId = new Map(items.map((it) => [it.s.id, it]));
    // 有任何一檔有交易記錄才多一欄「近期交易」（自選清單沒買過任何東西時不必佔位置）
    const showTr = items.some((it) => hasTrades(it.s));
    let api = null;

    const draw = () => {
        if (!api?.el.isConnected) return;
        const shown = items
            .filter((it) => isSignal(it.now) || isSignal(it.last) || it.state === 'err')
            .sort((a, b) => Math.min(rank(a.now), rank(a.last)) - Math.min(rank(b.now), rank(b.last)) || rank(a.now) - rank(b.now) || (a.s.order || 0) - (b.s.order || 0));
        const count = (st) => items.filter((it) => it.state === st).length;
        const calc = count('calc'),
            wait = count('wait');
        const failed = items.filter((it) => it.state === 'err');
        const row = (it) => {
            const lastCell =
                it.state === 'ok'
                    ? badgeHtml(it.last, 'last')
                    : it.state === 'err'
                      ? `<span class="sg-err" title="${esc(it.lastErr)}">⚠️</span>`
                      : '<span class="sg-wait">…</span>';
            return `<div class="sg-row" data-id="${esc(it.s.id)}" role="button" tabindex="0">
              <div class="sg-nm" title="${esc(it.s.id)}"><span class="sg-chip ${nameClass(it.s.type)}"><span class="sg-logo">${Object.hasOwn(LOGOS, it.s.id) ? logoSvg(it.s.id, it.s.type) : ''}</span><span class="sg-name">${esc(tn(it.s.name || it.s.id))}</span></span></div>
              <div class="sg-c">${lastCell}</div><div class="sg-c">${badgeHtml(it.now, 'now')}</div>${showTr ? tradeCell(it) : ''}</div>`;
        };
        // 失敗原因相同的併成一行：「原因（名稱、名稱）」
        const byReason = new Map();
        failed.forEach((it) => byReason.set(it.lastErr, [...(byReason.get(it.lastErr) || []), tn(it.s.name || it.s.id)]));
        const lines = [];
        if (calc || wait) {
            const w = wait ? `（${t('{w} 檔股價資料更新中，完成後自動補上', { w: wait })}）` : '';
            lines.push(`⏳ ${esc(t('計算上週訊號 {n}/{m}', { n: items.length - calc - wait, m: items.length }))}${esc(w)}`);
        }
        if (failed.length) {
            lines.push(`⚠️ ${esc(t('{n} 檔上週訊號失敗', { n: failed.length }))}`);
            byReason.forEach((names, reason) => lines.push(`<span class="sg-why">• ${esc(reason)}<small>（${esc(names.join('、'))}）</small></span>`));
        }
        const body = api.body.querySelector('.sg-body');
        body.querySelector('.sg-sum-last').innerHTML = countsHtml(items.map((it) => (it.state === 'ok' ? it.last : null)));
        body.querySelector('.sg-sum-now').innerHTML = countsHtml(items.map((it) => it.now));
        body.querySelector('.sg-prog').innerHTML = lines.join('<br>');
        // 欄數在開啟時定案、之後不變；名單由上而下、再由左而右平均分進各欄，每欄自己帶一個表頭（股票 / 上週 / 本週）
        const hd = `<div class="sg-hd"><span>${esc(t('股票'))}</span><span>${esc(t('上週'))}</span><span>${esc(t('本週'))}</span>${showTr ? `<span class="sg-h-tr">${esc(t('近期交易'))}</span>` : ''}</div>`;
        const per = Math.max(1, Math.ceil(shown.length / cols));
        const colsHtml = Array.from({ length: cols }, (_, c) => `<div class="sg-col">${hd}${shown.slice(c * per, (c + 1) * per).map(row).join('')}</div>`).join('');
        const list = body.querySelector('.sg-list');
        list.style.setProperty('--sg-cols', cols);
        list.classList.toggle('has-tr', showTr);
        list.innerHTML = shown.length || calc || wait ? colsHtml : `<div class="pf-nodata">${esc(t('上週與本週都沒有買賣訊號'))}</div>`;
    };

    // 電腦版（≥1000px）：欄數只由「總檔數」與「視窗大小」決定，開啟時算一次就不再變（上週訊號陸續回來、進度文字增減都不會讓欄數跳動）；
    // 視窗縮放才會重算。手機與窄視窗固定單欄。列高與固定區塊高度用常數估算（對照 profit.css 的 .sg-row 實際高度），不去量當下的版面
    const wide = matchMedia('(min-width:1000px)');
    const COL_W = showTr ? 456 : 370, // 一欄（卡片 + 欄間距）的寬度；多一欄「近期交易」要加寬
        ROW_H = 42, // 一列卡片高 36 + 間距 6
        CHROME_H = 200; // 標題列 + 統計 + 進度說明 + 欄表頭 + 備註 + 內距
    let cols = 1;
    function calcCols() {
        if (!wide.matches) return 1;
        const maxRows = Math.max(3, Math.floor((innerHeight * 0.92 - CHROME_H) / ROW_H));
        const maxCols = Math.max(1, Math.floor((innerWidth * 0.94 - 40) / COL_W));
        return Math.min(maxCols, Math.max(1, Math.ceil(items.length / maxRows)));
    }
    function layout() {
        const next = calcCols();
        if (api) {
            if (next > 1) api.el.style.setProperty('--pf-wd', `${Math.max(560, next * COL_W + 40)}px`);
            else api.el.style.removeProperty('--pf-wd');
        }
        if (next !== cols) {
            cols = next;
            draw();
        }
    }
    cols = calcCols();
    addEventListener('resize', layout);

    const fail = (it, reason) => {
        it.state = 'err';
        it.last = null;
        it.lastErr = reason;
    };
    // 算一檔的上週訊號（也用在「等它更新完之後補算」）
    const compute = (it) => {
        const cur = store.get(it.s.id);
        if (!cur?.policy?.settings) {
            fail(it, t('已不在自選清單或沒有策略設定'));
            draw();
            return;
        }
        it.s = cur;
        it.state = 'calc';
        lastWeekSignal(cur, range)
            .then((r) => {
                if (r.pending) {
                    // 股價資料還沒算好：還有股票在更新就繼續等（更新完會再叫一次），沒有任何更新在跑就是真的沒資料
                    if (cur._busy || anyBusy()) it.state = 'wait';
                    else fail(it, t('沒有股價資料，這檔目前也沒有在更新（請按更新鈕）'));
                    return;
                }
                it.state = 'ok';
                it.last = r.signalBadge;
                it.lastReasons = r.signalBadgeReason;
            })
            .catch((e) => {
                console.warn('[picks] 上週訊號計算失敗', it.s.id, e);
                fail(it, e.message || String(e));
            })
            .finally(draw);
    };

    // 等待中的股票：自己更新完、或所有更新都結束了，就補算一次；更新失敗就直接把原因列出來
    const onStore = (id) => {
        let touched = false;
        items.forEach((it) => {
            if (it.state !== 'wait') return;
            const cur = store.get(it.s.id);
            if (!cur) return fail(it, t('已不在自選清單或沒有策略設定')), (touched = true);
            if (cur._busy) return;
            if (cur._err) return fail(it, t('股價更新失敗：{e}', { e: cur._err })), (touched = true);
            if (id === it.s.id || !anyBusy()) compute(it); // 這檔剛更新完，或所有更新都結束了
        });
        if (touched) draw();
    };

    api = open(
        title,
        480,
        (bodyEl, a) => {
            api = a; // open() 回傳之前 render 就會執行，這裡先接住
            bodyEl.innerHTML = `<div class="sg-body">
              <div class="sg-sum">
                <div class="sg-sl"><b>${esc(t('上週'))}</b><small>${md(wk.lastStart)}–${md(wk.lastEnd)}</small><span class="sg-sum-last"></span></div>
                <div class="sg-sl"><b>${esc(t('本週'))}</b><small>${esc(t('{d} 起（目前）', { d: md(wk.thisStart) }))}</small><span class="sg-sum-now"></span></div>
              </div>
              <div class="sg-prog" aria-live="polite"></div>
              <div class="sg-list"></div>
              <p class="sg-note">${esc(t('上週 = 上週最後一個交易日收盤當下的訊號（美股以台灣週六為最後一天）；本週 = 目前的訊號。不含「取消」。點股票看個股詳情，點徽章看觸發條件。'))}</p>
              ${showTr ? `<p class="sg-note">${esc(t('近期交易 = 與訊號同方向（買訊看買進、賣訊看賣出）、最近 {n} 天內的最近一筆交易記錄，下方為成交價與現價的差距；{m} 天內以橘色標示。滑過可看股數與天數。', { n: RECENT_DAYS, m: NEAR_DAYS }))}</p>` : ''}
            </div>`;
            const pick = (e) => {
                const rowEl = e.target.closest('.sg-row');
                if (!rowEl) return;
                const it = byId.get(rowEl.dataset.id);
                if (!it) return;
                const bd = e.target.closest('[data-sgb]');
                if (bd) {
                    const last = bd.dataset.sgb === 'last';
                    return onBadge(it.s, last ? it.last : it.now, last ? it.lastReasons : it.nowReasons, last);
                }
                api.close();
                onPick(it.s);
            };
            bodyEl.addEventListener('click', pick);
            bodyEl.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && e.target.closest('.sg-row,[data-sgb]') && (e.preventDefault(), pick(e)));
            layout();
            draw();
            return store.on(onStore); // 關掉對話框時取消訂閱
        },
        '',
        560, // 電腦版的實際寬度由 layout() 依欄數設定 --pf-wd
    );
    api.el.classList.add('sg-dlg'); // 這個對話框的標題與表頭用中性配色（見 profit.css 的 .sg-dlg），不套用其他摘要對話框的金色標題
    layout(); // open() 在 render 之後才寫入 --pf-wd，要在它之後再設一次寬度

    // 本週立刻看得到；上週逐支從 worker 回推，回來一支就補一支
    items.forEach(compute);
    return api;
}
