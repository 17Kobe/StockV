/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 資產負債的資料（移植 iKDx asset-store.js，不含預算 / 收支）：
//  - 手動資產與負債清單：{ id, name, type, amount, isDebt, order, description }
//  - assetHistory：每天一筆手動資產 / 負債合計快照 [{ date, manualAssetTotal, liabilityTotal }]（走勢圖、歷年結算用）
//  - assetItemHistory：單一項目的金額變動記錄 { [id]: [{ id, timestamp, type, oldAmount, newAmount, delta, description }] }
// 都存在目前身份資料庫（預設 stockv-picks，見 site/profiles.js）的 meta store（key：assets / assetHistory / assetItemHistory），不用升級 IndexedDB 版本。
// 持股市值不存在這裡：由 profit-data.js 的目前持股即時算出，畫面上當成「自動資產」顯示。
import { getFromDb, putToDb } from './libs/idb-lib.js';
import { t } from './util.js';
import * as T from './sync-track.js';

const KEY = { list: 'assets', history: 'assetHistory', items: 'assetItemHistory' };
const MAX_ITEM_HISTORY = 200; // 每個項目最多保留的變動記錄（同 iKDx）
const MAX_UNDO = 10;
// 跨裝置同步的欄位：整個項目（id 在同步的 key 裡，syncAt 是同步用的時間戳）。assetHistory / assetItemHistory 是本機算出來的歷史，不同步（同 iKDx）
const syncProject = ({ id, syncAt, ...rest }) => rest;

let items = [];
let history = [];
let itemHistory = {};
let loaded = null;
const undoStack = [];
const redoStack = [];
const listeners = new Set();

export const on = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach((fn) => fn());

