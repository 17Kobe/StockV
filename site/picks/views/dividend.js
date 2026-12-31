/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// 殖利率（移植 iKDx components/stock/DialogDividend.vue）
// 年度殖利率柱狀圖（含數值標籤）、近 5 年統計、近 12 個月殖利率，以及逐筆配息表（依年份分隔）
import { openView, embedView, useCss, makeChart } from './shell.js';
import * as store from '../store.js';
import { dayjs, loadChart } from '../libs/chart-lib.js';
import { esc, isDark, tn, t } from '../util.js';

useCss('./dividend.css');

export function open(stockId, opts = {}) {
    const s = store.get(stockId);
    return openView({
        title: `${tn(s?.name ?? '')} - ${t('殖利率')}`,
        variant: 'dialog',
        size: 'xl', // 電腦版：表格 / 統計放右欄（見 shell.css），一個畫面看完
        render: (body, api) => render(body, api, stockId, opts),
    });
}

export function mount(container, stockId, opts = {}) {
    return embedView(container, { render: (body, api) => render(body, api, stockId, opts) });
}

/** 依 iKDx 的資料形狀重算指標（iKDx 用 312 週週線 + 一年日線算 metric；自選清單存的週線較短） */
async function calcMetric(st) {
    try {
        const d = st.data || {};
        const r = await store.runTask('stats', 'calcSingleMeticData', {
            stock: {
                id: st.id,
                name: st.name,
                type: st.type,
                lastPrice: st.lastPrice,
                data: { eps: d.eps, roe: d.roe, dividend: d.dividend, daily: d.daily || [], weekly: d.weekly || [] },
            },
        });
        if (r?.success && r.data) return r.data;
    } catch (e) {
        console.warn('[dividend] 指標計算失敗', e);
    }
    return st.metric || {};
}

/** 依日期查 USD/TWD 匯率（找不到就用最近日期） */
function makeRateLookup(data) {
    return (targetDate) => {
        if (!data || !data.length || !targetDate) return 1;
        const targetFormatted = String(targetDate).replace(/-/g, '');
        const found = data.find((item) => String(item[0]) === targetFormatted);
        if (found) return parseFloat(found[4]) || 1;
        const targetTime = new Date(targetDate).getTime();
        if (isNaN(targetTime)) return 1;
        let closestRate = 1;
        let closestDiff = Infinity;
        for (const item of data) {
            const d = String(item[0] ?? '');
            if (d && d.length === 8) {
                const itemTime = new Date(`${d.substring(0, 4)}-${d.substring(4, 6)}-${d.substring(6, 8)}`).getTime();
                if (!isNaN(itemTime)) {
                    const diff = Math.abs(itemTime - targetTime);
                    if (diff < closestDiff) {
                        closestDiff = diff;
                        closestRate = parseFloat(item[4]) || 1;
                    }
                }
            }
        }
        return closestRate;
    };
}

/** 股利原始資料統一欄位 */
function normalizeDividend(raw) {
    if (!raw || !raw.length) return [];
    return raw.map((item) => {
        const get = (...keys) => {
            for (const k of keys) if (item[k] !== undefined && item[k] !== null) return item[k];
            return null;
        };
        return {
            date: get('date', 'CashExDividendTradingDate', 'CashExDividendDate') || null,
            CashExDividendTradingDate: get('CashExDividendTradingDate', 'CashExDividendDate') || null,
            CashEarningsDistribution: Number(get('CashEarningsDistribution', 'cashEarningsDistribution', 'CashDividendAmount', 'cashDividendAmount') || 0),
            CashDividendPaymentDate: get('CashDividendPaymentDate', 'cashDividendPaymentDate') || null,
            StockEarningsDistribution: Number(get('StockEarningsDistribution', 'stockEarningsDistribution') || 0),
            StockExDividendTradingDate: get('StockExDividendTradingDate', 'stockExDividendDate') || null,
        };
    });
}

/** 殖利率樣式 */
function getYieldClass(yieldRate) {
    if (yieldRate === '-') return '';
    const rate = parseFloat(yieldRate);
    if (rate >= 5) return 'high';
    if (rate >= 3) return 'medium';
    return '';
}

