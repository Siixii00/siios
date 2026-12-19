# Gemini 轉接（懶人包）

讓 SIIOS 能用 Google 的 Gemini。SIIOS 固定把聊天送到「網址 + `/v1/chat/completions`」，
但 Gemini 的 OpenAI 相容路徑是 `/v1beta/openai/chat/completions`，直接填 Google 的網址路徑會對不上。
這個小轉接放在中間，只做路徑對換（`/v1/chat/completions` → Google 的 `/chat/completions`、`/v1/models` → `/models`），並把 Google 的錯誤訊息換成 SIIOS 讀得懂的格式。
**每個人部署自己的一份**：你的 Gemini 金鑰只會經過你自己的 Cloudflare 帳號，不經過別人。

不需要安裝任何東西、不用打指令，只要上傳一個檔案。

> **狀態（2026-12-19）**：程式與單元測試完成；路徑照 Google 官方的 OpenAI 相容文件寫（<https://ai.google.dev/gemini-api/docs/openai>），也用假金鑰打過真的 Google 網址，確認路徑通。Google 的聊天錯誤是包在陣列裡的（`[{"error":…}]`），SIIOS 讀不到原因，轉接會把它拆開，所以金鑰無效、額度用完時畫面上看得到 Google 說的原因。
> **已實際部署驗證（2026-12-19，部署到作者自己的 Cloudflare 帳號）**：用瀏覽器打開網址看到「運作中」、別的網頁和沒帶來源的請求會被拒絕、從 SIIOS 的網址呼叫可以通（跨網域許可正常），金鑰無效時畫面上看得到 Google 說的原因。**還沒有用真的 Gemini 金鑰聊過天**。

## 你需要

1. 一個 Cloudflare 帳號（免費，<https://dash.cloudflare.com/sign-up>）
2. 一組 Gemini 金鑰（在 Google AI Studio 建立：<https://aistudio.google.com/apikey>；有免費層，額度以官方為準：<https://ai.google.dev/gemini-api/docs/rate-limits>。免費層的對話內容可能被 Google 用來改善產品，細節以官方條款為準，私密劇情請留意）
3. 這個資料夾裡的 `siios-gemini-relay.zip`（裡面只有一個 `_worker.js`）

## 部署（約 3 分鐘）

和 [Ollama 轉接](../ollama-relay/README.md) 的步驟一樣（Cloudflare Pages 的直接上傳）：

1. 登入 Cloudflare 後，直接打開 <https://dash.cloudflare.com/?to=/:account/pages/new/upload>，會到「Deploy a site by uploading your project」頁面。
   - 從選單自己找的話：**Workers & Pages** → 在 **Make something new** 頁面最底下點 **Continue to Pages**，再選 **Drag and drop your files** 的 **Get started**。
2. **Project name** 隨便取，例如 `siios-gemini`，按 **Create project**。
3. 把 `siios-gemini-relay.zip` 拖進上傳區（或點 **file** 選檔）。它會自動解開，看到裡面有 `_worker.js` 就對了。按 **Deploy site**。
4. 出現 **Success!** 和你的 `https://你取的名稱.pages.dev`。用瀏覽器打開它，看到 **SIIOS Gemini relay OK** 就成功了。

之後想更新，到專案頁按 **Create deployment**，再上傳一次 zip 就好。

## 在 SIIOS 裡填

「設定 → 聊天 API 串接設定」（第一次用可以先在最上面的「免費聊天服務捷徑」選 Google Gemini，會顯示這份說明的連結）：

| 欄位 | 填什麼 |
|---|---|
| API URL | 上面得到的 `https://….pages.dev`（尾巴有沒有 `/` 或 `/v1` 都可以） |
| API Key | 你的 Gemini 金鑰 |
| 模型 | 按「抓取模型」，挑一個 `gemini-` 開頭的模型 |

按「測試連接」成功就可以用了。

## 注意

- 轉接不記錄、不保存任何對話內容或金鑰，程式碼就是 `_worker.js` 這一個檔案，可以自己讀。
- 預設只讓 `https://siixii00.github.io` 這個網址上的 SIIOS 使用。如果你的 SIIOS 放在別的網址，在 Cloudflare 的專案設定加一個環境變數 `ALLOWED_ORIGINS`（值是你的網址，多個用逗號分隔），再重新上傳一次 zip。
- 別人拿到你的轉接網址也沒有你的 Gemini 金鑰，不能用你的額度；最多佔用你 Cloudflare 免費額度的請求數。
- Cloudflare 免費方案每天有請求數上限（[Workers 免費方案是每天 10 萬次](https://developers.cloudflare.com/workers/platform/limits/)），超過會暫時失敗，不會自動收費。
- Gemini 本身的額度（每分鐘／每天幾次）由 Google 決定，超過時 SIIOS 會看到 Google 回的錯誤訊息。
- 請不要把金鑰放在別人部署的轉接上。

## 給會用指令的人

- 用 Wrangler 部署：在這個資料夾執行 `npx wrangler deploy`（設定在 `wrangler.toml`）。
- 改了 `upload/_worker.js` 之後，執行 `node gemini-relay/build-zip.mjs` 重新產生 zip（單元測試會檢查 zip 裡就是現在的程式）。
