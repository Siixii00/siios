# Cloudflare Workers AI 轉接（懶人包）

讓 SIIOS 能用 Cloudflare Workers AI 上的開源模型（例如 Llama、Gemma 等）。Workers AI 每天有免費額度，而且對話只經過**你自己的 Cloudflare 帳號**，不經過別人的伺服器。

SIIOS 固定把聊天送到「網址 + `/v1/chat/completions`」，但 Cloudflare 的聊天路徑要帶你的帳號 ID，模型清單在另一個路徑，而且 Cloudflare 的 API 不允許網頁直接呼叫（瀏覽器會被擋）。
這個小轉接放在中間，只做路徑對換（`/帳號ID/v1/chat/completions` → Cloudflare 的 `/accounts/帳號ID/ai/v1/chat/completions`；`/帳號ID/v1/models` → Cloudflare 的模型搜尋），並把 Cloudflare 的錯誤訊息換成 SIIOS 讀得懂的格式。
**每個人部署自己的一份**，你的權杖只會經過你自己的 Cloudflare 帳號。

不需要安裝任何東西、不用打指令，只要上傳一個檔案。

> **狀態（2026-12-19）**：程式與單元測試完成；路徑照 Cloudflare 官方的 OpenAI 相容文件寫（<https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/>），並用假權杖打過真的 Cloudflare 網址，確認路徑通、錯誤訊息會正確轉換。
> **已實際部署驗證（2026-12-19，部署到作者自己的 Cloudflare 帳號）**：網址打開看到「運作中」、別的網頁會被拒絕、從 SIIOS 的網址呼叫可以通，權杖無效時畫面上看得到 Cloudflare 說的原因。**還沒有用真的權杖聊過天**。模型清單的欄位格式官方文件沒寫清楚（我是照 `name` 欄位轉的），如果「抓取模型」抓到空的，直接手動輸入模型名稱就好（見下面）。

## 你需要

1. 一個 Cloudflare 帳號（免費，<https://dash.cloudflare.com/sign-up>）
2. 你的**帳號 ID**：登入後打開 <https://dash.cloudflare.com/>，網址裡 `dash.cloudflare.com/` 後面通常會有一串 32 碼英數字，那就是（也可以在 **Workers & Pages** 總覽頁右邊找 **Account ID**）。
3. 一把 **API 權杖（Token）**：
   - 打開 <https://dash.cloudflare.com/profile/api-tokens>，按 **Create Token**。
   - 找到範本 **Workers AI**，按 **Use template**，一路按 **Continue to summary** → **Create Token**。
   - 把出現的權杖複製起來（**只會顯示一次**，之後 SIIOS 的 API Key 欄要貼它）。
   - 不要用 Global API Key：那一把等於整個帳號的鑰匙。
4. 這個資料夾裡的 `siios-workers-ai-relay.zip`（裡面只有一個 `_worker.js`）

## 部署（約 3 分鐘）

和 [Ollama 轉接](../ollama-relay/README.md) 的步驟一樣（Cloudflare Pages 的直接上傳）：

1. 登入 Cloudflare 後，直接打開 <https://dash.cloudflare.com/?to=/:account/pages/new/upload>，會到「Deploy a site by uploading your project」頁面。
   - 從選單自己找的話：**Workers & Pages** → 在 **Make something new** 頁面最底下點 **Continue to Pages**，再選 **Drag and drop your files** 的 **Get started**。
2. **Project name** 隨便取，例如 `siios-workers-ai`，按 **Create project**。
3. 把 `siios-workers-ai-relay.zip` 拖進上傳區（或點 **file** 選檔）。它會自動解開，看到裡面有 `_worker.js` 就對了。按 **Deploy site**。
4. 出現 **Success!** 和你的 `https://你取的名稱.pages.dev`。用瀏覽器打開它，看到 **SIIOS Workers AI relay OK** 就成功了。

之後想更新，到專案頁按 **Create deployment**，再上傳一次 zip 就好。

## 在 SIIOS 裡填

「設定 → 聊天 API 串接設定」（第一次用可以先在最上面的「免費聊天服務捷徑」選 Cloudflare Workers AI）：

| 欄位 | 填什麼 |
|---|---|
| API URL | `https://你的名稱.pages.dev/你的帳號ID`（**帳號 ID 要接在網址後面**；尾巴有沒有 `/` 或 `/v1` 都可以） |
| API Key | 上面建立的 Workers AI 權杖 |
| 模型 | 按「抓取模型」挑一個；抓不到就手動輸入，例如 `@cf/meta/llama-3.1-8b-instruct`（完整名單：<https://developers.cloudflare.com/workers-ai/models/>） |

按「測試連接」成功就可以用了。

## 注意

- 轉接不記錄、不保存任何對話內容或權杖，程式碼就是 `_worker.js` 這一個檔案，可以自己讀。
- 預設只讓 `https://siixii00.github.io` 這個網址上的 SIIOS 使用。如果你的 SIIOS 放在別的網址，在 Cloudflare 的專案設定加一個環境變數 `ALLOWED_ORIGINS`（值是你的網址，多個用逗號分隔），再重新上傳一次 zip。
- 別人拿到你的轉接網址也沒有你的權杖，不能用你的 Workers AI 額度；最多佔用你 Cloudflare 免費額度的請求數。請不要把權杖放在別人部署的轉接上。
- **免費額度**：官方寫法是免費方案每天 10,000 個 Neurons（<https://developers.cloudflare.com/workers-ai/platform/pricing/>），每天（UTC 午夜）重置；用完請求會失敗。如果你的帳號升級成 Workers 付費方案，超過免費額度的部分可能會計費，請先看官方價格頁。
- 不同模型吃的 Neurons 差很多，小模型比較省；角色設定、記憶很長時，每則訊息吃的額度也會變多。
- 每個模型的上下文長度不同，SIIOS 帶很長的設定時，小模型可能放不下（會看到 Cloudflare 回的錯誤）；這一點我還沒實際測過。
- 想比較其他免費選擇（Hugging Face 共用 Space、Groq、OpenRouter 等），到 SIIOS 的「免費聊天服務捷徑」看。

## 給會用指令的人

- 用 Wrangler 部署：在這個資料夾執行 `npx wrangler deploy`（設定在 `wrangler.toml`）。
- 改了 `upload/_worker.js` 之後，執行 `node workers-ai-relay/build-zip.mjs` 重新產生 zip（單元測試會檢查 zip 裡就是現在的程式）。
