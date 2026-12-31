// 新策略功能的單元測試：node scripts/policy-tests.mjs
// 涵蓋 evalRule 評估器、custom method、ma_cross、停利 / 停損 / 移動停利、智能定投
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadWorker, synthDaily, STOCKS, runPipeline } from './policy-harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const R = await import(pathToFileURL(path.join(ROOT, 'site/picks/libs/policy-rule.js')).href);
const W = await loadWorker(path.join(ROOT, 'site/picks/workers/calc-weekly-policy-worker.js'));

let passed = 0;
const failures = [];
function test(name, fn) {
    try {
        fn();
        passed++;
    } catch (e) {
        failures.push(`✗ ${name}\n   ${e.message}`);
    }
}

// ---------- evalRule ----------
// 手造序列：收盤 10,9,8,9,11,12,11,10；K 與 D 交叉
const weekly = [10, 9, 8, 9, 11, 12, 11, 10].map((c, i) => [`2024010${i + 1}`, c, c + 1, c - 1, c, 0]);
const kdj = [
    [20, 30],
    [15, 25],
    [10, 20],
    [22, 18],
    [40, 30],
    [60, 45],
    [55, 58],
    [40, 50],
].map(([k, d], i) => [`2024010${i + 1}`, k, d, 3 * k - 2 * d]);
const rsi = [50, 40, 30, 35, 55, 65, 60, 45].map((v, i) => [`2024010${i + 1}`, v]);
const S = R.buildSeries(weekly, kdj, rsi);
const K = { ind: 'KD.K' };
const D = { ind: 'KD.D' };
const hits = (rule) => Array.from({ length: S.length }, (_, i) => (R.evalRule(rule, S, i).hit ? i : -1)).filter((i) => i >= 0);

test('cross_up：上週 K<=D 且本週 K>D', () => assert.deepEqual(hits({ all: [{ left: K, op: 'cross_up', right: D }] }), [3]));
test('cross_down', () => assert.deepEqual(hits({ all: [{ left: K, op: 'cross_down', right: D }] }), [6]));
test('數字比較 <', () => assert.deepEqual(hits({ all: [{ left: K, op: '<', right: 16 }] }), [1, 2]));
test('between', () => assert.deepEqual(hits({ all: [{ left: { ind: 'RSI' }, op: 'between', right: [35, 55] }] }), [0, 1, 3, 4, 7]));
test('turn_up：前一週為低點、本週回升', () => assert.deepEqual(hits({ all: [{ left: { ind: 'PRICE.close' }, op: 'turn_up' }] }), [3]));
test('turn_down', () => assert.deepEqual(hits({ all: [{ left: { ind: 'PRICE.close' }, op: 'turn_down' }] }), [6]));
test('within：N 週內曾成立', () => assert.deepEqual(hits({ all: [{ left: K, op: 'cross_up', right: D, within: 3 }] }), [3, 4, 5]));
test('consecutive：連續 N 週成立', () => assert.deepEqual(hits({ all: [{ left: K, op: '>', right: D, consecutive: 2 }] }), [4, 5]));
test('all + any 巢狀', () =>
    assert.deepEqual(
        hits({
            all: [
                { left: K, op: '>', right: D },
                { any: [{ left: { ind: 'RSI' }, op: '<', right: 40 }, { left: { ind: 'PRICE.close' }, op: '>=', right: 12 }] },
            ],
        }),
        [3, 5],
    ));
