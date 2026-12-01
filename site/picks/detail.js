// 個股詳情頁（移植 iKDx StockDetail）：上方是股價與週 K 線技術圖（K 線 + 布林 + MA60 + 成交量 + KD + RSI，
// 可點選 / 拖曳平移 / 雙指或滾輪縮放），下方分頁：持倉明細、策略回測、未來展望、EPS、本益比、ROE、殖利率、季節性。
// 手機是全螢幕頁面，電腦是放大的視窗（同樣的版面，只是圖更高、分頁內容用多欄）
import * as store from './store.js';
import * as D from './dialogs.js';
import * as A from './analysis.js';
import { seriesSvg } from './charts.js';
import { fetchOutlook } from './data.js';
import {
    t,
    esc,
    num,
    fmtNum,
    fmtPct,
    fmtMoney,
    fmtPriceDate,
    priceHtml,
    dirClass,
    signalClass,
    logoHtml,
    themeStyle,
    cssVar,
    fmtVol,
    metricVal,
    isETF,
    isDark,
} from './util.js';

const desktop = matchMedia('(min-width:900px)');
const WD = ['日', '一', '二', '三', '四', '五', '六'];
const ymdOf = (s) => String(s).replace(/\D/g, '').slice(0, 8);
const dashDate = (s) => {
    const d = ymdOf(s);
    return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
};
const wdOf = (s) => {
    const d = ymdOf(s);
    return WD[new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)).getDay()];
};
const fmtP = (v) => (!num(v) ? '-' : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : (Math.round(v * 100) / 100).toLocaleString('en-US'));
// 成交量可能是字串（即時報價）或缺值
const volOf = (r) => {
    const v = Number(String(r?.[5] ?? '').replace(/,/g, ''));
    return isFinite(v) && v > 0 ? v : 0;
};
const limitOf = (list, m, d) => {
    const p = (list || []).find((x) => x.method === m);
    return p && p.limit !== '' && p.limit != null && !isNaN(+p.limit) ? +p.limit : d;
};
const kv = (pairs) =>
    `<div class="pk-kv">${pairs.map(([k, v, cls = '']) => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`).join('')}</div>`;

// stock-data 存的是完整歷史；stock-info 的 data 是最近 60 週（含盤中即時價）。用最近的蓋掉同期的完整歷史
function merge(full, recent) {
    if (!recent?.length) return full || [];
    const cut = String(recent[0][0]);
    return [...(full || []).filter((r) => String(r[0]) < cut), ...recent];
}

let cur = null; // 目前開著的詳情頁
export const closeDetail = () => cur?.close();

export async function openDetail(s, tab) {
    if (cur) cur.close(true);
    const wrap = document.createElement('div');
    wrap.className = 'pk-detail';
    wrap.dataset.theme = isDark() ? 'dark' : 'light';
    wrap.style.cssText = themeStyle();
    wrap.innerHTML = `<div class="pd-bk"></div><div class="pd-win" role="dialog" aria-modal="true"><div class="pd-loading">${t('載入中…')}</div></div>`;
    document.body.appendChild(wrap);
    const st = {
        s,
        wrap,
        tab: tab || sessionStorage.getItem('pkDetailTab') || 'hold',
        close(silent) {
            if (!wrap.isConnected) return;
            wrap.remove();
            ro?.disconnect();
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('popstate', onPop);
            if (cur === st) cur = null;
            if (!silent && history.state?.pkDetail) history.back();
        },
    };
    cur = st;
    const onKey = (e) => {
        if (e.key === 'Escape' && !document.querySelector('.pk-dlg')) st.close();
    };
    const onPop = () => st.close(true);
    document.addEventListener('keydown', onKey);
    // 手機的返回手勢 / 瀏覽器上一頁：關閉詳情頁而不是離開網站
    history.pushState({ pkDetail: 1 }, '');
    window.addEventListener('popstate', onPop);
    wrap.querySelector('.pd-bk').onclick = () => st.close();
    let ro = null;
    await load(st, s);
    if (!wrap.isConnected) return;
    let rt = 0;
    ro = new ResizeObserver(() => {
        clearTimeout(rt);
        rt = setTimeout(() => wrap.isConnected && (drawChart(st), renderTabAfter(st)), 120);
    });
    ro.observe(wrap.querySelector('.pd-win'));
}

async function load(st, s) {
    st.s = store.get(s.id) || s;
    const rec = await store.getStockData(s.id);
    st.rec = rec;
    const d = st.s.data || {};
    st.rows = merge(rec?.weekly, d.weekly).filter((r) => r && r.length >= 5);
    st.kd = new Map(merge(rec?.weeklyKdj, d.weeklyKdj).map((r) => [String(r[0]), r]));
    st.rsi = new Map(merge(rec?.weeklyRsi, d.weeklyRsi).map((r) => [String(r[0]), r]));
    st.bb = new Map(merge(rec?.weeklyBollinger, d.weeklyBollinger).map((r) => [String(r[0]), r]));
    st.ma = new Map(merge(rec?.weeklyMA60, d.weeklyMA60).map((r) => [String(r[0]), r]));
    st.daily = rec?.daily || [];
    const n = st.rows.length;
    st.count = Math.min(n, desktop.matches ? 156 : 52);
    st.start = Math.max(0, n - st.count);
    st.sel = n - 1;
    st.outlook = await fetchOutlook(s.id).catch(() => null);
    render(st);
}

/* ================= 版面 ================= */
function header(st) {
    const s = st.s;
    const w = st.rows;
    const last = w.at(-1) || [];
    const bbArr = w.map((r) => st.bb.get(String(r[0]))).filter(Boolean);
    const bbs = A.bollingerStatus(w, bbArr);
    const wb = A.wBottom(w),
        mt = A.mTop(w);
    const pct = s.lastPriceChangePercent;
    const big = num(pct) && Math.abs(pct) >= 2;
    const list = store.list();
    return `<header class="pd-hd">
      <button class="pd-back" data-a="close" aria-label="${t('返回')}">‹</button>
      <div class="pd-ttl">
        <div class="pd-name">${logoHtml(s)}<b>${esc(s.name || s.id)}</b>${s.signalBadge ? `<button class="pd-sig ${signalClass(s.signalBadge)}" data-a="signal">${esc(s.signalBadge)}</button>` : ''}
          <label class="pd-switch" title="${t('切換股票')}">▾<select data-a="switch">${list.map((x) => `<option value="${esc(x.id)}"${x.id === s.id ? ' selected' : ''}>${esc(x.name || x.id)}（${esc(x.id)}）</option>`).join('')}</select></label>
          <span class="pd-id">${esc(s.id)}</span></div>
        <div class="pd-px"><span class="pd-price ${dirClass(pct)}">${priceHtml(s.lastPrice)}</span>
          <span class="pd-chg ${dirClass(pct)}${big ? ' big' : ''}">${num(pct) ? `${pct > 0 ? '▲' : pct < 0 ? '▼' : ''}${Math.abs(pct).toFixed(2)}%` : '-'}</span></div>
        <div class="pd-sub"><span>${esc(fmtPriceDate(s))}</span>
          ${bbs ? `<button class="pd-badge bb-${bbs.type}" data-a="bb" data-t="${bbs.type}">${t(bbs.label)}</button>` : ''}
          ${w.length >= 8 ? `<button class="pd-badge${wb.match ? ' on-w' : ''}" data-a="pat" data-t="W">W${t('底')}</button><button class="pd-badge${mt.match ? ' on-m' : ''}" data-a="pat" data-t="M">M${t('頭')}</button>` : ''}</div>
      </div>
      <div class="pd-ohlc">
        <span>${t('開盤')}</span><b>${fmtP(last[1])}</b><span>${t('收盤')}</span><b>${fmtP(last[4])}</b>
        <span>${t('最高')}</span><b class="pk-up">${fmtP(last[2])}</b><span>${t('最低')}</span><b class="pk-dn">${fmtP(last[3])}</b>
        <span></span><span></span><span>${t('成交量')}</span><b>${fmtVol(volOf(last))}</b>
      </div>
      <button class="pd-x" data-a="close" aria-label="${t('關閉')}">✕</button>
    </header>`;
}

const TABS = [
    ['hold', '持倉明細'],
    ['policy', '策略回測'],
    ['outlook', '未來展望'],
    ['eps', 'EPS'],
    ['pe', '本益比'],
    ['roe', 'ROE'],
    ['div', '殖利率'],
    ['season', '季節性'],
];
function tabsFor(st) {
    const s = st.s;
    const etf = isETF(s);
    const noMetric = ['crypto', 'currency', 'index'].includes(s.type);
    return TABS.filter(([k]) => {
        if (k === 'outlook') return !!st.outlook;
        if (['eps', 'pe', 'roe'].includes(k)) return !etf && !noMetric;
        if (k === 'div') return !noMetric;
        return true;
    });
}

function render(st) {
    const win = st.wrap.querySelector('.pd-win');
    const tabs = tabsFor(st);
    if (!tabs.some(([k]) => k === st.tab)) st.tab = 'hold';
    const n = st.rows.length;
    win.innerHTML = `${header(st)}
    <div class="pd-scroll">
      <section class="pd-chart">
        <div class="pd-ctl"><b>${t('週K線')}</b><span class="pd-range"></span><span class="pd-hint">${desktop.matches ? t('滾輪縮放、拖曳平移') : t('雙指縮放、左右拖曳')}</span></div>
        <div class="pd-info"></div>
        <div class="pd-canvas">${n ? '' : `<p class="pk-note" style="padding:20px">${t('還沒有週線資料，請稍候計算完成')}</p>`}</div>
      </section>
      <nav class="pd-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-tab="${k}" class="${k === st.tab ? 'on' : ''}" aria-selected="${k === st.tab}">${t(l)}</button>`).join('')}</nav>
      <section class="pd-tab"></section>
    </div>`;
    win.onclick = (e) => onClick(st, e);
    win.onchange = (e) => {
        if (e.target.dataset.a === 'switch') {
            const s = store.get(e.target.value);
            if (s) load(st, s);
        }
    };
    if (n) {
        drawChart(st);
        bindChart(st);
    }
    renderTab(st);
}

function onClick(st, e) {
    const tb = e.target.closest('[data-tab]');
    if (tb) {
        st.tab = tb.dataset.tab;
        sessionStorage.setItem('pkDetailTab', st.tab);
        st.wrap.querySelectorAll('.pd-tabs [data-tab]').forEach((b) => {
            b.classList.toggle('on', b === tb);
            b.setAttribute('aria-selected', b === tb);
        });
        tb.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
        return renderTab(st);
    }
    const a = e.target.closest('[data-a]')?.dataset.a;
    const s = store.get(st.s.id) || st.s;
    if (a === 'close') st.close();
    else if (a === 'signal') D.signalDialog(s);
    else if (a === 'bb') {
        const info = A.BB_INFO[e.target.closest('[data-t]').dataset.t];
        info && infoDialog(info.title, info.msg);
    } else if (a === 'pat') {
        const W = e.target.closest('[data-t]').dataset.t === 'W';
        const p = W ? A.wBottom(st.rows) : A.mTop(st.rows);
        const nm = W ? t('W底（雙底）') : t('M頭（雙頂）');
        infoDialog(
            `${nm}：${p.match ? '✅ ' : ''}${t(p.desc)}`,
            `${p.p1 ? `${W ? t('底') : t('頂')}①：${p.p1.date}（${fmtP(p.p1.price)}）　${W ? t('底') : t('頂')}②：${p.p2.date}（${fmtP(p.p2.price)}）　${t('頸線')}：${fmtP(p.neck)}<br>` : ''}${
                W
                    ? t('近 16 週出現兩個相近的低點（差距 5% 內、間隔 3 週以上），中間反彈 3% 以上，收盤突破中間高點（頸線）才確認。')
                    : t('近 16 週出現兩個相近的高點（差距 5% 內、間隔 3 週以上），中間回撤 3% 以上，收盤跌破中間低點（頸線）才確認。')
            }`,
        );
    } else if (a === 'trade') D.tradeDialog(s);
    else if (a === 'policyEdit') D.policyDialog(s);
}
function infoDialog(title, msg) {
    D.openInfo(title, msg);
}

/* ================= 週 K 線技術圖 ================= */
function colors() {
    return {
        up: cssVar('--pk-up') || '#ee3333',
        dn: cssVar('--pk-dn') || '#01aa00',
        text: cssVar('--pk-text-3') || '#999',
        grid: isDark() ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)',
        cross: isDark() ? 'rgba(255,255,255,.45)' : 'rgba(0,0,0,.4)',
        bbFill: isDark() ? 'rgba(66,134,245,.22)' : 'rgba(66,134,245,.16)',
        over: isDark() ? 'rgba(52,211,153,.5)' : 'rgba(200,225,30,.7)',
        under: isDark() ? 'rgba(255,107,107,.5)' : 'rgba(255,140,110,.7)',
    };
}
function niceTicks(min, max, n = 4) {
    const raw = (max - min) / n;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw) || raw;
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(v);
    return out;
}
function zone(pts, thrY, above, color, W, top, h) {
    if (pts.length < 2) return '';
    const id = `pdz${Math.random().toString(36).slice(2, 8)}`;
    const poly = `${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} ${pts.at(-1)[0].toFixed(1)},${thrY} ${pts[0][0].toFixed(1)},${thrY}`;
    const r = above ? `<rect x="0" y="${top}" width="${W}" height="${Math.max(0, thrY - top)}"/>` : `<rect x="0" y="${thrY}" width="${W}" height="${Math.max(0, top + h - thrY)}"/>`;
    return `<clipPath id="${id}">${r}</clipPath><polygon points="${poly}" fill="${color}" clip-path="url(#${id})"/>`;
}

function drawChart(st) {
    const box = st.wrap.querySelector('.pd-canvas');
    if (!box || !st.rows.length) return;
    const W = Math.floor(box.clientWidth);
    const H = desktop.matches ? Math.max(460, Math.min(620, Math.round(window.innerHeight * 0.58))) : 430;
    if (W < 100) return;
    const C = colors();
    const s = store.get(st.s.id) || st.s;
    const vis = st.rows.slice(st.start, st.start + st.count);
    const cnt = vis.length;
    const R = 56,
        L = 4,
        axisH = 16;
    const pw = W - R - L;
    const bw = pw / Math.max(cnt, 1);
    const X = (i) => L + (i + 0.5) * bw;
    const avail = H - axisH;
    const pH = Math.round(avail * 0.6),
        kTop = pH + 2,
        kH = Math.round(avail * 0.2) - 2,
        rTop = kTop + kH + 2,
        rH = avail - rTop;
    // 價格區間（含布林、MA60）
    const key = (r) => String(r[0]);
    const bbV = vis.map((r) => st.bb.get(key(r)));
    const maV = vis.map((r) => st.ma.get(key(r)));
    let hi = -Infinity,
        lo = Infinity,
        hiI = 0,
        loI = 0;
    vis.forEach((r, i) => {
        if (r[2] > hi) (hi = r[2]), (hiI = i);
        if (r[3] < lo) (lo = r[3]), (loI = i);
    });
    let pmax = hi,
        pmin = lo;
    bbV.forEach((b) => b && ((pmax = Math.max(pmax, b[1])), (pmin = Math.min(pmin, b[3]))));
    maV.forEach((m) => m && ((pmax = Math.max(pmax, m[1])), (pmin = Math.min(pmin, m[1]))));
    const span = pmax - pmin || 1;
    pmax += span * 0.08;
    pmin -= span * 0.2; // 下方留給成交量
    const Y = (v) => 6 + ((pmax - v) / (pmax - pmin)) * (pH - 10);
    const volMax = Math.max(1, ...vis.map(volOf));
    const volH = pH * 0.18;
    let o = `<svg class="pd-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
    // 格線與價格刻度
    for (const v of niceTicks(pmin + span * 0.2, pmax)) {
        const y = Y(v).toFixed(1);
        o += `<line x1="${L}" x2="${L + pw}" y1="${y}" y2="${y}" stroke="${C.grid}"/><text x="${W - 4}" y="${+y + 4}" text-anchor="end" font-size="10.5" fill="${C.text}">${fmtP(v)}</text>`;
    }
    // 布林通道填色 + 上下軌
    const bbPts = bbV.map((b, i) => (b ? [X(i), b] : null)).filter(Boolean);
    if (bbPts.length > 1) {
        const up = bbPts.map(([x, b]) => `${x.toFixed(1)},${Y(b[1]).toFixed(1)}`);
        const dnP = bbPts.map(([x, b]) => `${x.toFixed(1)},${Y(b[3]).toFixed(1)}`).reverse();
        o += `<polygon points="${[...up, ...dnP].join(' ')}" fill="${C.bbFill}"/>`;
        o += `<polyline points="${up.join(' ')}" fill="none" stroke="#4286f5" stroke-width="1" stroke-dasharray="4,3" opacity=".8"/>`;
        o += `<polyline points="${dnP.reverse().join(' ')}" fill="none" stroke="#4286f5" stroke-width="1" stroke-dasharray="4,3" opacity=".8"/>`;
    }
    // 成交量
    vis.forEach((r, i) => {
        const v = volOf(r);
        if (!v) return;
        const h = (v / volMax) * volH;
        o += `<rect x="${(X(i) - bw * 0.35).toFixed(1)}" y="${(pH - h).toFixed(1)}" width="${Math.max(1, bw * 0.7).toFixed(1)}" height="${h.toFixed(1)}" fill="${r[4] >= r[1] ? C.up : C.dn}" opacity=".45"/>`;
    });
    // K 棒
    const cw = Math.max(1, Math.min(14, bw * 0.66));
    vis.forEach((r, i) => {
        const [, op, h, l, c] = r;
        const col = c > op ? C.up : c < op ? C.dn : C.text;
        const x = X(i).toFixed(1);
        o += `<line x1="${x}" x2="${x}" y1="${Y(h).toFixed(1)}" y2="${Y(l).toFixed(1)}" stroke="${col}"/>`;
        o += `<rect x="${(X(i) - cw / 2).toFixed(1)}" y="${Math.min(Y(op), Y(c)).toFixed(1)}" width="${cw.toFixed(1)}" height="${Math.max(1, Math.abs(Y(c) - Y(op))).toFixed(1)}" fill="${col}"/>`;
    });
    const line = (arr, k, attrs) => {
        const pts = arr.map((v, i) => (v ? `${X(i).toFixed(1)},${Y(v[k]).toFixed(1)}` : null)).filter(Boolean);
        return pts.length > 1 ? `<polyline points="${pts.join(' ')}" fill="none" ${attrs}/>` : '';
    };
    o += line(bbV, 2, 'stroke="#4286f5" stroke-width="1.5"');
    o += line(maV, 1, 'stroke="#e67e22" stroke-width="1.6"');
    // 區間最高 / 最低標註
    const ann = (i, v, above) => {
        const x = X(i),
            y = Y(v);
        const right = x < L + pw * 0.75;
        const tx = right ? x + 6 : x - 6;
        const ty = above ? y - 4 : y + 12;
        return `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${(above ? y - 2 : y + 2).toFixed(1)}" stroke="${C.text}"/><text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${right ? 'start' : 'end'}" font-size="11" font-weight="700" fill="${C.text}">${fmtP(v)}</text>`;
    };
    o += ann(hiI, hi, true) + ann(loI, lo, false);
    // 最新收盤價標籤（右側價格軸）
    const lastR = vis.at(-1),
        prevR = st.rows[st.start + cnt - 2];
    if (lastR) {
        const y = Y(lastR[4]);
        const col = !prevR || lastR[4] >= prevR[4] ? C.up : C.dn;
        o += `<line x1="${L}" x2="${L + pw}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${col}" stroke-dasharray="2,3" opacity=".7"/>`;
        o += `<rect x="${L + pw + 2}" y="${(y - 9).toFixed(1)}" width="${R - 4}" height="18" rx="3" fill="${col}"/><text x="${W - 4}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" fill="#fff">${fmtP(lastR[4])}</text>`;
    }
    // KD 面板
    const kdV = vis.map((r) => st.kd.get(key(r)));
    const KY = (v) => kTop + 4 + ((100 - v) / 100) * (kH - 8);
    const sellL = limitOf(s.policy?.settings?.sell, 'kd_dead', 70),
        buyL = limitOf(s.policy?.settings?.buy, 'kd_gold', 30);
    o += `<rect x="${L}" y="${kTop}" width="${pw}" height="${kH}" fill="none" stroke="${C.grid}"/>`;
    const kPts = kdV.map((v, i) => (v ? [X(i), KY(v[1])] : null)).filter(Boolean);
    o += zone(kPts, KY(sellL), true, C.over, W, kTop, kH) + zone(kPts, KY(buyL), false, C.under, W, kTop, kH);
    const pl = (arr, k, Yf, col) => {
        const pts = arr.map((v, i) => (v ? `${X(i).toFixed(1)},${Yf(v[k]).toFixed(1)}` : null)).filter(Boolean);
        return pts.length > 1 ? `<polyline points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-width="1.6"/>` : '';
    };
    o += pl(kdV, 1, KY, '#4286f5') + pl(kdV, 2, KY, '#e75c9a');
    [sellL, buyL].forEach((v) => (o += `<text x="${W - 4}" y="${(KY(v) + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="${C.text}">${v}</text>`));
    // RSI 面板
    const rsV = vis.map((r) => st.rsi.get(key(r)));
    const RY = (v) => rTop + 4 + ((100 - v) / 100) * (rH - 8);
    const hiL = limitOf(s.policy?.settings?.sell, 'rsi_over_bought', 70),
        loL = limitOf(s.policy?.settings?.buy, 'rsi_over_sold', 30);
    o += `<rect x="${L}" y="${rTop}" width="${pw}" height="${rH}" fill="none" stroke="${C.grid}"/>`;
    const rPts = rsV.map((v, i) => (v ? [X(i), RY(v[1])] : null)).filter(Boolean);
    o += zone(rPts, RY(hiL), true, C.over, W, rTop, rH) + zone(rPts, RY(loL), false, C.under, W, rTop, rH);
    o += pl(rsV, 1, RY, '#1abc9c');
    [hiL, loL].forEach((v) => (o += `<text x="${W - 4}" y="${(RY(v) + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="${C.text}">${v}</text>`));
    // 策略買賣點
    const keys = vis.map(key);
    for (const sig of s.policy?.rawHistory || []) {
        if (!(sig.is_buy || sig.is_sell || sig.is_small_buy || sig.is_small_sell || sig.is_big_sell || sig.is_small_buy_cancel)) continue;
        const d = ymdOf(sig.date);
        let i = keys.indexOf(d);
        if (i < 0) i = keys.findIndex((k) => k >= d && +k - +d < 8);
        if (i < 0) continue;
        const cancel = sig.is_buy_cancel || sig.is_sell_cancel || sig.is_small_buy_cancel;
        const buy = sig.is_buy || sig.is_small_buy || sig.is_small_buy_cancel;
        const col = cancel ? 'rgba(150,150,150,.75)' : buy ? '#ee3333' : '#01aa00';
        const r = sig.is_big_buy || sig.is_big_sell ? 5.5 : sig.is_small_buy || sig.is_small_sell ? 3 : 4.2;
        const kv2 = sig.k ?? kdV[i]?.[1];
        if (num(kv2)) o += `<circle cx="${X(i).toFixed(1)}" cy="${KY(kv2).toFixed(1)}" r="${r}" fill="${col}"${cancel ? '' : ' stroke="#fff" stroke-width="1.2"'}/>`;
        const rv = sig.rsi ?? rsV[i]?.[1];
        if (num(rv)) o += `<circle cx="${X(i).toFixed(1)}" cy="${RY(rv).toFixed(1)}" r="${r * 0.8}" fill="${col}"${cancel ? '' : ' stroke="#fff" stroke-width="1"'}/>`;
    }
    o += `<text x="${L + 4}" y="${kTop + 12}" font-size="11" font-weight="700" fill="${C.text}">KD</text><text x="${L + 4}" y="${rTop + 12}" font-size="11" font-weight="700" fill="${C.text}">RSI</text>`;
    // 月份刻度
    let lastM = '',
        lastX = -99;
    vis.forEach((r, i) => {
        const d = ymdOf(r[0]);
        const m = d.slice(4, 6);
        if (m === lastM) return;
        const first = lastM === '';
        lastM = m;
        const x = X(i);
        if (first || x - lastX < 30) return;
        lastX = x;
        o += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="0" y2="${avail}" stroke="${C.grid}"/><text x="${x.toFixed(1)}" y="${H - 3}" text-anchor="middle" font-size="10.5" fill="${C.text}">${m === '01' ? d.slice(0, 4) : `${+m}${t('月')}`}</text>`;
    });
    // 十字線（選取的週）
    const si = st.sel - st.start;
    if (si >= 0 && si < cnt) {
        const x = X(si).toFixed(1);
        const y = Y(vis[si][4]).toFixed(1);
        o += `<line x1="${x}" x2="${x}" y1="0" y2="${avail}" stroke="${C.cross}" stroke-dasharray="3,3"/><line x1="${L}" x2="${L + pw}" y1="${y}" y2="${y}" stroke="${C.cross}" stroke-dasharray="3,3"/>`;
    }
    box.innerHTML = o + '</svg>';
    st.geom = { L, pw, bw, W };
    const first = vis[0],
        lastV = vis.at(-1);
    st.wrap.querySelector('.pd-range').textContent = first ? `${dashDate(first[0]).slice(0, 7).replace('-', '/')} ~ ${dashDate(lastV[0]).slice(0, 7).replace('-', '/')}` : '';
    drawInfo(st);
}

function drawInfo(st) {
    const r = st.rows[st.sel];
    const el = st.wrap.querySelector('.pd-info');
    if (!r || !el) return;
    const k = st.kd.get(String(r[0])),
        rs = st.rsi.get(String(r[0]));
    const prevK = st.kd.get(String(st.rows[st.sel - 1]?.[0]));
    let cross = '';
    if (k && prevK) {
        if (prevK[1] < prevK[2] && k[1] >= k[2]) cross = `<span class="pd-cross gold">${t('黃金交叉')}</span>`;
        else if (prevK[1] > prevK[2] && k[1] <= k[2]) cross = `<span class="pd-cross dead">${t('死亡交叉')}</span>`;
    }
    const cc = r[4] >= r[1] ? 'pk-up' : 'pk-dn';
    el.innerHTML = `<span class="d">${dashDate(r[0])}(${wdOf(r[0])})</span>
      <span>${t('開')} <b>${fmtP(r[1])}</b></span><span>${t('收')} <b class="${cc}">${fmtP(r[4])}</b></span>
      <span>${t('高')} <b class="pk-up">${fmtP(r[2])}</b></span><span>${t('低')} <b class="pk-dn">${fmtP(r[3])}</b></span>
      <span>${t('量')} <b>${fmtVol(volOf(r))}</b></span>
      ${k ? `<span><b style="color:#4286f5">K:${k[1].toFixed(1)}</b> <b style="color:#e75c9a">D:${k[2].toFixed(1)}</b></span>` : ''}
      ${rs ? `<span><b style="color:#1abc9c">RSI:${rs[1].toFixed(1)}</b></span>` : ''}${cross}`;
}

// 點選 / 拖曳平移 / 滾輪或雙指縮放
function bindChart(st) {
    const box = st.wrap.querySelector('.pd-canvas');
    const pts = new Map();
    let drag = null,
        raf = 0;
    const redraw = () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
            raf = 0;
            drawChart(st);
        });
    };
    const idxAt = (clientX) => {
        const g = st.geom;
        if (!g) return st.sel;
        const x = clientX - box.getBoundingClientRect().left - g.L;
        return Math.max(0, Math.min(st.rows.length - 1, st.start + Math.floor(x / g.bw)));
    };
    const zoomTo = (count, anchorIdx) => {
        const n = st.rows.length;
        count = Math.max(12, Math.min(n, Math.round(count)));
        const rel = (anchorIdx - st.start) / st.count;
        st.count = count;
        st.start = Math.max(0, Math.min(n - count, Math.round(anchorIdx - rel * count)));
        redraw();
    };
    box.addEventListener('pointerdown', (e) => {
        pts.set(e.pointerId, e.clientX);
        if (pts.size === 2) {
            const [a, b] = [...pts.values()];
            drag = { pinch: Math.abs(a - b), count0: st.count, anchor: idxAt((a + b) / 2) };
        } else drag = { x0: e.clientX, y0: e.clientY, start0: st.start, moved: false };
        box.setPointerCapture?.(e.pointerId);
    });
    box.addEventListener('pointermove', (e) => {
        if (!pts.has(e.pointerId)) {
            if (e.pointerType === 'mouse') {
                const i = idxAt(e.clientX);
                if (i !== st.sel) {
                    st.sel = i;
                    redraw();
                }
            }
            return;
        }
        pts.set(e.pointerId, e.clientX);
        if (!drag) return;
        if (drag.pinch != null && pts.size === 2) {
            const [a, b] = [...pts.values()];
            const d = Math.abs(a - b);
            if (d > 10) zoomTo((drag.count0 * drag.pinch) / d, drag.anchor);
            return;
        }
        const dx = e.clientX - drag.x0;
        if (!drag.moved && Math.abs(dx) < 6) return;
        if (!drag.moved && Math.abs(e.clientY - drag.y0) > Math.abs(dx)) {
            drag = null; // 直向滑動交給頁面捲動
            return;
        }
        drag.moved = true;
        const n = st.rows.length;
        st.start = Math.max(0, Math.min(n - st.count, drag.start0 - Math.round(dx / (st.geom?.bw || 8))));
        redraw();
    });
    const end = (e) => {
        if (drag && !drag.moved && drag.pinch == null && pts.size === 1) {
            st.sel = idxAt(e.clientX);
            redraw();
        }
        pts.delete(e.pointerId);
        if (!pts.size) drag = null;
    };
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
    box.addEventListener(
        'wheel',
        (e) => {
            if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) {
                st.start = Math.max(0, Math.min(st.rows.length - st.count, st.start + Math.round(e.deltaX / 20)));
                redraw();
            } else zoomTo(st.count * (e.deltaY > 0 ? 1.15 : 1 / 1.15), idxAt(e.clientX));
            e.preventDefault();
        },
        { passive: false },
    );
    // 電腦版：左右鍵移動選取的週
    st.wrap.tabIndex = -1;
    st.wrap.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        st.sel = Math.max(0, Math.min(st.rows.length - 1, st.sel + (e.key === 'ArrowLeft' ? -1 : 1)));
        if (st.sel < st.start) st.start = st.sel;
        if (st.sel >= st.start + st.count) st.start = st.sel - st.count + 1;
        redraw();
    });
}

/* ================= 分頁 ================= */
const TAB_FN = {
    hold: tabHold,
    policy: (st) => `${D.policyResultHtml(store.get(st.s.id) || st.s)}<button class="pk-btn pri" data-a="policyEdit" style="width:100%">🎯 ${t('編輯策略')}</button>`,
    outlook: tabOutlook,
    eps: (st) => tabQuarter(st, 'eps'),
    roe: (st) => tabQuarter(st, 'roe'),
    pe: tabPe,
    div: tabDiv,
    season: tabSeason,
};
let tabSeq = 0;
async function renderTab(st) {
    const el = st.wrap.querySelector('.pd-tab');
    if (!el) return;
    const seq = ++tabSeq;
    el.innerHTML = `<p class="pk-note">${t('載入中…')}</p>`;
    try {
        const html = await TAB_FN[st.tab](st);
        if (seq !== tabSeq || !el.isConnected) return;
        el.innerHTML = html;
        renderTabAfter(st);
    } catch (e) {
        console.warn('[picks] 分頁載入失敗', e);
        el.innerHTML = `<p class="pk-note">😵 ${t('載入失敗')}：${esc(e.message)}</p>`;
    }
}
// 分頁裡的圖要知道實際寬度，放進 DOM 之後才畫
function renderTabAfter(st) {
    st.wrap.querySelectorAll('.pd-tab [data-chart]').forEach((box) => {
        const fn = st.charts?.[box.dataset.chart];
        if (fn) box.innerHTML = fn(Math.max(240, box.clientWidth - 8));
    });
}
const chartBox = (st, id, fn, cap = '') => {
    st.charts = st.charts || {};
    st.charts[id] = fn;
    return `<div class="pk-chartbox">${cap ? `<span class="cap">${cap}</span>` : ''}<div data-chart="${id}"></div></div>`;
};

/* ---------- 持倉明細：波段分析 + 持股 + 交易 ---------- */
function tabHold(st) {
    const s = store.get(st.s.id) || st.s;
    // 同 iKDx：週線近 6 年（312 週）+ 日線近一年
    const series = A.priceSeries((st.rec?.weekly || st.rows).slice(-312), st.daily.slice(-252));
    const dd = A.maxDrawdown(series);
    const wv = A.waveSegments(series);
    const pos = A.lastBuyPosition(dd, s.trade?.holding);
    const seg = (title, x, down) =>
        x
            ? `<div class="pd-wave"><div><b>${title}</b>${x.ongoing ? `<span class="pd-ongo">${t('進行中')}</span>` : ''}<small>${x.startDate}（${fmtP(x.startPrice)}）→ ${x.endDate || x.troughDate}（${fmtP(x.endPrice ?? x.troughPrice)}）</small></div><em class="${down ? 'pk-dn' : 'pk-up'}">${down ? '-' : '+'}${x.pct.toFixed(1)}%</em></div>`
            : '';
    const h = s.trade?.holdingStats;
    const buys = (s.trade?.holding || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const sells = (s.trade?.priceDiffHistory || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const ps = s.trade?.priceDiffHistoryStats;
    return `<div class="pd-grid">
      <div class="pk-sec"><h4>📉 ${t('波段分析')}</h4>
        ${dd ? seg(t('歷史最大跌幅'), { startDate: dd.peakDate, startPrice: dd.peakPrice, endDate: dd.troughDate, endPrice: dd.troughPrice, pct: dd.pct }, true) : `<p class="pk-note">${t('資料不足')}</p>`}
        ${seg(t('此波跌幅'), wv.lastDown, true)}${seg(t('此波漲幅'), wv.lastUp, false)}
        ${pos ? `<div class="pd-wave"><div><b>${t('最近買進位置')}</b><small>${esc(pos.date)}　${fmtP(pos.price)}　${t('位於最大跌幅區間的 {p}%', { p: pos.pct.toFixed(0) })}</small></div><em>${pos.tier === 'high' ? t('相對高位') : pos.tier === 'mid' ? t('回檔中') : t('接近深跌')}</em></div>` : ''}
        <p class="pk-note">${t('以近 6 年收盤價計算；此波漲跌以 10% 反轉為一個波段（ZigZag）。')}</p></div>
      <div class="pk-sec"><h4>💰 ${t('持股')}<button class="pk-btn sm brand" data-a="trade">📒 ${t('交易記錄')}</button></h4>
        ${
            h?.totalShares
                ? kv([
                      [t('持有股數'), fmtNum(h.totalShares, 4)],
                      [t('平均成本'), fmtNum(h.avgCostPrice, 2)],
                      [t('本金'), fmtNum(h.principal, 0)],
                      [t('市值'), fmtNum(h.marketValue, 0)],
                      [t('未實現損益'), fmtMoney(h.profit), dirClass(h.profit)],
                      [t('報酬率'), fmtPct(h.returnRate), dirClass(h.returnRate)],
                      [t('今日增減'), fmtMoney(h.recentChange), dirClass(h.recentChange)],
                      [t('已實現價差'), ps ? fmtMoney(ps.profit) : '-', dirClass(ps?.profit)],
                  ])
                : `<p class="pk-note">${t('目前沒有持股（沒有成本、市值與買進明細）')}</p>`
        }
        ${buys.length ? `<table class="pk-tbl" style="margin-top:8px"><thead><tr><th>${t('買進日')}</th><th>${t('成交價')}</th><th>${t('股數')}</th><th>${t('報酬率')}</th></tr></thead><tbody>${buys.map((b) => { const rr = s.lastPrice && b.price ? ((s.lastPrice - b.price) / b.price) * 100 : null; return `<tr><td>${esc(b.date || '')}</td><td>${fmtNum(+b.price)}</td><td>${fmtNum(+b.shares, 4)}</td><td class="${dirClass(rr)}">${fmtPct(rr)}</td></tr>`; }).join('')}</tbody></table>` : ''}
        ${sells.length ? `<h4 style="margin-top:12px">${t('賣出記錄')}</h4><table class="pk-tbl"><thead><tr><th>${t('日期')}</th><th>${t('賣價')}</th><th>${t('股數')}</th><th>${t('價差')}</th><th>${t('報酬率')}</th></tr></thead><tbody>${sells.map((r) => `<tr><td>${esc(r.date || '')}</td><td>${fmtNum(r.price)}</td><td>${fmtNum(r.shares, 4)}</td><td class="${dirClass(r.profit)}">${fmtMoney(r.profit)}</td><td class="${dirClass(r.returnRate)}">${fmtPct(r.returnRate)}</td></tr>`).join('')}</tbody></table>` : ''}
      </div></div>`;
}

/* ---------- 未來展望（outlook.json） ---------- */
function tabOutlook(st) {
    const o = st.outlook;
    if (!o) return `<p class="pk-note">${t('這支股票沒有展望資料')}</p>`;
    const s = store.get(st.s.id) || st.s;
    const yrs = o.years || [];
    const lv = o.live || {};
    const price = s.lastPrice ?? lv.currentPrice;
    const rec = { strong_buy: '強力買進', buy: '買進', hold: '持有', sell: '賣出', strong_sell: '強力賣出' }[lv.recommendationKey] || lv.recommendationKey;
    const up = (v) => (num(v) && price ? ((v - price) / price) * 100 : null);
    st.charts = st.charts || {};
    const chart = chartBox(st, 'outlook', (w) => outlookSvg(yrs, price, w, 200), t('分析師預估股價（低 / 中 / 高）與目前股價'));
    return `<div class="pk-sec"><p class="pk-note" style="margin:0 0 8px">${esc(o.source || '')}　${t('更新')}：${esc(o.updatedAt || '')}　${esc(o.note || '')}</p>
      ${
          lv.targetMeanPrice
              ? kv([
                    [t('目前股價'), fmtP(price)],
                    [t('目標均價'), `${fmtP(lv.targetMeanPrice)}（${fmtPct(up(lv.targetMeanPrice), 1)}）`, dirClass(up(lv.targetMeanPrice))],
                    [t('目標區間'), `${fmtP(lv.targetLowPrice)} ~ ${fmtP(lv.targetHighPrice)}`],
                    [t('分析師'), `${esc(rec || '-')}（${lv.numberOfAnalystOpinions || '-'} ${t('位')}）`],
                    [t('預估本益比'), num(lv.forwardPE) ? lv.forwardPE.toFixed(1) : '-'],
                    [t('今年 / 明年 EPS'), `${fmtNum(lv.currentYearEpsAvg, 1)} / ${fmtNum(lv.nextYearEpsAvg, 1)}`],
                ])
              : ''
      }</div>${chart}
      <div class="pk-sec" style="overflow:auto"><table class="pk-tbl"><thead><tr><th>${t('年度')}</th><th>${t('營收')}</th><th>${t('成長')}</th><th>EPS</th><th>${t('成長')}</th><th>${t('毛利率')}</th><th>${t('股價 低/中/高')}</th><th>${t('本益比')}</th><th>${t('股利')}</th></tr></thead><tbody>${yrs
          .map(
              (y, i) =>
                  `<tr data-oy="${i}" style="cursor:pointer"><td>${esc(y.year)}${y.status === 'actual' ? '' : `<small class="pd-fc">${t('預估')}</small>`}</td><td>${esc(y.revenue)}</td><td>${esc(y.revenueGrowth)}</td><td>${esc(y.eps)}</td><td>${esc(y.epsGrowth)}</td><td>${esc(y.grossMargin)}</td><td>${esc(y.priceLow)} / <b>${esc(y.priceMid)}</b> / ${esc(y.priceHigh)}</td><td>${esc(y.pe)}</td><td>${esc(y.dividend)}</td></tr>`,
          )
          .join('')}</tbody></table><p class="pk-note">${t('營收單位：十億；本益比 = 目標價中間值 ÷ EPS 中間值')}（${esc(o.unit || '')}）</p></div>
      <div class="pd-grid">${yrs
          .filter((y) => y.drivers?.length || y.risks?.length)
          .map(
              (y) =>
                  `<div class="pk-sec pd-card"><h4>${esc(y.year)} ${y.status === 'actual' ? t('實際') : t('預估')}</h4>${(y.drivers || []).map((d) => `<div class="pd-li up">▲ ${esc(d)}</div>`).join('')}${(y.risks || []).map((d) => `<div class="pd-li dn">▼ ${esc(d)}</div>`).join('')}</div>`,
          )
          .join('')}</div>`;
}
function outlookSvg(yrs, price, w, h) {
    const rows = yrs.map((y) => ({ y: String(y.year), lo: A.parseMid(y.priceLow), mid: A.parseMid(y.priceMid), hi: A.parseMid(y.priceHigh) })).filter((r) => num(r.mid));
    if (!rows.length) return '';
    const vals = rows.flatMap((r) => [r.lo, r.mid, r.hi]).filter(num);
    if (num(price)) vals.push(price);
    const max = Math.max(...vals) * 1.05,
        min = Math.min(...vals) * 0.9;
    const L = 8,
        R = 50,
        T = 16,
        B = 20;
    const X = (i) => L + (rows.length === 1 ? (w - L - R) / 2 : (i * (w - L - R)) / (rows.length - 1));
    const Y = (v) => T + ((max - v) / (max - min)) * (h - T - B);
    const C = colors();
    let o = `<svg width="${w}" height="${h}">`;
    const band = rows.filter((r) => num(r.lo) && num(r.hi));
    if (band.length > 1)
        o += `<polygon points="${[...band.map((r) => `${X(rows.indexOf(r))},${Y(r.hi)}`), ...band.reverse().map((r) => `${X(rows.indexOf(r))},${Y(r.lo)}`)].join(' ')}" fill="rgba(66,134,245,.18)"/>`;
    const pl = (k, attrs) => `<polyline points="${rows.filter((r) => num(r[k])).map((r) => `${X(rows.indexOf(r))},${Y(r[k])}`).join(' ')}" fill="none" ${attrs}/>`;
    o += pl('hi', 'stroke="#4286f5" stroke-dasharray="4,3"') + pl('lo', 'stroke="#4286f5" stroke-dasharray="4,3"') + pl('mid', 'stroke="#4286f5" stroke-width="2.2"');
    rows.forEach((r, i) => {
        o += `<circle cx="${X(i)}" cy="${Y(r.mid)}" r="3.5" fill="#4286f5"/><text x="${X(i)}" y="${Y(r.mid) - 7}" text-anchor="middle" font-size="11" font-weight="700" fill="${C.text}">${fmtP(r.mid)}</text><text x="${X(i)}" y="${h - 4}" text-anchor="middle" font-size="11" fill="${C.text}">${esc(r.y)}</text>`;
    });
    if (num(price)) o += `<line x1="${L}" x2="${w - R}" y1="${Y(price)}" y2="${Y(price)}" stroke="${C.up}" stroke-dasharray="3,3"/><text x="${w - 2}" y="${Y(price) + 4}" text-anchor="end" font-size="11" font-weight="700" fill="${C.up}">${fmtP(price)}</text>`;
    return o + '</svg>';
}

/* ---------- EPS / ROE：每季長條、年增率、年累計 ---------- */
async function tabQuarter(st, kind) {
    const fund = await store.fetchFundamentals(st.s.id);
    const q = A.quarterTable(fund[kind]);
    if (!q.rows.length) return `<p class="pk-note">${t('這支股票沒有這項資料')}</p>`;
    const unit = kind === 'roe' ? '%' : '';
    const color = kind === 'roe' ? 'rgb(237,172,15)' : 'rgb(62,207,188)';
    const s = store.get(st.s.id) || st.s;
    const qn = (d) => `${d.slice(0, 4)} Q${Math.ceil(+d.slice(5, 7) / 3)}`;
    return `<div class="pk-sec">${kv([
        [kind === 'roe' ? t('今年累計 ROE') : t('今年累計 EPS'), `${fmtNum(q.thisYear)}${unit}`],
        [t('去年全年'), `${fmtNum(q.lastYear)}${unit}`],
        [t('近四季'), `${fmtNum(q.ttm)}${unit}`],
        [`${t('最新一季')}（${qn(q.latest.date)}）`, `${fmtNum(q.latest.v)}${unit}`],
        ...(kind === 'eps' ? [[t('本益比（股價 ÷ 近四季）'), q.ttm > 0 && s.lastPrice ? (s.lastPrice / q.ttm).toFixed(1) : '-']] : []),
    ])}</div>
    ${chartBox(st, kind, (w) => seriesSvg(q.rows.slice(-24).map((r) => [r.date, r.v]), w, 200, color, { bars: true, unit }), kind === 'roe' ? t('每季 ROE') : t('每季 EPS'))}
    <div class="pk-sec"><table class="pk-tbl"><thead><tr><th>${t('季別')}</th><th>${kind === 'roe' ? 'ROE' : 'EPS'}</th><th>${t('年增率')}</th><th>${t('年累計')}</th></tr></thead><tbody>${q.rows
        .slice(-16)
        .reverse()
        .map((r) => `<tr><td>${qn(r.date)}</td><td>${fmtNum(r.v)}${unit}</td><td class="${dirClass(r.yoy)}">${fmtPct(r.yoy, 1)}</td><td>${fmtNum(r.ytd)}${unit}</td></tr>`)
        .join('')}</tbody></table></div>`;
}

/* ---------- 本益比河流圖 ---------- */
async function tabPe(st) {
    const fund = await store.fetchFundamentals(st.s.id);
    const weekly = st.rec?.weekly || st.rows;
    const rv = A.peRiver(weekly, fund.eps);
    if (!rv) return `<p class="pk-note">${t('EPS 資料不足，無法畫本益比河流圖')}</p>`;
    const per = Array.isArray(fund.per) ? fund.per.at(-1) : null;
    const curPe = /^\d{4}$/.test(st.s.id) && per ? per[1] : rv.cur.pe;
    const ttm = rv.cur.eps;
    const lvl = rv.pct >= 80 ? ['偏貴', 'pk-up'] : rv.pct <= 20 ? ['便宜', 'pk-dn'] : ['合理', ''];
    const zonesAll = [...rv.zones, rv.zones.at(-1) + rv.step];
    return `<div class="pk-sec">${kv([
        [t('目前本益比'), num(curPe) ? curPe.toFixed(1) : '-'],
        [t('近 5 年中位數'), rv.median.toFixed(1)],
        [t('近 5 年區間'), `${rv.min.toFixed(1)} ~ ${rv.max.toFixed(1)}`],
        [t('歷史百分位'), `${rv.pct.toFixed(0)}%（${t(lvl[0])}）`, lvl[1]],
        [t('近四季 EPS'), fmtNum(ttm)],
    ])}</div>
    ${chartBox(st, 'pe', (w) => riverSvg(rv, w, 240), t('本益比河流圖（近 5 年，每月最後一週收盤 ÷ 當時近四季 EPS）'))}
    <div class="pk-sec"><table class="pk-tbl"><thead><tr><th>${t('倍數')}</th><th>${t('對應股價（近四季 EPS × 倍數）')}</th><th>${t('與目前股價')}</th></tr></thead><tbody>${zonesAll
        .map((z) => {
            const p = ttm * z;
            const diff = st.s.lastPrice ? ((p - st.s.lastPrice) / st.s.lastPrice) * 100 : null;
            return `<tr><td>${z} ${t('倍')}</td><td>${fmtP(p)}</td><td class="${dirClass(diff)}">${fmtPct(diff, 1)}</td></tr>`;
        })
        .join('')}</tbody></table></div>`;
}
const RIVER = ['rgba(130,70,100,.7)', 'rgba(38,100,170,.7)', 'rgba(28,140,110,.7)', 'rgba(200,170,40,.7)', 'rgba(210,110,35,.7)', 'rgba(170,60,70,.7)'];
function riverSvg(rv, w, h) {
    const zs = [...rv.zones, rv.zones.at(-1) + rv.step];
    const pts = rv.pts;
    const vals = [...pts.map((p) => p.close), ...pts.map((p) => p.eps * zs.at(-1)), ...pts.map((p) => p.eps * zs[0])];
    const max = Math.max(...vals) * 1.03,
        min = Math.max(0, Math.min(...vals) * 0.95);
    const L = 6,
        R = 52,
        T = 8,
        B = 18;
    const X = (i) => L + (i * (w - L - R)) / (pts.length - 1);
    const Y = (v) => T + ((max - v) / (max - min)) * (h - T - B);
    const C = colors();
    let o = `<svg width="${w}" height="${h}">`;
    const lineAt = (z) => pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.eps * z).toFixed(1)}`);
    for (let k = zs.length - 1; k >= 1; k--) {
        o += `<polygon points="${[...lineAt(zs[k]), ...lineAt(zs[k - 1]).reverse()].join(' ')}" fill="${RIVER[k]}"/>`;
    }
    zs.forEach((z, k) => {
        o += `<polyline points="${lineAt(z).join(' ')}" fill="none" stroke="${RIVER[k].replace('.7)', '1)')}" stroke-width="1"/><text x="${w - 2}" y="${(Y(pts.at(-1).eps * z) + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="${C.text}">${z}${t('倍')}</text>`;
    });
    o += `<polyline points="${pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.close).toFixed(1)}`).join(' ')}" fill="none" stroke="${isDark() ? '#fff' : '#222'}" stroke-width="2.2"/>`;
    o += `<text x="${L}" y="${h - 4}" font-size="10.5" fill="${C.text}">${dashDate(pts[0].date).slice(0, 7)}</text><text x="${w - R}" y="${h - 4}" text-anchor="end" font-size="10.5" fill="${C.text}">${dashDate(pts.at(-1).date).slice(0, 7)}</text>`;
    return o + '</svg>';
}