const pad = (n) => String(n).padStart(2, '0');
export function todayYmd(d = new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const nowStamp = (d = new Date()) => `${todayYmd(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const clone = (v) => JSON.parse(JSON.stringify(v));
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

/**
 * 載入狀態：loading（讀取中）/ ready / error（IndexedDB 讀取失敗）。
 * 沒有 ready 之前一律不准寫入：記憶體裡的 items 是空的，這時存檔會把 IndexedDB 裡既有的資產 / 負債 / 歷史整份蓋掉。
 * 讀取失敗不能當成「沒有資料」處理（以前 .catch(() => null) 就是這樣，使用者在空畫面按「新增」就會永久覆蓋）
 */
let state = 'loading';
let loadError = null;
export const status = () => state;
export const lastError = () => loadError;
function assertReady(op) {
    if (state !== 'ready') throw new Error(t('資產資料尚未成功載入（狀態：{state}），已拒絕「{op}」以免覆蓋 IndexedDB 內既有資料；請重新整理頁面後再試', { state, op }));
}
// 讀一筆 meta：沒有這筆（從沒存過）是 undefined，屬正常；讀取本身失敗要丟出來
// 手機沒有 DevTools：載入的開始 / 成功 / 失敗寫進 dbg.js 的紀錄（網址改成 ?dbg 可看到上一次的紀錄）。沒開頭沒結尾 = 讀取卡住
const dbg = (msg) => window.Dbg?.ev(`[assets] ${msg}`);
async function readMeta(key) {
    try {
        return await getFromDb('meta', key);
    } catch (e) {
        throw new Error(t('讀取 IndexedDB meta/{key} 失敗：{msg}', { key, msg: e?.message ?? e }), { cause: e });
    }
}
const checkShape = (rec, key, field, isOk) => {
    if (rec !== undefined && !isOk(rec?.[field])) throw new Error(t('IndexedDB meta/{key} 的資料格式不正確（{field} 應為 {type}，收到 {got}）', { key, field, type: field === 'map' ? 'object' : 'array', got: typeof rec?.[field] }));
};

export function init() {
    if (loaded) return loaded;
    state = 'loading';
    loadError = null;
    const t0 = performance.now();
    dbg('init 開始讀取');
    loaded = (async () => {
        let l, h, ih;
        try {
            await T.load();
            [l, h, ih] = await Promise.all([KEY.list, KEY.history, KEY.items].map(readMeta));
            checkShape(l, KEY.list, 'list', Array.isArray);
            checkShape(h, KEY.history, 'list', Array.isArray);
            checkShape(ih, KEY.items, 'map', (v) => v && typeof v === 'object');
        } catch (e) {
            state = 'error';
            loadError = e;
            dbg(`init 失敗（${Math.round(performance.now() - t0)}ms）：${e.message}${e.cause ? ` / cause=${e.cause.name}: ${e.cause.message}` : ''}`);
            loaded = null; // 讓重新載入可以再呼叫 init()
            emit();
            throw e;
        }
        items = l?.list ?? [];
        T.prime('asset', items, syncProject);
        history = h ? h.list.sort((a, b) => a.date.localeCompare(b.date)) : [];
        itemHistory = ih?.map ?? {};
        state = 'ready';
        dbg(`init 完成（${Math.round(performance.now() - t0)}ms，items=${items.length}）`);
        // 今天還沒有快照就先補一筆，走勢圖的 carry-forward 才接得上
        if (items.length && !history.some((x) => x.date === todayYmd())) recordSnapshot();
        emit();
    })();
    return loaded;
}

/* ---------- 讀取 ---------- */
export const assets = () => items.filter((x) => !x.isDebt).sort(byOrder);
export const debts = () => items.filter((x) => x.isDebt).sort(byOrder);
export const get = (id) => items.find((x) => String(x.id) === String(id));
export const assetHistory = () => history;
export const sum = (arr) => arr.reduce((n, x) => n + (Number(x.amount) || 0), 0);
export const canUndo = () => undoStack.length > 0;
export const canRedo = () => redoStack.length > 0;
/** 指定項目的變動記錄（新到舊） */
export const itemRecords = (id) => [...(itemHistory[id] || [])].sort((a, b) => b.timestamp.localeCompare(a.timestamp));

/** 今日手動資產的變動（負債不算，同 iKDx Finance.vue todayManualChangeItems） */
export function todayManualChanges() {
    const today = todayYmd();
    const out = [];
    for (const [id, recs] of Object.entries(itemHistory)) {
        if (!Array.isArray(recs)) continue;
        const delta = recs.filter((r) => r.timestamp?.startsWith(today)).reduce((n, r) => n + (r.delta || 0), 0);
        if (Math.abs(delta) < 1) continue;
        const it = get(id);
        if (!it || it.isDebt) continue;
        out.push({ id, name: it.name || t('未命名'), type: it.type, delta: Math.round(delta) });
    }
    return out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

/** 每年最後一筆快照（歷年結算用） */
export function yearlySnapshots() {
    const out = {};
    history.forEach((h) => (out[h.date.slice(0, 4)] = { manualAssetTotal: h.manualAssetTotal || 0, liabilityTotal: h.liabilityTotal || 0 }));
    return out;
}

/* ---------- 存檔 ---------- */
let saveT = 0;
function save() {
    T.detectAll('asset', items, syncProject); // 新增 / 修改 / 刪除（含復原、重做）都在這裡蓋 syncAt 或記墓碑
    clearTimeout(saveT);
    saveT = setTimeout(flush, 300);
    clearTimeout(snapT);
    snapT = setTimeout(recordSnapshot, 1500);
    emit();
}
let snapT = 0;
function writeSnapshot() {
    const date = todayYmd();
    const entry = { date, manualAssetTotal: sum(assets()), liabilityTotal: sum(debts()) };
    const i = history.findIndex((h) => h.date === date);
    if (i >= 0) history[i] = entry;
    else history.push(entry);
    history.sort((a, b) => a.date.localeCompare(b.date));
    return putToDb('meta', { key: KEY.history, list: history });
}
function recordSnapshot() {
    writeSnapshot().catch((e) => console.error('[assets] 快照存檔失敗', e));
}
export function flush() {
    clearTimeout(saveT);
    saveT = 0;
    return putToDb('meta', { key: KEY.list, list: clone(items) }).catch((e) => console.error('[assets] 存檔失敗', e));
}
let ihT = 0;
function saveItemHistory() {
    clearTimeout(ihT);
    ihT = setTimeout(() => putToDb('meta', { key: KEY.items, map: itemHistory }).catch((e) => console.error('[assets] 變動記錄存檔失敗', e)), 300);
}
// 離開頁面 / 切到背景時把還沒寫進去的變更先存
function flushAll() {
    if (saveT) flush();
    if (snapT) (clearTimeout(snapT), (snapT = 0), recordSnapshot());
    if (ihT) (clearTimeout(ihT), (ihT = 0), putToDb('meta', { key: KEY.items, map: itemHistory }).catch(() => {}));
}
addEventListener('pagehide', flushAll);
document.addEventListener('visibilitychange', () => document.hidden && flushAll());
// 切換身份前：同 flushAll，但要等寫完、失敗要丟出錯誤取消切換（並重新排回延遲存檔，留在原身份時還會再存一次）
window.Profiles?.beforeSwitch(() => {
    const jobs = [];
    const retry = (fn) => (e) => {
        fn();
        throw e;
    };
    if (saveT) {
        clearTimeout(saveT);
        saveT = 0;
        jobs.push(putToDb('meta', { key: KEY.list, list: clone(items) }).catch(retry(() => (saveT = setTimeout(flush, 300)))));
    }
    if (snapT) {
        clearTimeout(snapT);
        snapT = 0;
        jobs.push(writeSnapshot().catch(retry(() => (snapT = setTimeout(recordSnapshot, 1500)))));
    }
    if (ihT) {
        clearTimeout(ihT);
        ihT = 0;
        jobs.push(putToDb('meta', { key: KEY.items, map: itemHistory }).catch(retry(saveItemHistory)));
    }
    return Promise.all(jobs);
});

function snapshot() {
    undoStack.push(clone(items));
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack.length = 0;
}
function recordChange(id, oldAmount, newAmount, description = '手動修改金額') {
    const delta = newAmount - oldAmount;
    if (Math.abs(delta) < 0.01) return;
    const list = (itemHistory[id] ||= []);
    list.push({ id: Date.now() + Math.random(), timestamp: nowStamp(), type: 'manual_edit', oldAmount, newAmount, delta, description });
    if (list.length > MAX_ITEM_HISTORY) itemHistory[id] = list.slice(-MAX_ITEM_HISTORY);
    saveItemHistory();
}

/* ---------- 修改 ---------- */
export function add(isDebt) {
    assertReady('新增');
    snapshot();
    const same = isDebt ? debts() : assets();
    const item = { id: `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: '', type: isDebt ? '' : '現金', amount: 0, isDebt: !!isDebt, order: (same.at(-1)?.order ?? 0) + 1000, description: '' };
    items.push(item);
    save();
    return item;
}
export function update(id, patch) {
    assertReady('修改');
    const it = get(id);
    if (!it) return;
    const keys = Object.keys(patch).filter((k) => patch[k] !== it[k]);
    if (!keys.length) return;
    snapshot();
    if ('amount' in patch && patch.amount !== it.amount) recordChange(it.id, Number(it.amount) || 0, Number(patch.amount) || 0);
    Object.assign(it, patch);
    save();
}
export function remove(id) {
    assertReady('刪除');
    const i = items.findIndex((x) => String(x.id) === String(id));
    if (i < 0) return;
    snapshot();
    items.splice(i, 1);
    save();
}
/** 拖曳排序後：依 ids 的順序重新給 order */
export function reorder(ids) {
    assertReady('排序');
    snapshot();
    ids.forEach((id, i) => {
        const it = get(id);
        if (it) it.order = (i + 1) * 1000;
    });
    save();
}
/**
 * 用一份預設清單整個取代目前的資產 / 負債（iKDx loadDefaultList1 / 2）：
 * 與舊金額有差的項目寫一筆「載入預設資產清單」變動記錄，並立刻存檔與記錄今天的快照
 * @param {object[]} list default_asset_list_*.json
 * @param {string} label 變動記錄的說明，例如「載入預設資產清單1」
 * @returns {Promise<number>} 載入的項目數
 */
