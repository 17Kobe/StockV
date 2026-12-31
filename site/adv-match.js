/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 冒險：拼拼樂（三消堆疊小遊戲，玩法同蝦皮拼拼樂 / 羊了個羊）
 *
 * 桌上有好幾層方塊互相疊著，只有沒被上層壓住的方塊能點。點了會飛進下方的格子（7 格），
 * 同一種湊滿 3 個就消掉；桌上全部消完過關，格子塞滿 7 個還湊不出 3 個就失敗。
 * 道具各一次：移出（格子最前面 3 個移到上方暫放區，之後還能點回來）、復原（最後放進格子的那個放回原位）、洗牌（桌上方塊重新分配圖案）。
 *
 * 一定解得開：先依「隨機挑一個沒被壓住的方塊拿走」排出一個拿取順序，再沿著這個順序分配圖案，
 * 同時進行中的圖案最多 maxOpen 種（格子最多同時放 2×maxOpen 個），照這個順序玩不會塞滿格子。
 *
 * 用法：AdvMatch.start({ id, name, flag, stage, coins, card, onWin, onClose })
 *   card：第一次過這關才有 { name, img }（過關畫面秀出拿到的明信片）；onWin 過關時呼叫一次（發獎勵），onClose(won) 關掉遊戲時呼叫
 */
