const C=[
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
            noShadow: true,
            axisDeg: 30, // 船身素材本身就畫成斜的（不會轉向、不會翻面），只能沿著這條線前後移動，尾流方向才會跟船身一致
        },
        { src: 'critters/tatara-yami.svg', lon: -146, lat: 14, mode: 'boat', face: 'F', iso: 'vehicle', sea: true, noShadow: true, axisDeg: 30 },
        { src: 'critters/tatara-yami.svg', lon: 163, lat: 7, mode: 'boat', face: 'F', iso: 'vehicle', sea: true, noShadow: true, axisDeg: 30 },
        { src: 'critters/tatara-yami.svg', lon: 56, lat: -14, mode: 'boat', face: 'F', iso: 'vehicle', sea: true, noShadow: true, axisDeg: 30 },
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
        { src: 'critters/titanic.svg', lon: -49.9, lat: 41.7, mode: 'still', face: 'F', iso: 'vehicle', isoK: 1.6, sea: true, deco: true }, // isoK 從 1.3 再調到 1.6 放大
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
            sea: true,
            deco: true,
            landmark: true,
        }, // 大堡礁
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
        }, // 中國：杭州西湖三潭印月（isoK 0.7 縮小）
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
    ];console.log(JSON.stringify(C.map(d=>({s:d.src,iso:d.iso,sea:!!d.sea,ns:!!d.noShadow,mode:d.mode,face:d.face,ax:d.axisDeg,rail:!!d.rail}))))