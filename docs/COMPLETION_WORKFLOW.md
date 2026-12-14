# 完工工作流（掃描於 2026-10-19）

來源：`.kilo/plans/*`、`IMPROVEMENTS.md`、程式碼中的 TODO/「尚未實作」標記、殘留檔案。
重點：**多數項目是「程式碼已寫、但從未驗證」**，不是沒寫。每個階段完成後勾選、commit，再進下一階段。

狀態圖例：🔴 確定未做 ／ 🟡 有程式碼但未驗證 ／ ⚪ 清理

---

## 2026-12-07 重新掃描：現在真正沒做的（以本節為準）

下面的「階段 0–6」清單與 10-20 的狀態表寫於 10 月，已過時。本節逐項對照 origin/main 的程式碼與各文件後整理。

**舊清單說沒做、其實已不成立**
- 階段 1（截圖、mcp-market 模板、聊天主題）、階段 2–4、階段 6 刷新保護：都做完了。
- 「沒有任何自動測試」：`npm test` 現在涵蓋全 App 的核心邏輯（c7aff154 時 978 項、976 通過、0 失敗、2 略過）。
- `js/activity-router.js`（死碼）已刪、`syncBilibiliCookieToGitHub` 已不存在、`mcp-worker/package.json` 有 `"type":"module"` 與 test 腳本。
- ✅ `.kilo/plans/` 剩的兩份（Bilibili 播放、紫微 MCP）勾選框已過時：Bilibili 改成只嵌入播放器，紫微已改自建並可自訂網址；2026-12-08 已搬到 `.kilo/plans/archive/`，`plans/` 現在只剩 `archive/`。`bilibili-worker/src/` 那 8 個非正式版檔案也早就不在了（只剩 `index.js`）。
- `docs/DISCORD_COMPLETION_REPORT.md`、`DISCORD_INTEGRATION.md` 未勾的是「未來想法」（私訊、Dashboard、語音頻道…），不是缺漏；`GITHUB_ACTIONS_GUIDE.md` 未勾的是部署檢查表，實際上 `data/` 每天都有自動更新的 commit，已在運作。

**程式面真的還沒做（已用程式碼核對）**
- ✅ 回覆「自我檢查」（`js/api.js` 的 `verifyReply`）原本每則回覆都多打一次 API 且關不掉；已加開關（設定 → API 設定 → 回覆檢查，`verify_reply_enabled`，**預設關閉**），判斷在 `core/api-response.js` 的 `shouldVerifyReply`，有單元測試。舊使用者升級後也是關的。
- ✅ 各 App 經 `saveInteractionMemory` 寫記憶時不看記憶總開關（關掉時照寫、只是不會被讀；聊天室本身有擋）：使用者決定**維持這個行為**，只把說明寫清楚（設定頁「啟用記憶系統」下方、說明頁、README），程式沒改。關著時也不會跑遺忘整理與記憶消化。
- ✅ 輔助觸控的「截圖」手機瀏覽器多半不能用，原本選單照常列出、點了只會報錯；現在瀏覽器沒有 `getDisplayMedia` 就不列（浮動按鈕選單與設定頁清單都是），桌面不變。只在桌面無頭 Chrome 驗證（正常與拿掉 API 兩種），iPhone 沒實機看過。
- 🟡 谷子（見 `GUZI_RESEARCH.md` 的「還沒做／限制」）：（2026-12-09 已做，見 `GUZI_RESEARCH.md`：營業時間跨午夜、圖鑑清單分批畫〔一次 50 件、按「再顯示」〕、角色收藏統計改查表〔348 → 0.8 ms〕、店休時按鈕到開店時間自動恢復、系列批次設定〔選取多件；改系列名稱＝篩出來全選〕、3D 展示台〔工藝在 3D 真的反光、視角／燈光／背景／放大／匯出效果圖；第二批：材質〔14 種底材、上傳貼圖、粗糙度與金屬度〕、自訂環境光〔.hdr 或全景照片〕、掛件與桌面場景、尺寸毫米數、專注預覽〕）；約會立繪與專輯封面接 `vision-describe.js`（2026-12-11 已做，見 `GUZI_RESEARCH.md`）。
- ✅ iOS 外觀的 App 切換器（`js/core/app-switcher.js`）卡片原本只有大圖示：現在改成該 App 的「畫面縮圖」，另加「全部清除」鈕（2026-12-11 已做）。縮圖不是真截圖（網頁沒有可靠的截圖方法，Safari 又不讓畫面轉成圖片時帶外部圖與字型），是 `js/core/thumbnail.js` 把底色、圓角、同網域圖片畫出來，文字與圖示畫成色條的「模糊截圖」；停手 1.5 秒或打開切換器前拍，存在 localStorage 的 `sx_recent_thumbs`（每張約 3～10 KB、只留最近使用清單裡的 App；深色模式連同濾鏡一起存）。沒有縮圖的 App 退回圖示卡片。WebKit 與 Chrome 驗證過（拍一張 5～15 ms，CPU 降速 4 倍 17～29 ms）；iPhone 實機沒看過。
- ✅ 世界書匯入：使用者回報手機匯不進 Markdown／txt（2026-12-11 已修）。選檔不再設 `accept`（iOS／安卓的檔案選擇器不認得 `.md`，設了副檔名篩選會把它反灰；**這是根據已知行為的推測，手機實機沒驗到**）；讀檔改用 `decodeText`（`js/core/worldbook-parser.js`）判斷編碼——Windows 舊版記事本的 txt 是 Big5／GBK／UTF-16，原本會讀成亂碼而且沒有提示，現在讀對（Big5／GBK 是推測的，會提示），非文字檔會說不是文字檔；貼上框加「插入範例格式」與寫法說明，可以直接在手機上寫。WebKit 與 Chrome 手機規格驗證過；UTF-8 的 md／txt 本來就能匯入。
- ✅ AI 撰寫世界書（2026-12-11 已做，使用者要求）：世界書主頁多「AI 撰寫世界書」（`/ai-worldbook`，和匯入頁共用同一套預覽與匯入，`js/apps/world-info/ai-worldbook.js`＋`js/core/worldbook-ai.js`）。使用者寫簡介、勾想要的類型（世界規則／地點／組織與勢力／重要人物／道具與技術／歷史與傳說／日常與風俗）、選 5／8／12 條、可補充；按「請 AI 撰寫」**才會送出**（預設不會花 token，頁面寫明送到哪個 API 主機）。AI 回覆沿用手動寫的格式（`# 標題／關鍵字：甲, 乙／內容`），交給既有解析器：沒有關鍵字＝一直帶入、有關鍵字＝出現才帶入；提示詞限制「一直帶入」的條目最多 1～3 條（每則訊息都送、花 token），其他都要有關鍵字。結果先進預覽（點內容展開全文、可取消勾選），再按一次會追加並請 AI 避開已有條目；AI 沒照格式分條目、API 沒設或連不上都有提示。頁面內有 7 段「怎麼寫世界書」教學（含怎麼寫簡介給 AI），說明頁也有一行。WebKit 與 Chrome 手機規格用假 AI 驗證過；**沒用真的模型跑過**，寫出來的品質要你實際試。
- 🟡 舊文件提過、這次找不到對應程式：記憶 3c Turso 同步（無用戶端，也沒列入需求）。是否還要做要由使用者決定。
- ✅ Wiki「帶入當前角色」（2026-12-11 已做）：單人聊天室的「＋」選單開 Wiki 會直接開到該角色的頁面（`/personal-wiki/c/角色編號`）。世界觀設定沒做：它的資料所有角色共用、沒有角色欄位，沒有東西可帶。
- ✅ 世界書「整本書」（2026-12-11 已做，使用者選了評估裡的做法 B）：世界書可以歸成一本書，整本開關、只給特定角色用（不勾角色＝所有角色）。
  - 資料：書存在設定庫的 `worldbooks`（`{ id, name, enabled, character_ids, created_at }`；備份與還原自動帶走、不升級 IndexedDB）；四個條目清單的條目各自用 `book_id` 指向書。**沒有 `book_id`（舊資料）或書已不存在＝不屬於任何書，行為跟以前完全一樣，沒有做資料遷移。**判斷邏輯在 `js/core/worldbooks.js`（純函式，有單元測試），讀寫在 `js/core/worldbook-store.js`。
  - 帶入：聊天（`world-info-loader.js`，角色取 `options.characterId`，沒給就用聊天室綁的角色）、各 App（`app-context-builder.js`）、劇場掛載、約會的關係判斷都只帶入該角色用得到的條目。群聊每位成員回覆時各自帶自己的角色編號（`api.js` 的 `groupStream` 傳 `characterId`），所以綁給某角色的書只在那位成員說話時有效（讀程式確認，沒在真的群聊跑過）。**沒指定角色（`buildAppContext({})`、聊天室沒有角色又沒給編號）只算不限角色的書。**Discord 同步不分角色，所以只送不限角色且已啟用的書。
  - 畫面：世界書主頁新增「我的世界書」（`book-pages.js`：書的清單、一本書的設定／條目／刪除、把現有條目收進書的挑選頁）；條目編輯頁有「所屬書」；四個清單標出書名與停用；匯入與 AI 撰寫的預覽多了「放進哪本書」（預設新書，可指定適用角色；之後預設接著放進同一本；全部同名被略過就不建空書；覆蓋同名條目會搬進該書、沒指定書就不動）。
  - 內建世界書（2026-12-11 使用者要求，後做）：安裝內建世界書（`builtin-worldbooks.js`）會自動建成一本書，書名是清單上的名稱，啟用、不限角色（所以行為跟以前一樣），書上記 `source: 'builtin:<名稱>'`，重裝時用它找回同一本（改過名也一樣；書被刪掉才會重建）。新增與被「覆蓋」的條目都放進這本書，「跳過」的不動；這次沒放進任何條目的新書（全部同名被略過、或安裝失敗）會自動刪掉，不留空書。以前裝的一般條目：重裝選「覆蓋」會被收進書，選「跳過」維持原樣（也可用「加入現有條目」）。`worldbook-installer.js` 的 `importWorldbook`／`importWorldbookWithPrompt` 多了 `{ bookId }`。
  - 角色卡附帶的世界書（2026-12-11 使用者要求，再後做）：匯入其他來源（`import-settings.js`）勾「一併匯入附帶的世界書」時，每張卡建一本書，書名「角色名的世界書」，啟用、**只綁給這張卡建出來的角色**（`applyImport` 的結果多了 `byDraft`：卡片草稿 → 建出的角色）。條目照舊用「跳過」模式匯入；全部同名被略過就刪掉那本空書。沒勾就不匯入，跟以前一樣。注意：跳過的同名條目留在原處（可能是別本書或一般條目），所以同一張卡匯入第二次、或兩張卡有同名條目時，後匯入的角色看不到被略過的那幾條（以前它們是一般條目、所有角色都看得到）。某張卡的書寫入失敗時：這本書連同寫到一半的條目一起收掉（「跳過」只會新增，全是這次寫的），角色保留，畫面照樣顯示匯入完成並提示該卡的世界書沒匯入成功；不會當成整個匯入失敗，免得重按一次重複建角色。
  - 刪書與還原備份（2026-12-12 自查後補）：刪的是「只給特定角色用」或「已停用」的書、又選「保留條目」時，條目會一併改成停用（`isRestricted`、`deleteBook(id, { disableEntries })`；選項寫「保留條目（先全部停用）」），不然條目一離開書就變成所有角色都用得到；不受限的書維持原樣（保留成一般條目、照常生效）。還原備份時書的清單與本機的合併（`mergeBooks`，同 id 以備份為準、本機獨有的書保留、備份已刪的書不處理），不再整份覆蓋；本機檔案、GitHub、Google Drive 三種還原都走 `importAllData`。
  - **沒做、刻意留著：**綁定的角色被刪掉後，書會變成誰都用不到（畫面會寫「綁定的角色已不存在」，到書頁重新勾選即可）；沒有「整本匯出」；沒有依聊天室（而非角色）綁定。
  - 驗證：單元測試 1046 通過；手機規格 WebKit（iPhone 15 Pro）腳本——核心與帶入 15 項、管理畫面約 30 項、匯入進書 19 項，既有的匯入 11 項與 AI 撰寫 21 項也都過；內建世界書建成書另有 26 項（新裝、重裝覆蓋／跳過、改名後重裝、舊條目收進書、全部略過與失敗不留空書、整本停用不帶入）加上 38 個內建世界書全部裝一遍（全域 267／關鍵字 102／劇場 18 條都帶 `book_id`）；角色卡附帶世界書 13 項（兩張卡各一本、只綁各自角色、別的角色不帶入、沒勾不匯入、全部略過不留空書）。**沒在 iPhone 實機驗過，沒用真模型跑 AI 撰寫。**

**需要真機、真帳號或真實 AI 才能驗（程式已寫、測試用模擬）**
- iPhone：谷子 3D（WebGL；含上傳 .hdr 的解碼與記憶體、專注預覽的全螢幕）、音樂的靜音鍵／連續播放／下載 WAV 與 zip、輔助觸控與小工具的觸控拖曳、鍵盤與安全區域。
- 真帳號：Notion 同步、Workers AI 的 bge-m3 與合成服務實際生成、YouTube／Bilibili 嵌入播放時間、Discord 真實頻道。
- 真實 AI：約會 `<affection>` 標籤是否穩定、「討厭的事」是否不再被提起、谷子店營運標示與 CD／黑膠／卡帶 `disc` 欄位的實際輸出、音樂命名品質。
- 真人感受：街機廳高手關卡的實際難度。

