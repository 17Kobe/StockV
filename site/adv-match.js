/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 冒險：拼拼樂（三消堆疊小遊戲，玩法同蝦皮拼拼樂 / 羊了個羊）
 *
 * 桌上有好幾層方塊互相疊著，只有沒被上層壓住的方塊能點。點了會飛進下方的格子（7 格），
 * 同一種湊滿 3 個就消掉；桌上全部消完過關，格子塞滿 7 個還湊不出 3 個就失敗。
 * 道具：移出（格子最前面 3 個移到格子上方的暫放區，再用一次就疊上去，之後還能點回來）、復原（最後放進格子的那個放回原位）、
 * 洗牌（桌上方塊重新分配圖案）。每關開局各送 1 次，用完可以看廣告再拿，每個最多 3 次；格子塞滿時「移出」還能用（或還能看廣告拿）就先問要不要救回來。
 * 桌面每一局隨機挑一種排列方式（整片、菱形、方框、十字、金字塔…），第 2 關起有兩疊牌，隨機放在左下右下 / 中下 / 左中右中 / 左上右上 / 中上。
 * 方塊做得薄（像蝦皮），可以疊很多層；被壓住的方塊變暗，圖案照常顯示（只有實際被蓋住的部分看不到）。
 *
 * 一定解得開：先依「隨機挑一個沒被壓住的方塊拿走」排出一個拿取順序，再沿著這個順序分配圖案，
 * 同時進行中的圖案最多 maxOpen 種（格子最多同時放 2×maxOpen 個），照這個順序玩不會塞滿格子。
 *
 * 用法：AdvMatch.start({ id, name, flag, stage, coins, card, stay, onWin, onNext, onStay, onAlbum, onClose })
 *   card：第一次過這關才有 { name, en, desc, img, got, total }（過關時拍照 → 明信片對話框）；stay：本國還有下一關時 { n }（「繼續挑戰」按鈕）
 *   onWin 過關時呼叫一次（發獎勵）；onClose(won, coinRect) 關掉遊戲時呼叫，回傳毫秒數＝村幣飛回主頁要多久，onNext / onStay / onAlbum 會等它飛完
 */
