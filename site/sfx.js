/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 音效：全部用 Web Audio 即時合成（不用音檔，不必下載、也沒有授權問題）
 *
 * Sfx.play(名稱, 參數)：
 *   介面   ui（一般按鈕）、open / close（開關視窗）、nav（切換圖層：木琴音，每一項一個音，參數是第幾項）
 *   拼拼樂 tap（點方塊）、match（湊滿 3 個消掉）、deny（點到被壓住的方塊）、tool / undo / shuffle（道具）、win、lose、coin
 *   冒險   go（按 GO）、tick（輪盤跳一格）、pick（輪盤選中）、step（走路）、board（跳上飛機）、plane（飛行引擎聲，參數是毫秒）、land、arrive
 * 開關存在 localStorage 的 'sfx'（設定頁「音效」），預設開啟。
 * 瀏覽器規定要使用者先點過頁面才能出聲：AudioContext 在第一次播放（一定是在點擊裡）時才建立。
 */
(function () {
    'use strict';
    const KEY = 'sfx';
    let on = true;
    try {
        const v = localStorage.getItem(KEY);
        if (v != null) on = JSON.parse(v) !== false;
    } catch (e) {}
    let ctx = null,
        master = null,
        noiseBuf = null;

    function audio() {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            ctx = new AC();
            master = ctx.createGain();
            master.gain.value = 0.55;
            // 輕微壓縮：好幾個音同時響也不會爆音
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -14;
            comp.ratio.value = 4;
            master.connect(comp).connect(ctx.destination);
            noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    // 一個音：波形、起始頻率 → 結束頻率、長度（秒）、音量、延遲
    function tone(type, f0, f1, dur, vol, at = 0, attack = 0.005) {
        const t = ctx.currentTime + at;
        const o = ctx.createOscillator(),
            g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f0, t);
        if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(master);
        o.start(t);
        o.stop(t + dur + 0.02);
    }
    // 一段濾波過的雜訊（風聲、引擎、沙沙聲）
    function noise(dur, vol, f0, f1, at = 0, q = 1.2, type = 'bandpass') {
        const t = ctx.currentTime + at;
        const s = ctx.createBufferSource(),
            fl = ctx.createBiquadFilter(),
            g = ctx.createGain();
        s.buffer = noiseBuf;
        s.loop = true;
        fl.type = type;
        fl.Q.value = q;
        fl.frequency.setValueAtTime(f0, t);
        fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.25, dur * 0.3));
        g.gain.setValueAtTime(vol, t + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(fl).connect(g).connect(master);
        s.start(t);
        s.stop(t + dur + 0.05);
    }
    const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI 音高 → 頻率
    // 木琴（馬林巴）音色：基音 + 很快消失的高泛音（約 4 倍頻，敲擊感）+ 一點點低八度讓聲音圓潤
    function marimba(f, vol, at = 0) {
        tone('sine', f, f, 0.42, vol, at, 0.004);
        tone('sine', f * 3.98, f * 3.98, 0.07, vol * 0.32, at, 0.002);
        tone('sine', f / 2, f / 2, 0.22, vol * 0.25, at, 0.006);
    }
    // 導覽列（冒險、全球市場、個股、資產負債、設定）每一項一個五聲音階的音；從上一項滑到這一項（往下按越來越高）
    const NAV_NOTES = [72, 74, 76, 79, 81, 84];
    let navLast = -1;

    const SOUNDS = {
        ui: () => tone('sine', 1250, 900, 0.05, 0.08),
        open: () => {
            tone('sine', 520, 780, 0.09, 0.1);
            tone('sine', 780, 1040, 0.1, 0.07, 0.06);
        },
        close: () => tone('sine', 700, 420, 0.1, 0.08),
        nav: (i = 0) => {
            const n = NAV_NOTES[Math.max(0, Math.min(NAV_NOTES.length - 1, i))];
            if (navLast >= 0 && navLast !== i) {
                marimba(NOTE(NAV_NOTES[navLast]), 0.07);
                marimba(NOTE(n), 0.13, 0.07);
            } else marimba(NOTE(n), navLast === i ? 0.07 : 0.12); // 點目前這一項：輕一點
            navLast = i;
        },
        tap: () => {
            // 木頭方塊「叩」一聲
            tone('triangle', 720, 480, 0.07, 0.22);
            noise(0.03, 0.06, 2600, 1800, 0, 2);
        },
        deny: () => tone('square', 170, 140, 0.12, 0.05),
        match: () => {
            [76, 80, 83, 88].forEach((n, i) => tone('triangle', NOTE(n), NOTE(n), 0.16, 0.13, i * 0.055));
            noise(0.3, 0.03, 5000, 9000, 0.05, 3);
        },
        tool: () => {
            tone('sine', 400, 1200, 0.18, 0.12);
            noise(0.2, 0.04, 1200, 4000, 0, 1);
        },
        undo: () => tone('sine', 900, 380, 0.16, 0.12),
        shuffle: () => {
            for (let i = 0; i < 7; i++) tone('triangle', 500 + Math.random() * 500, 0, 0.04, 0.08, i * 0.045);
        },
        coin: () => {
            tone('square', NOTE(83), NOTE(83), 0.08, 0.06);
            tone('square', NOTE(88), NOTE(88), 0.28, 0.06, 0.08);
        },
        win: () => {
            [72, 76, 79, 84].forEach((n, i) => tone('triangle', NOTE(n), NOTE(n), 0.22, 0.16, i * 0.12));
            [72, 76, 79, 84].forEach((n) => tone('sine', NOTE(n), NOTE(n), 0.9, 0.06, 0.5, 0.02));
            tone('triangle', NOTE(84), NOTE(84), 0.8, 0.12, 0.5, 0.02);
        },
        lose: () => {
            [67, 66, 65].forEach((n, i) => tone('triangle', NOTE(n), NOTE(n), 0.28, 0.13, i * 0.26));
            tone('triangle', NOTE(64), NOTE(58), 0.7, 0.13, 0.78);
        },
        go: () => {
            tone('square', 260, 520, 0.12, 0.07);
            tone('triangle', NOTE(72), NOTE(79), 0.2, 0.12, 0.08);
        },
        tick: () => tone('square', 1500, 1500, 0.025, 0.035),
        pick: () => {
            tone('triangle', NOTE(84), NOTE(84), 0.12, 0.12);
            tone('triangle', NOTE(91), NOTE(91), 0.3, 0.12, 0.1);
        },
        step: () => tone('sine', 180, 110, 0.06, 0.1),
        board: () => tone('sine', 300, 900, 0.18, 0.11),
        plane: (ms = 2000) => {
            const s = ms / 1000;
            noise(s, 0.08, 500, 1400, 0, 0.7, 'lowpass');
            noise(s, 0.035, 1800, 2600, 0, 4);
        },
        land: () => {
            tone('sine', 140, 70, 0.18, 0.18);
            noise(0.35, 0.05, 2000, 500, 0, 0.8);
        },
        arrive: () => {
            [67, 72, 76].forEach((n, i) => tone('triangle', NOTE(n), NOTE(n), 0.16, 0.14, i * 0.09));
            tone('triangle', NOTE(79), NOTE(79), 0.5, 0.14, 0.27, 0.01);
        },
    };

    function play(name, arg) {
        if (!on || !SOUNDS[name]) return;
        try {
            if (!audio()) return;
            SOUNDS[name](arg);
        } catch (e) {}
    }
    function setOn(v) {
        on = !!v;
        try {
            localStorage.setItem(KEY, JSON.stringify(on));
        } catch (e) {}
    }

    // 全站按鈕的點擊聲：拼拼樂、GO、冒險圖釘有自己的音效，這裡跳過
    document.addEventListener(
        'click',
        (e) => {
            const b = e.target instanceof Element && e.target.closest('button,[role="button"],.chip,a[href]');
            if (!b || b.disabled || b.closest('#advgame,#goBtn,.adv-pin,.adv-card')) return;
            // 導覽列：依按的是第幾項給音高（設定鈕在最下面，算最後一項）
            if (b.closest('#layers') || b.id === 'btnSet') {
                const items = [...document.querySelectorAll('#layers .rl'), document.getElementById('btnSet')].filter(Boolean);
                return play('nav', Math.max(0, items.indexOf(b.closest('.rl,#btnSet'))));
            }
            play(b.closest('#sheet') && b.matches('.x') ? 'close' : 'ui');
        },
        true,
    );

    window.Sfx = { play, setOn, on: () => on };
})();
