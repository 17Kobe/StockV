/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 貼地影子的位置與大小：看圖本身的像素決定，不是每張圖都套同一顆橢圓。
 *
 * 以前每個動物、小人、地標、建築腳下都固定畫一顆「圖片正下方、寬 0.72 倍圖寬」的黑色橢圓，結果：
 *   1. 圖本身已經畫了影子（docs/icon-spec.md 規定：建築、地形、場景會帶右下方一塊半透明黑影）→ 兩層影子疊在一起，下面一團黑。
 *   2. 圖的內容沒有貼到畫布底部（或站在島 / 水池上）→ 橢圓離圖案很遠，像飛起來。
 *   3. 圖的內容偏一邊、是長條形（萬里長城）或有好幾個物體（金字塔群）→ 一顆置中的橢圓怎麼放都對不上。
 *
 * 做法：第一次要用到某張圖時，把它縮成 N×N 畫到畫布上，掃一遍像素：
 *   - baked：有沒有「半透明的深色」像素（圖自己畫的影子）；ground：底部很寬、是一整個場景（島、水池、長城）。任一個成立 → 不再疊橢圓。
 *   - by / cx / fw：實心內容最底端的位置（占圖高的比例）、底部那一排的中心與寬度（占圖寬的比例）→ 橢圓貼在這裡。
 * 結果依網址快取。分析完才會有結果，之前不畫影子（寧可晚一點出現，也不要先畫錯再跳掉）。
 */