**2026-12-12 上架前自查（使用者要求「補驗沒跑過的、列出還差什麼才能上架」）**
- ✅ 這輪補驗了（手機規格 WebKit，本機假 AI／假 Worker，全過）：從「設定 → 備份」實際下載備份檔、再從「從檔案還原」選檔還原，書的清單合併正確（13 項）；群聊用假 AI 實際送訊息並按「生成回應」，綁給某角色的書只在那位成員說話時帶入（含停用、改綁兩個對照，9 項）；劇場生成劇本、約會依世界書判斷關係、Discord 同步世界書這三條原本只讀過程式的帶入路徑（各自含對照）；離線：安裝後斷網重新整理、換頁都開得起來；離線快取清單 369 個檔案全部 200、與磁碟上的 js／css 一致；全專案沒有寫死的金鑰。
- ✅ 前幾天功能用目前的 main 重跑（全過）：App 切換器 21＋縮圖 13＋Chrome 真觸控 10、看圖辨識 22（Chrome；這台電腦的 Playwright WebKit 連標準 WAV 都播不出、`<audio>` error 4，所以「陪聽」那一項只能在 Chrome 驗）、世界書匯入 11／AI 撰寫 22／書的資料與帶入 16／匯入進書 19／內建世界書 26、聊天 17、外觀與安卓 87、iPhone 多機型版面 157、主畫面 50 個 App 圖示逐一點進去 68（唯一未過是「角色 Wiki 找不到返回鈕」：舊的偵測限制，Wiki 的返回鈕在頁首右側，見 `docs/自我檢測.md`）。
- ✅ 這輪抓到的「離線要第二次連網載入後才完整」已修（見下面第 1、2 項）：原因是 `sw.js` 預先快取 Tailwind 時，`cdn.tailwindcss.com` 會 302 轉址、轉址回應沒有 CORS 標頭，`cache.add` 一定失敗（被 `allSettled` 吞掉），字型檔又是執行時才抓；第一次安裝時 `app.js` 刻意不重新載入頁面，所以要到第二次連網載入才進快取。現在這些全部自架、安裝時就一起快取。
- ✅ 第 1～3 項做完後的驗證（2026-12-12，手機規格 WebKit 與 Chrome／Pixel 7，都過）：
  - 全專案 101 個頁面、約 7,100 個元素，舊版（CDN）與新版（自架）逐元素比對 computed style（含 chat、世界書、編輯頁等帶編號的頁面）：舊版 Tailwind 即時產生的 396 條規則，新版全都有（缺 0 條）；樣式差異都能歸因——隨機內容（淘寶、Twitch 的隨機縮圖與觀看人數，同一版跑兩次也會不同）、SVG 小圖示的寫法不同（forms 外掛的下拉箭頭、單選點、勾選，3 組實際畫成 64×64 像素逐點比對，0 點不同）、設定頁與備份頁新增的格子與按鈕、外觀編輯器的「套用範圍」多了一個「隱私權政策與使用條款」選項（所有註冊的頁面都會列進去）。**比對中抓到一個真差異並修掉：**Inter 原本只留 latin 子集，AO3 語言按鈕「Русский」的西里爾字母掉到系統字型、寬度 79→74 px；現在 Google 給的每個子集都留（34 個字型檔，1.67 MB），按鈕寬度與舊版完全一樣。
  - 連線：第一次載入加逛 6 個頁面，新版連到的外部網站 0 個（舊版 5 個：fonts.googleapis.com、fonts.gstatic.com、cdnjs.cloudflare.com、cdn.tailwindcss.com、cdn.jsdelivr.net）。
  - **第一次安裝後立刻斷網**（中間沒有第二次連網載入）：新版 WebKit 與 Chrome 都過——離線快取 406／408 項、重新整理後 Tailwind 樣式有套用、Material Symbols 與 Font Awesome 字型載入、7 個頁面（含隱私權政策與使用條款）都真的進得去、0 個失敗的請求；同一支腳本跑舊版：Tailwind 沒套用、圖示字型沒載入、`Can't find variable: tailwind`、3 個網站的請求失敗。
  - **升級路徑**（已經裝了舊版的人）：同一個網址先提供舊版（v309）讓 service worker 裝好，再把網站換成新版並讓瀏覽器檢查更新——WebKit 與 Chrome 都過：新 service worker 接手、新快取 v310 裝好（417 項）且舊的 v309 刪掉、頁面改用自架的 tailwind.css／fonts.css、之後 0 個外部連線、升級前建立的資料都還在、升級完立刻斷網重新整理樣式與圖示字型正常、4 個頁面進得去。
  - 隱私權政策與使用條款：設定頁兩格、內文與返回鈕、兩頁互相切換、`privacy.html`／`terms.html` 可以開；清除所有資料：輸錯字不刪、另一個 SIIOS 分頁開著也刪得掉、資料庫被別的分頁握著時畫面說明在等且不清一半、對方放手後自己完成，刪完回到年齡確認畫面（資料庫只剩重新建立的那一個）。
  - 既有回歸（新版）：單元測試 1063（1061 通過、2 略過）；切換器 21、縮圖 13、世界書各項（匯入 11／AI 22／核心 16／匯入進書 19／內建 26／管理畫面 28／卡附書 13／刪書與還原 12／備份還原 13／群聊 9／帶入路徑 11）、聊天 17、外觀與安卓 87、iPhone 多機型版面 157、主畫面 68（唯一未過仍是「角色 Wiki 找不到返回鈕」的舊偵測限制）。
  - **順便發現、沒修（舊的）：**`js/scroll-handler.js` 在換頁後 100 毫秒才把 `.app-container` 設成 inline 的 `display:flex`，但音樂、AO3 自己的 CSS 是 `display:grid`，兩邊誰先到決定最後是 grid 還是 flex，新舊兩版都會隨機翻轉。
- ✅ 免責聲明做完後的驗證（2026-12-13，iPhone 15 Pro 與 iPhone SE（320×568）規格的 WebKit、Pixel 7 的 Chrome，都過）：單元測試 1065（1063 通過、0 失敗、2 略過；新增兩項：免責聲明五點的內容與程式實際行為一致〔研究參與預設關閉〕、三個顯示位置都有）；瀏覽器每個引擎 15 項——全新資料第一次開啟出現年齡確認畫面、五個重點都在、畫面比一屏長時最上面沒被切掉且能捲到最底按到「確認」、沒選生日按確認會提示、填完進 App、重新整理後不再出現；設定裡隱私權政策／使用條款頁最上面有免責聲明（在正文第一個標題前）；設定頁兩格說明提到免責聲明；清除資料後回到第一次開啟、免責聲明又出現；`privacy.html`／`terms.html` 頂端有免責聲明、不橫向捲動；離線快取裝好（417 項）後斷網（外部網站確認連不上），回到第一次開啟的畫面仍完整（從離線快取載入）。既有回歸：清除資料 22／22（WebKit、Chrome）、第一次安裝後離線 16／16（WebKit、Chrome）、切換器 21、聊天 17、iPhone 多機型版面 157，全過。**沒驗：**真 iPhone。
- ✅ 第 9～11 項做完後的驗證（2026-12-13，iPhone 15 Pro 規格 WebKit 與 Pixel 7 的 Chrome）：單元測試 1081（1079 通過、0 失敗、2 略過）。**抽卡機率**：入口頁與祈願主畫面（直式、旋轉成橫式）機率字完整在畫面內、在抽卡鈕上面；三個遊戲的「機率說明」數字都和設定一致；**用真的畫面按鈕連抽 1 萬次（WebKit）量到每 71.4 抽一個 5★（5★ 1.40%），Chrome 3,000 抽 69.8 抽（1.43%）；說明頁寫平均 69.7 抽（約 1.43%）**，在誤差內。**致謝頁**：設定頁三格、App 內六個區塊與 10 個可點連結（另開分頁）、返回、`credits.html` 六區塊 11 個連結不橫向捲動；**10 個網址實際連線全部連得到**（unsplash.com/license 對腳本回 401，用瀏覽器開正常）。**商店素材**：Chrome 解析 manifest 零錯誤、可安裝性檢查除了 Playwright 分頁一定有的「無痕不能安裝」之外沒有錯誤、10 個圖示與截圖網址都 200 且實際尺寸對；不透明圖示逐像素確認 alpha 全是 255；WebKit 載得到 180×180 的主畫面圖示。**這輪測試抓到並修掉三個問題：**新增的設定卡用了編譯好的 CSS 裡沒有的 `bg-slate-700`（`npm run build:css` 後補上）、`credits.html` 在手機寬度因為長網址橫向溢出（加 `overflow-wrap:anywhere`）、iOS 截圖拍成 1290×2217 不是 App Store 的 1290×2796（Playwright 預設只有 739 高，改明確指定 430×932）。既有回歸（新版）：免責聲明 15、清除資料 22＋22、第一次安裝後離線 16＋16、切換器 21、聊天 17、外觀與安卓 87、iPhone 多機型版面 157、主畫面逐一點進去（唯一未過仍是「角色 Wiki 找不到返回鈕」的舊偵測限制）。**沒驗：**真 iPhone／真 Android。
- ✅ **活動同步（Chrome 外掛＋PWA）找到並修好 7 個問題**（2026-12-13；使用者要求確認這個功能能不能用，實測後發現 repo 原樣連 Chrome／Edge 都裝不進去）：① `activity-extension/assets/` 是空的、`manifest.json` 引用的 `icon16/48/128.png` 從來沒進過版控 → 補上（`scripts/store/capture-store-assets.mjs icons` 從 App 圖示縮出）；② Twitter／Instagram／Facebook 偵測器各有 4 行開頭多了 `+`（2026-10-16 的 3c023a30 貼壞的 patch）→ 語法錯誤、整個 content script 不會跑；③ `instagram.js` 第 206 行引號寫錯，修掉 `+` 後仍是語法錯誤；④ `popup.html`／`options.html` 的 `<script src="src/popup/popup.js">` 從外掛根目錄算，實際指到 `/src/popup/src/popup/popup.js`（404）→ 設定頁沒有開關、存不了，彈出視窗按鈕是死的；⑤ 「摘要」隱私等級整包 `metadata` 送出，洩漏完整網址與影片 ID → 只留時長；⑥ PWA 隱私設定頁預設選中「詳細」：`createElement` 把 `checked: false` 寫成屬性 `checked="false"`（瀏覽器當成已勾選）→ **只開兩個開關、沒碰等級就保存，等級會悄悄變成最寬的 detailed**；根因在共用的 `createElement`（布林值且是 DOM 屬性時改成設屬性值），同時修好保留天數下拉永遠選到最後一個（90 天）、聊天 API 設定的「啟用記憶系統」核取方塊；⑦ `ActivityDB.create` 只存固定欄位，外掛「摘要」等級放在 `summary.title` 的標題被丟掉 → 角色的活動摘要只剩次數（`activityTitle()`；`update` 也套用；同步時把修好之前存下、標題是空的舊紀錄補回標題，雲端那一份也不會被沒標題的舊紀錄蓋掉）。外掛版本 1.0.0 → 1.0.1，sw v313。**手機端的事實：**手機瀏覽器（Android 的 Chrome、iPhone 的 Safari／Chrome）裝不了擴充功能，手機上只有 PWA——加入同一個 Gist 接收電腦外掛上傳的活動、自動同步、手動記錄會上傳；`docs/ACTIVITY_SYNC_DESIGN.md` 裡的 iOS／Android 原生 App 是設計稿，沒做（已在文件開頭註明）。
  - 單元測試 1097（1095 通過、0 失敗、2 略過；新增 `activity-extension.test.mjs` 12 項與 `create-element-boolean.test.mjs` 4 項：manifest 引用的檔案與圖示尺寸、每個外掛檔案語法、沒有 `+` 殘留、HTML script 路徑、三種隱私等級送出的欄位、標題不丟、`createElement` 布林屬性）；對修之前的程式，外掛那 6 項與 `createElement` 3 項會失敗。
  - **真瀏覽器實測**（電腦 Chrome 158 與 Edge 159 用 Playwright＋CDP `Extensions.loadUnpacked` 載入 repo 裡的外掛、假的 GitHub Gist API 與假的社群網站頁面，沒有連真網站、真 Token；手機是 Chrome 引擎模擬 Pixel 7、WebKit 模擬 iPhone 15 Pro，不是真機）：外掛載入 → PWA 啟用同步取得 Gist ID 與金鑰 → 外掛設定頁填入並儲存 → 彈出視窗啟用 → 逛四個網站，四個偵測器都啟動、各記到「瀏覽」「按讚」共 8 筆、35 秒後仍是 8 筆（沒有重複）→ 按「立即同步」→ Gist 是 AES-GCM 加密、解得開 → 三種等級送出的欄位正確（basic 無標題無網址；summary 有標題、`metadata:{}`；detailed 帶網址）→ PWA 同步、隱私設定頁預設 basic、只開開關不碰等級存成 basic → 聊天室送給 AI 的請求帶「用戶最近活動」且 Twitter／Facebook 也有標題；手機端模擬：加入同步下載 11 筆、錯誤金鑰有清楚的錯誤、設定、聊天室請求帶活動摘要、重新打開 PWA 約 6 秒後自動同步到電腦剛上傳的新活動、手機手動記錄上傳且沒有蓋掉電腦上傳的、舊紀錄補回標題；真的 `api.github.com` 對三種環境的跨來源請求都能通。**沒驗：**真 Android／iPhone、外掛連真的 GitHub（要真 Token）、Android Chrome 以外支援外掛的手機瀏覽器（Kiwi、Edge、Firefox Android）。
  - **隱私等級一次性遷移**（2026-12-13，使用者決定「自動改回基本」，sw v314）：修好 `createElement` 之前，隱私設定頁沒點等級就按「保存設定」會因為 `checked="false"` 悄悄存成最後一個選項「詳細」，而且分不出哪個「詳細」是使用者自己選的。`js/core/activity-privacy-fix.js` 的 `fixBuggyPrivacyLevel`：在 `app.js` 的 `initDB()` 之後跑一次，`global_level` 是 `detailed` 就改回 `basic`（其他欄位原封不動；`basic`／`summary` 連寫入都不做），改到才跳一次提示。**旗標存在 `SettingsDB` 的 `activity_privacy_level_fix_v1`，不能放進隱私設定那筆紀錄**——「保存設定」整筆覆蓋會把旗標洗掉，使用者之後自己選的「詳細」就會再被改回去；沒有設定紀錄的新使用者也要記旗標。`platforms[*].level` 沒有任何地方讀，沒動。單元測試 `activity-privacy-fix.test.mjs` 8 項（六種故意寫壞的版本都被抓到）；瀏覽器實測（同一個伺服器切換「舊版＝修之前」與「新版」，同一個分頁真的升級）Chrome 158／Edge 159／模擬 Pixel 7／模擬 iPhone 15 Pro 各 23 項全過。
