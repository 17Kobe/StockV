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


const idle = async (p) => { await p.waitForTimeout(700); await p.waitForFunction(() => !Sync.status().syncing, null, { timeout: 15000 }); };
const results = [];
function check(name, ok, detail = '') { results.push(ok); console.log(`${ok ? '✅' : '❌'} ${name}${detail ? '  ' + detail : ''}`); }
try {
    // 免費版：開關點了只會提示，不會同步
    rows.clear();
    const F = await device('F');
    await F.page.evaluate(() => { const u = JSON.parse(localStorage.getItem('stockv.auth.user')); u.tier = 'free'; localStorage.setItem('stockv.auth.user', JSON.stringify(u)); });
    await F.page.reload(); await F.page.waitForFunction(() => window.Sync && window.Auth);
    check('免費版 isPro=false', !(await F.page.evaluate(() => Auth.isPro())));
    await F.page.click('#btnSet');
    await F.page.waitForSelector('#sheet .sync-box [data-act="sync-toggle"]');
    await F.page.click('#sheet .sync-box [data-act="sync-toggle"]');
    await F.page.waitForTimeout(500);
    check('免費版點開關：沒有開啟', !(await F.page.evaluate(() => Sync.enabled())));
    check('免費版顯示 Pro 限定說明', (await F.page.textContent('#sheet .sync-box')).includes('僅 Pro 會員'));
    await F.page.evaluate(() => Sync.sync(true));
    check('免費版強制同步也不會打伺服器', rows.size === 0 && log.length === 0);
    await F.ctx.close();

    // 身份清單同步：A 新增身份「家人」，B 同步後看得到
    rows.clear();
    const A = await device('A'), B = await device('B');
    for (const d of [A, B]) await d.page.evaluate(() => Sync.setEnabled(true));
    await A.page.waitForTimeout(800);
    await A.page.evaluate(() => Profiles.create('家人'));
    await A.page.waitForTimeout(100);
    await A.page.evaluate(() => Sync.sync(true)); await A.page.waitForFunction(() => !Sync.status().syncing);
    await B.page.evaluate(() => Sync.sync(true)); await B.page.waitForFunction(() => !Sync.status().syncing);
    const names = await B.page.evaluate(() => Profiles.list().map((p) => p.name));
    check('A 新增身份「家人」→ B 同步後看得到', names.includes('家人'), JSON.stringify(names));
    // 切到「家人」身份後，那個身份有自己的一套資料並同步
    const pid = await A.page.evaluate(() => Profiles.list().find((p) => p.name === '家人').id);
    await B.page.evaluate((id) => { localStorage.setItem('stockv.profile', JSON.stringify(id)); }, pid);
    await A.page.evaluate((id) => { localStorage.setItem('stockv.profile', JSON.stringify(id)); }, pid);
    await A.page.reload(); await B.page.reload();
    for (const d of [A, B]) await d.page.waitForFunction(() => window.Sync, null, { timeout: 60000 });
    await A.page.evaluate(async () => { const a = await import('/picks/asset-store.js'); await a.init(); const x = a.add(false); a.update(x.id, { name: '家人現金', amount: 123 }); await a.flush(); });
    await A.page.waitForTimeout(3600); await idle(A.page);
    await B.page.evaluate(() => Sync.sync(true)); await idle(B.page);
    const got = await B.page.evaluate(async () => { const a = await import('/picks/asset-store.js'); await a.init(); return [Profiles.current, a.assets().map((x) => x.name + '=' + x.amount)]; });
    check('「家人」身份的資產只同步到同一個身份', got[0] === pid && got[1].includes('家人現金=123'), JSON.stringify(got));
    // 預設身份不受影響
    await B.page.evaluate(() => { localStorage.setItem('stockv.profile', JSON.stringify('default')); }); await B.page.reload(); await B.page.waitForFunction(() => window.Sync);
    const def = await B.page.evaluate(async () => { const a = await import('/picks/asset-store.js'); await a.init(); return a.assets().map((x) => x.name); });
    check('預設身份沒有「家人現金」', !def.includes('家人現金'), JSON.stringify(def));
    await A.ctx.close(); await B.ctx.close();
} finally { await browser.close(); server.close(); }
const bad = results.filter((x) => !x).length;
console.log(`${results.length - bad}/${results.length} 通過`);
process.exit(bad ? 1 : 0);