/* ---------- 殖利率 ---------- */
async function tabDiv(st) {
    const fund = await store.fetchFundamentals(st.s.id);
    const dt = A.dividendTable(fund.dividend, st.daily);
    const s = store.get(st.s.id) || st.s;
    const cur = metricVal(s, 'dividendYield');
    if (!dt.rows.length) return `<div class="pk-sec">${kv([[t('目前殖利率'), num(cur) ? `${cur.toFixed(1)}%` : '-']])}</div><p class="pk-note">${t('沒有配息資料')}</p>`;
    const cy = String(new Date().getFullYear());
    const full = dt.years.filter(([y]) => y < cy).slice(-5);
    const avg5 = full.length ? full.reduce((a, [, v]) => a + v.yld, 0) / full.length : null;
    const thisYear = dt.years.find(([y]) => y === cy)?.[1];
    return `<div class="pk-sec">${kv([
        [t('目前殖利率'), num(cur) ? `${cur.toFixed(1)}%` : '-'],
        [t('近 5 年平均殖利率'), num(avg5) ? `${avg5.toFixed(1)}%` : '-'],
        [t('今年已配息'), thisYear ? fmtNum(thisYear.amt, 3) : '-'],
        [t('最近一次'), `${dashDate(dt.rows[0].ex)}　${fmtNum(dt.rows[0].amt, 3)}`],
    ])}</div>
    ${chartBox(st, 'div', (w) => seriesSvg(dt.years.slice(-12).map(([y, v]) => [`${y}-12-31`, v.yld]), w, 180, 'rgb(48,152,241)', { bars: true, unit: '%' }), t('每年現金殖利率（各次配息 ÷ 除息前收盤，加總）'))}
    <div class="pk-sec"><table class="pk-tbl"><thead><tr><th>${t('除息日')}</th><th>${t('現金股利')}</th><th>${t('發放日')}</th><th>${t('除息前股價')}</th><th>${t('殖利率')}</th></tr></thead><tbody>${dt.rows
        .slice(0, 24)
        .map((r) => `<tr><td>${dashDate(r.ex)}</td><td>${fmtNum(r.amt, 4)}</td><td>${esc(r.pay || '-')}</td><td>${fmtP(r.price)}</td><td>${num(r.yld) ? `${r.yld.toFixed(2)}%` : '-'}</td></tr>`)
        .join('')}</tbody></table></div>`;
}

