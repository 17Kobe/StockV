// 個股頁共用的小工具：格式化、徽章、名稱 / logo、提示、對話框外殼
import { getStockLogoSvg } from './libs/stock-logos.js';
import { stockNameLineBreaks } from './libs/stock-name-line-breaks.js';
import { isUS, isSettlementTime } from './data.js';

export const t = (s, p) => (window.I18n ? I18n.t(s, p) : s);
export const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const LS = {
    get(k, d) {
        try {
            const v = localStorage.getItem(k);
            return v == null ? d : JSON.parse(v);
        } catch (e) {
            return d;
        }
    },
    set(k, v) {
        try {
            localStorage.setItem(k, JSON.stringify(v));
        } catch (e) {}
    },
};

export const pickRoot = () => document.getElementById('picks');
export const isDark = () => pickRoot()?.dataset.theme === 'dark';
// 和全球市場共用「紅漲綠跌 / 綠漲紅跌」設定（app.js 存在 localStorage 的 redUp）
export const redUp = () => LS.get('redUp', true) !== false;

export const num = (v) => typeof v === 'number' && isFinite(v);
export function fmtNum(v, d = 2) {
    if (!num(v)) return '-';
    return v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d });
}
// 股價：整數部分正常大小、小數縮小（iKDx DecimalText）。整數位數多時不顯示小數
export function priceHtml(v) {
    if (!num(v)) return '-';
    const d = Math.abs(v) >= 1000 ? 0 : 2;
    let s = v.toFixed(d);
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    const [i, f] = s.split('.');
    return `${i}${f ? `<small>.${f}</small>` : ''}`;
}
export const fmtPct = (v, d = 2) => (num(v) ? `${v > 0 ? '+' : ''}${v.toFixed(d)}%` : '-');
export const dirClass = (v) => (num(v) && v > 0 ? 'pk-up' : num(v) && v < 0 ? 'pk-dn' : '');

const WD = ['日', '一', '二', '三', '四', '五', '六'];
export function ymd(s) {
    const d = String(s || '').replace(/\D/g, '');
    return d.length >= 8 ? new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)) : null;
}
export function fmtDay(s) {
    const d = ymd(s);
    return d ? `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}(${WD[d.getDay()]})` : '';
}
export const fmtYmd = (s) => {
    const d = String(s || '').replace(/\D/g, '');
    return d.length >= 8 ? `${d.slice(0, 4)}/${d.slice(4, 6)}/${d.slice(6, 8)}` : String(s || '');
};
// 盤中顯示 HH:MM，收盤後顯示 MM/DD(週)（iKDx StockName.formatDate）
export function fmtPriceDate(s) {
    if (!s.lastPriceDate) return '';
    const tm = s.lastPriceTime;
    // lastPriceTime 已是本地時間，是否收盤看 lastPriceFinal（舊資料沒有這個欄位時才退回用市場時間判斷）
    if (tm && (s.lastPriceFinal === undefined ? !isSettlementTime(s.type, tm) : !s.lastPriceFinal)) return tm.slice(0, 5);
    return fmtDay(s.lastPriceDate);
}
export function fmtMoney(v) {
    if (!num(v)) return '-';
    const sign = v >= 0 ? '+' : '-';
    const a = Math.abs(v);
    return a >= 10000 ? `${sign}$${(a / 10000).toFixed(1)}萬` : `${sign}$${Math.round(a).toLocaleString('en-US')}`;
}

