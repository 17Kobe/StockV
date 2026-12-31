/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 遊戲風（文明帝國式）地形：用 DEM + 衛星影像即時「畫」出卡通地形
 *
 * 每張 256×256 圖磚的處理流程：
 *   1. DEM（高度 / 海深）→ 陸海分界、海水深淺色、誇張化的山體光影
 *   2. 衛星影像（先柔化）→ 只用來判斷地貌：沙漠 / 平原 / 草原 / 森林 / 凍原 / 雪地 / 湖泊
 *   3. 依地貌套用遊戲調色盤，海岸加白色浪花、沙灘
 *   4. 山脈直接畫在地表上（岩石色 + 雪線 + 加強稜線光影），不另外貼山的圖示
 *   5. 程序化擺放手繪精靈：雲杉 / 冷杉、闊葉樹、白樺、白楊、金合歡、雨林、椰子樹、沙丘（隨季節變色、落葉、積雪、開花）；
 *      拉近時樹畫得越大、越疏，不會變成「越放大樹越小越多」
 * 精靈另外畫在一張四周留邊的透明圖層，跨圖磚邊界也不會被切掉。
 *
 * 效能：圖磚的像素運算和種樹很花時間，瀏覽器支援時交給背景的 Web Worker 處理（同一支檔案在
 * Worker 裡執行時只負責繪製），主執行緒只負責把畫好的圖貼上去，拖曳 / 縮放時就不會卡住。
 * 不支援 Worker + OffscreenCanvas 的瀏覽器照舊在主執行緒處理，畫出來的內容完全一樣。
 *
 * 磁碟快取：畫好的圖磚（地表 JPEG + 精靈 PNG）存進 IndexedDB，下次開網頁直接解碼貼上，
 * 不用重新下載、運算、種樹。鍵值含本檔原始碼的雜湊，改了這支檔案舊圖磚就自動作廢。
 * 下載排隊：同時只下載幾張，畫面上最新需要的先下載，飛越途中已經離開畫面的直接取消。
 */
(function terrainModule() {
'use strict';

const IS_WORKER = typeof document === 'undefined';
const SELF_URL = IS_WORKER ? null : (document.currentScript && document.currentScript.src) || null;

const TS = 256;          // 圖磚邊長（像素）
const PAD = 72;          // 精靈圖層四周留白，讓山和樹可以超出圖磚邊界（拉近時樹畫得比較大，留白也要夠）
const CACHE_MAX = 220;   // 記憶體快取圖磚數（有精靈的圖磚每張約 0.9 MB，沒有的約 0.26 MB）
const DISK_MAX = 1500;   // 磁碟快取圖磚數（每張約 60~100 KB）
const MAX_DL = 8;        // 同時下載的圖磚數（每張兩個檔案）
const PF_MAX = 2;        // 背景預先處理同時進行的圖磚數
const OCEAN_BG = '#2378b8';

const cache = new Map();
const pending = [];
const dlq = [];
let opt = null, procRaf = 0, frame = 0;
let wctx = null, sctx64 = null, sctx128 = null;
let pool = null, jobId = 0, dlActive = 0, pfq = [], pfBusy = 0;
const jobs = new Map();

/* ================= 磁碟快取（IndexedDB；主執行緒讀、Worker 寫） ================= */
// 原始碼雜湊：繪製方式一改，舊的圖磚就不會再被讀到。
// 整行 // 註解、空白行、提到 Dbg（暫時的除錯紀錄）的行不算：只改註解或加 / 拿掉除錯碼時，不用整批重畫約 270 張圖磚
const SRC_VER = (() => {
  const s = terrainModule
    .toString()
    .split('\n')
    .filter((l) => { const t = l.trim(); return t && !t.startsWith('//') && !/\bDbg\b/.test(t); })
    .join('\n');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
})();
const DB_STORE = 'tiles';
let dbP = null;
function db() {
  if (!dbP) dbP = new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') { res(null); return; }
      const rq = indexedDB.open('stockv-terrain', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore(DB_STORE).createIndex('t', 't');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = rq.onblocked = () => res(null);
    } catch (err) { res(null); }
  });
  return dbP;
}
function diskReq(mode, fn) {
  return db().then((d) => d && new Promise((res) => {
    try {
      const r = fn(d.transaction(DB_STORE, mode).objectStore(DB_STORE));
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch (err) { res(null); }
  }));
}
const diskGet = (key) => diskReq('readonly', (s) => s.get(key));
const diskHas = (key) => diskReq('readonly', (s) => s.count(key)).then((n) => n > 0);
const diskPut = (key, v) => diskReq('readwrite', (s) => s.put(v, key));
// 畫布 → 壓縮檔（地表不透明用 JPEG，精靈要透明用 PNG）
function encode(c, type, q) {
  if (c.convertToBlob) return c.convertToBlob({ type, quality: q });
  return new Promise((res) => c.toBlob(res, type, q));
}
async function diskSave(key, base, spr) {
  try {
    const [b, s] = await Promise.all([encode(base, 'image/jpeg', 0.92), encode(spr, 'image/png')]);
    if (!b || !s) return;
    const [bb, sb] = await Promise.all([b.arrayBuffer(), s.arrayBuffer()]);
    await diskPut(key, { b: bb, bt: b.type, s: sb, st: s.type, t: Date.now() });
  } catch (err) { /* 存不了（空間不足等）就算了，下次重畫 */ }
}
// 主執行緒：原始碼改版就清空；超過上限刪掉最舊的
function diskMaintain() {
  let old = null;
  try { old = localStorage.getItem('stockv.terrainVer'); localStorage.setItem('stockv.terrainVer', SRC_VER); } catch (err) { /* 無痕模式等 */ }
  if (old !== SRC_VER) diskReq('readwrite', (s) => s.clear());
  setTimeout(() => {
    db().then((d) => {
      if (!d) return;
      try {
        const st = d.transaction(DB_STORE, 'readwrite').objectStore(DB_STORE), c = st.count();
        c.onsuccess = () => {
          let n = c.result - DISK_MAX * 0.8;
          if (c.result <= DISK_MAX) return;
          const cur = st.index('t').openCursor();
          cur.onsuccess = () => {
            const k = cur.result;
            if (!k || n-- <= 0) return;
            k.delete(); k.continue();
          };
        };
      } catch (err) { /* 略過 */ }
    });
  }, 6000);
  // 請瀏覽器不要在空間吃緊時優先清掉這個網站的資料（不支援或被拒絕都沒關係）
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (err) { /* 略過 */ }
}

// 畫布：Worker 裡用 OffscreenCanvas，主執行緒用一般的 <canvas>
function newCanvas(w, h) {
  if (IS_WORKER) return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* ================= 四季 =================
 * 季節直接畫進圖磚（樹的種類 / 顏色、地面積雪），所以每一幀完全不多花效能。
 * 季節「相位」0~1 以北半球為準：0 = 冬至（12/21）、0.25 = 春分、0.5 = 夏至、0.75 = 秋分；南半球差半年。
 * 相位量化成 SEASON_STEPS 段（約一個月一段），段數放進磁碟快取的鍵值：同一段期間都直接讀快取，
 * 換段時看到的圖磚才重畫一次。網址加 ?season=winter / spring / summer / autumn（或 0~1 的數字）可以預覽。 */
const SEASON_STEPS = 12;
function seasonStep() {
  let p = null;
  try {
    const v = new URLSearchParams(location.search).get('season');
    if (v != null) p = { winter: 0, spring: 0.25, summer: 0.5, autumn: 0.88 }[v] ?? parseFloat(v);
  } catch (err) { /* 略過 */ }
  if (p == null || !isFinite(p)) {
    const now = new Date();
    const day = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5);
    p = (day - 355) / 365;
  }
  p = ((p % 1) + 1) % 1;
  return Math.round(p * SEASON_STEPS) % SEASON_STEPS;
}
// Worker 端由主執行緒在每個工作裡帶過來（e.sq），兩邊一定一致
const SEASON_Q = IS_WORKER ? 0 : seasonStep();
// 環狀的分段線性內插：anchors = [[相位, 值], ...]，相位由小到大、首尾接起來
function ring(anchors, p) {
  const n = anchors.length;
  for (let k = 0; k < n; k++) {
    const [p0, v0] = anchors[k], [p1r, v1] = anchors[(k + 1) % n];
    const p1 = k === n - 1 ? p1r + 1 : p1r;
    const pp = p < p0 ? p + 1 : p;
    if (pp >= p0 && pp <= p1) return v0 + (v1 - v0) * (p1 === p0 ? 0 : (pp - p0) / (p1 - p0));
  }
  return anchors[0][1];
}
// 緯度（絕對值）超過 snow：樹和地面積雪；介於 bare～snow：落葉樹只剩枝幹；介於 leaf～bare：落葉樹變秋色
const SNOW_A = [[0, 48], [0.08, 47], [0.16, 52], [0.25, 58], [0.33, 70], [0.4, 90], [0.66, 90], [0.75, 70], [0.85, 60], [0.92, 55]];
const LEAF_A = [[0.62, 62], [0.72, 52], [0.82, 40], [0.9, 32], [0.96, 30]];
const seasonMemo = new Map();
function seasonAt(step, latDeg) {
  const south = latDeg < 0;
  const key = step * 2 + (south ? 1 : 0);
  let v = seasonMemo.get(key);
  if (v) return v;
  const p = ((step / SEASON_STEPS + (south ? 0.5 : 0)) % 1 + 1) % 1;
  const snow = ring(SNOW_A, p);
  // 秋色：9 月下旬～12 月初，由北往南掃下來
  const leaf = p >= 0.62 && p <= 0.96 ? ring(LEAF_A, p) : 90;
  // 冬天落葉：12 月～4 月初，積雪線往南 16 度內的落葉樹只剩枝幹
  const bare = p >= 0.93 || p <= 0.22 ? snow - 16 : 90;
  // 春花：3 月～4 月，開花的緯度帶（中心 ±7 度）由南往北推進
  const bloom = p >= 0.2 && p <= 0.37 ? 22 + ((p - 0.2) / 0.17) * 26 : -99;
  v = { snow, leaf: Math.min(leaf, snow), bare: Math.min(bare, snow), bloom };
  seasonMemo.set(key, v);
  return v;
}
function rnd(a, b, c) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// 平滑的值雜訊（以全域像素座標計算，相鄰圖磚接得起來），用來做草地的深淺色塊
function vnoise(px, py, cell, seed) {
  const gx = Math.floor(px / cell), gy = Math.floor(py / cell);
  let fx = px / cell - gx, fy = py / cell - gy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = rnd(gx, gy, seed), b = rnd(gx + 1, gy, seed), c = rnd(gx, gy + 1, seed), d = rnd(gx + 1, gy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/* ================= 調色盤 ================= */
const P = {
  desert: [238, 210, 132],
  plains: [204, 196, 98],
  grass: [138, 196, 76],
  lush: [96, 168, 62],
  forest: [66, 134, 56],
  tundra: [172, 176, 136],
  rock: [156, 140, 120],
  snow: [244, 248, 253],
  beach: [246, 228, 164],
  lake: [86, 196, 220],
  foam: [226, 252, 246]
};
// 海水依深度漸層：淺海松石綠 → 深海藍
const WATER = [[0, [126, 228, 222]], [-30, [74, 202, 216]], [-180, [46, 162, 208]], [-1500, [35, 120, 184]], [-5000, [26, 84, 158]]];
function waterColor(h, out) {
  if (h >= 0) { out[0] = WATER[0][1][0]; out[1] = WATER[0][1][1]; out[2] = WATER[0][1][2]; return; }
  for (let k = 1; k < WATER.length; k++) {
    const [d1, c1] = WATER[k], [d0, c0] = WATER[k - 1];
    if (h >= d1 || k === WATER.length - 1) {
      const t = clamp((h - d0) / (d1 - d0), 0, 1);
      out[0] = c0[0] + (c1[0] - c0[0]) * t; out[1] = c0[1] + (c1[1] - c0[1]) * t; out[2] = c0[2] + (c1[2] - c0[2]) * t;
      return;
    }
  }
}
function mixInto(o, c, t) { o[0] += (c[0] - o[0]) * t; o[1] += (c[1] - o[1]) * t; o[2] += (c[2] - o[2]) * t; }

/* ================= 手繪精靈 ================= */
// 每種精靈有幾個變化款，每款各畫一張小圖（遠看用）和一張 HI 倍的大圖（拉近、樹畫得大時用，才不會糊）。
// 繪製函式都以畫布寬高的比例作畫，大小圖共用同一支函式；亂數用固定種子，所以大小圖的造型一模一樣。
const SPR = {};
const HI = 3;
const PI2 = Math.PI * 2;
function mk(w, h, fn, s) {
  const c = newCanvas(Math.round(w * s), Math.round(h * s));
  const g = c.getContext('2d');
  g.lineJoin = 'round'; g.lineCap = 'round';
  fn(g, c.width, c.height);
  return c;
}
// [變化款陣列（每款 [小圖, 大圖]）, 錨點高度比例]（錨點 = 精靈貼在地圖上的位置）
function sprite(w, h, anchor, fns) { return [fns.map((fn) => [mk(w, h, fn, 1), mk(w, h, fn, HI)]), anchor]; }
function prng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 顏色 [r, g, b]：shadeC 往暖白提亮（k > 0）或往深藍綠壓暗（k < 0）——亮面偏暖、暗面偏冷，跟地表光影一致
const LITE = [255, 247, 196], DEEP = [16, 36, 34];
function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function shadeC(c, k) { return k >= 0 ? mixc(c, LITE, k) : mixc(c, DEEP, -k); }
function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : a) + ')'; }
// 依權重抽一個：list = [[值, 權重], ...]
function pickW(rand, list) {
  let r = rand() * list.reduce((s, x) => s + x[1], 0);
  for (const x of list) if ((r -= x[1]) <= 0) return x[0];
  return list[list.length - 1][0];
}
function poly(g, pts) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}
// 平滑的封閉曲線（以各點為控制點、經過相鄰兩點的中點）：雪團這類圓鈍、不規則的形狀
function lumpy(g, pts) {
  const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m = mid(pts[n - 1], pts[0]);
  g.beginPath(); g.moveTo(m[0], m[1]);
  for (let i = 0; i < n; i++) { const p = pts[i], m2 = mid(p, pts[(i + 1) % n]); g.quadraticCurveTo(p[0], p[1], m2[0], m2[1]); }
  g.closePath();
}
// 一撮葉叢：邊緣是一圈往外鼓、大小不一的小弧（花椰菜狀），不是正圓
function clump(g, x, y, r, rand, asp) {
  const n = 5 + ((rand() * 3) | 0), a0 = rand() * PI2, P = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + (rand() - 0.5) * 0.6) / n) * PI2, d = r * (0.7 + rand() * 0.22);
    P.push([x + Math.cos(a) * d, y + Math.sin(a) * d * asp]);
  }
  g.beginPath(); g.moveTo(P[0][0], P[0][1]);
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], k = 1.22 + rand() * 0.3;
    g.quadraticCurveTo(x + ((a[0] + b[0]) / 2 - x) * k, y + ((a[1] + b[1]) / 2 - y) * k, b[0], b[1]);
  }
  g.closePath();
}
// 樹葉色票：每棵樹的葉團各自從色票裡抽色，秋天才會紅、橘、黃夾雜，不是一整片同一個紅
const PAL = {
  green: [[[60, 138, 56], 5], [[80, 156, 58], 3], [[46, 116, 60], 2]],
  olive: [[[124, 146, 50], 5], [[148, 160, 60], 3], [[104, 126, 48], 2]],
  birch: [[[116, 172, 70], 5], [[142, 188, 80], 3], [[94, 152, 64], 2]],
  birchY: [[[236, 190, 58], 5], [[246, 214, 98], 3], [[208, 158, 46], 2], [[156, 166, 64], 1]],
  poplar: [[[70, 140, 58], 5], [[92, 158, 62], 3], [[56, 120, 58], 2]],
  poplarY: [[[228, 186, 58], 5], [[240, 208, 92], 3], [[196, 148, 44], 2]],
  maple: [[[200, 54, 30], 5], [[226, 98, 38], 3], [[160, 30, 36], 1.5], [[238, 150, 50], 1], [[132, 136, 52], 0.6]],
  orange: [[[226, 116, 34], 5], [[238, 162, 52], 3], [[190, 72, 30], 2], [[166, 158, 60], 1]],
  gold: [[[224, 178, 44], 5], [[242, 208, 84], 3], [[198, 138, 40], 2], [[154, 164, 60], 1]],
  blossom: [[[246, 174, 198], 5], [[252, 208, 222], 3], [[226, 136, 170], 2], [[118, 166, 78], 0.8]],
  jungle: [[[36, 118, 60], 3], [[54, 144, 62], 3], [[88, 160, 56], 2], [[28, 100, 70], 2]],
  acacia: [[[100, 136, 56], 5], [[124, 150, 62], 3], [[84, 118, 52], 2]]
};
const BARK = [120, 84, 52], BIRCH_BARK = [236, 232, 220];

