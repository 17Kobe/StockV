# 🌏 股市村

可愛遊戲風的世界股市地圖：每個國家一隻 3D 小動物 + 城市旗幟（國旗、指數點數與漲跌），開盤的動物會在國內地形上四處走動，休市的會懶洋洋地散步、停下來就睡覺 💤（系統開啟「減少動態」時也會停止走動）。
版面仿 Google 地圖：地圖上方是可橫向捲動的篩選膠囊。左半（全球 / 亞太 / 美洲 / 歐洲 / 中東非洲）只顯示股票，點區域會依該區市場位置自動放大；右半（🛢️ 商品 / 💵 匯率 / 💹 經濟數據 / 🏦 債券 / 🏛️ 利率 / ⚔️ 地緣）只顯示對應主題的卡片，卡片內的列依重要程度排序（第一列最重要），色帶用第一列的漲跌上紅 / 綠（地緣卡片看狀態），卡片樣式和股市旗幟相同，標題是國家，電腦版放在各自國家附近（空間夠時卡片連字型整體放大，最多 1.7 倍，取「所有卡片都放得下」的最大倍率，見 `app.js` 的 `TOPIC_SCALE_MAX`；卡片離國家太遠時寧可縮小，見 `TOPIC_NEAR`），手機版排成左右兩欄。**經濟數據卡片**不顯示「成長 / 物價 / 就業」分隔標題（`markets.json` 的 `sec` 列仍保留，只用來分組），每個區塊用不同底色（藍 / 琥珀 / 紫 / 青，區塊內不分單雙列，見 `style.css` 的 `.rbg.g0`～`.g3`），字級盡量放大：電腦版上限 `TOPIC_SCALE_MAX_ECON`（2.2 倍）、離國家距離上限 `TOPIC_NEAR_ECON`，手機版上限 1.4 倍並以 iPhone 16（393×852）一頁看完為準；名稱和數值同列放不下時，先縮名稱（最小 8px），再縮數值。央行與白宮的建築圖示、地緣的動畫圖示（休戰的和平鴿、衝突的交擊雙劍）不論哪個篩選都留在地圖上。股市地圖的任何篩選，地圖上都會演出三則地緣新聞的動畫（`site/geoscenes.js`），動畫隨卡片的 `tone`（`ok` 緩和 / `warn` 緊張 / `bad` 衝突）改變：美伊衝突是油輪沿波斯灣、荷莫茲海峽、紅海航道行駛，局勢緊張時船變少變慢、船身變色，衝突時在海峽前排隊停下、偶爾放行，並遭飛彈攻擊起火；俄烏戰爭是雙方無人機飛向油庫、命中後爆炸起火冒煙，停火時改成白旗；美中貿易是貨櫃船經過收費站繳關稅，休戰時柵欄大多抬起、只收一點，升高時停很久、收很多。航線都是經緯度折線（已用 50m 陸地資料驗證不穿過陸地）。網址加上 `#fx`、`#geo`、`#asia` 這類片段可以直接開在指定篩選。最左側是直式圖層列（手機版在底部），主選單共四項：🎲 冒險、📈 全球市場（目前的指數地圖）、📊 個股（自選股，見下方「個股」）、⚖️ 資產負債；資產負債先放好位置，標示「即將」。旅遊地圖已拆成獨立專案 `Mapverse-Travel`（與本專案同層的資料夾）。

股市地圖的台灣島上蓋著台股市值前十大公司的建築（`site/corps.js`）：縮小時前 3 大（台積電、聯發科、台達電）合成一座小城市；放大到台灣夠大時，10 棟建築各自蓋在公司總部所在地並掛上招牌。建築跟著台股加權指數變化：上漲亮燈、下跌變暗，漲超過 2% 放煙火，跌超過 2% 烏雲打雷下雨。建築造型參考模擬城市 4 封面（細長玻璃高樓、層層退縮、斜切或尖頂樓冠、塔吊、停機坪），各公司商標直接嵌在大樓正面上方（商標圖在 `site/corp-logos.js`，沒有商標圖時顯示公司名稱）。市值與總部資料的備用值寫在 `corps.js` 的 `CORPS`；市值與名次平常由 iKDx-realtime 的 `tw-top.json` 每天自動更新。

