/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 冒險：各國的國家卡片 + 國家對話框
 *
 * 卡片和全球市場的城市旗幟同一套外觀（深藍底 + 金框 + 色帶 + 國旗 + 國名），body 不是指數，
 * 而是一張把該國多個著名景點畫在一起的插畫（assets/postcards/<國家>/country.webp）。
 * 卡片畫在 #map 裡的 g.advcards（app.js 建立），拖曳 / 縮放地圖時卡片跟著走，拖曳後放開也不會誤觸（d3-zoom 會吃掉那一下 click）。
 * 卡片很大（插畫要看得清楚），放不下的國家只留一顆圓形國旗圖釘，放大地圖或拖過去就會變成卡片。
 *
 * 點卡片開國家對話框：拼拼看小遊戲的關卡，每過一關得到村幣與一張該國的景點明信片
 * （assets/postcards/<國家>/<景點>.webp）。關卡按鈕可以選已過的關卡回頭重玩（每一關難度不同，越後面越難、村幣越多）。
 * 還沒畫的插畫 / 明信片顯示「明信片背面」（郵票 + 郵戳 + 繪製中），
 * 之後補圖只要在 COUNTRIES 填檔名（國家插畫是第六欄，景點明信片是景點的第三欄；景點介紹文字是第四欄，顯示在過關的明信片上）。
 * 進度（村幣、過關數、收集到的明信片、主角所在國家）存在 localStorage 的 PROGRESS_KEY。
 * 「開始挑戰」與右下角 GO：主角搭飛機飛過去（adv-trip.js），抵達後玩拼拼樂（adv-match.js），過關由 grantStage 發獎勵，
 * 關掉過關畫面時村幣從畫面飛進主頁的村幣計數器（flyCoins）。
 */