- ✅ **不再匯入 SillyTavern（酒館）角色卡**（2026-12-14，使用者要求；sw v316）：「匯入其他來源」解析出酒館卡（PNG／JSON）後用 `refuseTavernCards` 拿掉角色、只留說明；世界書匯入遇到整張卡的 JSON 也不收（`isTavernCardText`，Lorebook 最外層有 `entries` 不算）；Char 設定提醒、說明、設定入口、README 文字同步。解析器 `parse.js` 沒改。聊天紀錄與使用者人設照舊；以前匯入的角色照舊。下面一條裡「SillyTavern 卡要勾我已看過」的部分因此不再適用。
- ✅ **禁止照搬別人的角色卡：規則＋來源標記＋不能匯出**（2026-12-13，使用者要求；sw v315）：
  - **規則**寫在五個地方，用同一份文字（`js/core/card-source.js` 的 `CONSENT_LABEL`／`RULE_SHORT`／`LOCK_NOTE`）：README、使用條款（`legal-text.js`，`terms.html` 已重新產生）、「設定 → Char 設定」頁與角色頁、匯入畫面最上面、說明。**匯入時每張卡都要勾「這張卡是我自己的，或已取得作者同意」**（`import-settings.js` 的 `ready`：非 SillyTavern 卡也要；SillyTavern 卡另外要勾「我已看過」；所有卡一開始都不勾選，沒勾同意連「要匯入」的勾選框都是停用）。被擋下的卡（涉及未成年）照舊，沒有同意框。
  - **來源標記＋鎖**是同一件事：角色身上有 `card_source`（`kind`／`creator`／`version`／`file`／`imported_at`／`consent`）就是「匯入的卡」。匯入時由 `buildCardSource` 產生、`createCharacterFromDraft` 存進角色；`parseTavernCard` 新增讀 `creator`／`character_version`（v2／v3 卡才有，v1 沒有）。Char 設定列表顯示「🔒 匯入的角色卡 · 原作者」，角色頁最上面顯示來源／原作者／版本／檔名／匯入時間＋「不能匯出或分享」。`canExportCharacter(char)` 是之後任何「把角色內容送出 App」的功能都該先問的函式。
  - **目前實際擋住的**：聊天室「匯出聊天記錄」的 HTML 對匯入的卡不帶頭像（頭像就是卡的圖；自己建的角色與舊版匯入的角色照舊）。App 本來就**沒有**「匯出單張角色卡」的功能，所以沒有別的按鈕可擋。
  - **技術上擋不住／刻意不擋**：① 整包備份（本機檔、GitHub、Google Drive、Discord 備份檔）要能還原，所以仍然包含匯入的卡；`card_source` 會一起保存，還原後鎖仍在（`importMany`／備份還原都是整筆保留欄位），而且聊天室紀錄裡本來就有角色說明的副本，硬把角色拿掉也沒用；備份頁加了一行提醒。② 同步到使用者自己的 Discord Worker 是給使用者自己的機器人用，不算分享。③ 複製貼上、截圖、手抄防不了。④ **這個規則之前匯入的卡沒有來源紀錄，不會被標示或鎖定**：無法可靠分辨「別人的卡」和「只用名字建出來、後來被使用者自己填寫的角色」，硬補會誤鎖使用者自己的卡。⑤ 同意是自己聲明、App 驗證不了；「原作者」是卡片自己寫的，可能空白或不實。⑥ 因為驗證不了「是我自己的」，**所有匯入的卡一律鎖定**（包含使用者匯入自己的卡）；要能匯出就在 App 裡自己建立。⑦ 「貼上文字請 AI 整理成角色」也走同一個匯入清單，一樣要勾同意、一樣鎖定。
  - 單元測試 `card-source.test.mjs` 8 項（七種故意寫壞的版本都被抓到：匯入的卡也能匯出、不用勾同意就能匯入、預設就勾選、HTML 匯出照樣帶頭像、匯入時沒存來源、使用條款沒寫禁止、沒讀原作者）；全部單元測試 1113 項（1110 通過、0 失敗、3 略過：新 worktree 沒有 node_modules，Tailwind 與紫微兩組自動略過）。瀏覽器實測（匯入 JSON、PNG、v1 與會被擋的四張卡）iPhone 15 Pro WebKit／桌面 Chrome 158／Edge 159／Pixel 7 各 24 項全過：沒勾同意匯入不了、只勾「我已看過」也不行、勾了才建立（沒勾的那張沒進來）、`card_source` 內容正確、列表與角色頁的標記、自己建的與舊版匯入的角色沒有標記、HTML 匯出有無頭像、備份→刪除→還原後標記還在、重開 App 後仍在。**沒在 iPhone 實機驗過。**
- 沒重跑：iOS 模擬器（`ios-system.mjs` 要 Appium＋macOS）與安卓模擬器的雲端測試（`ci/device-test` 分支，上次 12-10；要重跑就把 main 併進那個分支再推，約半小時以上，會用 GitHub Actions 分鐘數）；iOS 滑動手勢從來沒在真 Safari 驗過。