function shadow(g, cx, cy, rx, ry) {
  g.fillStyle = 'rgba(28,40,18,.28)';
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, PI2); g.fill();
}
// 樹幹：上窄下寬、根部外擴；左半邊受光
function trunk(g, x, y0, y1, tw, col) {
  const fl = tw * 1.9, ym = y1 - fl * 0.6;
  g.fillStyle = rgba(shadeC(col, -0.38));
  g.beginPath(); g.moveTo(x - tw, y0); g.lineTo(x - tw * 1.15, ym); g.quadraticCurveTo(x - tw * 1.2, y1, x - fl, y1);
  g.lineTo(x + fl, y1); g.quadraticCurveTo(x + tw * 1.2, y1, x + tw * 1.15, ym); g.lineTo(x + tw, y0); g.closePath(); g.fill();
  g.fillStyle = rgba(col);
  g.beginPath(); g.moveTo(x - tw, y0); g.lineTo(x - tw * 1.15, ym); g.quadraticCurveTo(x - tw * 1.2, y1, x - fl, y1);
  g.lineTo(x - tw * 0.05, y1); g.lineTo(x + tw * 0.1, y0); g.closePath(); g.fill();
}
// 闊葉樹冠：幾個大小不一的枝團 [x, y, r, 顏色]（由後（上）往前（下）畫），每個枝團由十幾撮花椰菜狀的葉叢組成：
// 先鋪一層最深的底色（= 參差的輪廓），再往左上錯開疊中間色、亮色、零星高光，每撮葉叢的右下緣留一道暗邊——
// 整叢是蓬鬆、有一撮撮葉子的樹冠，不是一顆顆亮面的圓球。前面的枝團蓋住後面枝團的下緣，自然分出層次。asp：垂直壓扁比例
function canopy(g, w, h, lobes, seed, asp) {
  asp = asp || 1;
  const c = newCanvas(w, h), q = c.getContext('2d'), rand = prng(seed * 31 + 7);
  let cx = 0, cy = 0, R = 0;
  for (const L of lobes) { cx += L[0]; cy += L[1]; }
  cx /= lobes.length; cy /= lobes.length;
  for (const L of lobes) R = Math.max(R, Math.hypot(L[0] - cx, (L[1] - cy) / asp) + L[2]);
  lobes.sort((a, b) => a[1] - b[1]);
  for (const [x, y, r, col] of lobes) {
    const D = [], jit = () => shadeC(col, (rand() - 0.5) * 0.14);
    const n = 6 + ((rand() * 4) | 0), m = 5 + ((rand() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const a = rand() * PI2, d = r * Math.sqrt(rand()) * 0.6;
      D.push([x + Math.cos(a) * d, y + Math.sin(a) * d * asp, r * (0.38 + rand() * 0.16), jit()]);
    }
    // 外圈小葉叢：讓輪廓參差
    for (let i = 0; i < m; i++) {
      const a = rand() * PI2, d = r * (0.68 + rand() * 0.16);
      D.push([x + Math.cos(a) * d, y + Math.sin(a) * d * asp, r * (0.22 + rand() * 0.12), jit()]);
    }
    D.sort((a, b) => a[1] - b[1]);
    for (const d of D) {
      const gl = -(((d[0] - cx) * 0.6 + ((d[1] - cy) / asp) * 0.8) / R), lo = -(((d[0] - x) * 0.6 + ((d[1] - y) / asp) * 0.8) / r);
      d.push(clamp(gl * 0.6 + lo * 0.55, -1, 1));
    }
    for (const [dx, dy, dr, dc] of D) { q.fillStyle = rgba(shadeC(dc, -0.58)); clump(q, dx, dy + dr * asp * 0.08, dr * 1.04, rand, asp); q.fill(); }
    for (const [dx, dy, dr, dc, lit] of D) {
      q.fillStyle = rgba(shadeC(dc, -0.2 + lit * 0.2)); clump(q, dx - dr * 0.1, dy - dr * asp * 0.12, dr * 0.86, rand, asp); q.fill();
    }
    for (const [dx, dy, dr, dc, lit] of D) {
      if (lit < -0.2) continue;
      q.fillStyle = rgba(shadeC(dc, 0.03 + lit * 0.22)); clump(q, dx - dr * 0.2, dy - dr * asp * 0.24, dr * 0.58, rand, asp); q.fill();
    }
    for (const [dx, dy, dr, dc, lit] of D) {
      if (lit < 0.4 || rand() < 0.45) continue;
      q.fillStyle = rgba(shadeC(dc, 0.3 + lit * 0.16)); clump(q, dx - dr * 0.32, dy - dr * asp * 0.36, dr * 0.24, rand, asp); q.fill();
    }
  }
  q.globalCompositeOperation = 'source-atop';
  // 樹冠下半零星幾個透光的深色空隙
  for (let k = 0; k < 3; k++) {
    const L = lobes[(rand() * lobes.length) | 0], a = 0.3 + rand() * 2.5;
    q.fillStyle = rgba(shadeC(L[3], -0.65), 0.75);
    clump(q, L[0] + Math.cos(a) * L[2] * 0.5, L[1] + Math.sin(a) * L[2] * 0.5 * asp, L[2] * (0.1 + rand() * 0.06), rand, asp); q.fill();
  }
  const ao = q.createLinearGradient(cx - R * 0.6, cy - R * asp * 0.8, cx + R * 0.7, cy + R * asp);
  ao.addColorStop(0, 'rgba(255,248,210,0.1)');
  ao.addColorStop(0.5, 'rgba(0,0,0,0)');
  ao.addColorStop(1, rgba(DEEP, 0.34));
  q.fillStyle = ao; q.fillRect(0, 0, w, h);
  g.drawImage(c, 0, 0);
}
// 圓形樹冠的葉團：外圈一圈凸起 + 中間幾團把空隙補滿（中間的大團只用色票前兩個主色，才不會正中間冒出一顆異色的球）；f：垂直壓扁比例
function lobesRound(rand, cx, cy, R, n, pal, f) {
  const L = [], main = pal.slice(0, 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI2 + (rand() - 0.5) * 0.6, d = R * (0.5 + rand() * 0.14);
    L.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * f, R * (0.36 + rand() * 0.14), pickW(rand, pal)]);
  }
  for (let i = 0; i < 4; i++) {
    const a = rand() * PI2, d = R * rand() * 0.28;
    L.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * f - R * 0.08, R * (0.4 + rand() * 0.12), pickW(rand, main)]);
  }
  return L;
}
// 一般闊葉樹（橡樹 / 楓樹那類蓬鬆的樹冠）：一個大的主枝團，周圍幾個大小、位置都不規則的枝團，樹冠略歪、輪廓左右不對稱
function broadleaf(g, w, h, pal, seed) {
  const rand = prng(seed);
  shadow(g, w * 0.56, h * 0.92, w * 0.36, h * 0.06);
  const cx = w * 0.5, cy = h * 0.4, R = w * 0.39, lean = (rand() - 0.5) * R * 0.3;
  trunk(g, cx, h * 0.55, h * 0.92, w * 0.05, BARK);
  g.strokeStyle = rgba(shadeC(BARK, -0.3)); g.lineWidth = w * 0.035;
  g.beginPath(); g.moveTo(cx, h * 0.7); g.quadraticCurveTo(cx - w * 0.04, h * 0.58, cx - w * 0.15 + lean * 0.3, h * 0.5);
  g.moveTo(cx, h * 0.66); g.quadraticCurveTo(cx + w * 0.05, h * 0.56, cx + w * 0.13 + lean * 0.3, h * 0.47); g.stroke();
  const L = [[cx + lean * 0.4, cy, R * (0.6 + rand() * 0.1), pickW(rand, pal.slice(0, 2))]];
  const n = 4 + ((rand() * 3) | 0);
  let a = rand() * PI2;
  for (let i = 0; i < n; i++) {
    a += (PI2 / n) * (0.55 + rand() * 0.9);
    const d = R * (0.32 + rand() * 0.2), up = Math.sin(a) < 0 ? 1 : 0.75;
    L.push([cx + lean * (0.4 + 0.5 * -Math.sin(a)) + Math.cos(a) * d, cy + Math.sin(a) * d * 0.78 * up - R * 0.04, R * (0.38 + rand() * 0.16), pickW(rand, pal)]);
  }
  canopy(g, w, h, L, seed);
}
// 白樺：細長的白樹幹加黑色橫紋，樹冠較高、較鬆散，葉團之間看得到空隙
function birch(g, w, h, pal, seed) {
  const rand = prng(seed);
  shadow(g, w * 0.56, h * 0.93, w * 0.3, h * 0.05);
  const cx = w * 0.5;
  trunk(g, cx, h * 0.3, h * 0.93, w * 0.04, BIRCH_BARK);
  g.fillStyle = 'rgb(56,50,46)';
  for (let k = 0; k < 6; k++) g.fillRect(cx - w * 0.045 + rand() * w * 0.03, h * (0.6 + k * 0.055 + rand() * 0.02), w * 0.035, h * 0.012);
  const L = [];
  for (let i = 0; i < 12; i++) {
    const a = rand() * PI2, d = Math.sqrt(rand());
    L.push([cx + Math.cos(a) * d * w * 0.26, h * 0.4 + Math.sin(a) * d * h * 0.22, w * (0.13 + rand() * 0.07), pickW(rand, pal)]);
  }
  canopy(g, w, h, L, seed);
}
// 白楊 / 柏樹類的柱狀樹
function poplar(g, w, h, pal, seed) {
  const rand = prng(seed);
  shadow(g, w * 0.6, h * 0.94, w * 0.36, h * 0.04);
  const cx = w * 0.5;
  trunk(g, cx, h * 0.6, h * 0.94, w * 0.06, BARK);
  const L = [];
  for (let i = 0; i < 11; i++) {
    const t = i / 10, prof = Math.pow(Math.sin(Math.PI * (0.12 + t * 0.8)), 0.7);
    L.push([cx + (rand() - 0.5) * w * 0.22 * prof, h * (0.1 + t * 0.66), w * (0.14 + prof * 0.16) * (0.85 + rand() * 0.3), pickW(rand, pal)]);
  }
  canopy(g, w, h, L, seed);
}
// 金合歡（莽原）：分叉的樹幹撐著扁平的傘狀樹冠
function acacia(g, w, h, pal, seed) {
  const rand = prng(seed);
  shadow(g, w * 0.55, h * 0.93, w * 0.3, h * 0.05);
  const cx = w * 0.5, fy = h * 0.64;
  g.strokeStyle = rgba(shadeC(BARK, -0.25)); g.lineWidth = w * 0.045;
  g.beginPath(); g.moveTo(cx, h * 0.93); g.lineTo(cx + w * 0.01, fy);
  g.quadraticCurveTo(cx - w * 0.06, h * 0.5, cx - w * 0.17, h * 0.34);
  g.moveTo(cx + w * 0.01, fy); g.quadraticCurveTo(cx + w * 0.08, h * 0.5, cx + w * 0.19, h * 0.32); g.stroke();
  g.lineWidth = w * 0.025;
  g.beginPath(); g.moveTo(cx, h * 0.56); g.lineTo(cx + w * 0.02, h * 0.3); g.stroke();
  g.strokeStyle = rgba(shadeC(BARK, 0.15)); g.lineWidth = w * 0.015;
  g.beginPath(); g.moveTo(cx - w * 0.012, h * 0.92); g.lineTo(cx - w * 0.004, fy); g.stroke();
  const L = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    L.push([w * (0.14 + t * 0.72 + (rand() - 0.5) * 0.04), h * (0.31 - Math.sin(t * Math.PI) * 0.05 + (rand() - 0.5) * 0.05), w * (0.09 + rand() * 0.05), pickW(rand, pal)]);
  }
  for (let i = 0; i < 4; i++) L.push([w * (0.3 + i * 0.13 + (rand() - 0.5) * 0.04), h * 0.21, w * (0.08 + rand() * 0.04), pickW(rand, pal)]);
  canopy(g, w, h, L, seed, 0.5);
}
// 熱帶雨林：三棵深淺不同的樹冠擠成一叢
function jungle(g, w, h, seed) {
  const rand = prng(seed);
  shadow(g, w * 0.55, h * 0.9, w * 0.42, h * 0.07);
  trunk(g, w * 0.3, h * 0.62, h * 0.88, w * 0.03, BARK);
  trunk(g, w * 0.7, h * 0.62, h * 0.88, w * 0.03, BARK);
  trunk(g, w * 0.5, h * 0.5, h * 0.9, w * 0.035, BARK);
  let L = [];
  for (const [x, y, R] of [[0.27, 0.6, 0.2], [0.73, 0.6, 0.2], [0.5, 0.4, 0.25]]) {
    L = L.concat(lobesRound(rand, w * x, h * y, w * R, 6, [[pickW(rand, PAL.jungle), 1]], 0.85));
  }
  canopy(g, w, h, L, seed);
}
// 針葉樹：一根略歪的主幹上，左右各十來叢往外伸、末端下垂的枝叢（高度、長短、下垂量、間距都不規則，左右不對齊），
// 再夾幾叢長在正面的短枝叢，打斷中線。每叢的下緣是幾撮參差下垂的針葉；由下往上畫，上面的枝叢蓋住下面枝叢的根部，
// 並在下面的枝叢上投一道陰影——看起來是一層層自然垂下的枝葉，不是幾何的鋸齒三角形。光源在左上：左側、上緣受光，右側背光。
// o.snow：雪一團團堆在枝叢上緣（受光那側白、背光那側偏藍灰），每棵積雪量不同；上面的枝叢會蓋住下面枝叢的雪，看起來是積在枝間
// o.full：整棵被雪埋住，每叢上緣都是厚厚的雪，只從枝叢下緣、枝縫露出深綠
function conifer(g, w, h, o) {
  const rand = prng(o.seed), rs = prng(o.seed * 7 + 3);
  const c = newCanvas(w, h), q = c.getContext('2d');
  q.lineJoin = 'round'; q.lineCap = 'round';
  shadow(g, w * 0.58, h * 0.93, w * 0.34, h * 0.05);
  trunk(g, w * 0.5, h * 0.7, h * 0.93, w * 0.045, BARK);
  const col = shadeC(o.col, (rand() - 0.5) * 0.16);
  const top = h * o.top, bot = h * 0.85, H = bot - top;
  const lean = (rand() - 0.5) * w * 0.08, ph = [rand() * 9, rand() * 9, rand() * 9, rand() * 9];
  const xAt = (t) => w * 0.5 + lean * Math.pow(1 - t, 1.6);
  const yAt = (t) => top + t * H;
  // 兩側的輪廓各自有低頻起伏：不是筆直的三角形，一側鼓、一側凹
  const hwAt = (t, s) => w * o.hw * Math.pow(t, 0.88) * (1 + 0.14 * Math.sin(t * 10 + ph[s < 0 ? 0 : 1]) + 0.08 * Math.sin(t * 21 + ph[s < 0 ? 2 : 3]));
  // 針葉的亮面往飽和的黃綠提亮（往暖白提亮會發灰）
  const lc = (cc, k) => (k >= 0 ? mixc(cc, [150, 206, 100], k) : shadeC(cc, k));
  const qpt = (a, b, cc, u) => { const v = 1 - u; return [v * v * a[0] + 2 * v * u * b[0] + u * u * cc[0], v * v * a[1] + 2 * v * u * b[1] + u * u * cc[1]]; };

  const sprays = [];
  const mkSpray = (s, t, f, front) => {
    const hw = hwAt(t, s), x0 = xAt(t), y0 = yAt(t);
    const L = Math.max(hw * f * (0.78 + rand() * 0.38), w * 0.05);
    const root = [x0 + s * (front ? hw * rand() * 0.35 : hw * 0.06), y0 + (front ? H * 0.02 : 0)];
    const dr = L * o.droop * (0.6 + rand() * 0.7) * (0.5 + t * 0.6);
    const th = H * (0.05 + rand() * 0.035) * (0.75 + t * 0.5) * (front ? 0.8 : 1);
    const tip = [root[0] + s * L, root[1] + dr];
    const up = [root[0] + s * L * (0.42 + rand() * 0.18), root[1] - L * (0.04 + rand() * 0.1) + dr * 0.15];
    const base = [x0 - s * w * 0.012, root[1] + th];
    // 下緣：從枝梢往回到樹幹，幾撮下垂的針葉，長短、間距都不一樣
    const m = 2 + ((rand() * 3) | 0) + (L > w * 0.2 ? 1 : 0), low = [];
    let prev = tip;
    for (let j = 1; j <= m; j++) {
      const u = Math.min(1, (j + rand() * 0.4 - 0.2) / m);
      const b = [tip[0] + (base[0] - tip[0]) * u, tip[1] + (base[1] - tip[1]) * u + Math.sin(u * Math.PI) * th * 0.35];
      const tl = th * (0.3 + rand() * 0.55) * (1 - u * 0.45);
      low.push([(prev[0] + b[0]) / 2 + s * tl * 0.3, (prev[1] + b[1]) / 2 + tl], b);
      prev = b;
    }
    const lit = clamp(-((root[0] + tip[0]) / 2 - xAt(t)) / (w * o.hw) * 0.4, -0.32, 0.26) - 0.04;
    sprays.push({ s, t, L, root, up, tip, low, th, lit, front, col: shadeC(col, (rand() - 0.5) * 0.12) });
  };
  for (const s of [-1, 1]) {
    let t = 0.05 + rand() * 0.04;
    while (t < 0.98) {
      mkSpray(s, t, 1, false);
      t += (0.055 + rand() * 0.075) * o.gap;
    }
  }
  for (let k = 0; k < o.front; k++) mkSpray(rand() < 0.5 ? -1 : 1, 0.25 + rand() * 0.7, 0.3 + rand() * 0.35, true);
  // 由下往上畫（同高度時正面的短枝叢後畫）
  sprays.sort((a, b) => b.t - a.t + (a.front ? 0.02 : 0) - (b.front ? 0.02 : 0));

  const path = (sp, dx, dy) => {
    q.beginPath(); q.moveTo(sp.root[0] + dx, sp.root[1] + dy);
    q.quadraticCurveTo(sp.up[0] + dx, sp.up[1] + dy, sp.tip[0] + dx, sp.tip[1] + dy);
    for (const p of sp.low) q.lineTo(p[0] + dx, p[1] + dy);
    q.closePath();
  };
  // 樹心：窄而深的錐形，填住枝叢之間的空隙
  const core = [[xAt(0), top]];
  for (let k = 1; k <= 6; k++) core.push([xAt(k / 6) - hwAt(k / 6, -1) * 0.5, yAt(k / 6)]);
  for (let k = 6; k >= 1; k--) core.push([xAt(k / 6) + hwAt(k / 6, 1) * 0.5, yAt(k / 6)]);
  poly(q, core); q.fillStyle = rgba(shadeC(col, -0.5)); q.fill();

  const snowy = o.snow || o.full, amt = o.full ? 1 : 0.45 + rs() * 0.55;
  const snowCol = (l, k) => rgba(mixc([252, 254, 255], [184, 204, 228], clamp(0.18 - l * 1.3 + k, 0, 1)));
  const snowOn = (sp) => {
    const f0 = o.full ? -0.12 : rs() * 0.25, f1 = o.full ? 1.02 : 0.68 + rs() * 0.34, n = 6;
    const T0 = sp.th * (o.full ? 1.5 : 0.65 + amt * 0.65) * (0.75 + rs() * 0.5);
    const tp = [], lo = [];
    for (let i = 0; i <= n; i++) {
      const u = f0 + ((f1 - f0) * i) / n, p = qpt(sp.root, sp.up, sp.tip, clamp(u, -0.15, 1)), hump = Math.sin(Math.PI * (0.15 + (0.7 * i) / n));
      const T = T0 * (0.45 + hump * 0.75);
      tp.push([p[0], p[1] - T * 0.35 * hump - H * 0.004]);
      lo.push([p[0] + sp.s * T * 0.12, p[1] + T * (0.35 + rs() * 0.55)]);
    }
    const P = tp.concat(lo.reverse());
    // 雪的下緣先墊一道藍灰的陰影，雪團才有厚度
    q.fillStyle = 'rgba(126,150,182,0.5)'; lumpy(q, P.map((p) => [p[0] + sp.s * T0 * 0.08, p[1] + T0 * 0.28])); q.fill();
    const gr = q.createLinearGradient(0, tp[3][1] - T0 * 0.4, 0, tp[3][1] + T0 * 1.1);
    gr.addColorStop(0, snowCol(sp.lit, -0.25)); gr.addColorStop(1, snowCol(sp.lit, 0.18));
    q.fillStyle = gr; lumpy(q, P); q.fill();
  };

  for (const sp of sprays) {
    // 投在下面枝叢上的陰影
    q.globalCompositeOperation = 'source-atop';
    path(sp, sp.s * w * 0.012, sp.th * 0.6); q.fillStyle = rgba(DEEP, 0.26); q.fill();
    q.globalCompositeOperation = 'source-over';
    path(sp, 0, 0);
    const y0 = Math.min(sp.root[1], sp.up[1]), y1 = sp.tip[1] + sp.th;
    const gr = q.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, rgba(lc(sp.col, sp.lit * 0.7 + 0.04 - (o.full ? 0.2 : 0))));
    gr.addColorStop(1, rgba(lc(sp.col, sp.lit * 0.6 - 0.26)));
    q.fillStyle = gr; q.fill();
    // 上緣受光（受光那側明顯、背光那側淡淡一抹）
    q.save(); path(sp, 0, 0); q.clip();
    q.beginPath(); q.moveTo(sp.root[0], sp.root[1]); q.quadraticCurveTo(sp.up[0], sp.up[1], sp.tip[0], sp.tip[1]);
    q.lineWidth = sp.th * 0.45; q.strokeStyle = rgba(lc(sp.col, 0.4), clamp(0.15 + sp.lit * 1.3, 0.05, 0.38)); q.stroke();
    q.restore();
    // 枝梢外緣幾根翹起 / 垂下的針葉，輪廓才毛毛的
    q.strokeStyle = rgba(lc(sp.col, sp.lit * 0.8 - 0.05)); q.lineWidth = w * 0.014;
    for (let k = 0; k < 2; k++) {
      const p = qpt(sp.root, sp.up, sp.tip, 0.55 + rand() * 0.45), a = sp.s > 0 ? -0.5 - rand() * 0.9 : -Math.PI + 0.5 + rand() * 0.9, l = sp.th * (0.4 + rand() * 0.4);
      q.beginPath(); q.moveTo(p[0], p[1] + sp.th * 0.15); q.lineTo(p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l); q.stroke();
    }
    if (snowy && (o.full || rs() < 0.4 + amt * 0.55)) snowOn(sp);
  }
  // 樹梢：細細的頂芽
  q.strokeStyle = rgba(shadeC(col, -0.3)); q.lineWidth = w * 0.022;
  q.beginPath(); q.moveTo(xAt(0.1), yAt(0.1)); q.lineTo(xAt(0) + lean * 0.05, top - H * 0.015); q.stroke();
  // 整棵再壓一層左亮右暗，統一明暗
  q.globalCompositeOperation = 'source-atop';
  const sh = q.createLinearGradient(xAt(0.5) - w * o.hw, 0, xAt(0.5) + w * o.hw, 0);
  sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, rgba(DEEP, 0.18));
  q.fillStyle = sh; q.fillRect(0, 0, w, h);
  g.drawImage(c, 0, 0);
}
// 落葉後的枝幹：遞迴分枝，每段微微彎曲、越分越細、略往上長，枝梢再分出細細的小枝；
// 枝梢外圍一層淡淡的灰紫色細枝霧（冬天遠看落葉林的樣子），縮小到地圖上才看得出是一棵樹。
// snow：較平的枝條上緣積雪，樹下一片邊緣淡出的雪
function bareTree(g, w, h, snow, seed) {
  const rand = prng(seed);
  shadow(g, w * 0.56, h * 0.92, w * 0.32, h * 0.05);
  const segs = [];
  const grow = (x, y, a, len, lw, d) => {
    const a2 = clamp(a + (rand() - 0.5) * (d === 5 ? 0.12 : 0.4), -Math.PI + 0.35, -0.35);
    const x2 = clamp(x + Math.cos(a2) * len, w * 0.08, w * 0.92), y2 = Math.max(y + Math.sin(a2) * len, h * 0.06);
    segs.push([x, y, x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5, x2, y2, lw, d]);
    if (!d) return;
    const n = d >= 4 ? 2 + (d === 5 && rand() < 0.4 ? 1 : 0) : 2 + (rand() < 0.45 ? 1 : 0), spread = (d === 5 ? 0.62 : 0.5) + rand() * 0.28;
    for (let k = 0; k < n; k++) {
      let na = a2 + (k - (n - 1) / 2) * spread * (0.7 + rand() * 0.6) + (rand() - 0.5) * 0.3;
      na += (-Math.PI / 2 - na) * 0.13;
      grow(x2, y2, na, len * (0.74 + rand() * 0.14), lw * (0.6 + rand() * 0.12), d - 1);
    }
  };
  grow(w * 0.5, h * 0.92, -Math.PI / 2 + (rand() - 0.5) * 0.12, h * 0.19, w * 0.085, 5);
  const col = [104, 80, 64];
  // 細枝霧
  for (const [x0, y0, , , x1, y1, , d] of segs) {
    if (d > 2) continue;
    g.fillStyle = snow ? 'rgba(128,116,112,0.09)' : 'rgba(110,90,80,0.12)';
    g.beginPath(); g.ellipse((x0 + x1) / 2, (y0 + y1) / 2, w * (0.05 + rand() * 0.04), h * (0.04 + rand() * 0.03), 0, 0, PI2); g.fill();
  }
  const seg = (s, o, lw) => { g.lineWidth = lw; g.beginPath(); g.moveTo(s[0] + o, s[1]); g.quadraticCurveTo(s[2] + o, s[3], s[4] + o, s[5]); g.stroke(); };
  g.strokeStyle = rgba(shadeC(col, -0.25));
  for (const s of segs) seg(s, 0, Math.max(s[6], w * 0.008));
  // 枝梢的小細枝
  g.lineWidth = w * 0.007;
  for (const s of segs) {
    if (s[7]) continue;
    for (let k = 0; k < 2; k++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * 2.2, l = h * (0.025 + rand() * 0.03);
      g.beginPath(); g.moveTo(s[4], s[5]); g.lineTo(s[4] + Math.cos(a) * l, s[5] + Math.sin(a) * l); g.stroke();
    }
  }
  g.strokeStyle = rgba(shadeC(col, 0.3));
  for (const s of segs) if (s[6] > w * 0.016) seg(s, -s[6] * 0.22, s[6] * 0.4);
  if (!snow) return;
  g.strokeStyle = '#f5f9ff';
  for (const s of segs) {
    const dx = Math.abs(s[4] - s[0]), dy = Math.abs(s[5] - s[1]);
    if (s[7] === 5 || dx < dy * 0.45 || rand() < 0.2) continue;
    g.lineWidth = s[6] * 0.55 + w * 0.01;
    g.beginPath(); g.moveTo(s[0], s[1] - s[6] * 0.45); g.quadraticCurveTo(s[2], s[3] - s[6] * 0.45, s[4], s[5] - s[6] * 0.45); g.stroke();
  }
  // 樹下的雪：邊緣淡出的一片，不是一個白色圓盤
  g.save(); g.translate(w * 0.5, h * 0.9); g.scale(1, (h * 0.055) / (w * 0.3));
  const sg = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.3);
  sg.addColorStop(0, 'rgba(246,250,255,0.92)'); sg.addColorStop(0.55, 'rgba(246,250,255,0.6)'); sg.addColorStop(1, 'rgba(246,250,255,0)');
  g.fillStyle = sg;
  g.beginPath(); g.arc(0, 0, w * 0.3, 0, PI2); g.fill();
  g.restore();
}
// 椰子樹：微彎的樹幹 + 一叢往外下垂的寬葉片 + 椰子。地圖上只有十幾 px，葉子要畫得粗，縮小後才看得出是椰子樹
function palm(g, w, h) {
  shadow(g, w * 0.6, h * 0.93, w * 0.3, h * 0.05);
  const cx = w * 0.44, cy = h * 0.34;
  g.strokeStyle = '#7a5530'; g.lineWidth = w * 0.11;
  g.beginPath(); g.moveTo(w * 0.56, h * 0.93); g.quadraticCurveTo(w * 0.62, h * 0.58, cx, cy); g.stroke();
  g.strokeStyle = '#a77a45'; g.lineWidth = w * 0.045;
  g.beginPath(); g.moveTo(w * 0.53, h * 0.9); g.quadraticCurveTo(w * 0.58, h * 0.58, cx - w * 0.02, cy + h * 0.02); g.stroke();
  // 葉子：[角度, 長度, 下垂量]，先畫深色底再畫亮色中段
  const fronds = [[-178, 0.44, 0.22], [-140, 0.4, 0.1], [-100, 0.3, 0.03], [-60, 0.4, 0.1], [-4, 0.44, 0.22], [155, 0.34, 0.2], [25, 0.34, 0.2]];
  for (let pass = 0; pass < 2; pass++) {
    for (const [deg, len, dr] of fronds) {
      const a = (deg * Math.PI) / 180, L = w * len;
      const tx = cx + Math.cos(a) * L, ty = cy + Math.sin(a) * L * 0.6 + h * dr;
      const mx = cx + Math.cos(a) * L * 0.55, my = cy + Math.sin(a) * L * 0.45 - h * 0.06;
      const k = w * (pass ? 0.055 : 0.12), nx = -Math.sin(a) * k, ny = Math.cos(a) * k;
      g.fillStyle = pass ? '#6fcf5c' : '#23803a';
      g.beginPath(); g.moveTo(cx, cy);
      g.quadraticCurveTo(mx + nx, my + ny, tx, ty);
      g.quadraticCurveTo(mx - nx, my - ny, cx, cy); g.fill();
    }
  }
  g.fillStyle = '#5a3a14';
  for (const [dx, dy] of [[-0.06, 0.05], [0.05, 0.06], [0, 0.1]]) { g.beginPath(); g.arc(cx + w * dx, cy + h * dy, w * 0.055, 0, Math.PI * 2); g.fill(); }
}
function dune(g, w, h) {
  g.fillStyle = 'rgba(190,140,70,.55)';
  g.beginPath(); g.moveTo(w * 0.05, h * 0.8); g.quadraticCurveTo(w * 0.5, h * 0.05, w * 0.95, h * 0.8);
  g.quadraticCurveTo(w * 0.55, h * 0.45, w * 0.05, h * 0.8); g.fill();
  g.strokeStyle = 'rgba(255,240,200,.9)'; g.lineWidth = h * 0.08;
  g.beginPath(); g.moveTo(w * 0.08, h * 0.78); g.quadraticCurveTo(w * 0.5, h * 0.08, w * 0.92, h * 0.78); g.stroke();
}
function buildSprites() {
  const seeds = (n, s0) => Array.from({ length: n }, (_, i) => s0 * 101 + i * 17);
  const kinds = (n, s0, fn) => seeds(n, s0).map((s) => (g, w, h) => fn(g, w, h, s));
  // 闊葉樹：綠葉、秋色（楓紅 / 橘 / 金黃）、春天的花樹
  SPR.tree = sprite(48, 56, 0.9, kinds(3, 1, (g, w, h, s) => broadleaf(g, w, h, PAL.green, s)));
  SPR.treeY = sprite(48, 56, 0.9, kinds(3, 2, (g, w, h, s) => broadleaf(g, w, h, PAL.olive, s)));
  SPR.maple = sprite(48, 56, 0.9, kinds(3, 3, (g, w, h, s) => broadleaf(g, w, h, PAL.maple, s)));
  SPR.treeO = sprite(48, 56, 0.9, kinds(3, 4, (g, w, h, s) => broadleaf(g, w, h, PAL.orange, s)));
  SPR.treeG = sprite(48, 56, 0.9, kinds(3, 5, (g, w, h, s) => broadleaf(g, w, h, PAL.gold, s)));
  SPR.blossom = sprite(48, 56, 0.9, kinds(3, 6, (g, w, h, s) => broadleaf(g, w, h, PAL.blossom, s)));
  SPR.birch = sprite(44, 60, 0.92, kinds(2, 7, (g, w, h, s) => birch(g, w, h, PAL.birch, s)));
  SPR.birchY = sprite(44, 60, 0.92, kinds(2, 7, (g, w, h, s) => birch(g, w, h, PAL.birchY, s)));
  SPR.poplar = sprite(30, 64, 0.93, kinds(2, 8, (g, w, h, s) => poplar(g, w, h, PAL.poplar, s)));
  SPR.poplarY = sprite(30, 64, 0.93, kinds(2, 8, (g, w, h, s) => poplar(g, w, h, PAL.poplarY, s)));
  SPR.acacia = sprite(64, 48, 0.92, kinds(2, 9, (g, w, h, s) => acacia(g, w, h, PAL.acacia, s)));
  SPR.jungle = sprite(60, 56, 0.88, kinds(3, 10, jungle));
  // 針葉樹：雲杉（寬、枝叢下垂）、冷杉（窄、枝叢較平、偏藍綠），各有積雪版
  const SPRUCE = { col: [52, 126, 68], hw: 0.46, top: 0.03, droop: 0.3, gap: 1, front: 3 };
  const FIR = { col: [42, 112, 84], hw: 0.36, top: 0.02, droop: 0.18, gap: 0.85, front: 2 };
  const con = (o, snow, s0) => kinds(2, s0, (g, w, h, s) => conifer(g, w, h, Object.assign({ seed: s, snow }, o)));
  SPR.pine = sprite(44, 64, 0.9, con(SPRUCE, false, 11));
  // 積雪版多一款整棵埋雪的
  const full = (o, s0) => kinds(1, s0, (g, w, h, s) => conifer(g, w, h, Object.assign({ seed: s, snow: true, full: true }, o)));
  SPR.pineSnow = sprite(44, 64, 0.9, con(SPRUCE, true, 11).concat(full(SPRUCE, 14)));
  SPR.fir = sprite(40, 66, 0.9, con(FIR, false, 12));
  SPR.firSnow = sprite(40, 66, 0.9, con(FIR, true, 12).concat(full(FIR, 15)));
  // 落葉枝幹、積雪枝幹；海島 / 熱帶海岸的椰子樹；沙丘
  SPR.bare = sprite(48, 56, 0.92, kinds(2, 13, (g, w, h, s) => bareTree(g, w, h, false, s)));
  SPR.bareSnow = sprite(48, 56, 0.92, kinds(2, 13, (g, w, h, s) => bareTree(g, w, h, true, s)));
  SPR.palm = sprite(48, 60, 0.92, [palm]);
  SPR.dune = sprite(84, 34, 0.6, [dune]);
}
// 各種樹在地圖上的基本寬度（圖磚像素，放大時再乘上倍率）；沒列的是 10.5
const TREE_W = { jungle: 13, palm: 14, acacia: 14, pine: 9, pineSnow: 9, fir: 8, firSnow: 8, birch: 9, birchY: 9, poplar: 6.5, poplarY: 6.5 };
// 會隨季節變色、落葉的樹
const DECIDUOUS = { tree: 1, treeY: 1, birch: 1, poplar: 1 };

