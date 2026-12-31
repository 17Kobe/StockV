/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 個股頁的 IndexedDB（主執行緒與 Worker 共用，不依賴 idb 套件）。
// 與 iKDx 的 ikdx-db 分開，避免兩個網站同網域時互相升級版本
// - stock-info：自選股清單（id、名稱、類型、排序、策略設定、交易記錄、備註、最後報價與計算結果）
// - stock-data：股價歷史與週線指標（calc-weekly-policy-worker 讀寫 daily / weekly / weeklyKdj / weeklyRsi…）
// - meta：其它快取（全部股票清單、資料索引）與資產負債 / 預算
// 每個身份一個資料庫（見 site/profiles.js）：主執行緒用 Profiles.dbName()，Worker 沒有 localStorage，
// 由 store.js 建立 Worker 時把資料庫名稱放在 Worker 的 name（self.name）帶進來
const inWorker = typeof window === 'undefined';
export const DB_NAME = inWorker ? self.name || 'stockv-picks' : window.Profiles?.dbName() || 'stockv-picks';
const DB_VERSION = 1;

let dbPromise = null;
const pending = new Set(); // 還沒完成的寫入（切換身份前要等它們寫完）
let locked = false;
// 錯誤訊息翻譯。這些錯誤只會在主執行緒發生；Worker 沒有 window.I18n，原樣回傳
const tr = (s, p) => (!inWorker && window.I18n ? I18n.t(s, p) : s);

export function openDb() {
    if (dbPromise) return dbPromise;
    // 這個身份在其它分頁被刪掉了：不要再開（開了會建出一個同名的空資料庫）
    if (!inWorker && window.Profiles && !Profiles.exists(Profiles.current))
        return Promise.reject(new Error(tr('這個身份已在其它分頁被刪除，請重新整理頁面')));
    dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('stock-info')) db.createObjectStore('stock-info', { keyPath: 'id' });
            if (!db.objectStoreNames.contains('stock-data')) db.createObjectStore('stock-data', { keyPath: 'id' });
            if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
        };
        req.onsuccess = () => {
            const db = req.result;
            // 其它分頁升級版本時先關閉，避免卡住對方
            db.onversionchange = () => {
                db.close();
                dbPromise = null;
            };
            resolve(db);
        };
        req.onerror = () => {
            dbPromise = null;
            reject(req.error);
        };
        req.onblocked = () => console.warn('[idb] 開啟被其它分頁擋住，請關閉其它分頁後重新整理');
    });
    return dbPromise;
}

function run(storeName, mode, fn) {
    if (mode === 'readwrite' && locked) return Promise.reject(new Error(tr('正在切換身份，已停止寫入')));
    const p = openDb().then(
        (db) =>
            new Promise((resolve, reject) => {
                const tx = db.transaction(storeName, mode);
                const store = tx.objectStore(storeName);
                let result;
                const req = fn(store);
                if (req) req.onsuccess = () => (result = req.result);
                tx.oncomplete = () => resolve(result);
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error);
            }),
    );
    if (mode === 'readwrite') {
        pending.add(p);
        const done = () => pending.delete(p);
        p.then(done, done);
    }
    return p;
}

/**
 * 切換身份前呼叫：停止接受新的寫入，等已經送出的寫入全部完成。
 * 有寫入失敗就解除鎖定並丟出錯誤（取消切換，使用者還能留在原身份重試）
 */
export async function quiesce() {
    locked = true;
    const failed = [];
    while (pending.size) {
        const batch = [...pending];
        (await Promise.allSettled(batch)).forEach((r) => r.status === 'rejected' && failed.push(r.reason));
    }
    if (failed.length) {
        locked = false;
        throw new Error(tr('有 {n} 筆資料沒有寫入成功（{msg}），已取消切換', { n: failed.length, msg: failed[0]?.message ?? failed[0] }));
    }
}
if (!inWorker) window.Profiles?.beforeSwitch(quiesce, 1);

export function getFromDb(storeName, id) {
    return run(storeName, 'readonly', (s) => s.get(id));
}

export function getAllFromDb(storeName) {
    return run(storeName, 'readonly', (s) => s.getAll());
}

export function putToDb(storeName, record) {
    const rec = record && !record.updated_at && storeName !== 'meta' ? { ...record, updated_at: new Date().toISOString() } : record;
    return run(storeName, 'readwrite', (s) => s.put(rec));
}

export function putManyToDb(storeName, records) {
    return run(storeName, 'readwrite', (s) => {
        for (const r of records) s.put(r);
    });
}

export function deleteFromDb(storeName, id) {
    return run(storeName, 'readwrite', (s) => s.delete(id));
}

export function clearDb(storeName) {
    return run(storeName, 'readwrite', (s) => s.clear());
}

/** 同一個交易裡清空再寫入全部：要嘛整份換掉，要嘛（失敗時）維持原狀，不會留下一半 */
export function replaceAllInDb(storeName, records) {
    const stamp = new Date().toISOString();
    return run(storeName, 'readwrite', (s) => {
        s.clear();
        for (const r of records) s.put({ ...r, updated_at: stamp });
    });
}