(function () {
    'use strict';
    const $t = I18n.t;
    const COLS = 7, // 桌面寬 7 個方塊、高 6～8 個方塊（看畫面高度）；上層方塊可以錯開半格
        ROWS_MAX = 8,
        ROWS_MIN = 6,
        TRAY = 7,
        RATIO = 1.12, // 方塊高 / 寬
        STACK_Z = 50; // 下方兩疊牌的層級從這裡起算，一定蓋在桌面方塊上（兩者不重疊，只是排序用）
    // 方塊圖案：仿蝦皮拼拼樂的卡通圖示。圖是 Microsoft Fluent Emoji 的 Color 版（MIT 授權，網站「關於」已標註），
    // 事先畫成 144px 的 webp、外圍加一圈深咖啡色粗外框與淡淡的影子（不用 CSS filter 描邊：方塊多時手機會卡），存在 assets/tiles/<名稱>.webp。
    // 每一局：國旗 → 該國特色（食物、動物、代表物）→ 不夠再用通用小物補
    const POOL = ['red-apple', 'doughnut', 'balloon', 'teddy-bear', 'backpack', 'camera', 'luggage', 'soft-ice-cream', 'guitar', 'watermelon', 'anchor', 'sunflower', 'shortcake', 'bicycle', 'strawberry', 'wrapped-gift', 'headphone', 'lipstick', 'video-game', 'ticket', 'kite', 'cherries', 'lollipop', 'cupcake', 'rocket', 'umbrella', 'alarm-clock', 'light-bulb'];
    const LOCAL = {
        tw: ['bubble-tea', 'pineapple', 'red-paper-lantern', 'dumpling', 'teacup-without-handle', 'mango', 'mountain-railway', 'hot-springs'],
        jp: ['sushi', 'rice-ball', 'dango', 'japanese-dolls', 'cherry-blossom', 'mount-fuji', 'shinto-shrine', 'japanese-castle', 'bento-box', 'carp-streamer'],
        kr: ['steaming-bowl', 'chopsticks', 'cooked-rice', 'microphone', 'rice-cracker', 'oden', 'fish-cake-with-swirl', 'ferris-wheel'],
        us: ['hamburger', 'hot-dog', 'american-football', 'french-fries', 'statue-of-liberty', 'baseball', 'popcorn', 'eagle'],
        fr: ['croissant', 'baguette-bread', 'cheese-wedge', 'wine-glass', 'artist-palette', 'rooster', 'rose', 'ribbon'],
        it: ['pizza', 'spaghetti', 'motor-scooter', 'grapes', 'wine-glass', 'classical-building', 'soft-ice-cream', 'cheese-wedge'],
        cn: ['dumpling', 'panda', 'red-envelope', 'red-paper-lantern', 'fortune-cookie', 'takeout-box', 'dragon-face', 'chopsticks'],
        th: ['elephant', 'mango', 'hot-pepper', 'coconut', 'fried-shrimp', 'lotus', 'banana', 'hindu-temple'],
        gb: ['crown', 'teapot', 'hot-beverage', 'closed-umbrella', 'bus', 'top-hat', 'tumbler-glass', 'rose'],
        au: ['kangaroo', 'koala', 'shark', 'water-wave', 'sun', 'boomerang', 'tropical-fish', 'crocodile'],
        br: ['soccer-ball', 'parrot', 'coconut', 'performing-arts', 'banana', 'hot-beverage', 'monkey', 'pineapple'],
        es: ['shallow-pan-of-food', 'ox', 'tangerine', 'guitar', 'sun', 'olive', 'shrimp', 'grapes'],
        de: ['pretzel', 'beer-mug', 'castle', 'hot-dog', 'automobile', 'christmas-tree', 'teddy-bear', 'soccer-ball'],
        sg: ['lion', 'hibiscus', 'steaming-bowl', 'crab', 'deciduous-tree', 'ferris-wheel', 'fried-shrimp'],
        in: ['curry-rice', 'tiger', 'diya-lamp', 'elephant', 'lotus', 'flatbread', 'peacock', 'hindu-temple'],
        ca: ['maple-leaf', 'ice-hockey', 'moose', 'pancakes', 'beaver', 'snowflake', 'canoe', 'bear'],
        tr: ['hot-beverage', 'nazar-amulet', 'stuffed-flatbread', 'balloon', 'teacup-without-handle', 'mosque', 'tulip', 'cat'],
        nz: ['kiwi-fruit', 'ewe', 'rugby-football', 'snow-capped-mountain', 'water-wave', 'bird', 'fish', 'sailboat'],
        hk: ['moon-cake', 'ferry', 'dumpling', 'tram-car', 'fortune-cookie', 'night-with-stars', 'teacup-without-handle'],
        mx: ['taco', 'hot-pepper', 'cactus', 'pinata', 'burrito', 'avocado', 'guitar', 'skull'],
        ch: ['cheese-wedge', 'chocolate-bar', 'watch', 'snow-capped-mountain', 'cow-face', 'skis', 'bell', 'mountain-railway'],
        id: ['volcano', 'desert-island', 'lizard', 'cooked-rice', 'coconut', 'orangutan', 'hibiscus', 'tropical-fish'],
        nl: ['tulip', 'cheese-wedge', 'bicycle', 'cow', 'blossom', 'canoe', 'rabbit'],
        za: ['zebra', 'rhinoceros', 'lion', 'penguin', 'gem-stone', 'giraffe', 'sun', 'leopard'],
        my: ['palm-tree', 'monkey', 'oden', 'hibiscus', 'coconut', 'banana', 'crab', 'orangutan'],
        se: ['deer', 'snowflake', 'blueberries', 'canoe', 'ice-hockey', 'fish', 'candle', 'moose'],
        sa: ['camel', 'palm-tree', 'mosque', 'desert', 'hot-beverage', 'sun', 'kaaba'],
        ar: ['cut-of-meat', 'penguin', 'soccer-ball', 'mate', 'horse', 'snow-capped-mountain', 'wine-glass', 'guitar'],
        cl: ['wine-glass', 'moai', 'volcano', 'penguin', 'hot-pepper', 'snow-capped-mountain', 'grapes', 'llama'],
        vn: ['steaming-bowl', 'motor-scooter', 'hot-beverage', 'cooked-rice', 'lotus', 'sailboat', 'dragon-face'],
        ph: ['mango', 'desert-island', 'tropical-fish', 'coconut', 'banana', 'volcano', 'sailboat'],
        ru: ['bear', 'nesting-dolls', 'snowflake', 'locomotive', 'ice-skate', 'ballet-shoes', 'rocket', 'mushroom'],
        fi: ['deer', 'snowman', 'blueberries', 'snowflake', 'christmas-tree', 'fish', 'moose', 'candle'],
        lk: ['teacup-without-handle', 'elephant', 'monkey', 'water-wave', 'coconut', 'curry-rice', 'peacock', 'leopard'],
        kh: ['elephant', 'cooked-rice', 'fish', 'sunrise', 'lotus', 'hindu-temple', 'monkey', 'mango'],
        cu: ['automobile', 'trumpet', 'palm-tree', 'tropical-drink', 'maracas', 'banana', 'sailboat', 'sun'],
        co: ['hot-beverage', 'hibiscus', 'parrot', 'banana', 'performing-arts', 'avocado', 'gem-stone', 'sloth'],
        ie: ['shamrock', 'ewe', 'beer-mug', 'rainbow', 'castle', 'violin', 'four-leaf-clover', 'potato'],
        cz: ['beer-mug', 'castle', 'mantelpiece-clock', 'performing-arts', 'mushroom', 'crown', 'dumpling', 'teddy-bear'],
        is: ['volcano', 'horse', 'spouting-whale', 'hot-springs', 'ice', 'snowflake', 'fish', 'snow-capped-mountain'],
        np: ['snow-capped-mountain', 'goat', 'dumpling', 'tiger', 'hindu-temple', 'kite', 'mountain'],
        ke: ['giraffe', 'lion', 'zebra', 'hot-beverage', 'elephant', 'hippopotamus', 'sun', 'rhinoceros'],
        ma: ['camel', 'desert', 'teapot', 'palm-tree', 'falafel', 'tangerine', 'mosque', 'scorpion'],
        no: ['fish', 'sailboat', 'snow-capped-mountain', 'snowflake', 'deer', 'skis', 'spouting-whale', 'snowman'],
        pt: ['fish', 'tram-car', 'wine-glass', 'rooster', 'anchor', 'custard', 'sailboat', 'lemon'],
        at: ['violin', 'snow-capped-mountain', 'shortcake', 'skis', 'castle', 'musical-keyboard', 'chocolate-bar'],
        ae: ['camel', 'cityscape', 'palm-tree', 'gem-stone', 'desert', 'racing-car', 'crown'],
        pe: ['llama', 'snow-capped-mountain', 'ear-of-corn', 'eagle', 'potato', 'hot-pepper', 'guitar', 'mountain'],
        gr: ['classical-building', 'olive', 'sailboat', 'octopus', 'amphora', 'sun', 'grapes', 'water-wave'],
        eg: ['camel', 'amphora', 'scorpion', 'palm-tree', 'desert', 'crocodile', 'sun', 'cat'],
    };
    const tileSrc = (k) => `assets/tiles/${k}.webp`;
    const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
    const sfx = (n, a) => window.Sfx && Sfx.play(n, a);
    const rnd = (n) => Math.floor(Math.random() * n);
    const shuffle = (a) => {
        for (let i = a.length - 1; i > 0; i--) {
            const j = rnd(i + 1);
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    };
    // b 壓住 a：b 比較高層，而且兩塊有重疊（座標單位是半個方塊）
    const covers = (b, a) => b.z > a.z && Math.abs(b.x - a.x) < 1.9 && Math.abs(b.y - a.y) < 1.9;

    /* ---------- 產生關卡 ---------- */
    // 難度（第 n 關）：層數、圖案種類、方塊數、拿取順序裡「另開新圖案」的機率（越高越容易塞滿格子）。
    // 用模擬玩家估過（不用道具、只看得到最上層）：第 1 關約 3～4 成過關，之後每關遞減；真人看得到下層、還有三種道具，過關率會高一些
    const DIFF = (n) => ({
        layers: Math.min(8, 3 + n),
        nTypes: Math.min(14, 8 + n),
        target: Math.min(120, 54 + 8 * n),
        pOpen: Math.min(0.82, 0.74 + 0.02 * n),
    });
    // rows：桌面高幾個方塊。手機畫面矮（瀏覽器上下工具列吃掉高度）時少排幾列、改多疊幾層，方塊總數不變，方塊才放得大
    function genLevel(n, cid, ROWS = ROWS_MAX) {
        const d = DIFF(n),
            { nTypes, target, pOpen } = d,
            layers = Math.min(12, Math.round((d.layers * ROWS_MAX) / ROWS)),
            maxOpen = 3; // 照拿取順序玩時格子最多 6 個，保證解得開
        let tiles = [],
            lastOff = null;
        const OFFS = [
            [0, 0],
            [1, 1],
            [1, 0],
            [0, 1],
        ];
        const h = n >= 2 ? Math.min(7, n + 2) : 0; // 下方每疊幾張
        // 疊到預定層數；方塊還不夠（列數少的時候）就再多疊幾層，難度才不會掉
        for (let l = 0; l < layers || (tiles.length + 2 * h < target && l < 14); l++) {
            const choices = OFFS.filter((o) => o !== lastOff);
            const off = l === 0 ? OFFS[0] : choices[rnd(choices.length)];
            const cols = COLS - off[0],
                rows = ROWS - off[1];
            const dens = l === 0 ? 0.7 : Math.max(0.4, 0.7 - l * 0.05);
            const cur = [];
            for (let r = 0; r < rows; r++)
                for (let c = 0; c < Math.ceil(cols / 2); c++) {
                    if (Math.random() > dens) continue;
                    // 左右對稱：看起來比較像排好的關卡
                    for (const cc of new Set([c, cols - 1 - c])) {
                        const t = { x: off[0] + cc * 2, y: off[1] + r * 2, z: l };
                        if (l > 0 && !tiles.some((q) => Math.abs(q.x - t.x) < 2 && Math.abs(q.y - t.y) < 2)) continue; // 下面（任一層）要有東西撐著
                        cur.push(t);
                    }
                }
            tiles.push(...cur);
            lastOff = off;
        }
        // 第 2 關起，桌面下方左右兩邊各一疊牌（一次只看得到最上面那張）；兩疊中間空出來放「移出」的暫放區，不另佔一列
        const stacks = [];
        if (h) for (const x of [0, COLS * 2 - 2]) for (let i = 0; i < h; i++) stacks.push({ x, y: (h - 1 - i) * 0.24, z: STACK_Z + i, stack: true });
        // 太多就隨機拿掉「上面沒壓東西」的方塊（哪一層都可以），層次才保得住；再湊成 3 的倍數
        const trim = (want) => {
            while (tiles.length + stacks.length > want && tiles.length) {
                const top = tiles.filter((t) => !tiles.some((o) => covers(o, t)));
                tiles.splice(tiles.indexOf(top[rnd(top.length)]), 1);
            }
        };
        trim(target);
        trim(tiles.length + stacks.length - ((tiles.length + stacks.length) % 3));
        // 桌面只算實際有方塊的列：上面空的列往上收、牌疊接在最後一列下面，畫面高度省下來給方塊放大（手機最有感）
        const minY = tiles.length ? Math.min(...tiles.map((t) => t.y)) : 0,
            maxY = tiles.length ? Math.max(...tiles.map((t) => t.y)) - minY + 2 : 0;
        tiles.forEach((t) => (t.y -= minY));
        stacks.forEach((t) => (t.y += maxY + 0.7));
        tiles = tiles.concat(stacks);
        // 拿取順序：每次隨機拿一個沒被壓住的
        const rem = tiles.slice(),
            order = [];
        while (rem.length) {
            const free = rem.filter((t) => !rem.some((o) => covers(o, t)));
            const t = free[rnd(free.length)];
            order.push(t);
            rem.splice(rem.indexOf(t), 1);
        }
        // 圖案：國旗 + 各國特色 + 通用小物，取 nTypes 種
        // 圖案：國旗 → 該國特色 → 通用小物，取 nTypes 種
        const local = [...new Set(LOCAL[cid] || [])];
        const kinds = [
            { flag: true },
            ...shuffle(local.slice()).map((k) => ({ img: tileSrc(k) })),
            ...shuffle(POOL.filter((k) => !local.includes(k))).map((k) => ({ img: tileSrc(k) })),
        ].slice(0, nTypes);
        const kindOrder = shuffle(kinds.map((_, i) => i));
        let next = 0;
        const open = [];
        order.forEach((t, i) => {
            const R = order.length - i,
                need = open.reduce((s, g) => s + g.left, 0);
            let g;
            if (!open.length || (open.length < maxOpen && R > need && Math.random() < pOpen)) {
                g = { type: kindOrder[next++ % kindOrder.length], left: 3 };
                open.push(g);
            } else g = open[rnd(open.length)];
            t.type = g.type;
            if (--g.left === 0) open.splice(open.indexOf(g), 1);
        });
        tiles.forEach((t, i) => {
            t.id = i;
            t.at = 'board';
        });
        return { tiles, kinds, rowsH: h ? maxY + 0.7 + 2 + 0.24 * (h - 1) : maxY, stackY: h ? maxY + 0.7 : 0 };
    }

    /* ---------- 畫面 ---------- */
    let G = null; // 目前這一局
    let root = null;
    // 道具圖示（仿蝦皮拼拼樂）：白色粗胖圖形 + 深綠粗外框 + 一點黃色點綴，放在有光澤的綠色方鈕上
    const TOOLS = [
        // 移出：三塊方塊，中間那塊被往上拿起來，上面一個往上的箭頭
        ['out', '移出', '<svg viewBox="0 0 32 32">' +
            '<rect x="2.5" y="18.5" width="8.5" height="10" rx="2.2" fill="#fff" stroke="#2f5a10" stroke-width="2.2"/>' +
            '<rect x="21" y="18.5" width="8.5" height="10" rx="2.2" fill="#fff" stroke="#2f5a10" stroke-width="2.2"/>' +
            '<rect x="11.5" y="11.5" width="9" height="10.5" rx="2.2" fill="#ffd24a" stroke="#2f5a10" stroke-width="2.2"/>' +
            '<path d="M14.2 15.2h3.6" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>' +
            '<path d="M16 1.4l7.2 7h-4.2v2.6h-6V8.4H8.8z" fill="#fff" stroke="#2f5a10" stroke-width="2.2" stroke-linejoin="round"/></svg>'],
        // 復原：一條粗粗的彎箭頭，往左回轉
        ['undo', '復原', '<svg viewBox="0 0 32 32">' +
            '<path d="M24.5 26a9 9 0 0 0-9-15.5H11" fill="none" stroke="#2f5a10" stroke-width="8" stroke-linecap="round"/>' +
            '<path d="M24.5 26a9 9 0 0 0-9-15.5H11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>' +
            '<path d="M3 10.5L12 3.5v14z" fill="#fff" stroke="#2f5a10" stroke-width="2.2" stroke-linejoin="round"/>' +
            '<circle cx="24.5" cy="26" r="1.2" fill="#ffd24a"/></svg>'],
        // 洗牌：兩條交叉的粗箭頭
        ['shuffle', '洗牌', '<svg viewBox="0 0 32 32">' +
            '<path d="M4 23h4.5c5 0 8-14 13-14h1.5" fill="none" stroke="#2f5a10" stroke-width="7.6" stroke-linecap="round"/>' +
            '<path d="M4 9h4.5c5 0 8 14 13 14h1.5" fill="none" stroke="#2f5a10" stroke-width="7.6" stroke-linecap="round"/>' +
            '<path d="M4 9h4.5c5 0 8 14 13 14h1.5" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/>' +
            '<path d="M4 23h4.5c5 0 8-14 13-14h1.5" fill="none" stroke="#ffd24a" stroke-width="3.6" stroke-linecap="round"/>' +
            '<path d="M22 3.2L30 9l-8 5.8z" fill="#ffd24a" stroke="#2f5a10" stroke-width="2.1" stroke-linejoin="round"/>' +
            '<path d="M22 17.2L30 23l-8 5.8z" fill="#fff" stroke="#2f5a10" stroke-width="2.1" stroke-linejoin="round"/></svg>'],
    ];

    function build() {
        root = document.createElement('div');
        root.id = 'advgame';
        root.hidden = true;
        // 外層 #advgame 是遮罩（手機版整頁、電腦版半透明蓋住地圖），裡面的 .mg-win 才是遊戲視窗
        root.innerHTML =
            '<div class="mg-win" role="dialog" aria-modal="true">' +
            `<div class="mg-top"><button class="mg-back" data-mg="quit" aria-label="${esc($t('離開'))}">` +
            '<svg viewBox="0 0 24 24"><path d="M14.5 4L6.5 12l8 8 2.4-2.4L11.3 12l5.6-5.6z" fill="#fff"/></svg></button>' +
            '<div class="mg-plate"><i class="mg-rope l"></i><i class="mg-rope r"></i><i class="mg-dots"><b></b><b></b><b></b></i><span class="mg-title"></span></div>' +
            '<div class="mg-side"><button class="adv-lives" data-adv-lives></button><span class="mg-left"></span></div></div>' +
            '<div class="mg-play"><div class="mg-out"></div><div class="mg-tray"></div></div>' +
            `<div class="mg-tools">${TOOLS.map(([k, label, svg]) => `<button class="mg-tool" data-mg="${k}" aria-label="${esc($t(label))}"><b class="ic">${svg}</b><i>1</i><span>${esc($t(label))}</span></button>`).join('')}</div>` +
            '<div class="mg-modal" hidden></div></div>';
        document.body.appendChild(root);
        root.addEventListener('click', onClick);
        // 長按方塊會開始選字（放大鏡）或跳出圖片選單：CSS 的 user-select 是第一道，這裡是保險
        root.addEventListener('selectstart', (e) => e.preventDefault());
        root.addEventListener('contextmenu', (e) => e.preventDefault());
        window.addEventListener('resize', () => G && layout());
        window.addEventListener('keydown', (e) => {
            if (G && !root.hidden && e.key === 'Escape') askQuit();
        });
    }

    // 方塊上的圖：國旗、地圖圖示或 emoji
    const face = (k) =>
        k.flag ? `<img class="fl" src="${esc(G.opts.flag)}" alt="">` : `<img class="ic" src="${esc(k.img)}" alt="" draggable="false">`;
    // 方塊單位大小（半個方塊寬）：寬度受格子 7 格限制，高度受桌面列數 + 暫放區 + 格子限制。
    // 有牌疊時暫放區和牌疊同一列，不用另外留一列
    function unitFor(pw, ph, rowsH, stack) {
        const uw = (pw - 18) / (COLS * 2 + 1),
            uh = (ph - 30) / (rowsH * RATIO + (stack ? 3.16 : 5.88));
        return { uw, uh, u: Math.max(8, Math.min(uw, uh)) };
    }
    // 從 8 列往下試，挑「方塊不會被高度壓小」的最多列數；都壓得到就用最少的 6 列
    function fitRows(n) {
        const play = root.querySelector('.mg-play'),
            pw = play.clientWidth,
            ph = play.clientHeight,
            stack = n >= 2,
            extra = stack ? 0.7 + 2 + 0.24 * (Math.min(7, n + 2) - 1) : 0;
        if (!pw || !ph) return ROWS_MAX;
        for (let r = ROWS_MAX; r > ROWS_MIN; r--) {
            const { uw, uh } = unitFor(pw, ph, r * 2 + extra, stack);
            if (uh >= uw * 0.97) return r;
        }
        return ROWS_MIN;
    }
    function start(opts) {
        if (!root) build();
        root.querySelector('.mg-modal').hidden = true;
        root.hidden = false; // 先顯示才量得到遊戲區大小（決定桌面排幾列）
        G = {
            opts,
            ...genLevel(opts.stage, opts.id, fitRows(opts.stage)),
            tray: [], // 格子裡的方塊（依序）
            out: [], // 移出暫放區
            last: null, // 最後一次放進格子的方塊（復原用）
            tools: { out: 1, undo: 1, shuffle: 1 },
            over: false,
            won: false,
        };
        const play = root.querySelector('.mg-play');
        play.querySelectorAll('.mg-t').forEach((e) => e.remove());
        for (const t of G.tiles) {
            const b = document.createElement('button');
            b.className = 'mg-t in';
            b.dataset.id = t.id;
            b.innerHTML = face(G.kinds[t.type]);
            b.style.animationDelay = `${Math.round(t.z * 70 + Math.random() * 160)}ms`;
            t.el = b;
            play.appendChild(b);
        }
        root.querySelector('.mg-title').textContent = `${opts.name} · ${$t('第 {n} 關', { n: opts.stage })}`;
        if (window.Adventure) Adventure.renderLives();
        document.documentElement.classList.add('mg-on');
        requestAnimationFrame(() => root.classList.add('show'));
        layout();
        setTimeout(() => G && G.tiles.forEach((t) => t.el.classList.remove('in')), 1300);
    }

    // 依畫面大小算方塊尺寸，把每一塊放到該在的位置（桌面 / 暫放區 / 格子）
    function layout() {
        const play = root.querySelector('.mg-play'),
            pw = play.clientWidth,
            ph = play.clientHeight;
        // 寬：桌面 7 塊、格子 7 塊加邊框（格子約 7.5 塊寬 + 兩側木框 8px，剛好塞滿）；高：桌面 + 暫放區（1 塊高，有牌疊時和牌疊同列）+ 格子（1.3 塊高）
        const stack = !!G.stackY,
            { u } = unitFor(pw, ph, G.rowsH, stack);
        const tw = 2 * u,
            th = tw * RATIO,
            uh = u * RATIO;
        play.style.setProperty('--tw', `${tw}px`);
        play.style.setProperty('--th', `${th}px`);
        const bw = COLS * tw,
            bx = (pw - bw) / 2,
            gap = Math.max(2, tw * 0.06),
            trayW = TRAY * tw + (TRAY + 1) * gap,
            trayH = th + gap * 2 + tw * 0.12,
            trayX = (pw - trayW) / 2,
            trayY = ph - trayH - 12, // 格子木框往外凸 8px：底下留空間
            boardH = G.rowsH * uh,
            // 暫放區（虛線框）和格子之間留明顯的距離；有牌疊時暫放區放在兩疊中間（和最上面那張對齊）
            by = Math.max(4, (trayY - 14 - tw * 0.22 - (stack ? 0 : th + gap * 4) - boardH) / 2),
            outY = stack ? by + G.stackY * uh : trayY - 14 - th - gap * 2 - tw * 0.22;
        const tray = root.querySelector('.mg-tray');
        Object.assign(tray.style, { left: `${trayX}px`, top: `${trayY}px`, width: `${trayW}px`, height: `${trayH}px` });
        // 7 個格位：每一格一個凹槽，看得出總共幾格、還剩幾格
        if (tray.children.length !== TRAY) tray.innerHTML = Array.from({ length: TRAY }, () => '<i class="mg-slot"></i>').join('');
        [...tray.children].forEach((e, i) =>
            Object.assign(e.style, { left: `${gap + i * (tw + gap) - 1}px`, top: `${gap - 1}px`, width: `${tw + 2}px`, height: `${th + 2}px` }),
        );
        const out = root.querySelector('.mg-out');
        Object.assign(out.style, { left: `${(pw - 3 * tw - 4 * gap) / 2}px`, top: `${outY - gap}px`, width: `${3 * tw + 4 * gap}px`, height: `${th + gap * 2}px` });
        G.slot = (i) => [trayX + gap + i * (tw + gap), trayY + gap];
        G.outSlot = (i) => [(pw - 3 * tw - 4 * gap) / 2 + gap + i * (tw + gap), outY];
        G.boardXY = (t) => [bx + t.x * u, by + t.y * uh];
        render();
    }

    const boardTiles = () => G.tiles.filter((t) => t.at === 'board');
    function isFree(t) {
        if (t.at === 'out') return true;
        if (t.at !== 'board') return false;
        return !G.tiles.some((o) => o.at === 'board' && covers(o, t));
    }
    function place(t, x, y, z) {
        t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        t.el.style.zIndex = z;
    }
    function render() {
        for (const t of G.tiles) {
            if (t.at === 'gone') continue;
            if (t.at === 'board') {
                const [x, y] = G.boardXY(t);
                place(t, x, y, t.z * 20 + Math.round(t.y));
                const free = isFree(t);
                t.el.classList.toggle('dim', !free);
                t.el.disabled = !free;
            }
        }
        G.out.forEach((t, i) => {
            const [x, y] = G.outSlot(i);
            place(t, x, y, 900);
            t.el.classList.remove('dim');
            t.el.disabled = false;
        });
        G.tray.forEach((t, i) => {
            const [x, y] = G.slot(i);
            place(t, x, y, 1000 + i);
            t.el.classList.remove('dim');
            t.el.disabled = true;
        });
        const left = G.tiles.filter((t) => t.at !== 'gone').length;
        // 右上角：小方塊圖示 + 「剩 N 個方塊」（只寫「剩 N 塊」容易被看成錢）
        const lt = $t('剩 {n} 個方塊', { n: left }),
            lf = root.querySelector('.mg-left');
        if (lf._t !== lt) {
            lf._t = lt;
            lf.innerHTML = `<i class="mg-left-ic" aria-hidden="true"></i>${esc(lt)}`;
        }
        for (const b of root.querySelectorAll('.mg-tool')) {
            const k = b.dataset.mg,
                n = G.tools[k];
            const usable = n > 0 && !G.over && (k === 'out' ? G.tray.length > 0 && !G.out.length : k === 'undo' ? !!G.last && G.last.t.at === 'tray' : boardTiles().length > 1);
            b.disabled = !usable;
            b.querySelector('i').textContent = n;
        }
    }

    // 點方塊：放進格子，插在同圖案的旁邊；湊滿 3 個就消掉
    function pick(t) {
        if (G.over || !isFree(t)) return;
        if (t.at === 'out') G.out.splice(G.out.indexOf(t), 1);
        G.last = { t, from: t.at };
        t.at = 'tray';
        let at = G.tray.length;
        for (let i = G.tray.length - 1; i >= 0; i--)
            if (G.tray[i].type === t.type) {
                at = i + 1;
                break;
            }
        G.tray.splice(at, 0, t);
        sfx('tap');
        t.el.classList.add('fly');
        setTimeout(() => t.el.classList.remove('fly'), 260);
        const same = G.tray.filter((q) => q.type === t.type);
        if (same.length >= 3) {
            const trio = same.slice(0, 3);
            render(); // 先飛進格子，再消掉
            G.last = null;
            for (const q of trio) {
                q.at = 'gone';
                G.tray.splice(G.tray.indexOf(q), 1);
            }
            setTimeout(() => {
                sfx('match');
                for (const q of trio) {
                    q.el.classList.add('pop');
                    setTimeout(() => q.el.remove(), 380);
                }
                if (G) render();
            }, 230);
        } else render();
        check();
    }

    function check() {
        if (G.tiles.every((t) => t.at === 'gone')) {
            G.over = true;
            G.won = true;
            setTimeout(win, 650);
        } else if (G.tray.length >= TRAY) {
            G.over = true;
            setTimeout(lose, 450);
        }
    }

    /* ---------- 道具 ---------- */
    function useTool(k) {
        if (G.over || !(G.tools[k] > 0)) return;
        if (k === 'out') {
            if (!G.tray.length || G.out.length) return;
            G.out = G.tray.splice(0, 3);
            G.out.forEach((t) => (t.at = 'out'));
            G.last = null;
        } else if (k === 'undo') {
            const l = G.last;
            if (!l || l.t.at !== 'tray') return;
            G.tray.splice(G.tray.indexOf(l.t), 1);
            l.t.at = l.from;
            if (l.from === 'out') G.out.push(l.t);
            G.last = null;
        } else if (k === 'shuffle') {
            const bt = boardTiles();
            if (bt.length < 2) return;
            const types = shuffle(bt.map((t) => t.type));
            bt.forEach((t, i) => {
                t.type = types[i];
                t.el.innerHTML = face(G.kinds[t.type]);
                t.el.classList.remove('spin');
                void t.el.offsetWidth;
                t.el.classList.add('spin');
            });
        }
        G.tools[k]--;
        sfx(k === 'undo' ? 'undo' : k === 'shuffle' ? 'shuffle' : 'tool');
        render();
    }

    /* ---------- 結果 / 離開 ---------- */
    function modal(html, cls = '') {
        const m = root.querySelector('.mg-modal');
        m.innerHTML = `<div class="mg-card${cls ? ' ' + cls : ''}">${html}</div>`;
        m.hidden = false;
    }
    // 過關：第一次過這關會拿到明信片 → 播「明信片翻開」：背面（郵票 + 郵戳 + 航空郵件框）掉下來、翻到正面、蓋上 NEW!，
    // 下面顯示這一國收集進度條往前跑一格；重玩已過的關卡沒有明信片，就只有村幣
    function win() {
        if (!G) return;
        const o = G.opts;
        o.onWin && o.onWin();
        sfx('win');
        // 按鈕：挑戰下一關（主要）、看明信片收藏 / 回到地圖（並排）
        const next = o.onNext ? `<button class="mg-btn" data-mg="next">✈️ ${esc($t('挑戰下一關'))}</button>` : '';
        const coin = `<p class="mg-coin"><i class="coin"></i>+${o.coins.toLocaleString(I18n.intl)} <span>${esc($t('村幣'))}</span></p>`;
        if (!o.card) {
            setTimeout(() => sfx('coin'), 900);
            modal(
                '<div class="mg-burst" aria-hidden="true"></div>' +
                    `<h2>${esc($t('過關！'))}</h2>` +
                    coin +
                    next +
                    `<button class="mg-btn${next ? ' alt' : ''}" data-mg="close">${esc($t('回到地圖'))}</button>`,
            );
            return;
        }
        const c = o.card,
            front = c.img ? `<img src="${esc(c.img)}" alt="">` : `<span class="mg-pc-wip">✏️ ${esc($t('明信片繪製中'))}</span>`,
            stars = Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36}deg;--d:${(i % 3) * 0.12}s"></i>`).join('');
        modal(
            '<div class="mg-rays" aria-hidden="true"></div>' +
                `<h2 class="mg-rv-t">${esc($t('過關！獲得新明信片'))}</h2>` +
                `<div class="mg-flip"><div class="mg-flip-in">` +
                `<div class="mg-face mg-pcback"><span class="air">AIR MAIL</span><span class="stamp"><img src="${esc(o.flag)}" alt=""></span><i class="mark"></i><i class="ln"></i><i class="ln"></i><i class="ln"></i></div>` +
                `<div class="mg-face mg-front">${front}<b class="mg-new">NEW!</b></div>` +
                `</div><div class="mg-stars" aria-hidden="true">${stars}</div></div>` +
                `<p class="mg-got">🎴 ${esc(c.name)}</p>` +
                `<div class="mg-prog"><span>${esc($t('{name} 明信片', { name: o.name }))}</span><b>${c.got} / ${c.total}</b></div>` +
                `<div class="mg-bar"><i style="width:${(100 * (c.got - 1)) / c.total}%"></i></div>` +
                coin +
                next +
                `<div class="mg-row"><button class="mg-btn alt" data-mg="album">🎴 ${esc($t('看收藏'))}</button>` +
                `<button class="mg-btn alt" data-mg="close">${esc($t('回到地圖'))}</button></div>`,
            'reveal',
        );
        const m = root.querySelector('.mg-modal');
        // 0.75 秒後翻面、星星噴出、進度條往前跑一格
        setTimeout(() => {
            if (!m.querySelector('.mg-flip')) return;
            m.querySelector('.mg-flip').classList.add('open');
            sfx('pick');
            const bar = m.querySelector('.mg-bar i');
            if (bar) setTimeout(() => (bar.style.width = `${(100 * c.got) / c.total}%`), 450);
        }, 750);
        setTimeout(() => sfx('coin'), 1600);
    }
    function lose() {
        if (!G) return;
        sfx('lose');
        modal(
            `<h2 class="sad">${esc($t('格子滿了！'))}</h2><p>${esc($t('再想想看哪些方塊先拿，或用下面的道具幫忙。'))}</p>` +
                `<p class="mg-lv">${esc($t('剩 {n} 顆愛心', { n: G.opts.lives ? G.opts.lives() : 0 }))}</p>` +
                `<button class="mg-btn" data-mg="retry">${esc($t('再試一次'))}</button><button class="mg-btn alt" data-mg="close">${esc($t('回到地圖'))}</button>`,
        );
    }
    function askQuit() {
        if (!G || !root.querySelector('.mg-modal').hidden) return;
        if (G.over && G.won) return close();
        modal(
            `<h2 class="sad">${esc($t('要放棄這一關嗎？'))}</h2><p>${esc($t('離開不會得到獎勵，這一關用掉的愛心也不會還給你。'))}</p>` +
                `<button class="mg-btn" data-mg="resume">${esc($t('繼續玩'))}</button><button class="mg-btn alt" data-mg="close">${esc($t('放棄'))}</button>`,
        );
    }
    function close() {
        if (!G) return;
        const { opts, won } = G;
        G = null;
        root.classList.remove('show');
        document.documentElement.classList.remove('mg-on');
        setTimeout(() => {
            if (!G) root.hidden = true;
        }, 260);
        opts.onClose && opts.onClose(won);
    }

    function onClick(e) {
        if (!G) return;
        const a = e.target.closest('[data-mg]');
        if (a) {
            const k = a.dataset.mg;
            if (k === 'quit' || k === 'close' || k === 'resume' || k === 'retry' || k === 'album') sfx('ui');
            if (k === 'quit') askQuit();
            else if (k === 'close') close();
            else if (k === 'next') {
                const o = G.opts;
                close();
                if (o.onNext) setTimeout(o.onNext, 320); // 等遊戲視窗收起來、回到地圖再開始選國家
            } else if (k === 'album') {
                const o = G.opts;
                close();
                if (o.onAlbum) setTimeout(o.onAlbum, 280);
            }
            else if (k === 'resume') root.querySelector('.mg-modal').hidden = true;
            else if (k === 'retry') {
                // 再試一次也要用 1 顆愛心（由 adventure.js 的 play 扣，沒愛心會跳出補愛心的視窗）
                const o = G.opts;
                close();
                if (o.onRetry) o.onRetry();
                else start(o);
            }
            else useTool(k);
            return;
        }
        const b = e.target.closest('.mg-t');
        if (b) pick(G.tiles[+b.dataset.id]);
    }

    // _gen：產生關卡（模擬玩家估難度用）；_testWin：直接過關（自動測試過關畫面用）
    function testWin() {
        if (!G) return;
        G.tiles.forEach((t) => {
            t.at = 'gone';
            t.el.remove();
        });
        G.tray = [];
        G.out = [];
        check();
    }
    window.AdvMatch = { start, active: () => !!G, _gen: genLevel, _testWin: testWin };
})();
