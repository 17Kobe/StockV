/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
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

    // 主角：圓滾滾的童軍小男孩（天外奇蹟那種胖嘟嘟的探險童軍風格，原創造型）：卡其色童軍帽與短袖襯衫、橘色領巾、
    // 斜背一條彩色徽章帶、藍色短褲配白長襪，背著比身體還高的綠色大背包（睡袋、水壺、小黃旗）。
    // 圓形部位切成三角面上明暗三階，腳底在 (0,0)、面向右；腿和手臂分開，走路時擺動
    const HERO_SVG =
        '<g class="hr-shadow"><polygon points="-17.64,-1.08 -8.82,-2.88 11.34,-2.88 18.9,-1.08 11.34,0.86 -8.82,0.86" fill="#000" opacity=".2"/></g><g class="hr-bob"><g class="hr-leg b">' +
        '<polygon points="-6.54,-8.6 -0.72,-8.6 -1.01,-6.12 -7.06,-6.12" fill="#dc9f6c"/><polygon points="-7.18,-6.34 -0.88,-6.34 -1.13,-2.59 -6.93,-2.59" fill="#e3ddd2"/>' +
        '<polygon points="-7.18,-6.34 -0.88,-6.34 -0.88,-5.47 -7.18,-5.47" fill="#b84a2a"/><polygon points="-7.81,-2.88 -0.76,-2.88 2.52,-1.87 2.77,-0.29 -8.06,-0.29" fill="#4a2a14"/>' +
        '<polygon points="-8.06,-1.01 2.77,-1.01 2.77,-0.14 -8.06,-0.14" fill="#331c0c"/></g><g class="hr-leg f">' +
        '<polygon points="1.07,-8.6 6.9,-8.6 7.56,-6.12 1.51,-6.12" fill="#f3c08e"/><polygon points="1.39,-6.34 7.69,-6.34 7.43,-2.59 1.64,-2.59" fill="#ffffff"/>' +
        '<polygon points="1.39,-6.34 7.69,-6.34 7.69,-5.47 1.39,-5.47" fill="#e2603a"/><polygon points="0.76,-2.88 7.81,-2.88 11.09,-1.87 11.34,-0.29 0.5,-0.29" fill="#6b3f1d"/>' +
        '<polygon points="0.5,-1.01 11.34,-1.01 11.34,-0.14 0.5,-0.14" fill="#4a2a12"/></g><polygon points="-24.26,-34.6 -23.28,-34.6 -22.61,-52.6 -23.33,-52.6" fill="#8a5a2b"/>' +
        '<polygon points="-22.73,-52.6 -14.41,-50.4 -22.61,-48" fill="#ffd24a"/><polygon points="-22.73,-52.6 -14.41,-50.4 -22.73,-50.2" fill="#ffe58a"/>' +
        '<polygon points="-26.7,-32.6 -18.51,-37.1 -11.27,-36.6 -9.29,-26.6 -9.69,-10.6 -16.32,-9.6 -26.27,-12.6 -31.02,-22.6" fill="#9fb048"/>' +
        '<polygon points="-26.7,-32.6 -18.51,-37.1 -19.26,-24.6 -31.02,-22.6" fill="#c6d36a"/><polygon points="-19.26,-24.6 -31.02,-22.6 -26.27,-12.6 -16.32,-9.6" fill="#788a30"/>' +
        '<polygon points="-28.44,-21.6 -18.3,-23.1 -17.55,-14.6 -25.52,-13.6" fill="#8a9c3a"/><polygon points="-28.44,-21.6 -18.3,-23.1 -18.54,-21.6 -28.57,-20.2" fill="#b2c25a"/>' +
        '<polygon points="-24.87,-19.8 -22.04,-20.2 -21.91,-18.4 -24.7,-18.2" fill="#ffd24a"/>' +
        '<polygon points="-9.82,-39.1 -12.44,-36.84 -18.88,-35.9 -25.06,-36.84 -27.68,-39.1 -25.06,-41.36 -18.75,-42.3 -12.44,-41.36" fill="#f2704e"/>' +
        '<polygon points="-9.82,-39.1 -12.44,-36.84 -14.62,-38.49" fill="#c8502f"/><polygon points="-12.44,-36.84 -18.88,-35.9 -17.04,-37.62" fill="#c8502f"/>' +
        '<polygon points="-18.88,-35.9 -25.06,-36.84 -20.46,-37.62" fill="#c8502f"/><polygon points="-27.68,-39.1 -25.06,-41.36 -23.87,-39.86" fill="#ff9a7a"/>' +
        '<polygon points="-25.06,-41.36 -18.75,-42.3 -20.87,-40.93" fill="#ff9a7a"/><polygon points="-18.75,-42.3 -12.44,-41.36 -16.63,-40.93" fill="#ff9a7a"/>' +
        '<polygon points="-19.23,-42.3 -17.78,-42.3 -17.9,-35.9 -19.36,-35.9" fill="#a8402a"/>' +
        '<polygon points="-26.08,-15.6 -25.63,-13.05 -27.2,-12 -30.39,-13.05 -33.18,-15.6 -33.2,-18.15 -30.79,-19.2 -28.01,-18.15" fill="#6fb3dc"/>' +
        '<polygon points="-26.08,-15.6 -25.63,-13.05 -27.63,-14.91" fill="#3f86b8"/><polygon points="-25.63,-13.05 -27.2,-12 -27.98,-13.94" fill="#3f86b8"/>' +
        '<polygon points="-27.2,-12 -30.39,-13.05 -29.3,-13.94" fill="#3f86b8"/><polygon points="-33.18,-15.6 -33.2,-18.15 -32.1,-16.45" fill="#a9d6f0"/>' +
        '<polygon points="-33.2,-18.15 -30.79,-19.2 -31.35,-17.66" fill="#a9d6f0"/><polygon points="-30.79,-19.2 -28.01,-18.15 -29.61,-17.66" fill="#a9d6f0"/>' +
        '<polygon points="-31.68,-19.6 -29.97,-19.6 -29.85,-18.6 -31.55,-18.6" fill="#5a3418"/><g class="hr-arm b">' +
        '<polygon points="-12.69,-26.6 -7,-27.6 -7.17,-22.6 -13.7,-22" fill="#c4a464"/><polygon points="-13.11,-22.2 -8.02,-22.6 -8.42,-16.2 -12.79,-16" fill="#dc9f6c"/>' +
        '<polygon points="-7.6,-15.2 -8.67,-13.47 -11.41,-13.47 -13.29,-15.2 -12.2,-16.93 -9.28,-16.93" fill="#dc9f6c"/>' +
        '<polygon points="-7.6,-15.2 -8.67,-13.47 -9.11,-14.7" fill="#c08a5a"/><polygon points="-8.67,-13.47 -11.41,-13.47 -10.22,-14.2" fill="#c08a5a"/>' +
        '<polygon points="-13.29,-15.2 -12.2,-16.93 -12.11,-15.82" fill="#f3c08e"/><polygon points="-12.2,-16.93 -9.28,-16.93 -10.67,-16.44" fill="#f3c08e"/></g>' +
        '<polygon points="-11.61,-15.6 11.87,-15.6 11.84,-8.21 1.76,-7.92 0.4,-10.6 -1.01,-7.92 -11.09,-8.21" fill="#5f7196"/>' +
        '<polygon points="-11.61,-15.6 -2.88,-15.6 -1.01,-7.92 -11.09,-8.21" fill="#7d8fb0"/><polygon points="6.13,-15.6 11.87,-15.6 11.84,-8.21 6.55,-8.06" fill="#475576"/>' +
        '<polygon points="15.43,-21 13.05,-16.2 7.18,-12.69 0.4,-11.4 -6.38,-12.69 -12.25,-16.2 -14.63,-21 -11.84,-25.8 -6.03,-29.31 0.4,-30.6 6.83,-29.31 12.64,-25.8" fill="#e2c88c"/>' +
        '<polygon points="15.43,-21 13.05,-16.2 10.57,-19.26" fill="#c4a464"/><polygon points="13.05,-16.2 7.18,-12.69 7.64,-16.25" fill="#c4a464"/>' +
        '<polygon points="7.18,-12.69 0.4,-11.4 2.97,-14.51" fill="#c4a464"/><polygon points="0.4,-11.4 -6.38,-12.69 -2.17,-14.51" fill="#c4a464"/>' +
        '<polygon points="-12.25,-16.2 -14.63,-21 -9.77,-19.26" fill="#f4e2b4"/><polygon points="-14.63,-21 -11.84,-25.8 -9.64,-22.74" fill="#f4e2b4"/>' +
        '<polygon points="-11.84,-25.8 -6.03,-29.31 -6.61,-25.75" fill="#f4e2b4"/><polygon points="-6.03,-29.31 0.4,-30.6 -2.06,-27.49" fill="#f4e2b4"/>' +
        '<polygon points="0.4,-30.6 6.83,-29.31 2.86,-27.49" fill="#f4e2b4"/><polygon points="12.64,-25.8 15.43,-21 10.44,-22.74" fill="#c4a464"/>' +
        '<polygon points="1.84,-29.6 2.8,-29.6 3.16,-12 2.16,-12" fill="#c4a464"/><polygon points="6.17,-24.2 11.15,-24 11.18,-20.8 6.64,-21" fill="#d4b678"/>' +
        '<polygon points="-9.44,-28 -4.81,-30 13.41,-15.2 10.49,-12.2" fill="#e2603a"/><polygon points="-9.44,-28 -4.81,-30 -3.34,-28.4 -8.28,-26.4" fill="#ff8a5a"/>' +
        '<circle cx="-5.94" cy="-26.2" r="1.38" fill="#ffd24a"/><circle cx="-2.11" cy="-23" r="1.38" fill="#4fb3e8"/>' +
        '<circle cx="2.1" cy="-19.8" r="1.38" fill="#7ed36a"/><circle cx="6.22" cy="-16.6" r="1.38" fill="#ff7aa8"/>' +
        '<circle cx="9.61" cy="-13.8" r="1.38" fill="#ffffff"/><polygon points="-11.85,-13.4 12.13,-13.4 11.31,-11.6 -11.5,-11.6" fill="#6b3f17"/>' +
        '<polygon points="2.77,-13.8 6.45,-13.8 6.03,-11.2 2.6,-11.2" fill="#ffd24a"/><g class="hr-arm f">' +
        '<polygon points="7.97,-28 13.76,-26.6 16.14,-22.4 10.18,-23" fill="#e2c88c"/><polygon points="10.71,-23.2 15.52,-22.8 15.93,-16.6 11.52,-16.8" fill="#f3c08e"/>' +
        '<polygon points="16.64,-15.6 14.51,-13.69 11.49,-13.69 10.37,-15.6 12.24,-17.51 15.47,-17.51" fill="#f3c08e"/>' +
        '<polygon points="16.64,-15.6 14.51,-13.69 14.72,-15.05" fill="#dc9f6c"/><polygon points="14.51,-13.69 11.49,-13.69 13.23,-14.5" fill="#dc9f6c"/>' +
        '<polygon points="10.37,-15.6 12.24,-17.51 11.95,-16.28" fill="#ffd9b0"/><polygon points="12.24,-17.51 15.47,-17.51 13.77,-16.96" fill="#ffd9b0"/></g>' +
        '<g class="hr-scarf"><polygon points="-4.31,-30.2 8.87,-30.2 3.47,-23" fill="#ff8a2a"/><polygon points="2.99,-30.2 8.87,-30.2 3.47,-23" fill="#e8671a"/>' +
        '</g><polygon points="4.81,-29 3.95,-27.79 1.92,-27.79 0.89,-29 1.81,-30.21 3.69,-30.21" fill="#ffd24a"/>' +
        '<polygon points="4.81,-29 3.95,-27.79 3.73,-28.65" fill="#c8961a"/><polygon points="3.95,-27.79 1.92,-27.79 2.9,-28.3" fill="#c8961a"/>' +
        '<polygon points="0.89,-29 1.81,-30.21 1.78,-29.43" fill="#ffe58a"/><polygon points="1.81,-30.21 3.69,-30.21 2.78,-29.87" fill="#ffe58a"/>' +
        '<polygon points="17.44,-38.6 16.29,-33.65 11.97,-29.69 6.29,-27.49 -0.88,-27.49 -6.86,-29.69 -11.79,-33.65 -12.96,-38.6 -11.45,-43.55 -7.24,-47.51 -1.14,-49.71 5.62,-49.71 11.72,-47.51 15.93,-43.55" fill="#f3c08e"/>' +
        '<polygon points="17.44,-38.6 16.29,-33.65 14.1,-36.57" fill="#dc9f6c"/><polygon points="16.29,-33.65 11.97,-29.69 12.06,-32.91" fill="#dc9f6c"/>' +
        '<polygon points="11.97,-29.69 6.29,-27.49 7.62,-30.38" fill="#dc9f6c"/><polygon points="6.29,-27.49 -0.88,-27.49 2.57,-29.48" fill="#dc9f6c"/>' +
        '<polygon points="-0.88,-27.49 -6.86,-29.69 -2.61,-30.38" fill="#dc9f6c"/><polygon points="-11.79,-33.65 -12.96,-38.6 -9.62,-36.57" fill="#ffd9b0"/>' +
        '<polygon points="-12.96,-38.6 -11.45,-43.55 -9.62,-40.63" fill="#ffd9b0"/><polygon points="-11.45,-43.55 -7.24,-47.51 -7.27,-44.29" fill="#ffd9b0"/>' +
        '<polygon points="-7.24,-47.51 -1.14,-49.71 -3.03,-46.82" fill="#ffd9b0"/><polygon points="-1.14,-49.71 5.62,-49.71 2.24,-47.72" fill="#ffd9b0"/>' +
        '<polygon points="5.62,-49.71 11.72,-47.51 7.51,-46.82" fill="#ffd9b0"/><polygon points="15.93,-43.55 17.44,-38.6 14.1,-40.63" fill="#dc9f6c"/>' +
        '<polygon points="-8.13,-38 -9.56,-35.58 -12.24,-35.58 -13.44,-38 -12.11,-40.42 -9.46,-40.42" fill="#dc9f6c"/>' +
        '<polygon points="-8.13,-38 -9.56,-35.58 -9.64,-37.3" fill="#c08a5a"/><polygon points="-9.56,-35.58 -12.24,-35.58 -10.79,-36.6" fill="#c08a5a"/>' +
        '<polygon points="-13.44,-38 -12.11,-40.42 -12.21,-38.87" fill="#f3c08e"/><polygon points="-12.11,-40.42 -9.46,-40.42 -10.79,-39.74" fill="#f3c08e"/>' +
        '<polygon points="-12.96,-44.2 -4.03,-47.2 -6.2,-42.2 -10.79,-41 -13.2,-40" fill="#2a1d14"/><polygon points="-1.62,-46.6 4.41,-47 1.28,-44" fill="#2a1d14"/>' +
        '<ellipse cx="3.93" cy="-38.2" rx="1.49" ry="1.6" fill="#1f140c"/><ellipse cx="11.65" cy="-38.2" rx="1.43" ry="1.6" fill="#1f140c"/>' +
        '<circle cx="4.41" cy="-38.8" r="0.55" fill="#fff"/><circle cx="12.13" cy="-38.8" r="0.5" fill="#fff"/>' +
        '<polygon points="2,-41.2 5.86,-41.8 5.86,-41 2,-40.5" fill="#2a1d14"/><polygon points="9.96,-41.8 13.58,-41.2 13.58,-40.5 9.96,-41" fill="#2a1d14"/>' +
        '<ellipse cx="1.26" cy="-34.2" rx="2.64" ry="1.5" fill="#ff8a7a" opacity=".55"/>' +
        '<ellipse cx="15.05" cy="-34.2" rx="2.09" ry="1.4" fill="#ff8a7a" opacity=".5"/>' +
        '<polygon points="5.68,-34.8 11.07,-34.8 10.47,-32.8 8.52,-32 6.49,-32.8" fill="#8a2e1e"/><polygon points="6.72,-33.2 10.2,-33.2 8.51,-32.2" fill="#ff7a6a"/>' +
        '<polygon points="6.17,-34.8 10.58,-34.8 10.37,-34.2 6.43,-34.2" fill="#ffffff"/>' +
        '<polygon points="-11.75,-46.8 -11.1,-48.53 -9.22,-50.09 -6.29,-51.33 -2.58,-52.13 1.52,-52.4 5.62,-52.13 9.32,-51.33 12.25,-50.09 14.14,-48.53 14.79,-46.8 1.52,-46.8" fill="#d8b46a"/>' +
        '<polygon points="-11.75,-46.8 -11.1,-48.53 -6.61,-47.34" fill="#f0d79a"/><polygon points="-11.1,-48.53 -9.22,-50.09 -5.82,-48.38" fill="#f0d79a"/>' +
        '<polygon points="-9.22,-50.09 -6.29,-51.33 -4.3,-49.26" fill="#f0d79a"/><polygon points="-6.29,-51.33 -2.58,-52.13 -2.22,-49.89" fill="#f0d79a"/>' +
        '<polygon points="-2.58,-52.13 1.52,-52.4 0.23,-50.23" fill="#f0d79a"/><polygon points="1.52,-52.4 5.62,-52.13 2.81,-50.23" fill="#f0d79a"/>' +
        '<polygon points="5.62,-52.13 9.32,-51.33 5.26,-49.89" fill="#f0d79a"/><polygon points="14.14,-48.53 14.79,-46.8 8.07,-47.24" fill="#b28a44"/>' +
        '<polygon points="-11.75,-46.8 14.79,-46.8 14.31,-45 -11.51,-45.2" fill="#a8803c"/>' +
        '<polygon points="8.76,-46.8 22.03,-45.6 21.06,-43.8 8.51,-44.8" fill="#c49a50"/><polygon points="8.76,-46.8 22.03,-45.6 21.54,-45 8.76,-46" fill="#e2c07a"/>' +
        '<polygon points="2.48,-51.2 6.58,-51.2 7.31,-48 4.53,-47 1.76,-48" fill="#ff8a2a"/><polygon points="3.69,-50 5.38,-50 4.53,-48.6" fill="#ffd24a"/></g>';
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
    const sfx = (n, a) => window.Sfx && Sfx.play(n, a);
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
        sfx('go');
        // 沒有愛心：先開補愛心的視窗（看完廣告補到愛心後自動再按一次 GO）
        if (!A.needLife(goRandom)) return;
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
        let lastHop = -1;
        await run(total, (t) => {
            idle();
            let acc = 0,
                i = 0;
            const ms = t * total;
            while (i < hops.length - 1 && acc + dur[i] < ms) acc += dur[i++];
            if (i !== lastHop) {
                lastHop = i;
                sfx('tick');
            }
            const [x, y] = xyOf(hops[i]);
            const k = 1.25 - 0.25 * Math.min(1, (ms - acc) / 90);
            aim(x, y, true, k);
        });
        // 選中：準星縮放兩下
        sfx('pick');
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
        // 1. 往飛機的方向走幾步（每 160ms 一個腳步聲）
        let steps = 0;
        await run(650, (t) => {
            if (t * 650 >= steps * 160) {
                steps++;
                sfx('step');
            }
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
        sfx('board');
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
        sfx('plane', flyMs + 300);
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
        sfx('land');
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
        sfx('arrive');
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
