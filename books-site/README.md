# SIIOS 書庫（Cloudflare Pages＋Worker＋D1）

作者把世界書、角色卡、聊天裝扮、貼圖與字體下載網址在**自己的瀏覽器裡**加密後上傳，別人拿**金鑰**就能取用，不用互傳檔案。伺服器**只存密文**：看不到內容，也推不出金鑰。

```
books-site/
  worker/index.js     書庫 API（Cloudflare Worker，只用一個 D1 資料庫）
  worker/d1-store.js  儲存層（大的值切段存進 D1）
  schema.sql          D1 的資料表
  wrangler.toml       Worker 設定（D1 綁定、每天一次的排程）
  pages/              網頁的部署設定與 /api 轉送（functions/api/）
  public/             書庫網頁（取用頁 index.html、作者頁 author.html、原作者主張頁 claim.html、管理者的後台匯入 admin.html）
  dist/               建置出來的網頁（不進 git；node scripts/build-books-site.mjs 產生）
```

## 運作方式

| 誰 | 做什麼 |
|---|---|
| 作者（`author.html`） | 在瀏覽器編輯世界書、角色卡（可附帶一本世界書）→ 瀏覽器產生金鑰（`SC1-…`）與管理碼（`MG1-…`）→ 在瀏覽器加密 → 把**密文**上傳。草稿、金鑰、管理碼只存在作者那個瀏覽器的 localStorage（貼圖圖檔在 IndexedDB） |
| 讀者（`index.html` 或 App） | 輸入金鑰 → 瀏覽器把金鑰**單向**算成 26 字元的「查詢碼」→ 用查詢碼向書庫要密文 → 在本機用金鑰解密。金鑰不會離開讀者的裝置 |
| 管理者（`admin.html`） | 用寄到 `CONTACT_EMAIL` 的登入碼登入 → 匯入 SillyTavern 角色卡與世界書檔案 → 上傳（見下面「後台匯入」） |
| 書庫（Worker） | 只收發密文。沒有「列出全部」的端點，不能瀏覽；沒有帳號、cookie、分析；不存 IP；不記誰讀了什麼 |

**金鑰、查詢碼、管理碼**：查詢碼＝`SHA-256("siios-lookup:" ‖ 金鑰的 32 位元組)` 取前 128 位元（小寫 Base32，26 字元）；管理碼是另一組隨機的 256 位元，書庫只存它的雜湊（`SHA-256("siios-manage:" ‖ 管理碼)`），建立時連管理碼本身都不會送出，之後更新／刪除才送原始值讓書庫自己算雜湊比對。

### 原作者自助處理違規

1. 原作者拿到金鑰、在 `claim.html` 看過內容 → 勾「我是原作者」＋附原作出處網址 → **該包立刻停止新的下載**（讀取回 423），同時出現「聯絡 SIIOS 作者刪除」的表單（信寄到你設定的信箱，信裡附查詢碼、**不附金鑰、不附 IP**）。
2. 上傳者**7 天內**可以用管理碼異議（在 `author.html` 看得到狀態）→ 變成「爭議中」，繼續停止下載、永遠不會自動撤下，並寄信通知你，由你用管理員端點處理。
3. 7 天沒有異議 → **永久撤下**：密文刪除、留墓碑（同一個查詢碼不能再用），並把這份內容的「內容指紋」記進公開的撤下名單。**原作者算的指紋和上傳者宣告的指紋對不上**時不會自動撤下，改成「爭議中」交給你（避免有人亂填指紋污染名單）。
4. 撤下名單（`GET /api/v1/blocklist`，只有指紋）：書庫在上傳時比對；App 在匯入時下載名單、**在本機比對**（書庫不會知道讀者匯入了什麼）。
5. 被主張期間上傳者自己刪除＝當作認了，照撤下處理；一般的刪除（沒有主張）只刪密文與資料，沒有墓碑。

「內容指紋」只看內容（條目的類型／名稱／內容／關鍵字，角色卡的名稱與文字欄位／標籤／附帶的書，貼圖的圖、字體的網址），排序後算 SHA-256；改書名、作者、授權、版本都躲不掉，內容差一個字就不同，所以**只擋「原封不動」的**。

## 部署（需要你自己的 Cloudflare 帳號；我沒有也不會替你部署）

前置：Node.js、`npm i -g wrangler`（或用 `npx wrangler`）、`wrangler login`。

1. **D1 資料庫**（在 `books-site/`）：`wrangler d1 create siios-books` → 把印出的 ID 填到 `wrangler.toml` 的 `database_id` → `wrangler d1 execute siios-books --remote --file=schema.sql` 建表。
   用 D1 而不是 R2：Workers 免費方案超過額度時只會回錯誤、不會扣款。免費方案單一資料庫上限 500 MB。
