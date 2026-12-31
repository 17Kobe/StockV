/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 自訂策略（custom method）的條件樹：格式定義、驗證、逐週評估。
// 純函式、只解讀 JSON（不用 eval / new Function），worker 與畫面共用。
//
// rule 格式（v:1）：
//   { v: 1, all: [ 條件 | 群組, ... ] }      群組 = { all: [...] } 或 { any: [...] }，畫面最多開放兩層
//   條件 = { left: 運算元, op, right: 運算元 | 數字 | [下限, 上限], within?: N, consecutive?: N }
//   運算元 = { ind: 'KD.K' } | { ind: 'MA', n: 20 } | 數字
//
// 週線序列一律以 weekly 的 index 對齊（KD / RSI 依日期對應，沒有值的週為 null）。

export const RULE_VERSION = 1;

/** 可用指標：key → 中文名稱（畫面用 t() 翻譯）、是否需要週數參數 */
export const INDICATORS = [
    { key: 'PRICE.close', label: '週收盤' },
    { key: 'PRICE.high', label: '週最高' },
    { key: 'PRICE.low', label: '週最低' },
    { key: 'KD.K', label: '週K' },
    { key: 'KD.D', label: '週D' },
    { key: 'KD.J', label: '週J' },
    { key: 'RSI', label: '週RSI' },
    { key: 'MA', label: '均線', param: 'n', defaultN: 20 },
    { key: 'BB.upper', label: '布林上軌' },
    { key: 'BB.mid', label: '布林中軌' },
    { key: 'BB.lower', label: '布林下軌' },
];
const IND_KEYS = new Set(INDICATORS.map((d) => d.key));

/** 比較方式 */
export const OPERATORS = [
    { key: '>', label: '大於' },
    { key: '<', label: '小於' },
    { key: '>=', label: '大於等於' },
    { key: '<=', label: '小於等於' },
    { key: 'cross_up', label: '向上穿越' },
    { key: 'cross_down', label: '向下穿越' },
    { key: 'between', label: '介於' },
    { key: 'turn_up', label: '往上轉折', unary: true },
    { key: 'turn_down', label: '往下轉折', unary: true },
];
const OP_KEYS = new Set(OPERATORS.map((o) => o.key));
const UNARY = new Set(OPERATORS.filter((o) => o.unary).map((o) => o.key));

export const BUY_LEVELS = ['buy', 'small_buy'];
export const SELL_LEVELS = ['sell', 'small_sell', 'big_sell'];

const MAX_DEPTH = 3; // 根節點 + 兩層群組
const MAX_NODES = 40;
const MAX_WINDOW = 52;
const MAX_MA = 260;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isGroup = (node) => !!node && typeof node === 'object' && (Array.isArray(node.all) || Array.isArray(node.any));

/**
 * 檢查 rule 是否合法（安全邊界：只接受白名單內的指標與比較方式）
 * @returns {string[]} 錯誤訊息，空陣列代表合法
 */
const fillParams = (s, p) => s.replace(/\{(\w+)\}/g, (m, k) => p?.[k] ?? m);

// tr：翻譯函式（畫面上顯示時傳 t）；Worker 只看有沒有錯誤，用預設值即可
export function validateRule(rule, tr = fillParams) {
    const errors = [];
    let nodes = 0;
    const fail = (key, params) => errors.push(tr(key, params));
    const operand = (o, where) => {
        if (isNum(o)) return;
        if (!o || typeof o !== 'object' || !IND_KEYS.has(o.ind)) {
            fail('{where}：不支援的指標', { where });
            return;
        }
        if (o.ind === 'MA' && !(Number.isInteger(o.n) && o.n >= 2 && o.n <= MAX_MA)) fail('{where}：均線週數需為 2～{max}', { where, max: MAX_MA });
    };
    const walk = (node, depth, where) => {
        if (++nodes > MAX_NODES) {
            if (nodes === MAX_NODES + 1) fail('條件太多（最多 {max} 個）', { max: MAX_NODES });
            return;
        }
        if (isGroup(node)) {
            if (depth >= MAX_DEPTH) fail('{where}：群組最多兩層', { where });
            const list = node.all || node.any;
            if (list.length === 0) fail('{where}：群組沒有條件', { where });
            list.forEach((c, i) => walk(c, depth + 1, `${where}.${i + 1}`));
            return;
        }
        if (!node || typeof node !== 'object' || !OP_KEYS.has(node.op)) {
            fail('{where}：不支援的比較方式', { where });
            return;
        }
        operand(node.left, tr('{where} 左邊', { where }));
        if (node.op === 'between') {
            if (!Array.isArray(node.right) || node.right.length !== 2 || !node.right.every(isNum)) fail('{where}：介於需要兩個數字', { where });
        } else if (!UNARY.has(node.op)) operand(node.right, tr('{where} 右邊', { where }));
        for (const k of ['within', 'consecutive']) {
            if (node[k] != null && !(Number.isInteger(node[k]) && node[k] >= 1 && node[k] <= MAX_WINDOW)) fail('{where}：{k} 需為 1～{max}', { where, k, max: MAX_WINDOW });
        }
    };
    if (!rule || typeof rule !== 'object') return [tr('rule 不是物件')];
    if (rule.v != null && rule.v !== RULE_VERSION) fail('不支援的 rule 版本 {v}', { v: rule.v });
    if (!isGroup(rule)) return [...errors, tr('最外層需為 all 或 any')];
    walk(rule, 1, tr('條件'));
    return errors;
}

