# NVIDIA 轉接（懶人包）

讓 SIIOS 能用 NVIDIA 的 API（`https://integrate.api.nvidia.com`，build.nvidia.com 上的模型）。
NVIDIA 的伺服器只允許自家網站（`https://build.nvidia.com`）從瀏覽器呼叫，SIIOS 直接填它的網址會被瀏覽器擋掉（2026-12-19 實測）。
這個小轉接放在中間，把 SIIOS 的請求原封不動轉給 NVIDIA（路徑本來就一樣：`/v1/chat/completions`、`/v1/models`），並做一件額外的事：
**把 NVIDIA 各種格式的錯誤訊息統一換成 SIIOS 讀得懂的樣子**。NVIDIA 的錯誤常常是 `{"status":…,"title":…,"detail":…}` 或純文字，SIIOS 只讀 `error.message`，不轉的話你只會看到「API 錯誤: 400」，看不出原因；有了轉接，畫面上會直接顯示 NVIDIA 說的原因（例如模型已下架、參數不支援）。

**每個人部署自己的一份**：你的 NVIDIA 金鑰只會經過你自己的 Cloudflare 帳號，不經過別人。不需要安裝任何東西、不用打指令，只要上傳一個檔案。

> **狀態（2026-12-19）**：程式與單元測試完成；也用假金鑰打過真的 NVIDIA 網址，確認路徑通、各種錯誤都會變成可讀的訊息（例如已下架的模型會顯示「已於某日結束服務」）。
> **已實際部署驗證（2026-12-19，部署到作者自己的 Cloudflare 帳號）**：網址打開看到「運作中」、別的網頁會被拒絕、從 SIIOS 的網址呼叫可以通（同一個網址直連 NVIDIA 則會被瀏覽器擋掉），金鑰無效時畫面上看得到 NVIDIA 說的原因。**還沒有用真的 NVIDIA 金鑰聊過天**。轉接**不會修改**你送出的請求，所以如果 NVIDIA 因為 SIIOS 帶的某個參數（例如 `presence_penalty`、工具設定）回 400，現在會直接顯示它說的原因，之後再依原因處理。

## 你需要

1. 一個 Cloudflare 帳號（免費，<https://dash.cloudflare.com/sign-up>）
2. 一把 NVIDIA 金鑰（`nvapi-` 開頭）：登入 <https://build.nvidia.com/>，在模型頁面的 API 區塊建立。免費試用的次數限制官方沒公布，網友回報約每分鐘 40 次，條款也請自己確認（網友回報限試用與開發用途）。
3. 這個資料夾裡的 `siios-nvidia-relay.zip`（裡面只有一個 `_worker.js`）

## 部署（約 3 分鐘）

和 [Ollama 轉接](../ollama-relay/README.md) 的步驟一樣（Cloudflare Pages 的直接上傳）：

1. 登入 Cloudflare 後，直接打開 <https://dash.cloudflare.com/?to=/:account/pages/new/upload>，會到「Deploy a site by uploading your project」頁面。
   - 從選單自己找的話：**Workers & Pages** → 在 **Make something new** 頁面最底下點 **Continue to Pages**，再選 **Drag and drop your files** 的 **Get started**。
2. **Project name** 隨便取，例如 `siios-nvidia`，按 **Create project**。
3. 把 `siios-nvidia-relay.zip` 拖進上傳區（或點 **file** 選檔）。它會自動解開，看到裡面有 `_worker.js` 就對了。按 **Deploy site**。
4. 出現 **Success!** 和你的 `https://你取的名稱.pages.dev`。用瀏覽器打開它，看到 **SIIOS NVIDIA relay OK** 就成功了。

之後想更新，到專案頁按 **Create deployment**，再上傳一次 zip 就好。

## 在 SIIOS 裡填

「設定 → 聊天 API 串接設定」（也可以先在最上面的「免費聊天服務捷徑」選 NVIDIA）：

| 欄位 | 填什麼 |
|---|---|
| API URL | 上面得到的 `https://….pages.dev`（尾巴有沒有 `/` 或 `/v1` 都可以） |
| API Key | 你的 NVIDIA 金鑰（`nvapi-` 開頭） |
| 模型 | 按「抓取模型」挑一個；名稱長得像 `廠商/模型名`，例如 `google/gemma-3-12b-it` |

按「測試連接」成功就可以用了。

## 注意

- **不是清單裡每個模型都能聊天**：清單裡也有嵌入模型、安全檢查模型。選到不能聊天或已下架的模型時，會看到 NVIDIA 說的原因（已下架的會寫結束服務的日期）。
- 轉接不記錄、不保存任何對話內容或金鑰，程式碼就是 `_worker.js` 這一個檔案，可以自己讀。
- 預設只讓 `https://siixii00.github.io` 這個網址上的 SIIOS 使用。如果你的 SIIOS 放在別的網址，在 Cloudflare 的專案設定加一個環境變數 `ALLOWED_ORIGINS`（值是你的網址，多個用逗號分隔），再重新上傳一次 zip。
- 別人拿到你的轉接網址也沒有你的 NVIDIA 金鑰，不能用你的額度；最多佔用你 Cloudflare 免費額度的請求數。請不要把金鑰放在別人部署的轉接上。
- Cloudflare 免費方案每天有請求數上限（[Workers 免費方案是每天 10 萬次](https://developers.cloudflare.com/workers/platform/limits/)），超過會暫時失敗，不會自動收費。
- NVIDIA 本身的次數限制由 NVIDIA 決定，超過時 SIIOS 會看到它回的訊息。

## 給會用指令的人

- 用 Wrangler 部署：在這個資料夾執行 `npx wrangler deploy`（設定在 `wrangler.toml`）。
- 改了 `upload/_worker.js` 之後，執行 `node nvidia-relay/build-zip.mjs` 重新產生 zip（單元測試會檢查 zip 裡就是現在的程式）。
