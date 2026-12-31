// 策略引擎回歸測試工具（node 直接跑，不需要瀏覽器）
// 用法：
//   node scripts/policy-harness.mjs dump <worker 檔案路徑> <輸出 JSON>   → 用合成股價跑一批策略，輸出 history / stats / badge
//   node scripts/policy-harness.mjs diff <a.json> <b.json>             → 比對兩次輸出是否完全一致
// 比對改版前後：先 `git show HEAD:site/picks/workers/calc-weekly-policy-worker.js > scripts/.tmp/old-worker.js`，
// 兩邊各 dump 一次再 diff。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = path.join(ROOT, 'scripts', '.tmp');

/** 把 worker 原始碼改寫成可在 node 匯入的模組，回傳內部函式 */
export async function loadWorker(file) {
    fs.mkdirSync(TMP, { recursive: true });
    let src = fs.readFileSync(file, 'utf8');
    const dayjsUrl = pathToFileURL(path.join(ROOT, 'site/picks/libs/dayjs-lib.js')).href;
    const libDir = pathToFileURL(path.join(ROOT, 'site/picks/libs/')).href;
    src = src.replace(/import dayjs from ['"][^'"]+['"];?/, `import dayjs from '${dayjsUrl}';`);
    src = src.replace(/import \{ putToDb, getFromDb \} from ['"][^'"]+['"];?/, 'const putToDb = async () => {}; const getFromDb = async (store, id) => globalThis.__fakeDb?.[id] ?? null;');
    // 其他相對路徑的 import（例如 policy-rule.js）改成絕對路徑
    src = src.replace(/from '\.\.\/libs\/([^']+)'/g, (m, f) => `from '${libDir}${f}'`);
    src = `globalThis.self = globalThis.self || {};\n${src}\nexport { calcWeeklyFromDaily, calcWeeklyKdj, calcWeeklyRsi, calcPolicyIndicatorSignals, calcPolicyFinalSignals, calcPolicyStats, workerMethods };\n`;
    const out = path.join(TMP, `w-${path.basename(file, '.js')}-${Date.now()}.mjs`);
    fs.writeFileSync(out, src);
    try {
        return await import(pathToFileURL(out).href);
    } finally {
        fs.rmSync(out, { force: true });
    }
}

/** 可重現的亂數（mulberry32） */
function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * 合成日線：幾何隨機漫步 + 週期波動，結束日固定為「今天往前最近的平日」，徽章邏輯才有東西可測
 * @returns {Array} [[YYYYMMDD, open, high, low, close, volume], ...]
 */
export function synthDaily({ seed, years = 12, drift = 0.08, vol = 0.3, cycle = 0 }) {
    const r = rng(seed);
    const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    const days = [];
    const d = new Date(end);
    d.setFullYear(d.getFullYear() - years);
    for (; d <= end; d.setDate(d.getDate() + 1)) if (d.getDay() !== 0 && d.getDay() !== 6) days.push(new Date(d));
    let price = 50;
    const dt = 1 / 252;
    return days.map((day, i) => {
        const wave = cycle ? Math.sin((i / 252) * 2 * Math.PI * cycle) * 0.004 : 0;
        const ret = (drift - (vol * vol) / 2) * dt + vol * Math.sqrt(dt) * gauss() + wave;
        const open = price;
        price = Math.max(0.5, price * Math.exp(ret));
        const hi = Math.max(open, price) * (1 + r() * 0.01);
        const lo = Math.min(open, price) * (1 - r() * 0.01);
        const ymd = `${day.getFullYear()}${String(day.getMonth() + 1).padStart(2, '0')}${String(day.getDate()).padStart(2, '0')}`;
        const f = (v) => Math.round(v * 100) / 100;
        return [ymd, f(open), f(hi), f(lo), f(price), Math.round(1000 + r() * 9000)];
    });
}

export const STOCKS = [
    { id: 'UP', seed: 11, drift: 0.15, vol: 0.28 },
    { id: 'DOWN', seed: 22, drift: -0.05, vol: 0.35 },
    { id: 'WAVE', seed: 33, drift: 0.03, vol: 0.25, cycle: 0.5 },
    { id: 'ETF', seed: 44, drift: 0.07, vol: 0.15 },
    { id: 'WILD', seed: 55, drift: 0.1, vol: 0.6 },
];