(function () {
    'use strict';
    const $t = I18n.t;
    const NS = 'http://www.w3.org/2000/svg';
    const PC_DIR = 'assets/postcards/';
    const PROGRESS_KEY = 'stockv.adv';
    // 地圖上是否顯示國家小卡片：false 時所有國家只留圓形國旗圖釘（點圖釘一樣開國家對話框）；卡片程式碼保留，改回 true 即恢復
    const SHOW_CARDS = false;
    // 色帶顏色依地區分，明度和全球市場的漲跌色帶相近；避開紅綠，免得和漲跌混淆
    const BAND = { asia: 'hsl(265,42%,40%)', oce: 'hsl(190,58%,30%)', eu: '#34568a', am: 'hsl(28,58%,34%)', mea: 'hsl(45,55%,30%)' };

    // [代碼, 名稱, 經度, 緯度, 地區, 國家插畫?, 景點[[中文, English, 明信片?, 景點介紹?]]]；順序就是地圖上排卡片的優先順序
    const COUNTRIES = [
        ['tw', '台灣', 120.96, 23.7, 'asia', 'tw/country', [
            ['日月潭', 'Sun Moon Lake', 'tw/sunmoonlake'],
            ['阿里山', 'Alishan', 'tw/alishan'],
            ['台北101', 'Taipei 101', 'tw/taipei101'],
            ['太魯閣', 'Taroko Gorge', 'tw/taroko'],
            ['九份老街', 'Jiufen Old Street', 'tw/jiufen'],
            ['墾丁鵝鑾鼻燈塔', 'Eluanbi Lighthouse', 'tw/eluanbi'],
            ['高雄流行音樂中心', 'Kaohsiung Pop Music Center', 'tw/kaohsiung-music-center'],
        ]],
        ['jp', '日本', 138.7, 36.0, 'asia', 'jp/country', [['富士山', 'Mount Fuji', 'jp/fuji'], ['京都伏見稻荷', 'Fushimi Inari', 'jp/fushimi'], ['東京晴空塔', 'Tokyo Skytree', 'jp/skytree'], ['奈良公園', 'Nara Park', 'jp/nara'], ['北海道富良野', 'Furano, Hokkaido', 'jp/furano']]],
        ['us', '美國', -98, 39, 'am', 'us/country', [['自由女神像', 'Statue of Liberty', 'us/liberty'], ['大峽谷', 'Grand Canyon', 'us/grand-canyon'], ['金門大橋', 'Golden Gate Bridge', 'us/golden-gate'], ['黃石公園', 'Yellowstone', 'us/yellowstone']]],
        ['fr', '法國', 2.4, 46.6, 'eu', 'fr/country', [['艾菲爾鐵塔', 'Eiffel Tower', 'fr/eiffel-tower'], ['凱旋門', 'Arc de Triomphe', 'fr/arc-de-triomphe'], ['聖米歇爾山', 'Mont-Saint-Michel', 'fr/mont-saint-michel'], ['普羅旺斯薰衣草田', 'Provence Lavender', 'fr/lavender']]],
        ['kr', '南韓', 127.8, 36.4, 'asia', 'kr/country', [['景福宮', 'Gyeongbokgung', 'kr/gyeongbokgung'], ['首爾N塔', 'N Seoul Tower', 'kr/n-seoul-tower'], ['濟州島', 'Jeju Island', 'kr/jeju'], ['釜山甘川洞', 'Gamcheon Village', 'kr/gamcheon']]],
        ['gb', '英國', -1.8, 52.5, 'eu', 'gb/country', [['大笨鐘', 'Big Ben', 'gb/big-ben'], ['倫敦塔橋', 'Tower Bridge', 'gb/tower-bridge'], ['巨石陣', 'Stonehenge', 'gb/stonehenge'], ['愛丁堡城堡', 'Edinburgh Castle', 'gb/edinburgh']]],
        ['cn', '中國', 112, 33, 'asia', 'cn/country', [['萬里長城', 'Great Wall', 'cn/great-wall'], ['北京故宮', 'Forbidden City', 'cn/forbidden-city'], ['桂林山水', 'Guilin', 'cn/guilin'], ['上海外灘', 'The Bund', 'cn/bund'], ['張家界', 'Zhangjiajie', 'cn/zhangjiajie']]],
        ['au', '澳洲', 134, -25, 'oce', 'au/country', [['雪梨歌劇院', 'Sydney Opera House', 'au/sydney-opera-house'], ['大堡礁', 'Great Barrier Reef', 'au/great-barrier-reef'], ['烏魯魯巨岩', 'Uluru', 'au/uluru']]],
        ['it', '義大利', 12.6, 42.8, 'eu', 'it/country', [['羅馬競技場', 'Colosseum', 'it/colosseum'], ['比薩斜塔', 'Leaning Tower of Pisa', 'it/leaning-tower-of-pisa'], ['威尼斯', 'Venice', 'it/venice'], ['五漁村', 'Cinque Terre', 'it/cinque-terre']]],
        ['th', '泰國', 100.5, 15.0, 'asia', 'th/country', [['曼谷大皇宮', 'Grand Palace', 'th/grand-palace'], ['普吉島', 'Phuket', 'th/phuket'], ['清邁古城', 'Chiang Mai', 'th/chiang-mai'], ['水上市場', 'Floating Market', 'th/floating-market']]],
        ['br', '巴西', -51, -10, 'am', 'br/country', [['里約基督像', 'Christ the Redeemer', 'br/christ-the-redeemer'], ['伊瓜蘇瀑布', 'Iguazu Falls', 'br/iguazu-falls'], ['亞馬遜雨林', 'Amazon Rainforest', 'br/amazon-rainforest']]],
        ['es', '西班牙', -3.7, 40.2, 'eu', 'es/country', [['聖家堂', 'Sagrada Família', 'es/sagrada-fam-lia'], ['阿爾罕布拉宮', 'Alhambra', 'es/alhambra'], ['塞維亞西班牙廣場', 'Plaza de España', 'es/plaza-de-espa-a']]],
        ['de', '德國', 10.3, 51.1, 'eu', 'de/country', [['新天鵝堡', 'Neuschwanstein', 'de/neuschwanstein'], ['布蘭登堡門', 'Brandenburg Gate', 'de/brandenburg-gate'], ['科隆大教堂', 'Cologne Cathedral', 'de/cologne-cathedral']]],
        ['sg', '新加坡', 103.82, 1.35, 'asia', 'sg/country', [['濱海灣金沙', 'Marina Bay Sands', 'sg/marina-bay-sands'], ['魚尾獅', 'Merlion', 'sg/merlion'], ['濱海灣花園', 'Gardens by the Bay', 'sg/gardens-by-the-bay']]],
        ['in', '印度', 78.5, 23, 'asia', 'in/country', [['泰姬瑪哈陵', 'Taj Mahal', 'in/taj-mahal'], ['齋浦爾風之宮', 'Hawa Mahal', 'in/hawa-mahal'], ['瓦拉納西恆河', 'Varanasi Ghats', 'in/varanasi-ghats']]],
        ['ca', '加拿大', -105, 56, 'am', 'ca/country', [['尼加拉瀑布', 'Niagara Falls', 'ca/niagara'], ['班夫國家公園', 'Banff', 'ca/banff'], ['楓葉大道', 'Maple Road', 'ca/maple-road']]],
        ['tr', '土耳其', 34.5, 39, 'eu', 'tr/country', [['卡帕多奇亞熱氣球', 'Cappadocia Balloons', 'tr/cappadocia-balloons'], ['藍色清真寺', 'Blue Mosque', 'tr/blue-mosque'], ['棉堡', 'Pamukkale', 'tr/pamukkale']]],
        ['nz', '紐西蘭', 172.5, -42, 'oce', 'nz/country', [['皇后鎮', 'Queenstown', 'nz/queenstown'], ['哈比屯', 'Hobbiton', 'nz/hobbiton'], ['米佛峽灣', 'Milford Sound', 'nz/milford-sound']]],
        ['hk', '香港', 114.17, 22.3, 'asia', 'hk/country', [['維多利亞港', 'Victoria Harbour', 'hk/victoria-harbour'], ['太平山頂', 'Victoria Peak', 'hk/victoria-peak'], ['天壇大佛', 'Tian Tan Buddha', 'hk/tian-tan-buddha']]],
        ['mx', '墨西哥', -102, 23.6, 'am', 'mx/country', [['奇琴伊察', 'Chichén Itzá', 'mx/chich-n-itz'], ['坎昆海灘', 'Cancún', 'mx/canc-n'], ['亡靈節', 'Day of the Dead', 'mx/day-of-the-dead']]],
        ['ch', '瑞士', 8.2, 46.8, 'eu', 'ch/country', [['馬特洪峰', 'Matterhorn', 'ch/matterhorn'], ['少女峰', 'Jungfrau', 'ch/jungfrau'], ['琉森卡佩爾橋', 'Chapel Bridge', 'ch/chapel-bridge']]],
        ['id', '印尼', 113.9, -7.5, 'asia', 'id/country', [['峇里島', 'Bali', 'id/bali'], ['婆羅浮屠', 'Borobudur', 'id/borobudur'], ['科摩多島', 'Komodo Island', 'id/komodo-island']]],
        ['nl', '荷蘭', 5.3, 52.2, 'eu', 'nl/country', [['風車村', 'Zaanse Schans', 'nl/zaanse-schans'], ['鬱金香花田', 'Tulip Fields', 'nl/tulip-fields'], ['阿姆斯特丹運河', 'Amsterdam Canals', 'nl/amsterdam-canals']]],
        ['za', '南非', 24, -29, 'mea', 'za/country', [['桌山', 'Table Mountain', 'za/table-mountain'], ['好望角', 'Cape of Good Hope', 'za/cape-of-good-hope'], ['克魯格國家公園', 'Kruger Park', 'za/kruger-park']]],
        ['my', '馬來西亞', 101.7, 3.6, 'asia', 'my/country', [['雙子星塔', 'Petronas Towers', 'my/petronas-towers'], ['蘭卡威', 'Langkawi', 'my/langkawi'], ['檳城喬治市', 'George Town', 'my/george-town']]],
        ['se', '瑞典', 15.5, 61, 'eu', 'se/country', [['斯德哥爾摩老城', 'Gamla Stan', 'se/gamla-stan'], ['拉普蘭極光', 'Lapland Aurora', 'se/lapland-aurora'], ['冰旅館', 'Icehotel', 'se/icehotel']]],
        ['sa', '沙烏地', 45, 24, 'mea', 'sa/country', [['阿爾烏拉古城', 'AlUla', 'sa/alula'], ['利雅德王國塔', 'Kingdom Centre', 'sa/kingdom-centre'], ['紅海珊瑚礁', 'Red Sea Reefs', 'sa/red-sea-reefs']]],
        ['ar', '阿根廷', -65, -36, 'am', 'ar/country', [['莫雷諾冰川', 'Perito Moreno', 'ar/perito-moreno'], ['布宜諾斯艾利斯', 'Buenos Aires', 'ar/buenos-aires'], ['菲茨羅伊峰', 'Mount Fitz Roy', 'ar/mount-fitz-roy']]],
        ['cl', '智利', -71, -28, 'am', 'cl/country', [['復活節島', 'Easter Island', 'cl/easter-island'], ['百內國家公園', 'Torres del Paine', 'cl/torres-del-paine'], ['阿塔卡馬沙漠', 'Atacama Desert', 'cl/atacama-desert']]],
        ['vn', '越南', 107.6, 16.4, 'asia', 'vn/country', [['下龍灣', 'Ha Long Bay', 'vn/ha-long-bay'], ['會安古城', 'Hoi An', 'vn/hoi-an'], ['巴拿山金橋', 'Golden Bridge', 'vn/golden-bridge'], ['河內一柱寺', 'One Pillar Pagoda', 'vn/one-pillar-pagoda'], ['沙壩梯田', 'Sa Pa Rice Terraces', 'vn/sa-pa']]],
        ['ph', '菲律賓', 121, 15.5, 'asia', 'ph/country', [['馬榮火山', 'Mayon Volcano', 'ph/mayon-volcano'], ['巧克力山', 'Chocolate Hills', 'ph/chocolate-hills'], ['巴納宏梯田', 'Banaue Rice Terraces', 'ph/banaue-terraces'], ['薇甘古城', 'Vigan', 'ph/vigan'], ['愛妮島', 'El Nido', 'ph/el-nido']]],
        ['ru', '俄羅斯', 95, 62, 'eu', 'ru/country', [['聖瓦西里大教堂', "Saint Basil's Cathedral", 'ru/saint-basil-s-cathedral'], ['克里姆林宮', 'Kremlin', 'ru/kremlin'], ['冬宮', 'Winter Palace', 'ru/winter-palace'], ['貝加爾湖', 'Lake Baikal', 'ru/lake-baikal'], ['西伯利亞鐵路', 'Trans-Siberian Railway', 'ru/trans-siberian-railway']]],
        ['fi', '芬蘭', 26, 63.5, 'eu', 'fi/country', [['赫爾辛基大教堂', 'Helsinki Cathedral', 'fi/helsinki-cathedral'], ['聖誕老人村', 'Santa Claus Village', 'fi/santa-claus-village'], ['蘇奧門林納堡壘', 'Suomenlinna', 'fi/suomenlinna'], ['芬蘭桑拿', 'Finnish Sauna', 'fi/finnish-sauna'], ['北極光', 'Northern Lights', 'fi/northern-lights']]],
        ['lk', '斯里蘭卡', 80.7, 7.8, 'asia', 'lk/country', [['獅子岩', 'Sigiriya', 'lk/sigiriya'], ['茶園', 'Tea Plantations', 'lk/tea-plantations'], ['九拱橋', 'Nine Arches Bridge', 'lk/nine-arches-bridge'], ['加勒古城', 'Galle Fort', 'lk/galle-fort'], ['高蹺漁夫', 'Stilt Fishermen', 'lk/stilt-fishermen']]],
        ['kh', '柬埔寨', 104.9, 12.7, 'asia', 'kh/country', [['吳哥窟', 'Angkor Wat'], ['巴戎寺', 'Bayon Temple'], ['塔普倫寺', 'Ta Prohm'], ['洞里薩湖水上人家', 'Tonle Sap']]],
        ['cu', '古巴', -79.5, 21.8, 'am', 'cu/country', [['哈瓦那老城', 'Old Havana', 'cu/old-havana'], ['哈瓦那國會大廈', 'El Capitolio', 'cu/el-capitolio'], ['馬雷貢海濱大道', 'Malecon', 'cu/malecon'], ['比尼亞萊斯山谷', 'Vinales Valley', 'cu/vinales-valley'], ['莫羅城堡', 'Morro Castle', 'cu/morro-castle']]],
        ['co', '哥倫比亞', -74, 4.6, 'am', 'co/country', [['卡塔赫納古城', 'Cartagena', 'co/cartagena'], ['咖啡文化景觀', 'Coffee Region', 'co/coffee-region'], ['蒙塞拉特山', 'Monserrate', 'co/monserrate'], ['科科拉山谷蠟棕櫚', 'Cocora Valley', 'co/cocora-valley']]],
        ['ie', '愛爾蘭', -8, 53.2, 'eu', 'ie/country', [['莫赫懸崖', 'Cliffs of Moher', 'ie/cliffs-of-moher'], ['凱爾特十字架', 'Celtic Cross', 'ie/celtic-cross'], ['傳統茅草屋', 'Thatched Cottage', 'ie/thatched-cottage'], ['愛爾蘭古堡', 'Irish Castle', 'ie/irish-castle']]],
        ['cz', '捷克', 15.5, 49.8, 'eu', 'cz/country', [['查理大橋', 'Charles Bridge', 'cz/charles-bridge'], ['布拉格天文鐘', 'Astronomical Clock', 'cz/astronomical-clock'], ['布拉格城堡', 'Prague Castle', 'cz/prague-castle'], ['提恩教堂', 'Tyn Church', 'cz/tyn-church']]],
        ['is', '冰島', -19, 64.9, 'eu', 'is/country', [['藍湖', 'Blue Lagoon', 'is/blue-lagoon'], ['間歇泉', 'Geysir', 'is/geysir'], ['黑沙灘', 'Black Sand Beach', 'is/black-sand-beach'], ['斯科加瀑布', 'Skogafoss', 'is/skogafoss'], ['極光', 'Northern Lights', 'is/northern-lights']]],
        ['np', '尼泊爾', 84, 28.2, 'asia', 'np/country', [['聖母峰', 'Mount Everest', 'np/mount-everest'], ['博達哈大佛塔', 'Boudhanath Stupa', 'np/boudhanath-stupa'], ['加德滿都杜巴廣場', 'Kathmandu Durbar Square', 'np/kathmandu-durbar-square'], ['喜馬拉雅吊橋', 'Himalayan Suspension Bridge', 'np/himalayan-suspension-bridge']]],
        ['ke', '肯亞', 37.9, 0.2, 'mea', 'ke/country', [['馬賽馬拉大遷徙', 'Maasai Mara', 'ke/maasai-mara'], ['吉力馬札羅山', 'Mount Kilimanjaro', 'ke/mount-kilimanjaro'], ['熱氣球野生動物之旅', 'Balloon Safari', 'ke/balloon-safari'], ['馬賽村落', 'Maasai Village', 'ke/maasai-village']]],
        ['ma', '摩洛哥', -6.8, 32, 'mea', 'ma/country', [['舍夫沙萬藍色小鎮', 'Chefchaouen', 'ma/chefchaouen'], ['馬拉喀什', 'Marrakech', 'ma/marrakech'], ['撒哈拉沙漠', 'Sahara Desert', 'ma/sahara-desert'], ['庫圖比亞清真寺', 'Koutoubia Mosque', 'ma/koutoubia-mosque'], ['艾本哈杜古堡', 'Ait Benhaddou', 'ma/ait-benhaddou']]],
        ['no', '挪威', 9, 61, 'eu', 'no/country', [['挪威峽灣', 'Norwegian Fjords', 'no/norwegian-fjords'], ['卑爾根布呂根', 'Bryggen', 'no/bryggen'], ['木板教堂', 'Stave Church', 'no/stave-church'], ['北極光', 'Northern Lights', 'no/northern-lights'], ['維京船', 'Viking Ship', 'no/viking-ship']]],
        ['pt', '葡萄牙', -8, 39.6, 'eu', 'pt/country', [['貝倫塔', 'Belem Tower', 'pt/belem-tower'], ['里斯本28號電車', 'Lisbon Tram 28', 'pt/lisbon-tram-28'], ['佩納宮', 'Pena Palace', 'pt/pena-palace'], ['路易一世大橋', 'Dom Luis I Bridge', 'pt/dom-luis-i-bridge'], ['藍瓷磚建築', 'Azulejos', 'pt/azulejos']]],
        ['at', '奧地利', 14.5, 47.5, 'eu', 'at/country', [['哈爾施塔特', 'Hallstatt', 'at/hallstatt'], ['美泉宮', 'Schonbrunn Palace', 'at/schonbrunn-palace'], ['維也納音樂廳', 'Vienna Concert Hall', 'at/vienna-concert-hall'], ['維也納聖斯德望主教座堂', 'Stephansdom', 'at/stephansdom'], ['阿爾卑斯山', 'Alps', 'at/alps']]],
        ['ae', '阿聯酋', 54.4, 24.2, 'mea', 'ae/country', [['哈里發塔', 'Burj Khalifa', 'ae/burj-khalifa'], ['帆船飯店', 'Burj Al Arab', 'ae/burj-al-arab'], ['謝赫扎耶德大清真寺', 'Sheikh Zayed Mosque', 'ae/sheikh-zayed-mosque'], ['棕櫚島', 'Palm Jumeirah', 'ae/palm-jumeirah'], ['沙漠駱駝', 'Desert Camels', 'ae/desert-camels']]],
        ['pe', '秘魯', -75, -10, 'am', 'pe/country', [['馬丘比丘', 'Machu Picchu', 'pe/machu-picchu'], ['庫斯科古城', 'Cusco', 'pe/cusco'], ['彩虹山', 'Rainbow Mountain', 'pe/rainbow-mountain'], ['羊駝', 'Alpacas', 'pe/alpacas'], ['安地斯神鷹', 'Andean Condor', 'pe/andean-condor']]],
        ['gr', '希臘', 22.5, 39, 'eu', 'gr/country', [['雅典衛城', 'Acropolis', 'gr/acropolis'], ['聖托里尼', 'Santorini', 'gr/santorini'], ['愛琴海帆船', 'Aegean Sailing', 'gr/aegean-sailing'], ['橄欖園', 'Olive Groves', 'gr/olive-groves'], ['希臘風車', 'Windmills', 'gr/windmills']]],
        ['eg', '埃及', 30.8, 26.8, 'mea', 'eg/country', [['吉薩金字塔', 'Giza Pyramids', 'eg/giza-pyramids'], ['人面獅身像', 'Great Sphinx', 'eg/great-sphinx'], ['阿布辛貝神殿', 'Abu Simbel', 'eg/abu-simbel'], ['尼羅河帆船', 'Nile Felucca', 'eg/nile-felucca']]],
    ].map(([id, zh, lon, lat, rg, art, spots]) => {
        if (Array.isArray(art)) [art, spots] = [null, art]; // 還沒有國家插畫的國家省略第六欄
        return {
            id,
            zh,
            lon,
            lat,
            band: BAND[rg],
            art,
            spots: spots.map(([sz, en, img, desc]) => ({ zh: sz, en, img: img || null, desc: desc || null })), // desc：景點介紹（明信片上的文字，之後補）
            off: null, // 上次排版的位置（相對預設位置的偏移），拖曳時優先沿用，卡片才不會跳來跳去
            el: null,
            pin: null,
            lead: null,
        };
    });
    const byId = Object.fromEntries(COUNTRIES.map((c) => [c.id, c]));

    const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
    // 鎖頭：自己畫的 SVG（不用 🔒 emoji：iPhone 是灰色金屬鎖、Windows 是橘色鎖，各平台長得不一樣）。橘金漸層，和 GO 按鈕同色系
    const LOCK_SVG =
        '<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="lkB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".55" stop-color="#f5a623"/><stop offset="1" stop-color="#d4700f"/></linearGradient>' +
        '<linearGradient id="lkS" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f4f1ea"/><stop offset=".5" stop-color="#b9b4a8"/><stop offset="1" stop-color="#8d887c"/></linearGradient></defs>' +
        '<path d="M14.5 22v-6.5a9.5 9.5 0 0 1 19 0V22" fill="none" stroke="#5b3a0a" stroke-width="7.6" stroke-linecap="round"/>' +
        '<path d="M14.5 22v-6.5a9.5 9.5 0 0 1 19 0V22" fill="none" stroke="url(#lkS)" stroke-width="4.4" stroke-linecap="round"/>' +
        '<rect x="8" y="21" width="32" height="22" rx="5.5" fill="url(#lkB)" stroke="#6a3a06" stroke-width="2.4"/>' +
        '<path d="M10.5 24.5a3 3 0 0 1 3-2.5h21a3 3 0 0 1 3 2.5v3.5H10.5z" fill="#fff" opacity=".28"/>' +
        '<circle cx="24" cy="31" r="3.6" fill="#5b3206"/><rect x="22.4" y="31" width="3.2" height="6.6" rx="1.4" fill="#5b3206"/></svg>';
    const flagSrc = (id) => `assets/flags/${id}.png`;
    // 景點名稱：中文介面直接用原文（簡體由 I18n 自動轉換）；其他語言字典沒有就用英文名
    function spotName(s) {
        // 日文譯名常和中文同字（富士山、奈良公園），不能用「譯文等於原文」判斷缺字典，所以日文也直接用字典
        if (/^(zh|ja)/.test(I18n.lang)) return $t(s.zh);
        const t = $t(s.zh);
        return t !== s.zh ? t : s.en;
    }
    // 進度：村幣、各國過了幾關、收集到的明信片（景點索引）、主角目前停在哪一國（at）。
    // 村幣起始 START_COINS（和概況卡原本的起始值相同）；舊版存過 0 的不動
    const START_COINS = 1000;
    function progress() {
        let p = null;
        try {
            p = JSON.parse(localStorage.getItem(PROGRESS_KEY));
        } catch (e) {}
        p = p && typeof p === 'object' ? p : {};
        return {
            coins: Number.isFinite(+p.coins) && p.coins != null ? +p.coins : START_COINS,
            stage: p.stage || {},
            cards: p.cards || {},
            at: byId[p.at] ? p.at : 'tw',
            lives: p.lives,
            lifeAt: p.lifeAt,
            // 商店（adv-shop.js）：房子 {代碼: 鄉鎮代碼（還沒選是 ''）}、擁有的寵物 / 交通工具、目前帶著的寵物與乘坐的交通工具
            homes: p.homes && typeof p.homes === 'object' && !Array.isArray(p.homes) ? p.homes : {},
            pets: Array.isArray(p.pets) ? p.pets : [],
            rides: Array.isArray(p.rides) ? p.rides : [],
            pet: p.pet || null,
            ride: p.ride || null,
        };
    }
    function saveProgress(p) {
        try {
            localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
        } catch (e) {}
    }
    /* ---------- 愛心（命） ----------
     * 最多 MAX_LIVES 顆，每次開始挑戰扣 1 顆，過關還回來（失敗、中途放棄就真的少一顆）。
     * 開始時就先扣：玩到一半重新整理頁面不能躲掉。不滿時每 LIFE_MS 回 1 顆；想馬上加就看一支影片廣告（rewardAd）。
     * 存在進度的 lives（顆數）與 lifeAt（從什麼時候開始算下一顆）。 */
    const MAX_LIVES = 5,
        LIFE_MS = 2 * 3600 * 1000;
    function livesOf(p, now = Date.now()) {
        let n = p.lives == null || !Number.isFinite(+p.lives) ? MAX_LIVES : Math.max(0, Math.min(MAX_LIVES, Math.floor(+p.lives)));
        let at = +p.lifeAt || now;
        if (n < MAX_LIVES) {
            const k = Math.floor((now - at) / LIFE_MS);
            if (k > 0) {
                n = Math.min(MAX_LIVES, n + k);
                at += k * LIFE_MS;
            }
        }
        return n >= MAX_LIVES ? { n: MAX_LIVES, at: now, next: 0 } : { n, at, next: at + LIFE_MS - now };
    }
    function setLives(n) {
        const p = progress(),
            l = livesOf(p);
        n = Math.max(0, Math.min(MAX_LIVES, n));
        p.lives = n;
        // 從滿的狀態扣掉時，回復計時從現在開始；本來就不滿就沿用原本的計時
        p.lifeAt = n >= MAX_LIVES ? Date.now() : l.n >= MAX_LIVES ? Date.now() : l.at;
        saveProgress(p);
        renderLives();
    }
    const lives = () => livesOf(progress());
    function useLife() {
        const l = lives();
        if (l.n <= 0) return false;
        setLives(l.n - 1);
        return true;
    }
    const fmtWait = (ms) => {
        const t = Math.max(0, Math.ceil(ms / 1000)),
            h = Math.floor(t / 3600),
            m = Math.floor((t % 3600) / 60),
            sec = t % 60;
        return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    };
    const HEART = '<svg class="lv-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21L3.2 12.6A5.2 5.2 0 0 1 12 5.6a5.2 5.2 0 0 1 8.8 7z" fill="#ff4d6a"/><path d="M12 21L3.2 12.6A5.2 5.2 0 0 1 7.6 3.9L12 12z" fill="#ff7a8f"/><path d="M12 21l8.8-8.4a5.2 5.2 0 0 0-1.2-6.4L12 12z" fill="#d93250"/></svg>';
    // 概況卡、對話框、遊戲裡所有顯示愛心的地方（[data-adv-lives]）：平常只顯示愛心與顆數（手機上放不下倒數）。
    // 下一顆的倒數：點了打開愛心視窗看；電腦版滑鼠移上去，下方跳出小提示（.lv-tip，CSS 只在有滑鼠的裝置顯示）
    function renderLives() {
        const l = lives();
        const tip = l.n >= MAX_LIVES ? $t('愛心已滿') : $t('下一顆愛心：{t}', { t: fmtWait(l.next) });
        document.querySelectorAll('[data-adv-lives]').forEach((e) => {
            const html = `${HEART}<b>${l.n}</b>`;
            if (e._h !== html) {
                e._h = html;
                e.innerHTML = html + '<span class="lv-tip" aria-hidden="true"></span>';
                e.setAttribute('aria-label', `${$t('愛心')} ${l.n}`);
            }
            const t = e.querySelector('.lv-tip');
            if (t.textContent !== tip) t.textContent = tip;
            e.classList.toggle('full', l.n >= MAX_LIVES);
            e.classList.toggle('empty', l.n <= 0);
        });
        if (lvBox && !lvBox.hidden) renderLvBox();
    }
    setInterval(() => {
        if (!document.hidden) renderLives();
    }, 1000);

    /* 愛心用完 / 想補愛心的視窗：顯示倒數，可以看廣告馬上 +1。then：補到愛心後要接著做的事（例如開始挑戰） */
    let lvBox = null,
        lvThen = null,
        lvAd = null; // 示範廣告播放中：{ end }
    function lifeBox(then) {
        if (!lvBox) {
            lvBox = document.createElement('div');
            lvBox.id = 'advlives';
            lvBox.hidden = true;
            document.body.appendChild(lvBox);
            lvBox.addEventListener('click', (e) => {
                const a = e.target.closest('[data-lv]');
                if (!a && e.target !== lvBox) return;
                const k = a ? a.dataset.lv : 'close';
                if (k === 'close' && !lvAd) closeLvBox();
                else if (k === 'ad') rewardAd();
                else if (k === 'claim') claimAd();
            });
        }
        lvThen = then || null;
        lvAd = null;
        lvBox._key = '';
        lvBox.hidden = false;
        renderLvBox();
        if (window.Sfx) Sfx.play('open');
    }
    function closeLvBox() {
        if (lvBox) lvBox.hidden = true;
        lvThen = null;
        lvAd = null;
    }
    // 視窗結構（顆數、是否在看廣告、廣告是否看完）變了才整個重畫；倒數每秒只改文字和進度條。
    // 以前每秒整個 innerHTML 重寫，卡片的彈出動畫每秒重播一次，看起來就是一直消失又出現
    function renderLvBox() {
        const l = lives();
        const left = lvAd ? Math.max(0, lvAd.end - Date.now()) : 0;
        const key = lvAd ? `ad|${left <= 0}` : `lv|${l.n}`;
        if (lvBox._key !== key) {
            lvBox._key = key;
            let body;
            if (lvAd) {
                body =
                    `<div class="lv-ad"><span class="lv-tag">${esc($t('廣告'))}</span><div class="lv-ad-art">🎬</div>` +
                    `<p>${esc($t('影片廣告播放中…'))}</p><p class="small">${esc($t('（示範：還沒接上廣告平台，接上後這裡會播放真正的影片廣告）'))}</p>` +
                    `<div class="lv-bar"><i data-lv-bar></i></div></div>` +
                    (left <= 0
                        ? `<button class="mg-btn" data-lv="claim">${HEART} ${esc($t('領取 +1 顆愛心'))}</button>`
                        : `<button class="mg-btn alt" disabled data-lv-t></button>`);
            } else {
                const hearts = Array.from({ length: MAX_LIVES }, (_, i) => `<i class="${i < l.n ? 'on' : ''}">${HEART}</i>`).join('');
                body =
                    `<h2 class="${l.n ? '' : 'sad'}">${esc(l.n ? $t('愛心') : $t('愛心用完了！'))}</h2><div class="lv-hearts">${hearts}</div>` +
                    (l.n >= MAX_LIVES
                        ? `<p>${esc($t('愛心是滿的，去挑戰吧！'))}</p>`
                        : `<p data-lv-t></p><p class="small">${esc($t('每 {h} 小時回復 1 顆，最多 {n} 顆；每次挑戰用 1 顆，過關會還給你。', { h: LIFE_MS / 3600000, n: MAX_LIVES }))}</p>` +
                          `<button class="mg-btn" data-lv="ad">▶ ${esc($t('看影片廣告，馬上 +1 顆'))}</button>`) +
                    `<button class="mg-btn alt" data-lv="close">${esc(l.n ? $t('關閉') : $t('稍後再來'))}</button>`;
            }
            lvBox.innerHTML = `<div class="mg-card lv-card">${body}</div>`;
        }
        const t = lvBox.querySelector('[data-lv-t]');
        if (t) {
            const txt = lvAd ? $t('{n} 秒後可以領取', { n: Math.ceil(left / 1000) }) : $t('下一顆愛心：{t}', { t: fmtWait(l.next) });
            if (t.textContent !== txt) t.textContent = txt;
        }
        const bar = lvBox.querySelector('[data-lv-bar]');
        if (bar) bar.style.width = `${(100 * (1 - left / lvAd.dur)).toFixed(1)}%`;
    }
    // 看廣告拿愛心。網站接上 Google 的 H5 遊戲廣告（Ad Placement API，頁面上有 adBreak）時播真的獎勵廣告；
    // 還沒接上就播一段 15 秒的示範廣告（倒數完才能領取）
    function rewardAd() {
        if (typeof window.adBreak === 'function') {
            let got = false;
            window.adBreak({
                type: 'reward',
                name: 'adv-life',
                beforeReward: (showAdFn) => showAdFn(),
                adViewed: () => {
                    got = true;
                },
                adDismissed: () => {},
                adBreakDone: () => {
                    if (got) claimAd();
                    else if (host) host.toast($t('廣告要看完才能拿到愛心'));
                },
            });
            return;
        }
        lvAd = { dur: 15000, end: Date.now() + 15000 };
        renderLvBox();
    }
    function claimAd() {
        setLives(lives().n + 1);
        if (window.Sfx) Sfx.play('coin');
        const then = lvThen;
        closeLvBox();
        if (host) host.toast(`❤ ${$t('+1 顆愛心')}`);
        if (then) then();
    }
    // 要開始挑戰前呼叫：有愛心回傳 true；沒有就打開補愛心的視窗，補到之後再執行 then
    function needLife(then) {
        if (lives().n > 0) return true;
        lifeBox(then);
        return false;
    }

    const clearedOf = (p, c) => Math.max(0, Math.min(c.spots.length, +p.stage[c.id] || 0));
    // 過了第 n 關：加村幣；第一次過的關卡再加該關的明信片（第 n 關 = 第 n-1 個景點）。回傳更新後的進度。
    // quiet：先不更新主頁的村幣（等過關畫面關掉、村幣飛過去再加，見 flyCoins）
    function grantStage(id, n, quiet) {
        const c = byId[id],
            p = progress();
        p.coins += stageReward(n);
        // 過關：開始時扣的那顆愛心還回來
        const l = livesOf(p);
        p.lives = Math.min(MAX_LIVES, l.n + 1);
        p.lifeAt = p.lives >= MAX_LIVES ? Date.now() : l.at;
        if (n > clearedOf(p, c)) {
            p.stage[id] = n;
            const got = collected(p, c).slice();
            if (!got.includes(n - 1)) got.push(n - 1);
            p.cards[id] = got;
        }
        saveProgress(p);
        if (!quiet && host && host.coins) host.coins(p.coins);
        renderLives();
        return p;
    }
    // 村幣飛回主頁：過關畫面的村幣（from：畫面上的位置）變成一把金幣，沿弧線飛進主頁左上角的村幣計數器，
    // 第一枚碰到時計數器的數字往上滾（app.js 的 renderAdv）。看不到計數器（或不要動畫）就直接更新數字。回傳整段要多久（毫秒）
    function flyCoins(from, total) {
        const done = () => host && host.coins && host.coins(total);
        const to = document.getElementById('advText'),
            r = to && to.getBoundingClientRect();
        if (!from || !r || !r.width || !r.height || matchMedia('(prefers-reduced-motion: reduce)').matches || !document.body.animate) {
            done();
            return 0;
        }
        const N = 10,
            fx = from.left + from.width / 2,
            fy = from.top + from.height / 2,
            tx = r.left + 19, // 計數器左邊那枚金幣的中心
            ty = r.top + r.height / 2;
        let landed = 0,
            end = 0;
        for (let i = 0; i < N; i++) {
            const c = document.createElement('i'),
                delay = 260 + i * 55,
                dur = 620 + Math.random() * 160,
                // 先往四周噴開一點，再沿弧線收進計數器
                sx = fx + (Math.random() - 0.5) * 90,
                sy = fy + (Math.random() - 0.5) * 60 - 20,
                mx = (sx + tx) / 2 + (Math.random() - 0.5) * 80,
                my = Math.max(14, Math.min(sy, ty) - 40 - Math.random() * 60);
            c.className = 'adv-flycoin';
            document.body.appendChild(c);
            const a = c.animate(
                [
                    { transform: `translate(${fx}px,${fy}px) scale(.4)`, opacity: 0 },
                    { transform: `translate(${sx}px,${sy}px) scale(1.1)`, opacity: 1, offset: 0.2 },
                    { transform: `translate(${mx}px,${my}px) scale(.9)`, opacity: 1, offset: 0.6 },
                    { transform: `translate(${tx}px,${ty}px) scale(.55)`, opacity: 0.9 },
                ],
                { duration: dur, delay, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' },
            );
            end = Math.max(end, delay + dur);
            a.onfinish = () => {
                c.remove();
                if (window.Sfx) Sfx.play('coinTick');
                if (landed++ === 0) done();
            };
        }
        // 保險：動畫被瀏覽器丟掉（分頁切到背景）也要把數字加上去
        setTimeout(() => landed || done(), end + 200);
        return end + 150;
    }
    const collected = (p, c) => (Array.isArray(p.cards[c.id]) ? p.cards[c.id] : []);
    const stageReward = (n) => 50 * n;

    /* ---------- SVG 小工具：拖曳時每幀都會重排，只有值真的變了才寫進 DOM ---------- */
    function el(tag, attrs, parent) {
        const e = document.createElementNS(NS, tag);
        for (const k in attrs) e.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(e);
        return e;
    }
    function setA(e, k, v) {
        const c = e._a || (e._a = {});
        if (c[k] === v) return;
        c[k] = v;
        if (v == null) e.removeAttribute(k);
        else e.setAttribute(k, v);
    }
    function show(e, on) {
        if (e._on === on) return;
        e._on = on;
        e.style.display = on ? '' : 'none';
    }

    let host = null,
        root = null,
        gHomes = null,
        gLeads = null,
        gPins = null,
        gCards = null,
        defs = null;
    let dimKey = '';

    function dims(W, mobile) {
        // 手機：一張約佔畫面寬度的 43%，直式畫面大約放得下 3～4 張；電腦：約 1/8 畫面寬
        const w = mobile ? Math.round(Math.max(148, Math.min(180, W * 0.43))) : Math.round(Math.max(184, Math.min(232, W / 8)));
        const band = mobile ? 24 : 26,
            pad = 5;
        const pw = w - pad * 2,
            ph = Math.round((pw * 2) / 3); // 明信片 3:2
        const py = 3 + band + 3;
        return { w, h: py + ph + pad, band, pad, pw, ph, py };
    }

    /* ---------- hover 提示：滑鼠移到國家（圖釘 / 卡片）上，顯示該國的小圖 + 簡單說明 ---------- */
    // 只在有滑鼠的裝置啟用（手機沒有 hover）。內容：小圖、國旗 + 國名、景點名稱、已過關數與明信片收集數
    const hoverOk = window.matchMedia('(hover:hover) and (pointer:fine)');
    const TIP_GAP = 12,
        TIP_EDGE = 8;
    let tipEl = null,
        tipFor = null,
        tipTimer = 0;
    function tipHtml(c) {
        const p = progress(),
            got = collected(p, c).length,
            cleared = Math.max(0, Math.min(c.spots.length, +p.stage[c.id] || 0));
        const img = c.art ? `<img src="${PC_DIR}${c.art}-s.webp" alt="" decoding="async">` : backHtml(c, 'tip', '插畫繪製中');
        return (
            `<div class="at-img">${img}</div>` +
            `<div class="at-hd"><img class="adv-flag" src="${flagSrc(c.id)}" alt=""><b>${esc($t(c.zh))}</b></div>` +
            `<div class="at-sp">${esc(c.spots.map(spotName).join('・'))}</div>` +
            `<div class="at-st"><span>${esc($t('{n} 處景點', { n: c.spots.length }))}</span><span>${esc($t('已過 {n} 關', { n: cleared }))}</span><span>🎴 ${got}/${c.spots.length}</span></div>`
        );
    }
    function placeTip(target) {
        tipEl.style.left = '0px';
        tipEl.style.top = '0px';
        const r = target.getBoundingClientRect(),
            w = tipEl.offsetWidth,
            h = tipEl.offsetHeight,
            vw = document.documentElement.clientWidth,
            vh = document.documentElement.clientHeight;
        let top = r.top - TIP_GAP - h; // 優先放在上方，放不下才翻到下方
        if (top < TIP_EDGE) top = r.bottom + TIP_GAP;
        const left = Math.max(TIP_EDGE, Math.min(r.left + r.width / 2 - w / 2, vw - w - TIP_EDGE));
        tipEl.style.left = `${Math.round(left)}px`;
        tipEl.style.top = `${Math.round(Math.max(TIP_EDGE, Math.min(top, vh - h - TIP_EDGE)))}px`;
    }
    function showTip(target) {
        const c = byId[target.dataset.adv];
        if (!c) return;
        if (!tipEl) {
            tipEl = document.createElement('div');
            tipEl.id = 'advtip';
            tipEl.setAttribute('role', 'tooltip');
            document.body.appendChild(tipEl);
        }
        tipEl.innerHTML = tipHtml(c);
        tipEl.style.setProperty('--band', c.band);
        placeTip(target);
        tipEl.classList.add('show');
    }
    function hideTip() {
        clearTimeout(tipTimer);
        tipTimer = 0;
        tipFor = null;
        if (tipEl) tipEl.classList.remove('show');
    }
    function initHoverTip() {
        const pick = (e) => (e.target instanceof Element ? e.target.closest('[data-adv]') : null);
        root.addEventListener('mouseover', (e) => {
            if (!hoverOk.matches) return;
            const t = pick(e);
            if (!t || t === tipFor) return;
            hideTip();
            tipFor = t;
            tipTimer = setTimeout(() => {
                tipTimer = 0;
                if (tipFor && tipFor.isConnected) showTip(tipFor);
            }, 150);
        });
        root.addEventListener('mouseout', (e) => {
            if (tipFor && !tipFor.contains(e.relatedTarget)) hideTip();
        });
        // 點擊（會開對話框）、拖曳 / 縮放地圖、按鍵、視窗失焦：提示都收起來
        ['pointerdown', 'wheel', 'keydown', 'blur'].forEach((n) => window.addEventListener(n, hideTip, true));
    }

    function init(opts) {
        host = opts;
        root = opts.layer;
        root.setAttribute('class', 'advcards');
        defs = el('defs', {}, root);
        gHomes = el('g', { class: 'adv-homes' }, root); // 玩家買的房子（adv-shop.js），在圖釘與卡片底下
        gLeads = el('g', { class: 'adv-leads' }, root);
        gPins = el('g', { class: 'adv-pins' }, root);
        gCards = el('g', { class: 'adv-cards' }, root);
        for (const c of COUNTRIES) buildCard(c);
        initHoverTip();
        // 概況卡、遊戲裡的愛心：點了打開愛心視窗（看下一顆倒數、看廣告補愛心）
        document.addEventListener('click', (e) => {
            if (e.target instanceof Element && e.target.closest('#hpAdv [data-adv-lives],#advgame [data-adv-lives]')) lifeBox();
        });
        renderLives();
        // 商店、明信片收藏、地圖上的房子（adv-shop.js）；要在主角之前，主角的寵物與交通工具圖檔由它提供
        if (window.AdvShop) AdvShop.init({ layer: gHomes });
        // 主角、飛機、GO 按鈕（adv-trip.js）
        if (window.AdvTrip) AdvTrip.init();
        const pick = (e) => e.target.closest('[data-adv]');
        root.addEventListener('click', (e) => {
            const t = pick(e);
            if (t) open(t.dataset.adv);
        });
        root.addEventListener('keydown', (e) => {
            const t = pick(e);
            if (t && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                open(t.dataset.adv);
            }
        });
    }

    function buildCard(c) {
        const label = $t(c.zh);
        // 放不下卡片時的圓形國旗圖釘
        const pin = el('g', { class: 'adv-pin', 'data-adv': c.id, tabindex: 0, role: 'button', 'aria-label': label }, gPins);
        const pclip = el('clipPath', { id: `advpin-${c.id}` }, defs);
        el('circle', { r: 9 }, pclip);
        el('circle', { class: 'ring', r: 11.5 }, pin);
        el('image', { href: flagSrc(c.id), x: -13.5, y: -9, width: 27, height: 18, preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#advpin-${c.id})` }, pin);
        el('circle', { class: 'gloss', r: 9 }, pin);
        show(pin, false);

        const lead = el('g', { class: 'adv-lead' }, gLeads);
        el('line', { class: 'o' }, lead);
        el('line', {}, lead);
        show(lead, false);

        const g = el('g', { class: 'adv-card', 'data-adv': c.id, tabindex: 0, role: 'button', 'aria-label': label }, gCards);
        const clip = el('clipPath', { id: `advclip-${c.id}` }, defs);
        const parts = {
            clipR: el('rect', { rx: 3 }, clip),
            tailO: el('path', { class: 'tail-o' }, g),
            bg: el('rect', { class: 'bg', rx: 7, x: 0.5, y: 0.5 }, g),
            band: el('rect', { class: 'band', rx: 4.5, x: 3, y: 3, fill: c.band }, g),
            pc: el('g', { class: 'pc', 'clip-path': `url(#advclip-${c.id})` }, g),
        };
        parts.pcIn = el('g', {}, parts.pc); // 平移到插畫左上角
        parts.face = el('g', { class: 'face' }, parts.pcIn);
        parts.pcRim = el('rect', { class: 'pc-rim', rx: 3 }, g);
        parts.inner = el('rect', { class: 'inner', rx: 5, x: 3, y: 3 }, g);
        parts.rim = el('rect', { class: 'rim', rx: 7, x: 0.5, y: 0.5 }, g);
        parts.tail = el('path', { class: 'tail' }, g);
        parts.flag = el('image', { class: 'flag', href: flagSrc(c.id), preserveAspectRatio: 'none' }, g);
        parts.flagB = el('rect', { class: 'flag-b', rx: 1.5 }, g);
        parts.nm = el('text', { class: 'cn' }, g);
        parts.nm.textContent = label;
        parts.cntB = el('rect', { class: 'cnt-b', rx: 5 }, g);
        parts.cnt = el('text', { class: 'cnt' }, g);
        show(g, false);
        c.el = g;
        c.parts = parts;
        c.pin = pin;
        c.lead = lead;
        c.faceKey = '';
    }

    // 卡片的尺寸改變（換裝置方向、視窗縮放）時重設幾何
    function sizeCard(c, d) {
        const p = c.parts,
            { w, h, band, pad, pw, ph, py } = d;
        for (const r of [p.bg, p.rim]) {
            setA(r, 'width', w - 1);
            setA(r, 'height', h - 1);
        }
        setA(p.inner, 'width', w - 6);
        setA(p.inner, 'height', h - 6);
        setA(p.band, 'width', w - 6);
        setA(p.band, 'height', band);
        setA(p.clipR, 'x', pad);
        setA(p.clipR, 'y', py);
        setA(p.clipR, 'width', pw);
        setA(p.clipR, 'height', ph);
        setA(p.pcRim, 'x', pad - 0.5);
        setA(p.pcRim, 'y', py - 0.5);
        setA(p.pcRim, 'width', pw + 1);
        setA(p.pcRim, 'height', ph + 1);
        setA(p.pcIn, 'transform', `translate(${pad},${py})`);
        const tail = `M${w / 2 - 7},${h - 1} L${w / 2},${h + 7} L${w / 2 + 7},${h - 1}`;
        setA(p.tail, 'd', tail);
        setA(p.tailO, 'd', tail);
        // 色帶：左國旗、中間國名、右邊明信片收集數
        const fh = band - 9,
            fw = Math.round(fh * 1.5),
            fy = 3 + (band - fh) / 2;
        setA(p.flag, 'x', 9);
        setA(p.flag, 'y', fy);
        setA(p.flag, 'width', fw);
        setA(p.flag, 'height', fh);
        setA(p.flagB, 'x', 9);
        setA(p.flagB, 'y', fy);
        setA(p.flagB, 'width', fw);
        setA(p.flagB, 'height', fh);
        const cw = 34,
            ch = band - 10;
        setA(p.cntB, 'x', w - 8 - cw);
        setA(p.cntB, 'y', 3 + (band - ch) / 2);
        setA(p.cntB, 'width', cw);
        setA(p.cntB, 'height', ch);
        setA(p.cnt, 'x', w - 8 - cw / 2);
        setA(p.cnt, 'y', 3 + band / 2 + 3.6);
        setA(p.nm, 'x', (9 + fw + w - 8 - cw) / 2);
        setA(p.nm, 'y', 3 + band / 2 + 5);
        setA(p.nm, 'font-size', band >= 26 ? 15.5 : 14.5);
        c.faceKey = '';
    }

    // 卡片 body：該國的景點插畫；還沒畫的顯示明信片背面（郵票 + 郵戳 + 繪製中）
    function renderFace(c, d) {
        const key = String(d.pw);
        if (c.faceKey === key) return;
        c.faceKey = key;
        const f = c.parts.face,
            { pw, ph } = d;
        f.textContent = '';
        if (c.art) el('image', { href: `${PC_DIR}${c.art}-s.webp`, width: pw, height: ph, preserveAspectRatio: 'xMidYMid slice' }, f);
        else backFace(f, c, pw, ph);
    }
    function backFace(f, c, pw, ph) {
        el('rect', { class: 'paper', width: pw, height: ph }, f);
        const bh = ph;
        el('line', { class: 'div', x1: pw * 0.54, x2: pw * 0.54, y1: bh * 0.14, y2: bh * 0.86 }, f);
        // 左半：鉛筆 + 繪製中
        const fs = Math.max(10, Math.round(pw * 0.068));
        const pen = el('text', { class: 'pen', x: pw * 0.27, y: bh * 0.46, 'font-size': fs * 2 }, f);
        pen.textContent = '✏️';
        const t = el('text', { class: 'wip', x: pw * 0.27, y: bh * 0.46 + fs * 1.9, 'font-size': fs }, f);
        t.textContent = $t('插畫繪製中');
        // 右半：郵票（國旗）+ 郵戳 + 地址線
        const sw = pw * 0.2,
            sh = sw * 0.78,
            sx = pw * 0.94 - sw,
            sy = bh * 0.12;
        el('rect', { class: 'stamp', x: sx, y: sy, width: sw, height: sh }, f);
        el('image', { href: flagSrc(c.id), x: sx + 2.5, y: sy + 2.5, width: sw - 5, height: sh - 5, preserveAspectRatio: 'xMidYMid slice' }, f);
        const r = sh * 0.48,
            cx = sx - r * 0.35,
            cy = sy + sh * 0.95;
        el('circle', { class: 'mark', cx, cy, r }, f);
        el('circle', { class: 'mark', cx, cy, r: r * 0.7 }, f);
        let wave = '';
        for (let i = 0; i < 3; i++) {
            const y = cy - r * 0.45 + i * r * 0.45,
                x0 = cx - r * 2.6,
                x1 = cx - r * 1.1,
                q = (x1 - x0) / 4;
            wave += `M${x0},${y} q${q / 2},-2.4 ${q},0 t${q},0 t${q},0 t${q},0 `;
        }
        el('path', { class: 'mark', d: wave }, f);
        for (let i = 0; i < 3; i++) {
            const y = bh * (0.6 + i * 0.13);
            el('line', { class: 'addr', x1: pw * 0.6, x2: pw * 0.94, y1: y, y2: y }, f);
        }
    }

    // 候選位置（相對「卡片在國家正上方、尖角指著國家」的偏移），由近到遠
    let offs = [],
        offsKey = '';
    function candidates(d) {
        const key = `${d.w}x${d.h}`;
        if (key === offsKey) return offs;
        offsKey = key;
        offs = [];
        const sx = d.w / 4,
            sy = d.h / 4;
        for (let i = -7; i <= 7; i++) for (let j = -5; j <= 6; j++) offs.push([i * sx, j * sy]);
        offs.sort((a, b) => a[0] ** 2 + 1.3 * a[1] ** 2 - (b[0] ** 2 + 1.3 * b[1] ** 2));
        return offs;
    }
    const hit = (a, b, g = 0) => a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g;
    const inside = (x, y, r, g = 0) => x > r.x - g && x < r.x + r.w + g && y > r.y - g && y < r.y + r.h + g;

    /* 排版（app.js 的 layoutMarkers 每次重排都會呼叫）。回傳卡片與圖釘佔的範圍，讓地圖上的裝飾圖示避開 */
    function layout({ W, H, xy, avoid, visible, mobile, k = 1 }) {
        if (!root) return [];
        show(root, !!visible);
        if (window.AdvTrip) AdvTrip.setVisible(!!visible);
        if (!visible) return [];
        const d = dims(W, mobile);
        const dk = `${d.w}x${d.h}`;
        if (dk !== dimKey) {
            dimKey = dk;
            for (const c of COUNTRIES) sizeCard(c, d);
        }
        // 圖釘大小跟著地圖縮放：k^0.55（比地圖放大得慢，拉近後圖釘不會互相擠在一起），1～2.6 倍；取到小數 2 位，避免縮放時每幀都改樣式
        const ps = Math.round(Math.min(2.6, Math.max(1, Math.pow(k, 0.55))) * 100) / 100;
        const prog = progress();
        const M = 4,
            placed = [],
            segs = [],
            out = [];
        const lineFree = (r, ax, ay) => {
            // 卡片不在正上方時要拉虛線連回國家：線不能太長，也不能從別張卡片底下穿過
            const lx = Math.max(r.x, Math.min(ax, r.x + r.w)),
                ly = Math.max(r.y, Math.min(ay, r.y + r.h));
            if (Math.hypot(ax - lx, ay - ly) > d.h * 0.9) return false;
            for (let i = 1; i < 8; i++) {
                const x = lx + ((ax - lx) * i) / 8,
                    y = ly + ((ay - ly) * i) / 8;
                if (placed.some((q) => inside(x, y, q))) return false;
            }
            return true;
        };
        // 畫面內所有國家的位置：卡片先試著不要蓋住任何一國（strict），真的放不下才只避開已經放好的
        const pts = new Map();
        for (const c of COUNTRIES) {
            const [x, y] = xy(c.lon, c.lat);
            if (x >= 0 && x <= W && y >= 0 && y <= H) pts.set(c, [x, y]);
        }
        const ok = (c, r, ax, ay, base) =>
            r.x >= M &&
            r.y >= M &&
            r.x + r.w <= W - M &&
            r.y + r.h <= H - M &&
            !avoid.some((q) => hit(r, q)) &&
            !placed.some((q) => hit(r, q, 6)) &&
            // 卡片一律不蓋住畫面內任何一國的位置（圖釘要看得到）；放不下就只留圖釘，放大地圖再出現卡片。
            // 離開正上方時也不能蓋住自己的國家（線才連得過去）
            ![...pts].some(([o, [x, y]]) => o !== c && inside(x, y, r, 14)) &&
            !segs.some(([x0, y0, x1, y1]) => [0.2, 0.4, 0.6, 0.8].some((t) => inside(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r))) &&
            (base || (!inside(ax, ay, r, 14) && lineFree(r, ax, ay)));
        const cand = candidates(d);
        for (const c of COUNTRIES) {
            const pt = pts.get(c);
            let r = null,
                base = false;
            const [ax, ay] = pt || [0, 0];
            if (pt && SHOW_CARDS) {
                const bx = ax - d.w / 2,
                    by = ay - d.h - 9;
                const at = (o) => ({ x: bx + o[0], y: by + o[1], w: d.w, h: d.h });
                if (ok(c, at([0, 0]), ax, ay, true)) {
                    r = at([0, 0]);
                    base = true;
                    c.off = [0, 0];
                } else if (c.off && (c.off[0] || c.off[1]) && ok(c, at(c.off), ax, ay, false)) r = at(c.off);
                else
                    for (const o of cand) {
                        const t = at(o);
                        if ((o[0] || o[1]) && ok(c, t, ax, ay, false)) {
                            r = t;
                            c.off = o;
                            break;
                        }
                    }
            }
            c.shown = !!r;
            show(c.el, !!r);
            if (r) {
                placed.push(r);
                out.push(r);
                setA(c.el, 'transform', `translate(${Math.round(r.x)},${Math.round(r.y)})`);
                show(c.parts.tail, base);
                show(c.parts.tailO, base);
                renderFace(c, d);
                const cnt = `${collected(prog, c).length}/${c.spots.length}`;
                if (c.parts.cnt.textContent !== cnt) c.parts.cnt.textContent = cnt;
                // 不在正上方：從卡片最近的邊拉一條線到國家，國家那一端放國旗圖釘（見下方）
                show(c.lead, !base);
                if (!base) {
                    const [lo, line] = c.lead.children;
                    const lx = Math.max(r.x, Math.min(ax, r.x + r.w)),
                        ly = Math.max(r.y, Math.min(ay, r.y + r.h));
                    segs.push([lx, ly, ax, ay]);
                    for (const ln of [lo, line]) {
                        setA(ln, 'x1', Math.round(lx));
                        setA(ln, 'y1', Math.round(ly));
                        setA(ln, 'x2', Math.round(ax));
                        setA(ln, 'y2', Math.round(ay));
                    }
                }
            } else show(c.lead, false);
            // 國旗圖釘：放不下卡片的國家，以及卡片拉線連過來的國家（尖角直接指著國家的就不用）
            c._a0 = pt && !(r && base) ? pt : null;
        }
        // 圖釘不和卡片、介面、其他圖釘重疊；有卡片的國家優先（陣列順序本來就是優先順序）
        const pins = [];
        for (const c of COUNTRIES) {
            const a = c._a0;
            const half = 12 * ps; // 圖釘放大後佔的範圍也跟著大，才不會和卡片、介面、其他圖釘重疊
            const pr = a && { x: a[0] - half, y: a[1] - half, w: half * 2, h: half * 2 };
            const fit = pr && !placed.some((q) => hit(pr, q, 1)) && !avoid.some((q) => hit(pr, q)) && !pins.some((q) => hit(pr, q, 1));
            show(c.pin, !!fit);
            setA(c.pin, 'class', c.shown ? 'adv-pin linked' : 'adv-pin');
            if (fit) {
                if (c.pin._ps !== ps) {
                    c.pin._ps = ps;
                    c.pin.style.setProperty('--ps', ps);
                }
                pins.push(pr);
                out.push(pr);
                setA(c.pin, 'transform', `translate(${Math.round(a[0])},${Math.round(a[1])})`);
            }
        }
        if (window.AdvShop) out.push(...AdvShop.layoutHomes({ xy, W, H, ps }));
        return out;
    }

    /* ---------- 國家對話框 ---------- */
    // cur.i：大圖目前顯示什麼（-1 = 國家插畫，0… = 第幾張景點明信片的預覽）
    let cur = null;
    function heroHtml(c, i) {
        const s = i >= 0 ? c.spots[i] : null,
            src = s ? s.img : c.art;
        // 還沒拿到的明信片：大圖和下方縮圖一樣去色變暗，中間蓋一顆大鎖（國家插畫本身沒有鎖）
        const locked = !!s && !collected(progress(), c).includes(i);
        const face = src ? `<img class="adv-art${locked ? ' lk' : ''}" src="${PC_DIR}${src}.webp" alt="" decoding="async">` : backHtml(c, 'big', s ? '明信片繪製中' : '插畫繪製中');
        const cap = s
            ? `<b>🎴 ${esc(spotName(s))}</b><span>${esc($t('第 {n} 關獎勵', { n: i + 1 }))}</span>`
            : `<b>${esc($t(c.zh))}</b><span>${esc(c.spots.map(spotName).join('・'))}</span>`;
        // 預覽明信片時，左上角給一顆「‹ 國名」按鈕回到國家插畫（原本只能再點一次同一張縮圖，沒有人看得出來）
        const back = s ? `<button class="adv-hero-back" data-adv-act="back" aria-label="${esc($t(c.zh))}">‹ ${esc($t(c.zh))}</button>` : '';
        return `${face}${locked && src ? '<i class="adv-haze" aria-hidden="true"></i>' : ''}${locked ? `<i class="adv-lock" aria-hidden="true">${LOCK_SVG}</i>` : ''}${back}<div class="adv-hero-cap">${cap}</div>`;
    }
    function backHtml(c, size, wip) {
        return (
            `<div class="adv-back ${size}" aria-hidden="true"><div class="l"><span class="pen">✏️</span><span class="wip">${esc($t(wip))}</span></div>` +
            `<div class="r"><span class="stamp"><img src="${flagSrc(c.id)}" alt=""></span><i class="mark"></i><i class="ln"></i><i class="ln"></i><i class="ln"></i></div></div>`
        );
    }
    // 明信片縮圖就是關卡：第 i 張 = 第 i+1 關。已過的（拿到明信片）點了可以重玩、下一關點了可以挑戰，
    // 還沒解鎖的只能預覽；縮圖下面寫難度（星星 + 名稱），每一關難度不同
    const lvOf = (n) => (window.AdvMatch ? AdvMatch.level(n) : { name: '', stars: 1 });
    const topOf = (c, cleared) => Math.min(cleared + 1, c.spots.length); // 現在能玩到第幾關
    function goHtml(n, cleared) {
        const t = n <= cleared ? '重玩 第 {n} 關' : '開始挑戰 第 {n} 關';
        return `<button class="gbtn big-btn adv-go" data-adv-act="go">🧩 ${esc($t(t, { n }))}<span class="adv-rw"><i class="coin"></i>+${stageReward(n).toLocaleString(I18n.intl)}</span></button>`;
    }
    function dialogHtml(c) {
        const p = progress(),
            got = collected(p, c),
            cleared = clearedOf(p, c);
        const album = c.spots
            .map((s, i) => {
                const have = got.includes(i),
                    next = !have && i + 1 === cleared + 1,
                    lv = lvOf(i + 1);
                const thumb = s.img ? `<img src="${PC_DIR}${s.img}-s.webp" alt="" loading="lazy">` : backHtml(c, 'mini', '明信片繪製中');
                const mark = have ? '' : next ? `<i class="nx">🧩 ${esc($t('挑戰'))}</i>` : `<i class="lock">${LOCK_SVG}</i>`;
                return (
                    `<button class="adv-slot${have ? ' got' : ''}${next ? ' next' : ''}${i + 1 === cur.n ? ' sel' : ''}" data-adv-act="spot" data-i="${i}" aria-pressed="false">` +
                    `<span class="th">${thumb}${mark}</span><span class="sn">${esc(spotName(s))}</span>` +
                    `<span class="lv"><b>${'★'.repeat(lv.stars)}</b>${esc($t(lv.name))}</span></button>`
                );
            })
            .join('');
        return (
            `<div class="adv-dlg" style="--band:${c.band}">` +
            `<div class="hd"><img class="adv-flag" src="${flagSrc(c.id)}" alt=""><div><div class="nm">${esc($t(c.zh))}</div>` +
            `<div class="sym">${esc($t('{n} 處景點', { n: c.spots.length }))}</div></div>` +
            `<button class="adv-lives" data-adv-act="lives" data-adv-lives></button>` +
            `<div class="adv-coins" title="${esc($t('村幣'))}"><i class="coin"></i><span>${esc($t('村幣'))}</span><b>${p.coins.toLocaleString(I18n.intl)}</b></div></div>` +
            `<div class="adv-hero">${heroHtml(c, cur.i)}</div>` +
            goHtml(cur.n, cleared) +
            `<div class="adv-sec"><span>🎴 ${esc($t('過關獎勵：明信片收集'))}</span><em>${got.length} / ${c.spots.length}</em></div>` +
            `<div class="adv-album">${album}</div>` +
            `<p class="small">${esc($t('每次挑戰用 1 顆愛心，過關會還給你。'))}</p>` +
            `<p class="small">${esc($t('每過一關可得村幣與一張該國的景點明信片；點已收集的明信片可以重玩那一關賺村幣，越後面的關卡越難、村幣越多。村幣之後可以在全球市場與個股買股票。'))}</p>` +
            `</div>`
        );
    }
    function open(id) {
        const c = byId[id];
        if (!c || !host) return;
        cur = { c, i: -1, n: topOf(c, clearedOf(progress(), c)) }; // n：開始按鈕要玩的關卡（預設下一關，全破了就最後一關）
        if (window.Sfx) Sfx.play('open');
        host.showSheet(dialogHtml(c), 'adv');
        const box = document.querySelector('#sheet .box');
        if (box) box.addEventListener('click', onDialogClick);
        renderLives();
    }
    // 點明信片：大圖換成那張明信片的預覽（再點一次回到國家插畫）；已過 / 下一關的明信片同時把開始按鈕切到那一關（已過的寫「重玩」），
    // 預覽還沒解鎖的、或回到國家插畫時，開始按鈕回到下一關
    function showSpot(i) {
        const c = cur.c,
            cleared = clearedOf(progress(), c),
            top = topOf(c, cleared);
        cur.i = cur.i === i ? -1 : i;
        const n = cur.i >= 0 && cur.i + 1 <= top ? cur.i + 1 : top;
        const box = document.querySelector('#sheet .adv-dlg');
        if (!box) return;
        box.querySelector('.adv-hero').innerHTML = heroHtml(c, cur.i);
        box.querySelectorAll('.adv-slot').forEach((b) => {
            const on = +b.dataset.i === cur.i;
            b.classList.toggle('on', on);
            b.classList.toggle('sel', +b.dataset.i + 1 === n);
            b.setAttribute('aria-pressed', on);
        });
        if (n !== cur.n) {
            cur.n = n;
            box.querySelector('.adv-go').outerHTML = goHtml(n, cleared);
        }
    }
    function onDialogClick(e) {
        const a = e.target.closest('[data-adv-act]');
        if (!a || !cur) return;
        const act = a.dataset.advAct;
        if (act === 'spot') showSpot(+a.dataset.i);
        else if (act === 'back') showSpot(cur.i);
        else if (act === 'lives') lifeBox(); // 目前預覽的那張再切一次 = 回到國家插畫
        else if (act === 'go') {
            if (!needLife(() => onDialogClick(e))) return;
            // 關掉對話框，主角搭飛機飛過去（已經在這一國就直接開始），抵達後自動開始拼拼樂（選中的那一關）
            const id = cur.c.id,
                n = cur.n;
            const sh = document.getElementById('sheet');
            if (sh) sh.hidden = true;
            if (window.AdvTrip) AdvTrip.travelTo(id, n);
            else play(id, null, n);
        }
    }

    /* ---------- 拼拼樂小遊戲（adv-match.js）：第幾關、獎勵在這裡決定，過關後寫進度 ---------- */
    // stage：要玩第幾關（國家對話框選的，可以是已過的關卡）；沒給就玩下一關。還沒解鎖的關卡不能玩
    function play(id, onDone, stage) {
        const c = byId[id];
        if (!c || !window.AdvMatch) return;
        // 開始就扣 1 顆愛心（過關還回來）；沒有愛心就先開補愛心的視窗
        if (!useLife()) {
            lifeBox(() => play(id, onDone, stage));
            return;
        }
        const p = progress(),
            cleared = clearedOf(p, c),
            top = Math.min(cleared + 1, c.spots.length),
            n = stage >= 1 ? Math.min(Math.floor(stage), top) : top,
            first = n > cleared,
            s = c.spots[n - 1];
        let won = null; // 過關後的進度（onWin 存好，關掉時拿來讓村幣飛回主頁）
        AdvMatch.start({
            id: c.id,
            name: $t(c.zh),
            flag: flagSrc(c.id),
            stage: n,
            coins: stageReward(n),
            // 第一次過這關才拿得到明信片：過關畫面會播「主角拍照 → 明信片」的動畫，並顯示這一國收集到第幾張
            card: first
                ? {
                      name: spotName(s),
                      en: s.en,
                      desc: s.desc ? $t(s.desc) : null,
                      img: s.img ? `${PC_DIR}${s.img}.webp` : null,
                      got: collected(p, c).length + 1,
                      total: c.spots.length,
                  }
                : null,
            // 本國還有下一關：過關畫面的主要按鈕「繼續挑戰 第 n+1 關」，不用飛，直接在這一國開下一關
            stay: n < c.spots.length ? { n: n + 1 } : null,
            onStay: () => play(c.id, onDone, n + 1),
            // 過關畫面按「飛往下一國」：和按 GO 一樣，準星隨機選一個還沒全破的國家、主角搭飛機過去再開始
            onNext: window.AdvTrip ? () => AdvTrip.go() : null,
            // 過關畫面按「看明信片收藏」：打開這一國的對話框，大圖直接顯示剛拿到的那張
            onAlbum: () => {
                open(c.id);
                showSpot(n - 1);
            },
            // 過關：進度先存好，主頁的村幣等過關畫面關掉、金幣飛過去再加
            onWin: () => {
                won = grantStage(c.id, n, true);
            },
            onRetry: () => play(id, onDone, n),
            lives: () => lives().n,
            onClose: (ok, from) => {
                const ms = ok && won ? flyCoins(from, won.coins) : 0;
                won = null;
                if (onDone) onDone(ok);
                return ms;
            },
        });
    }
    window.Adventure = {
        init,
        layout,
        open,
        play,
        progress,
        saveProgress,
        cleared: (id) => clearedOf(progress(), byId[id]),
        coins: () => progress().coins,
        lives,
        needLife,
        lifeBox,
        renderLives,
        host: () => host,
        byId,
        flagSrc,
        name: (id) => $t(byId[id].zh),
        countries: COUNTRIES,
        // 明信片收藏（adv-shop.js）共用的小工具
        collected,
        spotName,
        backHtml,
        lockSvg: LOCK_SVG,
        pcDir: PC_DIR,
    };
})();
