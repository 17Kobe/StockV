/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 預算的資料（移植 iKDx budget-store.js）：
//  - 預算清單：{ id, name, amount, category, dayOfMonth, startMonth, endMonth, date（MM-DD）, multiplier, order }
//    category：fixedIncome 週期性收入 / oneTimeIncome 一次性收入 / fixedExpense 週期性支出 / oneTimeExpense 一次性支出
//  - 月薪列（id = SALARY_ID）：永遠存在的週期性收入，不能刪除 / 改名 / 換類型 / 設倍數，只能改金額與每月幾日發。
//    收入項目設了倍數（multiplier）時，金額 = 月薪列的金額 × 倍數，月薪列一改就跟著重算
// 存在目前身份資料庫（預設 stockv-picks，見 site/profiles.js）的 meta store（key：budget；budgetSalary 是舊版獨立的月薪基準，init 時一次性併入月薪列），不用升級 IndexedDB 版本。
import { getFromDb, putToDb } from './libs/idb-lib.js';
import { t } from './util.js';
import * as T from './sync-track.js';

export const CAT = { FI: 'fixedIncome', FE: 'fixedExpense', OI: 'oneTimeIncome', OE: 'oneTimeExpense' };
const KEY = { list: 'budget', salary: 'budgetSalary' };
export const SALARY_ID = 'default::fixed_income_salary';
// 跨裝置同步的欄位：整個項目（id 在同步的 key 裡，syncAt 是同步用的時間戳）
const syncProject = ({ id, syncAt, ...rest }) => rest;

let items = [];
let loaded = null;
const listeners = new Set();

export const on = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach((fn) => fn());
const clone = (v) => JSON.parse(JSON.stringify(v));
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const pad = (n) => String(n).padStart(2, '0');

export const isIncome = (it) => it.category === CAT.FI || it.category === CAT.OI;
export const isOneTime = (it) => it.category === CAT.OI || it.category === CAT.OE;
export const isSalary = (it) => it.id === SALARY_ID;
// syncAt 0 = 預設資料：沒被改過就不同步，會被雲端的月薪取代
const salaryItem = (amount) => ({ id: SALARY_ID, syncAt: 0, name: t('月薪'), amount, category: CAT.FI, dayOfMonth: 5, startMonth: '', endMonth: '', date: '', order: 0 });

/**
 * 載入狀態：loading / ready / error（IndexedDB 讀取失敗）。沒有 ready 之前不准寫入——
 * 以前讀取失敗被 .catch(() => null) 當成「沒有資料」，init 會補一列月薪然後立刻 flush，把既有預算整份蓋成只剩月薪
 */
let state = 'loading';
let loadError = null;
export const status = () => state;
export const lastError = () => loadError;
function assertReady(op) {
    if (state !== 'ready') throw new Error(t('預算資料尚未成功載入（狀態：{state}），已拒絕「{op}」以免覆蓋 IndexedDB 內既有資料；請重新整理頁面後再試', { state, op }));
}
// 手機沒有 DevTools：載入的開始 / 成功 / 失敗寫進 dbg.js 的紀錄（網址改成 ?dbg 可看到上一次的紀錄）。沒開頭沒結尾 = 讀取卡住
const dbg = (msg) => window.Dbg?.ev(`[budget] ${msg}`);
async function readMeta(key) {
    try {
        return await getFromDb('meta', key);
    } catch (e) {
        throw new Error(t('讀取 IndexedDB meta/{key} 失敗：{msg}', { key, msg: e?.message ?? e }), { cause: e });
    }
}

export function init() {
    if (loaded) return loaded;
    state = 'loading';
    loadError = null;
    const t0 = performance.now();
    dbg('init 開始讀取');
    loaded = (async () => {
        let l, s;
        try {
            await T.load();
            [l, s] = await Promise.all([KEY.list, KEY.salary].map(readMeta));
            if (l !== undefined && !Array.isArray(l?.list)) throw new Error(t('IndexedDB meta/{key} 的資料格式不正確（{field} 應為 {type}，收到 {got}）', { key: KEY.list, field: 'list', type: 'array', got: typeof l?.list }));
        } catch (e) {
            state = 'error';
            loadError = e;
            dbg(`init 失敗（${Math.round(performance.now() - t0)}ms）：${e.message}${e.cause ? ` / cause=${e.cause.name}: ${e.cause.message}` : ''}`);
            loaded = null; // 讓重新載入可以再呼叫 init()
            emit();
            throw e;
        }
        items = l?.list ?? [];
        state = 'ready';
        dbg(`init 完成（${Math.round(performance.now() - t0)}ms，items=${items.length}）`);
        // 月薪列一定要有；舊版獨立的月薪基準（>0）一次性併入月薪列後歸零，倍數項目當時就是用它算的，金額不變
        const legacy = Number(s?.value) || 0;
        const row = get(SALARY_ID);
        if (!row) items.push(salaryItem(legacy));
        else if (legacy > 0) row.amount = legacy;
        T.prime('budget', items, syncProject); // 要在下面第一個 await 之前：之後的 save() 才有基準可比
        if (!row || legacy > 0) {
            await Promise.all([flush(), putToDb('meta', { key: KEY.salary, value: 0 }).catch((e) => console.error('[budget] 舊月薪基準歸零失敗', e))]);
        }
        emit();
    })();
    return loaded;
}