/** 把 iKDx 的 computed 全部算成一份畫面資料 */
export function computeDividend(st, dividendYield, usdDaily, dark) {
    const stockData = st?.data ?? {};
    const isUSD = st?.currency === 'USD';
    const getExchangeRateByDate = makeRateLookup(usdDaily);
    const dividendData = normalizeDividend(stockData.dividend || []);

    // 最近收盤價（store 的 lastPrice 優先，否則從週線推）
    const resolvedLastPrice = (() => {
        if (st?.lastPrice) return st.lastPrice;
        if (stockData.lastPrice) return stockData.lastPrice;
        const weekly = stockData.weekly || stockData.data?.weekly || [];
        if (weekly && weekly.length) {
            const last = weekly[weekly.length - 1];
            if (Array.isArray(last)) {
                if (last.length === 2) return Number(last[1]) || null;
                if (last.length >= 5) return Number(last[4]) || null;
            }
        }
        return null;
    })();

    // 最新殖利率：近 12 個月所有配息（現金 + 股票×10）/ 最新收盤價
    const latestYieldCalc = (() => {
        if (!dividendData.length || !resolvedLastPrice) return null;
        const oneYearAgo = dayjs().subtract(1, 'year');
        let trailingSum = 0;
        let hasRecord = false;
        for (const item of dividendData) {
            const exDate = item.CashExDividendTradingDate || item.StockExDividendTradingDate;
            if (!exDate) continue;
            if (!dayjs(exDate).isAfter(oneYearAgo)) continue;
            const amount = (item.CashEarningsDistribution || 0) + (item.StockEarningsDistribution || 0) * 10;
            if (amount > 0) {
                trailingSum += amount;
                hasRecord = true;
            }
        }
        if (!hasRecord || trailingSum === 0) return null;
        return (trailingSum / resolvedLastPrice) * 100;
    })();
    const latestYield = latestYieldCalc != null ? `${latestYieldCalc.toFixed(2)} %` : '-';

    // 圖表（worker 算好的年度殖利率）
    const yearlyDetails = dividendYield?.yearlyDetails || [];
    const chartData = yearlyDetails.length
        ? {
              labels: yearlyDetails.map((y) => y.year.toString()),
              datasets: [
                  {
                      data: yearlyDetails.map((y) => y.yieldRate),
                      backgroundColor: dark ? 'rgba(52, 199, 155, 0.55)' : 'rgba(22, 163, 120, 0.5)',
                      borderColor: dark ? 'rgba(110, 231, 192, 0.9)' : 'rgba(15, 128, 92, 0.95)',
                      borderWidth: 1.5,
                      borderRadius: 4,
                      barThickness: 35,
                  },
              ],
          }
        : { labels: [], datasets: [] };
    const maxValue = yearlyDetails.length > 0 ? Math.max(...yearlyDetails.map((y) => y.yieldRate), 0) : 0;
    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: dark ? 'rgba(30,30,30,0.95)' : 'rgba(255,255,255,0.95)',
                titleColor: dark ? '#fff' : '#333',
                bodyColor: dark ? '#ccc' : '#555',
                titleFont: { size: 12 },
                bodyFont: { size: 12 },
                callbacks: { label: (context) => t('殖利率: {v} %', { v: context.parsed.y.toFixed(2) }) },
            },
            datalabels: {
                anchor: 'end',
                align: 'top',
                color: dark ? '#6ee7c0' : '#0f8a68',
                font: { size: 12, weight: 'bold' },
                formatter: (value) => `${value.toFixed(2)} %`,
            },
        },
        scales: {
            x: {
                ticks: { color: dark ? '#888' : '#666', font: { size: 12 } },
                grid: { display: false },
            },
            y: {
                type: 'linear',
                min: 0,
                max: maxValue * 1.3,
                ticks: { color: dark ? '#888' : '#666', font: { size: 12 }, callback: (v) => `${v.toFixed(1)} %` },
                grid: { color: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' },
                title: { display: true, text: t('殖利率 (%)'), color: dark ? '#888' : '#666', font: { size: 12 } },
            },
        },
    };

    // 表格（新到舊，年份之間插分隔線）
    const tableData = [];
    if (dividendData.length) {
        const sorted = [...dividendData].sort((a, b) => dayjs(b.date).valueOf() - dayjs(a.date).valueOf());
        const dividendYieldMap = dividendYield?.dividendYieldMap || {};
        let prevYear = null;
        for (const item of sorted) {
            const itemYear = dayjs(item.date).year();
            if (prevYear !== null && prevYear !== itemYear) tableData.push({ isYearSeparator: true, year: itemYear });
            prevYear = itemYear;
            const yieldInfo = dividendYieldMap[item.date];
            const yieldRateValue = yieldInfo?.yieldRate != null ? `${yieldInfo.yieldRate.toFixed(2)} %` : '-';

            if (item.CashEarningsDistribution > 0) {
                const exDate = item.CashExDividendTradingDate ? dayjs(item.CashExDividendTradingDate).format('YYYY-MM-DD') : '-';
                const payDate = item.CashDividendPaymentDate ? dayjs(item.CashDividendPaymentDate).format('YYYY-MM-DD') : '-';
                let dividendText;
                if (isUSD) {
                    const rate = getExchangeRateByDate(item.CashExDividendTradingDate || item.date);
                    const twdAmount = (item.CashEarningsDistribution * rate).toFixed(0);
                    dividendText = `現金 ( $${item.CashEarningsDistribution.toFixed(4)} USD ≈ ${twdAmount} 元 )`;
                } else {
                    dividendText = `現金 ( ${item.CashEarningsDistribution.toFixed(2)} 元 )`;
                }
                tableData.push({ exDate, dividendText, payDate, yieldRate: yieldRateValue, isCash: true, isStock: false });
            }

            if (item.StockEarningsDistribution > 0) {
                const exDate = item.StockExDividendTradingDate ? dayjs(item.StockExDividendTradingDate).format('YYYY-MM-DD') : '-';
                let dividendText;
                if (isUSD) {
                    const rate = getExchangeRateByDate(item.StockExDividendTradingDate || item.date);
                    const twdAmount = (item.StockEarningsDistribution * 10 * rate).toFixed(0);
                    dividendText = `股票 ( ${item.StockEarningsDistribution.toFixed(4)} USD ≈ ${twdAmount} 元 )`;
                } else {
                    dividendText = `股票 ( ${item.StockEarningsDistribution.toFixed(2)} 元 )`;
                }
                tableData.push({ exDate, dividendText, payDate: exDate, yieldRate: yieldRateValue, isCash: false, isStock: true });
            }
        }
    }

    return { latestYield, chartData, chartOptions, tableData };
}

