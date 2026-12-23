// 「MCP 工具創建與連接」教學的內容（不依賴瀏覽器，方便測試）；畫面在 mcp-guide.js
// 寫給新手、以手機為主：每一步說清楚「要你自己點」的地方（註冊、登入、按允許）。
// 用語要和畫面一致：神秘門的「生成程式碼」「三步驟上線」「測試並加入」、設定的「MCP 工具整合」。
// step 欄位：title、html（可含 <b>、<code>、<a>）、copy（一鍵複製的項目）、open（開外部網頁）、go（App 內頁面）

export const CLOUDFLARE_URL = 'https://dash.cloudflare.com/?to=/:account/workers-and-pages/create';
export const NOTION_INTEGRATIONS_URL = 'https://app.notion.com/developers/connections';
export const GOOGLE_CLOUD_URL = 'https://console.cloud.google.com/projectcreate';

export const GUIDE_SECTIONS = [
    {
        heading: '一、MCP 工具從無到有',
        intro: '全程用瀏覽器就能做，不用寫程式、不用終端機。建議第一次用電腦做（Cloudflare 的程式碼編輯器在手機上不好選取）；做完之後角色在手機上照常使用。',
        steps: [
            {
                title: '0. MCP 是什麼？你需要準備什麼',
                html: [
                    '<b>MCP 工具</b>是讓 AI 角色「動手做事」的小程式：查天氣、翻譯、把筆記記到 Notion、讀你雲端硬碟裡的文件。聊天時角色會自己判斷這句話要不要用工具，用完再用自己的口氣告訴你結果。',
                    '工具跑在<b>你自己的 Cloudflare Worker</b>（免費方案就夠個人使用）：金鑰與資料只在你自己的帳號，不會經過別人的伺服器。',
                    '要準備的只有一個 <b>Cloudflare 免費帳號</b>（用電子郵件註冊）。有些工具另外要你自己的金鑰，後面的章節會教。',
                    '工具有三種來源：<b>App 內建</b>（提醒、行程、用藥、心情，不用部署，到「設定 → MCP 工具整合 → App 內建工具」開啟）、<b>神秘門挑選</b>（要部署一次）、<b>自己寫的自訂工具</b>。'
                ],
                go: [{ label: '開啟神秘門', path: '/mcp-market' }]
            },
            {
                title: '1. 在 App 裡創建：挑工具、生成程式碼',
                html: [
                    '主畫面開啟<b>神秘門</b>。每張工具卡片右邊的小標籤告訴你需求：<b>免費・免金鑰</b>（直接能用）、<b>需要金鑰</b>（要先到該服務拿金鑰）、<b>App 內建</b>（不用部署）。',
                    '點卡片左邊的圓框勾選要的工具（一次勾幾個都可以，會放進同一個 Worker），點卡片本身可以看參數與說明。',
                    '畫面最下面按<b>生成程式碼</b>，會跳出「三步驟上線」。',
                    '想自己寫工具：神秘門上面的紫色區塊<b>自定義 MCP 工具 → 新增工具</b>，填：英文的工具名稱、中文名稱、描述（寫清楚，角色才知道什麼時候用）、參數（JSON）、執行代碼（JavaScript，可以用 <code>args</code> 參數、<code>env</code> 金鑰、<code>fetch()</code>，最後要 <code>return</code> 結果）。存好後回清單勾選，一起生成。'
                ]
            },
            {
                title: '2. 部署到 Cloudflare：「三步驟上線」的前兩步',
                html: [
                    '<b>步驟 1 拿到程式碼：</b>按「下載 worker.js」或「複製程式碼」。',
                    '<b>步驟 2 貼到 Cloudflare（以下是要你自己動手的部分）：</b>',
                    '① 按「開啟 Cloudflare」，<b>註冊或登入</b>（要到信箱點驗證信，這一步只有你能做）。',
                    '② 左邊 <b>Workers &amp; Pages</b>（中文：Workers 和 Pages）→ <b>Create application</b>（建立應用程式）→ 選 <b>Hello World</b> 範本 → 名稱隨便取（例如 <code>siios-mcp</code>）→ <b>Deploy</b>（部署）。',
                    '③ 部署完按 <b>Edit code</b>（編輯程式碼）：左邊檔案裡的程式<b>全選、刪掉</b>，貼上步驟 1 的程式碼，再按右上角 <b>Deploy</b>。',
                    '④ 回到這個 Worker 頁面：<b>Settings</b>（設定）→ <b>Variables and Secrets</b>（變數和密碼）→ <b>Add</b>（新增），<b>Type 選 Secret</b>，名稱填 <code>MCP_API_KEY</code>，值貼上精靈畫面裡那串<b>金鑰</b>（按「複製金鑰」），再按 <b>Deploy</b> 儲存。',
                    '金鑰是這個 Worker 的「密碼」：只有知道它的你的 App，才能呼叫你的工具。需要自己金鑰的工具（Notion、Google Drive 等），精靈畫面會列出還要新增哪些 Secret，用同樣方式新增。'
                ],
                copy: [{ label: 'Secret 名稱：MCP_API_KEY', text: 'MCP_API_KEY' }],
                open: [{ label: '開啟 Cloudflare', url: CLOUDFLARE_URL }],
                tip: '如果選的工具含「額外的程式檔」（例如紫微斗數），精靈會改成 ZIP＋指令版（要用電腦的終端機，步驟畫面上有）。'
            },
            {
                title: '3. 連回 SIIOS：貼網址，測試並加入',
                html: [
                    '部署完成後，Cloudflare 的 Worker 頁面會顯示一個網址，結尾是 <code>.workers.dev</code>，複製它。',
                    '<b>步驟 3：</b>回到 App 精靈，把網址貼進欄位，按<b>測試並加入</b>。看到「完成！已連線，找到 N 個工具」就成功了，同時已自動加進你的 MCP 設定。',
                    '手動加入也行：<b>設定 → MCP 工具整合 → ＋ 新增 MCP 伺服器</b>，填名稱、Worker URL（網址）、API Key（填 <code>MCP_API_KEY</code> 的那串金鑰），「綁定角色」不選＝所有角色都能用；按「測試連線」再儲存。',
                    '每個聊天室還有自己的開關：聊天室設定的「MCP 工具」→「啟用 MCP 工具」，可以選要開哪些伺服器。',
                    '試試看：對角色說一句需要工具的話，例如「幫我查一下今天的天氣」。<b>要不要用工具由角色自己判斷</b>，所以說得越明確（「幫我查…」「幫我記到…」）越容易用到。'
                ],
                go: [{ label: '開啟 MCP 工具整合', path: '/settings/mcp' }]
            },
            {
                title: '4. 之後想加工具、換工具',
                html: [
                    '回神秘門重新勾選、生成，把新的程式碼<b>貼上覆蓋</b>同一個 Worker 的程式碼並 Deploy（已經設好的 Secret 不會消失，新工具需要的新 Secret 要補）。',
                    '然後到「設定 → MCP 工具整合」按<b>重新整理工具清單</b>，角色就看得到新工具。不想用的伺服器可以在清單裡關掉，或點進去刪除；Cloudflare 那邊的 Worker 到 Settings 最下面可以刪除。'
                ]
            }
        ]
    },
    {
        heading: '二、串聯 Notion',
        intro: 'Notion 有兩種接法，用的是同一組「連接」（Notion 以前叫整合）與資料庫，可以只做其中一種，也可以兩種都做。接法 A 最簡單：連好之後，角色會自己把你們的事寫成 Wiki 並放上 Notion，不用你開口。',
        steps: [
            {
                title: '5. 先在 Notion 準備連接與資料庫（兩種接法都要）',
                html: [
                    '開啟 Notion 的<b>開發人員連接</b>頁（下面的按鈕），<b>登入</b>後按右上角 <b>新連接</b>：「連接名稱」隨便取（例如 <code>SIIOS</code>），「驗證方式」選 <b>API 權杖</b>，按<b>建立連接</b>。',
                    '建立後會進到連接的<b>設定</b>頁，找到「整合權杖」裡的 <b>API 權杖</b>（平常是點點），按右邊的<b>複製</b>圖示。權杖以 <code>ntn_</code>（舊的是 <code>secret_</code>）開頭，<b>這串像密碼，不要貼到公開的地方</b>。',
                    '在 Notion 新增一個<b>資料庫</b>（新增頁面 → 選「表格」資料庫），名稱例如「SIIOS 筆記」。標題欄位叫什麼都行（名稱、Name…），想要標籤就加一個<b>多選</b>欄位叫 <code>Tags</code>。',
                    '回到連接頁，切到<b>內容存取權限</b>分頁 → <b>編輯存取權限</b>，在搜尋欄打資料庫的名稱，點一下選取（會顯示「已新增」）→ 按<b>儲存</b>。<b>這一步一定要做</b>：沒開放給連接的資料庫，它看不到，會顯示找不到。',
                    '開啟那個資料庫，按右上角的<b>連結</b>圖示（或網址列）複製資料庫的網址。網址裡那串 32 個英數字就是 Database ID，App 會自己從網址裡取出來。'
                ],
                open: [{ label: '開啟 Notion 開發人員連接頁', url: NOTION_INTEGRATIONS_URL }]
            },
            {
                title: '6. 接法 A：角色自己寫 Wiki，自動放上 Notion（App 內建，不用部署）',
                html: [
                    '開啟 <b>角色 Wiki</b>，右上角按<b>設定</b>，找到「Notion API 整合」：<b>API Token</b> 貼 API 權杖、<b>Database ID</b> 貼資料庫網址，按<b>連接 Notion</b>。',
                    '接著，在同一個設定視窗的「角色自己寫 Wiki」打開開關，勾選要寫的角色。之後<b>不用你開口</b>：聊滿你設定的則數（預設 30 則，可調 10～200），角色就會自己寫一篇條目放進她的 Wiki（自己、眼中的你、你們一起經歷的事、世界與人物，輪流寫），並自動出現在 Notion 的資料庫。每天最多寫幾篇也能設（預設 3 篇）。每篇會呼叫一次 AI、用你的 API 額度，所以預設關閉；App 要開著才會寫。',
                    '另外，連接後也有兩個手動按鈕：<b>同步到 Notion</b>（把 Wiki 頁面送上去，標題欄位名稱不是 Name 也行，缺少的「WikiId」欄位會自動建立）、<b>從 Notion 拉取</b>。同一頁再同步一次會更新，不會重複。',
                    '<b>記憶管理</b>也能用同一組設定：在 Memory 頁的匯出區按<b>匯出到 Notion</b>，把記憶送到同一個資料庫。',
                    '這種接法的 Token 存在你這支 App 的資料庫裡，只在你按同步、或角色寫完一篇自動同步時，直接送到 Notion。'
                ],
                go: [{ label: '開啟角色 Wiki', path: '/personal-wiki' }]
            },
            {
                title: '7. 接法 B：MCP 工具「建立 Notion 頁面」（讓角色聊天時自己記）',
                html: [
                    '照第 1～3 章：神秘門勾選<b>建立 Notion 頁面</b>（學習工作類）→ 生成程式碼 → 部署。',
                    '在 Cloudflare 的步驟 ④ 另外新增<b>兩個 Secret</b>：<code>NOTION_API_KEY</code> ＝ API 權杖、<code>NOTION_DATABASE_ID</code> ＝ 資料庫網址（整個網址或只有那 32 碼都可以）。',
                    '加進 App 後照常聊天就好：角色自己判斷這段值得記時，會呼叫工具，在資料庫新增一頁（標題、內容、標籤）。如果資料庫沒有「多選」欄位，標籤就不會寫入，其他照常。',
                    '這個工具只會新增頁面，不會讀取或修改你已有的內容。'
                ],
                copy: [{ label: 'Secret 名稱：NOTION_API_KEY', text: 'NOTION_API_KEY' }, { label: 'Secret 名稱：NOTION_DATABASE_ID', text: 'NOTION_DATABASE_ID' }],
                go: [{ label: '開啟神秘門', path: '/mcp-market' }]
            }
        ]
    },
    {
        heading: '三、串聯 Google Drive',
        intro: 'Google Drive 也有兩種接法：「備份」是你的資料備份到自己的 Drive；「MCP 工具」是讓角色能搜尋、讀取你指定的雲端文件。兩種都是免費的。',
        steps: [
            {
                title: '8. 接法 A：App 內建備份到 Google Drive（一鍵登入）',
                html: [
                    '<b>設定 → 資料備份與還原</b> → Google Drive 備份區 → <b>連接 Google Drive</b> → <b>使用 Google 帳戶登入</b>。',
                    '畫面會跳到 Google：選你的帳戶（<b>登入與按「允許」只能你自己做</b>）。App 只要求「應用程式專用資料夾」的權限，看不到你 Drive 裡的其他檔案。',
                    '回到 App 後狀態會顯示已連接，按<b>立即備份到 Google Drive</b> 就會上傳；要還原按<b>從 Google Drive 還原</b>（會和現有資料合併）。備份檔在 Drive 的 App 專用資料夾，不會出現在你的「我的雲端硬碟」清單裡。',
                    '<b>登入約 1 小時後會過期</b>（Google 的規定）。過期時備份會提示「登入已過期」，到備份頁再按一次「重新連接 Google Drive」即可。',
                    '備份檔是純文字，包含聊天紀錄與你的設定，請不要交給別人。'
                ],
                go: [{ label: '開啟備份與還原', path: '/settings/backup' }]
            },
            {
                title: '9. 接法 B 之一：建立 Google 服務帳戶（給角色一把唯讀鑰匙）',
                html: [
                    '角色讀 Drive 要用「<b>服務帳戶</b>」：一個專門給機器用的小帳號，它只看得到你<b>明確共用</b>給它的檔案，而且我們只要求「唯讀」。免費，不用綁信用卡。',
                    '① 開啟 Google Cloud（下面的按鈕），用你的 Google 帳戶登入 → <b>建立專案</b>（名稱例如 <code>siios-drive</code>）。',
                    '② 左上選單 <b>API 和服務 → 程式庫</b>，搜尋 <b>Google Drive API</b> → <b>啟用</b>。',
                    '③ <b>IAM 與管理 → 服務帳戶 → 建立服務帳戶</b>：名稱隨便取，其他步驟直接按「完成」（不用選角色）。',
                    '④ 點進剛建好的服務帳戶，<b>複製它的電子郵件地址</b>（長得像 <code>名稱@專案.iam.gserviceaccount.com</code>），之後要用。再切到<b>金鑰</b>分頁 → <b>新增金鑰 → 建立新的金鑰 → JSON</b> → 建立，瀏覽器會下載一個 .json 檔。<b>這個檔案就是密碼，不要分享、不要貼到公開地方。</b>',
                    '⑤ 到 Google Drive：在你想讓角色看的資料夾（或檔案）上按「共用」，貼上剛才複製的服務帳戶信箱，權限選<b>檢視者</b>，取消「通知對方」，送出。角色只能看到這個資料夾裡的東西。'
                ],
                open: [{ label: '開啟 Google Cloud', url: GOOGLE_CLOUD_URL }]
            },
            {
                title: '10. 接法 B 之二：部署 Drive 工具並連回 SIIOS',
                html: [
                    '神秘門勾選<b>搜尋 Google Drive 檔案</b>與<b>讀取 Google Drive 檔案</b>（學習工作類，可以和其他工具一起勾）→ 生成程式碼 → 照第 2 章部署。',
                    '在 Cloudflare 的步驟 ④ 另外新增 Secret <code>GOOGLE_SERVICE_ACCOUNT_JSON</code>：值是剛下載的那個 .json 檔，<b>用記事本開啟，全選、整份貼上</b>。',
                    '加進 App 後，對角色說「幫我看看雲端硬碟裡的『日記』那份文件」。角色會先搜尋檔名、再讀取內容（能讀 Google 文件、試算表第一個分頁、純文字、Markdown、JSON；一次最多讀前 12000 字）。',
                    '這兩個工具<b>只會讀取，不會新增、修改或刪除</b>你的任何檔案。不想讓角色再看，把資料夾的共用移除就好。'
                ],
                copy: [{ label: 'Secret 名稱：GOOGLE_SERVICE_ACCOUNT_JSON', text: 'GOOGLE_SERVICE_ACCOUNT_JSON' }],
                go: [{ label: '開啟神秘門', path: '/mcp-market' }]
            }
        ]
    }
];

