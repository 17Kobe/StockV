/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 跨裝置同步的變更偵測與衝突處理（對應 iKDx idb-lib 的 updated_at 時間戳、軟刪除與 sync.js 的 last-write-wins）。
//
// StockV 的資料不像 iKDx 每筆都有 updated_at，也沒有軟刪除，所以由這裡統一處理：
//  - 變更偵測：各 store 存檔時把「會同步的欄位」交給 detectOne / detectAll，和上次的內容不同就在項目上蓋 syncAt（毫秒）。
//    只比對會同步的欄位，所以更新股價、重算指標這類存檔不會被當成使用者的修改
//  - 刪除：forget() 記一筆墓碑（meta/syncTombs），推送後清掉；雲端的刪除以 deleted=1 的列保存
//  - syncAt 的特殊值：沒有 syncAt（同步功能上線前就存在的資料）視為 1，第一次同步會推送，但輸給任何有真實時間的雲端資料；
//    0 = 預設資料（第一次使用自動建立、還沒被改過的範例股票與月薪列），不推送、永遠被雲端資料取代。
//    每台裝置都會建立同一份預設資料，所以沒被改過的不用同步；被刪掉的一律記墓碑（同步開啟前的刪除也記），新裝置同步後就會一起刪掉
//  - 套用遠端資料：applyRemote 只在遠端比本機新（updated_at 較大）時才寫入；寫入前先 markApplied，存檔就不會被當成本機修改再推回去
import { getFromDb, putToDb } from './libs/idb-lib.js';
import { t } from './util.js';

const snaps = { stock: new Map(), asset: new Map(), budget: new Map() }; // 種類 → (id → 上次同步欄位的 JSON)
let tombs = null; // Map('種類:id' → 刪除時間)
let loading = null;
let saveT = 0;
const listeners = new Set();

/** 有本機變更（新增 / 修改 / 刪除）時通知：同步流程用來排程推送 */
export const onDirty = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const dirty = () => listeners.forEach((fn) => fn());

const key = (kind, id) => `${kind}:${id}`;
const need = (op) => {
    if (!tombs) throw new Error(`sync-track: 執行 ${op} 前必須先 await load()（墓碑還沒載入，現在寫入會蓋掉 IndexedDB 裡既有的墓碑）`);
};
const snapOf = (kind) => {
    const s = snaps[kind];
    if (!s) throw new Error(`sync-track: 不認得的種類 ${JSON.stringify(kind)}（可用：${Object.keys(snaps).join(' / ')}）`);
    return s;
};

/** 載入墓碑。各 store 的 init 要先 await 它，才能呼叫其它函式 */
export function load() {
    if (!loading) {
        loading = getFromDb('meta', 'syncTombs').then(
            (rec) => {
                tombs = new Map(Object.entries(rec?.map ?? {}));
            },
            (e) => {
                loading = null; // 讓下次 init 可以重試
                throw new Error(t('讀取 IndexedDB meta/{key} 失敗：{msg}', { key: 'syncTombs', msg: e?.message ?? e }), { cause: e });
            },
        );
    }
    return loading;
}

const writeTombs = () => putToDb('meta', { key: 'syncTombs', map: Object.fromEntries(tombs) });
function persist() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
        saveT = 0;
        writeTombs().catch((e) => console.error('[sync] 墓碑存檔失敗', e));
    }, 300);
}
// 離開頁面 / 切換身份前把還沒寫進去的墓碑先存
function flushTombs() {
    if (!saveT) return;
    clearTimeout(saveT);
    saveT = 0;
    return writeTombs();
}
addEventListener('pagehide', () => flushTombs()?.catch((e) => console.error('[sync] 墓碑存檔失敗', e)));
window.Profiles?.beforeSwitch(flushTombs, 0);

/** 以目前的項目建立比對基準（各 store 載入完成後呼叫一次；不會蓋 syncAt） */
export function prime(kind, items, project) {
    const s = snapOf(kind);
    s.clear();
    for (const it of items) s.set(String(it.id), JSON.stringify(project(it)));
}