/* ---------- 讀取 ---------- */
export const incomeList = () => items.filter(isIncome).sort(byOrder);
export const expenseList = () => items.filter((x) => !isIncome(x)).sort(byOrder);
export const get = (id) => items.find((x) => String(x.id) === String(id));
/** 月薪 = 月薪列的金額（倍數項目的計算基準） */
export const getSalary = () => Number(get(SALARY_ID)?.amount) || 0;

/** 週期性項目在 fromMonth ~ 12 月之間有幾個月落在 [startMonth, endMonth]（YYYY-MM）內 */
function monthsIn(it, year, fromMonth) {
    let n = 0;
    for (let m = fromMonth; m <= 12; m++) {
        const s = `${year}-${pad(m)}`;
        if ((!it.startMonth || s >= it.startMonth) && (!it.endMonth || s <= it.endMonth)) n++;
    }
    return n;
}

/**
 * 年度預估（iKDx budgetAllDetail / budgetToYearEnd）
 * @param {boolean} rest true = 今年餘期（本月 ~ 12 月、一次性只算今天以後）；false = 全年
 */
export function detail(rest = false) {
    const now = new Date();
    const year = now.getFullYear();
    const from = rest ? now.getMonth() + 1 : 1;
    const today = `${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const out = { fi: [], fe: [], oi: [], oe: [], fiT: 0, feT: 0, oiT: 0, oeT: 0, periodLabel: t('{m}月 ~ 12月', { m: from }) };
    for (const it of items) {
        const amt = Number(it.amount) || 0;
        if (!amt) continue;
        const name = it.name || t('未命名');
        if (!isOneTime(it)) {
            const months = monthsIn(it, year, from);
            if (!months) continue;
            const k = isIncome(it) ? 'fi' : 'fe';
            out[k].push({ name, amount: amt, months, subtotal: amt * months });
            out[`${k}T`] += amt * months;
        } else {
            // 日期支援 MM-DD 與 YYYY-MM-DD
            if (rest && it.date) {
                const d = it.date.length <= 5 ? it.date : it.date.slice(5);
                if ((it.date.length > 5 && it.date.slice(0, 4) !== String(year)) || d < today) continue;
            }
            const k = isIncome(it) ? 'oi' : 'oe';
            out[k].push({ name, amount: amt, date: it.date || '' });
            out[`${k}T`] += amt;
        }
    }
    out.income = out.fiT + out.oiT;
    out.expense = out.feT + out.oeT;
    out.net = out.income - out.expense;
    return out;
}

/* ---------- 存檔 ---------- */
let saveT = 0;
function save() {
    T.detectAll('budget', items, syncProject); // 新增 / 修改 / 刪除都在這裡蓋 syncAt 或記墓碑
    clearTimeout(saveT);
    saveT = setTimeout(flush, 300);
    emit();
}
export function flush() {
    clearTimeout(saveT);
    saveT = 0;
    return putToDb('meta', { key: KEY.list, list: clone(items) }).catch((e) => console.error('[budget] 存檔失敗', e));
}
addEventListener('pagehide', () => saveT && flush());
document.addEventListener('visibilitychange', () => document.hidden && saveT && flush());
// 切換身份前：等延遲存檔寫完，失敗就丟出錯誤取消切換（並重新排回延遲存檔）
window.Profiles?.beforeSwitch(() => {
    if (!saveT) return;
    clearTimeout(saveT);
    saveT = 0;
    return putToDb('meta', { key: KEY.list, list: clone(items) }).catch((e) => {
        saveT = setTimeout(flush, 300);
        throw e;
    });
});

/* ---------- 修改 ---------- */
/** 新增項目：預設為一次性、日期今天（同 iKDx addBudgetItem） */
export function add(income) {
    assertReady('新增');
    const d = new Date();
    const same = income ? incomeList() : expenseList();
    const item = {
        id: `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        amount: 0,
        category: income ? CAT.OI : CAT.OE,
        dayOfMonth: 0,
        startMonth: '',
        endMonth: '',
        date: `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
        order: (same.at(-1)?.order ?? 0) + 1000,
    };
    items.push(item);
    save();
    return item;
}
/** 有倍數的項目金額 = 月薪 × 倍數 */
function recalcMultiples() {
    const s = getSalary();
    for (const it of items) if (it.multiplier > 0) it.amount = Math.round(s * it.multiplier);
}
export function update(id, patch) {
    assertReady('修改');
    const it = get(id);
    if (!it) return;
    if (!Object.keys(patch).some((k) => patch[k] !== it[k])) return;
    if (isSalary(it)) {
        const bad = ['name', 'category'].filter((k) => k in patch && patch[k] !== it[k]);
        if (bad.length || patch.multiplier > 0) throw new Error(`update: 月薪列只能修改金額與每月幾日發（收到不允許的修改：${bad.join(', ') || 'multiplier'}）`);
    }
    const amountChanged = isSalary(it) && 'amount' in patch && patch.amount !== it.amount;
    Object.assign(it, patch);
    if (amountChanged) recalcMultiples();
    save();
}
export function remove(id) {
    assertReady('刪除');
    const i = items.findIndex((x) => String(x.id) === String(id));
    if (i < 0) return;
    if (isSalary(items[i])) throw new Error('remove: 月薪列不能刪除（只能修改金額與每月幾日發）');
    items.splice(i, 1);
    save();
}
/** 拖曳排序後：依 ids 的順序重新給 order（收入、支出各自一組） */
export function reorder(ids) {
    assertReady('排序');
    ids.forEach((id, i) => {
        const it = get(id);
        if (it) it.order = (i + 1) * 1000;
    });
    save();
}
/**
 * 用預設預算清單整個取代目前的預算（iKDx loadDefaultBudgetList）
 * @param {{monthlyIncome:number, monthlyExpenses?:any[], oneTimeIncome?:any[], oneTimeExpenses?:any[]}} data default_budget_list_*.json
 * @returns {Promise<number>} 載入的項目數
 */
export async function loadDefault(data) {
    if (!data || typeof data !== 'object') throw new Error(`loadDefault: 預算清單格式錯誤（收到 ${typeof data}）`);
    await init();
    assertReady('載入預設預算');
    const base = Number(data.monthlyIncome) || 0;
    const md = (x) => `${pad(x.month || 1)}-${pad(x.day || 1)}`;
    let order = 1000;
    const mk = (x) => ({ dayOfMonth: 0, startMonth: '', endMonth: '', date: '', order: (order += 1000), ...x });
    const list = [salaryItem(base)];
    (data.oneTimeIncome || []).forEach((x, i) =>
        list.push(mk({ id: x.id || `bd_oi${i}`, name: x.name, multiplier: x.multiplier || 0, amount: Math.round(base * (x.multiplier || 0)), category: CAT.OI, date: md(x) })),
    );
    (data.monthlyExpenses || []).forEach((x, i) => list.push(mk({ id: x.id || `bd_fe${i}`, name: x.name, amount: x.amount || 0, category: CAT.FE, dayOfMonth: 5 })));
    (data.oneTimeExpenses || []).forEach((x, i) => list.push(mk({ id: x.id || `bd_oe${i}`, name: x.name, amount: x.amount || 0, category: CAT.OE, date: md(x) })));
    items = list;
    T.detectAll('budget', items, syncProject);
    clearTimeout(saveT);
    saveT = 0;
    await putToDb('meta', { key: KEY.list, list: clone(items) });
    emit();
    return items.length;
}

/** 跨裝置同步的轉接器（sync-track.js 的 applyRemote / collect 用）：遠端資料直接取代本機同 id 的項目，全部套完後走一次 save() 存檔並通知畫面 */
export const syncAdapter = {
    kind: 'budget',
    project: syncProject,
    items: () => items,
    get: (id) => get(id),
    upsert(id, d, syncAt) {
        const next = { ...d, id, syncAt };
        const i = items.findIndex((x) => String(x.id) === String(id));
        if (i >= 0) items[i] = next;
        else items.push(next);
        return next;
    },
    persist: async () => {},
    remove(id) {
        items = items.filter((x) => String(x.id) !== String(id));
    },
    commit() {
        save();
    },
};