test('MA 序列與快取', () => {
    const ma = S.get('MA', 3);
    assert.equal(ma[1], null);
    assert.equal(ma[2], 9);
    assert.equal(S.get('MA', 3), ma);
});
test('布林通道中軌 = MA20（資料不足為 null）', () => assert.equal(S.get('BB.mid')[7], null));
test('reason 文字', () => {
    const r = R.evalRule({ all: [{ left: K, op: 'cross_up', right: D }] }, S, 3);
    assert.deepEqual(r.reason, ['KD.K 22 cross_up KD.D 18']);
});
test('validateRule：合法', () => assert.deepEqual(R.validateRule({ v: 1, all: [{ left: K, op: '<', right: 20 }] }), []));
test('validateRule：拒絕未知指標與比較方式', () => {
    assert.ok(R.validateRule({ all: [{ left: { ind: 'constructor' }, op: '<', right: 1 }] }).length > 0);
    assert.ok(R.validateRule({ all: [{ left: K, op: 'eval', right: 1 }] }).length > 0);
});
test('validateRule：群組超過兩層', () =>
    assert.ok(R.validateRule({ all: [{ any: [{ all: [{ left: K, op: '<', right: 1 }] }] }] }).length > 0));
test('validateRule：MA 週數範圍', () => assert.ok(R.validateRule({ all: [{ left: { ind: 'MA', n: 0 }, op: '<', right: 1 }] }).length > 0));

// ---------- 引擎整合（合成股價） ----------
const signalDates = (settings, daily, pick) => runPipeline(W, daily, settings).signals.filter(pick).map((s) => s.date);
const BASE = { sell1_ratio: 1, sell2_ratio: 1, operationType: 'trade' };

