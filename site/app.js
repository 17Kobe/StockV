/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 股市村 */
(function () {
    'use strict';
    const Dbg = window.Dbg || { at() {}, ev() {} }; // 暫時的除錯紀錄（dbg.js），查完切 tab 卡住的問題就拿掉

    const $t = I18n.t; // 多語系：以繁體中文原文當 key（見 i18n.js）

    // 診斷用：?no=clouds,sea,aurora,wfx,live,biolum 可以在網址列關掉特定特效（逗號分隔），
    // 用來二分測試是哪個特效拖垮 GPU 行程。例：?no=clouds 關雲，?no=sea,clouds 兩個都關。
    // 關掉的特效在 console 會印 "[FX_OFF] 已關閉：..." 方便確認
    const FX_OFF = (() => {
        const set = new Set();
        try {
            const raw = new URLSearchParams(location.search).get('no') || '';
            for (const k of raw.split(',').map((s) => s.trim().toLowerCase())) if (k) set.add(k);
        } catch (e) {
            console.warn('[FX_OFF] 解析 ?no= 失敗', e);
        }
        if (set.size) console.log('[FX_OFF] 已關閉：', [...set].join(', '));
        return set;
    })();
    // 對應關係：關掉特效時，順便把那張全螢幕 canvas display:none 掉，
    // 讓瀏覽器 compositor 不再把它當一個獨立的合成層（省 GPU texture 槽）
    // live 不對應 canvas，是 #map 裡的 SMIL 動畫，由 stepLive 自己處理
    const FX_CANVAS = { clouds: '#clouds', sea: '#sea', aurora: '#aurora', wfx: '#wfx' };
    // DOM ready 之後把關掉的 canvas 藏起來（document.querySelector 要等解析到 <canvas> 之後；
    // 這段程式在 </body> 前的 <script> 執行時 DOM 已就緒，直接查即可）
    if (FX_OFF.size) {
        const hide = () => {
            for (const [key, sel] of Object.entries(FX_CANVAS)) {
                if (!FX_OFF.has(key)) continue;
                const el = document.querySelector(sel);
                if (el) el.style.display = 'none';
            }
            // biolum 和 aurora 共用 #aurora，關 biolum 不要藏 canvas（極光還要用）
            // 診斷 GPU 行程當掉用（2026-12-06）：imgs 藏起地圖上所有圖示，map 藏起整張 #map，terrain 藏起地形畫布
            const css = [];
            if (FX_OFF.has('imgs')) css.push('#map image,#map use{display:none!important}');
            if (FX_OFF.has('map')) css.push('#map{display:none!important}');
            if (FX_OFF.has('terrain')) css.push('#terrain,#mapSnap{display:none!important}');
            // 個股頁：logos 藏起股票 logo（含漸層 / 剪裁路徑的 SVG），charts 藏起卡片上的 KD / RSI / K 線小圖
            if (FX_OFF.has('logos')) css.push('#picks .pk-logo{display:none!important}');
            if (FX_OFF.has('charts')) css.push('#picks .pk-chart{visibility:hidden!important}');
            if (css.length) document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css.join('') }));
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hide, { once: true });
        else hide();
    }

    const TOPO_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json';
    // 行情資料由 iKDx-realtime 專案統一抓取並發佈（quotes.json 各國指數 / 商品 / 匯率 / 殖利率，tw-top.json 台股市值排行）。
    // 本機要改用別的來源時，在 index.html 先設定 window.STOCKV_DATA_BASE
    const DATA_BASE = window.STOCKV_DATA_BASE || 'https://ikdx-realtime.pages.dev/data/world/';

    // 篩選：全球 / 亞太 / 美洲 / 歐洲 / 中東非洲只顯示股票（縮放範圍由該區市場的實際位置計算，見 regionTransform）。
    // 商品 / 債券 / 利率 / 匯率 / 地緣 / 經濟數據是另一組篩選，只顯示 markets.json 的 topics（股票動物與旗幟都收起來）。
    // mlon：手機版地圖的中心經度（手機上卡片排成左右兩欄，地圖只當背景）
    const GLOBAL_LON = 196; // 手機版全球檢視（和大部分主題篩選）的中心經度：太平洋
    // 手機版冒險的視角：放大 ADV_K 倍、置中在台灣附近，一打開就看得到東亞幾國的國家卡片
    const ADV_LON = 122,
        ADV_LAT = 27,
        ADV_K = 1.8;
    const GLOBAL_LEFT_LON = -155; // 桌機版全球檢視的左邊界經度
    const TOPICS = {
        // 物件的順序就是篩選列的順序：商品、匯率、經濟數據、債券、利率、地緣
        commodity: { icon: '🛢️', label: $t('商品'), mlon: -35 }, // 大西洋：左邊看到一點美洲、右邊看到一點歐洲
        fx: { icon: '💵', label: $t('匯率'), mlon: GLOBAL_LON },
        // img：篩選按鈕改用 3D 圖片（系統 emoji 的長條圖太陽春）；icon 仍用在文字場合
        econ: { icon: '📊', img: 'assets/icons/bar_chart.png', label: $t('經濟數據'), mlon: GLOBAL_LON },
        bond: { icon: '🏦', label: $t('債券'), mlon: GLOBAL_LON },
        rate: { icon: '🏛️', label: $t('利率'), mlon: GLOBAL_LON },
        geo: { icon: '⚔️', label: $t('地緣'), mlon: 85 },
    };
    // 地緣狀態的色帶與文字顏色
    // 亮暗模式各一套：暗色底用亮一點的顏色，淺色底用深一點的顏色（切換主題時由 applyTheme 套用）
    const THEME_TEXT = {
        dark: { flat: '#a8b3c7', red: 'hsl(4,88%,64%)', green: 'hsl(140,70%,52%)', tones: { ok: '#79e3a0', warn: '#ffc66b', bad: '#ff8d85' }, plain: '#fff' },
        light: { flat: '#5b6b84', red: 'hsl(4,76%,46%)', green: 'hsl(140,70%,29%)', tones: { ok: '#15803d', warn: '#a15c00', bad: '#c0332b' }, plain: '#1f2d45' },
    };
    const TONES = { ...THEME_TEXT.dark.tones };
    const TONE_BAND = { ok: '#2b7a4d', warn: '#9a6a17', bad: '#8d2c2c' };
    // 區域檢視至少放大幾倍；塞不下的小市場會留在畫面外（拖曳即可看到）
    const REGION_MIN_K = 1.5;
    const REGION_MAX_K = 5;

    // 左側圖層列（手機版是底部導覽列）。之後要加新地圖，在這裡加一筆並把 ready 設成 true 即可
    const LAYERS = [
        // 冒險：原本「全球市場」裡的「遊戲」篩選獨立出來。只顯示地圖、動畫與骰子，沒有篩選列，概況卡改顯示玩家資金
        { k: 'adventure', icon: '🎲', label: $t('冒險'), title: $t('冒險'), desc: $t('擲骰子環遊世界'), ready: true },
        {
            k: 'stocks',
            icon: '📈',
            label: $t('全球市場'),
            title: $t('全球市場'),
            desc: $t('指數、商品、匯率、債券、利率、經濟數據、地緣'),
            ready: true,
        },
        // 個股：自選股（iKDx 移過來的），程式在 site/picks/（ES module），切換圖層時以 'stockv:layer' 事件通知
        { k: 'picks', icon: '📊', label: $t('個股'), title: $t('個股'), desc: $t('個股報價、走勢與公司資訊'), ready: true },
        { k: 'balance', icon: '⚖️', label: $t('資產負債'), title: $t('資產負債'), desc: $t('資產、負債與淨值'), ready: true },
    ];
    // 左側圖層列的簡單線條圖示（取代 emoji，風格更統一乾淨）：key 對應 LAYERS 的 k
    const RAIL_ICONS = {
        // 指南針：外圈 + 四個方位刻度，指針北半實心、南半半透明
        adventure:
            '<circle cx="12" cy="12" r="9.2"/><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2" stroke-width="1.5"/><path d="M15.6 8.4 13.1 13.1 8.4 15.6 10.9 10.9z" fill="currentColor" fill-opacity=".28"/><path d="M15.6 8.4 10.9 10.9 13.1 13.1z" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none"/>',
        // 地球儀：經線 + 兩條緯線
        stocks: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="3.8" ry="9"/><path d="M3.6 8.6h16.8M3.6 15.4h16.8"/>',
        // 三根 K 線（中間實心）
        picks: '<path d="M6 4v3M6 15v4M12 3v2.5M12 13.5v3M18 7v3M18 17v3.5"/><rect x="4" y="7" width="4" height="8" rx=".8"/><rect x="10" y="5.5" width="4" height="8" rx=".8" fill="currentColor"/><rect x="16" y="10" width="4" height="7" rx=".8"/>',
        balance:
            '<line x1="12" y1="3" x2="12" y2="21"/><line x1="5" y1="7" x2="19" y2="7"/><path d="M5 7l-3 6a3 3 0 0 0 6 0z"/><path d="M19 7l-3 6a3 3 0 0 0 6 0z"/><line x1="8" y1="21" x2="16" y2="21"/>',
        settings:
            '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 5 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 5 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 5a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09A1.65 1.65 0 0 0 15 5a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09A1.65 1.65 0 0 0 19.4 15z"/>',
    };
    function railIconSvg(key) {
        const inner = RAIL_ICONS[key];
        if (!inner) return '';
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
    }
    const desktopMQ = window.matchMedia('(min-width:900px)');
    // 手機版城市旗幟的放大倍率（數字太小看不清楚）
    const BUBBLE_SCALE_MOBILE = 1.25;
    // 電腦版股市旗幟（連字型）最多放大的倍率，實際倍率依畫面大小與擁擠程度決定（見 layoutMarkers）
    const DESK_SCALE_MAX = 1.6;
    const DESK_SCALE_ALL = 1.75; // 全球檢視儘可能放大文字；排版演算法會自動往下試，擠不下才會縮小，不會造成重疊
    const deskUCache = new Map();
    // 上帝之手（降下災難特效）先隱藏：按鈕、點擊觸發地圖都關閉；disasters.js 整套程式碼保留，未來真的要用再打開
    const ENABLE_GOD_HAND = false;
    // 單一指數旗幟的高度：色帶（含邊框）下方留 22px 放指數，數字的基線固定在 FULL_BASE，各瀏覽器位置才會一致
    const FULL_H = 44,
        FULL_BASE = 37.5;
    // 手機版區域檢視上方額外預留的高度（px），讓 pin 的國家旗幟放得下
    const PIN_EXTRA_TOP = 95;
    // 遊戲風地形的原始資料（都是 Web Mercator 圖磚，且允許跨來源讀取像素）
    // - DEM：AWS Terrain Tiles（Terrarium 編碼），提供陸地高度與海洋深度
    // - 衛星影像：只拿來「判斷地貌」（沙漠 / 草原 / 森林 / 雪地 / 湖泊），不直接顯示
    const DEM_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
    const IMG_URL = (z, x, y) =>
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    const MAX_TILE_Z = 14; // 最高圖磚層級（約 10 公尺 / 像素），再放大會直接放大這一層
    const VIEW_N = 80,
        VIEW_S = -58; // 可視緯度範圍（Mercator 投影兩極會無限拉長，所以裁掉）

    // 地圖上會動的小角色（海洋生物、船、各地的人物）。和市場動物分開，不能點
    // src：assets/ 底下的圖；face：圖裡面向哪邊（L / R / F 不翻轉）；s：相對市場動物的大小
    // mode：wander 散步 / swim 游泳 / whale 鯨魚噴水 / dolphin 跳出水面 / bob 原地浮沉 / boat 船 /
    //       surf 衝浪 / ski 滑雪 / chase 繞圈追逐（lag 是落後的角度）/ fin 只露背鰭在海面巡游 / flyfish 飛魚 / still 不動
    // sea：在海上（影子改成水波）
    const CRITTERS = [
        { src: 'critters/whale-spout.svg', alt: 'critters/whale.svg', lon: -38, lat: 38, mode: 'whale', iso: 'animal', sea: true },
        {
            src: 'critters/dolphin.svg',
            lon: 112.7,
            lat: -26.0,
            mode: 'dolphin',
            iso: 'animal',
            isoK: 0.7,
            sea: true,
            maxDeg: 1.1,
        }, // 澳洲：猴子米亞野生海豚
        { src: 'critters/shark.svg', lon: 19.42, lat: -34.75, mode: 'dolphin', iso: 'animal', isoK: 0.8, sea: true, maxDeg: 1.1 }, // 南非甘斯拜：大白鯊之都
        { src: 'critters/seal.svg', lon: -27, lat: 66, mode: 'still', iso: 'small', sea: true },
        // 南島民族（由台灣出發往太平洋、印度洋拓展）：蘭嶼達悟族拼板舟，和往太平洋、馬達加斯加遠航的拼板舟
        {
            src: 'critters/tatara-yami.svg',
            lon: 122.4,
            lat: 20.8,
            mode: 'boat',
            face: 'F',
            iso: 'vehicle',
            sea: true,
            maxDeg: 1.2,
            axisDeg: 30, // 船身素材本身就畫成斜的（不會轉向、不會翻面），只能沿著這條線前後移動，尾流方向才會跟船身一致
        },
        { src: 'critters/tatara-yami.svg', lon: -146, lat: 14, mode: 'boat', face: 'F', iso: 'vehicle', sea: true, axisDeg: 30 },
        { src: 'critters/tatara-yami.svg', lon: 163, lat: 7, mode: 'boat', face: 'F', iso: 'vehicle', sea: true, axisDeg: 30 },
        { src: 'critters/tatara-yami.svg', lon: 56, lat: -14, mode: 'boat', face: 'F', iso: 'vehicle', sea: true, axisDeg: 30 },
        // 日本黑船（1853 年培里艦隊開進浦賀、逼日本開國）
        { src: 'critters/black-ship.svg', lon: 146, lat: 30, mode: 'boat', face: 'F', iso: 'vehicle', sea: true, maxDeg: 1 }, // 原座標跟東京鐵塔、迪士尼太近（全球視角互相遮擋，一直沒顯示），拉遠到太平洋上
        // 大航海時代的船隊：馬尼拉大帆船（太平洋）、鄭和寶船（印度洋）
        { src: 'critters/galleon-manila.svg', lon: -118, lat: 14, mode: 'boat', face: 'F', iso: 'vehicle', sea: true },
        { src: 'critters/treasure-ship.svg', lon: 84, lat: 4, mode: 'boat', face: 'F', iso: 'vehicle', sea: true },
        // 地理大發現：哥倉布（1492）、達伽馬（1498）、麥哲倫（1519~1522）；阿拉伯三角帆船、Vendée Globe 環球賽艇
        { src: 'critters/fleet-columbus.svg', lon: -66, lat: 22, mode: 'boat', face: 'F', iso: 'vehicle', isoK: 2.2, sea: true }, // isoK 從 1.9 再調到 2.2 放大
        { src: 'critters/caravel-dias.svg', lon: 21, lat: -40.5, mode: 'boat', face: 'F', iso: 'vehicle', isoK: 1.3, sea: true, maxDeg: 1.5 }, // 迪亞士 1488 繞過好望角（isoK 1.3 放大）
        { src: 'critters/ship-dagama.svg', lon: 71, lat: 11, mode: 'boat', face: 'F', iso: 'vehicle', sea: true }, // 達伽馬 1498 抵達印度
        { src: 'critters/ship-victoria.svg', lon: -86, lat: -52, mode: 'boat', face: 'F', iso: 'vehicle', isoK: 1.3, sea: true }, // 麥哲倫船隊的維多利亞號環球航行（isoK 1.3 放大）
        { src: 'critters/dhow.svg', lon: 64, lat: 22, mode: 'boat', face: 'F', iso: 'vehicle', sea: true },
        { src: 'critters/yacht-vendee.svg', lon: 40, lat: -47, mode: 'race', face: 'R', iso: 'vehicle', sea: true },
        // 北大西洋：鐵達尼號沉了一半（1912 年撞冰山的海域）
        { src: 'critters/titanic.svg', lon: -49.9, lat: 41.7, mode: 'still', face: 'F', iso: 'vehicle', isoK: 1.6, sea: true, deco: true, noShadow: true }, // isoK 從 1.3 再調到 1.6 放大
        // 哥斯大黎加外海的海龜
        { src: 'critters/sea-turtle.svg', lon: -86.8, lat: 8.8, mode: 'turtle', iso: 'small', sea: true, deco: true },
        // 傳說生物：水怪週期性浮出水面（emerge）、幽靈船半透明漂移（ghost）
        {
            src: 'critters/kraken.svg',
            lon: 4,
            lat: 66,
            mode: 'emerge',
            face: 'F',
            iso: 'animal',
            isoK: 1.3,
            sea: true,
            deco: true,
            cyc: 16,
            vis: 0.5,
        }, // 挪威克拉肯
        { src: 'critters/flying-dutchman.svg', lon: 11, lat: -39, mode: 'ghost', face: 'R', iso: 'vehicle', isoK: 1.3, sea: true, maxDeg: 2 }, // 好望角飛翔的荷蘭人（isoK 1.3 放大）
        {
            src: 'critters/nessie.svg',
            lon: -4.45,
            lat: 57.3,
            mode: 'emerge',
            face: 'F',
            iso: 'animal',
            sea: true,
            deco: true,
            cyc: 11,
            vis: 0.45,
        }, // 尼斯湖水怪
        {
            src: 'critters/tianchi-monster.svg',
            lon: 128.06,
            lat: 42.0,
            mode: 'emerge',
            face: 'F',
            iso: 'small',
            sea: true,
            deco: true,
            cyc: 9,
            vis: 0.4,
        }, // 長白山天池水怪
        { src: 'critters/yeti.svg', lon: 86.5, lat: 28.2, mode: 'wander', gait: 'heavy', iso: 'person', deco: true, maxDeg: 0.8 }, // 喜馬拉雅雪人
        { src: 'critters/capybara-onsen.svg', lon: 139.4, lat: 36.6, mode: 'still', face: 'F', iso: 'small', deco: true }, // 日本水豚泡溫泉
        {
            src: 'critters/camel-caravan.svg',
            lon: 5,
            lat: 24,
            mode: 'trek',
            face: 'L',
            iso: 'vehicle',
            isoK: 1.3,
            deco: true,
            noShadow: true,
            maxDeg: 4,
        }, // 北非駝駝商隊
        // 北海小英雄：維京長船在北海巡航
        { src: 'people/viking.svg', lon: 3.5, lat: 59.5, mode: 'boat', face: 'R', iso: 'vehicle', sea: true },
        // 非洲莽原：獵人追斑馬，旁邊有長頸鹿散步
        { src: 'critters/zebra.svg', lon: 33.5, lat: -6, mode: 'chase', lag: 0, iso: 'animal', isoK: 1.3 }, // 斑馬（isoK 1.3 放大）
        { src: 'critters/hunter.svg', lon: 33.5, lat: -6, mode: 'chase', lag: 1.05, iso: 'person' },
        { src: 'critters/giraffe.svg', lon: 29, lat: -10, mode: 'wander', iso: 'animal', isoK: 1.6, maxDeg: 2 }, // 原本沒設 maxDeg，長時間開著頁面會不設限亂走（isoK 從 1.3 再調到 1.6 放大）
        { src: 'critters/lion.svg', lon: 38.5, lat: -3.5, mode: 'wander', gait: 'heavy', iso: 'animal', isoK: 1.3, deco: true, maxDeg: 2 }, // 非洲獅（isoK 1.3 放大）
        { src: 'critters/leopard.svg', lon: 26, lat: 3, mode: 'wander', iso: 'animal', isoK: 1.3, deco: true, maxDeg: 2 }, // 非洲豹（isoK 1.3 放大）
        // 北極：因紐特（愛斯基摩）人在冰屋旁走來走去
        { src: 'people/igloo.svg', lon: -74, lat: 68.5, mode: 'still', face: 'F', iso: 'building', },
        { src: 'people/eskimo.svg', lon: -69, lat: 67.6, mode: 'wander', face: 'F', gait: 'waddle', iso: 'person', isoK: 1.3, maxDeg: 2 }, // 原本沒設 maxDeg（isoK 1.3 放大）
        // 其他特別的人
        { src: 'critters/rower.svg', lon: -62, lat: -3.3, mode: 'boat', face: 'F', iso: 'vehicle', }, // 亞馬遜河划船
        { src: 'critters/surfer.svg', lon: 155.8, lat: -30, mode: 'surf', face: 'R', iso: 'person', isoK: 0.6, sea: true }, // 澳洲黃金海岸外海衝浪
        // 澳洲東南部：無尾熊抱著尤加利樹幹慢慢往上爬、停下來啃葉子，再爬下來
        { src: 'critters/eucalyptus.svg', lon: 147.5, lat: -36, mode: 'still', face: 'F', iso: 'nature', deco: true },
        {
            src: 'critters/koala.svg',
            lon: 147.5,
            lat: -36,
            mode: 'climb',
            face: 'F',
            iso: 'small',
            isoK: 0.66,
            deco: true,
            noShadow: true,
        },
        { src: 'critters/skier.svg', lon: 14, lat: 65, mode: 'ski', face: 'R', iso: 'person' }, // 挪威山上滑雪
        // 各地代表動物
        {
            src: 'critters/panda.svg',
            lon: 101.2,
            lat: 30.8,
            mode: 'wander',
            gait: 'waddle',
            iso: 'animal',
            deco: true,
            maxDeg: 2,
        }, // 四川的貓熊：原本沒設 maxDeg
        {
            src: 'critters/brown-bear.svg',
            lon: 100,
            lat: 54,
            mode: 'wander',
            gait: 'heavy',
            iso: 'animal',
            deco: true,
            maxDeg: 2,
        }, // 俄羅斯的棕熊：原本沒設 maxDeg
        // 蘭嶼外海的飛魚：幾隻輪流躍出水面、貼著海面滑翔一段再入水
        {
            src: 'critters/flying-fish.svg',
            lon: 122.1,
            lat: 22.0,
            mode: 'flyfish',
            iso: 'small',
            isoK: 0.5,
            sea: true,
            ph: 0,
            deco: true,
        },
        {
            src: 'critters/flying-fish.svg',
            lon: 122.1,
            lat: 22.0,
            mode: 'flyfish',
            iso: 'small',
            isoK: 0.45,
            sea: true,
            ph: 1.1,
            deco: true,
        },
        {
            src: 'critters/flying-fish.svg',
            lon: 122.1,
            lat: 22.0,
            mode: 'flyfish',
            iso: 'small',
            isoK: 0.5,
            sea: true,
            ph: 2.3,
            deco: true,
        },
        // 美國西海岸外海的大白鯊：只露出背鰭，拖著水痕在海面上慢慢巡游
        { src: 'critters/shark-fin.svg', lon: -127.5, lat: 36.8, mode: 'fin', iso: 'animal', isoK: 0.8, sea: true, deco: true },
        // ── 世界地標 ──────────────────────────────────────────────────
        { src: 'critters/jellyfish.svg', lon: 134.6, lat: 8.4, mode: 'still', face: 'F', iso: 'nature', sea: true, deco: true, landmark: true }, // 帛琉水母（帛琉三個景點真實位置只差 0.4 度，會被地標重疊檢查收起，往北、西、東三向拉開）
        {
            src: 'critters/great-wall.svg',
            lon: 112,
            lat: 42,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.4,
            deco: true,
            landmark: true,
        }, // 萬里長城：原座標跟紫禁城只差 1.13 度，全球視角互相遮擋導致紫禁城一直不會顯示，拉到內蒙古邊境段長城（isoK 1.4 放大）
        {
            src: 'critters/opera-house.svg',
            lon: 152.5,
            lat: -34.8,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 雪梨歌劇院
        {
            src: 'critters/statue-liberty.svg',
            lon: -73.2,
            lat: 40.8,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            isoK: 1.6,
            deco: true,
            landmark: true,
        }, // 自由女神像（isoK 從 1.3 調到 1.6 放大）
        {
            src: 'critters/christ-redeemer.svg',
            lon: -43.2,
            lat: -22.95,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            isoK: 1.6,
            deco: true,
            landmark: true,
        }, // 基督像（isoK 從 1.3 再調到 1.6 放大）
        {
            src: 'critters/machu-picchu.svg',
            lon: -72.5,
            lat: -13.2,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.3,
            deco: true,
            landmark: true,
        }, // 馬丘比丘（isoK 1.3 放大）
        { src: 'critters/eiffel-tower.svg', lon: 2.3, lat: 48.3, mode: 'still', face: 'F', iso: 'tower', deco: true, landmark: true }, // 艾菲爾鐵塔
        { src: 'critters/big-ben.svg', lon: 0.8, lat: 51.0, mode: 'still', face: 'F', iso: 'tower', deco: true, landmark: true }, // 大笨鐘
        { src: 'critters/greek-house.svg', lon: 25.4, lat: 36.4, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 希臘聖托里尼
        { src: 'critters/pyramid.svg', lon: 28.6, lat: 26.0, mode: 'still', face: 'F', iso: 'building', isoK: 1.6, deco: true, landmark: true }, // 吉薩金字塔（isoK 1.6 放大，上次 1.3 還不夠大；放大後某些縮放層級會蓋到地中海岸的海面，緯度從 29.97 往南移到 28.6，使用者再要求偏南一點，再往南西改成 lon 28.6（再偏西） / lat 26.0，最遠視角圖示底部才不會壓到地中海）
        { src: 'critters/hot-balloon.svg', lon: 36.6, lat: 38.2, mode: 'still', iso: 'nature', isoK: 1.3, deco: true, landmark: true }, // 卡帕多奇亞熱氣球（isoK 1.3 放大）
        {
            src: 'critters/kremlin-moscow.svg',
            lon: 36.4,
            lat: 56.1,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 克里姆林宮
        {
            src: 'critters/st-basil.svg',
            lon: 39.2,
            lat: 55.3,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.3,
            deco: true,
            landmark: true,
        }, // 聖瓦西里主教座堂（isoK 1.3 放大）
        { src: 'critters/moose.svg', lon: -88, lat: 51.5, mode: 'wander', gait: 'heavy', iso: 'animal', isoK: 1.3, deco: true, maxDeg: 2 }, // 加拿大駝鹿（isoK 1.3 放大）
        {
            src: 'critters/siberian-train.svg',
            lon: 90,
            lat: 57,
            mode: 'rail',
            iso: 'vehicle',
            isoK: 1.25,
            deco: true,
            noShadow: true,
            // 鐵軌是另一張固定不動的圖，墊在火車底下；vb = 鐵軌圖的 viewBox（跟火車圖同一套 80×80 座標）
            rail: { src: 'critters/siberian-rail.svg', vb: [-60, 71.01, 200, 9.55] },
            // 火車沿著鐵軌（畫面水平方向）往左單向行駛：從起點到終點的半程位移（火車圖 viewBox 單位），cyc = 一趟秒數
            run: [-50, 0],
            cyc: 13,
        }, // 西伯利亞小火車
        {
            src: 'critters/santa-sleigh.svg',
            lon: 26,
            lat: 66.8,
            mode: 'trek',
            face: 'L',
            iso: 'vehicle',
            isoK: 1.6,
            deco: true,
            noShadow: true,
            maxDeg: 3,
            amp: 2,
            rock: 3,
            bounce: 0.06,
        }, // 芬蘭聖誕老人（isoK 從 1.3 調到 1.6 放大）
        { src: 'critters/sloth.svg', lon: -70, lat: -3, mode: 'still', face: 'F', iso: 'small', deco: true, noShadow: true }, // 南美樹懶
        { src: 'critters/amazon-boat.svg', lon: -57.5, lat: -2.3, mode: 'boat', face: 'F', iso: 'vehicle', sea: true, maxDeg: 0.8 }, // 亞馬遜河探險船
        {
            src: 'critters/footballer-brazil.svg',
            lon: -48,
            lat: -15.5,
            mode: 'still',
            face: 'F',
            iso: 'person',
            deco: true,
            noShadow: true,
        }, // 巴西足球員
        { src: 'critters/cactus-mexico.svg', lon: -102, lat: 24.5, mode: 'still', face: 'F', iso: 'nature', deco: true, landmark: true }, // 墨西哥仙人掌
        { src: 'critters/baobab.svg', lon: 37.5, lat: -9.5, mode: 'still', face: 'F', iso: 'nature', isoK: 1.1, deco: true, landmark: true }, // 非洲猴麵包樹（isoK 從 0.8 調到 1.1 放大）
        { src: 'critters/uluru.svg', lon: 131, lat: -25.3, mode: 'still', face: 'F', iso: 'nature', isoK: 1.3, deco: true, landmark: true }, // 烏魯魯巨岩（isoK 1.3 放大）
        { src: 'critters/danxia.svg', lon: 100, lat: 38.9, mode: 'still', face: 'F', iso: 'nature', deco: true, landmark: true }, // 七彩丹霞
        { src: 'critters/iceland-volcano.svg', lon: -19, lat: 64.8, mode: 'still', face: 'F', iso: 'nature', isoK: 1.3, deco: true, landmark: true }, // 冰島戴雪帽的小火山（isoK 1.3 放大；已加進 LOD_FORCE，一般縮小視角也強制顯示）
        { src: 'critters/ring-tailed-lemur.svg', lon: 46.5, lat: -19.5, mode: 'wander', iso: 'animal', deco: true, maxDeg: 1.5 }, // 馬達加斯加環尾狐猴
        {
            src: 'critters/bermuda.svg',
            lon: -70,
            lat: 26,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            noShadow: true,
        }, // 百慕達三角
        {
            src: 'critters/mariana-sub.svg',
            lon: 142.2,
            lat: 11.4,
            mode: 'bob',
            face: 'F',
            iso: 'vehicle',
            isoK: 0.8,
            sea: true,
            deco: true,
            noShadow: true,
        }, // 馬里亞納海溝潛水器
        {
            src: 'critters/anglerfish.svg',
            lon: 140.6,
            lat: 9.6,
            mode: 'ghost',
            face: 'L',
            iso: 'animal',
            isoK: 0.8,
            sea: true,
            noShadow: true,
            maxDeg: 1.5,
        }, // 深海鮟鱇魚
        { src: 'critters/arctic-fox.svg', lon: 88, lat: 72.5, mode: 'wander', iso: 'animal', deco: true, maxDeg: 2 }, // 俄國北極狐
        { src: 'critters/mammoth.svg', lon: 120, lat: 66.5, mode: 'wander', gait: 'heavy', iso: 'animal', deco: true, maxDeg: 2 }, // 西伯利亞長毛象
        { src: 'critters/golden-gate.svg', lon: -122.5, lat: 37.8, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 金門大橋
        {
            src: 'critters/grand-canyon.svg',
            lon: -112.1,
            lat: 36.2,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 大峽谷
        { src: 'critters/yellowstone.svg', lon: -110.6, lat: 44.5, mode: 'still', face: 'F', iso: 'nature', deco: true, landmark: true }, // 黃石公園
        {
            src: 'critters/milan-cathedral.svg',
            lon: 9.19,
            lat: 45.46,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 米蘭大教堂
        { src: 'critters/yosemite.svg', lon: -119.55, lat: 37.75, mode: 'still', face: 'F', iso: 'nature', deco: true, landmark: true }, // 優勝美地
        { src: 'critters/banff.svg', lon: -115.57, lat: 51.18, mode: 'still', face: 'F', iso: 'nature', isoK: 1.3, deco: true, landmark: true }, // 班夫（isoK 1.3 放大）
        {
            src: 'critters/serengeti.svg',
            lon: 34.85,
            lat: -3.6,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
            noShadow: true,
        }, // 塞倫蓋提（使用者要求偏南，避免與吉力馬札羅山 37.36,-3.07 重疊）
        {
            src: 'critters/torres-del-paine.svg',
            lon: -72.95,
            lat: -50.95,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 百內
        { src: 'critters/iguazu.svg', lon: -54.44, lat: -25.69, mode: 'still', face: 'F', iso: 'nature', deco: true, landmark: true }, // 伊瓜蘇
        {
            src: 'critters/fiordland.svg',
            lon: 167.9,
            lat: -44.8,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 峡灣
        {
            src: 'critters/kruger.svg',
            lon: 31.5,
            lat: -23.9,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.9,
            deco: true,
            landmark: true,
            noShadow: true,
        }, // 克留格爾（isoK 1.3 放大）
        { src: 'critters/galapagos.svg', lon: -90.5, lat: -0.6, mode: 'still', face: 'F', iso: 'nature', deco: true, landmark: true }, // 加拉巴哥
        { src: 'critters/noah-ark.svg', lon: 44.3, lat: 39.7, mode: 'still', face: 'F', iso: 'building', isoK: 1.3, deco: true, landmark: true }, // 諾亞方舟（亞拉臘山）（isoK 1.3 放大）
        { src: 'critters/louvre.svg', lon: 4.6, lat: 48.7, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 羅浮宮
        { src: 'critters/stonehenge.svg', lon: -3.0, lat: 51.3, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 巨石陣
        { src: 'critters/minoan-bull.svg', lon: 25.2, lat: 34.7, mode: 'still', face: 'F', iso: 'animal', deco: true, landmark: true }, // 米諾斯躍牛壁畫
        {
            src: 'critters/shanghai.svg',
            lon: 121.6,
            lat: 31.2,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 上海外灘、陸家嘴
        { src: 'critters/burj-khalifa.svg', lon: 55.27, lat: 25.2, mode: 'still', face: 'F', iso: 'tower', deco: true, landmark: true }, // 杜拜哈里發塔
        {
            src: 'critters/tokyo-tower.svg',
            lon: 139.9,
            lat: 35.5,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 東京鐵塔
        { src: 'critters/fuji.svg', lon: 138.3, lat: 34.4, mode: 'still', face: 'F', iso: 'nature', deco: true, landmark: true }, // 富士山（緯度比東京鐵塔更南，移到這裡排在它後面，陣列順序後面＝畫在上層，富士山才會蓋在東京鐵塔上面）
        {
            src: 'critters/houston-space.svg',
            lon: -95.1,
            lat: 29.5,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.3,
            deco: true,
            landmark: true,
        }, // 休士頓太空中心（isoK 1.3 放大）
        {
            src: 'critters/rocket-pad.svg',
            alt: 'critters/rocket-launch.svg',
            lon: -94.2,
            lat: 30.3,
            mode: 'launch',
            face: 'F',
            iso: 'tower',
            isoK: 1.3,
            deco: true,
            noShadow: true,
        }, // 火箭發射（isoK 1.3 放大）
        { src: 'critters/troy-horse.svg', lon: 26.24, lat: 39.96, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 特洛伊木馬
        { src: 'critters/pompeii.svg', lon: 15.6, lat: 40.4, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 龐貝古城
        {
            src: 'critters/western-wall.svg',
            lon: 35.23,
            lat: 31.78,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 以色列西牆
        {
            src: 'critters/chichen-itza.svg',
            lon: -88.57,
            lat: 20.68,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 奇琴伊茲
        { src: 'critters/cn-tower.svg', lon: -79.39, lat: 43.64, mode: 'still', face: 'F', iso: 'tower', isoK: 1.3, deco: true, landmark: true }, // 多倫多西恩塔（isoK 1.3 放大）
        {
            src: 'critters/hanging-gardens.svg',
            lon: 44.42,
            lat: 32.54,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 巴比倫空中花園
        { src: 'critters/petra.svg', lon: 35.44, lat: 30.33, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 佩特拉古城
        {
            src: 'critters/polar-bear-l.svg',
            lon: -40.0,
            lat: 72.0,
            mode: 'wander',
            gait: 'heavy',
            maxDeg: 3,
            iso: 'animal',
            deco: true,
            landmark: true,
        }, // 格陵蘭北極熊
        { src: 'critters/moai.svg', lon: -109.4, lat: -27.1, mode: 'still', face: 'F', iso: 'building', isoK: 1.3, deco: true, landmark: true }, // 復活島摩艾（isoK 1.3 放大）
        // ── 第二批地標 ────────────────────────────────────────────────
        {
            src: 'critters/mongolian-ger.svg',
            lon: 106.9,
            lat: 47.9,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 蒙古包
        { src: 'critters/tipi.svg', lon: -105.0, lat: 45.0, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 北美 Tipi
        { src: 'critters/rushmore.svg', lon: -103.5, lat: 43.85, mode: 'still', face: 'F', iso: 'nature', deco: true, landmark: true }, // 拉什莫爾山（緯度比北美原住民帳篷更南，搬到這裡排在後面才會蓋在帳篷上面）
        {
            src: 'critters/gassho-house.svg',
            lon: 136.9,
            lat: 35.7,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 白川鄉合掌村
        {
            src: 'critters/tulou.svg',
            lon: 117.1,
            lat: 24.7,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 0.9,
            deco: true,
            landmark: true,
        }, // 福建土樓（1.3 太大，調到 0.9）
        {
            src: 'critters/overwater-bungalow.svg',
            lon: 73.5,
            lat: 4.2,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 馬爾地夫水上屋
        {
            src: 'critters/sigiriya.svg',
            lon: 80.26,
            lat: 7.96,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 斯里蘭卡：獅子岩
        { src: 'critters/windmill.svg', lon: 4.9, lat: 52.3, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 荷蘭風車
        {
            src: 'critters/great-blue-hole.svg',
            lon: -87,
            lat: 17.3,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 大藍洞
        { src: 'critters/chernobyl.svg', lon: 30.1, lat: 51.4, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 車諾比
        {
            src: 'critters/kiyomizudera.svg',
            lon: 135.8,
            lat: 34.99,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 清水寺
        {
            src: 'critters/terracotta-army.svg',
            lon: 109.3,
            lat: 34.4,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 兵馬俑
        {
            src: 'critters/n-seoul-tower.svg',
            lon: 127.542,
            lat: 36.51,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 首爾塔（南山）：原座標和景福宮幾乎重疊（僅差 0.03 度），地標碰撞收起邏輯會讓它幾乎永遠被景福宮蓋住而不顯示，拉開距離修正
        {
            src: 'critters/red-fort.svg',
            lon: 77.24,
            lat: 28.66,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 紅堡
        {
            src: 'critters/taj-mahal.svg',
            lon: 78.04,
            lat: 27.17,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 泰姬瑪哈陵
        // ── 第三批地標 ────────────────────────────────────────────────
        {
            src: 'critters/angkor-wat.svg',
            lon: 103.87,
            lat: 13.41,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 吳哥窟
        {
            src: 'critters/victoria-falls.svg',
            lon: 25.86,
            lat: -17.92,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 維多利亞瀑布
        {
            src: 'critters/salar-de-uyuni.svg',
            lon: -67.5,
            lat: -20.1,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 天空之鏡
        {
            src: 'critters/great-barrier-reef.svg',
            lon: 147.7,
            lat: -18.3,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1.4,
            sea: true,
            deco: true,
            landmark: true,
        }, // 大堡礁（isoK 1.4 放大）
        {
            src: 'critters/everest.svg',
            lon: 86.93,
            lat: 27.99,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1.8,
            deco: true,
            landmark: true,
        }, // 聖母峰（isoK 從 1.3 再調到 1.8 放大）
        {
            src: 'critters/bagan.svg',
            lon: 94.86,
            lat: 21.17,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.3,
            deco: true,
            landmark: true,
        }, // 蒲甘（isoK 1.3 放大）
        { src: 'critters/abu-simbel.svg', lon: 31.63, lat: 22.34, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 阿布辛貝
        { src: 'critters/samarkand.svg', lon: 66.97, lat: 39.65, mode: 'still', face: 'F', iso: 'building', isoK: 1.3, deco: true, landmark: true }, // 撒馬爾罕（isoK 1.3 放大）
        {
            src: 'critters/komodo-dragon.svg',
            lon: 119.49,
            lat: -8.55,
            mode: 'wander',
            gait: 'heavy',
            iso: 'animal',
            isoK: 1.3,
            deco: true,
            landmark: true,
            maxDeg: 2,
        }, // 科莫多巨蜥（素材朝右畫）：原本漏了 maxDeg，長時間開著頁面會不設限亂走，難怪跑到墨西哥那邊去（isoK 1.3 放大）
        { src: 'critters/socotra.svg', lon: 53.87, lat: 12.47, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, deco: true, landmark: true }, // 索科特拉島（isoK 0.7 縮小）
        { src: 'critters/maasai.svg', lon: 36.8, lat: -2.5, mode: 'still', face: 'F', iso: 'person', deco: true, landmark: true }, // 馬賽族
        { src: 'critters/angel-falls.svg', lon: -62.54, lat: 5.97, mode: 'still', face: 'F', iso: 'nature', isoK: 1.3, deco: true, landmark: true }, // 安赫爾瀑布（isoK 1.3 放大）
        {
            src: 'critters/halong-bay.svg',
            lon: 107.08,
            lat: 20.91,
            mode: 'still',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 下龍灣
        { src: 'critters/miharu-takizakura.svg', lon: 140.48, lat: 37.43, mode: 'still', face: 'F', iso: 'nature', isoK: 0.55, deco: true, landmark: true }, // 日本：福島三春瀧櫻（花冠是密實的圓形色塊，跟其他 nature 類比視覺上大很多，isoK 縮小）
        { src: 'critters/mekong-floating-market.svg', lon: 105.75, lat: 10.03, mode: 'still', face: 'F', iso: 'nature', sea: true, deco: true, landmark: true }, // 越南：湄公河水上浮市
        { src: 'critters/bromo-volcano.svg', lon: 112.95, lat: -7.94, mode: 'still', face: 'F', iso: 'nature', deco: true, landmark: true }, // 印尼：東爪哇布羅莫火山
        { src: 'critters/golden-bridge-danang.svg', lon: 107.49, lat: 16, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 越南：峴港巴拿山黃金橋
        { src: 'critters/phuket-longtail.svg', lon: 98.3, lat: 7.9, mode: 'still', face: 'F', iso: 'nature', sea: true, deco: true, landmark: true }, // 泰國：普吉島
        { src: 'critters/pamukkale.svg', lon: 29.12, lat: 37.92, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, deco: true, landmark: true }, // 棉堡（isoK 0.7 縮小）
        {
            src: 'critters/giants-causeway.svg',
            lon: -6.51,
            lat: 55.24,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 巨人堤道
        {
            src: 'critters/pearl-harbor.svg',
            lon: -157.95,
            lat: 21.37,
            mode: 'still',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 珍珠港
        {
            src: 'critters/normandy.svg',
            lon: -0.37,
            lat: 48.84,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 諾曼第登陸
        { src: 'critters/berlin-wall.svg', lon: 13.39, lat: 52.52, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 柏林圍牆
        { src: 'critters/okavango.svg', lon: 22.9, lat: -19.3, mode: 'still', face: 'F', iso: 'nature', isoK: 0.9, deco: true, landmark: true }, // 奧卡萬戈三角洲（1.3 太大，調到 0.9）
        { src: 'critters/rhinoceros.svg', lon: 22, lat: -19, mode: 'wander', gait: 'heavy', iso: 'animal', isoK: 1.8, deco: true, maxDeg: 2 }, // 犀牛（搬到奧卡萬戈三角洲後面，陣列順序後面＝畫在上層，犀牛才會站在三角洲上面而不是被蓋住；isoK 從 1.3 再調到 1.8）
        {
            src: 'critters/waitomo-caves.svg',
            lon: 175.1,
            lat: -38.26,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 螢火蟲洞
        // ── 古代七大奇蹟補充 ──────────────────────────────────────────
        {
            src: 'critters/lighthouse-alexandria.svg',
            lon: 29.885,
            lat: 31.214,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            sea: true,
            deco: true,
            landmark: true,
        }, // 亞歷山大燈塔
        {
            src: 'critters/colossus-rhodes.svg',
            lon: 28.227,
            lat: 36.451,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            sea: true,
            deco: true,
            landmark: true,
        }, // 羅德島巨像
        // ── 第四批地標（用戶補充清單） ────────────────────────────────
        {
            src: 'critters/borobudur.svg',
            lon: 110.2,
            lat: -7.61,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 婆羅浮屠
        {
            src: 'critters/bali.svg',
            lon: 115.19,
            lat: -8.91,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 印尼：峇里島
        {
            src: 'critters/potala-palace.svg',
            lon: 91.12,
            lat: 29.66,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 布達拉宮
        {
            src: 'critters/sagrada-familia.svg',
            lon: 2.17,
            lat: 41.4,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 聖家堂
        {
            src: 'critters/mont-saint-michel.svg',
            lon: -1.51,
            lat: 48.64,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 聖米歇爾山
        { src: 'critters/alhambra.svg', lon: -3.59, lat: 37.18, mode: 'still', face: 'F', iso: 'building', isoK: 1.3, deco: true, landmark: true }, // 阿爾罕布拉宮（isoK 1.3 放大）
        { src: 'critters/lalibela.svg', lon: 39.04, lat: 12.03, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 拉利貝拉岩石教堂
        {
            src: 'critters/teotihuacan.svg',
            lon: -98.84,
            lat: 19.69,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 特奧蒂瓦坎太陽金字塔
        {
            src: 'critters/nazca-lines.svg',
            lon: -75.13,
            lat: -14.74,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 納斯卡線
        {
            src: 'critters/niagara-falls.svg',
            lon: -79.07,
            lat: 43.08,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 尼加拉瀑布
        // ── 新增動物（世界各地代表物種） ──────────────────────────────
        { src: 'critters/bengal-tiger.svg', lon: 79.0, lat: 21.0, mode: 'wander', iso: 'animal', deco: true, maxDeg: 2 }, // 印度：老虎在森林漫步
        { src: 'critters/wombat.svg', lon: 146.0, lat: -42.0, mode: 'still', face: 'F', iso: 'animal', deco: true }, // 澳洲：袋熊鑽洞
        { src: 'critters/jaguar.svg', lon: -65.0, lat: -6.0, mode: 'wander', iso: 'animal', isoK: 1.3, deco: true, maxDeg: 2 }, // 南美：美洲豹穿越雨林（素材已重畫為朝左；isoK 1.3 放大）
        { src: 'critters/hippo.svg', lon: 31.0, lat: 1.0, mode: 'still', iso: 'animal', isoK: 1.3, sea: true, deco: true }, // 非洲：河馬探頭（isoK 1.3 放大）
        { src: 'critters/african-elephant.svg', lon: 37.5, lat: -3.0, mode: 'wander', gait: 'heavy', iso: 'animal', isoK: 1.6, deco: true, maxDeg: 2 }, // 非洲：象群遷徙（isoK 從 1.3 再調到 1.6 放大）
        { src: 'critters/penguin.svg', lon: -60.0, lat: -62.0, mode: 'wander', gait: 'waddle', iso: 'small', isoK: 1.3, deco: true, maxDeg: 2 }, // 南極：企鵝冰上搖擺（isoK 1.3 放大）
        { src: 'critters/japanese-macaque-onsen.svg', lon: 138.5, lat: 36.7, mode: 'still', face: 'F', iso: 'small', deco: true }, // 日本：獼猴泡溫泉
        { src: 'critters/golden-monkey.svg', lon: 103.0, lat: 31.0, mode: 'wander', iso: 'small', isoK: 1.3, deco: true, maxDeg: 2 }, // 中國：金絲猴森林跳躍（素材朝右畫；isoK 1.3 放大）
        { src: 'critters/chameleon.svg', lon: 49.0, lat: -17.0, mode: 'still', face: 'F', iso: 'animal', isoK: 1.8, deco: true }, // 馬達加斯加：變色龍伸舌頭（原本 0.8 太小，跟耳廓狐一樣調到 1.8）
        { src: 'critters/piranha.svg', lon: -60.0, lat: -2.0, mode: 'swim', face: 'R', iso: 'small', sea: true, deco: true }, // 南美：食人魚群游（素材朝右畫）
        // ── 國家代表動物改成獨立裝飾項目（原本掛在旗幟卡片上，跟旗幟卡片脫勾）：跟其它裝飾動物
        // 一樣受全球視角名額限制（見 LOD_DEMOTE），markets.json 對應的 "a" 欄位已拿掉 ──────────
        { src: 'critters/deer.svg', lon: 16.5, lat: 60.5, mode: 'wander', iso: 'animal', isoK: 1.3, deco: true, maxDeg: 2 }, // 瑞典：鹿（isoK 1.3 放大）
        { src: 'critters/shiba-inu.svg', lon: 139.5, lat: 35.8, mode: 'wander', iso: 'small', deco: true, maxDeg: 2 }, // 日本：柴犬
        {
            src: 'critters/chinese-dragon.svg',
            lon: 110.0,
            lat: 32.0,
            mode: 'wander',
            face: 'L',
            iso: 'animal',
            deco: true,
            maxDeg: 2,
        }, // 中國：中國龍
        { src: 'critters/merino-sheep.svg', lon: 173.5, lat: -41.5, mode: 'wander', iso: 'animal', deco: true, maxDeg: 2 }, // 紐西蘭：美麗諾羊
        { src: 'critters/hedgehog.svg', lon: -1.5, lat: 52.0, mode: 'wander', iso: 'small', isoK: 1.3, deco: true, maxDeg: 2 }, // 英國：歐洲刺蝟（isoK 1.3 放大）
        { src: 'critters/badger.svg', lon: 11.5, lat: 50.5, mode: 'wander', iso: 'small', isoK: 1.3, deco: true, maxDeg: 2 }, // 德國：歐洲獾（isoK 1.3 放大）
        { src: 'critters/rooster.svg', lon: 3.5, lat: 47.2, mode: 'wander', iso: 'small', isoK: 1.3, deco: true, maxDeg: 2 }, // 法國：高盧雄雞（isoK 1.3 放大）
        { src: 'critters/goat.svg', lon: 13.2, lat: 43.0, mode: 'wander', iso: 'animal', deco: true, maxDeg: 2 }, // 義大利：阿爾卑斯山羊
        { src: 'critters/cow.svg', lon: 8.6, lat: 46.9, mode: 'wander', gait: 'heavy', iso: 'animal', deco: true, maxDeg: 2 }, // 瑞士：瑞士乳牛
        { src: 'critters/rabbit.svg', lon: 5.3, lat: 52.1, mode: 'wander', iso: 'small', isoK: 1.3, deco: true, maxDeg: 2 }, // 荷蘭：歐洲穴兔（isoK 1.3 放大）
        { src: 'critters/turkey.svg', lon: 34.0, lat: 39.0, mode: 'wander', iso: 'small', isoK: 1.3, deco: true, maxDeg: 2 }, // 土耳其：火雞（isoK 1.3 放大）
        { src: 'critters/eagle.svg', lon: -100.0, lat: 40.0, mode: 'wander', iso: 'small', isoK: 1.6, deco: true, maxDeg: 2 }, // 美國：白頭鷹（isoK 從 1.3 再調到 1.6 放大）
        { src: 'animals/toucan.svg', lon: -58.0, lat: -8.0, mode: 'still', face: 'F', iso: 'small', isoK: 1.3, deco: true }, // 巴西：巨嘴鳥（isoK 1.3 放大）
        { src: 'animals/axolotl.svg', lon: -99.5, lat: 19.3, mode: 'wander', iso: 'small', isoK: 1.3, deco: true, maxDeg: 1.5 }, // 墨西哥：六角恐龍（墨西哥市近郊湖泊；isoK 1.3 放大）
        { src: 'critters/penguin.svg', lon: -68.0, lat: -45.0, mode: 'wander', gait: 'waddle', iso: 'small', deco: true, maxDeg: 2 }, // 阿根廷：企鵝（巴塔哥尼亞海岸）
        { src: 'animals/alpaca.svg', lon: -69.5, lat: -27.0, mode: 'wander', iso: 'animal', isoK: 1.3, deco: true, maxDeg: 1.5 }, // 智利：草泥馬（安地斯山區；isoK 1.3 放大）
        { src: 'critters/racehorse.svg', lon: 114.15, lat: 22.25, mode: 'wander', iso: 'animal', deco: true, maxDeg: 1 }, // 香港：賽馬（原本掛在卡片上，脫鉤成獨立裝飾項目）
        { src: 'critters/long-tailed-macaque.svg', lon: 101.5, lat: 4.5, mode: 'wander', iso: 'small', isoK: 1.3, deco: true, maxDeg: 2 }, // 馬來西亞：猴子（原本掛在卡片上，脫鉤成獨立裝飾項目，跟雙峰塔、婆羅洲長鼻猴拉開距離；isoK 1.3 放大）
        // 以下原本是國家指數卡片的代表動物（markets.json 的 "a"），現在脫鉤成跟其他動物一樣的獨立裝飾項目，不再跟著卡片走；直接沿用原本的 Fluent Emoji PNG 素材，沒有重畫
        { src: 'critters/peacock.svg', lon: 78.5, lat: 22.5, mode: 'wander', face: 'F', gait: 'bird', iso: 'animal', deco: true, maxDeg: 2 }, // 印度：孔雀
        { src: 'critters/kangaroo.svg', lon: 134, lat: -25.5, mode: 'wander', face: 'L', gait: 'hop', iso: 'animal', deco: true, maxDeg: 2 }, // 澳洲：袋鼠
        { src: 'critters/orangutan.svg', lon: 110, lat: -7, mode: 'wander', face: 'F', iso: 'animal', deco: true, maxDeg: 2 }, // 印尼：紅毛猩猩
        { src: 'critters/asian-elephant.svg', lon: 101, lat: 15.5, mode: 'wander', face: 'L', gait: 'heavy', iso: 'animal', deco: true, maxDeg: 2 }, // 泰國：象（1.1 再小一點，調到 0.9）
        { src: 'critters/spanish-bull.svg', lon: -3.7, lat: 40, mode: 'wander', face: 'L', gait: 'heavy', iso: 'animal', deco: true, maxDeg: 2 }, // 西班牙：鬥牛（0.95 再加大一點，調到 1.1）
        { src: 'critters/camel.svg', lon: 45, lat: 24, mode: 'wander', face: 'L', gait: 'heavy', iso: 'animal', deco: true, maxDeg: 2 }, // 沙烏地：阿拉伯單峰駱駝（0.8 再加大一點點）
        // ── 第五批補充（地標 + 動物） ──────────────────────────────────
        {
            src: 'critters/atlantis.svg',
            lon: -24.0,
            lat: 36.0,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
            noShadow: true,
        }, // 亞特蘭提斯
        {
            src: 'critters/chocolate-hills.svg',
            lon: 124.14,
            lat: 9.83,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 菲律賓：巧克力山
        {
            src: 'critters/panama-canal.svg',
            lon: -79.52,
            lat: 8.58,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 巴拿馬運河
        { src: 'critters/proboscis-monkey.svg', lon: 114.0, lat: 0.5, mode: 'wander', iso: 'small', isoK: 1.3, deco: true, maxDeg: 2 }, // 婆羅洲：長鼻猴（isoK 1.3 放大）
        {
            src: 'critters/barcelos-rooster.svg',
            lon: -8.62,
            lat: 41.53,
            mode: 'still',
            face: 'F',
            iso: 'animal',
            deco: true,
            landmark: true,
        }, // 葡萄牙：巴塞盧什公雞
        {
            src: 'critters/eye-of-sahara.svg',
            lon: -11.4,
            lat: 21.12,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 撒哈拉之眼
        { src: 'critters/fennec-fox.svg', lon: 20.0, lat: 18.0, mode: 'wander', iso: 'small', isoK: 1.8, deco: true, maxDeg: 2 }, // 撒哈拉：耳廓狐（原本 small 類基礎倍率就最小，使用者反饋現況很小，isoK 直接給 1.8）
        {
            src: 'critters/grizzly-salmon.svg',
            lon: -155.8,
            lat: 58.6,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 阿拉斯加：灰熊抓鮭魚
        {
            src: 'critters/amazon-rainforest.svg',
            lon: -71.0,
            lat: -8.0,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 亞馬遜雨林
        // ── 第六批補充（股市重鎮地標 + 傳說生物 + 動物） ──────────────────
        {
            src: 'critters/marina-bay-sands.svg',
            lon: 103.86,
            lat: 1.15,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            sea: true,
            deco: true,
            landmark: true,
        }, // 新加坡：濱海灣金沙酒店：改回新加坡附近海灣（原本拉到南海太遠、不像在新加坡），排在魚尾獅前面，兩個距離夠近時優先顯示金沙
        {
            src: 'critters/merlion.svg',
            lon: 103.854,
            lat: 1.287,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 新加坡：魚尾獅
        {
            src: 'critters/petronas-towers.svg',
            lon: 101.712,
            lat: 3.158,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 馬來西亞：雙峰塔
        {
            src: 'critters/boracay.svg',
            lon: 121.93,
            lat: 11.97,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 菲律賓：長灘島
        {
            src: 'critters/bran-castle.svg',
            lon: 25.367,
            lat: 45.514,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.3,
            deco: true,
            landmark: true,
        }, // 羅馬尼亞：布蘭城堡（isoK 1.3 放大）
        {
            src: 'critters/djenne-mosque.svg',
            lon: -4.555,
            lat: 13.906,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.3,
            deco: true,
            landmark: true,
        }, // 馬利：傑內大清真寺（isoK 1.3 放大）
        {
            src: 'critters/persepolis.svg',
            lon: 52.891,
            lat: 29.935,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 伊朗：波斯波利斯
        { src: 'critters/bigfoot.svg', lon: -122.5, lat: 48.0, mode: 'wander', iso: 'animal', deco: true, maxDeg: 2 }, // 北美森林：大腳怪
        { src: 'critters/mermaid.svg', lon: 5.0, lat: 61.0, mode: 'still', face: 'F', iso: 'person', sea: true, deco: true }, // 北歐海域：美人魚
        { src: 'critters/chupacabra.svg', lon: -66.5, lat: 18.2, mode: 'wander', iso: 'animal', deco: true, maxDeg: 2 }, // 波多黎各：卓柏卡布拉
        {
            src: 'critters/kiwi-bird.svg',
            lon: 173.5,
            lat: -41.2,
            mode: 'wander',
            gait: 'waddle',
            iso: 'animal',
            deco: true,
            maxDeg: 2,
        }, // 紐西蘭：奇異鳥
        { src: 'critters/platypus.svg', lon: 150.2, lat: -31.8, mode: 'still', face: 'F', iso: 'animal', sea: true, deco: true }, // 澳洲：鴨嘴獸（不畫河，放大一點；往內陸西北挪，讓出雪梨港灣大橋的位置）
        { src: 'critters/snow-leopard.svg', lon: 78.0, lat: 39.0, mode: 'wander', iso: 'animal', deco: true, maxDeg: 2 }, // 中亞帕米爾高原：雪豹
        { src: 'critters/puffin.svg', lon: -14.0, lat: 65.5, mode: 'still', face: 'F', iso: 'small', isoK: 1.3, sea: true, deco: true }, // 冰島：海鸚（isoK 1.3 放大）
        // ── 第七批補充（用戶列的 12 個世界地標） ──────────────────────
        {
            src: 'critters/grand-palace.svg',
            lon: 100.49,
            lat: 13.75,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 泰國：大皇宮與玉佛寺
        {
            src: 'critters/wat-arun.svg',
            lon: 101.586,
            lat: 14.593,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 泰國：鄭王廟（黎明寺）
        {
            src: 'critters/brandenburg-gate.svg',
            lon: 14.1,
            lat: 53.256,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 德國：布蘭登堡門
        {
            src: 'critters/tower-bridge.svg',
            lon: -0.0754,
            lat: 51.5055,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 英國：倫敦塔橋
        {
            src: 'critters/venice-canal.svg',
            lon: 12.3155,
            lat: 45.4408,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 義大利：威尼斯水都
        {
            src: 'critters/empire-state.svg',
            lon: -73.9857,
            lat: 40.7484,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 美國：帝國大廈
        {
            src: 'critters/washington-monument.svg',
            lon: -77.0365,
            lat: 38.8895,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 美國：華盛頓紀念碑（素材本來就有畫，之前漏了放進地圖清單，一直沒有顯示）
        {
            src: 'critters/hollywood-sign.svg',
            lon: -118.3215,
            lat: 34.1341,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 美國：好萊塢標誌
        {
            src: 'critters/itsukushima-torii.svg',
            lon: 132.32,
            lat: 34.296,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 日本：嚴島神社大鳥居
        {
            src: 'critters/burj-al-arab.svg',
            lon: 52.5,
            lat: 24.2,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            sea: true,
            deco: true,
            landmark: true,
        }, // 阿聯：帆船飯店：原座標跟哈里發塔只差 1.63 度，全球視角互相遮擋導致帆船飯店一直不會顯示，沿海岸拉遠一點
        {
            src: 'critters/hobbiton.svg',
            lon: 175.6818,
            lat: -37.8722,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 紐西蘭：哈比村
        {
            src: 'critters/dead-sea.svg',
            lon: 36.366,
            lat: 32,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 死海
        // ── 第八批補充（用戶列的世界地標） ──────────────────────────
        {
            src: 'critters/matterhorn.svg',
            lon: 7.6586,
            lat: 45.9763,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1.2,
            deco: true,
            landmark: true,
        }, // 瑞士/義大利：馬特洪峰（isoK 從 1.4 調到 1.2 縮小；緯度比白朗峰更北，陣列順序排在白朗峰前面，畫在下層，南邊的白朗峰才會蓋在它上面，跟其他地標的「緯度南排後面＝畫在上層」規則一致）
        {
            src: 'critters/mont-blanc.svg',
            lon: 4.8,
            lat: 45.2,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1.2,
            deco: true,
            landmark: true,
        }, // 法國／義大利：白朗峰（阿爾卑斯最高峰；isoK 從 1.4 調到 1.2 縮小；跟馬特洪峰重疊到視覺出問題，再往西南拉開到離馬特洪峰約 3.6 度；緯度比馬特洪峰更南，陣列順序排在馬特洪峰後面，才會畫在上層蓋住馬特洪峰，不會互相穿插；兩者都在 LOD_FORCE 保證同時顯示，使用者若之後發現仍會被重疊判定擠掉一個，要再優先保留白朗峰的話要另外調整）
        {
            src: 'critters/tateyama-snow-wall.svg',
            lon: 137.596,
            lat: 36.58,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.64,
            deco: true,
            landmark: true,
        }, // 日本：立山黑部・雪之大谷
        {
            src: 'critters/shuri-castle.svg',
            lon: 127.7195,
            lat: 26.217,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 0.8,
            deco: true,
            landmark: true,
        }, // 日本：沖繩・首里城
        {
            src: 'critters/kinkakuji.svg',
            lon: 135.7292,
            lat: 35.0394,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 日本：京都・金閣寺（鹿苑寺）
        {
            src: 'critters/fushimi-inari.svg',
            lon: 135.7727,
            lat: 34.9671,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1.1,
            deco: true,
            landmark: true,
        }, // 日本：京都・伏見稻荷大社
        {
            src: 'critters/nara-park.svg',
            lon: 135.8398,
            lat: 34.689,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 日本：奈良・東大寺與奈良公園
        // 暫時不顯示（使用者要求先不要出現這個地標；要恢復就把下面這個物件的 // 拿掉）
        // {
        //     src: 'critters/bukchon-hanok.svg',
        //     lon: 126.9836,
        //     lat: 37.5831,
        //     mode: 'still',
        //     face: 'F',
        //     iso: 'building',
        //     isoK: 0.7,
        //     deco: true,
        //     landmark: true,
        // }, // 韓國：北村韓屋村
        {
            src: 'critters/myohyangsan.svg',
            lon: 126.3331,
            lat: 40.0186,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.8,
            deco: true,
            landmark: true,
        }, // 北韓：妙香山與普賢寺
        {
            src: 'critters/kim-il-sung-square.svg',
            lon: 125.7525,
            lat: 39.0195,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 北韓：金日成廣場（人民大學習堂、主體思想塔）
        // 暫時不顯示（使用者要求先不要出現這個地標；要恢復就把下面這個物件的 // 拿掉）
        // {
        //     src: 'critters/nami-island.svg',
        //     lon: 127.5258,
        //     lat: 37.79,
        //     mode: 'still',
        //     face: 'F',
        //     iso: 'nature',
        //     isoK: 0.8,
        //     deco: true,
        //     landmark: true,
        // }, // 韓國：南怡島
        {
            src: 'critters/seoraksan.svg',
            lon: 127.966,
            lat: 38.119,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1,
            deco: true,
            landmark: true,
        }, // 韓國：雪嶽山國家公園（蔚山岩）
        {
            src: 'critters/kaesong.svg',
            lon: 126.5581,
            lat: 37.9692,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 北韓：開城歷史古蹟區（開城南大門、善竹橋）
        {
            src: 'critters/gyeongbokgung.svg',
            lon: 126.98,
            lat: 37.58,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 景福宮
        {
            src: 'critters/kenting-baisha.svg',
            lon: 120.7031,
            lat: 21.801,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.41,
            deco: true,
            landmark: true,
        }, // 台灣：屏東縣恆春鎮
        {
            src: 'critters/gaomei-wetland.svg',
            lon: 120.5495,
            lat: 24.3122,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.512,
            deco: true,
            landmark: true,
        }, // 台灣：台中市清水區
        // 暫時不顯示（使用者要求台灣先不要出現這個地標；要恢復就把下面這個物件的 // 拿掉）
        // {
        //     src: 'critters/yehliu-queen.svg',
        //     lon: 121.6914,
        //     lat: 25.207,
        //     mode: 'still',
        //     face: 'F',
        //     iso: 'nature',
        //     isoK: 0.512,
        //     deco: true,
        //     landmark: true,
        // }, // 台灣：新北市萬里區
        {
            src: 'critters/luye-balloon.svg',
            lon: 121.1376,
            lat: 22.914,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.64,
            deco: true,
            landmark: true,
        }, // 台灣：台東縣鹿野鄉
        {
            src: 'critters/yalong-bay.svg',
            lon: 109.644,
            lat: 17.729,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.8,
            deco: true,
            landmark: true,
        }, // 中國：海南省三亞市
        {
            src: 'critters/cotai-strip.svg',
            lon: 113.5612,
            lat: 22.1462,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 中國：澳門路氹城
        {
            src: 'critters/hk-disneyland.svg',
            lon: 114.0413,
            lat: 22.313,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 中國：香港大嶼山
        {
            src: 'critters/tian-tan-buddha.svg',
            lon: 113.905,
            lat: 22.254,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 中國：香港大嶼山昂坪
        {
            src: 'critters/gardens-by-the-bay.svg',
            lon: 103.8636,
            lat: 1.2816,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 新加坡：Gardens by the Bay
        {
            src: 'critters/kinabalu.svg',
            lon: 116.559,
            lat: 4.575,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 馬來西亞：Mount Kinabalu
        {
            src: 'critters/hoi-an.svg',
            lon: 107.338,
            lat: 14.88,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.375,
            deco: true,
            landmark: true,
        }, // 越南：Hội An Ancient Town
        {
            src: 'critters/tanah-lot.svg',
            lon: 115.0868,
            lat: -8.6212,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 印尼：Pura Tanah Lot
        {
            src: 'critters/banaue-terraces.svg',
            lon: 121.06,
            lat: 16.919,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.704,
            deco: true,
            landmark: true,
        }, // 菲律賓：Banaue Rice Terraces
        {
            src: 'critters/malacca-stadthuys.svg',
            lon: 102.249,
            lat: 2.1942,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.1,
            deco: true,
            landmark: true,
        }, // 馬來西亞：Stadthuys, Melaka
        {
            src: 'critters/shwedagon.svg',
            lon: 96.1497,
            lat: 16.7983,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 緬甸：Shwedagon Pagoda
        {
            src: 'critters/luang-prabang.svg',
            lon: 102.1424,
            lat: 19.8977,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.25,
            deco: true,
            landmark: true,
        }, // 寮國：Wat Xieng Thong, Luang Prabang
        {
            src: 'critters/bora-bora.svg',
            lon: -151.7415,
            lat: -16.5004,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 法屬玻里尼西亞：Bora Bora
        {
            src: 'critters/tigers-nest.svg',
            lon: 89.3632,
            lat: 27.4916,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 不丹：帕羅塔克桑寺（Paro Taktsang）
        {
            src: 'critters/boudhanath.svg',
            lon: 85.362,
            lat: 27.7215,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 尼泊爾：博達哈佛塔（Boudhanath Stupa）
        {
            src: 'critters/golden-temple.svg',
            lon: 74.8765,
            lat: 31.62,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 印度：哈曼迪爾寺（Harmandir Sahib）
        {
            src: 'critters/badshahi-mosque.svg',
            lon: 74.3098,
            lat: 31.588,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.1,
            deco: true,
            landmark: true,
        }, // 巴基斯坦：拉合爾巴德夏希清真寺
        {
            src: 'critters/edge-of-the-world.svg',
            lon: 45.9917,
            lat: 24.9536,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 沙烏地阿拉伯：Jebel Fihrayn（圖瓦伊克懸崖）
        {
            src: 'critters/kingdom-centre.svg',
            lon: 46.6744,
            lat: 24.7114,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 沙烏地阿拉伯：利雅德王國中心（Kingdom Centre）
        {
            src: 'critters/diriyah.svg',
            lon: 46.5753,
            lat: 24.7336,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.1,
            deco: true,
            landmark: true,
        }, // 沙烏地阿拉伯：德拉伊耶阿圖賴夫區（At-Turaif）
        {
            src: 'critters/masjid-al-haram.svg',
            lon: 39.8262,
            lat: 21.4225,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.1,
            deco: true,
            landmark: true,
        }, // 沙烏地阿拉伯：麥加禁寺（Masjid al-Haram）
        {
            src: 'critters/prophets-mosque.svg',
            lon: 39.6111,
            lat: 24.4672,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 沙烏地阿拉伯：麥地那先知寺（Al-Masjid an-Nabawi）
        {
            src: 'critters/hegra.svg',
            lon: 37.9531,
            lat: 26.7905,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 沙烏地阿拉伯：黑格拉（瑪甸沙勒）Qasr al-Farid
        {
            src: 'critters/elephant-rock.svg',
            lon: 40.0,
            lat: 26.5,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.85, // 使用者要求比例再縮小一點點
            deco: true,
            landmark: true,
        }, // 沙烏地阿拉伯：埃爾奧拉大象岩 Jabal AlFil（實際約 26.66N 38.0E，離黑格拉太近，往東南挪開；最遠視角看起來壓在紅海上，經度再往東 38.15 → 40.0）
        {
            src: 'critters/elbrus.svg',
            lon: 42.4453,
            lat: 43.3499,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1.25,
            deco: true,
            landmark: true,
        }, // 俄羅斯：卡巴爾達-巴爾卡爾共和國
        {
            src: 'critters/nyhavn.svg',
            lon: 12.5907,
            lat: 55.6797,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 丹麥：哥本哈根
        {
            src: 'critters/charles-bridge.svg',
            lon: 14.4114,
            lat: 50.0865,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.1,
            deco: true,
            landmark: true,
        }, // 捷克：布拉格
        {
            src: 'critters/prague-old-town-square.svg',
            lon: 14.4213,
            lat: 50.0875,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.1,
            deco: true,
            landmark: true,
        }, // 捷克：布拉格
        {
            src: 'critters/belem-tower.svg',
            lon: -9.216,
            lat: 38.6916,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 葡萄牙：里斯本
        {
            src: 'critters/norway-fjord.svg',
            lon: 7.094,
            lat: 62.1015,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1.1,
            deco: true,
            landmark: true,
        }, // 挪威：蓋倫格峽灣（布道石在呂瑟峽灣）
        {
            src: 'critters/dubrovnik.svg',
            lon: 18.11,
            lat: 42.641,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.1,
            deco: true,
            landmark: true,
        }, // 克羅埃西亞：杜布羅夫尼克
        {
            src: 'critters/edinburgh-castle.svg',
            lon: -3.7,
            lat: 55.949,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 英國：蘇格蘭愛丁堡
        // 人面獅身像：吉薩金字塔圖（pyramid.svg）已經畫了人面獅身像，獨立的圖示重複，已移除
        {
            src: 'critters/chefchaouen.svg',
            lon: -5.264,
            lat: 33.969,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.2,
            deco: true,
            landmark: true,
        }, // 摩洛哥：舍夫沙萬
        {
            src: 'critters/sossusvlei.svg',
            lon: 15.783,
            lat: -24.733,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 納米比亞：納米布－諾克盧福國家公園
        {
            src: 'critters/zanzibar-stone-town.svg',
            lon: 39.189,
            lat: -6.163,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.1,
            deco: true,
            landmark: true,
        }, // 坦尚尼亞：尚吉巴
        {
            src: 'critters/lencois.svg',
            lon: -43.1289,
            lat: -2.4856,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 巴西：馬拉尼昂州
        {
            src: 'critters/quebec-old-city.svg',
            lon: -71.205,
            lat: 46.8118,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 加拿大：魁北克市
        {
            src: 'critters/havana-cars.svg',
            lon: -82.3594,
            lat: 23.1352,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 古巴：哈瓦那
        {
            src: 'critters/tikal.svg',
            lon: -89.6237,
            lat: 17.2221,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 瓜地馬拉：佩滕省
        {
            src: 'critters/perito-moreno.svg',
            lon: -73.05,
            lat: -50.49,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 阿根廷：冰川國家公園
        {
            src: 'critters/hawaii-volcano.svg',
            lon: -155.2834,
            lat: 19.4069,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.85, // 使用者要求比例稍為縮小
            deco: true,
            landmark: true,
        }, // 美國：夏威夷火山國家公園
        {
            src: 'critters/central-park.svg',
            lon: -73.9654,
            lat: 40.7829,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.3,
            deco: true,
            landmark: true,
        }, // 美國：紐約
        {
            src: 'critters/kilimanjaro.svg',
            lon: 37.3556,
            lat: -3.0674,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 2.0,
            deco: true,
            landmark: true,
        }, // 坦尚尼亞：吉力馬札羅山（isoK 從 1.7 再調到 2.0 放大）
        {
            src: 'critters/aconcagua.svg',
            lon: -67.0,
            lat: -32.6532,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1.7,
            deco: true,
            landmark: true,
        }, // 阿根廷：阿空加瓜山（美洲最高峰；isoK 從 1.4 再調到 1.7 放大；真實經度 -70.0109 太靠近智利海岸，放大後圖示底部會蓋到海裡，再往東挪到 -67.0，離海岸更遠一點）
        {
            src: 'critters/denali.svg',
            lon: -151.0074,
            lat: 63.0695,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1.7,
            deco: true,
            landmark: true,
        }, // 美國阿拉斯加：德納利山（北美最高峰；isoK 從 1.4 再調到 1.7 放大）
        {
            src: 'critters/monument-valley.svg',
            lon: -110.0046,
            lat: 36.9983,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 美國：紀念碑谷
        { src: 'critters/iceberg.svg', lon: -30.0, lat: -65.0, mode: 'still', iso: 'nature', sea: true, deco: true, landmark: true }, // 南大洋：漂浮冰山
        {
            src: 'critters/table-mountain.svg',
            lon: 19.423,
            lat: -33.963,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 1.3,
            deco: true,
            landmark: true,
        }, // 南非：桌山
        {
            src: 'critters/darvaza-crater.svg',
            lon: 58.4396,
            lat: 40.2522,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 土庫曼：地獄之門
        // ── 第九批補充（太魯閣、雷門燈籠、雙層巴士、凱旋門） ──────────
        {
            src: 'critters/kaminarimon-lantern.svg',
            lon: 139.296,
            lat: 36.581,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 日本：淺草寺雷門燈籠
        { src: 'critters/double-decker-bus.svg', lon: -1.5, lat: 52.3, mode: 'wander', iso: 'vehicle', deco: true, maxDeg: 2 }, // 英國：紅色雙層巴士
        {
            src: 'critters/arc-de-triomphe.svg',
            lon: 2.295,
            lat: 48.8738,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 法國：凱旋門
        // ── 第十批補充（剩下 9 個：黑熊、龜船、天壇、舞龍、海狸、騎警、熱氣球、啤酒節、嘟嘟車） ──
        {
            src: 'critters/turtle-ship.svg',
            lon: 128.3,
            lat: 33.8,
            mode: 'still',
            iso: 'vehicle',
            sea: true,
            deco: true,
            landmark: true,
            noShadow: true,
        }, // 南韓：李舜臣龜船（移到濟州島北側外海，離任何海岸線至少 0.9 度，確實在開闊海面上；使用者反饋船下的白影不需要，拿掉）
        { src: 'critters/dragon-dance.svg', lon: 108.0, lat: 30.0, mode: 'still', face: 'F', iso: 'building', deco: true }, // 中國：舞龍
        { src: 'critters/beaver.svg', lon: -95.0, lat: 54.0, mode: 'still', iso: 'small', isoK: 2.2, sea: true, deco: true }, // 加拿大：海狸（1.8 還是不夠大，調到 2.2）
        { src: 'critters/mountie.svg', lon: -106.0, lat: 50.45, mode: 'still', face: 'F', iso: 'person', isoK: 1.3, deco: true }, // 加拿大：皇家騎警（isoK 1.3 放大）
        { src: 'critters/montgolfier-balloon.svg', lon: 2.5, lat: 47.0, mode: 'bob', iso: 'vehicle', deco: true, landmark: true }, // 法國：蒙格菲熱氣球
        { src: 'critters/oktoberfest.svg', lon: 11.55, lat: 48.14, mode: 'still', face: 'F', iso: 'building', deco: true }, // 德國：慕尼黑啤酒節
        {
            src: 'critters/neuschwanstein.svg',
            lon: 10.75,
            lat: 47.56,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 新天鵝堡（緯度比慕尼黑啤酒節更南，搬到這裡排在後面才會蓋在啤酒節上面）
        { src: 'critters/tuk-tuk.svg', lon: 77.0, lat: 20.5, mode: 'wander', iso: 'vehicle', deco: true, maxDeg: 2 }, // 印度：嘟嘟車
        // ── 第十一批補充 ──────────────────────────────────────────────
        {
            src: 'critters/guilin-karst.svg',
            lon: 110.3,
            lat: 25.27,
            mode: 'still',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 中國：桂林山水與竹筏
        // ── 第十四批補充（11-20 用戶列的清單：北韓、澳洲、印度，全部 2.5D 統一風格） ──
        // 主體思想塔：金日成廣場圖（kim-il-sung-square.svg）已經畫了主體思想塔，獨立的圖示重複，已移除
        { src: 'critters/sydney-harbour-bridge.svg', lon: 151.6, lat: -34.0, mode: 'still', face: 'F', iso: 'building', sea: true, deco: true, landmark: true }, // 澳洲：雪梨港灣大橋（歌劇院在東南外海，兩個錯開）
        { src: 'critters/twelve-apostles.svg', lon: 143.1, lat: -38.9, mode: 'still', face: 'F', iso: 'nature', isoK: 0.8, sea: true, deco: true, landmark: true }, // 澳洲：大洋路十二使徒岩
        { src: 'critters/amber-fort.svg', lon: 75.5, lat: 27.4, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 印度：齋浦爾琥珀堡（往西北拉開，跟風之宮錯開）
        { src: 'critters/hawa-mahal.svg', lon: 76.5, lat: 25.9, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 印度：齋浦爾風之宮
        { src: 'critters/qutub-minar.svg', lon: 76.0, lat: 29.9, mode: 'still', face: 'F', iso: 'tower', isoK: 0.8, deco: true, landmark: true }, // 印度：德里古達明納塔（紅堡在東南邊，太近會被地標重疊檢查收起，往西北拉開）
        // ── 第十三批補充（11-20 用戶列的清單：日本、南韓、台灣、中國，全部 2.5D 統一風格） ──
        {
            src: 'critters/aso-volcano.svg',
            lon: 131.1,
            lat: 33.0,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.8,
            deco: true,
            landmark: true,
        }, // 日本：阿蘇火山
        {
            src: 'critters/kumamoto-castle.svg',
            lon: 130.55,
            lat: 32.5,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 日本：熊本城（往西南拉開，跟阿蘇火山保持距離）
        { src: 'critters/aomori-apple.svg', lon: 140.7, lat: 40.7, mode: 'still', face: 'F', iso: 'small', deco: true }, // 日本：青森蘋果
        {
            src: 'critters/dogo-onsen.svg',
            lon: 132.9,
            lat: 33.6,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 日本：愛媛松山・道後溫泉本館
        {
            src: 'critters/sendai-castle.svg',
            lon: 140.6,
            lat: 38.2,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 0.75, // 騎馬像比其他地標小一點
            deco: true,
            landmark: true,
        }, // 日本：仙台城跡・伊達政宗騎馬像
        {
            src: 'critters/dotonbori-glico.svg',
            lon: 135.5,
            lat: 34.55,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 日本：大阪道頓堀固力果廣告牌
        {
            src: 'critters/bulguksa.svg',
            lon: 129.25,
            lat: 35.85,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 南韓：慶州佛國寺
        {
            src: 'critters/haedong-yonggungsa.svg',
            lon: 129.2,
            lat: 35.12,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 南韓：釜山海東龍宮寺
        {
            src: 'critters/seongsan-ilchulbong.svg',
            lon: 126.94,
            lat: 32.96,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.64,
            sea: true,
            deco: true,
            landmark: true,
        }, // 南韓：濟州城山日出峰
        {
            src: 'critters/jiuzhaigou.svg',
            lon: 103.9,
            lat: 33.2,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 中國：四川九寨溝
        {
            src: 'critters/changbai-mountain.svg',
            lon: 128.06,
            lat: 41.85,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 中國／北韓：長白山（天池實際約 42.0N；往南挪一點，讓出天池水怪的位置）
        // ── 第十二批補充（用戶列的清單：主題樂園、K-pop、中國景點、南北美洲、俄羅斯） ──
        {
            src: 'critters/universal-studios-osaka.svg',
            lon: 134.468,
            lat: 35.527,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 日本：大阪環球影城：原座標跟大阪城太近，實測要放到 k>=9 才會出現，拉開距離修正
        {
            src: 'critters/himeji-castle.svg',
            lon: 134.6939,
            lat: 34.8394,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 日本：兵庫・姬路城
        {
            src: 'critters/osaka-castle.svg',
            lon: 134.607,
            lat: 34.2,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 大阪城
        {
            src: 'critters/tokyo-disneyland.svg',
            lon: 140.15,
            lat: 35.75,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 日本：東京迪士尼樂園：改放在真實的東京灣千葉縣位置附近，同時跟東京鐵塔、雷門保持安全距離
        {
            src: 'critters/lotte-world-tower.svg',
            lon: 128.519,
            lat: 36.794,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 南韓：樂天世界塔：原座標跟首爾一帶地標太近，實測要放到 k>=9.5 才會出現，拉開距離修正
        { src: 'critters/kpop-concert.svg', lon: 126.0, lat: 36.2, mode: 'still', face: 'F', iso: 'building', isoK: 0.7, deco: true }, // 南韓：K-pop 演唱會（isoK 0.7 縮小）
        {
            src: 'critters/mogao-crescent-lake.svg',
            lon: 94.66,
            lat: 40.03,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 中國：敦煌莫高窟及月牙泉
        {
            src: 'critters/leshan-buddha.svg',
            lon: 103.77,
            lat: 29.54,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.7,
            sea: true,
            deco: true,
            landmark: true,
        }, // 中國：樂山大佛（isoK 0.7 縮小）
        {
            src: 'critters/huangshan-pine.svg',
            lon: 118.17,
            lat: 30.13,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 中國：黃山迎客松
        { src: 'critters/hk-junk-boat.svg', lon: 114.3, lat: 22.1, mode: 'still', iso: 'vehicle', sea: true, deco: true }, // 香港：中式紅帆船
        {
            src: 'critters/west-lake-three-pools.svg',
            lon: 120.63,
            lat: 30.23,
            mode: 'still',
            iso: 'nature',
            isoK: 1.094,
            sea: true,
            deco: true,
            landmark: true,
        }, // 中國：杭州西湖（改畫雷峰塔、斷橋與白堤，不畫三潭印月；檔名沿用）
        {
            src: 'critters/three-gorges-dam.svg',
            lon: 111.0,
            lat: 30.82,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 中國：三峽大壩
        {
            src: 'critters/zhangjiajie.svg',
            lon: 110.5,
            lat: 29.1,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            deco: true,
            landmark: true,
        }, // 張家界（緯度比三峽大壩更南，搬到這裡排在後面才會蓋在大壩上面）
        { src: 'critters/summer-palace.svg', lon: 114.4, lat: 40.0, mode: 'still', face: 'F', iso: 'building', sea: true, deco: true, landmark: true }, // 中國：北京頤和園（真實位置離紫禁城僅 0.16 度會重疊，仿鳥巢做法往西拉開約 1.9 度）
        { src: 'critters/shaolin-temple.svg', lon: 112.94, lat: 34.51, mode: 'still', face: 'F', iso: 'building', isoK: 0.9, deco: true, landmark: true }, // 中國：河南少林寺（1.3 太大，調到 0.9）
        { src: 'critters/emei-mountain.svg', lon: 103.33, lat: 29.52, mode: 'still', face: 'F', iso: 'nature', deco: true, landmark: true }, // 中國：四川峨眉山金頂
        { src: 'critters/ruins-of-st-paul.svg', lon: 113.54, lat: 22.2, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 中國：澳門大三巴牌坊
        { src: 'critters/lijiang-old-town.svg', lon: 100.23, lat: 26.87, mode: 'still', face: 'F', iso: 'building', sea: true, deco: true, landmark: true }, // 中國：雲南麗江古城
        { src: 'critters/pingyao-ancient-city.svg', lon: 112.17, lat: 37.2, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 中國：山西平遙古城
        {
            src: 'critters/temple-of-heaven.svg',
            lon: 114.0,
            lat: 36.0,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 中國：天壇：上次修正後離紫禁城仍只差 0.64 度，實測要縮放到跟長城/紫禁城同框後再深縮 8 格才會冒出來，再拉大到確實跟兩者都有安全距離（實測一放大就會一起出現）
        { src: 'critters/jiayuguan-pass.svg', lon: 98.3, lat: 39.81, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 中國：甘肅嘉峪關
        { src: 'critters/qinghai-lake.svg', lon: 100.2, lat: 36.9, mode: 'still', face: 'F', iso: 'nature', sea: true, deco: true, landmark: true }, // 中國：青海湖
        { src: 'critters/canton-tower.svg', lon: 113.32, lat: 23.11, mode: 'still', face: 'F', iso: 'tower', isoK: 0.85, sea: true, deco: true, landmark: true }, // 中國：廣州塔（1.1 太大，調到 0.85）
        // ---- 2026-11 新增地標（第二批）：位置跟既有地標太近的，依慣例往旁邊錯開，註解寫明真實位置 ----
        // 以下 34 個是這批新增的地標：使用者實際在地圖上看覺得整批都偏大，統一加 isoK 0.7 收斂（跟玉山 0.6、太魯閣/日月潭 0.66 同一套修正手法）
        { src: 'critters/el-nido.svg', lon: 119.39, lat: 11.18, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, sea: true, deco: true, landmark: true }, // 菲律賓：巴拉望愛妮島
        { src: 'critters/puerto-princesa-underground-river.svg', lon: 118.92, lat: 10.19, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, sea: true, deco: true, landmark: true }, // 菲律賓：巴拉望地下河（緯度比愛妮島更南，搬到這裡排在它後面，陣列順序後面＝畫在上層，才不會被愛妮島蓋住；isoK 0.7 縮小）
        { src: 'critters/farm-tomita.svg', lon: 142.44, lat: 43.42, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, deco: true, landmark: true }, // 日本：北海道富良野富田農場
        { src: 'critters/liushidan-daylily.svg', lon: 121.38, lat: 23.2, mode: 'still', face: 'F', iso: 'nature', isoK: 0.56, deco: true, landmark: true }, // 台灣：花蓮六十石山金針花海（真實位置 121.28, 23.06，跟台灣黑熊、伯朗大道太近，往東北挪）
        { src: 'critters/mr-brown-avenue.svg', lon: 121.18, lat: 22.82, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, deco: true, landmark: true }, // 台灣：台東池上伯朗大道（真實位置 121.21, 23.11，跟六十石山只差 0.1 度，往南挪）
        { src: 'critters/chihkan-tower.svg', lon: 120.38, lat: 23.14, mode: 'still', face: 'F', iso: 'building', isoK: 0.448, deco: true, landmark: true }, // 台灣：台南赤崁樓（真實位置 120.20, 23.00 跟安平古堡只差 0.04 度，往東北拉開約 0.25 度）
        { src: 'critters/anping-fort.svg', lon: 120.12, lat: 23.0, mode: 'still', face: 'F', iso: 'building', isoK: 0.448, deco: true, landmark: true }, // 台灣：台南安平古堡
        // 暫時不顯示（使用者要求先不要出現這個地標；要恢復就把下面這個物件的 // 拿掉）
        // { src: 'critters/cingjing-farm.svg', lon: 121.12, lat: 24.2, mode: 'still', face: 'F', iso: 'nature', isoK: 0.448, deco: true, landmark: true }, // 台灣：南投清境農場（真實位置 121.16, 24.05，跟梅花鹿、日月潭太近，往北挪）
        {
            src: 'critters/yushan.svg',
            lon: 121.05,
            lat: 23.55,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.544,
            deco: true,
            landmark: true,
        }, // 台灣：玉山（isoK 從 0.6 調到 0.85 放大）
        {
            src: 'critters/alishan-train.svg',
            lon: 120.8025,
            lat: 23.5088,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 0.64,
            deco: true,
            landmark: true,
        }, // 台灣：阿里山森林小火車
        {
            src: 'critters/taroko-gorge.svg',
            lon: 121.62,
            lat: 24.16,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 0.528,
            sea: true,
            deco: true,
            landmark: true,
        }, // 台灣：太魯閣峽谷（isoK 0.66 → 實際 s≈1.0，跟阿里山小火車看起來差不多大）
        { src: 'critters/penghu-bridge.svg', lon: 119.58, lat: 23.65, mode: 'still', face: 'F', iso: 'building', isoK: 0.56, sea: true, deco: true, landmark: true }, // 台灣：澎湖跨海大橋
        { src: 'critters/qimei-twin-hearts.svg', lon: 119.42, lat: 23.2, mode: 'still', face: 'F', iso: 'nature', isoK: 0.448, sea: true, deco: true, landmark: true }, // 台灣：澎湖七美雙心石滬
        { src: 'critters/kinmen-deyue-tower.svg', lon: 118.3, lat: 24.41, mode: 'still', face: 'F', iso: 'building', isoK: 0.576, deco: true, landmark: true }, // 台灣：金門得月樓（1.3 太大，調到 0.9）
        { src: 'critters/matsu-qinbi.svg', lon: 119.96, lat: 26.22, mode: 'still', face: 'F', iso: 'building', isoK: 0.576, sea: true, deco: true, landmark: true }, // 台灣：馬祖北竿芹壁聚落（1.3 太大，調到 0.9）
        { src: 'critters/provence-lavender.svg', lon: 5.98, lat: 43.84, mode: 'still', face: 'F', iso: 'nature', isoK: 1.0, deco: true, landmark: true }, // 法國：普羅旺斯薰衣草田（isoK 從 0.7 調到 1.0 放大）
        { src: 'critters/dutch-tulips.svg', lon: 5.75, lat: 52.7, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, deco: true, landmark: true }, // 荷蘭：東北圩田鬱金香花田（庫肯霍夫一帶跟荷蘭風車太近，改放荷蘭最大的鬱金香產區）
        { src: 'critters/algonquin-maple.svg', lon: -78.4, lat: 45.6, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, deco: true, landmark: true }, // 加拿大：阿岡昆省立公園楓紅
        { src: 'critters/general-sherman-tree.svg', lon: -118.75, lat: 36.58, mode: 'still', face: 'F', iso: 'nature', isoK: 1.1, deco: true, landmark: true }, // 美國：紅杉國家公園謝爾曼將軍樹（isoK 從 0.7 調到 1.1 放大）
        { src: 'critters/ufo-aliens.svg', lon: -116.5, lat: 35, mode: 'ufo', face: 'F', iso: 'vehicle', isoK: 1.3, deco: true, noShadow: true }, // 加州沙漠的 UFO 和外星人（isoK 1.3 放大；緯度比謝爾曼將軍樹更南，搬到這裡排在後面才會蓋在樹上面）
        { src: 'critters/maori-haka.svg', lon: 176.25, lat: -38.14, mode: 'still', face: 'F', iso: 'person', isoK: 0.7, deco: true, landmark: true }, // 紐西蘭：毛利戰舞 Haka（羅托魯瓦）
        { src: 'critters/bangkok-floating-market.svg', lon: 99.95, lat: 13.52, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, sea: true, deco: true, landmark: true }, // 泰國：曼谷丹嫩莎朵水上市場
        { src: 'critters/ethiopia-coffee-ceremony.svg', lon: 38.75, lat: 9.0, mode: 'still', face: 'F', iso: 'person', isoK: 1.1, deco: true, landmark: true }, // 衣索比亞：咖啡儀式（isoK 從 0.7 調到 1.1 放大）
        { src: 'critters/great-zimbabwe.svg', lon: 30.93, lat: -20.27, mode: 'still', face: 'F', iso: 'building', isoK: 1.1, deco: true, landmark: true }, // 辛巴威：大辛巴威遺址（isoK 從 0.7 調到 1.1 放大）
        { src: 'critters/icebreaker.svg', lon: 75, lat: 75.5, mode: 'boat', face: 'L', iso: 'vehicle', isoK: 0.7, sea: true, deco: true, maxDeg: 3 }, // 北冰洋航道：破冰船（喀拉海）
        { src: 'critters/dome-of-the-rock.svg', lon: 34.85, lat: 31.4, mode: 'still', face: 'F', iso: 'building', isoK: 0.7, deco: true, landmark: true }, // 耶路撒冷：圓頂清真寺（真實位置 35.235, 31.778 跟西牆完全重疊，往西南拉開約 0.5 度）
        { src: 'critters/isfahan-shah-mosque.svg', lon: 51.68, lat: 32.66, mode: 'still', face: 'F', iso: 'building', isoK: 1.1, deco: true, landmark: true }, // 伊朗：伊斯法罕王侯清真寺（伊瑪目清真寺；isoK 從 0.7 調到 1.1 放大）
        { src: 'critters/oman-frankincense.svg', lon: 54.0, lat: 17.1, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, deco: true, landmark: true }, // 阿曼：佐法爾乳香樹
        { src: 'critters/inner-mongolia-horses.svg', lon: 116.1, lat: 43.9, mode: 'trek', face: 'L', iso: 'animal', isoK: 1.4, deco: true, noShadow: true, maxDeg: 2, rock: 2.5, bounce: 0.05 }, // 中國：內蒙古錫林郭勒草原駿馬（isoK 從 1.1 再調到 1.4 放大）
        { src: 'critters/hukou-waterfall.svg', lon: 110.45, lat: 36.15, mode: 'still', face: 'F', iso: 'nature', isoK: 0.7, deco: true, landmark: true }, // 中國：黃河壺口瀑布
        { src: 'critters/hzmb-bridge.svg', lon: 113.8, lat: 21.95, mode: 'still', face: 'F', iso: 'building', isoK: 0.7, sea: true, deco: true, landmark: true }, // 中國：港珠澳大橋（真實位置在香港、澳門之間，跟大三巴、香港天際線太近，往南移到海上）
        { src: 'critters/miao-stilt-houses.svg', lon: 108.17, lat: 26.49, mode: 'still', face: 'F', iso: 'building', isoK: 0.9, deco: true, landmark: true }, // 中國：貴州西江千戶苗寨吊腳樓（1.3 太大，調到 0.9）
        { src: 'critters/spilled-blood-church.svg', lon: 30.33, lat: 59.94, mode: 'still', face: 'F', iso: 'building', isoK: 1.0, deco: true, landmark: true }, // 俄羅斯：聖彼得堡救世主滴血大教堂（0.7 太小、1.8 又太大，調到 1.0）
        { src: 'critters/yak.svg', lon: 88.5, lat: 31.8, mode: 'wander', gait: 'heavy', iso: 'animal', isoK: 0.9, deco: true, maxDeg: 2 }, // 西藏：犛牛（1.3 太大，調到 1.0）
        { src: 'critters/inle-fisherman.svg', lon: 96.91, lat: 20.55, mode: 'bob', face: 'F', iso: 'person', isoK: 0.7, deco: true, landmark: true }, // 緬甸：茵萊湖獨腳划船漁夫
        {
            src: 'critters/wall-street-bull.svg',
            lon: -74.25,
            lat: 40.5,
            mode: 'still',
            face: 'F',
            iso: 'animal',
            deco: true,
            landmark: true,
        }, // 美國：華爾街銅牛
        { src: 'critters/mississippi-steamboat.svg', lon: -90.07, lat: 29.95, mode: 'still', iso: 'vehicle', sea: true, deco: true }, // 美國：密西西比河蒸汽船
        { src: 'critters/american-bison.svg', lon: -101.0, lat: 43.5, mode: 'wander', iso: 'animal', isoK: 1.3, deco: true, maxDeg: 2 }, // 美國：美洲野牛（isoK 1.3 放大）
        {
            src: 'critters/buenos-aires-obelisk.svg',
            lon: -58.3816,
            lat: -34.6037,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            isoK: 1.3,
            deco: true,
            landmark: true,
        }, // 阿根廷：布宜諾斯艾利斯方尖碑（isoK 1.3 放大）
        { src: 'critters/messi-football.svg', lon: -58.4, lat: -35.0, mode: 'still', face: 'F', iso: 'person', deco: true }, // 阿根廷：梅西足球（CRITTERS 陣列順序就是繪製順序，要放在方尖碑後面才會畫在它上面）
        { src: 'critters/gaucho.svg', lon: -64.5, lat: -37.5, mode: 'still', face: 'F', iso: 'person', deco: true }, // 阿根廷：高卓人
        {
            src: 'critters/moscow-red-square.svg',
            lon: 38.3,
            lat: 56.6,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 俄羅斯：莫斯科紅場
        {
            src: 'critters/russian-matryoshka.svg',
            lon: 48.0,
            lat: 57.5,
            mode: 'still',
            face: 'F',
            iso: 'small',
            isoK: 1.3,
            deco: true,
        }, // 俄羅斯：傳統套娃
        {
            src: 'critters/lake-baikal-ice-railway.svg',
            lon: 104.3,
            lat: 53.5,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 俄羅斯：貝加爾湖與結冰鐵道
        { src: 'critters/fram-polar-ship.svg', lon: 15, lat: 78, mode: 'still', iso: 'vehicle', sea: true, deco: true }, // 極地探險船・前進號
        {
            src: 'critters/evergreen-container-ship.svg',
            lon: 119.6,
            lat: 22.0,
            mode: 'boat',
            iso: 'vehicle',
            sea: true,
            deco: true,
            maxDeg: 0.5,
        }, // 長榮海運貨櫃輪：原座標（120.3, 24）離台中海岸只有 0.3 度、又沒有 maxDeg 限制，會漂到台灣陸地上；移到高雄外海西南方，並限制漂動範圍
        { src: 'critters/rms-olympic.svg', lon: -40, lat: 48, mode: 'boat', face: 'F', iso: 'vehicle', isoK: 1.3, sea: true, deco: true }, // 奧林匹克號（isoK 1.3 放大）
        { src: 'critters/venice-gondola.svg', lon: 12.5, lat: 45.5, mode: 'boat', iso: 'vehicle', sea: true, deco: true }, // 威尼斯貢多拉
        { src: 'critters/nile-felucca.svg', lon: 32.64, lat: 25.69, mode: 'boat', face: 'R', iso: 'vehicle', sea: true, deco: true }, // 尼羅河路卡索帆船
        { src: 'critters/greek-trireme.svg', lon: 24, lat: 37.5, mode: 'boat', face: 'R', iso: 'vehicle', sea: true, deco: true }, // 希臘三列槳座戰船
        {
            src: 'critters/haikou-arcade-street.svg',
            lon: 110.35,
            lat: 20.02,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 海口騎樓老街
        {
            src: 'critters/hongkong-skyline.svg',
            lon: 114.05,
            lat: 22.35,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            sea: true,
            deco: true,
            landmark: true,
        }, // 香港摩天大樓群
        {
            src: 'critters/hakodate-night-view.svg',
            lon: 140.73,
            lat: 41.76,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            isoK: 0.7,
            sea: true,
            deco: true,
            landmark: true,
        }, // 函館山夜景纜車（isoK 0.7 縮小）
        {
            src: 'critters/harbin-ice-world.svg',
            lon: 126.6,
            lat: 45.75,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 1.3,
            deco: true,
            landmark: true,
        }, // 哈爾濱冰雪大世界（isoK 1.3 放大）
        { src: 'critters/red-crowned-crane.svg', lon: 144.3, lat: 43.3, mode: 'wander', iso: 'animal', deco: true, maxDeg: 2 }, // 丹頂鶴
        { src: 'critters/siberian-tiger.svg', lon: 130.5, lat: 45, mode: 'wander', iso: 'animal', deco: true, maxDeg: 2 }, // 東北虎
        { src: 'critters/genghis-khan.svg', lon: 102.5, lat: 46.0, mode: 'still', face: 'F', iso: 'person', deco: true }, // 成吉思汗：原座標跟蒙古包完全重疊，往西南移開
        { src: 'critters/abraham-lincoln.svg', lon: -77, lat: 38.9, mode: 'still', face: 'F', iso: 'person', deco: true }, // 亞伯拉罕·林肯
        { src: 'critters/marco-polo.svg', lon: 11, lat: 44.5, mode: 'still', face: 'F', iso: 'person', deco: true }, // 馬可·波羅
        { src: 'critters/napoleon-bonaparte.svg', lon: 1.5, lat: 48, mode: 'still', face: 'F', iso: 'person', deco: true }, // 拿破崙·波拿巴
        { src: 'critters/william-shakespeare.svg', lon: -1.7, lat: 52.2, mode: 'still', face: 'F', iso: 'person', deco: true }, // 威廉·莎士比亞
        { src: 'critters/mahatma-gandhi.svg', lon: 69.6, lat: 21.64, mode: 'still', face: 'F', iso: 'person', deco: true }, // 聖雄甘地
        { src: 'critters/confucius.svg', lon: 117, lat: 35.6, mode: 'still', face: 'F', iso: 'person', deco: true }, // 孔子
        { src: 'critters/leonardo-da-vinci.svg', lon: 10.93, lat: 43.78, mode: 'still', face: 'F', iso: 'person', deco: true }, // 李奧納多·達文西
        { src: 'critters/aristotle.svg', lon: 23.55, lat: 40.57, mode: 'still', face: 'F', iso: 'person', deco: true }, // 亞里斯多德
        { src: 'critters/michelangelo.svg', lon: 14.2, lat: 41.6, mode: 'still', face: 'F', iso: 'person', deco: true }, // 米開朗基羅：原座標和羅馬競技場完全重疊，往東南（羅馬到拿坡里之間）拉開約 1.7 度
        { src: 'critters/isaac-newton.svg', lon: -0.63, lat: 52.8, mode: 'still', face: 'F', iso: 'person', deco: true }, // 伊薩克·牛頓
        { src: 'critters/albert-einstein.svg', lon: 9.99, lat: 48.4, mode: 'still', face: 'F', iso: 'person', deco: true }, // 愛因斯坦
        { src: 'critters/thomas-edison.svg', lon: -74.5, lat: 41, mode: 'still', face: 'F', iso: 'person', isoK: 1.3, deco: true }, // 湯瑪斯·愛迪生（isoK 1.3 放大）
        { src: 'critters/nikola-tesla.svg', lon: -104.82, lat: 38.83, mode: 'still', face: 'F', iso: 'person', isoK: 1.3, deco: true }, // 尼古拉·特斯拉：改放到他著名的科羅拉多泉實驗站，避開與帝國大廈重疊（isoK 1.3 放大）
        { src: 'critters/michael-jordan.svg', lon: -87.65, lat: 41.88, mode: 'still', face: 'F', iso: 'person', isoK: 1.3, deco: true }, // 麥可·喬丹（isoK 1.3 放大）
        { src: 'critters/babe-ruth.svg', lon: -76.6, lat: 39.28, mode: 'still', face: 'F', iso: 'person', deco: true }, // 貝比·魯斯
        { src: 'critters/shohei-ohtani.svg', lon: 141.13, lat: 39.14, mode: 'still', face: 'F', iso: 'person', deco: true }, // 大谷翔平
        { src: 'critters/muhammad-ali.svg', lon: -85.76, lat: 38.25, mode: 'still', face: 'F', iso: 'person', isoK: 1.3, deco: true }, // 穆罕默德·阿里（isoK 1.3 放大）
        { src: 'critters/michael-schumacher.svg', lon: 6.65, lat: 50.87, mode: 'still', face: 'F', iso: 'person', deco: true }, // 麥可·舒馬赫
        { src: 'critters/wright-brothers.svg', lon: -75.67, lat: 36.02, mode: 'still', face: 'F', iso: 'vehicle', deco: true }, // 萊特兄弟
        { src: 'critters/jesus-christ.svg', lon: 35.3, lat: 32.7, mode: 'still', face: 'F', iso: 'person', deco: true }, // 耶穌
        { src: 'critters/buddha-siddhartha.svg', lon: 83.28, lat: 27.47, mode: 'still', face: 'F', iso: 'person', deco: true }, // 釋迦牟尼
        { src: 'critters/ganges-diyas.svg', lon: 83.0, lat: 25.3, mode: 'still', face: 'F', iso: 'nature', isoK: 0.8, sea: true, deco: true, landmark: true }, // 印度：恆河河燈——跟瓦拉納西（已移除）畫的是同一件事，改放在瓦拉納西真實位置（isoK 從 1.1 調降到 0.8；緯度比釋迦牟尼更南，搬到這裡排在後面才會蓋在釋迦牟尼上面）
        { src: 'critters/plato-aristotle.svg', lon: 23.73, lat: 37.98, mode: 'still', face: 'F', iso: 'person', deco: true }, // 柏拉圖與亞里斯多德
        { src: 'critters/beethoven.svg', lon: 16.37, lat: 48.21, mode: 'still', face: 'F', iso: 'person', deco: true }, // 貝多芬
        { src: 'critters/steve-jobs.svg', lon: -122.03, lat: 37.33, mode: 'still', face: 'F', iso: 'person', isoK: 1.3, deco: true }, // 史蒂夫‧賈伯斯（isoK 1.3 放大）
        { src: 'critters/bill-gates.svg', lon: -122.12, lat: 47.67, mode: 'still', face: 'F', iso: 'person', isoK: 1.3, deco: true }, // 比爾‧蓋茲（isoK 1.3 放大）
        { src: 'critters/hokkaido-king-crab.svg', lon: 141.5, lat: 43.8, mode: 'still', iso: 'small', sea: true, deco: true }, // 北海道帝王蟹
        { src: 'critters/otaru-canal.svg', lon: 141.0, lat: 43.2, mode: 'still', face: 'F', iso: 'building', isoK: 0.9, sea: true, deco: true, landmark: true }, // 日本：北海道小樽運河（緯度比富田農場、北海道帝王蟹都更南，搬到兩者後面才會都蓋在上面；1.3 太大，調到 0.9）
        { src: 'critters/dalai-lama.svg', lon: 76.32, lat: 32.22, mode: 'still', face: 'F', iso: 'person', deco: true }, // 達賴喇嘛：原座標跟布達拉宮完全重疊，改放到他流亡後長居的印度達蘭薩拉
        // ── 第十一批補充（世界地標，不用在前 80 名額內，只要畫出來、放大能看到就好） ──────────
        { src: 'critters/parthenon.svg', lon: 22.44, lat: 37.98, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 希臘：帕德嫩神廟（素材本來就有畫，之前漏了放進地圖清單；跟雅典衛城拉開一點距離）
        {
            src: 'critters/versailles.svg',
            lon: 2.1204,
            lat: 48.8049,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 法國：凡爾賽宮
        {
            src: 'critters/budapest-parliament.svg',
            lon: 19.0469,
            lat: 47.5076,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 匈牙利：布達佩斯國會大廈
        { src: 'critters/pantheon-rome.svg', lon: 11.4, lat: 42.5, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 義大利：萬神殿：真實位置和羅馬競技場只差 0.02 度、完全疊在一起，往西北拉開約 1.2 度（也和佛羅倫斯的穹頂、達文西保持距離）
        { src: 'critters/colosseum.svg', lon: 12.5, lat: 41.9, mode: 'still', face: 'F', iso: 'building', deco: true, landmark: true }, // 羅馬競技場（緯度比萬神殿更南，搬到這裡排在它後面，陣列順序後面＝畫在上層，才會蓋住萬神殿而不是被蓋住）
        {
            src: 'critters/hagia-sophia.svg',
            lon: 28.9802,
            lat: 40.5086,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 土耳其：聖索菲亞大教堂
        {
            src: 'critters/blue-mosque.svg',
            lon: 28.9768,
            lat: 41.0054,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 土耳其：伊斯坦堡歷史區（藍色清真寺）
        {
            src: 'critters/chartres-cathedral.svg',
            lon: 1.436,
            lat: 48.4474,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 法國：沙特爾大教堂
        {
            src: 'critters/florence-dome.svg',
            lon: 11.256,
            lat: 43.7731,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 義大利：布魯內萊斯基穹頂（佛羅倫斯大教堂）
        { src: 'critters/leaning-tower.svg', lon: 10.4, lat: 42.8, mode: 'still', face: 'F', iso: 'tower', isoK: 0.8, deco: true, landmark: true }, // 比薩斜塔（緯度比布魯內萊斯基穹頂更南，搬到這裡排在後面才會蓋在穹頂上面；isoK 0.8 縮小）
        {
            src: 'critters/villa-savoye.svg',
            lon: 2.0953,
            lat: 48.9169,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 法國：薩伏伊別墅
        {
            src: 'critters/guggenheim-nyc.svg',
            lon: -73.959,
            lat: 40.7829,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 美國：古根漢美術館（紐約）
        {
            src: 'critters/pompidou-centre.svg',
            lon: 2.3522,
            lat: 48.8606,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 法國：龐畢度中心
        {
            src: 'critters/guggenheim-bilbao.svg',
            lon: -2.934,
            lat: 42.769,
            mode: 'still',
            face: 'F',
            iso: 'building',
            sea: true,
            deco: true,
            landmark: true,
        }, // 西班牙：畢爾包古根漢美術館
        {
            src: 'critters/birds-nest.svg',
            lon: 118.0,
            lat: 41.0,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 0.7,
            deco: true,
            landmark: true,
        }, // 中國：北京國家體育場（鳥巢）：真實位置離紫禁城只差 0.1 度，中等縮放時兩個疊在一起，往東北拉開約 1.9 度（isoK 0.7 縮小）
        {
            src: 'critters/forbidden-city.svg',
            lon: 116.4,
            lat: 39.9,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 紫禁城
        {
            src: 'critters/bosco-verticale.svg',
            lon: 9.19,
            lat: 45.4846,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 義大利：米蘭垂直森林
        {
            src: 'critters/karnak-temple.svg',
            lon: 32.6573,
            lat: 25.7188,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 埃及：卡納克神廟
        {
            src: 'critters/mesa-verde.svg',
            lon: -108.4618,
            lat: 37.1853,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 美國：梅薩維德國家公園崖居
        {
            src: 'critters/palau-milky-way.svg',
            lon: 133.2,
            lat: 6.8,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 帛琉：牛奶湖（往西拉開）
        // 暫時不顯示（使用者要求台灣先不要出現這個地標；要恢復就把下面這個物件的 // 拿掉）
        // {
        //     src: 'critters/national-palace-museum.svg',
        //     lon: 121.5,
        //     lat: 25.2,
        //     mode: 'still',
        //     face: 'F',
        //     iso: 'building',
        //     isoK: 0.512,
        //     deco: true,
        //     landmark: false,
        // }, // 台灣：國立故宮博物院：真實位置在外雙溪（121.55, 25.10），往北移一點，和 101、總統府拉開
        {
            src: 'critters/jiufen-oldstreet.svg',
            lon: 121.8445,
            lat: 25.1092,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 0.4096,
            deco: true,
            landmark: true,
        }, // 台灣：新北市瑞芳區
        {
            src: 'critters/taipei101.svg',
            lon: 121.56,
            lat: 24.73,
            mode: 'still',
            face: 'F',
            iso: 'tower',
            deco: true,
            landmark: true,
        }, // 台北 101
        { src: 'critters/yilan-traditional-arts.svg', lon: 121.83, lat: 24.69, mode: 'still', face: 'F', iso: 'building', isoK: 0.56, deco: true, landmark: true }, // 台灣：宜蘭國立傳統藝術中心（緯度比台北101更南，搬到這裡排在後面才會蓋在101上面）
        {
            src: 'critters/taiwan-presidential-office.svg',
            lon: 121.3,
            lat: 25.0,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 台灣：總統府：真實位置（121.51, 25.04）和台北 101 只差 0.05 度，台北又多了故宮、中正紀念堂，往西拉開約 0.25 度
        {
            src: 'critters/cks-memorial-hall.svg',
            lon: 121.45,
            lat: 24.78,
            mode: 'still',
            face: 'F',
            iso: 'building',
            deco: true,
            landmark: true,
        }, // 台灣：中正紀念堂：真實位置（121.52, 25.03）和總統府、101 幾乎重疊，往南移約 0.25 度
        {
            src: 'critters/sun-moon-lake.svg',
            lon: 120.91,
            lat: 23.86,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 0.66,
            deco: true,
            landmark: true,
        }, // 台灣：日月潭（真實位置；isoK 0.66 → 實際 s≈1.0，跟阿里山小火車看起來差不多大）
        {
            src: 'critters/pier-2.svg',
            lon: 120.2823,
            lat: 22.6187,
            mode: 'still',
            face: 'F',
            iso: 'building',
            isoK: 0.512,
            sea: true,
            deco: true,
            landmark: true,
        }, // 台灣：駁二藝術特區
        { src: 'critters/kaohsiung-music-center.svg', lon: 120.5, lat: 22.34, mode: 'still', face: 'F', iso: 'building', isoK: 0.56, deco: true, landmark: true }, // 台灣：高雄流行音樂中心（真實位置 120.30, 22.62 跟駁二幾乎重疊，往東拉開約 0.2 度）
        { src: 'critters/formosan-sika-deer.svg', lon: 121.3, lat: 23.9, mode: 'wander', iso: 'animal', deco: true, maxDeg: 2 }, // 台灣：梅花鹿（台灣特有亞種，原本用一般的鹿）
        {
            src: 'critters/formosan-black-bear.svg',
            lon: 121.05,
            lat: 23.25,
            mode: 'wander',
            iso: 'animal',
            isoK: 0.7,
            deco: true,
            maxDeg: 1,
        }, // 台灣：台灣黑熊：往南移到中央山脈南段，讓出日月潭的位置（isoK 0.7 縮小）
        {
            src: 'critters/carp-island.svg',
            lon: 135.9,
            lat: 6.6,
            mode: 'still',
            face: 'F',
            iso: 'nature',
            sea: true,
            deco: true,
            landmark: true,
        }, // 帛琉：星象島（Ngercheu／Carp Island，往東拉開）
    ];
    // 統一 2.5D 風格的圖示（規格見 docs/icons.html）：不各自手調 s，改用 iso 類別統一決定地圖上的大小，
    // 人物、建築、高塔、自然景觀之間的比例才會一致。以人物為 1 單位：建築約 1.6 倍、高塔與自然景觀約 1.9 倍
    const ISO_SCALE = { person: 1.6, building: 1.5, tower: 1.8, nature: 1.8, vehicle: 1.6, animal: 1.3, small: 1.0 };
    // isoK：同類別裡個別再縮放（例如太魯閣、日月潭內容佔滿整張畫布，看起來比同類大，乘上 isoK 才跟阿里山小火車差不多）
    for (const d of CRITTERS) if (d.iso) d.s = ISO_SCALE[d.iso] * (d.isoK || 1);
    // 原住民小人（natives.js）：該國主要指數漲就歡呼跳舞、跌就沮喪哭泣，平盤時散步 / 揮手 / 眨眼
    // mode 'folk'；market = 看哪個指數；ox / oy = 相對位置點的偏移（單位：小角色基準大小）；minK = 縮小到這個倍率以下就收起來
    if (window.Natives)
        CRITTERS.push(
            ...Natives.FOLK.map((f, i, all) => {
                const grp = all.filter((o) => o.market === f.market);
                return {
                    ...f,
                    folk: true,
                    mode: 'folk',
                    face: 'F',
                    minK: f.minK != null ? f.minK : 1.4,
                    first: grp[0] === f, // 同一組的第一個成員
                    grpOx: grp.reduce((a, o) => a + (o.ox || 0), 0) / grp.length, // 組中心（相對位置點）
                    grpOy: grp.reduce((a, o) => a + (o.oy || 0), 0) / grp.length,
                };
            }),
        );
    // 小人整組找空位時依序試的偏移（單位：小角色基準大小）：先原地，再由近到遠繞一圈圈
    const FOLK_SPOTS = [[0, 0]];
    for (const ring of [1.8, 3, 4.2])
        for (const a of [0, 180, 90, 270, 45, 135, 225, 315])
            FOLK_SPOTS.push([Math.cos((a * Math.PI) / 180) * ring * 1.5, Math.sin((a * Math.PI) / 180) * ring * 0.9]);
    // 國家的陸地放不下整組小人時，依序縮小再試（相對基準大小的倍率）
    const FOLK_SCALES = [1, 0.8, 0.64, 0.5, 0.4];
    // 三個人之間的間距倍率：陸地很小時往中間靠攏（1 = 原本的間距）
    const FOLK_SPREADS = [1, 0.7, 0.5, 0.35];
    const FOLK_MAX_K = 40; // 小人與地標放大到這倍率以上才收起來（其他小角色放大超過 20 倍就收起來）
    // 小人的腳要站在「自己國家」的陸地上：國家輪廓轉成 Path2D（世界座標）後用 isPointInPath 判斷，比 d3.geoContains 快很多。
    // 國家太小（例如台灣縮小時）放不下就不顯示，不會跑到海上或別的國家。投影換了（視窗大小改變）要清掉重建
    const folkLand = new Map();
    // 小人的位置快取（見 layoutMarkers 的 placeFolk）：folkGen 加一就全部重找
    const folkCache = new Map();
    let folkGen = 0,
        folkTimer = 0;
    function folkRefreshSoon() {
        clearTimeout(folkTimer);
        folkTimer = setTimeout(() => {
            folkGen++;
            scheduleLayout();
        }, 250);
    }
    const landCtx = document.createElement('canvas').getContext('2d');
    function landOf(market) {
        if (!folkLand.has(market)) {
            const m = state.bySym[market];
            const f = m && state.countries.find((d) => pad3(d.id) === pad3(m.id));
            let v = null;
            if (f) {
                const gp = d3.geoPath(projection);
                const [[x0, y0], [x1, y1]] = gp.bounds(f);
                v = { path: new Path2D(gp(f) || ''), x0, y0, x1, y1 };
            }
            folkLand.set(market, v);
        }
        return folkLand.get(market);
    }
    // 螢幕座標的點是否在 market 所屬國家的陸地上（世界有左右兩份，x 要繞回一份之內）
    function onLand(market, sx, sy) {
        const L = landOf(market);
        if (!L) return false;
        const t = state.t,
            wy = (sy - t.y) / t.k;
        let wx = (sx - t.x) / t.k;
        wx = ((wx % S0) + S0) % S0;
        if (wx < L.x0 || wx > L.x1 || wy < L.y0 || wy > L.y1) return false;
        return landCtx.isPointInPath(L.path, wx, wy);
    }
    // 找小人位置時要試幾千個點：先把國家畫到一張半解析度的點陣圖，之後每個點只是查一格像素（比 isPointInPath 快上百倍）。
    // 回傳 (螢幕 x, y) => 是否在陸地上；畫面外一律當作不是
    const folkMaskCv = document.createElement('canvas');
    const folkMaskCtx = folkMaskCv.getContext('2d', { willReadFrequently: true });
    const FOLK_MASK_SC = 0.5;
    function landMask(market, W, H) {
        const L = landOf(market);
        if (!L) return () => false;
        const w = Math.max(1, Math.ceil(W * FOLK_MASK_SC)),
            h = Math.max(1, Math.ceil(H * FOLK_MASK_SC));
        folkMaskCv.width = w; // 設定尺寸同時清空
        folkMaskCv.height = h;
        const t = state.t,
            f = FOLK_MASK_SC;
        folkMaskCtx.fillStyle = '#000';
        // 世界左右各有一份（x 繞回 S0 之內）：把畫面涵蓋到的每一份都畫上去
        const n0 = Math.floor(-t.x / t.k / S0) - 1,
            n1 = Math.floor((W - t.x) / t.k / S0) + 1;
        for (let n = n0; n <= n1; n++) {
            folkMaskCtx.setTransform(f * t.k, 0, 0, f * t.k, f * (t.x + n * S0 * t.k), f * t.y);
            folkMaskCtx.fill(L.path);
        }
        const d = folkMaskCtx.getImageData(0, 0, w, h).data;
        return (sx, sy) => {
            const ix = (sx * f) | 0,
                iy = (sy * f) | 0;
            return sx >= 0 && sy >= 0 && ix < w && iy < h && d[(iy * w + ix) * 4 + 3] > 127;
        };
    }
    // 雲：固定在地球上（經緯度），隨西風慢慢往東飄，地圖拖曳時跟著地面走
    const CLOUD_N = 20,
        CLOUD_WIND = 0.5; // 每秒往東飄幾度經度

    // 地圖上的 3D 動物（Microsoft Fluent Emoji 3D，MIT 授權，已存在 assets/animals/）
    // face：圖片裡動物面向哪邊（L 左 / R 右 / F 正面不翻轉）；gait：走路方式
    const ANIMALS = {
        '🦌': ['deer'],
        '🐕': ['dog'],
        '🐅': ['tiger'],
        '🐉': ['dragon', 'L', 'float'],
        '🐎': ['horse'],
        '🦚': ['peacock', 'F', 'bird'],
        '🦘': ['kangaroo', 'L', 'hop'],
        '🐑': ['ewe'],
        '🐆': ['leopard'],
        '🦧': ['orangutan', 'F'],
        '🐘': ['elephant', 'L', 'heavy'],
        '🐒': ['monkey'],
        '🦔': ['hedgehog'],
        '🦡': ['badger'],
        '🐓': ['rooster', 'R', 'bird'],
        '🐂': ['ox', 'L', 'heavy'],
        '🐐': ['goat'],
        '🐄': ['cow', 'L', 'heavy'],
        '🐇': ['rabbit', 'L', 'hop'],
        '🦃': ['turkey', 'L', 'bird'],
        '🐪': ['camel', 'L', 'heavy'],
        '🦏': ['rhinoceros', 'L', 'heavy'],
        '🦅': ['eagle', 'L', 'bird'],
        '🦫': ['beaver'],
        '🦜': ['toucan', 'L', 'bird', 'svg'], // 巴西：改用巨嘴鳥（比鸚鵡更具代表性的亞馬遜圖騰），素材另外放一份到 assets/animals/
        '🦎': ['axolotl', 'L', 'walk', 'svg'], // 墨西哥：改用六角恐龍（美西螈），只有墨西哥原生、比通用蜥蜴更有代表性
        '🐧': ['penguin', 'F', 'waddle'],
        '🦙': ['alpaca', 'L', 'walk', 'svg'],
    };
    const animalOf = (e) => {
        const a = ANIMALS[e];
        return a ? { src: `assets/animals/${a[0]}.${a[3] || 'png'}`, face: a[1] || 'L', gait: a[2] || 'walk' } : null;
    };
    // Windows 不會把國旗 emoji 畫成國旗（只顯示「TW」字母），所以改用 assets/flags/ 的國旗圖
    const flagCode = (e) => {
        const cps = [...(e || '')].map((c) => c.codePointAt(0) - 0x1f1e6);
        return cps.length === 2 && cps.every((c) => c >= 0 && c < 26)
            ? cps.map((c) => String.fromCharCode(97 + c)).join('')
            : null;
    };
    const flagSrc = (e) => {
        const c = flagCode(e);
        return c ? `assets/flags/${c}.png` : null;
    };
    const flagHtml = (e, cls = 'flg') => {
        const s = flagSrc(e);
        return s ? `<img class="${cls}" src="${s}" alt="">` : e;
    };

    const $ = (s) => document.querySelector(s);
    const hash = (s) => {
        let h = 0;
        for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
        return h;
    };
    const esc = (s) =>
        String(s == null ? '' : s).replace(
            /[&<>"']/g,
            (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
        );
    const pad3 = (id) => String(id == null ? '' : id).padStart(3, '0');
    const store = {
        get(k, d) {
            try {
                const v = localStorage.getItem(k);
                return v == null ? d : JSON.parse(v);
            } catch (e) {
                return d;
            }
        },
        set(k, v) {
            try {
                localStorage.setItem(k, JSON.stringify(v));
            } catch (e) {}
        },
    };

    const state = {
        cfg: null,
        maps: [],
        bars: [],
        bySym: {},
        byId: {},
        countries: [],
        quotes: {},
        econ: {}, // 經濟數據（econ.json 的 items）：代碼 → { v, prev, d, unit, ref, light?, stale? }
        tops: null, // 其它十個國家 / 地區的市值前十大公司（top10.json 的 countries）：國家代碼 → { title, cur, date, top, rows }
        fng: null, // CNN 貪婪與恐慌指數（fng.json）：{ score 0~100, rating, updated, prev: { close, week, month, year } }
        generated: null,
        demo: false,
        activeRegion: 'all',
        layer: 'stocks',
        // 冒險的玩家資金（村幣，存在 adventure.js 的進度裡，拼拼樂過關會增加）與目標資金
        adv: { cash: window.Adventure ? Adventure.coins() : 1000, goal: 10000 },
        topics: [], // markets.json 的 topics（商品 / 債券 / 利率 / 匯率 / 地緣 / 經濟數據卡片）
        landmarks: [], // 永遠留在地圖上的圖示（央行、白宮、地緣動畫）
        redUp: store.get('redUp', true),
        anim: store.get('anim', true),
        t: d3.zoomIdentity,
        rot: 0, // 多指數旗幟的輪播序號
        flash: {}, // 剛更新的報價：代碼 → { until, up }，旗幟 / 卡片用它閃一下（見 animateQuotes）
        flying: false, // 切換篩選 / 飛到某處的動畫進行中：只畫地形與國界，不排版（停下來再排）
        highlightId: null, // 點擊高亮（關閉彈窗時清除）
        hoverHighlightId: null, // hover 高亮（mouseleave 時清除）
    };

    /* ================= 時間 / 開盤狀態 ================= */
    const dtfCache = {};
    function parts(tz, d) {
        let f = dtfCache[tz];
        if (!f)
            f = dtfCache[tz] = new Intl.DateTimeFormat('en-US', {
                timeZone: tz,
                hourCycle: 'h23',
                weekday: 'short',
                hour: '2-digit',
                minute: '2-digit',
            });
        const o = {};
        for (const p of f.formatToParts(d)) o[p.type] = p.value;
        const dow = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[o.weekday];
        return { dow, min: (+o.hour % 24) * 60 + +o.minute };
    }
    const toMin = (s) => {
        const a = s.split(':');
        return +a[0] * 60 + +a[1];
    };

    function statusAt(m, d) {
        const { dow, min } = parts(m.tz, d);
        if (!(m.days || [1, 2, 3, 4, 5]).includes(dow)) return 'closed';
        const ses = m.ses.map((s) => [toMin(s[0]), toMin(s[1])]);
        for (const s of ses) if (min >= s[0] && min < s[1]) return 'open';
        if (min >= ses[0][0] && min < ses[ses.length - 1][1]) return 'break';
        return 'closed';
    }
    function marketStatus(m) {
        let s = statusAt(m, new Date());
        const q = state.quotes[m.s];
        // 理論上開盤，但資料 3 小時沒動 → 很可能是假日休市
        if (s === 'open' && q && q.t && !state.demo && Date.now() / 1000 - q.t > 3 * 3600) s = 'closed';
        return s;
    }
    // 狀態文字：開盤中 / 午休中 / 尚未開盤 / 已收盤 / 休市。
    // 「休市」只用在整天不交易的日子（週末、國定假日）；交易日開盤前是「尚未開盤」、收盤後是「已收盤」。
    // 假日沒有行事曆可查，用報價推斷：交易日已過開盤時間一陣子（留 45 分鐘給報價延遲），報價卻不是當天的 → 當作假日休市
    const dayKey = (tz, d) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d);
    function statusLabel(m) {
        const st = marketStatus(m);
        if (st === 'open') return '🟢 ' + $t('開盤中');
        if (st === 'break') return '🍱 ' + $t('午休中');
        const { dow, min } = parts(m.tz, new Date());
        const first = toMin(m.ses[0][0]);
        const q = state.quotes[m.s];
        const tradingDay = (m.days || [1, 2, 3, 4, 5]).includes(dow);
        // 理論上開盤中卻被 marketStatus 判成 closed（資料太舊）→ 假日
        const stale = statusAt(m, new Date()) === 'open';
        const noToday = q && q.t && !state.demo && min >= first + 45 && dayKey(m.tz, new Date(q.t * 1000)) !== dayKey(m.tz, new Date());
        if (!tradingDay || stale || noToday) return '😴 ' + $t('休市');
        return min < first ? '🕘 ' + $t('尚未開盤') : '🔔 ' + $t('已收盤');
    }
    const nextCache = {};
    function nextOpen(m) {
        const c = nextCache[m.s],
            now = Date.now();
        if (c && now - c.at < 300000) return c.v;
        const step = 15 * 60000;
        let t = Math.ceil(now / step) * step,
            v = null,
            prev = statusAt(m, new Date(now));
        for (let i = 0; i < 7 * 96; i++) {
            const s = statusAt(m, new Date(t));
            if (s === 'open' && prev !== 'open') {
                v = t;
                break;
            }
            prev = s;
            t += step;
        }
        nextCache[m.s] = { at: now, v };
        return v;
    }
    // 開啟網頁時是否依開盤時間自動挑區域（亞太 / 歐洲 / 美洲）。預設關閉，一律從「全球」開始；
    // 想開啟：把下面改成 true，或網址加 ?auto=1（?auto=0 強制關閉），或在 console 執行 localStorage.setItem('autoRegion', 'true')
    const AUTO_REGION_DEFAULT = false;
    function autoRegionOn() {
        const q = new URLSearchParams(location.search).get('auto');
        if (q === '1' || q === '0') return q === '1';
        try {
            const v = localStorage.getItem('autoRegion');
            if (v === 'true' || v === 'false') return v === 'true';
        } catch (e) {}
        return AUTO_REGION_DEFAULT;
    }
    // 自動挑區域時只在這三個主要區域之間挑（中東非洲市場少，需要時手動點）
    const AUTO_REGIONS = ['asia', 'europe', 'americas'];
    // 剛開盤的前 30 分鐘：行情有 15 分鐘延遲，最新一筆還是前一天收盤，會被 marketStatus 的「資料太舊」規則判成休市；
    // 挑區域時這段時間改看交易時段表，不然美股剛開盤時會被忽略
    function justOpened(m) {
        if (statusAt(m, new Date()) !== 'open') return false;
        const { min } = parts(m.tz, new Date());
        const s = m.ses.map((x) => toMin(x[0])).filter((t) => t <= min);
        return s.length > 0 && min - Math.max(...s) < 30;
    }
    const isOpenNow = (m) => marketStatus(m) === 'open' || justOpened(m);
    function pickAutoRegion() {
        // 優先順序：1) 台股開盤中 → 亞太；2) 美股開盤中 → 美洲（時段用各市場自己的時區算，夏令 / 冬令自動換算）；
        // 3) 其餘時間比較各區域「開盤中最重要的市場」權重（markets.json 的 w），歐洲約台灣下午 3~4 點到凌晨，
        //    美股收盤到亞洲開盤之間（清晨）是亞太（澳紐先開）。
        // 不用「開盤家數」：歐洲小市場多，晚上美股開盤時家數還是歐洲比較多，會一直停在歐洲
        for (const [sym, region] of [
            ['^TWII', 'asia'],
            ['^GSPC', 'americas'],
        ]) {
            const m = state.bySym[sym];
            if (m && isOpenNow(m)) return region;
        }
        const count = {},
            score = {};
        AUTO_REGIONS.forEach((r) => (count[r] = score[r] = 0));
        for (const m of state.maps)
            if (count[m.r] != null && isOpenNow(m)) {
                count[m.r]++;
                score[m.r] = Math.max(score[m.r], m.w || 0);
            }
        let best = null,
            bc = 0;
        for (const r of AUTO_REGIONS)
            if (count[r] > 0 && score[r] > bc) {
                best = r;
                bc = score[r];
            }
        if (best) return best;
        // 都休市：選最快開盤的區域
        let bt = Infinity;
        best = 'asia';
        for (const m of state.maps) {
            if (count[m.r] == null) continue;
            const t = nextOpen(m);
            if (t && t < bt) {
                bt = t;
                best = m.r;
            }
        }
        return best;
    }

    /* ================= 顏色 / 格式 ================= */
    const isRed = (pct) => pct >= 0 === state.redUp;
    const hue = (pct) => (isRed(pct) ? 4 : 142);
    // 介面改成深色遊戲面板，漲跌色要用較亮的版本才看得清楚
    // 平盤（四捨五入到小數 2 位是 0.00%）不算漲也不算跌：文字和色帶用灰色，不要被當成「上漲」上紅色
    const isFlat = (pct) => !(Math.abs(pct) >= 0.005);
    let FLAT_TEXT = THEME_TEXT.dark.flat,
        PLAIN_TEXT = THEME_TEXT.dark.plain; // 切換主題時由 applyTheme 更新
    const FLAT_BAND = '#4a5466';
    let themeText = THEME_TEXT.dark;
    const pctColor = (pct) => (isFlat(pct) ? FLAT_TEXT : isRed(pct) ? themeText.red : themeText.green);
    const bandColor = (pct) => (isFlat(pct) ? FLAT_BAND : isRed(pct) ? 'hsl(4,62%,38%)' : 'hsl(146,55%,28%)');
    // 休市的色帶仍依漲跌上色，但比開盤中暗、飽和度低，看得出已經收盤
    const closedBandColor = (pct) => (isFlat(pct) ? FLAT_BAND : isRed(pct) ? 'hsl(4,42%,31%)' : 'hsl(146,36%,24%)');
    // 文明帝國式國界，顏色和漲跌無關：全球十大市值國家（markets.json 的 g10）紅色，其他國家綠色。
    // 每個國家三層：寬而淡的光暈 + 看得清楚的國土底色（land）→ 亮色主線（line）→ 中央白色細線（edge）
    const BORDER = {
        green: { line: 'hsl(142,88%,50%)', fill: 'hsla(142,85%,50%,.26)' },
        red: { line: 'hsl(4,88%,50%)', fill: 'hsla(4,85%,50%,.26)' },
    };
    const borderOf = (id) => {
        const m = state.byId[id];
        return m && m.g10 ? BORDER.red : BORDER.green;
    };
    // 主題卡片對應的國家（國家的 ISO 數字代碼，三位數）：卡片寫了 countries 就用它（歐元區、地緣衝突雙方…），
    // 否則用卡片的國旗找同一面國旗的股市國家
    function cardCountryIds(c) {
        if (c.countries) return c.countries.map(pad3);
        const code = flagCode(c.flag),
            m = code && state.maps.find((x) => flagCode(x.flag) === code);
        return m ? [pad3(m.id)] : [];
    }
    // 要畫國界的國家：股票篩選（全球 / 亞太 / 美洲 / 歐洲 / 中東非洲）一律畫所有有股市的國家（電腦版每個篩選都列出所有股市卡片）；
    // 主題篩選（商品 / 匯率 / 地緣…）只畫該篩選所有卡片對應的國家
    function borderIds() {
        const key = state.activeRegion,
            ids = new Set();
        if (TOPICS[key]) {
            for (const c of state.topics) if (c.cat === key) cardCountryIds(c).forEach((i) => ids.add(i));
        } else {
            for (const m of state.maps) ids.add(pad3(m.id));
        }
        return ids;
    }
    // 數字格式器先建好重複使用（toLocaleString 每次呼叫都會重建一個，拖曳時每幀都要格式化好幾十個數字）
    const NUM_FMT = [0, 2].map((d) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
    const fmtN = (p, mode) => {
        if (p == null || isNaN(p)) return '--';
        const a = Math.abs(p);
        const d = mode === 'short' ? (a >= 1000 ? 0 : 2) : a >= 10000 ? 0 : 2;
        return NUM_FMT[d ? 1 : 0].format(p);
    };
    // 只在值真的改變時才寫進 DOM。d3 的 attr / style / text 每次都會寫入，值一樣也會讓瀏覽器
    // 重新計算樣式、重新排版 SVG 文字；旗幟在拖曳時每一幀都會重排，內容卻幾乎沒變
    function setQ(el, name, x) {
        if (x == null) {
            if (el.hasAttribute(name)) el.removeAttribute(name);
            return;
        }
        const s = String(x);
        if (el.getAttribute(name) !== s) el.setAttribute(name, s);
    }
    d3.selection.prototype.attrQ = function (name, v) {
        return this.each(function (d, i, g) {
            setQ(this, name, typeof v === 'function' ? v.call(this, d, i, g) : v);
        });
    };
    d3.selection.prototype.styleQ = function (name, v) {
        return this.each(function (d, i, g) {
            const x = typeof v === 'function' ? v.call(this, d, i, g) : v,
                cur = this.style.getPropertyValue(name);
            if (x == null) {
                if (cur) this.style.removeProperty(name);
                return;
            }
            const s = String(x);
            if (cur !== s) this.style.setProperty(name, s);
        });
    };
    d3.selection.prototype.textQ = function (v) {
        return this.each(function (d, i, g) {
            const x = typeof v === 'function' ? v.call(this, d, i, g) : v,
                s = x == null ? '' : String(x);
            if (this.textContent !== s) this.textContent = s;
        });
    };
    // 白色數值（股價、商品、匯率、經濟數據）的小字處理：小數部分與單位（萬、億、K、B、%、bp…）縮小，
    // 有無小數點的數字視覺上才好比較。切成「一般 / 小字」片段，小字片段包成 <tspan class="nd">（CSS 縮到 NUM_SMALL 倍）
    const NUM_SMALL = 0.72;
    const NUM_TOK = /(\.\d+)|(\d[\d,]*)|(×100M|×10K|bp| ?pts|[%KBM萬万만億亿억兆分点점])/g;
    // 景氣燈號「41分 紅燈」：分數的單位（分 / 点 / 점 / pts）之後的燈號名稱也要縮小，否則 15px 的中文字會比數字大一圈
    const SCORE_UNITS = new Set(['分', '点', '점', ' pts']);
    // 片段種類 cls：null 一般 / 'nd' 縮小且變灰 / 'nu' 只縮小（字色不變）
    // mode：不給 = 股價（指數、十大市值公司）：小數與單位都縮小變灰；
    //       true = 漲跌幅：只縮小 %、bp 和 K（不變灰），小數維持原大小；
    //       'dec' = 商品 / 匯率 / 經濟數據等其他數值：小數縮小但字色不變，單位（萬、億、K、%…）縮小變灰
    function numParts(s, mode) {
        const uo = mode === true,
            decSame = mode === 'dec';
        const out = [];
        const push = (t, cls) => {
            if (!t) return;
            const p = out[out.length - 1];
            if (p && p[1] === cls) p[0] += t;
            else out.push([t, cls]);
        };
        let last = 0,
            afterNum = false,
            m;
        NUM_TOK.lastIndex = 0;
        while ((m = NUM_TOK.exec(s))) {
            if (m.index > last) {
                push(s.slice(last, m.index), null);
                afterNum = false;
            }
            if (m[2]) {
                push(m[0], null);
                afterNum = true;
            } else if (m[1]) {
                push(m[0], uo ? null : decSame ? 'nu' : 'nd');
                afterNum = true;
            } else {
                // 單位只在緊接數字之後才縮小（避免誤傷其他文字）
                const isUnit = afterNum && (!uo || m[0] === '%' || m[0] === 'bp' || m[0] === 'K');
                push(m[0], isUnit ? (uo ? 'nu' : 'nd') : null);
                if (isUnit && SCORE_UNITS.has(m[0])) {
                    push(s.slice(NUM_TOK.lastIndex), 'nu');
                    return out;
                }
            }
            last = NUM_TOK.lastIndex;
        }
        push(s.slice(last), null);
        return out;
    }
    // 含小字片段的數值寬度（以 .rv 的字級量一般片段，小字片段按比例縮）
    function numW(s, cls = 'rv', mode) {
        let w = 0;
        for (const [t, k] of numParts(s == null ? '' : String(s), mode)) w += textWidthOf(t, cls) * (k ? NUM_SMALL : 1);
        return w;
    }
    d3.selection.prototype.numQ = function (v, mode) {
        return this.each(function (d, i, g) {
            const x = typeof v === 'function' ? v.call(this, d, i, g) : v,
                s = x == null ? '' : String(x);
            if (this._nv === s && (s === '' || this.firstChild)) return;
            this._nv = s;
            while (this.firstChild) this.removeChild(this.firstChild);
            for (const [t, k] of numParts(s, mode)) {
                if (!k) this.appendChild(document.createTextNode(t));
                else {
                    const e = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
                    e.setAttribute('class', k);
                    e.textContent = t;
                    this.appendChild(e);
                }
            }
        });
    };
    const fmtPct = (p, d = 2) => {
        const s = p.toFixed(d);
        const n = +s;
        if (n === 0) return '0.' + '0'.repeat(d) + '%';
        return (n > 0 ? '+' : n < 0 ? '' : '') + s + '%';
    };
    // 漲跌幅箭頭 + 數字，自動消除 -0.00 的負號
    const fmtChgPct = (p, d = 2) => {
        const s = Math.abs(p).toFixed(d);
        const n = +s;
        if (n === 0) return `0.${`0`.repeat(d)}%`; // 平盤：無符號無箭頭
        return `${arrow(p)}${s}%`;
    };
    const arrow = (p) => (p > 0 ? '▲' : p < 0 ? '▼' : '–');

    /* ================= 資料 ================= */
    async function fetchJSON(url) {
        // no-cache：每次都向伺服器確認，沒改過就回 304 直接用瀏覽器快取（重新載入時不用重新下載整包資料）
        const r = await fetch(url, { cache: 'no-cache' });
        if (!r.ok) throw new Error(url + ' ' + r.status);
        return r.json();
    }
    async function loadQuotes() {
        try {
            const j = await fetchJSON(DATA_BASE + 'quotes.json?_=' + Date.now());
            state.quotes = j.quotes || {};
            state.generated = j.generated || null;
            state.demo = false;
        } catch (e) {
            if (!Object.keys(state.quotes).length) {
                state.quotes = makeDemo();
                state.generated = new Date().toISOString();
                state.demo = true;
            }
        }
    }
    /* ---------- 報價更新動畫 ----------
     * 新報價進來時，價格有變的代碼會：
     * 1. 數字在 0.9 秒內從舊值滾到新值（直接改 state.quotes 裡的內插值，旗幟、卡片、概況卡都跟著動）
     * 2. 閃一下漲跌色（旗幟外框發光、數字區塊與該列底色淡出），持續約 2 秒
     * 價格沒變的完全不動，所以看到閃的就是「剛剛有更新」。 */
    const FLASH_MS = 2400,
        ROLL_MS = 900;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion:reduce)');
    // 代碼目前閃的顏色：'lvr'（紅光）/'lvg'（綠光）/null（沒在閃）。價格上漲的顏色依「紅漲綠跌 / 綠漲紅跌」設定
    function flashOf(sym) {
        const f = state.flash[sym];
        if (!f || performance.now() >= f.until) return null;
        return isRed(f.up ? 1 : -1) ? 'lvr' : 'lvg';
    }
    const setFlash = (sel, cls) => sel.classed('lvr', cls === 'lvr').classed('lvg', cls === 'lvg');
    function animateQuotes(old) {
        const target = state.quotes;
        if (!state.anim || reducedMotion.matches || document.hidden || state.demo || !old || target === old) return;
        const ch = [];
        for (const s in target) {
            const o = old[s],
                n = target[s];
            if (o && n && isFinite(o.p) && isFinite(n.p) && o.p !== n.p) ch.push([s, o, n]);
        }
        if (!ch.length) return;
        const until = performance.now() + FLASH_MS;
        for (const [s, o, n] of ch) state.flash[s] = { until, up: n.p > o.p };
        setTimeout(scheduleLayout, FLASH_MS + 50); // 閃完了，把 class 拿掉
        const cur = { ...target };
        state.quotes = cur;
        const t0 = performance.now();
        const step = (now) => {
            if (state.quotes !== cur) return; // 途中又有更新的報價進來，這一輪就放棄
            const k = Math.max(0, Math.min(1, (now - t0) / ROLL_MS)), // rAF 的時間戳可能比 t0 早一點，要夾住
                e = 1 - (1 - k) ** 3;
            const lerp = (a, b) => (a == null || b == null ? b : a + (b - a) * e);
            for (const [s, o, n] of ch) cur[s] = { ...n, p: lerp(o.p, n.p), c: lerp(o.c, n.c), pct: lerp(o.pct, n.pct) };
            if (k < 1) {
                scheduleLayout();
                requestAnimationFrame(step);
            } else {
                state.quotes = target;
                refreshView();
            }
        };
        step(t0);
        requestAnimationFrame(step);
        // 保險：畫面被節流、rAF 停住時，也一定要把數字停在最新的報價
        setTimeout(() => {
            if (state.quotes !== cur) return;
            state.quotes = target;
            refreshView();
        }, ROLL_MS + 150);
    }
    // 台股市值排行：最多每 4 分鐘讀一次（和 60 秒輪詢、切回分頁一起呼叫）。失敗就沿用上一份或 corps.js 內建的資料
    let twTopAt = 0;
    async function loadTwTop() {
        if (Date.now() - twTopAt < 240e3) return;
        twTopAt = Date.now();
        try {
            if (window.Corps) Corps.applyFeed(await fetchJSON(DATA_BASE + 'tw-top.json?_=' + Date.now()));
        } catch (e) {
            twTopAt = 0; // 失敗了，下一輪再試
        }
    }
    // 個股商標（和個股圖層共用 picks/libs/stock-logos.js，同一個 module 只會載入一次）。
    // 提示框的市值前十大公司列有商標就顯示（目前只有台股數字代號與美股代號對得上），沒有就留空位，名稱才會上下對齊
    let stockLogos = null;
    import('./picks/libs/stock-logos.js')
        .then((m) => (stockLogos = m))
        .catch((e) => console.warn('[stock-logos] 商標載入失敗，市值前十大不顯示商標：', e));
    const topLogoHtml = (sym) => {
        if (!stockLogos || !sym || !Object.prototype.hasOwnProperty.call(stockLogos.LOGOS, sym)) return '<span class="lg"></span>';
        return `<span class="lg">${stockLogos.getStockLogoSvg(sym, '', '', document.documentElement.dataset.theme !== 'light')}</span>`;
    };
    // 其它十個國家 / 地區（中日韓印英德法美加港）的市值前十大公司：iKDx-realtime 的 top10.json，最多每 4 分鐘讀一次。
    // 失敗就沿用上一份，沒有的話那一國的旗幟照舊（不會多出公司列）
    let topsAt = 0;
    async function loadTops() {
        if (Date.now() - topsAt < 240e3) return;
        topsAt = Date.now();
        try {
            const j = await fetchJSON(DATA_BASE + 'top10.json?_=' + Date.now());
            const cs = j && j.countries;
            if (!cs || typeof cs !== 'object') throw new Error('top10.json 格式不對');
            for (const c of Object.values(cs)) {
                if (!Array.isArray(c.top)) continue;
                // 旗幟的公司列用 { rk, name, price, pct }（和台股的 Corps.topList() 同一個形狀）
                c.rows = c.top.map((x) => ({ rk: x.rk, s: x.s, name: x.name, cap: x.cap, price: x.p, pct: x.pct }));
            }
            state.tops = cs;
        } catch (e) {
            topsAt = 0; // 失敗了，下一輪再試
        }
    }
    // 經濟數據：一個月才更新一次，最多每 10 分鐘讀一次。失敗就沿用上一份，沒有的話各列退回 markets.json 手寫的備用值
    let econAt = 0;
    async function loadEcon() {
        if (Date.now() - econAt < 600e3) return;
        econAt = Date.now();
        try {
            const j = await fetchJSON(DATA_BASE + 'econ.json?_=' + Date.now());
            state.econ = j.items || {};
        } catch (e) {
            econAt = 0; // 失敗了，下一輪再試
        }
    }
    // CNN 貪婪與恐慌指數：最多每 4 分鐘讀一次。失敗就沿用上一份，沒有的話情緒條顯示 --
    let fngAt = 0;
    async function loadFng() {
        if (Date.now() - fngAt < 240e3) return;
        fngAt = Date.now();
        try {
            const j = await fetchJSON(DATA_BASE + 'fng.json?_=' + Date.now());
            if (typeof j.score !== 'number' || !(j.score >= 0 && j.score <= 100)) throw new Error('fng.json 格式不對');
            state.fng = j;
        } catch (e) {
            fngAt = 0; // 失敗了，下一輪再試
        }
    }
    function makeDemo() {
        const q = {};
        for (const i of state.cfg.items) {
            const h = hash(i.s);
            const base = [3000, 8000, 15000, 25000, 500, 60][h % 6] + (h % 997);
            const pct = ((h % 700) - 330) / 100;
            const prev = base / (1 + pct / 100);
            q[i.s] = { p: base, pct, c: base - prev, prev, t: Math.floor(Date.now() / 1000) };
        }
        return q;
    }

    /* ================= 地圖 ================= */
    let svg,
        gZoom,
        gWorlds,
        gLand,
        gLine,
        gEdge,
        gDecor,
        gStars,
        gCorp,
        gFolk,
        gMk,
        gWeather, // 天氣效果（烏雲/煙火）：在動物上、旗幟下
        gBub,
        gLm,
        gGeo,
        gTopic,
        zoomB,
        projection,
        W = 0,
        H = 0,
        HM = 0; // 地圖用的高度：手機版個股 / 資產負債的導覽列浮在內容上，#stage 比較高，HM 扣掉導覽列高度，地圖才和全球市場一致
    let S0 = 1,
        viewBox = [
            [0, 0],
            [1, 1],
        ],
        maxK = 16;

    /* ---------- 上次的地形畫面快照（index.html 的 #mapSnap） ----------
       地形圖磚有 IndexedDB 磁碟快取，但重新整理時主執行緒忙著建地圖，資料庫要 2～4 秒才開得起來，
       地形常常 5～10 秒才畫完（之前只看得到深色海洋）。所以地形畫好、畫面停住後，把地形畫布縮成一張 JPEG
       存進 localStorage；下次開頁時 index.html 一載入就先把它鋪上去，等地形圖磚全部畫好再淡出。
       畫面大小或視角跟存的時候不一樣（例如換了篩選、視窗大小不同）就不用 */
    const SNAP_KEY = 'stockv.mapSnap',
        SNAP_VER = 1,
        SNAP_MAX_W = 1600, // 快照最寬幾 px（約 150～300KB）
        SNAP_REFRESH = 10 * 60000; // 同一個視角超過 10 分鐘就重存一次（晨昏線會移動）
    const mapSnap = { el: null, view: null, on: false, timer: 0, saveTimer: 0, savedKey: '', savedAt: 0 };
    const viewOf = (t) => ({ x: t.x, y: t.y, k: t.k });
    const sameView = (a, b) => !!a && !!b && Math.abs(a.x - b.x) < 1.5 && Math.abs(a.y - b.y) < 1.5 && Math.abs(a.k / b.k - 1) < 0.002;
    // init 設好第一個視角後呼叫：快照的版本、畫面大小、視角都跟現在一樣才留著，不然直接拿掉
    function checkMapSnap() {
        const el = document.getElementById('mapSnap');
        if (!el) return;
        let m = null;
        try {
            m = JSON.parse(localStorage.getItem(SNAP_KEY + '.meta') || 'null');
        } catch {}
        if (el.hidden || !m || m.v !== SNAP_VER || m.w !== W || m.h !== H || !sameView(m, state.t)) {
            el.remove();
            return;
        }
        mapSnap.el = el;
        mapSnap.view = viewOf(state.t);
        mapSnap.on = true;
        mapSnap.timer = setTimeout(() => hideMapSnap(false), 15000); // 地形一直畫不完（離線等）也不要一直蓋著
    }
    function hideMapSnap(instant) {
        if (!mapSnap.on) return;
        mapSnap.on = false;
        clearTimeout(mapSnap.timer);
        const el = mapSnap.el;
        if (instant) return el.remove();
        el.style.opacity = '0';
        setTimeout(() => el.remove(), 500);
    }
    // 每次地形重畫後呼叫。done：畫面上的圖磚是不是全部畫好了（Terrain.draw 的回傳值）
    function afterTerrainDraw(done) {
        if (mapSnap.on) {
            if (!sameView(mapSnap.view, state.t)) hideMapSnap(true); // 地圖被拖動 / 縮放：快照對不上了
            else if (done) hideMapSnap(false);
        }
        clearTimeout(mapSnap.saveTimer);
        if (done) mapSnap.saveTimer = setTimeout(saveMapSnap, 2500); // 停住 2.5 秒沒再重畫才存
    }
    function saveMapSnap() {
        if (!tctx || !W || document.hidden || mapSnap.on) return;
        const key = `${SNAP_VER}|${W}x${H}|${state.t.x.toFixed(1)}|${state.t.y.toFixed(1)}|${state.t.k.toFixed(4)}`,
            now = Date.now();
        if (key === mapSnap.savedKey && now - mapSnap.savedAt < SNAP_REFRESH) return;
        try {
            const s = Math.min(1, SNAP_MAX_W / W),
                c = document.createElement('canvas');
            c.width = Math.round(W * s);
            c.height = Math.round(H * s);
            // CPU 畫布：只在這裡把地形畫布讀回來一次（toDataURL 在 GPU 畫布上會卡住等 GPU）
            c.getContext('2d', { willReadFrequently: true }).drawImage(tctx.canvas, 0, 0, c.width, c.height);
            const url = c.toDataURL('image/jpeg', 0.72);
            localStorage.setItem(SNAP_KEY + '.img', url);
            localStorage.setItem(SNAP_KEY + '.meta', JSON.stringify({ v: SNAP_VER, w: W, h: H, ...viewOf(state.t) }));
            mapSnap.savedKey = key;
            mapSnap.savedAt = now;
        } catch {
            // 空間不足等：清掉，避免下次用到舊的
            try {
                localStorage.removeItem(SNAP_KEY + '.img');
                localStorage.removeItem(SNAP_KEY + '.meta');
            } catch {}
        }
    }
    /* ---------- GPU 行程重啟後的復原 ----------
       顯示卡驅動重設、GPU 記憶體不足時，Chrome 會重啟 GPU 行程：所有用 GPU 的畫布（地形、雲、極光、海面 WebGL，
       以及記憶體裡的地形圖磚、雲朵貼圖）內容都會被清空。瀏覽器會自動把畫布「接回來」（contextrestored），
       但內容是空的：地形整片變成白 / 黑底，而且之後重畫也一樣是空的（畫上去的圖磚本身就是空的）。
       console 會出現「WebGL: CONTEXT_LOST_WEBGL」。這裡在地形畫布接回來時，把這些快取全部重做一次 */
    let gpuLostTimer = 0;
    function watchGpuLoss(cv) {
        cv.addEventListener('contextlost', () => {
            Dbg.ev('GPU：地形畫布 contextlost');
            Dbg.ui('terrain contextlost');
            clearTimeout(gpuLostTimer);
            gpuLostTimer = setTimeout(recoverGpu, 4000); // 保險：一直沒收到 contextrestored 也重做一次
        });
        cv.addEventListener('contextrestored', () => {
            Dbg.ev('GPU：地形畫布 contextrestored');
            Dbg.ui('terrain contextrestored');
            clearTimeout(gpuLostTimer);
            recoverGpu();
        });
    }
    function recoverGpu() {
        clearTimeout(gpuLostTimer);
        Dbg.ev('GPU：重建地形圖磚與特效貼圖');
        hideMapSnap(true);
        if (window.Terrain && Terrain.reset) Terrain.reset();
        if (AURORA.sprites) AURORA.sprites = auroraSprites();
        AURORA.drawn = false;
        _biolumSprite = null;
        _cloudSprite = null;
        if (rebuildCloudSprites) rebuildCloudSprites(0);
        const dc = $('#diceCanvas');
        if (dc && !diceRolling) drawDice(dc, diceSpinX, diceSpinY);
        fxLastT = null; // 下一幀當成地圖移動過：雲、天氣、極光都立刻重畫
        scheduleTerrain();
    }
    /* ---------- 遊戲風地形（實作在 terrain.js） ---------- */
    let tctx = null,
        dpr = 1,
        terrainRaf = 0;
    function scheduleTerrain() {
        if (!terrainRaf) terrainRaf = requestAnimationFrame(drawTerrain);
    }
    function drawTerrain() {
        terrainRaf = 0;
        if (tctx && W) {
            Dbg.at('terrain.draw');
            const done = Terrain.draw(tctx, state.t, S0, W, H, dpr);
            afterTerrainDraw(done);
            // 海面特效的陸海遮罩要在蓋夜色之前取（夜色會把海水的藍色洗掉）
            Dbg.at('terrain.seaSnapshot');
            if (window.Sea) Sea.snapshot(tctx.canvas);
            Dbg.at('terrain.night');
            drawNight();
            Dbg.at('terrain.sea');
            drawSea(0, true);
            Dbg.at('idle（地形重畫完）');
        }
    }

    /* ---------- 海面特效（sea.js）：海浪、波光、焦散、水下生物、船的水波 ----------
       sync：地形剛重畫（平移 / 縮放），同一幀立刻跟著畫，不然會跟地圖脫節；
       其餘由主迴圈以 fxFps 節流。動畫關閉 / 系統要求減少動態時只在地圖移動時畫靜態的一張 */
    const SEA = { t: 0, acc: 0 };
    function drawSea(dt, sync) {
        if (FX_OFF.has('sea')) return;
        if (!window.Sea || !Sea.ready() || !W || !projection) return;
        const live = state.anim && !reduceMotion.matches;
        let step = 0;
        if (!sync) {
            if (!live) return;
            SEA.acc += dt;
            if (SEA.acc < 1 / fxFps() - 0.004) return;
            step = Math.min(0.2, SEA.acc);
            SEA.acc = 0;
            SEA.t += step;
        }
        const { sunLon, decl } = sunParams();
        Sea.render({ t: state.t, S0, time: SEA.t, dt: step, sunLon, decl, wakes: seaWakes() });
    }
    // 海上的小角色（船、鯨魚、海豚…）本來會拖出尾流 / 停著冒漣漪；
    // 斜俯視角下水波方向、位置都難對齊，整體效果不好，統一關閉，船就只是船
    function seaWakes() {
        return [];
    }

    /* ---------- 遊戲風元件用的 SVG 定義 ---------- */
    function buildDefs() {
        const defs = svg.insert('defs', ':first-child');
        // 動物腳下的柔和接地陰影（不用外框，讓動物像站在地形上而不是貼紙）
        defs.append('filter')
            .attr('id', 'soft')
            .attr('x', '-50%')
            .attr('y', '-100%')
            .attr('width', '200%')
            .attr('height', '300%')
            .append('feGaussianBlur')
            .attr('stdDeviation', 1.4);
        // 動物本體的投影：和地形光影同方向（光從左上來，影子落在右下）
        defs.append('filter')
            .attr('id', 'cast')
            .attr('x', '-30%')
            .attr('y', '-30%')
            .attr('width', '170%')
            .attr('height', '170%')
            .append('feDropShadow')
            .attr('dx', 1.6)
            .attr('dy', 1.2)
            .attr('stdDeviation', 0.9)
            .attr('flood-color', '#14210c')
            .attr('flood-opacity', 0.45);
        // 貼地陰影 / 水波：用放射漸層做出柔邊，取代原本的 feGaussianBlur 濾鏡（url(#soft)）。
        // 影子每幀都在縮放，濾鏡沒辦法快取，約 100 個影子每幀都要各跑一次模糊；漸層填色只是普通的上色，幾乎不花 GPU
        const soft = (id, col) => {
            const rg = defs.append('radialGradient').attr('id', id);
            rg.append('stop').attr('offset', '0%').attr('stop-color', col).attr('stop-opacity', 1);
            rg.append('stop').attr('offset', '55%').attr('stop-color', col).attr('stop-opacity', 0.85);
            rg.append('stop').attr('offset', '100%').attr('stop-color', col).attr('stop-opacity', 0);
        };
        soft('softShadow', '#0f1a08');
        soft('softShadowSea', '#010811'); // 船在水面上的影子：偏藍的深色，疊在海面上才自然
        soft('softWake', '#e8f6ff');
        // 旗幟底色（深藍漸層）
        const grad = (id, a, b) => {
            const lg = defs.append('linearGradient').attr('id', id).attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 1);
            lg.append('stop').attr('offset', '0%').attr('stop-color', a);
            lg.append('stop').attr('offset', '100%').attr('stop-color', b);
        };
        grad('bannerBg', '#2c4570', '#14223a');
        grad('bannerOff', '#3c4659', '#222a38');
        // 國名：奶油白到琥珀金的漸層，呼應旗幟的金色邊框
        grad('nameGold', '#fffbe8', '#ffc247');
        // 夜晚城市燈光發光暈：城市旗幟在夜側時散發溫暖橘黃光
        const glow = defs
            .append('filter')
            .attr('id', 'cityGlow')
            .attr('x', '-40%')
            .attr('y', '-40%')
            .attr('width', '180%')
            .attr('height', '180%');
        glow.append('feGaussianBlur').attr('stdDeviation', 4).attr('result', 'blur');
        const glowMerge = glow.append('feMerge');
        glowMerge.append('feMergeNode').attr('in', 'blur');
        glowMerge.append('feMergeNode').attr('in', 'SourceGraphic');
    }

    /* ---------- 動物自然走動 ---------- */
    const walkers = new Map();
    // 各種走路方式：step 步頻、bob 上下起伏（相對身高）、rock 左右搖晃角度、speed 移動速度（身高 / 秒）
    const GAITS = {
        walk: { step: 10, bob: 0.045, rock: 2.5, speed: 0.55 },
        heavy: { step: 6.5, bob: 0.03, rock: 1.8, speed: 0.38 },
        hop: { step: 7, bob: 0.32, rock: 0, speed: 0.85 },
        bird: { step: 13, bob: 0.06, rock: 4, speed: 0.45 },
        waddle: { step: 8, bob: 0.025, rock: 9, speed: 0.3 },
        float: { step: 5, bob: 0, rock: 2, speed: 0.5, float: true },
    };
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)'); // 系統要求減少動態時，動物就待在原地
    let walkRaf = 0,
        walkWakeT = 0, // 個股圖層停掉主迴圈後，下一個整分鐘叫醒它更新晨昏線的計時器
        walkLast = 0,
        walkT = performance.now() / 1000; // 主迴圈的動畫時間（秒）；個股圖層時停住不前進
    // 效能：PC 高更新率螢幕（120/144Hz）上主迴圈會跟著跑到 144fps，每幀都重畫全螢幕的雲/煙火 canvas，
    // 跟同時開著的 YouTube 搶 GPU（Chrome 所有視窗共用同一個 GPU 行程，內顯尤其明顯）。
    // 這裡設上限：視窗有焦點時最多 20fps，沒焦點（例如在旁邊看影片）降到 12fps；
    // 遊戲模式全畫面每幀在內顯上約要 7~18ms 的 GPU 光柵化，60fps 時會把 GPU 吃滿。
    // 地圖平移 / 縮放不受這個上限影響（由 d3-zoom 事件直接重畫）。
    // 特效（雲、極光、藍眼淚、煙火、烏雲）再各自節流（見 fxFps），CSS 動畫也跟著這個迴圈走（見 stepCssAnims）
    let winFocused = document.hasFocus();
    window.addEventListener('focus', () => (winFocused = true));
    window.addEventListener('blur', () => (winFocused = false));
    // 2026-12 從 30 / 15 降到 20 / 12：headless 量測平常放著不動時，主執行緒和 GPU 程序都約 100% 忙碌，
    // 其中 JS 只佔約 15%，其餘是每一幀的樣式重算、排版、重畫與 GPU 光柵化，大致跟幀數成正比
    const loopFps = () => (winFocused ? 20 : 12);
    const fxFps = () => (winFocused ? 20 : 10);
    // 特效 canvas 本來就是柔邊 sprite，不需要用到 3 倍 DPR，最多 1.5 倍就看不出差別，像素量少很多
    const fxDpr = () => Math.min(dpr, 1.5);

    // 小角色 / 地標 / 動物的外部 SVG 圖檔裡有大量 SMIL 動畫（<animate> 等），瀏覽器會照螢幕更新率去算，
    // 程式這邊沒辦法暫停 <image> 裡的動畫。而且向量 SVG 圖片只要所在的圖塊被弄髒（旁邊的動物走一步），
    // GPU 就要整張重新光柵化一次：遊戲模式全畫面約 100 張圖、每張都是向量，實測每幀要 60~160ms 的 GPU 時間，
    // 會把整個瀏覽器共用的 GPU 行程塞滿，同時開著的 YouTube 就跟著卡。
    // 所以大部分圖改用「點陣快照」：在瀏覽器裡解析 SVG，把每個動畫固定在 t=0 的值、拿掉動畫元素，
    // 再畫到 canvas 存成 PNG Blob URL（畫點陣圖只是貼一張貼圖，便宜很多）。
    // 只有離畫面中心最近的 LIVE_MAX 張有動畫的圖保留動畫（見 assignLive）：那幾張的 SVG 內容放進 #map 的 <defs>
    // 做成 <symbol>，用 <use> 疊在 <image> 上顯示。因為是 #map 自己的 SMIL 動畫，可以用 pauseAnimations() 停住、
    // 再由主迴圈以 LIVE_FPS 呼叫 setCurrentTime() 推進——外部 <image> 裡的 SMIL 做不到，只能跟著螢幕更新率播。
    // 視窗沒焦點、動畫關閉、或系統要求減少動態時，全部都用快照
    const animImgs = new Set(); // 所有用 setAnimHref 設過 href 的 <image>
    const LIVE_MAX = 8; // 同時保留 SMIL 動畫的圖最多幾張（其餘用靜態快照）；調大動畫比較多，但每多一張 GPU 負擔就多一點
    let stillMode = false;
    // 分頁在背景（document.hidden），或剛切回來、還在等 TAB_RESUME_DELAY 才恢復動畫
    let tabAway = document.hidden;
    const wantStill = () => tabAway || !winFocused || !state.anim || reduceMotion.matches;
    function freezeSmil(doc) {
        const atZero = (a) =>
            (a.getAttribute('begin') || '0s').split(';').some((b) => /^\s*-?0*(\.0*)?(s|ms)?\s*$/.test(b) || /^\s*-/.test(b));
        for (const a of [...doc.querySelectorAll('animate,animateTransform,animateMotion,animateColor,set')]) {
            const ref = (a.getAttribute('href') || a.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '').replace(
                /^#/,
                '',
            );
            const tg = ref ? doc.getElementById(ref) : a.parentElement;
            const vals = a.getAttribute('values');
            const v =
                a.localName === 'set' ? a.getAttribute('to') : vals != null ? vals.split(';')[0].trim() : a.getAttribute('from');
            a.remove();
            if (!tg || v == null || !atZero(a)) continue; // 延遲開始的動畫在 t=0 時就是元素原本的樣子
            if (a.localName === 'animateTransform') {
                const tr = `${a.getAttribute('type') || 'translate'}(${v})`;
                const cur = tg.getAttribute('transform');
                tg.setAttribute('transform', a.getAttribute('additive') === 'sum' && cur ? `${cur} ${tr}` : tr);
            } else if (a.localName === 'animateMotion') {
                const p = (vals != null || a.hasAttribute('from') ? v : a.getAttribute('path') || '').match(
                    /-?[\d.]+(?:e-?\d+)?/gi,
                );
                if (p && p.length >= 2)
                    tg.setAttribute('transform', `translate(${p[0]},${p[1]}) ${tg.getAttribute('transform') || ''}`.trim());
            } else {
                const name = a.getAttribute('attributeName');
                if (!name) continue;
                if (tg.style && tg.style.getPropertyValue(name)) tg.style.setProperty(name, v);
                else tg.setAttribute(name, v);
            }
        }
    }
    // 載入順序：快照的製作（下載 SVG、解析、畫成點陣圖）不能跟地形圖磚搶資源。
    // 一開始就把 300 張圖一起丟下去做，地形圖磚從 IndexedDB 讀出來的時間會從約 1 秒拖到 5~9 秒，
    // 重新整理時畫面會先黑一大段。所以排進佇列：等地形這一波圖磚畫完（約 0.4 秒沒有新圖磚）才開始，
    // 同時最多做 ASSET_JOBS 張。還沒做好的圖先用原始 SVG 顯示，畫面跟沒優化前一樣
    const assetQ = [],
        assetQHi = []; // assetQHi：點陣圖（畫面上看得到的圖才會要求），比解析 SVG 優先
    let assetBusy = 0,
        assetTimer = 0,
        lastTileAt = 0;
    const assetStartAt = performance.now();
    const ASSET_JOBS = 4;
    function noteTerrainTile() {
        lastTileAt = performance.now();
    }
    let assetOpen = false;
    function assetGateOpen() {
        if (assetOpen) return true;
        const now = performance.now();
        // 只擋第一波：地形一直沒好（例如離線）也不要永遠等。之後拖曳 / 縮放載入新圖磚就不再暫停，
        // 不然地形一直有圖磚進來時，快照會做得很慢
        assetOpen = now - assetStartAt > 8000 || (lastTileAt > 0 && now - lastTileAt > 400);
        return assetOpen;
    }
    // assetQLo：畫面外 / 收起來的圖（還沒量過大小）的 SVG 解析，只換成凍結版用，不急。
    // 一次只做一張、而且只在瀏覽器閒置時做，不跟地形圖磚、畫面上的圖搶主執行緒（約 345 張，一起排進一般佇列時，
    // 重新整理後地形要 5～10 秒才畫完）
    const assetQLo = [];
    let assetLoBusy = false,
        assetLoWait = false;
    function queueAsset(job, hi) {
        (hi === 'lo' ? assetQLo : hi ? assetQHi : assetQ).push(job);
        pumpAssets();
    }
    function runAsset(job, done) {
        Promise.resolve()
            .then(job)
            .catch(() => {})
            .then(done);
    }
    function pumpAssets() {
        if (!assetGateOpen()) {
            if (!assetTimer) assetTimer = setTimeout(() => ((assetTimer = 0), pumpAssets()), 200);
            return;
        }
        while (assetBusy < ASSET_JOBS && (assetQHi.length || assetQ.length)) {
            const job = assetQHi.length ? assetQHi.shift() : assetQ.shift();
            assetBusy++;
            runAsset(job, () => {
                assetBusy--;
                pumpAssets();
            });
        }
        if (!assetQLo.length || assetLoBusy || assetLoWait || assetBusy || assetQHi.length || assetQ.length) return;
        assetLoWait = true;
        const idle = window.requestIdleCallback || ((f) => setTimeout(f, 50));
        idle(
            () => {
                assetLoWait = false;
                if (assetBusy || assetQHi.length || assetQ.length || !assetQLo.length) return pumpAssets();
                assetLoBusy = true;
                runAsset(assetQLo.shift(), () => {
                    assetLoBusy = false;
                    pumpAssets();
                });
            },
            { timeout: 150 }, // 一直不閒置時最多等 0.15 秒：約 350 個檔案最慢約 1 分鐘做完（還沒做完的圖先不放圖片，見 hrefFor）
        );
    }
    // 每張 SVG 解析一次：有沒有動畫、長寬比、凍結版 SVG（data: URL，不另外建 Blob）；建好之前是 Promise
    const svgMeta = new Map();
    const svgLoJobs = new Map(); // 排在 assetQLo 還沒開始的解析工作：url → job（畫面上的圖要用時改排到一般佇列）
    // lo：只是畫面外的圖要用（排到最低優先）
    function svgInfo(url, lo) {
        const got = svgMeta.get(url);
        if (got && !(got instanceof Promise)) return got;
        if (got && !lo && svgLoJobs.has(url)) {
            const job = svgLoJobs.get(url),
                i = assetQLo.indexOf(job);
            svgLoJobs.delete(url);
            if (i >= 0) {
                assetQLo.splice(i, 1);
                queueAsset(job);
            }
        }
        if (!got)
            svgMeta.set(
                url,
                new Promise((res) => {
                    const job = () => (
                        svgLoJobs.delete(url),
                        fetch(url)
                            .then((r) => r.text())
                            .then((txt) => {
                                const doc = new DOMParser().parseFromString(txt, 'image/svg+xml');
                                if (doc.querySelector('parsererror')) return null;
                                const root = doc.documentElement;
                                const vb = (root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
                                const w = vb.length === 4 && vb[2] > 0 ? vb[2] : parseFloat(root.getAttribute('width')) || 1,
                                    h = vb.length === 4 && vb[3] > 0 ? vb[3] : parseFloat(root.getAttribute('height')) || 1;
                                const anim = !!doc.querySelector('animate,animateTransform,animateMotion,animateColor,set');
                                const src = anim ? txt : null; // 保留動畫版原文，挑中保留動畫時做成 <symbol>（見 liveSymbol）
                                freezeSmil(doc);
                                // 畫到 canvas 時需要明確的寬高，不然有些瀏覽器會用預設的 300×150
                                root.setAttribute('width', w);
                                root.setAttribute('height', h);
                                const still =
                                    'data:image/svg+xml;charset=utf-8,' +
                                    encodeURIComponent(new XMLSerializer().serializeToString(doc));
                                return { anim, ar: w / h, still, bmp: new Map(), src, sym: null };
                            })
                            .catch(() => null)
                            .then((info) => {
                                svgMeta.set(url, info);
                                res();
                                refreshHrefs(url);
                            })
                    );
                    if (lo) svgLoJobs.set(url, job);
                    queueAsset(job, lo ? 'lo' : false);
                }),
            );
        return null;
    }
    // 凍結版畫成 px×px 的點陣圖（對齊方式同 <image> 的 xMidYMax meet），PNG Blob URL；建好之前是 Promise
    // ---------- Blob 快照 LRU ----------
    // 每張 SVG 會按畫面大小做 64/128/256/512 四種尺寸的快照，存成 blob: URL。
    // 地圖縮放一次就有一批圖切到新尺寸，舊的 blob 如果不 revoke，Chrome 的 GPU 記憶體會一直漲
    // （144Hz + 內顯 + 數百張 SVG 時尤其明顯：合成器把每張都當 layer 留著），一段時間後 GPU 行程會凍住整個分頁。
    // 這裡設全域上限 BMP_LRU_MAX，超過就把最久沒用到的 blob revoke 掉。只動 blob: URL，data:/http: 的 info.still 不碰。
    const BMP_LRU_MAX = 150; // 2026-12-06 從 300 降到 150（GPU 行程在 Intel 內顯上反覆當掉，先減少貼圖記憶體）
    const bmpLru = new Map(); // 鍵：`${url}|${px}`；值：{ info, px, url }；Map 的插入順序就是 LRU 順序
    function touchBmp(key) {
        const v = bmpLru.get(key);
        if (v) {
            bmpLru.delete(key);
            bmpLru.set(key, v);
        }
    }
    function registerBmp(url, info, px, blobUrl) {
        const key = `${url}|${px}`;
        bmpLru.set(key, { info, px, url, blobUrl });
        while (bmpLru.size > BMP_LRU_MAX) {
            const oldestKey = bmpLru.keys().next().value;
            const v = bmpLru.get(oldestKey);
            bmpLru.delete(oldestKey);
            // 淘汰：釋放 blob、把對應 info.bmp 的 entry 刪掉，下次用到時會重建
            if (v && v.blobUrl && v.blobUrl.startsWith('blob:')) {
                try {
                    URL.revokeObjectURL(v.blobUrl);
                } catch (e) {
                    // revoke 失敗沒救：不影響功能，但至少記一下
                    console.warn('revokeObjectURL failed for', v.blobUrl, e);
                }
            }
            if (v && v.info && v.info.bmp) v.info.bmp.delete(v.px);
        }
    }
    function bitmapOf(url, info, px) {
        const got = info.bmp.get(px);
        if (typeof got === 'string') {
            touchBmp(`${url}|${px}`);
            return got;
        }
        if (!got)
            info.bmp.set(
                px,
                new Promise((res) =>
                    queueAsset(async () => {
                        const fin = (u) => {
                            const stored = u || info.still; // 畫不出來就用凍結版 SVG
                            info.bmp.set(px, stored);
                            // 只有真的新建的 blob: URL 才進 LRU；info.still 是 data: URL 不用管
                            if (u && typeof u === 'string' && u.startsWith('blob:')) {
                                registerBmp(url, info, px, u);
                            }
                            res();
                            refreshHrefs(url);
                        };
                        try {
                            const im = new Image();
                            im.src = info.still;
                            const decoding = im.decode();
                            Dbg.at('idle（等快照 decode）');
                            await decoding;
                            Dbg.at('bitmap.draw');
                            const c = document.createElement('canvas');
                            c.width = c.height = px;
                            const dw = info.ar >= 1 ? px : px * info.ar,
                                dh = info.ar >= 1 ? px / info.ar : px;
                            // willReadFrequently：用 CPU 畫布。GPU 畫布的 toBlob 要把像素從 GPU 讀回來，每次都會卡住主執行緒等 GPU
                            //（實測 100 張就花掉 3 秒以上），CPU 畫布直接編碼就好
                            c.getContext('2d', { willReadFrequently: true }).drawImage(im, (px - dw) / 2, px - dh, dw, dh);
                            // toBlob 的 PNG 編碼瀏覽器會排到閒置時間才做，常常要等約 1 秒；
                            // 這段等待不佔佇列名額（job 先結束），不然一秒只能換好幾張圖
                            c.toBlob((blob) => {
                                Dbg.at('bitmap.blob');
                                fin(blob && URL.createObjectURL(blob));
                                Dbg.at('idle（快照換好）');
                            }, 'image/png');
                            Dbg.at('idle（等快照 toBlob）');
                        } catch {
                            fin(null);
                        }
                    }, true),
                ),
            );
        return null;
    }
    const SVGNS = 'http://www.w3.org/2000/svg';
    const LIVE_FPS = 10; // 保留動畫的圖每秒推進幾次（主迴圈 20fps，每兩幀推進一次）
    const liveImgs = new Set(); // 目前疊著 <use> 播動畫的 <image>
    let liveSeq = 0,
        smilT = 0,
        smilAcc = 0;
    const symInfo = new Map(); // <symbol> 的 id → 它對應的 svgInfo（沒人用時要整個移除，見 assignLive 最後）
    // 把動畫版 SVG 的內容做成 #map <defs> 裡的 <symbol>（每個檔案只做一次），id 全部加前綴避免和其他圖衝突
    function liveSymbol(info) {
        if (info.sym) return info.sym;
        const defs = svg && svg.select('defs').node();
        if (!defs || !info.src) return null;
        const doc = new DOMParser().parseFromString(info.src, 'image/svg+xml');
        const root = doc.documentElement,
            P = `lv${++liveSeq}-`;
        for (const e of doc.querySelectorAll('[id]')) e.id = P + e.id;
        for (const e of doc.querySelectorAll('*'))
            for (const at of [...e.attributes]) {
                if (at.value.includes('url(#')) e.setAttribute(at.name, at.value.replace(/url\(#/g, 'url(#' + P));
                if ((at.localName === 'href' || at.name === 'xlink:href') && at.value[0] === '#')
                    e.setAttribute(at.name, '#' + P + at.value.slice(1));
            }
        const sym = document.createElementNS(SVGNS, 'symbol');
        sym.id = P + 'sym';
        if (root.getAttribute('viewBox')) sym.setAttribute('viewBox', root.getAttribute('viewBox'));
        sym.setAttribute('preserveAspectRatio', 'xMidYMax meet');
        sym.setAttribute('overflow', 'visible');
        for (const c of [...root.childNodes]) sym.appendChild(document.importNode(c, true));
        defs.appendChild(sym);
        symInfo.set(sym.id, info);
        return (info.sym = '#' + sym.id);
    }
    function setLive(img, sym) {
        if (!sym) {
            if (img._use) {
                img._use.remove();
                img._use = null;
                img.style.visibility = '';
            }
            liveImgs.delete(img);
            return;
        }
        if (!img._use) {
            img._use = document.createElementNS(SVGNS, 'use');
            img.after(img._use);
            img.style.visibility = 'hidden'; // 底下的快照不畫（滑鼠事件改由 <use> 接，一樣會冒泡到外層的 g）
        }
        if (img._use.getAttribute('href') !== sym) img._use.setAttribute('href', sym);
        liveImgs.add(img);
        syncLive(img);
    }
    // <use> 的位置 / 大小跟著底下的 <image>（排版會改 image 的 x/y/width/height）
    function syncLive(img) {
        const u = img._use;
        for (const a of ['x', 'y', 'width', 'height']) {
            const v = img.getAttribute(a);
            if (u.getAttribute(a) !== v) v == null ? u.removeAttribute(a) : u.setAttribute(a, v);
        }
    }
    // 主迴圈每次 tick 呼叫：同步 <use> 位置，並以 LIVE_FPS 推進 #map 的 SMIL 時間
    function stepLive(dt) {
        if (FX_OFF.has('live')) return;
        if (!liveImgs.size || stillMode) return;
        for (const img of liveImgs) syncLive(img);
        smilT += dt;
        smilAcc += dt;
        if (smilAcc < 1 / LIVE_FPS - 0.004) return;
        smilAcc = 0;
        svg.node().setCurrentTime(smilT);
    }
    function hrefFor(img, url) {
        if (!/\.svg$/i.test(url)) return url;
        // 還沒量過大小（剛建立、或一直在畫面外 / 被收起來）：等 assignLive 量到它在畫面上才做快照。
        // 這段期間不能留著原始 SVG：含 SMIL 動畫的外部 SVG <image> 就算在 display:none 的圖層裡（實測約 345 張），
        // 切 tab 回來時也會讓 Chrome 主執行緒卡死（headless 重現：原本約一半機率卡住，不載原始 SVG 就不會）。
        // 解析好之後一律換成凍結版（沒有動畫），不分凍結模式，避免每次失焦 / 取得焦點都重新換一次圖
        // 2026-12-06：GPU 行程重啟（console 出現 CONTEXT_LOST_WEBGL）時，頁面上留著原始 SVG 一樣會讓主執行緒卡死
        //（headless 重現：載入 25 秒時還有約 380 張原始 SVG，GPU 重啟後每次都卡死；把它們藏起來就不會）。
        // 所以還沒解析完的圖先不放圖片（這些圖本來就在畫面外 / 收起來的圖層裡，看不到），解析完才放凍結版
        if (img._px == null) {
            const info = svgInfo(url, true); // 最低優先：閒置時才解析（見 assetQLo）
            if (!info) return ''; // 還在解析：解析完 refreshHrefs 會補上
            return info.anim ? info.still : url;
        }
        const info = svgInfo(url);
        if (!info) return url; // 還在解析（或解析失敗）：先用原檔
        return bitmapOf(url, info, img._px || 128) || (info.anim ? info.still : url);
    }
    function refreshHrefs(url) {
        for (const img of animImgs) if (img._src === url && img.isConnected && img.hasAttribute('href')) setAnimHref(img, url);
    }
    // 這張原始 SVG 有（或還不知道有沒有）SMIL 動畫
    function rawMaySmil(url) {
        if (!/\.svg$/i.test(url)) return false;
        const info = svgMeta.get(url);
        return !info || info instanceof Promise || info.anim;
    }
    function setAnimHref(img, url) {
        img._src = url;
        animImgs.add(img);
        let href = hrefFor(img, url);
        // 分頁在背景時，含 SMIL 的原始 SVG 一張都不留（先拿掉圖片，切回來 TAB_RESUME_DELAY 後再補回）：
        // 背景期間留著這種圖，切回來時 Chrome 主執行緒會卡死。剛開頁、凍結版還沒解析完的那段時間才會遇到
        if (tabAway && href === url && rawMaySmil(url)) href = '';
        if (img.getAttribute('href') !== href) img.setAttribute('href', href);
        const info = /\.svg$/i.test(url) ? svgMeta.get(url) : null;
        const live = !!(info && !(info instanceof Promise) && info.anim && img._live && !stillMode);
        setLive(img, live ? liveSymbol(info) : null);
    }
    // 依畫面上的大小決定點陣圖解析度（64/128/256/512 px），並挑出離畫面中心最近的 LIVE_MAX 張有動畫的圖保留動畫。
    // 會用到 getBoundingClientRect，所以排版完後延遲一下再跑，不在每幀做
    let liveTimer = 0;
    function scheduleLive() {
        clearTimeout(liveTimer);
        liveTimer = setTimeout(assignLive, 200);
    }
    function assignLive() {
        const st = $('#stage');
        if (!st) return;
        Dbg.at('assignLive');
        const sr = st.getBoundingClientRect(),
            cx = sr.left + sr.width / 2,
            cy = sr.top + sr.height / 2,
            pr = window.devicePixelRatio || 1;
        const vis = [],
            rest = [];
        for (const img of animImgs) {
            if (!img.isConnected) {
                animImgs.delete(img);
                continue;
            }
            img._nlive = false;
            img._npx = img._px;
            if (!img.hasAttribute('href')) continue;
            const r = img.getBoundingClientRect();
            const on = r.width > 0 && r.right > sr.left && r.left < sr.right && r.bottom > sr.top && r.top < sr.bottom;
            if (!on) {
                rest.push(img); // 畫面外的不做快照（不在畫面上就不用光柵化），維持原本的解析度設定
                continue;
            }
            const need = r.width * pr;
            img._npx = need <= 64 ? 64 : need <= 128 ? 128 : 256; // 最大 256px（原本 512）：放大到很大時稍糊，但每張貼圖少 3/4 記憶體
            vis.push([Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy), img]);
        }
        // 離畫面中心近的先處理：快照佇列照這個順序排，中間的圖最先換好
        vis.sort((a, b) => a[0] - b[0]);
        let nLive = 0;
        for (const [, img] of vis) {
            if (nLive >= LIVE_MAX) break;
            const info = svgMeta.get(img._src);
            if (!info || info instanceof Promise || info.anim) {
                img._nlive = true;
                nLive++;
            }
        }
        for (const img of [...vis.map((v) => v[1]), ...rest]) {
            if (img._px === img._npx && img._live === img._nlive) continue;
            img._px = img._npx;
            img._live = img._nlive;
            if (img.hasAttribute('href')) setAnimHref(img, img._src);
        }
        // 保底：不在這一輪名單裡的（圖被拔掉 href、已不在 DOM、或排在 LIVE_MAX 之外）一律卸掉 <use>，
        // 讓同時播放的 SMIL 動畫張數不會超過 LIVE_MAX
        for (const img of [...liveImgs]) if (!img.isConnected || !img.hasAttribute('href') || !img._nlive) setLive(img, null);
        // <symbol> 裡的 <animate> 就算沒有 <use> 在畫，#map 的 SMIL 時間軸每次推進（setCurrentTime）還是會全部算一遍，
        // 做過的 <symbol> 又一直留著，一段時間後會累積上百個動畫元素。這裡把目前沒人用的 <symbol> 整個移掉（下次要用再重做）
        const usedSym = new Set([...liveImgs].map((img) => img._use && img._use.getAttribute('href')));
        for (const [id, info] of symInfo) {
            if (usedSym.has('#' + id)) continue;
            const node = document.getElementById(id);
            if (node) node.remove();
            info.sym = null;
            symInfo.delete(id);
        }
        Dbg.at('idle（assignLive 完）');
    }
    function applyStill() {
        const want = wantStill();
        document.body.classList.toggle('lowfx', !winFocused);
        if (want === stillMode) return;
        stillMode = want;
        Dbg.ev(`applyStill ${stillMode ? '換成靜態' : '換回動畫'}：開始（${animImgs.size} 張）`);
        // 被收起來（href 拔掉）的不要補回去，等它顯示時再由 setAnimHref 處理
        for (const img of animImgs) if (img.isConnected && img.hasAttribute('href')) setAnimHref(img, img._src);
        if (!stillMode) scheduleLive();
        Dbg.ev('applyStill：結束');
    }
    window.addEventListener('focus', applyStill);
    window.addEventListener('blur', applyStill);
    // 切 tab 回來會卡住的對策：根因是含 SMIL 動畫的外部 SVG <image>（見 hrefFor、setAnimHref 的說明）。
    // 分頁一進背景就把圖示換成靜態版本、拿掉保留動畫的 <use>，還沒解析完的原始 SVG 先拿掉圖片；
    // 切回來時畫面上的快照可以直接顯示（不用整層藏起來重畫），等 TAB_RESUME_DELAY 毫秒後才換回動畫版
    const TAB_RESUME_DELAY = 600;
    let tabResumeTimer = 0;
    document.addEventListener('visibilitychange', () => {
        clearTimeout(tabResumeTimer);
        // 只重設「原始 SVG / 被拿掉圖片」的那些（applyStill 在凍結模式沒變時不會重設）
        const refreshRaw = () => {
            for (const img of animImgs) {
                if (!img.isConnected || !img.hasAttribute('href')) continue;
                const h = img.getAttribute('href');
                if (h === '' || /\.svg$/i.test(h)) setAnimHref(img, img._src);
            }
        };
        if (document.hidden) {
            tabAway = true;
            applyStill();
            refreshRaw();
            return;
        }
        tabResumeTimer = setTimeout(() => {
            Dbg.ev('切回分頁：恢復動畫');
            tabAway = false;
            applyStill();
            refreshRaw();
        }, TAB_RESUME_DELAY);
    });
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', applyStill);
    // 這一幀地圖有沒有平移/縮放：有的話特效要立刻跟著重畫，不然會跟地圖脫節
    let fxLastT = null,
        fxLastW = 0,
        fxLastH = 0,
        fxViewMoved = true;
    // 地圖上的 CSS 無限循環動畫（開盤光圈、地標浮動…）本來由瀏覽器照螢幕更新率播，就算主迴圈降到 30fps，
    // 它們還是會讓每個 vsync 都重畫一次。這裡把它們暫停，改由主迴圈每次 tick 時設定 currentTime 推進，
    // 跟著 loopFps 一起節流；沒焦點 / 動畫關閉時就不推進（等於凍結，和 body.lowfx 的效果一樣）
    const cssAnims = new Map(); // CSSAnimation → 起點（document.timeline 時間）
    let cssScanAt = -1e9;
    function stepCssAnims() {
        const now = document.timeline.currentTime;
        if (now == null) return;
        if (now - cssScanAt > 1000) {
            cssScanAt = now;
            const stage = $('#stage'),
                picks = $('#picks');
            for (const a of document.getAnimations()) {
                if (cssAnims.has(a) || !(window.CSSAnimation && a instanceof CSSAnimation)) continue;
                const tg = a.effect && a.effect.target;
                if (!tg || !stage.contains(tg) || a.currentTime == null) continue;
                // 個股圖層（#picks 也在 #stage 裡）的介面動畫交給瀏覽器照常播：
                // 個股圖層時主迴圈停住，這裡接手的話它們會跟著凍結
                if (picks && picks.contains(tg)) continue;
                cssAnims.set(a, now - a.currentTime);
                a.pause();
            }
        }
        const run = !stillMode;
        for (const [a, t0] of cssAnims) {
            if (a.playState === 'idle' || !a.effect || !a.effect.target || !a.effect.target.isConnected) {
                cssAnims.delete(a);
                continue;
            }
            if (run) {
                a.currentTime = now - t0;
                // 只播一次的動畫（例如即時更新的閃光）播完就交回給瀏覽器，不再追蹤
                const end = a.effect.getComputedTiming().endTime;
                if (isFinite(end) && a.currentTime >= end) {
                    a.finish();
                    cssAnims.delete(a);
                }
            } else cssAnims.set(a, now - a.currentTime); // 凍結時把起點往後推，恢復時從停下的地方接著播
        }
    }
    function startWalk() {
        if (!walkRaf) {
            walkLast = performance.now();
            walkRaf = requestAnimationFrame(walkStep);
        }
    }
    function walkStep(now) {
        walkRaf = 0;
        // 還沒到下一幀的時間就先跳過（留 2ms 容差，避免 vsync 抖動讓 60Hz 螢幕被砍成 30fps）
        if (now - walkLast < 1000 / loopFps() - 2) {
            if (!document.hidden) walkRaf = requestAnimationFrame(walkStep);
            return;
        }
        Dbg.at('frame');
        fxViewMoved = state.t !== fxLastT || W !== fxLastW || H !== fxLastH;
        fxLastT = state.t;
        fxLastW = W;
        fxLastH = H;
        // 每 60 秒更新一次晨昏線（地球自轉 1°/4min，60 秒移動 0.25° 肉眼不察）
        if (Math.floor(now / 60000) !== walkStep._nightMin) {
            walkStep._nightMin = Math.floor(now / 60000);
            scheduleTerrain();
            updateLandmarkNight();
        }
        // 個股 / 資產負債圖層：地圖只是背景，動物、特效、動畫全部停在原地（時間不前進），
        // 只有地圖被拖動 / 縮放、視窗大小改變時才補畫一幀讓雲、天氣等圖層跟上地圖。
        // 不然背景的地圖一直在跑，會跟個股圖層搶主執行緒和 IndexedDB（實測點「個股」到清單出現要 0.3～4.6 秒）
        const bgOnly = isPicksLayer(state.layer);
        if (bgOnly && !fxViewMoved) {
            walkLast = now;
            // 畫面沒動就整個停掉主迴圈，不要每幀空轉（一直要 rAF 會讓瀏覽器每個 vsync 都跑一次畫面更新，手機很耗電）。
            // 地圖被拖動 / 縮放（onTransform）、換尺寸（layoutGeometry）、換圖層（switchLayer）、切回分頁時會再 startWalk；
            // 晨昏線每分鐘要更新一次，所以在下一個整分鐘也叫醒一次
            clearTimeout(walkWakeT);
            walkWakeT = setTimeout(startWalk, 60000 - (now % 60000) + 50); // 和上面的 now / 60000 同一個時間軸
            return;
        }
        const dt = bgOnly ? 0 : Math.min(0.1, (now - walkLast) / 1000);
        walkLast = now;
        if (!bgOnly) walkT = now / 1000;
        const t = walkT;
        for (const m of state.maps) {
            const w = walkers.get(m.s);
            if (!w || !w.vis) continue;
            const st = w.st,
                R = w.size,
                G = GAITS[w.gait] || GAITS.walk;
            const closed = st === 'closed';
            let hop = 0,
                rot = 0,
                sy = 1,
                sleeping = false;
            if (!state.anim || reduceMotion.matches) {
                // 動畫關閉 / 系統要求減少動態：站在原地不動
                w.x = w.y = w.tx = w.ty = 0;
                sleeping = closed;
                if (closed) sy = 0.9;
            } else {
                // 開盤：活潑地走來走去；午休：慢慢走；休市：懶洋洋地散步，大部分時間趴著睡覺
                const speed = R * G.speed * (closed ? 0.35 : st === 'break' ? 0.5 : 1);
                const dx = w.tx - w.x,
                    dy = w.ty - w.y,
                    d = Math.hypot(dx, dy);
                if (w.wait > 0 || d < 0.6) {
                    w.wait -= dt;
                    if (w.wait <= 0 && d < 0.6) {
                        // 選下一個目的地（在自己國家附近的小範圍內），走到後會停下來東張西望
                        const a = Math.random() * Math.PI * 2,
                            r = 0.35 + Math.sqrt(Math.random()) * 0.65;
                        const span = closed ? 0.7 : 1.3;
                        w.tx = Math.cos(a) * r * R * span;
                        w.ty = Math.sin(a) * r * R * span * 0.42;
                        w.wait = 0;
                    } else if (w.wait <= 0) w.wait = 0;
                    if (closed) {
                        sleeping = true;
                        sy = 0.88 + Math.sin(t * 1.7 + R) * 0.035; // 趴著睡，慢慢呼吸
                    } else {
                        sy = 1 + Math.sin(t * 2.4 + R) * 0.03; // 站著時輕輕呼吸
                        // 偶爾左右張望
                        if (w.face !== 'F' && Math.random() < dt * 0.35) w.dir = -w.dir;
                    }
                    if (G.float) hop = (closed ? -R * 0.04 : -R * 0.12) + Math.sin(t * 2.2 + R) * R * 0.04;
                } else {
                    const sp = Math.min(d, speed * dt);
                    w.x += (dx / d) * sp;
                    w.y += (dy / d) * sp;
                    // 往右走就讓面向左的動物翻面（面向右的反過來，正面的不翻）
                    if (Math.abs(dx) > 0.3 && w.face !== 'F') w.dir = dx > 0 === (w.face === 'L') ? -1 : 1;
                    w.ph += dt * G.step;
                    const s = Math.abs(Math.sin(w.ph));
                    if (G.float) hop = -R * 0.12 + Math.sin(w.ph * 0.5) * R * 0.06;
                    else hop = -s * R * G.bob;
                    rot = Math.sin(w.ph) * G.rock;
                    if (G.bob > 0.15) sy = 1 + s * 0.06 - Math.pow(1 - s, 6) * 0.1; // 跳躍型：騰空拉長、落地壓扁
                    if (Math.hypot(w.tx - w.x, w.ty - w.y) < 0.6)
                        w.wait = closed ? 4 + Math.random() * 6 : 1 + Math.random() * 3.5;
                }
            }
            // 跳得越高，地上的影子越小越淡
            const lift = Math.max(0, Math.min(1, -hop / (R * 0.35)));
            w.shadow.setAttribute('transform', `scale(${(1 - lift * 0.35).toFixed(3)})`);
            w.shadow.style.opacity = w.shadow._off ? '0' : (0.5 * (1 - lift * 0.5)).toFixed(2); // _off：圖自己有影子或還沒分析完（見 sizeFigure）
            w.mood.style.opacity = sleeping ? '0.9' : '0'; // 💤 只在睡著時出現
            w.wk.setAttribute('transform', `translate(${w.x.toFixed(2)},${w.y.toFixed(2)})`);
            w.body.setAttribute(
                'transform',
                `translate(0,${hop.toFixed(2)}) rotate(${rot.toFixed(1)}) scale(${w.dir},${sy.toFixed(3)})`,
            );
        }
        Dbg.at('frame.critters');
        stepCritters(dt, t);
        Dbg.at('frame.sea');
        drawSea(dt);
        Dbg.at('frame.cssAnims');
        stepCssAnims();
        Dbg.at('frame.live');
        stepLive(dt);
        Dbg.at('frame.geoscenes');
        if (window.GeoScenes) GeoScenes.step(dt, t);
        Dbg.at('frame.clouds');
        drawClouds(dt);
        Dbg.at('frame.aurora');
        drawAurora(dt);
        Dbg.at('frame.biolum');
        drawBiolum(dt);
        Dbg.at('frame.weather');
        drawWeather(dt);
        Dbg.at('idle（主迴圈這一幀跑完）');
        if (!document.hidden) walkRaf = requestAnimationFrame(walkStep);
    }
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) startWalk();
    });

    /* ---------- 小角色：海洋生物、船、各地人物 ---------- */
    const critters = [];
    // 海上的船：影子貼著船身、順著船身的斜度，隨船移動與翻面（見 stepCritters、layoutCritters 的 hull 處理）
    const isBoat = (d) => !!d.sea && d.iso === 'vehicle' && !d.folk && !d.noShadow;
    const faceDir = (c, dx) => (c.face === 'F' ? 1 : dx > 0 === (c.face === 'L') ? -1 : 1);
    const folkLeads = new Map(); // 小人找不到國家附近的空位時，用虛線連回國家的位置
    function buildCritters() {
        for (const d of CRITTERS) {
            if (!d.folk || folkLeads.has(d.market)) continue;
            const g = gFolk.append('g').attr('class', 'folk-lead').style('display', 'none');
            g.append('line');
            g.append('circle').attr('r', 3.2);
            folkLeads.set(d.market, g.node());
        }
        for (const d of CRITTERS) {
            const g = (d.folk ? gFolk : gDecor).append('g').attr('class', 'cr').style('display', 'none');
            // 有鐵軌的交通工具：鐵軌固定在原地（不跟著 wk 移動），火車在上面開
            const rail = d.rail
                ? g.append('image').attr('preserveAspectRatio', 'none').attr('href', 'assets/' + d.rail.src).style('pointer-events', 'none')
                : null;
            const wk = g.append('g');
            // 船（海上的交通工具）畫在水面上的影子（hullsh）；其它海上生物不畫影子（會有水波）
            const boat = isBoat(d);
            const shadow = wk.append('ellipse').attr('class', boat ? 'hullsh' : d.sea ? 'wake' : 'shadow');
            const body = wk.append('g');
            let img,
                poses = null;
            if (d.folk) {
                // 原住民小人（natives.js）：每個姿勢是 <svg> 裡的一個 <g>，依漲跌切換顯示哪一個
                img = body.append('g').append('svg');
                img.attr('class', 'nv')
                    .attr('viewBox', Natives.VIEWBOX)
                    .attr('preserveAspectRatio', 'xMidYMax meet')
                    .attr('overflow', 'visible');
                // 先只放 idle 姿勢，其它姿勢第一次用到時才補（見 folkPose）：8 個姿勢全放的話，
                // 30 個小人約 1.8 萬個節點、佔全頁一半以上，但同一時間只顯示一個
                img.node().innerHTML = Natives.shell(d.look, d.id, 'idle');
                poses = { idle: img.node().querySelector('[data-pose]') };
                poses.idle.style.display = '';
            } else {
                img = body.append('image').attr('preserveAspectRatio', 'xMidYMax meet');
                setAnimHref(img.node(), 'assets/' + d.src);
                // 原本這裡還有 .attr('filter', 'url(#cast)')：feDropShadow 套在持續跑 SMIL 動畫的圖片上，
                // 瀏覽器沒法把這層濾鏡快取住，每個動畫幀都要重新跑一次模糊運算。拿掉後只靠下面的貼地陰影橢圓
                // （soft 濾鏡套在不會動的橢圓上，可以被瀏覽器快取），視覺差異很小，但省下大量 GPU 負擔。
            }
            if (d.alt) new Image().src = 'assets/' + d.alt; // 先載入另一張（鯨魚噴水 / 不噴水）
            critters.push({
                poses,
                pose: 'idle',
                big: false,
                st: 'open',
                stAt: -99,
                d,
                g: g.node(),
                wk: wk.node(),
                body: body.node(),
                shadow: shadow.node(),
                boat,
                img: img.node(),
                rail: rail && rail.node(),
                // 非原住民小人才有外部 SVG 參照：收起來（畫面外 / 被擋住）時連 href 一起拔掉，
                // 讓瀏覽器真的釋放掉那個動畫圖片的解碼資源，不是只靠 display:none 盲目信任瀏覽器會自己停
                href: d.folk ? null : 'assets/' + d.src,
                face: d.face || 'L',
                gait: d.gait || 'walk',
                x: 0,
                y: 0,
                tx: 0,
                ty: 0,
                wait: Math.random() * 3,
                dir: 1,
                ph: Math.random() * 6,
                size: 20,
                base: 20,
                vis: false,
                spout: true,
            });
            attachTip(g, critters[critters.length - 1]);
        }
    }
    /* ---------- 小角色 / 地標的說明視窗（tips.js 提供文字） ---------- */
    let ctipEl = null,
        ctipOwner = null,
        ctipTimer = 0,
        ctipInit = false;
    function tipInfo(c) {
        const d = c.d;
        if (d.folk) {
            const m = state.bySym[d.market],
                q = state.quotes[d.market],
                pct = q ? q.pct : 0;
            const mood =
                pct >= 0.15
                    ? $t('📈 大盤 +{pct}%：居民高舉雙手歡呼、蹦蹦跳跳！', { pct: pct.toFixed(2) })
                    : pct <= -0.15
                      ? d.look && d.look.iso
                          ? $t('📉 大盤 {pct}%：居民垂頭喪氣、唉聲嘆氣。', { pct: pct.toFixed(2) })
                          : $t('📉 大盤 {pct}%：居民垂頭喪氣，邊哭邊擦眼淚。', { pct: pct.toFixed(2) })
                      : $t('➖ 大盤平盤：居民悠閒散步，偶爾揮揮手。');
            const outfit = (window.FOLK_OUTFITS || {})[d.market];
            return {
                iconHtml: m ? flagHtml(m.flag) : '🧑',
                title: $t('{name}居民', { name: m ? m.short || m.zh : '' }),
                kind: '人物文化',
                desc: outfit ? $t('穿著{outfit}。他們會隨該國主要指數的漲跌有不同反應。', { outfit: $t(outfit) }) : $t('會隨該國主要指數的漲跌有不同反應。'),
                tr: true,
                mood,
            };
        }
        const t = window.CRITTER_TIPS && window.CRITTER_TIPS[d.src];
        return t ? { icon: t[0], title: t[1], kind: t[2], desc: t[3] } : null;
    }
    function moveCtip(ev) {
        const st = $('#stage').getBoundingClientRect(),
            w = ctipEl.offsetWidth,
            h = ctipEl.offsetHeight;
        let x = ev.clientX - st.left + 16,
            y = ev.clientY - st.top + 18;
        if (x + w > st.width - 6) x = ev.clientX - st.left - w - 16;
        if (y + h > st.height - 6) y = ev.clientY - st.top - h - 14;
        ctipEl.style.left = Math.max(6, x) + 'px';
        ctipEl.style.top = Math.max(6, y) + 'px';
    }
    function showCtip(c, ev) {
        if (parseFloat(c.body.style.opacity || 1) < 0.3) return;
        const info = tipInfo(c);
        if (!info) return;
        ctipEl = ctipEl || $('#ctip');
        ctipOwner = c;
        ctipEl.classList.remove('wide');
        ctipEl.innerHTML =
            `<div class="th"><div class="ti">${info.iconHtml || esc(info.icon)}</div><div class="tt"><div class="tn">${esc(info.tr ? info.title : $t(info.title))}</div>` +
            `<span class="tk" data-k="${esc(info.kind)}">${esc($t(info.kind))}</span></div></div>` +
            `<div class="td">${esc(info.tr ? info.desc : $t(info.desc))}</div>${info.mood ? `<div class="tm">${esc(info.mood)}</div>` : ''}`;
        ctipEl.classList.add('show');
        moveCtip(ev);
    }
    function hideCtip() {
        clearTimeout(ctipTimer);
        ctipOwner = null;
        if (ctipEl) ctipEl.classList.remove('show');
    }
    function attachTip(g, c) {
        if (!c.d.folk && !(window.CRITTER_TIPS && window.CRITTER_TIPS[c.d.src])) return;
        if (!ctipInit) {
            ctipInit = true;
            document.addEventListener('pointerdown', (e) => {
                if (!(e.target.closest && e.target.closest('.cr'))) hideCtip();
            });
            $('#stage').addEventListener('wheel', hideCtip, { passive: true });
        }
        const canHover = window.matchMedia('(hover: hover)').matches;
        g.classed('tipped', true)
            .style('pointer-events', 'auto')
            .on('pointerenter', (e) => {
                if (e.pointerType === 'mouse') showCtip(c, e);
            })
            .on('pointermove', (e) => {
                if (ctipOwner === c && e.pointerType === 'mouse') moveCtip(e);
            })
            .on('pointerleave', (e) => {
                if (ctipOwner === c && e.pointerType === 'mouse') hideCtip();
            })
            .on('click', (e) => {
                if (canHover) return;
                if (ctipOwner === c) return hideCtip();
                showCtip(c, e);
                clearTimeout(ctipTimer);
                ctipTimer = setTimeout(hideCtip, 6000);
            });
    }
    // 在自己附近隨機選點走過去，到了就停一下；回傳是否正在移動
    function wander(c, dt, speed, span, sq = 0.42) {
        const dx = c.tx - c.x,
            dy = c.ty - c.y,
            d = Math.hypot(dx, dy);
        if (d < 0.6) {
            c.wait -= dt;
            if (c.wait <= 0) {
                // c.d.axisDeg：素材本身畫死了固定朝向（例如達悟族拼板舟船身斜斜畫在 30°，船頭船尾不會轉向也不會翻面），
                // 這種船只能沿著畫的那條線前後移動，不然尾流（照真實移動方向算）跟船身畫的角度會對不上
                const hasAxis = c.d.axisDeg != null;
                const a = hasAxis
                    ? (c.d.axisDeg * Math.PI) / 180 + (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * (Math.PI / 9)
                    : Math.random() * Math.PI * 2;
                const r = 0.35 + Math.sqrt(Math.random()) * 0.65;
                // maxDeg：活動範圍不超過幾度經度，縮小地圖時才不會走到海上
                const md = c.d.maxDeg ?? (c.d.mode === 'boat' ? 2 : 0);
                const rr = Math.min(r * c.base * span, md && c.ppd ? md * c.ppd : Infinity);
                c.tx = Math.cos(a) * rr;
                c.ty = Math.sin(a) * rr * (hasAxis ? 1 : sq); // 沿固定軸線走時不套用 sq 橢圓壓縮，否則角度會被拉偏離軸線
                c.wait = 1 + Math.random() * 3;
            }
            return false;
        }
        const sp = Math.min(d, speed * dt);
        c.x += (dx / d) * sp;
        c.y += (dy / d) * sp;
        if (Math.abs(dx) > 0.3) c.dir = faceDir(c, dx);
        return true;
    }
    // 原住民小人這一幀的姿勢與動作。漲跌看該國主要指數（c.d.market）：
    //  漲（≥ +0.15%）：左右手交替高舉歡呼，原地蹦跳（漲超過 2% 跳得更高、還撒彩帶）
    //  跌（≤ −0.15%）：低頭哭泣，一下垂手一下擦眼淚，身體微微顫抖（跌超過 2% 頭上打雷）
    //  平盤：慢慢散步、偶爾揮手、眨眼
    // 休市時動作放慢。動畫關閉 / 系統要求減少動態時只擺一個靜態姿勢
    // 小人的某個姿勢（<g data-pose>）：第一次用到才建立，之後重複使用（圖形和一次全畫出來時一樣）
    function folkPose(c, pose) {
        let el = c.poses[pose];
        if (!el) {
            const host = c.img.querySelector('[data-pose-host]');
            host.insertAdjacentHTML('beforeend', Natives.poseHtml(c.d.look, c.d.id, pose));
            el = c.poses[pose] = host.lastElementChild;
        }
        return el;
    }
    function folkStep(c, dt, t, still) {
        const q = state.quotes[c.d.market];
        const pct = q ? q.pct : 0;
        const mood = pct >= 0.15 ? 'up' : pct <= -0.15 ? 'down' : 'flat';
        const big = mood !== 'flat' && Math.abs(pct) >= BIG_MOVE;
        // 市場狀態每 2 秒更新一次就好（marketStatus 比較貴）
        if (t - c.stAt > 2) {
            c.stAt = t;
            const mk = state.bySym[c.d.market];
            c.st = mk ? marketStatus(mk) : 'open';
        }
        const tempo = c.st === 'open' ? 1 : 0.55;
        const R = c.size;
        const T = t + c.ph + (c.d.ph || 0);
        let pose = 'idle',
            hop = 0,
            rot = 0,
            sy = 1;
        if (still) {
            c.x = c.y = 0;
            pose = mood === 'up' ? 'cheerA' : mood === 'down' ? 'sadA' : 'idle';
        } else if (mood === 'up') {
            const beat = T * tempo * 3.2;
            pose = Math.floor(beat) % 2 ? 'cheerB' : 'cheerA';
            const s = Math.abs(Math.sin(beat * Math.PI));
            hop = -s * R * (big ? 0.2 : 0.12);
            sy = 1 + s * 0.05 - Math.pow(1 - s, 6) * 0.08; // 騰空拉長、落地壓扁
            rot = Math.sin(beat * Math.PI) * 2;
        } else if (mood === 'down' && c.d.look && c.d.look.iso) {
            // 2.5D 版：垂頭喪氣、慢慢嘆氣（不哭、頭上也沒有烏雲），身體緩緩左右晃
            pose = Math.floor(T * tempo * 0.45) % 2 ? 'sadB' : 'sadA';
            rot = Math.sin(T * 0.9 * tempo) * 1.6;
            sy = 0.975 + Math.sin(T * 0.9) * 0.01;
        } else if (mood === 'down') {
            pose = Math.floor(T * tempo * 1.2) % 2 ? 'sadB' : 'sadA';
            rot = Math.sin(T * 9 * tempo) * 1.1; // 抽泣時肩膀顫抖
            sy = 0.965 + Math.sin(T * 1.6) * 0.008;
        } else {
            if (wander(c, dt, R * 0.28 * tempo, 0.7, 0.35)) {
                c.wp = (c.wp || 0) + dt * 8;
                hop = -Math.abs(Math.sin(c.wp)) * R * 0.035;
                rot = Math.sin(c.wp) * 2;
            } else {
                sy = 1 + Math.sin(T * 2.2) * 0.02; // 站著輕輕呼吸
                const cyc = T % 10;
                if (cyc < 1.8)
                    pose = Math.floor(T * 4) % 2 ? 'wave2' : 'wave1'; // 偶爾揮手
                else if (T % 3.4 < 0.14) pose = 'idleBlink'; // 眨眼
            }
        }
        if (pose !== c.pose) {
            c.poses[c.pose].style.display = 'none';
            folkPose(c, pose).style.display = '';
            c.pose = pose;
        }
        if (big !== c.big) {
            c.big = big;
            c.img.classList.toggle('is-big', big);
        }
        return { hop, rot, sy };
    }
    function stepCritters(dt, t) {
        const still = !state.anim || reduceMotion.matches;
        if (ctipOwner && !ctipOwner.vis) hideCtip();
        for (const c of critters) {
            if (!c.vis) continue;
            const R = c.size,
                B = c.base,
                m = c.d.mode;
            let hop = 0,
                rot = 0,
                sy = 1,
                op = 1,
                wake = 1;
            if (m === 'chase') {
                // 斑馬和獵人用同一個時鐘繞橢圓跑，獵人落後一段角度
                const a = (still ? 0 : t * 0.75) - c.d.lag;
                // 橢圓的大小不超過約 3° x 1.4°（中心在內陸），再小也不低於一個最小值免得兩隻重疊
                const rx = Math.max(B * 0.7, Math.min(B * 1.9, 3 * (c.ppd || 99))),
                    ry = Math.max(B * 0.25, Math.min(B * 0.6, 1.4 * (c.ppd || 99)));
                c.x = Math.cos(a) * rx;
                c.y = Math.sin(a) * ry;
                c.dir = faceDir(c, -Math.sin(a));
                if (!still) {
                    c.ph += dt * 13;
                    const s = Math.abs(Math.sin(c.ph));
                    hop = -s * R * 0.13;
                    rot = Math.sin(c.ph) * 4;
                }
            } else if (m === 'folk') {
                const f = folkStep(c, dt, t, still);
                hop = f.hop;
                rot = f.rot;
                sy = f.sy;
            } else if (still || m === 'still') {
                c.x = c.y = 0;
            } else if (m === 'wander') {
                const G = GAITS[c.gait] || GAITS.walk;
                if (wander(c, dt, R * G.speed, 1.4)) {
                    c.ph += dt * G.step;
                    const s = Math.abs(Math.sin(c.ph));
                    hop = -s * R * G.bob;
                    rot = Math.sin(c.ph) * G.rock;
                } else {
                    sy = 1 + Math.sin(t * 2.4 + c.ph) * 0.03;
                    if (c.face !== 'F' && Math.random() < dt * 0.3) c.dir = -c.dir;
                }
            } else if (m === 'swim' || m === 'whale') {
                wander(c, dt, R * (m === 'whale' ? 0.22 : 0.38), 2.2, 0.5);
                hop = Math.sin(t * 1.6 + c.ph) * R * 0.05;
                rot = Math.sin(t * 1.1 + c.ph) * 3;
                if (m === 'whale') {
                    // 每 8 秒噴一次水
                    const sp = (t + c.ph) % 8 < 2.4;
                    if (sp !== c.spout) {
                        c.spout = sp;
                        setAnimHref(c.img, 'assets/' + (sp ? c.d.src : c.d.alt));
                    }
                }
            } else if (m === 'bob') {
                hop = Math.sin(t * 1.3 + c.ph) * R * 0.06;
                rot = Math.sin(t * 0.9 + c.ph) * 4;
                if (c.face !== 'F' && Math.random() < dt * 0.08) c.dir = -c.dir;
            } else if (m === 'boat') {
                wander(c, dt, R * 0.2, 2.4, 0.4);
                hop = Math.sin(t * 1.4 + c.ph) * R * 0.04;
                rot = Math.sin(t * 1.1 + c.ph) * 4.5;
            } else if (m === 'dolphin') {
                // 來回游，每 3.6 秒跳出水面畫一道弧線，其餘時間在水面下
                // 游動範圍要用「地理距離」(ppd) 限制，不然縮小地圖時會游到岸上
                const w = (t + c.ph) * 0.22,
                    vx = Math.cos(w);
                c.x = Math.sin(w) * Math.min(B * 2, (c.ppd || 9999) * (c.d.maxDeg || 1.3));
                c.y = 0;
                c.dir = faceDir(c, vx);
                const u = ((t + c.ph) % 3.6) / 3.6;
                if (u < 0.5) {
                    const v = u / 0.5;
                    hop = -Math.sin(Math.PI * v) * R * 0.9;
                    rot = (0.5 - v) * 70 * (vx < 0 ? 1 : -1); // 上升時抬頭、落下時低頭
                    op = Math.min(1, v * 8, (1 - v) * 8);
                    wake = 1 - Math.sin(Math.PI * v);
                } else {
                    op = 0;
                    wake = 0.5;
                }
            } else if (m === 'fin') {
                // 大白鯊：只露出背鰭，在海面上慢慢游一個橫 8 字，鰭微微左右晃、隨波輕輕浮沉（不跳出水面）
                // 橫向振幅用 ppd（每度 px）限制在 ±1.6 度以內，防止游到陸地上
                const T = t + c.ph,
                    w = T * 0.16;
                c.x = Math.sin(w) * Math.min(B * 2.2, (c.ppd || 9999) * 1.6);
                c.y = Math.sin(w * 2) * B * 0.3;
                c.dir = faceDir(c, Math.cos(w));
                hop = Math.sin(T * 1.7) * R * 0.015;
                rot = Math.sin(T * 1.1) * 2.5;
            } else if (m === 'flyfish') {
                // 飛魚：每一輪從水裡衝出來，貼著海面滑翔一小段再入水，下一輪換個方向和高度
                const P = 3.4,
                    T = t + c.ph + (c.d.ph || 0),
                    n = Math.floor(T / P),
                    u = (T % P) / P,
                    sg = n % 2 ? -1 : 1;
                if (u < 0.45) {
                    const v = u / 0.45;
                    c.x = (v - 0.5) * B * 2.4 * sg;
                    c.y = (((n * 37 + Math.round(c.d.ph * 10)) % 5) - 2) * B * 0.11;
                    c.dir = faceDir(c, sg);
                    hop = -Math.sin(Math.PI * v) * R * 0.5;
                    rot = (0.5 - v) * 26 * (sg < 0 ? 1 : -1);
                    op = Math.min(1, v * 10, (1 - v) * 10);
                    wake = 1 - Math.sin(Math.PI * v);
                } else {
                    op = 0;
                    wake = 0.4;
                }
            } else if (m === 'launch') {
                // 火箭：待命 6 秒 → 點火升空 5 秒（帶火焰和濃煙）→ 消失 → 回到發射架
                const T = (t + c.ph) % 14;
                let flame = false;
                if (T < 6) op = Math.min(1, T * 2);
                else if (T < 11) {
                    const u = (T - 6) / 5;
                    c.y = -u * u * B * 3.2;
                    op = Math.min(1, (1 - u) * 4);
                    flame = true;
                    rot = Math.sin(T * 40) * 0.6;
                } else op = 0;
                if (T < 6 || T >= 11) c.y = 0;
                if (flame !== !!c.fl) {
                    c.fl = flame;
                    setAnimHref(c.img, 'assets/' + (flame ? c.d.alt : c.d.src));
                }
            } else if (m === 'ufo') {
                // UFO：在沙漠上空緩緩飄移、上下浮動、微微傘斜
                const T = t + c.ph;
                c.x = Math.sin(T * 0.25) * B * 0.9;
                c.y = Math.sin(T * 0.4) * B * 0.15;
                hop = Math.sin(T * 1.7) * R * 0.05;
                rot = Math.sin(T * 0.9) * 4;
            } else if (m === 'emerge') {
                // 水怪：週期性從水裡浮出（從下往上長出來）、停一下再沉下去
                const P = c.d.cyc || 12,
                    T = (t + c.ph) % P,
                    V = P * (c.d.vis || 0.5);
                if (T < V) {
                    const u = T / V,
                        e = Math.min(1, u * 5, (1 - u) * 5),
                        ee = e * e * (3 - 2 * e);
                    sy = 0.3 + 0.7 * ee;
                    op = Math.min(1, e * 1.6);
                    hop = (1 - ee) * R * 0.25;
                    rot = Math.sin(T * 1.6) * 3;
                    wake = ee;
                } else {
                    op = 0;
                    wake = 0.3;
                }
            } else if (m === 'ghost') {
                // 幽靈船：緩緩漂移、半透明忍明忍滅
                const T = t + c.ph,
                    w = T * 0.12;
                c.x = Math.sin(w) * Math.min(B * 2, (c.ppd || 9999) * (c.d.maxDeg || 2));
                c.y = Math.sin(w * 1.7) * B * 0.1;
                c.dir = faceDir(c, Math.cos(w));
                hop = Math.sin(T * 1.2) * R * 0.04;
                rot = Math.sin(T * 0.8) * 3;
                op = 0.45 + 0.3 * Math.sin(T * 0.9);
                wake = op;
            } else if (m === 'trek') {
                // 駝駝商隊：沿著一條線慢慢走到盡頭再回頭，步伐帶點搖晃
                const T = t + c.ph,
                    w = T * 0.14;
                c.x = Math.sin(w) * Math.min(B * (c.d.amp || 2.2), (c.ppd || 9999) * (c.d.maxDeg || 3));
                c.y = 0;
                c.dir = faceDir(c, Math.cos(w));
                hop = -Math.abs(Math.sin(T * 3)) * R * (c.d.bounce ?? 0.025);
                rot = Math.sin(T * 3) * (c.d.rock ?? 1.5);
            } else if (m === 'rail') {
                // 鐵道車輛：沿著鐵軌（d.run 指的斜向）單向行駛，從一端淡入、開到另一端淡出再回到起點，
                // 不會像 trek 那樣原地掉頭、也不會離開鐵軌橫著走；只有一點點上下的行駛震動
                const cyc = c.d.cyc || 13,
                    u = ((t + c.ph) % cyc) / cyc,
                    k = (2 * u - 1) * (c.size / 80);
                c.x = c.d.run[0] * k;
                c.y = c.d.run[1] * k;
                c.dir = 1;
                op = Math.min(1, u / 0.12, (1 - u) / 0.12);
                wake = op;
                hop = -Math.abs(Math.sin((t + c.ph) * 9)) * R * 0.006;
            } else if (m === 'race') {
                // 賽艇在南大洋來回疊式航行，轉向時調頭，船頭略抬、船身傾斜
                const T = t + c.ph,
                    w = T * 0.18;
                c.x = Math.sin(w) * B * 3;
                c.y = Math.sin(w * 2) * B * 0.15;
                c.dir = faceDir(c, Math.cos(w));
                hop = -R * 0.04 - Math.sin(T * 2.1) * R * 0.02;
                rot = -c.dir * 3 + Math.sin(T * 1.3) * 2;
            } else if (m === 'turtle') {
                // 海龜：慢慢游一個橫 8 字，轉彎時翻面；活動範圍用 ppd 限制在 ±1.5 度內
                const T = t + c.ph,
                    w = T * 0.2;
                c.x = Math.sin(w) * Math.min(B * 1.8, (c.ppd || 9999) * 1.5);
                c.y = Math.sin(w * 2) * Math.min(B * 0.35, (c.ppd || 9999) * 0.5);
                c.dir = faceDir(c, Math.cos(w));
                hop = Math.sin(T * 1.5) * R * 0.04;
                rot = Math.sin(T * 0.9) * 3;
            } else if (m === 'climb') {
                // 16 秒一輪：爬上去 → 在樹上啃葉子 → 爬下來 → 休息
                const T = (t + c.ph) % 16;
                let u = 0,
                    moving = false;
                if (T < 4) ((u = T / 4), (moving = true));
                else if (T < 8) u = 1;
                else if (T < 12) ((u = 1 - (T - 8) / 4), (moving = true));
                u = u * u * (3 - 2 * u);
                c.x = 0;
                c.y = -u * B * 0.45;
                if (moving) {
                    const s = Math.sin(T * Math.PI * 2.4);
                    hop = -Math.abs(s) * R * 0.05;
                    rot = s * 4;
                } else {
                    sy = 1 + Math.sin(t * 9 + c.ph) * 0.02; // 啃葉子
                    rot = Math.sin(t * 1.2 + c.ph) * 1.5;
                }
            } else if (m === 'surf') {
                // 橫向振幅用 ppd 限制在 ±1.1 度內，縮小地圖時才不會衝上陸地
                const w = (t + c.ph) * 0.5;
                c.x = Math.sin(w) * Math.min(B * 1.6, (c.ppd || 9999) * 1.1);
                c.y = 0;
                c.dir = faceDir(c, Math.cos(w));
                hop = -Math.abs(Math.sin((t + c.ph) * 2.2)) * R * 0.12;
                rot = Math.sin((t + c.ph) * 1.5) * 8;
            } else if (m === 'ski') {
                // 之字形滑下山坡，滑到底淡出再從上面出現
                const u = ((t + c.ph) % 7) / 7,
                    z = Math.PI * 6;
                c.x = (u - 0.5) * B * 2.4 + Math.sin(u * z) * B * 0.35;
                c.y = (u - 0.5) * B * 1.1;
                c.dir = faceDir(c, 2.4 + Math.cos(u * z) * 0.35 * z);
                rot = Math.cos(u * z) * 10;
                op = Math.min(1, u / 0.08, (1 - u) / 0.1);
            }
            if (c.d.sea && cloudHits.length) {
                const cv = 1 - cloudCover(c.sx + c.x, c.sy + c.y - c.size * 0.3);
                op *= cv;
                wake *= cv;
            }
            if (c.d.sea) {
                // 給海面特效（seaWakes）：平滑過的移動速度（螢幕 px/s）與水波強度
                const k = dt > 0 ? Math.min(1, dt * 5) : 1;
                let vx = dt > 0 && c.lx != null ? (c.x - c.lx) / dt : 0,
                    vy = dt > 0 && c.ly != null ? (c.y - c.ly) / dt : 0;
                if (Math.hypot(vx, vy) > R * 3) vx = vy = 0; // 重新排版造成的跳動，不是真的在移動
                c.vx = (c.vx || 0) + (vx - (c.vx || 0)) * k;
                c.vy = (c.vy || 0) + (vy - (c.vy || 0)) * k;
                c.lx = c.x;
                c.ly = c.y;
                c.seaAmp = wake;
            }
            const lift = Math.max(0, Math.min(1, -hop / (R * 0.35)));
            if (c.boat) {
                // 船的影子：橢圓中心在原點，位置、傾斜角隨船面向（c.dir）鏡射，船浮起時縮小變淡
                const h = c.hull;
                c.shadow.setAttribute(
                    'transform',
                    h ? `translate(${(h.cx * c.dir).toFixed(2)},${h.cy.toFixed(2)}) rotate(${(h.ang * c.dir).toFixed(1)}) scale(${(1 - lift * 0.4).toFixed(3)})` : '',
                );
                c.shadow.style.opacity = h ? (0.68 * (1 - lift * 0.5) * op).toFixed(2) : '0';
            } else {
                c.shadow.setAttribute('transform', `scale(${(1 - lift * 0.4).toFixed(3)})`);
                // 其它海上生物（鯨魚、海豚…）不畫影子，只留 WebGL 水波
                c.shadow.style.opacity = c.d.noShadow || c.d.sea || c.shadow._off ? '0' : (0.45 * (1 - lift * 0.5) * op).toFixed(2);
            }
            c.body.style.opacity = op.toFixed(2);
            // 夜間暗化：依晨昏線壓低亮度（海上生物依浮沉位置估算當前經緯）
            {
                const nb = nightBrightAt(c.d.lon, c.d.lat);
                // 動物在夜晚最暗到 0.5（比旗幟更暗沒關係，它們不是文字資訊）。
                // 值沒變就不重設：每幀寫入 style 會觸發樣式重算
                const nf =
                    nb < 1 ? `brightness(${(0.5 + nb * 0.5).toFixed(2)}) hue-rotate(${Math.round((1 - nb) * -15)}deg)` : '';
                if (c.nf !== nf) {
                    c.nf = nf;
                    c.body.style.filter = nf;
                    if (c.rail) c.rail.style.filter = nf;
                }
            }
            c.wk.setAttribute('transform', `translate(${c.x.toFixed(2)},${c.y.toFixed(2)})`);
            c.body.setAttribute(
                'transform',
                `translate(0,${hop.toFixed(2)}) rotate(${rot.toFixed(1)}) scale(${c.dir},${sy.toFixed(3)})`,
            );
        }
    }

    /* ---------- 雲：固定在地球上的卡通雲 + 地面上的雲影 ---------- */
    let cctx = null,
        cloudT = 0,
        cloudAcc = 0,
        cloudDrawn = false;
    let rebuildCloudSprites = null; // buildClouds 設定
    const clouds = [];
    const rng = (seed) => {
        let s = seed >>> 0;
        return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    };
    // 雲的貼圖：不再用幾顆實心圓拼（像貼紙），改成「密度場」——一群大小不一的柔邊雲團疊加，
    // 中間高、兩邊低（積雲的圓頂），底部稍微壓平；邊緣用碎形雜訊侵蝕出絲絲的雲邊。
    // 光影跟地形一樣從左上（西北）來：朝光那一側亮、被自己擋住的一側和底部偏藍灰。
    // 同一個外形預先畫好白天 / 晨昏（暖橘粉）/ 夜晚（月光下的暗藍灰）三種顏色，畫的時候依晨昏線交叉淡入，
    // 雲影則是縮小的低解析度剪影（放大貼上去自然就是柔邊，不用跑模糊濾鏡）。只在載入時算一次
    const CLOUD_PAL = {
        day: { lit: [255, 255, 255], shade: [192, 207, 228], base: [146, 166, 198], a: 1 },
        dusk: { lit: [255, 208, 166], shade: [184, 152, 184], base: [122, 108, 150], a: 1 },
        night: { lit: [116, 134, 170], shade: [68, 82, 116], base: [48, 58, 88], a: 0.82 },
    };
    function makeCloudSprite(seed, cirrus) {
        const r = rng(seed),
            w = cirrus ? 320 : 256,
            h = cirrus ? 100 : 160;
        // 平滑的值雜訊（3 層碎形），種子不同外形就不同
        const hs = (seed * 2654435761) | 0;
        const hash = (x, y) => {
            let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ hs;
            n = Math.imul(n ^ (n >>> 13), 1274126177);
            return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
        };
        const vn = (x, y) => {
            const xi = Math.floor(x),
                yi = Math.floor(y),
                fx = x - xi,
                fy = y - yi,
                ux = fx * fx * (3 - 2 * fx),
                uy = fy * fy * (3 - 2 * fy);
            const a = hash(xi, yi),
                b = hash(xi + 1, yi),
                c = hash(xi, yi + 1),
                d = hash(xi + 1, yi + 1);
            return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
        };
        const fbm = (x, y) => vn(x, y) * 0.55 + vn(x * 2.1, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3) * 0.15;
        // 雲團：[x, y, 半徑, 橫向拉長]
        const puffs = [];
        const baseY = h * (cirrus ? 0.5 : 0.7);
        if (cirrus) {
            // 卷雲：沿著一條微彎的線排細長的小雲團，像高空被風拉開的雲絲
            const bend = (r() - 0.5) * 0.3;
            for (let i = 0; i < 48; i++) {
                const u = r();
                puffs.push([
                    w * (0.08 + 0.84 * u),
                    baseY + Math.sin(u * Math.PI) * h * bend + (r() - 0.5) * h * 0.26,
                    h * (0.06 + 0.09 * r()) * Math.sin(Math.PI * (0.1 + 0.8 * u)),
                    5,
                ]);
            }
        } else {
            const n = 26 + Math.floor(r() * 8),
                skew = (r() - 0.5) * 0.16; // 主雲塔不一定在正中間
            for (let i = 0; i < n; i++) {
                const u = Math.min(0.86, Math.max(0.14, (r() + r() + r()) / 3 + skew * 0.5)),
                    dc = Math.min(1, Math.abs(u - 0.5 - skew) * 2.2),
                    rad = w * (0.05 + 0.1 * (1 - dc) * (0.5 + 0.5 * r()));
                puffs.push([w * (0.1 + 0.8 * u), baseY - rad * (0.1 + 1.0 * r() * (1 - dc * 0.6)), rad, 1.1]);
            }
            // 只留跟主體連在一起的雲團（從中間往外檢查），不然會多出一顆孤零零的小球
            const cx = w * (0.5 + skew * 0.8);
            puffs.sort((a, b) => Math.abs(a[0] - cx) - Math.abs(b[0] - cx));
            const kept = [puffs[0]];
            for (const p of puffs.slice(1))
                if (kept.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < (p[2] + q[2]) * 0.6)) kept.push(p);
            puffs.length = 0;
            puffs.push(...kept);
        }
        const D = new Float32Array(w * h),
            E = new Float32Array(w * h); // 平滑聯集的高度場：每個雲團是一顆半球，交界自然接起來
        const KH = 0.55;
        for (const [px, py, pr, sx] of puffs) {
            if (pr < 1) continue;
            const rx = pr * sx;
            const x0 = Math.max(0, Math.floor(px - rx)),
                x1 = Math.min(w - 1, Math.ceil(px + rx)),
                y0 = Math.max(0, Math.floor(py - pr)),
                y1 = Math.min(h - 1, Math.ceil(py + pr));
            for (let y = y0; y <= y1; y++) {
                for (let x = x0; x <= x1; x++) {
                    const dx = (x - px) / rx,
                        dy = (y - py) / pr,
                        q = 1 - (dx * dx + dy * dy);
                    if (q > 0) {
                        D[y * w + x] += q * q;
                        E[y * w + x] += Math.exp(KH * pr * Math.sqrt(q));
                    }
                }
            }
        }
        // 底部稍微壓平（積雲的雲底），但留柔邊
        if (!cirrus)
            for (let y = 0; y < h; y++) {
                const f = 1 - 0.85 * Math.min(1, Math.max(0, (y - baseY + 4) / 16));
                for (let x = 0; x < w; x++) D[y * w + x] *= f;
            }
        const Hf = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) Hf[i] = E[i] > 1 ? Math.log(E[i]) / KH : 0;
        const hAt = (x, y) => Hf[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
        let top = h;
        for (let i = 0; i < w * h; i++) if (D[i] > 0.3) top = Math.min(top, Math.floor(i / w));
        const sst = (a, b, v) => {
            const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
            return t * t * (3 - 2 * t);
        };
        const out = {};
        const A = new Float32Array(w * h),
            L = new Float32Array(w * h),
            B = new Float32Array(w * h);
        // 光從左上方、偏上空照下來（和地形一樣）
        const lx = -0.5,
            ly = -0.6,
            lz = 0.62;
        for (let y = 0, i = 0; y < h; y++) {
            for (let x = 0; x < w; x++, i++) {
                const d = D[i];
                if (d <= 0.02) continue;
                if (cirrus) {
                    // 卷雲：順著風向拉長、微微斜的薄紗，紋路放大放柔，縮小顯示時才不會變成一條條閃爍的細線
                    const fib = fbm((x + y * 1.5) / 70, y / 14);
                    A[i] = sst(0.04, 0.6, d) * sst(0.2, 0.8, fib) * 0.7;
                    L[i] = 0.92;
                    continue;
                }
                const nz = fbm(x / 20, y / 20);
                A[i] = sst(0.22, 0.7, d + (nz - 0.5) * 0.45);
                const gx = (hAt(x + 1, y) - hAt(x - 1, y)) * 0.8,
                    gy = (hAt(x, y + 1) - hAt(x, y - 1)) * 0.8,
                    nl = Math.hypot(gx, gy, 1);
                const lam = Math.max(0, (-gx * lx - gy * ly + lz) / nl);
                L[i] = Math.min(1, Math.max(0, 0.15 + lam * 1.05 + (nz - 0.5) * 0.18));
                B[i] = sst(0.55, 1.05, (y - top) / Math.max(1, baseY - top));
            }
        }
        const canvasOf = (cw, ch) => {
            const c = document.createElement('canvas');
            c.width = cw;
            c.height = ch;
            return c;
        };
        for (const [name, P] of Object.entries(CLOUD_PAL)) {
            const c = canvasOf(w, h),
                g = c.getContext('2d'),
                img = g.createImageData(w, h),
                o = img.data;
            for (let i = 0; i < w * h; i++) {
                if (!A[i]) continue;
                const l = L[i],
                    b = B[i] * 0.75,
                    j = i * 4;
                for (let k = 0; k < 3; k++) {
                    const v = P.shade[k] + (P.lit[k] - P.shade[k]) * l;
                    o[j + k] = v + (P.base[k] - v) * b;
                }
                o[j + 3] = A[i] * P.a * 255;
            }
            g.putImageData(img, 0, 0);
            out[name] = mipChain(c);
        }
        // 雲影：1/8 大小的剪影，貼回原尺寸時瀏覽器的放大內插就是柔和的模糊
        if (!cirrus) {
            const sw = Math.ceil(w / 8),
                sh = Math.ceil(h / 8),
                big = canvasOf(w, h),
                bg = big.getContext('2d'),
                img = bg.createImageData(w, h);
            for (let i = 0; i < w * h; i++) {
                img.data[i * 4] = 10;
                img.data[i * 4 + 1] = 26;
                img.data[i * 4 + 2] = 44;
                img.data[i * 4 + 3] = A[i] * 255;
            }
            bg.putImageData(img, 0, 0);
            const s = canvasOf(sw + 2, sh + 2),
                sg = s.getContext('2d');
            sg.imageSmoothingQuality = 'high';
            sg.drawImage(big, 1, 1, sw, sh);
            out.shadow = s;
        }
        out.ratio = h / w;
        return out;
    }
    // 預先縮好 1/2、1/4、1/8 的版本：雲在畫面上只有幾十 px，直接把 256px 的圖縮小 5~10 倍來畫，
    // 取樣點每一幀都在漂移，細節會一閃一閃（摩爾紋）；改成挑大小最接近的那一層
    function mipChain(c) {
        const chain = [c];
        while (chain.length < 4) {
            const p = chain[chain.length - 1],
                n = document.createElement('canvas');
            n.width = Math.max(1, Math.round(p.width / 2));
            n.height = Math.max(1, Math.round(p.height / 2));
            const g = n.getContext('2d');
            g.imageSmoothingQuality = 'high';
            g.drawImage(p, 0, 0, n.width, n.height);
            chain.push(n);
        }
        return chain;
    }
    const mipPick = (chain, px) => {
        let i = 0;
        while (i < chain.length - 1 && chain[i + 1].width >= px) i++;
        return chain[i];
    };
    function buildClouds() {
        cctx = $('#clouds').getContext('2d');
        // 貼圖約要 100ms 以上，不在開場時一次做完：等地形先畫，再趁空檔一張一張做（還沒做好的雲先不畫）
        const cu = [],
            ci = [];
        const idle = window.requestIdleCallback || ((f) => setTimeout(f, 30));
        let gen = 0;
        // GPU 行程重啟後貼圖內容會被清空，要整批重做（見 recoverGpu）
        rebuildCloudSprites = (delay) => {
            const my = ++gen;
            cu.length = ci.length = 0;
            const jobs = [0, 1, 2, 3, 4, 5].map((i) => () => cu.push(makeCloudSprite(1234 + i * 777, false)));
            jobs.splice(2, 0, () => ci.push(makeCloudSprite(9001, true)));
            jobs.push(() => ci.push(makeCloudSprite(9314, true)));
            const next = () => {
                if (!jobs.length || my !== gen) return;
                jobs.shift()();
                cloudDrawn = false;
                idle(next, { timeout: 500 });
            };
            setTimeout(() => idle(next, { timeout: 500 }), delay);
            cloudDrawn = false;
        };
        rebuildCloudSprites(1500);
        const r = rng(42);
        for (let i = 0; i < CLOUD_N; i++) {
            const cirrus = i % 5 === 4; // 每 5 朵裡有 1 朵是高空的卷雲
            clouds.push({
                lon: -180 + 360 * ((i + r() * 0.8) / CLOUD_N),
                lat: -42 + r() * 104,
                w: cirrus ? 60 + r() * 50 : 26 + r() * 44,
                cirrus,
                pool: cirrus ? ci : cu,
                si: i % (cirrus ? 2 : 6),
                a: cirrus ? 0.25 + r() * 0.15 : 0.55 + r() * 0.3,
                v: (0.7 + r() * 0.6) * (cirrus ? 1.6 : 1), // 高空風比較快
                // 生成 / 消散：每朵雲各自有 70~140 秒的週期慢慢長出來、再慢慢散掉
                lf: (Math.PI * 2) / (70 + r() * 70),
                lp: r() * Math.PI * 2,
                gone: false,
            });
        }
    }
    // 這一幀的雲（螢幕座標的橢圓）：海上的小角色飄到雲下時要淡出，不然會變成站在雲上
    const cloudHits = [];
    function cloudCover(x, y) {
        let cv = 0;
        for (const h of cloudHits) {
            const d = Math.hypot((x - h.cx) / h.rx, (y - h.cy) / h.ry);
            if (d < 1.15) cv = Math.max(cv, h.a * Math.min(1, (1.15 - d) / 0.4));
        }
        return Math.min(1, cv * 1.2);
    }
    function drawClouds(dt) {
        if (FX_OFF.has('clouds')) return;
        if (!cctx || !W || !projection) {
            cloudHits.length = 0;
            return;
        }
        // 雲飄得很慢，地圖沒動時用 fxFps 節流就夠了（cloudHits 沿用上一次的結果）
        cloudAcc += dt;
        if (cloudDrawn && !fxViewMoved && cloudAcc < 1 / fxFps()) return;
        dt = cloudAcc;
        cloudAcc = 0;
        cloudDrawn = true;
        cloudHits.length = 0;
        const ctx = cctx,
            t = state.t,
            k = t.k,
            ww = S0 * k;
        // 不再放大到一定倍率就完全消失——保留一個最低亮度，放大再多也還是看得到雲
        // （這會讓原本「縮到一定程度就整個跳過不畫」的效能優化失效，放大時雲會持續佔用一點點效能）
        const fade = Math.max(0.25, Math.min(1, (4.5 - k) / 2.5));
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        if (state.anim && !reduceMotion.matches) cloudT += dt;
        const cd = ctx.canvas.width / W;
        ctx.setTransform(cd, 0, 0, cd, 0, 0);
        const sc = Math.pow(Math.min(k, 30), 0.6); // 位置完全跟著地圖；大小只略微放大，放大超過30倍就不再變大，免得整片白
        const list = [];
        for (const c of clouds) {
            const sp = c.pool[c.si];
            if (!sp) continue;
            // 生成 / 消散：完全散掉的那一刻換個緯度、外形、大小，下一輪在別處重新長出來
            const life = smooth01((Math.sin(cloudT * c.lf + c.lp) + 0.75) / 0.85);
            if (life <= 0) {
                if (!c.gone) {
                    c.gone = true;
                    c.lat = -42 + Math.random() * 104;
                    c.si = Math.floor(Math.random() * c.pool.length);
                    c.w = c.cirrus ? 60 + Math.random() * 50 : 26 + Math.random() * 44;
                }
                continue;
            }
            c.gone = false;
            const lon = c.lon + cloudT * CLOUD_WIND * c.v;
            const fx = ((((lon + 180) / 360) % 1) + 1) % 1;
            // 長出來時從小慢慢變大、橫向微微伸縮，不是整朵直接淡入
            const w = c.w * sc * (0.78 + 0.22 * life) * (1 + 0.04 * Math.sin(cloudT * c.lf * 3 + c.lp)),
                h = w * sp.ratio;
            const y = t.applyY(projection([0, c.lat])[1]) - h * 0.6;
            if (y > H || y + h < 0) continue;
            let nb = -1;
            for (const x0 of [t.x + fx * ww - ww, t.x + fx * ww, t.x + fx * ww + ww]) {
                const x = x0 - w / 2;
                if (x < W + w * 0.3 && x + w * 1.3 > 0) {
                    if (nb < 0) nb = nightBrightAt(lon, c.lat);
                    list.push([c, sp, x, y, w, h, life, nb]);
                }
            }
        }
        // 先畫全部雲影（往右下偏，光從左上來；夜晚沒有太陽就沒有影子），再畫雲
        for (const [c, sp, x, y, w, h, life, nb] of list) {
            if (c.cirrus || nb < 0.05) continue;
            ctx.globalAlpha = 0.24 * fade * life * nb;
            ctx.drawImage(sp.shadow, 1, 1, sp.shadow.width - 2, sp.shadow.height - 2, x + w * 0.16, y + w * 0.3, w, h);
        }
        // 依晨昏線交叉淡入：夜晚（暗藍灰）→ 白天（白），晨昏帶再疊一層暖橘粉
        for (const [c, sp, x, y, w, h, life, nb] of list) {
            const a = c.a * fade * life,
                tw = Math.max(0, 1 - Math.abs(nb - 0.5) * 2.6),
                px = w * cd;
            if (nb < 0.98) {
                ctx.globalAlpha = a * (1 - nb);
                ctx.drawImage(mipPick(sp.night, px), x, y, w, h);
            }
            if (nb > 0.02) {
                ctx.globalAlpha = a * nb;
                ctx.drawImage(mipPick(sp.day, px), x, y, w, h);
            }
            if (tw > 0.02) {
                ctx.globalAlpha = a * tw * 0.85;
                ctx.drawImage(mipPick(sp.dusk, px), x, y, w, h);
            }
            if (!c.cirrus) cloudHits.push({ cx: x + w * 0.5, cy: y + h * 0.55, rx: w * 0.4, ry: h * 0.28, a: a });
        }
        ctx.globalAlpha = 1;
    }
    const smooth01 = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));

    // 北歐極光：用低解析度的大張畫布畫結光簾（預先繪好的 1×128 漸層條拉伸、疊加），24fps，不在畫面內或放大太多就不畫
    const AURORA = { cv: null, ctx: null, sprites: null, acc: 0, t: 0, drawn: false, freshFrame: false };
    // 光簾的一束：直向是顏色漸層，橫向是高斯柔邊（以前是 1px 寬硬拉成長方形，一條條直線很明顯）
    function auroraSprites() {
        const SW = 32,
            SH = 128;
        const mk = (stops) => {
            const c = document.createElement('canvas');
            c.width = SW;
            c.height = SH;
            const g = c.getContext('2d'),
                gr = g.createLinearGradient(0, SH, 0, 0);
            stops.forEach(([o, col]) => gr.addColorStop(o, col));
            g.fillStyle = gr;
            g.fillRect(0, 0, SW, SH);
            const img = g.getImageData(0, 0, SW, SH),
                d = img.data;
            for (let x = 0; x < SW; x++) {
                const u = (x + 0.5 - SW / 2) / (SW * 0.22),
                    k = Math.exp(-u * u);
                for (let y = 0; y < SH; y++) d[(y * SW + x) * 4 + 3] *= k;
            }
            g.putImageData(img, 0, 0);
            return c;
        };
        return [
            mk([
                [0, 'rgba(60,255,160,0)'],
                [0.08, 'rgba(150,255,205,.9)'],
                [0.3, 'rgba(70,235,150,.55)'],
                [0.65, 'rgba(60,180,220,.24)'],
                [1, 'rgba(150,90,230,0)'],
            ]),
            mk([
                [0, 'rgba(120,255,200,0)'],
                [0.12, 'rgba(90,240,230,.65)'],
                [0.45, 'rgba(110,140,255,.32)'],
                [0.8, 'rgba(200,90,240,.26)'],
                [1, 'rgba(230,80,200,0)'],
            ]),
        ];
    }
    function drawAurora(dt) {
        if (FX_OFF.has('aurora')) return;
        const A = AURORA;
        if (!A.cv) {
            A.cv = $('#aurora');
            if (!A.cv) return;
            A.ctx = A.cv.getContext('2d');
            A.sprites = auroraSprites();
        }
        if (!W || !projection) return;
        if (state.anim && !reduceMotion.matches) A.t += dt;
        A.acc += dt;
        // 藍眼淚（drawBiolum）跟極光共用這張畫布，但它本身沒有節流：如果極光這一幀被節流跳過（沒有
        // clearRect），藍眼淚卻還是每幀都照畫，疊加在沒清除的舊畫面上，會越疊越亮、而且等於沒被節流，
        // 用 freshFrame 告訴它「這幀沒有真的清版，先別畫」，兩邊共用同一個 24fps 節奏
        A.freshFrame = false;
        if (A.acc < 1 / Math.min(24, fxFps()) && A.drawn && !fxViewMoved) return;
        A.acc = 0;
        A.freshFrame = true;
        const S = 0.4,
            cw = Math.max(1, Math.ceil(W * S)),
            ch = Math.max(1, Math.ceil(H * S));
        if (A.cv.width !== cw || A.cv.height !== ch) {
            A.cv.width = cw;
            A.cv.height = ch;
        }
        const ctx = A.ctx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cw, ch);
        A.drawn = true;
        // 不再放大到一定倍率就完全淡出看不到——保留一個最低亮度，放大再多也還是看得到極光
        const fade = Math.max(0.35, Math.min(1, (9 - state.t.k) / 3));
        const LON0 = -6,
            LON1 = 44,
            N = 90;
        // 經度在 Mercator 上是線性的：從中心經度推算，不用 screenXY（它會把畫面左邊外的經度繞到右邊那份世界，
        // 放大時光簾起點跑到終點右邊，整片光簾就不畫了）
        const wwA = S0 * state.t.k,
            xc = screenXY(18, 70)[0],
            lonX = (lon) => xc + ((lon - 18) / 360) * wwA;
        const xa = lonX(LON0),
            xb = lonX(LON1),
            yTop = screenXY(18, 80)[1],
            yBot = screenXY(18, 64)[1];
        if (xb < 0 || xa > W || yBot < 0 || yTop > H || xb <= xa) return;
        const T = A.t,
            gap = (xb - xa) / (N - 1),
            // 每一束寬約 3 個間距，彼此重疊融成一片光簾、只留柔和的光束紋理；放大很多時設上限，不然會塞滿畫面
            colW = Math.min(Math.max(4, gap * 3), 70),
            night = 0.7 + 0.3 * (1 - nightBrightAt(18, 69));
        ctx.globalCompositeOperation = 'lighter';
        for (let cu = 0; cu < 3; cu++) {
            const spr = A.sprites[cu === 1 ? 1 : 0],
                gain = [0.95, 0.65, 0.5][cu];
            for (let i = 0; i < N; i++) {
                const lon = LON0 + ((LON1 - LON0) * i) / (N - 1),
                    lat = 66.5 + cu * 2.2 + 2.4 * Math.sin(lon * 0.085 + cu * 1.9) + 0.9 * Math.sin(lon * 0.31 + T * 0.4 + cu);
                const x = lonX(lon),
                    y = screenXY(lon, lat)[1],
                    // 放大很多時這個高度也會跟著爆增，設一個上限避免光柱塞滿整個畫面
                    hpx = Math.min((y - screenXY(lon, lat + 9)[1]) * 1.15, 260);
                // 高度和亮度都只做低頻的緩慢起伏（光簾的皺褶），相鄰幾束接近，不會長短交錯變成一根根直線
                const env = Math.pow(Math.sin((Math.PI * i) / (N - 1)), 0.8),
                    ray = 0.8 + 0.13 * Math.sin(i * 0.15 + T * 0.45 + cu * 2) + 0.07 * Math.sin(i * 0.37 - T * 0.7),
                    h = hpx * ray,
                    sx = x + Math.sin(T * 0.5 + i * 0.12 + cu) * hpx * 0.06,
                    glow = 0.55 + 0.2 * Math.sin(T * 0.8 + i * 0.09 + cu) + 0.25 * Math.sin(i * 0.7 - T * 1.1 + cu * 1.3);
                ctx.globalAlpha = Math.max(0, fade * env * night * gain * glow);
                ctx.drawImage(spr, (sx - colW / 2) * S, (y - h) * S, colW * S, h * S);
            }
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    }

    // 藍眼淚（生物螢光海）：在特定海岸夜晚顯示藍色波光，仿北極光架構，共用同一個 canvas
    // 效能：24fps 節流、低解析度、放大太多（k>8）就不畫
    const BIOLUM_SPOTS = [
        // [中心經度, 中心緯度, 半徑度數, 方向角（光帶方向，0=水平）]
        { lon: 119.95, lat: 26.15, r: 0.15 }, // 馬祖列島：原本 r=0.8 太大，整個光環會畫到對岸陸地上，縮小到只貼著小島周邊海面
        { lon: 121.5, lat: 25.1, r: 0.5 }, // 台灣東北海岸
        { lon: -65.4, lat: 18.1, r: 1.0 }, // 波多黎各 Vieques
        { lon: 73.5, lat: 4.0, r: 1.2 }, // 馬爾地夫 Vaadhoo
        { lon: 150.7, lat: -35.1, r: 0.9 }, // 澳洲 Jervis Bay
    ];
    let _biolumSprite = null;
    function biolumSprite() {
        if (_biolumSprite) return _biolumSprite;
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 64;
        const g = c.getContext('2d'),
            gr = g.createLinearGradient(0, 64, 0, 0);
        gr.addColorStop(0, 'rgba(0,100,220,0)');
        gr.addColorStop(0.1, 'rgba(20,160,255,.85)');
        gr.addColorStop(0.35, 'rgba(40,220,255,.55)');
        gr.addColorStop(0.65, 'rgba(60,180,255,.25)');
        gr.addColorStop(1, 'rgba(100,220,255,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 1, 64);
        _biolumSprite = c;
        return c;
    }
    function drawBiolum(dt) {
        if (FX_OFF.has('biolum') || FX_OFF.has('aurora')) return; // 藍眼淚和極光共用 canvas，關極光時也必須關
        const A = AURORA; // 共用 canvas / ctx / acc / t
        if (!A.cv || !W || !projection) return;
        if (!A.freshFrame) return; // 這幀極光沒有真的清版重畫，藍眼淚也跟著跳過，不然會疊加變亮
        // 不再放大到一定倍率就完全淡出看不到——保留一個最低亮度
        const fade0 = Math.max(0.35, Math.min(1, (9 - state.t.k) / 3));
        const ctx = A.ctx,
            S = 0.4,
            T = A.t;
        const spr = biolumSprite();
        ctx.globalCompositeOperation = 'lighter';
        for (const sp of BIOLUM_SPOTS) {
            // 這個點本身就離畫面很遠（例如看東亞的時候，馬爾地夫/波多黎各根本不在螢幕附近），
            // 先用一次 screenXY 判斷就跳過整組 28 個點，不用每個點都算一次 screenXY
            const [scx, scy] = screenXY(sp.lon, sp.lat);
            if (scx < -300 || scx > W + 300 || scy < -300 || scy > H + 300) continue;
            const night = 1 - nightBrightAt(sp.lon, sp.lat);
            if (night < 0.3) continue; // 白天跳過
            const fade = fade0 * Math.max(0, (night - 0.3) / 0.7);
            // 沿海岸線排 N 個發光點
            const N = 28,
                r = sp.r;
            for (let i = 0; i < N; i++) {
                const a = (i / N) * Math.PI * 2;
                const lon = sp.lon + Math.cos(a) * r * 1.8,
                    lat = sp.lat + Math.sin(a) * r * 0.6;
                const [x, y] = screenXY(lon, lat);
                if (x < -80 || x > W + 80 || y < -80 || y > H + 80) continue;
                // 波光：每個點高度隨時間 sin 波動
                const wave = 0.45 + 0.35 * Math.sin(i * 0.65 + T * 2.2 + sp.lon * 0.1) + 0.2 * Math.sin(i * 1.3 - T * 1.5);
                // 放大很多時高度也會爆增，設一個上限避免整條變成一大片色塊
                const hpx = Math.min(Math.max(4, (screenXY(lon, lat + r * 0.5)[1] - y) * -1.2), 50);
                const env = Math.pow(Math.sin((Math.PI * i) / N), 0.5); // 淡入淡出
                const colW = Math.max(2, hpx * 0.9);
                ctx.globalAlpha = Math.max(0, fade * env * wave * 0.75);
                ctx.drawImage(spr, 0, 0, 1, 64, (x - colW / 2) * S, (y - hpx * wave) * S, colW * S, hpx * wave * S);
            }
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    }

    // ── 煙火 & 烏雲效果 ───────────────────────────────────────────────────────
    // 主要指數漲≥2%：上空放煙火；跌≥2%：上空出現烏雲+雨滴
    // 使用 #wfx canvas（疊在 #map 上面，蓋過動物與地標；卡片的區域每幀挖空，不擋卡片）
    const WEATHER_T = { t: 0, cv: null, ctx: null, hadFx: false }; // 獨立時間，不和極光共用

    // 預繪 sprite：煙火粒子（小圓點漸層）、烏雲（積雨雲外形）
    let _fwSprites = new Map(),
        _cloudSprite = null;
    // 依顏色快取 sprite（白核心 → 該顏色 → 透明），避免 shadowBlur 的昂貴即時運算
    function fwSprite(col) {
        const key = col.join(',');
        if (_fwSprites.has(key)) return _fwSprites.get(key);
        const c = document.createElement('canvas');
        c.width = 16;
        c.height = 16;
        const g = c.getContext('2d'),
            gr = g.createRadialGradient(8, 8, 0, 8, 8, 8);
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(0.35, `rgba(${col[0]},${col[1]},${col[2]},1)`);
        gr.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
        g.fillStyle = gr;
        g.fillRect(0, 0, 16, 16);
        _fwSprites.set(key, c);
        return c;
    }
    // 烏雲 sprite：像真的積雨雲一樣是「一整團」——一個偏一邊的高聳主雲塔、旁邊兩個中型肩部、
    // 邊緣只有一兩個小雲團，大小都不一樣，再加一個靠下的雲團把底部連起來（底部高低不齊，不會一刀切平）。
    // 每團上面受光偏亮，整朵雲下半部再壓暗。預先畫好 3 種外形，各國用不同的一張
    const STORM_W = 192,
        STORM_H = 120;
    // 共用一張離屏畫布畫整團烏雲（只會變大不會縮小，避免每幀重新配置）
    let _stormBuf = null;
    function stormBuf(w, h) {
        if (!_stormBuf) _stormBuf = document.createElement('canvas');
        if (_stormBuf.width < w) _stormBuf.width = w;
        if (_stormBuf.height < h) _stormBuf.height = h;
        return _stormBuf;
    }
    function stormSprites() {
        if (_cloudSprite) return _cloudSprite;
        const mk = (seed, side) => {
            const r = rng(seed),
                j = (v) => v + (r() - 0.5) * 0.05, // 位置微抖
                s = (v) => v * (0.88 + r() * 0.24), // 大小微抖
                tx = side > 0 ? 0.4 : 0.6;
            // [x(寬度比例), y(高度比例), 半徑(高度比例)]，由後往前畫
            const puffs = [
                [j(tx), j(0.46), s(0.32)], // 主雲塔
                [j(tx + side * 0.25), j(0.57), s(0.23)], // 肩部（中）
                [j(tx - side * 0.21), j(0.62), s(0.19)], // 另一側（中偏小）
                [j(tx + side * 0.37), j(0.66), s(0.13)], // 邊緣小雲團（只留一顆，太多小球反而不自然）
                [j(tx + side * 0.05), j(0.68), s(0.2)], // 前下方把底部連起來
            ];
            const c = document.createElement('canvas');
            c.width = STORM_W;
            c.height = STORM_H;
            const g = c.getContext('2d');
            const P = puffs.map(([x, y, rr]) => {
                const R = rr * STORM_H;
                // 留邊：雲團（含邊緣小凸起）不要超出畫布被切掉
                return [Math.max(R * 1.15 + 2, Math.min(STORM_W - R * 1.15 - 2, x * STORM_W)), y * STORM_H, R];
            });
            // 大雲團上緣再長幾顆不規則的小凸起（像花椰菜），輪廓才不會是一顆顆光滑的球；
            // 小凸起只加在外形上、不另外打光，看起來是大雲團表面的起伏，不會變成一堆小球
            const bumps = [];
            for (const [x, y, R] of P) {
                if (R < STORM_H * 0.17) continue;
                const n = 2 + Math.floor(r() * 3);
                for (let i = 0; i < n; i++) {
                    const a = -Math.PI * (0.12 + r() * 0.76),
                        br = R * (0.22 + r() * 0.2);
                    bumps.push([x + Math.cos(a) * R * 0.86, Math.max(br + 1, y + Math.sin(a) * R * 0.86), br]);
                }
            }
            // 先用統一的底色填滿整朵雲的外形，雲內部就不會有一圈一圈的硬邊（不然會像一串葡萄）。
            // 顏色：真的積雨雲不是單一灰色，是「頂部被陽光照到的銀白 → 中段帶藍的石板色 → 雲底很深的靛灰」，
            // 明暗差要拉開，雲才有體積感；舊版從頭到尾都在中灰附近，看起來就是一團灰
            // 11-19 調整：舊版底色太深（#46506e）、受光與銀邊又太亮，明暗對比過強像貼紙。
            // 改成中間調的藍灰雨雲，亮部與暗部都收斂，整體更像真的陰天雲
            g.fillStyle = '#5f677b';
            g.beginPath();
            for (const [x, y, rr] of P.concat(bumps)) {
                g.moveTo(x + rr, y);
                g.arc(x, y, rr, 0, Math.PI * 2);
            }
            g.fill();
            g.globalCompositeOperation = 'source-atop';
            // 整朵雲由上往下：頂部偏亮的藍灰、往下漸暗
            const sky = g.createLinearGradient(0, 0, 0, STORM_H);
            sky.addColorStop(0, 'rgba(206,210,222,.5)');
            sky.addColorStop(0.55, 'rgba(150,158,178,.12)');
            sky.addColorStop(1, 'rgba(150,158,178,0)');
            g.fillStyle = sky;
            g.fillRect(0, 0, STORM_W, STORM_H);
            // 每團雲球的上方加一塊受光（左上方的光，偏暖的銀白），由後往前畫，前排的亮頂會蓋在後排的暗部上
            for (const [x, y, rr] of P) {
                const gr = g.createRadialGradient(x - rr * 0.25, y - rr * 0.62, 0, x - rr * 0.1, y - rr * 0.3, rr * 1.1);
                gr.addColorStop(0, 'rgba(222,225,233,.46)');
                gr.addColorStop(0.45, 'rgba(176,182,198,.2)');
                gr.addColorStop(1, 'rgba(150,156,176,0)');
                g.fillStyle = gr;
                g.fillRect(x - rr * 1.2, y - rr * 1.6, rr * 2.4, rr * 2.6);
                // 雲球下緣的陰影（偏靛藍），前後層次才分得出來
                const sh = g.createRadialGradient(x + rr * 0.1, y + rr * 0.85, 0, x, y + rr * 0.85, rr);
                sh.addColorStop(0, 'rgba(44,48,62,.2)');
                sh.addColorStop(1, 'rgba(60,66,84,0)');
                g.fillStyle = sh;
                g.fillRect(x - rr * 1.1, y - rr * 0.1, rr * 2.2, rr * 2);
            }
            // 雲底：很深的靛灰，是「要下雨」的感覺
            const under = g.createLinearGradient(0, STORM_H * 0.42, 0, STORM_H);
            under.addColorStop(0, 'rgba(58,64,82,0)');
            under.addColorStop(1, 'rgba(42,46,60,.6)');
            g.fillStyle = under;
            g.fillRect(0, 0, STORM_W, STORM_H);
            // 外緣一圈細細的亮邊（逆光的銀邊），輪廓從深色地圖上跳出來
            g.globalCompositeOperation = 'source-over';
            const rim = document.createElement('canvas');
            rim.width = STORM_W;
            rim.height = STORM_H;
            const rg = rim.getContext('2d');
            rg.drawImage(c, 0, 0);
            rg.globalCompositeOperation = 'source-in';
            rg.fillStyle = 'rgba(214,220,232,.22)';
            rg.fillRect(0, 0, STORM_W, STORM_H * 0.62);
            rg.globalCompositeOperation = 'destination-out';
            rg.drawImage(c, 0, 1.6);
            g.drawImage(rim, 0, 0);
            // 邊緣柔化一點，才不會像剪紙
            const out = document.createElement('canvas');
            out.width = STORM_W;
            out.height = STORM_H;
            const o = out.getContext('2d');
            o.filter = 'blur(1.6px)';
            o.drawImage(c, 0, 0);
            return out;
        };
        return (_cloudSprite = [mk(11, 1), mk(29, -1), mk(47, 1)]);
    }

    // 煙火：每個國家同時只有一顆煙火（發射 → 升空 → 爆炸成多層同心圓 → 一起變大 → 閃爍淡出）
    const FW_STATE = new Map(); // s → shell 物件
    // 3 層同心圓：[該層點數, 半徑比例(相對最外層), 展開延遲(秒)]
    const FW_RINGS = [
        { n: 10, scale: 1.0, delay: 0 }, // 最外層：先展開
        { n: 14, scale: 0.65, delay: 0.12 }, // 中層：稍晚一點
        { n: 8, scale: 0.3, delay: 0.22 }, // 內層：最晚展開，製造層次感
    ];
    const FW_COLORS = [
        [255, 255, 180],
        [255, 80, 80],
        [80, 200, 255],
        [255, 120, 255],
        [80, 255, 160],
        [255, 160, 40],
    ];
    // 推進單一國家的煙火狀態機；cx,cy 是旗幟上方的天空座標
    function stepFw(key, T, dt, cx, cy) {
        let sh = FW_STATE.get(key);
        if (!sh || sh.phase === 'done') {
            // 還沒輪到發射：等待隨機間隔
            if (sh && sh.phase === 'done' && T < sh.nextAt) return sh;
            sh = {
                phase: 'launch',
                x: cx + (Math.random() - 0.5) * 20,
                y: cy + 55, // 從旗幟上方一點的位置發射
                ty: cy - 35 - Math.random() * 25, // 爆炸高度
                t: 0,
                col: FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)],
                // 每層每點各自的閃爍相位
                seeds: FW_RINGS.map((ring) => Array.from({ length: ring.n }, () => Math.random() * 10)),
            };
            // 火花：每顆有自己的方向、初速、顏色（主色＋少量第二色），爆開後減速、受重力往下墜
            const col2 = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];
            const N = 30;
            sh.parts = Array.from({ length: N }, (_, i) => ({
                a: (i / N) * Math.PI * 2 + (Math.random() - 0.5) * 0.25,
                v: 0.78 + Math.random() * 0.3,
                col: Math.random() < 0.25 ? col2 : sh.col,
                tw: Math.random() * 10,
            }));
            FW_STATE.set(key, sh);
        }
        sh.t += dt;
        if (sh.phase === 'launch') {
            const dur = 0.5;
            const p = Math.min(1, sh.t / dur);
            sh.y = cy + 55 + (sh.ty - (cy + 55)) * (1 - Math.pow(1 - p, 2)); // ease-out 上升
            if (p >= 1) {
                sh.phase = 'burst';
                sh.t = 0;
                sh.bx = sh.x;
                sh.by = sh.ty;
            }
        } else if (sh.phase === 'burst') {
            const dur = 1.9;
            const p = Math.min(1, sh.t / dur);
            sh.maxRadius = 42 * (1 - Math.pow(1 - p, 2)); // 最外層半徑上限（ease-out）
            // 亮度曲線：前 70% 維持全亮，最後 30% 才淡出（避免整段都在變暗，看起來忽隱忽現）
            sh.fade = p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3);
            if (sh.t >= dur) {
                sh.phase = 'done';
                sh.nextAt = T + 0.8 + Math.random() * 1.0; // 下一顆的間隔
            }
        }
        return sh;
    }

    function drawWeather(dt) {
        if (FX_OFF.has('wfx')) return;
        // 畫在獨立的 #wfx canvas：疊在 #map 上面（烏雲要蓋過 101 等地標才自然），最後把卡片所在的區域挖空，手機畫面上才不會擋到卡片的數值
        const WT = WEATHER_T;
        if (!WT.cv) {
            WT.cv = $('#wfx');
            if (!WT.cv) return;
            WT.ctx = WT.cv.getContext('2d');
        }
        if (!W || !projection) return;
        if (!state.maps || !state.maps.length) return;
        // 先檢查這一幀有沒有任何 pin 的市場漲跌幅達標：完全沒有、而且上一幀也沒東西要清，
        // 就整個跳過（連 resize / clearRect 都不用），不要每幀都空轉清一張其實沒畫東西的畫布
        const active = state.maps.some((m) => m.pin && state.quotes[m.s] && Math.abs(state.quotes[m.s].pct) >= BIG_MOVE);
        if (!active && !WT.hadFx) return;
        // 節流：地圖沒動時用 fxFps（有焦點 30fps、沒焦點 10fps），累積的 dt 一次補上，動畫速度不變
        WT.acc = (WT.acc || 0) + dt;
        if (active && WT.hadFx && !fxViewMoved && WT.acc < 1 / fxFps()) return;
        dt = WT.acc;
        WT.acc = 0;
        WT.t += dt;
        const T = WT.t;
        const ctx = WT.ctx;
        const wd = fxDpr();
        const cw = Math.round(W * wd),
            ch = Math.round(H * wd);
        if (WT.cv.width !== cw || WT.cv.height !== ch) {
            WT.cv.width = cw;
            WT.cv.height = ch;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cw, ch);
        WT.hadFx = active;
        if (!active) return; // 剛清掉最後一次效果，這幀本身沒有東西要畫
        ctx.setTransform(wd, 0, 0, wd, 0, 0);
        const cspr = stormSprites();

        for (const m of state.maps) {
            if (!m.pin) continue;
            const q = state.quotes[m.s];
            if (!q || Math.abs(q.pct) < BIG_MOVE) {
                FW_STATE.delete(m.s);
                continue;
            }
            const [sx, sy] = screenXY(m.lon, m.lat);
            if (sx < -100 || sx > W + 100 || sy < -80 || sy > H + 80) continue;
            // 用固定螢幕像素位移到旗幟上方（不用經緯度位移：高倍率縮放時緯度位移換算的像素會爆增，
            // 導致放大到單一國家時煙火被推到畫面外完全看不到）
            const skyY = sy - 70;

            if (q.pct >= BIG_MOVE) {
                // ── 煙火：發射上升 → 爆炸成圓球 → 慢慢變大 → 閃爍淡出 ──
                const sh = stepFw(m.s, T, dt, sx, skyY);
                if (sh.phase === 'launch') {
                    // 上升軌跡：亮點 + 拖尾（原本墊了一層深色暈提升對比，但在亮色底圖上看起來像黑煙，拿掉）
                    // 上升：一條往下淡出的細尾巴＋頂端的亮點（平塗，不發光）
                    const [r, g, b] = sh.col;
                    const tail = ctx.createLinearGradient(0, sh.y, 0, sh.y + 16);
                    tail.addColorStop(0, `rgba(255,236,190,.9)`);
                    tail.addColorStop(1, `rgba(255,236,190,0)`);
                    ctx.globalCompositeOperation = 'source-over';
                    ctx.globalAlpha = 1;
                    ctx.strokeStyle = tail;
                    ctx.lineWidth = 1.6;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo(sh.x, sh.y);
                    ctx.lineTo(sh.x + Math.sin(sh.t * 20) * 0.6, sh.y + 16);
                    ctx.stroke();
                    ctx.fillStyle = `rgb(${Math.min(255, r + 80)},${Math.min(255, g + 80)},${Math.min(255, b + 80)})`;
                    ctx.beginPath();
                    ctx.arc(sh.x, sh.y, 2, 0, Math.PI * 2);
                    ctx.fill();
                } else if (sh.phase === 'burst') {
                    // 11-19 改版：火花從中心往外噴（初速快、空氣阻力慢慢減速）、受重力往下墜，每顆拖一小段尾巴；
                    // 平塗顏色、不再用 lighter 疊出發光圓點，跟 2.5D 圖示的扁平風格一致，看起來也比較像真的煙火
                    const tt = sh.t,
                        DRAG = 2.4,
                        REACH = 46, // 爆開的半徑（px）
                        GRAV = 26; // 重力（px/s²）
                    const posAt = (p, u) => {
                        const d = REACH * p.v * (1 - Math.exp(-DRAG * u));
                        return [sh.bx + Math.cos(p.a) * d, sh.by + Math.sin(p.a) * d * 0.85 + 0.5 * GRAV * u * u];
                    };
                    ctx.globalCompositeOperation = 'source-over';
                    ctx.lineCap = 'round';
                    // 剛爆開的一瞬間：中心一團白光
                    if (tt < 0.18) {
                        ctx.globalAlpha = 1 - tt / 0.18;
                        ctx.fillStyle = '#fffbe6';
                        ctx.beginPath();
                        ctx.arc(sh.bx, sh.by, 4 + tt * 30, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    for (const p of sh.parts) {
                        const [x1, y1] = posAt(p, tt),
                            [x0, y0] = posAt(p, Math.max(0, tt - 0.16));
                        // 後段火花會閃爍、慢慢熄滅
                        const late = Math.max(0, (tt - 0.9) / 0.8);
                        const blink = late > 0 ? 0.55 + 0.45 * Math.sin(T * 28 + p.tw) : 1;
                        const a = sh.fade * blink;
                        if (a <= 0.02) continue;
                        const [r, g, b] = p.col;
                        ctx.globalAlpha = a * 0.55;
                        ctx.strokeStyle = `rgb(${r},${g},${b})`;
                        ctx.lineWidth = 1.6;
                        ctx.beginPath();
                        ctx.moveTo(x0, y0);
                        ctx.lineTo(x1, y1);
                        ctx.stroke();
                        // 火花的頭：亮一點的同色小圓點
                        ctx.globalAlpha = a;
                        ctx.fillStyle = `rgb(${Math.min(255, r + 60)},${Math.min(255, g + 60)},${Math.min(255, b + 60)})`;
                        ctx.beginPath();
                        ctx.arc(x1, y1, 1.6, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
                ctx.globalCompositeOperation = 'source-over';
            } else {
                // ── 烏雲 + 雨 + 閃電：有「形成→消散→重新形成」的呼吸週期，不會一直擋住卡片 ──
                const CYCLE = 7; // 一次呼吸週期秒數
                // 每個國家用代碼算一個固定相位偏移，週期才不會同步，看起來更自然
                let seed = 0;
                for (let ci = 0; ci < m.s.length; ci++) seed = (seed * 31 + m.s.charCodeAt(ci)) % 9973;
                const offset = ((seed % 1000) / 1000) * CYCLE;
                const phase = ((T + offset) % CYCLE) / CYCLE; // 0~1
                // 半正弦波：0 時完全消散（看得到卡片）、0.5 時完全成形（最濃）、1 時又回到消散
                const breath = Math.sin(phase * Math.PI);
                if (breath < 0.03) continue; // 幾乎消散時直接跳過，省運算，也確保卡片完全看得清楚

                const k = state.t.k;
                // 雲的視覺範圍至少要跟煙火爆炸範圍（半徑約 42px）差不多大，不然旁邊有煙火對比會顯得烏雲很小
                const grow = 0.82 + breath * 0.18; // 成形時雲慢慢鼓起來
                const cloudW = Math.max(54, Math.min(124, 96 / Math.sqrt(Math.max(1, k * 0.7)))) * grow;
                const cloudH = cloudW * (STORM_H / STORM_W);
                const fade = Math.min(1, breath * 1.6); // 很快變濃，中間一段時間維持全濃
                const rainAmt = Math.max(0, Math.min(1, (breath - 0.3) / 0.4)); // 雲夠濃了才開始下雨
                const baseY = skyY + cloudH * 0.28; // 雲底大概的位置，雨從這裡往下（起點藏在雲裡）
                const WIND = 0.28; // 雨被風吹斜

                // 1) 雨幕：雲底下一條往下淡出的灰藍色斜帶，讓下雨的區域看起來有「一片雨」的感覺
                if (rainAmt > 0) {
                    const rw = cloudW * 0.6,
                        rh = 46;
                    const gr = ctx.createLinearGradient(0, baseY, 0, baseY + rh);
                    gr.addColorStop(0, 'rgba(110,120,140,.22)');
                    gr.addColorStop(1, 'rgba(110,120,140,0)');
                    ctx.globalAlpha = rainAmt * fade;
                    ctx.fillStyle = gr;
                    ctx.beginPath();
                    ctx.moveTo(sx - rw / 2, baseY);
                    ctx.lineTo(sx + rw / 2, baseY);
                    ctx.lineTo(sx + rw / 2 - rh * WIND, baseY + rh);
                    ctx.lineTo(sx - rw / 2 - rh * WIND, baseY + rh);
                    ctx.closePath();
                    ctx.fill();

                    // 2) 雨絲：遠近兩層（遠的細、淡、慢；近的長、亮、快），每滴 x 位置和速度都固定亂數，不會排成整齊一列
                    ctx.lineCap = 'round';
                    for (let layer = 0; layer < 2; layer++) {
                        const near = layer === 1,
                            n = near ? 14 : 18,
                            len = near ? 12 : 8,
                            fall = near ? 50 : 40;
                        ctx.lineWidth = near ? 1.5 : 1;
                        ctx.strokeStyle = near ? 'rgb(200,212,232)' : 'rgb(170,182,204)';
                        const rr = rng(seed * 7 + layer * 101);
                        for (let i = 0; i < n; i++) {
                            const ux = rr() - 0.5,
                                sp = (near ? 1.5 : 1.1) * (0.8 + rr() * 0.4),
                                p = (rr() + T * sp) % 1;
                            const y0 = baseY + p * fall,
                                x0 = sx + ux * cloudW * 0.6 - p * fall * WIND;
                            ctx.globalAlpha = Math.sin(p * Math.PI) * (near ? 0.85 : 0.55) * rainAmt * fade;
                            ctx.beginPath();
                            ctx.moveTo(x0, y0);
                            ctx.lineTo(x0 - len * WIND, y0 + len);
                            ctx.stroke();
                        }
                    }
                }

                // 3) 閃電：雲最濃的時候偶爾劈一下（亮一下 → 暗 → 再亮一下，像真的雷光閃兩次）
                const lt = (T + offset * 1.7) % 3.4;
                const flash = breath > 0.75 ? (lt < 0.1 ? 1 : lt < 0.17 ? 0 : lt < 0.32 ? 0.7 : 0) : 0;
                if (flash > 0) {
                    const strike = Math.floor((T + offset * 1.7) / 3.4);
                    const br = rng(seed * 13 + strike);
                    let bx = sx + (br() - 0.5) * cloudW * 0.4,
                        by = baseY - 4;
                    const pts = [[bx, by]];
                    const segs = 5,
                        dropY = 34 + br() * 14;
                    for (let i = 1; i <= segs; i++) {
                        bx += (br() - 0.5) * 12 - 1.5;
                        by += dropY / segs;
                        pts.push([bx, by]);
                    }
                    ctx.globalCompositeOperation = 'lighter';
                    for (const [lw, col, a] of [
                        [5, 'rgb(150,140,255)', 0.35],
                        [1.6, 'rgb(255,255,235)', 1],
                    ]) {
                        ctx.lineWidth = lw;
                        ctx.lineJoin = 'round';
                        ctx.strokeStyle = col;
                        ctx.globalAlpha = a * flash * fade;
                        ctx.beginPath();
                        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
                        ctx.stroke();
                    }
                    ctx.globalCompositeOperation = 'source-over';
                }

                // 4) 雲本體：一整團（各國用不同外形），緩慢飄動。
                // 先在離屏畫布上以不透明畫好，閃電時才能只照亮雲的形狀（source-atop），再整團一起淡入淡出
                const CLOUD_DEFS = [{ spr: seed % 3, dx: 0, dy: 0, scale: 1, a: 1 }];
                const bw = Math.ceil(cloudW * 1.12),
                    bh = Math.ceil(cloudH * 1.2);
                const bpw = Math.ceil(bw * wd),
                    bph = Math.ceil(bh * wd);
                const buf = stormBuf(bpw, bph);
                const bg = buf.getContext('2d');
                bg.setTransform(1, 0, 0, 1, 0, 0);
                bg.clearRect(0, 0, buf.width, buf.height);
                bg.setTransform(wd, 0, 0, wd, 0, 0);
                for (let ci = 0; ci < CLOUD_DEFS.length; ci++) {
                    const d = CLOUD_DEFS[ci];
                    const w = cloudW * d.scale,
                        h = cloudH * d.scale;
                    const cx2 = bw / 2 + d.dx * cloudW + Math.sin(T * 0.25 + ci * 2.1) * 3,
                        cy2 = bh / 2 + d.dy * cloudH + Math.cos(T * 0.2 + ci * 1.5) * 2;
                    bg.globalAlpha = d.a;
                    bg.drawImage(cspr[d.spr], cx2 - w / 2, cy2 - h / 2, w, h);
                }
                // 打雷時整團雲從裡面被照亮
                if (flash > 0) {
                    bg.setTransform(1, 0, 0, 1, 0, 0);
                    bg.globalCompositeOperation = 'source-atop';
                    bg.globalAlpha = 0.3 * flash;
                    bg.fillStyle = '#d8d4ff';
                    bg.fillRect(0, 0, buf.width, buf.height);
                    bg.globalCompositeOperation = 'source-over';
                }
                bg.globalAlpha = 1;
                ctx.globalAlpha = fade * 0.92; // 稍微透一點，邊緣跟底圖融在一起，不像一塊硬貼上去的灰色
                ctx.drawImage(buf, 0, 0, bpw, bph, sx - bw / 2, skyY - bh / 2, bpw / wd, bph / wd);
            }
        }
        // #wfx 疊在 #map 上面（烏雲才會蓋過 101 等地標圖示）；卡片所在的區域挖空，不擋卡片的數值。
        // 卡片位置每 0.25 秒或地圖移動時才重新量一次，不用每幀都 getBoundingClientRect
        if (!WT.cards || fxViewMoved || T - WT.cardsAt > 0.25) {
            const s0 = WT.cv.getBoundingClientRect();
            WT.cards = [];
            for (const el of document.querySelectorAll('#map .bk, #map .tk')) {
                const r = el.getBoundingClientRect();
                if (r.width > 0 && r.height > 0)
                    WT.cards.push([r.left - s0.left - 2, r.top - s0.top - 2, r.width + 4, r.height + 4]);
            }
            WT.cardsAt = T;
        }
        if (WT.cards.length) {
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = 'destination-out';
            ctx.fillStyle = '#000';
            for (const [x, y, w, h] of WT.cards) ctx.fillRect(x, y, w, h);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    }

    function buildSvg() {
        svg = d3.select('#map');
        const cv = $('#terrain');
        tctx = cv.getContext('2d', { alpha: false });
        watchGpuLoss(cv);
        if (window.Sea) Sea.init($('#sea'), { bright: nightBrightAt, onReady: () => drawSea(0, true) });
        Terrain.init({
            dem: DEM_URL,
            img: IMG_URL,
            maxZ: MAX_TILE_Z,
            onUpdate: () => {
                noteTerrainTile(); // 圖示快照要等地形這一波圖磚畫完才開始做（見 assetGateOpen）
                scheduleTerrain();
            },
        });
        // 透明的觸控層，讓空白處也能拖曳 / 縮放
        svg.append('rect').attr('class', 'hit').attr('fill', 'transparent');

        // 國界放在獨立的 #borders SVG（在 #map 下面，CSS 用 will-change 讓兩者各自是一個合成圖層）：
        // 國界路徑點數多、描邊又寬，和動物放在同一張 SVG 時，動物每走一步弄髒的圖塊都要把國界整個重新光柵化一次；
        // 分開後動物動只會重畫 #map，國界只有平移 / 縮放 / 改顏色時才重畫
        gZoom = d3.select('#borders').append('g');
        // 東西向無限循環：國界畫兩份真的路徑（本體 + 右邊副本），平移時接在一起。
        // 不用 SVG <use> 複製，因為 Chrome 重建 <use> 副本時半透明填色會掉成預設的黑色。
        // gLand / gLine / gEdge 各是「兩個群組」的選取，資料綁定和上色會同時套到兩份。
        for (let i = 0; i < 2; i++) {
            const w = gZoom.append('g').attr('class', 'world');
            // 文明帝國式國界三層：寬而淡的漲跌色光暈（land）→ 清楚的漲跌色主線（line）→ 中央白色細線（edge）
            w.append('g').attr('class', 'land');
            w.append('g').attr('class', 'line');
            w.append('g').attr('class', 'edge');
        }
        gWorlds = gZoom.selectAll('g.world');
        gLand = gZoom.selectAll('g.land');
        gLine = gZoom.selectAll('g.line');
        gEdge = gZoom.selectAll('g.edge');
        // 地緣動畫場景（油輪、貨櫃船、無人機；geoscenes.js）：在裝飾動物之下，才不會壓在船上面
        gGeo = svg.append('g').attr('class', 'geo-layer').style('pointer-events', 'none');
        gDecor = svg.append('g').attr('class', 'decor').style('pointer-events', 'none');
        // 夜空星星層（在 terrain canvas 上、動物下）
        gStars = svg.insert('g', '.decor').attr('class', 'stars').style('pointer-events', 'none');
        buildStars();
        // 台股市值前十大公司的建築（corps.js），在動物和旗幟下面
        gCorp = svg.append('g');
        // 暫時不顯示台股前十大的公司建築：設成 true 就會恢復（corps.js 完整保留；不建立時 Corps.layout() 會回傳空陣列，
        // 排版、旗幟避讓和小人都不受影響）。市值排行的資料與旗幟上的前十大名單照常運作
        const SHOW_CORP_BUILDINGS = false;
        if (window.Corps && SHOW_CORP_BUILDINGS) Corps.build(gCorp.node(), { onPick: openCorp });
        // 原住民小人獨立一層，畫在公司建築上面：台灣縮小時整座島都是建築（小城市比島還大），小人才不會被蓋住看不見
        gFolk = svg.append('g').attr('class', 'folk-layer').style('pointer-events', 'none');
        // 央行、白宮等地標圖示
        gLm = svg.append('g').attr('class', 'landmarks');
        gMk = svg.append('g').attr('class', 'markers');
        // 天氣效果（烏雲/煙火）：在動物上、旗幟下
        gWeather = svg.append('g').attr('class', 'weather-layer').style('pointer-events', 'none');
        // 旗幟獨立一層畫在所有動物上方：不用再重排 DOM 節點（重排會讓 iOS Safari 的國旗圖片閃成空白）
        gBub = svg.append('g').attr('class', 'bubbles');
        // 商品 / 債券 / 利率 / 匯率 / 地緣 / 經濟數據的卡片
        gTopic = svg.append('g').attr('class', 'topics').style('display', 'none');
        // 冒險的各國風景明信片卡片（adventure.js），畫在最上層
        // 主角與飛機（adv-trip.js）要知道國家在螢幕上的位置（xy）、能把鏡頭移到出發地與目的地（fit），過關後同步概況卡的村幣（coins）
        if (window.Adventure)
            Adventure.init({
                layer: svg.append('g').node(),
                showSheet,
                toast,
                xy: screenXY,
                fit: advFit,
                relayout: scheduleLayout,
                coins: (n) => {
                    state.adv.cash = n;
                    if (state.layer === 'adventure') renderAdv();
                },
            });

        buildCritters();
        buildClouds();

        buildDefs();
        // #map 裡的 SMIL（保留動畫的圖，見 liveSymbol）不自己跑，由主迴圈 stepLive 以 LIVE_FPS 推進
        svg.node().pauseAnimations();
        const g = gMk
            .selectAll('g.mk')
            .data(state.maps, (d) => d.s)
            .enter()
            .append('g')
            .attr('class', 'mk')
            .on('click', (e, d) => tapCardTip(d, e))
            .on('mouseenter', (e, d) => setHover(d, true, e))
            .on('mouseleave', (e, d) => setHover(d, false, e));
        g.each(function (d) {
            const s = d3.select(this);
            // 3D 動物：原點就是牠腳踩的地面，會在自己國家附近走動，所以整組放在 walker 裡
            const an = s.append('g').attr('class', 'an');
            const wk = an.append('g').attr('class', 'walker');
            wk.append('ellipse').attr('class', 'ring'); // 開盤中：地面上擴散的光圈
            const shadow = wk.append('ellipse').attr('class', 'shadow');
            const body = wk.append('g').attr('class', 'body');
            const info = animalOf(d.a);
            if (info) {
                const img = body.append('image').attr('class', 'beast').attr('preserveAspectRatio', 'xMidYMax meet');
                setAnimHref(img.node(), info.src);
                // 同上：拿掉 feDropShadow，只靠貼地陰影橢圓（soft 濾鏡），省下持續重算模糊的 GPU 負擔
                // 圖檔載入失敗就退回 emoji
                img.on('error', () => {
                    img.remove();
                    body.append('text').attr('class', 'emoji').text(d.a);
                    scheduleLayout();
                });
            } else body.append('text').attr('class', 'emoji').text(d.a);
            // 沒有代表動物（d.a 空）：整塊走動區（光圈／陰影／emoji 備援）都不要顯示，也不要再接收滑鼠事件，
            // 不然會留下一個看不出是什麼的空殼圖形，滑鼠移上去還會跳出「XX的代表動物」這種沒有內容的提示框
            if (!info && !d.a) {
                an.style('display', 'none');
                s.style('pointer-events', 'none');
            }
            const mood = wk.append('text').attr('class', 'mood');
            walkers.set(d.s, {
                wk: wk.node(),
                body: body.node(),
                shadow: shadow.node(),
                mood: mood.node(),
                face: info ? info.face : 'L',
                gait: info ? info.gait : 'walk',
                x: 0,
                y: 0,
                tx: 0,
                ty: 0,
                wait: (hash(d.s) % 30) / 10,
                dir: 1,
                ph: 0,
            });
            // 文明帝國式城市旗幟：深色外框 + 金色細邊 + 內側淡金線，左上角放國旗
            const b = buildBanner(
                gBub
                    .append('g')
                    .attr('class', 'mk bk')
                    .on('click', (e) => tapCardTip(d, e))
                    .on('mouseenter', (e) => setHover(d, true, e, true))
                    .on('mouseleave', (e) => setHover(d, false, e, true))
                    .each(function () {
                        d.bk = this;
                    }),
            );
            const fs = flagSrc(d.flag);
            if (fs) {
                b.append('image').attr('class', 'flag').attr('href', fs).attr('preserveAspectRatio', 'none');
                b.append('rect').attr('class', 'flag-b').attr('rx', 1.5);
            }
            // 旗幟離自己的國家很遠時（電腦版），畫一條虛線連回動物，才看得出是哪個國家
            const ml = b.insert('g', ':first-child').attr('class', 'mlead').style('display', 'none');
            ml.append('line');
            ml.append('circle').attr('r', 3);
            b.append('rect').attr('class', 'fl').attr('rx', 4); // 報價更新時，數字區塊閃一下的光
            b.append('rect').attr('class', 'hl').attr('rx', 3).style('display', 'none'); // 漲跌幅超過 2% 的底色
            const t1 = b.append('text').attr('class', 't1');
            t1.append('tspan').attr('class', 'a');
            t1.append('tspan').attr('class', 'm');
            // 色帶右側：報價時間（開盤中顯示時:分，收盤後顯示日期），深色底小膠囊，才不會和國名混在一起
            b.append('rect').attr('class', 'tsb').attr('rx', 5);
            b.append('text').attr('class', 'ts');
            const t2 = b.append('text').attr('class', 't2');
            t2.append('tspan').attr('class', 'lb');
            t2.append('tspan').attr('class', 'va');
            t2.append('tspan').attr('class', 'pc').attr('dx', 5);
            // 同一國家有多個指數（例如美國：標普 / 那斯達克 / 道瓊 / 費城半導體）
            // 單一指數、但有市值前十大公司列的國家（d.top）也要有 rows（放大時才會用到）
            if (d.group.length > 1 || d.top) {
                const rows = b.append('g').attr('class', 'rows');
                const mkRow = (label) => {
                    const r = rows.append('g').attr('class', 'row');
                    r.append('rect').attr('class', 'rbg');
                    r.append('rect').attr('class', 'rhl').attr('rx', 3).style('display', 'none');
                    r.append('text').attr('class', 'rn').text(label);
                    r.append('text').attr('class', 'rk'); // 公司列的名次（獨立一個字，顏色和名稱不同）
                    r.append('text').attr('class', 'rv');
                    r.append('text').attr('class', 'rp');
                };
                (d.group10 || d.group).forEach((x) => mkRow(x.abbr || x.zh));
                // markets.json 的 extra: "corps"（台灣）：放大時在指數下面多列一條分隔標題 + 市值前十大公司
                if (d.extra === 'corps' || d.top) for (let i = 0; i <= EXTRA_N; i++) mkRow('');
                const dots = b.append('g').attr('class', 'dots');
                (d.group10 || d.group).forEach(() => dots.append('circle').attr('r', 1.9));
            }
        });
        buildTopics();
        buildLandmarks();

        // d3 zoom 內部的 x 可以一直往左右累加；畫面上只用「繞回一圈內」的版本（state.t），世界就能無限循環
        zoomB = d3
            .zoom()
            .scaleExtent([1, 16])
            .duration(140) // 雙擊 / 手機雙擊輕點放大的動畫時間（d3 預設 250ms，縮短讓雙擊更俐落）
            .on('zoom', (e) => {
                state.t = wrapT(e.transform);
                // 雙擊 / 手機雙擊輕點放大是 d3 的過渡動畫：zoom 事件是在 d3 計時器的 rAF 裡觸發的，這時若走非同步（scheduleTerrain）
                // 會「下一幀」才重畫地形與標記，國界（SVG）卻當幀就動了，縮放中國界線和地形就會差一幀而分離。
                // 所以過渡動畫的每個事件都要同步重畫；滾輪 / 拖曳的事件在 rAF 之外，非同步排程剛好同幀畫完，不用同步
                const t = e.sourceEvent && e.sourceEvent.type;
                onTransform(!e.sourceEvent || t === 'dblclick' || t === 'touchend');
            });
        // 滾輪、雙擊、雙指縮放：冒險、全球市場、個股三個圖層都一樣（像 Google 地圖，雙擊放大、Shift+雙擊縮小）。
        // 雙擊旗幟 / 動物（.mk）時不縮放：它們的單擊是開卡片，連點兩下不該同時把地圖拉近。
        // 個股圖層的卡片、列表、篩選列都是 #picks 底下的實體元素，滾輪 / 觸控落在它們身上不會傳到地圖，只有落在空白處才會縮放地圖。
        // （手機的雙擊放大是 d3-zoom 自己在 touchend 偵測兩次輕點後呼叫 dblclick 處理，不經過 dblclick 事件，所以以前手機就有、電腦沒有）
        zoomB.filter((e) => {
            if (e.type === 'dblclick' && e.target.closest?.('.mk,.adv-card,.adv-pin')) return false;
            return (!e.ctrlKey || e.type === 'wheel') && !e.button;
        });
        svg.call(zoomB);

        // 上帝視角的災難（disasters.js，目前只在股市地圖）：左鍵點空白處（不是動物 / 旗幟）降下災難，右鍵選災難。
        // 拖曳地圖後放開不算點擊（d3-zoom 會吃掉那一下 click）。
        // 上帝之手先隱藏（ENABLE_GOD_HAND=false）：按鈕、點擊觸發都先關閉，未來真的要用再打開；程式碼整套保留不動
        if (ENABLE_GOD_HAND) {
            svg.on('click.dz', (e) => {
                if (!onMapLayer() || !window.Disasters || e.target.closest('.mk')) return;
                Disasters.handleClick(e.clientX, e.clientY);
            });
            svg.on('contextmenu.dz', (e) => {
                if (!onMapLayer() || !window.Disasters) return;
                e.preventDefault();
                Disasters.openMenu(e.clientX, e.clientY);
            });
        }
    }
    // 螢幕座標 → 經緯度（經度繞回 -180～180）
    function geoAt(x, y) {
        const t = state.t,
            p = projection.invert([(x - t.x) / t.k, (y - t.y) / t.k]);
        return [(((p[0] % 360) + 540) % 360) - 180, p[1]];
    }
    // 地緣動畫場景：局勢（ok / warn / bad）取自 markets.json 地緣卡片裡第一個有 tone 的資料列
    function initGeoScenes() {
        if (!window.GeoScenes) return;
        GeoScenes.init({
            layer: gGeo.node(),
            toScreen: screenXY,
            worldW: () => S0 * state.t.k,
            size: () => [W, H, dpr],
            zoom: () => state.t.k,
            enabled: () => onMapLayer(), // 股市地圖的任何篩選都顯示
            reduce: () => !state.anim || reduceMotion.matches,
            tone: (id) => {
                const c = state.topics.find((x) => x.id === id),
                    r = c && c.rows.find((x) => x.tone);
                return r ? r.tone : null;
            },
            t: $t,
        });
        scheduleLayout();
    }
    function initDisasters() {
        if (!ENABLE_GOD_HAND || !window.Disasters) return;
        Disasters.init({
            stage: $('#stage'),
            canvas: $('#fx'),
            shakeEls: ['#terrain', '#sea', '#clouds', '#aurora', '#borders', '#map', '#fx'].map((s) => $(s)),
            enabled: () => onMapLayer(),
            toScreen: screenXY,
            toGeo: geoAt,
            zoom: () => state.t.k,
            worldW: () => S0 * state.t.k,
            size: () => [W, H, dpr],
            reduce: () => !state.anim || reduceMotion.matches, // 關閉動畫或減少動態時，地震不搖晃畫面
            toast,
        });
    }

    // 3D 骰子：6 面是固定點數（對面相加為 7，1-6/3-4/2-5），轉動立方體本身讓對應那面朝前，
    // 不是切換圖案；DICE_SHOW_ROT 是「要讓第 n 面朝前」所需的 [rotateX, rotateY] 角度（配合下面 DICE_FACES 的固定位置）
    const DICE_SHOW_ROT = {
        1: [0, 0],
        2: [90, 0],
        3: [0, -90],
        4: [0, 90],
        5: [-90, 0],
        6: [0, 180],
    };
    let diceRolling = false,
        diceSpinX = 0, // 累積角度：只負責「哪一面朝前」，整體的小傾角是 DICE_BASE 固定的
        diceSpinY = 0;
    // 把目前角度往「前方」（正向增加）轉到 target（0~359 內的目標角度），外加 extraSpins 整圈，回傳新的累積角度
    function spinTo(current, target, extraSpins) {
        const forward = ((((target % 360) - (current % 360)) % 360) + 360) % 360;
        return current + forward + 360 * extraSpins;
    }

    // 圓角立方體用 canvas 自己做 3D 投影來畫，不用 CSS 3D 拼：上百片互相穿插的 preserve-3d 平面
    // 會讓 Chrome 合成出錯，翻滾時畫面出現大片白幕 / 骰子上方白色直條殘影，角落也容易破洞。
    // 座標系跟 CSS 相同（x 右、y 下、z 朝鏡頭），透視 380px；
    // 姿勢 = 固定小傾角 rotateX(-36) rotateY(14) × 把正前方搬到頂面 rotateX(90) × 翻滾 rotateX(spinX) rotateY(spinY)
    const DICE_H = 34, // 半邊長
        DICE_R = 14, // 圓角半徑
        DICE_A = DICE_H - DICE_R, // 圓角圓心離中心的距離（= 平面部分的半邊長）
        DICE_PERSP = 380,
        DICE_SIZE = 120; // canvas 的 CSS 尺寸，跟 style.css 的 #diceCanvas 一致
    const m3rx = (deg) => {
        const r = (deg * Math.PI) / 180,
            c = Math.cos(r),
            s = Math.sin(r);
        return [1, 0, 0, 0, c, -s, 0, s, c];
    };
    const m3ry = (deg) => {
        const r = (deg * Math.PI) / 180,
            c = Math.cos(r),
            s = Math.sin(r);
        return [c, 0, s, 0, 1, 0, -s, 0, c];
    };
    const m3mul = (a, b) => {
        const o = new Array(9);
        for (let i = 0; i < 3; i++)
            for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
        return o;
    };
    const m3ap = (m, v) => [
        m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
        m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
        m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
    ];
    const DICE_BASE = m3mul(m3mul(m3rx(-36), m3ry(14)), m3rx(90));
    const DICE_PIP_POS = {
        c: [0, 0],
        tl: [-12.5, -12.5],
        tr: [12.5, -12.5],
        bl: [-12.5, 12.5],
        br: [12.5, 12.5],
        ml: [-12.5, 0],
        mr: [12.5, 0],
    };
    // 6 個面的朝向（ex/ey = 面上的右/下方向，n = 法線），點的排法沿用原本 CSS 版；大富翁習慣 1 點和 4 點是紅色
    const DICE_FACES = [
        [m3rx(0), ['c']],
        [m3rx(-90), ['tl', 'br']],
        [m3ry(90), ['tl', 'c', 'br']],
        [m3ry(-90), ['tl', 'tr', 'bl', 'br']],
        [m3rx(90), ['tl', 'tr', 'c', 'bl', 'br']],
        [m3ry(180), ['tl', 'ml', 'bl', 'tr', 'mr', 'br']],
    ].map(([m, pips], i) => ({
        ex: [m[0], m[3], m[6]],
        ey: [m[1], m[4], m[7]],
        n: [m[2], m[5], m[8]],
        pips: pips.map((k) => DICE_PIP_POS[k]),
        red: i === 0 || i === 3,
    }));
    // 立方體表面上的點 → 圓角立方體表面上的點與法線（平面部分不變，邊/角往圓心方向收成圓柱/球面）
    function diceSurf(f, u, v) {
        const p = [0, 1, 2].map((i) => f.n[i] * DICE_H + f.ex[i] * u + f.ey[i] * v);
        const c = p.map((x) => Math.max(-DICE_A, Math.min(DICE_A, x)));
        const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
        const len = Math.hypot(d[0], d[1], d[2]);
        const n = d.map((x) => x / len);
        return { p: c.map((x, i) => x + DICE_R * n[i]), n };
    }
    // 每面切成 9×9 格：中間一格是平面，兩側圓角各 4 格（等角度切，邊緣輪廓才圓順）；網格只算一次
    const DICE_MESH = (() => {
        const arc = [];
        for (let k = 0; k <= 4; k++) arc.push(DICE_A + DICE_R * Math.tan((k * 11.25 * Math.PI) / 180));
        const g = [...arc.map((x) => -x).reverse(), ...arc];
        const cells = [];
        DICE_FACES.forEach((f) => {
            for (let i = 0; i < g.length - 1; i++)
                for (let j = 0; j < g.length - 1; j++) {
                    if (i === 4 && j === 4) continue; // 平面另外畫（漸層 + 點數）
                    const corners = [
                        [g[i], g[j]],
                        [g[i + 1], g[j]],
                        [g[i + 1], g[j + 1]],
                        [g[i], g[j + 1]],
                    ].map(([u, v]) => diceSurf(f, u, v));
                    const mid = diceSurf(f, (g[i] + g[i + 1]) / 2, (g[j] + g[j + 1]) / 2);
                    cells.push({ pts: corners.map((s) => s.p), ns: [mid.n, ...corners.map((s) => s.n)], c: mid.p, n: mid.n });
                }
            const A = DICE_A;
            cells.push({
                face: f,
                pts: [
                    [-A, -A],
                    [A, -A],
                    [A, A],
                    [-A, A],
                ].map(([u, v]) => diceSurf(f, u, v).p),
                ns: [f.n],
                c: f.n.map((x) => x * DICE_H),
                n: f.n,
            });
        });
        return cells;
    })();
    const DICE_EDGE_RGB = [230, 223, 202]; // 圓角部分的顏色，也是平面漸層最外圈的顏色（#e6dfca）
    const DICE_GRAD = [
        [0, [255, 253, 248]],
        [0.5, [248, 244, 234]],
        [0.85, [236, 230, 212]],
        [1, DICE_EDGE_RGB],
    ];
    const DICE_LIGHT = (() => {
        const v = [-0.35, -0.75, 0.55],
            l = Math.hypot(...v);
        return v.map((x) => x / l);
    })();
    const diceRgb = (c, k) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;
    function drawDice(canvas, spinX, spinY) {
        const dpr = Math.min(3, window.devicePixelRatio || 1),
            px = Math.round(DICE_SIZE * dpr);
        if (canvas.width !== px) canvas.width = canvas.height = px;
        const ctx = canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, px, px);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.6; // 每格描一圈同色細邊，蓋掉相鄰格之間抗鋸齒露出的細縫
        const M = m3mul(DICE_BASE, m3mul(m3rx(spinX), m3ry(spinY))),
            half = DICE_SIZE / 2;
        const proj = (q) => {
            const v = m3ap(M, q),
                s = DICE_PERSP / (DICE_PERSP - v[2]);
            return [half + v[0] * s, half + v[1] * s];
        };
        const shade = (n) => 0.76 + 0.24 * Math.max(0, n[0] * DICE_LIGHT[0] + n[1] * DICE_LIGHT[1] + n[2] * DICE_LIGHT[2]);
        const path = (pts) => {
            ctx.beginPath();
            pts.forEach((q, i) => {
                const s = proj(q);
                if (i) ctx.lineTo(s[0], s[1]);
                else ctx.moveTo(s[0], s[1]);
            });
            ctx.closePath();
        };
        // 圓角立方體是凸的：只畫朝向鏡頭的格子（任一頂點朝鏡頭就算，輪廓邊緣才不會缺角），由遠到近畫
        const vis = [];
        for (const cell of DICE_MESH) {
            const P = m3ap(M, cell.c);
            const facing = cell.ns.some((n0) => {
                const n = m3ap(M, n0);
                return -n[0] * P[0] - n[1] * P[1] + n[2] * (DICE_PERSP - P[2]) > 0;
            });
            if (facing) vis.push({ cell, z: P[2], n: m3ap(M, cell.n) });
        }
        vis.sort((a, b) => a.z - b.z);
        for (const { cell, n } of vis) {
            const k = shade(n);
            path(cell.pts);
            ctx.fillStyle = ctx.strokeStyle = diceRgb(DICE_EDGE_RGB, k);
            ctx.stroke();
            if (!cell.face) {
                ctx.fill();
                continue;
            }
            // 平面：中央亮、往外漸暗到跟圓角同色。漸層用面上的仿射座標建立，斜著看也會跟著變成橢圓
            const f = cell.face,
                o = proj(cell.c),
                pu = proj(cell.c.map((x, i) => x + f.ex[i] * DICE_A)),
                pv = proj(cell.c.map((x, i) => x + f.ey[i] * DICE_A));
            ctx.setTransform(
                (dpr * (pu[0] - o[0])) / DICE_A,
                (dpr * (pu[1] - o[1])) / DICE_A,
                (dpr * (pv[0] - o[0])) / DICE_A,
                (dpr * (pv[1] - o[1])) / DICE_A,
                dpr * o[0],
                dpr * o[1],
            );
            const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, DICE_A);
            for (const [at, c] of DICE_GRAD) grad.addColorStop(at, diceRgb(c, k));
            ctx.fillStyle = grad;
            ctx.fill();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.fillStyle = f.red ? diceRgb([212, 38, 42], 0.9 + 0.1 * k) : diceRgb([38, 38, 50], 0.9 + 0.1 * k);
            for (const [pu0, pv0] of f.pips) {
                const pts = [];
                for (let a = 0; a < 20; a++) {
                    const t = (a / 20) * Math.PI * 2,
                        u = pu0 + 5 * Math.cos(t),
                        v = pv0 + 5 * Math.sin(t);
                    pts.push(cell.c.map((x, i) => x + f.ex[i] * u + f.ey[i] * v));
                }
                path(pts);
                ctx.fill();
            }
        }
    }
    // 跟 CSS 的 cubic-bezier() 相同的緩動（翻滾動畫原本是 CSS transition .9s cubic-bezier(.3,1.6,.4,1)）
    function cubicBezier(x1, y1, x2, y2) {
        const cx = 3 * x1,
            bx = 3 * (x2 - x1) - cx,
            ax = 1 - cx - bx;
        const cy = 3 * y1,
            by = 3 * (y2 - y1) - cy,
            ay = 1 - cy - by;
        return (x) => {
            let t = x;
            for (let i = 0; i < 8; i++) {
                const e = ((ax * t + bx) * t + cx) * t - x,
                    d = (3 * ax * t + 2 * bx) * t + cx;
                if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break;
                t -= e / d;
            }
            t = Math.min(1, Math.max(0, t));
            return ((ay * t + by) * t + cy) * t;
        };
    }
    const diceEase = cubicBezier(0.3, 1.6, 0.4, 1);
    function initDice() {
        const btn = $('#diceBtn'),
            canvas = $('#diceCanvas');
        if (!btn || !canvas || !canvas.getContext) return;
        drawDice(canvas, diceSpinX, diceSpinY);
        window.addEventListener('resize', () => {
            if (!diceRolling) drawDice(canvas, diceSpinX, diceSpinY); // 縮放瀏覽器時 devicePixelRatio 會變，重畫才不會糊
        });
        btn.addEventListener('click', () => {
            if (diceRolling) return;
            diceRolling = true;
            btn.classList.add('rolling');
            const reduce = !state.anim || reduceMotion.matches;
            const result = 1 + Math.floor(Math.random() * 6);
            const [showX, showY] = DICE_SHOW_ROT[result];
            const spins = reduce ? 0 : 2 + Math.floor(Math.random() * 2); // 多轉幾圈營造翻滾感
            // 翻滾角度只管哪一面朝前，不额外疊加傾角
            // （疊加傾角會跟 rotateX/rotateY 混在一起變成不可預期的角度，某些點數會轉到四角朝鏡頭看不出點數）
            const fromX = diceSpinX,
                fromY = diceSpinY;
            diceSpinX = spinTo(diceSpinX, showX, spins);
            diceSpinY = spinTo(diceSpinY, showY, spins);
            const finish = () => {
                drawDice(canvas, diceSpinX, diceSpinY);
                btn.classList.remove('rolling');
                diceRolling = false;
                toast(`🎲 ${$t('擲出 {n} 點！', { n: result })}`);
            };
            if (reduce) return finish();
            const DUR = 900,
                t0 = performance.now();
            const step = (now) => {
                const t = Math.min(1, (now - t0) / DUR);
                if (t >= 1) return finish();
                const e = diceEase(t);
                drawDice(canvas, fromX + (diceSpinX - fromX) * e, fromY + (diceSpinY - fromY) * e);
                requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        });
    }

    let geoCountries = null; // 上次建投影 / 國界路徑時用的國家資料（換了資料就要重建）
    function layoutGeometry() {
        const st = $('#stage');
        W = st.clientWidth;
        H = st.clientHeight;
        if (!W || !H) return;
        // 手機版個股 / 資產負債圖層的導覽列是 position:fixed（不佔版面），#stage 因此多出一個導覽列的高度。
        // 地圖的縮放比例與視角都用「扣掉導覽列」的高度算，切換圖層時背景地圖的位置與大小才會一致（不會慢慢飄移）；
        // 多出來的那一段在導覽列底下，導覽列收起時露出的是地形延伸
        HM = H - (!desktopMQ.matches && isPicksLayer(state.layer) ? $('#rail').offsetHeight : 0);
        svg.attr('viewBox', `0 0 ${W} ${H}`);
        d3.select('#borders').attr('viewBox', `0 0 ${W} ${H}`);
        svg.select('rect.hit').attr('width', W).attr('height', H);

        // 高 DPI canvas
        dpr = Math.min(window.devicePixelRatio || 1, 3);
        tctx.canvas.width = Math.round(W * dpr);
        tctx.canvas.height = Math.round(H * dpr);
        cctx.canvas.width = Math.round(W * fxDpr());
        cctx.canvas.height = Math.round(H * fxDpr());
        cloudDrawn = false;
        if (window.Sea) Sea.resize(W, H, dpr);

        // Web Mercator：世界是邊長 S0 的正方形，與圖磚座標完全對齊
        const unit = d3
            .geoMercator()
            .scale(1 / (2 * Math.PI))
            .translate([0.5, 0.5]);
        const yN = unit([0, VIEW_N])[1],
            yS = unit([0, VIEW_S])[1];
        const S0new = Math.max(W, HM / (yS - yN)); // 讓可視範圍在最小縮放時也能填滿畫面
        // 投影只由 S0 決定。手機版切到個股 / 資產負債時 #stage 只是變高（導覽列改浮在上面），HM 不變、S0 也不變：
        // 這時沿用原本的投影，國界路徑（worldLod 快取）與國家輪廓（folkLand）都不用重算（實測重算約 160ms）
        const projSame = !!projection && S0new === S0 && geoCountries === state.countries;
        geoCountries = state.countries;
        S0 = S0new;
        if (!projSame)
            projection = d3
                .geoMercator()
                .scale(S0 / (2 * Math.PI))
                .translate([S0 / 2, S0 / 2]);
        viewBox = [
            [0, yN * S0],
            [S0, yS * S0],
        ];

        if (!projSame) {
            gLand.selectAll('path').data(state.countries).join('path');
            gLine.selectAll('path').data(state.countries).join('path');
            gEdge.selectAll('path').data(state.countries).join('path');
            worldLod.reset();
            folkLand.clear(); // 投影換了，國家輪廓要重建
        }
        folkGen++;
        worldLod.update(state.t.k);
        textWCache.clear(); // 換尺寸可能跨過手機 / 桌機的字級設定
        gWorlds.attr('transform', (_, i) => (i ? `translate(${S0},0)` : null)); // 第二份接在世界右邊
        maxK = (Math.pow(2, MAX_TILE_Z + 1) * 256) / (S0 * dpr); // 最高層級再多放大 2 倍
        zoomB.extent([
            [0, 0],
            [W, HM],
        ]);
        setZoomLimits();
        paintLand();
        startWalk(); // 尺寸變了，個股圖層停著的主迴圈也要補畫一幀
    }
    /* ---------- 邊界線的細緻度分級（LOD，世界國界用） ----------
     * 邊界線有大量折點，拖曳 / 縮放時瀏覽器每一幀都要重畫全部，是最主要的卡頓來源。
     * 依縮放倍率（每 2 倍一級）用 Douglas–Peucker 拿掉「螢幕上偏差小於 LOD_TOL 像素」的折點：
     * 畫出來的形狀肉眼看不出差別，但每幀要畫的頂點少很多。各級的路徑字串算一次就快取起來。 */
    const LOD_TOL = 0.5; // 允許的最大偏差（CSS 像素）
    // Douglas–Peucker：p 是 [x0, y0, x1, y1, ...]，標記 a..b 之間要保留的點
    function dpKeep(p, a, b, e2, keep) {
        const st = [a, b];
        while (st.length) {
            const j = st.pop(),
                i = st.pop();
            const ax = p[2 * i],
                ay = p[2 * i + 1],
                dx = p[2 * j] - ax,
                dy = p[2 * j + 1] - ay,
                L = dx * dx + dy * dy;
            let md = e2,
                mi = -1;
            for (let k = i + 1; k < j; k++) {
                let px = p[2 * k] - ax,
                    py = p[2 * k + 1] - ay;
                if (L > 0) {
                    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / L));
                    px -= t * dx;
                    py -= t * dy;
                }
                const d = px * px + py * py;
                if (d > md) {
                    md = d;
                    mi = k;
                }
            }
            if (mi >= 0) {
                keep[mi] = 1;
                st.push(i, mi, mi, j);
            }
        }
    }
    // 接在投影後面的串流：每條線 / 每個環先收集投影後的點，簡化完再送出
    function simplifier(eps) {
        const e2 = eps * eps;
        return (out) => {
            let pts = null,
                poly = false;
            return {
                point(x, y) {
                    if (pts) pts.push(x, y);
                    else out.point(x, y);
                },
                lineStart() {
                    pts = [];
                    out.lineStart();
                },
                lineEnd() {
                    const p = pts,
                        n = p.length / 2;
                    pts = null;
                    if (n <= 3) {
                        for (let i = 0; i < n; i++) out.point(p[2 * i], p[2 * i + 1]);
                        out.lineEnd();
                        return;
                    }
                    const keep = new Uint8Array(n + 1);
                    keep[0] = 1;
                    if (poly) {
                        // 環：先找離起點最遠的點當第二個錨點，小島縮到一個像素以下也還留得住
                        let f = 1,
                            fd = -1;
                        for (let i = 1; i < n; i++) {
                            const dx = p[2 * i] - p[0],
                                dy = p[2 * i + 1] - p[1],
                                d = dx * dx + dy * dy;
                            if (d > fd) {
                                fd = d;
                                f = i;
                            }
                        }
                        keep[f] = 1;
                        p.push(p[0], p[1]); // 補上閉合點，讓最後一段也一起簡化
                        dpKeep(p, 0, f, e2, keep);
                        dpKeep(p, f, n, e2, keep);
                    } else {
                        keep[n - 1] = 1;
                        dpKeep(p, 0, n - 1, e2, keep);
                    }
                    for (let i = 0; i < n; i++) if (keep[i]) out.point(p[2 * i], p[2 * i + 1]);
                    out.lineEnd();
                },
                polygonStart() {
                    poly = true;
                    out.polygonStart();
                },
                polygonEnd() {
                    poly = false;
                    out.polygonEnd();
                },
                sphere() {
                    out.sphere();
                },
            };
        };
    }
    /* 分級路徑（各地圖共用）：
     *   items()  目前要畫的 GeoJSON 陣列（資料還沒好就回傳 null）
     *   maxLv()  最細的一級（再放大就沿用這一級）
     *   digits   路徑座標的小數位數（放大到街道等級要多留幾位，否則看得出鋸齒）
     *   apply(a) 把這一級的路徑字串（和 items() 同順序）寫進 SVG
     * 地圖換尺寸、投影改變時呼叫 reset()；每次縮放呼叫 update(k)，跨級時才會重寫路徑。 */
    const idleCb = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    const idleCancel = window.cancelIdleCallback || clearTimeout;
    function makeLod({ items, maxLv, digits, apply }) {
        const cache = new Map();
        let cur = null,
            idle = 0;
        const paths = (lv, list) => {
            let a = cache.get(lv);
            if (a) return a;
            // 這一級涵蓋倍率 2^lv ~ 2^(lv+1)，最大倍率時偏差也要小於 LOD_TOL
            const simp = simplifier(LOD_TOL / Math.pow(2, lv + 1));
            const p = d3.geoPath({ stream: (s) => projection.stream(simp(s)) });
            if (digits && p.digits) p.digits(digits);
            a = list.map((d) => p(d) || '');
            cache.set(lv, a);
            return a;
        };
        return {
            reset() {
                cache.clear();
                cur = null;
                if (idle) {
                    idleCancel(idle);
                    idle = 0;
                }
            },
            update(k) {
                const list = projection && items();
                if (!list || !list.length) return;
                const top = maxLv();
                const lv = Math.max(0, Math.min(top, Math.floor(Math.log2(k))));
                if (lv === cur) return;
                cur = lv;
                apply(paths(lv, list));
                // 閒置時先把相鄰兩級算好，縮放跨級時就不用當場計算
                if (idle) idleCancel(idle);
                idle = idleCb(() => {
                    idle = 0;
                    for (const l of [lv - 1, lv + 1]) if (l >= 0 && l <= top) paths(l, list);
                });
            },
        };
    }
    // 股市：世界國界（放大到 2^7 倍以上國界已經淡出不畫，不用再分更細）
    const worldLod = makeLod({
        items: () => (gLand && state.countries.length ? state.countries : null),
        maxLv: () => 7,
        apply(a) {
            const idx = new Map(state.countries.map((d, i) => [d, i]));
            const set = function (d) {
                this.setAttribute('d', a[idx.get(d)]);
            };
            gLand.selectAll('path').each(set);
            gLine.selectAll('path').each(set);
            gEdge.selectAll('path').each(set);
        },
    });
    // 縮放 / 拖曳範圍：整個世界（東西向無限循環）
    function setZoomLimits() {
        zoomB.translateExtent(panExtent()).scaleExtent([1, maxK]);
    }
    // 東西向不限制（無限循環），南北仍限制在可視緯度內
    const panExtent = () => [
        [-Infinity, viewBox[0][1]],
        [Infinity, viewBox[1][1]],
    ];
    // 把 x 繞回 (-世界寬, 0]，讓世界本體從畫面左緣（或更左）開始，右邊接一份副本
    function wrapT(t) {
        const ww = S0 * t.k;
        let x = t.x % ww;
        if (x > 0) x -= ww;
        return x === t.x ? t : d3.zoomIdentity.translate(x, t.y).scale(t.k);
    }
    // 地理座標 → 螢幕座標；世界有兩份（本體 + 右邊副本），回傳在畫面內的那一份
    function screenXY(lon, lat) {
        const p = projection([lon, lat]),
            t = state.t;
        let x = t.applyX(p[0]);
        if (x < -40) x += S0 * t.k;
        return [x, t.applyY(p[1])];
    }
    // only：只重畫這幾個國家（hover 進出時只有前後兩個國家會變，不必把全部 177 個國家的屬性重寫一遍）
    function paintLand(only) {
        if (!gLand) return;
        const show = borderIds();
        const hlId = state.highlightId;
        // hover 優先：有 hover 就用 hover，有 click 就用 click，可同時存在但 hover 蓋掉
        const hvId = state.hoverHighlightId;
        gLand.selectAll('path').each(function (d) {
            const id = pad3(d.id);
            if (only && !only.has(id)) return;
            const on = show.has(id),
                hl = id === hlId,
                hv = id === hvId && !hl, // hover（click 時不另外加 hover class）
                b = borderOf(id);
            d3.select(this)
                .classed('on', on || hl || hv)
                .classed('hl-land', hl)
                .classed('hv-land', hv)
                .attr('fill', hl || hv ? null : on ? b.fill : 'none')
                .style('stroke', hl || hv ? null : on ? b.line : null);
        });
        gLine.selectAll('path').each(function (d) {
            const id = pad3(d.id);
            if (only && !only.has(id)) return;
            const on = show.has(id),
                hl = id === hlId,
                hv = id === hvId && !hl;
            d3.select(this)
                .classed('on', on || hl || hv)
                .classed('hl-line', hl)
                .classed('hv-line', hv)
                .style('stroke', hl || hv ? null : on ? borderOf(id).line : null);
        });
        gEdge.selectAll('path').each(function (d) {
            const id = pad3(d.id);
            if (only && !only.has(id)) return;
            d3.select(this)
                .classed('on', show.has(id) || id === hlId || id === hvId)
                .classed('hl-edge', id === hlId)
                .classed('hv-edge', id === hvId && id !== hlId);
        });
    }

    // 地圖上被浮動介面蓋住的邊距（篩選列、手機版概況卡）
    function overlayInsets() {
        const sr = $('#stage').getBoundingClientRect();
        const box = (sel) => {
            const el = $(sel);
            return el && !el.hidden && el.offsetParent !== null ? el.getBoundingClientRect() : null;
        };
        const ins = { t: 0, r: 0, b: 0, l: 0 };
        const chips = box('#chips'),
            hud = box('#hud');
        if (chips) ins.t = chips.bottom - sr.top;
        if (!desktopMQ.matches && hud) ins.t = Math.max(ins.t, hud.bottom - sr.top);
        return ins;
    }
    // 區域縮放：用該區市場的位置算出範圍，按權重由大到小加入；
    // 若再加入某個市場會讓放大倍率低於 REGION_MIN_K，就跳過它（例如手機直式畫面的紐西蘭）。
    // 舊版用涵蓋整片海洋的經緯度框，加上上下兩條欄位吃掉高度，亞太、美洲幾乎沒有放大。
    function regionTransform(key) {
        const world = () =>
            zoomB.constrain()(
                d3.zoomIdentity,
                [
                    [0, 0],
                    [W, HM],
                ],
                panExtent(),
            );
        // 冒險（key === 'game'）的視角和全球市場的「全球」篩選一致，直接共用下面 'all' 的算法；
        // 手機版冒險例外：國家卡片很大，世界縮到最小時東亞幾國擠在一起，卡片會離自己的國家很遠，所以放大一點、置中在台灣附近
        if (key === 'game' && !desktopMQ.matches) {
            const p = projection([ADV_LON, ADV_LAT]);
            return zoomB.constrain()(
                d3.zoomIdentity.translate(W / 2 - ADV_K * p[0], H * 0.52 - ADV_K * p[1]).scale(ADV_K),
                [
                    [0, 0],
                    [W, HM],
                ],
                panExtent(),
            );
        }
        // 手機版全球：縮到最小，經度置中在太平洋（日本到美國西部）；下方兩欄旗幟列十大市值
        if (key === 'all' && !desktopMQ.matches)
            return zoomB.constrain()(
                d3.zoomIdentity.translate(W / 2 - projection([GLOBAL_LON, 0])[0], 0),
                [
                    [0, 0],
                    [W, HM],
                ],
                panExtent(),
            );
        // 桌機版全球：世界縮到最小，畫面貼著南界（南緯 58 度）。市場集中在北緯 20～50 度，
        // 這樣美國、中國會落在畫面中上段，南半球（澳洲、智利、阿根廷）完整看得到，上方不會空出一大片北極。
        // 左邊界從日期變更線再往東移一點（西經 155 度），美洲不會貼著左緣，右邊的日本、紐西蘭也放得下
        if (key === 'all' || key === 'game')
            return zoomB.constrain()(
                d3.zoomIdentity.translate(-projection([GLOBAL_LEFT_LON, 0])[0], H - projection([0, VIEW_S])[1]),
                [
                    [0, 0],
                    [W, HM],
                ],
                panExtent(),
            );
        const topic = TOPICS[key];
        // 手機版主題篩選：縮到最小，經度置中；卡片排成左右兩欄，地圖只當背景和地標底圖
        if (topic && !desktopMQ.matches)
            return zoomB.constrain()(
                d3.zoomIdentity.translate(W / 2 - projection([topic.mlon, 0])[0], 0),
                [
                    [0, 0],
                    [W, HM],
                ],
                panExtent(),
            );
        // 主題篩選：範圍涵蓋卡片所在的國家，以及和這些卡片相連的地標（例如地緣的衝突圖示）
        const topicCards = topic ? state.topics.filter((c) => c.cat === key) : [];
        const ms = topic
            ? [
                  ...topicCards,
                  ...state.landmarks.filter((l) => topicCards.some((c) => c.id === l.card)),
                  ...(key === 'geo' && window.GeoScenes ? GeoScenes.anchors() : []), // 動畫航線的端點（紅海南口、航線東端）
              ]
            : state.maps.filter((m) => m.r === key).sort((a, b) => b.w - a.w);
        if (!ms.length) return world();
        const ins = overlayInsets();
        // 預留旗幟的空間：旗幟通常在動物上方，所以上方留比較多
        // 上方還要放得下多指數的整張旗幟（3 個以上指數的國家會多佔一些高度）
        const bs = desktopMQ.matches ? 1 : BUBBLE_SCALE_MOBILE; // 手機版旗幟放大了，預留的空間也要跟著放大
        const px = desktopMQ.matches ? 70 : 46,
            pb = 34,
            minK = topic ? 1 : REGION_MIN_K; // 主題卡片的位置一律納入，不跳過遠的
        // 手機版：有 pin 的國家（上證、韓國）要整張旗幟列在動物上方，上方多留一些空間
        const pt = topic
            ? 130
            : (ms.some((m) => m.group.length >= 3) ? 100 : 72) * bs +
              (!desktopMQ.matches && ms.some((m) => m.pin || m.col) ? PIN_EXTRA_TOP : 0);
        const aw = Math.max(80, W - ins.l - ins.r - px * 2),
            ah = Math.max(80, H - ins.t - ins.b - pt - pb);
        const fitK = (b) => Math.min(aw / Math.max(1, b[2] - b[0]), ah / Math.max(1, b[3] - b[1]));
        let bb = null;
        for (const m of ms) {
            const p = projection([m.lon, m.lat]);
            const nb = bb
                ? [Math.min(bb[0], p[0]), Math.min(bb[1], p[1]), Math.max(bb[2], p[0]), Math.max(bb[3], p[1])]
                : [p[0], p[1], p[0], p[1]];
            if (!bb || fitK(nb) >= minK) bb = nb;
        }
        const k = Math.max(1, Math.min(REGION_MAX_K, fitK(bb)));
        const cx = (bb[0] + bb[2]) / 2,
            cy = (bb[1] + bb[3]) / 2;
        // 對齊可用區域的中心（扣掉被介面蓋住的部分）
        const sx = ins.l + px + aw / 2,
            sy = ins.t + pt + ah / 2;
        const tr = d3.zoomIdentity.translate(sx - k * cx, sy - k * cy).scale(k);
        return zoomB.constrain()(
            tr,
            [
                [0, 0],
                [W, HM],
            ],
            panExtent(),
        );
    }
    // 世界會循環，同一個區域在左右各有一份；挑離目前畫面最近的那份，動畫才不會繞地球好幾圈
    function nearestCopy(tr) {
        const t0 = d3.zoomTransform(svg.node());
        const c0 = (W / 2 - t0.x) / t0.k,
            c1 = (W / 2 - tr.x) / tr.k;
        const m = Math.round((c0 - c1) / S0);
        return m ? d3.zoomIdentity.translate(tr.x - tr.k * m * S0, tr.y).scale(tr.k) : tr;
    }
    function applyRegion(animate) {
        if (!projection) return;
        paintLand(); // 國界只顯示目前篩選相關的國家
        $('#stage')?.classList.toggle('region-game', state.activeRegion === 'game');
        const tr = nearestCopy(regionTransform(state.activeRegion));
        animateTo(tr, animate);
        prefetchChips();
    }
    // 套用視角。animate 時飛過去：飛行中 state.flying 為 true，動物 / 旗幟 / 卡片淡出（CSS 的 #map.flying），
    // 也不排版（排版是每幀最重的工作，而且動畫中排出來的位置馬上就過時）；停下來（或被使用者打斷）後排一次再淡入。
    let flyId = 0;
    function animateTo(tr, animate) {
        const id = ++flyId,
            map = $('#map');
        // 目標視角和目前幾乎相同（例如冒險切到全球市場）就不用飛：飛行動畫會把卡片淡出、等 900ms 才淡入，反而像卡住
        const t0 = d3.zoomTransform(svg.node());
        if (animate && Math.abs(t0.k - tr.k) < 1e-3 * tr.k && Math.abs(t0.x - tr.x) < 1 && Math.abs(t0.y - tr.y) < 1) animate = false;
        if (animate && state.anim) {
            state.flying = true;
            map.classList.add('flying');
            const done = () => {
                if (id !== flyId) return; // 已經被新的視角取代，由新的那次收尾
                state.flying = false;
                layoutMarkers();
                map.classList.remove('flying');
            };
            svg.transition()
                .duration(900)
                .ease(d3.easeCubicInOut)
                .on('end.fly interrupt.fly cancel.fly', done)
                .call(zoomB.transform, tr);
        } else {
            const was = state.flying;
            // 視角完全沒變、也沒有飛行中的動畫（例如個股 ↔ 全球市場、概況卡變高）：不用再送一次 zoom 事件。
            // 那會同步重畫地形並立刻排版一次，呼叫端（switchLayer、ResizeObserver）接著又 scheduleLayout，等於每次切換排版兩次
            // 改成排到下一次 rAF（同一幀、畫面更新前就會做完），和呼叫端的 scheduleLayout 合併成一次。
            // 地形照樣重畫（呼叫前可能剛 layoutGeometry 清空畫布）；小人位置不用重找（視角沒變，換尺寸時 layoutGeometry 已經 folkGen++）
            if (!was && t0.k === tr.k && t0.x === tr.x && t0.y === tr.y) {
                map.classList.remove('flying');
                scheduleTerrain();
                scheduleLayout();
                return;
            }
            state.flying = false;
            svg.interrupt().call(zoomB.transform, tr);
            if (was) layoutMarkers();
            map.classList.remove('flying');
        }
    }
    // 背景先把其它篩選按鈕會飛到的畫面畫好存起來（terrain.js 會等目前畫面的圖磚都好了才開始），
    // 之後切換篩選就是直接讀磁碟快取，不會先出現方塊
    function prefetchChips() {
        if (!Terrain.prefetch || !W) return;
        const views = ['all', 'asia', 'europe', 'americas', 'mea', ...Object.keys(TOPICS)].map((k) => regionTransform(k));
        Terrain.prefetch(views, S0, W, H, dpr);
    }

    // sync：切換篩選 / 飛到某處的動畫（d3 計時器，沒有使用者事件）。國界線（SVG）當下就更新，
    // 但地形畫布與旗幟若排到下一幀才重畫，動畫中就會落後一幀，國界線和國家分離（飛得越快差越多）。
    // 所以動畫時改成在同一個更新裡同步重畫；拖曳是使用者事件，本來就在幀與幀之間處理，維持排到下一幀合併重畫。
    function onTransform(sync) {
        gZoom.attr('transform', state.t.toString());
        startWalk(); // 個股圖層畫面靜止時主迴圈是停的（見 walkStep 的 bgOnly），地圖一動就叫醒它補畫雲、天氣
        folkRefreshSoon();
        // 放大到城市 / 街道等級時，國界（50m 精度）會和真實海岸線對不齊，逐漸淡出
        const op = Math.max(0, Math.min(1, 1 - (Math.log2(state.t.k) - 5) / 2));
        gZoom.style('opacity', op).style('display', op > 0 ? null : 'none');
        if (op > 0) worldLod.update(state.t.k);
        if (sync) {
            cancelAnimationFrame(terrainRaf);
            terrainRaf = 0;
            cancelAnimationFrame(raf);
            raf = 0;
            drawTerrain();
            layoutMarkers();
        } else {
            scheduleTerrain();
            scheduleLayout();
        }
    }

    /* ---------- 標記佈局（螢幕座標，自動避讓） ---------- */
    // ShadowFit 每分析完一張圖就回呼一次（開場有上百張，一張接一張做完）。原本直接 scheduleLayout，
    // 開場那十幾秒每 80~400ms 就整個重新排版一次（每次約 40~70ms，主執行緒一半時間在排版）。
    // 改成合併：第一張做完後等 SHADOW_LAYOUT_MS 再排一次，期間做完的影子一起套上
    const SHADOW_LAYOUT_MS = 300;
    let shadowT = 0;
    function shadowReady() {
        if (!shadowT)
            shadowT = setTimeout(() => {
                shadowT = 0;
                scheduleLayout();
            }, SHADOW_LAYOUT_MS);
    }
    let raf = 0;
    function scheduleLayout() {
        if (raf) return;
        raf = requestAnimationFrame(() => {
            raf = 0;
            Dbg.at('layoutMarkers');
            layoutMarkers();
            Dbg.at('idle（排版完）');
        });
    }
    const inter = (a, b) => {
        const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        return w > 0 && h > 0 ? w * h : 0;
    };
    // 候選位置只需要「由近到遠依序試到第一個放得下的」：用最小堆（O(n) 建堆、每次取最小 O(log n)），
    // 比整批排序快很多（pin 的國家有上萬個格點候選）。比較方式與原本的排序相同：先看 d，再看原始順序 i
    const candLess = (a, b) => a.d < b.d || (a.d === b.d && a.i < b.i);
    function heapDown(h, i) {
        const n = h.length;
        for (;;) {
            let m = i;
            const l = 2 * i + 1,
                r = l + 1;
            if (l < n && candLess(h[l], h[m])) m = l;
            if (r < n && candLess(h[r], h[m])) m = r;
            if (m === i) return;
            [h[i], h[m]] = [h[m], h[i]];
            i = m;
        }
    }
    function heapify(h) {
        for (let i = (h.length >> 1) - 1; i >= 0; i--) heapDown(h, i);
    }
    function heapPop(h) {
        const top = h[0],
            last = h.pop();
        if (h.length) {
            h[0] = last;
            heapDown(h, 0);
        }
        return top;
    }

    /* ---------- 地圖標記的共用元件（股市的城市旗幟用這一套） ----------
     * 畫的時候一律用 attrQ / styleQ / textQ：拖曳時每幀都會重排，只有真的改變的值才寫進 DOM。 */
    // 文明帝國式旗幟的外框：深色底板 + 名稱色帶 + 淡金分隔線 + 金色細邊，下方可加指向圖示的尖角
    function buildBanner(parent) {
        const b = parent.append('g').attr('class', 'bubble');
        b.append('path').attr('class', 'tail-o'); // 尖角的深色外框（畫在底板下面）
        b.append('rect').attr('class', 'bg').attr('rx', 7);
        b.append('rect').attr('class', 'band').attr('rx', 4.5);
        b.append('line').attr('class', 'sep');
        b.append('rect').attr('class', 'inner').attr('rx', 5);
        b.append('rect').attr('class', 'rim').attr('rx', 7);
        b.append('path').attr('class', 'tail');
        return b;
    }
    // bg：底板填色；band：色帶顏色（null = 不畫色帶，例如迷你旗幟）；tail：是否畫尖角；
    // bandH：色帶高度（預設 18；等於 h - 6 時色帶填滿整面旗幟，就不畫分隔線）
    function drawBanner(b, w, h, { bg, band, tail, bandH = 18 }) {
        const BAND_H = bandH,
            sep = band && BAND_H < h - 6;
        b.select('.bg')
            .attrQ('x', 0.5)
            .attrQ('y', 0.5)
            .attrQ('width', w - 1)
            .attrQ('height', h - 1)
            .attrQ('fill', bg);
        b.select('.rim')
            .attrQ('x', 0.5)
            .attrQ('y', 0.5)
            .attrQ('width', w - 1)
            .attrQ('height', h - 1);
        b.select('.inner')
            .attrQ('x', 3)
            .attrQ('y', 3)
            .attrQ('width', w - 6)
            .attrQ('height', h - 6);
        b.select('.band')
            .styleQ('display', band ? null : 'none')
            .attrQ('x', 3)
            .attrQ('y', 3)
            .attrQ('width', w - 6)
            .attrQ('height', BAND_H)
            .attrQ('fill', band || null);
        b.select('.sep')
            .styleQ('display', sep ? null : 'none')
            .attrQ('x1', 4)
            .attrQ('x2', w - 4)
            .attrQ('y1', 3 + BAND_H + 0.5)
            .attrQ('y2', 3 + BAND_H + 0.5);
        b.selectAll('.tail,.tail-o')
            .styleQ('display', tail ? null : 'none')
            .attrQ('d', `M${w / 2 - 6},${h - 1} L${w / 2},${h + 6} L${w / 2 + 6},${h - 1}`);
    }
    // 站在地圖上的圖示（動物 / 地點圖示）：原點是腳下的地面，z 是身高；地上有光圈和柔和的影子
    function sizeFigure(g, img, z) {
        g.select('.ring')
            .attrQ('rx', z * 0.62)
            .attrQ('ry', z * 0.22);
        // 影子依圖片的實際像素定位（ShadowFit）：貼在腳下、寬度跟著腳印，圖自己有畫影子就不再疊一顆。
        // 沒有圖片（退回 emoji）時沿用固定橢圓
        const sh = g.select('.shadow'),
            bn = img.node();
        if (bn && bn._src) {
            const fit = ShadowFit.get(bn._src, shadowReady); // undefined = 還在分析、null = 分析失敗：都先不畫
            const e = fit && !fit.baked && !fit.ground ? ShadowFit.ellipse(fit, z) : null;
            sh.each(function () {
                this._off = !e; // 每幀更新透明度的地方（walkStep）會看這個
            });
            if (e) sh.attrQ('rx', e.rx).attrQ('ry', e.ry).attrQ('cx', e.cx).attrQ('cy', e.cy);
        } else sh.attrQ('rx', z * 0.36).attrQ('ry', z * 0.1).attrQ('cy', -z * 0.02);
        img.attrQ('x', -z / 2)
            .attrQ('y', -z)
            .attrQ('width', z)
            .attrQ('height', z);
    }
    // 浮動介面在地圖上佔的範圍（四周多留 3px），旗幟不要放進去
    function uiRects(sels) {
        const sr = $('#stage').getBoundingClientRect(),
            out = [];
        for (const sel of sels) {
            const el = $(sel);
            if (!el || el.hidden || el.offsetParent === null) continue;
            const b = el.getBoundingClientRect();
            out.push({ x: b.left - sr.left - 3, y: b.top - sr.top - 3, w: b.width + 6, h: b.height + 6 });
        }
        return out;
    }
    // SVG 文字寬度：同樣的字只量一次（拖曳時每幀量會強迫瀏覽器重新排版）；網頁字型載入後重新量
    const textWCache = new Map();
    if (document.fonts)
        document.fonts.addEventListener('loadingdone', () => {
            textWCache.clear();
            scheduleLayout();
        });
    function textWidth(node) {
        const key = node.getAttribute('class') + '\n' + node.textContent;
        let w = textWCache.get(key);
        if (w === undefined) {
            w = node.getComputedTextLength();
            if (w > 0) textWCache.set(key, w); // 隱藏中量到的是 0，不要記下來
        }
        return w;
    }
    // 還沒建出旗幟就要知道寬度時用：拿看不見的 .bubble 文字量（同一套快取）
    const measT = {};
    function textWidthOf(str, cls = 't1') {
        if (!measT[cls])
            measT[cls] = svg
                .append('g')
                .attr('class', 'bubble')
                .style('visibility', 'hidden')
                .attr('aria-hidden', 'true')
                .append('text')
                .attr('class', cls);
        return textWidth(measT[cls].text(str).node());
    }
    // 量文字裡某個 <tspan> 的寬度（例如 .t2 裡的 .va / .pc）：拿看不見的「父文字 + tspan」量，同一套快取
    const measTs = {};
    function tspanWidthOf(str, parentCls, cls, size) {
        const key = `${parentCls}|${cls}|${size || ''}`;
        if (!measTs[key]) {
            const t = svg
                .append('g')
                .attr('class', 'bubble')
                .style('visibility', 'hidden')
                .attr('aria-hidden', 'true')
                .append('text')
                .attr('class', parentCls);
            if (size) t.style('font-size', size);
            measTs[key] = t.append('tspan').attr('class', cls);
        }
        return textWidth(measTs[key].text(str).node());
    }
    // 台灣旗幟放大時（縮放倍率 ≥ extraK），在加權 / 櫃買下面加一條分隔標題和市值前十大公司（股價 + 漲跌幅）
    const REGION_TOPS = ['asia', 'americas', 'europe'];
    // 十大市值公司列：名稱放大（原本 11px 常被縮到看不清楚），數字稍微縮小讓出位置；整張旗幟也加寬
    const CORP_FS = { rn: 12.5, rv: 13.5, rp: 12.5 };
    const LIST_W = 194;
    const EXTRA_N = 10,
        EXTRA_K = 3; // SEC_H（分隔標題的高度）在下方主題卡片那段定義
    // 其它國家 / 地區：markets.json 的 top 是 top10.json 的國家代碼（cn / jp / kr / in / uk / de / fr / us / ca / hk）。
    // 資料不到十家（還沒讀到、或抓取失敗）就當作沒有，旗幟維持原樣
    const topFeedOf = (m) => {
        const t = m.top && state.tops && state.tops[m.top];
        return t && t.rows && t.rows.length >= EXTRA_N ? t : null;
    };
    const extraList = (m) => {
        // 電腦版點亞太 / 美洲 / 歐洲：該區有十大市值資料的國家直接列出公司，不用再放大
        const byRegion = desktopMQ.matches && state.activeRegion === m.r && REGION_TOPS.includes(m.r);
        if (!byRegion && state.t.k < (m.extraK ?? EXTRA_K)) return [];
        if (m.extra === 'corps') return window.Corps ? Corps.topList().slice(0, EXTRA_N) : [];
        const t = topFeedOf(m);
        return t ? t.rows.slice(0, EXTRA_N) : [];
    };
    // 提示框用的前十大：不看放大倍率，有資料就給（台股 = corps.js、其它 = top10.json）
    const topRowsOf = (m) => {
        if (m.extra === 'corps') return window.Corps ? Corps.topList().slice(0, EXTRA_N) : [];
        const t = topFeedOf(m);
        return t ? t.rows.slice(0, EXTRA_N) : [];
    };
    // 分隔標題：「台股市值前十大」、「美股市值前十大」…
    // tw-top.json 的 live 是台灣時間的字串（例如 '11/04 13:30'）；換成看的人所在時區的同一個時刻
    function liveAtLocal(str) {
        const m = /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(str || '');
        if (!m) return str || '';
        const y = new Date().getFullYear();
        const ms = Date.UTC(y, +m[1] - 1, +m[2], +m[3] - 8, +m[4]); // 台灣 = UTC+8
        const d = new Date(ms > Date.now() + 30 * 86400e3 ? Date.UTC(y - 1, +m[1] - 1, +m[2], +m[3] - 8, +m[4]) : ms);
        const p2 = (x) => String(x).padStart(2, '0');
        return `${p2(d.getMonth() + 1)}/${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
    }
    // 台股還沒讀到最新排行（用的是 corps.js 內建的備用數字）時加註「備用」，不要讓人以為是最新的
    // 旗幟上的分隔標題：所有國家統一寫「市值前十大」（國家已經看旗幟與國名，不再加「台股」「德股」…）
    const extraTitle = (m) => (m.extra === 'corps' && window.Corps && !Corps.LIVE ? $t('市值前十大（備用）') : $t('市值前十大'));
    // 這張旗幟能不能整張列出（multi）：有多個指數，或放大到有公司列。單一指數又沒有公司列的國家只有 full / mini
    const hasRows = (m, n = m.group.length) => n > 1 || extraList(m).length > 0;
    // 整張列出（multi）時的旗幟高度（未放大的座標）：色帶 24 + 每個指數 16 + 底部 4，再加上額外的公司列
    const multiH = (m, n) => {
        const ex = extraList(m);
        return 24 + n * 16 + 4 + (ex.length ? SEC_H + ex.length * 16 : 0);
    };
    // 漲跌幅超過這個值（%）的指數用醒目的底色標示（像自選股清單的漲跌幅欄）
    const BIG_MOVE = 2;
    const hlColor = (pct) => (isRed(pct) ? 'hsl(4,74%,47%)' : 'hsl(146,62%,34%)');
    // 詳情卡等 HTML 文字用的漲跌幅：超過 BIG_MOVE 就是實心底色 + 白字的小標籤，否則只有彩色文字
    const pctSpan = (pct, txt) =>
        Math.abs(pct) >= BIG_MOVE
            ? `<span class="pill" style="background:${hlColor(pct)}">${txt}</span>`
            : `<span style="color:${pctColor(pct)}">${txt}</span>`;
    // 旗幟色帶右側的報價時間（使用者的時區，和詳細面板的「最後成交」一致）：
    // 開盤中（含午休）顯示 11:30；收盤後顯示 10/31(六)
    function quoteStamp(m) {
        const q = state.quotes[m.s];
        if (!q || !q.t) return '';
        const d = new Date(q.t * 1000),
            st = marketStatus(m);
        // 開盤中（含午休）且報價是最近的才顯示時間；假日剛好落在午休時段時，舊報價仍顯示日期
        if ((st === 'open' || st === 'break') && Date.now() - d.getTime() < 12 * 3600e3)
            return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        return `${d.getMonth() + 1}/${d.getDate()}(${I18n.weekday(d.getDay())})`;
    }
    // 色帶要放下「國旗 + 名稱 + 時間 + 輪播圓點」需要的寬度（未放大的座標）
    function headNeedW(m, dotW) {
        const ts = quoteStamp(m);
        return Math.ceil(32 + textWidthOf(m.short) + (ts ? 16 + textWidthOf(ts, 'ts') : 0) + 5 + dotW);
    }

    /* ================= 商品 / 債券 / 利率 / 匯率 / 地緣 / 經濟數據 ================= */
    // 卡片的座標一律用「未放大」的尺寸畫（寬 TOPIC_W、色帶 24 + 每列 16 + 底部 4），最後再整個 scale(U)
    const TOPIC_W = 176;
    // 電腦版卡片（連字型）最多放大的倍率
    const TOPIC_SCALE_MAX = 1.7;
    const TOPIC_SCALE_MAX_ECON = 2.2;
    // 卡片邊緣離自己國家的距離上限（px）：超過就寧可縮小卡片，讓它貼近國家
    const TOPIC_NEAR = 200;
    const TOPIC_NEAR_ECON = 280; // 經濟數據的卡片很高，放寬一點，字才能放得更大
    // 資料列 16px；卡內的分隔標題（成長 / 物價 / 就業）只要 12px，不佔太多高度
    const SEC_H = 12;
    // 卡內的分隔標題（成長 / 物價 / 就業）不再佔高度、也不畫：改用每個區塊不同的底色區分（見 style.css 的 .rbg.g0 ~ g3）
    const rowH = (r) => (r.sec ? 0 : 16);
    const topicH = (c) => 24 + c.rows.reduce((s, r) => s + rowH(r), 0) + 4;
    const dateStamp = (t) => {
        const d = new Date(t * 1000);
        return `${d.getMonth() + 1}/${d.getDate()}(${I18n.weekday(d.getDay())})`;
    };
    // 經濟數據的顯示格式（markets.json 每列的 f）。數值來自 state.econ（iKDx-realtime 的 econ.json）
    const LIGHTS = {
        blue: [$t('藍燈'), '#6db3ff'],
        'yellow-blue': [$t('黃藍燈'), '#8fd3d9'],
        green: [$t('綠燈'), '#62d58a'],
        'yellow-red': [$t('黃紅燈'), '#ffb34d'],
        red: [$t('紅燈'), '#ff6b6b'],
    };
    const fmtInt = (n) => Math.round(n).toLocaleString('en-US');
    // 金額換算成「億」：TE 的單位是 USD Million / JPY Billion，其他單位不認得就回傳 null
    // 金額（單位：億）。英文沒有「億」，換成 B（十億）
    const fmtYi = (a) => {
        if (I18n.lang === 'en') {
            const b = a / 10;
            return (b >= 100 ? fmtInt(b) : b >= 10 ? b.toFixed(1) : b.toFixed(2)) + 'B';
        }
        return $t('{n}億', { n: fmtInt(a) });
    };
    // 股價超過 10 萬（韓股）：中日韓用「萬」，英文用 K
    const fmtWan = (p) => (I18n.lang === 'en' ? `${fmtInt(p / 1e3)}K` : $t('{n}萬', { n: (p / 1e4).toFixed(1) }));
    // 月份：英文用 Sep，其他語言用「9月」
    const monthLabel = (n) =>
        I18n.lang === 'en'
            ? new Intl.DateTimeFormat('en-US', { month: 'short' }).format(new Date(2024, n - 1, 1))
            : $t('{m}月', { m: n });
    const toYi = (v, unit) => (/Million/i.test(unit) ? v / 100 : /Billion/i.test(unit) ? v * 10 : null);
    const signed = (n, s) => (n > 0 ? '+' : n < 0 ? '-' : '') + s;
    // 變動值的顯示：四捨五入後是 0 就當「持平」，顯示 0（不帶箭頭、不帶正負號、灰色），不要出現「–0.0」「▲0.0」
    // txt 是已經四捨五入好的絕對值字串（例如 '0.0'、'104'）；回傳 { chg, flat }
    const chgText = (d, txt) => {
        if (d == null) return { chg: '', flat: false };
        if (!(parseFloat(String(txt).replace(/,/g, '')) > 0)) return { chg: '0', flat: true };
        return { chg: `${arrow(d)}${txt}`, flat: false };
    };
    function econView(r, q) {
        const dp = r.dp != null ? r.dp : 1,
            d = q.d;
        const mk = (txt, extra) => {
            const { chg, flat } = chgText(d, txt);
            return { chg, flat, ...extra };
        };
        switch (r.f || 'pct') {
            case 'idx':
                return mk(Math.abs(d ?? 0).toFixed(1), { val: q.v.toFixed(1) });
            case 'k': // 千人（非農就業新增人數）：變動值和數值同單位，也要帶 K
                return mk(`${fmtInt(Math.abs(d ?? 0))}K`, { val: `${signed(q.v, fmtInt(Math.abs(q.v)))}K` });
            case 'claims':
                return mk(`${fmtInt(Math.abs(d ?? 0))}K`, { val: `${fmtInt(q.v)}K` });
            case 'amt': {
                const yi = toYi(q.v, q.unit);
                if (yi == null) return { val: fmtInt(q.v), chg: '' };
                const pyi = q.prev == null ? null : toYi(q.prev, q.unit);
                // 前後期都是正數（外銷訂單）才顯示變動幅度；貿易收支這類會正負翻轉的只顯示數值（差額沒意義，也佔寬度）
                const pct = pyi != null && pyi > 0 && yi > 0 ? ((yi - pyi) / pyi) * 100 : null;
                const { chg, flat } = pct == null ? { chg: '', flat: false } : chgText(pct, Math.abs(pct).toFixed(1) + '%');
                return {
                    val: `${yi < 0 ? '-' : ''}${fmtYi(Math.abs(yi))}`,
                    chg: flat ? '0%' : chg,
                    flat,
                    cd: pyi == null ? 0 : yi - pyi,
                };
            }
            case 'rate': {
                // 央行政策利率：只顯示目前水準（有下限 lo 時是目標區間，例如 3.75–4.00%），不顯示變動
                const rdp = r.dp != null ? r.dp : 2;
                return {
                    val: q.lo != null ? `${q.lo.toFixed(rdp)}–${q.v.toFixed(rdp)}%` : `${q.v.toFixed(rdp)}%`,
                    chg: '',
                    flat: true,
                };
            }
            case 'light': {
                const [name, col] = LIGHTS[q.light] || ['', null];
                return mk(String(Math.abs(d ?? 0)), { val: $t('{v}分 {name}', { v: q.v, name }).trim(), vcol: col });
            }
            default: // pct
                return mk(Math.abs(d ?? 0).toFixed(dp), { val: `${q.v.toFixed(dp)}%` });
        }
    }
    // 期間：'2026-09' → 9月、'2026-Q3' → Q3、'2026-10-24' → 10/24
    function econRefLabel(ref) {
        let m = /^\d{4}-Q(\d)$/.exec(ref || '');
        if (m) return `Q${m[1]}`;
        m = /^\d{4}-(\d{2})-(\d{2})$/.exec(ref || '');
        if (m) return `${+m[1]}/${+m[2]}`;
        m = /^\d{4}-(\d{2})$/.exec(ref || '');
        return m ? monthLabel(+m[1]) : '';
    }
    // 非農新增就業的白話說明（只在點開詳情時顯示）：把「K」「-6K」「▼150」各自講清楚，回傳多行文字
    function econHintK(q) {
        const abs = Math.abs(q.v);
        const mm = /^\d{4}-(\d{2})$/.exec(q.ref || '');
        if (!mm) throw new Error(`econHintK: unexpected ref ${JSON.stringify(q.ref)} (expected YYYY-MM)`);
        const cur = monthLabel(+mm[1]);
        const prevM = monthLabel(((+mm[1] + 10) % 12) + 1);
        const lines = [];
        lines.push(
            q.v > 0
                ? $t('{m}：非農就業增加 {k} 千人（約 {n} 個工作）', { m: cur, k: fmtInt(abs), n: fmtInt(abs * 1000) })
                : q.v < 0
                  ? $t('{m}：非農就業減少 {k} 千人（約 {n} 個工作），代表就業市場在縮減', { m: cur, k: fmtInt(abs), n: fmtInt(abs * 1000) })
                  : $t('{m}：非農就業沒有增減', { m: cur }),
        );
        if (q.prev != null && q.d != null) {
            const pv = signed(q.prev, fmtInt(Math.abs(q.prev)));
            const dk = fmtInt(Math.abs(q.d));
            lines.push(
                q.d === 0
                    ? $t('前期（{m}）{p} 千人，本期和前期相同', { m: prevM, p: pv })
                    : $t('前期（{m}）{p} 千人；本期比前期{dir} {k} 千人，卡片上的 ▲▼ 就是這個差距', {
                          m: prevM,
                          p: pv,
                          dir: q.d > 0 ? $t('多') : $t('少'),
                          k: dk,
                      }),
            );
        }
        lines.push(
            $t('單位「千人」：1 = 1,000 人。非農新增就業是美國非農業部門（不含農業）每月就業人數比上個月增加或減少多少，正數是增加、負數是減少；公布後常會在後續月份被修正。'),
        );
        return lines;
    }
    // 一列資料要顯示的文字：名稱、數值、變動（含顏色）。行情從 state.quotes 取，沒有行情的用 markets.json 寫的 v / d
    function topicRowView(r) {
        if (r.sec) return { sec: r.sec };
        if (r.note) return { note: r.note };
        // bp（基點）：殖利率變動的單位，1bp = 0.01 個百分點。四捨五入到 0.1bp 是 0 就當平盤，顯示「0bp」（灰色）
        const flatBp = (d) => (Math.abs(d) < 0.05 ? 0 : d);
        const bp = (d) => (d === 0 ? '0bp' : `${arrow(d)}${Math.abs(d).toFixed(1)}bp`);
        const v = { lab: r.l, icon: r.icon || null, val: '--', chg: '', col: null, vcol: null };
        if (r.calc) {
            const a = state.quotes[r.calc[0]],
                b = state.quotes[r.calc[1]];
            if (a && b) {
                const d = flatBp((a.c - b.c) * 100),
                    spread = Math.round((a.p - b.p) * 100);
                Object.assign(v, { val: `${spread}bp`, chg: bp(d), col: pctColor(d), cd: d });
                // 長天期殖利率低於短天期（殖利率曲線倒掛），常被視為景氣衰退的前兆
                if (spread < 0) Object.assign(v, { lab: $t('{l} 倒掛', { l: r.l }), vcol: TONES.bad });
            }
        } else if (r.e) {
            const q = state.econ[r.e];
            if (q) {
                const x = econView(r, q);
                Object.assign(v, { val: x.val, chg: x.chg, vcol: x.vcol || null, ref: econRefLabel(q.ref), stale: !!q.stale });
                // 經濟數據列：數值靠同一條右緣對齊（變動欄寬取整張卡最寬的），避免「0」或沒有變動的列數值位置跑掉。央行利率本來就不顯示變動，不參與
                v.alignVal = r.f !== 'rate';
                if (r.f === 'k') v.hint = econHintK(q);
                // 持平（變動四捨五入後是 0）：用灰色的平盤色，不要有漲跌顏色
                if (x.flat) Object.assign(v, { col: FLAT_TEXT, cd: 0 });
                else {
                    const cd = x.cd != null ? x.cd : q.d;
                    if (cd) Object.assign(v, { col: pctColor(cd), cd });
                }
            } else if (r.v != null) {
                // 連不上 econ.json：退回手寫的備用值
                v.val = r.v;
                if (r.d) Object.assign(v, { chg: `${arrow(r.d)}${Math.abs(r.d)}`, col: pctColor(r.d), cd: r.d });
            }
        } else if (r.s) {
            const q = state.quotes[r.s];
            if (q && r.k === 'y') {
                const d = flatBp(q.c * 100);
                Object.assign(v, { val: `${q.p.toFixed(2)}%`, chg: bp(d), col: pctColor(d), cd: d });
            } else if (q) {
                const p = r.dp != null ? q.p.toFixed(r.dp) : fmtN(q.p, 'short');
                Object.assign(v, {
                    val: (r.u || '') + p,
                    chg: isFlat(q.pct) ? '0.00%' : fmtChgPct(q.pct),
                    col: pctColor(q.pct),
                    cd: q.pct,
                    pq: true, // 漲跌幅是百分比（商品、匯率…）：超過 BIG_MOVE 要用醒目的底色
                });
            }
        } else {
            v.val = r.v;
            v.vcol = TONES[r.tone] || null;
            if (r.d) Object.assign(v, { chg: `${arrow(r.d)}${Math.abs(r.d)}`, col: pctColor(r.d), cd: r.d });
        }
        return v;
    }
    // 卡片標題右側的時間：有經濟數據的用最新的統計期間；手動維護的寫在 stamp；有行情的用第一個行情的成交日
    function topicStamp(c) {
        const refs = c.rows.map((r) => r.e && state.econ[r.e] && state.econ[r.e].ref).filter(Boolean);
        if (refs.length) {
            // 期間字串 'YYYY-MM' / 'YYYY-Qn' / 'YYYY-MM-DD'：換成可比較的月份數，取最新的那個
            const key = (s) => {
                const q = /^(\d{4})-Q(\d)$/.exec(s);
                if (q) return +q[1] * 12 + +q[2] * 3;
                const m = /^(\d{4})-(\d{2})/.exec(s);
                return m ? +m[1] * 12 + +m[2] : 0;
            };
            return econRefLabel(refs.reduce((a, b) => (key(b) > key(a) ? b : a)));
        }
        if (c.stamp) return c.stamp;
        for (const r of c.rows) {
            const q = state.quotes[r.s || (r.calc && r.calc[0])];
            if (q && q.t) return dateStamp(q.t);
        }
        return '';
    }
    // 色帶顏色：地緣卡片看狀態（緩和綠、緊張橘、衝突紅）；其他卡片和單一指數的旗幟一樣，
    // 用「最重要的一列」（第一個資料列，markets.json 已依重要程度排好）的漲跌決定紅 / 綠，沒有漲跌資料時是藍色
    const topicBand = (c) => {
        const r = c.rows.find((x) => x.tone);
        if (r) return TONE_BAND[r.tone];
        const lead = c.rows.find((x) => !x.sec && !x.note);
        const cd = lead && topicRowView(lead).cd;
        return cd && !isFlat(cd) ? bandColor(cd) : '#34568a';
    };
    function buildTopics() {
        gTopic.selectAll('*').remove();
        for (const c of state.topics) {
            const hold = gTopic
                .append('g')
                .attr('class', 'mk tk')
                .style('display', 'none')
                .on('click', () => openTopic(c));
            c.el = hold.node();
            // 國家位置的小圖釘與連到卡片的虛線（電腦版卡片不一定貼著國家）
            const lead = hold.append('g').attr('class', 'lead');
            lead.append('line');
            lead.append('circle').attr('r', 3.5);
            const b = buildBanner(hold);
            const fs = flagSrc(c.flag);
            if (fs) {
                b.append('image').attr('class', 'flag').attr('href', fs).attr('preserveAspectRatio', 'none');
                b.append('rect').attr('class', 'flag-b').attr('rx', 1.5);
            }
            const t1 = b.append('text').attr('class', 't1');
            t1.append('tspan').attr('class', 'a');
            b.append('rect').attr('class', 'tsb').attr('rx', 5);
            b.append('text').attr('class', 'ts');
            const rows = b.append('g').attr('class', 'rows');
            c.rows.forEach(() => {
                const r = rows.append('g').attr('class', 'row');
                r.append('rect').attr('class', 'rbg');
                r.append('rect').attr('class', 'rhl').attr('rx', 3).style('display', 'none');
                r.append('text').attr('class', 'rn');
                r.append('text').attr('class', 'rv');
                r.append('text').attr('class', 'rp');
            });
        }
    }
    // r：卡片在畫面上的位置與大小（已含放大倍率 U）；pin：國家位置（電腦版才有）
    function drawTopic(c, r, U, pin) {
        const hold = d3.select(c.el),
            b = hold.select('.bubble'),
            w = r.w / U,
            h = r.h / U;
        hold.styleQ('display', null);
        b.attrQ('transform', `translate(${Math.round(r.x)},${Math.round(r.y)}) scale(${U})`);
        drawBanner(b, w, h, { bg: 'url(#bannerBg)', band: topicBand(c), tail: false });
        const ld = hold.select('.lead').styleQ('display', pin ? null : 'none');
        if (pin) {
            const ex = Math.max(r.x, Math.min(r.x + r.w, pin.x)),
                ey = Math.max(r.y, Math.min(r.y + r.h, pin.y));
            ld.select('line').attrQ('x1', pin.x).attrQ('y1', pin.y).attrQ('x2', ex).attrQ('y2', ey);
            ld.select('circle').attrQ('cx', pin.x).attrQ('cy', pin.y);
        }
        // 標題：國旗 + 國名 + 右側時間膠囊（放不下就不顯示時間）
        const hasFlag = !b.select('.flag').empty();
        b.select('.flag').attrQ('x', 6).attrQ('y', 4).attrQ('width', 24).attrQ('height', 16);
        b.select('.flag-b').attrQ('x', 5.5).attrQ('y', 3.5).attrQ('width', 25).attrQ('height', 17);
        const tx0 = hasFlag ? 32 : 0,
            ts = topicStamp(c),
            pillW = ts ? textWidthOf(ts, 'ts') + 8 : 0,
            pr = w - 5;
        const showTs = !!ts && textWidthOf(c.short) + pillW + 8 <= pr - tx0;
        b.select('.tsb')
            .styleQ('display', showTs ? null : 'none')
            .attrQ('x', pr - pillW)
            .attrQ('y', 5.5)
            .attrQ('width', pillW)
            .attrQ('height', 14);
        b.select('.ts')
            .styleQ('display', showTs ? null : 'none')
            .attrQ('x', pr - 4)
            .attrQ('y', 15.7)
            .textQ(showTs ? ts : '');
        const tx1 = showTs ? pr - pillW : w;
        b.select('.t1')
            .attrQ('x', (tx0 + tx1) / 2)
            .attrQ('y', 17.2);
        b.select('.t1 .a').textQ(hasFlag ? c.short : `${c.flag} ${c.short}`);
        const rows = c.rows.map(topicRowView);
        // 報價剛更新：該列底色閃一下，卡片外框發光
        const rowFlash = c.rows.map((r) => flashOf(r.s) || (r.calc && (flashOf(r.calc[0]) || flashOf(r.calc[1]))) || null);
        setFlash(b, rowFlash.find(Boolean) || null);
        let yAcc = 24;
        const rowY = c.rows.map((r) => {
            const y = yAcc;
            yAcc += rowH(r);
            return y;
        });
        // 區塊編號：第幾個分隔標題之後的列屬於第幾個區塊（g0 ~ g3 各有自己的底色）；inG 是區塊內的序號（隔列淡淡加亮）
        let gi = -1,
            inG = 0;
        const rowG = rows.map((x) => {
            if (x.sec) {
                gi++;
                inG = 0;
                return { g: -1, n: 0 };
            }
            return { g: Math.max(gi, 0), n: inG++ };
        });
        const econChgW = Math.max(0, ...rows.map((x) => (x.alignVal && x.chg ? numW(x.chg, 'rp', true) : 0)));
        b.selectAll('.row').each(function (_, i) {
            const x = rows[i],
                g = d3.select(this),
                y = rowY[i],
                rn = g.select('.rn'),
                rv = g.select('.rv'),
                rp = g.select('.rp');
            setFlash(g, rowFlash[i]);
            if (x.sec) {
                // 分隔標題不顯示
                g.select('.rbg').styleQ('display', 'none');
                g.select('.rhl').styleQ('display', 'none');
                rn.textQ('');
                rv.textQ('');
                rp.textQ('');
                return;
            }
            const rg = rowG[i];
            g.select('.rbg')
                .styleQ('display', null)
                .attrQ('x', 4)
                .attrQ('y', y)
                .attrQ('width', w - 8)
                .attrQ('height', rowH(c.rows[i]))
                .classed('odd', gi < 0 && rg.n % 2 === 1)
                .classed('sec', false)
                .attr('class', function () {
                    const k = this.getAttribute('class').replace(/\s*\bg\d\b/g, '');
                    return gi >= 0 ? `${k} g${rg.g % 4}` : k;
                });
            rn.classed('sec', false);
            // icon 直接前置在名稱文字裡，避免 SVG text baseline 對齊問題
            const hasIcon = !!x.icon && !x.sec && !x.note;
            const labWithIcon = hasIcon ? `${x.icon} ${x.lab}` : x.lab;
            // 名稱放不下時才縮小字級，數字維持原本大小
            const fit = (txt, room) => {
                const lw = textWidthOf(txt, 'rn');
                return lw > room ? `${Math.max(8, (11 * room) / lw).toFixed(1)}px` : null;
            };
            if (x.note) {
                rn.attrQ('x', 9)
                    .attrQ('y', y + 12.5)
                    .styleQ('font-size', fit(x.note, w - 18))
                    .textQ(x.note);
                rv.textQ('');
                rp.textQ('');
                return;
            }
            const cw0 = x.alignVal ? econChgW : x.chg ? numW(x.chg, 'rp', true) : 0;
            const rvx = w - 8 - (cw0 ? cw0 + 5 : 0);
            // 名稱縮到最小（8px）還是放不下：改縮小數值字級，兩者才不會疊在一起
            const vw0 = numW(x.val, 'rv', 'dec'),
                labMin = (textWidthOf(labWithIcon, 'rn') * 8) / 11,
                vRoom = rvx - 9 - labMin - 11,
                vs = vw0 > vRoom ? Math.max(0.6, vRoom / vw0) : 1;
            rn.attrQ('x', 9)
                .attrQ('y', y + 12.5)
                .styleQ('font-size', fit(labWithIcon, rvx - vw0 * vs - 11))
                .textQ(labWithIcon);
            rv.attrQ('x', rvx)
                .attrQ('y', y + 13.5)
                .styleQ('font-size', vs < 1 ? `${(15 * vs).toFixed(1)}px` : null)
                .styleQ('fill', x.vcol)
                .numQ(x.val, 'dec');
            // 漲跌幅超過 BIG_MOVE（%）：實心底色 + 白字，和股市旗幟一致
            const big = !!x.pq && !!x.chg && Math.abs(x.cd) >= BIG_MOVE,
                cw = x.chg ? numW(x.chg, 'rp', true) : 0;
            g.select('.rhl')
                .styleQ('display', big ? null : 'none')
                .attrQ('x', w - 8 - cw - 3)
                .attrQ('y', y + 1.5)
                .attrQ('width', big ? cw + 6 : 0)
                .attrQ('height', 14)
                .styleQ('fill', big ? hlColor(x.cd) : null);
            rp.attrQ('x', w - 8)
                .attrQ('y', y + 13.5)
                .styleQ('fill', big ? '#fff' : x.col)
                .styleQ('stroke', big ? 'rgba(0,0,0,.45)' : null) // 實心底色上的白字：亮模式的白色描邊會讓它糊掉，維持深色描邊
                .numQ(x.chg, true);
        });
    }
    // 目前篩選的卡片位置：手機版排成左右兩欄；電腦版放在各自國家附近，彼此與地標、介面都不重疊
    function layoutTopics(rects) {
        const on = !!TOPICS[state.activeRegion];
        gTopic.styleQ('display', on ? null : 'none');
        if (!on) return;
        const cards = state.topics.filter((c) => c.cat === state.activeRegion);
        for (const c of state.topics) if (c.cat !== state.activeRegion) d3.select(c.el).styleQ('display', 'none');
        if (!desktopMQ.matches) {
            const GAP = 4,
                colW = Math.floor((W - 8 - GAP) / 2);
            const top0 = Math.max(2, ...uiRects(['#chips', '#hud']).map((z) => z.y + z.h)) + GAP;
            // markets.json 的 mc（L / R + 由上而下的序號）指定欄位與順序；沒寫的卡片放進比較短的那欄
            const num = (c) => (c.mc ? +c.mc.slice(1) : 99);
            const order = cards.slice().sort((a, b) => num(a) - num(b));
            const colOf = new Map(),
                colH = [0, 0],
                colN = [0, 0];
            for (const c of order) {
                const col = c.mc ? (c.mc[0] === 'R' ? 1 : 0) : colH[1] < colH[0] ? 1 : 0;
                colOf.set(c, col);
                colH[col] += topicH(c);
                colN[col]++;
            }
            // 卡片太高放不下時整體縮小（不低於 0.6 倍），讓每一欄一眼看完，不用往下滑
            // 底部多留 34px：右下角的災難按鈕與地圖來源標示不要壓到卡片
            const room = H - top0 - 34 - GAP * (Math.max(colN[0], colN[1]) - 1);
            // 經濟數據去掉分隔標題後比較矮，畫面夠高時字可以放更大
            const U = Math.max(
                0.6,
                Math.min(state.activeRegion === 'econ' ? 1.4 : BUBBLE_SCALE_MOBILE, room / Math.max(colH[0], colH[1], 1)),
            );
            const w = Math.min(colW, Math.round(Math.min(200, Math.floor(colW / U)) * U));
            const ys = [top0, top0];
            for (const c of order) {
                const col = colOf.get(c),
                    h = Math.round(topicH(c) * U);
                const r = { x: col ? W - 4 - w : 4, y: ys[col], w, h };
                ys[col] += h + GAP;
                drawTopic(c, r, U, null);
                rects.push(r);
            }
            return;
        }
        // 電腦版空間夠大：卡片連同字型整體放大（U 倍），從最大倍率往下試，取「全部卡片都放得下」的最大值；
        // 最小為 1（原尺寸），這時放不下的卡片才隱藏
        const place = (U, base) => {
            const out = [],
                used = base.slice(),
                gap = 14,
                w = Math.round(TOPIC_W * U);
            let miss = 0,
                far = 0;
            for (const c of cards) {
                const [ax, ay] = screenXY(c.lon, c.lat),
                    h = Math.round(topicH(c) * U);
                if (ax < -10 || ax > W + 10 || ay < -10 || ay > H + 10) {
                    out.push({ c, hit: null });
                    continue;
                }
                const cands = [];
                // 正上、正下、右、左，沿著邊細細滑動（每 0.1 個卡片寬 / 高一格），再往外一圈；
                // 右、左還會把卡片橫向多推開一點（越過擋住的地標），這樣卡片才能盡量貼近自己的國家
                for (const m of [0, 1, 2]) {
                    const up = ay - h - gap - m * (h + 6),
                        dn = ay + gap + m * (h + 6);
                    for (let f = -1.2; f <= 1.201; f += 0.1) {
                        cands.push({ x: ax - w / 2 + f * w, y: up }, { x: ax - w / 2 + f * w, y: dn });
                    }
                    for (let f = -1.2; f <= 1.201; f += 0.1) {
                        for (let j = 0; j < 6; j++) {
                            const off = gap + j * 24 + m * (w + 6);
                            cands.push({ x: ax + off, y: ay - h / 2 + f * h }, { x: ax - w - off, y: ay - h / 2 + f * h });
                        }
                    }
                }
                cands.forEach((q, i) => ((q.i = i), (q.d = (q.x + w / 2 - ax) ** 2 + (q.y + h / 2 - ay) ** 2)));
                cands.sort((p, q) => p.d - q.d || p.i - q.i);
                let hit = null;
                for (const q of cands) {
                    const r = { x: q.x, y: q.y, w, h };
                    if (r.x < 2 || r.y < 2 || r.x + w > W - 2 || r.y + h > H - 2) continue;
                    if (used.some((z) => inter(r, z) > 0)) continue;
                    hit = r;
                    break;
                }
                if (!hit) {
                    miss++;
                    out.push({ c, hit: null });
                    continue;
                }
                used.push(hit);
                out.push({ c, hit, pin: { x: ax, y: ay } });
                // 卡片邊緣離國家的距離（卡片蓋在國家上方算 0）
                far = Math.max(
                    far,
                    Math.hypot(Math.max(hit.x - ax, 0, ax - hit.x - hit.w), Math.max(hit.y - ay, 0, ay - hit.y - hit.h)),
                );
            }
            return { out, miss, used, far };
        };
        // 全部放得下，而且每張卡片都貼近自己的國家（邊緣離國家不超過 TOPIC_NEAR px）的最大倍率；
        // 沒有這樣的倍率就退而求其次，取全部放得下的最大倍率
        let best = null,
            bestU = 1,
            alt = null,
            altU = 1;
        // 經濟數據的卡片去掉分隔標題後比較矮，字可以放得更大
        for (let U = state.activeRegion === 'econ' ? TOPIC_SCALE_MAX_ECON : TOPIC_SCALE_MAX; U > 1.001; U -= 0.1) {
            const t = place(U, rects);
            if (t.miss) continue;
            if (t.far <= (state.activeRegion === 'econ' ? TOPIC_NEAR_ECON : TOPIC_NEAR)) {
                best = t;
                bestU = U;
                break;
            }
            if (!alt) ((alt = t), (altU = U));
        }
        if (!best && alt) ((best = alt), (bestU = altU));
        best = best || place(1, rects);
        for (const { c, hit, pin } of best.out) {
            if (!hit) d3.select(c.el).styleQ('display', 'none');
            else drawTopic(c, hit, bestU, pin);
        }
        rects.push(...best.used.slice(rects.length));
    }
    // 白宮：用幾個簡單的形狀畫（原點在地面正中央，高約 34）
    function drawWhiteHouse(g) {
        const body = '#f6f2e6',
            line = '#8b8168';
        const box = (x, y, w, h, fill) =>
            g
                .append('rect')
                .attr('x', x)
                .attr('y', y)
                .attr('width', w)
                .attr('height', h)
                .attr('fill', fill)
                .attr('stroke', line)
                .attr('stroke-width', 0.6);
        g.append('ellipse').attr('cy', -1).attr('rx', 21).attr('ry', 3.4).attr('fill', '#5da24a');
        box(-20, -11, 9, 10, body);
        box(11, -11, 9, 10, body);
        box(-12, -15, 24, 14, body);
        for (let i = 0; i < 6; i++) box(-9.4 + i * 3.8, -14, 1.7, 12, '#d9d2bd');
        g.append('polygon')
            .attr('points', '-13.5,-15 0,-22.5 13.5,-15')
            .attr('fill', body)
            .attr('stroke', line)
            .attr('stroke-width', 0.6);
        g.append('path')
            .attr('d', 'M-4.5,-22 A4.5,4.5 0 0 1 4.5,-22 Z')
            .attr('fill', body)
            .attr('stroke', line)
            .attr('stroke-width', 0.6);
        g.append('line').attr('y1', -26.5).attr('y2', -33).attr('stroke', line).attr('stroke-width', 0.8);
        g.append('rect').attr('y', -33).attr('width', 6).attr('height', 3.4).attr('fill', '#d1383a');
        box(-1.6, -8, 3.2, 7, '#6b5d45');
        for (const x of [-17, -14, 13.5, 16.5]) box(x, -8, 2, 3.4, '#7f93b5');
    }
    // 已經改成 2.5D 統一風格的地緣地標（gen_geo.py 產生 SVG），其餘的仍用 emoji PNG
    const LM_SVG = new Set(['dove', 'crossed_swords', 'whitehouse', 'classical_building']);
    function buildLandmarks() {
        gLm.selectAll('*').remove();
        for (const lm of state.landmarks) {
            const g = gLm
                .append('g')
                .attr('class', `mk lm${lm.anim ? ' lm-' + lm.anim : ''}`)
                .style('display', 'none')
                .on('click', () => {
                    const c = state.topics.find((t) => t.id === lm.card);
                    if (c) openTopic(c);
                });
            lm.el = g.node();
            g.append('ellipse').attr('class', 'lm-sh');
            const i = g.append('g').attr('class', 'lm-i');
            if (false) drawWhiteHouse(i.append('g').attr('class', 'wh'));
            else
                {
                    const lmUrl = `assets/icons/${lm.icon}.${LM_SVG.has(lm.icon) ? 'svg' : 'png'}`;
                    lm.url = lmUrl; // 影子位置依這張圖的像素決定（layoutLandmarks）
                    const lmImg = i.append('image').attr('class', 'lm-img').attr('preserveAspectRatio', 'xMidYMax meet');
                    // 含 SMIL 動畫的 SVG（鴿子、白宮、古典建築、交叉劍）和動物一樣走 setAnimHref：沒被選進 LIVE_MAX 就換成靜態快照，
                    // 不然外部 <image> 裡的 SMIL 會一直照螢幕更新率播，不受 LIVE_MAX 限制
                    if (LM_SVG.has(lm.icon)) setAnimHref(lmImg.node(), lmUrl);
                    else lmImg.attr('href', lmUrl);
                }
            // 衝突時迸出的火花
            if (lm.anim === 'clash') g.append('image').attr('class', 'lm-spark').attr('href', 'assets/icons/collision.svg');
            g.append('text').attr('class', 'lm-t').text(lm.label);
        }
    }
    // 地標的夜間暗化：和動物同一套公式（最暗 0.5），只套在圖示上、不影響名稱文字
    function landmarkNightFilter(lm) {
        const nb = nightBrightAt(lm.lon, lm.lat);
        return nb < 1 ? `brightness(${(0.5 + nb * 0.5).toFixed(2)}) hue-rotate(${Math.round((1 - nb) * -15)}deg)` : null;
    }
    // 晨昏線每 60 秒才更新一次，不會觸發 layoutLandmarks，所以另外提供給計時器呼叫
    function updateLandmarkNight() {
        for (const lm of state.landmarks) d3.select(lm.el).select('.lm-i').styleQ('filter', landmarkNightFilter(lm));
    }
    // 地標不論哪個篩選都在地圖上（被概況卡、篩選列蓋住或在畫面外就先收起來）
    function layoutLandmarks(rects, ui) {
        const k = state.t.k,
            z0 = Math.max(22, Math.min(36, 16 + k * 3.2));
        for (const lm of state.landmarks) {
            const z = z0 * (lm.s || 1); // lm.s：個別地標的縮放倍率（markets.json 裡沒寫就是 1），例如白宮、聯準會比例調整
            const [sx, sy] = screenXY(lm.lon, lm.lat),
                x = sx + (lm.dx || 0),
                y = sy,
                r = { x: x - z * 0.6, y: y - z * 1.05, w: z * 1.2, h: z * 1.5 };
            const hide = k > 8 || x < -z || x > W + z || y < -z || y > H + z || ui.some((q) => inter(r, q) > 0);
            const g = d3.select(lm.el).styleQ('display', hide ? 'none' : null);
            if (hide) continue;
            g.attrQ('transform', `translate(${x},${y})`);
            g.select('.lm-i').styleQ('filter', landmarkNightFilter(lm));
            // 影子依圖示的實際像素定位（ShadowFit）；圖示自己畫了影子、底部本身就是一塊地、還在分析、或 lm.noShadow 就不畫
            // （lm.noShadow：這個地標不要圓形陰影，例如白宮、聯準會的圖示本身底部帶陰影，另外疊一個圓影子看起來像浮空）
            {
                const fit = lm.url ? ShadowFit.get(lm.url, shadowReady) : null,
                    e = fit && !fit.baked && !fit.ground && !lm.noShadow ? ShadowFit.ellipse(fit, z) : null;
                g.select('.lm-sh')
                    .attrQ('rx', e ? e.rx.toFixed(2) : 0)
                    .attrQ('ry', e ? e.ry.toFixed(2) : 0)
                    .attrQ('cx', e ? e.cx.toFixed(2) : 0)
                    .attrQ('cy', e ? e.cy.toFixed(2) : 0)
                    .styleQ('opacity', e ? null : 0);
            }
            g.select('.lm-img')
                .attrQ('x', -z / 2)
                .attrQ('y', -z)
                .attrQ('width', z)
                .attrQ('height', z);
            g.select('.wh').attrQ('transform', `scale(${z / 34})`);
            g.select('.lm-spark')
                .attrQ('x', z * 0.02)
                .attrQ('y', -z * 1.15)
                .attrQ('width', z * 0.6)
                .attrQ('height', z * 0.6);
            g.select('.lm-t')
                .attrQ('y', z * 0.5)
                .styleQ('font-size', `${Math.max(9, Math.min(11.5, z0 * 0.38)).toFixed(1)}px`);
            rects.push(r);
        }
    }
    // 主題卡片的詳情：列出所有項目的數值與說明
    function openTopic(c) {
        const T = TOPICS[c.cat] || { icon: '🏛️', label: $t('政策') }; // 白宮卡片不屬於任何篩選，只由地標開啟
        const rows = c.rows
            .map(topicRowView)
            .map((x) =>
                x.sec
                    ? `<div style="margin-top:8px;padding:2px 8px;background:#1f7f95;border-radius:4px"><b style="color:#fff;letter-spacing:4px">${esc(x.sec)}</b></div>`
                    : x.note
                      ? `<div>${esc(x.note)}</div>`
                      : `<div><b>${esc(x.lab)}</b>　<span style="color:${x.vcol || PLAIN_TEXT}">${esc(x.val)}</span>${x.chg ? `　${x.pq ? pctSpan(x.cd, esc(x.chg)) : `<span style="color:${x.col}">${esc(x.chg)}</span>`}` : ''}${x.ref ? `　<span class="small">${esc(x.ref)}${x.stale ? ' ⚠️' + $t('沿用舊資料') : ''}</span>` : ''}</div>${x.hint ? x.hint.map((h) => `<div class="small" style="margin:2px 0 2px 12px">${esc(h)}</div>`).join('') : ''}`,
            )
            .join('');
        const quoted = c.rows.some((r) => r.s || r.calc);
        const econ = c.rows.some((r) => r.e);
        const src = econ
            ? $t('資料來源：{src}。各項為最近一次公布的數值，右側小字是統計期間；變動是和前一期的差。', {
                  src: c.src || $t('手動整理'),
              })
            : quoted
              ? $t('行情來自 Yahoo Finance、CNBC、Trading Economics，通常延遲 15 分鐘以上。')
              : $t('資料來源：{src}。這是手動維護的資料，可能不是最新。', { src: c.src || $t('手動整理') });
        showSheet(`
    <div class="hd"><span class="big">${flagHtml(c.flag, 'flg big-flg')}</span>
      <div><div class="nm">${esc(c.short)}</div><div class="sym">${T.icon} ${T.label}</div></div></div>
    <div class="meta" style="margin-top:12px">${rows}</div>
    ${c.note ? `<p class="small">${esc(c.note)}</p>` : ''}
    <p class="small">${esc(src)}</p>`);
    }

    // 旗幟的濾鏡：夜間加藍冷色調 + 微微壓暗（brightness 最低 0.78 保持文字可讀）；
    // hover 時額外提亮 1.3 倍（乘在夜間亮度上，白天夜晚都一致）
    function bubbleFilter(m) {
        const nb = nightBrightAt(m.lon, m.lat);
        const hoverBoost = m.__hover ? 1.3 : 1;
        if (nb >= 1) return hoverBoost > 1 ? `brightness(${hoverBoost})` : null;
        const br = ((0.78 + nb * 0.22) * hoverBoost).toFixed(2);
        const hue = Math.round((1 - nb) * -18);
        return `${nb < 0.2 ? 'url(#cityGlow) ' : ''}brightness(${br}) hue-rotate(${hue}deg)`;
    }
    // hover 進出：只更新旗幟亮度，不觸發國土高亮（國土高亮只在點擊卡片時才出現）
    // isCard：true 表示從旗幟卡片 hover 進出（要讓國界變黃），動物 hover 不傳或傳 false（只顯示提示，不要國界效果）
    function setHover(d, on, ev, isCard) {
        d.__hover = on;
        if (ev) d.__lastEv = ev;
        if (d.bk) d3.select(d.bk).select('.bubble').styleQ('filter', bubbleFilter(d));
        if (isCard) {
            const host = d.type === 'map' ? d : d.type === 'sub' ? state.bySym[d.of] : null;
            const prev = state.hoverHighlightId;
            state.hoverHighlightId = on && host && host.id ? pad3(host.id) : null;
            if (prev !== state.hoverHighlightId) paintLand(new Set([prev, state.hoverHighlightId].filter(Boolean)));
        }
        if (on) isCard ? showCardTip(d, d.__lastEv) : showMarketTip(d, d.__lastEv);
        else hideCtip();
    }
    // 手機沒有 hover：點一下旗幟 / 國家動物就顯示同一個提示框（8 秒後自動消失、點別處也會收起來），不再開詳細視窗。
    // 電腦版有 hover，點擊什麼都不做
    let tapTipTimer = 0;
    function tapCardTip(d, e) {
        if (window.matchMedia('(hover: hover)').matches) return;
        const host = d.type === 'map' ? d : d.type === 'sub' ? state.bySym[d.of] : null;
        if (!host) return;
        if (!ctipInit) {
            ctipInit = true;
            document.addEventListener('pointerdown', (ev) => {
                if (!(ev.target.closest && ev.target.closest('.cr, .bk, .mk'))) hideCtip();
            });
            $('#stage').addEventListener('wheel', hideCtip, { passive: true });
        }
        ctipEl = ctipEl || $('#ctip');
        if (ctipEl.classList.contains('show') && ctipEl.dataset.tapFor === host.s) return hideCtip();
        showCardTip(host, e);
        ctipEl.dataset.tapFor = host.s;
        clearTimeout(tapTipTimer);
        tapTipTimer = setTimeout(hideCtip, 8000);
    }
    // 國旗主動物的 emoji 常常是通用符號（🦎 蜥蜴、🦜 鸚鵡、🦌 鹿…），同一個 emoji 可能對應到完全
    // 不同的物種，下面用「圖示 emoji + 分類」在 CRITTER_TIPS 裡找第一個符合的項目，找到的其實是
    // 「隨便一個同 emoji 的裝飾動物」，不一定是正確的物種（例如墨西哥的蜥蜴曾被誤標成科莫多巨蜥、
    // 巴西的鸚鵡被誤標成巨嘴鳥）。這裡針對目前已知會撞到的 emoji 先給正確說明，比對時優先使用
    const MARKET_ANIMAL_OVERRIDE = {
        '🦌': ['鹿', '鹿科動物，四肢修長、擅長奔跑跳躍，是許多國家森林與草原邊緣常見的代表性野生動物。'],
        '🐒': ['猴子', '靈活好動、群居生活的靈長類動物，森林與城市邊緣都能見到牠們的蹤跡。'],
        '🦫': ['河狸', '擅長用樹枝與泥土築水壩、勤奮築巢的大型鼠科動物，是加拿大的國家象徵動物。'],
        '🦜': ['巨嘴鳥', '擁有碩大中空鳥喙的亞馬遜雨林代表鳥類，色彩鮑豐富、外型搶眼，是巴西雨林生態最具代表性的圖騰之一。'],
        '🦎': [
            '六角恐龍',
            '學名美西螈，只生長在墨西哥市近郊湖泊的獨特兩棲類，頭側有羽狀外鰭，具強大的肢體再生能力，是墨西哥最具代表性的特有物種。',
        ],
    };
    // 市場動物（walker）的 tooltip：顯示國家名稱 + 動物 emoji + 說明
    function showMarketTip(d, ev) {
        if (!ev) return;
        ctipEl = ctipEl || $('#ctip');
        const icon = d.a || '🐾';
        const name = d.short || d.zh || '';
        const override = MARKET_ANIMAL_OVERRIDE[icon];
        // 從 CRITTER_TIPS 找動物對應說明（以 emoji 比對），只在沒有上面的 override 時才用這個備援
        const tips = window.CRITTER_TIPS || {};
        const tipKey = override ? null : Object.keys(tips).find((k) => tips[k][0] === icon && tips[k][2] === '動物');
        const animalName = override ? $t(override[0]) : tipKey ? $t(tips[tipKey][1]) : '';
        const desc = override ? $t(override[1]) : tipKey ? $t(tips[tipKey][3]) : $t('{name}的代表動物。', { name });
        ctipOwner = null;
        ctipEl.classList.remove('wide');
        ctipEl.innerHTML =
            `<div class="th"><div class="ti">${esc(icon)}</div><div class="tt">` +
            `<div class="tn">${esc(animalName || $t('{name}的代表動物', { name }))}</div>` +
            `<span class="tk" data-k="動物">${esc($t('動物'))}</span></div></div>` +
            `<div class="td">${esc(desc)}</div>`;
        ctipEl.classList.add('show');
        moveCtip(ev);
    }
    // 旗幟卡片的 tooltip：介紹該「國家 / 市場」本身（不是動物），顯示國旗 + 國名 + 開盤狀態 + 指數名稱
    function showCardTip(d, ev) {
        if (!ev) return;
        ctipEl = ctipEl || $('#ctip');
        const host = d.type === 'map' ? d : d.type === 'sub' ? state.bySym[d.of] : null;
        const name = d.short || d.zh || '';
        const iconHtml = flagHtml(d.flag, 'flg');
        ctipOwner = null;
        // 這個國家的全部資訊都在這裡（旗幟卡片不再開詳細視窗）：開盤狀態、當地時間、下次開盤、最後成交、各指數、市值前十大
        let meta = '';
        let idxHtml = '';
        if (host) {
            const rowOf = (k, v) => `<div><b>${esc($t(k))}</b>　${v}</div>`;
            const local = new Intl.DateTimeFormat(I18n.intl, { timeZone: host.tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
            meta += rowOf('狀態', esc(statusLabel(host)));
            meta += rowOf('當地時間', `${esc(local)}（${esc(host.tz)}）`);
            if (marketStatus(host) !== 'open') {
                const n = nextOpen(host);
                if (n)
                    meta += rowOf('下次開盤', `${esc(new Date(n).toLocaleString(I18n.intl, { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }))}${esc($t('（你的時區）'))}`);
            }
            const hq = state.quotes[host.s];
            if (hq && hq.t)
                meta += rowOf('最後成交', esc(new Date(hq.t * 1000).toLocaleString(I18n.intl, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })));
            // 各指數：名稱、點數、漲跌幅（多指數國家全部列出）
            idxHtml =
                '<div class="tps tix">' +
                (host.group || [host])
                    .map((x) => {
                        const q = state.quotes[x.s];
                        const pct = q ? (isFlat(q.pct) ? `<em style="color:${FLAT_TEXT}">0.00%</em>` : `<em style="color:${pctColor(q.pct)}">${fmtChgPct(q.pct)}</em>`) : '<em>--</em>';
                        return `<div class="trw ix"><span class="n">${esc($t(x.abbr || x.zh))}</span><b>${q ? fmtN(q.p) : '--'}</b>${pct}</div>`;
                    })
                    .join('') +
                '</div>';
        }
        // 市值前十大公司（台股是 corps.js / tw-top.json，其它國家是 top10.json）：名次、名稱、市值、股價、漲跌幅
        const tops = host ? topRowsOf(host) : [];
        const tf = host && topFeedOf(host);
        const cur = tf ? $t(tf.cur) : host && host.extra === 'corps' ? $t('新台幣') : '';
        const capOf = (x) => (x.cap == null ? '' : `${x.cap >= 100 ? x.cap.toFixed(0) : x.cap >= 10 ? x.cap.toFixed(1) : x.cap.toFixed(2)}${$t('兆')}`);
        const topsHtml = tops.length
            ? `<div class="tps"><div class="tpt">${esc(extraTitle(host))}${cur ? `<small>（${esc($t('市值'))}：${esc($t('兆'))}${esc(cur)}）</small>` : ''}</div>` +
              tops
                  .map((x, i) => {
                      const price = x.price == null ? '--' : x.price >= 1e5 ? fmtWan(x.price) : fmtN(x.price, 'short');
                      const pct = x.pct == null ? '' : fmtChgPct(x.pct);
                      return (
                          `<div class="trw"><i>${x.rk || i + 1}</i>${topLogoHtml(x.s)}<span class="n">${esc(x.name || x.s || '')}</span><u>${capOf(x)}</u>` +
                          `<b>${price}</b><em style="color:${x.pct == null ? FLAT_TEXT : pctColor(x.pct)}">${pct}</em></div>`
                      );
                  })
                  .join('') +
              '</div>'
            : '';
        ctipEl.classList.toggle('wide', !!(topsHtml || idxHtml));
        ctipEl.innerHTML =
            `<div class="th"><div class="ti">${iconHtml}</div><div class="tt">` +
            `<div class="tn">${esc(name)}</div>` +
            `<span class="tk" data-k="國家">${esc($t('國家'))}</span></div></div>` +
            `<div class="tmeta">${meta}</div>${idxHtml}${topsHtml}`;
        ctipEl.classList.add('show');
        placeCardTip(d, ev);
    }
    // 提示框放在旗幟卡片的旁邊（優先右邊、放不下放左邊），不蓋住卡片，才能同時看這個國家的指數和前十大公司；
    // 左右都放不下才放上面 / 下面。上緣和卡片對齊，再夾在地圖範圍內
    function placeCardTip(d, ev) {
        const bk = d.type === 'map' ? d.bk : d.type === 'sub' && state.bySym[d.of] ? state.bySym[d.of].bk : d.bk;
        const r = bk && bk.getBoundingClientRect();
        if (!r || !r.width) return moveCtip(ev);
        const st = $('#stage').getBoundingClientRect(),
            w = ctipEl.offsetWidth,
            h = ctipEl.offsetHeight,
            gap = 10,
            M = 6;
        const left = r.left - st.left,
            right = r.right - st.left,
            top = r.top - st.top,
            bottom = r.bottom - st.top;
        let x, y;
        if (st.width - right - M >= w + gap) (x = right + gap), (y = top);
        else if (left - M >= w + gap) (x = left - w - gap), (y = top);
        else {
            x = (left + right) / 2 - w / 2;
            y = st.height - bottom - M >= h + gap ? bottom + gap : top - h - gap;
        }
        ctipEl.style.left = Math.max(M, Math.min(x, st.width - w - M)) + 'px';
        ctipEl.style.top = Math.max(M, Math.min(y, st.height - h - M)) + 'px';
    }

    function layoutMarkers() {
        scheduleLive(); // 排版完後重新分配哪些圖保留動畫、點陣圖解析度（有 debounce）
        if (!projection || !state.maps.length || state.flying) return;
        if (window.GeoScenes) GeoScenes.layout();
        const t = state.t,
            k = t.k;
        // 手機版全球檢視：只列十大市值國家（markets.json 的 g10），旗幟排成左右兩欄
        const top10 = !desktopMQ.matches && state.activeRegion === 'all';
        // 商品 / 債券 / 利率 / 匯率 / 地緣 / 全球市場篩選：股票動物與旗幟都收起來，只顯示主題卡片
        const topicMode = !!TOPICS[state.activeRegion];
        // 遊戲模式：只顯示地圖和動畫，隱藏所有卡片（和 topicMode 一起讓旗幟消失，但不顯示主題卡片）
        // 個股圖層的背景和冒險一樣有動物與特效，但不顯示旗幟卡片（卡片會被個股的卡片蓋住）
        const gameMode = state.activeRegion === 'game' || isPicksLayer(state.layer);
        const size = Math.max(19, Math.min(30, 14 + k * 2.8)); // 動物身高（px），放大地圖時略微變大
        const rects = [],
            vis = new Map();
        // pin 的國家優先放動物，這樣不會因為鄰近的動物（例如新加坡和馬來西亞）重疊就被隱藏
        // 遊戲模式：動物正常顯示（和一般動畫一致），只隱藏旗幟卡片（見下方 gameMode 把 o.b 清空）
        const arr = topicMode ? [] : state.maps.slice().sort((a, b) => !!b.pin - !!a.pin || b.w - a.w);

        // 第一輪：放動物，太擠的先隱藏（放大後會出現）
        for (const m of arr) {
            const [x, y] = screenXY(m.lon, m.lat);
            const forced = top10 && m.g10; // 旗幟不跟著動物走，動物在畫面外也要保留
            if (!forced && (x < -20 || x > W + 20 || y < -20 || y > H + 20)) continue;
            // 原點是腳下的地面，身體往上長；佔位框也包含牠走動的範圍
            const a = { x: x - size * 0.75, y: y - size * 1.05, w: size * 1.5, h: size * 1.35, an: true, mk: m.s };
            const area = a.w * a.h;
            // 手機版要排進左右兩欄的國家（pin，或 markets.json 指定了 col）動物不能被擠掉，否則旗幟也跟著不見
            if (!forced && rects.some((r) => inter(a, r) / area > (m.pin || (m.col && !desktopMQ.matches) ? 0.8 : 0.3))) continue;
            rects.push(a);
            vis.set(m.s, { m, x, y, a, size, b: null });
        }
        // 台股前十大的建築：放在動物之後、旗幟之前，旗幟會避開建築（動物照常可以站在建築前面）
        if (window.Corps) {
            const tq = state.quotes['^TWII'];
            rects.push(
                ...Corps.layout({
                    W,
                    H,
                    xy: screenXY,
                    pct: tq ? tq.pct : null,
                    visible: !topicMode,
                    avoid: uiRects(['#chips', '#hud']),
                }).map((r) => ({ ...r, corp: true })), // 標記：小人可以站在公司建築前面（台灣縮小時整座島都是建築）
            );
        }
        // 浮動介面（篩選列、概況卡）蓋住的地方，氣泡不要放進去
        const ui = uiRects(['#chips', '#hud']);
        rects.push(...ui);
        // 小角色的基準大小（小角色比市場動物大一點，世界視角也看得出在做什麼）
        // 視窗等比例縮小係數：桌機（≥900px）維持 1 倍不變；手機 / 窄螢幕按 W/900 比例等比縮小，
        // 這樣同一張裝飾圖在 390px 手機上占的螢幕比例跟桌機上大致一致（原本沒有這個機制，所有裝置都算同一個 24~44px，
        // 導致山岳、建築這類本來就比較大的圖示在手機上看起來特別突兀）；加 0.55 的下限避免窄螢幕上縮到看不清楚
        const cszScale = Math.max(0.55, Math.min(1, W / 900));
        // 原本有一個 Math.min(44, ...) 的上限，k 超過 5.6 就卡死在 44 px 不再變大；但地形 / 國界是掛在 gZoom 底下、
        // 會被 d3-zoom 的 state.t transform 連 scale(k) 一起套上去等比放大，而裝飾圖示（gDecor）掛在 svg 根節點、
        // 不受那個 transform 影響——結果拉近時地形放大、圖示卻停在 44 px，相對變小，跟「地圖拉近看到的東西應該變大」
        // 的直覺相反。拿掉這個上限，讓圖示跟著 k 連續長大，才符合看地圖的邏輯
        const csz = Math.max(24, 16 + k * 5) * cszScale;
        // 原住民小人（一個國家一組）：整組一起找離國家最近、不被動物 / 建築 / 旗幟 / 介面蓋住的空位。
        // 電腦版：在旗幟排版之前先找，找到後把這塊地方登記成「動物」的佔位框，旗幟就會避開（和市場動物一樣）。
        // 手機版：旗幟排成左右兩欄、不會避讓別人，所以要等旗幟排好再找空位，找不到就在畫面上找最近的空地（會畫一條虛線連回國家）
        const folkShift = new Map();
        // 小人的位置只在「換視角 / 縮放或拖曳停下來之後」重找一次（結果存在 folkCache），拖曳 / 縮放途中沿用上一次的結果：
        // 找位置要對整個畫面的格點做 isPointInPath（國家輪廓有幾千個點），十個國家每一幀都找手機會非常卡
        const folkKey = `${W}x${H}|${state.activeRegion}|${desktopMQ.matches ? 'd' : 'm'}`;
        // 世界地標（泰姬瑪哈陵、自由女神…）不會让人，小人要自己避開
        const lmRects = critters
            .filter((o) => o.d.landmark && !o.d.sea)
            .map((o) => {
                const [lx, ly] = screenXY(o.d.lon, o.d.lat),
                    lz = csz * o.d.s;
                return { x: lx - lz * 0.6, y: ly - lz * 1.1, w: lz * 1.2, h: lz * 1.2 };
            });
        const placeFolk = (avoidIn, wide) => {
            const avoid = avoidIn.concat(lmRects);
            for (const c of critters) {
                if (c.d.mode !== 'folk' || folkShift.has(c.d.market)) continue;
                const grp = critters.filter((o) => o.d.mode === 'folk' && o.d.market === c.d.market);
                let pick = null;
                if (k >= (c.d.minK || 0) && !topicMode) {
                    const [bx, by] = screenXY(c.d.lon, c.d.lat);
                    // 這個位置（相對偏移 dx, dy，縮放 sc，靠攏 sp）上三個人各自佔的框
                    const rectsOf = (dx, dy, sc, sp) => {
                        const cz = csz * sc;
                        return grp.map((o) => ({
                            x: bx + ((o.d.ox || 0) * sp + dx) * cz - cz * 0.9,
                            y: by + ((o.d.oy || 0) * sp + dy) * cz - cz * 1.9,
                            w: cz * 1.8,
                            h: cz * 2.1,
                            an: true,
                        }));
                    };
                    const free = (rs) =>
                        rs.every(
                            (r) =>
                                r.x >= 2 &&
                                r.x + r.w <= W - 2 &&
                                r.y >= 2 &&
                                r.y + r.h <= H - 2 &&
                                // 自己國家的動物：台灣縮小時動物和小人都在島上，可以靠近；其他國家要離開一段距離，才看得清楚小人。
                                // 公司建築：小人畫在它上面（見 gFolk），所以可以站在建築前面，不會被蓋住
                                !avoid.some((q) => {
                                    if (q.corp) return inter(r, q) / (r.w * r.h) > 0.9;
                                    if (q.mk !== c.d.market) return inter(r, q) / (r.w * r.h) > 0.12;
                                    if (q.mk === '^TWII') return inter(r, q) / (r.w * r.h) > 0.8;
                                    const g = q.w * 0.6; // 動物四周留的空隙
                                    return inter(r, { x: q.x - g, y: q.y - g, w: q.w + g * 2, h: q.h + g * 2 }) > 0;
                                }),
                        );
                    const hit = folkCache.get(c.d.market);
                    // 拖曳 / 縮放停下來後，上次的位置如果已經是最好的（正常大小、三個人的腳都在陸地上）而且還是有效，就直接沿用，不用重掃
                    const keep = (h) => {
                        if (!h || !h.pick || h.pick[2] !== 1 || h.key !== folkKey) return false;
                        const [dx, dy, , sp] = h.pick;
                        const rs = rectsOf(...h.pick);
                        return (
                            grp.every((o) =>
                                onLand(c.d.market, bx + ((o.d.ox || 0) * sp + dx) * csz, by + ((o.d.oy || 0) * sp + dy) * csz),
                            ) && free(rs)
                        );
                    };
                    if (hit && hit.key === folkKey && hit.gen === folkGen) {
                        pick = hit.pick;
                        if (pick && !wide) rects.push(...rectsOf(...pick));
                    } else if (keep(hit)) {
                        pick = hit.pick;
                        if (!wide) rects.push(...rectsOf(...pick));
                        folkCache.set(c.d.market, { key: folkKey, gen: folkGen, pick });
                    } else {
                        // 比附近的小範圍更廣：整個畫面裡「在這個國家陸地上」的格點（螢幕座標），由近到遠。
                        // 附近的位置都不行才會掃（惰性），多數情況用不到
                        let mask = null;
                        const landAt = (x, y) => (mask || (mask = landMask(c.d.market, W, H)))(x, y);
                        let landPts = null;
                        const getLandPts = () => {
                            if (landPts) return landPts;
                            const step = Math.max(8, csz * 0.4);
                            landPts = [];
                            for (let gx = 0; gx < W; gx += step)
                                for (let gy = 0; gy < H; gy += step) if (landAt(gx, gy)) landPts.push([gx, gy]);
                            landPts.sort((p, q) => (p[0] - bx) ** 2 + (p[1] - by) ** 2 - ((q[0] - bx) ** 2 + (q[1] - by) ** 2));
                            return landPts;
                        };
                        // 分三級找位置，越前面越嚴格：① 三個人的腳都在自己國家的陸地上 ② 至少 2/3 在陸地上 ③ 整組的中心在陸地上。
                        // 每一級先試正常大小的小人，陸地放不下就縮小（最小約 13px）、或把三個人往中間靠攏（像一小群人擠在小島上）；
                        // 三級都找不到才收起來。這樣國家小（例如台灣）時，三個人也會在島上，不會跑到海上或別的國家
                        // 最嘗試的一級是「腳邊留一點陸地」（台灣這種小島不適用），小人才不會緊貼海岸、看起來在海上
                        const tiers =
                            c.d.market === '^TWII'
                                ? [
                                      [1, false],
                                      [2 / 3, false],
                                      [0, false],
                                  ]
                                : [
                                      [1, true],
                                      [1, false],
                                      [2 / 3, false],
                                      [0, false],
                                  ];
                        outer: for (const [need, margin] of tiers) {
                            for (const sc of FOLK_SCALES) {
                                const cz = csz * sc;
                                if (cz < 13 || (margin && sc < 0.5)) break;
                                for (const sp of FOLK_SPREADS) {
                                    const feet = (dx, dy) =>
                                        grp.map((o) => [
                                            bx + ((o.d.ox || 0) * sp + dx) * cz,
                                            by + ((o.d.oy || 0) * sp + dy) * cz,
                                        ]);
                                    const landOk = (dx, dy) => {
                                        const f = feet(dx, dy);
                                        if (need === 0) {
                                            const cx = f.reduce((s, p) => s + p[0], 0) / f.length,
                                                cy = f.reduce((s, p) => s + p[1], 0) / f.length;
                                            return landAt(cx, cy);
                                        }
                                        // 整個身體（左右、腳下、頭頂）都要在自己國家內，才不會站在國界上、頭露到鄰國
                                        const ok = ([x, y]) =>
                                            landAt(x, y) &&
                                            (!margin ||
                                                (landAt(x - cz * 0.9, y) &&
                                                    landAt(x + cz * 0.9, y) &&
                                                    landAt(x, y + cz * 0.4) &&
                                                    landAt(x, y - cz * 1.8) &&
                                                    landAt(x - cz * 0.9, y - cz) &&
                                                    landAt(x + cz * 0.9, y - cz)));
                                        return f.filter(ok).length >= Math.ceil(f.length * need - 1e-9);
                                    };
                                    const tryAt = (dx, dy) => {
                                        if (!landOk(dx, dy)) return false;
                                        const rs = rectsOf(dx, dy, sc, sp);
                                        if (!free(rs)) return false;
                                        pick = [dx, dy, sc, sp];
                                        if (!wide) rects.push(...rs);
                                        return true;
                                    };
                                    for (const [dx, dy] of FOLK_SPOTS) if (tryAt(dx, dy)) break outer;
                                    if (wide)
                                        for (const [gx, gy] of getLandPts())
                                            if (
                                                tryAt(
                                                    (gx - bx) / cz - (c.d.grpOx || 0) * sp,
                                                    (gy - by) / cz - (c.d.grpOy || 0) * sp,
                                                )
                                            )
                                                break outer;
                                }
                            }
                        }
                        folkCache.set(c.d.market, { key: folkKey, gen: folkGen, pick });
                    }
                }
                folkShift.set(c.d.market, pick);
            }
        };
        if (desktopMQ.matches) placeFolk(rects, false);
        // 第二輪：放氣泡，先試完整版，再試迷你版
        const baseRects = rects.slice();
        // 旗幟整體放大倍率：手機螢幕小，指數數字要放大才看得清楚（旗幟內部仍用原本的座標畫，最後再整個 scale）
        let U = desktopMQ.matches ? 1 : BUBBLE_SCALE_MOBILE;
        // 全球檢視用合併後的指數清單（中國 + 香港）
        const grpOf = (m) => (top10 && m.group10) || m.group;
        // 全球檢視：十大市值國家排兩欄（g10 = L/R + 由上而下的序號），兩欄頂端對齊，地圖留在上方。
        // 多指數的國家整張列出；兩欄放不下時退回 full（多指數輪播）
        const layoutTop10 = () => {
            const ps = [...vis.values()].filter((o) => o.m.g10 && state.quotes[o.m.s]);
            if (!ps.length) return null;
            const GAP = 4;
            const colW = Math.floor((W - 8 - GAP) / 2);
            const multiW = Math.min(colW, Math.round(Math.min(166, Math.floor((W - 10) / 2 / U)) * U));
            const top0 = Math.max(2, ...uiRects(['#chips', '#hud']).map((z) => z.y + z.h)) + GAP;
            // 下緣：地圖資料來源那行字、右下角的災難按鈕之上；較高的那欄買齊底線，另一欄跟它頂端對齊
            const lim = Math.min(
                H - 18,
                ...uiRects(['#dzBtn'])
                    .filter((z) => z.y > H / 2)
                    .map((z) => z.y - GAP),
            );
            // 每張旗幟的未放大高度（multi = 所有指數整張列出）
            const h1 = (o, multi) => {
                const n = grpOf(o.m).length;
                return multi && hasRows(o.m, n) ? multiH(o.m, n) : FULL_H;
            };
            const colsOf = (list) => [0, 1].map((col) => list.filter((o) => (o.m.g10[0] === 'L' ? 0 : 1) === col));
            // 最大放大倍率：讓較高的那欄剛好放進「上緣到下緣」之間（不超過手機版的 U）
            const fitU = (multi) =>
                Math.min(
                    U,
                    ...colsOf(ps).map((seq) =>
                        seq.length ? (lim - top0 - GAP * (seq.length - 1)) / seq.reduce((s, o) => s + h1(o, multi), 0) : U,
                    ),
                );
            // u：這一組旗幟共用的放大倍率。畫面放不下整張列出時會縮小（和主題卡片一樣），
            // 所以多指數的國家不用輪播，也能一眼看完所有指數
            const build = (multi, u) => {
                const iw = Math.min(166, Math.floor(colW / u)); // 未放大的寬度
                const items = ps.map((o) => {
                    const n = grpOf(o.m).length,
                        mu = multi && hasRows(o.m, n);
                    return {
                        o,
                        mu,
                        col: o.m.g10[0] === 'L' ? 0 : 1,
                        no: +o.m.g10.slice(1),
                        w: mu
                            ? Math.round(iw * u)
                            : Math.round(Math.max(n > 1 ? 136 : 118, headNeedW(o.m, n > 1 ? n * 6 + 4 : 0)) * u),
                        h: Math.round(h1(o, multi) * u),
                    };
                });
                const w = Math.min(colW, Math.max(...items.map((it) => it.w)));
                const out = new Map();
                const cols = [0, 1].map((col) => items.filter((it) => it.col === col).sort((a, b) => a.no - b.no));
                const hs = cols.map((seq) => seq.reduce((s, it) => s + it.h + GAP, -GAP));
                // 由上往下排（和主題卡片一樣從篩選列下方開始），超出下緣就放棄
                if (top0 + Math.max(...hs) > lim) return null;
                cols.forEach((seq, col) => {
                    let y = top0;
                    for (const it of seq) {
                        out.set(it.o.m.s, {
                            r: { x: col ? W - 4 - w : 4, y, w, h: it.h },
                            mode: it.mu ? 'multi' : 'full',
                            pos: 'col',
                            u,
                        });
                        y += it.h + GAP;
                    }
                });
                return out;
            };
            const u0 = fitU(true),
                uMulti = u0 < U ? u0 * 0.99 : u0; // 取整數像素會多出幾 px，留一點餘裕
            return (uMulti >= 0.6 && build(true, uMulti)) || build(false, Math.max(0.6, fitU(false)));
        };
        // 手機版：pin 的國家（中、港、日、韓、台、星、馬、印尼）改用左右兩欄排版。
        // 每張旗幟盡量放在自己動物的正上方，同一欄依動物由北到南往下疊，擠不下再整欄往上收，
        // 這樣每張都能完整列出，也不會被擠到離自己國家很遠的地方。排不下時回傳 null，改用一般的避讓排法。
        const layoutPinColumns = () => {
            // 只排目前區域的 pin 國家（全球檢視沿用亞太），不同區域的旗幟不會被塞進同一欄
            const pinR = state.activeRegion === 'all' ? 'asia' : state.activeRegion;
            const ps = [...vis.values()].filter((o) => (o.m.pin || o.m.col) && o.m.r === pinR && state.quotes[o.m.s]);
            if (ps.length < 2) return null;
            const GAP = 4;
            const colW = Math.floor((W - 8 - GAP) / 2); // 每一欄的寬度（左右各留 4px 邊）
            const multiW = Math.min(colW, Math.round(Math.min(166, Math.floor((W - 10) / 2 / U)) * U));
            const colR = [
                [4, 4 + colW],
                [W - 4 - colW, W - 4],
            ];
            const ui = baseRects.filter((z) => !z.an);
            // 上緣：概況卡、篩選列的下方
            const top0 = Math.max(2, ...ui.filter((z) => z.y < H / 3).map((z) => z.y + z.h)) + GAP;
            const bot0 = H - 18; // 下緣：留出地圖資料來源那一行字
            // 依倍率 u 算出這張旗幟的寬高（hu 是未放大的高度）
            const fit = (it, u) => {
                it.u = u;
                it.w = it.rows
                    ? u === U
                        ? multiW
                        : Math.min(colW, Math.round(Math.min(166, Math.floor(colW / u)) * u))
                    : Math.min(colW, Math.round(Math.max(118, headNeedW(it.o.m, 0)) * U));
                it.h = Math.round(it.hu * u);
            };
            const items = ps.map((o) => {
                const n = o.m.group.length;
                const rows = hasRows(o.m, n); // 多指數，或放大後有公司列（英、法、德這類單一指數的國家也是）
                const it = { o, n, rows, hu: rows ? multiH(o.m, n) : FULL_H, mode: rows ? 'multi' : 'full' };
                fit(it, U);
                return it;
            });
            const byS = new Map(items.map((it) => [it.o.m.s, it]));
            for (const it of items) it.parent = (it.o.m.under && byS.get(it.o.m.under)) || null;
            // 分欄：markets.json 的 col（L / R）優先；under 的國家跟著依附的國家；其餘看動物在畫面左半或右半
            const colOf = (it) =>
                it.parent ? colOf(it.parent) : it.o.m.col === 'L' ? 0 : it.o.m.col === 'R' ? 1 : it.o.x < W / 2 ? 0 : 1;
            for (const it of items) it.col = colOf(it);
            // 放大後有公司列的旗幟很高：同一欄放不下時，這一欄的高旗幟一起等比例縮小（最多縮到 0.7 倍），放得下就維持原本大小，字才看得清楚
            for (const c of [0, 1]) {
                const [x0, x1] = colR[c];
                const mine = items.filter((it) => it.col === c);
                const talls = mine.filter((it) => it.hu > 24 + it.n * 16 + 5);
                if (!talls.length) continue;
                const lim = Math.min(
                    bot0,
                    ...ui
                        .concat(uiRects(['#dzBtn']))
                        .filter((z) => z.y > H / 2 && z.x < x1 && z.x + z.w > x0)
                        .map((z) => z.y - GAP),
                );
                const fixed = mine.filter((it) => !talls.includes(it)).reduce((s, it) => s + it.h, 0) + GAP * (mine.length - 1);
                const need = talls.reduce((s, it) => s + it.hu, 0);
                const u = Math.max(0.7, Math.min(U, Math.floor(((lim - top0 - fixed - talls.length) / need) * 100) / 100));
                for (const it of talls) fit(it, u);
            }
            const overX = (it, a) => it.x < a.x + a.w && it.x + it.w > a.x;
            // 一整組（自己 + 接在下面的 under 國家）的總高度
            const blockH = (it) => it.h + items.filter((c) => c.parent === it).reduce((s, c) => s + GAP + blockH(c), 0);
            const stack = (col, jump) => {
                // 依動物由北到南排序；under 的國家緊接在依附的國家之後
                const seq = [];
                const add = (it) => {
                    seq.push(it);
                    items
                        .filter((c) => c.parent === it)
                        .sort((a, b) => a.o.y - b.o.y)
                        .forEach(add);
                };
                items
                    .filter((it) => it.col === col && !it.parent)
                    .sort((a, b) => a.o.y - b.o.y)
                    .forEach(add);
                const [x0, x1] = colR[col];
                let y = top0;
                for (const it of seq) {
                    // 水平：對齊自己的動物，但不超出這一欄；under 的國家和依附的國家左緣對齊
                    it.x = Math.max(x0, Math.min(x1 - it.w, it.parent ? it.parent.x : it.o.x - it.w / 2));
                    // 動物正上方；有 under 的國家（上證 + 香港）要整組一起放在動物上方，下面那張才不會蓋住上面國家的動物
                    const bh = blockH(it);
                    it.want = it.o.a.y - bh - 5;
                    it.y = it.parent ? y : Math.max(y, it.want);
                    // 被上一張擠下來而蓋到自己的動物：改放到動物下方，讓動物露出來
                    if (jump && !it.parent && it.y > it.want && it.y < it.o.a.y + it.o.a.h && overX(it, it.o.a))
                        it.y = it.o.a.y + it.o.a.h + 2;
                    it.tail = bh === it.h; // 下面沒有接別張，才畫指向動物的小尾巴
                    y = it.y + it.h + GAP;
                }
                // 超出畫面下緣（或碰到右下角的災難按鈕之類的介面）：由下往上收（under 的國家會連同依附的國家一起往上推，維持緊貼）
                let lim = Math.min(
                    bot0,
                    ...ui
                        .concat(uiRects(['#dzBtn']))
                        .filter((z) => z.y > H / 2 && z.x < x1 && z.x + z.w > x0)
                        .map((z) => z.y - GAP),
                );
                for (let i = seq.length - 1; i >= 0; i--) {
                    if (seq[i].y + seq[i].h > lim) seq[i].y = lim - seq[i].h;
                    lim = seq[i].y - GAP;
                }
                return !seq.length || seq[0].y >= top0;
            };
            for (const col of [0, 1]) if (!stack(col, true) && !stack(col, false)) return null;
            const out = new Map();
            for (const it of items) {
                const r = { x: it.x, y: it.y, w: it.w, h: it.h };
                // 被開著的面板之類的介面蓋到，就放棄兩欄排法
                if (ui.some((z) => inter(r, z) > 0)) return null;
                // 剛好在自己動物正上方才畫指向動物的小尾巴
                const up = it.tail && !it.parent && Math.abs(it.y - it.want) < 1 && Math.abs(it.x + it.w / 2 - it.o.x) < 6;
                out.set(it.o.m.s, { r, mode: it.mode, pos: up ? 'up' : 'col', u: it.u });
            }
            return out;
        };
        const pinCols = desktopMQ.matches ? null : top10 ? layoutTop10() : layoutPinColumns();
        const place = (order0) => {
            // under 的國家要排在它所依附的國家後面，才找得到對方的旗幟位置
            const order = order0.slice();
            for (const m of order0) {
                const un = m.under;
                if (!un) continue;
                const pi = order.findIndex((x) => x.s === un),
                    ci = order.indexOf(m);
                // 一律緊接在依附的國家之後放，避免中間被其他旗幟先佔走正下方的位置
                if (pi < 0) continue;
                order.splice(ci, 1);
                order.splice(order.findIndex((x) => x.s === un) + 1, 0, m);
            }
            const rs = baseRects.slice();
            for (const o of vis.values()) o.b = null;
            // 兩欄排好的 pin 國家先固定下來，其他國家再從剩下的空間找位置
            if (pinCols)
                for (const [s, b] of pinCols) {
                    const r = { ...b.r };
                    vis.get(s).b = { ...b, r };
                    rs.push(r);
                }
            for (const m of order) {
                const o = vis.get(m.s);
                if (!o || !state.quotes[m.s] || (pinCols && pinCols.has(m.s)) || (top10 && !m.g10)) continue;
                // 多指數的國家：空間夠就整張列出（multi），不夠就輪播（full），再不夠只顯示主指數（mini）
                const n = m.group.length;
                // 窄螢幕：整張列出的旗幟最多佔半個畫面寬，這樣左右可以並排兩張
                const hasList = extraList(m).length > 0;
                const multiW = Math.min(hasList ? LIST_W : 166, Math.floor((W - 10) / 2 / U));
                // 電腦版有十大市值清單的旗幟：動物旁邊擠不下時，沿整個畫面找最近的空位（旗幟會畫引線連回國家），
                // 還是放不下才縮小到 0.86 倍（名稱要盡量維持清楚）
                const smaller = hasList && desktopMQ.matches ? [{ grid: true }, { s: 0.86, grid: true }] : [];
                // 電腦版篩選區域裡只有單一指數的國家（例如亞太的泰國、澳洲）：動物旁邊擠不下時同樣沿整個畫面找空位（畫引線），
                // 不要直接縮成迷你版或消失；否則這一兩個小國會讓整區的卡片都放不大
                const farFull = desktopMQ.matches && m.r === state.activeRegion ? [{ grid: true }] : [];
                const modes = (
                    hasRows(m, n)
                        ? [
                              { w: multiW, h: multiH(m, n), mode: 'multi' },
                              ...smaller.map((v) => ({ w: multiW, h: multiH(m, n), mode: 'multi', ...v })),
                              { w: Math.max(n > 1 ? 136 : 118, headNeedW(m, n > 1 ? n * 6 + 4 : 0)), h: FULL_H, mode: 'full' },
                              { w: 80, h: 22, mode: 'mini' },
                          ]
                        : [
                              { w: Math.max(118, headNeedW(m, 0)), h: FULL_H, mode: 'full' },
                              ...farFull.map((v) => ({ w: Math.max(118, headNeedW(m, 0)), h: FULL_H, mode: 'full', ...v })),
                              { w: 80, h: 22, mode: 'mini' },
                          ]
                ).map((md) => ({
                    ...md,
                    w: Math.round(md.w * U * (md.s || 1)),
                    h: Math.round(md.h * U * (md.s || 1)),
                    u: md.s ? U * md.s : undefined,
                }));
                outer: for (const md of modes) {
                    const cands = [
                        { x: o.x - md.w / 2, y: o.a.y - md.h - 5, pos: 'up' },
                        { x: o.x - md.w / 2, y: o.a.y + o.a.h + 2, pos: 'down' },
                        { x: o.a.x + o.a.w + 2, y: o.y - md.h / 2, pos: 'right' },
                        { x: o.a.x - md.w - 2, y: o.y - md.h / 2, pos: 'left' },
                    ];
                    // 四個基本方向被擠掉時，沿著邊緣滑動再試（滑動後的旗幟不畫指向動物的小尾巴）
                    for (const f of [-0.25, 0.25, -0.5, 0.5, -0.75, 0.75, -1, 1]) {
                        cands.push({ x: o.x - md.w / 2 + f * md.w, y: o.a.y - md.h - 5, pos: 'up~' });
                        cands.push({ x: o.x - md.w / 2 + f * md.w, y: o.a.y + o.a.h + 2, pos: 'down~' });
                        cands.push({ x: o.a.x + o.a.w + 2, y: o.y - md.h / 2 + f * md.h * 1.1, pos: 'right~' });
                        cands.push({ x: o.a.x - md.w - 2, y: o.y - md.h / 2 + f * md.h * 1.1, pos: 'left~' });
                    }
                    // pin 的國家（上證、韓國）寧可離動物遠一點也要整張列出：沿著整個畫面用格點再找一輪空位
                    if ((m.pin || md.grid) && md.mode !== 'mini') {
                        const st = m.pin ? 8 : 12;
                        for (let gy = 2; gy + md.h <= H - 2; gy += st)
                            for (let gx = 2; gx + md.w <= W - 2; gx += st) cands.push({ x: gx, y: gy, pos: 'grid' });
                    }
                    // markets.json 的 under：緊接在指定國家的旗幟正下方（例如香港放在上證下面），左緣對齊
                    const po = m.under && vis.get(m.under);
                    if (po && po.b && po.b.mode !== 'mini') cands.push({ x: po.b.r.x, y: po.b.r.y + po.b.r.h + 4, pos: 'under' });
                    // 離動物越近越優先（距離相同時維持 上、下、右、左 的順序）
                    const d2 = (c) => (c.x + md.w / 2 - o.x) ** 2 + (c.y + md.h / 2 - (o.y - o.size / 2)) ** 2;
                    // markets.json 的 deskSide：桌機版優先放在動物的指定方向（up / down / left / right）
                    // desktopMQ.matches 每次讀取都有成本，候選位置有上萬個，所以先讀一次
                    const deskSide = desktopMQ.matches ? m.deskSide : null;
                    cands.forEach(
                        (c, i) => ((c.i = i), (c.d = c.pos === 'under' || (deskSide && c.pos === deskSide) ? -1 : d2(c))),
                    );
                    heapify(cands);
                    while (cands.length) {
                        const c = heapPop(cands);
                        const r = { x: c.x, y: c.y, w: md.w, h: md.h };
                        if (r.x < 2 || r.y < 2 || r.x + r.w > W - 2 || r.y + r.h > H - 2) continue;
                        // under 的旗幟是刻意貼在指定國家下面，就算蓋到別人的動物佔位框也沒關係
                        if (rs.some((z) => !(c.pos === 'under' && z.an) && inter(r, z) > 0)) continue;
                        // markets.json 的 nx：選好位置後，旗幟再往右（正）或往左（負）微調 px；擠不下就少挪一點
                        if (m.nx && c.pos !== 'under') {
                            for (const k of [1, 0.75, 0.5, 0.25]) {
                                const r2 = { ...r, x: r.x + m.nx * k };
                                if (r2.x < 2 || r2.x + r2.w > W - 2) continue;
                                if (inter(r2, o.a) > 0 || rs.some((z) => inter(r2, z) > 0)) continue;
                                r.x = r2.x;
                                break;
                            }
                        }
                        rs.push(r);
                        o.b = { r, mode: md.mode, pos: c.pos, u: md.u };
                        break outer;
                    }
                }
            }
            // markets.json 的 swap：這個國家的旗幟和指定國家的旗幟互換位置（各自保持自己的大小，以對方的中心點為中心）
            // above：同樣是互換，但只在自己的旗幟比指定國家的旗幟低的時候才換（讓自己固定排在上面）
            for (const m of order) {
                const a = vis.get(m.s),
                    b = vis.get(m.swap || m.above);
                if (!a || !b || !a.b || !b.b || (pinCols && (pinCols.has(m.s) || pinCols.has(m.swap || m.above)))) continue;
                if (!m.swap && a.b.r.y + a.b.r.h / 2 <= b.b.r.y + b.b.r.h / 2) continue;
                const ca = { x: a.b.r.x + a.b.r.w / 2, y: a.b.r.y + a.b.r.h / 2 },
                    cb = { x: b.b.r.x + b.b.r.w / 2, y: b.b.r.y + b.b.r.h / 2 };
                const ra = { ...a.b.r, x: cb.x - a.b.r.w / 2, y: cb.y - a.b.r.h / 2 },
                    rb = { ...b.b.r, x: ca.x - b.b.r.w / 2, y: ca.y - b.b.r.h / 2 };
                const others = rs.filter((z) => z !== a.b.r && z !== b.b.r);
                const ok = (r) =>
                    r.x >= 2 && r.y >= 2 && r.x + r.w <= W - 2 && r.y + r.h <= H - 2 && !others.some((z) => inter(r, z) > 0);
                if (!ok(ra) || !ok(rb) || inter(ra, rb) > 0) continue;
                const pa = a.b.pos;
                a.b = { ...a.b, r: ra, pos: b.b.pos };
                b.b = { ...b.b, r: rb, pos: pa };
            }
            // 評分：整張列出的多指數國家越多越好，其次是沒被縮成迷你版
            let sc = 0;
            // markets.json 的 pin：一定要整張列出的國家（例如上證、韓國），分數特別高，其他國家只好讓位
            for (const o of vis.values()) {
                if (!o.b) continue;
                sc += (o.b.mode === 'multi' ? 100 : o.b.mode === 'full' ? 10 : 1) * (hasRows(o.m) ? 3 : 1) * (o.m.pin ? 20 : 1);
                // pin 的旗幟離自己的動物越遠越扣分（扣不到讓它變成非整張列出，只是讓位置盡量靠近）
                if (o.m.pin && o.b.mode !== 'mini' && o.b.pos !== 'under') {
                    const dist = Math.hypot(o.b.r.x + o.b.r.w / 2 - o.x, o.b.r.y + o.b.r.h / 2 - o.y);
                    sc -= o.b.mode === 'multi' ? Math.min(2500, dist * 8) : Math.min(150, dist * 0.8);
                }
                // 有 under 的國家如果真的貼在指定國家下面，加一點分，讓排列整齊
                if (o.b.pos === 'under') sc += 1500;
            }
            return sc;
        };
        // 先依權重由大到小放；如果有多指數的國家沒能整張列出，就讓它優先再排一次（最多重排幾次，取最好的）
        const solve = () => {
            let order = arr.slice().sort((a, b) => !!b.pin - !!a.pin || hasRows(b) - hasRows(a));
            let best = null;
            // pin 的國家誰先放會影響彼此的位置，所以正序、反序各排一輪，取分數最高的
            const pins = order.filter((m) => m.pin);
            const starts = [order];
            if (pins.length > 1) {
                const rest = order.filter((m) => !m.pin);
                starts.push([...pins.slice().reverse(), ...rest]);
                // 由北到南（畫面上方到下方）依序放，旗幟才會一層一層往下排整齊
                starts.push([...pins.slice().sort((a, b) => (vis.get(a.s)?.y ?? 0) - (vis.get(b.s)?.y ?? 0)), ...rest]);
            }
            for (const start of starts) {
                order = start;
                const tried = new Set();
                for (let it = 0; it < 6; it++) {
                    const sc = place(order);
                    if (!best || sc > best.sc) best = { sc, snap: [...vis.values()].map((o) => [o, o.b]) };
                    // 沒能整張列出的多指數國家，或沒能以完整版（非迷你）列出的 pin 國家，下一輪優先排
                    const missing = (m) =>
                        (hasRows(m) || m.pin) &&
                        !(top10 && !m.g10) &&
                        !(pinCols && pinCols.has(m.s)) &&
                        !tried.has(m.s) &&
                        vis.get(m.s) &&
                        state.quotes[m.s] &&
                        !(vis.get(m.s).b && (vis.get(m.s).b.mode === 'multi' || (!hasRows(m) && vis.get(m.s).b.mode === 'full')));
                    const miss = order.find((m) => m.pin && missing(m)) || order.find(missing);
                    if (!miss) break;
                    tried.add(miss.s);
                    order = [miss, ...order.filter((m) => m !== miss)];
                }
            }
            return best;
        };
        let best = null;
        if (!desktopMQ.matches) best = solve();
        else {
            // 電腦版空間夠大：旗幟連同字型整體放大。先用原尺寸排一次當基準，再從最大倍率往下試，
            // 取「沒有任何國家比基準更差（整張列出變輪播、變迷你、消失）」的最大倍率。
            // 結果依「畫面大小 + 篩選 + 縮放等級 + 已有報價的市場數」記起來，拖曳時不重算
            const rank = (b) => (b ? { multi: 3, full: 2, mini: 1 }[b.mode] || 0 : 0);
            const key = `${W}x${H}|${state.activeRegion}|${Math.round(Math.log2(Math.max(k, 0.1)) * 2)}|${state.maps.filter((m) => state.quotes[m.s]).length}`;
            let pick = deskUCache.get(key);
            if (pick == null) {
                U = 1;
                best = solve();
                pick = 1;
                // 全球檢視國家多、很擠：倍率上限較低
                const isAll = state.activeRegion === 'all';
                // 上限跟著畫面大小走；全球檢視常被「高度 / 640」這一項卡住（大多數螢幕高度換算出來比 DESK_SCALE_ALL 更小，
                // 導致調高 DESK_SCALE_ALL 常數也沒有效果），所以全球檢視用比較寬鬆的除數，才會真的變大
                const uMax = Math.max(
                    1,
                    Math.min(isAll ? DESK_SCALE_ALL : DESK_SCALE_MAX, W / (isAll ? 1020 : 1180), H / (isAll ? 540 : 640)),
                );
                if (uMax > 1.03) {
                    const base = new Map(best.snap.map(([o, b]) => [o.m.s, rank(b)]));
                    // 篩選的那一區自己的國家一個都不能退步；全球檢視，或其他區（例如中東非洲畫面裡的印度、中國）的國家，
                    // 最多容許 2 個從完整版退成迷你版（不能消失、整張列出的不能退）
                    const okRank = (t) => {
                        let down = 0,
                            hid = 0;
                        for (const [o, b] of t.snap) {
                            const r0 = base.get(o.m.s),
                                r1 = rank(b);
                            if (r1 >= r0) continue;
                            if ((!isAll && o.m.r === state.activeRegion) || r0 === 3) return false;
                            // 區域外、本來就只剩迷你版的鄰近國家（例如看美洲時，畫面邊緣的荷蘭）：放大後擠不下就讓它隱藏，
                            // 不能因為它一個小角色就害整個區域的卡片都放不大
                            if (r0 === 1 && !isAll) continue;
                            // 全球檢視國家多：容許較多張從完整版退成迷你版，換取其他卡片整體放大
                            if (r1 < 1) {
                                // 全球檢視：本來就只是迷你版的卡片（只有漲跌幅標籤）最多容許 2 張隱藏，放大地圖後會再出現
                                if (!isAll || r0 !== 1 || ++hid > 2) return false;
                                continue;
                            }
                            if (++down > (isAll ? 6 : 2)) return false;
                        }
                        return true;
                    };
                    // 倍率由大到小試：全球檢視步階較細（約 0.08），才不會一格都過不了就整個退回 1 倍。
                    // 各區域原本只試 4 段（1、¾、½、¼）：亞太國家多，大倍率常因一兩個小國（澳洲、泰國）擠不下而失敗，
                    // 步階太粗會一路掉到最小那一格，卡片明顯比美洲小。改成 4 的倍數段（每段不超過 0.07），
                    // 原本那 4 個倍率都還在，其它區域不會因此變小
                    const tryUs = [];
                    if (isAll) for (let u = uMax; u > 1.03; u -= 0.08) tryUs.push(u);
                    else {
                        const n = 4 * Math.ceil((uMax - 1) / 0.28);
                        for (let i = 0; i < n; i++) tryUs.push(uMax - ((uMax - 1) * i) / n);
                    }
                    for (const u of tryUs) {
                        U = u;
                        const t = solve();
                        if (okRank(t)) {
                            best = t;
                            pick = u;
                            break;
                        }
                    }
                }
                if (deskUCache.size > 80) deskUCache.clear();
                deskUCache.set(key, pick);
            } else {
                U = pick;
                best = solve();
            }
            U = pick;
        }
        for (const [o, bb] of best.snap) o.b = bb;
        // 遊戲模式：旗幟幾何算完後直接清空，動物還是正常顯示（渲染迴圈靠 o.b 判斷要不要畫旗幟）
        if (gameMode) for (const o of vis.values()) o.b = null;

        gMk.selectAll('g.mk').each(function (m) {
            const s = d3.select(this),
                bh = d3.select(m.bk),
                o = vis.get(m.s),
                wk = walkers.get(m.s);
            if (!o) {
                s.styleQ('display', 'none');
                bh.styleQ('display', 'none');
                if (wk) wk.vis = false;
                return;
            }
            s.styleQ('display', null).attrQ('transform', `translate(${o.x},${o.y})`);
            bh.styleQ('display', null).attrQ('transform', `translate(${o.x},${o.y})`);
            const st = marketStatus(m),
                q = state.quotes[m.s];
            const pct = q ? q.pct : 0;
            if (wk) {
                wk.vis = true;
                wk.st = st;
                wk.size = o.size;
            }
            const an = s.select('.an').attrQ('class', 'an ' + st);
            const z = o.size * (m.aScale || 1);
            sizeFigure(an, an.select('.beast'), z);
            an.select('.emoji')
                .attrQ('y', -z * 0.45)
                .attrQ('font-size', z * 0.9);
            an.select('.mood')
                .attrQ('x', z * 0.42)
                .attrQ('y', -z * 0.95)
                .attrQ('font-size', Math.max(10, z * 0.42))
                .textQ(st === 'closed' ? '💤' : '');

            const b = bh.select('.bubble');
            if (!o.b || !q) {
                b.styleQ('display', 'none');
                return;
            }
            // 旗幟內部用「未放大」的座標畫，所以寬高要除回倍率，最後在 transform 再 scale(U)
            const Uc = o.b.u || U; // 全球檢視縮小排版時，每張旗幟自己的倍率
            const w = o.b.r.w / Uc,
                h = o.b.r.h / Uc,
                mode = o.b.mode,
                mini = mode === 'mini',
                multi = mode === 'multi';
            const n = grpOf(m).length;
            // 輪播：多指數國家在 full 模式下，每隔幾秒換下一個指數
            const cur = mode === 'full' && n > 1 ? grpOf(m)[state.rot % n] : m;
            const cq = state.quotes[cur.s],
                cp = cq ? cq.pct : 0;
            const col = pctColor(pct);
            // 對齊整數像素，細線才會銳利
            const bx = Math.round(o.b.r.x),
                by = Math.round(o.b.r.y);
            b.styleQ('display', null).attrQ('transform', `translate(${bx - o.x},${by - o.y}) scale(${Uc})`);
            // 夜間：旗幟加藍冷色調 + 微微壓暗，但 brightness 最低 0.78 保持文字可讀；hover 時再提亮（見 bubbleFilter）
            b.styleQ('filter', bubbleFilter(m));
            // 旗幟上半部的名稱色帶（漲跌色；休市時變灰），迷你版不畫色帶
            drawBanner(b, w, h, {
                bg: st === 'closed' ? 'url(#bannerOff)' : 'url(#bannerBg)',
                band: mini ? null : st === 'closed' ? closedBandColor(pct) : bandColor(pct),
                tail: o.b.pos === 'up',
            });
            // 引線：旗幟邊緣離動物頭上超過 18px 才畫（座標是旗幟內部座標，不含倍率）
            {
                const ax = (o.x - bx) / Uc,
                    ay = (o.y - o.size * 0.55 - by) / Uc,
                    nx = Math.max(0, Math.min(w, ax)),
                    ny = Math.max(0, Math.min(h, ay));
                const far = desktopMQ.matches && !mini && Math.hypot(ax - nx, ay - ny) * Uc > 18;
                const ml = b.select('.mlead').styleQ('display', far ? null : 'none');
                if (far) {
                    ml.select('line').attrQ('x1', nx).attrQ('y1', ny).attrQ('x2', ax).attrQ('y2', ay);
                    ml.select('circle').attrQ('cx', ax).attrQ('cy', ay);
                }
            }
            // 國旗：完整版放在名稱色帶左側，迷你版放在漲跌幅左邊
            const hasFlag = !b.select('.flag').empty();
            const fw = mini ? 18 : 24,
                fh = mini ? 12 : 16,
                fx = mini ? 5 : 6,
                fy = mini ? 5 : 4;
            b.select('.flag')
                .attrQ('x', fx)
                .attrQ('y', fy)
                .attrQ('width', fw)
                .attrQ('height', fh)
                .styleQ('opacity', st === 'closed' ? 0.75 : 1);
            b.select('.flag-b')
                .attrQ('x', fx - 0.5)
                .attrQ('y', fy - 0.5)
                .attrQ('width', fw + 1)
                .attrQ('height', fh + 1);
            // 輪播頁碼小圓點（色帶右側）
            const dotW = mode === 'full' && n > 1 ? n * 6 + 4 : 0;
            b.select('.dots')
                .styleQ('display', dotW ? null : 'none')
                .selectAll('circle')
                .styleQ('display', (_, i) => (i < n ? null : 'none'))
                .attrQ('cx', (_, i) => w - 9 - (n - 1 - i) * 6)
                .attrQ('cy', 12)
                .attrQ('class', (_, i) => (i === state.rot % n ? 'on' : null));
            const tx0 = hasFlag ? fx + fw + 2 : 0;
            // 報價時間：靠右（在輪播圓點左邊）；名稱放不下時就不顯示時間
            const ts = mini ? '' : quoteStamp(m),
                tsW = ts ? textWidthOf(ts, 'ts') : 0;
            const pr = w - 5 - dotW,
                pillW = tsW + 8; // 時間膠囊的右緣與寬度
            const showTs = !!ts && textWidthOf(m.short) + pillW + 8 <= pr - tx0;
            b.select('.tsb')
                .styleQ('display', showTs ? null : 'none')
                .attrQ('x', pr - pillW)
                .attrQ('y', 5.5)
                .attrQ('width', pillW)
                .attrQ('height', 14);
            b.select('.ts')
                .styleQ('display', showTs ? null : 'none')
                .attrQ('x', pr - 4)
                .attrQ('y', 15.7)
                .textQ(showTs ? ts : '');
            const tx1 = showTs ? pr - pillW : w - dotW; // 文字置中在國旗和時間膠囊（圓點）之間
            const t1 = b
                .select('.t1')
                .attrQ('x', (tx0 + tx1) / 2)
                .attrQ('y', mini ? h / 2 + 4.5 : 17.2)
                .styleQ('font-size', mini ? '12px' : null);
            const t2 = b
                .select('.t2')
                .attrQ('x', w / 2)
                .attrQ('y', FULL_BASE)
                .styleQ('display', mode === 'full' ? null : 'none');
            b.select('.rows').styleQ('display', multi ? null : 'none');
            if (!mini) {
                t1.select('.a').textQ(hasFlag ? m.short : `${m.flag} ${m.short}`);
                t1.select('.m').textQ('');
            }
            // 報價剛更新：外框發光（群組裡任何一個指數有更新就閃）、數字區塊閃一下
            setFlash(
                b,
                grpOf(m)
                    .map((x) => flashOf(x.s))
                    .find(Boolean) || null,
            );
            const fl = b.select('.fl');
            setFlash(fl, multi ? null : flashOf(mode === 'full' ? cur.s : m.s));
            if (mini)
                fl.attrQ('x', 3)
                    .attrQ('y', 3)
                    .attrQ('width', w - 6)
                    .attrQ('height', h - 6);
            else
                fl.attrQ('x', 4)
                    .attrQ('y', 23)
                    .attrQ('width', w - 8)
                    .attrQ('height', Math.max(0, h - 26));
            // 漲跌幅超過 BIG_MOVE 的數字：實心底色 + 白字（單一指數 / 輪播 / 迷你版共用這顆矩形）
            const hl = b.select('.hl');
            let hlBox = null,
                hlPct = 0;
            if (mode === 'full') {
                const lb = n > 1 ? (cur.abbr || cur.zh) + ' ' : '',
                    vs = cq ? fmtN(cq.p, 'short') : '--',
                    ps = cq ? fmtChgPct(cp) : '';
                t2.select('.lb').textQ(lb);
                t2.select('.va').numQ(vs);
                const big = !!cq && Math.abs(cp) >= BIG_MOVE;
                t2.select('.pc')
                    .attrQ('fill', big ? '#fff' : pctColor(cp))
                    .styleQ('stroke', big ? 'rgba(0,0,0,.45)' : null)
                    .numQ(ps, true);
                if (big) {
                    // t2 整行置中：算出漲跌幅這一段的位置（lb + va + 5px 間距 + pc）
                    const lw = lb ? tspanWidthOf(lb, 't2', 'lb') : 0,
                        vw = numW(vs),
                        pw = numW(ps, 'rp', true); // .pc 與 .rp 同為 13.5px
                    hlBox = { x: w / 2 - (lw + vw + 5 + pw) / 2 + lw + vw + 5 - 3, y: FULL_BASE - 12.5, w: pw + 6, h: 16 };
                    hlPct = cp;
                }
            } else if (multi) {
                const list = grpOf(m),
                    ex = extraList(m),
                    base = 24 + list.length * 16; // 額外的公司列從這裡開始
                b.selectAll('.row').each(function (_, i) {
                    // 注意：d3 append 的子元素會繼承父層資料，所以要用序號去 group 裡拿對應的指數
                    // 列的種類：idx = 指數；sec = 分隔標題（台股市值前十大）；corp = 公司
                    const r = d3.select(this);
                    const k2 =
                        i < list.length
                            ? 'idx'
                            : ex.length && i === list.length
                              ? 'sec'
                              : ex.length && i <= list.length + ex.length
                                ? 'corp'
                                : null;
                    r.styleQ('display', k2 ? null : 'none');
                    if (!k2) return;
                    const ci = i - list.length - 1; // 公司的序號
                    const x = k2 === 'idx' ? list[i] : k2 === 'corp' ? ex[ci] : null;
                    const y = k2 === 'idx' ? 24 + i * 16 : k2 === 'sec' ? base : base + SEC_H + ci * 16;
                    r.select('.rbg')
                        .attrQ('x', 4)
                        .attrQ('y', y)
                        .attrQ('width', w - 8)
                        .attrQ('height', k2 === 'sec' ? SEC_H : 16)
                        .classed('odd', (k2 === 'idx' ? i : ci) % 2 === 1 && k2 !== 'sec')
                        .classed('sec', k2 === 'sec');
                    r.select('.rn').classed('sec', k2 === 'sec');
                    if (k2 === 'sec') {
                        // 分隔線：和經濟數據卡片的分隔標題同一個樣式
                        setFlash(r, null);
                        r.select('.rn')
                            .attrQ('x', 9)
                            .attrQ('y', y + 9.2)
                            .styleQ('font-size', null)
                            .textQ(extraTitle(m));
                        r.select('.rk').textQ('');
                        r.select('.rv').textQ('');
                        r.select('.rp').textQ('');
                        r.select('.rhl').styleQ('display', 'none');
                        return;
                    }
                    // 指數用即時報價；公司用 tw-top.json 的收盤價與漲跌幅
                    const rq = k2 === 'idx' ? state.quotes[x.s] : x.pct == null ? null : { p: x.price, pct: x.pct };
                    setFlash(r, k2 === 'idx' ? flashOf(x.s) : null);
                    // 數字用 .rv/.rp（<text>）：CSS 的 fill 會蓋過屬性，漲跌色要用行內樣式；兩欄靠右對齊，依漲跌幅實際寬度排
                    // 公司股價超過 10 萬（韓股常見，例如 1,318,000）改用「萬」，不然數字太寬會擠到名稱
                    const vs = rq && rq.p != null ? (k2 === 'corp' && rq.p >= 1e5 ? fmtWan(rq.p) : fmtN(rq.p, 'short')) : '--',
                        ps = rq ? fmtChgPct(rq.pct) : '';
                    // 公司列：名稱放大、數字略縮（CORP_FS）；指數列維持原本字級。寬度要乘上字級比例
                    const isCorp = k2 === 'corp',
                        fs = isCorp ? CORP_FS : null,
                        sv = fs ? fs.rv / 15 : 1,
                        sp = fs ? fs.rp / 13.5 : 1,
                        sn = fs ? fs.rn / 11 : 1;
                    const pw = ps ? numW(ps, 'rp', true) * sp : 0;
                    const rvx = w - 8 - pw - 5;
                    // 名稱放不下時才縮小名稱
                    // 公司列：名次（.rk，靠右對齊在固定欄寬內，個位數和十位數的名稱才會對齊）和名稱（.rn）分開畫，
                    // 名次用淺藍色，和金色的名稱分得出來
                    const nx = isCorp ? 22 : 9,
                        lbl = isCorp ? $t(x.name) : x.abbr || x.zh,
                        lw = textWidthOf(lbl, 'rn') * sn,
                        room = rvx - numW(vs) * sv - nx - 4,
                        baseFs = fs ? fs.rn : 11;
                    r.select('.rk')
                        .attrQ('x', 19.5)
                        .attrQ('y', y + 12.3)
                        .textQ(isCorp ? x.rk : '');
                    r.select('.rn')
                        .attrQ('x', nx)
                        .attrQ('y', y + 12.5)
                        .styleQ(
                            'font-size',
                            lw > room ? `${Math.max(9, (baseFs * room) / lw).toFixed(1)}px` : fs ? `${fs.rn}px` : null,
                        )
                        .textQ(lbl);
                    r.select('.rv')
                        .attrQ('x', rvx)
                        .attrQ('y', y + 13.5)
                        .styleQ('font-size', fs ? `${fs.rv}px` : null)
                        .numQ(vs);
                    const big = !!rq && Math.abs(rq.pct) >= BIG_MOVE;
                    r.select('.rhl')
                        .styleQ('display', big ? null : 'none')
                        .attrQ('x', w - 8 - (big ? pw : 0) - 3)
                        .attrQ('y', y + 1.5)
                        .attrQ('width', big ? pw + 6 : 0)
                        .attrQ('height', 14)
                        .styleQ('fill', big ? hlColor(rq.pct) : null);
                    r.select('.rp')
                        .attrQ('x', w - 8)
                        .attrQ('y', y + 13.5)
                        .styleQ('font-size', fs ? `${fs.rp}px` : null)
                        .styleQ('fill', big ? '#fff' : rq ? pctColor(rq.pct) : null)
                        .styleQ('stroke', big ? 'rgba(0,0,0,.45)' : null)
                        .numQ(ps, true);
                });
            } else {
                const ms = fmtPct(pct, 1),
                    big = Math.abs(pct) >= BIG_MOVE;
                const adx = hasFlag ? 0 : 3;
                t1.select('.a').textQ(hasFlag ? '' : m.flag);
                t1.select('.m')
                    .attrQ('fill', big ? '#fff' : col)
                    .styleQ('stroke', big ? 'rgba(0,0,0,.45)' : null)
                    .attrQ('dx', adx)
                    .textQ(ms);
                if (big) {
                    // 迷你版 t1 以 (tx0+tx1)/2 置中：國旗 emoji（沒有國旗圖時）+ 間距 + 漲跌幅
                    const aw = hasFlag ? 0 : tspanWidthOf(m.flag, 't1', 'a', '12px'),
                        mw = tspanWidthOf(ms, 't1', 'm', '12px');
                    hlBox = { x: (tx0 + tx1) / 2 - (aw + adx + mw) / 2 + aw + adx - 3, y: h / 2 - 7, w: mw + 6, h: 14 };
                    hlPct = pct;
                }
            }
            hl.styleQ('display', hlBox ? null : 'none');
            if (hlBox)
                hl.attrQ('x', hlBox.x)
                    .attrQ('y', hlBox.y)
                    .attrQ('width', hlBox.w)
                    .attrQ('height', hlBox.h)
                    .styleQ('fill', hlColor(hlPct));
        });
        // 地標（央行、白宮、地緣動畫）和主題卡片：卡片要避開地標
        layoutLandmarks(rects, ui);
        layoutTopics(rects);
        // 冒險的風景明信片卡片：卡片與圖釘佔的位置加進 rects，後面的小人、裝飾圖示會避開
        if (window.Adventure)
            rects.push(
                ...Adventure.layout({
                    W,
                    H,
                    xy: screenXY,
                    avoid: uiRects(['#hud', '#diceBtn', '#goBtn', '#advBtns']),
                    visible: state.layer === 'adventure',
                    k,
                    mobile: !desktopMQ.matches,
                }),
            );

        // 小角色：活動範圍不壓住市場標記才顯示；放大到街道等級就收起來
        // 小角色比市場動物大一點，世界視角也看得出在做什麼
        if (!desktopMQ.matches) placeFolk(rects.concat([...vis.values()].filter((o) => o.b).map((o) => o.b.r)), true);
        const lmPlaced = []; // 已顯示的地標框：擠在一起時前面的優先，後面的等放大再出現，避免互相蓋住
        // 全域裝飾物總量上限：地標、動物、人物、船艦全部放在一起評比，縮到接近全球視角時最多同時顯示
        // LOD_MIN 個（使用者自訂的「不會lag」基準值，可調），放大到 LOD_FULL_K 倍以上就不再限制數量
        // （畫面本來就塞不下那麼多，其它規則會自然篩掉）。只有一般裝飾物件會被這層限制，原住民小人
        // （folk）是另一套避讓邏輯，不受影響。
        const LOD_MIN = 80;
        const LOD_MAX = 150; // 放大再多也設一個上限：像這次東亞一帶塞了很多裝飾物，區域視角密度太高一樣會lag，
        // 不應該讓它完全不設限（之前是放大到 LOD_FULL_K 倍以上就直接 Infinity，密集地區反而完全不受控）
        const LOD_FULL_K = 6;
        const lodBudget = k >= LOD_FULL_K ? LOD_MAX : Math.round(LOD_MIN + (k - 1) * ((LOD_MAX - LOD_MIN) / (LOD_FULL_K - 1)));
        // 優先層級：全球公認最知名的那一批（鐵達尼號、艾菲爾鐵塔…）> 其它世界地標 > 有名有姓的
        // 人物／船艦／科技里程碑 > 一般代表性動物。同一層內才用固定雜湊決定順序，不會讓「鐵達尼號」
        // 這種超知名但只是普通 deco（不是 landmark）的項目，跟隨便一個地區級船艦拿去拚運氣雜湊
        const LOD_MEGA = new Set([
            'critters/eiffel-tower.svg',
            'critters/statue-liberty.svg',
            'critters/great-wall.svg',
            'critters/taj-mahal.svg',
            'critters/pyramid.svg',
            'critters/colosseum.svg',
            'critters/big-ben.svg',
            'critters/opera-house.svg',
            'critters/fuji.svg',
            'critters/christ-redeemer.svg',
            'critters/machu-picchu.svg',
            'critters/stonehenge.svg',
            'critters/leaning-tower.svg',
            'critters/golden-gate.svg',
            'critters/forbidden-city.svg',
            'critters/tokyo-tower.svg',
            'critters/grand-canyon.svg',
            'critters/chichen-itza.svg',
            'critters/angkor-wat.svg',
            'critters/titanic.svg',
            'critters/rushmore.svg',
        ]);
        // 使用者指定「全球縮小視角一定要出現」的清單：優先度比 LOD_MEGA 還高，用來把原本被動物
        // 隨機雜湊搶走的名額，換成這些世界知名地標 / 文化符號。跟 LOD_MEGA 共用同一批固定名額的邏輯，
        // 差別只是這層的名額 = 清單全部數量（不受雜湊篩選），保證全部出現
        const LOD_FORCE = new Set([
            'critters/potala-palace.svg',
            'critters/messi-football.svg',
            'critters/neuschwanstein.svg',
            'critters/fleet-columbus.svg',
            'critters/napoleon-bonaparte.svg',
            'critters/camel-caravan.svg',
            'critters/kremlin-moscow.svg',
            'critters/shanghai.svg',
            'critters/santa-sleigh.svg',
            'people/viking.svg',
            'critters/burj-khalifa.svg',
            'critters/burj-al-arab.svg',
            'critters/hongkong-skyline.svg',
            'critters/banff.svg',
            'critters/ring-tailed-lemur.svg',
            'critters/gyeongbokgung.svg',
            'critters/treasure-ship.svg',
            // 第二批補充（前 50 → 前 70，多出來的名額換成這些）：紫禁城、帆船飯店已經在上面，不重複列
            'critters/petronas-towers.svg',
            'critters/panama-canal.svg',
            'critters/caravel-dias.svg',
            'critters/amazon-boat.svg',
            'critters/yellowstone.svg',
            'critters/sagrada-familia.svg',
            'critters/louvre.svg',
            'critters/berlin-wall.svg',
            'critters/bagan.svg',
            'critters/great-barrier-reef.svg',
            'critters/black-ship.svg',
            'critters/tatara-yami.svg',
            'critters/siberian-train.svg',
            'critters/nikola-tesla.svg',
            'critters/taipei101.svg',
            'critters/boracay.svg',
            // 第三批補充（前 70 → 前 80）：尼加拉瀑布本來就在 LOD_MEGA 保證顯示，不重複列
            'critters/cactus-mexico.svg',
            'critters/uluru.svg',
            // 聖母峰：原本只是一般世界地標（第 3 層），全球縮小視角常被雜湊名額擠掉，使用者反饋一般情況看不到，改成強制顯示
            'critters/everest.svg',
            // 冰島小火山：同樣原本只是一般世界地標，使用者反饋一般情況看不到，改成強制顯示
            'critters/iceland-volcano.svg',
            // 阿空加瓜山、德納利山：同樣原本只是一般世界地標，使用者反饋一般解析度（縮小視角）看不到，改成強制顯示
            // 馬特洪峰、白朗峰：使用者希望兩座山在一般情況能同時看到，原本都是第 3 層一般地標，可能其中一個被名額擠掉，改成強制顯示
            // 12-06 使用者指定：全球縮小視角也要看到
            'critters/hot-balloon.svg',
            'critters/ganges-diyas.svg',
            'critters/forbidden-city.svg',
            'critters/colosseum.svg',
            // 吉力馬札羅山：使用者反饋預設（一般縮小視角）也要看到，改成強制顯示
            'critters/kilimanjaro.svg',
            'critters/greek-house.svg',
            'critters/hanging-gardens.svg',
            // 12-06 使用者指定：桌山全球縮小視角也要看到
            'critters/table-mountain.svg',
            // 12-06 使用者指定：紐西蘭峽灣國家公園最遠視角也要看到
            'critters/fiordland.svg',
            // 12-06 使用者指定：最遠視角多看到這三個
            'critters/overwater-bungalow.svg',
            'critters/elephant-rock.svg',
            // 12-07 使用者指定：最遠視角也要看到夏威夷火山、摩艾石像
            'critters/hawaii-volcano.svg',
            'critters/moai.svg',
            'critters/huangshan-pine.svg',
            'critters/galapagos.svg',
            'critters/socotra.svg',
            // 12-07 使用者指定：獅子岩最遠視角也要看到
            'critters/sigiriya.svg',
            // 12-07 使用者指定：亞特蘭提斯最遠視角也要看到
            'critters/atlantis.svg',
            // 12-08 使用者指定：峇里島海神廟最遠視角也要看到
            'critters/tanah-lot.svg',
            // 12-08 使用者指定：大皇宮與玉佛寺最遠視角也要看到（原本在 LOD_DEMOTE，已移出）
            'critters/grand-palace.svg',
            // 12-08 使用者指定：濱海灣金沙最遠視角又要看到（改回 LOD_FORCE，跟雙峰塔疊在一起也都顯示）
            'critters/marina-bay-sands.svg',
            // 12-07 使用者指定：首里城最遠視角也要看到
            'critters/shuri-castle.svg',
            'critters/bora-bora.svg',
        ]);
        // 使用者指定「全球縮小視角不要出現」的清單：優先度最低，全球視角的名額幾乎都被上面幾層吃光，
        // 這層通常拿不到名額而被收起來；放大地圖到名額不再受限時（budgetPool 沒超過 lodBudget）一樣會正常顯示
        const LOD_DEMOTE = new Set([
            // 12-06 使用者指定：全球縮小視角不要出現（放大後照常顯示）
            'critters/red-fort.svg',
            'critters/emei-mountain.svg',
            'critters/edge-of-the-world.svg',
            'critters/masjid-al-haram.svg',
            'critters/hegra.svg',
            'critters/isfahan-shah-mosque.svg',
            'critters/persepolis.svg',
            'critters/pamukkale.svg',
            'critters/matterhorn.svg',
            'critters/hokkaido-king-crab.svg',
            'critters/n-seoul-tower.svg',
            'critters/harbin-ice-world.svg',
            'critters/pompeii.svg',
            'critters/beaver.svg',
            'critters/red-crowned-crane.svg',
            'critters/penguin.svg',
            'critters/rms-olympic.svg',
            'critters/dhow.svg',
            // 12-06 使用者指定：全球縮小視角不要出現（放大後照常顯示）；球王比利原本在 LOD_FORCE，已移出
            'critters/birds-nest.svg',
            'critters/jiuzhaigou.svg',
            'critters/summer-palace.svg',
            'critters/dead-sea.svg',
            'critters/budapest-parliament.svg',
            'critters/dubrovnik.svg',
            'critters/guggenheim-bilbao.svg',
            'critters/barcelos-rooster.svg',
            'critters/footballer-brazil.svg',
            // 12-06 使用者指定：下龍灣原本在 LOD_FORCE，已移出；妙香山也不要出現
            'critters/halong-bay.svg',
            'critters/myohyangsan.svg',
            'critters/havana-cars.svg',
            'critters/chocolate-hills.svg',
            'critters/aso-volcano.svg',
            // 12-07 使用者指定：最遠視角去掉（原本在 LOD_FORCE，已移出）
            'critters/mont-blanc.svg',
            'critters/temple-of-heaven.svg',
            'critters/changbai-mountain.svg',
            'critters/koala.svg',
            'critters/samarkand.svg',
            'critters/empire-state.svg',
            'critters/noah-ark.svg',
            'critters/kraken.svg',
            'critters/niagara-falls.svg',
            // 12-08 使用者指定：德納利山最遠視角去掉（原本在 LOD_FORCE，已移出）
            'critters/denali.svg',
            // 12-08 使用者指定：阿空加瓜山最遠視角去掉（原本在 LOD_FORCE，已移出）
            'critters/aconcagua.svg',
            // 原本掛在旗幟卡片上的國家代表動物，現在獨立成裝飾項目，一樣排在最低優先度
            'critters/deer.svg',
            'animals/dog.png',
            'critters/shiba-inu.svg',
            'animals/dragon.png',
            'critters/chinese-dragon.svg',
            'critters/merino-sheep.svg',
            'critters/hedgehog.svg',
            'critters/badger.svg',
            'critters/rooster.svg',
            'critters/goat.svg',
            'critters/cow.svg',
            'critters/rabbit.svg',
            'critters/turkey.svg',
            'critters/eagle.svg',
            'animals/toucan.svg',
            'animals/axolotl.svg',
            'animals/alpaca.svg',
            'animals/horse.png',
            'animals/monkey.png',
            'critters/racehorse.svg',
            'critters/long-tailed-macaque.svg',
        ]);
        const LOD_TIER2_CATS = new Set([
            '人物文化',
            '歷史',
            '歷史人物',
            '歷史人物／科學家',
            '體育／籃球',
            '體育／棒球',
            '體育／拳擊',
            '體育／賽車',
            '船艦',
            '科技',
            '神話傳說',
            '傳說生物',
        ]);
        const lodTips = window.CRITTER_TIPS || {};
        const critterPri = (c) => {
            if (LOD_DEMOTE.has(c.d.src)) return 0;
            if (LOD_FORCE.has(c.d.src)) return 5;
            if (LOD_MEGA.has(c.d.src)) return 4;
            if (c.d.landmark) return 3;
            const cat = lodTips[c.d.src] && lodTips[c.d.src][2];
            return cat && LOD_TIER2_CATS.has(cat) ? 2 : 1;
        };
        const recs = [];
        for (const c of critters) {
            const folk = c.d.mode === 'folk';
            const fs = folk ? folkShift.get(c.d.market) : null;
            // 小人如果陸地放不下，會縮小（fs[2]）並把三個人往中間靠攏（fs[3]）到放得下
            const size = folk && fs ? csz * fs[2] : csz,
                sp = folk && fs ? fs[3] : 1,
                z = size * c.d.s;
            const [x0, y0] = screenXY(c.d.lon, c.d.lat);
            // 原住民小人以位置點為中心，各自往旁邊挪開一點，三個人才不會疊在一起
            const x = x0 + (folk && fs ? ((c.d.ox || 0) * sp + fs[0]) * size : 0),
                y = y0 + (folk && fs ? ((c.d.oy || 0) * sp + fs[1]) * size : 0);
            const reach = { chase: 2.4, dolphin: 2.4, fin: 2.4, flyfish: 1.6, surf: 2, ski: 1.6 }[c.d.mode] || 1.1;
            const r = { x: x - size * reach, y: y - size * 1.1, w: size * reach * 2, h: size * 1.4 };
            const lr = { x: x - z * 0.5, y: y - z, w: z, h: z };
            const hide =
                (folk && !fs) || // 找不到空位（或國家縮得只剩一個點）就先收起來
                x < -size * 3 ||
                x > W + size * 3 ||
                y < -size * 2 ||
                y > H + size * 2 ||
                // deco：各地代表動物，可以和市場動物重疊（只有旗幟、卡片、介面擋到才收起來）
                // landmark：世界地標，完全免疫旗幟/卡片遮擋；地標彼此重疊的判定移到下面，依 LOD 優先層級處理
                (!folk && !c.d.landmark && rects.some((q) => !(c.d.deco && q.an) && inter(r, q) / (r.w * r.h) > 0.15));
            recs.push({ c, folk, fs, size, sp, z, x0, y0, x, y, hide, lr });
        }
        // 地標互相重疊：重疊超過 55% 時只留一個。以前是「陣列裡排前面的優先」，結果被使用者設為不要出現
        // （LOD_DEMOTE，例如馬特洪峰、北京國家體育場）的地標，會先佔位把後面的強制顯示地標（白朗峰、故宮…）擠掉。
        // 改成依 LOD 優先層級（5 強制 > 4 超知名 > 3 一般地標…）由高到低處理，同層級維持陣列順序（第 5 層不受重疊影響，所以不需要再依大小排序）
        // 重疊判定用的優先度：被設為「最遠視角不顯示」（第 0 層）的只是名額排最後，放大後它跟一般地標一樣平等，
        // 不該因為這樣就輸給旁邊的一般地標（例如濱海灣金沙被魚尾獅擠掉），所以第 0 層在這裡當第 3 層；同層級維持陣列順序
        const ovPri = (c) => (critterPri(c) === 0 ? 3 : critterPri(c));
        recs.map((rec, i) => [rec, i])
            .filter(([rec]) => rec.c.d.landmark && !rec.hide)
            .sort((a, b) => ovPri(b[0].c) - ovPri(a[0].c) || a[1] - b[1])
            .forEach(([rec]) => {
                // 第 5 層（使用者指定一定要出現）不受重疊判定影響：即使和別的強制地標疊在一起（例如雙峰塔與濱海灣金沙）也都顯示
                if (critterPri(rec.c) < 5 && lmPlaced.some((q) => inter(rec.lr, q) / (rec.lr.w * rec.lr.h) > 0.55)) rec.hide = true;
                else lmPlaced.push(rec.lr);
            });
        // 套用全域總量上限：不是「地標先搶完名額，動物/人物完全沒機會」的硬排序——世界地標有 155 個，
        // 單獨就會超過預設的 50 個上限，所以改用「每個層級保留一定配額」：最知名的那批（鐵達尼號、
        // 艾菲爾鐵塔…）優先拿到快一半名額，確保一定會出現；其它地標、人物/船艦、一般動物依序拿剩下的；
        // 某層候選不夠就把名額讓給下一層，名額不會浪費。配額內用固定雜湊挑選，避免永遠都是陣列裡
        // 最早加入的那幾個佔滿名額，結果穩定、不會每幀閃爍
        const budgetPool = recs.filter((rec) => !rec.folk && !rec.hide);
        if (budgetPool.length > lodBudget) {
            const byTier = { 5: [], 4: [], 3: [], 2: [], 1: [], 0: [] };
            for (const rec of budgetPool) byTier[critterPri(rec.c)].push(rec);
            for (const tier of [5, 4, 3, 2, 1, 0]) byTier[tier].sort((a, b) => hash(a.c.d.src) - hash(b.c.d.src));
            // 第 5 層（使用者指定一定要出現的清單）名額 = 清單全部數量，不受雜湊篩選，一定全部顯示
            const SHARE = { 5: 1, 4: 0.48, 3: 0.3, 2: 0.14, 1: 0.08, 0: 0 };
            let remaining = lodBudget,
                carry = 0;
            for (const tier of [5, 4, 3, 2, 1, 0]) {
                const quota = tier === 5 ? byTier[5].length : Math.round(lodBudget * SHARE[tier]) + carry;
                const take = Math.min(quota, byTier[tier].length, remaining);
                byTier[tier].slice(take).forEach((rec) => (rec.hide = true));
                remaining -= take;
                carry = quota - take; // 這層名額沒用完，讓給下一層
            }
        }
        for (const rec of recs) {
            const { c, folk, fs, size, sp, z, x0, y0, x, y, hide } = rec;
            c.vis = !hide;
            c.size = z;
            c.sx = x;
            c.sy = y;
            c.base = size;
            // 每度經度在螢幕上有幾 px：追逐 / 背鰭巡游的活動範圍要用「地理距離」限制，才不會縮小地圖時跑出海岸線
            if (c.d.maxDeg || ['chase', 'fin', 'surf', 'turtle', 'boat', 'ghost', 'trek'].includes(c.d.mode))
                c.ppd = Math.max(0.5, screenXY(c.d.lon + 1, c.d.lat)[0] - x);
            if (folk && c.d.first) {
                // 每組只由第一個成員負責畫虛線：組的中心不在國家附近（距離超過 3 個基準大小）才畫
                const ld = folkLeads.get(c.d.market);
                const gx = x0 + (c.d.grpOx * sp + (fs ? fs[0] : 0)) * size,
                    gy = y0 + (c.d.grpOy * sp + (fs ? fs[1] : 0)) * size;
                const far = !hide && fs && Math.hypot(gx - x0, gy - y0) > size * 3;
                ld.style.display = far ? '' : 'none';
                if (far) {
                    const ln = ld.firstChild,
                        dt = ld.lastChild;
                    setQ(ln, 'x1', x0.toFixed(1));
                    setQ(ln, 'y1', y0.toFixed(1));
                    setQ(ln, 'x2', gx.toFixed(1));
                    setQ(ln, 'y2', (gy - size * 0.4).toFixed(1));
                    setQ(dt, 'cx', x0.toFixed(1));
                    setQ(dt, 'cy', y0.toFixed(1));
                }
            }
            const disp = hide ? 'none' : '';
            if (c.g.style.display !== disp) {
                c.g.style.display = disp;
                // 只在「顯示/隱藏狀態真的切換」那一刻才動 href，不是每幀都檢查：
                // 收起來就拔掉圖片參照（讓瀏覽器釋放這個動畫資源），顯示回來再補上（本機快取過，秒載）
                if (c.href) {
                    if (hide) {
                        c.img.removeAttribute('href');
                        setLive(c.img, null); // 收起來的也要拿掉疊在上面的 <use>，不然它的 SMIL 動畫會一直留在 #map 裡繼續算（越切換越多，不只 LIVE_MAX 張）
                    } else setAnimHref(c.img, c.href);
                }
            }
            if (hide) continue;
            setQ(c.g, 'transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
            setQ(c.img, 'x', -z / 2);
            setQ(c.img, 'y', -z);
            setQ(c.img, 'width', z);
            setQ(c.img, 'height', z);
            if (c.rail) {
                const [vx, vy, vw, vh] = c.d.rail.vb,
                    k = z / 80;
                setQ(c.rail, 'x', -z / 2 + vx * k);
                setQ(c.rail, 'y', -z + vy * k);
                setQ(c.rail, 'width', vw * k);
                setQ(c.rail, 'height', vh * k);
            }
            // 海上生物的白色水波影子（softWake）只貼在船身正下方一小塊，不蓋過 WebGL 的水波；陸上陰影維持原本比例
            if (c.boat) {
                // 船：橢圓的位置與傾斜角每幀依面向（c.dir）決定，這裡只存「面向右」時的幾何與大小
                const fit = ShadowFit.get(c.href, shadowReady);
                if (fit) {
                    const e = ShadowFit.hullEllipse(fit, z, 1);
                    // 素材本身畫死斜角的船（d.axisDeg，例如達悟族拼板舟）只沿那條線走，影子也照那個角度
                    c.hull = { cx: e.cx, cy: e.cy, ang: c.d.axisDeg ?? e.ang };
                    setQ(c.shadow, 'rx', e.rx.toFixed(2));
                    setQ(c.shadow, 'ry', e.ry.toFixed(2));
                } else c.hull = null; // 還在分析（undefined）或分析失敗（null）：先不畫
            } else if (c.d.sea || !c.href) {
                // 海上的影子不畫（opacity 0，見 stepCritters）；原住民小人沒有圖檔可分析，沿用固定橢圓
                setQ(c.shadow, 'rx', z * (c.d.sea ? 0.22 : 0.36));
                setQ(c.shadow, 'ry', z * (c.d.sea ? 0.06 : 0.1));
                setQ(c.shadow, 'cy', -z * 0.03);
            } else {
                // 陸上的圖：影子依圖片實際像素定位。圖自己畫了影子（建築、地形、場景）或底部本身就是一塊地，就不再疊橢圓；
                // 還在分析（undefined）或分析失敗（null）也先不畫
                const fit = ShadowFit.get(c.href, shadowReady),
                    e = fit && !fit.baked && !fit.ground ? ShadowFit.ellipse(fit, z) : null;
                c.shadow._off = !e;
                if (e) {
                    setQ(c.shadow, 'rx', e.rx.toFixed(2));
                    setQ(c.shadow, 'ry', e.ry.toFixed(2));
                    setQ(c.shadow, 'cx', e.cx.toFixed(2));
                    setQ(c.shadow, 'cy', e.cy.toFixed(2));
                }
            }
        }
    }

    /* ---------- 日夜晨昏線 ---------- */
    // 日夜遮罩的貼圖（見 drawNight）
    // 快取當前太陽參數（每分鐘只算一次）
    let _sunCache = null,
        _sunCacheMin = -1;
    function sunParams() {
        const now = new Date();
        const min = now.getUTCHours() * 60 + now.getUTCMinutes();
        if (_sunCache && min === _sunCacheMin) return _sunCache;
        const utcH = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
        const sunLon = (utcH / 24 - 0.5) * -360;
        const dayOfYear = Math.floor((now - new Date(now.getUTCFullYear(), 0, 0)) / 864e5);
        const decl = ((-23.45 * Math.PI) / 180) * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365);
        _sunCache = { sunLon, decl };
        _sunCacheMin = min;
        return _sunCache;
    }
    // 給定經緯度，回傳「日照強度」0（夜）~ 1（晝），晨昏帶 ±6° 過渡
    function nightBrightAt(lon, lat) {
        const { sunLon, decl } = sunParams();
        const latR = (lat * Math.PI) / 180;
        const ha = ((lon - sunLon) * Math.PI) / 180; // 時角
        const sinAlt = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(ha);
        // 晨昏帶 ±6°（sin ≈ ±0.1045），柔化邊緣
        return Math.max(0, Math.min(1, (sinAlt + 0.1045) / 0.209));
    }
    // 晨昏線只跟時間有關，和縮放 / 拖曳無關：把全世界的夜色畫成一張小貼圖（Mercator 座標，只涵蓋可視緯度），
    // 每分鐘重畫一次；每一幀只是把貼圖貼到畫面上（以前每一幀逐格呼叫 projection.invert 再 fillRect 十幾萬次，是切換篩選時最大的卡頓來源）
    const NIGHT_TW = 1024; // 貼圖寬（每格約 0.35 度經度）
    const mercY = (lat) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI); // 單位 Mercator 的 y（0~1）
    const NIGHT_Y0 = mercY(VIEW_N),
        NIGHT_Y1 = mercY(VIEW_S);
    let nightTex = null,
        nightTexMin = -1;
    function nightTexture() {
        sunParams(); // 順便更新 _sunCacheMin
        if (nightTex && nightTexMin === _sunCacheMin) return nightTex;
        const { sunLon, decl } = _sunCache;
        const TH = Math.ceil(NIGHT_TW * (NIGHT_Y1 - NIGHT_Y0));
        if (!nightTex) {
            nightTex = document.createElement('canvas');
            nightTex.width = NIGHT_TW;
            nightTex.height = TH;
        }
        const g = nightTex.getContext('2d');
        const img = g.createImageData(NIGHT_TW, TH);
        const d = img.data;
        // 亮度 = sin(緯度)·sin(赤緯) + cos(緯度)·cos(赤緯)·cos(時角)：前一項只跟列有關，後面的 cos(時角) 只跟欄有關
        const cosHa = new Float32Array(NIGHT_TW);
        for (let c = 0; c < NIGHT_TW; c++) cosHa[c] = Math.cos((((c + 0.5) / NIGHT_TW) * 360 - 180 - sunLon) * (Math.PI / 180));
        const sd = Math.sin(decl),
            cd = Math.cos(decl);
        for (let r = 0; r < TH; r++) {
            const y = NIGHT_Y0 + ((r + 0.5) / TH) * (NIGHT_Y1 - NIGHT_Y0);
            const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * y)));
            const a = Math.sin(lat) * sd,
                b = Math.cos(lat) * cd;
            for (let c = 0; c < NIGHT_TW; c++) {
                // 晨昏帶 ±6°（sin ≈ ±0.1045），柔化邊緣；遮罩不透明度 = 夜色 × 0.62
                const bright = Math.max(0, Math.min(1, (a + b * cosHa[c] + 0.1045) / 0.209));
                const o = (r * NIGHT_TW + c) * 4;
                d[o + 1] = 8;
                d[o + 2] = 30;
                d[o + 3] = Math.round((1 - bright) * 0.62 * 255);
            }
        }
        g.putImageData(img, 0, 0);
        nightTexMin = _sunCacheMin;
        return nightTex;
    }
    function drawNight() {
        if (!tctx || !W) return;
        const tex = nightTexture(),
            t = state.t,
            ww = S0 * t.k, // 世界（一圈）在畫面上的寬度
            y = t.y + NIGHT_Y0 * ww,
            h = (NIGHT_Y1 - NIGHT_Y0) * ww,
            TH = tex.height;
        // 世界左右循環：畫面涵蓋到的每一份都貼；只取畫面內的那一塊來源，放大很多倍時也不會拉出巨大的圖
        const dy0 = Math.max(0, y),
            dy1 = Math.min(H, y + h);
        if (dy1 <= dy0) {
            layoutStars();
            return;
        }
        const tiles = [];
        // 兩份世界在換日線（東經 180 度）接起來。目的地座標要對齊到整數像素：
        // 以前直接用小數像素，接縫那一格兩邊各只蓋到一部分（邊緣反鋸齒變半透明），夜色在那一格變淡，
        // 太平洋中間就出現一條直直的白線
        const Y0 = Math.round(dy0 * dpr),
            Y1 = Math.round(dy1 * dpr);
        for (let n = Math.floor(-t.x / ww); n <= Math.floor((W - t.x) / ww); n++) {
            const x = t.x + n * ww,
                X0 = Math.round(Math.max(0, x) * dpr),
                X1 = Math.round(Math.min(W, x + ww) * dpr);
            if (X1 <= X0) continue;
            const sx0 = ((X0 / dpr - x) / ww) * NIGHT_TW,
                sx1 = ((X1 / dpr - x) / ww) * NIGHT_TW;
            tiles.push([
                Math.max(0, sx0),
                ((dy0 - y) / h) * TH,
                Math.min(NIGHT_TW, sx1) - Math.max(0, sx0),
                ((dy1 - dy0) / h) * TH,
                X0,
                Y0,
                X1 - X0,
                Y1 - Y0,
            ]);
        }
        tctx.setTransform(1, 0, 0, 1, 0, 0);
        tctx.globalAlpha = 1;
        // 以 saturation 先讓夜側褪色，再用 source-over 蓋深藍遮罩
        for (const mode of ['saturation', 'source-over']) {
            tctx.globalCompositeOperation = mode;
            for (const q of tiles) tctx.drawImage(tex, ...q);
        }
        tctx.globalCompositeOperation = 'source-over';
        // 同步更新 SVG 星星位置與亮度
        layoutStars();
    }

    /* ---------- 四季：改在地形圖磚裡處理（terrain.js 的 seasonAt），樹變色、北方樹與地面積雪 ----------
       原本這裡用一層半透明色調蓋在整片陸地上（連沙漠也一起變色，看起來不像秋天），每次重畫地形還要用
       全世界國界做一次裁切，已拿掉 */

    /* ---------- 夜空星星（SVG，固定在地理座標上） ---------- */
    // 預先固定的星星經緯：分散在全球各大洋 / 高緯度上方，不壓住陸地標記
    const STARS_DATA = (() => {
        // 簡單 LCG 產生穩定的假隨機數
        let s = 0xdeadbeef;
        const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
        const pts = [];
        for (let i = 0; i < 120; i++) {
            const lon = -180 + rand() * 360;
            const lat = -75 + rand() * 150;
            const r = 0.8 + rand() * 1.4; // 半徑 px（邏輯）
            pts.push({ lon, lat, r });
        }
        return pts;
    })();
    function buildStars() {
        if (!gStars) return;
        gStars
            .selectAll('circle')
            .data(STARS_DATA)
            .enter()
            .append('circle')
            .attr('r', (d) => d.r)
            .attr('fill', '#e8f0ff')
            .style('opacity', 0)
            .style('pointer-events', 'none');
    }
    function layoutStars() {
        if (!gStars || !projection) return;
        gStars.selectAll('circle').each(function (d) {
            const nb = nightBrightAt(d.lon, d.lat);
            // 只在深夜（nb < 0.35）才顯示，晨昏帶漸入
            const op = Math.max(0, Math.min(0.9, ((0.35 - nb) / 0.35) * 0.9));
            if (op <= 0) {
                this.style.opacity = 0;
                return;
            }
            const [x, y] = screenXY(d.lon, d.lat);
            // 在畫面外就跳過
            if (x < -10 || x > W + 10 || y < -10 || y > H + 10) {
                this.style.opacity = 0;
                return;
            }
            this.setAttribute('cx', x.toFixed(1));
            this.setAttribute('cy', y.toFixed(1));
            this.style.opacity = op.toFixed(3);
        });
    }

    // 把經緯度框放進可用區域（扣掉被介面蓋住的地方，上方多留給地點旗幟）
    function fitBox(box, kMax = maxK * 0.5) {
        const ins = overlayInsets();
        const px = desktopMQ.matches ? 50 : 30,
            pt = 64,
            pb = 26;
        const aw = Math.max(80, W - ins.l - ins.r - px * 2),
            ah = Math.max(80, H - ins.t - ins.b - pt - pb);
        const a = projection([box[0], box[3]]),
            b = projection([box[2], box[1]]);
        const k = Math.min(kMax, aw / Math.max(1e-9, b[0] - a[0]), ah / Math.max(1e-9, b[1] - a[1]));
        const cx = (a[0] + b[0]) / 2,
            cy = (a[1] + b[1]) / 2;
        const sx = ins.l + px + aw / 2,
            sy = ins.t + pt + ah / 2;
        return d3.zoomIdentity.translate(sx - k * cx, sy - k * cy).scale(k);
    }
    const constrainT = (tr) =>
        zoomB.constrain()(
            tr,
            [
                [0, 0],
                [W, HM],
            ],
            zoomB.translateExtent(),
        );
    function flyTo(tr) {
        animateTo(constrainT(tr), true);
    }
    // 冒險的主角要飛去別國：出發地與目的地都已經在畫面內（離邊緣留點空間）就不動鏡頭，
    // 否則飛到能同時看到兩地的視角（最多放大 3 倍）。回傳要等多久（毫秒）鏡頭才停好
    // zoom：指定放大倍數（例如商店「在地圖上看」房子），不論在不在畫面內都會把鏡頭移過去
    function advFit(pts, zoom) {
        if (!projection || !W) return 0;
        const ins = overlayInsets(),
            m = 60;
        const inView = pts.every(([lon, lat]) => {
            const [x, y] = screenXY(lon, lat);
            return x > m && x < W - m && y > ins.t + m + 30 && y < H - m;
        });
        if (inView && !zoom) return 0;
        // 經度差超過半圈就走換日線那一邊（世界左右循環，挑近的那份）
        const p0 = projection(pts[0]);
        const ps = pts.map((q) => {
            const p = projection(q);
            let x = p[0];
            while (x - p0[0] > S0 / 2) x -= S0;
            while (p0[0] - x > S0 / 2) x += S0;
            return [x, p[1]];
        });
        const x0 = Math.min(...ps.map((p) => p[0])),
            x1 = Math.max(...ps.map((p) => p[0])),
            y0 = Math.min(...ps.map((p) => p[1])),
            y1 = Math.max(...ps.map((p) => p[1]));
        const px = desktopMQ.matches ? 120 : 50,
            pt = 90,
            pb = 70;
        const aw = Math.max(80, W - px * 2),
            ah = Math.max(80, H - ins.t - pt - pb);
        const k = zoom
            ? Math.min(maxK, zoom)
            : Math.max(1, Math.min(3, aw / Math.max(1e-9, x1 - x0), ah / Math.max(1e-9, y1 - y0)));
        const tr = d3.zoomIdentity.translate(px + aw / 2 - (k * (x0 + x1)) / 2, ins.t + pt + ah / 2 - (k * (y0 + y1)) / 2).scale(k);
        animateTo(nearestCopy(constrainT(tr)), true);
        return state.anim ? 950 : 0;
    }
    /* ================= 圖層列 / 篩選列 / 其它指數面板 ================= */
    function buildRail() {
        $('#layers').innerHTML = LAYERS.map(
            (l) =>
                `<button class="rl${l.k === state.layer ? ' on' : ''}" data-k="${l.k}" title="${l.title}：${l.desc}${l.ready ? '' : $t('（即將推出）')}"` +
                ` aria-pressed="${l.k === state.layer}"${l.ready ? '' : ' aria-disabled="true"'}>` +
                `<span class="ri">${railIconSvg(l.k)}</span><span class="rt">${l.label}</span>${l.ready ? '' : `<i class="soon">${$t('即將')}</i>`}</button>`,
        ).join('');
        $('#layers').onclick = (e) => {
            const b = e.target.closest('.rl');
            if (!b) return;
            // 手機版設定是整頁：點導覽列切換圖層時先離開設定頁
            const pg = $('#sheet');
            const leaveSettings = () => {
                if (!desktopMQ.matches && pg.classList.contains('page-sheet')) pg.hidden = true;
            };
            const l = LAYERS.find((x) => x.k === b.dataset.k);
            if (!l.ready) {
                leaveSettings();
                toast(`🚧 ${l.icon} ${$t('{title}（{desc}）即將推出', { title: l.title, desc: l.desc })}`);
            } else
                navTransition(l.k, () => {
                    leaveSettings();
                    if (l.k !== state.layer) switchLayer(l.k, true);
                });
        };
    }
    // 目前圖層是否顯示世界地圖（冒險、全球市場共用同一張地圖）
    function onMapLayer() {
        return state.layer === 'stocks' || state.layer === 'adventure' || isPicksLayer(state.layer);
    }
    // 個股、資產負債共用 #picks 圖層（picks/ui.js），地圖背景與顯示規則相同
    function isPicksLayer(k) {
        return k === 'picks' || k === 'balance';
    }
    // 個股圖層的背景視角：和全球市場的「全球」篩選相同（可左右拖曳）
    const PICKS_REGION = 'all';
    // 切換圖層。冒險沿用原本「遊戲」篩選的視角與顯示規則（activeRegion = 'game'）；
    // 回到全球市場時還原使用者上次選的篩選
    function setLayer(k) {
        state.layer = k;
        store.set('layer', k);
        $('#stage')?.classList.toggle('layer-adventure', k === 'adventure');
        // 個股圖層：地圖只當背景（留地形，動物、旗幟、海面與天氣特效都收起來，見 style.css 的 .layer-picks）
        $('#stage')?.classList.toggle('layer-picks', isPicksLayer(k));
        document.documentElement.dataset.layer = k;
        window.dispatchEvent(new CustomEvent('stockv:layer', { detail: { layer: k } }));
        document.querySelectorAll('#layers .rl').forEach((b) => {
            const on = b.dataset.k === k;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on);
        });
    }
    /* ---------- 手機版換場特效（仿 FB App）----------
     * 導覽列順序：冒險 → 全球市場 → 個股 → 資產負債 → 設定。往右邊的項目：新內容從右邊滑進來、舊內容往左滑出；
     * 往左邊的項目相反。背景地圖（地形、國界、動物）不動，只有浮在上面的內容（卡片、概況卡、篩選列、個股頁、設定頁）會滑。
     * 舊內容在切換的當下就會被各圖層的邏輯收起來，所以滑出的是事先複製好的畫面（複製品只在動畫期間存在）。 */
    const NAV_ORDER = ['adventure', 'stocks', 'picks', 'balance', 'settings'];
    const NAV_MS = 300;
    const NAV_EASE = 'cubic-bezier(.25,.8,.25,1)';
    const NAV_NODES = {
        adventure: '#hud, #diceBtn, #goBtn, #advBtns',
        stocks: '#hud, #chips',
        picks: '#picks',
        balance: '#picks',
        settings: '#sheet',
    };
    let navFx = null;
    // 目前畫面在導覽列的哪一項（手機版設定整頁開著時是 settings）
    function navCurrent() {
        const sh = $('#sheet');
        return !desktopMQ.matches && !sh.hidden && sh.classList.contains('page-sheet') ? 'settings' : state.layer;
    }
    // 該項目浮在地圖上的內容（真正的元素）：HTML 元素 + 全球市場的卡片群組（SVG g）
    function navNodes(nav) {
        const sel = NAV_NODES[nav];
        if (!sel) throw new Error(`navNodes: unknown nav ${nav} (expected one of ${NAV_ORDER.join(', ')})`);
        const nodes = [...document.querySelectorAll(sel)];
        if (nav === 'stocks') nodes.push(...document.querySelectorAll('#map > g.bubbles, #map > g.topics'));
        if (nav === 'adventure') nodes.push(...document.querySelectorAll('#map > g.advcards'));
        return nodes.filter((n) => !n.closest('[data-nav-clone]')); // 動畫期間的複製品（id 相同）不算
    }
    // 複製一份目前的畫面：canvas 內容要另外畫過去，捲動位置要另外設
    function navCloneHtml(n) {
        const c = n.cloneNode(true);
        const src = [n, ...n.querySelectorAll('*')],
            dst = [c, ...c.querySelectorAll('*')];
        const scrolls = [];
        src.forEach((a, i) => {
            if (a instanceof HTMLCanvasElement && a.width && a.height) {
                const d = dst[i];
                d.width = a.width;
                d.height = a.height;
                d.getContext('2d').drawImage(a, 0, 0);
            } else if (a.scrollTop || a.scrollLeft) scrolls.push([dst[i], a.scrollLeft, a.scrollTop]);
        });
        c.style.pointerEvents = 'none';
        c.setAttribute('inert', '');
        c.setAttribute('data-nav-clone', '');
        c.querySelectorAll('.box.page').forEach((b) => b.classList.add('still')); // 設定頁的複製品不要再播進場動畫
        n.after(c);
        for (const [el, x, y] of scrolls) {
            el.scrollLeft = x;
            el.scrollTop = y;
        }
        return c;
    }
    // 全球市場的卡片是 #map 裡的 SVG 群組：複製到另一張疊在 #map 上面的 SVG（id 也叫 map，#map 開頭的 CSS 才套得到）
    function navCloneSvg(groups) {
        const map = $('#map');
        const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        host.id = 'map';
        host.setAttribute('data-nav-clone', '');
        host.setAttribute('viewBox', map.getAttribute('viewBox'));
        host.style.pointerEvents = 'none';
        for (const g of groups) host.appendChild(g.cloneNode(true));
        map.after(host);
        return host;
    }
    function endNavFx() {
        const fx = navFx;
        if (!fx) return;
        navFx = null;
        clearTimeout(fx.timer);
        fx.anims.forEach((a) => a.cancel());
        fx.clones.forEach((c) => c.remove());
        fx.hidden.forEach((n) => (n.style.visibility = ''));
    }
    // 切到導覽項目 to：change() 負責真正的切換（同步執行），這裡負責前後的滑出 / 滑進
    function navTransition(to, change) {
        endNavFx();
        const from = navCurrent();
        if (desktopMQ.matches || !state.anim || reduceMotion.matches || from === to) return change();
        const dir = NAV_ORDER.indexOf(to) > NAV_ORDER.indexOf(from) ? 1 : -1; // 1 = 新內容從右邊進來
        const fx = (navFx = { clones: [], anims: [], hidden: [], timer: 0 });
        const old = navNodes(from);
        const htmlOld = old.filter((n) => !n.closest('#map')),
            svgOld = old.filter((n) => n.closest('#map'));
        fx.clones = htmlOld.map(navCloneHtml);
        if (svgOld.length) fx.clones.push(navCloneSvg(svgOld));
        change();
        const ins = navNodes(to);
        // 舊內容的原件如果沒被圖層邏輯收起來（例如進設定頁時底下的卡片），動畫期間先藏起來，不然會和複製品重疊
        for (const n of old)
            if (!ins.includes(n)) {
                n.style.visibility = 'hidden';
                fx.hidden.push(n);
            }
        const w = $('#stage').clientWidth;
        for (const n of ins)
            fx.anims.push(
                n.animate(
                    [{ transform: `translateX(${dir * w}px)` }, { transform: 'translateX(0)' }],
                    { duration: NAV_MS, easing: NAV_EASE },
                ),
            );
        for (const c of fx.clones)
            fx.anims.push(
                c.animate(
                    [{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * w}px)` }],
                    { duration: NAV_MS, easing: NAV_EASE, fill: 'forwards' },
                ),
            );
        fx.timer = setTimeout(endNavFx, NAV_MS + 80);
    }
    function switchLayer(k, animate) {
        setLayer(k);
        // 手機版個股 / 資產負債圖層的導覽列是浮在內容上（position:fixed，不佔版面），切回全球市場時導覽列變回佔版面，
        // #stage 會立刻變矮；但 #stage 的 ResizeObserver 有 120ms debounce，期間 SVG 的 viewBox 還是舊的（較高）尺寸，
        // 被等比縮小並置中，旗幟卡片就先以偏小的樣子出現，debounce 結束重排後才變回正常大小。
        // 所以這裡馬上量一次（會強制 reflow），尺寸變了就同步重算幾何，不等 ResizeObserver。
        const st = $('#stage');
        const prevRegion = state.activeRegion;
        const resized = st.clientWidth !== W || st.clientHeight !== H;
        if (resized) layoutGeometry();
        state.activeRegion = k === 'adventure' ? 'game' : isPicksLayer(k) ? PICKS_REGION : marketRegion();
        updateChips();
        // 只是 #stage 尺寸變了、篩選沒換：視角的差異來自尺寸而不是使用者要看別的地方，直接套用，不要飛行。
        // 否則 animateTo 會判定「視角不同」而飛 900ms，期間卡片淡出、不排版，看起來就是卡片延遲才出現
        applyRegion(animate && !(resized && prevRegion === state.activeRegion));
        renderHud();
        scheduleLayout();
        startWalk();
    }
    // 全球市場要顯示的篩選：自動選區域，或使用者上次手動選的（舊版存過 'game' 的話回退到全球）
    function marketRegion() {
        if (autoRegionOn()) return pickAutoRegion();
        const r = store.get('activeRegion', 'all');
        return r === 'game' ? 'all' : r;
    }
    let toastT = 0;
    function toast(msg) {
        const t = $('#toast');
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(toastT);
        toastT = setTimeout(() => t.classList.remove('show'), 2200);
    }

    function buildChips() {
        // 電腦版熱鍵（同個股頁：數字列 + 其下一排字母，位置上下相鄰）：1~5 = 區域、Q W E R T Y = 主題
        const CHIP_HK_REGION = '12345';
        const CHIP_HK_TOPIC = 'QWERTYUIOP';
        const defs = [
            ['all', '🌍', $t('全球')],
            ['americas', '🗽', $t('美洲')], // 美洲移到亞太左邊
            ['asia', '⛩️', $t('亞太')],
            ['europe', '🏰', $t('歐洲')],
            ['mea', '🐪', $t('中東非洲')],
        ];
        const chip = (k, i, t, hk) =>
            `<button class="chip gbtn" data-k="${k}" data-hk="${hk}" title="${t}（${hk}）" aria-keyshortcuts="${hk}" aria-pressed="false"><span class="ci">${i}</span>${t}</button>`;
        const nav = $('#chips');
        nav.innerHTML =
            `<div class="crow">${defs.map((d, j) => chip(...d, CHIP_HK_REGION[j])).join('')}</div>` +
            '<span class="csep" aria-hidden="true"></span>' +
            `<div class="crow">${Object.entries(TOPICS)
                .map(([k, t], j) => chip(k, t.img ? `<img src="${t.img}" alt="">` : t.icon, t.label, CHIP_HK_TOPIC[j]))
                .join('')}</div>`;
        nav.onclick = (e) => {
            const b = e.target.closest('.chip');
            if (!b) return;
            state.activeRegion = b.dataset.k;
            store.set('activeRegion', state.activeRegion); // 記住使用者手動選的篩選，下次開/重整要還原
            updateChips();
            applyRegion(true);
            renderHud();
            scheduleLayout();
        };
    }
    function updateChips() {
        // 只管全球市場的篩選列（個股圖層也用 .chip 樣式，不能被這裡清掉選取狀態）
        document.querySelectorAll('#chips .chip').forEach((b) => {
            const k = b.dataset.k;
            const on = k === state.activeRegion;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on);
        });
    }

    // CNN 貪婪與恐慌指數的分級（0～24 極度恐慌、25～44 恐慌、45～55 中立、56～75 貪婪、76～100 極度貪婪）
    // 顏色：恐慌藍 → 中立金黃 → 貪婪橘紅；不用紅綠，避免和「紅漲綠跌」設定混淆
    function fngLevel(score) {
        if (score < 25) return { icon: '😱', label: '極度恐慌', color: '#3d5afe' };
        if (score < 45) return { icon: '😨', label: '恐慌', color: '#3aa0ff' };
        if (score <= 55) return { icon: '😐', label: '中立', color: '#ffd76a' };
        if (score <= 75) return { icon: '😏', label: '貪婪', color: '#ff9a4c' };
        return { icon: '🤑', label: '極度貪婪', color: '#ff4d6a' };
    }
    function renderFng() {
        const f = state.fng;
        const fill = $('#hpFill');
        const hp = $('#hpFng');
        const setBar = (pct, color) => {
            fill.style.clipPath = `inset(0 ${100 - pct}% 0 0 round 99px)`;
            $('#hpKnob').style.left = pct + '%';
            hp.querySelector('.fngi').style.setProperty('--fc', color);
            fill.parentElement.style.setProperty('--fc', color); // 亮點的光暈顏色跟著等級走
            // 文字膠囊緊貼亮點：右邊放得下就放右邊，放不下（分數很高）就放左邊
            const t = $('#hpText');
            const gap = 14; // 亮點半徑 10px + 間距
            const barW = fill.parentElement.clientWidth;
            const fitsRight = (pct / 100) * barW + gap + t.offsetWidth <= barW;
            t.style.left = fitsRight ? `calc(${pct}% + ${gap}px)` : `calc(${pct}% - ${gap + t.offsetWidth}px)`;
        };
        if (!f) {
            $('#hpText').textContent = '--';
            setBar(0, '#8a94a6');
            $('#hpIcon').textContent = '😐';
            hp.title = $t('CNN 貪婪與恐慌指數');
            return;
        }
        const score = Math.round(f.score);
        const lv = fngLevel(f.score);
        $('#hpText').textContent = `${score} ${$t(lv.label)}`; // 先寫文字，setBar 才量得到正確寬度
        setBar(score, lv.color);
        $('#hpIcon').textContent = lv.icon;
        const p = f.prev || {};
        const fmt = (v) => (typeof v === 'number' ? Math.round(v) : '--');
        hp.title =
            $t('CNN 貪婪與恐慌指數') +
            '　' +
            $t('前一日 {a}　一週前 {b}　一個月前 {c}　一年前 {d}', {
                a: fmt(p.close),
                b: fmt(p.week),
                c: fmt(p.month),
                d: fmt(p.year),
            });
    }

    // 視窗寬度變了，進度條長度跟著變，文字膠囊放左或放右要重算
    window.addEventListener('resize', () => {
        if (state.layer !== 'adventure') renderFng();
    });

    // 冒險的概況卡：只顯示村幣金額。金額變動時數字會滾動到新值，增加時放大閃光、減少時抖一下
    let advShown = null; // 目前畫面上顯示的數字（動畫途中會介於新舊值之間）
    let advRaf = 0;
    function renderAdv() {
        const { cash, goal } = state.adv;
        const fmt = (v) => Math.round(v).toLocaleString(I18n.intl);
        const el = $('#advText');
        const draw = (v) => {
            advShown = v;
            el.textContent = fmt(v); // 前面的金幣圖示由 CSS 畫（adv-game.css 的 #hpAdv .advt），不再加 $
        };
        cancelAnimationFrame(advRaf);
        const from = advShown;
        if (from === null || from === cash || !state.anim || reduceMotion.matches) {
            draw(cash);
        } else {
            el.classList.remove('up', 'down');
            void el.offsetWidth; // 重新觸發 CSS 動畫
            el.classList.add(cash > from ? 'up' : 'down');
            const t0 = performance.now();
            const dur = 700;
            const step = (now) => {
                const k = Math.min(1, (now - t0) / dur);
                draw(k < 1 ? from + (cash - from) * (1 - Math.pow(1 - k, 3)) : cash);
                if (k < 1) advRaf = requestAnimationFrame(step);
            };
            advRaf = requestAnimationFrame(step);
        }
        // 提示只掛在村幣金額上（不掛整張 #hpAdv）：滑到旁邊的愛心時，才不會和愛心的倒數提示疊在一起
        $('#hpAdv').removeAttribute('title');
        el.title = `${$t('村幣')} $${fmt(cash)}　${$t('目標')} $${fmt(goal)}`;
        $('#statusLine').textContent = '';
    }
    function renderHud() {
        if (state.layer === 'adventure') return renderAdv();
        const open = state.maps.filter((m) => marketStatus(m) === 'open');
        renderFng();
        let line;
        const when = state.generated
            ? new Date(state.generated).toLocaleTimeString(I18n.intl, { hour: '2-digit', minute: '2-digit' })
            : '--';
        const topic = TOPICS[state.activeRegion];
        if (state.demo) line = '🎮 ' + $t('演示資料（連不上行情來源，數字是隨機的）');
        else if (topic) {
            const note =
                state.activeRegion === 'econ'
                    ? $t('自動更新，顯示最近一次公布值')
                    : state.activeRegion === 'rate'
                      ? $t('央行利率自動更新')
                      : state.activeRegion === 'geo'
                        ? $t('手動整理，可能不是最新')
                        : $t('行情約延遲 15 分鐘');
            line = `${topic.icon} ${topic.label} · ${$t('更新於 {when}', { when })} · ${note}`;
        } else
            line = `🟢 ${$t('{n} 個市場開盤中', { n: open.length })} · ${$t('更新於 {when}', { when })} · ${$t('資料約延遲 15 分鐘')}`;
        $('#statusLine').textContent = line;
    }

    /* ================= 彈窗 ================= */
    function showSheet(html, cls = '') {
        const s = $('#sheet');
        const still = !s.hidden; // 已經打開時（例如切換分頁）就不要再播放滑入動畫
        // 手機版整頁（cls === 'page'）要留出底部導覽列：量導覽列高度給 CSS 的 --rail-h 用
        s.classList.toggle('page-sheet', cls === 'page');
        if (cls === 'page') document.documentElement.style.setProperty('--rail-h', $('#rail').offsetHeight + 'px');
        s.innerHTML = `<div class="back"></div><div class="box${still ? ' still' : ''}${cls ? ' ' + cls : ''}"><button class="x gbtn" aria-label="${$t('關閉')}">✕</button>${html}</div>`;
        s.hidden = false;
    }
    // 台股前十大公司的詳情卡；c 是 null 時（縮小時的小城市）列出全部十家
    function openCorp(c) {
        const tq = state.quotes['^TWII'];
        const mood = !tq
            ? ''
            : tq.pct >= Corps.BOOM
              ? '🎆 ' + $t('台股大漲，整座城市放煙火！')
              : tq.pct > 0
                ? '💡 ' + $t('台股上漲，建築燈火通明')
                : tq.pct <= Corps.CRASH
                  ? '⛈️ ' + $t('台股重挫，城市籠罩在暴風雨裡')
                  : tq.pct < 0
                    ? '🌫️ ' + $t('台股下跌，城市一片低迷')
                    : '';
        const twii = tq ? `<div class="chg">${$t('台股加權')} ${fmtN(tq.p)}　${pctSpan(tq.pct, fmtChgPct(tq.pct))}</div>` : '';
        const note = Corps.LIVE
            ? `<p class="small">${$t('市值 = {when} × 已發行普通股數（新台幣），價格與漲跌幅對前一個交易日收盤；資料取自證交所與即時報價，每 10 分鐘自動更新；總部地址取自證交所上市公司基本資料。', { when: Corps.LIVE_AT ? $t('{t} 盤中價', { t: liveAtLocal(Corps.LIVE_AT) }) : $t('{d} 收盤價', { d: Corps.DATA_DATE }) })}</p>`
            : `<p class="small">${$t('市值為 {d} 收盤附近的約略數字（新台幣），不同網站的統計口徑可能略有差異；總部地址取自證交所上市公司基本資料。', { d: Corps.DATA_DATE })}</p>`;
        // 漲跌幅四捨五入到 2 位後是 0 就當平盤：灰色「0.00%」，不帶箭頭
        const pctTag = (p) =>
            p == null ? '' : isFlat(p) ? `　<span style="color:${FLAT_TEXT}">0.00%</span>` : `　${pctSpan(p, fmtChgPct(p))}`;
        if (!c) {
            showSheet(`<h3>🏙️ ${$t('台股市值前十大')}</h3>${twii}${mood ? `<p class="desc">${mood}</p>` : ''}
      <div class="meta">${Corps.topList()
          .map(
              (x) =>
                  `<div><b>${x.rk}. ${$t(x.name)}</b>（${x.s}）　${$t('{n} 兆', { n: x.cap.toFixed(2) })}${pctTag(x.pct)}　<span class="small">${$t(x.ind)}</span></div>`,
          )
          .join('')}</div>
      <p class="small">${$t('放大到台灣，就能看到每家公司蓋在自己總部的建築。')}</p>${note}`);
            return;
        }
        showSheet(`
    <div class="hd"><span class="big" style="color:${c.col}">🏢</span>
      <div><div class="nm">${$t(c.name)}</div><div class="sym">${c.s} · ${$t('台股市值第 {n} 名', { n: c.rk })}</div></div></div>
    <div class="px">${$t('{n} 兆', { n: c.cap.toFixed(2) })}</div>
    ${twii}
    <div class="meta">${c.p != null ? `<div><b>${$t('收盤')}</b>　${fmtN(c.p)}${pctTag(c.pct)}</div>` : ''}<div><b>${$t('主要產業')}</b>　${$t(c.ind)}</div><div><b>${$t('總部')}</b>　${$t(c.addr)}</div>${mood ? `<div>${mood}</div>` : ''}</div>
    ${note}`);
    }
    function clearHighlight() {
        if (!state.highlightId) return;
        state.highlightId = null;
        paintLand();
    }
    // 亮暗模式（設定裡切換，只有亮 / 暗兩種，預設暗）。結果寫在 <html data-theme>，各圖層自己決定怎麼配色：
    // 個股圖層（site/picks）與共用的介面（圖層列、篩選列、按鈕、面板）有亮 / 暗兩套，全球市場地圖上的旗幟卡片目前只有暗色版
    // 舊版存過的 'auto'（跟系統）不再支援，一律視為暗
    const themePref = () => (store.get('theme', store.get('picksTheme', null) || 'dark') === 'light' ? 'light' : 'dark');
    function applyTheme() {
        const theme = themePref();
        document.documentElement.dataset.theme = theme;
        themeText = THEME_TEXT[theme];
        FLAT_TEXT = themeText.flat;
        PLAIN_TEXT = themeText.plain;
        Object.assign(TONES, themeText.tones);
        window.dispatchEvent(new Event('stockv:prefs'));
    }
    applyTheme();
    /* ---------- 身份切換（site/profiles.js）：設定面板最上方，每個身份各自一套自選股 / 交易 / 資產負債 / 預算 ---------- */
    let profUi = {}; // 目前的行內編輯：{ mode: 'add' | 'rename' | 'del', id }
    function profileHtml() {
        const P = window.Profiles;
        if (!P) return '';
        const input = (v, ok) =>
            `<div class="prof-edit"><input class="prof-in" maxlength="20" value="${esc(v)}" placeholder="${$t('請輸入身份名稱')}" aria-label="${$t('身份名稱')}"><button class="gbtn" data-act="${ok}">${$t('確定')}</button><button class="gbtn" data-act="prof-cancel">${$t('取消')}</button></div>`;
        const rows = P.list().map((p) => {
            const on = p.id === P.current;
            const name = esc(P.label(p));
            if (profUi.id === p.id && profUi.mode === 'rename') return input(P.label(p), 'prof-rename-ok');
            if (profUi.id === p.id && profUi.mode === 'del')
                return `<div class="prof-confirm"><p>${$t('確定刪除「{name}」？這個身份的自選股、交易記錄、資產負債與預算都會一起刪除，無法復原。', { name })}</p><div class="prof-edit"><button class="gbtn warn" data-act="prof-del-ok">${$t('刪除')}</button><button class="gbtn" data-act="prof-cancel">${$t('取消')}</button></div></div>`;
            return `<div class="prof-row"><button class="prof gbtn${on ? ' on' : ''}" data-act="prof-switch" data-id="${esc(p.id)}" aria-pressed="${on}"><span class="pi">${esc(p.icon || '👤')}</span><b>${name}</b>${on ? `<span class="badge">${$t('使用中')}</span>` : ''}</button><button class="gbtn prof-ic" data-act="prof-rename" data-id="${esc(p.id)}" title="${$t('改名')}" aria-label="${$t('改名')}">✏️</button>${on ? '' : `<button class="gbtn prof-ic" data-act="prof-del" data-id="${esc(p.id)}" title="${$t('刪除')}" aria-label="${$t('刪除')}">✕</button>`}</div>`;
        });
        const add = profUi.mode === 'add' ? input('', 'prof-add-ok') : `<button class="gbtn prof-add" data-act="prof-add">＋ ${$t('新增身份')}</button>`;
        return `<h4 class="set-h">👥 ${$t('身份切換')}</h4><div class="profs">${rows.join('')}</div>${add}
    <p class="small">${$t('每個身份各自保存自選股、交易記錄、資產負債與預算。切換時會先把還沒寫入的資料存好，再重新載入頁面。')}</p>`;
    }
    function onProfileAct(a) {
        const P = window.Profiles;
        const act = a.dataset.act;
        const val = () => $('#sheet .prof-in')?.value || '';
        try {
            if (act === 'prof-switch') {
                if (a.dataset.id !== P.current) switchProfile(a.dataset.id);
                return;
            }
            if (act === 'prof-add') profUi = { mode: 'add' };
            else if (act === 'prof-rename') profUi = { mode: 'rename', id: a.dataset.id };
            else if (act === 'prof-del') profUi = { mode: 'del', id: a.dataset.id };
            else if (act === 'prof-cancel') profUi = {};
            else if (act === 'prof-add-ok' || act === 'prof-rename-ok') {
                if (!val().trim()) return toast($t('請輸入身份名稱'));
                const p = act === 'prof-add-ok' ? P.create(val()) : P.rename(profUi.id, val());
                profUi = {};
                if (act === 'prof-add-ok') toast($t('已新增身份「{name}」，點一下就能切換過去', { name: P.label(p) }));
            } else if (act === 'prof-del-ok') {
                const p = P.get(profUi.id);
                profUi = {};
                if (p)
                    P.remove(p.id).then(
                        () => toast($t('已刪除身份「{name}」', { name: P.label(p) })),
                        (e) => toast($t('刪除身份失敗：{msg}', { msg: e?.message ?? e })),
                    );
            }
        } catch (e) {
            toast($t('操作失敗：{msg}', { msg: e?.message ?? e }));
        }
        openSettings();
    }
    // 全螢幕遮罩擋住所有操作：寫入在切換途中會被鎖住，這時再改資料就存不進去了
    function switchProfile(id) {
        const P = window.Profiles;
        if (P.isSwitching()) return;
        const ov = document.createElement('div');
        ov.id = 'profSwitching';
        ov.setAttribute('role', 'status');
        ov.innerHTML = `<div class="spin">${esc(P.get(id)?.icon || '👤')}</div><div>${esc($t('正在切換至「{name}」…', { name: P.label(P.get(id)) }))}</div>`;
        document.body.appendChild(ov);
        P.switchTo(id).catch((e) => {
            ov.remove();
            toast($t('切換身份失敗：{msg}', { msg: e?.message ?? e }));
        });
    }
    /* ---------- 帳號與會員（site/auth.js）：設定面板最上方的會員卡 ---------- */
    let acctUi = {}; // { plans: 展開方案比較, switching: 正在切換帳號（顯示 Google 按鈕）, busy: 登入中 }
    // 設定裡按鈕用的線條圖示：外框用 currentColor 跟著按鈕文字色走（亮暗模式、選中與否都清楚）；太陽 / 月亮另外填色當點綴
    const UI_ICONS = {
        sun: '<circle class="sun" cx="12" cy="12" r="4.3"/><path d="M12 2.6v2.1M12 19.3v2.1M2.6 12h2.1M19.3 12h2.1M5.4 5.4l1.5 1.5M17.1 17.1l1.5 1.5M5.4 18.6l1.5-1.5M17.1 6.9l1.5-1.5"/>',
        moon: '<path class="moon" d="M20.4 14.6A8.6 8.6 0 1 1 9.4 3.6a6.9 6.9 0 0 0 11 11z"/>',
        pause: '<circle cx="12" cy="12" r="9.4"/><path d="M9.8 8.8v6.4M14.2 8.8v6.4"/>',
        play: '<circle cx="12" cy="12" r="9.4"/><path class="f" d="M10 8.4v7.2l5.8-3.6z"/>',
        plans: '<path d="M3.5 8l4.3 3.7L12 5l4.2 6.7L20.5 8l-1.8 9.5H5.3z"/><path d="M5.3 20.6h13.4"/>',
        swap: '<path d="M8 3.5L4.5 7 8 10.5M4.5 7h15M16 13.5l3.5 3.5-3.5 3.5M19.5 17h-15"/>',
        vol: '<path class="f" d="M4 9.2h3.6L12.4 5v14l-4.8-4.2H4z"/><path d="M15.6 9a4.2 4.2 0 0 1 0 6M18.2 6.4a7.8 7.8 0 0 1 0 11.2"/>',
        mute: '<path class="f" d="M4 9.2h3.6L12.4 5v14l-4.8-4.2H4z"/><path d="M15.8 9.4l5 5.2M20.8 9.4l-5 5.2"/>',
        logout: '<path d="M9.5 20.5H5.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2h4M15.5 16.5L20 12l-4.5-4.5M20 12H9"/>',
    };
    const uiIcon = (k) => `<svg class="ui-ic" viewBox="0 0 24 24" aria-hidden="true">${UI_ICONS[k]}</svg>`;
    const PLAN_ROWS = [
        ['自選股數量', '{n} 檔', '無限'],
        ['身份切換、交易記錄、資產負債', '✓', '✓'],
        ['跨裝置同步', '—', '✓'],
        ['最佳策略計算（即將推出）', '—', '✓'],
    ];
    function plansHtml() {
        const n = window.Auth?.FREE_STOCK_LIMIT ?? 3;
        return `<div class="plans"><div class="pl-r pl-h"><span></span><span>${$t('免費版')}</span><span class="pro">⭐ Pro</span></div>${PLAN_ROWS.map(
            ([f, a, b]) => `<div class="pl-r"><span>${$t(f)}</span><span>${$t(a, { n })}</span><span class="pro">${$t(b)}</span></div>`,
        ).join('')}</div><p class="small">${$t('付費方式即將開放，目前 Pro 會員由管理員開通。')}</p>`;
    }
    function accountHtml() {
        const A = window.Auth;
        if (!A) return '';
        const u = A.user();
        const gsi = `<div class="acct-gsi"${acctUi.busy ? ' hidden' : ''}><span class="acct-wait">${$t('載入 Google 登入…')}</span></div>${acctUi.busy ? `<div class="acct-busy">${$t('登入中…')}</div>` : ''}`;
        const plansBtn = `<button class="gbtn acct-btn${acctUi.plans ? ' on' : ''}" data-act="acct-plans" aria-expanded="${!!acctUi.plans}">${uiIcon('plans')}${$t('方案比較')}</button>`;
        const plans = acctUi.plans ? plansHtml() : '';
        if (!A.isLoggedIn()) {
            return `<div class="acct"><div class="acct-top"><div class="acct-av">👤</div><div class="acct-info"><b>${$t('登入股市村')}</b><span>${$t('免費版最多 {n} 檔自選股；用 Google 登入後可升級 Pro，無限新增。', { n: A.FREE_STOCK_LIMIT })}</span></div></div>
      ${gsi}<div class="acct-acts">${plansBtn}</div>${plans}</div>`;
        }
        const pro = A.isPro();
        const name = esc(u.name || u.email || '');
        const av = u.avatar
            ? `<img class="acct-av" src="${esc(u.avatar)}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'acct-av',textContent:'👤'}))">`
            : '<div class="acct-av">👤</div>';
        const exp = pro && u.expiresAt ? `<span class="acct-exp">${$t('到期日：{d}', { d: new Date(u.expiresAt * 1000).toLocaleDateString(I18n.intl) })}</span>` : '';
        const quota = pro ? $t('自選股無上限') : $t('自選股最多 {n} 檔', { n: A.FREE_STOCK_LIMIT });
        const admin = A.isAdmin() ? `<a class="gbtn acct-btn" href="admin.html" target="_blank" rel="noopener">🛠️ ${$t('管理後台')}</a>` : '';
        return `<div class="acct${pro ? ' is-pro' : ''}"><div class="acct-top">${av}<div class="acct-info"><b><span class="acct-nm">${name}</span><span class="tier${pro ? ' pro' : ''}">${pro ? '⭐ ' + $t('Pro 會員') : $t('免費版')}</span></b><span>${esc(u.email || '')}</span><span class="acct-q">${quota}</span>${exp}</div></div>
      <div class="acct-acts">${plansBtn}<button class="gbtn acct-btn${acctUi.switching ? ' on' : ''}" data-act="acct-switch">${uiIcon('swap')}${$t('切換帳號')}</button><button class="gbtn acct-btn warn" data-act="acct-logout">${uiIcon('logout')}${$t('登出')}</button>${admin}</div>
      ${acctUi.switching ? gsi : ''}${plans}</div>`;
    }
    // 會員卡裡的 Google 登入按鈕（GIS 是 iframe，每次重畫設定都要重新畫一次）
    function mountGsi() {
        const el = $('#sheet .acct-gsi');
        if (!el || el.hidden) return;
        const w = Math.max(200, Math.min(320, Math.round(el.clientWidth || 280)));
        Auth.renderButton(el, {
            theme: themePref(),
            width: w,
            onStart: () => {
                acctUi.busy = true;
                if (settingsOpen()) openSettings();
            },
            onDone: (u) => {
                acctUi = { plans: acctUi.plans };
                toast($t('已登入：{name}', { name: u.name || u.email }));
                if (settingsOpen()) openSettings();
            },
            onError: (e) => {
                acctUi.busy = false;
                toast($t('登入失敗：{msg}', { msg: e?.message ?? e }));
                if (settingsOpen()) openSettings();
            },
        }).catch((e) => {
            el.innerHTML = `<span class="acct-wait err">${esc($t('無法載入 Google 登入服務，請檢查網路後重新開啟設定。'))}</span>`;
            console.error('[auth]', e);
        });
    }
    function onAccountAct(a) {
        const act = a.dataset.act;
        if (act === 'acct-plans') acctUi.plans = !acctUi.plans;
        else if (act === 'acct-switch') acctUi.switching = !acctUi.switching;
        else if (act === 'acct-logout') {
            Auth.logout();
            acctUi = {};
            toast($t('已登出'));
        }
        openSettings();
    }
    /* ---------- 跨裝置同步（site/picks/sync.js 的 window.Sync）：登入的 Pro 會員可開啟 ---------- */
    function syncCardHtml() {
        const S = window.Sync;
        const A = window.Auth;
        if (!S || !A) return '';
        const st = S.status();
        const usable = A.isLoggedIn() && A.isPro();
        const on = usable && S.enabled();
        const sub = !A.isLoggedIn()
            ? $t('登入後才能使用跨裝置同步')
            : !A.isPro()
              ? $t('僅 Pro 會員可使用跨裝置同步')
              : on
                ? $t('開啟，資料自動同步至所有裝置')
                : $t('關閉，資料僅保存在本機');
        const fmt = (ts) => new Date(ts).toLocaleString(I18n.intl, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
        const last = st.syncing
            ? $t('同步中…')
            : st.error
              ? $t('上次同步失敗：{msg}', { msg: st.error })
              : st.lastSyncAt
                ? $t('上次同步：{time}', { time: fmt(st.lastSyncAt) })
                : $t('尚未同步，點擊立即同步');
        const sw = `<button class="sw${on ? ' on' : ''}" data-act="sync-toggle" role="switch" aria-checked="${on}" aria-label="${$t('跨裝置同步')}"></button>`;
        const now = on
            ? `<div class="set-row"><span class="set-lb"><i>🔄</i><span class="set-tx">${$t('立即同步')}<small>${esc(last)}</small></span></span><button class="gbtn acct-btn sync-now" data-act="sync-now"${st.syncing ? ' disabled' : ''}>${$t('立即同步')}</button></div>`
            : '';
        return `<div class="set-card"><div class="set-row"><span class="set-lb"><i>☁️</i><span class="set-tx">${$t('跨裝置同步')}<small>${esc(sub)}</small></span></span>${sw}</div>${now}</div>`;
    }
    const refreshSyncBox = () => {
        const b = $('#sheet .sync-box');
        if (b) b.innerHTML = syncCardHtml();
    };
    function onSyncAct(a) {
        const S = window.Sync;
        if (a.dataset.act === 'sync-toggle') {
            if (!Auth.isLoggedIn()) return toast($t('請先用 Google 登入，再開啟跨裝置同步'));
            if (!Auth.isPro()) return toast($t('跨裝置同步是 Pro 會員功能'));
            S.setEnabled(!S.enabled());
        } else if (a.dataset.act === 'sync-now') {
            S.sync(true).then(() => {
                const e = S.status().error;
                toast(e ? $t('同步失敗：{msg}', { msg: e }) : $t('同步完成'));
            });
        }
        refreshSyncBox();
    }
    window.addEventListener('stockv:sync', () => settingsOpen() && refreshSyncBox());
    // 其它裝置改了身份清單：設定開著、而且沒有正在編輯身份名稱時重畫
    window.addEventListener('stockv:profiles', () => settingsOpen() && !profUi.mode && openSettings());
    const settingsOpen = () => !$('#sheet').hidden && !!$('#sheet .set-root');
    function openSettings() {
        const pref = I18n.pref();
        const cur = I18n.LANGS.find((l) => l.code === I18n.lang);
        let tz = '';
        try {
            tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        } catch (e) {}
        const langBtn = (v, label) =>
            `<button class="gtab gbtn${pref === v ? ' on' : ''}" data-act="lang" data-lang="${v}" aria-pressed="${pref === v}"><b>${esc(label)}</b></button>`;
        // 外觀的每一列：左邊標題、右邊二選一的分段按鈕
        const seg = (act, cur, opts) =>
            `<div class="gtabs seg">${opts
                .map(
                    ([v, l]) =>
                        `<button class="gtab gbtn${cur === v ? ' on' : ''}" data-act="${act}" data-v="${v}" aria-pressed="${cur === v}"><b>${l}</b></button>`,
                )
                .join('')}</div>`;
        const row = (icon, label, ctl) => `<div class="set-row"><span class="set-lb"><i>${icon}</i>${esc(label)}</span>${ctl}</div>`;
        const updn = (up, dn) => `<span class="updn"><i style="color:${up}">▲</i><i style="color:${dn}">▼</i></span>`;
        // 設定開著時點選項會整個重畫：保留捲動位置，不要每點一下就跳回最上面
        const keepScroll = settingsOpen() ? $('#sheet .box').scrollTop : 0;
        showSheet(`<div class="set-root">
    <h3>⚙️ ${$t('設定')}</h3>
    <div class="set-cols"><div class="set-col">
    ${accountHtml()}
    ${profileHtml()}
    <h4 class="set-h">☁️ ${$t('雲端同步')}</h4>
    <div class="sync-box">${syncCardHtml()}</div>
    </div><div class="set-col">
    <h4 class="set-h">🎨 ${$t('外觀')}</h4>
    <div class="set-card">
      ${row('🌓', $t('亮暗模式'), seg('theme', themePref(), [['light', uiIcon('sun') + esc($t('亮'))], ['dark', uiIcon('moon') + esc($t('暗'))]]))}
      ${row('📈', $t('漲跌顏色'), seg('color', state.redUp ? 'red' : 'green', [['green', updn('#1fae5f', '#f2453d') + esc($t('綠漲紅跌'))], ['red', updn('#f2453d', '#1fae5f') + esc($t('紅漲綠跌'))]]))}
      ${row('🔊', $t('音效'), seg('sfx', window.Sfx && Sfx.on() ? 'on' : 'off', [['off', uiIcon('mute') + esc($t('停用'))], ['on', uiIcon('vol') + esc($t('啟用'))]]))}
      ${row('🎬', $t('動畫'), seg('anim', state.anim ? 'on' : 'off', [['off', uiIcon('pause') + esc($t('停用'))], ['on', uiIcon('play') + esc($t('啟用'))]]))}
    </div>
    <h4 class="set-h">🌐 ${$t('語言')}</h4>
    <div class="gtabs langs">${langBtn('auto', $t('自動'))}${I18n.LANGS.map((l) => langBtn(l.code, l.name)).join('')}</div>
    <p class="small">${$t('目前顯示：{name}。「自動」會跟著瀏覽器的語言；如果偵測錯了，直接點選要用的語言，之後會記住你的選擇。', { name: cur.name })}${I18n.source === 'url' ? ' ' + $t('（這次由網址的 lang 參數指定）') : ''}</p>
    <h4 class="set-h">ℹ️ ${$t('關於')}</h4>
    <p class="small">${$t('時間以你所在的時區顯示：{tz}。', { tz })}</p>
    <p class="small">${$t('資料來自 Yahoo Finance，定時更新，通常延遲 15 分鐘以上，僅供娛樂參考，不構成投資建議。開盤狀態按各交易所常規時段推算，遇到假日會在資料停止更新後自動變為休市。')}</p>
    <p class="small">${$t('遊戲風地形由程式即時繪製：高度資料來自 AWS Terrain Tiles（Mapzen / SRTM 等），地貌判斷參考 Esri World Imagery（Esri、Maxar、Earthstar Geographics）。3D 動物與小角色圖示來自 Microsoft Fluent Emoji（MIT 授權），國旗圖來自 flagcdn.com。')}</p>
    </div></div>
    </div>`, 'page');
        if (keepScroll) $('#sheet .box').scrollTop = keepScroll;
        mountGsi();
        // 身份的新增 / 改名輸入框：Enter 確定、Esc 取消（不要讓 Esc 冒泡到 document 把整個設定關掉）
        const inp = $('#sheet .prof-in');
        if (inp) {
            inp.focus();
            inp.select();
            inp.addEventListener('keydown', (e) => {
                if (e.isComposing) return;
                if (e.key === 'Enter') inp.parentElement.querySelector('[data-act$="-ok"]').click();
                else if (e.key === 'Escape') {
                    e.stopPropagation();
                    profUi = {};
                    openSettings();
                }
            });
        }
    }
    function onSheetClick(e) {
        const s = $('#sheet');
        if (e.target.closest('.x') || e.target.classList.contains('back')) {
            s.hidden = true;
            clearHighlight();
            return;
        }
        const a = e.target.closest('[data-act]');
        if (!a) return;
        if (a.dataset.act.startsWith('prof-')) return onProfileAct(a);
        if (a.dataset.act.startsWith('acct-')) return onAccountAct(a);
        if (a.dataset.act.startsWith('sync-')) return onSyncAct(a);
        if (a.dataset.act === 'lang') {
            // 換語言：存起來再重新載入（旗幟、卡片的文字都是載入時建好的）。網址上的 ?lang= 要拿掉，不然會蓋過剛選的語言
            I18n.setPref(a.dataset.lang);
            const u = new URL(location.href);
            if (u.searchParams.has('lang')) {
                u.searchParams.delete('lang');
                location.replace(u.toString());
            } else location.reload();
            return;
        }
        if (a.dataset.act === 'color') {
            state.redUp = a.dataset.v === 'red';
            store.set('redUp', state.redUp);
            window.dispatchEvent(new Event('stockv:prefs')); // 個股圖層（site/picks）跟著換漲跌顏色
            refreshView();
        }
        if (a.dataset.act === 'theme') {
            store.set('theme', a.dataset.v);
            applyTheme();
            refreshView(); // 旗幟 / 卡片上的漲跌色跟著主題換
        }
        if (a.dataset.act === 'sfx' && window.Sfx) {
            // 音效開關（sfx.js）：打開時馬上響一聲，讓人知道有聲音了
            Sfx.setOn(a.dataset.v === 'on');
            if (Sfx.on()) Sfx.play('pick');
        }
        if (a.dataset.act === 'anim') {
            state.anim = a.dataset.v === 'on';
            store.set('anim', state.anim);
            document.body.classList.toggle('noanim', !state.anim);
            applyStill();
        }
        openSettings();
    }

    /* ================= 重新整理 / 啟動 ================= */
    function refreshView() {
        paintLand();
        scheduleLayout();
        renderHud();
    }
    function tick() {
        refreshView();
    }

    // 把 markets.json 裡的名稱、卡片文字換成目前語言（原文是繁體中文；字典沒有的字串維持中文）。
    // 地緣、白宮的說明文字是手動維護的新聞式內容，不翻譯（維持中文）
    function localizeCfg(cfg) {
        if (I18n.lang === 'zh-TW') return;
        const loc = (o, keys) => keys.forEach((k) => typeof o[k] === 'string' && (o[k] = $t(o[k])));
        for (const i of cfg.items) loc(i, ['zh', 'short', 'abbr']);
        for (const c of cfg.topics || []) {
            const news = c.cat === 'geo' || c.cat === 'policy';
            loc(c, news ? ['short', 'src', 'stamp'] : ['short', 'src', 'stamp', 'note']);
            for (const r of c.rows) loc(r, news ? ['l', 'sec', 'v'] : ['l', 'sec', 'v', 'note']);
        }
        for (const l of cfg.landmarks || []) loc(l, ['label']);
    }
    // folk25.js 在 index.html 是 async 載入（約 4MB，不讓它擋住 app.js 與行情下載）。建小人（buildSvg）之前等它執行完：
    // 載入失敗也照常繼續，和以前檔案缺少時一樣（2.5D 小人畫不出來，其它不受影響）
    function folk25Ready() {
        const s = document.getElementById('folk25Js');
        if (window.FOLK25 || !s || s.dataset.done) return Promise.resolve();
        return new Promise((res) => {
            s.addEventListener('load', res, { once: true });
            s.addEventListener('error', res, { once: true });
        });
    }
    async function init() {
        document.body.classList.toggle('noanim', !state.anim);
        applyStill();
        // 分頁真的被背景化（切到別的視窗 / 最小化）時，整個地圖 SVG 跟所有 canvas 直接拿掉渲染，
        // 不只是停掉程式碼驅動的動畫——這樣瀏覽器才會真的停止解碼裝飾動物圖片裡的 SMIL 動畫
        // 切回分頁時全螢幕 canvas 不要一起恢復：依序顯示（style.css 的 reveal-1~2），每階段間隔 REVEAL_GAP 毫秒。
        // 地圖圖示（#map）不藏：背景期間已換成靜態快照（見 tabAway），切回來直接顯示
        const REVEAL_STEPS = 2,
            REVEAL_GAP = 80,
            REVEAL_FADE = 300; // 要比 style.css 的 reveal-fade（.22s）久一點，等淡入播完才拿掉 revealing
        let revealTimer = 0;
        const setTabHidden = (hidden, staged) => {
            clearTimeout(revealTimer);
            const cl = document.body.classList;
            for (let i = 1; i <= REVEAL_STEPS; i++) cl.remove('reveal-' + i);
            cl.remove('revealing');
            cl.toggle('tab-hidden', hidden);
            if (hidden || !staged) return;
            Dbg.ev('reveal-1');
            let step = 1;
            cl.add('revealing', 'reveal-1');
            const next = () => {
                cl.remove('reveal-' + step);
                if (++step > REVEAL_STEPS) {
                    Dbg.ev('reveal 全部顯示');
                    revealTimer = setTimeout(() => cl.remove('revealing'), REVEAL_FADE);
                    return;
                }
                cl.add('reveal-' + step);
                Dbg.ev('reveal-' + step);
                revealTimer = setTimeout(next, REVEAL_GAP);
            };
            revealTimer = setTimeout(next, REVEAL_GAP);
        };
        setTabHidden(document.hidden, false); // 剛載入頁面時不需要分階段
        document.addEventListener('visibilitychange', () => setTabHidden(document.hidden, true));
        I18n.applyDom();
        const [cfg, topo] = await Promise.all([fetchJSON('markets.json'), d3.json(TOPO_URL)]);
        localizeCfg(cfg);
        state.cfg = cfg;
        state.maps = cfg.items.filter((i) => i.type === 'map').sort((a, b) => a.w - b.w);
        state.topics = cfg.topics || [];
        state.landmarks = cfg.landmarks || [];
        cfg.items.forEach((i) => (state.bySym[i.s] = i));
        // 同國其他指數（type "sub"，of 指向主指數）併成一組，主指數排第一個
        state.maps.forEach((m) => (m.group = [m, ...cfg.items.filter((i) => i.type === 'sub' && i.of === m.s)]));
        // 手機全球檢視的合併版：上證的旗幟連同恒生的指數一起列出
        state.maps.forEach(
            (m) => (m.group10 = m.merge10 && state.bySym[m.merge10] ? [...m.group, ...state.bySym[m.merge10].group] : null),
        );
        state.maps.forEach((m) => (state.byId[pad3(m.id)] = m));
        state.countries = topojson.feature(topo, topo.objects.countries).features;
        await Promise.all([loadQuotes(), loadTwTop(), loadTops(), loadEcon(), loadFng()]);

        // 預設從「全球」開始；開啟 autoRegionOn() 時改選「現在正在開盤」的區域（都休市就選最快開盤的）。
        // 沒開自動選區域的話，改用使用者上次手動選的篩選（存在 localStorage，點篩選列時會存），
        // 重新整理或下次打開都要維持上次選的，不是每次都跳回全球；都沒存過才回退到全球
        // 圖層也還原上次的（冒險 / 全球市場）；舊版把「遊戲」存成篩選的，視為冒險
        const legacyGame = store.get('activeRegion', 'all') === 'game';
        let layer = store.get('layer', legacyGame ? 'adventure' : 'stocks');
        if (!LAYERS.some((l) => l.k === layer && l.ready)) layer = 'stocks';
        state.activeRegion = marketRegion();
        // 網址加上 #fx、#geo、#asia… 可以直接開在指定的篩選（全球市場）；#adventure 直接開冒險
        const hash = location.hash.slice(1);
        if (TOPICS[hash] || ['all', 'asia', 'americas', 'europe', 'mea'].includes(hash)) {
            state.activeRegion = hash;
            layer = 'stocks';
        } else if (hash === 'adventure') layer = 'adventure';
        else if (hash === 'picks') layer = 'picks';
        else if (hash === 'balance') layer = 'balance';
        if (layer === 'adventure') state.activeRegion = 'game';
        else if (isPicksLayer(layer)) state.activeRegion = PICKS_REGION;

        await folk25Ready(); // 小人圖形通常早就下載完了；網路慢時才會在這裡等
        buildSvg();
        buildRail();
        setLayer(layer);
        buildChips();
        layoutGeometry();
        updateChips();
        applyRegion(false);
        checkMapSnap(); // 視角定好了：上次的地形快照對得上就留著，等地形畫好再淡出
        renderHud();
        scheduleLayout();
        initDisasters();
        initDice();
        initGeoScenes();
        $('#loading').classList.add('gone');
        const switched = window.Profiles?.takeSwitched();
        if (switched) toast($t('已切換至「{name}」', { name: Profiles.label(switched) }));
        // 載入完成後才顯示手機版設定按鈕（避免在載入動畫下方露出）
        $('#btnSet').style.display = 'flex';
        startWalk();

        $('#sheet').addEventListener('click', onSheetClick);
        // 手機版設定整頁開著時，導覽列高亮「設定」而不是目前的圖層（和其它導覽頁一致）
        const syncRailOn = () => {
            const sh = $('#sheet');
            const setOpen = !sh.hidden && sh.classList.contains('page-sheet') && !desktopMQ.matches;
            $('#btnSet').classList.toggle('on', setOpen);
            $('#btnSet').setAttribute('aria-pressed', setOpen);
            document.querySelectorAll('#layers .rl').forEach((b) => {
                const on = !setOpen && b.dataset.k === state.layer;
                b.classList.toggle('on', on);
                b.setAttribute('aria-pressed', on);
            });
        };
        new MutationObserver(syncRailOn).observe($('#sheet'), { attributes: true, attributeFilter: ['hidden', 'class'] });
        desktopMQ.addEventListener('change', syncRailOn);
        $('#btnSet').addEventListener('click', () =>
            navTransition('settings', () => {
                profUi = {}; // 上次沒按確定 / 取消就關掉的行內編輯不要留著
                acctUi = {};
                openSettings();
            }),
        );
        // 登入 / 登出 / 會員等級變了（含其它分頁）：設定開著就重畫會員卡
        window.addEventListener('stockv:auth', () => {
            if (!settingsOpen()) return;
            if (!Auth.isLoggedIn()) acctUi.switching = false;
            openSettings();
        });
        // 全球市場（電腦版）熱鍵：直接點篩選列上有 data-hk 的按鈕，行為與滑鼠點擊相同。用 e.code，不受輸入法 / 大小寫影響
        document.addEventListener('keydown', (e) => {
            if (state.layer !== 'stocks' || !desktopMQ.matches || e.defaultPrevented || e.isComposing || e.repeat) return;
            if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
            if (e.target.closest('input,textarea,select,[contenteditable]')) return;
            if (document.querySelector('.pk-dlg,.ikx-ov,#sheet:not([hidden])')) return; // 對話框 / 詳情卡 / 設定開著時不處理
            const m = /^(?:Digit|Numpad|Key)([0-9A-Z])$/.exec(e.code);
            if (!m) return;
            const b = document.querySelector(`#chips [data-hk="${m[1]}"]`);
            if (!b || !b.offsetParent) return; // offsetParent 為 null = 被 CSS 隱藏
            e.preventDefault();
            b.click();
        });
        // Esc：關掉詳情卡
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                $('#sheet').hidden = true;
                clearHighlight();
            }
        });

        let rt = 0;
        if (window.ResizeObserver) {
            new ResizeObserver(() => {
                clearTimeout(rt);
                rt = setTimeout(() => {
                    const st = $('#stage');
                    if (st.clientWidth === W && st.clientHeight === H) return;
                    layoutGeometry();
                    applyRegion(false);
                    scheduleLayout();
                }, 120);
            }).observe($('#stage'));
        }

        // 手機版：篩選列緊貼在概況卡下面，概況卡實際多高就留多高（見 style.css 的 --hud-h）
        if (window.ResizeObserver) {
            let hudH = 0;
            new ResizeObserver(() => {
                const hh = Math.ceil($('#hud').getBoundingClientRect().height);
                if (!hh || hh === hudH) return;
                hudH = hh;
                document.documentElement.style.setProperty('--hud-h', `${hh}px`);
                // 概況卡變高 / 變矮（例如全球市場 ↔ 冒險換了內容）只影響視角的上方邊距（overlayInsets）與旗幟避讓，
                // 投影、畫布尺寸、國界路徑都和它無關。#stage 尺寸沒變就不要重建幾何：
                // layoutGeometry 會清空國界路徑快取並重算全部國家（實測切換圖層時約 250ms）、清掉地形畫布要整張重畫
                const st = $('#stage');
                if (st.clientWidth !== W || st.clientHeight !== H) layoutGeometry();
                applyRegion(false);
                scheduleLayout();
            }).observe($('#hud'), { box: 'border-box' });
        }

        // 報價更新同一時間只跑一個；切回分頁時距離上次更新不到 QUOTE_MIN_GAP 就不重抓。
        // 除錯紀錄裡連續快速切 tab 時，同時有 8 個更新在跑，每個都會重畫整張地圖、播一次數字動畫
        const QUOTE_MIN_GAP = 15000;
        let quoteBusy = false,
            quoteAt = performance.now();
        async function refreshQuotes(tag) {
            if (quoteBusy) return;
            quoteBusy = true;
            try {
                const old = state.quotes;
                Dbg.ev(tag + '報價：下載');
                await Promise.all([loadQuotes(), loadTwTop(), loadTops(), loadEcon(), loadFng()]);
                Dbg.ev(tag + '報價：套用');
                animateQuotes(old);
                tick();
                Dbg.ev(tag + '報價：完成');
            } finally {
                quoteAt = performance.now();
                quoteBusy = false;
            }
        }
        setInterval(() => refreshQuotes('每分鐘'), 60000);
        setInterval(() => {
            Dbg.ev('每 30 秒 tick：開始');
            tick();
            Dbg.ev('每 30 秒 tick：完成');
        }, 30000);
        // 多指數旗幟每 4 秒換下一個指數（只在有輪播的旗幟時才重排）
        setInterval(() => {
            if (document.hidden) return;
            state.rot++;
            if (!gBub.select('.dots:not([style*="none"])').empty()) scheduleLayout();
        }, 4000);
        document.addEventListener('visibilitychange', async () => {
            if (!document.hidden) {
                // 先等圖層分階段顯示完（約 REVEAL_STEPS * REVEAL_GAP 毫秒）再更新報價，兩件事不要撞在同一時間
                await new Promise((r) => setTimeout(r, REVEAL_STEPS * REVEAL_GAP + REVEAL_FADE));
                if (document.hidden) return; // 等的期間又切走了，下次切回來會再更新
                if (performance.now() - quoteAt < QUOTE_MIN_GAP) return; // 剛更新過（快速來回切 tab）
                await refreshQuotes('切回分頁');
            }
        });
    }

    init().catch((e) => {
        console.error(e);
        const l = $('#loading');
        if (l)
            l.innerHTML =
                '<div class="spin">😵</div><p>' +
                (window.I18n ? I18n.t('地圖載入失敗，請檢查網路後重新整理') : '地圖載入失敗，請檢查網路後重新整理') +
                '</p>';
    });
})();