(function () {
    'use strict';
    const N = 96; // 分析用的畫布邊長（px）
    const A_SOLID = 128; // 不透明度 ≥ 這個值才算「實心內容」
    const A_SHADE_MIN = 20,
        A_SHADE_MAX = 170; // 不透明度在這個範圍、顏色又很深 → 判定為圖自己畫的影子
    const DARK = 100; // r、g、b 都 ≤ 這個值才算深色
    const BAKED_MIN = 24; // 影子像素至少幾個才算「圖有畫影子」（N=96 時約 0.4% 的畫布），太少可能只是煙、陰影細節
    const BAND_MIN = 4,
        BAND_FRAC = 0.1; // 量腳印寬度：取實心內容最底下的 10% 高度（至少 4 列），單腳著地的馬、跳躍中的袋鼠才不會只量到一個蹄
    const HULL_FRAC = 0.3; // 船：取實心內容最底下的 30% 高度當船身（桅杆、帆在上面，不算）
    const MIN_ROW_PX = 2; // 一列至少幾個實心像素才算內容（過濾散落的星點、鳥）
    // 向量圖底部很寬（≥ 圖寬的 45%）→ 那是一整個場景（島、水池、山脈、長城、街區），不是站在地上的單一個體：
    // 一顆置中的橢圓怎麼放都對不上，場景自己有地面與樹影，所以不疊橢圓。點陣圖的動物（大象、犀牛）腳印本來就寬，不受這條限制
    // 等角視角的場景底部是菱形，最底下那一小排只剩一個尖角（很窄），所以也看底部 1/4 高度的寬度
    const GROUND_FW = 0.45,
        GROUND_FW_LOW = 0.5,
        LOW_FRAC = 0.25;

    const cache = new Map(); // 網址 → 分析結果；null = 分析失敗；undefined（沒有這個 key）= 還沒開始
    const waiting = new Map(); // 網址 → 分析完要通知的函式
    const queue = [];
    let running = false;

    // 純函式：吃 N×N 的 RGBA 像素，回傳 { baked, ground, by, cx, fw }；整張都空的圖回傳 null
    // vector：向量圖（SVG）才判斷 baked / ground。點陣圖（Fluent 3D 動物、emoji 圖示）本身沒有畫影子，邊緣抗鋸齒的半透明深色會被誤判成影子，一律當作沒有
    function analyze(px, n, vector) {
        let shade = 0,
            yb = -1,
            yt = -1;
        const rowSolid = new Int32Array(n);
        for (let y = 0; y < n; y++) {
            for (let x = 0; x < n; x++) {
                const i = (y * n + x) * 4,
                    a = px[i + 3];
                if (a >= A_SOLID) rowSolid[y]++;
                else if (a >= A_SHADE_MIN && a < A_SHADE_MAX && px[i] <= DARK && px[i + 1] <= DARK && px[i + 2] <= DARK) shade++;
            }
        }
        // 實心內容最底端：從下往上找第一列有足夠實心像素的
        for (let y = n - 1; y >= 0; y--)
            if (rowSolid[y] >= MIN_ROW_PX) {
                yb = y;
                break;
            }
        if (yb < 0) return null;
        for (let y = 0; y <= yb; y++)
            if (rowSolid[y] >= MIN_ROW_PX) {
                yt = y;
                break;
            }
        // 底部那幾列的左右邊界
        let xmin = n,
            xmax = -1;
        const band = Math.max(BAND_MIN, Math.round((yb - yt + 1) * BAND_FRAC)),
            y0 = Math.max(0, yb - band + 1);
        for (let y = y0; y <= yb; y++)
            for (let x = 0; x < n; x++)
                if (px[(y * n + x) * 4 + 3] >= A_SOLID) {
                    xmin = Math.min(xmin, x);
                    xmax = Math.max(xmax, x);
                }
        const fw = (xmax - xmin + 1) / n;
        // 船身（最底下 30%）的位置、長短軸與傾斜角：用實心像素的二階矩擬合出一個橢圓（等角視角的船身常常是斜的）
        let hn = 0,
            hx = 0,
            hy = 0,
            hxx = 0,
            hyy = 0,
            hxy = 0;
        for (let y = Math.max(yt, yb - Math.round((yb - yt + 1) * HULL_FRAC) + 1); y <= yb; y++)
            for (let x = 0; x < n; x++)
                if (px[(y * n + x) * 4 + 3] >= A_SOLID) {
                    hn++;
                    hx += x;
                    hy += y;
                    hxx += x * x;
                    hyy += y * y;
                    hxy += x * y;
                }
        const mx = hx / hn,
            my = hy / hn,
            vxx = hxx / hn - mx * mx,
            vyy = hyy / hn - my * my,
            vxy = hxy / hn - mx * my,
            half = (vxx + vyy) / 2,
            dev = Math.sqrt(((vxx - vyy) / 2) ** 2 + vxy * vxy);
        const hull = {
            x: (mx + 0.5) / n,
            y: (my + 0.5) / n,
            a: (2 * Math.sqrt(half + dev)) / n, // 半長軸（占圖寬的比例）
            b: (2 * Math.sqrt(Math.max(0, half - dev))) / n, // 半短軸
            ang: (0.5 * Math.atan2(2 * vxy, vxx - vyy) * 180) / Math.PI, // 長軸與水平的夾角（度，順時針為正，同 SVG rotate）
        };
        // 底部 1/4 高度內，實心像素最左到最右的寬度
        let lmin = n,
            lmax = -1;
        for (let y = Math.max(0, yb - Math.round((yb - yt + 1) * LOW_FRAC) + 1); y <= yb; y++)
            for (let x = 0; x < n; x++)
                if (px[(y * n + x) * 4 + 3] >= A_SOLID) {
                    lmin = Math.min(lmin, x);
                    lmax = Math.max(lmax, x);
                }
        const fwLow = (lmax - lmin + 1) / n;
        return {
            baked: !!vector && shade >= BAKED_MIN,
            ground: !!vector && (fw >= GROUND_FW || fwLow >= GROUND_FW_LOW),
            by: (yb + 1) / n,
            cx: (xmin + xmax + 1) / 2 / n,
            fw,
            fwLow,
            hull,
        };
    }

    // 圖畫到 N×N 畫布的方式同 <image preserveAspectRatio="xMidYMax meet">：等比縮放、水平置中、貼底
    function measure(url) {
        return new Promise((resolve, reject) => {
            const im = new Image();
            im.onload = () => {
                try {
                    const w = im.naturalWidth || N,
                        h = im.naturalHeight || N,
                        k = Math.min(N / w, N / h),
                        dw = w * k,
                        dh = h * k;
                    const c = document.createElement('canvas');
                    c.width = c.height = N;
                    const ctx = c.getContext('2d', { willReadFrequently: true });
                    ctx.drawImage(im, (N - dw) / 2, N - dh, dw, dh);
                    resolve(analyze(ctx.getImageData(0, 0, N, N).data, N, /\.svg(\?|#|$)/i.test(url)));
                } catch (e) {
                    reject(new Error(`ShadowFit: 讀取 ${url} 的像素失敗（${e.message}）`, { cause: e }));
                }
            };
            im.onerror = () => reject(new Error(`ShadowFit: 圖片載入失敗：${url}`));
            im.src = url;
        });
    }

    // 一次只分析一張、而且排在瀏覽器閒置時，不跟地形、快照搶主執行緒
    function pump() {
        if (running || !queue.length) return;
        running = true;
        const idle = window.requestIdleCallback || ((f) => setTimeout(f, 30));
        idle(
            async () => {
                const url = queue.shift();
                try {
                    cache.set(url, await measure(url));
                } catch (e) {
                    cache.set(url, null);
                    console.warn(e.message, '→ 這張圖不畫貼地影子');
                }
                const cb = waiting.get(url);
                waiting.delete(url);
                if (cb) cb(cache.get(url));
                running = false;
                pump();
            },
            { timeout: 400 },
        );
    }

    // 取得某張圖的影子參數。還沒分析過回傳 undefined（並排進佇列，做完呼叫 onReady）；分析失敗回傳 null
    function get(url, onReady) {
        if (cache.has(url)) return cache.get(url);
        if (!waiting.has(url)) {
            waiting.set(url, onReady || (() => {}));
            queue.push(url);
            pump();
        }
        return undefined;
    }

    // 橢圓的幾何：z 是圖的邊長（px），原點在腳下的地面（圖貼在 y=-z..0）。回傳 { cx, cy, rx, ry }
    function ellipse(f, z) {
        const rx = Math.max(0.14, Math.min(0.4, f.fw * 0.58)) * z,
            ry = rx * 0.3;
        return {
            cx: (f.cx - 0.5) * z + rx * 0.1, // 光從左上來，影子稍微偏右
            cy: -(1 - f.by) * z - ry * 0.25, // 圖案最底端，往上收一點讓腳壓在影子上
            rx,
            ry,
        };
    }

    // 船在水面上的影子：貼著船身，長軸順著船身的斜度，往右下偏一點（光從左上來）。
    // 回傳 { cx, cy, rx, ry, ang }：橢圓以 (cx, cy) 為中心、長軸轉 ang 度；船被水平翻面（dir = -1）時要鏡射：x 與角度取負號
    function hullEllipse(f, z, dir) {
        const h = f.hull,
            rx = Math.max(0.12, h.a * 1.15) * z,
            ry = Math.max(h.b * 1.1, rx / z * 0.3) * z;
        return {
            cx: ((h.x - 0.5) * z + z * 0.03) * dir,
            cy: -(1 - h.y) * z + ry * 0.45 + z * 0.015,
            rx,
            ry,
            ang: h.ang * dir,
        };
    }

    window.ShadowFit = { get, ellipse, hullEllipse, analyze, measure };
})();
