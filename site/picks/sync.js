/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 跨裝置同步（移植 iKDx 的 stores/sync.js）。
//
// 後端沿用 iKDx 的 ikdx-auth-worker 的 POST /sync（D1 的 sync_data 表，同一個 Google 帳號和 iKDx 共用同一張表）。
// 為了不碰到 iKDx 的雲端資料，StockV 的每一筆都用 entity_type 'settings'（iKDx 的同步程式沒有這個類型的處理，會直接略過），
// entity_id 加 'stockv:' 前綴：
//   stockv:profile:{身份id}                    身份的名稱 / 圖示
//   stockv:data:{身份id}:{stock|asset|budget}:{id}   該身份的自選股（含交易記錄、策略）/ 手動資產負債 / 預算
//
// 流程（一次 POST /sync = 先推本機變動、再拉伺服器上比 since 新的資料）：
//   1. 收集本機自上次同步（lastSyncAt）之後有變動的項目（含刪除）
//   2. 分批推送（每批 200 筆），第一批同時拉回差量；拉回筆數碰到伺服器上限 1000 時繼續翻頁
//   3. 把遠端比本機新的項目套進本機（last-write-wins），畫面由各 store 的 emit 更新
//   4. 更新 lastSyncAt（存在目前身份資料庫的 meta/syncState）
// 一個頁面只屬於一個身份：只同步目前身份的資料；其它身份切換過去後各自以自己的 lastSyncAt 補同步。
//
// 觸發時機：登入 / 升級 Pro / 開啟開關 / 手動「立即同步」/ 本機資料變更後 3 秒（debounce）立即同步；
// 頁面載入與切回前景時，距離上次同步超過 15 分鐘才同步（降低 D1 request 量，同 iKDx）。
// 只有登入的 Pro 會員、且在設定裡開啟開關才會同步（Pro 限制只在前端；Worker 不檢查等級）。
import * as store from './store.js';
import * as A from './asset-store.js';
import * as B from './budget-store.js';
import * as T from './sync-track.js';
import { getFromDb, putToDb } from './libs/idb-lib.js';
import { t } from './util.js';

const ENABLED_KEY = 'stockv.sync.enabled';
const OPEN_SYNC_INTERVAL_MS = 15 * 60 * 1000;
const PUSH_BATCH_SIZE = 200; // 伺服器每批 push 上限 MAX_PUSH_ITEMS = 200
const PULL_LIMIT = 1000; // 伺服器每次最多回 1000 筆
const DEBOUNCE_MS = 3000;
const ENTITY_TYPE = 'settings';

const adapters = { stock: store.syncAdapter, asset: A.syncAdapter, budget: B.syncAdapter };
const st = { syncing: false, lastSyncAt: 0, error: null };
const dbg = (msg) => window.Dbg?.ev(`[sync] ${msg}`);
const emitState = () => window.dispatchEvent(new Event('stockv:sync'));

const enabled = () => localStorage.getItem(ENABLED_KEY) === 'true';
const eligible = () => !!window.Auth?.isLoggedIn() && window.Auth.isPro() && enabled();

const profileEid = (id) => `stockv:profile:${id}`;
const dataEid = (kind, id) => `stockv:data:${window.Profiles.current}:${kind}:${id}`;
/** 回傳 { kind:'profile', id } / { kind, pid, id }；不是 StockV 的項目回傳 null */
function parseEid(eid) {
    if (!eid.startsWith('stockv:')) return null;
    if (eid.startsWith('stockv:profile:')) return { kind: 'profile', id: eid.slice('stockv:profile:'.length) };
    const m = /^stockv:data:([^:]+):(stock|asset|budget):([\s\S]*)$/.exec(eid);
    if (m) return { kind: m[2], pid: m[1], id: m[3] };
    console.warn('[sync] 略過看不懂的 StockV 同步項目（可能是較新版本寫的）：', eid);
    return null;
}

