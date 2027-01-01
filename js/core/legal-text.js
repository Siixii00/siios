// 第一次開啟時的簡短免責聲明（DISCLAIMER）與致謝頁（CREDITS）的文字。App 裡的頁面（js/apps/legal）與網站上的 credits.html
// （由 scripts/build-legal-pages.mjs 產生）都用這一份。完整的使用條款、隱私權政策與免責聲明在 legal-site/（獨立網站）。
// 純資料、不碰瀏覽器，Node 也能讀。每個區塊：字串＝一段文字，陣列＝項目清單。
export const LEGAL_UPDATED = '2026-12-28';
export const ISSUES_URL = 'https://github.com/Siixii00/siios/issues';
export const SITE_URL = 'https://siixii00.github.io/siios/';
export const REPO_URL = 'https://github.com/Siixii00/siios';
// 使用條款、隱私權政策與免責聲明放在這個獨立的網站（Cloudflare Pages），不在 App 裡；App 的設定頁只開啟這個網址
export const LEGAL_SITE_URL = 'https://siios-disclaimer.pages.dev/';
// 文字裡的網址（只含半形網址字元，後面接中文標點時不會把標點吃進去）：App 內與網站靜態頁都把它變成可點的連結
export const URL_RE = /https?:\/\/[A-Za-z0-9\-._~:/?#@!$&'*+,;=%]+/g;

// 免責聲明：簡短、白話的幾點。第一次開啟時（年齡確認畫面）與獨立網站上的文件最上面都顯示這一份；格式和下面文件的 sections 一樣。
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
        },
        {
            h: '給新手，也請體諒',
            blocks: [
                '開發者不排斥新手，會盡可能提供教學；但這個應用程式本身對新手的上手難度比較高。真的看不懂的話，建議把教學內容或錯誤訊息貼給其他 AI，請它帶你做。',
                '開發者不是客服。做 SIIOS 只是因為研究需要和個人興趣，也確實沒有收任何錢，同一個問題請不要重複問太多次。'
            ]
        }
    ]
};

// 只顯示在第一次開啟的年齡確認畫面（免責聲明上面）的說明。
export const FIRST_RUN_NOTICE = {
    title: '先說清楚',
    items: [
        { h: '免費軟體', text: 'SIIOS 完全免費，禁止任何營利使用。付費取得的都是未經授權的途徑，請當心受騙。' },
        { h: '開源', text: '程式碼公開在 ' + REPO_URL + '，以 CC BY-NC 4.0 授權。這是個人研究 AI 的作品，不是商業產品。' },
        { h: '不代理、不代購', text: '開發者不提供 API 代理、代購、代儲值，也不販售金鑰。AI 的 API 請自己向供應商申請。' },
        { h: '防詐騙', text: '開發者和群組管理員不會私訊你要錢、API 金鑰、Token、密碼、驗證碼或備份檔。有人這樣做就是詐騙，不要回應，也不要轉帳；來路不明的連結不要點。' },
        { h: '研究說明', text: '開發者目前碩士在讀，研究 AI 使用習慣。你在 SIIOS 的 Discord 群組裡給的回饋，可能會用於論文或研究發表，但不會直接引用任何人的話；有論文發表的話，會放到群組裡。App 裡的聊天、角色和設定不會因此被收集。' }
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
                'SIIOS 本身以 CC BY-NC 4.0（姓名標示－非商業性）授權公開，禁止營利使用，原始碼在 https://github.com/Siixii00/siios。下面是我們用到、由別人製作的東西，謝謝這些作者與社群。',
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
                'three.js 0.160.0：MIT，3D 預覽與約會、宅家的 3D 場景用到，自架在 App 裡。',
                'SoundWeaver 的按鈕音效（Copyright 2026 SoundWeaver contributors）：MIT，街機廳和約會首頁用到，授權全文放在 assets/sfx/LICENSE.txt。',
                'opencc-js 1.4.2（nk2028）：MIT，簡體中文介面的繁簡轉換，自架在 App 裡；內含的 OpenCC 詞庫是 Apache License 2.0。',
                'JSZip 3.10.2：MIT 或 GPLv3（擇一），MCP 市集打包下載用到，自架在 App 裡。',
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
                'GitHub Pages（網站與備份）。'
            ]]
        },
        {
            h: '補充與聯絡',
            blocks: ['有授權上的疑問、或想補上遺漏的致謝，請到 GitHub 開一個 Issue：' + ISSUES_URL]
        }
    ]
};
