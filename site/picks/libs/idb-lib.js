// 個股頁的 IndexedDB（主執行緒與 Worker 共用，不依賴 idb 套件）。
// 與 iKDx 的 ikdx-db 分開，避免兩個網站同網域時互相升級版本
// - stock-info：自選股清單（id、名稱、類型、排序、策略設定、交易記錄、備註、最後報價與計算結果）
// - stock-data：股價歷史與週線指標（calc-weekly-policy-worker 讀寫 daily / weekly / weeklyKdj / weeklyRsi…）
// - meta：其它快取（全部股票清單、資料索引）
const DB_NAME = 'stockv-picks';
const DB_VERSION = 1;

let dbPromise = null;

export function openDb() {
    if (dbPromise) return dbPromise;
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
    return openDb().then(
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
}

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