/* ================= 圖磚載入 / 快取 ================= */
let diskOK = false;
function newEntry(z, x, y, extra) {
  return Object.assign({
    z, x, y, ready: false, seen: frame, left: 2,
    key: diskOK ? SRC_VER + '/s' + SEASON_Q + '/' + z + '/' + x + '/' + y : null
  }, extra);
}
// 先查磁碟快取，沒有才排隊下載、重畫
function startEntry(e) {
  if (!e.key) { queueDl(e); return; }
  diskGet(e.key).then((v) => {
    if (e.dead) return;
    if (!v) { queueDl(e); return; }
    const dec = (buf, type) => createImageBitmap(new Blob([buf], { type })).catch(() => null);
    Promise.all([dec(v.b, v.bt), dec(v.s, v.st)]).then(([b, s]) => {
      if (e.dead || !b || !s) {
        for (const x of [b, s]) if (x) x.close();
        if (!e.dead) queueDl(e);
        return;
      }
      e.base = toCanvas(b); e.spr = toCanvas(s);
      finish(e);
    });
  });
}
// 貼到主執行緒的一般 canvas 上再用：直接畫 ImageBitmap 時，有些瀏覽器每一幀都要重新上傳到 GPU，拖曳時反而比較慢
function toCanvas(b) {
  const c = newCanvas(b.width, b.height);
  c.getContext('2d').drawImage(b, 0, 0);
  b.close();
  return c;
}
function finish(e) {
  e.ready = true; e.prev = null;
  opt.onUpdate();
  pfKick(50);
}
function loadImg(url, done) {
  const im = new Image();
  im.crossOrigin = 'anonymous'; // 需要讀取像素，必須走 CORS
  im.decoding = 'async';
  im.onload = done;
  im.onerror = () => { im.bad = true; done(); };
  im.src = url;
  return im;
}
// Worker 模式：只下載原始檔（不解碼），解碼和繪製都在 Worker 裡做
function loadBlob(url, done) {
  fetch(url, { mode: 'cors' }).then((r) => (r.ok ? r.blob() : null)).catch(() => null).then(done);
}
// 下載排隊：畫面上最新需要的先下載；同一幀裡低層級（涵蓋範圍大、當替身用）的先
const byNeed = (a, b) => (b.seen - a.seen) || (a.z - b.z);
function queueDl(e) { dlq.push(e); pumpDl(); }
function pumpDl() {
  if (dlActive >= MAX_DL || !dlq.length) return;
  dlq.sort(byNeed);
  while (dlActive < MAX_DL && dlq.length) {
    const e = dlq.shift();
    if (e.dead) continue;
    // 飛越途中已經離開畫面：先不下載，之後又出現在畫面上時再排隊（get 會叫醒它）
    if (!e.pf && !e.pin && e.seen < frame) { e.parked = true; continue; }
    dlActive++;
    loadSources(e);
  }
}
function loadSources(e) {
  const viaPool = !!pool;
  e.left = 2;
  const done = () => {
    if (--e.left) return;
    dlActive--;
    if (viaPool !== !!pool) { e.demB = e.imgB = null; if (!e.dead && !e.pf) dlq.push(e); } // 處理方式中途換了：重新下載
    else if (!e.dead) pending.push(e);
    kick(); pumpDl();
  };
  if (viaPool) {
    loadBlob(opt.dem(e.z, e.x, e.y), (b) => { e.demB = b; done(); });
    loadBlob(opt.img(e.z, e.x, e.y), (b) => { e.imgB = b; done(); });
  } else {
    e.dem = loadImg(opt.dem(e.z, e.x, e.y), done);
    e.img = loadImg(opt.img(e.z, e.x, e.y), done);
  }
}
// 丟掉圖磚（ImageBitmap 要手動 close 才會馬上釋放記憶體）
function drop(v) {
  v.dead = true;
  for (const b of [v.base, v.spr]) if (b && b.close) b.close();
  v.base = v.spr = null;
}
function get(z, x, y, request) {
  const key = z + '/' + x + '/' + y;
  let e = cache.get(key);
  if (e) {
    cache.delete(key); cache.set(key, e); // LRU
    if (!request) return e;
    if (e.parked) { e.parked = false; e.seen = frame; queueDl(e); }
    return e;
  }
  if (!request) return null;
  e = newEntry(z, x, y);
  cache.set(key, e);
  startEntry(e);
  if (cache.size > CACHE_MAX) {
    for (const [k, v] of cache) {
      if (cache.size <= CACHE_MAX) break;
      if (v.z <= 2) continue; // 低層級全球圖磚永遠保留，當作放大時的替身
      drop(v);
      cache.delete(k);
    }
  }
  return e;
}
function kick() { if (!procRaf) procRaf = requestAnimationFrame(pump); }
// 背景 Worker：每個 Worker 同時最多排 2 張，其餘留在 pending 依「畫面上最近需要」的順序等
const PER_WORKER = 2;
function makePool() {
  if (!SELF_URL || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return null;
  try {
    const n = clamp((navigator.hardwareConcurrency || 2) - 1, 1, 3);
    const ws = [];
    for (let i = 0; i < n; i++) {
      const w = new Worker(SELF_URL);
      w.busy = 0;
      w.onmessage = (ev) => onJobDone(w, ev.data);
      w.onerror = (ev) => { ev.preventDefault && ev.preventDefault(); disablePool('Worker 發生錯誤'); };
      ws.push(w);
    }
    return ws;
  } catch (err) {
    return null;
  }
}
// Worker 不能用（例如舊版 Safari 的 OffscreenCanvas 不完整）：改回主執行緒處理，還沒畫好的圖磚重新下載
function disablePool(why) {
  if (!pool) return;
  console.warn('地形改在主執行緒處理：', why);
  for (const w of pool) w.terminate();
  pool = null;
  if (!wctx) setupDrawing();
  pfq = []; pfBusy = 0;
  for (const e of [...pending, ...jobs.values()]) {
    if (e.dead || e.pf) continue;
    e.demB = e.imgB = null;
    dlq.push(e);
  }
  pending.length = 0;
  jobs.clear();
  for (let i = dlq.length - 1; i >= 0; i--) if (dlq[i].pf) dlq.splice(i, 1);
  pumpDl();
}
function onJobDone(w, d) {
  w.busy--;
  const e = jobs.get(d.id);
  jobs.delete(d.id);
  if (d.unsupported) { disablePool(d.err); return; }
  if (d.base && (!e || e.dead || e.pf)) { d.base.close(); d.spr.close(); }
  if (e && e.pf) pfDone();
  else if (e && d.err) { console.warn('地形圖磚處理失敗', e.z, e.x, e.y, d.err); e.failed = true; }
  else if (e && !e.dead && d.base) { e.base = toCanvas(d.base); e.spr = toCanvas(d.spr); finish(e); }
  if (pending.length) kick();
}
function pump() {
  procRaf = 0;
  pending.sort(byNeed); // 畫面上最近需要的先處理
  if (pool) {
    for (const w of pool) {
      while (w.busy < PER_WORKER && pending.length) {
        const e = pending.shift();
        if (e.dead) continue;
        const id = ++jobId;
        jobs.set(id, e);
        w.busy++;
        w.postMessage({ id, z: e.z, x: e.x, y: e.y, sq: SEASON_Q, dem: e.demB, img: e.imgB, key: e.key, keep: !e.pf });
        e.demB = e.imgB = null;
      }
    }
    return;
  }
  const t0 = performance.now();
  let did = false;
  while (pending.length && performance.now() - t0 < 12) {
    const e = pending.shift();
    if (e.dead) continue;
    try {
      render(e);
      e.ready = true; e.prev = null;
      if (e.key && !e.dem.bad && !e.img.bad) diskSave(e.key, e.base, e.spr);
    } catch (err) { console.warn('地形圖磚處理失敗', e.z, e.x, e.y, err); e.failed = true; }
    e.dem = e.img = null;
    did = true;
  }
  if (pending.length) kick();
  if (did) opt.onUpdate();
}

/* ---------- 背景預先處理（例如各個篩選按鈕會飛到的畫面）：畫好只存磁碟，不佔記憶體 ---------- */
let pfTimer = 0;
function pfKick(ms) { if (pfq.length && !pfTimer) pfTimer = setTimeout(pfPump, ms); }
function pfPump() {
  pfTimer = 0;
  if (!pool || !diskOK) return;
  // 畫面上還有圖磚在等：先讓給它們
  for (const e of cache.values()) if (!e.ready && !e.dead && !e.failed && !e.parked && e.seen === frame) { pfKick(400); return; }
  while (pfBusy < PF_MAX && pfq.length) {
    const [z, x, y] = pfq.shift();
    const c = cache.get(z + '/' + x + '/' + y);
    if (c && !c.dead) continue; // 已經在記憶體裡（或正在處理）
    const e = newEntry(z, x, y, { pf: true, seen: -1 });
    if (!e.key) continue;
    pfBusy++;
    diskHas(e.key).then((has) => { if (has) pfDone(); else queueDl(e); });
  }
}
function pfDone() { pfBusy--; pfKick(50); }

/* ================= 單張圖磚的繪製 ================= */
// 每個像素周圍 (2·rad+1)² 範圍內的陸地比例（可分離的方框模糊；超出圖磚沿用邊緣像素）
function landFrac(water, rad) {
  const N = TS * TS, E = TS - 1, tmp = new Float32Array(N), out = new Float32Array(N);
  for (let r = 0; r < TS; r++) {
    const o = r * TS;
    let s = 0;
    for (let c = -rad; c <= rad; c++) s += 1 - water[o + clamp(c, 0, E)];
    for (let c = 0; c < TS; c++) {
      tmp[o + c] = s;
      s += (1 - water[o + Math.min(E, c + rad + 1)]) - (1 - water[o + Math.max(0, c - rad)]);
    }
  }
  const win = (2 * rad + 1) * (2 * rad + 1);
  for (let c = 0; c < TS; c++) {
    let s = 0;
    for (let r = -rad; r <= rad; r++) s += tmp[clamp(r, 0, E) * TS + c];
    for (let r = 0; r < TS; r++) {
      out[r * TS + c] = s / win;
      s += tmp[Math.min(E, r + rad + 1) * TS + c] - tmp[Math.max(0, r - rad) * TS + c];
    }
  }
  return out;
}
function render(e) {
  const { z, x, y } = e;
  const SQ = e.sq ?? SEASON_Q;
  const N = TS * TS, zs = Math.pow(2, z);

  // ---- 1. 高度（Terrarium 編碼：R*256 + G + B/256 - 32768 公尺）----
  const Hh = new Float32Array(N);
  if (!e.dem.bad) {
    wctx.clearRect(0, 0, TS, TS);
    wctx.drawImage(e.dem, 0, 0, TS, TS);
    const d = wctx.getImageData(0, 0, TS, TS).data;
    for (let i = 0, j = 0; i < N; i++, j += 4) Hh[i] = d[j] * 256 + d[j + 1] + d[j + 2] / 256 - 32768;
  }
  // ---- 2. 影像：先縮小再放大 = 柔化，去掉道路、建築等雜訊，只留大片地貌 ----
  let I = null;
  if (!e.img.bad) {
    // 小畫布尺寸剛好等於縮小後的大小，放大時邊緣才不會取樣到透明像素（否則圖磚邊會出現亮線）
    const sc = z < 6 ? sctx128 : sctx64, s = sc.canvas.width;
    sc.clearRect(0, 0, s, s);
    sc.drawImage(e.img, 0, 0, s, s);
    wctx.clearRect(0, 0, TS, TS);
    wctx.drawImage(sc.canvas, 0, 0, TS, TS);
    I = wctx.getImageData(0, 0, TS, TS).data;
  }

  const lat = new Float32Array(TS), mpp = new Float32Array(TS);
  for (let r = 0; r < TS; r++) {
    const n = Math.PI - (2 * Math.PI * (y * TS + r + 0.5)) / (TS * zs);
    const la = Math.atan(Math.sinh(n));
    lat[r] = (la * 180) / Math.PI;
    mpp[r] = (156543.034 * Math.cos(la)) / zs;
  }
  const gradX = (i, c) => (c === 0 ? Hh[i + 1] - Hh[i] : c === TS - 1 ? Hh[i] - Hh[i - 1] : (Hh[i + 1] - Hh[i - 1]) / 2);
  const gradY = (i, r) => (r === 0 ? Hh[i + TS] - Hh[i] : r === TS - 1 ? Hh[i] - Hh[i - TS] : (Hh[i + TS] - Hh[i - TS]) / 2);

  // 光影誇張倍率（低縮放時誇張更多，否則看不出起伏）
  const ex = clamp(1.3 * Math.pow(2, (12 - z) * 0.38), 1.3, 18);

  // ---- 3. 陸海判斷 + 地貌分類 + 底色 ----
  const water = new Uint8Array(N);
  const rock = new Float32Array(N); // 0~1：山地程度（陡 + 高），用來加強稜線光影、不種樹
  const bio = new Uint8Array(N); // 0 草原 1 森林 2 沙漠 3 雪地 4 凍原 5 疏林
  const grn = new Uint8Array(N); // 0~255：地面的綠度（偏黃 = 乾燥），用來分出莽原
  const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N);
  const col = [0, 0, 0];
  for (let r = 0, i = 0; r < TS; r++) {
    const ar = Math.abs(lat[r]), m = mpp[r];
    const snowLat = seasonAt(SQ, lat[r]).snow;
    for (let c = 0; c < TS; c++, i++) {
      const h = Hh[i];
      let ir = 120, ig = 150, ib = 80, L = 110, sat = 60;
      if (I) {
        ir = I[i * 4]; ig = I[i * 4 + 1]; ib = I[i * 4 + 2];
        L = (ir + ig + ib) / 3;
        sat = Math.max(ir, ig, ib) - Math.min(ir, ig, ib);
      }
      let w;
      if (!I) w = h <= 0;
      else {
        const blue = ib > ir + 8 && ib + 6 >= ig;
        if (h <= -120) w = true;
        else if (h <= 3) w = blue || L < 26;
        else {
          // 內陸湖泊：影像偏藍且地面平坦
          const sl = (Math.abs(gradX(i, c)) + Math.abs(gradY(i, r))) / m;
          w = h > 3 && blue && L < 125 && sl < 0.01;
        }
      }
      if (w) {
        water[i] = 1;
        if (h < 0) waterColor(Math.min(h, 0), col); else { col[0] = P.lake[0]; col[1] = P.lake[1]; col[2] = P.lake[2]; }
      } else {
        // t：0 = 乾燥（沙漠）→ 1 = 茂盛（綠地）
        const t = clamp((ig - ir + 38) / 70, 0, 1);
        if (t < 0.45) { col[0] = P.desert[0]; col[1] = P.desert[1]; col[2] = P.desert[2]; mixInto(col, P.plains, t / 0.45); }
        else if (t < 0.75) { col[0] = P.plains[0]; col[1] = P.plains[1]; col[2] = P.plains[2]; mixInto(col, P.grass, (t - 0.45) / 0.3); }
        else { col[0] = P.grass[0]; col[1] = P.grass[1]; col[2] = P.grass[2]; mixInto(col, P.lush, (t - 0.75) / 0.25); }
        // 深色植被 → 森林
        const fw = clamp((t - 0.5) * 2.5, 0, 1) * clamp((100 - L) / 45, 0, 1);
        mixInto(col, P.forest, fw);
        // 灰色、低彩度 → 凍原 / 岩地
        const gw = clamp((30 - sat) / 30, 0, 1) * clamp((L - 55) / 60, 0, 1) * (1 - fw);
        mixInto(col, ar > 45 ? P.tundra : P.rock, gw * 0.75);
        // 山地：不畫山的圖示，改用「陡峭 + 高海拔 → 岩石色」讓山脈自然長在地表上
        const gxv = gradX(i, c) / m, gyv = gradY(i, r) / m;
        const sl = Math.sqrt(gxv * gxv + gyv * gyv) * ex;
        const rk = clamp((sl - 0.22) / 0.5, 0, 1) * clamp((h - 500) / 1300, 0, 1);
        rock[i] = rk;
        mixInto(col, P.rock, rk * 0.75);
        // 雪線依緯度下降：赤道約 5200 m，45° 約 3500 m，60° 約 2200 m
        const snowline = 5200 - Math.max(0, ar - 25) * 85;
        const hs = clamp((h - snowline) / 700, 0, 1) * clamp(0.35 + rk, 0, 1);
        // 影像白色、低彩度 → 雪
        const sw = Math.max(hs, clamp((L - 172) / 45, 0, 1) * clamp((48 - sat) / 30, 0, 1));
        mixInto(col, P.snow, sw);
        // 季節積雪：超過積雪線的陸地蓋上一層雪（邊緣用雜訊做出斑駁，不要一條直線）；沙漠少一點
        if (ar > snowLat - 6) {
          const nz = vnoise(x * TS + c, y * TS + r, 18, 5) - 0.5;
          const sn = clamp((ar - snowLat + nz * 8) / 5, 0, 1) * (t < 0.18 ? 0.45 : 0.78);
          if (sn > 0) mixInto(col, P.snow, sn);
        }
        bio[i] = sw > 0.5 ? 3 : fw > 0.45 ? 1 : t < 0.18 ? 2 : gw > 0.5 ? 4 : fw > 0.2 ? 5 : 0;
        grn[i] = t * 255;
      }
      R[i] = col[0]; G[i] = col[1]; B[i] = col[2];
    }
  }

  // ---- 4. 海岸：附近陸地比例（可分離的方框模糊）→ 浪花 / 沙灘 ----
  const rad = z >= 5 ? 3 : 2;
  const tmp = new Float32Array(N), lb = new Float32Array(N);
  // 超出圖磚的部分沿用邊緣像素（不能當成海，否則圖磚邊會冒出一圈沙灘）
  const E = TS - 1;
  for (let r = 0; r < TS; r++) {
    let s = 0;
    const o = r * TS;
    for (let c = -rad; c <= rad; c++) s += 1 - water[o + clamp(c, 0, E)];
    for (let c = 0; c < TS; c++) {
      tmp[o + c] = s;
      s += (1 - water[o + Math.min(E, c + rad + 1)]) - (1 - water[o + Math.max(0, c - rad)]);
    }
  }
  const win = (2 * rad + 1) * (2 * rad + 1);
  for (let c = 0; c < TS; c++) {
    let s = 0;
    for (let r = -rad; r <= rad; r++) s += tmp[clamp(r, 0, E) * TS + c];
    for (let r = 0; r < TS; r++) {
      lb[r * TS + c] = s / win;
      s += tmp[Math.min(E, r + rad + 1) * TS + c] - tmp[Math.max(0, r - rad) * TS + c];
    }
  }

  // 較大範圍的陸地比例：判斷「靠海」（椰子樹用），跟上面的浪花 / 沙灘分開算
  const lw = landFrac(water, z >= 6 ? 16 : 8);

  // ---- 5. 光影：誇張化的山體陰影，山地的稜線再加強對比 ----
  const lx = -0.62, ly = -0.62, lz = 0.48; // 西北方的光
  const flat = lz;
  const out = new ImageData(TS, TS);
  const o = out.data;
  for (let r = 0, i = 0; r < TS; r++) {
    const m = mpp[r];
    for (let c = 0; c < TS; c++, i++) {
      let cr = R[i], cg = G[i], cb = B[i];
      const nb = (Math.imul((x * TS + c) | 0, 73856093) ^ Math.imul((y * TS + r) | 0, 19349663)) >>> 0;
      const noise = ((nb >>> 7) & 7) - 3.5;
      if (water[i]) {
        const f = clamp(lb[i] * 2.4, 0, 1); // 越靠岸越白
        cr += (P.foam[0] - cr) * f * 0.85; cg += (P.foam[1] - cg) * f * 0.85; cb += (P.foam[2] - cb) * f * 0.85;
        cr += noise * 0.6; cg += noise * 0.6; cb += noise * 0.6;
      } else {
        const wb = 1 - lb[i];
        if (z >= 6 && wb > 0.25 && Hh[i] < 30 && bio[i] !== 1 && bio[i] !== 3) {
          const f = clamp((wb - 0.25) * 2.5, 0, 1) * 0.8;
          cr += (P.beach[0] - cr) * f; cg += (P.beach[1] - cg) * f; cb += (P.beach[2] - cb) * f;
        }
        const nx = (-gradX(i, c) / m) * ex, ny = (-gradY(i, r) / m) * ex;
        const len = Math.sqrt(nx * nx + ny * ny + 1);
        const sh = (nx * lx + ny * ly + lz) / len;
        let f = 0.32 + (0.68 * sh) / flat;
        f = clamp(1 + (f - 1) * (1 + rock[i] * 0.9), 0.38, 1.45);
        if (f >= 1) {
          // 受光面：偏暖的提亮
          const k = (f - 1) * 0.9;
          cr += (255 - cr) * k; cg += (248 - cg) * k; cb += (215 - cb) * k * 0.8;
        } else {
          // 背光面：偏藍紫的陰影
          cr *= f; cg *= f; cb *= f * 0.92 + 0.1;
        }
        // 手繪感的深淺色塊（大塊 + 小塊兩層）
        const gpx = x * TS + c, gpy = y * TS + r;
        const vn = vnoise(gpx, gpy, 24, 1) * 0.62 + vnoise(gpx, gpy, 7, 2) * 0.38 - 0.5;
        const k = 1 + vn * 0.16;
        cr = cr * k + noise; cg = cg * (k + vn * 0.04) + noise; cb = cb * k + noise;
      }
      o[i * 4] = cr; o[i * 4 + 1] = cg; o[i * 4 + 2] = cb; o[i * 4 + 3] = 255;
    }
  }
  const base = newCanvas(TS, TS);
  base.getContext('2d').putImageData(out, 0, 0);
  e.base = base;

  // ---- 6. 精靈擺放 ----
  const list = [];
  // 樹林。圖磚每放大一級，同一塊地的圖磚像素變 4 倍；樹的大小、間距若固定（以圖磚像素計），
  // 拉近時就變成「樹越來越小、越來越多」。所以放大時樹的大小（tk）和間距（sk）跟著變大：畫面上的樹一路變大，
  // 間距長得比樹稍慢，同一塊地上的樹每放大一級只多 2 倍多一點。最大的樹不能超過精靈圖層的留白（PAD）
  const tk = clamp(Math.pow(2, 0.42 * (z - 3)), 1, 5), sk = clamp(Math.pow(2, 0.36 * (z - 3)), 1, 6.5);
  const TC = Math.round(12 * sk), TN = Math.ceil(TS / TC);
  for (let cy = 0; cy < TN; cy++) {
    for (let cx = 0; cx < TN; cx++) {
      const gx = x * TN + cx, gy = y * TN + cy;
      const px = cx * TC + rnd(gx, gy, z + 1) * TC, py = cy * TC + rnd(gx, gy, z + 2) * TC;
      if (px >= TS || py >= TS) continue; // 超出這張圖磚的部分由隔壁圖磚自己種，不然接縫處會種兩次
      const ci = py | 0, cj = px | 0, i = ci * TS + cj;
      if (water[i]) continue;
      const al = Math.abs(lat[ci]);
      // 熱帶 / 亞熱帶（南北緯 27° 內）靠海的地方：種椰子樹（例如台灣南部、東南亞島嶼、加勒比海），可以種到離岸比較近。
      // 只看「離海多近」（lw：周圍的陸地比例），不再把北回歸線以南的低地全部算進來，內陸（例如泰國、越南中部）才不會長滿椰子樹
      const coast = al < 27 && lw[i] < 0.88 && Hh[i] < 300;
      if (lb[i] < (coast ? 0.6 : 0.9)) continue;
      const b = bio[i], p = rnd(gx, gy, z + 3), q = rnd(gx, gy, z + 4);
      if (rock[i] > 0.35) continue; // 陡峭山地不種樹
      // 樹的密度：舊版森林幾乎每格都種（92%），東南亞整片被樹蓋滿、看不到底下的土色；
      // 改成森林約 6 成、熱帶森林（多半是農田與森林混雜，例如泰國、越南）再少一點，疏林 / 黃土色的草原只零星幾棵
      const dense = b === 1 ? p < (al < 25 ? 0.5 : 0.62) : b === 5 ? p < 0.14 : b === 0 ? p < 0.02 : false;
      // 熱帶沒有凍原：灰色低彩度（b === 4）在這裡多半是城鎮 / 農田，也可以種
      const palmy = coast && b !== 3 && (b === 2 ? p < 0.06 : p < 0.3);
      if (!dense && !palmy) continue;
      const r4 = rnd(gx, gy, z + 8);
      let type;
      if (coast && (!dense || q < 0.6)) type = 'palm';
      // 莽原（亞熱帶以南、地面偏黃的乾燥疏林 / 草原，例如非洲、澳洲北部、印度中部）：傘狀的金合歡
      else if (al < 28 && b !== 1 && grn[i] < 170) type = q < 0.75 ? 'acacia' : 'treeY';
      else if (al < 20) type = q < 0.8 ? 'jungle' : 'tree';
      // 北方針葉林：雲杉、冷杉，夾雜白樺
      else if (al > 50) type = q < 0.74 ? (r4 < 0.55 ? 'pine' : 'fir') : 'birch';
      // 溫帶混合林：針葉樹、闊葉樹，偶爾幾棵白楊、白樺
      else if (q < 0.45) type = r4 < 0.6 ? 'pine' : 'fir';
      else if (b === 5) type = 'treeY';
      else type = r4 < 0.1 ? 'poplar' : al > 38 && r4 < 0.3 ? 'birch' : 'tree';
      // 季節：每棵樹的分界線各自錯開幾度，季節交界才不會是一條直線
      const conif = type === 'pine' || type === 'fir';
      let vi = (rnd(gx, gy, z + 9) * 6) | 0;
      if (conif || DECIDUOUS[type]) {
        const S = seasonAt(SQ, lat[ci]), jit = (rnd(gx, gy, z + 5) - 0.5) * 6, r2 = rnd(gx, gy, z + 6);
        if (conif) {
          // 積雪針葉樹第 3 款（vi = 2）是整棵埋雪的：越過雪線越遠（越北）越多，雪線附近只零星幾棵，北方看起來才更冷
          if (al > S.snow + jit) {
            type += 'Snow';
            const deep = 0.04 + clamp((al - S.snow - jit - 4) / 16, 0, 1) * 0.8;
            vi = rnd(gx, gy, z + 10) < deep ? 2 : vi % 2;
          }
        }
        else if (al > S.snow + jit) type = 'bareSnow';
        else if (al > S.bare + jit) type = 'bare';
        else if (al > S.leaf + jit && r2 < 0.25 + clamp((al - S.leaf - jit) / 6, 0, 1) * 0.65) {
          const r3 = rnd(gx, gy, z + 7);
          type = type === 'birch' ? 'birchY' : type === 'poplar' ? 'poplarY' : r3 < 0.4 ? 'maple' : r3 < 0.75 ? 'treeO' : 'treeG';
        } else if (type === 'tree' && Math.abs(al - S.bloom - jit) < 7 && r2 < 0.3) type = 'blossom';
      }
      const size = (TREE_W[type] || 10.5) * tk * (0.85 + q * 0.3);
      list.push([px, py, type, size, vi]);
    }
  }
  // 沙丘（跟樹一樣，拉近時變大、變疏）
  const DC = Math.round(34 * sk), DN = Math.ceil(TS / DC);
  for (let cy = 0; cy < DN; cy++) {
    for (let cx = 0; cx < DN; cx++) {
      const gx = x * DN + cx, gy = y * DN + cy;
      if (rnd(gx, gy, z + 11) > 0.5) continue;
      const px = cx * DC + rnd(gx, gy, z + 12) * DC, py = cy * DC + rnd(gx, gy, z + 13) * DC;
      if (px >= TS || py >= TS) continue;
      const i = (py | 0) * TS + (px | 0);
      if (water[i] || bio[i] !== 2 || Hh[i] > 1300) continue;
      if (rock[i] > 0.2) continue;
      list.push([px, py, 'dune', 22 * tk, 0]);
    }
  }
  list.sort((a, b) => a[1] - b[1]); // 由上往下畫，下方的精靈蓋住上方
  // 沒有精靈的圖磚（海洋、沒有沙丘的沙漠…）只給 1×1 的空圖層，省記憶體；draw 會跳過
  const sp = list.length ? newCanvas(TS + PAD * 2, TS + PAD * 2) : newCanvas(1, 1);
  const g = sp.getContext('2d');
  g.imageSmoothingQuality = 'high';
  for (const [u, v, type, size, vi] of list) {
    const [vars, anchor] = SPR[type];
    const pair = vars[vi % vars.length], img = size > pair[0].width * 0.5 ? pair[1] : pair[0];
    let w = size, h = (size * img.height) / img.width;
    // 不能超出精靈圖層的留白，否則會被切掉
    const k = Math.min(1, (PAD - 1) / (h * anchor), (PAD - 1) / (w * 0.5));
    w *= k; h *= k;
    g.drawImage(img, PAD + u - w / 2, PAD + v - h * anchor, w, h);
  }
  e.spr = sp;
}