const pct = (v) =>
    `<span style="font-size: 14px">${v != null ? v.toFixed(2) : '-'}</span>${v != null ? '<span style="font-size: 12px"> %</span>' : ''}`;
const pctText = (s) => `<span style="font-size: 14px">${esc(s.replace(/ %$/, ''))}</span>${s && s !== '-' ? '<span style="font-size: 12px"> %</span>' : ''}`;

function dividendCell(row) {
    const text = row.dividendText;
    let inner;
    if (text.includes('元')) {
        const m = text.match(/\d+\.\d+/);
        inner = `${esc(t(text.split('(')[0].trim()))} <span>( </span><span style="font-size: 14px">${esc(m ? m[0] : '')}</span><span style="font-size: 12px">${t(' 元')} </span><span>)</span>`;
    } else inner = esc(text);
    return `<span class="${row.isCash ? 'cash-tag' : 'stock-tag'}">${inner}</span>`;
}

function tableRows(rows) {
    if (!rows.length) return `<tr><td colspan="4" class="no-data">${t('暫無資料')}</td></tr>`;
    return rows
        .map((row) =>
            row.isYearSeparator
                ? '<tr class="year-separator-row"><td colspan="4"><div class="year-divider"></div></td></tr>'
                : `<tr class="${row.isCash ? 'cash-row' : ''}${row.isStock ? 'stock-row' : ''}">
                    <td class="col-date">${esc(row.exDate)}</td>
                    <td class="col-dividend">${dividendCell(row)}</td>
                    <td class="col-date">${esc(row.payDate)}</td>
                    <td class="col-yield ${getYieldClass(row.yieldRate)}">${pctText(row.yieldRate)}</td>
                  </tr>`,
        )
        .join('');
}

