// 簡易策略範本（類似派網 / 幣安的策略機器人）。
// 每個範本只是「產生 policySettings 的函式」：build(params) → { operationType, sell1_ratio, sell2_ratio, buy, sell }，
// 所以回測、訊號、徽章全部沿用同一套 worker 管線，不另寫引擎。
// params：畫面上可調的 1～3 個參數；grid：一鍵最佳化時要掃描的參數值（其餘參數維持目前值）

const KD_GOLD_ENTRY = 40;

// 進場方式（天地單可選）
const ENTRY_CHOICES = [
    { value: 'kd_gold', label: '週 KD 黃金交叉' },
    { value: 'monthly', label: '每月定投' },
];
const entryItem = (entry, day = 15) =>
    entry === 'monthly' ? { method: 'monthly_fixed_date_buy', limit: day } : { method: 'kd_gold', limit: KD_GOLD_ENTRY };

const num = (key, label, def, min, max, unit = '', step = 1) => ({ key, label, type: 'number', default: def, min, max, step, unit });

export const TEMPLATES = [
    {
        id: 'smart_dca',
        icon: '🧠',
        name: '智能定投',
        recommended: true,
        desc: '每月固定日定投；週 K 在低檔時買 2 單位，在高檔時這個月跳過。',
        params: [num('day', '扣款日', 15, 1, 28, '日'), num('low', '週 K 低於', 20, 5, 50, '買 2 單位'), num('high', '週 K 高於', 80, 50, 95, '跳過')],
        grid: { low: [15, 20, 25, 30, 35], high: [70, 75, 80, 85, 90] },
        noSell: true,
        build: ({ day, low, high }) => ({
            operationType: 'long',
            sell1_ratio: 0,
            sell2_ratio: 0,
            buy: [{ method: 'monthly_fixed_date_buy', limit: day, multiplier: { low, lowX: 2, high, highX: 0 } }],
            sell: [],
        }),
    },
    {
        id: 'dca',
        icon: '📆',
        name: '定期定額',
        desc: '每月固定日買 1 單位，長期持有不賣出。',
        params: [num('day', '扣款日', 15, 1, 28, '日')],
        grid: { day: [1, 5, 10, 15, 20, 25] },
        noSell: true,
        build: ({ day }) => ({
            operationType: 'long',
            sell1_ratio: 0,
            sell2_ratio: 0,
            buy: [{ method: 'monthly_fixed_date_buy', limit: day }],
            sell: [],
        }),
    },
    {
        id: 'oco',
        icon: '🎯',
        name: '天地單',
        desc: '買進後同時設停利（天）與停損（地），以平均成本計算，先碰到哪個就全部賣出。',
        params: [
            { key: 'entry', label: '進場', type: 'choice', default: 'kd_gold', choices: ENTRY_CHOICES },
            num('tp', '停利', 15, 1, 200, '%'),
            num('sl', '停損', 8, 1, 80, '%'),
        ],
        grid: { tp: [8, 10, 15, 20, 25, 30, 40], sl: [5, 8, 10, 15, 20, 25] },
        build: ({ entry, tp, sl }) => ({
            operationType: 'trade',
            sell1_ratio: 1,
            sell2_ratio: 1,
            buy: [entryItem(entry)],
            sell: [
                { method: 'take_profit', limit: tp },
                { method: 'stop_loss', limit: sl },
            ],
        }),
    },
    {
        id: 'trailing',
        icon: '📈',
        name: '移動停利',
        desc: '週 KD 40 以下黃金交叉買進；獲利達啟動門檻後，從持有期間最高點回落就全部賣出。',
        params: [num('activate', '啟動門檻', 10, 0, 100, '%'), num('drop', '回落', 10, 2, 50, '%')],
        grid: { activate: [0, 5, 10, 15, 20, 30], drop: [5, 8, 10, 12, 15, 20] },
        build: ({ activate, drop }) => ({
            operationType: 'trade',
            sell1_ratio: 1,
            sell2_ratio: 1,
            buy: [{ method: 'kd_gold', limit: KD_GOLD_ENTRY }],
            sell: [{ method: 'trailing_stop', limit: drop, activate }],
        }),
    },
    {
        id: 'kd_swing',
        icon: '〰',
        name: '波段 KD',
        desc: '週 KD 在低檔黃金交叉時買進，在高檔死亡交叉時全部賣出。',
        params: [num('low', '黃金交叉', 40, 10, 70, '以下'), num('high', '死亡交叉', 80, 40, 95, '以上')],
        grid: { low: [20, 30, 40, 50, 60], high: [60, 70, 75, 80, 85, 90] },
        build: ({ low, high }) => ({
            operationType: 'trade',
            sell1_ratio: 1,
            sell2_ratio: 1,
            buy: [{ method: 'kd_gold', limit: low }],
            sell: [{ method: 'kd_dead', limit: high }],
        }),
    },
    {
        id: 'dip',
        icon: '⬇',
        name: '逢跌加碼',
        desc: '週 KD 黃金交叉時買進；3 個月內要比上次買價再跌 X% 才加碼，平均成本賺 Y% 全部出場。',
        params: [num('drop', '再跌', 10, 1, 50, '%'), num('tp', '停利', 15, 1, 200, '%')],
        grid: { drop: [5, 8, 10, 15, 20], tp: [10, 15, 20, 30, 40] },
        build: ({ drop, tp }) => ({
            operationType: 'trade',
            sell1_ratio: 1,
            sell2_ratio: 1,
            buy: [
                { method: 'kd_gold', limit: 50 },
                { method: 'previous_buy_down', limit: drop },
            ],
            sell: [{ method: 'take_profit', limit: tp }],
        }),
    },
    {
        id: 'ma_trend',
        icon: '📊',
        name: '均線趨勢',
        desc: '週收盤站上 N 週均線就買進，跌破就全部賣出（順勢操作）。',
        params: [num('n', '均線', 20, 5, 120, '週')],
        grid: { n: [10, 13, 20, 26, 30, 40, 52, 60] },
        build: ({ n }) => ({
            operationType: 'trade',
            sell1_ratio: 1,
            sell2_ratio: 1,
            buy: [{ method: 'ma_cross_up', limit: n }],
            sell: [{ method: 'ma_cross_down', limit: n }],
        }),
    },
];

