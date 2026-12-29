// 跨裝置同步的情境測試：兩個獨立的瀏覽器環境扮演 A、B 裝置（各自的 IndexedDB / localStorage），
// 共用一個行為和 ikdx-auth-worker 的 POST /sync 相同的本機模擬伺服器（LWW 條件、依 updated_at 排序、LIMIT 1000、只收白名單類型）。
// Google 登入需要真人互動，這裡改成預先放一組 Pro 會員的登入資料，後端的 /auth/refresh 也由模擬伺服器回應。
// 執行：node run.mjs  （需要先在別的終端機啟動 python scripts/serve_local.py --port 8765）
import { createRequire } from 'node:module';
import http from 'node:http';
const require = createRequire('D:/Code/Other/iKDx/package.json');
const { chromium } = require('playwright');

const SITE = 'http://127.0.0.1:8765/index.html';
const API_PORT = 8799;
const USER = { id: 'u-kobe', email: 'kobe701028@gmail.com', name: 'Kobe', avatar: '', tier: 'paid' };

/* ---------- 模擬 Worker ---------- */
const rows = new Map(); // `${type}|${id}` → row
const log = [];
function b64(o) { return Buffer.from(JSON.stringify(o)).toString('base64url'); }
const TOKEN = `${b64({ alg: 'none' })}.${b64({ exp: Math.floor(Date.now() / 1000) + 86400 })}.sig`;
const ALLOWED = new Set(['profile', 'stock_list', 'trade', 'asset', 'budget', 'budget_salary', 'settings']);
const server = http.createServer((req, res) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Content-Type': 'application/json' };
    if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
        const json = (o, s = 200) => res.writeHead(s, cors).end(JSON.stringify(o));
        if (req.url === '/auth/refresh') return json({ success: true, token: TOKEN, user: USER });
        if (req.url === '/sync') {
            if (req.headers.authorization !== `Bearer ${TOKEN}`) return json({ error: 'unauthorized' }, 401);
            const { since, push } = JSON.parse(body);
            if (push.length > 200) return json({ error: 'too many' }, 400);
            for (const it of push) {
                if (!it.entity_id || !ALLOWED.has(it.entity_type) || typeof it.updated_at !== 'number') continue;
                const k = `${it.entity_type}|${it.entity_id}`;
                const cur = rows.get(k);
                if (!cur || it.updated_at > cur.updated_at) rows.set(k, { entity_type: it.entity_type, entity_id: it.entity_id, data: JSON.stringify(it.data), updated_at: it.updated_at, deleted: it.deleted ? 1 : 0 });
            }
            const pull = [...rows.values()].filter((r) => r.updated_at > since).sort((a, b) => a.updated_at - b.updated_at).slice(0, 1000)
                .map((r) => ({ ...r, data: JSON.parse(r.data) }));
            log.push({ push: push.length, pull: pull.length, since });
            return json({ ok: true, server_time: Date.now() + 1, pull, conflicts: [] });
        }
        json({ error: 'not found' }, 404);
    });
});
await new Promise((r) => server.listen(API_PORT, r));

/* ---------- 裝置 ---------- */
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch());
async function device(name) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(({ api, token, user }) => {
        window.STOCKV_AUTH_API = api;
        if (!localStorage.getItem('stockv.auth.token')) {
            localStorage.setItem('stockv.auth.token', token);
            localStorage.setItem('stockv.auth.user', JSON.stringify(user));
            localStorage.setItem('stockv.auth.syncedAt', String(Date.now()));
        }
    }, { api: `http://127.0.0.1:${API_PORT}`, token: TOKEN, user: USER });
    // 行情、字型等外部資料不是這次要測的：擋掉，避免等逾時
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|cdn\.jsdelivr\.net)/, (r) => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(`[${name}] pageerror:`, e.message));
    page.on('console', (m) => { if (/\[sync\]|sync-track|\[budget\]|\[assets\]/.test(m.text()) && m.type() !== 'log') console.log(`[${name}] console.${m.type()}:`, m.text()); });
    await page.goto(SITE);
    await page.waitForFunction(() => window.Sync && window.Auth);
    return { name, ctx, page };
}
const mod = (page, file, fn, arg) => page.evaluate(async ([f, src, a]) => { const m = await import(f); return new Function('m', 'a', `return (async()=>{${src}})()`)(m, a); }, [file, fn, arg]);
const store = (d, src, arg) => mod(d.page, '/picks/store.js', src, arg);
const assets = (d, src, arg) => mod(d.page, '/picks/asset-store.js', src, arg);

