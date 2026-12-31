/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 開發者工具（移植 iKDx 的 #/xd 頁）：網址加上 #/xd 會開啟這個對話框。
// 重建技術指標、載入預設股票清單（含範例交易）、載入預設資產清單、載入預設預算清單
import * as store from './store.js';
import * as A from './asset-store.js';
import * as B from './budget-store.js';
import { t, esc, toast, openDialog, confirmDialog } from './util.js';

export const XD_HASH = '#/xd';

// 「方框 + 文字 + 加號」的圖示：stock2 / asset1 / asset2 只差文字與顏色
const PLUS = (c) =>
    `<circle cx="20" cy="20" r="5" fill="${c}"/><line x1="20" y1="17" x2="20" y2="23" stroke="white" stroke-width="1.8" stroke-linecap="round"/><line x1="17" y1="20" x2="23" y2="20" stroke="white" stroke-width="1.8" stroke-linecap="round"/>`;
const badge = (text, c, fill) =>
    `<svg width="28" height="28" viewBox="0 0 28 28" fill="none"><rect x="6" y="8" width="16" height="14" rx="2" stroke="${c}" stroke-width="2.5" fill="${fill}"/><text x="14" y="18" text-anchor="middle" font-size="9" font-weight="bold" fill="${c}">${text}</text>${PLUS(c)}</svg>`;
const ICON_SVG = {
    rebuild:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none"><circle cx="14" cy="14" r="9" stroke="#E65100" stroke-width="2.5" fill="#FFF3E0"/><path d="M10 14 Q14 8 18 14 Q14 20 10 14Z" fill="#E65100"/><path d="M14 9 L14 5 M14 23 L14 19 M9 14 L5 14 M23 14 L19 14" stroke="#E65100" stroke-width="2" stroke-linecap="round"/></svg>',
    stock1: `<svg width="28" height="28" viewBox="0 0 28 28" fill="none"><rect x="6" y="8" width="16" height="14" rx="2" stroke="#9C27B0" stroke-width="2.5" fill="#F3E5F5"/><line x1="10" y1="12" x2="18" y2="12" stroke="#9C27B0" stroke-width="2" stroke-linecap="round"/><line x1="10" y1="16" x2="18" y2="16" stroke="#9C27B0" stroke-width="2" stroke-linecap="round"/><line x1="10" y1="20" x2="14" y2="20" stroke="#9C27B0" stroke-width="2" stroke-linecap="round"/>${PLUS('#9C27B0')}</svg>`,
    stock2: badge('2', '#FF9800', '#FFF3E0'),
    asset1: badge('A', '#4CAF50', '#E8F5E9'),
    asset2: badge('A2', '#2196F3', '#E3F2FD'),
    budget1: badge('B', '#E67E22', '#FDF2E9'),
};
const ARROW = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M6 4L10 8L6 12" stroke="#c8c9cc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

async function fetchJson(file) {
    const url = new URL(file, import.meta.url);
    const r = await fetch(url);
    if (!r.ok) throw new Error(t('無法載入 {file}（HTTP {status}，{url}）', { file, status: r.status, url: url.href }));
    return r.json();
}

// 載入股票清單：成功後關閉對話框（iKDx 載入後會回首頁，讓使用者看到新清單）
const loadStocks = (file, done) => async () => {
    const { count, withTrade } = await store.replaceAll(Object.values(await fetchJson(file)));
    dlg?.close();
    return done(count, withTrade);
};
const loadAssets = (file, label) => async () => t('已載入 {n} 筆預設資產', { n: await A.loadDefault(await fetchJson(file), label) });