export const TROUBLESHOOTING = [
    ['「測試並加入」說金鑰不對（401）', '精靈步驟 2 的金鑰要和 Cloudflare 的 <code>MCP_API_KEY</code> 一模一樣，貼的時候不要多帶到空格。在精靈按「重新產生」換了新金鑰，Cloudflare 的 Secret 也要一起換並重新 Deploy。'],
    ['說 Worker 還沒有設定金鑰（503）', 'Cloudflare 的 Worker → Settings → Variables and Secrets 還沒有 <code>MCP_API_KEY</code>，或名稱打錯。新增後按 Deploy。'],
    ['說找不到程式（404）', '網址對得到 Cloudflare 但程式沒貼對：回 Worker 按 Edit code，確認裡面是「生成程式碼」的內容，再按 Deploy。'],
    ['說連不到這個網址', '檢查網址有沒有打錯（要是 .workers.dev 結尾）；剛部署完請等 10 秒再試。用瀏覽器開 <code>網址/health</code>：看到 <code>{"error":"Unauthorized"}</code> 代表 Worker 活著，只是沒帶金鑰，問題在金鑰；看到 Cloudflare 自己的錯誤頁，代表程式貼錯或有語法錯誤。'],
    ['連線成功了，但角色都不用工具', '① 聊天室設定的「MCP 工具」有開、而且勾了這個伺服器；② 角色綁定：伺服器若指定了別的角色就不會給這位角色用；③ 說得明確一點（「幫我查…」「幫我記到 Notion」）；④ 工具描述寫得越清楚，角色越知道什麼時候用。'],
    ['角色用了工具，但回說沒設定 NOTION_API_KEY 或 GOOGLE_SERVICE_ACCOUNT_JSON', '那個 Secret 還沒新增、名稱打錯，或新增後沒按 Deploy。名稱要一字不差，Type 選 Secret。'],
    ['Notion 說找不到資料庫（object_not_found）', '最常見：還沒把資料庫開放給你的連接。到 Notion 開發人員連接 → 你的連接 → 內容存取權限 → 編輯存取權限，搜尋並選取資料庫後按儲存。其次是 Database ID 複製到別的頁面的網址。'],
    ['Notion 說金鑰無效（unauthorized）', '重新到連接的設定頁，按 API 權杖右邊的複製圖示，整串貼上（前後不要有空格）。'],
    ['Google 說拒絕了服務帳戶金鑰', '<code>GOOGLE_SERVICE_ACCOUNT_JSON</code> 要貼 .json 檔的<b>整份內容</b>（從第一個 { 到最後一個 }）；如果金鑰在 Google Cloud 被刪除或停用，要重新建一把。'],
    ['角色搜尋 Drive 卻說沒有找到', '服務帳戶只看得到「有共用給它」的檔案：到 Drive 把資料夾共用給服務帳戶的電子郵件（檢視者）。共用後馬上就能搜到，不用重新部署。'],
    ['備份到 Google Drive 說登入已過期', 'Google 的登入約 1 小時就過期。到「設定 → 資料備份與還原」按「重新連接 Google Drive」再登入一次，再備份。'],
    ['想看 Worker 發生了什麼事', 'Cloudflare → 你的 Worker → <b>Observability</b>（可觀測性）頁，可以看每次呼叫的紀錄與錯誤訊息。'],
    ['想換掉金鑰（懷疑外洩）', 'Cloudflare 改掉對應的 Secret 並 Deploy；App 的「MCP 工具整合」裡該伺服器的 API Key 也換成新的。Notion 到連接的設定頁重新產生 API 權杖；Google 到服務帳戶的金鑰分頁刪掉舊金鑰、建新的。']
];

export const SECURITY_NOTES = [
    '<b>金鑰都像密碼</b>：<code>MCP_API_KEY</code>、Notion 的 API 權杖、Google 服務帳戶的 .json 檔，只貼在 Cloudflare 的 Secret 與這支 App 裡，不要貼到公開頻道、不要截圖分享。',
    '這些金鑰只放在<b>你自己的</b> Cloudflare 帳號與這台裝置，SIIOS 沒有任何伺服器收到它們。',
    '工具的權限是你決定的：Notion 只看得到你「連結」給整合的資料庫；Drive 工具是唯讀、只看得到你共用給服務帳戶的檔案；備份只用 Drive 的應用程式專用資料夾。',
    'Cloudflare Workers、Notion 整合、Google Cloud 服務帳戶、Google Drive 備份在個人使用的量都是免費方案。用量變大時請留意各家的額度說明。'
];