export async function loadDefault(list, label) {
    if (!Array.isArray(list)) throw new Error(`loadDefault: 資產清單必須是陣列（收到 ${typeof list}）`);
    await init();
    assertReady('載入預設清單');
    const oldAmount = new Map(items.map((x) => [String(x.id), Number(x.amount) || 0]));
    items = list.map((x, i) => ({ ...x, id: x.id ?? `a${Date.now().toString(36)}${i}` }));
    T.detectAll('asset', items, syncProject);
    const stamp = nowStamp();
    for (const it of items) {
        const newAmount = Number(it.amount) || 0;
        const old = oldAmount.get(String(it.id)) ?? 0;
        const delta = newAmount - old;
        if (Math.abs(delta) < 1) continue;
        (itemHistory[it.id] ||= []).push({ id: Date.now() + Math.random(), timestamp: stamp, type: 'initial_load', oldAmount: old, newAmount, delta, description: label });
    }
    undoStack.length = 0;
    redoStack.length = 0;
    clearTimeout(saveT); // 之前排隊中的存檔不用了，這裡直接寫（寫入失敗要讓呼叫端看到，不走會吞錯誤的 flush）
    saveT = 0;
    await Promise.all([putToDb('meta', { key: KEY.list, list: clone(items) }), putToDb('meta', { key: KEY.items, map: itemHistory })]);
    recordSnapshot();
    emit();
    return items.length;
}
export function undo() {
    assertReady('還原');
    if (!undoStack.length) return;
    redoStack.push(clone(items));
    if (redoStack.length > MAX_UNDO) redoStack.shift();
    items = undoStack.pop();
    save();
}
export function redo() {
    assertReady('重做');
    if (!redoStack.length) return;
    undoStack.push(clone(items));
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    items = redoStack.pop();
    save();
}

/** 跨裝置同步的轉接器（sync-track.js 的 applyRemote / collect 用）：遠端資料直接取代本機同 id 的項目，全部套完後走一次 save() 存檔並通知畫面 */
export const syncAdapter = {
    kind: 'asset',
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
