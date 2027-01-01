# SIIOS 聊天橋接

讓你的角色在微信、LINE、臉書 Messenger、KakaoTalk、Telegram 回你。
每個平台是**各自獨立**的機器人，部署在你自己的 Cloudflare，想用哪個部署哪個。
平台金鑰、API 金鑰、角色資料和對話都只存在你自己的資料庫。

**目前狀態**：微信的收發用本機程式實測過；其他平台和雲端版只用假伺服器測過，還沒有接真的帳號。

## 部署（每個平台步驟相同）

需要：Node.js、Cloudflare 免費帳號。下面以 `line` 為例，其他換成 `wechat`、`messenger`、`kakao`、`telegram`。

1. 下載這個資料夾，在資料夾裡打開終端機，執行 `npx wrangler login`
2. `npx wrangler d1 create siios-line-bot`，把輸出的 `database_id` 貼進 `wrangler.line.toml`
3. `npx wrangler deploy -c wrangler.line.toml`，記下最後顯示的網址
4. `npx wrangler secret put ACCESS_KEY -c wrangler.line.toml`，打一組自己的長密碼
5. 打開 `網址/?key=密碼`，填 AI 的 API 網址、金鑰、模型，按儲存
6. SIIOS →「設定 → 聊天橋接」填網址和密碼、選角色，按「新增並同步」
7. 照下面各平台的步驟接上，再用自己的帳號把設定頁上的**配對碼**傳給機器人（微信不用）

之後角色或世界書改了，回 SIIOS 按「同步」；聊過的內容也會在這時拉回來變成記憶。

## 各平台要做的事

### 微信
設定頁按「掃碼登入微信」，用微信掃。**建議用小號**：這是騰訊官方的 ClawBot 通道，騰訊可能限制第三方程式。只能私聊。
Cloudflare 免費帳號最多 5 個排程，排滿的話部署會失敗。

### LINE
1. 到 [LINE 官方帳號管理後台](https://manager.line.biz/) 建一個免費帳號，在設定裡啟用 Messaging API
2. 到 [LINE Developers](https://developers.line.biz/console/) 拿 Channel secret 和 Channel access token，填到設定頁
3. Webhook URL 填 `網址/webhook` 並打開「Use webhook」；把自動回應訊息關掉

回覆不算則數；主動訊息每月有免費則數。

### 臉書 Messenger
1. 建一個粉絲專頁，再到 [Meta for Developers](https://developers.facebook.com/) 建應用程式、加入 Messenger
2. App secret、專頁 access token 和你自己取的 Verify token 填到設定頁
3. Webhook 填 `網址/webhook`，Verify token 填同一串，訂閱 `messages`

只聊自己的專頁不用送審。只能在你上次傳訊後 24 小時內發訊息。

### KakaoTalk
1. 建 Kakao 頻道，到 [챗봇 관리자센터](https://chatbot.kakao.com/) 建機器人並接上頻道
2. Skill 網址填設定頁顯示的那一串；接到「폴백 블록」並打開 **Callback**，然後部署

只能你先傳、角色才回。韓國以外的帳號能不能開、上線要不要事業者認證，尚未確認。

### Telegram
向 [@BotFather](https://t.me/BotFather) 申請 token，填到設定頁按儲存，就接好了。

## 限制
- 只做文字私聊，沒有圖片、語音、群聊
- 只回配對的那一個人，陌生人傳訊不會花到你的 API 額度
- AI 超過 25 秒沒回會放棄

## 測試
`node --test test.mjs`
