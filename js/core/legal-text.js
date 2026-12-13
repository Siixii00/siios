// 隱私權政策與使用條款的文字。App 裡的頁面（js/apps/legal）與網站上的靜態頁（privacy.html、terms.html，
// 由 scripts/build-legal-pages.mjs 產生）都用這一份，內容只改這裡。純資料、不碰瀏覽器，Node 也能讀。
// 每個區塊：字串＝一段文字，陣列＝項目清單。
export const LEGAL_UPDATED = '2026-12-14';
export const ISSUES_URL = 'https://github.com/Siixii00/siios/issues';
// 文字裡的網址（只含半形網址字元，後面接中文標點時不會把標點吃進去）：App 內與網站靜態頁都把它變成可點的連結
export const URL_RE = /https?:\/\/[A-Za-z0-9\-._~:/?#@!$&'*+,;=%]+/g;

// 免責聲明：簡短、白話的幾點。第一次開啟時（年齡確認畫面）、隱私權政策與使用條款兩頁的頂端、
// 網站上的 privacy.html／terms.html 都顯示這一份；格式和下面兩份文件的 sections 一樣。
export const DISCLAIMER = {
    id: 'disclaimer',
    title: '免責聲明',
    sections: [
        {
            h: '不追蹤使用者',
            blocks: ['SIIOS 沒有帳號、廣告或分析追蹤程式，開發者不會追蹤你的使用，也收不到你的聊天、角色或設定，這些只存在你的裝置上。只有你自己開啟的選填功能（如預設關閉的「研究參與」）才會依隱私權政策送出有限的資料。']
        },
        {
            h: 'AI 生成的內容',
            blocks: ['角色的回覆、世界書、貼文、圖片等內容都由你選的 AI 服務生成，可能不正確、不恰當或令人不舒服。角色與情節都是虛構的。']
        },
        {
            h: '不是專業意見',
            blocks: ['健康、投資、星座等功能只是遊戲或參考，不是醫療、法律、財務或心理建議，請不要依賴 AI 的回覆做重要決定；有緊急狀況請找專業人員。']
        },
        {
            h: '內容由你自己負責',
            blocks: ['開發者不會看到、也不審查你產生的內容；你送出的內容依你選的 AI 服務自己的政策處理，怎麼使用由你自己負責。內建的年齡限制與內容過濾只是輔助，不保證完全正確。']
        },
        {
            h: '依現況提供',
            blocks: ['SIIOS 免費、依現況提供，不保證沒有錯誤、不中斷或資料不遺失，請自己定期備份；開發者不負責因使用造成的損失。']
        }
    ]
};

export const PRIVACY = {
    id: 'privacy',
    disclaimer: true, // 頁首顯示免責聲明
    title: '隱私權政策',
    summary: 'SIIOS 的資料存在哪裡、什麼時候會離開你的裝置、怎麼全部刪掉。',
    sections: [
        {
            h: '先講重點',
            blocks: [
                'SIIOS 是開放原始碼、免費的網頁 App（PWA）。你的資料都存在你自己的裝置上。開發者沒有帳號系統，也沒有廣告或分析追蹤程式，沒有存放你資料的伺服器，所以收不到你的聊天、角色、記憶或設定（選填的「SIIOS 書庫」只存作者上傳、已經加密的資源包，見下面）。',
                ['只有在你自己設定並使用某個功能時，相關內容才會從你的裝置送到你指定的服務（見下面「什麼時候資料會離開你的裝置」）。', '你可以隨時下載備份，也可以在「設定 → 資料備份與還原 → 清除所有資料」把這台裝置上的資料全部刪掉。']
            ]
        },
        {
            h: '存在你裝置上的資料',
            blocks: [
                ['聊天紀錄與訊息、角色與使用者面具、記憶、世界書。', '設定：包含你填的 AI 服務網址、API 金鑰，以及 GitHub、Notion、Discord Worker 等服務的 Token。', '你填的出生日期：只用來判斷是否滿 18 歲，只存在這台裝置上。', '你加入的圖片網址或照片、遊戲與虛擬經濟的進度。', 'App 切換器的縮圖：畫面的簡化版，文字只畫成色條、不含實際文字，但可能含頭像等小圖。'],
                '這些存在瀏覽器的 IndexedDB 與 localStorage。清除瀏覽器的網站資料、解除安裝主畫面上的 App，或使用「清除所有資料」都會把它們刪掉。',
                'API 金鑰與 Token 存在你的瀏覽器裡，備份檔也會包含它們。請妥善保管備份檔，也不要在共用的裝置上使用。'
            ]
        },
        {
            h: '什麼時候資料會離開你的裝置',
            blocks: [
                '以下都是你設定或使用那個功能時才會發生；沒設定、沒用就不會送出。',
                [
                    '聊天用的 AI 服務（你在「聊天 API 串接設定」填的網址，例如 OpenAI 相容服務、Google Gemini 等）：和角色聊天、各個 App 的生成、AI 撰寫世界書、聊天總結等，會把聊天內容、角色設定、世界書、記憶（依功能）和你的名字送給這個服務。使用「看圖」功能時會送出圖片網址或圖片資料。',
                    '嵌入模型（記憶的語意搜尋，選填）：記憶的文字會送給你設定的嵌入服務。',
                    '你自己部署的 Worker（合成服務的語音與圖片、MCP 工具、Discord 機器人、研究參與）：資料送到你自己的 Cloudflare 帳號，Worker 再依你的設定轉給 Cloudflare Workers AI 或你指定的第三方服務。',
                    '備份：GitHub（你自己的私人 repo，用你提供的 Token）與 Google Drive（經你授權）。備份檔包含聊天、角色、記憶與設定（含金鑰）。',
                    'Notion 同步、跨裝置活動同步（GitHub Gist）、Discord 整合：都是選填，開啟後才會連線。',
                    '研究參與（選填、預設關閉）：只送匿名編號、週別、這週用過哪些 App 的名稱，不含任何內容或個人資料；未滿 18 歲看不到、也不會送出，隨時可退出。',
                    '傳送位置：你在聊天室傳送位置時，會用瀏覽器的定位（要你允許），位置會成為聊天內容的一部分；地圖由 OpenStreetMap 提供。',
                    '天氣與「真實世界背景」：會用你輸入的城市名稱（或你允許的位置）向 Open-Meteo 查天氣與地理編碼。',
                    '你按下「上傳」把頭像傳到圖床時，圖片會送到 catbox.moe（第三方免費圖床，網址是公開的）。',
                    '社群、影音與資訊類的 App：Twitter 與 Bilibili 的內容來自本專案 GitHub 倉庫裡定期更新的公開快取，另有 Hacker News 的公開 API；Instagram App 的示範圖片來自 Unsplash；YouTube、Bilibili 的影片用它們自己的嵌入播放器，這些網站可能放 Cookie 或記錄你的觀看。',
                    '3D 預覽與 MCP 工具：第一次用到時，會從 jsDelivr（公開的 JavaScript 載入服務）下載 three.js 與 JSZip 程式庫。',
                    'SIIOS 書庫（選填，開發者放在 Cloudflare 上的服務）：你在「World Info → 用金鑰導入」按「從書庫取用」時，App 會把你輸入的金鑰單向算成「查詢碼」，用查詢碼向書庫要加密的資源包；金鑰本身不會送出，書庫看不到內容，也不記錄誰讀了什麼、不存你的 IP。匯入時 App 會下載公開的「撤下名單」（內容指紋的清單），在你的手機上比對，所以書庫不知道你匯入了什麼。作者上傳、原作者提出主張、送聯絡表單時會用 Cloudflare Turnstile 確認你不是機器人，並用「每天換鹽的 IP 雜湊」計算每天的次數（兩天內清除，無法還原成 IP）。聯絡表單的訊息與你留下的回信信箱，會用電子郵件寄給開發者。作者在書庫網頁編輯的草稿、金鑰與管理碼只存在作者那個瀏覽器裡。'
                ],
                '上面這些連線，對方都會看到你的 IP 位址與瀏覽器資訊；各服務如何處理，依它們自己的隱私政策。此外，網站本身放在 GitHub Pages，GitHub 會依它的政策記錄一般的連線資訊。'
            ]
        },
        {
            h: '第三方 AI 服務',
            blocks: [
                '你選的 AI 服務會依它自己的隱私政策處理你送出的內容，可能會保存紀錄、也可能用來改善模型。請在使用前閱讀它的政策，也不要送出你不想讓對方知道的個人資料。SIIOS 的開發者看不到、也無法控制這些內容。'
            ]
        },
        {
            h: '年齡與兒童',
            blocks: [
                '第一次開啟時會請你填出生日期，只存在這台裝置、用來判斷是否滿 18 歲；未滿 18 歲時，部分內容會鎖起來。這是自行申報，不是身分驗證。',
                'SIIOS 不是為 13 歲以下的兒童設計的，請不要讓他們使用。'
            ]
        },
        {
            h: '你的選擇與控制',
            blocks: [
                ['備份：「設定 → 資料備份與還原」可以下載備份檔，也可以備份到你自己的 GitHub 或 Google Drive。', '清除：「設定 → 資料備份與還原 → 清除所有資料」會刪掉這台裝置上的聊天、角色、記憶、設定、API 金鑰與出生日期，不能復原，刪完會回到第一次開啟的樣子。', '雲端的副本不在清除範圍內：已經存到 GitHub、Google Drive、Notion、你的 Worker 或 AI 服務那邊的資料，要到那些服務自己刪。', '你隨時可以不設定、關掉或不使用上面列的任何一個會連線的功能。']
            ]
        },
        {
            h: '政策更新',
            blocks: ['這份政策有更新時，會改這一頁的內容與「最後更新」日期。']
        },
        {
            h: '聯絡',
            blocks: ['有問題或想提出意見，請到 GitHub 開一個 Issue：' + ISSUES_URL]
        }
    ]
};

export const TERMS = {
    id: 'terms',
    disclaimer: true,
    title: '使用條款',
    summary: 'SIIOS 免費提供，請在了解 AI 內容與虛擬貨幣的限制後使用。',
    sections: [
        {
            h: '接受條款',
            blocks: ['使用 SIIOS 就表示你同意這份條款與《隱私權政策》。不同意的話，請不要使用。']
        },
        {
            h: '服務內容',
            blocks: ['SIIOS 是在瀏覽器裡執行的 AI 角色互動 App，免費提供、依現況提供。功能可能隨時調整或停止，不保證一直可用。程式碼以 MIT 授權公開。']
        },
        {
            h: '年齡限制',
            blocks: [
                '部分內容限滿 18 歲的人使用，是否滿 18 歲以你自己填的出生日期為準。請誠實填寫，不要嘗試繞過年齡限制。',
                '不得製作、匯入或傳播涉及未成年角色的性內容；App 會自動偵測並擋下，但偵測不保證完全正確，責任仍在使用者。'
            ]
        },
        {
            h: 'AI 生成的內容',
            blocks: [
                ['角色的回覆、世界書、貼文、劇本、圖片與音樂等內容，都是由你選擇的 AI 服務生成，可能不正確、不恰當或令人不舒服。', '角色與情節都是虛構的。', '不是醫療、法律、財務、心理或其他專業意見。健康紀錄、投資模擬器、星座與紫微斗數等只是遊戲或參考，不構成建議；有緊急或嚴重的狀況，請找專業人員或當地的求助管道。'],
                '請不要依賴 AI 的回覆做重要決定。'
            ]
        },
        {
            h: '你的責任',
            blocks: [
                ['AI 服務與各種第三方服務的金鑰、費用都由你自己負責；SIIOS 不計費、也不代收任何費用。', '請遵守你所使用的各個服務的條款。', '不要輸入你沒有權利提供的資料（例如別人的隱私或機密）。', '匯入的圖片，請先確認你有權使用。','禁止照搬別人的角色卡：匯入別人的角色卡之前，必須先取得作者同意。匯入時要勾選「這張卡是我自己的，或已取得作者同意」，勾選就代表你保證這件事屬實，責任在你。', '匯入進來的角色卡，App 會標示來源與原作者，而且不提供匯出或分享。也請不要用其他方式（例如備份檔、複製貼上、截圖）把別人的角色卡內容轉給別人或公開。', '世界書也一樣：匯入別人的世界書（包括用金鑰取得的 SIIOS 資源包）之前，必須先取得作者同意，匯入時要勾選「這本書是我自己的，或已取得作者同意」；匯入進來的世界書會標示來源與作者，而且不提供匯出或分享。','不得用於違法、騷擾、侵害他人權利，或產生違反所在地法律的內容。']
            ]
        },
        {
            h: '資源包與 SIIOS 書庫',
            blocks: [
                'SIIOS 書庫是選填的免費服務：作者把世界書與角色卡加密後上傳，別人用金鑰取用。書庫只存加密後的內容，看不到、也不審查內容。',
                ['上傳的人要保證：這是自己的創作，或已取得原作者同意轉載。請不要上傳照搬別人的作品。', '書庫不接受 SillyTavern 現有的角色卡：作者頁不收任何檔案，內容只能自己打字或貼上；寫著 SillyTavern、酒館角色卡等字眼，或角色卡帶有 SillyTavern 特有標記的，不能上傳，App 也不匯入。', '資源包不放任何圖片（版權考量），上傳時有圖會自動拿掉；頭像由讀者自己在 App 設定，只存在本機。', '上傳的人可以用管理碼更新或刪除雲端版。刪除只會刪掉雲端版，已經被下載的副本刪不掉；管理碼遺失就無法更新或刪除。'],
                '原作者自助處理：原作者用金鑰看過內容後，可以在書庫網頁填「我是原作者」並附上原作出處，該包會立刻停止新的下載，並出現聯絡 SIIOS 作者刪除的表單。上傳者可以在 7 天內用管理碼提出異議；沒有異議就永久撤下，並記下內容指紋，原封不動再上傳或再匯入都會被擋下；有爭議的由 SIIOS 作者處理，結果以 SIIOS 作者的判斷為準。',
                '不是從 SIIOS 書庫取得的資源包（檔案、貼上碼）：SIIOS 不維護也不負責，任何問題由你自行承擔責任和風險，匯入前 App 會要你確認這一點。',
                '書庫照現狀提供，不保證一直存在或內容可用；為了防止濫用，可能限制上傳次數或暫停服務。'
            ]
        },
        {
            h: '虛擬貨幣與抽卡',
            blocks: ['App 裡的錢幣、貨幣與抽卡都是遊戲內的虛擬物，沒有現實價值，不能兌換、買賣或轉讓，也不涉及真實金流。抽卡的機率與保底顯示在抽卡畫面。']
        },
        {
            h: '第三方服務與商標',
            blocks: ['SIIOS 裡的社群、影音與購物等 App 是模擬或串接公開資料的介面，不是各平台的官方 App，與這些平台沒有合作或隸屬關係。名稱與商標屬於各自的所有人。']
        },
        {
            h: '內容與授權',
            blocks: ['你自己建立的內容（聊天、角色、設計等）仍屬於你。SIIOS 的程式以 MIT 授權公開；內附的第三方字型、圖示與函式庫，授權文字放在專案的 assets/vendor/licenses 資料夾。']
        },
        {
            h: '免責聲明與責任限制',
            blocks: ['SIIOS 依現況提供，不保證沒有錯誤、不會中斷，也不保證資料不會遺失，請自己定期備份。在法律允許的範圍內，開發者不負責因使用或無法使用 SIIOS 所造成的任何損失。']
        },
        {
            h: '條款更新與聯絡',
            blocks: [
                '條款有更新時，會改這一頁的內容與「最後更新」日期。',
                '有問題請到 GitHub 開一個 Issue：' + ISSUES_URL
            ]
        }
    ]
};

// 致謝與開源授權：只列在專案裡查得到授權的素材、字型、程式庫，與執行時用到的資料來源。授權全文在 assets/vendor/licenses。
// 內建世界書與 data/ 裡的內容來源還在整理（見 docs/COMPLETION_WORKFLOW.md 第 6、7 項），整理完再補。
export const LICENSES_URL = 'https://github.com/Siixii00/siios/tree/main/assets/vendor/licenses';
export const CREDITS = {
    id: 'credits',
    title: '致謝與開源授權',
    summary: 'SIIOS 用到的素材、字型、程式庫與資料來源，以及它們的授權。',
    sections: [
        {
            h: '先講重點',
            blocks: [
                'SIIOS 本身以 MIT 授權公開，原始碼在 https://github.com/Siixii00/siios。下面是我們用到、由別人製作的東西，謝謝這些作者與社群。',
                '字型、圖示與程式庫的授權全文放在專案的 assets/vendor/licenses 資料夾：' + LICENSES_URL
            ]
        },
        {
            h: '美術與圖示',
            blocks: [[
                'Kenney（https://kenney.nl）的 Roguelike Indoor pack（角色的家的地板與家具）與 Tiny Farm（農場的圖塊）：CC0（公眾領域）。作者不要求署名，但我們想謝謝他。',
                'Material Symbols Outlined（Google）：Apache License 2.0，App 裡的圖示字型。',
                'Font Awesome Free 6.5.1（Fonticons, Inc.，https://fontawesome.com）：圖示 CC BY 4.0、字型 SIL OFL 1.1、程式碼 MIT，授權見 https://fontawesome.com/license/free。'
            ]]
        },
        {
            h: '字型',
            blocks: [
                ['Inter（Copyright 2020 The Inter Project Authors）', 'Be Vietnam Pro（Copyright 2021 The Be Vietnam Pro Project Authors）', 'Space Grotesk（Copyright 2020 The Space Grotesk Project Authors）', 'Overpass Mono（Copyright 2021 The Overpass Project Authors）', 'JetBrains Mono（Copyright 2020 The JetBrains Mono Project Authors）'],
                '以上都是 SIL Open Font License 1.1。中文使用你裝置內建的字型。'
            ]
        },
        {
            h: '程式庫',
            blocks: [[
                'idb 8.0.4（Jake Archibald）：ISC，IndexedDB 的小包裝。',
                'qrcode-generator（Kazuhiko Arase）：MIT，產生付款碼的 QR Code。「QR Code」是 DENSO WAVE INCORPORATED 的註冊商標。',
                'Tailwind CSS 3.4.17（含 forms、container-queries 外掛）：MIT，用來建置樣式，產生的 CSS 檔開頭保留了它的授權標示。',
                'three.js：MIT，3D 預覽與約會的 3D 場景用到時才從 jsDelivr 下載。',
                'JSZip：MIT 或 GPLv3（擇一），MCP 市集打包下載用到時才從 jsDelivr 下載。',
                '紫微斗數 MCP 的 Worker 範本，會請你自己安裝 Hono（MIT）與 lunar-javascript（MIT）。'
            ]]
        },
        {
            h: '資料與服務',
            blocks: [[
                '天氣與地理編碼：Open-Meteo（https://open-meteo.com），資料採 CC BY 4.0。',
                '地圖搜尋：OpenStreetMap 的 Nominatim，資料 © OpenStreetMap 貢獻者，ODbL，見 https://www.openstreetmap.org/copyright。',
                'Instagram App 的示範照片：Unsplash 的攝影師們，Unsplash License，見 https://unsplash.com/license。',
                'Hacker News 的公開 API（https://github.com/HackerNews/API）。',
                'jsDelivr（公開的程式庫載入服務）與 GitHub Pages（網站與備份）。'
            ]]
        },
        {
            h: '補充與聯絡',
            blocks: ['有授權上的疑問、或想補上遺漏的致謝，請到 GitHub 開一個 Issue：' + ISSUES_URL]
        }
    ]
};