async function render(body, api, stockId) {
    body.classList.add('ikx-dv');
    body.innerHTML = `<div class="chart-section"><div class="loading">${t('載入中...')}</div></div>`;
    let chart = null;
    let alive = true;
    let seq = 0;
    let usdDaily = null;

    async function draw() {
        const my = ++seq;
        const st = await store.getIkdxStock(stockId);
        if (!alive || my !== seq) return;
        if (!st) {
            body.innerHTML = `<div class="chart-section"><div class="no-data">${t('暫無足夠資料繪製圖表')}</div></div>`;
            return;
        }
        const [metric] = await Promise.all([
            calcMetric(st),
            st.currency === 'USD' && !usdDaily
                ? store
                      .fetchUsdDaily()
                      .then((d) => (usdDaily = d || []))
                      .catch((e) => console.warn('取得 USD 匯率資料失敗:', e))
                : null,
        ]);
        if (!alive || my !== seq) return;
        const dy = metric?.dividendYield ?? {};
        const dark = api.dark ?? isDark();
        const v = computeDividend(st, dy, usdDaily || [], dark);
        const scrollTop = body.querySelector('.scrollable-content')?.scrollTop || 0;
        chart?.destroy();
        chart = null;
        body.innerHTML = `
          <div class="chart-section">${v.chartData.datasets.length ? '<div class="dv-canvas"><canvas></canvas></div>' : `<div class="no-data">${t('暫無足夠資料繪製圖表')}</div>`}</div>
          <div class="scrollable-content">
            <div class="dv-head">
              <div class="info-section">
                <div class="info-title info-title--highlight">${t('DY：殖利率，該日的年化股息收益率。')}</div>
                <div class="info-subtitle">${t('數值越高代表投資該股票的股息回報率越高。')}</div>
              </div>
              <div class="dv-stats">
                <div class="stats-section">
                  <div class="stats-row">
                    <span class="stats-label left">${t('最新 年殖利率(最新價)：')}</span>
                    <span class="stats-value highlight right">${pctText(v.latestYield)}</span>
                    <span class="stats-label left"></span><span class="stats-value"></span>
                  </div>
                  <div class="stats-row">
                    <span class="stats-label left">${t('近 5 年 中位數：')}</span><span class="stats-value right">${pct(dy?.median)}</span>
                    <span class="stats-label left">${t('近 5 年 最大：')}</span><span class="stats-value right">${pct(dy?.max)}</span>
                  </div>
                  <div class="stats-row">
                    <span class="stats-label left">${t('近 5 年 平均：')}</span><span class="stats-value right">${pct(dy?.mean)}</span>
                    <span class="stats-label left">${t('近 5 年 最小：')}</span><span class="stats-value right">${pct(dy?.min)}</span>
                  </div>
                </div>
                <div class="date-section"><span class="stats-label">${t('計算日期：')}</span><span class="date-value">${dayjs().format('YYYY-MM-DD')}</span></div>
              </div>
            </div>
            <div class="table-section">
              <table class="table-base dividend-table">
                <thead><tr><th class="col-date">${t('除息日')}</th><th class="col-dividend">${t('股利')}</th><th class="col-date">${t('發放日/除權日')}</th><th class="col-yield">${t('殖利率 (%)')}</th></tr></thead>
                <tbody>${tableRows(v.tableData)}</tbody>
              </table>
            </div>
          </div>`;
        const sc = body.querySelector('.scrollable-content');
        if (sc && scrollTop) sc.scrollTop = scrollTop;
        const canvas = body.querySelector('canvas');
        if (canvas) {
            // datalabels 只套用在這張圖（不全域註冊）
            const { ChartDataLabels } = await loadChart();
            const c = await makeChart(canvas, { type: 'bar', data: v.chartData, options: v.chartOptions, plugins: [ChartDataLabels] });
            if (!alive || my !== seq) c.destroy();
            else chart = c;
        }
    }

    await draw();
    // 股票資料更新（即時價、重算）後重畫
    let timer = 0;
    const off = store.on((id) => {
        if (id !== stockId || store.get(stockId)?._busy) return;
        clearTimeout(timer);
        timer = setTimeout(() => alive && draw().catch((e) => console.warn('[dividend]', e)), 300);
    });
    return () => {
        alive = false;
        clearTimeout(timer);
        off();
        chart?.destroy();
    };
}
