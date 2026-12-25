# 商店上架文字與素材（草稿）

這份是填商店表單用的文字與素材清單。**文字是我依程式與 README 寫的草稿**，分類、分級與資料安全表單的答案請你確認後再填；其中**內容分級**要等 [`COMPLETION_WORKFLOW.md`](COMPLETION_WORKFLOW.md) 第 8 項（成人內容保不保留）決定，這裡先不填。

## 基本資料

| 項目 | 內容 |
|---|---|
| 名稱 | SIIOS |
| 價格 | 免費；沒有內購、沒有廣告 |
| 分類（建議） | Google Play：娛樂（Entertainment）；App Store：娛樂或生活風格 |
| 隱私權政策網址 | https://siios-disclaimer.pages.dev/#privacy |
| 使用條款網址 | https://siios-disclaimer.pages.dev/#terms |
| 致謝與開源授權網址 | https://siixii00.github.io/siios/credits.html |
| 支援／意見 | https://github.com/Siixii00/siios/issues |
| 原始碼（CC BY-NC 4.0） | https://github.com/Siixii00/siios |
| 內容分級 | **還沒填**（第 8 項決定後再填問卷） |

## 短描述（Google Play，上限 80 字）

<!-- short:start -->
和 AI 角色聊天、玩遊戲、逛虛擬 App；資料存在你的裝置，免費可離線。
<!-- short:end -->

## 完整描述（Google Play、App Store 上限各 4000 字）

<!-- long:start -->
SIIOS 是一個以 AI 角色為核心的手機風格網頁 App：和角色聊天、一起玩遊戲、逛各種虛擬 App，角色會記得你們做過的事。

【你可以做什麼】
• 聊天：單人與群組聊天、串流回應，可以自訂角色與你的面具；世界書可以整本開關、只給特定角色用，也可以匯入檔案或請 AI 代寫。
• 記憶：角色有長期記憶，你在各個 App 做的事也會被記住。
• 遊戲與生活：街機廳、消消樂、農場、宅家、約會、音樂、天氣、番茄鐘等約 50 個 App。
• 外觀：iOS 與 Android 兩種桌面風格、小工具自由擺放、可以換主題。
• 備份：本機、你自己的 GitHub 或 Google Drive。

【隱私】
• 沒有帳號、廣告或分析追蹤程式；聊天、角色、記憶與設定都只存在你自己的裝置上。
• 只有你自己設定的 AI 服務、Worker 與選填的雲端備份，才會收到相關資料；隨時可以在「設定」清除這台裝置上的所有資料。

【使用前請知道】
• SIIOS 本身不提供 AI 模型：需要你自備 AI 服務（OpenAI 相容服務、Google Gemini 等）的網址與金鑰，費用由該服務收取。
• 角色的回覆等內容由 AI 生成，可能不正確或不恰當；角色與情節都是虛構的，也不是專業意見。
• 部分內容限滿 18 歲使用，以你填的出生日期為準。
• SIIOS 本體與你的金流沒有任何交集：免費、不收費；遊戲內的錢幣與抽卡都只是模擬，沒有現實價值。
• 社群、影音等 App 是模擬或串接公開資料的介面，不是各平台的官方 App，與它們沒有合作或隸屬關係。

原始碼公開（CC BY-NC 4.0，禁止營利）：https://github.com/Siixii00/siios
<!-- long:end -->

## 關鍵字（App Store，上限 100 字元）

<!-- keywords:start -->
AI,角色,聊天,角色扮演,世界書,記憶,虛擬,遊戲,農場,桌面,小工具
<!-- keywords:end -->

## 圖片素材

| 用途 | 檔案 | 尺寸 |
|---|---|---|
| App Store 圖示（不透明，不能有透明角落） | `assets/icons/icon-1024.png` | 1024×1024 |
| Play 圖示／安裝用（可遮罩，圖案縮在安全區內） | `assets/icons/icon-maskable-512.png` | 512×512 |
| iOS 主畫面圖示（不透明） | `assets/icons/apple-touch-icon-180.png` | 180×180 |
| 一般圖示（圓角、透明角落） | `assets/icons/icon-192.png`、`icon-512.png` | 192、512 |
| Play 特色圖 | `docs/store/feature-graphic-1024x500.png` | 1024×500 |
| App Store 截圖（6.7 吋） | `docs/store/screenshots/ios-6.7/` | 1290×2796 |
| Play／安裝提示用截圖 | `docs/store/screenshots/android/`（`manifest.json` 的 `screenshots` 也用這幾張） | 1080×2160 |

- 截圖是這支程式自己建的示範資料拍的（虛構的使用者與角色），不含任何真實資料；六張依序是桌面、聊天列表、聊天室、世界書、農場、設定。
- **1024 圖示是從 512 放大的**（專案裡沒有原始的向量設計檔）。要上 App Store 的話，請用原始設計檔重新匯出 1024。
- **重新產生**（桌面 App 的名稱或外觀改了、或換了圖示）：
  ```bash
  npm i --no-save playwright && npx playwright install webkit chromium
  node scripts/store/capture-store-assets.mjs          # 全部；也可以只加 icons、shots、graphic
  ```
  沒有 Playwright 的 Chromium 時，加環境變數 `CHROME_PATH` 指到你的 Chrome。

## 資料安全／隱私問卷（草稿，請確認後再填）

依程式實際行為整理（細節見隱私權政策）：

- **開發者收集的資料：沒有你的聊天、角色、記憶或設定。** 沒有帳號系統、沒有廣告與分析工具。**唯一由開發者經營的伺服器是選填的「SIIOS 書庫」**（`siios-books.pages.dev`，Cloudflare Worker＋D1，只存作者上傳、已加密的資源包）：App 只有在使用者按「從書庫取用」、匯入前比對撤下名單、或手動「檢查更新」時才連線，送出的是金鑰單向算出的查詢碼（金鑰本身不送出），書庫不存 IP、不記誰讀了什麼。**填問卷前請確認：**這個查詢碼要不要算成「收集的資料」、Cloudflare 在連線時看得到 IP 這件事怎麼填，由你依商店問卷的定義決定，我沒有替你選。
- **會傳給第三方的資料（只有使用者自己設定並使用那個功能時）：** 聊天內容、角色設定、世界書、記憶、圖片 → 使用者自己選的 AI 服務；備份 → 使用者自己的 GitHub／Google Drive；位置與城市名 → OpenStreetMap、Open-Meteo（使用者傳送位置或查天氣時）；研究參與（選填、預設關閉）→ 匿名編號、週別與用過的 App 名稱。
- **刪除資料：** 設定 → 資料備份與還原 → 清除所有資料（清除這台裝置上的資料；已經存到雲端的副本要到該服務刪）。
- **Apple：** 「App 隱私」可選「不收集資料」；但 5.1.2(i) 要求把個人資料交給第三方 AI 之前要明講並取得同意（清單第 4 項，還沒做）。
- **Google Play：** 生成式 AI 政策要求 App 內有回報不當輸出的功能（清單第 5 項，已決定不做，上 Play 可能被退件）。