/* ---------- 季節性 ---------- */
function tabSeason(st) {
    const S = A.seasonality(st.daily.length ? st.daily : st.rows);
    if (!S || !S.series.length) return `<p class="pk-note">${t('資料不足，無法分析季節性')}</p>`;
    const best = S.months.filter((m) => m.total).reduce((a, b) => (b.avg > a.avg ? b : a), { avg: -Infinity });
    const worst = S.months.filter((m) => m.total).reduce((a, b) => (b.avg < a.avg ? b : a), { avg: Infinity });
    const strong = S.months.filter((m) => m.strong);
    const mtxt = (m) => `${m.m}${t('月')}（${fmtPct(m.avg, 1)}，${m.total} ${t('年中')} ${m.avg >= 0 ? m.pos : m.total - m.pos} ${t('年')}${m.avg >= 0 ? t('收紅') : t('收黑')}）`;
    const summary = strong.length
        ? `${t('近 5 年呈現明顯季節性：')}${strong.map(mtxt).join('、')}`
        : best.total
          ? `${t('近 5 年無明顯季節性規律（沒有單月命中率達 80%）。相對較強：')}${mtxt(best)}；${t('相對較弱：')}${mtxt(worst)}`
          : t('資料不足');
    const cell = (v) => (v == null ? '<td>-</td>' : `<td class="${dirClass(v)}" style="background:${v > 0 ? `rgba(238,51,51,${Math.min(0.35, Math.abs(v) / 25)})` : `rgba(1,170,0,${Math.min(0.35, Math.abs(v) / 25)})`}">${v.toFixed(1)}</td>`);
    return `<div class="pk-sec"><div class="pd-years">${S.series
        .map((x) => `<span style="--c:${x.color}"><i></i>${x.year}${x.current ? t('（今年）') : ''} <b class="${dirClass(x.final)}">${fmtPct(x.final, 1)}</b></span>`)
        .join('')}</div></div>
    ${chartBox(st, 'season', (w) => seasonSvg(S, w, 220), t('年初至今累計報酬（近 5 年 + 今年）'))}
    <div class="pk-sec"><p class="pk-note" style="font-size:13px">${summary}</p></div>
    <div class="pk-sec" style="overflow:auto"><table class="pk-tbl pd-heat"><thead><tr><th>${t('月份')}</th>${S.years.map((y) => `<th>${y}</th>`).join('')}<th>${t('平均')}</th><th>${t('勝率')}</th></tr></thead><tbody>${S.months
        .map(
            (m) =>
                `<tr${m.strong ? ' class="strong"' : ''}><td>${m.m}${t('月')}${m.strong ? ' ⭐' : ''}</td>${S.years.map((y) => cell(m.byYear[y])).join('')}${cell(m.total ? m.avg : null)}<td>${m.total ? `${m.pos}/${m.total}` : '-'}</td></tr>`,
        )
        .join('')}</tbody></table><p class="pk-note">${S.range}　${t('⭐ = 5 年中至少 4 年同方向且平均漲跌超過 1.5%')}</p></div>`;
}
function seasonSvg(S, w, h) {
    const all = S.series.flatMap((x) => x.pts.map((p) => p[1]));
    const max = Math.max(5, ...all) * 1.08,
        min = Math.min(-5, ...all) * 1.08;
    const L = 6,
        R = 44,
        T = 8,
        B = 18;
    const X = (d) => L + ((d - 1) / 365) * (w - L - R);
    const Y = (v) => T + ((max - v) / (max - min)) * (h - T - B);
    const C = colors();
    let o = `<svg width="${w}" height="${h}"><line x1="${L}" x2="${w - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="${C.text}" opacity=".5"/>`;
    for (let m = 1; m <= 12; m++) {
        const x = X(new Date(Date.UTC(2021, m - 1, 1)).getTime() / 864e5 - new Date(Date.UTC(2021, 0, 1)).getTime() / 864e5 + 1);
        if (m % 2 === 1) o += `<text x="${x.toFixed(1)}" y="${h - 4}" font-size="10" fill="${C.text}">${m}${t('月')}</text>`;
        o += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T}" y2="${h - B}" stroke="${C.grid}"/>`;
    }
    for (const x of S.series) {
        o += `<polyline points="${x.pts.map(([d, v]) => `${X(d).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="${x.color}" stroke-width="${x.current ? 2.6 : 1.4}" opacity="${x.current ? 1 : 0.8}"/>`;
        const [d, v] = x.pts.at(-1);
        o += `<text x="${Math.min(w - 2, X(d) + 3).toFixed(1)}" y="${(Y(v) + 4).toFixed(1)}" font-size="10" font-weight="700" fill="${x.color}">${x.year}</text>`;
    }
    o += `<text x="${w - 2}" y="${Y(max / 1.08) + 4}" text-anchor="end" font-size="10" fill="${C.text}">${(max / 1.08).toFixed(0)}%</text><text x="${w - 2}" y="${Y(min / 1.08) + 4}" text-anchor="end" font-size="10" fill="${C.text}">${(min / 1.08).toFixed(0)}%</text>`;
    return o + '</svg>';
}

// 交易 / 策略存檔後，開著的詳情頁跟著更新
store.on((id) => {
    if (!cur || (id && id !== cur.s.id)) return;
    const s = store.get(cur.s.id);
    if (!s || s._busy) return;
    cur.s = s;
    const hd = cur.wrap.querySelector('.pd-hd');
    if (hd) {
        const tmp = document.createElement('div');
        tmp.innerHTML = header(cur);
        hd.replaceWith(tmp.firstElementChild);
    }
    if (cur.tab === 'hold' || cur.tab === 'policy') renderTab(cur);
});