/* ================= 對外介面 ================= */
// 繪製用的暫存畫布與精靈（主執行緒、Worker 各自準備一份）
function setupDrawing() {
  wctx = newCanvas(TS, TS).getContext('2d', { willReadFrequently: true });
  const small = (n) => {
    const g = newCanvas(n, n).getContext('2d');
    g.imageSmoothingQuality = 'high';
    return g;
  };
  sctx64 = small(64); sctx128 = small(128);
  buildSprites();
}
function init(o) {
  opt = o;
  diskOK = typeof indexedDB !== 'undefined' && typeof createImageBitmap !== 'undefined';
  if (diskOK) diskMaintain();
  pool = makePool();
  if (!pool) setupDrawing();
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) get(2, x, y, true).pin = true;
}

// 畫面 t 要用哪一層、哪些圖磚。t：d3 zoom transform；S0：k=1 時世界正方形的邊長（CSS 像素）
function tileRange(t, S0, W, H, dpr) {
  const world = S0 * t.k;
  // 依「裝置像素」挑層級，Retina / 手機螢幕也清晰
  const zf = Math.log2((world * dpr) / TS);
  const z = clamp(Math.ceil(zf - 0.2), 0, opt.maxZ);
  const n = 1 << z, ts = world / n;
  // 東西向無限循環（像 Google 地圖）：x 不設上下限，取圖磚時再對 n 取餘數
  return {
    z, n, ts,
    x0: Math.floor(-t.x / ts), x1: Math.floor((W - t.x) / ts),
    y0: Math.max(0, Math.floor(-t.y / ts)), y1: Math.min(n - 1, Math.floor((H - t.y) / ts))
  };
}