const ITEMS = [
    {
        icon: 'rebuild',
        title: '重建所有技術指標（KDJ/RSI）',
        failTitle: '重建技術指標',
        message: '這將清除所有股票的 KDJ/RSI 快取，並重新從完整歷史資料計算。\n\n適用情況：KDJ/RSI 數值看起來與其他裝置不一致時。\n\n過程需要數分鐘，確定要繼續嗎？',
        ok: '確定重建',
        run: async () => {
            if (!store.all().length) await store.init(); // 個股頁還沒開過，清單還沒載入
            const { count, failed } = await store.rebuildAll();
            if (failed.length) {
                console.error('[xd] 重建失敗的股票', failed);
                throw new Error(t('{count} 支中有 {n} 支重建失敗：{list}', { count, n: failed.length, list: failed.map((f) => `${f.id}（${f.err}）`).join('、') }));
            }
            return t('已清除技術指標快取並重新計算 {n} 支股票', { n: count });
        },
    },
    {
        icon: 'stock1',
        title: '載入預設股票清單1（含範例交易）',
        message: '這將會清除您目前的股票清單，並載入預設股票清單1及範例交易記錄。確定要繼續嗎？',
        run: loadStocks('./default_stock_list_1.json', (count, n) => t('已載入 {count} 支預設股票（{n} 支含範例交易記錄），正在更新資料...', { count, n })),
    },
    {
        icon: 'stock2',
        title: '載入預設股票清單2（含範例交易）',
        message: '這將會清除您目前的股票清單，並載入預設股票清單2及範例交易記錄。確定要繼續嗎？',
        run: loadStocks('./default_stock_list_2.json', (count) => t('已載入 {count} 支範例股票（各含1筆交易記錄），正在更新資料...', { count })),
    },
    {
        icon: 'asset1',
        title: '載入預設資產清單1',
        message: '這將會清除您目前的資產清單，並載入預設資產清單1。確定要繼續嗎？',
        run: loadAssets('./default_asset_list_1.json', '載入預設資產清單1'),
    },
    {
        icon: 'asset2',
        title: '載入預設資產清單2',
        message: '這將會清除您目前的資產清單，並載入預設資產清單2。確定要繼續嗎？',
        run: loadAssets('./default_asset_list_2.json', '載入預設資產清單2'),
    },
    {
        icon: 'budget1',
        title: '載入預設預算清單',
        message: '這將會清除您目前的預算清單，並載入預設預算清單。確定要繼續嗎？',
        run: async () => t('已載入 {n} 筆預設預算', { n: await B.loadDefault(await fetchJson('./default_budget_list_1.json')) }),
    },
];

let dlg = null;
let busy = false;

async function onItem(it) {
    if (busy) return toast(t('處理中，請稍候…'));
    const ok = await confirmDialog(esc(t(it.message)).replace(/\n/g, '<br>'), { ok: it.ok || '確定載入', danger: true });
    if (!ok) return;
    busy = true;
    dlg?.el.classList.add('xd-busy');
    toast(t('處理中…'));
    try {
        toast(await it.run());
    } catch (e) {
        console.error(`[xd] ${it.title} 失敗`, e);
        toast(`${t(it.failTitle || it.title)}${t('失敗')}：${e.message}`);
    } finally {
        busy = false;
        dlg?.el.classList.remove('xd-busy');
    }
}

export function openXd() {
    if (dlg) return;
    dlg = openDialog({
        title: t('開發者工具'),
        cls: 'xd',
        html: `<div class="xd-list">${ITEMS.map(
            (it, i) => `<button class="xd-item" data-i="${i}"><span class="xd-ic">${ICON_SVG[it.icon]}</span><span class="xd-tt">${t(it.title)}</span>${ARROW}</button>`,
        ).join('')}</div>`,
        foot: `<button class="pk-btn" data-back>${t('返回首頁')}</button>`,
        onClose: () => {
            dlg = null;
            if (location.hash === XD_HASH) history.replaceState(null, '', location.pathname + location.search);
        },
    });
    dlg.body.addEventListener('click', (e) => {
        const b = e.target.closest('[data-i]');
        if (b) onItem(ITEMS[+b.dataset.i]);
    });
    dlg.foot.addEventListener('click', (e) => e.target.closest('[data-back]') && dlg.close());
}
