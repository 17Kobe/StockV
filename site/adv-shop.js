/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 冒險：商店（房子、寵物、交通工具）+ 明信片收藏
 *
 * 地圖右下角 GO 按鈕上方有兩顆按鈕（index.html 的 #advBtns）：
 *   商店：用村幣買東西。房子買了要選一個鄉鎮放（adv-towns.js），放好就畫在地圖上（layoutHomes，每次排版由 adventure.js 呼叫）；
 *         寵物可以「帶去旅行」（跟在主角後面），交通工具可以「乘坐」（主角坐在車上），同時各只能選一個，畫法在 adv-trip.js 的 gear。
 *   明信片：所有國家收集到的景點明信片，點卡片看大圖與介紹，點國名開該國的對話框。
 * 圖都放在 assets/shop/<分類>/<代碼>.svg（依 docs/icon-spec.md：80×80 低多邊形、背景透明、寵物與交通工具朝左畫，主角朝右所以程式裡鏡像）。
 * 還沒畫的東西 CATS 第五欄留空：商店顯示「繪製中」、不能買；補圖時填上檔名即可開賣。
 * 擁有的東西存在冒險進度（adventure.js 的 progress）：homes {代碼: 鄉鎮代碼}、pets / rides [代碼]、pet / ride（目前帶著 / 乘坐的）。
 */