// 既有 method 的各種組合（改版後這些輸出必須完全一致）
export const SETTINGS = [
    {
        name: 'default',
        buy: [
            { method: 'kd_gold', limit: 60 },
            { method: 'kd_w', limit: 2 },
            { method: 'previous_buy_down', limit: 5 },
            { method: 'kd_k_value', limit: 25 },
        ],
        sell: [
            { method: 'rsi_m', limit: 2 },
            { method: 'kd_dead', limit: 80 },
            { method: 'rsi_over_bought', limit: 90 },
            { method: 'earn', limit: 0 },
            { method: 'previous_sell_up', limit: 5 },
        ],
        sell1_ratio: 0.33,
        sell2_ratio: 1,
        operationType: '',
    },
    {
        name: 'rsi-mix',
        buy: [
            { method: 'rsi_over_sold', limit: 20 },
            { method: 'rsi_turn_up', limit: 30 },
            { method: 'kd_turn_up', limit: 30 },
            { method: 'rsi_w', limit: 2 },
            { method: 'cost_down', limit: 5 },
        ],
        sell: [
            { method: 'rsi_value', limit: 75 },
            { method: 'rsi_turn_down', limit: 70 },
            { method: 'kd_turn_down', limit: 80 },
            { method: 'rsi_over_bought', limit: 80 },
        ],
        sell1_ratio: 0.5,
        sell2_ratio: 0.25,
        operationType: 'half',
    },
    {
        name: 'dca',
        buy: [{ method: 'monthly_fixed_date_buy', limit: 15 }],
        sell: [],
        sell1_ratio: 0,
        sell2_ratio: 0,
        operationType: 'long',
    },
    {
        name: 'fixed-dates',
        buy: [
            { method: 'annual_fixed_date_buy', limit: '10/01' },
            { method: 'monthly_fixed_date_buy', limit: 5 },
            { method: 'kd_gold', limit: 30 },
        ],
        sell: [
            { method: 'kd_dead', limit: 70 },
            { method: 'annual_fixed_date_sell', limit: '05/01' },
        ],
        sell1_ratio: 1,
        sell2_ratio: 1,
        operationType: 'trade',
    },
    {
        name: 'kd-swing',
        buy: [{ method: 'kd_gold', limit: 40 }],
        sell: [{ method: 'kd_dead', limit: 80 }],
        sell1_ratio: 1,
        sell2_ratio: 1,
        operationType: 'trade',
    },
];

/** 跑一檔股票、一組策略（與 calcSinglePolicy 相同的管線） */
export function runPipeline(W, daily, policySettings, star = 0) {
    const weekly = W.calcWeeklyFromDaily(daily);
    const weeklyKdj = W.calcWeeklyKdj(weekly).data;
    const weeklyRsi = W.calcWeeklyRsi(weekly);
    const ps = JSON.parse(JSON.stringify(policySettings));
    const signals = W.calcPolicyIndicatorSignals({ weeklyKdj, weeklyRsi, weekly, policySettings: ps });
    const final = W.calcPolicyFinalSignals({ policyIndicatorSignals: signals, policySettings: ps, daily, weekly, weeklyKdj, weeklyRsi, star });
    return { weekly, weeklyKdj, weeklyRsi, signals, final };
}

// 另外可用環境變數 POLICY_REAL_DATA 指定真實日線 JSON（{ 股票代碼: [[YYYYMMDD, o, h, l, c, v], ...] }）一起比對
function datasets() {
    const sets = STOCKS.map((s) => ({ id: s.id, daily: synthDaily(s) }));
    const file = process.env.POLICY_REAL_DATA;
    if (file && fs.existsSync(file)) {
        for (const [id, daily] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')))) sets.push({ id: `real-${id}`, daily });
    }
    return sets;
}

async function dump(workerFile, outFile) {
    const W = await loadWorker(workerFile);
    const out = {};
    for (const s of datasets()) {
        const daily = s.daily;
        for (const st of SETTINGS) {
            for (const star of [0, 3]) {
                const { final } = runPipeline(W, daily, st, star);
                out[`${s.id}|${st.name}|star${star}`] = {
                    history: final.history,
                    stats: final.stats,
                    signalBadge: final.signalBadge,
                    signalBadgeReason: final.signalBadgeReason,
                    rawHistory: final.rawHistory.slice(-100),
                };
            }
        }
    }
    fs.writeFileSync(outFile, JSON.stringify(out));
    console.info(`已輸出 ${Object.keys(out).length} 組結果 → ${outFile}`);
}

function diff(a, b) {
    const A = JSON.parse(fs.readFileSync(a, 'utf8'));
    const B = JSON.parse(fs.readFileSync(b, 'utf8'));
    let bad = 0;
    for (const k of Object.keys(A)) {
        for (const f of ['history', 'stats', 'signalBadge', 'signalBadgeReason', 'rawHistory']) {
            if (JSON.stringify(A[k][f]) !== JSON.stringify(B[k]?.[f])) {
                bad++;
                console.log(`✗ ${k} 的 ${f} 不一致`);
            }
        }
    }
    const n = Object.keys(A).length;
    console.log(bad ? `共 ${bad} 處不一致` : `✓ ${n} 組結果（history / stats / signalBadge / rawHistory）完全一致`);
    process.exitCode = bad ? 1 : 0;
}

const [cmd, x, y] = process.argv.slice(2);
if (cmd === 'dump') await dump(path.resolve(x), path.resolve(y));
else if (cmd === 'diff') diff(x, y);