/** 開設定面板，點「跨裝置同步」開關（真的走 UI） */
async function toggleSyncViaUi(d, shot) {
    await d.page.click('#btnSet');
    await d.page.waitForSelector('#sheet .sync-box [data-act="sync-toggle"]', { timeout: 5000 });
    await d.page.click('#sheet .sync-box [data-act="sync-toggle"]');
    await d.page.waitForFunction(() => window.Sync.enabled());
    if (shot) await d.page.screenshot({ path: shot });
}
const settle = async (d) => { await d.page.waitForFunction(() => !window.Sync.status().syncing, null, { timeout: 15000 }); await d.page.waitForTimeout(300); };
const syncNow = async (d) => { await d.page.evaluate(() => window.Sync.sync(true)); await settle(d); const e = await d.page.evaluate(() => window.Sync.status().error); if (e) throw new Error(`[${d.name}] 同步失敗：${e}`); };

const results = [];
function check(name, ok, detail = '') { results.push(ok); console.log(`${ok ? '✅' : '❌'} ${name}${detail ? '  ' + detail : ''}`); }

async function snapshot(d) {
    await store(d, 'await m.init(); return 0');
    await assets(d, 'await m.init(); return 0');
    return {
        stocks: await store(d, 'return m.list().map(s=>s.id+":"+s.name)'),
        mtk: await store(d, 'const s=m.get("2454"); return s ? { holding: s.trade?.holding, hist: s.trade?.priceDiffHistory, policy: s.policy?.settings, stats: s.trade?.priceDiffHistoryStats } : null'),
        assets: await assets(d, 'return m.assets().map(x=>x.name+"="+x.amount)'),
        debts: await assets(d, 'return m.debts().map(x=>x.name+"="+x.amount)'),
    };
}