**要「可以直接上架」，還差什麼（依影響排序；通路不同，要做的也不同）**
1. ✅ **Tailwind 改成建置好的 CSS**（2026-12-12 已做）：`tailwind.config.js`（內容照搬以前 `index.html` 內嵌的設定，forms 0.5.10、container-queries 0.1.1，和 Play CDN 當時載入的一樣）＋`npm run build:css` 產生 `css/tailwind.css`（約 35 KB，放在其他 CSS 後面，位置和以前 Play CDN 產生的 `<style>` 一樣，層疊順序才不變）；`index.html` 不再載入任何外部網址。有裝 `node_modules` 時，`tests/unit/sw-assets.test.mjs` 會重新建置並檢查 `css/tailwind.css` 是最新的。驗證：新舊兩版逐頁逐元素比對 computed style（見下面「驗證」）。
2. ✅ **其他 CDN 改成自架**（已做）：Google Fonts 五個字型（）與 Material Symbols → `css/fonts.css`＋`assets/vendor/fonts/`；Font Awesome 6.5.1 → `assets/vendor/fontawesome/`；idb 8.0.4 → `js/vendor/idb.js`；授權文字在 `assets/vendor/licenses/`，來源與版本在 `assets/vendor/README.md`。`sw.js` 的 `CDN_HOSTS` 只剩 `cdn.jsdelivr.net`（three.js 與 JSZip 仍是用到才下載）；`scripts/update-sw-assets.mjs` 現在也會把 `assets/vendor` 的 `.woff2`／`.css` 列進離線快取。**沒做：**three.js（3D）、JSZip（MCP 市集）還在 jsDelivr，離線時這兩個功能要先在線上用過一次才有。
3. ✅ **隱私權政策與使用條款**（已做）：文字在 `js/core/legal-text.js`（單一來源），App 裡 `設定 → 隱私權政策／使用條款`（`js/apps/legal`）與網站上的 `privacy.html`、`terms.html`（`node scripts/build-legal-pages.mjs` 產生，測試檢查是最新的）共用。**這是我依程式實際連的服務寫的草稿，不是律師審過的法律文件，上架前請你自己讀過、補上你的聯絡方式（現在只留 GitHub Issues）、確認「13 歲以下不適用」等取捨。**＋**清除所有資料**（已做）：`設定 → 資料備份與還原` 最下面，要輸入「清除」才會執行；做法是先設旗標、重新載入，在資料庫還沒開起來前刪掉所有 IndexedDB 與 localStorage／sessionStorage（`js/core/data-reset.js`，`app.js` 的 `init` 一開頭呼叫）；別的分頁握著資料庫時會明講在等、對方放手後自己完成，不會先清一半。**取捨：**出生日期也會一起清掉，所以清除後可以重新填一個生日（年齡確認本來就是自行申報，還原備份時刻意不覆蓋生日，清除則是你要求的「全部刪掉」）。
4. 🔴 **向第三方 AI 送資料的事前揭露與同意**：App Store 5.1.2(i)（2025-11 起）要求把個人資料分享給第三方 AI 前，要明講送什麼、送給誰、並取得使用者同意，只改隱私政策常被退件。本專案是自備 API Key（聊天內容、角色設定、圖片網址會送到使用者自己設的服務）；要在第一次使用時加一個明確的同意畫面。**2026-12-13 的免責聲明已在第一次開啟時寫明「你送出的內容依你選的 AI 服務自己的政策處理」，但那是告知，不是逐項的同意畫面；只上 PWA／Sideloadly、不上 App Store 的話可以不做。**
5. ❌ **回報不當輸出的功能：不做**（使用者 2026-12-13 決定：不追蹤使用者、也不管他們產生什麼內容；改成加免責聲明，見下一項）。Google Play 的生成式 AI 政策要求 App 內有讓使用者回報／檢舉不當 AI 輸出的功能，所以**若之後要上 Google Play，這是可能被退件的地方**；PWA 與 Sideloadly 不受這條政策約束。
5b. ✅ **免責聲明**（2026-12-13 已做）：`js/core/legal-text.js` 的 `DISCLAIMER`（單一來源，五點：不追蹤使用者、AI 生成的內容、不是專業意見、內容由你自己負責、依現況提供）。顯示在三個地方：**第一次開啟**（年齡確認畫面，標題「開始之前」，在出生日期上面，按「確認」代表已閱讀；畫面比一屏長時整個畫面可捲動）、**App 內隱私權政策與使用條款頁的最上面**（`#legal-disclaimer`）、**網站上的 `privacy.html`／`terms.html` 最上面**（`#disclaimer`）；設定頁那兩格的說明也註明「頁首有免責聲明」。已經填過生日的既有使用者不會再被彈出（沒有另外存「已讀」旗標，也避免弄壞所有靠生日跳過年齡確認的測試），要看請到設定；「清除所有資料」後會回到第一次開啟，免責聲明又會出現。**措辭取捨：**「不追蹤」寫成「沒有帳號、廣告或分析追蹤程式」並註明例外（選填、預設關閉的「研究參與」）；「不管內容」寫成「開發者不會看到、也不審查」，沒有寫成「完全不管」，因為 App 本身有未成年保護與內容過濾（寫「只是輔助、不保證完全正確」），寫得和實際行為不一致反而有風險。**是草稿，請本人讀過。**
6. 🔴 **內建世界書 38 個檔（3 MB）的來源與授權沒有記錄**，其中至少 11 個含破限或成人字眼（象牙塔、蛾摩拉、月讀、`body_*` 等）。上架版要逐個確認授權、移除或改成使用者自己匯入。
7. 🔴 **品牌與內容**：模擬 Instagram／Facebook／Twitter／YouTube／Bilibili／Twitch／Weverse／Lofter／AO3 的名稱與外觀（商標與冒充疑慮）；`data/` 裡由 GitHub Actions 每小時抓取並放進 repo 的 Bilibili、Twitter 內容快取（第三方內容的再散布）。
8. 🟡 **年齡分級與成人內容**：目前是使用者自己填出生日期；商店分級大概會落在 17+／成熟，兩個商店對「AI 角色扮演＋成人內容」審查都嚴。要先決定上架版保不保留成人相關功能與內建內容。
9. ✅ **商店素材**（2026-12-13 已做，除了標明的兩點）：`index.html` 有中文的 `<meta name="description">`、iOS 主畫面圖示改成不透明的 `apple-touch-icon-180.png`（以前用有透明圓角的 192，iOS 會把透明處填成黑色）；`manifest.json` 補 `id`、中文描述、`categories`（娛樂／生活風格／社群），圖示拆成 `any`（192、512）與 `maskable`（`icon-maskable-512.png`，圖案縮到 90%）兩種，加 6 張 `screenshots`；`assets/icons/icon-1024.png`（App Store 用、不透明）；`docs/store/` 有 Play 特色圖 1024×500、iOS 6.7 吋截圖 6 張（1290×2796）、Android 截圖 6 張（1080×2160，Play 規定長邊不超過短邊 2 倍）；`docs/STORE_LISTING.md` 是商店文字草稿（短描述、完整描述、關鍵字、資料安全問卷草稿）；產生圖片的程式是 `scripts/store/capture-store-assets.mjs`（截圖用程式自己建的虛構示範資料，桌面 App 的名稱或外觀改了就重跑）。**沒做、要你知道：**① 1024 圖示是從 512 放大的（專案裡沒有原始向量設計檔），要上 App Store 請用原始設計檔重新匯出；② **專案裡有兩個不一致的圖示設計**：`icon-192/512.png`（主畫面與安裝看到的，空心魔杖加光芒）和 `icon.svg`（瀏覽器分頁圖示與 manifest 的 SVG 項目，實心魔杖加小方塊）。我新做的圖示都以現在主畫面用的 PNG 為準，沒有動 SVG；要統一成哪個是設計決定，沒有替你選。內容分級問卷要等第 8 項決定。
10. ✅ **第三方授權與致謝頁**（2026-12-13 已做）：`設定 → 致謝與開源授權`（`/legal/credits`）與網站上的 `credits.html`，文字在 `js/core/legal-text.js` 的 `CREDITS`（和隱私權政策、使用條款同一個來源）；網址在 App 裡可以點（另開分頁）。列了：Kenney（CC0）、Material Symbols（Apache 2.0）、Font Awesome Free 6.5.1（CC BY 4.0／OFL／MIT）、五個字型（OFL）、idb（ISC）、qrcode-generator（MIT，含 QR Code 商標說明）、Tailwind（MIT）、three.js、JSZip、Hono／lunar-javascript（Worker 範本），以及執行時用到的 Open-Meteo（CC BY 4.0）、OpenStreetMap（ODbL）、Unsplash 示範照片、Hacker News API；單元測試檢查列出的授權檔、版權人、版本與專案裡的一致。**沒列、等第 6、7 項：**內建世界書的來源、`data/` 裡 Twitter／Bilibili 快取的來源——這些我查不到授權，不編造。
11. ✅ **抽卡模擬的機率顯示**（2026-12-13 已做）：祈願畫面主畫面的機率字從 11px、55% 透明度改成 12px、88%，內容是三種機率加「90 抽內必出 5★・每 10 抽至少 1 個 4★」，緊貼在抽卡鈕上方；新增「機率說明」按鈕與畫面（`js/apps/arcade/gacha-rates.js`，每種星級的機率與角色／裝備清單、5★ 與 4★ 保底規則、含保底平均 69.7 抽出一個 5★、切換遊戲保底歸零、「這是模擬、不代表原遊戲規則、虛擬貨幣無現實價值」）；入口頁也加一行機率。說明裡的數字都從抽卡設定算出來，4★ 保底的抽數與抽卡程式共用同一個常數（`PITY4`）。**注意：**畫面裡的遊戲名稱與角色名單是原神、崩壞：星穹鐵道、絕區零的（第 7 項品牌問題），這項只處理機率顯示。
12. 🟡 **通路**（使用者 2026-12-12：只上免費的東西、PWA 一定要、Google Play 要不要錢想先了解、想讓人用 Sideloadly 自己簽署）：
    - **PWA**：現在就能用，免費、沒有審查；第 1、2 項做完後第一次安裝就能完整離線。
    - **Google Play 要錢嗎**：免費 App 也要先註冊開發者帳號，據查是**一次性 US$25**（不是年費；這次搜尋沒有查到官方頁面可引用，註冊頁會顯示實際金額）。免費 App 不用設定收款。另一個更麻煩的規定：2023-11-13 之後建立的**個人帳號**，要先做封閉測試——至少 **12 位測試者、連續 14 天**都在測試名單裡——才能申請正式上架（[Google 說明頁](https://support.google.com/googleplay/android-developer/answer/14151465)）；組織帳號不受這條限制，但需要 D-U-N-S 編號。技術上可以用 TWA（Bubblewrap／PWABuilder）把 PWA 包成 Android App。另外 Google Play 的生成式 AI 政策要求 App 內有回報不當輸出的功能（第 5 項）。
    - **Sideloadly（iOS）**：Sideloadly 簽的是 `.ipa`，**PWA 不是 `.ipa`**，要先包成 iOS App 殼（Capacitor／WKWebView，把這個網站的檔案放進去）。macOS 才能編譯，但 GitHub Actions 有 macOS 執行器，公開 repo 免費，可以不簽名打包出 `.ipa` 放在 GitHub Release，使用者再用 Sideloadly 以自己的免費 Apple ID 簽。限制（各來源說法略有出入）：免費 Apple ID 簽的 App **7 天到期要重簽**（Sideloadly 在電腦開著、手機同網路時可自動續簽）、同時最多約 3 個自簽 App、使用者需要一台 Windows／Mac 電腦。**判斷：**對這個 App 來說，Safari「加入主畫面」的 PWA 沒有 7 天到期、不需要電腦，通常更好；Sideloadly 版只有在需要網頁做不到的原生功能時才有價值。要做的話，工作是：Capacitor 專案＋macOS 的 GitHub Actions 流程＋把 `.ipa` 掛上 Release＋寫安裝說明；**沒做、也沒驗證過能簽能裝**（需要真 iPhone）。
    - **App Store**：沒有單純網頁殼的路（4.2 最低功能要求，同質於網站的 App 常被退件），付費開發者帳號 US$99／年；你說只上免費的東西，建議先不考慮。
13. ⚪ **真機與真服務**（上面「需要真機、真帳號或真實 AI 才能驗」那一段）至少要在一支真 iPhone 與一支真 Android 上走過一輪，並用一個真實模型跑過「AI 撰寫世界書」「看圖」「約會」「音樂命名」。

---

## 🔒 開工關卡（每個階段、每個任務都必須先通過）

**未完成以下步驟，不得修改任何檔案。** 每個階段開始時重做一次，不得沿用上一階段的結果。

1. **閱讀** [`.kilo/skills/karpathy-guidelines/SKILL.md`](../.kilo/skills/karpathy-guidelines/SKILL.md)（實際讀檔，不憑記憶）。
2. **宣告**：在回覆中寫明「已讀 karpathy-guidelines，開始階段 N」，並列出：
   - 假設（不確定的就先問使用者）
   - 本階段的成功標準與驗證方式（格式：`步驟 → verify: 檢查方式`）
3. **確認範圍**：只做本階段清單內的項目，每個變更行都要能對應到清單項目。
4. **破壞性操作**（刪除、覆寫）：先列清單給使用者確認，確認後才執行。

### 各準則在每個階段的套用方式

| 準則 | 要求 |
|---|---|
| 1 先想再寫 | 開工前先宣告假設；有多種解法就列出，不默默選擇 |
| 2 簡單優先 | 只補缺口，不加沒被要求的功能、抽象、設定 |
| 3 精準修改 | 不順手重構、不改格式；看到無關死碼只記錄在「發現」欄，不刪 |
| 4 目標驅動 | 每項任務有可檢查的完成標準；驗證通過才勾選 |

### 階段收尾（每個階段都要做）
- [ ] 逐項勾選並附驗證結果（沒驗證過就不勾）
- [ ] 回頭檢查 diff：每個變更行都能對應到清單項目
- [ ] 無關發現記錄於本文件末尾「發現」欄，不順手處理
- [ ] 一個階段一個 commit，不推送，除非使用者要求

---

## 階段 0：清理（低風險，先做以減少雜訊）⚪
> 🔒 開工前：先通過〈開工關卡〉（讀 karpathy-guidelines、宣告假設與驗證方式）。
- [x] 刪除殘留備份：`js/apps/bilibili/index.js.bak`、`js/apps/youtube/index.js.bak`、`js/apps/twitter/index.js.backup`、`js/apps/twitter/index.js.new`、`scripts/discord-bot-worker.js.backup`（已完成，已 git rm）
- [x] 確認後刪除 `scripts/temp/*`（6 個一次性改檔腳本）、空檔 `Continue`（已完成）
- [x] `bilibili-worker/src/` 正式版是 `index.js`（超集），其餘 8 個舊版檔案已移除（2026-10-21）
- [x] `.kilo/plans/` 已完成的計畫已歸檔到 `.kilo/plans/archive/`（2026-10-21）；仍有未驗證項目的紫微與 Bilibili 計畫留在原處
驗證：`git status` 乾淨、app 可正常載入。

## 階段 1：確定未實作的功能 🔴
> 🔒 開工前：先通過〈開工關卡〉（讀 karpathy-guidelines、宣告假設與驗證方式）。
- [ ] `js/apps/touch/index.js:57` 截圖功能（toast「尚未實作」）
- [ ] `js/apps/mcp-market/code-templates.js` 的 4 個模板：提醒(137)、購物(168)、智慧燈光(189)、智慧空調(199)，另有 line 422 通用「未實作於 Worker」
  → 決策點：真的接服務，還是從市集移除這些項目？
- [ ] 聊天主題客製化（`1785460075395-chat-theme-customization.md`）：`js` 中找不到 chatTheme 相關程式，疑似完全未做；同計畫要求移除聊天室內的 API/系統提示詞/記憶設定，需確認
驗證：每項各自手動操作一次。

## 階段 2：Wiki 驗證（`feature-completion-plan` 餘項）🟡
> 🔒 開工前：先通過〈開工關卡〉（讀 karpathy-guidelines、宣告假設與驗證方式）。
- [ ] 編號列表在插入/刪除後正確重排（`updateAllNumberedLists`）
- [ ] Notion 同步 429 速率限制實測
- [ ] Wiki 儲存/復原整體回歸測試（`IMPROVEMENTS.md` 狀態仍寫「待測試」）

## 階段 3：記憶系統驗證 🟡（`memory-vectorization-sync-plan`，29 項未勾）
> 🔒 開工前：先通過〈開工關卡〉（讀 karpathy-guidelines、宣告假設與驗證方式）。
- [ ] 3a 向量化：每 10 則訊息建立記憶、7 類分類、embedding 存入 IndexedDB、向量搜尋、`memory_enabled` 時注入 prompt、設定 UI
- [ ] 3b 睡眠週期：排程/手動觸發、合併相似記憶、壓縮、補跑漏掉的睡眠窗口
- [ ] 3c Turso 同步（Vercel `/api/sync`）：確認這部分有沒有真的部署/實作，`js` 中未見對應用戶端 → 可能是 🔴
- [ ] 記憶可於 Character Context 檢索（feature-completion-plan 未勾項）

## 階段 4：聊天功能驗證 🟡
> 🔒 開工前：先通過〈開工關卡〉（讀 karpathy-guidelines、宣告假設與驗證方式）。
- [ ] 群聊（`group-chat-plan`，7 項）：多角色回覆、單一失敗不影響其他、舊對話相容
- [ ] 聊天選單/健康功能（`chat-menu-health-features`，12 項）：漢堡選單、時間/天氣、用藥與經期記錄、提醒觸發

## 階段 5：外部服務與部署驗證 🟡
> 🔒 開工前：先通過〈開工關卡〉（讀 karpathy-guidelines、宣告假設與驗證方式）。
- [ ] Bilibili 播放（`bilibili-playback-adaptation`，12 項）：後端、登入、Cookie 加密、播放地址、內嵌/外開、降級
- [ ] 紫微 MCP（`ziwei-mcp-integration-plan`，14 項）：Server 部署、快取過期處理、Wiki 命理區塊、Chat 注入；`ziwei-mcp-server/LOGIN_ALTERNATIVE.md`、`DEPLOY.md` 顯示部署上有問題
- [ ] Discord 整合：`tests/discord-test` 的 migration 002/003 是否已套用；`DISCORD_COMPLETION_REPORT.md` 與實況對照
- [ ] GitHub Actions：`update-bilibili.yml`、`update-twitter-content.yml` 近期是否成功（data/ 有更新，應可運作）

## 階段 6：全域一致性 🟡
> 🔒 開工前：先通過〈開工關卡〉（讀 karpathy-guidelines、宣告假設與驗證方式）。
- [ ] 計畫 5.2「刷新保護」：逐一檢查各 app 的 `render()` 是否先載入本地資料（標記「待執行」，約 45 個 app）
- [ ] 自動化測試：`FEATURE_IMPLEMENTATION_PLAN` 階段 5 要求 Jest + Playwright，目前 `tests/` 只有手動 HTML 頁面，**沒有任何自動測試**
- [ ] `health` 應用的敏感資料：確認僅在使用者同意時寫入記憶

---

## 建議執行順序
0 → 1 → 2 → 6（刷新保護）→ 4 → 3 → 5。
理由：先清雜訊，再做小而確定的缺口，最後才碰依賴外部部署的大塊。

## 掃描限制
- 沒有實際執行 app，「🟡」只代表「計畫未勾選」，可能其實已能運作。
- `js/apps/**` 另有約 430 處 TODO/placeholder 字樣命中，多數是 UI 的 placeholder 屬性，未逐一檢視。

---

## 發現（執行中遇到、不在範圍內、先記錄不處理）
- （空）

---

## 2026-10-20 狀態更新（對照實際程式碼與瀏覽器實測）

上方階段清單多數寫於 10-19 之前，已過時。實際狀態：

| 項目 | 狀態 | 依據 |
|---|---|---|
| 階段 1：截圖 | ✅ 已做 | 輔助觸控以螢幕擷取 API 實作 |
| 階段 1：mcp-market 4 個「尚未實作」模板 | ✅ 已處理 | 提醒改為 App 內建工具；購物、智慧燈光、智慧空調標示「尚未支援」且不可選取、不會被產生進 Worker |
| 階段 1：聊天主題客製化 | ✅ 已做 | `chat-settings.js` 有預設主題與自訂色彩，`chat.js` 載入時套用 |
| 階段 2：Wiki | ✅ 已驗證 | 見 `APPS_COMPLETION_CHECKLIST.md` A5（Notion 同步需真實帳號，未驗證） |
| 階段 3：記憶系統 3a/3b | ✅ 已驗證 | 用模擬 embedding 端點；3c Turso 同步：`js/` 內沒有任何對應用戶端，屬未實作且未列入需求 |
| 階段 4：群聊 | ✅ 實測 | 2 個角色的群組：按「生成回應」後兩人各自回覆、名稱正確（`Promise.allSettled`，單一失敗不影響其他） |
| 階段 4：聊天選單／健康 | ✅ 已驗證 | 用藥、經期、心情已接上 App 內建工具與健康 app |
| 階段 5：MCP Worker 部署 | ✅ 已部署並實測 | `https://siios-mcp-worker.<你的子網域>.workers.dev`，17 項真實網址測試全過 |
| 階段 5：Bilibili 播放、紫微 MCP、Discord | ⏸ 未驗證 | 需要外部帳號／服務 |
| 階段 6：刷新保護 | ✅ 實測 | 10-19 逐一載入 78 條無參數路由，皆能渲染、無主控台錯誤 |
| 階段 6：自動化測試 | 🟡 部分 | 僅 `mcp-worker/test`（`npm test`，5 項離線測試）；其餘仍是手動 HTML 頁面 |

### 10-20 變更 review 結果
範圍：本機工具、MCP 客戶端、聊天 MCP 開關、錢包。無需修正的缺陷；記錄於下：
- `set_reminder` / `create_event` 對只有日期的字串（如 `2026-10-20`）以 UTC 解析，位於 UTC 以西時區可能差一天；台灣時區（UTC+8）不受影響，未改。
- 錢包先寫餘額再寫交易紀錄，兩次寫入之間關閉頁面會有餘額變動但無紀錄的極小機率；已用序列化佇列防止重複扣款，未改。
- 重新產生 `mcp-worker/` 會覆蓋 `package.json`（遺失 `"type":"module"` 與 test 腳本），重產後必須還原。

### 仍待使用者決定（未動）
1. ~~`facebook`、`pub` 兩個 app~~ → 已於 2026-10-20 實作並實測：Facebook（發文／圖片／表情／留言／朋友 AI 發文與留言回覆／朋友開關／記憶）、酒館（選角色同桌、錢包付費點酒、醉意影響對話、離開存記憶）。
2. 宅家（Stay）精力值是否要影響角色對話。
3. 階段 0 殘留：`bilibili-worker/src/` 下 `index-android/final/fixed/oauth/search/simple/simple-v2` 與 `test-direct.js` 共 8 個非正式版檔案（`wrangler.toml` 的 main 是 `src/index.js`）；`.kilo/plans/` 21 份計畫是否歸檔。屬刪除／搬移操作，需你確認後才動。

### 2026-10-20 晚間：年齡確認、遊戲關卡、農場與宅家
- **年齡確認**：第一次開啟要求輸入生日（只存本機）。未滿 18 歲時，酒館、AO3、Lofter、約會與抽卡模擬顯示鎖定頁，滿 18 歲當天依日期自動解鎖；未成年無法自行修改生日；AI 提示詞會加入未成年保護指示。限制：資料存在本機，清除網站資料會重新詢問，這不是防破解的家長控制。
- **遊戲關卡**：消消樂 30 關（得分／蒐集）、2048 10 關（含悔棋）、貪吃蛇 10 關（障礙物）、翻牌配對 12 關、踩地雷 10 關，皆有選關、星數與依序解鎖。消消樂、2048、貪吃蛇用模擬機器人校準過難度；踩地雷、翻牌配對只做了介面實測，難度未用機器人驗證。
- **農場**：等級與經驗、12 種作物、澆水施肥、擴地、倉庫、每日行情與訂單、3 種動物、可把收成送給角色（寫入記憶）。
- **宅家**：8 個格子的房間佈置（家具從錢包購買）、舒適度影響精力恢復、10 種活動（部分需要家具）、邀請角色來家裡（AI 敘事＋記憶）、每日任務；精力 ≤30% 時聊天提示詞會讓角色適度關心。

### 2026-10-21 Review 與修正
自動化測試：`npm test`（Node 內建 test runner，23 項）涵蓋消消樂引擎與機器人可玩性、2048、貪吃蛇、年齡與解鎖日期、Wikipedia 解析與規則分析。UI 層（農場、宅家、投資模擬器、街機廳畫面）仍靠瀏覽器實測，沒有自動化。

Code review（`340bf4c~1..HEAD`）找到並修正：
- 消消樂連鎖動畫中途「重新開始／返回」會污染新棋盤或丟 TypeError（加局號 token）。
- 已存過記憶設定的使用者看不到新增的記憶來源（改為依 `known_sources` 把新來源補進去一次）。
- 聊天的低精力提示沒有套用自然恢復（改用基本恢復速度估算）。
- `set_reminder`／`create_event` 的純日期字串在西半球會差一天（改用本地日期）。
- Facebook 每次互動都整包重寫含 base64 圖片的貼文（圖片改為每張獨立存放，舊貼文自動遷移）。
- 還原備份可以覆蓋 `user_birthdate`，未成年可藉此解鎖（還原時略過該鍵）。
- 宅家「精力恢復到 60」任務在精力本來就高時直接達成（要先低於 60 才算）。
- 農場、宅家跨過午夜不換訂單、天氣、任務。
- 兩個沒用到的匯入。
已知但未處理：記憶設定頁的「來源」勾選目前不影響實際檢索（檢索用的是寫死的預設清單，屬既有行為）；聊天的低精力提示不含家具加成的恢復速度。

### 2026-10-21 外部服務實況
- **紫微 MCP**：線上 Worker 原本是假資料（星曜用雜湊挑選、四化寫死），而 PWA 會把它當真實命理塞進角色提示詞。已改成真正的排盤引擎並部署（版本 2.0.0），以 iztro 交叉驗證；PWA 的角色上下文也補上命盤與流年。
- **Bilibili**：線上 Worker 原本是舊的「搜尋代理」，前端要的端點全都不存在。已部署現行版本（含 KV、字幕路由、較穩的錯誤處理）。實測發現 **Bilibili 對 Cloudflare IP 一律回 HTTP 412**，所以 Worker 抓不到影片資訊、QR 登入也走不通；前端因此改成直接用官方嵌入播放器播放（不需登入），影片資訊只當選用，QR 被擋時降級為「手動貼 Cookie」。推薦／熱門清單仍來自 GitHub Actions 產生的 `data/bilibili_*.json`。
- 兩個 Worker 的 `.wrangler/` 本機快取曾被誤提交（含 Cloudflare 帳號 ID），已移除並加入 `.gitignore`；歷史紀錄中仍有，但只有帳號 ID，沒有金鑰。
- **Notion 同步（個人 Wiki）**：用 Notion 的真實 API 確認原本的寫法有 bug——更新頁面與附加區塊必須是 `PATCH`，原本送 `POST` 會得到 `400 invalid_request_url`，所以「新增頁面能成功、內容區塊寫不進去、既有頁面更新不了」。已修正，並補上：單次最多 100 區塊與單一文字最多 2000 字的分批、標題欄位名稱不是 `Name` 時的處理、缺少 `WikiId` 欄位時自動建立、拉取的區塊分頁、較清楚的錯誤訊息（Token 無效、沒把 Integration 加入資料庫），以及區塊太多時改成封存重建（逐一刪除受限於每秒約 3 次請求）。沒有真實 Notion 帳號可用，所以是用一個照 Notion 規則嚴格把關的模擬伺服器驗證（新增、更新、429 重試、拉取含分頁、區塊型別與待辦勾選），錯誤訊息則用真實 API 驗證；**尚未用真實帳號跑過**。
- **GitHub Actions**：`data/` 內的 Bilibili 與 Twitter 快取每天都有「自動更新」commit，運作正常。
- **Discord 整合**：需要你自己的 Bot Token、Application ID 與 D1 資料庫，無法代為驗證；已新增 `discord-worker/wrangler.toml`（指向 `scripts/discord-bot-worker.js`），之後在該資料夾執行 `npx wrangler deploy --keep-vars` 即可部署，不必再手動貼上；排程與環境變數維持 Cloudflare 上既有的設定。
- **合成服務 Worker（`synth-worker/`）**：先前只用模擬伺服器測過、從未部署。已部署到 `https://siios-synth-worker.<你的子網域>.workers.dev`（`SYNTH_TOKEN` 用隨機金鑰，存在 Cloudflare secret，沒有寫進 repo）。實測：未帶或帶錯 Token 回 401、`/health` 回報 Workers AI 已綁定。**實際生成（圖片、語音）尚未驗證**——當天的 Workers AI 免費額度已被產生農場素材用完（回 `quota`，Worker 的錯誤處理正確），UTC 午夜（台灣早上 8 點）重置後再測。

### 2026-10-21 回應格式／字數切換沒有跟著變
- **聊天室原因**：（1）格式指示只放在系統提示詞最前面，離輸出很遠，對話歷史裡舊格式的回覆影響更大，模型就沿用舊格式；（2）沒選過模式時，介面顯示「多句」但實際沒有任何格式提示（預設不一致）；（3）輸出長度上限只看上下文大小，與模式無關；（4）自我檢查沒看格式與長度。
- **修正**：模式設定集中在 `js/constants/rp-system-prompt.js`（提示詞、結尾提醒、輸出上限）；格式提醒附在最後一則使用者訊息結尾，單句 400／多句 1200 token 上限，完整模式不限；預設與介面一致（多句）；自我檢查納入格式與長度。
- **Discord 原因**：提示詞寫死「語句簡短」且完全沒有回應模式設定；`max_tokens` 固定 2000；超過 2000 字的回覆被 Discord API 拒絕整則消失。
- **Discord 修正**：新增 `/configure RESPONSE_MODE`（full／dialogue_single／dialogue_multi／custom，也接受中文別名）與 `CUSTOM_RESPONSE_PROMPT`，`/config` 會顯示目前模式；提示詞與提醒和 PWA 相同；超過 2000 字自動切段送出，重新生成會刪掉全部切段（舊資料沒有記錄時只刪最後一則）。預設為多句對話。
- **部署**：Discord Worker 要把新的 `scripts/discord-bot-worker.js` 重新貼到 Cloudflare，再開一次 `/discord/register-commands`（或 `/setup`）讓新的 `/configure` 選項出現。
- 測試：`tests/unit/response-mode.test.mjs`（PWA 與 Discord 純函式；Discord 版從 Worker 檔案取出標記區塊測試）。

### 2026-10-21 Discord：清除、截斷、思考過程
- **清除沒清到記憶**：`/clear` 一直有兩種模式（只清對話／全部清除）。原本的順序是先逐則刪 Discord 訊息（每則等 200ms），最後才清資料庫；Worker 背景執行有時間上限，常常在刪完訊息前被中斷，所以看起來「只清了聊天、記憶沒清」。改成先清資料庫、最後才刪訊息，14 天內的訊息用批次刪除。「全部清除」也改成用 `chat_id` 或 `character_id` 比對（Siios 同步來的記憶只有 `character_id` 對得上），並重置摘要進度。`mode` 改為必選，避免沒選到而預設只清對話。
- **回覆被截斷**：前一版加的輸出上限太小（中文一字約 1~2 token），改為單句 800／多句 2000／完整與自訂 3000（PWA 同步調整單句、多句）；回覆因上限被截斷時收在最後一個完整句子。
- **思考過程（COT）**：Worker 沒有任何處理，模型把 `<think>…</think>` 一起吐出來就原樣送上 Discord。現在程式碼會去掉各種思考標籤（含只有結尾標籤、思考到一半被截斷的情況），提示詞也明確禁止；若整段都是思考則回報錯誤而不是送出空訊息。
- 重新部署後需再開一次 `/discord/register-commands`，`/clear` 的選項才會更新。

- 2026-10-21 已用 wrangler 把最新版部署到 `siios-discord-bot`（https://siios-discord-bot.<你的子網域>.workers.dev），並重新註冊斜線指令；`/discord/ping`、`/keepalive` 正常。

### 2026-10-21 備份相容性與世界書匯入
- **備份相容性檢查**：這輪改動沒有動到備份格式（只有還原時略過 `user_birthdate`）。新功能（Facebook、農場、投資、酒吧、宅家）的資料都存在 `settings`，會自然隨備份匯出與還原。實測：匯出含新鍵的備份、還原「舊格式、沒有任何新鍵」的備份、還原剛匯出的完整備份，都沒有錯誤，生日也沒被覆蓋。順手修掉 `backup-manager.js` 檔首被我重複加上的 BOM。
- **世界書匯入**：World Info 新增「匯入世界書」頁（`/import-worldbook`）。支援選檔（JSON／TXT／Markdown，可多選）與貼上文字；JSON 認得 SXIOS 世界書、SillyTavern 等 Lorebook（含角色卡的 `character_book`）、條目陣列、「名稱:內容」物件、文字陣列；純文字依 `# 標題`／`【標題】`／`=== 標題 ===` 分段，標題下方第一行寫「關鍵字：甲, 乙」會成為關鍵字觸發條目，沒有標題就整段一個條目。匯入前有預覽與勾選，可指定全部放到全域／關鍵字／劇場，同名條目可選略過或覆蓋。解析邏輯在 `js/core/worldbook-parser.js`（內建 38 本世界書都能解析，條目數與檔案一致），內建世界書的匯入改用同一份對照表。

### 2026-10-21 Discord 機器人「不能用」盤查
- 部署前的線上程式碼最後一次上傳是 8/20，用 wrangler 部署目前的版本後，下列既有問題浮現或被放大：
  1. **API 金鑰被送進提示詞**：`/configure` 把設定存成 `globalSettings` 的 `bot_config_*` 列，世界書載入器把它們當成一般世界書條目塞給模型（含 `AI_API_KEY`、`BACKUP_KEY`）。已排除 `bot_config_` 開頭的列。
  2. **輪詢路徑沒有錯誤處理**：AI 呼叫失敗（上游回拒絕罐頭話、HTTP 錯誤、空內容）會讓整輪輪詢中止，而該則使用者訊息已經存進資料庫，之後永遠不會再被處理，看起來就是「機器人不回了」。現在失敗會回報錯誤訊息並繼續處理後面的訊息。
  3. **上游拒絕罐頭話被當成角色發言**（「我只是一个语言模型…」）並存進歷史，會讓後續回覆更容易拒絕。現在偵測到會換亂數種子重試最多三次，仍失敗才回報錯誤，不存拒絕內容。
  4. **歷史裡的舊回覆帶著 `<thinking>`／`<!-- ECoT -->` 思考過程**（世界書的 ECoT 預設要求模型輸出），模型會照著繼續輸出。送給模型前先去掉；回覆也會去掉 HTML 註解形式的思考與自我檢查。
  5. **Gateway 心跳計時器**在建立它的請求結束後觸發，碰到舊連線物件會丟「Cannot perform I/O on behalf of a different request」；改用閉包內的連線並 try/catch。
- 測試：`tests/unit/discord-reply.test.mjs`（用記憶體 SQLite 模擬 D1、假 fetch 模擬 Discord 與 AI，涵蓋金鑰不外洩、思考過程去除、拒絕重試、連續失敗不中斷輪詢）。
- 已重新部署並重新註冊斜線指令。

### 2026-10-21 Discord `/clear` 細項
- `/clear` 的 `mode` 新增兩項：**只刪罐頭／錯誤訊息**（`canned`：模型的拒絕罐頭話與機器人回報的「⚠️ AI 回覆時發生錯誤」，Discord 與歷史紀錄一起刪）、**只刪最近幾則機器人回覆**（`last`，搭配新的 `count` 選項，預設 1、最多 50，Discord 上切成多段的回覆會整則刪掉）。兩者都不動使用者訊息與記憶；原本的「只清對話」「全部清除」不變。
- 刪訊息的程式抽成 `deleteBotMessages`（14 天內批次刪除），整頁清除與細項清除共用。

### 2026-10-21 Discord 輪詢回溯整個頻道
- **現象**：新綁定（或游標不存在）的頻道，輪詢第一次會抓「最近 20 則」當成新訊息，逐則存進歷史並依插嘴機率回覆，等於回溯整個頻道。游標落後很久的頻道（機器人停擺過、或游標沒更新）也一樣。
- **修正**：第一次看到的頻道只記下目前位置、不處理舊訊息；輪詢只處理 15 分鐘內的訊息，更舊的跳過（游標照樣往前推）。即時（Gateway）路徑本來就只處理新訊息，不受影響。
- 這次回溯在 D1 `messages` 留下 7 筆（頻道 `1322909219325743216` 的 5 則舊使用者訊息與機器人 2 則回覆），會混進角色的對話歷史；尚未清除，需要使用者確認後再刪。

### 2026-10-21 Discord 上下文改讀頻道歷史
- 機器人的上下文原本只來自 D1 `messages`，`/clear` 或資料庫被清掉後就等於「不讀上下文」，Discord 頻道上看得到的對話完全沒用到。
- 現在 `buildConversationHistory`：優先讀頻道上「這則訊息之前」最近 60 則（機器人自己的當 assistant、其他人當 user；空訊息、其他機器人、拒絕罐頭話與「⚠️ AI 回覆時發生錯誤」略過；相鄰同角色合併，切段的回覆會接回一則；頻道有多位使用者時前面標名字）。來自 Siios（`source: 'pwa'`）的資料庫訊息依時間穿插；讀不到 Discord（沒權限、限流、空的）就退回資料庫歷史。重新生成用的是「那則使用者訊息之前」的歷史，舊回覆不會進去。
- `/clear` 的「只清除對話」「全部清除」會在 `botState` 記下 `ctx_cutoff_<頻道>`（目前時間的 snowflake），之後只讀這個時間點之後的 Discord 訊息——因為使用者自己的訊息不會被刪，否則清除後上下文會馬上又回來。「只刪罐頭」「只刪最近幾則」不設游標。

### 2026-10-21 PWA 聊天室出現思考過程（COT）
- **原因**：世界書的 ECoT 預設會要求模型輸出 `<thinking>…</thinking>` 並用 `<!-- Start the ECoT -->` 之類的 HTML 註解包住思考與自我檢查；PWA 把模型輸出原樣顯示、存檔，歷史裡的舊思考還會教模型繼續輸出。
- **修正**：新增 `js/core/reasoning-filter.js`（`stripReasoning`）。串流時畫面只顯示去掉思考後的文字（標籤寫到一半先不顯示，不會閃一下）；完成時存檔與自我檢查用的是乾淨版；`APIClient.complete`（各 App 共用的非串流呼叫）也一併處理；送給模型的歷史裡舊回覆的思考過程先去掉。整段都是思考時回報錯誤，提示重新生成。Discord Worker 的 `stripReasoning` 是同一套規則（補上沒收尾的 `<!--`），測試會比對兩邊結果一致。
- 已存進資料庫的舊訊息不會被改寫；只是顯示用的歷史（送給模型的）會去掉，畫面上舊訊息裡的思考過程仍在。

### 2026-10-21 找回 Discord 專用輸出模式
- 加入回應模式（1d19e42）時，我把 Discord Worker 提示詞裡一直寫死的三行（「Discord 主要是公開頻道，回覆請用輕鬆、聊天式的口吻，語句簡短，限縮在聊天模式。／可適度加入動作描寫…／不要使用 markdown…」）拿掉了，所以機器人的語氣、長度都變了。git 歷史裡這就是 Discord 唯一的專用提示詞（最早出現在 9caa15f，沒有更早的「可選模式」；若你記得的是 Cloudflare 上更早的手動貼上版本，那個版本無法從 Cloudflare 取回）。
- 現在把原文放回來，成為可選的 **`discord` 模式（Discord 聊天模式）**，並且是 Discord 的**預設**（跟加入回應模式之前的行為一致）。`/configure RESPONSE_MODE` 可選 discord／full／dialogue_single／dialogue_multi／custom，別名 `dc`、`dc模式`、`聊天` 等；提醒也會附在最後一則使用者訊息後面。PWA 聊天室沒有這個模式，預設仍是多句。

### 2026-10-21 Review 與 Chat 補強
- **Review（1d19e42..HEAD）**：修掉 5 項——輪詢路徑的 `ctx` 被 D1 查詢結果遮住（輪詢路徑從來不會萃取記憶，還多一次沒用到的查詢）、拒絕偵測誤判角色台詞（「我無法回答你」）、斜線指令的回應被當成對話上下文、自我檢查只回思考過程時誤報錯誤、`wrangler.toml` 相容日期被順便改新。未處理（低）：匯入世界書強制放關鍵字類時無關鍵字條目永不觸發、測試需要 Node 22.5+（`node:sqlite`）、串流每個 chunk 重掃全文。
- **Chat**：（1）最後一則使用者文字訊息在提示詞裡出現兩次（歷史一次、附上格式提醒再一次，C4 紀錄裡「發現但未動」那項），現在歷史裡那一則會拿掉；貼圖等非文字訊息不受影響。（2）「匯出聊天記錄」原本把訊息內容直接塞進 HTML，內容有 `<`、`&` 會破壞頁面（也有注入問題），現在全部跳脫；圖片會嵌入、貼圖／位置／語音用文字描述、AI 回覆的思考過程不匯出。（3）以前存下來、帶著 `<thinking>`／ECoT 註解的 AI 回覆，顯示時去掉（資料庫原文不動，編輯該則訊息時看到的是去掉後的文字）。
- 仍未做（原清單已記錄）：Wiki／世界觀「帶入當前角色」、`verifyReply` 多打一次 LLM（可選擇關閉）。

### 2026-10-21 拒絕重試精簡上下文、PWA ⇄ Discord 記憶串接
- **拒絕**：不加強提示詞去壓安全判斷。改成被拒絕後的重試逐次精簡上下文（第 2 次只留最近 12 則、第 3 次只留最近 4 則，目前這則一定在），並把拒絕寫進 D1 `botState` 的 `refusal_log`（最近 20 筆：時間、模型、頻道、訊息開頭 20 字、每次拒絕的上下文量、第幾次成功或放棄）。`/config` 現在會列最近 5 筆（也改成只有自己看得到）。
- **記憶串不起來的原因**：（1）機器人讀記憶只用 `chat_id = 角色 ID`，PWA 推上去的記憶 `chat_id` 是 Siios 的聊天室 ID，永遠讀不到；（2）機器人把每則訊息的原文日誌也存成記憶，最近 50 筆幾乎都是日誌，真正的記憶被擠掉；（3）拉回 PWA 時用 `put` 覆蓋，會把 PWA 原生記憶（向量、感官…）換成缺欄位的精簡版，還會把對話日誌和自己推上去的記憶又拉回來。
- **修正**：機器人用 `chat_id` 或 `character_id` 比對，SQL 就排除日誌，重要性高的優先（最多 60 筆）；PWA 的 `MemoryDB.importMany` 不覆蓋本機已有的、不匯入日誌；新增 `js/core/discord-memory-sync.js`（推：只送精簡欄位、分批 40 筆、增量；拉：`/sync/chat?memories_only=1`，不含日誌與 Siios 來源）。App 啟動 8 秒後背景自動同步（每 30 分鐘最多一次，沒設 Worker 網址就略過；自動同步只處理「已啟用 Discord 的角色」）。設定頁的按鈕改為「🧠 同步記憶（雙向）」，手動會推所有有歸屬角色的記憶。
- 沒有歸屬角色的記憶（既沒有 `character_id`、聊天室也找不到角色）不會同步。

### 2026-10-21 Discord Worker 部署教學（開放給多數使用者）
- **PWA**：Discord 整合頁新增「📘 第一次使用？Worker 部署教學」卡片，進入 `/settings/discord/guide`：10 個步驟（建立 Discord 機器人與 MESSAGE CONTENT INTENT、用 Application ID 產生邀請連結、在 Cloudflare 建 Worker 並一鍵複製／下載程式碼、建 D1 並綁定變數名 `DB`、三個變數、Cron `*/2 * * * *`、`/setup` 與 Interactions Endpoint URL、`/configure` 設定 AI、綁定角色、回 PWA 同步），每步有複製按鈕，網址會代入使用者填的 Worker URL；另有常見問題與安全提醒。內容與純函式在 `discord-guide-data.js`，畫面在 `discord-guide.js`。
- **Worker**：新使用者不必再手動建表——`ensureSchema` 在第一次請求／排程時用 `CREATE TABLE IF NOT EXISTS` 建好全部 11 張表（既有資料庫不受影響）；`/discord/ping` 回報 `version`。PWA「測試連接」會和 `EXPECTED_WORKER_VERSION` 比對，Worker 過舊就提醒重新貼上程式碼（改 Worker 行為時，兩個版本常數要一起更新，測試會檢查一致）。
- **已知風險（未處理）**：Worker 的 PWA 端介面（`/sync/*`、`/discord/send`、`/discord/clear`、`/discord/history`、`/gateway/start`）沒有驗證，只靠網址不被知道；教學裡已提醒不要公開網址。若要正式開放，建議加一組存取密鑰（Worker 變數 + PWA 帶標頭）。

### 2026-10-21 全面檢查：記憶、嵌入、跨裝置活動、外觀（PWA 整體 review）
**外觀與圖示**
- 無效的 Material 圖示名稱：`discord`（設定、神秘門）、`follow`（Twitch）改成 `forum`／`person_add`。圖示字型改 `display=block`，載入前不再閃出一串英文字；Service Worker 現在也快取 CDN（idb、Font Awesome、Material Symbols、字型檔）與**全部** App 的 js／css（`scripts/update-sw-assets.mjs` 產生清單，測試會檢查是最新的），離線時每個 App 都開得起來。
- **全域 CSS 外洩**：Lofter 的 `.page { display:none }` 把約 20 個用 `.page` 當容器的 App（街機、約會、外送、購物、支付、時間樹、谷子圖鑑…）在「先開過 Lofter」之後整頁變空白；另有 19 組 class 名稱（`.icon-btn`、`.feed`、`.add-btn`…）被多個 App 樣式表重複定義互相覆蓋。改成 38 份樣式表中相關規則加上 `:where(body[data-app="…"])` 限定（優先權不變），路由切換時設定 `body[data-app]`。
- 健康 App 全英文 → 繁體中文（舊的英文標籤自動對應，已勾選的不會消失）；順手修掉經期提醒的三個問題：沒存過提醒設定就永遠不提醒、提醒無法關閉（`|| true`）、預測更新會把其他設定重設；新增「聊天室提醒」設定區。記憶頁搜尋按鈕被擠成直排。
- 原生 `confirm()`／`alert()`／`prompt()` 全部換成 App 風格的對話框／提示（`askConfirm`、toast、`askForm`）。
**記憶系統**
- 聊天室與各 App 取記憶都套用「記憶設定」（來源、虛構內容）；來源清單集中（`memory-sources.js`），補上原本缺的 ao3／lofter／theater／drift-bottle／health／mcp 與新增的 discord、music、pomodoro、weather 等。
- 遺忘曲線 bug：睡眠週期每晚把「從建立到現在」的衰減再算一次，記憶以時間平方的速度消失（約一個月全部被刪）。改為從上次衰減時間算起；永久記憶／重要性 ≥ 0.8／7 天內的記憶不會被遺忘；常被想起的記憶強化後歸零計數。
- 聊天記憶寫入時沒有 `character_id`（只有 `characterId`），跨聊天室、跨 App 找不到；已修並相容舊資料。重複內容不重複處理；太短的訊息不處理。提示詞標示記憶來源。
- 設定儲存後記憶系統立即套用（原本要重開 App）。
- **所有 App 都有記憶**：新增 `activity-memory.js`（共用記憶，每個角色都看得到）；錢包扣款（購物、外送、禮物、主題、貼圖、街機）、時間樹行程、遊戲過關、相簿、交換日記、照相館、食譜收藏、谷子圖鑑、電話、天氣、音樂（陪聽、AI 感想）、番茄鐘（完成專注）都會記。不接記憶的：輔助觸控、小工具、外觀設定、Passkey、付款碼（沒有生活內容或屬敏感資料）；健康另有自己的提示詞機制。
**嵌入（embedding）**
- 網址規則（根網址／`/v1`／完整 `/embeddings`）、`dimensions` 只在 text-embedding-3 系列才送（其他服務會回 400）、檢查回應內容、連續失敗暫停；查詢向量拿不到時整批退回關鍵字搜尋（原本已有向量的記憶會整批消失）；設定頁加「測試嵌入模型」與免費服務捷徑。
- synth-worker 新增 OpenAI 相容 `/v1/embeddings`（Workers AI `bge-m3`，免費），已部署。當天 Workers AI 免費額度已用完，真實的 bge-m3 呼叫**尚未驗證**（回應格式依官方文件）；用概念式假服務驗證了整條流程（存向量、語意檢索找到沒有共同字的記憶、服務掛掉時退回關鍵字）。
**跨裝置活動紀錄**（原本是壞的）
- 瀏覽器擴充功能把活動 POST 到 PWA 網址的 `/api/activities/sync`，但 PWA 是靜態網站，那個「API」只存在頁面裡、擴充功能打不到；擴充功能裡寫好的加密 Gist 上傳程式從來沒被用到。改為擴充功能與 PWA 共用同一個加密 Gist（設定 Token／Gist ID／金鑰）。
- PWA：新增「加入既有的同步」（原本第二台裝置只能建立一個新的 Gist，永遠不會和第一台互通）；顯示／複製 Gist ID 與金鑰（原本金鑰只顯示 2 秒就跳頁）；加入者停用不會刪共享的 Gist；啟動時自動同步（原本只有打開設定頁才會連線）；超過 1MB 的 Gist 檔案改抓 raw_url。
- `ActivityDB.create` 忽略傳入的 id → 每次同步都把遠端活動重新新增一份（重複越滾越多）；`SettingsDB.delete` 不存在 → 停用同步到一半丟錯。皆已修。
- 同步進來的活動從來沒有送給 AI；現在依隱私等級（基本／摘要／詳細）整理成一小段提示詞給聊天室。
**文件**：README 重寫（功能、第一次設定、免費嵌入服務、記憶系統、每個 Worker／MCP／Discord／擴充功能的部署步驟、備份、隱私、疑難排解、開發）；擴充功能 README 更新；紫微斗數服務網址可在 MCP 設定頁自訂。
- 活動紀錄給 AI 看之前必須同時開啟「活動同步」與「允許 AI 角色存取」（這個開關原本存了卻從來沒被檢查），並排除被關掉的平台。活動隱私設定頁在設定不含 platforms 時會當掉，已修。擴充功能的自動同步改用 chrome.alarms（MV3 service worker 閒置會被關掉，setInterval 幾乎不會觸發），瀏覽器重啟時也會恢復。

### 2026-10-21 Discord Worker：每個人用自己的
- 確認 PWA 與 Worker 程式碼裡沒有寫死任何 workers.dev 網址或維護者的資源（`tests/unit/discord-self-hosted.test.mjs` 持續檢查）；Worker 網址欄位預設是空的，各人填自己的。
- 版控裡的 `discord-worker/wrangler.toml` 原本帶著維護者的 D1 資料庫 ID，改成佔位文字的範本（並附上排程）；維護者自己的設定放在被 `.gitignore` 忽略的 `wrangler.local.toml`，部署用 `npx wrangler deploy --config wrangler.local.toml --keep-vars`。
- （已處理）紫微斗數與 Bilibili 不再預設指向維護者的 Worker，見下一節。

### 2026-10-21 Discord 存取密鑰、共同觀看、紫微斗數自建
- **Discord Worker 存取密鑰（`ACCESS_KEY`）**：PWA 呼叫的所有介面都要帶密鑰（`Authorization: Bearer`／`X-Siios-Key`；瀏覽器直接開的 `/setup`、`/poll` 等 GET 可用 `?key=`；`/backup` 的 `?key` 仍是 BACKUP_KEY）。公開的只有狀態頁、`/discord/ping`（回版本與 `access_key_configured`）、`/keepalive`、`/discord/webhook`（Discord 簽章）。沒設 `ACCESS_KEY` 回 503、密鑰錯誤回 401、常數時間比較。`DISCORD_PUBLIC_KEY` 沒設時不再放行（之前會讓任何人偽造 Discord 事件）。
- **Discord 端驗證**：新表 `authorizedUsers`；`/auth key:<密鑰>` 通過才能用機器人（指令、私訊、頻道訊息、輪詢都一樣，沒通過的人不回、不存歷史，私訊每小時提示一次）；連錯 5 次鎖 15 分鐘；`/auth-reset` 只留自己。升級時已綁定過的使用者自動視為已驗證。
- **PWA**：`js/core/discord-worker-client.js`（`workerFetch` 自動帶密鑰、`testWorkerAccess`、`generateAccessKey`）；設定頁新增「存取密鑰」欄，「測試連接」會依序檢查連線、密鑰、版本；所有同步呼叫（角色／用戶／世界書／備份／對話／還原／綁定／記憶）改用 `workerFetch`。教學步驟 5 有「產生密鑰」鈕（並存進 PWA）、步驟 7 `/setup?key=`、步驟 8 `/auth`，另加常見問題與安全提醒。`WORKER_VERSION`／`EXPECTED_WORKER_VERSION` 為 2026.10.22。
- **共同觀看**：`js/core/co-watch.js`（面板、計時、API 呼叫、結束時存記憶）與 `co-watch-prompt.js`（網址解析、提示詞，純函式）。YouTube／Bilibili 共用；頻率可選（只在我說話時／30 秒／1／2／5 分鐘）；YouTube 用 `enablejsapi=1` 讀播放時間；內容來源是標題／頻道（YouTube oEmbed）、使用者貼的字幕或簡介、對話。角色看不到畫面與聲音，提示詞要求不編造。舊的「隨機關鍵字」即時留言與 Bilibili 一次性評論移除。
- **Bilibili**：改為只嵌入播放器，預設不連任何 Worker（`BILI_API` 預設空，要在設定鍵 `bilibili_worker_url` 填自己的才會用）；首頁不再跳登入提示，也不再從維護者的 GitHub 倉庫載入 Cookie。
- **紫微斗數**：加入神秘門（工具 `fortune_ziwei`，排盤引擎由 `scripts/build-ziwei-template.mjs` 產生 `ziwei-engine-template.js`，產生的 Worker 帶 `src/ziwei-engine.js` 與 `lunar-javascript` 依賴）；PWA 預設端點改為空，設定頁可填網址與 `MCP_API_KEY`；沒設定時給明確提示。維護者的 `ziwei-mcp-server` 實測可用，但 PWA 不再預設連它。
- **新增測試**：`discord-auth.test.mjs`（密鑰閘門、/auth、鎖定、升級、webhook 簽章）、`co-watch.test.mjs`、`ziwei-market.test.mjs`、`imports-resolve.test.mjs`（所有相對 import 都存在——抓到 `mcp-intelligence/index.js` 的 db 路徑錯誤並修正）。
- **未驗證**：真實 YouTube／Bilibili 嵌入播放與 postMessage 時間（瀏覽器窗格無外網播放驗證，邏輯用單元測試與假 API 驗過）；Workers AI 嵌入額度用完，bge-m3 實際呼叫仍未驗。
- **發現但未動**：`js/activity-router.js` 引用不存在的 `api/` 資料夾且無人使用（死碼）；Bilibili 的 `syncBilibiliCookieToGitHub` 仍寫死 `Siixii00/siios` 倉庫（登入入口已停用，建議整段刪掉）。

### 2026-10-21 記憶系統：跨 App 檢索、衰退、消化 API
- **查出的問題**：約 22 個 App 呼叫 `buildAppContext` 時沒有查詢句，而空查詢的結果是空的，所以大部分 App 其實讀不到任何記憶；約會把角色物件當選項傳（讀不到 characterId）；「記憶層級」設定沒有作用（提示詞一律用完整內容）；聊天記憶的摘要固定是同一句；睡眠週期只在凌晨 2–6 點 App 開著時才跑，手機幾乎碰不到（遺忘與強化等於沒運作）；「遺忘閾值」設定沒人讀；DecayEngine 預設 0.1 與設定頁預設 0.01 不一致；Discord 來的記憶被遺忘後下次同步會復活。
- **修正**：沒有查詢句時取該角色近期、重要的記憶（仍遵守來源／虛構設定）；提示詞改用 `displayContent`；聊天記憶的摘要取訊息前 40 字；睡眠週期啟動時補跑（`runSleepCycleIfDue`，24 小時內不重複，時間記在 `memory_last_sleep`）；遺忘閾值生效（`<=`，因為係數下限是 0.01）；預設衰減率統一 0.01；`MemoryDB.delete` 對 Discord 來源的記憶記下 `forgotten_memory_ids`（上限 3000），`importMany` 略過；約會與共同觀看改用正確的呼叫（共同觀看用影片標題當查詢句）。
- **記憶消化 API**：`core/memory-system/digest.js`（純函式：挑待消化、組提示詞、解析、套用結果）＋ `MemorySystem.digestPending/getDigestStats`。設定 `memory_api_url/key/model`（留空用聊天 API；分類器也走這組）。每批 8 則，寫回摘要、學到的事、重要度（與原值 4:6 混合）、類型、領域、標籤，補向量；API 本身出錯（額度／金鑰）就停止，不累計記憶的失敗次數，只有解析不出來才累計（上限 3）。只有填了專用 API 才自動做（啟動 30 秒後、每 15 分鐘、畫面開著），避免悄悄花掉聊天 API 的額度；設定頁有「立即消化記憶」與待消化數量。
- **測試**：`memory-retrieval.test.mjs`、`memory-digest.test.mjs`（用 `_memory-harness.mjs` 把 db.js 換成記憶體假資料庫）；瀏覽器用真的 IndexedDB 驗過消化、無查詢句檢索、墓碑與設定頁。
- **沒做**：`saveInteractionMemory` 仍不檢查記憶總開關（關掉時照寫、不會被讀）；每次檢索仍讀整張記憶表（記憶很多時會慢）。

### 2026-10-21 約會重寫成「虛擬見面」；記憶消化提示詞
- **查出的問題**：約會用 `APIClient.stream('dating-角色id')`，它讀的是資料庫裡該聊天室的訊息，所以自己組好的場景提示詞與歷史完全沒送出去（模型只收到最後一句話）；系統提示詞重複兩次；訊息直接塞 innerHTML（使用者與模型的文字可注入 HTML）；好感度是亂數、不會存；每一句都存一則記憶。
- **重寫**（`js/apps/dating/`）：`dating-data.js`（純函式：關係階段、時段、10 個場景含專屬活動與小插曲、自訂場景、互動解鎖、提示詞、回覆解析、關係紀錄）＋ `index.js`（選角色 → 關係頁與回憶 → 選場景 → 約會 → 結算）。改用 `APIClient.complete` 送完整的系統提示詞與最近 14 則；角色在回覆結尾輸出 `<affection>` 與 `<mood>`（解析後移除），好感度 −5～+8、每天最多增加 15、依關係階段解鎖場景與互動；場景可能從錢包扣款、禮物用掉背包庫存；結束時角色第一人稱寫回憶，存成一則記憶（重要度依好感變化與關係進展）；離開頁面時進行到一半的約會用本地摘要收尾。所有顯示的文字先跳脫 HTML，（動作）與 *動作* 以旁白樣式顯示。
- **記憶消化提示詞**：預設系統提示詞改成明確的規則（保留具體資訊、只記能長期使用的事、不編造、重要度要有區分）；設定頁「消化提示詞」（`memory_digest_prompt`，最多 1000 字）是追加的額外要求，不能改輸出的 JSON 格式。
- **測試**：`dating.test.mjs`、`memory-digest.test.mjs` 新增提示詞案例；瀏覽器用假 API 走完整個流程（選角色、場景鎖定、聊天、活動、送禮扣庫存、小插曲、結束與回憶）；順手修掉「面板重畫後結束按鈕失效」的 bug。
- **沒驗證**：真實模型是否穩定輸出 `<affection>` 標籤（沒輸出時用動作的基本值，不會壞）。

### 2026-10-21 約會：用聊天室判斷好感、手動指定關係、更細的解鎖
- **聊天評估**（`chatStatsFromMessages`、`estimateAffinity`、`applyChatEstimate`）：統計該角色的非群組聊天室訊息，以及以角色 id 當聊天室的 Discord 同步訊息（同 id 去重、太短略過）；`40×(1−e^(−使用者句數/120)) + 15×(1−e^(−聊天天數/15))`，30 天以上沒聊每 10 天扣 1（最多 12），上限 55，少於 5 句為 0。好感度只會被拉高、不會被扣；結果記在關係紀錄的 `chat`，6 小時內不重算。新角色的預設好感改為 10。
- **手動關係**：階段新增「訂婚」「已婚」（`manual: true`，好感度再高也不會自動變成）；「關係設定」可選自動或任一階段並寫補充說明（≤300 字，帶進提示詞並註明以此為準）。指定階段會設成該階段的起點（`start`）並關閉自動調整；`stageFloor` 是最低階段，好感下降也不會讓已婚消失；解鎖用 `effAffection`（至少是該階段門檻）。
- **解鎖條件**：`unlock` 可為數字或 `{affection, dates, stage}`，`checkUnlock` 回傳還缺什麼並顯示在畫面；手動指定曖昧以上的關係會豁免約會次數。新增場景「婚紗店」「我們的家（已婚）」與互動「邀舞」「輕吻額頭」「看戒指」，原有的牽手、擁抱、依偎也加了約會次數條件。
- **測試**：`dating.test.mjs` 增加階段、解鎖、手動關係、聊天統計與評估、提示詞案例（共 19 個）；瀏覽器用真的 IndexedDB 驗過聊天評估（42 句／10 天 → 19）、關係設定、已婚的場景與互動解鎖與提示詞內容。
- **沒做**：聊天評估只看句數與天數，不判斷情緒（用關鍵字判斷情緒不可靠）。

### 2026-10-21 約會讀世界書
- **查出的問題**：`buildAppContext`（所有 App 共用）只讀全域世界書條目與禁止事項，**不讀關鍵字觸發的條目**（聊天室才有）。現在加上 `keywordText` 選項，連同 `userMessage` 一起比對關鍵字，命中的條目放進 `worldInfo`；沒傳這兩者的 App 行為不變。
- **約會**：提示詞新增「必須遵守的世界設定」（全域＋觸發的關鍵字條目，上限 2500 字，註明衝突時以它為準）與「你的角色設定（重申）」（性格、背景各 600 字內）；關鍵字用場景名稱、場景描述、最近 4 則對話與關係說明觸發。
- **從世界書判斷關係**（`detectRelationHint`）：掃角色設定與啟用中的全域／關鍵字條目；條目只算提到該角色（名字、`{{char}}`）的句子，角色卡本身與名稱含角色名的條目整條都算；略過前任、離婚、過世、不是／沒有、曾經、假設、希望等句子；取最高的階段。結果存在關係紀錄的 `hint`，每次進關係頁重新判斷，自動模式下成為最低階段（和手動指定取較高者）；手動指定關係後不再採用。這是文字比對、不是理解，所以關係頁會顯示依據的句子，判斷錯了可以手動改。
- **測試**：`dating.test.mjs` 增至 25 個；瀏覽器用真的世界書條目驗過：全域條目寫「已結婚」→ 關係頁判斷為已婚並解鎖，關鍵字條目「咖啡」在咖啡廳約會時被帶進提示詞。

### 2026-10-21 用戶討厭的事一定要記住
- **為什麼不能只靠記憶系統**：一般記憶要查詢句命中才會被想起、也會隨時間淡化，而且只取前 5 筆；討厭的東西不能這樣——角色踩雷一次就讓人不舒服。
- **`core/dislikes.js`**（純函式＋存取）：`extractDislikes` 從使用者的話抽出「討厭／受不了／不吃／別再／無法接受…」的事（不含單獨的「不要」；「不討厭」「你討厭…」「…嗎？」「如果」不算；強調語氣如「說過很多次」「千萬」權重 2）；`sameThing` 判斷是否同一件事（包含、依序出現、相鄰字重疊）；`recordDislikes` 累加次數（≥2 標「反覆強調」，最多 40 條，手動新增的不丟）；`formatDislikePrompt`（次數多的在前，最多 15 條，要求不主動提、不開玩笑、不違背）。清單存在 `SettingsDB` 的 `user_dislikes`，屬於用戶（所有角色共用）。
- **接線**：`MessagesDB.create` 的使用者文字訊息（聊天室）、約會裡的話、共同觀看裡的話都會自動學習；記憶消化 API 的提示詞新增 `dislikes` 欄位，結果記進清單（來源 `digest`）；設定 → 記憶設定新增「我討厭的事」可手動新增（視為已強調）與刪除。
- **固定帶入**：聊天室放在提示詞最後（`backMessages`）；`buildAppContext` 放在系統提示詞最後（所有 App 與約會）；Discord：每次記憶同步，為每個啟用的角色推一則固定 id（`dislikes-<角色id>`）的永久記憶（重要度 1）。
- **測試**：`dislikes.test.mjs`（抽取、否定與問句、同一件事、累計、提示詞）、`memory-digest.test.mjs`；瀏覽器驗過：聊天室送「我最討厭香菜了」「我說過很多次了，我討厭香菜，別再提我的前任」→ 清單香菜 3 次、提我的前任 2 次，「你不要走」「我不討厭你」沒被記；聊天室與 App 的提示詞最後都有這段；設定頁可新增。
- **沒驗證**：Discord 機器人實際有沒有優先讀到那則永久記憶（要看 Worker 的記憶挑選，需你在 Discord 實測）；文字比對抓不到的說法（例如沒用到上面那些詞）要靠消化 API 或手動新增。

### 2026-10-21 Discord 記憶實測：怎麼運作、修了什麼
- **Discord 記憶實際怎麼運作**（用 Worker 真正的程式碼＋記憶體 SQLite＋假 Discord/AI 驗證，`tests/unit/discord-dislikes.test.mjs`，再對線上 Worker 做讀寫驗證）：
  - **PWA → Worker**：`/sync/memories` 把有歸屬角色的記憶推上去，Worker 加上 `[Siios 聊天]` 標籤存進 `memories`（同 id 覆蓋內容與重要度）。
  - **機器人回覆時**：`SELECT … WHERE (chat_id = 角色 OR character_id = 角色) AND 不是日誌 ORDER BY importance DESC, timestamp DESC LIMIT 60`，再用 2000 字的額度逐筆放進「[Related Memories]」，每筆壓成一行並去掉所有 `[…]`。**不看使用者這句話，只看重要度**（沒有查詢句比對，也沒有衰減）。
  - **Worker → PWA**：`/sync/chat?memories_only=1` 回傳 Discord 上整理出的記憶，**排除** `[Siios 聊天]` 開頭的（避免推上去又拉回來）。
- **我上一輪做的「討厭的事」同步有三個問題**，實測才發現：(1) 被當一般記憶壓成一行、與其他記憶共用 2000 字額度、`[…]` 被去掉，不是「必須遵守」的形式；(2) 只有 PWA 說的話會學，Discord 上說的完全沒學到；(3) PWA 每次推會整列覆蓋，之後若 Discord 也學就會互相蓋掉。
- **修正**：每個角色一列固定 id `dislikes-<角色id>`（永久、重要度 1），清單放在 `metadata.items`；回覆時**從一般記憶排除**，另外固定放在送給 AI 的訊息最後（不佔字數額度、保留換行與「反覆強調」）；Worker 的 `format-helpers` 區塊新增和 PWA `js/core/dislikes.js` 同一套的抽取／記錄／合併／提示詞（測試比對兩邊結果一致）；使用者在 Discord 說的話（輪詢與即時訊息兩條路，已驗證的使用者）當場學習，所以同一輪的回覆就已經帶著；PWA 推上去的清單與 Worker 上的**合併**（次數取較大，重複同步不會灌水）；PWA 同步改成**先拉再推**，拉下來的清單併進本機（`mergeRemoteDislikes`），不當一般記憶匯入。
- **版本**：`WORKER_VERSION` 與 `EXPECTED_WORKER_VERSION` 為 2026.10.23；已部署到維護者自己的 Worker 並用測試角色 id 驗證推送、合併、拉取（測試資料已刪除，剩 0 列）。
- **沒做／要知道**：Discord 的一般記憶仍然只依重要度挑選、不看使用者這句話（和 PWA 的檢索不同）；沒有在真實 Discord 頻道實際發訊息測試（會真的發訊息到你的頻道）。

### 2026-10-21 「討厭的事」不要一直被提起
- **問題**：清單寫成嚴厲的禁令（「絕對不可以碰」「反覆強調 N 次」）時，模型反而一直提到它們，例如「我特地幫你把香菜挑掉了」，很刻意。設定裡「用戶禁忌」那一行也一樣。
- **提示詞改成「安靜地做到」**（`formatDislikePrompt`）：標題改為「關於用戶的雷點（背景資訊，不是話題）」；明講不要主動提到、連「我知道你討厭…／記得你不吃…／我特地幫你避開／挑掉／沒放…」這類說明也不要說，不必讓對方知道你記得、不必邀功；不要為了體貼而刻意繞著說，只有用戶自己提起或不處理會不舒服時才自然帶一句；不拿來開玩笑或製造衝突；其他內容照常，不要整段變得小心翼翼。次數多的只標「（特別在意）」，不再用嚇人的字眼。用戶禁忌的那一行（PWA 的 `buildAppContext`、`world-info-loader`，Worker 的用戶設定）也加上「避開即可，不要提到它們，也不要說明你避開了什麼」。
- **偵測並重寫**（`findDislikeLeaks`，Discord Worker）：回覆裡出現用戶討厭的事、而用戶這句話沒提到時，附上提醒重寫一次（最多再試兩次，最後一次直接用）；用戶自己提起的不算。「不吃蔥」這類帶動詞的項目用「蔥」比對。
- **PWA 聊天室沒有這個重寫**：串流已經顯示給你看了，事後重寫會很奇怪，只靠上面的提示詞。
- **測試**：`dislikes.test.mjs`（提示詞語氣、偵測）與 `discord-dislikes.test.mjs`（模型說「我幫你挑掉了香菜」→ 重寫並只送出重寫後的；用戶自己提起不重寫；連續兩次仍然使用第三次；用戶禁忌帶提醒）。Worker 版本 2026.10.24，已部署。
- **沒驗證**：真實模型看了新提示詞後是否真的不再提（要你實際聊聊看）；偵測只認文字出現，模型換個說法（「那個綠色的香料」）抓不到。

### 2026-10-21 街機廳：實際玩過、難度實測、新增 4 個遊戲
- **實際在瀏覽器玩過**所有現有遊戲（選單、2048 過關、翻牌、踩地雷、貪吃蛇）；之後新遊戲也都用解題程式在瀏覽器裡玩到過關（數獨讀畫面題目解開、華容道 BFS、關燈暴力解、猜數字用回饋過濾候選）。
- **機器人與難度測量**（`tests/unit/_arcade-bots.mjs` 是工具，不是測試）：2048 有隨便滑／貪心角落／期望值搜尋（高手）三種；貪吃蛇用「吃到後還走得回尾巴」的安全路徑機器人；翻牌用不同記憶容量（∞／8／6／4 張）；踩地雷用單點＋子集規則的解題器；消消樂用隨機走／每步最高分；猜數字用「一致的猜法」；華容道用加權 A*。
- **查出並修掉的問題**：
  - **貪吃蛇的障礙物會圍出死胡同**（蛇一鑽進去只能撞死，蛇變長後更容易被困）：機器人在第 15 關只過了 58%；加上「每個空格至少兩個可走鄰格」的限制後所有關卡 ≥ 92%。
  - **消消樂前 14 關太簡單**（隨機亂走也過 8～10 成，高手只用兩成步數就達標）：目標改成「一般玩家平均每步表現」× 步數 × 逐關上升的比例，高手 100% → 後期約 65%，隨便走 65% → 約 10～30%。
  - **踩地雷最後幾關要靠猜**（密度 20% 時解題機器人只有 2 成不用猜、勝率 57%）：改成佈雷後用解題器驗證，重複佈到「不用猜」為止（最多 200 次，實測 15 關平均 1～14 次、單盤 ≤ 3 毫秒、成功率 100%），難度來自大小與密度而不是運氣。
  - **翻牌的上限太鬆**（只記 6 張的玩家 94～100% 都過）：改用實測定上限，前 5 關寬鬆，後期記 6 張約 5～8 成、記 4 張幾乎過不了；加到 15 關（最多 16 對）。
  - **2048** 加到 14 關（256 與 512 之間補階梯），高手每一關 ≥ 80%；貪心玩法到 512 就吃力。
  - **街機廳換遊戲時舊遊戲的點擊事件沒拆**（各遊戲都把事件綁在同一個容器上）：換遊戲會互相干擾，貪吃蛇的方向鈕會被別的遊戲的 `data-d` 觸發而丟錯誤。改成每次換遊戲都用全新的容器，並避免非同步載入完成時寫到已經換掉的容器。
- **新增內容**：貪吃蛇 15 關＋無盡模式（吃越多越快、記最高）；數獨（`sudoku-core.js`：回溯解題、唯一解檢查、只靠「唯一候選數」與「唯一位置」就能解的出題、筆記、提示 3 次、星數看提示與錯誤）；數字華容道（隨機走法打亂，一定解得開）；關燈（GF(2) 高斯消去算最少步數）；猜數字。街機廳頂端顯示累計星數；通關獎勵：每多一顆新的星星抽卡貨幣 +20（`awardGems`，只在星數進步時給，回到抽卡分頁會重新讀取）。
- **測試**：`arcade-games.test.mjs`（各遊戲核心規則）、`arcade-difficulty.test.mjs`（難度曲線，固定種子，約 16 秒）、`arcade-match3-difficulty.test.mjs`；全部 243 個。
- **注意**：2048 的關卡階梯改了，已經存的關卡進度（解鎖到第幾關、星數）是依關卡編號存的，新增的關卡會讓舊的星數對應到不同的關卡，不過不會丟失。
- **沒做**：抽卡模擬沒動；人的實際難度感受無法用機器人完全取代（機器人沒有手指的操作誤差），所以星數門檻與速度用機器人的數字當依據，請你實際玩玩看後告訴我哪些關卡覺得太難或太簡單。

### 2026-10-21 街機廳：更多關卡與每日挑戰
- **需求**：關卡玩光了會無聊。總關卡數由約 100 關增加到 **203 關**，另外加上每日挑戰，不會再有「玩光了」的狀態。
- **各遊戲的新關卡（都用機器人驗證過難度）**：
  - 貪吃蛇 15 → 40：第 16 關起是「大師挑戰」，每 5 關一輪（一輪裡速度 92→76 毫秒），下一輪整體更快（最快 66 毫秒）、障礙物最多 40、食物最多 30；機器人在取樣關卡 ≥ 50～90%，前 10 關穩過。
  - 2048 14 → 22：更緊的 1024（760→600 步），最後 3 關合出 2048（高手的搜尋約一半能過，要善用悔棋）。
  - 翻牌 15 → 27：最多 20 對（40 張，8 欄）；第 16 關起是高手挑戰（記 8 張的玩家從 9 成降到幾乎過不了，最後一關記 10 張也不到一半，完美記憶仍有 97%）。
  - 踩地雷 15 → 25：寬度最多 14 格（手機上才點得到）、密度 21～23%；每一盤仍然保證不用猜（出題最多試 600 次，實測最慢單盤約 0.2 秒）。
  - 數獨 12 → 24：第 13 關起提示數固定 25，改用 `minHidden`（需要「唯一位置」推理的最少次數，22→37）拉高難度，出題時多試幾題挑夠難的（最多 80 題，最慢約 1 秒，所以先顯示「出題中…」）。
  - 華容道 10 → 20：加到 6×6、打亂步數最多 200。星數改成相對於 `parFor`（最佳解大約的步數，打亂再多也不會超過隨機排列的典型值：3×3 約 22、4×4 約 53、5×5 約 105、6×6 約 170），3 星 ≤ par×2.5、2 星 ≤ par×4。
  - 關燈 10 → 21：加到 8×8（最少步數最多 40）。
  - 猜數字 12 → 24：加入「數字可重複」（改用標準 Mastermind 算法計 B）的 4、5 位數，以及 6 位數。
- **每日挑戰**（`daily.js` 純函式＋`levels.js` 存取）：`dayStamp`、`dailySeed(遊戲, 日期)`、`seededRng`（mulberry32）、`dailyLevel`（全部關卡的 40%～100%）、`nextStreak`（昨天有玩就 +1，斷了重算，跨月跨年正確）、`dailyReward`（40＋連續天數加成，最多算 7 天）。題目全部由日期種子產生（數獨、華容道、關燈、猜數字、翻牌；踩地雷由「日期＋第一下點的位置」決定，因為第一下之後才佈雷），所以每個人同一天拿到同一題。貪吃蛇與 2048 因為每一步都有隨機，沒有每日挑戰。當天第一次完成給抽卡貨幣，連續天數顯示在街機廳上方。
- **測試**：`arcade-games.test.mjs` 增加每日挑戰（同一天同一題、難度範圍、連續天數、獎勵）、猜數字重複數字的計分、各遊戲新關卡的結構；`arcade-difficulty.test.mjs` 增加高手挑戰的曲線（翻牌、猜數字重複／6 位、關燈 8×8、踩地雷第 25 關、2048 的 2048 關卡）。全部 249 個、約 47 秒。
- **瀏覽器驗證**：8 個遊戲的關卡數、每日挑戰按鈕、關燈每日挑戰解完拿到 40（再玩同一題不再給、連續 1 天顯示在上方）、數獨第 24 關 0.3 秒出題、翻牌 27 關 40 張、踩地雷 25 關第一下 26 毫秒。
- **沒做／要知道**：機器人只能證明「做得到」與「曲線上升」，高手挑戰關卡的實際難度要請你玩過後回報；每日挑戰不給星星（避免靠重複拿星），只給抽卡貨幣；已存的進度不受影響（關卡是接在後面）。