function draw(ctx, t, S0, W, H, dpr) {
  frame++;
  const cv = ctx.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = OCEAN_BG;
  ctx.fillRect(0, 0, cv.width, cv.height);

  const { z, n, ts, x0, x1, y0, y1 } = tileRange(t, S0, W, H, dpr);
  const sprites = [];
  let complete = true; // 畫面上的圖磚是不是全部都用目標層級畫好的（回傳給 app.js，決定何時拿掉上次的畫面快照）
  for (let y = y0; y <= y1; y++) {
    const Y0 = Math.round((t.y + y * ts) * dpr), Y1 = Math.round((t.y + (y + 1) * ts) * dpr);
    for (let x = x0; x <= x1; x++) {
      const X0 = Math.round((t.x + x * ts) * dpr), X1 = Math.round((t.x + (x + 1) * ts) * dpr);
      const xi = ((x % n) + n) % n; // 繞回世界範圍內的實際圖磚編號
      const e = get(z, xi, y, true);
      e.seen = frame;
      // 畫好了就用；遮罩 / 道路換了正在重畫的，先用舊的
      const im = e.ready ? e : e.prev;
      if (im) {
        ctx.drawImage(im.base, X0, Y0, X1 - X0, Y1 - Y0);
        sprites.push(im, X0, Y0, X1 - X0);
        continue;
      }
      // 還沒處理好：順便請上兩層的圖磚（一張頂 16 張，很快就能先蓋滿畫面），
      // 先用已完成、最接近的上層圖磚放大頂替
      complete = false;
      if (z >= 5) get(z - 2, xi >> 2, y >> 2, true).seen = frame;
      for (let d = 1; d <= Math.min(z, 12); d++) {
        const p = get(z - d, xi >> d, y >> d, false);
        const pi = p && (p.ready ? p : p.prev);
        if (!pi) continue;
        const s = TS / (1 << d);
        ctx.drawImage(pi.base, (xi - ((xi >> d) << d)) * s, (y - ((y >> d) << d)) * s, s, s, X0, Y0, X1 - X0, Y1 - Y0);
        break;
      }
    }
  }
  // 精靈圖層最後畫（四周有留白，可以蓋過相鄰圖磚）
  for (let i = 0; i < sprites.length; i += 4) {
    const e = sprites[i], X0 = sprites[i + 1], Y0 = sprites[i + 2], w = sprites[i + 3];
    if (e.spr.width === 1) continue;
    const s = w / TS;
    ctx.drawImage(e.spr, X0 - PAD * s, Y0 - PAD * s, (TS + PAD * 2) * s, (TS + PAD * 2) * s);
  }
  return complete;
}