/** 在裝置上做 情境裡的操作：刪台積電、新增聯發科 + 交易記錄 + 策略、新增手動資產與負債 */
async function doEdits(d) {
    await store(d, 'await m.init(); await m.remove("2330"); return 0');
    await store(d, 'await m.add({id:"2454",name:"聯發科",type:"上市",industryCategory:["半導體業"]}); return 0');
    await store(d, `await m.setTrade("2454", [{id:"b1",date:"2026-12-01",price:1200,shares:2000,fee:0}], [{id:"s1",date:"2026-12-20",price:1300,shares:1000,cost:1150000}]);
        const pol = m.get("2454").policy.settings; pol.sell2_ratio = 0.35; pol.buy = pol.buy.slice(0,2);
        await m.setPolicy("2454", pol); return 0`);
    await assets(d, 'await m.init(); const a=m.add(false); m.update(a.id,{name:"測試定存",amount:500000}); const b=m.add(true); m.update(b.id,{name:"測試房貸",amount:3000000}); await m.flush(); return 0');
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function verifyMirror(label, src, dst) {
    const s = await snapshot(src), t = await snapshot(dst);
    console.log(`  ${label}  來源 stocks=${s.stocks.join(',')} assets=${s.assets} debts=${s.debts}`);
    console.log(`  ${label}  目標 stocks=${t.stocks.join(',')} assets=${t.assets} debts=${t.debts}`);
    check(`${label}: 沒有台積電`, !t.stocks.some((x) => x.startsWith('2330')));
    check(`${label}: 有聯發科，另兩支預設股票還在`, t.stocks.some((x) => x === '2454:聯發科') && t.stocks.some((x) => x.startsWith('NVDA')) && t.stocks.some((x) => x.startsWith('F0HKG05X22')), t.stocks.join(','));
    check(`${label}: 聯發科的買進 / 賣出記錄一致`, same(s.mtk?.holding, t.mtk?.holding) && same(s.mtk?.hist, t.mtk?.hist) && t.mtk?.holding?.length === 1 && t.mtk?.hist?.length === 1, JSON.stringify(t.mtk?.hist?.[0]));
    check(`${label}: 聯發科的賣出統計已重算`, t.mtk?.stats?.totalShares === 1000, JSON.stringify(t.mtk?.stats));
    check(`${label}: 聯發科的策略設定一致`, same(s.mtk?.policy, t.mtk?.policy) && t.mtk?.policy?.sell2_ratio === 0.35 && t.mtk?.policy?.buy?.length === 2);
    check(`${label}: 手動資產與負債一致`, same(s.assets, t.assets) && same(s.debts, t.debts) && t.assets.includes('測試定存=500000') && t.debts.includes('測試房貸=3000000'));
}

try {
    /* ===== 情境 1：A 先改 → B 開同步 ===== */
    console.log('\n=== 情境 1：A 裝置修改，B 裝置開啟同步 ===');
    rows.clear();
    const A1 = await device('A'), B1 = await device('B');
    for (const d of [A1, B1]) {
        await store(d, 'await m.init(); return 0');
        const ids = await store(d, 'return m.list().map(s=>s.name)');
        check(`${d.name} 開啟時有預設 3 支股票`, ids.length === 3, ids.join(','));
        check(`${d.name} 是 Pro 會員`, await d.page.evaluate(() => Auth.isPro()));
    }
    await toggleSyncViaUi(A1, 'A1-on.png');
    await settle(A1);
    await doEdits(A1);
    await A1.page.waitForTimeout(3600); // debounce 3 秒後自動推送
    await settle(A1);
    check('A 在修改後自動推送（沒有按立即同步）', rows.size > 0, `伺服器列數=${rows.size}`);
    await toggleSyncViaUi(B1, 'B1-on.png');
    await settle(B1);
    const eB = await B1.page.evaluate(() => window.Sync.status().error);
    check('B 開啟同步沒有錯誤', !eB, eB || '');
    await verifyMirror('情境1 A→B', A1, B1);
    // B 重新整理後資料仍在（有寫進 IndexedDB），且重新整理後不會把資料又推壞
    await B1.page.reload(); await B1.page.waitForFunction(() => window.Sync);
    check('情境1 B 重新整理後仍一致', same((await snapshot(B1)).stocks, (await snapshot(A1)).stocks));
    await A1.ctx.close(); await B1.ctx.close();

    /* ===== 情境 2：B 先改 → A 開同步 ===== */
    console.log('\n=== 情境 2：B 裝置修改，A 裝置開啟同步 ===');
    rows.clear();
    const A2 = await device('A'), B2 = await device('B');
    for (const d of [A2, B2]) {
        await store(d, 'await m.init(); return 0');
        const ids = await store(d, 'return m.list().map(s=>s.name)');
        check(`${d.name} 開啟時有預設 3 支股票`, ids.length === 3, ids.join(','));
    }
    await toggleSyncViaUi(B2);
    await settle(B2);
    await doEdits(B2);
    await B2.page.waitForTimeout(3600);
    await settle(B2);
    check('B 在修改後自動推送', rows.size > 0, `伺服器列數=${rows.size}`);
    await toggleSyncViaUi(A2, 'A2-on.png');
    await settle(A2);
    check('A 開啟同步沒有錯誤', !(await A2.page.evaluate(() => window.Sync.status().error)));
    await verifyMirror('情境2 B→A', B2, A2);

    /* ===== 追加：反向再同步一輪（A 刪輝達、B 立即同步）與 iKDx 資料不受影響 ===== */
    console.log('\n=== 追加：雙向與 iKDx 隔離 ===');
    await store(A2, 'await m.remove("NVDA"); return 0');
    await A2.page.waitForTimeout(3600); await settle(A2);
    await syncNow(B2);
    check('A 刪除輝達 → B 同步後也沒有輝達', !(await snapshot(B2)).stocks.some((x) => x.startsWith('NVDA')));
    const ikdxRowsTouched = [...rows.values()].some((r) => r.entity_type !== 'settings' || !r.entity_id.startsWith('stockv:'));
    check('伺服器上只有 settings / stockv: 前綴的列（不會動到 iKDx 的 stock_list / asset…）', !ikdxRowsTouched, `共 ${rows.size} 列`);
    // iKDx 的資料列混在同一張表：StockV 不應該套用、也不應該刪掉
    rows.set('stock_list|default::2330', { entity_type: 'stock_list', entity_id: 'default::2330', data: JSON.stringify({ name: 'ikdx' }), updated_at: Date.now() + 5, deleted: 0 });
    await syncNow(A2); await syncNow(B2);
    check('伺服器上的 iKDx 資料列原封不動', rows.get('stock_list|default::2330')?.data === JSON.stringify({ name: 'ikdx' }));
    await B2.page.screenshot({ path: 'B2-settings.png' });
    console.log('  伺服器請求紀錄：', JSON.stringify(log.slice(-6)));
} finally {
    await browser.close();
    server.close();
}
const bad = results.filter((x) => !x).length;
console.log(`\n${results.length - bad}/${results.length} 通過`);
process.exit(bad ? 1 : 0);