(function () {
    'use strict';
    const $t = I18n.t;
    const NS = 'http://www.w3.org/2000/svg';
    const DIR = 'assets/shop/';

    // [代碼, 中文, English, 價格（村幣）, 圖檔?]
    const CATS = [
        { k: 'house', zh: '房子', icon: '🏠', items: [
            ['cabin', '小木屋', 'Log Cabin', 3000, 'houses/cabin'],
            ['villa', '別墅', 'Villa', 20000],
            ['treehouse', '樹屋', 'Treehouse', 6000],
            ['beach', '海邊小屋', 'Beach Hut', 8000],
            ['snow', '雪屋', 'Snow House', 5000],
            ['houseboat', '船屋', 'Houseboat', 12000],
        ] },
        { k: 'pet', zh: '寵物', icon: '🐶', items: [
            ['golden', '黃金獵犬', 'Golden Retriever', 1500, 'pets/golden'],
            ['shiba', '柴犬', 'Shiba Inu', 1500],
            ['corgi', '柯基', 'Corgi', 1500],
            ['husky', '雪橇犬', 'Siberian Husky', 1800],
        ] },
        { k: 'ride', zh: '交通工具', icon: '🚗', items: [
            ['bike', '腳踏車', 'Bicycle', 800],
            ['camper', '露營車', 'Camper Van', 15000],
            ['sailboat', '帆船', 'Sailboat', 12000],
            ['car', '汽車', 'Classic Car', 5000, 'rides/car'],
        ] },
    ].map((c) => ({ ...c, items: c.items.map(([id, zh, en, price, art]) => ({ id, zh, en, price, art: art || null, cat: c.k })) }));
    const byCat = Object.fromEntries(CATS.map((c) => [c.k, c]));
    const items = Object.fromEntries(CATS.flatMap((c) => c.items.map((it) => [it.id, it])));
    const src = (id) => (items[id] && items[id].art ? `${DIR}${items[id].art}.svg` : null);

    const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
    const fmt = (n) => Math.round(n).toLocaleString(I18n.intl);
    const sfx = (n) => window.Sfx && Sfx.play(n);
    // 中文、日文直接用字典（日文常和中文同字）；其他語言字典沒有就用英文名
    function nameOf(o) {
        if (/^(zh|ja)/.test(I18n.lang)) return $t(o.zh);
        const t = $t(o.zh);
        return t !== o.zh ? t : o.en;
    }
    function townName(id) {
        const t = window.AdvTowns && AdvTowns.byId[id];
        if (!t) return '';
        return /^(zh|ja)/.test(I18n.lang) ? `${$t(t.region)}${$t(t.zh)}` : `${nameOf(t)}, ${nameOf({ zh: t.region, en: t.regionEn })}`;
    }

    // 兩顆按鈕的圖示：自己畫的 SVG（emoji 各平台長得不一樣）
    const SHOP_SVG =
        '<svg viewBox="0 0 48 48" aria-hidden="true"><polygon points="8,20 40,20 40,42 8,42" fill="#f6e7c8"/><polygon points="40,20 43,18 43,40 40,42" fill="#c9b58e"/>' +
        '<polygon points="19,28 29,28 29,42 19,42" fill="#3fa59a"/><polygon points="19,28 22,28 22,42 19,42" fill="#5fc2b6"/>' +
        '<polygon points="10,26 16,26 16,33 10,33" fill="#ffd77a"/><polygon points="32,26 38,26 38,33 32,33" fill="#ffd77a"/>' +
        '<polygon points="6,12 42,12 44,21 4,21" fill="#e84a3c"/><polygon points="12,12 18,12 17.6,21 10.4,21" fill="#fff6e2"/><polygon points="24,12 30,12 30.4,21 23.6,21" fill="#fff6e2"/><polygon points="36,12 42,12 44,21 36.8,21" fill="#fff6e2"/>' +
        '<polygon points="4,21 10.4,21 7.2,24.6" fill="#c8362a"/><polygon points="10.4,21 17.6,21 14,24.6" fill="#e8dcc0"/><polygon points="17.6,21 23.6,21 20.6,24.6" fill="#c8362a"/><polygon points="23.6,21 30.4,21 27,24.6" fill="#e8dcc0"/><polygon points="30.4,21 36.8,21 33.6,24.6" fill="#c8362a"/><polygon points="36.8,21 44,21 40.4,24.6" fill="#e8dcc0"/>' +
        '<polygon points="8,6 40,6 42,12 6,12" fill="#24406b"/><polygon points="15,7.4 33,7.4 33,10.6 15,10.6" fill="#ffd24a"/></svg>';
    const CARD_SVG =
        '<svg viewBox="0 0 48 48" aria-hidden="true"><polygon points="9,13 41,8 44,33 12,38" fill="#c9b58e"/><polygon points="5,15 37,12 38,38 6,41" fill="#fffdf6"/>' +
        '<polygon points="8,18 34,15.6 34.6,32 8.6,34.4" fill="#7cc5e8"/><polygon points="8.4,27 16,21 22,26 27,22 34.4,28 34.6,32 8.6,34.4" fill="#5aa35a"/><polygon points="16,21 22,26 12,30" fill="#7fc46f"/>' +
        '<polygon points="24,17 28,16.6 28.4,20.4 24.4,20.8" fill="#ffd24a"/><polygon points="6,41 38,38 38,39.6 6,42.6" fill="#d8c6a2"/></svg>';

    let A = null, // window.Adventure
        host = null,
        gHomes = null;
    const homeEls = {};
    let view = null; // 商店目前的畫面：{ mode: 'shop', tab } 或 { mode: 'pick', id, cc, region }
    let confirmId = null,
        confirmT = 0;
    let album = null; // 明信片收藏：{ all: 是否顯示全部國家 }

    function init(opts) {
        A = window.Adventure;
        host = A.host();
        gHomes = opts.layer;
        gHomes.addEventListener('click', (e) => {
            const h = e.target.closest('[data-home]');
            if (h) openShop('house');
        });
        gHomes.addEventListener('keydown', (e) => {
            const h = e.target.closest('[data-home]');
            if (h && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                openShop('house');
            }
        });
        const shopBtn = document.getElementById('advShopBtn'),
            cardBtn = document.getElementById('advCardsBtn');
        if (shopBtn) {
            shopBtn.querySelector('.ic').innerHTML = SHOP_SVG;
            shopBtn.addEventListener('click', () => openShop());
        }
        if (cardBtn) {
            cardBtn.querySelector('.ic').innerHTML = CARD_SVG;
            cardBtn.addEventListener('click', () => openAlbum());
        }
    }

    /* ---------- 地圖上的房子 ---------- */
    // 和國旗圖釘一樣跟著地圖縮放（ps）；回傳佔的範圍，其他裝飾圖示會避開
    function layoutHomes({ xy, W, H, ps }) {
        const p = A.progress(),
            out = [],
            seen = new Set();
        for (const [id, town] of Object.entries(p.homes)) {
            const t = window.AdvTowns && AdvTowns.byId[town],
                s = src(id);
            if (!t || !s) continue;
            seen.add(id);
            let g = homeEls[id];
            if (!g) {
                g = homeEls[id] = document.createElementNS(NS, 'g');
                g.setAttribute('class', 'adv-home');
                g.setAttribute('data-home', id);
                g.setAttribute('tabindex', '0');
                g.setAttribute('role', 'button');
                g._img = document.createElementNS(NS, 'image');
                g._img.setAttribute('href', s);
                g._tt = document.createElementNS(NS, 'title');
                g.append(g._img, g._tt);
                gHomes.appendChild(g);
            }
            const label = `${nameOf(items[id])} · ${townName(town)}`;
            if (g._tt.textContent !== label) {
                g._tt.textContent = label;
                g.setAttribute('aria-label', label);
            }
            const [x, y] = xy(t.lon, t.lat),
                sz = Math.round(34 * ps);
            const vis = x > -sz && x < W + sz && y > -sz && y < H + sz * 2;
            g.style.display = vis ? '' : 'none';
            if (!vis) continue;
            if (g._sz !== sz) {
                g._sz = sz;
                g._img.setAttribute('x', -sz / 2);
                g._img.setAttribute('y', -sz * 0.97);
                g._img.setAttribute('width', sz);
                g._img.setAttribute('height', sz);
            }
            g.setAttribute('transform', `translate(${Math.round(x)},${Math.round(y)})`);
            out.push({ x: x - sz / 2, y: y - sz, w: sz, h: sz });
        }
        for (const id in homeEls)
            if (!seen.has(id)) {
                homeEls[id].remove();
                delete homeEls[id];
            }
        return out;
    }

    /* ---------- 商店 ---------- */
    function coinsHtml(p) {
        return `<div class="adv-coins" title="${esc($t('村幣'))}"><i class="coin"></i><span>${esc($t('村幣'))}</span><b>${fmt(p.coins)}</b></div>`;
    }
    function artHtml(it) {
        const s = src(it.id);
        return s
            ? `<img src="${s}" alt="" decoding="async"${it.cat !== 'house' ? ' class="flip"' : ''}>`
            : `<span class="wip"><span class="pen">✏️</span>${esc($t('繪製中'))}</span>`;
    }
    const owns = (p, it) => (it.cat === 'house' ? it.id in p.homes : (it.cat === 'pet' ? p.pets : p.rides).includes(it.id));
    function itemHtml(p, it) {
        const own = owns(p, it),
            drawn = !!it.art;
        let st, btn;
        if (!drawn) {
            st = `<span class="pr"><i class="coin"></i>${fmt(it.price)}</span>`;
            btn = `<button class="gbtn shop-btn" disabled>${esc($t('即將推出'))}</button>`;
        } else if (!own) {
            const poor = p.coins < it.price,
                ask = confirmId === it.id;
            st = `<span class="pr${poor ? ' poor' : ''}"><i class="coin"></i>${fmt(it.price)}</span>`;
            btn = poor
                ? `<button class="gbtn shop-btn" disabled>${esc($t('村幣不足'))}</button>`
                : `<button class="gbtn shop-btn buy${ask ? ' ask' : ''}" data-shop-act="buy" data-id="${it.id}">${esc($t(ask ? '確定購買？' : '購買'))}</button>`;
        } else if (it.cat === 'house') {
            const town = p.homes[it.id];
            st = town ? `<span class="at">📍 ${esc(townName(town))}</span>` : `<span class="at">${esc($t('還沒放到地圖上'))}</span>`;
            btn =
                `<button class="gbtn shop-btn" data-shop-act="pick" data-id="${it.id}">${esc($t(town ? '搬家' : '選擇位置'))}</button>` +
                (town ? `<button class="gbtn shop-btn see" data-shop-act="see" data-id="${it.id}" aria-label="${esc($t('在地圖上看'))}" title="${esc($t('在地圖上看'))}">🔍</button>` : '');
        } else {
            const on = (it.cat === 'pet' ? p.pet : p.ride) === it.id;
            st = `<span class="at">${esc($t(it.cat === 'pet' ? (on ? '陪主角旅行中' : '在家休息') : on ? '主角正在乘坐' : '停在車庫'))}</span>`;
            btn = `<button class="gbtn shop-btn use${on ? ' on' : ''}" data-shop-act="use" data-id="${it.id}" aria-pressed="${on}">${esc($t(it.cat === 'pet' ? (on ? '✓ 帶著走' : '帶去旅行') : on ? '✓ 乘坐中' : '乘坐'))}</button>`;
        }
        return (
            `<div class="shop-item${own ? ' own' : ''}${drawn ? '' : ' soon'}"><div class="art">${artHtml(it)}${own ? `<i class="tag">${esc($t('已擁有'))}</i>` : ''}</div>` +
            `<div class="nm">${esc(nameOf(it))}</div><div class="st">${st}</div><div class="act">${btn}</div></div>`
        );
    }
    const NOTE = {
        house: '買了房子可以選一個鄉鎮放，地圖上就會出現你的房子；之後可以免費搬家。',
        pet: '寵物可以帶去旅行，會跟在主角後面；一次帶一隻。',
        ride: '交通工具買了可以乘坐，主角在地圖上就坐在上面；一次乘坐一種。',
    };
    function shopHtml() {
        const p = A.progress();
        const tabs = CATS.map(
            (c) => `<button class="shop-tab${c.k === view.tab ? ' on' : ''}" role="tab" aria-selected="${c.k === view.tab}" data-shop-act="tab" data-k="${c.k}"><span>${c.icon}</span>${esc($t(c.zh))}</button>`,
        ).join('');
        const body =
            view.mode === 'pick'
                ? pickHtml(p)
                : `<div class="shop-tabs" role="tablist">${tabs}</div><div class="shop-grid">${byCat[view.tab].items.map((it) => itemHtml(p, it)).join('')}</div>` +
                  `<p class="small">${esc($t(NOTE[view.tab]))}</p>`;
        return (
            `<div class="adv-shop"><div class="hd"><span class="shop-ic">${SHOP_SVG}</span><div><div class="nm">${esc($t('商店'))}</div>` +
            `<div class="sym">${esc($t('用村幣買房子、寵物和交通工具'))}</div></div>${coinsHtml(p)}</div>${body}</div>`
        );
    }
    // 選鄉鎮：國家 → 縣市 → 鄉鎮（目前只有台灣宜蘭縣，資料在 adv-towns.js）
    function pickHtml(p) {
        const it = items[view.id],
            cur = p.homes[view.id] || '';
        const cs = window.AdvTowns ? AdvTowns.countries : [];
        const c = cs.find((x) => x.cc === view.cc) || cs[0];
        if (!c) return '';
        const r = c.regions.find((x) => x.zh === view.region) || c.regions[0];
        const ctabs =
            cs.length > 1
                ? `<div class="shop-tabs">${cs.map((x) => `<button class="shop-tab${x === c ? ' on' : ''}" data-shop-act="cc" data-cc="${x.cc}"><img src="${A.flagSrc(x.cc)}" alt="">${esc(A.name(x.cc))}</button>`).join('')}</div>`
                : '';
        const rtabs = `<div class="pick-rg">${c.regions.map((x) => `<button class="${x === r ? 'on' : ''}" data-shop-act="rg" data-rg="${esc(x.zh)}">${esc(nameOf(x))}</button>`).join('')}</div>`;
        const towns = r.towns.map((t) => `<button class="pick-t${t.id === cur ? ' on' : ''}" data-shop-act="town" data-town="${t.id}">${t.id === cur ? '📍 ' : ''}${esc(nameOf(t))}</button>`).join('');
        return (
            `<div class="shop-pick"><button class="pick-back" data-shop-act="back">‹ ${esc($t('商店'))}</button>` +
            `<div class="pick-hd"><span class="art"><img src="${src(it.id)}" alt=""></span><div><b>${esc($t('要把{name}放在哪裡？', { name: nameOf(it) }))}</b>` +
            `<span>${esc($t('選一個鄉鎮，房子就會出現在地圖上'))}</span></div></div>` +
            `${ctabs}<div class="pick-cc"><img src="${A.flagSrc(c.cc)}" alt="">${esc(A.name(c.cc))}</div>${rtabs}<div class="pick-grid">${towns}</div>` +
            `<p class="small">${esc($t('目前先開放台灣宜蘭縣的鄉鎮，之後會陸續加入更多地方。'))}</p></div>`
        );
    }
    function openShop(tab) {
        if (!A) return;
        view = { mode: 'shop', tab: tab || (view && view.tab) || 'house' };
        confirmId = null;
        sfx('open');
        host.showSheet(shopHtml(), 'adv shop');
        const box = document.querySelector('#sheet .box');
        if (box) box.addEventListener('click', onShopClick);
    }
    function rerender() {
        const box = document.querySelector('#sheet .adv-shop');
        if (!box) return;
        const y = box.parentElement.scrollTop;
        box.outerHTML = shopHtml();
        const nb = document.querySelector('#sheet .box');
        if (nb) nb.scrollTop = y;
    }
    function onShopClick(e) {
        const a = e.target.closest('[data-shop-act]');
        if (!a || !view) return;
        const act = a.dataset.shopAct,
            it = items[a.dataset.id];
        if (act === 'tab') {
            view = { mode: 'shop', tab: a.dataset.k };
            confirmId = null;
        } else if (act === 'buy') return buy(it);
        else if (act === 'pick') view = { mode: 'pick', id: it.id, cc: null, region: null };
        else if (act === 'see') return seeHome(it.id);
        else if (act === 'use') return equip(it);
        else if (act === 'back') view = { mode: 'shop', tab: 'house' };
        else if (act === 'cc') view = { ...view, cc: a.dataset.cc, region: null };
        else if (act === 'rg') view = { ...view, region: a.dataset.rg };
        else if (act === 'town') return place(view.id, a.dataset.town);
        rerender();
    }
    // 購買：第一次按變成「確定購買？」，3 秒內再按一次才扣村幣
    function buy(it) {
        const p = A.progress();
        if (!it || !it.art || owns(p, it)) return;
        if (p.coins < it.price) {
            sfx('deny');
            return rerender();
        }
        if (confirmId !== it.id) {
            confirmId = it.id;
            clearTimeout(confirmT);
            confirmT = setTimeout(() => {
                confirmId = null;
                rerender();
            }, 3000);
            return rerender();
        }
        clearTimeout(confirmT);
        confirmId = null;
        p.coins -= it.price;
        if (it.cat === 'house') p.homes[it.id] = '';
        else if (it.cat === 'pet') {
            p.pets.push(it.id);
            p.pet = it.id; // 買了就直接帶著走、直接乘坐
        } else {
            p.rides.push(it.id);
            p.ride = it.id;
        }
        A.saveProgress(p);
        sfx('coin');
        host.coins(p.coins);
        host.toast(`🎉 ${$t('買到了 {name}！', { name: nameOf(it) })}`);
        if (it.cat === 'house') view = { mode: 'pick', id: it.id, cc: null, region: null };
        else if (window.AdvTrip) AdvTrip.gear();
        rerender();
    }
    // 帶著走 / 乘坐：同一類一次只能一個，再按一次就取消
    function equip(it) {
        const p = A.progress(),
            k = it.cat === 'pet' ? 'pet' : 'ride';
        if (!owns(p, it)) return;
        p[k] = p[k] === it.id ? null : it.id;
        A.saveProgress(p);
        sfx('ui');
        if (window.AdvTrip) AdvTrip.gear();
        rerender();
    }
    function place(id, town) {
        const p = A.progress(),
            t = window.AdvTowns && AdvTowns.byId[town];
        if (!t || !(id in p.homes)) return;
        p.homes[id] = town;
        A.saveProgress(p);
        sfx('coin');
        host.toast(`🏡 ${$t('{name}已經放在 {town}', { name: nameOf(items[id]), town: townName(town) })}`);
        seeHome(id);
    }
    // 關掉商店、鏡頭移到房子那裡
    function seeHome(id) {
        const t = window.AdvTowns && AdvTowns.byId[A.progress().homes[id]];
        const sh = document.getElementById('sheet');
        if (sh) sh.hidden = true;
        if (host.relayout) host.relayout();
        if (t && host.fit) host.fit([[t.lon, t.lat]], 12);
    }

    /* ---------- 明信片收藏 ---------- */
    function albumHtml() {
        const p = A.progress();
        const rows = A.countries.map((c) => ({ c, got: A.collected(p, c) }));
        const total = rows.reduce((s, r) => s + r.c.spots.length, 0),
            have = rows.reduce((s, r) => s + r.got.length, 0),
            nc = rows.filter((r) => r.got.length).length;
        // 有收集的國家排前面（收集越多越前面），其餘照原本的順序
        const list = (album.all ? rows : rows.filter((r) => r.got.length)).sort((a, b) => (b.got.length > 0) - (a.got.length > 0) || b.got.length - a.got.length);
        const tabs =
            `<div class="shop-tabs" role="tablist"><button class="shop-tab${album.all ? '' : ' on'}" data-alb-act="mode" data-all="0">🎴 ${esc($t('已收集'))}</button>` +
            `<button class="shop-tab${album.all ? ' on' : ''}" data-alb-act="mode" data-all="1">🌏 ${esc($t('全部國家'))}</button></div>`;
        const body = list.length
            ? list
                  .map(({ c, got }) => {
                      const cards = c.spots
                          .map((s, i) => {
                              const ok = got.includes(i);
                              if (!ok && !album.all) return '';
                              const th = s.img ? `<img src="${A.pcDir}${s.img}-s.webp" alt="" loading="lazy">` : A.backHtml(c, 'mini', '明信片繪製中');
                              return ok
                                  ? `<button class="alb-t got" data-alb-act="card" data-id="${c.id}" data-i="${i}"><span class="th">${th}</span><span class="sn">${esc(A.spotName(s))}</span></button>`
                                  : `<span class="alb-t"><span class="th">${th}<i class="lock">${A.lockSvg}</i></span><span class="sn">${esc(A.spotName(s))}</span></span>`;
                          })
                          .join('');
                      return (
                          `<section class="alb-c" style="--band:${c.band}"><button class="alb-h" data-alb-act="country" data-id="${c.id}"><img src="${A.flagSrc(c.id)}" alt="">` +
                          `<b>${esc(A.name(c.id))}</b><em>${got.length} / ${c.spots.length}</em><span class="go">${esc($t('去挑戰'))} ›</span></button><div class="alb-g">${cards}</div></section>`
                      );
                  })
                  .join('')
            : `<div class="alb-empty"><span>${CARD_SVG}</span><b>${esc($t('還沒有明信片'))}</b><p>${esc($t('按右下角 GO 出發，每過一關就能拿到一張該國的景點明信片！'))}</p></div>`;
        return (
            `<div class="adv-albpg"><div class="hd"><span class="shop-ic">${CARD_SVG}</span><div><div class="nm">${esc($t('明信片收藏'))}</div>` +
            `<div class="sym">${esc($t('已收集 {n} / {t} 張・{c} 個國家', { n: have, t: total, c: nc }))}</div></div></div>` +
            `<div class="alb-bar"><i style="width:${total ? ((have / total) * 100).toFixed(1) : 0}%"></i></div>${tabs}<div class="alb-list">${body}</div></div>`
        );
    }
    function cardView(id, i) {
        const c = A.byId[id],
            s = c && c.spots[i];
        if (!s) return;
        const box = document.querySelector('#sheet .box');
        if (!box) return;
        closeCard();
        const face = s.img ? `<img src="${A.pcDir}${s.img}.webp" alt="" decoding="async">` : A.backHtml(c, 'big', '明信片繪製中');
        const v = document.createElement('div');
        v.className = 'alb-view';
        v.dataset.albAct = 'close';
        v.innerHTML =
            `<div class="pc"><div class="ph">${face}</div><div class="cap"><img src="${A.flagSrc(c.id)}" alt=""><div><b>${esc(A.spotName(s))}</b>` +
            `<span>${esc(A.name(c.id))}・${esc($t('第 {n} 關獎勵', { n: i + 1 }))}</span></div></div>${s.desc ? `<p>${esc($t(s.desc))}</p>` : ''}</div>` +
            `<span class="hint">${esc($t('點一下關閉'))}</span>`;
        box.appendChild(v);
        sfx('open');
    }
    const closeCard = () => document.querySelectorAll('#sheet .alb-view').forEach((v) => v.remove());
    function openAlbum() {
        if (!A) return;
        const p = A.progress();
        album = { all: !A.countries.some((c) => A.collected(p, c).length) }; // 一張都沒有時直接看全部
        sfx('open');
        host.showSheet(albumHtml(), 'adv album');
        const box = document.querySelector('#sheet .box');
        if (box) box.addEventListener('click', onAlbumClick);
    }
    function onAlbumClick(e) {
        const a = e.target.closest('[data-alb-act]');
        if (!a || !album) return;
        const act = a.dataset.albAct;
        if (act === 'close') closeCard();
        else if (act === 'card') cardView(a.dataset.id, +a.dataset.i);
        else if (act === 'country') A.open(a.dataset.id);
        else if (act === 'mode') {
            album.all = a.dataset.all === '1';
            const pg = document.querySelector('#sheet .adv-albpg');
            if (pg) pg.outerHTML = albumHtml();
        }
    }

    window.AdvShop = { init, layoutHomes, openShop, openAlbum, src, items };
})();