export const templateById = (id) => TEMPLATES.find((tpl) => tpl.id === id) || null;

/** 預設參數，並用已存的參數覆蓋（夾在 min / max 之間） */
export function normalizeParams(tpl, saved = {}) {
    const out = {};
    for (const p of tpl.params) {
        let v = saved?.[p.key] ?? p.default;
        if (p.type === 'number') {
            v = Number(v);
            if (!Number.isFinite(v)) v = p.default;
            v = Math.min(p.max, Math.max(p.min, v));
        } else if (p.type === 'choice' && !p.choices.some((c) => c.value === v)) v = p.default;
        out[p.key] = v;
    }
    return out;
}

/** 產生 policySettings（比例轉成字串，跟進階分頁的 form 一致），並記下範本來源 */
export function buildSettings(tpl, params) {
    const s = tpl.build(params);
    return {
        operationType: s.operationType,
        sell1_ratio: String(s.sell1_ratio),
        sell2_ratio: String(s.sell2_ratio),
        buy: s.buy,
        sell: s.sell,
        template: { id: tpl.id, params: { ...params } },
    };
}

/** 一鍵最佳化的參數組合（grid 的笛卡兒積；不在 grid 裡的參數用目前值） */
export function gridCombos(tpl, params) {
    let combos = [{ ...params }];
    for (const [key, values] of Object.entries(tpl.grid || {})) {
        const next = [];
        for (const c of combos) for (const v of values) next.push({ ...c, [key]: v });
        combos = next;
    }
    return combos;
}
