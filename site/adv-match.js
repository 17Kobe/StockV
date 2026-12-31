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
    const COLS = 7, // 桌面寬 7 個方塊、高 8 個方塊；上層方塊可以錯開半格
        ROWS = 8,
        TRAY = 7,
        RATIO = 1.12, // 方塊高 / 寬
        STACK_Z = 50; // 下方兩疊牌的層級從這裡起算，一定蓋在桌面方塊上（兩者不重疊，只是排序用）
    // 圖案：通用的旅行小物 + 各國特色（排前面優先用）+ 該國國旗。只挑各平台都有的舊版 emoji
    const POOL = ['🍎', '🍩', '🎈', '🧸', '🎒', '📷', '🧳', '🍦', '🌵', '🎸', '👒', '🍉', '⚓', '🌻', '🍰', '🚲', '🍓', '🎁'];
    const LOCAL = {
        tw: ['🍍', '🏮'], jp: ['🍣', '🗻'], kr: ['🍜', '🥢'], us: ['🍔', '🗽'], fr: ['🥐', '🍷'], it: ['🍕', '🍝'],
        cn: ['🥟', '🐼'], th: ['🐘', '🥭'], gb: ['☕', '💂'], au: ['🦘', '🐨'], br: ['⚽', '🦜'], mx: ['🌮', '🌶️'],
        in: ['🍛', '🐅'], eg: ['🐫', '🏺'], ca: ['🍁', '🏒'], nl: ['🌷', '🧀'], ch: ['🧀', '⛷️'], de: ['🥨', '🍺'],
        es: ['🥘', '💃'], nz: ['🥝', '🐑'], ke: ['🦒', '🦁'], ru: ['🐻', '🪆'], gr: ['🏛️', '🫒'], tr: ['🎈', '☕'],
        ae: ['🐪', '🏙️'], sa: ['🐪', '🌴'], sg: ['🦁', '🌺'], hk: ['🥮', '⛴️'], vn: ['🍜', '🛵'], ph: ['🥭', '🏝️'],
        id: ['🌋', '🏝️'], my: ['🌴', '🐒'], is: ['🌋', '🐴'], no: ['🐟', '⛵'], se: ['🦌', '❄️'], fi: ['🎅', '🦌'],
        pe: ['🦙', '🏔️'], ar: ['🥩', '🐧'], cl: ['🍷', '🗿'], pt: ['🐟', '🚋'], at: ['🎻', '🏔️'], ma: ['🐫', '🏜️'],
        za: ['🦓', '🦏'], np: ['🏔️', '🐐'], ie: ['🍀', '🐑'], cz: ['🍺', '🏰'], cu: ['🚗', '🎺'], co: ['☕', '🌺'],
        lk: ['🍵', '🐘'], kh: ['🛕', '🐘'],
    };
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
    function genLevel(n, cid) {
        const layers = Math.min(7, 2 + n),
            nTypes = Math.min(12, 5 + n),
            target = Math.min(105, 30 + 12 * n),
            maxOpen = n <= 2 ? 2 : 3;
        let tiles = [],
            prev = [],
            lastOff = null;
        const OFFS = [
            [0, 0],
            [1, 1],
            [1, 0],
            [0, 1],
        ];
        for (let l = 0; l < layers; l++) {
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
                        if (l > 0 && !prev.some((q) => Math.abs(q.x - t.x) < 2 && Math.abs(q.y - t.y) < 2)) continue; // 下面要有東西撐著
                        cur.push(t);
                    }
                }
            tiles.push(...cur);
            prev = cur;
            lastOff = off;
        }
        // 第 2 關起，桌面下方左右各一疊牌（一次只看得到最上面那張）
        const stacks = [];
        if (n >= 2) {
            const h = Math.min(6, n + 1),
                y0 = ROWS * 2 + 0.7;
            for (const x of [1, COLS * 2 - 5]) for (let i = 0; i < h; i++) stacks.push({ x, y: y0 + (h - 1 - i) * 0.24, z: STACK_Z + i, stack: true });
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
        const local = [...new Set(LOCAL[cid] || [])];
        const kinds = [{ flag: true }, ...local.map((e) => ({ e })), ...shuffle(POOL.filter((e) => !local.includes(e))).map((e) => ({ e }))].slice(0, nTypes);
        const kindOrder = shuffle(kinds.map((_, i) => i));
        let next = 0;
        const open = [];
        order.forEach((t, i) => {
            const R = order.length - i,
                need = open.reduce((s, g) => s + g.left, 0);
            let g;
            if (!open.length || (open.length < maxOpen && R > need && Math.random() < 0.45)) {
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
        return { tiles, kinds, rowsH: stacks.length ? ROWS * 2 + 0.7 + 2 + 0.24 * 5 : ROWS * 2 };
    }

    /* ---------- 畫面 ---------- */
    let G = null; // 目前這一局
    let root = null;
    const TOOLS = [
        ['out', '移出', '<svg viewBox="0 0 24 24"><path d="M12 3l6 6h-4v6h-4V9H6z" fill="#fff"/><path d="M4 17h16v4H4z" fill="#d7f5b8"/></svg>'],
        ['undo', '復原', '<svg viewBox="0 0 24 24"><path d="M9 4L3 9.5 9 15v-3.6c4.4 0 7.4 1.2 9.6 4.6-.6-5.2-3.7-9-9.6-9.6z" fill="#fff"/></svg>'],
        ['shuffle', '洗牌', '<svg viewBox="0 0 24 24"><path d="M15 4h5v5l-1.8-1.8-3.6 3.6-1.4-1.4 3.6-3.6zM4 6.4L5.4 5 19 18.6 17.6 20zM13.6 15l1.4-1.4 3.2 3.2L20 15v5h-5l1.8-1.8z" fill="#fff"/></svg>'],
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
            '<div class="mg-plate"><i class="mg-dots"><b></b><b></b><b></b></i><span class="mg-title"></span></div><div class="mg-left"></div></div>' +
            '<div class="mg-play"><div class="mg-out"></div><div class="mg-tray"></div></div>' +
            `<div class="mg-tools">${TOOLS.map(([k, label, svg]) => `<button class="mg-tool" data-mg="${k}" aria-label="${esc($t(label))}">${svg}<i>1</i><span>${esc($t(label))}</span></button>`).join('')}</div>` +
            '<div class="mg-modal" hidden></div></div>';
        document.body.appendChild(root);
        root.addEventListener('click', onClick);
        window.addEventListener('resize', () => G && layout());
        window.addEventListener('keydown', (e) => {
            if (G && !root.hidden && e.key === 'Escape') askQuit();
        });
    }

    function start(opts) {
        if (!root) build();
        G = {
            opts,
            ...genLevel(opts.stage, opts.id),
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
            const k = G.kinds[t.type];
            b.innerHTML = k.flag ? `<img src="${esc(opts.flag)}" alt="">` : `<span>${k.e}</span>`;
            b.style.animationDelay = `${Math.round(t.z * 70 + Math.random() * 160)}ms`;
            t.el = b;
            play.appendChild(b);
        }
        root.querySelector('.mg-title').textContent = `${opts.name} · ${$t('第 {n} 關', { n: opts.stage })}`;
        root.querySelector('.mg-modal').hidden = true;
        root.hidden = false;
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
        // 寬：桌面 7 塊、格子 7 塊加邊框；高：桌面 + 暫放區（1 塊高）+ 格子（1.3 塊高）
        const u = Math.max(8, Math.min((pw - 8) / (COLS * 2 + 1.6), (ph - 16) / ((G.rowsH + 2.1 + 2.7) * RATIO)));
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
            trayY = ph - trayH - 4,
            outY = trayY - th - gap * 3,
            boardH = G.rowsH * uh,
            by = Math.max(4, (outY - gap * 2 - boardH) / 2);
        const tray = root.querySelector('.mg-tray');
        Object.assign(tray.style, { left: `${trayX}px`, top: `${trayY}px`, width: `${trayW}px`, height: `${trayH}px` });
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
        root.querySelector('.mg-left').textContent = $t('剩 {n} 塊', { n: left });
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
                const kd = G.kinds[t.type];
                t.el.innerHTML = kd.flag ? `<img src="${esc(G.opts.flag)}" alt="">` : `<span>${kd.e}</span>`;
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
    function modal(html) {
        const m = root.querySelector('.mg-modal');
        m.innerHTML = `<div class="mg-card">${html}</div>`;
        m.hidden = false;
    }
    function win() {
        if (!G) return;
        const o = G.opts;
        o.onWin && o.onWin();
        sfx('win');
        setTimeout(() => sfx('coin'), 900);
        const card = o.card
            ? `<div class="mg-pc">${o.card.img ? `<img src="${esc(o.card.img)}" alt="">` : `<span class="mg-pc-wip">✏️ ${esc($t('明信片繪製中'))}</span>`}</div>` +
              `<p class="mg-got">🎴 ${esc($t('獲得明信片：{name}', { name: o.card.name }))}</p>`
            : '';
        modal(
            '<div class="mg-burst" aria-hidden="true"></div>' +
                `<h2>${esc($t('過關！'))}</h2>` +
                card +
                `<p class="mg-coin"><i class="coin"></i>+${o.coins.toLocaleString(I18n.intl)} <span>${esc($t('村幣'))}</span></p>` +
                `<button class="mg-btn" data-mg="close">${esc($t('回到地圖'))}</button>`,
        );
    }
    function lose() {
        if (!G) return;
        sfx('lose');
        modal(
            `<h2 class="sad">${esc($t('格子滿了！'))}</h2><p>${esc($t('再想想看哪些方塊先拿，或用下面的道具幫忙。'))}</p>` +
                `<button class="mg-btn" data-mg="retry">${esc($t('再試一次'))}</button><button class="mg-btn alt" data-mg="close">${esc($t('回到地圖'))}</button>`,
        );
    }
    function askQuit() {
        if (!G || !root.querySelector('.mg-modal').hidden) return;
        if (G.over && G.won) return close();
        modal(
            `<h2 class="sad">${esc($t('要放棄這一關嗎？'))}</h2><p>${esc($t('離開不會得到獎勵，下次再挑戰會是新的牌局。'))}</p>` +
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
            if (k === 'quit' || k === 'close' || k === 'resume' || k === 'retry') sfx('ui');
            if (k === 'quit') askQuit();
            else if (k === 'close') close();
            else if (k === 'resume') root.querySelector('.mg-modal').hidden = true;
            else if (k === 'retry') start(G.opts);
            else useTool(k);
            return;
        }
        const b = e.target.closest('.mg-t');
        if (b) pick(G.tiles[+b.dataset.id]);
    }

    window.AdvMatch = { start, active: () => !!G, _gen: genLevel };
})();
