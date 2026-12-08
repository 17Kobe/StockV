# StockV 多語系：把寫死的繁中介面字串包成 t() 並翻譯

專案：`D:\Code\Other\StockV\site`（純靜態網站，ES module，無打包）。機制請先讀 `site/i18n.js` 開頭的註解（10 秒）：
**以「繁體中文原文」當 key**：`t('商品')` → 目前語言的譯文；含變數用 `{名稱}` 占位符：`t('還差 {n}', { n: 3 })`。字典在 `site/i18n/{en,ja,ko,zh-CN}.js`（**你不要改這些檔**，由我統一合併）。
`picks/` 底下的檔案用 `import { t } from './util.js'`（views/ 底下是 `'../util.js'`）；`app.js` 用 `$t`（已定義）。

## 你的任務（只改你被指派的檔案）
1. 找出你負責檔案裡**使用者看得到**的中文字串，用 `t()` 包起來。找法：`node D:/Code/Other/StockV/.tmp_work/find_hardcoded.cjs <路徑片段>`（例如 `picks/views/policy.js`），它會列出所有「含中文、但不在 t() 裡」的字串字面值與樣板字串片段（行號為近似）。另外 `D:/Code/Other/StockV/.tmp_work/missing_keys.json` 列出「已經包了 t() 但字典沒有的 key」與所在檔案，這些**不用改程式碼，只要補翻譯**。
2. 包 t() 的原則：
   - 整句一起翻，不要把句子拆成碎片拼接（語序在別的語言不同）。`${數字}個` 這類改成 `t('{n} 個', { n })`；HTML 標籤夾在句中時，把標籤留在 key 裡或用占位符，讓整句只有一個 key。
   - 屬性值也要（placeholder、title、aria-label、alt）、`<option>` 文字、按鈕文字、toast / confirm / dialog 標題與內文、圖表軸標題、tooltip、表頭。
   - **不要**包：console.log / console.warn 的訊息、程式註解、當作邏輯比較用的值（例如 `type === '股票'`、`name === '現金'`、作為物件 key / 分類 id 的字串、`includes('債')` 的判斷）、資料庫存的欄位值、正規表示式。這種字串如果同時也要顯示給使用者，保留原值做邏輯，**顯示的那一刻**才 `t(原值)`。
   - 先讀懂字串怎麼被使用（grep 它的使用處）再改；一個字串如果已經在別處被 `t(x)` 包住（例如 `OP_LABELS[...]` 之後在顯示端 `t(l)`），就不要重複包。
   - 股票 / ETF / 基金名稱已經由 `tn()`（util.js 匯出）處理，**不要動**那些地方；也不要翻使用者自己輸入的資產名稱。
   - 不要重構、不要改格式、不要順手修別的 bug；只做包 t() 這件事。檔案原本是 CRLF 的請維持 CRLF（用 Edit 工具即可，不要整檔重寫）。
   - 日期星期等：`I18n.weekday(dow)` 可取得各語言的星期簡稱（0=日）；寫死 `['日','一',…]` 的星期陣列改用它。數字單位「萬／億」已有 key `{n}萬`、`{n}億`。
3. 為**你包了 t() 的新字串 + 你負責檔案在 missing_keys.json 裡的 key** 寫翻譯，輸出到 `D:/Code/Other/StockV/.tmp_work/tr/<你的組別>.json`，格式：
   ```json
   { "繁體中文原文（與 t() 的第一個參數逐字相同，含空白與標點）": { "en": "...", "ja": "...", "ko": "..." } }
   ```
   - 占位符 `{n}` 必須原樣保留在每個譯文裡；譯文裡不要放繁體中文。
   - 不用提供簡體（我用 OpenCC 轉）。
   - 同一個 key 只寫一次。如果 `site/i18n/en.js` 已有該 key 就不要重複輸出。
   - 譯文風格：簡潔，UI 空間小（按鈕、表頭、卡片標籤要短）。財務詞彙統一：價差=Capital gain（短版 Gain）、損益=P&L、股利=Dividend、殖利率=Yield、本益比=P/E、報酬率=Return、市值=Market value、成本=Cost、持股/持倉=Holdings、策略=Strategy、買賣訊號=Signals、週K=Weekly chart、黃金交叉=Golden cross、死亡交叉=Death cross、超買/超賣=Overbought/Oversold、自選=Watchlist。日文用です・ます不必，用簡潔名詞形；韓文用簡潔名詞形／합니다體的提示句。
4. 完成前驗證：每個你改過的 .js 檔都要通過語法檢查：`node --input-type=module --check < 檔案`（app.js、corps.js、disasters.js 不是 module，用 `node --check 檔案`）；再重跑 find_hardcoded.cjs，確認剩下的都是你刻意不包的（log、邏輯 key 等）。
5. 禁止：git 操作（commit / checkout / stash 等一律不要）、刪檔、動別人負責的檔案、動 `site/i18n/*`。

## 回報（簡短）
改了哪些檔、包了幾個字串、輸出了幾個 key 的翻譯、哪些字串你刻意跳過與原因（條列即可）、有沒有你不確定的地方。
