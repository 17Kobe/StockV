/* 冒險：主角 + 飛機（仿快打旋風選完角色後，飛機沿著虛線飛過世界地圖到下一個對手的國家）
 *
 * 主角平常站在目前所在的國家（進度的 at），腳下一圈金色光環、頭上掛國名，看得出停在哪一國。
 * 按右下角 GO：鏡頭拉到能看到出發地與目的地 → 金色準星在還沒全破的國家之間跳來跳去，越跳越慢，停在隨機選中的國家 →
 * 主角往前走幾步、飛機降落在旁邊、主角跳上飛機 → 飛機沿弧線飛過去（後面拖一條虛線）→ 主角跳下飛機 →
 * 「抵達 ○○」字卡 → 自動開始拼拼樂（adv-match.js），不用再按。
 * 在國家對話框按「開始挑戰」也一樣飛過去再開始（已經在那一國就直接開始）。
 *
 * 畫在 #stage 上獨立的一張 SVG（#advfx），不在 #map 裡：飛行鏡頭時 #map 的圖示會淡出，主角和飛機要一直看得到。
 * 每一幀用國家的經緯度重新換算螢幕座標，動畫途中鏡頭在動也會跟著走。
 */
(function () {
    'use strict';
    const $t = I18n.t;
    const NS = 'http://www.w3.org/2000/svg';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

    // 主角：戴探險帽、背紅色大背包（上面捲著藍色睡墊）、圍橘色圍巾的小旅人。低多邊形面＋明暗三階，腳底在 (0,0)、面向右；
    // 腿和手臂分開，走路時擺動；圍巾尾巴會飄
    const HERO_SVG =
        '<g class="hr-shadow"><polygon points="-11,-1.5 -5,-3.5 7,-3.5 12,-1.5 7,1 -5,1" fill="#000" opacity=".2"/></g>' +
        '<g class="hr-bob">' +
        '<g class="hr-leg b">' +
        '<polygon points="-4.6,-13 -1,-13 -1.2,-5 -4.4,-5" fill="#e9ad7f"/>' +
        '<polygon points="-4.8,-6 -0.8,-6 -0.8,-4 -4.8,-4" fill="#e8e2d6"/>' +
        '<polygon points="-5.6,-4.4 -0.6,-4.4 1.6,-2.4 1.6,-0.6 -5.8,-0.6" fill="#5a3418"/><polygon points="-5.8,-1.6 1.6,-1.6 1.6,-0.4 -5.8,-0.4" fill="#3a2010"/>' +
        '</g>' +
        '<g class="hr-leg f">' +
        '<polygon points="0.6,-13 4.4,-13 4.2,-5 0.8,-5" fill="#f7c79c"/>' +
        '<polygon points="0.4,-6 4.6,-6 4.6,-4 0.4,-4" fill="#ffffff"/>' +
        '<polygon points="0,-4.4 5,-4.4 7.4,-2.4 7.4,-0.6 -0.2,-0.6" fill="#7a4a22"/><polygon points="-0.2,-1.6 7.4,-1.6 7.4,-0.4 -0.2,-0.4" fill="#4a2a12"/>' +
        '<polygon points="1,-4.4 4,-4.4 3.4,-3.4 1.4,-3.4" fill="#a8703c"/>' +
        '</g>' +
        '<polygon points="-15,-30 -7,-31 -6,-15 -14.5,-15.5" fill="#d9442e"/>' +
        '<polygon points="-15,-30 -11,-31 -11,-15.3 -14.5,-15.5" fill="#f0634a"/>' +
        '<polygon points="-15.5,-22 -9,-22.5 -9,-17 -15,-17" fill="#b8341f"/>' +
        '<polygon points="-13.6,-21 -11,-21.2 -11,-19.6 -13.6,-19.4" fill="#ffd24a"/>' +
        '<polygon points="-16.5,-33.5 -6,-34 -5.5,-30.5 -16.5,-30" fill="#3fa9e0"/><polygon points="-16.5,-33.5 -6,-34 -6.2,-32.4 -16.5,-32" fill="#7cc8f0"/>' +
        '<polygon points="-12.4,-34.2 -11,-34.2 -11,-30.2 -12.4,-30.2" fill="#2a7fb0"/>' +
        '<g class="hr-arm b"><polygon points="-6.5,-27 -3,-27.5 -3.6,-19 -6.8,-19" fill="#1f8a84"/><polygon points="-6.8,-19.4 -3.6,-19.4 -3.8,-16.6 -6.6,-16.6" fill="#e9ad7f"/></g>' +
        '<polygon points="-5.4,-18 5.6,-18 5.8,-12 1,-11.6 -0.2,-14 -1.2,-11.6 -5.6,-12" fill="#c9a46a"/>' +
        '<polygon points="2.4,-18 5.6,-18 5.8,-12 2.8,-11.8" fill="#a8844e"/>' +
        '<polygon points="-6.6,-29.5 6.8,-29.5 7.4,-17.4 -7,-17.4" fill="#2bb3a8"/>' +
        '<polygon points="-6.6,-29.5 -1,-29.5 -1.6,-17.4 -7,-17.4" fill="#4fd0c3"/>' +
        '<polygon points="3.6,-29.5 6.8,-29.5 7.4,-17.4 4.2,-17.4" fill="#1f8a84"/>' +
        '<polygon points="-1,-29.5 1.6,-29.5 1.2,-17.4 -1.4,-17.4" fill="#fff7ea"/>' +
        '<polygon points="-7,-19 7.4,-19 7.4,-17.4 -7,-17.4" fill="#6b3f17"/><polygon points="-0.8,-19.2 1.6,-19.2 1.6,-17.2 -0.8,-17.2" fill="#ffd24a"/>' +
        '<polygon points="-6,-25 -2.6,-25 -2.6,-22.4 -6,-22.4" fill="#1f8a84"/>' +
        '<polygon points="-6,-31.2 6.6,-31.2 6,-28.4 -5.6,-28.4" fill="#ffb02e"/><polygon points="2,-31.2 6.6,-31.2 6,-28.4 2.4,-28.4" fill="#e8901a"/>' +
        '<polygon class="hr-scarf" points="-5.6,-30.4 -2.6,-29.6 -9.4,-24.6 -11.6,-26.6" fill="#ffb02e"/>' +
        '<g class="hr-arm f"><polygon points="4.6,-27.5 8,-27 8.6,-19 5.4,-19" fill="#24a198"/><polygon points="5.4,-19.4 8.6,-19.4 8.6,-16.6 5.8,-16.6" fill="#f7c79c"/></g>' +
        '<polygon points="-11,-41 -9,-48 -3,-52 4,-52 10,-48 12,-41 10,-34 4.4,-30.6 -3,-30.6 -9,-34" fill="#ffdcb8"/>' +
        '<polygon points="4,-52 10,-48 12,-41 10,-34 4.4,-30.6 7.4,-40" fill="#f7c79c"/>' +
        '<polygon points="-11,-41 -9,-34 -3,-30.6 -6,-38" fill="#f7c79c"/>' +
        '<polygon points="-11.4,-45 -4,-47 -6,-42 -9,-40 -11.4,-38" fill="#5a3419"/>' +
        '<polygon points="-1,-47 3,-47 1.4,-44.4" fill="#5a3419"/>' +
        '<polygon points="-8.8,-40 -6,-40.6 -5.6,-36.6 -8.4,-36" fill="#f2b98a"/>' +
        '<ellipse cx="2.6" cy="-39.6" rx="1.7" ry="2.3" fill="#2a1d07"/><ellipse cx="8.2" cy="-39.6" rx="1.5" ry="2.2" fill="#2a1d07"/>' +
        '<circle cx="3.1" cy="-40.5" r=".65" fill="#fff"/><circle cx="8.6" cy="-40.5" r=".6" fill="#fff"/>' +
        '<polygon points="1,-43.4 4.2,-43.8 4.2,-43 1,-42.7" fill="#5a3419"/><polygon points="7,-43.8 9.8,-43.4 9.8,-42.7 7,-43" fill="#5a3419"/>' +
        '<ellipse cx="0.6" cy="-35.8" rx="1.8" ry="1.1" fill="#ff8a8a" opacity=".55"/><ellipse cx="10.4" cy="-35.8" rx="1.4" ry="1" fill="#ff8a8a" opacity=".5"/>' +
        '<polygon points="4.2,-35.6 7.4,-35.6 6.8,-34.2 5.8,-33.8 4.8,-34.2" fill="#b5523a"/><polygon points="5,-34.8 6.8,-34.8 6.2,-34.1 5.4,-34.1" fill="#ff8a7a"/>' +
        '<polygon points="-14,-45.6 -4,-48.4 9,-48.4 16.4,-45.4 9,-44.2 -4,-44.4" fill="#c39550"/>' +
        '<polygon points="-14,-45.6 -4,-48.4 9,-48.4 16.4,-45.4 9,-46.4 -4,-46.6" fill="#e9c784"/>' +
        '<polygon points="-9.6,-48.2 -7,-54.6 -1,-58 5.4,-57.6 9.8,-53.4 10.4,-48.2" fill="#e0b86f"/>' +
        '<polygon points="-9.6,-48.2 -7,-54.6 -1,-58 -1.6,-48.2" fill="#f2d49a"/>' +
        '<polygon points="5.4,-57.6 9.8,-53.4 10.4,-48.2 6.4,-48.2" fill="#c39550"/>' +
        '<polygon points="-9.8,-50.6 10.4,-50.6 10.4,-48.2 -9.6,-48.2" fill="#8a5a2b"/>' +
        '<polygon points="-6.4,-51 -3.8,-51 -3.8,-47.8 -6.4,-47.8" fill="#ffd24a"/>' +
        '</g>';
    // 飛機：俯視的圓胖客機，機頭朝右（沿飛行方向旋轉），中心在 (0,0)；深藍＋金色塗裝，和介面同色系
    const PLANE_SHAPE =
        '<polygon points="6,-4 -3,-27 -9,-28.5 -9.5,-26 -6,-4" fill="#e4eaf3"/><polygon points="-3,-27 -9,-28.5 -9.5,-26 -5,-24" fill="#1f3d73"/>' +
        '<polygon points="6,4 -3,27 -9,28.5 -9.5,26 -6,4" fill="#c3cddd"/><polygon points="-3,27 -9,28.5 -9.5,26 -5,24" fill="#183262"/>' +
        '<polygon points="5.2,-4 -1.6,-21 -3.2,-21 -0.4,-4" fill="#f5b52e" opacity=".9"/><polygon points="5.2,4 -1.6,21 -3.2,21 -0.4,4" fill="#d9971a" opacity=".9"/>' +
        '<polygon points="6,-13.6 -1,-13.6 -1.6,-10.6 6,-10.6" fill="#9aa6ba"/><polygon points="6,-13.6 4.6,-13.6 4.6,-10.6 6,-10.6" fill="#3a4558"/>' +
        '<polygon points="6,13.6 -1,13.6 -1.6,10.6 6,10.6" fill="#7f8ba0"/><polygon points="6,13.6 4.6,13.6 4.6,10.6 6,10.6" fill="#2c3646"/>' +
        '<polygon points="-15,-3.4 -22,-12 -26,-12.4 -24,-2.6" fill="#e4eaf3"/><polygon points="-15,3.4 -22,12 -26,12.4 -24,2.6" fill="#c3cddd"/>' +
        '<polygon points="-22,-12 -26,-12.4 -25.4,-9.6" fill="#1f3d73"/><polygon points="-22,12 -26,12.4 -25.4,9.6" fill="#183262"/>' +
        '<polygon points="25,0 22,-3.4 15,-5.2 -14,-5.2 -24,-2.6 -27,0" fill="#ffffff"/>' +
        '<polygon points="25,0 22,3.4 15,5.2 -14,5.2 -24,2.6 -27,0" fill="#dde4ee"/>' +
        '<polygon points="15,-5.2 -14,-5.2 -14,-3.6 15,-3.6" fill="#f2f5fa"/>' +
        '<polygon points="20,-1.1 -22,-1.1 -22,1.1 20,1.1" fill="#1f3d73"/><polygon points="17,1.1 -20,1.1 -20,2 17,2" fill="#f5b52e"/>' +
        '<polygon points="-19,-1.6 -28.5,-3 -29.5,-1 -29.5,1 -28.5,3 -19,1.6" fill="#1f3d73"/>' +
        '<polygon points="-25.6,-1 -24.6,-1.8 -23.6,-1 -24,0 -25.2,0" fill="#f5b52e"/>' +
        '<polygon points="24,0 21.6,-2.8 18.4,-3.2 18.4,3.2 21.6,2.8" fill="#24467f"/><polygon points="21.6,-2.8 18.4,-3.2 18.4,-1.2 21.4,-1.2" fill="#6fa6e8"/>' +
        '<circle cx="12" cy="-2.9" r=".75" fill="#6fa6e8"/><circle cx="8" cy="-2.9" r=".75" fill="#6fa6e8"/><circle cx="4" cy="-2.9" r=".75" fill="#6fa6e8"/><circle cx="0" cy="-2.9" r=".75" fill="#6fa6e8"/><circle cx="-4" cy="-2.9" r=".75" fill="#6fa6e8"/><circle cx="-8" cy="-2.9" r=".75" fill="#6fa6e8"/><circle cx="-12" cy="-2.9" r=".75" fill="#6fa6e8"/>';
    const HERO_K = 0.82, // 主角、飛機在地圖上的基本大小
        PLANE_K = 0.8;

    let A = null, // window.Adventure
        host = null,
        svg = null,
        gTrail = null,
        trailO = null,
        trail = null,
        gAim = null,
        gHere = null,
        tag = null,
        tagT = null,
        tagB = null,
        gHero = null,
        heroIn = null,
        gPlaneSh = null,
        gPlane = null,
        block = null,
        banner = null;
    let visible = false,
        raf = 0,
        busy = false,
        scene = null; // 動畫進行中：每一幀由 scene.frame(now) 決定主角 / 飛機 / 準星的位置

    function el(tag, attrs, parent) {
        const e = document.createElementNS(NS, tag);
        for (const k in attrs) e.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(e);
        return e;
    }
    const at = () => A.progress().at;
    const xyOf = (id) => {
        const c = A.byId[id];
        return host.xy(c.lon, c.lat);
    };
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const easeOut = (t) => 1 - Math.pow(1 - t, 3);
    const backOut = (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    function init() {
        A = window.Adventure;
        host = A.host();
        const stage = document.getElementById('stage');
        svg = el('svg', { id: 'advfx', 'aria-hidden': 'true' });
        stage.appendChild(svg);
        gTrail = el('g', { class: 'tp-trail' }, svg);
        trailO = el('path', { class: 'o' }, gTrail);
        trail = el('path', {}, gTrail);
        gAim = el('g', { class: 'tp-aim' }, svg);
        el('circle', { r: 17, class: 'r1' }, gAim);
        el('circle', { r: 11, class: 'r2' }, gAim);
        el('polygon', { points: '-5,-30 5,-30 0,-21', class: 'ar' }, gAim);
        gHere = el('g', { class: 'tp-here' }, svg);
        el('ellipse', { rx: 15, ry: 5.5, class: 'g1' }, gHere);
        el('ellipse', { rx: 15, ry: 5.5, class: 'g2' }, gHere);
        gPlaneSh = el('g', { class: 'tp-plane-sh' }, svg);
        gPlaneSh.innerHTML = `<g>${PLANE_SHAPE}</g>`;
        gHero = el('g', { class: 'tp-hero' }, svg);
        heroIn = el('g', {}, gHero);
        heroIn.innerHTML = HERO_SVG;
        tag = el('g', { class: 'tp-tag' }, gHero);
        tagB = el('rect', { rx: 8, height: 17, y: -68 }, tag);
        tagT = el('text', { y: -55.5 }, tag);
        gPlane = el('g', { class: 'tp-plane' }, svg);
        gPlane.innerHTML = `<g>${PLANE_SHAPE}</g>`;
        // 動畫途中擋住地圖的拖曳 / 點擊（不擋左邊的圖層列）
        block = document.createElement('div');
        block.id = 'advblock';
        block.hidden = true;
        stage.appendChild(block);
        banner = document.createElement('div');
        banner.id = 'advbanner';
        banner.setAttribute('role', 'status');
        stage.appendChild(banner);
        hidePlane();
        gTrail.style.display = 'none';
        aim(0, 0, false);
        setTag(at());
        const go = document.getElementById('goBtn');
        if (go) {
            go.addEventListener('click', goRandom);
            go.title = $t('GO！搭飛機去下一個國家挑戰');
        }
        document.addEventListener('visibilitychange', kick);
    }

    function setVisible(v) {
        if (v === visible) return;
        visible = v;
        svg.style.display = v ? '' : 'none';
        kick();
    }
    function kick() {
        if (visible && !document.hidden && !raf) raf = requestAnimationFrame(loop);
    }
    function loop(now) {
        raf = 0;
        if (!visible || document.hidden) return;
        if (scene) scene.frame(now);
        else idle();
        raf = requestAnimationFrame(loop);
    }

    /* ---------- 畫面上的各部件 ---------- */
    function setTag(id) {
        const name = A.name(id);
        if (tagT.textContent === name) return;
        tagT.textContent = name;
        const w = Math.max(30, name.length * 12 + 16);
        tagB.setAttribute('x', -w / 2);
        tagB.setAttribute('width', w);
    }
    function hero(x, y, o = {}) {
        const s = o.s == null ? 1 : o.s,
            flip = o.flip ? -1 : 1;
        gHero.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
        heroIn.setAttribute('transform', `scale(${(s * flip * HERO_K).toFixed(3)},${(s * HERO_K).toFixed(3)})`);
        gHero.style.opacity = o.op == null ? 1 : o.op;
        gHero.classList.toggle('walk', !!o.walk);
        tag.style.display = o.tag === false ? 'none' : '';
    }
    function here(x, y, on) {
        gHere.style.display = on ? '' : 'none';
        if (on) gHere.setAttribute('transform', `translate(${x.toFixed(1)},${(y - 1).toFixed(1)})`);
    }
    function plane(x, y, rot, s, alt) {
        gPlane.style.display = '';
        gPlaneSh.style.display = '';
        gPlane.setAttribute('transform', `translate(${x.toFixed(1)},${(y - alt).toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${(s * PLANE_K).toFixed(3)})`);
        // 影子在正下方地面上，飛得越高越小越淡
        gPlaneSh.setAttribute('transform', `translate(${(x + alt * 0.25).toFixed(1)},${(y + 4).toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${(s * PLANE_K * Math.max(0.45, 1 - alt / 140)).toFixed(3)})`);
        gPlaneSh.style.opacity = Math.max(0.08, 0.28 - alt / 500).toFixed(3);
    }
    function hidePlane() {
        gPlane.style.display = 'none';
        gPlaneSh.style.display = 'none';
    }
    function aim(x, y, on, k = 1) {
        gAim.style.display = on ? '' : 'none';
        if (on) gAim.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${k.toFixed(3)})`);
    }
    function idle() {
        const [x, y] = xyOf(at());
        hero(x, y);
        here(x, y, true);
    }

    /* ---------- 流程 ---------- */
    // 一段動畫：每一幀呼叫 f(t 0~1, now)，跑完 resolve
    function run(ms, f) {
        if (reduce.matches) ms = Math.min(ms, 200);
        return new Promise((res) => {
            const t0 = performance.now();
            const me = {
                frame(now) {
                    const t = Math.max(0, Math.min(1, (now - t0) / ms));
                    f(t, now);
                    if (t >= 1) {
                        if (scene === me) scene = null;
                        res();
                    }
                },
            };
            scene = me;
            kick();
            // 分頁在背景 / 切到別的圖層時 rAF 不跑：時間到就直接收尾
            setTimeout(() => {
                if (scene === me) me.frame(t0 + ms);
            }, ms + 400);
        });
    }
    function lock(on) {
        busy = on;
        block.hidden = !on;
        document.getElementById('goBtn')?.classList.toggle('busy', on);
    }
    function pickTarget() {
        const p = A.progress(),
            here = p.at;
        const left = A.countries.filter((c) => c.id !== here && A.cleared(c.id) < c.spots.length);
        return left.length ? left[Math.floor(Math.random() * left.length)].id : null;
    }

    async function goRandom() {
        if (busy || !visible || (window.AdvMatch && AdvMatch.active())) return;
        const to = pickTarget();
        if (!to) {
            const t = A.countries.find((c) => A.cleared(c.id) < c.spots.length);
            host.toast(t ? `🧩 ${$t('就剩這裡還沒過關，點國旗開始挑戰吧！')}` : `🏆 ${$t('全部國家都過關了！')}`);
            return;
        }
        await trip(to, true);
    }
    // 從國家對話框按「開始挑戰」：飛過去（已經在那一國就直接開始）
    async function travelTo(id) {
        if (busy) return;
        if (id === at() || !visible) {
            A.play(id);
            return;
        }
        await trip(id, false);
    }

    async function trip(to, roulette) {
        lock(true);
        try {
            const from = at(),
                cf = A.byId[from],
                ct = A.byId[to];
            const ms = host.fit([
                [cf.lon, cf.lat],
                [ct.lon, ct.lat],
            ]);
            if (ms) {
                await run(ms, () => idle());
            }
            if (roulette) await spin(to);
            await fly(from, to);
            const p = A.progress();
            p.at = to;
            A.saveProgress(p);
            setTag(to);
            await arrive(to);
        } finally {
            scene = null;
            aim(0, 0, false);
            hidePlane();
            gTrail.style.display = 'none';
            lock(false);
        }
        if (visible) A.play(to);
    }

    // 準星輪盤：在畫面內還沒全破的國家之間跳，越跳越慢，最後停在 to
    async function spin(to) {
        const W = svg.clientWidth,
            H = svg.clientHeight;
        const pool = A.countries
            .filter((c) => c.id !== at() && c.id !== to && A.cleared(c.id) < c.spots.length)
            .filter((c) => {
                const [x, y] = host.xy(c.lon, c.lat);
                return x > 20 && x < W - 20 && y > 20 && y < H - 20;
            })
            .map((c) => c.id);
        const hops = [];
        const N = Math.min(14, pool.length + 1);
        let last = null;
        for (let i = 0; i < N - 1; i++) {
            let id = pool[Math.floor(Math.random() * pool.length)];
            if (id === last && pool.length > 1) id = pool[(pool.indexOf(id) + 1) % pool.length];
            hops.push(id);
            last = id;
        }
        hops.push(to);
        // 每一跳停留的時間：從 70ms 慢慢拉長到 260ms
        const dur = hops.map((_, i) => 70 + 190 * Math.pow(i / Math.max(1, hops.length - 1), 2));
        const total = dur.reduce((a, b) => a + b, 0);
        await run(total, (t) => {
            idle();
            let acc = 0,
                i = 0;
            const ms = t * total;
            while (i < hops.length - 1 && acc + dur[i] < ms) acc += dur[i++];
            const [x, y] = xyOf(hops[i]);
            const k = 1.25 - 0.25 * Math.min(1, (ms - acc) / 90);
            aim(x, y, true, k);
        });
        // 選中：準星縮放兩下
        await run(520, (t) => {
            idle();
            const [x, y] = xyOf(to);
            aim(x, y, true, 1 + 0.35 * Math.abs(Math.sin(t * Math.PI * 2)));
        });
    }

    // 二次貝茲曲線上的點與切線角度
    function bez(p0, c, p1, t) {
        const u = 1 - t;
        return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
    }
    function bezAng(p0, c, p1, t) {
        const dx = 2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0]),
            dy = 2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1]);
        return (Math.atan2(dy, dx) * 180) / Math.PI;
    }

    async function fly(from, to) {
        // 地點每一幀重算（鏡頭可能還在動），dir：往右飛 1、往左 -1
        const P = () => {
            const a = xyOf(from),
                b = xyOf(to);
            const dir = b[0] >= a[0] ? 1 : -1;
            const p0 = [a[0] + dir * 26, a[1]],
                p1 = [b[0] - dir * 26, b[1]];
            const d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
            const c = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 - Math.min(170, 40 + d * 0.32)];
            return { a, b, dir, p0, p1, c, d };
        };
        const flip = () => P().dir < 0;
        aim(0, 0, false);
        // 1. 往飛機的方向走幾步
        await run(650, (t) => {
            const { a, dir } = P();
            hero(a[0] + dir * 14 * easeOut(t), a[1], { walk: true, flip: flip() });
            here(a[0], a[1], true);
        });
        // 2. 飛機從空中降落到主角旁邊
        await run(620, (t) => {
            const { a, dir, p0 } = P();
            hero(a[0] + dir * 14, a[1], { flip: flip() });
            here(a[0], a[1], true);
            const k = easeOut(t);
            plane(p0[0] - dir * 60 * (1 - k), p0[1] - 6, dir > 0 ? 0 : 180, 0.6 + 0.4 * backOut(t), 70 * (1 - k));
        });
        // 3. 主角跳上飛機
        await run(380, (t) => {
            const { a, dir, p0 } = P();
            const x0 = a[0] + dir * 14;
            hero(x0 + (p0[0] - x0) * t, a[1] + (p0[1] - 8 - a[1]) * t - Math.sin(t * Math.PI) * 26, { flip: flip(), s: 1 - 0.7 * t, op: 1 - t * 0.9, tag: false });
            here(a[0], a[1], true);
            plane(p0[0], p0[1] - 6, dir > 0 ? 0 : 180, 1 + 0.08 * Math.sin(t * Math.PI), 0);
        });
        hero(-999, -999, { op: 0 });
        here(0, 0, false);
        // 4. 起飛、沿弧線飛過去，後面拖一條虛線；距離越遠飛越久
        const d0 = P().d;
        const flyMs = Math.max(1400, Math.min(3200, 900 + d0 * 3.2));
        gTrail.style.display = '';
        gTrail.style.opacity = 1;
        await run(flyMs, (t) => {
            const { p0, c, p1 } = P();
            const k = ease(t);
            const [x, y] = bez(p0, c, p1, k);
            const alt = Math.sin(k * Math.PI) * 26; // 視覺上的「離地高度」：影子和飛機拉開
            plane(x, y - 6 + alt, bezAng(p0, c, p1, k), 1 + 0.45 * Math.sin(k * Math.PI), alt);
            // 已經飛過的路線
            let d = `M${p0[0].toFixed(1)},${(p0[1] - 6).toFixed(1)}`;
            for (let i = 1; i <= 24; i++) {
                const q = bez(p0, c, p1, (k * i) / 24);
                d += `L${q[0].toFixed(1)},${(q[1] - 6).toFixed(1)}`;
            }
            trail.setAttribute('d', d);
            trailO.setAttribute('d', d);
        });
        // 5. 降落，主角跳下飛機
        await run(420, (t) => {
            const { b, dir, p1 } = P();
            plane(p1[0], p1[1] - 6, dir > 0 ? 0 : 180, 1, 0);
            hero(p1[0] + (b[0] - p1[0]) * t, p1[1] - 8 + (b[1] - p1[1] + 8) * t - Math.sin(t * Math.PI) * 30, { s: 0.3 + 0.7 * t, op: 0.2 + 0.8 * t, flip: dir < 0, tag: false });
        });
        setTag(to); // 落地後頭上的國名牌換成目的地
        // 6. 飛機往前開走、淡出；虛線也淡掉
        await run(520, (t) => {
            const { b, dir, p1 } = P();
            const k = t * t;
            plane(p1[0] + dir * 90 * k, p1[1] - 6, dir > 0 ? -12 * k : 180 + 12 * k, 1 - 0.6 * k, 60 * k);
            gPlane.style.opacity = gPlaneSh.style.opacity = String(1 - k);
            gTrail.style.opacity = 1 - t;
            hero(b[0], b[1] - Math.sin(t * Math.PI) * 10, { flip: dir < 0 });
            here(b[0], b[1], true);
        });
        gPlane.style.opacity = '';
        hidePlane();
        gTrail.style.display = 'none';
    }

    // 抵達：主角高興跳兩下、腳下光環擴散，跳出「抵達 ○○」字卡
    async function arrive(to) {
        const c = A.byId[to],
            n = Math.min(A.cleared(to) + 1, c.spots.length);
        banner.innerHTML =
            `<div class="bn"><img src="${A.flagSrc(to)}" alt=""><div><b>${$t('抵達 {name}！', { name: A.name(to) })}</b>` +
            `<span>🧩 ${$t('拼拼樂 第 {n} 關', { n })}</span></div></div>`;
        banner.classList.remove('show');
        void banner.offsetWidth;
        banner.classList.add('show');
        gHere.classList.add('burst');
        await run(1500, (t) => {
            const [x, y] = xyOf(to);
            const j = t < 0.6 ? Math.abs(Math.sin((t / 0.6) * Math.PI * 2)) * 14 : 0;
            hero(x, y - j, {});
            here(x, y, true);
        });
        gHere.classList.remove('burst');
        banner.classList.remove('show');
        await wait(120);
    }

    window.AdvTrip = { init, setVisible, travelTo, go: goRandom, busy: () => busy };
})();