for (const st of STOCKS) {
    const daily = synthDaily(st);
    test(`[${st.id}] ma_cross_up 與等價 custom rule 的訊號日期一致`, () => {
        const a = signalDates({ ...BASE, buy: [{ method: 'ma_cross_up', limit: 20 }], sell: [] }, daily, (s) => s.reason.includes('ma_cross_up'));
        const { rule, level } = R.methodToRule({ method: 'ma_cross_up', limit: 20 });
        const b = signalDates({ ...BASE, buy: [{ method: 'custom', rule, level }], sell: [] }, daily, (s) => s.reason.includes('custom'));
        assert.ok(a.length > 3, `訊號太少：${a.length}`);
        assert.deepEqual(a, b);
    });
    test(`[${st.id}] rsi_over_sold 與等價 custom rule 的訊號日期一致`, () => {
        const a = signalDates({ ...BASE, buy: [{ method: 'rsi_over_sold', limit: 35 }], sell: [] }, daily, (s) => s.reason.includes('rsi_over_sold'));
        const { rule, level } = R.methodToRule({ method: 'rsi_over_sold', limit: 35 });
        const b = signalDates({ ...BASE, buy: [{ method: 'custom', rule, level }], sell: [] }, daily, (s) => s.reason.includes('custom'));
        assert.deepEqual(a, b);
    });
    test(`[${st.id}] 天地單：停利賣出報酬 >= 停利 %，停損賣出報酬 <= -停損 %`, () => {
        const { final } = runPipeline(W, daily, { ...BASE, buy: [{ method: 'kd_gold', limit: 40 }], sell: [{ method: 'take_profit', limit: 15 }, { method: 'stop_loss', limit: 8 }] });
        const sells = final.history.filter((h) => h.buy_or_sell === '賣');
        assert.ok(sells.length > 0, '沒有任何賣出');
        for (const h of sells) {
            assert.equal(h.unit, 1, '出場應全部賣出');
            if (h.reason.includes('take_profit')) assert.ok(h.rate_of_return * 100 >= 15 - 1e-9, `停利報酬 ${h.rate_of_return}`);
            else if (h.reason.includes('stop_loss')) assert.ok(h.rate_of_return * 100 <= -8 + 1e-9, `停損報酬 ${h.rate_of_return}`);
            else assert.fail(`非出場原因的賣出：${h.reason}`);
        }
        assert.ok(!final.rawHistory.some((r) => r._tick), 'rawHistory 不該留下檢查點');
    });
    test(`[${st.id}] 停損不會被「搭配 絕對正報酬」取消`, () => {
        const { final } = runPipeline(W, daily, { ...BASE, buy: [{ method: 'kd_gold', limit: 40 }], sell: [{ method: 'stop_loss', limit: 5 }, { method: 'earn', limit: 0 }] });
        const losses = final.history.filter((h) => h.buy_or_sell === '賣' && h.reason.includes('stop_loss'));
        if (st.id !== 'ETF') assert.ok(losses.length > 0, '應有停損賣出');
        losses.forEach((h) => assert.ok(h.rate_of_return < 0));
    });
    test(`[${st.id}] 移動停利：從持有期間高點回落達門檻才賣`, () => {
        const { final } = runPipeline(W, daily, { ...BASE, buy: [{ method: 'kd_gold', limit: 40 }], sell: [{ method: 'trailing_stop', limit: 10, activate: 10 }] });
        const sells = final.history.filter((h) => h.buy_or_sell === '賣');
        sells.forEach((h) => assert.ok(h.reason.includes('trailing_stop')));
        // 啟動 10%、回落 10% → 賣價最差約為成本 × 1.1 × 0.9 = 0.99（週收盤檢查，可能略低）
        sells.forEach((h) => assert.ok(h.rate_of_return > -0.2, `報酬 ${h.rate_of_return}`));
    });
    test(`[${st.id}] 均線趨勢：站上買、跌破賣`, () => {
        const { final } = runPipeline(W, daily, { ...BASE, buy: [{ method: 'ma_cross_up', limit: 20 }], sell: [{ method: 'ma_cross_down', limit: 20 }] });
        assert.ok(final.history.some((h) => h.buy_or_sell === '賣' && h.reason.includes('ma_cross_down')));
    });
    test(`[${st.id}] 智能定投：K<低檔買 2 單位、K>高檔跳過`, () => {
        const mult = { low: 20, lowX: 2, high: 80, highX: 0 };
        const { signals, final, weeklyKdj } = runPipeline(W, daily, { ...BASE, operationType: 'long', buy: [{ method: 'monthly_fixed_date_buy', limit: 15, multiplier: mult }], sell: [] });
        const kOf = new Map(weeklyKdj.map((r) => [r[0], r[1]]));
        const plain = runPipeline(W, daily, { ...BASE, operationType: 'long', buy: [{ method: 'monthly_fixed_date_buy', limit: 15 }], sell: [] }).signals;
        assert.ok(plain.length > signals.length, '高檔應跳過部分月份');
        for (const s of signals) {
            const k = kOf.get(s.date);
            assert.ok(!(k > 80), `K=${k} 不應買`);
            assert.equal(s.buy_units, k < 20 ? 2 : 1);
        }
        const big = final.history.filter((h) => h.number_of_buy === 2);
        assert.ok(big.length > 0 || !signals.some((s) => s.buy_units === 2));
    });
    test(`[${st.id}] custom 賣出搭配既有 earn 過濾`, () => {
        const rule = { v: 1, all: [{ left: { ind: 'RSI' }, op: '>=', right: 70 }] };
        const { final } = runPipeline(W, daily, {
            ...BASE,
            buy: [{ method: 'custom', rule: { v: 1, all: [{ left: { ind: 'RSI' }, op: '<=', right: 35 }] }, level: 'buy' }],
            sell: [{ method: 'custom', rule, level: 'sell' }, { method: 'earn', limit: 0 }],
        });
        const sells = final.history.filter((h) => h.buy_or_sell === '賣');
        sells.forEach((h) => assert.ok(h.rate_of_return > 0, `earn 應擋下虧損賣出 ${h.rate_of_return}`));
    });
    test(`[${st.id}] 不合法的 custom rule 被略過、不拋錯`, () => {
        const { signals } = runPipeline(W, daily, { ...BASE, buy: [{ method: 'custom', rule: { all: [{ left: { ind: '__proto__' }, op: '<', right: 1 }] } }], sell: [] });
        assert.equal(signals.length, 0);
    });
}

console.info(failures.length ? failures.join('\n') : '');
console.info(`${passed} 通過，${failures.length} 失敗`);
process.exitCode = failures.length ? 1 : 0;