// 買賣訊號徽章樣式（iKDx useSignalBadge.getSignalBadgeClass）
export function signalClass(b) {
    if (!b) return '';
    if (b.includes('取消')) return b.includes('買') ? 'signal-cancel-buy' : b.includes('賣') ? 'signal-cancel-sell' : 'signal-cancel';
    if (b.includes('買')) return !b.startsWith('準') ? 'signal-buy' : b.startsWith('準小買') ? 'signal-pre-small-buy' : 'signal-pre-buy';
    if (b.includes('賣')) return !b.startsWith('準') ? 'signal-sell' : b.startsWith('準小賣') ? 'signal-pre-small-sell' : 'signal-pre-sell';
    return '';
}
// 確定訊號的動畫與圖示（iKDx useSignalBadge.getSignalBadgeInfo）：
// 買→左右搖、大買→傾斜擺動、賣 / 大賣→上下彈跳；小買 🔪、大賣 🌾；準系列與取消不動
export function signalAnim(b) {
    if (!b || b.includes('取消') || b.startsWith('準')) return { cls: '', icon: '' };
    if (b.includes('買')) return { cls: b.startsWith('大') ? 'shake-tilt' : 'shake-base', icon: b.includes('小買') ? '🔪' : '' };
    if (b.includes('賣')) return { cls: 'shake-sell', icon: b.includes('大賣') ? '🌾' : '' };
    return { cls: '', icon: '' };
}
// 卡片 / 列表共用的訊號徽章 <span>：base 為版面 class（pk-sig / wl-sig），attrs 為 data 屬性
export function signalBadgeHtml(b, base, attrs) {
    const a = signalAnim(b);
    return `<span class="${base} ${signalClass(b)}${a.cls ? ` ${a.cls}` : ''}" ${attrs}>${a.icon ? `<i class="sig-ico">${a.icon}</i>` : ''}${esc(b)}</span>`;
}
export const OP = {
    long: { text: '存', cls: 'op-long', label: '長存' },
    half: { text: '半', cls: 'op-half', label: '半存' },
    trade: { text: '差', cls: 'op-trade', label: '賺差' },
    none: { text: '無', cls: 'op-none', label: '無' },
};
export const opOf = (s) => OP[s.policy?.settings?.operationType || 'none'] || OP.none;

export function nameClass(type) {
    if (isUS(type)) return 'us';
    if (type === 'fund') return 'fund';
    if (type === 'index' || type === 'currency') return 'idx';
    if (type === 'crypto') return 'crypto';
    return '';
}
// 純英文／數字的名稱不換行（超出以 … 截斷）；含中日韓字的名稱維持可換行
export const nameWrapClass = (name) => (/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(String(name)) ? '' : ' en');
export function nameHtml(s) {
    const br = stockNameLineBreaks[s.id];
    const name = isUS(s.type) && s.type === 'us_etf' ? s.id : s.name || s.id;
    if (br) return { html: br.split('\n').map((x) => `<span class="nt">${esc(x)}</span>`).join(''), cls: 'ml' };
    return { html: `<span class="nt">${esc(name)}</span>`, cls: [...name].length > 4 ? 'long' : '' };
}
export function logoHtml(s) {
    const svg = getStockLogoSvg(s.id, s.type, '', isDark());
    return svg ? `<span class="pk-logo">${svg}</span>` : '';
}
export const logoSvg = (id, type, text) => getStockLogoSvg(id, type, text, isDark()) || '';

// 指標標籤（EPS、本益比、ROE、殖利率）。ETF / 基金只顯示殖利率
export const METRICS = [
    { key: 'eps', label: 'EPS' },
    { key: 'peRatio', label: '本益比' },
    { key: 'roe', label: 'ROE', pct: true },
    { key: 'dividendYield', label: '殖利率', pct: true },
];
export const isETF = (s) => s.id?.startsWith('00') || s.type === 'us_etf' || s.type === 'fund';
export const metricVal = (s, k) => {
    const m = s.metric?.[k];
    const v = m && typeof m === 'object' ? m.value : m;
    return typeof v === 'string' ? parseFloat(v) : v;
};
export function metricsHtml(s) {
    if (['crypto', 'currency', 'index'].includes(s.type)) return '';
    const etf = isETF(s);
    return `<div class="pk-metrics">${METRICS.filter((m) => !etf || m.key === 'dividendYield')
        .map((m) => {
            const v = metricVal(s, m.key);
            const txt = num(v) ? `${v.toFixed(1)}${m.pct ? '<small>%</small>' : ''}` : '-';
            return `<button class="pk-mt ${m.key}${etf ? ' slot3' : ''}" data-act="metric" data-m="${m.key}"><span class="l">${m.label}</span><span class="v" data-fk="${esc(s.id)}|${m.key}" data-fv="${num(v) ? v : ''}">${txt}</span></button>`;
        })
        .join('')}</div>`;
}