開啟網頁時預設顯示「全球」。依開盤時間自動選區域（台股開盤選亞太、美股開盤選美洲，其餘看開盤中最重要的市場）的邏輯還在，預設關閉：把 `app.js` 的 `AUTO_REGION_DEFAULT` 改成 `true`，或網址加 `?auto=1`（`?auto=0` 強制關閉），或在瀏覽器 console 執行 `localStorage.setItem('autoRegion', 'true')` 就會啟用。網址加 `#asia` 這類片段仍可直接開在指定篩選。

**全部免費**：Cloudflare Pages 託管網頁，行情資料由 [iKDx-realtime](https://github.com/kobe-cht/iKDx-realtime) 統一抓取並發佈（Yahoo Finance、CNBC、證交所等來源，多來源備援），本專案沒有伺服器、沒有爬蟲、沒有 API key。

## 個股（自選股，從 iKDx 移植）

左側圖層列的「📊 個股」是 iKDx 自選股的原生版（不用 Vant / Vue，純 ES module + Web Worker + IndexedDB，程式在 `site/picks/`）。目標是之後把 iKDx 的個股、價差股利、資產負債都移過來，最後停用 iKDx。

- **背景**：沿用全球市場的地形圖（地色、樹、雪地），視角和全球市場的「全球」篩選相同（`app.js` 的 `PICKS_REGION`），動物、國界、海浪、北極光、雲與天氣特效、地緣動畫都和冒險一樣照常顯示，只收起旗幟卡片（`app.js` 的 `gameMode`）、概況卡、篩選列與骰子（`style.css` 的 `#stage.layer-picks`）。背景地圖可以左右拖曳（手機滑動、電腦壓住滑鼠左右拖）：`#picks` 的空白處不吃指標事件（`picks.css` 開頭），只有卡片、列表、篩選列、按鈕接收；個股圖層只能平移，滾輪、雙擊、雙指縮放都關掉（`app.js` 的 `zoomB.filter`）。網址加 `#picks` 可直接開在個股。
- **手機**：一列一張卡片（外框是全球市場國家卡片的金色雙線框，左側色帶看漲跌），左邊是名稱 / 代號 / 股價 / 漲跌 / 日期與損益條，右邊預設是週 KD 圖，每張圖左側都有 EPS、本益比、ROE、殖利率四個標籤。**整列右滑**露出「交易記錄、策略、刪除、更多」，**在圖上左滑**依序切換 KD → RSI → K 線（每支股票各自記住）。右下角黃色泡泡「股票」開啟搜尋新增。**內容往下捲（看下面的資料）時底部導覽列會滑出畫面收起，往上捲再滑回來**（個股與資產負債，仿 Facebook App；`site/picks/rail-hide.js` 偵測捲動方向，導覽列在這兩個圖層改成浮在內容上，見 `style.css` 的 `data-layer` 規則；黃色泡泡會跟著上下移動，回到最上面一定會顯示導覽列）。
- **電腦**：卡片像監視器牆一樣**由上而下、再由左而右**排列（列數依畫面高度自動計算，放不下時橫向捲動，滾輪上下會變成左右），「交易 / 策略 / 刪除 / 更多」與 KD / RSI / K線 切換改成卡片上方的按鈕；左上角是仿 Google 地圖的搜尋框。
- **訊號回顧**：自選、價差、股利分頁的最右側（卡片 / 列表 / 更新的右邊）有一顆金色細框、電波圖示的圓鈕，和旁邊會「選中」變金色實心的切換鈕有點區別——它是點了就跳出對話框的動作鈕，沒有選中狀態。點開看**上週與本週哪些股票出現買賣訊號**（買 / 賣 / 準買 / 準賣…，不含「取消」）：觀察看自選清單全部、價差只看有買進記錄的持股（含 0 股）、股利看領過或預期會領股利的股票；列出至少一週有訊號的股票，頂端統計買 / 賣 / 準的檔數，點股票開個股詳情、點徽章看觸發條件。本週 = 目前的訊號；上週 = 上週最後一個交易日（週一～週日算一週，美股週五收盤在台灣是週六）收盤當下的訊號，由 `calc-weekly-policy-worker.js` 的 `calcSignalAsOf` 把日線與週線指標切到上週日為止、再跑同一套策略回推（週 KD / RSI 只往後遞推，不會看到未來），不寫入資料庫；程式在 `site/picks/signal-review.js`。電腦版（≥1000px）上週 / 本週統計並排，名單排成小卡（每張卡有「上週 / 本週」小標），由上而下、再由左而右排成多欄，欄與欄之間有分隔線。名單分成幾個獨立的欄，每欄自帶「股票 / 上週 / 本週」表頭；欄數由總檔數與視窗大小決定（先算一欄放得下幾列，再決定幾欄，所以矮而寬的視窗是少欄多列），開啟時算一次就固定，上週訊號陸續回來也不會跳動，只有縮放視窗才重算；對話框寬度跟著欄數縮放（`signal-review.js` 的 `layout()`）；1440×900 以上 35 檔一個畫面看完，手機維持單欄列表。某檔的股價歷史還沒算好（剛載入 / 新增 / 重建清單、正在更新）時不算錯誤：該檔上週欄顯示「…」並在對話框上方註明「N 檔股價資料更新中」，更新完自動補上；真的失敗（更新出錯、沒有資料也沒在更新）才列出原因與股票名稱。
- **篩選列**：「個股 / 價差 / 股利」與「卡片 / 列表」都會標示目前選的是哪一個。列表仿 iKDx 的 WatchList 表格，可點表頭排序；「價差」「股利」目前只放了說明，之後只做列表模式（選到時卡片 / 列表切換會收起來）。電腦版搜尋結果浮在卡片上方，不會把卡片往下推。
- **設定**（左側 / 手機底部的 ⚙️）：由上而下是會員卡（登入、方案比較）、身份切換、外觀（亮暗模式、漲跌顏色、動畫，每列左邊標題、右邊二選一的分段按鈕）、語言、關於（時區、資料來源與授權）。**亮 / 暗模式**存在 localStorage 的 `theme`，結果寫在 `<html data-theme>` 讓各圖層共用（目前個股頁有亮暗兩套 iKDx 配色，全球市場的亮色版之後再做）；漲跌顏色跟著設定裡的「紅漲綠跌 / 綠漲紅跌」。
- **對話框**：交易記錄（買進 / 先進先出賣出 / 賣出記錄）、策略（操作方式、買賣條件、賣出比例、回測統計）、刪除、更多（備註、排序、重新計算、匯出 JSON）、點訊號徽章看觸發條件、點圖看指標數值。
- **個股詳情頁**（點卡片上的股票名稱或列表的一列，`site/picks/detail.js`）：仿 iKDx 的個股頁。上方是股價、漲跌、布林情境（帶寬收縮 / 上軌走廊 / 觸碰下軌 / 站穩中軌 / 跌破中軌）與 W底 / M頭 徽章、開高低收量；接著是週 K 線技術圖（K 線 + 布林通道 + MA20 / MA60 + 成交量 + KD + RSI + 策略買賣點，點一下看那一週的數值、拖曳平移、雙指或滾輪縮放，手機預設 52 週、電腦 156 週）；下方分頁：持倉明細（波段分析：近 6 年最大跌幅、ZigZag 10% 的此波漲 / 跌幅、最近買進位置，以及持股與交易明細）、策略回測、未來展望（`outlook.json`，只有部分熱門個股有）、EPS、本益比（河流圖）、ROE、殖利率、季節性（近 5 年 + 今年的年初至今走勢與各月份勝率）。手機是全螢幕頁面（返回鍵 / 上一頁會關閉），電腦是放大的視窗，分頁內容改成多欄。演算法在 `site/picks/analysis.js`，都照 iKDx 原本的公式。- **從 iKDx 移植的對話框**（`site/picks/views/`）：交易記錄（設定成本，`trade.js`）、投資策略（`policy.js`，含即時試算與最佳策略搜尋）、策略回測（點「存 / 半 / 差」，`policy-result.js`）、持倉明細（點損益條，`holding.js`）、EPS（`eps.js`）、本益比河流圖（`pe.js`）、ROE（`roe.js`）、殖利率（`dividend.js`）都是照 iKDx 原本手機版的版面、文字、配色與 Chart.js 圖表逐一移植（Vant 元件改成原生 HTML）。每個檔案輸出 `open(id)`（開成視窗）與 `mount(容器, id)`（嵌在個股詳情頁的分頁，不畫標題列），兩者同一份程式；共用外殼在 `views/shell.js`：手機照 iKDx（置中 Dialog / 底部 ActionSheet），電腦（≥900px）放大成置中視窗，內容區是 CSS container，各畫面用 `@container ikx (min-width:720px)` 自動改成多欄、圖表並排與加高。iKDx 的主題變數與 dialog-common 樣式轉成 `views/ikdx-base.css`；Chart.js 4.5.1 與 datalabels 放在 `vendor/`，第一次開對話框才載入（`libs/chart-lib.js`，含 dayjs 時間軸轉接器）。EPS 表格的手動修改存在 localStorage（`ikx-eps-edits:<代碼>`）。- **計算**：直接沿用 iKDx 的 Worker（`site/picks/workers/`：`calc-weekly-policy-worker.js` 週線 KD / RSI / 布林 / 策略訊號與回測、`calc-trade-worker.js` 持股損益、`calc-stats-worker.js` 基本面指標），只改了 import 路徑；dayjs 用 `site/picks/vendor/` 下 jsDelivr 打包好的 ES module，IndexedDB 是自寫的 `libs/idb-lib.js`（資料庫 `stockv-picks`：`stock-info` 自選清單、`stock-data` 股價與週線指標、`meta` 快取與資產負債 / 預算）。**身份切換**（設定最上方，`site/profiles.js`）：每個身份一個獨立的資料庫（預設身份就是原本的 `stockv-picks`，其它是 `stockv-picks@<id>`），自選股、交易記錄、資產負債、預算各自分開；介面偏好與 EPS 手動修正所有身份共用。切換時依序關閉個股的對話框 / 分頁（讓它們送出未存的修改）、把延遲存檔寫出去、等 IndexedDB 的寫入全部完成，任何一步失敗就取消切換，最後才重新載入頁面——一個頁面只屬於一個身份，舊身份的計時器或 Worker 結果不可能寫進新身份。第一次載入要把整份日線歷史算一遍（每支約數秒到數十秒），之後只抓新的日線做增量計算。第一次使用會載入 iKDx 的範例清單（`site/picks/default_stock_list.json`）。
- **資料**：歷史日線、基本面、股票清單讀 iKDx-realtime 的 `data/<代碼>/all.json`、`eps.json`、`roe.json`、`dividend.json`、`index.json` 等；iKDx-realtime 還沒有這些檔案時自動改讀 `https://ikdx.pages.dev/data/`（以讀得到 `index.json` 的來源為準，見 `site/picks/data.js`）。盤中的即時價讀 iKDx-realtime 的 `data/<代碼>/realtime.json`，開盤中每分鐘更新一次。
- **登入與 Pro 會員**（設定最上方的會員卡，`site/auth.js`）：用 Google 登入（Google Identity Services），後端沿用 iKDx 的 Cloudflare Worker `ikdx-auth-worker`（`cloudflare-auth-worker/`，在 iKDx 儲存庫）：`POST /auth/google` 換成 7 天的 JWT，之後載入頁面 / 切回分頁時若距上次超過 1 小時就打 `/auth/refresh` 延長效期並取回最新會員等級（帳號被刪除會自動登出）。登入狀態存在 localStorage（`stockv.auth.*`），所有身份共用。**免費版與訪客自選股最多 3 檔**（只算清單上看得到的，隱藏的 USD / TAIEX 等系統股票不算；已經超過的不會被刪，只是不能再加），Pro（`tier: 'paid'` 且未到期）不限，檢查在 `picks/store.js` 的 `add`，滿了會跳出升級說明並帶到設定。Pro 目前由管理員在後台開通（還沒有線上付款）。第一版不登錄裝置（不送 deviceId），裝置數上限與裝置管理之後和雲端同步一起做。**要讓 Google 登入能用，得在 Google Cloud Console 把網站網域（例如 `https://<專案名>.pages.dev`、本機的 `http://localhost:8000`）加進 OAuth 用戶端 ID 的「已授權的 JavaScript 來源」**，用戶端 ID 寫在 `auth.js` 的 `CLIENT_ID`（和 iKDx 同一組）；後端網址可用 `window.STOCKV_AUTH_API` 覆寫。
- **管理後台**（`site/admin.html` + `admin.js`，對應 iKDx 的 `#/admin`）：開發者帳號登入後設定的會員卡會多一顆「管理後台」，也可以直接開 `/admin.html`。用 Worker secret 的管理員帳密（`ADMIN_USERNAME` / `ADMIN_PASSWORD`）登入；可以看所有使用者（線上狀態、Pro、到期日、裝置）、搜尋、只看 Pro、用 Email 預先開通 Pro（對方之後用同一個 Google 帳號登入就沿用）、編輯名稱 / 描述 / Pro 與到期日（含 +1 個月 / +3 個月 / +6 個月 / +1 年）、刪除帳號，以及回覆 iKDx 的意見回饋。
- **還沒移過來**：最佳策略搜尋、雲端同步與裝置管理、拖曳排序（目前用「更多」裡的上移 / 下移）、iKDx 其它頁面的詳細圖表對話框（本益比河流圖、季節性、展望等）。
## 資料從哪來

本專案**只有前端**。網頁載入時直接讀 iKDx-realtime 發佈的檔案（網址在 `site/app.js` 的 `DATA_BASE`，預設 `https://ikdx-realtime.pages.dev/data/world/`，已開放 CORS）：

| 檔案           | 內容                                                       | 用在                         |
| -------------- | ---------------------------------------------------------- | ---------------------------- |
| `quotes.json`  | `markets.json` 所有代碼的報價（指數、商品、匯率、加密貨幣、公債殖利率） | 旗幟、主題卡片、概況卡       |
| `tw-top.json`  | 台股市值排行（證交所，收盤價 × 已發行股數）               | 台灣島上的前十大公司建築     |
| `fng.json`     | CNN 貪婪與恐慌指數（0～100、分級、前一日 / 一週 / 一個月 / 一年前的值） | 概況卡的情緒條               |

抓取由 iKDx-realtime 的 `fetch-world-realtime.yml` 負責（cloudflare-cron-worker 平日每 10 分鐘、週末每小時觸發），每個代碼依序嘗試多個來源，細節見該專案的 README。連不上資料來源時，股市頁顯示隨機的「演示資料」，台股建築沿用 `corps.js` 內建的市值。

## 部署步驟（Cloudflare Pages，約 5 分鐘）

1. Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**，選這個儲存庫（`17Kobe/StockV`）。
2. Production branch：`main`；Framework preset：`None`；Build command：**`npm run build`**；**Build output directory：`dist`**。
   （正式站要經過建置流程壓縮、去註解、加網域鎖，所以輸出目錄是 `dist` 不是 `site`，見下方「版權與防盜」。）
3. **Save and Deploy**，完成後開啟 `https://<專案名>.pages.dev/`，手機用「新增到主螢幕」就像 App。

之後每次 push 到 `main` 都會自動重新部署。行情是網頁直接向 iKDx-realtime 讀取，**不需要**重新部署就會更新。

> 本機開發預覽（Windows）：直接雙擊 `start_local.bat`，或執行 `python scripts/serve_local.py`，開啟 `http://localhost:8000/`。這是直接開**原始碼 `site/`**（完整註解、原始變數名、無網域鎖），除錯照舊、不受建置流程影響。不能直接雙擊 `index.html`，瀏覽器的 CORS 限制會擋掉 `markets.json`。
>
> 要在本機檢查正式站的壓縮結果：`npm run build` 後 `cd dist && python3 -m http.server 8000`（`dist/` 已含網域鎖，但 `localhost` 在放行清單內，仍可開啟）。
>
> 本地預覽（手動）：`cd site && python3 -m http.server 8000`。連不上行情來源時會顯示隨機的「演示資料」。
>
> 嵌入模式：網址加上 `?embed=1`（例如 `https://<專案名>.pages.dev/?embed=1`）只會顯示股市地圖，隱藏上方的概況卡（CNN 貪婪與恐慌指數、更新時間）與圖層列，適合用 `<iframe>` 嵌進其它網站（例如 iKDx 的「探索」分頁）。不加參數時一切照舊。

## 檔案結構

```
site/
  index.html  style.css  app.js   前端（d3 + SVG，無需構建）
  auth.js                         登入與 Pro 會員（Google 登入、自選股上限）
  admin.html  admin.js  admin.css 管理後台（使用者 / Pro 會員、意見回饋）
  markets.json                    所有市場 / 指數 / 商品的設定（改這個就能增刪）
  corps.js  corp-logos.js         台灣島上的前十大公司建築與商標
  natives.js                      各國原住民小人（依主要指數漲跌歡呼 / 沮喪，目前只有台灣）
  picks/                          個股（自選股）圖層：ui.js 主程式、store.js 狀態與計算流程、data.js 資料來源、
                                  charts.js 週線圖、dialogs.js 對話框、workers/ iKDx 的計算 Worker、libs/ vendor/ 共用函式庫
scripts/serve_local.py            本機預覽伺服器（8000 埠被占用時自動改用下一個埠）
```

## 常用修改

- **增刪指數**：編輯 `site/markets.json`。`type: "map"` 會出現在地圖上（要給經緯度、時區、交易時段）；`type: "bar"` 是商品、債券、匯率這類只抓行情、不上地圖的代碼，由 `topics` 的卡片引用；`type: "sub"` 是同一國家的其他指數（`of` 填主指數代碼、`abbr` 填旗幟上的短名），例如美國的那斯達克、道瓊、費城半導體，中國的深證成指、滬深300、創業板，台灣的櫃買，日本的 TOPIX，韓國的 KOSDAQ，香港的恆生科技。空間夠時旗幟會整張列出所有指數（電腦版畫面夠大時，旗幟連字型整體放大，最多 1.5 倍，且不能讓任何國家變成輪播、迷你或消失，見 `DESK_SCALE_MAX`；全球檢視很擠，上限 1.2 倍並容許最多 2 個國家退成迷你版，見 `DESK_SCALE_ALL`），不夠時每 4 秒輪播一個（右上角小圓點表示第幾個），點開卡片可用分頁切換。`s` 是 Yahoo Finance 的 symbol（Yahoo 沒有的指數與殖利率，其資料來源在 iKDx-realtime 設定）。**新增代碼後要到 iKDx-realtime 執行 `npm run sync-world`，補上該代碼的抓取來源再 push，否則網頁抓不到報價。**
- **台灣旗幟的市值前十大公司**：股市地圖放大到縮放倍率 ≥ 3（`app.js` 的 `EXTRA_K`，可在 `markets.json` 該指數加 `extraK` 覆蓋）時，台灣整張列出的旗幟會在加權 / 櫃買下面多一條藍綠色分隔標題「台股市值前十大」，接著列出十家公司的名次、名稱、股價與漲跌幅（資料來自 `tw-top.json`，超過 2% 一樣有醒目底色）。這個行為由 `markets.json` 的 `"extra": "corps"` 開啟，目前只有 `^TWII`。**電腦版點「亞太」「美洲」「歐洲」時不用放大**，該區有十大市值資料的國家（亞太：中日韓台印港；美洲：美加；歐洲：英德法）旗幟直接列出十大公司（`app.js` 的 `REGION_TOPS`）。公司名稱用較大的字級（`CORP_FS`），旗幟較寬（`LIST_W`）；國家旁邊擠不下時，電腦版會沿畫面找最近的空位，旗幟離國家太遠就畫一條虛線連回該國的動物。
- **台股前十大建築**：市值與名次由 `tw-top.json` 每天自動更新，名次變動時建築上的名次、大小自動跟著變，掉出前十的公司建築會收起來。排行中出現還沒設計過建築的公司時，只會列在詳情卡的清單；要幫它蓋建築，在 `site/corps.js` 的 `CORPS` 加一筆（代碼、名稱、總部經緯度與地址、品牌色、`kind`），並在 `ART` 加對應的造型。
- **主題卡片**：`site/markets.json` 的 `topics` 每一筆是一張卡片：`cat` 是篩選（`commodity` / `bond` / `rate` / `fx` / `geo` / `econ`），`short` 與 `flag` 是標題的國家，`lon` / `lat` 是放置的位置，`rows` 是列。有行情的列填 `s`（對應 `items` 的代碼）與 `l`（名稱），債券加 `"k": "y"`（以 bp 顯示變動），`calc` 可算兩個代碼的差（例如 10Y-2Y 利差）；手動維護的列填 `l` 與 `v`（數值），可加 `d`（和前期的差）、`tone`（`ok` / `warn` / `bad` 決定顏色），純文字說明用 `note`；`stamp` 是標題右側的資料期間。**經濟數據與六家央行利率是自動更新的**：列填 `e`（`econ.json` 的指標代碼，例如 `US_RATE`）與 `f`（顯示格式：`pct` / `idx` / `k` / `claims` / `amt` / `light` / `rate`），數值、前期與統計期間都來自 iKDx-realtime 的 `econ.json`，卡片標題右側的期間也取自它；`econ.json` 讀不到時顯示「--」（少數經濟數據列另有 `v` / `d` 備用值）。**地緣、白宮，以及聯準會卡片的「12月升息機率」是手動整理的，不會自動更新**，需要時直接改這裡。 **國界只畫有卡片的國家**：股票篩選（全球 / 亞太 / 美洲 / 歐洲 / 中東非洲）一律畫所有有股市的國家，主題篩選只畫該篩選所有卡片的國家；每個國家是光暈、亮色主線、中央白色細線三層。全球十大市值國家（`items` 有 `g10` 的市場）國界用紅色，其他用綠色，與漲跌無關。卡片的國家預設用 `flag` 找同一面國旗的股市國家；一張卡片對應多個或沒有股市的國家（歐元區、美伊衝突、俄烏戰爭、美中貿易）時，在卡片加 `countries`（ISO 3166 數字代碼陣列，例如 `[156, 840]`）。`landmarks` 是永遠留在地圖上的圖示（央行、白宮、地緣動畫），`card` 指向點擊後要開啟的卡片。
- **換動物**：改 `a` 欄位的 emoji。地圖上的 3D 動物圖放在 `site/assets/animals/`，對照表在 `app.js` 的 `ANIMALS`（含面向、走路方式）；沒有對應圖檔的 emoji 會直接顯示 emoji。國旗圖在 `site/assets/flags/`，依 `flag` 欄位自動對應。
- **小角色（海洋生物、船、各地人物）**：在 `app.js` 的 `CRITTERS` 加一筆，填圖檔、經緯度和動作 `mode`（`wander` 走動、`swim` 游、`whale` 噴水、`dolphin` 跳出水面、`boat` 划船、`surf` 衝浪、`ski` 滑雪、`chase` 追逐、`fin` 只露背鰭、拖著水痕在海面巡游（美國西海岸外海的大白鯊）、`flyfish` 飛魚（蘭嶼外海）、`still` 不動）。填 `deco: true` 的小角色（四川貓熊、俄羅斯棕熊、飛魚、大白鯊）可以和市場動物重疊，只有旗幟、卡片、介面擋到才收起來；這幾隻的圖是自繪 SVG（`assets/critters/panda.svg`、`brown-bear.svg`、`flying-fish.svg`），大白鯊的背鰭是 `critters/shark-fin.svg`。圖放在 `site/assets/critters/`（Fluent 3D）或 `site/assets/people/`（自繪 SVG：因紐特人、冰屋、維京長船）。會擋到市場旗幟時自動隱藏。
- **原住民小人（目前只有台灣）**：`site/natives.js`。該國主要指數（`market`）漲（≥ +0.15%）時，小人左右手交替高舉歡呼並原地蹦跳；跌（≤ −0.15%）時低頭哭泣、頭上下雨；平盤時散步、偶爾揮手、眨眼。漲跌超過 2% 時歡呼會撒彩帶、哭泣會打雷；休市時動作放慢；動畫關閉或系統要求減少動態時只擺一個靜態姿勢。要推廣到其他國家，在 `Natives.FOLK` 加幾筆（`market` 填該國主指數代碼、`lon`/`lat` 是位置、`ox`/`oy` 是組內的相對位置、`look` 選 `LOOKS` 的外觀或自訂顏色與頭飾），服飾請以該族群真實的傳統色彩與織紋為靈感，保持友善、不要刻板化。小人會自動避開旗幟，國家附近沒有空位時（例如手機版的雙欄旗幟）會移到畫面上最近的空地，並用虛線連回國家。
- **雲**：用 canvas 即時畫在 `#clouds`，固定在經緯度上，跟著地圖移動與左右循環，並隨西風慢慢往東飄。數量、風速在 `app.js` 的 `CLOUD_N`、`CLOUD_WIND`。關閉動畫或系統開啟「減少動態效果」時，雲和小角色都會停住。
- **紅漲綠跌 / 綠漲紅跌**：圖層列最下方的 ⚙️ 設定切換（預設紅漲綠跌）。
- **上帝視角的災難（股市地圖）**：在地圖上按右鍵（手機長按，或右下角的災難按鈕）選災難，預設「下雨」；選好後左鍵點地圖空白處就在那裡降下災難（點動物 / 旗幟仍是開詳情卡）。有下雨、冰雹、颱風、地震、海嘯、龍捲風、火山爆發、瘋狗浪、森林大火。效果畫在 `#fx` canvas、錨定經緯度跟著地圖移動，程式在 `site/disasters.js`：新增災難就在 `TYPES` 加一筆（icon、label、秒數），再到 `FX` 寫 `make`（產生粒子）與 `draw`（每幀畫）。`Disasters.active()` 可取得目前的災難，之後讓角色躲災難用。股市地圖的雙擊不再放大。
- **新增圖層**：在 `app.js` 的 `LAYERS` 加一筆（icon、label），完成後把 `ready` 設成 `true`。
- **區域縮放**：`app.js` 的 `REGION_MIN_K` 是區域檢視的最低放大倍率；整區放不下時，權重小的市場會留在畫面外，拖曳即可看到。
- **抓取頻率 / 來源**：在 iKDx-realtime 設定（cloudflare-cron-worker 的排程、`world_markets.json` 的來源順序），本專案不用動。

## 要知道的限制

- **遊戲風地形**（`site/terrain.js`）由瀏覽器即時繪製：AWS Terrain Tiles 的高度資料負責陸海、海深與山體光影，Esri 衛星影像只用來判斷沙漠 / 草原 / 森林 / 雪地，再套上遊戲調色盤；山脈以岩石色 + 雪線 + 光影直接畫在地表，並擺放手繪的樹與沙丘。需連網；右下角的資料來源標示請保留，商業用途請先確認 Esri 授權。
- **圖檔來源**：3D 動物與小角色（`assets/animals/`、`assets/critters/`）來自 [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji)（MIT 授權），`assets/people/` 是本專案自繪，國旗來自 [flagcdn.com](https://flagcdn.com)；都已下載到 `site/assets/`，本地執行不用再連這兩個網站。

- **不是真正的實時**：免費資料本來就約延遲 15 分鐘；GitHub Actions 的觸發也可能晚幾分鐘。想要秒級跳動需要付費資料來源 + WebSocket，不在免費範圍。
- **來源是非官方介面**（Yahoo、CNBC），偶爾限流或改版。每個代碼有多個來源備援，全部失敗才會沿用上一版並標 ⚠️。智利指數用 Yahoo 的 MSCI IPSA（`MXIPSAPC.SN`），點數與 S&P CLX IPSA 不同。
- **假日**：開盤狀態按常規時段推算；遇到假日，資料 3 小時沒更新就會自動顯示休市。
- 僅供娛樂參考，不構成投資建議。

## 版權與防盜

- **版權**：程式碼、圖示與文字都保留一切權利（`LICENSE`），禁止複製、改作與用於 AI 訓練；第三方素材依原授權。
- **擋 AI 爬蟲**：`site/robots.txt` 禁止 GPTBot、ClaudeBot、CCBot、Google-Extended 等 AI 爬蟲抓全站，一般搜尋引擎照常收錄（只擋 `admin.html`）。`index.html` 的 `<meta name="robots" content="noai, noimageai">`、`tdm-reservation`，以及 `site/_headers` 的 `X-Robots-Tag`、`tdm-reservation` 也做同樣聲明。這些只對守規矩的爬蟲有效，要硬擋請在 Cloudflare 後台開啟「Block AI bots」。
- **禁止被別人嵌入**：`site/_headers` 的 `frame-ancestors` 只允許自己與 iKDx（`ikdx.pages.dev`、預覽部署、本機、Tauri App）用 iframe 嵌入；`admin.html` 完全禁止嵌入。iKDx 換網域時要同步改這裡，不然「探索」分頁會變空白。
- **作品指紋**：每個自寫的 JS 檔第一行都有版權註解與 Work ID `SV-c7ee8831b022`（`index.html`、`LICENSE` 也有）。在 Google / GitHub 搜尋這組字串就能找到整份複製的網站。新增 JS 檔時請一起加上這行。
- **正式站建置（壓縮、去註解）**：`npm run build`（`scripts/build.mjs`）把 `site/` 複製到 `dist/` 並處理：JS 用 terser 壓縮、清掉所有註解（保留 `/*!` 版權行）、不產生 source map；CSS 用 clean-css 壓縮；HTML 去註解。只改名「函式內的區域變數」（`mangle.toplevel:false`），全域名稱、模組 export、動態 import 字串路徑、Worker 檔名全部保留，行為不變；`vendor/` 的第三方函式庫原樣不動。**原始碼 `site/` 與本機開發完全不處理，除錯照舊。** 部署時 Cloudflare 的 Build output directory 要設成 `dist`（見「部署步驟」）。
- **網域鎖**：`scripts/domain-guard.js` 只在 `dist/` 建置時注入到每頁 `<head>` 最前面（`site/` 原始碼不含它）。非清單內的網域開啟時會顯示版權聲明並停止執行，防止整包複製去別的網域部署。放行清單在 `domain-guard.js` 的 `ALLOW`（`stockv.pages.dev`、`ikdx.pages.dev`、`localhost`、`127.0.0.1`；Cloudflare 預覽子網域會自動符合）。**換自訂網域時務必把新網域加進 `ALLOW`，否則正式站會被自己擋成空白。** 注意：有心人仍可自行移除這段，它只擋得住「原封不動複製」，擋不住修改過的盜用。