async function loadState(userId) {
    const rec = await getFromDb('meta', 'syncState');
    // 換了 Google 帳號：上次同步的進度是別人的，從頭合併一次
    st.lastSyncAt = rec && rec.userId === userId ? rec.lastSyncAt : 0;
}
const saveState = (userId) => putToDb('meta', { key: 'syncState', lastSyncAt: st.lastSyncAt, userId });

async function post(body) {
    const res = await fetch(`${Auth.API}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Auth.token()}` },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(t('POST /sync 失敗（HTTP {status}）：{msg}。登入若已過期請重新登入', { status: res.status, msg: err.error ?? res.statusText }));
    }
    return res.json();
}

const maxAt = (items) => items.reduce((m, x) => Math.max(m, x.updated_at || 0), 0);

async function runSync() {
    const t0 = Date.now();
    const userId = Auth.user().id;
    // 三個 store 都載入完成才有東西可收、可套（資產 / 預算沒開過畫面時還沒載入）
    await Promise.all([store.init(), A.init(), B.init()]);
    await loadState(userId);
    const since = st.lastSyncAt;

    // 1. 收集本機變動
    const push = [];
    for (const p of Profiles.syncCollect(since)) push.push({ entity_type: ENTITY_TYPE, entity_id: profileEid(p.id), data: p.data, updated_at: p.updated_at, deleted: p.deleted });
    for (const [kind, ad] of Object.entries(adapters)) {
        for (const c of T.collect(kind, ad.items(), ad.project, since)) push.push({ entity_type: ENTITY_TYPE, entity_id: dataEid(kind, c.id), data: c.data, updated_at: c.updated_at, deleted: c.deleted });
    }

    // 2. 推送 + 拉回差量（第一批同時帶 since）。之後的批次 since 設為上一批的 server_time
    const pulled = [];
    let cursor = since;
    let serverTime = 0;
    let firstPage = [];
    const batches = Math.max(1, Math.ceil(push.length / PUSH_BATCH_SIZE));
    for (let i = 0; i < batches; i++) {
        const r = await post({ since: cursor, push: push.slice(i * PUSH_BATCH_SIZE, (i + 1) * PUSH_BATCH_SIZE) });
        if (i === 0) firstPage = r.pull;
        pulled.push(...r.pull);
        cursor = serverTime = r.server_time;
    }
    // 伺服器一次最多回 1000 筆（依 updated_at 由舊到新）：滿了就用最後一筆的時間繼續翻。iKDx 的資料也在同一張表，第一次同步可能超過
    let page = firstPage;
    let pageSince = since;
    while (page.length >= PULL_LIMIT) {
        const next = maxAt(page) - 1;
        if (next <= pageSince) throw new Error(t('pull 翻頁無法前進（since={since}，這一頁 {n} 筆的更新時間都相同）', { since: pageSince, n: page.length }));
        pageSince = next;
        const r = await post({ since: next, push: [] });
        page = r.pull;
        pulled.push(...page);
        serverTime = r.server_time;
    }

    // 3. 套用遠端資料（只要 StockV 的項目、而且是目前身份的資料）
    const mine = [];
    for (const it of pulled) {
        if (it.entity_type !== ENTITY_TYPE) continue; // iKDx 的資料
        const p = parseEid(it.entity_id);
        if (p) mine.push({ ...it, p });
    }
    const byKind = (kind) =>
        mine
            .filter((x) => x.p.kind === kind && (kind === 'profile' || x.p.pid === Profiles.current))
            .sort((a, b) => a.updated_at - b.updated_at)
            .map((x) => ({ id: x.p.id, data: x.data, updated_at: x.updated_at, deleted: x.deleted }));
    const profileChanged = await Profiles.syncApply(byKind('profile'));
    const applied = {};
    for (const [kind, ad] of Object.entries(adapters)) {
        const entries = byKind(kind);
        applied[kind] = await T.applyRemote(ad, entries);
    }

    // 4. 記下進度。取 max 是為了讓 lastSyncAt 涵蓋剛推送 / 剛套用的項目的時間戳，下次才不會又把它們當成本機變動推一次
    st.lastSyncAt = Math.max(serverTime, maxAt(push), maxAt(mine));
    await saveState(userId);
    // 刪除墓碑已經推送成功：清掉
    const pushed = push.map((x) => ({ ...parseEid(x.entity_id), updated_at: x.updated_at, deleted: x.deleted }));
    T.pruneTombs(pushed.filter((x) => x.kind !== 'profile'));
    Profiles.syncPruned(pushed.filter((x) => x.kind === 'profile'));
    dbg(`完成：push ${push.length}、pull ${pulled.length}（StockV ${mine.length}）、套用 ${JSON.stringify(applied)}${profileChanged ? '、身份清單有變' : ''}，${Date.now() - t0}ms`);
}