/** 舊版 rule 升級（目前只有 v1，預留給未來改格式） */
export function migrateRule(rule) {
    if (!rule || typeof rule !== 'object') return rule;
    if (rule.v == null) return { ...rule, v: RULE_VERSION };
    return rule;
}

/**
 * 建立週線序列（以 weekly index 對齊），指標序列以 key 快取（例如 "MA|20"）
 * @param {Array} weekly [[date, o, h, l, c, v], ...]
 * @param {Array} weeklyKdj [[date, k, d, j], ...]
 * @param {Array} weeklyRsi [[date, rsi], ...]
 */
export function buildSeries(weekly, weeklyKdj = [], weeklyRsi = []) {
    const n = weekly?.length || 0;
    const kdByDate = new Map((weeklyKdj || []).map((r) => [r[0], r]));
    const rsiByDate = new Map((weeklyRsi || []).map((r) => [r[0], r[1]]));
    const col = (fn) => Array.from({ length: n }, (_, i) => fn(weekly[i]));
    const val = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
    const cache = new Map();
    cache.set('PRICE.close', col((w) => val(w[4])));
    cache.set('PRICE.high', col((w) => val(w[2])));
    cache.set('PRICE.low', col((w) => val(w[3])));
    cache.set('KD.K', col((w) => val(kdByDate.get(w[0])?.[1])));
    cache.set('KD.D', col((w) => val(kdByDate.get(w[0])?.[2])));
    cache.set('KD.J', col((w) => val(kdByDate.get(w[0])?.[3])));
    cache.set('RSI', col((w) => val(rsiByDate.get(w[0]))));
    const close = cache.get('PRICE.close');

    const sma = (period) => {
        const out = new Array(n).fill(null);
        let sum = 0;
        let cnt = 0;
        for (let i = 0; i < n; i++) {
            sum += close[i] ?? 0;
            cnt += close[i] == null ? 0 : 1;
            if (i >= period) {
                sum -= close[i - period] ?? 0;
                cnt -= close[i - period] == null ? 0 : 1;
            }
            if (i >= period - 1 && cnt === period) out[i] = sum / period;
        }
        return out;
    };
    const bollinger = () => {
        const mid = sma(20);
        const upper = new Array(n).fill(null);
        const lower = new Array(n).fill(null);
        for (let i = 19; i < n; i++) {
            if (mid[i] == null) continue;
            let v = 0;
            for (let j = i - 19; j <= i; j++) v += (close[j] - mid[i]) ** 2;
            const sd = Math.sqrt(v / 20);
            upper[i] = mid[i] + 2 * sd;
            lower[i] = mid[i] - 2 * sd;
        }
        cache.set('BB.mid', mid);
        cache.set('BB.upper', upper);
        cache.set('BB.lower', lower);
    };

    return {
        length: n,
        date: (i) => weekly[i]?.[0],
        /** 取得指標序列（MA 依週數快取） */
        get(ind, nParam) {
            const key = ind === 'MA' ? `MA|${nParam}` : ind;
            if (!cache.has(key)) {
                if (ind === 'MA') cache.set(key, sma(nParam));
                else if (ind.startsWith('BB.')) bollinger();
            }
            return cache.get(key) || null;
        },
    };
}

const opValue = (series, o, i) => {
    if (isNum(o)) return o;
    if (i < 0) return null;
    const arr = series.get(o.ind, o.n);
    return arr ? arr[i] ?? null : null;
};
const fmt = (v) => (v == null ? '-' : Math.abs(v) >= 1000 ? String(Math.round(v)) : String(Math.round(v * 100) / 100));
const opName = (o) => (isNum(o) ? fmt(o) : o.ind === 'MA' ? `MA${o.n}` : o.ind);

