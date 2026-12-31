/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 除錯紀錄（暫時）：查「切 tab 回來整個頁面卡住」用，查完就拿掉。
 * 卡住時 DevTools 看不到東西，所以把「目前執行到哪一步」一直寫進 localStorage：
 *   - Dbg.at(步驟)：每幀的各步驟、地形重畫、海面讀遮罩等。只覆寫一個小字串（stockv-dbg-cur），開銷很小
 *   - Dbg.ev(事件)：切 tab、焦點、換回動畫、報價更新等少見的事件，記進最近 200 筆的紀錄（stockv-dbg-log）
 * 頁面正常關掉（pagehide）會標記 clean；下次開頁時如果上一次沒有 clean（卡住後被關掉），
 * 就把上一次的紀錄搬到 stockv-dbg-prev。網址加 ?dbg 會顯示上一次與這一次的紀錄，可以複製。 */
(function () {
    'use strict';
    const K_CUR = 'stockv-dbg-cur',
        K_LOG = 'stockv-dbg-log',
        K_META = 'stockv-dbg-meta',
        K_PREV = 'stockv-dbg-prev';
    const LOG_MAX = 200;
    const ls = (() => {
        try {
            const s = window.localStorage;
            s.setItem('stockv-dbg-test', '1');
            s.removeItem('stockv-dbg-test');
            return s;
        } catch {
            return null;
        }
    })();
    const noop = { at() {}, ev() {}, note() {}, ui() {} };
    if (!ls) {
        window.Dbg = noop;
        return;
    }
    const pad = (n, w = 2) => String(n).padStart(w, '0');
    const clock = () => {
        const d = new Date();
        return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
    };
    const vis = () => (document.hidden ? 'H' : 'V') + (document.hasFocus() ? 'F' : '-');
    const heap = () => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + 'MB' : '');

    // 網址帶 ?dbg 的這一次只是用來看紀錄的，它自己不算、也不能蓋掉真正要查的那一次
    const isDbgView = /[?&]dbg(=|&|$)/.test(location.search);
    // 上一次（不論有沒有正常結束）都保留起來：「開頁就異常、重整後正常」的情況，異常那次通常是正常關掉的，
    // 只留沒正常結束的那次就會把它漏掉。上一次如果也是 ?dbg 看紀錄用的就不蓋掉。
    try {
        const old = JSON.parse(ls.getItem(K_META) || 'null');
        if (old && !old.dbg) {
            ls.setItem(
                K_PREV,
                JSON.stringify({
                    start: old.start,
                    ua: old.ua,
                    clean: !!old.clean,
                    cur: ls.getItem(K_CUR),
                    log: JSON.parse(ls.getItem(K_LOG) || '[]'),
                }),
            );
        }
    } catch {}
    const meta = { start: new Date().toLocaleString(), ua: navigator.userAgent, clean: false, dbg: isDbgView };
    const log = [];
    let frame = 0,
        stage = 'boot',
        dirty = false;
    const put = (k, v) => {
        try {
            ls.setItem(k, v);
        } catch {}
    };
    const saveMeta = () => put(K_META, JSON.stringify(meta));
    const saveLog = () => {
        dirty = false;
        put(K_LOG, JSON.stringify(log));
    };
    const saveCur = () => put(K_CUR, `${clock()} ${vis()} frame#${frame} ${stage}`);
    saveMeta();
    put(K_LOG, '[]');

    // 主迴圈每幀的步驟（frame*、idle*）很頻繁，只記在記憶體、由心跳每 0.5 秒寫一次：
    // 每個都寫 localStorage 的話一秒兩百多次，會跟 IndexedDB 搶同一個儲存服務
    let curAt = 0;
    function at(s) {
        if (s === 'frame') frame++;
        stage = s;
        if (/^(frame|idle)/.test(s)) return;
        const now = performance.now();
        if (now - curAt < 100) return; // 其他步驟最多每 0.1 秒寫一次
        curAt = now;
        saveCur();
    }
    function ev(s) {
        log.push(`${clock()} ${vis()} ${s}`);
        if (log.length > LOG_MAX) log.splice(0, log.length - LOG_MAX);
        saveLog();
        saveCur();
    }
    // 少量、但想留下來的資訊（例如長影格）先放記憶體，心跳時一起寫
    function note(s) {
        log.push(`${clock()} ${vis()} ${s}`);
        if (log.length > LOG_MAX) log.splice(0, log.length - LOG_MAX);
        dirty = true;
    }

    // 心跳：每 0.5 秒檢查主執行緒有沒有被卡住一段時間又恢復（分頁在前景時才算；背景的計時器本來就會被節流）
    let beatAt = performance.now(),
        beatN = 0,
        visAt = 0;
    setInterval(() => {
        const now = performance.now(),
            gap = now - Math.max(beatAt, visAt); // 從切回前景那一刻開始算，切回來立刻卡住也抓得到
        beatAt = now;
        if (!document.hidden && gap > 1500) note(`stall ${Math.round(gap)}ms（主執行緒卡住後恢復）`);
        if (++beatN % 20 === 0) note(`beat ${heap()} frame#${frame}`);
        if (dirty) saveLog();
        saveCur();
    }, 500);
    document.addEventListener('visibilitychange', () => {
        visAt = performance.now();
        ev(document.hidden ? 'visibility: hidden' : 'visibility: visible');
    });
    window.addEventListener('focus', () => ev('window focus'));
    window.addEventListener('blur', () => ev('window blur'));
    window.addEventListener('pagehide', () => {
        meta.clean = true;
        saveMeta();
        ev('pagehide');
    });
    window.addEventListener('pageshow', (e) => {
        if (!e.persisted) return;
        meta.clean = false;
        saveMeta();
        ev('pageshow (bfcache)');
    });
    window.addEventListener('error', (e) => ev(`error ${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`));
    window.addEventListener('unhandledrejection', (e) => ev(`rejection ${e.reason && (e.reason.message || e.reason)}`));
    // 長影格（Chrome 123+）：超過 300ms 的記下來，含排版 / 繪製時間與最耗時的程式
    try {
        new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
                if (e.duration < 300) continue;
                const rs = e.renderStart ? Math.round(e.startTime + e.duration - e.renderStart) : 0,
                    sl = e.styleAndLayoutStart ? Math.round(e.startTime + e.duration - e.styleAndLayoutStart) : 0;
                const sc = (e.scripts || [])
                    .slice()
                    .sort((a, b) => b.duration - a.duration)
                    .slice(0, 2)
                    .map((s) => `${(s.sourceURL || '').split('/').pop()}:${s.sourceFunctionName || s.invoker}=${Math.round(s.duration)}ms`)
                    .join(', ');
                note(`long frame ${Math.round(e.duration)}ms render=${rs}ms layout=${sl}ms block=${Math.round(e.blockingDuration || 0)}ms ${sc}`);
            }
        }).observe({ type: 'long-animation-frame', buffered: false });
    } catch {}

    // 頂部浮動介面（概況卡、篩選列、個股摘要卡）有時整塊變空白但還點得到：把它們當下的樣式、大小、
    // 中心點被誰蓋住記下來，用來分辨是「樣式 / 版面變了」還是「元素正常但瀏覽器沒畫出來（GPU 圖層掉了）」。
    // 元素樣式和中心點都正常、卻是空白 = 沒畫出來
    const UI_SEL = ['#hud', '#chips', '#picks .pk-top', '#picks .pk-sum', '#rail'];
    function uiSnap() {
        const html = document.documentElement;
        const vv = window.visualViewport;
        const pk = document.querySelector('#picks');
        const out = [
            `layer=${html.dataset.layer || '?'}`,
            `vp=${innerWidth}x${innerHeight}`,
            // 版面視窗 vs 視覺視窗（縮放 / 平移）、各層捲動位置：頂部整塊被推出畫面外時用來分辨是哪一種
            `layoutVp=${html.clientWidth}x${html.clientHeight}`,
            vv ? `vv=${vv.width.toFixed(0)}x${vv.height.toFixed(0)} scale${vv.scale.toFixed(2)} off${vv.offsetLeft.toFixed(0)},${vv.offsetTop.toFixed(0)} page${vv.pageLeft.toFixed(0)},${vv.pageTop.toFixed(0)}` : 'vv=無',
            `scroll=win${Math.round(scrollX)},${Math.round(scrollY)} html${html.scrollTop} body${document.body.scrollTop} picks${pk ? pk.scrollTop : '-'}`,
        ];
        for (const sel of UI_SEL) {
            const e = document.querySelector(sel);
            if (!e) {
                out.push(`${sel}:無此元素`);
                continue;
            }
            const cs = getComputedStyle(e);
            const r = e.getBoundingClientRect();
            let cover = '-';
            if (r.width > 0 && r.height > 0) {
                const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                cover = !top ? 'null' : e.contains(top) ? 'self' : `${top.tagName.toLowerCase()}${top.id ? '#' + top.id : ''}${top.className && top.className.baseVal === undefined ? '.' + String(top.className).split(' ')[0] : ''}`;
            }
            out.push(
                `${sel}:${cs.display}/${cs.visibility}/op${cs.opacity} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} text=${(e.textContent || '').trim().length} cover=${cover}`,
            );
        }
        return out.join(' | ');
    }
    function ui(tag) {
        try {
            ev(`ui[${tag}] ${uiSnap()}`);
        } catch (e) {
            ev(`ui[${tag}] 快照失敗：${e && e.message}`);
        }
    }
    // 回到前景、從 bfcache 回來、切圖層後各記一次（稍等一下讓版面穩定）；之後每 60 秒記一次（只在前景）
    document.addEventListener('visibilitychange', () => !document.hidden && setTimeout(() => ui('visible+0.5s'), 500));
    window.addEventListener('pageshow', (e) => e.persisted && setTimeout(() => ui('pageshow'), 500));
    window.addEventListener('stockv:layer', (e) => setTimeout(() => ui(`layer→${e.detail && e.detail.layer}`), 500));
    setInterval(() => !document.hidden && ui('60s'), 60000);
    // 開頁後前幾秒也記（開頁就異常、之後才恢復的情況，抓得到它什麼時候恢復）
    for (const s of [0.1, 2, 5, 10]) setTimeout(() => ui(`load+${s}s`), s * 1000);
    let resizeT = 0;
    const onResize = (tag) => () => (clearTimeout(resizeT), (resizeT = setTimeout(() => ui(tag), 400)));
    window.addEventListener('resize', onResize('resize'));
    window.visualViewport && window.visualViewport.addEventListener('resize', onResize('vv-resize'));

    window.Dbg = { at, ev, note, ui };

    // ?dbg：顯示紀錄
    if (isDbgView) {
        const show = () => {
            let prev = null;
            try {
                prev = JSON.parse(ls.getItem(K_PREV) || 'null');
            } catch {}
            const txt = [
                `=== 上一次的紀錄（${prev ? (prev.clean ? '正常結束' : '沒有正常結束') : '無'}）===`,
                prev ? `開始：${prev.start}\n${prev.ua}\n最後執行到：${prev.cur}\n${prev.log.join('\n')}` : '（沒有）',
                '',
                '=== 這一次 ===',
                `最後執行到：${ls.getItem(K_CUR)}`,
                log.join('\n'),
            ].join('\n');
            const box = document.createElement('div');
            box.style.cssText =
                'position:fixed;inset:5% 5%;z-index:99999;background:#111;color:#eee;padding:10px;border:1px solid #888;display:flex;flex-direction:column;gap:8px;font:12px monospace';
            const ta = document.createElement('textarea');
            ta.value = txt;
            ta.readOnly = true;
            ta.style.cssText = 'flex:1;background:#000;color:#cfc;font:12px monospace;white-space:pre';
            const bar = document.createElement('div');
            for (const [label, fn] of [
                ['複製', () => (ta.select(), navigator.clipboard ? navigator.clipboard.writeText(ta.value) : document.execCommand('copy'))],
                ['重新整理內容', () => (box.remove(), show())],
                ['清掉上一次的紀錄', () => (ls.removeItem(K_PREV), box.remove(), show())],
                ['關閉', () => box.remove()],
            ]) {
                const b = document.createElement('button');
                b.textContent = label;
                b.style.cssText = 'margin-right:8px;padding:4px 10px';
                b.onclick = fn;
                bar.appendChild(b);
            }
            box.append(bar, ta);
            document.body.appendChild(box);
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show);
        else show();
    }
})();
