# Ollama 雲端轉接（懶人包）

讓 SIIOS 使用 Ollama 雲端模型。`ollama.com` 不接受網頁直接呼叫，所以要有一個小轉接放在中間。
**每個人部署自己的一份**：你的 Ollama 金鑰只會經過你自己的 Cloudflare 帳號，不經過別人。

不需要安裝任何東西、不用打指令，只要上傳一個檔案。

## 你需要

1. 一個 Cloudflare 帳號（免費，<https://dash.cloudflare.com/sign-up>）
2. 一組 Ollama 的金鑰（在 <https://ollama.com/settings/keys> 建立；雲端模型要付費，價格見 <https://ollama.com/pricing>）
3. 這個資料夾裡的 `siios-ollama-relay.zip`（裡面只有一個 `_worker.js`）

## 部署（約 3 分鐘）

步驟名稱依 [Cloudflare 官方說明](https://developers.cloudflare.com/pages/get-started/direct-upload/)，介面文字改版時可能略有不同：

1. 登入 Cloudflare 後台，進入 **Workers & Pages**。
2. 選 **Create application** → **Get started** → **Drag and drop your files**（直接上傳）。
3. 專案名稱隨便取，例如 `siios-ollama`，把 `siios-ollama-relay.zip` 拖進去，按 **Deploy site**。
4. 部署完成會得到 `https://你取的名稱.pages.dev`。用瀏覽器打開它，看到 **SIIOS Ollama relay OK** 就成功了。

## 在 SIIOS 裡填

「設定 → API 設定」：

| 欄位 | 填什麼 |
|---|---|
| API URL | 上面得到的 `https://….pages.dev`（尾巴有沒有 `/` 或 `/v1` 都可以） |
| API Key | 你的 Ollama 金鑰 |
| 模型 | 按「抓取模型」，挑一個雲端模型 |

按「測試連接」成功就可以用了。

## 注意

- 轉接不記錄、不保存任何對話內容或金鑰，程式碼就是 `_worker.js` 這一個檔案，可以自己讀。
- 預設只讓 `https://siixii00.github.io` 這個網址上的 SIIOS 使用。如果你的 SIIOS 放在別的網址，在 Cloudflare 的專案設定加一個環境變數 `ALLOWED_ORIGINS`（值是你的網址，多個用逗號分隔），再重新上傳一次 zip。
- 別人拿到你的轉接網址也沒有你的 Ollama 金鑰，不能用你的額度；最多佔用你 Cloudflare 免費額度的請求數。
- Cloudflare 免費方案每天有請求數上限（[Workers 免費方案是每天 10 萬次](https://developers.cloudflare.com/workers/platform/limits/)，Pages 的 [Functions 計入同一份額度](https://developers.cloudflare.com/pages/functions/pricing/)），超過會暫時失敗，不會自動收費。
- 請不要把金鑰放在別人部署的轉接上。

## 給會用指令的人

- 用 Wrangler 部署：在這個資料夾執行 `npx wrangler deploy`（設定在 `wrangler.toml`）。
- 改了 `upload/_worker.js` 之後，執行 `node ollama-relay/build-zip.mjs` 重新產生 zip（單元測試會檢查 zip 裡就是現在的程式）。