/* ---------- 提示 ---------- */
let toastT = 0;
export function toast(msg) {
    let el = document.querySelector('.pk-toast');
    if (!el) {
        el = document.createElement('div');
        el.className = 'pk-toast';
        el.setAttribute('role', 'status');
        document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ---------- 對話框外殼：手機從底部滑出、電腦置中。回傳 { el, body, close } ---------- */
const stack = [];
export function openDialog({ title = '', html = '', foot = '', cls = '', onClose } = {}) {
    const wrap = document.createElement('div');
    wrap.className = `pk-dlg ${cls}`;
    const root = pickRoot();
    wrap.dataset.theme = root?.dataset.theme || 'dark';
    // 對話框掛在 body，配色變數要從 #picks 複製過來
    wrap.style.cssText = themeStyle();
    wrap.innerHTML = `<div class="bk"></div><div class="bx" role="dialog" aria-modal="true"><div class="pk-hd"><h3>${title}</h3></div><button class="xx" aria-label="${t('關閉')}">✕</button><div class="ct">${html}</div>${foot ? `<div class="ft">${foot}</div>` : ''}</div>`;
    document.body.appendChild(wrap);
    const d = {
        el: wrap,
        body: wrap.querySelector('.ct'),
        foot: wrap.querySelector('.ft'),
        close() {
            if (!wrap.isConnected) return;
            wrap.remove();
            const i = stack.indexOf(d);
            if (i >= 0) stack.splice(i, 1);
            onClose && onClose();
        },
        setTitle(h) {
            wrap.querySelector('.pk-hd h3').innerHTML = h;
        },
    };
    wrap.querySelector('.bk').onclick = d.close;
    wrap.querySelector('.xx').onclick = d.close;
    stack.push(d);
    return d;
}
const PK_VARS = [
    '--pk-up',
    '--pk-dn',
    '--pk-up-bg',
    '--pk-dn-bg',
    '--pk-card',
    '--pk-solid',
    '--pk-card-2',
    '--pk-text',
    '--pk-text-2',
    '--pk-text-3',
    '--pk-border',
    '--pk-panel',
    '--pk-input',
    '--pk-primary',
    '--pk-brand',
    '--pk-brand-t',
    '--num',
];
// 掛在 body 底下的視窗（對話框、個股詳情）用：把 #picks 目前的配色變數複製成 inline style
export function themeStyle() {
    const root = pickRoot();
    if (!root) return '';
    const cs = getComputedStyle(root);
    return PK_VARS.map((v) => `${v}:${cs.getPropertyValue(v)}`).join(';');
}
export const cssVar = (name) => (pickRoot() ? getComputedStyle(pickRoot()).getPropertyValue(name).trim() : '');
// 成交量：一萬以上用「萬」
export const fmtVol = (v) => (!num(v) || !v ? '-' : v >= 1e8 ? `${(v / 1e8).toFixed(1)}億` : v >= 1e4 ? `${(v / 1e4).toFixed(1)}萬` : String(Math.round(v)));
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && stack.length) {
        e.stopPropagation();
        stack.at(-1).close();
    }
});
export const closeAllDialogs = () => [...stack].forEach((d) => d.close());

export function confirmDialog(msg, { ok = '確定', danger = false } = {}) {
    return new Promise((resolve) => {
        let done = false;
        const d = openDialog({
            title: t('確認'),
            html: `<p style="margin:4px 0 8px;font-size:15px;line-height:1.6">${msg}</p>`,
            foot: `<button class="pk-btn" data-x="0">${t('取消')}</button><button class="pk-btn ${danger ? 'warn' : 'pri'}" data-x="1">${t(ok)}</button>`,
            onClose: () => !done && resolve(false),
        });
        d.foot.onclick = (e) => {
            const b = e.target.closest('[data-x]');
            if (!b) return;
            done = true;
            d.close();
            resolve(b.dataset.x === '1');
        };
    });
}