/** 單一條件在第 i 週是否成立（不含 within / consecutive） */
function testCond(c, series, i) {
    const L = (k) => opValue(series, c.left, i - k);
    const R = (k) => opValue(series, c.right, i - k);
    const l0 = L(0);
    if (l0 == null) return false;
    switch (c.op) {
        case '>':
        case '<':
        case '>=':
        case '<=': {
            const r0 = R(0);
            if (r0 == null) return false;
            return c.op === '>' ? l0 > r0 : c.op === '<' ? l0 < r0 : c.op === '>=' ? l0 >= r0 : l0 <= r0;
        }
        case 'between': {
            const [a, b] = c.right;
            return l0 >= Math.min(a, b) && l0 <= Math.max(a, b);
        }
        case 'cross_up':
        case 'cross_down': {
            const l1 = L(1);
            const r0 = R(0);
            const r1 = R(1);
            if (l1 == null || r0 == null || r1 == null) return false;
            return c.op === 'cross_up' ? l1 <= r1 && l0 > r0 : l1 >= r1 && l0 < r0;
        }
        case 'turn_up':
        case 'turn_down': {
            const l1 = L(1);
            const l2 = L(2);
            if (l1 == null || l2 == null) return false;
            return c.op === 'turn_up' ? l1 <= l2 && l0 > l1 : l1 >= l2 && l0 < l1;
        }
        default:
            return false;
    }
}

/**
 * 評估 rule 在第 i 週是否成立
 * @returns {{ hit: boolean, reason: string[] }} reason 為成立條件的文字說明（例如「KD.K 18.2 cross_up KD.D 16.5」）
 */
export function evalRule(rule, series, i) {
    const reason = [];
    const visit = (node) => {
        if (isGroup(node)) {
            if (node.all) return node.all.every(visit);
            return node.any.some(visit);
        }
        let ok;
        if (node.consecutive > 1) {
            ok = true;
            for (let k = 0; k < node.consecutive && ok; k++) ok = i - k >= 0 && testCond(node, series, i - k);
        } else if (node.within > 1) {
            ok = false;
            for (let k = 0; k < node.within && !ok; k++) ok = i - k >= 0 && testCond(node, series, i - k);
        } else ok = testCond(node, series, i);
        if (ok) {
            const left = `${opName(node.left)} ${fmt(opValue(series, node.left, i))}`;
            const right =
                node.op === 'between'
                    ? `${fmt(node.right[0])}~${fmt(node.right[1])}`
                    : UNARY.has(node.op)
                      ? ''
                      : ` ${opName(node.right)}${isNum(node.right) ? '' : ` ${fmt(opValue(series, node.right, i))}`}`;
            const mod = node.consecutive > 1 ? ` (連續 ${node.consecutive} 週)` : node.within > 1 ? ` (${node.within} 週內)` : '';
            reason.push(`${left} ${node.op}${right}${mod}`);
        }
        return ok;
    };
    const hit = !!rule && isGroup(rule) && visit(rule);
    return { hit, reason: hit ? reason : [] };
}

/**
 * 既有 method 轉成等價（或近似）的 rule，給「複製成自訂」用。
 * exact=false 代表語意只是近似（既有 method 帶有狀態，例如黃金交叉需先出現 K<D 才會重新準備）。
 * @returns {{ rule, level, exact } | null} 不支援轉換時回傳 null
 */
export function methodToRule(item) {
    const lim = Number(item?.limit);
    const c = (left, op, right) => ({ left, op, right });
    const K = { ind: 'KD.K' };
    const D = { ind: 'KD.D' };
    const RSI = { ind: 'RSI' };
    const CLOSE = { ind: 'PRICE.close' };
    const wrap = (all, level, exact) => ({ rule: { v: RULE_VERSION, all }, level, exact });
    switch (item?.method) {
        case 'kd_gold':
            return wrap([c(K, 'cross_up', D), c(K, '<=', lim)], 'buy', false);
        case 'kd_dead':
            return wrap([c(K, 'cross_down', D), c(K, '>=', lim)], 'sell', false);
        case 'kd_turn_up':
            return wrap([{ left: K, op: 'turn_up' }, c(K, '<=', lim)], 'small_buy', false);
        case 'kd_turn_down':
            return wrap([{ left: K, op: 'turn_down' }, c(K, '>=', lim)], 'small_sell', false);
        case 'rsi_over_sold':
            return wrap([c(RSI, '<=', lim)], 'buy', true);
        case 'rsi_over_bought':
            return wrap([c(RSI, '>=', lim)], 'sell', true);
        case 'ma_cross_up':
            return wrap([c(CLOSE, 'cross_up', { ind: 'MA', n: lim || 20 })], 'buy', true);
        case 'ma_cross_down':
            return wrap([c(CLOSE, 'cross_down', { ind: 'MA', n: lim || 20 })], 'sell', true);
        default:
            return null;
    }
}