/** 這個項目的目前內容視為「已經同步 / 不算本機修改」（套用遠端資料、建立預設資料時用） */
export function markApplied(kind, it, project) {
    need('markApplied');
    snapOf(kind).set(String(it.id), JSON.stringify(project(it)));
    if (tombs.delete(key(kind, it.id))) persist();
}

/** 這個項目已不存在，且不是本機刪除的（遠端刪除、丟掉預設資料）：不留墓碑 */
export function markGone(kind, id) {
    need('markGone');
    snapOf(kind).delete(String(id));
    if (tombs.delete(key(kind, id))) persist();
}

/** 單一項目存檔前呼叫：內容和上次不同就蓋 syncAt。回傳是否有變 */
export function detectOne(kind, it, project) {
    need('detectOne');
    const id = String(it.id);
    const json = JSON.stringify(project(it));
    const snap = snapOf(kind);
    if (snap.get(id) === json) return false;
    snap.set(id, json);
    it.syncAt = Date.now();
    if (tombs.delete(key(kind, id))) persist(); // 刪掉又加回來
    dirty();
    return true;
}

/** 整份清單存檔前呼叫（資產、預算）：新增 / 修改的蓋 syncAt，不見的記墓碑 */
export function detectAll(kind, items, project) {
    need('detectAll');
    const snap = snapOf(kind);
    const seen = new Set();
    for (const it of items) {
        seen.add(String(it.id));
        detectOne(kind, it, project);
    }
    for (const id of [...snap.keys()]) if (!seen.has(id)) forget(kind, id);
}

/** 使用者刪除了一個項目：記墓碑，下次同步推送 deleted=1 */
export function forget(kind, id) {
    need('forget');
    snapOf(kind).delete(String(id));
    tombs.set(key(kind, id), Date.now());
    persist();
    dirty();
}

/**
 * 收集 since 之後有變動的項目（含墓碑）
 * @returns {{kind:string, id:string, data:object, updated_at:number, deleted:0|1}[]}
 */
export function collect(kind, items, project, since) {
    need('collect');
    const out = [];
    for (const it of items) {
        const at = it.syncAt ?? 1;
        if (at > since) out.push({ kind, id: String(it.id), data: project(it), updated_at: at, deleted: 0 });
    }
    const prefix = `${kind}:`;
    for (const [k, at] of tombs) if (k.startsWith(prefix) && at > since) out.push({ kind, id: k.slice(prefix.length), data: {}, updated_at: at, deleted: 1 });
    return out;
}

/** 墓碑已經推送成功：清掉（推送後又被改過的墓碑時間不同，會留下） */
export function pruneTombs(pushed) {
    need('pruneTombs');
    let n = 0;
    for (const p of pushed) if (p.deleted && tombs.get(key(p.kind, p.id)) === p.updated_at) (tombs.delete(key(p.kind, p.id)), n++);
    if (n) persist();
}

/**
 * 把遠端項目套進本機（last-write-wins）。adapter 由各 store 提供：
 *  kind, project(it), items(), get(id), upsert(id, data, syncAt) → 寫進記憶體並回傳項目, persist(it) 存到 IndexedDB,
 *  remove(id), commit()（全部套完後存檔 / 通知畫面）
 * @param {{id:string, data:object, updated_at:number, deleted:number}[]} entries
 * @returns {Promise<number>} 實際寫入 / 刪除的項目數
 */
export async function applyRemote(adapter, entries) {
    need('applyRemote');
    const { kind } = adapter;
    let changed = 0;
    for (const e of entries) {
        const local = adapter.get(e.id);
        const localAt = local ? (local.syncAt ?? 1) : -1;
        if (e.deleted) {
            if (local && e.updated_at > localAt) {
                await adapter.remove(e.id);
                markGone(kind, e.id);
                changed++;
            }
        } else {
            if ((tombs.get(key(kind, e.id)) ?? 0) >= e.updated_at) continue; // 本機的刪除比較新，等著推上去
            if (e.updated_at > localAt) {
                const it = adapter.upsert(e.id, e.data, e.updated_at);
                markApplied(kind, it, adapter.project);
                await adapter.persist(it);
                changed++;
            }
        }
    }
    if (changed) await adapter.commit();
    return changed;
}