2. **Turnstile**：控制台 → Turnstile → 新增 widget，網域填你的 Pages 網址（例如 `siios-books.pages.dev`）→ 記下 **Site key**（公開）與 **Secret key**。
3. **寄信（聯絡表單用）**：沒有自己的網域時，`*.pages.dev` 不能用 Cloudflare Email Routing，預設改用 [Resend](https://resend.com) 的 HTTP API：註冊 → 建 API key。沒有網域的話，Resend 只允許用 `onboarding@resend.dev` 寄給你**註冊時的信箱**，剛好就是你要的收件人。想換別的寄信服務，改 `worker/index.js` 的 `sendMail`（一個函式）。
4. **設定秘密值**（在 `books-site/` 資料夾）：
   ```bash
   wrangler secret put TURNSTILE_SECRET   # 步驟 2 的 Secret key
   wrangler secret put SALT_SECRET        # 一串隨機文字，例如 openssl rand -hex 32
   wrangler secret put CONTACT_EMAIL      # 聯絡表單的收件信箱（你的信箱）
   wrangler secret put MAIL_API_KEY       # 步驟 3 的 API key
   wrangler secret put ADMIN_TOKEN        # 選填：管理員端點的密碼；沒設就沒有管理員端點
   ```
   **收件信箱 `CONTACT_EMAIL` 是 secret，不要寫進 `wrangler.toml`、不要寫進任何會進 repo 的檔案，前端程式碼與網頁裡完全沒有它**（表單只把訊息 POST 給 Worker，由 Worker 寄信）。
5. **部署 Worker**：`wrangler deploy`（在 `books-site/`）。`wrangler.toml` 設了 `workers_dev = false`，所以它**沒有公開網址**（workers.dev 網址帶帳號的子網域，可能是你信箱的一部分），只讓書庫網頁在 Cloudflare 內部呼叫。
6. **部署網頁（Pages）**：第一次先建專案 `wrangler pages project create siios-books --production-branch main`（新版 wrangler 會想改建成 Workers，要傳統的 `*.pages.dev` 就加 `--force`，只需要這一次）。`books-site/public/config.js` 填上步驟 2 的 **Site key**（公開值），然後：
   ```bash
   node scripts/build-books-site.mjs                        # 在 repo 根目錄
   cd books-site/pages && wrangler pages deploy --branch main
   ```
   網頁和 API 是同一個網址（`https://siios-books.pages.dev`，API 在 `/api/…`），由 `pages/functions/api/` 用服務綁定轉給 Worker，所以要先部署 Worker。
7. **App 端**：到 App「World Info → 用金鑰導入」展開「書庫」，貼上網頁的網址（`https://siios-books.pages.dev`）並儲存；或把網址填進 `js/core/library-config.js` 的 `DEFAULT_LIBRARY_URL`（所有人預設用同一個書庫）。

### 設定值

| 名稱 | 種類 | 預設 | 說明 |
|---|---|---|---|
| `TURNSTILE_SECRET` | secret | — | 建立、原作者主張、聯絡表單都要過 Turnstile；沒設就拒絕（503，不會放行） |
| `SALT_SECRET` | secret | — | 計算「每個 IP 每天次數」的鹽；沒設就拒絕上傳（503），寧可擋下也不要沒有限流 |
| `CONTACT_EMAIL` | secret | — | 聯絡表單收件信箱，也是後台登入碼唯一會寄到的信箱；沒設，表單與後台登入回 503，主張照常可用 |
| `MAIL_API_KEY` | secret | — | 寄信服務的 API key |
| `ADMIN_TOKEN` | secret | — | 管理員端點的 Bearer token；沒設＝沒有管理員端點（404） |
| `MAIL_FROM` | var | `SIIOS 書庫 <onboarding@resend.dev>` | 寄件人 |
| `MAIL_API_URL` | var | `https://api.resend.com/emails` | 寄信服務的網址（測試用，可指向假的伺服器） |
| `CLAIM_WINDOW_MS` | var | 7 天 | 原作者主張後，上傳者的異議期限 |
| `UPLOADS_PER_IP_PER_DAY` | var | 20 | 每個 IP 每天上傳（含更新）次數上限 |
| `CLAIMS_PER_IP_PER_DAY` | var | 10 | 每個 IP 每天提出主張的次數上限 |
| `CONTACT_PER_IP_PER_DAY` | var | 5 | 每個 IP 每天送聯絡表單的次數上限 |
| `ADMIN_CODES_PER_IP_PER_DAY`／`ADMIN_CODES_PER_DAY` | var | 5／15 | 後台登入碼每天最多寄幾次（每個 IP／全部） |
| `ADMIN_LOGINS_PER_IP_PER_DAY` | var | 20 | 每個 IP 每天嘗試登入碼的次數上限 |

## 後台匯入（只有管理者）

`https://<書庫網址>/admin.html`：按「寄登入碼」（要過 Turnstile）→ 信箱收到 8 位數字 → 填進去登入。登入碼只寄到 `CONTACT_EMAIL`，沒有欄位可以指定別的信箱；10 分鐘過期、只能用一次、猜錯 5 次作廢。登入後的憑證有效 12 小時，只放在那個分頁（sessionStorage），D1 只存雜湊。

後台比公開作者頁多一個「匯入現有的檔案」。帶著登入上傳的包記成站方匯入（下載時回 `x-siios-staff: 1`），App 與取用頁不會因為酒館字眼或標記擋它；用管理碼但沒登入去更新，記號就拿掉。改用檔案或貼上碼匯入 App 時沒有這個記號，照一般規則檢查。撤下名單對站方匯入一樣有效。

酒館作品的原作者想放上來：作者頁最下面的「常見問題」有聯絡表單（`POST /api/v1/contact`，信箱必填），寄到 `CONTACT_EMAIL`，確認身分後由你在後台代為匯入。**身分要你自己確認**，書庫不會幫你驗。

## 管理員端點（有爭議時才用）

都要 `Authorization: Bearer <ADMIN_TOKEN>`，`<id>` 是信裡附的查詢碼：

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" https://<api>/api/v1/admin/packages/<id>                       # 看狀態（含主張、異議）
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" https://<api>/api/v1/admin/packages/<id>/restore      # 駁回主張：恢復下載
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H "content-type: application/json" -d '{}' https://<api>/api/v1/admin/packages/<id>/remove   # 永久撤下並記指紋（預設記這個包上傳時宣告的指紋；有疑慮時帶 {"fingerprint":"<64 位 hex>"}，那是你向原作者要了金鑰、解密看過內容之後自己算的）
```

已經永久撤下的不能恢復（密文已刪除）。

## 本機開發與測試

```bash
node scripts/build-books-site.mjs        # 建置網頁到 books-site/dist
cd books-site && wrangler d1 execute siios-books --local --file=schema.sql   # 第一次：建本機資料表
cd books-site && wrangler dev --local    # 本機跑 Worker（D1 是本機模擬，不連 Cloudflare）
node --test tests/unit/books-worker.test.mjs tests/unit/books-d1-store.test.mjs   # Worker 與儲存層（用 Node 內建 SQLite 當 D1，需要 Node 22.13 以上；假 Turnstile、假寄信服務）
```

本機用 `.dev.vars`（不要進 git）放 `TURNSTILE_SECRET`、`SALT_SECRET`、`CONTACT_EMAIL`、`MAIL_API_KEY`；要測 Turnstile 與寄信，可以用 `TURNSTILE_VERIFY_URL`、`MAIL_API_URL` 指向本機的假伺服器（見 `tests/` 的做法），不會連到真的服務。

## 隱私與限制（也寫進了隱私權政策）

- 書庫**看不到內容**，所以**無法自動審查**，也沒辦法替你判斷什麼是違規；處理靠原作者自助＋你處理爭議。你仍然是「提供儲存的人」，各地法規不同，請自行確認。
- 不存 IP：限流計數用「`HMAC(每天換鹽, IP)` 的前 32 字元」當 key，兩天內由排程清掉，無法還原成 IP，也不能跨天串起同一個人。Cloudflare 作為基礎設施本身看得到連線的 IP，依它自己的政策。
- 書庫知道「哪個查詢碼被取用」（沒有這個就沒辦法服務），但不知道是誰、不記次數、不記時間序列。
- Turnstile 是 Cloudflare 的第三方服務。
- 密文不會自動過期：久沒更新的書一直放著（D1 免費方案滿 500 MB 後不能再上傳，不會扣款；每天的讀寫額度用完時回錯誤，隔天恢復）。
- **貼圖的內容沒辦法自動檢查**：掃描只看得到名稱，看不出圖；書庫又只存密文。靠上傳者的聲明、讀者回報與主張（拿到金鑰就能在 `claim.html` 讓它立刻停止下載）處理。
- **不收 SillyTavern 現有的角色卡**：作者頁不收角色卡或世界書的檔案（SillyTavern 的卡是用 PNG、JSON、YAML、CharX、BYAF 檔案在傳；管理者的後台匯入除外），內容只能自己打字或貼上；寫著 SillyTavern、酒館角色卡等字眼，或角色卡裡有 `{{char}}`、`{{user}}`、`<START>` 這類標記的，作者頁不給上傳、App 也不匯入（`findStContent`）。伺服器只拿得到密文，擋不了把字眼改掉、自己重新打字，或改網頁程式的人。
- 沒有作者簽章：任何人都能在包裡寫別人的名字（第二版再做）。
- 原作者的身分沒有驗證：任何拿到金鑰的人都能提出主張，讓這個包暫停下載至少 7 天（直到上傳者異議或你處理）。這是自助處理的代價，所以有次數上限、Turnstile、指紋對照與管理員端點。
