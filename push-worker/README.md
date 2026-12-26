# SIIOS 推播伺服器

App 關掉後要收到通知，一定要有一台在外面按時發送的伺服器。這個資料夾就是那台伺服器，**部署在你自己的 Cloudflare 帳號**（免費方案即可）。

它只做一件事：存你手機的推播訂閱和「幾點發什麼字」，時間到就發出去、發完刪掉。不需要 AI 金鑰，拿不到你的聊天紀錄或記憶。通知文字會經過你的伺服器，以及 Apple／Google／Mozilla 的推播服務。

## 部署

需要 Node.js 與 Cloudflare 帳號。在這個資料夾裡執行：

```bash
npx wrangler login
npx wrangler deploy
npx wrangler secret put ACCESS_KEY
```

`ACCESS_KEY` 自己取一組長亂數。部署完會顯示網址（`https://siios-push.<你的帳號>.workers.dev`）。

## 在 App 裡開啟

設定 → 推播通知：填網址和 `ACCESS_KEY` → 開啟推播 → 傳一則測試。

iPhone／iPad 要 iOS 16.4 以上，而且要先用 Safari「加入主畫面」，從主畫面的圖示打開才有推播。

## 會收到什麼

- 角色主動找你（要在 Char 設定打開）。聊天停下來時 App 先把下一則寫好，時間到由伺服器發出；你回來又聊了，舊的那則就取消。
- 行事曆提醒（沒填時間的行程在當天早上 9 點）。
- 外送送達。

## 不用了

App 裡按「關閉推播」會刪掉伺服器上這台裝置的資料。整台移除：`npx wrangler delete`。
