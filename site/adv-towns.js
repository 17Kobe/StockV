/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 冒險：買了房子可以放的鄉鎮（adv-shop.js 用）
 *
 * 結構：國家代碼（和 adventure.js 的 COUNTRIES 同一套）→ 縣市 → 鄉鎮市區。
 * 鄉鎮：[代碼, 中文, English, 經度, 緯度]；代碼全站唯一（存進進度裡，改了玩家的房子會找不到位置），經緯度取鄉鎮公所附近。
 * 之後補其他縣市、其他國家：照同樣格式往下加即可，商店的選位置畫面會自動列出。
 */
(function () {
    'use strict';
    // [國家代碼, [[縣市中文, 縣市 English, [[鄉鎮代碼, 中文, English, 經度, 緯度], …]], …]]
    const DATA = [
        ['tw', [
            ['宜蘭縣', 'Yilan County', [
                ['tw-yl-yilan', '宜蘭市', 'Yilan City', 121.753, 24.757],
                ['tw-yl-luodong', '羅東鎮', 'Luodong', 121.767, 24.677],
                ['tw-yl-suao', '蘇澳鎮', 'Su-ao', 121.843, 24.595],
                ['tw-yl-toucheng', '頭城鎮', 'Toucheng', 121.823, 24.859],
                ['tw-yl-jiaoxi', '礁溪鄉', 'Jiaoxi', 121.766, 24.827],
                ['tw-yl-zhuangwei', '壯圍鄉', 'Zhuangwei', 121.782, 24.745],
                ['tw-yl-yuanshan', '員山鄉', 'Yuanshan', 121.722, 24.747],
                ['tw-yl-dongshan', '冬山鄉', 'Dongshan', 121.792, 24.636],
                ['tw-yl-wujie', '五結鄉', 'Wujie', 121.798, 24.685],
                ['tw-yl-sanxing', '三星鄉', 'Sanxing', 121.654, 24.667],
                ['tw-yl-datong', '大同鄉', 'Datong', 121.605, 24.676],
                ['tw-yl-nanao', '南澳鄉', 'Nan-ao', 121.8, 24.465],
            ]],
        ]],
    ];

    const countries = DATA.map(([cc, regions]) => ({
        cc,
        regions: regions.map(([zh, en, towns]) => ({
            zh,
            en,
            towns: towns.map(([id, tz, ten, lon, lat]) => ({ id, zh: tz, en: ten, lon, lat, cc, region: zh, regionEn: en })),
        })),
    }));
    const byId = {};
    for (const c of countries) for (const r of c.regions) for (const t of r.towns) byId[t.id] = t;

    window.AdvTowns = { countries, byId };
})();
