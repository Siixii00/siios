# Ollama 雲端轉接

讓 SIIOS 使用 Ollama 雲端模型。`ollama.com` 不接受網頁直接呼叫，所以需要這個放在 Cloudflare Workers 的小轉接。

- 只轉 `/v1/chat/completions` 和 `/v1/models`，只讓 `wrangler.toml` 裡 `ALLOWED_ORIGINS` 列的網頁使用。
- 不記錄、不保存對話內容和金鑰。金鑰與對話會經過部署這支程式的帳號，不要拿別人部署的轉接放自己的金鑰。
- Cloudflare 免費方案每天有請求數上限，超過會暫時失敗。
- Ollama 雲端模型要付費（按用量或月費），價格見 <https://ollama.com/pricing>。

## 部署

在這個資料夾執行（需要登入 Cloudflare）：

```
npx wrangler login
npx wrangler deploy
```

完成後會得到 `https://siios-ollama-relay.<你的子網域>.workers.dev`。

## SIIOS 裡怎麼填

「設定 → API 設定」：

| 欄位 | 填什麼 |
|---|---|
| API URL | 上面部署出來的網址 |
| API Key | 在 <https://ollama.com/settings/keys> 建立的金鑰 |
| 模型 | 按「抓取模型」挑一個 |
