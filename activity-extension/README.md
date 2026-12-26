# Siios Activity Sync 瀏覽器擴充功能

把電腦瀏覽器上的活動（Twitter/X、Instagram、Facebook、YouTube、B站、微博、小紅書、抖音）同步到 Siios PWA，讓 AI 角色知道你最近在看什麼。

活動先在本機依你選的**隱私等級**過濾，再用 **AES-256-GCM 加密**，合併進你自己 GitHub 帳號的私人 Gist（和 PWA「設定 → 跨裝置同步」是同一份資料）。金鑰不會離開你的裝置。

> **只有電腦的 Chrome／Edge 能用。**手機瀏覽器（Android 的 Chrome、iPhone 的 Safari／Chrome）不能安裝擴充功能；手機上的 PWA 用「加入既有的同步」接收同一個 Gist 裡的活動就好（見根目錄 README 的「跨裝置活動同步」）。

## 安裝（Chrome / Edge）

1. 開啟 `chrome://extensions/`（Edge：`edge://extensions/`）
2. 開啟「開發人員模式」
3. 「載入未封裝項目」→ 選這個 `activity-extension` 資料夾

QQ 瀏覽器：菜單 → 擴充程式 → 開啟開發者模式 →「載入已解壓的擴充程式」→ 選同一個資料夾。**這一項還沒實測**；版本太舊的話可能裝不了。

從 1.0 版升級：更新後到擴充功能的設定頁按一次「儲存」，B站、微博、小紅書、抖音才會開始記錄。

## 設定

先在 Siios PWA 啟用跨裝置同步（**設定 → 跨裝置同步**），並在同一頁複製 **Gist ID** 與 **加密金鑰**。然後在擴充功能的設定頁填入：

| 欄位 | 說明 |
|---|---|
| GitHub Token | 需要 `gist` 權限，**和 PWA 同一個 GitHub 帳號** |
| Gist ID | PWA 跨裝置同步頁面顯示的 Gist ID |
| 加密金鑰 | PWA 跨裝置同步頁面顯示的加密金鑰 |
| 隱私等級 | 基本（只有平台與次數）／摘要（加上標題與時長，不含網址）／詳細（再加網址與內容片段） |
| 要記錄的平台、同步間隔、保留天數 | 依需要調整 |

按右上角圖示開啟「活動同步」。擴充功能會依間隔把活動合併上傳，也可以在彈出視窗按「立即同步」。PWA 打開時會自動下載新的活動。

## 隱私

- 只記錄你開啟的平台，且依隱私等級過濾後才會離開瀏覽器。
- 資料上傳前加密；沒有金鑰的人（包含 GitHub）看不到內容。
- 設定（含 Token 與金鑰）只存在這個瀏覽器的擴充功能儲存空間。

## 開發

- 外掛圖示（`assets/icon16.png`、`icon48.png`、`icon128.png`）由 `node scripts/store/capture-store-assets.mjs icons` 從 App 圖示縮出來（需要 Playwright，說明在那支程式的開頭）；`manifest.json` 引用的檔案缺任何一個，Chrome／Edge 都不會載入，`npm test` 會檢查。
- 改了程式後在 `chrome://extensions/` 按外掛卡片上的重新整理。`tests/unit/activity-extension.test.mjs` 會檢查每個檔案語法、HTML 的 script 路徑與三種隱私等級實際送出的欄位。

## 授權

[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hant)（姓名標示－非商業性）：可以使用、修改與分享，要標示出處，**禁止任何營利使用**。修改或再發佈前請先告知開發者。全文見專案根目錄的 LICENSE。