(function () {
    'use strict';
    const $t = I18n.t;
    const COLS = 7, // 桌面寬 7 個方塊、高 6～8 個方塊（看畫面高度）；上層方塊可以錯開半格
        ROWS_MAX = 8,
        ROWS_MIN = 6,
        TRAY = 7,
        RATIO = 1.1, // 方塊高 / 寬（蝦皮拼拼樂的方塊接近正方形）
        LIFT = 0.05, // 每高一層往上抬幾個方塊寬：方塊做得薄，疊很多層時看得出一層一層的厚度
        STACK_GAP = 0.16, // 牌疊每張往下錯開幾個半格（薄薄一片一片疊上去）
        STACK_Z = 50, // 兩疊牌的層級從這裡起算，一定蓋在桌面方塊上（兩者不重疊，只是排序用）
        TOOL_MAX = 3, // 每個道具每關最多用幾次：開局送 1 次，其餘看廣告拿
        OUT_S = 1; // 「移出」暫放區的方塊大小（和桌面一樣大）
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

    // 難度（第 n 關）：每一關的每個參數都比前一關高，同一國重玩以前的關卡也分得出難易。
    // 道具每關最多各 3 次（看廣告加）、格子滿了還能用「移出」救一次，所以方塊數與層數比以前多、疊得更高。
    // layers 層數、nTypes 圖案種類、target 方塊數、pOpen 拿取順序裡「另開新圖案」的機率（越高越容易塞滿格子）、
    // stack 兩疊牌各幾張（第 2 關起）
    const DIFF = (n) => ({
        layers: Math.min(16, 5 + n),
        nTypes: Math.min(18, 9 + n),
        target: Math.min(240, 72 + 21 * n),
        pOpen: Math.min(0.95, 0.8 + 0.02 * n),
        stack: n >= 2 ? Math.min(18, n + 6) : 0,
    });
    // 難度名稱（國家對話框的關卡按鈕、遊戲招牌上顯示）；超過的關卡都算最後一級
    const LEVELS = ['簡單', '普通', '進階', '困難', '很難', '超難', '地獄', '傳說'];
    const level = (n) => ({ name: LEVELS[Math.max(0, Math.min(LEVELS.length, n) - 1)], stars: Math.max(1, Math.min(5, Math.ceil(n / 1.5))) });
    const lvlHtml = (n) => {
        const l = level(n);
        return `<b>${'★'.repeat(l.stars)}<s>${'★'.repeat(5 - l.stars)}</s></b>${esc($t(l.name))}`;
    };
    // 兩疊牌放哪裡（每一局隨機）：[x 座標（半格）, 'top' | 'mid' | 'bot']。牌疊放在桌面裡，桌面方塊會繞開它，不另外佔一列
    const STACK_AT = [
        [[0, 'bot'], [12, 'bot']], // 左下 + 右下
        [[5, 'bot'], [7, 'bot']], // 中下（兩疊並排）
        [[0, 'mid'], [12, 'mid']], // 左中 + 右中
        [[0, 'top'], [12, 'top']], // 左上 + 右上
        [[5, 'top'], [7, 'top']], // 中上（兩疊並排）
    ];
    // 桌面排列方式（每一局隨機）：u、v 是方塊中心在桌面上的位置（-1～1），l 是第幾層；回傳 false 的位置不放方塊
    const SHAPES = {
        full: () => true, // 整片
        diamond: (u, v) => Math.abs(u) + Math.abs(v) <= 1.2, // 菱形
        ring: (u, v) => Math.abs(u) > 0.3 || Math.abs(v) > 0.3, // 中間空一塊的方框
        cross: (u, v) => Math.abs(u) < 0.45 || Math.abs(v) < 0.4, // 十字
        pyramid: (u, v, l) => Math.max(Math.abs(u), Math.abs(v)) <= Math.max(0.35, 1.05 - l * 0.07), // 金字塔：越上層越小
        twin: (u) => Math.abs(u) > 0.18, // 左右兩座
        arch: (u, v) => v < -0.25 || Math.abs(u) > 0.3, // 拱門（像蝦皮的 U 形）
        x: (u, v) => Math.abs(Math.abs(u) - Math.abs(v)) < 0.5, // X 形
        bands: (u, v) => Math.round((v + 1) * 2.4) % 3 !== 2, // 一條一條的橫排
    };
    const SHAPE_KEYS = Object.keys(SHAPES);
    // rows：桌面高幾個方塊。手機畫面矮（瀏覽器上下工具列吃掉高度）時少排幾列、改多疊幾層，方塊總數不變，方塊才放得大
    function genLevel(n, cid, ROWS = ROWS_MAX) {
        const d = DIFF(n),
            { nTypes, target, pOpen } = d,
            layers = Math.min(18, Math.round((d.layers * ROWS_MAX) / ROWS)),
            maxOpen = 3; // 照拿取順序玩時格子最多 6 個，保證解得開
        // 第 1 關整片排好上手；之後隨機挑一種排列方式
        const shapeKey = n <= 1 ? 'full' : SHAPE_KEYS[rnd(SHAPE_KEYS.length)],
            shape = SHAPES[shapeKey];
        const h = d.stack; // 每疊幾張
        // 兩疊牌：一次只看得到最上面那張，底下的一張一張往下錯開（薄薄一片一片）
        const pileH = 2 + STACK_GAP * Math.max(0, h - 1),
            H = ROWS * 2,
            stackAt = h ? STACK_AT[rnd(STACK_AT.length)] : [],
            stacks = [],
            piles = [];
        for (const [x, at] of stackAt) {
            const y0 = at === 'top' ? 0 : at === 'bot' ? H - pileH : Math.round((H - pileH) / 2);
            piles.push({ x, y: y0 });
            for (let i = 0; i < h; i++) stacks.push({ x, y: y0 + (h - 1 - i) * STACK_GAP, z: STACK_Z + i, stack: true });
        }
        // 桌面方塊不能和牌疊重疊（牌疊旁邊留給桌面方塊繞過去）；牌疊正下方多留一點，高層方塊往上抬時才不會鑽到牌疊底下
        const blocked = (t) => piles.some((p) => Math.abs(t.x - p.x) < 2 && t.y < p.y + pileH + 0.6 && t.y + 2 > p.y + 0.05);
        let tiles = [],
            lastOff = null;
        const OFFS = [
            [0, 0],
            [1, 1],
            [1, 0],
            [0, 1],
        ];
        // 疊到預定層數；方塊還不夠（列數少、排列方式空比較多）就再多疊幾層，難度才不會掉
        for (let l = 0; l < layers || (tiles.length + stacks.length < target && l < 22); l++) {
            const choices = OFFS.filter((o) => o !== lastOff);
            const off = l === 0 ? OFFS[0] : choices[rnd(choices.length)];
            const cols = COLS - off[0],
                rows = ROWS - off[1];
            const dens = l === 0 ? 0.78 : Math.max(0.45, 0.78 - l * 0.045);
            const cur = [];
            for (let r = 0; r < rows; r++)
                for (let c = 0; c < Math.ceil(cols / 2); c++) {
                    if (Math.random() > dens) continue;
                    // 左右對稱：看起來比較像排好的關卡
                    for (const cc of new Set([c, cols - 1 - c])) {
                        const t = { x: off[0] + cc * 2, y: off[1] + r * 2, z: l };
                        if (!shape((t.x + 1 - COLS) / (COLS - 1), (t.y + 1 - ROWS) / (ROWS - 1), l) || blocked(t)) continue;
                        if (l > 0 && !tiles.some((q) => Math.abs(q.x - t.x) < 2 && Math.abs(q.y - t.y) < 2)) continue; // 下面（任一層）要有東西撐著
                        cur.push(t);
                    }
                }
            tiles.push(...cur);
            lastOff = off;
        }
        // 太多就隨機拿掉「上面沒壓東西」的方塊（哪一層都可以），層次才保得住；再湊成 3 的倍數
        const trim = (want) => {
            while (tiles.length + stacks.length > want && tiles.length) {
                const top = tiles.filter((t) => !tiles.some((o) => covers(o, t)));
                tiles.splice(tiles.indexOf(top[rnd(top.length)]), 1);
            }
        };
        trim(target);
        trim(tiles.length + stacks.length - ((tiles.length + stacks.length) % 3));
        // 桌面只算實際有方塊（或牌疊）的列：上下空的列收掉，畫面高度省下來給方塊放大（手機最有感）
        const all = tiles.concat(stacks),
            minY = all.length ? Math.min(...all.map((t) => t.y)) : 0,
            maxY = all.length ? Math.max(...all.map((t) => t.y + 2)) : 0;
        all.forEach((t) => (t.y -= minY));
        tiles = all;
        // 拿取順序：每次隨機拿一個沒被壓住的
        const rem = tiles.slice(),
            order = [];
        while (rem.length) {
            const free = rem.filter((t) => !rem.some((o) => covers(o, t)));
            const t = free[rnd(free.length)];
            order.push(t);
            rem.splice(rem.indexOf(t), 1);
        }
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
        const maxZ = tiles.reduce((m, t) => (t.stack ? m : Math.max(m, t.z)), 0);
        return { tiles, kinds, maxZ, shape: shapeKey, rowsH: maxY - minY };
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
            '<div class="mg-plate"><i class="mg-rope l"></i><i class="mg-rope r"></i><i class="mg-lvl"></i><span class="mg-title"></span></div>' +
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
    // 牌疊放在桌面裡、暫放區是貼在格子上方的一小條（方塊縮小），都不另外多佔列。手機（窄螢幕）再縮小一點，方塊大小接近蝦皮拼拼樂
    const BOT_ROWS = 5.7; // 格子 + 暫放區大約佔幾個「半格寬」的高度（見 layout）
    function unitFor(pw, ph, rowsH) {
        const uw = Math.min((pw - 18) / (COLS * 2 + 1), pw < 520 ? pw / 17.5 : Infinity),
            uh = (ph - 40) / (rowsH * RATIO + BOT_ROWS);
        return { uw, uh, u: Math.max(8, Math.min(uw, uh)) };
    }
    // 疊越多層、每層往上抬得越多，桌面要多留的高度（以列高為單位）
    const liftRows = (maxZ) => (maxZ * LIFT * 2) / RATIO;
    // 從 8 列往下試，挑「方塊不會被高度壓小」的最多列數；都壓得到就用最少的 6 列
    function fitRows(n) {
        const play = root.querySelector('.mg-play'),
            pw = play.clientWidth,
            ph = play.clientHeight,
            d = DIFF(n);
        if (!pw || !ph) return ROWS_MAX;
        for (let r = ROWS_MAX; r > ROWS_MIN; r--) {
            const z = Math.min(18, Math.round((d.layers * ROWS_MAX) / r)) - 1;
            const { uw, uh } = unitFor(pw, ph, r * 2 + liftRows(z));
            if (uh >= uw * 0.97) return r;
        }
        return ROWS_MIN;
    }
    function start(opts) {
        if (!root) build();
        stopAd();
        root.querySelector('.mg-modal').hidden = true;
        root.hidden = false; // 先顯示才量得到遊戲區大小（決定桌面排幾列）
        G = {
            opts,
            ...genLevel(opts.stage, opts.id, fitRows(opts.stage)),
            tray: [], // 格子裡的方塊（依序）
            out: [[], [], []], // 移出暫放區：3 欄，每欄可以疊好幾層（再用一次「移出」就疊上去），只有最上面那塊能點
            last: null, // 最後一次放進格子的方塊（復原用）
            tools: { out: 1, undo: 1, shuffle: 1 }, // 還能用幾次
            got: { out: 1, undo: 1, shuffle: 1 }, // 這一關總共拿到幾次（開局 1 次 + 看廣告，最多 TOOL_MAX）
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
            b.style.animationDelay = `${Math.round(Math.min(t.z, 20) * 60 + Math.random() * 160)}ms`;
            t.el = b;
            play.appendChild(b);
        }
        root.querySelector('.mg-title').textContent = `${opts.name} · ${$t('第 {n} 關', { n: opts.stage })}`;
        root.querySelector('.mg-lvl').innerHTML = lvlHtml(opts.stage);
        if (window.Adventure) Adventure.renderLives();
        document.documentElement.classList.add('mg-on');
        requestAnimationFrame(() => root.classList.add('show'));
        layout();
        setTimeout(() => G && G.tiles.forEach((t) => t.el.classList.remove('in')), 1500);
    }

    // 依畫面大小算方塊尺寸，把每一塊放到該在的位置（桌面 / 暫放區 / 格子）
    function layout() {
        const play = root.querySelector('.mg-play'),
            pw = play.clientWidth,
            ph = play.clientHeight;
        const lr = liftRows(G.maxZ),
            { u } = unitFor(pw, ph, G.rowsH + lr);
        const tw = 2 * u,
            th = tw * RATIO,
            uh = u * RATIO,
            lift = tw * LIFT;
        play.style.setProperty('--tw', `${tw}px`);
        play.style.setProperty('--th', `${th}px`);
        G.tw = tw;
        G.th = th;
        // 格子：7 塊加邊框（約 7.5 塊寬 + 兩側木框 8px），貼著遊戲區底部
        const bw = COLS * tw,
            bx = (pw - bw) / 2,
            gap = Math.max(2, tw * 0.06),
            trayW = TRAY * tw + (TRAY + 1) * gap,
            trayH = th + gap * 2 + tw * 0.12,
            trayX = (pw - trayW) / 2,
            trayY = ph - trayH - 12; // 格子木框往外凸 8px：底下留空間
        // 暫放區：格子正上方一小條（方塊縮小成 OUT_S），自己一塊、和桌面分開；疊上去的每一層往上抬 olift
        const otw = tw * OUT_S,
            oth = th * OUT_S,
            ogap = gap * OUT_S,
            olift = tw * 0.16,
            outW = 3 * otw + 4 * ogap,
            outX = (pw - outW) / 2,
            outY = trayY - 8 - 7 - oth - ogap, // 最底層方塊的上緣（木框 8px + 間隔 7px）
            boardMax = outY - ogap - olift * (TOOL_MAX - 1) - 8, // 桌面最下面只能到這裡
            boardH = (G.rowsH + lr) * uh,
            by = Math.max(4, (boardMax - boardH) / 2) + lr * uh;
        const tray = root.querySelector('.mg-tray');
        Object.assign(tray.style, { left: `${trayX}px`, top: `${trayY}px`, width: `${trayW}px`, height: `${trayH}px` });
        // 7 個格位：每一格一個凹槽，看得出總共幾格、還剩幾格
        if (tray.children.length !== TRAY) tray.innerHTML = Array.from({ length: TRAY }, () => '<i class="mg-slot"></i>').join('');
        [...tray.children].forEach((e, i) =>
            Object.assign(e.style, { left: `${gap + i * (tw + gap) - 1}px`, top: `${gap - 1}px`, width: `${tw + 2}px`, height: `${th + 2}px` }),
        );
        const out = root.querySelector('.mg-out');
        Object.assign(out.style, { left: `${outX}px`, top: `${outY - ogap}px`, width: `${outW}px`, height: `${oth + ogap * 2}px` });
        G.slot = (i) => [trayX + gap + i * (tw + gap), trayY + gap];
        G.outSlot = (i, j) => [outX + ogap + i * (otw + ogap), outY - j * olift];
        G.boardXY = (t) => [bx + t.x * u, by + t.y * uh - (t.stack ? 0 : t.z * lift)];
        render();
    }

    const boardTiles = () => G.tiles.filter((t) => t.at === 'board');
    const outCol = (t) => G.out.findIndex((c) => c.includes(t));
    function isFree(t) {
        if (t.at === 'out') {
            const c = G.out[outCol(t)];
            return !!c && c[c.length - 1] === t;
        }
        if (t.at !== 'board') return false;
        return !G.tiles.some((o) => o.at === 'board' && covers(o, t));
    }
    // s：縮放（暫放區的方塊縮小）。transform 的原點在方塊中心，所以要把縮掉的一半補回來，(x, y) 才是縮小後的左上角
    function place(t, x, y, z, s = 1) {
        const dx = (G.tw * (1 - s)) / 2,
            dy = (G.th * (1 - s)) / 2;
        t.el.style.transform = `translate(${(x - dx).toFixed(1)}px,${(y - dy).toFixed(1)}px) scale(${s})`;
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
        // 暫放區、格子的層級一定高過桌面（牌疊層級從 STACK_Z×20 起算），飛過去的路上也不會鑽到牌疊底下
        G.out.forEach((col, i) =>
            col.forEach((t, j) => {
                const [x, y] = G.outSlot(i, j),
                    top = j === col.length - 1;
                place(t, x, y, 4000 + j * 4 + i, OUT_S);
                t.el.classList.toggle('dim', !top);
                t.el.disabled = !top;
            }),
        );
        G.tray.forEach((t, i) => {
            const [x, y] = G.slot(i);
            place(t, x, y, 5000 + i);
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
        // 道具：還有次數 → 角標寫次數；用完但這關還沒拿滿 TOOL_MAX 次 → 角標變「+」，點了看廣告再拿 1 次
        for (const b of root.querySelectorAll('.mg-tool')) {
            const k = b.dataset.mg,
                n = G.tools[k],
                more = n <= 0 && G.got[k] < TOOL_MAX;
            const usable = n > 0 && !G.over && (k === 'out' ? G.tray.length > 0 : k === 'undo' ? !!G.last && G.last.t.at === 'tray' : boardTiles().length > 1);
            b.disabled = !usable && !(more && !G.over);
            b.classList.toggle('more', more);
            b.querySelector('i').textContent = more ? '+' : n;
        }
    }

    // 點方塊：放進格子，插在同圖案的旁邊；湊滿 3 個就消掉
    function pick(t) {
        if (G.over || !isFree(t)) return;
        let col = -1;
        if (t.at === 'out') {
            col = outCol(t);
            G.out[col].pop();
        }
        G.last = { t, from: t.at, col };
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

    // 格子塞滿：「移出」還有次數（或這關還能看廣告多拿）就先問要不要用它救回來，不然才算失敗
    function check() {
        if (G.tiles.every((t) => t.at === 'gone')) {
            G.over = true;
            G.won = true;
            setTimeout(win, 650);
        } else if (G.tray.length >= TRAY) {
            G.over = true;
            render();
            setTimeout(() => G && (G.tools.out > 0 || G.got.out < TOOL_MAX ? askRevive() : lose()), 450);
        }
    }

    /* ---------- 道具 ---------- */
    function useTool(k) {
        if (G.over) return;
        if (!(G.tools[k] > 0)) {
            if (G.got[k] < TOOL_MAX) askAd(k);
            return;
        }
        if (k === 'out') {
            if (!G.tray.length) return;
            // 格子最前面 3 個移到暫放區，各自疊在那一欄最上面
            G.tray.splice(0, 3).forEach((t, i) => {
                t.at = 'out';
                G.out[i].push(t);
            });
            G.last = null;
        } else if (k === 'undo') {
            const l = G.last;
            if (!l || l.t.at !== 'tray') return;
            G.tray.splice(G.tray.indexOf(l.t), 1);
            l.t.at = l.from;
            if (l.from === 'out') G.out[l.col].push(l.t);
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
    const toolName = (k) => $t(TOOLS.find((x) => x[0] === k)[1]);

    // 格子滿了：問要不要用「移出」救回來（沒次數了就先看廣告拿 1 次再用），或放棄
    function askRevive() {
        if (!G) return;
        if (root.querySelector('.mg-modal').hidden) sfx('lose');
        const n = G.tools.out,
            name = toolName('out');
        modal(
            `<h2 class="sad">${esc($t('格子滿了！'))}</h2>` +
                `<p>${esc($t('可以用「{tool}」把格子最前面 3 個方塊移到上方暫放區，繼續挑戰。', { tool: name }))}</p>` +
                `<p class="mg-lv">${esc($t('「{tool}」這關還能用 {n} 次', { tool: name, n: n + (TOOL_MAX - G.got.out) }))}</p>` +
                `<button class="mg-btn" data-mg="revive">${n > 0 ? esc($t('使用「{tool}」（剩 {n} 次）', { tool: name, n })) : `▶ ${esc($t('看廣告拿「{tool}」並使用', { tool: name }))}`}</button>` +
                `<button class="mg-btn alt" data-mg="giveup">${esc($t('放棄'))}</button>`,
        );
    }
    function revive() {
        const go = () => {
            root.querySelector('.mg-modal').hidden = true;
            G.over = false;
            useTool('out');
        };
        if (G.tools.out > 0) go();
        else askAd('out', go, askRevive);
    }

    /* ---------- 看廣告多拿 1 次道具 ----------
     * 網站接上 Google 的 H5 遊戲廣告（Ad Placement API，頁面上有 adBreak）時播真的獎勵廣告；還沒接上就播 15 秒示範廣告（倒數完才能領）。
     * then：拿到之後接著做的事（格子滿了救回來）；back：按取消時回到哪個畫面（沒給就關掉對話框、回到遊戲） */
    let adTimer = 0;
    const AD_MS = 15000;
    function stopAd() {
        clearInterval(adTimer);
        adTimer = 0;
        if (G) G.ad = null;
    }
    function askAd(k, then, back) {
        if (!G || G.got[k] >= TOOL_MAX) return;
        stopAd();
        G.ad = { k, then, back, end: 0 };
        const name = toolName(k);
        sfx('open');
        modal(
            `<h2>${esc($t('再拿 1 次「{tool}」', { tool: name }))}</h2>` +
                `<p>${esc($t('看一支影片廣告，「{tool}」+1 次（每關最多 {n} 次，已拿 {got} 次）。', { tool: name, n: TOOL_MAX, got: G.got[k] }))}</p>` +
                `<button class="mg-btn" data-mg="adgo">▶ ${esc($t('看影片廣告'))}</button><button class="mg-btn alt" data-mg="adno">${esc($t('取消'))}</button>`,
        );
    }
    function playAd() {
        const a = G && G.ad;
        if (!a || a.end) return;
        if (typeof window.adBreak === 'function') {
            let got = false;
            a.end = 1;
            window.adBreak({
                type: 'reward',
                name: `adv-tool-${a.k}`,
                beforeReward: (showAdFn) => showAdFn(),
                adViewed: () => (got = true),
                adDismissed: () => {},
                adBreakDone: () => {
                    if (!G || G.ad !== a) return;
                    if (got) claimAd();
                    else {
                        a.end = 0;
                        askAd(a.k, a.then, a.back);
                    }
                },
            });
            return;
        }
        a.end = Date.now() + AD_MS;
        modal(
            `<div class="lv-ad"><span class="lv-tag">${esc($t('廣告'))}</span><div class="lv-ad-art">🎬</div>` +
                `<p>${esc($t('影片廣告播放中…'))}</p><p class="small">${esc($t('（示範：還沒接上廣告平台，接上後這裡會播放真正的影片廣告）'))}</p>` +
                '<div class="lv-bar"><i data-ad-bar></i></div></div><button class="mg-btn alt" disabled data-ad-t></button>',
        );
        const tick = () => {
            if (!G || G.ad !== a) return stopAd();
            const left = Math.max(0, a.end - Date.now()),
                m = root.querySelector('.mg-modal'),
                bar = m.querySelector('[data-ad-bar]'),
                b = m.querySelector('[data-ad-t]');
            if (bar) bar.style.width = `${(100 * (1 - left / AD_MS)).toFixed(1)}%`;
            if (!b) return;
            if (left > 0) b.textContent = $t('{n} 秒後可以領取', { n: Math.ceil(left / 1000) });
            else {
                clearInterval(adTimer);
                adTimer = 0;
                b.disabled = false;
                b.className = 'mg-btn';
                b.dataset.mg = 'adok';
                b.textContent = `🎁 ${$t('領取「{tool}」+1 次', { tool: toolName(a.k) })}`;
            }
        };
        tick();
        adTimer = setInterval(tick, 250);
    }
    function claimAd() {
        const a = G && G.ad;
        if (!a) return;
        stopAd();
        G.tools[a.k]++;
        G.got[a.k]++;
        sfx('coin');
        root.querySelector('.mg-modal').hidden = true;
        render();
        if (a.then) a.then();
    }
    function cancelAd() {
        const a = G && G.ad;
        stopAd();
        if (a && a.back) a.back();
        else root.querySelector('.mg-modal').hidden = true;
    }

    /* ---------- 結果 / 離開 ---------- */
    function modal(html, cls = '') {
        const m = root.querySelector('.mg-modal');
        m.className = 'mg-modal';
        m.innerHTML = `<div class="mg-card${cls ? ' ' + cls : ''}">${html}</div>`;
        m.hidden = false;
    }
    // 頭向左微傾，露出貼在右眼前的觀景器、相機背屏和快門。
    const HERO_BACK = `
      <svg class="mg-hero" viewBox="0 0 160 180" aria-hidden="true">
        <defs>
          <radialGradient id="hb-skin" cx=".35" cy=".25" r=".8">
            <stop stop-color="#ffdbac"/><stop offset=".64" stop-color="#f9a878"/><stop offset="1" stop-color="#be6143"/>
          </radialGradient>
          <radialGradient id="hb-pack" cx=".36" cy=".18" r=".85">
            <stop stop-color="#e1a67d"/><stop offset=".6" stop-color="#b76f4d"/><stop offset="1" stop-color="#724132"/>
          </radialGradient>
          <radialGradient id="hb-cap" cx=".28" cy=".2" r=".8">
            <stop stop-color="#fff9e6"/><stop offset=".65" stop-color="#e1cda6"/><stop offset="1" stop-color="#ab8e68"/>
          </radialGradient>
          <linearGradient id="hb-metal">
            <stop stop-color="#47505b"/><stop offset=".36" stop-color="#d3d8ce"/><stop offset=".7" stop-color="#808795"/><stop offset="1" stop-color="#36333a"/>
          </linearGradient>
          <g id="hb-boot">
            <path fill="url(#hb-skin)" d="M55 140h21l-3 18H58Z"/>
            <path fill="#e6dbce" d="M55 154h21l-4 16H59Z"/>
            <path stroke="#b9a899" d="M59 156l2 11m3-11 1 11m4-11-1 11m5-11-2 11"/>
            <rect x="54" y="151" width="23" height="6" rx="2" fill="#fff7e7"/>
            <path fill="#563324" d="M58 166q9-4 15 0l2 9H52q-1-6 6-9"/>
            <path fill="#9d6740" d="M54 171q1-5 11-5l-7 5Z"/>
            <rect x="51" y="173" width="24" height="3" rx="1.5" fill="#291f1e"/>
          </g>
        </defs>
        <ellipse cx="80" cy="175" rx="37" ry="4" fill="#221612" opacity=".3"/>
        <g class="hb-body">
          <use href="#hb-boot"/><use href="#hb-boot" transform="translate(160 0) scale(-1 1)"/>
          <path fill="#634535" d="M36 112h88l-8 34-33 3-3-6-4 6-32-3Z"/>
          <path fill="#9d642c" d="M133 5h3l-15 100-3-1Z"/>
          <path fill="#ff832b" d="M135 6Q148 7 159 2q-12 10-13 21l-14 6Z"/>
          <path fill="#db4c17" d="M132 29l14-6 2-6-10 7Z"/>
          <path fill="#ffdf69" d="M136 19l5-9 3 8Z"/>
          <!-- 彎肘托機，手掌繞到機身正面，拇指留在背面。 -->
          <path fill="url(#hb-skin)" d="M45 97Q3 87 10 70q4-11 24-24l10 8-14 17 24 6ZM110 78l24-9-12-20 9-6q38 34 7 45l-25 10Z"/>
          <path fill="#ffbe82" d="M13 72q1-8 18-20L17 74Zm128-9-10-16q13 9 15 24Z"/>
          <path fill="#463634" d="M36 53q-6 29 36 32 48 3 53-32" stroke="#49372e" stroke-width="3" fill-opacity="0"/>
          <g transform="rotate(-4 90 47)">
            <rect x="32" y="31" width="100" height="28" rx="5" fill="#1d2028"/>
            <path fill="#525966" d="M33 38v-4q0-4 4-4h40l4-6h14l4 6h27q5 0 5 8Z"/>
            <rect x="99" y="26" width="9" height="5" rx="1" fill="url(#hb-metal)"/>
            <rect x="93" y="39" width="23" height="16" rx="2" fill="#99d9ef"/>
            <path fill="#417f71" d="M93 52l9-10 7 8 3-3 4 5v3H93Z"/>
            <path fill="white" d="M98 46l4-4 4 5-4-1Z"/>
            <circle cx="121" cy="42" r="2" fill="#ff6136"/>
            <circle cx="121" cy="50" r="3" fill="#909aa2"/>
            <g class="hb-shutter">
              <rect x="115" y="27" width="10" height="4" rx="2" fill="#dc4c26"/>
              <path fill="url(#hb-skin)" d="M129 43q1-14-11-14-6 0-4-5 1-4 10-2 13 2 12 20Z"/>
            </g>
            <path fill="url(#hb-skin)" d="M28 53q-4-8 0-17 2-4 6-2v9q9-6 11-2 2 3-3 6l-4 8ZM131 57q-2-8-7-11-4-3-1-6 2-3 8 1 0-8 5-6 7 3 1 19Z"/>
          </g>
          <path fill="#b77320" d="M46 68 31 62Q17 65 16 85l23 14Q24 131 78 138q54-1 46-40l20-13q1-15-15-23l-20 7Z"/>
          <path fill="#f7bb44" d="M19 82q0-12 12-18l14 6Q31 80 34 94Zm98-11 12-7q12 6 12 18l-16 10Z"/>
          <path fill="#ffd45c" d="M33 98Q29 58 78 59q50 1 49 43l-13 22-65 4Z"/>
          <g transform="rotate(-8 72 47)">
            <ellipse cx="71" cy="48" rx="33" ry="26" fill="url(#hb-skin)"/>
            <path fill="#241e23" d="M42 54Q29 13 71 11q35 0 29 48l-5-5-2 7-6-3-2 4-17-3-2 3-14-6-1 3Z"/>
            <ellipse cx="41" cy="49" rx="5" ry="9" fill="url(#hb-skin)"/>
            <ellipse cx="99" cy="49" rx="4" ry="8" fill="url(#hb-skin)"/>
            <path fill="#c4bbaa" d="M42 27Q34 1 70 4L86 17Z"/>
            <path fill="url(#hb-cap)" d="M43 39Q42 8 71 8q24 0 27 31-8 4-18 4-1-16-15-10-4 3-4 10Z"/>
            <path fill="none" stroke="#ae9571" stroke-dasharray="1 1" d="M49 39Q50 15 71 9 86 14 92 39M71 10v18M44 37l15 3q1-11 11-11t12 11l15-3"/>
            <ellipse cx="71" cy="9" rx="4" ry="2.5" fill="#f3772b"/>
            <path fill="#947956" d="M60 40h21v4H60Z"/>
          </g>
          <path fill="#f67121" d="M45 66q25-10 59-3l10 11-67 9Z"/>
          <path stroke="#402d25" stroke-width="4" d="M54 57v22m47-21v21"/>
          <!-- 帆布包、捲墊、營繩、水壺和餐具。 -->
          <rect x="46" y="120" width="69" height="29" rx="9" fill="#372e2b"/>
          <rect x="47" y="128" width="67" height="9" rx="4" fill="#524540"/>
          <path stroke="#ae653c" stroke-width="6" d="M66 123v26m28-26v26"/>
          <path fill="url(#hb-pack)" d="M44 90Q45 62 79 62t36 31l-2 25q-1 13-14 13H61q-16 0-16-15Z"/>
          <path fill="#784131" d="M46 83q35 11 68 0v7q-39 9-68 0Z"/>
          <path fill="#d89564" d="M48 80q30 7 63 0v2q-30 8-63 0Z"/>
          <g fill="none" stroke="#a65821" stroke-width="3">
            <ellipse cx="42" cy="105" rx="7" ry="31"/><ellipse cx="43" cy="105" rx="4" ry="29"/>
            <path stroke="#ed9e38" d="M35 91q-2-20 7-18t7 16M34 96h14m-14 4h14"/>
          </g>
          <g transform="rotate(15 52 108)">
            <rect x="45" y="88" width="16" height="37" rx="7" fill="#f1d2ac"/>
            <rect x="48" y="84" width="10" height="6" rx="2" fill="#245153"/>
            <rect x="44" y="95" width="18" height="20" rx="5" fill="#356763"/>
            <path stroke="#76aaa0" stroke-width="2" d="M48 98v12"/>
          </g>
          <circle cx="70" cy="112" r="10" fill="url(#hb-metal)"/>
          <circle cx="88" cy="102" r="16" fill="url(#hb-metal)"/>
          <path fill="none" stroke="#41404a" d="M70 103v18m18-32a13 13 0 1 0 .1 0m0 3a10 10 0 1 0 .1 0m0 3a7 7 0 1 0 .1 0"/>
          <path stroke="#824733" stroke-width="5" d="M78 84l20 34"/>
          <rect x="73" y="81" width="9" height="6" rx="1" fill="none" stroke="#e5b15e" stroke-width="2"/>
          <g transform="rotate(-14 108 86)">
            <rect x="100" y="74" width="17" height="22" rx="2" fill="#fff4df"/>
            <path fill="#76a9b3" d="M102 78h13v11h-13Z"/>
            <path fill="#597450" d="M102 89l6-8 7 8Z"/>
            <circle cx="112" cy="81" r="2" fill="#ffce47"/>
          </g>
          <path fill="#916022" d="M114 80q7 34 18 44l-14 4q3-8-7-46Z"/>
          <path fill="#edb94d" d="M114 82l12 41-4 1Zm2 46 17-6 2 3-19 5Z"/>
        </g>
      </svg>`;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let shotTimers = [];
    const later = (ms, f) => shotTimers.push(setTimeout(f, ms));
    const clearShot = () => {
        shotTimers.forEach(clearTimeout);
        shotTimers = [];
    };

    // 過關第一次拿到明信片：主角背對畫面、看著這一關的風景（整個畫面）→ 舉起相機：取景框是和明信片一樣的 3:2 橫框，
    // 框外的風景變暗變糊（像相機螢幕），框內拉遠成廣角、剛好裝下整張明信片的構圖；中間的對焦框縮起來變綠（嗶嗶）→
    // 喀嚓（閃光 + 快門聲）→ 框裡拍到的那張就是明信片：加上白邊浮起來 → 接著出現明信片收藏的對話框。點一下畫面可以跳過
    function photo(c, done) {
        const m = root.querySelector('.mg-modal');
        m.className = 'mg-modal shot';
        m.innerHTML =
            `<div class="mg-shot" data-mg="skip"><div class="bg"><img src="${esc(c.img)}" alt=""></div><div class="sc"><img src="${esc(c.img)}" alt=""></div>` +
            '<div class="vf" aria-hidden="true"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><i class="fc"></i>' +
            `<span class="rec">● ${esc(c.name)}</span></div>` +
            `${HERO_BACK}<div class="fl"></div><p class="skip">${esc($t('點一下跳過'))}</p></div>`;
        m.hidden = false;
        const s = m.querySelector('.mg-shot');
        let fin = false;
        const finish = () => {
            if (fin) return;
            fin = true;
            clearShot();
            done();
        };
        s._skip = finish;
        requestAnimationFrame(() => s.classList.add('in'));
        later(900, () => {
            // 取景框：3:2 橫框，放在主角頭上方的風景裡（手機直式畫面也一樣是橫的，和明信片同比例）
            const W = s.clientWidth,
                H = s.clientHeight,
                w = Math.min(W * 0.9, H * 0.36 * 1.5, 560),
                h = w / 1.5,
                t = Math.max(40, H * 0.29 - h / 2),
                l = (W - w) / 2;
            const at = (el, p) => Object.assign(el.style, { left: `${l - p}px`, top: `${t - p}px`, width: `${w + 2 * p}px`, height: `${h + 2 * p}px` });
            at(s.querySelector('.sc'), 0);
            at(s.querySelector('.vf'), 8);
            s.classList.add('aim');
            sfx('focus');
        });
        later(1950, () => {
            s.classList.add('snap');
            sfx('shutter');
        });
        later(2450, () => s.classList.add('print'));
        later(3300, finish);
    }

    // 過關：第一次過這關 → 拍照動畫 + 明信片對話框（照片、景點名稱、介紹文字的位置、收集進度）；重玩已過的關卡就只有村幣。
    // 按鈕：繼續挑戰本國下一關（本國還有下一關才有）、飛往下一國（另選國家）、看收藏、回到地圖
    function win() {
        if (!G) return;
        const o = G.opts;
        o.onWin && o.onWin();
        sfx('win');
        if (o.card && o.card.img && !reduceMotion.matches) photo(o.card, () => G && winCard());
        else winCard();
    }
    function winCard() {
        const o = G.opts,
            c = o.card,
            m = root.querySelector('.mg-modal');
        m.className = 'mg-modal';
        const coin = `<p class="mg-coin"><i class="coin"></i><b>+${o.coins.toLocaleString(I18n.intl)}</b> <span>${esc($t('村幣'))}</span></p>`;
        const lv = o.stay ? level(o.stay.n) : null;
        const stay = o.stay
            ? `<button class="mg-btn mg-stay" data-mg="stay">🧩 ${esc($t('繼續挑戰 第 {n} 關', { n: o.stay.n }))}<small>${esc(o.name)}・${esc($t(lv.name))}</small></button>`
            : '';
        const fly = o.onNext ? `<button class="mg-btn${stay ? ' alt' : ''}" data-mg="next">✈️ ${esc($t('飛往下一國'))}</button>` : '';
        const row =
            `<div class="mg-row">${c ? `<button class="mg-btn alt" data-mg="album">🎴 ${esc($t('回到{name}', { name: o.name }))}</button>` : ''}` +
            `<button class="mg-btn alt" data-mg="close">🗺️ ${esc($t('回到地圖'))}</button></div>`;
        if (!c) {
            setTimeout(() => sfx('coin'), 900);
            modal('<div class="mg-burst" aria-hidden="true"></div>' + `<h2>${esc($t('過關！'))}</h2>` + coin + stay + fly + row);
            return;
        }
        // 明信片：上半是照片，下半是明信片背面的書寫區（景點名稱 + 介紹文字 + 郵票）；介紹文字還沒寫的先畫出空白的書寫線
        const front = c.img ? `<img src="${esc(c.img)}" alt="">` : `<span class="mg-pc-wip">✏️ ${esc($t('明信片繪製中'))}</span>`,
            desc = c.desc
                ? `<p class="ds">${esc(c.desc)}</p>`
                : `<p class="ds empty" aria-label="${esc($t('景點介紹'))}"><i></i><i></i><i></i></p>`,
            stars = Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36}deg;--d:${(i % 3) * 0.12}s"></i>`).join('');
        modal(
            '<div class="mg-rays" aria-hidden="true"></div>' +
                `<h2 class="mg-rv-t">${esc($t('過關！獲得新明信片'))}</h2>` +
                `<div class="mg-pc2"><div class="ph">${front}<b class="mg-new">NEW!</b></div>` +
                `<div class="tx"><div class="nm"><b>${esc(c.name)}</b>${c.en && c.en !== c.name ? `<span>${esc(c.en)}</span>` : ''}</div>${desc}` +
                `<span class="stamp" aria-hidden="true"><img src="${esc(o.flag)}" alt=""></span><i class="mark" aria-hidden="true"></i></div>` +
                `<div class="mg-stars" aria-hidden="true">${stars}</div></div>` +
                `<div class="mg-prog"><span>🎴 ${esc($t('{name} 明信片', { name: o.name }))}</span><b>${c.got} / ${c.total}</b></div>` +
                `<div class="mg-bar"><i style="width:${(100 * (c.got - 1)) / c.total}%"></i></div>` +
                coin +
                stay +
                fly +
                row,
            'reveal',
        );
        // 明信片落定後：NEW! 蓋章、星星噴出、收集進度條往前跑一格
        setTimeout(() => {
            const pc = m.querySelector('.mg-pc2');
            if (!pc) return;
            pc.classList.add('open');
            sfx('pick');
            const bar = m.querySelector('.mg-bar i');
            if (bar) setTimeout(() => (bar.style.width = `${(100 * c.got) / c.total}%`), 450);
        }, 650);
        setTimeout(() => sfx('coin'), 1500);
    }
    // 愛心圖示：亮的是還剩的，灰的是用掉的（最多 5 顆，同 adventure.js 的 MAX_LIVES）
    const HEART = '<svg class="lv-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21L3.2 12.6A5.2 5.2 0 0 1 12 5.6a5.2 5.2 0 0 1 8.8 7z" fill="#ff4d6a"/><path d="M12 21L3.2 12.6A5.2 5.2 0 0 1 7.6 3.9L12 12z" fill="#ff7a8f"/><path d="M12 21l8.8-8.4a5.2 5.2 0 0 0-1.2-6.4L12 12z" fill="#d93250"/></svg>';
    function lose() {
        if (!G) return;
        const n = G.opts.lives ? G.opts.lives() : 0,
            hearts = Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? 'on' : ''}">${HEART}</i>`).join('');
        sfx('lose');
        modal(
            `<h2 class="sad">${esc($t('格子滿了！'))}</h2><p>${esc($t('再想想看哪些方塊先拿，或用下面的道具幫忙。'))}</p>` +
                `<div class="lv-hearts">${hearts}</div><p class="mg-lv">${esc($t('剩 {n} 顆愛心', { n }))}</p>` +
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
    // then：關掉之後要做的事（下一國、本國下一關、看收藏）。過關時 onClose 會讓村幣從對話框飛到主頁的村幣，回傳飛行要多久，
    // 等村幣飛到、數字加上去之後才做下一件事
    function close(then) {
        if (!G) return;
        const { opts, won } = G;
        const ce = won && root.querySelector('.mg-modal:not([hidden]) .mg-coin .coin'),
            from = ce ? ce.getBoundingClientRect() : null;
        clearShot();
        stopAd();
        G = null;
        root.classList.remove('show');
        document.documentElement.classList.remove('mg-on');
        setTimeout(() => {
            if (!G) root.hidden = true;
        }, 260);
        const wait = (opts.onClose && opts.onClose(won, from)) || 0;
        if (then) setTimeout(then, Math.max(320, wait)); // 至少等遊戲視窗收起來、回到地圖
    }

    function onClick(e) {
        if (!G) return;
        const a = e.target.closest('[data-mg]');
        if (a) {
            const k = a.dataset.mg,
                o = G.opts;
            if (k === 'skip') return a._skip && a._skip();
            if (k !== 'out' && k !== 'undo' && k !== 'shuffle') sfx('ui');
            if (k === 'quit') askQuit();
            else if (k === 'close') close();
            else if (k === 'next') close(o.onNext);
            else if (k === 'stay') close(o.onStay);
            else if (k === 'album') close(o.onAlbum);
            else if (k === 'resume') root.querySelector('.mg-modal').hidden = true;
            else if (k === 'revive') revive();
            else if (k === 'giveup') lose();
            else if (k === 'adgo') playAd();
            else if (k === 'adok') claimAd();
            else if (k === 'adno') cancelAd();
            else if (k === 'retry') {
                // 再試一次也要用 1 顆愛心（由 adventure.js 的 play 扣，沒愛心會跳出補愛心的視窗）
                close();
                if (o.onRetry) o.onRetry();
                else start(o);
            } else useTool(k);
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
        G.out = [[], [], []];
        check();
    }
    window.AdvMatch = { start, active: () => !!G, level, _gen: genLevel, _testWin: testWin };
})();
