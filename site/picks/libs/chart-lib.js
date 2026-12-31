/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
// Chart.js（iKDx 對話框的圖表都用它）：第一次需要時才載入 vendor/ 下的 UMD 檔，並註冊 dayjs 時間軸轉接器
// （等同 chartjs-adapter-dayjs-4）與 datalabels 外掛（不全域啟用，要用的圖自己在 plugins 加 ChartDataLabels）。
// 用法：const { Chart, ChartDataLabels } = await loadChart();
import dayjs from './dayjs-lib.js';
import customParseFormat from '../vendor/dayjs-customParseFormat.js';
import advancedFormat from '../vendor/dayjs-advancedFormat.js';
import quarterOfYear from '../vendor/dayjs-quarterOfYear.js';

dayjs.extend(customParseFormat);
dayjs.extend(advancedFormat);
dayjs.extend(quarterOfYear);

const vendor = (f) => new URL(`../vendor/${f}`, import.meta.url).href;
function script(src) {
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = () => reject(new Error(window.I18n ? I18n.t('載入失敗：{msg}', { msg: src }) : `載入失敗：${src}`));
        document.head.appendChild(s);
    });
}

const FORMATS = {
    datetime: 'MMM D, YYYY, h:mm:ss a',
    millisecond: 'h:mm:ss.SSS a',
    second: 'h:mm:ss a',
    minute: 'h:mm a',
    hour: 'hA',
    day: 'MMM D',
    week: 'll',
    month: 'MMM YYYY',
    quarter: '[Q]Q - YYYY',
    year: 'YYYY',
};

let loading = null;
export function loadChart() {
    if (loading) return loading;
    loading = (async () => {
        if (!window.Chart) await script(vendor('chart.umd.min.js'));
        if (!window.ChartDataLabels) await script(vendor('chartjs-plugin-datalabels.min.js'));
        const Chart = window.Chart;
        Chart._adapters._date.override({
            formats: () => FORMATS,
            parse(value, format) {
                if (value == null) return null;
                if (typeof value === 'string' && typeof format === 'string') {
                    const d = dayjs(value, format);
                    return d.isValid() ? d.valueOf() : null;
                }
                const d = dayjs(value);
                return d.isValid() ? d.valueOf() : null;
            },
            format: (time, fmt) => dayjs(time).format(fmt),
            add: (time, amount, unit) => dayjs(time).add(amount, unit).valueOf(),
            diff: (max, min, unit) => dayjs(max).diff(dayjs(min), unit),
            startOf(time, unit, weekday) {
                if (unit === 'isoWeek') {
                    const wd = typeof weekday === 'number' && weekday > 0 && weekday < 7 ? weekday : 1;
                    return dayjs(time).isoWeekday(wd).startOf('day').valueOf();
                }
                return dayjs(time).startOf(unit).valueOf();
            },
            endOf: (time, unit) => dayjs(time).endOf(unit).valueOf(),
        });
        return { Chart, ChartDataLabels: window.ChartDataLabels, dayjs };
    })();
    loading.catch(() => (loading = null));
    return loading;
}

export { dayjs };