let inflight = null;
let rerun = false;
/** 執行一次雙向同步。force = 忽略 15 分鐘節流。同步中又被要求 force 同步，結束後會再跑一次。不會 reject：失敗記在 status().error */
export function sync(force = false) {
    if (!eligible()) return Promise.resolve();
    if (inflight) {
        if (force) rerun = true;
        return inflight;
    }
    if (!force && Date.now() - st.lastSyncAt < OPEN_SYNC_INTERVAL_MS) return Promise.resolve();
    st.syncing = true;
    st.error = null;
    emitState();
    inflight = runSync()
        .catch((e) => {
            console.error('[sync] 同步失敗', e);
            st.error = e?.message ?? String(e);
            dbg(`失敗：${st.error}`);
        })
        .finally(() => {
            st.syncing = false;
            inflight = null;
            emitState();
            if (rerun) {
                rerun = false;
                sync(true);
            }
        });
    return inflight;
}

let timer = 0;
/** 本機資料變更後 3 秒再同步（合併連續的修改成一次 request）。force 推送，不受 15 分鐘節流影響 */
function scheduleSync() {
    if (!eligible()) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
        timer = 0;
        if (!Profiles.isSwitching()) sync(true);
    }, DEBOUNCE_MS);
}
T.onDirty(scheduleSync);

// 切換身份前：不再排新的同步，等進行中的這次結束（寫入鎖住後再同步會失敗）
Profiles.beforeSwitch(async () => {
    clearTimeout(timer);
    timer = 0;
    if (inflight) await inflight;
}, -1);

// 登入 / 登出 / 會員等級變了：剛變成可以同步（登入、升級 Pro）就立刻同步一次
let wasEligible = false;
let lastUser = null;
function onAuth() {
    const uid = window.Auth.isLoggedIn() ? window.Auth.user().id : null;
    const ok = eligible();
    if (ok && (!wasEligible || uid !== lastUser)) sync(true);
    wasEligible = ok;
    lastUser = uid;
}
window.addEventListener('stockv:auth', onAuth);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sync();
});

window.Sync = {
    enabled,
    /** 開關。開啟時立刻同步一次 */
    setEnabled(v) {
        localStorage.setItem(ENABLED_KEY, v ? 'true' : 'false');
        if (v) sync(true);
        else clearTimeout(timer);
        emitState();
    },
    sync,
    /** { syncing, lastSyncAt, error }；lastSyncAt 在第一次同步（或從資料庫讀到）之前是 0 */
    status: () => ({ ...st }),
};

// 頁面載入：讀出上次同步時間（設定畫面要顯示），可以同步就同步一次
getFromDb('meta', 'syncState').then(
    (rec) => {
        // 沒登入時兩邊都是 undefined 也會相等：還沒存過同步進度（rec 是 undefined）就不要讀
        if (rec && rec.userId === window.Auth?.user()?.id) st.lastSyncAt = rec.lastSyncAt;
        onAuth();
        emitState();
    },
    (e) => console.error('[sync] 讀取同步進度失敗', e),
);
