// 按了才出現的提示、錯誤訊息、主畫面整理、API 服務說明
export default {
    // 使用說明與功能導覽的外框
    '使用說明': 'Help', '搜尋功能，例如「購物」「備份」「深色」': 'Search, e.g. “shopping”, “backup”, “dark”', '我該部署哪個？': 'What do I need to deploy?', '快速開始': 'Quick start', '常見問題': 'FAQ',
    '找不到「{}」。換個關鍵字，或到「常見問題」看看。': 'Nothing found for “{}”. Try another word, or see the FAQ.',
    '每個功能怎麼用，點開就能看。內容和「設定 → 使用說明」是同一份，那裡可以搜尋，也有「開啟」按鈕直接進去。': 'Tap a feature to see how it works. The same content is in Settings → Help, where you can search and open each app directly.',
    '{} 項': '{} items',

    // 主畫面整理
    '搜尋 App': 'Search apps', '收起': 'Collapse', '沒有符合的 App': 'No matching apps', '已隱藏（點一下放回）': 'Hidden (tap to restore)',
    '長按拖曳可以換位置；點 ✕ 可以隱藏': 'Long-press and drag to move; tap ✕ to hide', '小工具：拖到頁面上想放的位置': 'Widgets: drag them where you want on the page',
    '小工具：長按拖到頁面上，就能放在任何一頁的任何位置': 'Widgets: long-press and drag to place them anywhere on any page', '；點一下加入': '; tap to add',
    '↩ 全部放回最上面一排': '↩ Move all back to the top row',
    '其他小工具也排到頁面上了（放不下的在下一頁），可以再拖動；想恢復就點「全部放回最上面一排」': 'The other widgets are on the page too (overflow goes to the next page) and can be dragged. Tap “Move all back to the top row” to restore.',
    '移除這個小工具': 'Remove this widget', '＋ {}': '＋ {}',

    // 對話框、時間、訊息卡片
    '請填寫「{}」': 'Please fill in “{}”', '「{}」必須是大於 0 的數字': '“{}” must be a number above 0',
    '{} 分鐘前': '{} min ago', '圖片': 'Image', '送出禮物：{}': 'Sent a gift: {}', '💸 轉帳 ${}': '💸 Transfer ${}', '圖示': 'Icon', '位置': 'Location', '📍 位置': '📍 Location',
    '在地圖上查看': 'View on map', '輸入中...': 'Typing…', '發生錯誤': 'Something went wrong', '詳細資訊': 'Details', '已複製!': 'Copied!', '複製錯誤訊息': 'Copy error message',

    // 聊天 API 頁的提示
    '請先輸入 API URL': 'Enter the API URL first', '此 API 不支援列出模型，請手動輸入模型名稱': 'This API cannot list models; type the model name',
    '無可用模型，請手動輸入模型名稱': 'No models available; type the model name', '抓取失敗：{}': 'Fetch failed: {}', '請先輸入或選擇模型': 'Enter or choose a model first',
    '測試中...': 'Testing…', '✅ 連線成功！API 正常運作': '✅ Connected! The API works', '前往說明／官網': 'Guide / website', '前往官網': 'Website',
    '先到「合成服務」填入 Worker 網址與 Token，這裡才能自動帶入': 'Fill in the Worker URL and token under Media generation first and they will be filled in here',
    '記憶系統尚未啟動': 'Memory is not running yet', '消化中…': 'Digesting…', '還沒有可用的 API：請填上面的聊天 API，或這裡的消化 API': 'No API available: fill in the chat API above or the digest API here',
    '{}（已消化 {} 則）': '{} ({} digested)', '已消化 {} 則記憶': '{} memories digested', '消化失敗：{}': 'Digest failed: {}', '設定已儲存': 'Settings saved',
    '選擇模型': 'Choose a model', '搜尋模型...': 'Search models…', '✓ 已選': '✓ Selected', '無符合的模型': 'No matching models',
    '沒有設定嵌入模型網址': 'No embedding URL set', '回應裡沒有 embedding 資料（網址或模型名稱可能不對）': 'The response has no embedding data (check the URL and model name)',
    '測試': 'Test', '連線成功：{}，向量 {} 維，{} 毫秒': 'Connected: {}, {} dimensions, {} ms',

    // 引導的檢查訊息
    '面具需要一個名字（不想建立的話，按「略過」）': 'A persona needs a name (or tap Skip)', '大頭貼網址要以 http:// 或 https:// 開頭，或改用「從手機選照片」': 'The avatar URL must start with http:// or https://, or choose a photo instead',
    '要先填 API 網址': 'Enter the API URL first', 'API 網址要以 https:// 開頭（例如 https://api.openai.com）': 'The API URL must start with https:// (e.g. https://api.openai.com)',

    // API 錯誤
    '金鑰被拒絕了：請確認金鑰是這個服務的，前後沒有空格。': 'The key was rejected: check it belongs to this service and has no spaces around it.',
    '金鑰被拒絕了：請確認金鑰是這個服務的，前後沒有空格（OpenRouter 的金鑰以 sk-or-v1- 開頭）。': 'The key was rejected: check it belongs to this service and has no spaces around it (OpenRouter keys start with sk-or-v1-).',
    '金鑰被拒絕了：請確認金鑰是這個服務的，前後沒有空格。（服務回覆：{}）': 'The key was rejected: check it belongs to this service and has no spaces around it. (Service said: {})',
    '金鑰被拒絕了：請確認金鑰是這個服務的，前後沒有空格（OpenRouter 的金鑰以 sk-or-v1- 開頭）。（服務回覆：{}）': 'The key was rejected: check it belongs to this service and has no spaces around it (OpenRouter keys start with sk-or-v1-). (Service said: {})',
    'API 錯誤: {}': 'API error: {}', '❌ {}': '❌ {}',

    // 服務捷徑的說明
    'API Key 不能留空：填你自己的 Hugging Face 金鑰（hf_ 開頭，到 huggingface.co/settings/tokens 建立，Read 權限就夠）。': 'The API key is required: use your own Hugging Face key (starts with hf_, create it at huggingface.co/settings/tokens, Read permission is enough).',
    '免費、不用信用卡。每天有免費 GPU 時間（登入的免費帳號比沒登入多），用完會變慢；它會先「思考」再回答，所以回覆比較慢。注意：這是別人（apathy-exe）的個人 Space，不是官方服務，對話會經過對方的伺服器，你填的 Hugging Face 金鑰也可能一併送過去（所以請建一把專門給這裡用的，不用時到 Access Tokens 頁面刪掉）；它還可能隨時改版或下架。私密的內容請改用自己的轉接或付費服務。': 'Free, no credit card. Free GPU time every day (more when signed in), slower once used up; it “thinks” before answering, so replies are slow. Note: this is someone else’s (apathy-exe) personal Space, not an official service. Conversations pass through their server and your Hugging Face key may be sent along, so create a dedicated key and delete it when not needed. It may change or disappear at any time. Use your own relay or a paid service for private content.',
    '到 Groq 後台建立 API Key。': 'Create an API key in the Groq console.',
    '有免費層，速度快。免費層每分鐘可用的 token 數不多，角色設定或記憶很長時可能被拒絕。': 'Fast, with a free tier. The free tier allows few tokens per minute, so long character settings or memories may be rejected.',
    '到 OpenRouter 建立 API Key。': 'Create an API key at OpenRouter.',
    '按「抓取模型」後，挑名稱結尾是 :free 的免費模型。免費模型每分鐘和每天都有次數上限（儲值後上限會提高）。': 'Tap “Fetch models” and pick one ending in :free. Free models have per-minute and daily limits (higher after topping up).',
    '到 Mistral 後台建立 API Key，選 Experiment 免費方案。': 'Create an API key in the Mistral console and choose the free Experiment plan.',
    '按「抓取模型」挑一個模型。免費方案要手機驗證，而且依官方說明，請求可能被拿去訓練他們的模型。': 'Tap “Fetch models” and pick one. The free plan needs phone verification, and per Mistral your requests may be used to train their models.',
    'API Key 填 NVIDIA 金鑰（nvapi- 開頭，到 build.nvidia.com 登入後建立）。': 'API Key: your NVIDIA key (starts with nvapi-, create it after signing in at build.nvidia.com).',
    'NVIDIA 的網址是 https://integrate.api.nvidia.com，免費試用，每分鐘次數有限（網友回報約 40 次，官方沒公布），請自行確認使用條款。但它只放行自家網站（build.nvidia.com）從瀏覽器呼叫，SIIOS 直接連會被擋（2026-12-19 實測），要先把「NVIDIA 轉接」部署到自己的 Cloudflare（上傳一個檔案，步驟見下方連結）。API URL 填你自己的 .pages.dev 網址，然後按「抓取模型」；轉接也會把 NVIDIA 的錯誤原因顯示出來。': 'NVIDIA is at https://integrate.api.nvidia.com: free trial with a per-minute limit (users report about 40; not published), check their terms yourself. It only allows browser calls from build.nvidia.com, so SIIOS is blocked when connecting directly (tested 2026-12-19). Deploy the “NVIDIA relay” to your own Cloudflare first (upload one file; see the link below). Enter your .pages.dev address as the API URL, then tap “Fetch models”; the relay also shows NVIDIA’s error reasons.',
    'API Key 填 Gemini 金鑰（到 Google AI Studio 建立）。': 'API Key: your Gemini key (create it in Google AI Studio).',
    'Gemini 的網址路徑和 SIIOS 不同，要先把「Gemini 轉接」部署到自己的 Cloudflare（上傳一個檔案，步驟見下方連結），API URL 再填你自己的 .pages.dev 網址，然後按「抓取模型」。': 'Gemini uses a different URL layout, so deploy the “Gemini relay” to your own Cloudflare first (upload one file; see the link below), enter your .pages.dev address as the API URL, then tap “Fetch models”.',
    'API Key 填 Cloudflare 的 API 權杖（用「Workers AI」範本建立，步驟見下方連結）。': 'API Key: a Cloudflare API token (made from the “Workers AI” template; see the link below).',
    '每天有免費額度，對話只經過你自己的 Cloudflare 帳號。Cloudflare 的 API 不允許網頁直接呼叫，要先把「Workers AI 轉接」部署到自己的 Cloudflare（上傳一個檔案，步驟見下方連結）。API URL 填你自己的 .pages.dev 網址，後面接上你的帳號 ID（例如 https://名稱.pages.dev/帳號ID），然後按「抓取模型」。': 'Daily free allowance, and conversations only pass through your own Cloudflare account. Cloudflare’s API cannot be called from a web page, so deploy the “Workers AI relay” to your Cloudflare first (upload one file; see the link below). The API URL is your .pages.dev address followed by your account ID (e.g. https://name.pages.dev/accountID), then tap “Fetch models”.',
    'API Key 填 Ollama 金鑰（到 ollama.com/settings/keys 建立）。': 'API Key: your Ollama key (create it at ollama.com/settings/keys).',
    'Ollama 雲端模型是按用量付費，不是免費。要先把「Ollama 轉接」部署到自己的 Cloudflare（上傳一個檔案，步驟見下方連結），API URL 再填你自己的 .pages.dev 網址，然後按「抓取模型」。': 'Ollama Cloud models are pay-per-use, not free. Deploy the “Ollama relay” to your own Cloudflare first (upload one file; see the link below), enter your .pages.dev address as the API URL, then tap “Fetch models”.',
    'API Key 填合成服務 Worker 的 SYNTH_TOKEN（留空會自動帶入合成服務設定的 Token）。': 'API Key: the SYNTH_TOKEN of your media Worker (filled in from Media generation settings if left empty).',
    '多語言（含中文）效果好、免費額度每天 10,000 neurons，不需要信用卡。需要先部署 synth-worker，教學見 README。': 'Good across languages (including Chinese), 10,000 free neurons a day, no card. Deploy synth-worker first; see the README.',
    '到 Google AI Studio 建立免費的 API Key。': 'Create a free API key in Google AI Studio.', '有免費額度（有每分鐘與每日限制）。多語言效果好。': 'Free allowance (per-minute and daily limits). Good across languages.',
    '到 jina.ai 的 Embeddings 頁面取得免費 API Key。': 'Get a free API key on the Embeddings page at jina.ai.', '註冊就有免費額度，多語言、中文效果好。': 'Free allowance on sign-up; good with many languages, including Chinese.',
    '到 siliconflow.com 註冊並建立 API Key。': 'Sign up at siliconflow.com and create an API key.', 'BAAI/bge-m3 是平台上免費可用的嵌入模型；中國站請改用 https://api.siliconflow.cn。': 'BAAI/bge-m3 is free on this platform; for the China site use https://api.siliconflow.cn.',
    '到 Mistral La Plateforme 建立 API Key（選 Experiment 免費方案）。': 'Create an API key at Mistral La Plateforme (free Experiment plan).', '免費方案有速率限制，英文效果比中文好。': 'The free plan is rate limited; better for English than for Chinese.',
    '到 voyageai.com 取得 API Key。': 'Get an API key at voyageai.com.', '新帳號有大量免費 token。': 'New accounts get plenty of free tokens.', 'API Key 留空。': 'Leave the API key empty.',
    '要在自己的電腦跑 Ollama，先執行 ollama pull bge-m3；並設定環境變數 OLLAMA_ORIGINS=* 讓網頁可以連線。手機無法使用。': 'To run Ollama on your computer, run ollama pull bge-m3 first and set OLLAMA_ORIGINS=* so web pages can connect. Not usable on phones.'
};