// 背景預先處理這些畫面（d3 zoom transform 陣列）會用到的圖磚：畫面上的圖磚都好了才開始，
// 一次只做幾張，畫好存進磁碟快取。之後切過去就是直接讀檔。再呼叫一次會取代之前的清單
function prefetch(views, S0, W, H, dpr) {
  if (!opt) return;
  const out = [], seen = new Set();
  for (const t of views) {
    const { z, n, x0, x1, y0, y1 } = tileRange(t, S0, W, H, dpr);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const xi = ((x % n) + n) % n, k = z + '/' + xi + '/' + y;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push([z, xi, y]);
      }
    }
  }
  pfq = out;
  pfKick(1500);
}

/* ================= Worker 端 ================= */
if (IS_WORKER) {
  let ok = true;
  try { setupDrawing(); } catch (err) { ok = String(err); }
  const decode = async (b) => {
    if (!b) return { bad: true };
    try { return await createImageBitmap(b); } catch (err) { return { bad: true }; }
  };
  self.onmessage = async (ev) => {
    const d = ev.data;
    // 這個瀏覽器的 OffscreenCanvas 不能用：請主執行緒改回自己畫
    if (ok !== true) { self.postMessage({ id: d.id, unsupported: true, err: ok }); return; }
    const e = { z: d.z, x: d.x, y: d.y, sq: d.sq };
    e.dem = await decode(d.dem);
    e.img = await decode(d.img);
    try {
      render(e);
      // 兩個來源都下載成功才存磁碟（斷線時畫出來的殘缺圖磚不能留到下次）
      if (d.key && !e.dem.bad && !e.img.bad) await diskSave(d.key, e.base, e.spr);
      if (d.keep) {
        const base = e.base.transferToImageBitmap(), spr = e.spr.transferToImageBitmap();
        self.postMessage({ id: d.id, base, spr }, [base, spr]);
      } else self.postMessage({ id: d.id });
    } catch (err) {
      self.postMessage({ id: d.id, err: String(err) });
    } finally {
      for (const b of [e.dem, e.img]) if (b.close) b.close();
    }
  };
  return;
}

// GPU 行程重啟（顯示卡驅動重設、GPU 記憶體不足等）後，記憶體裡的圖磚畫布內容全部被清空，畫上去是透明的，
// 地形就整片不見（使用者看到的是白色 / 黑色底）。這時把記憶體快取整個丟掉重來：大部分圖磚會從 IndexedDB 磁碟快取讀回來
function reset() {
  if (!opt) return;
  for (const v of cache.values()) drop(v);
  cache.clear();
  pending.length = 0;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) get(2, x, y, true).pin = true;
  opt.onUpdate();
}

window.Terrain = { init, draw, prefetch, reset };
})();
