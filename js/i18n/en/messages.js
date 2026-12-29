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
    '主畫面讀取太久': 'The home screen is taking too long', '把 App 完全關掉再打開就好，不用清除資料。': 'Close the app completely and open it again. You don’t need to clear any data.',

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
    'API Key 填合成服務 Worker 的 SYNTH_TOKEN（留空會自動帶入合成服務設定的 Token）。': 'API Key: the SYNTH_TOKEN of your media Worker (filled in from Media generation settings if left empty).',
    '多語言（含中文）效果好、免費額度每天 10,000 neurons，不需要信用卡。需要先部署 synth-worker，教學見 README。': 'Good across languages (including Chinese), 10,000 free neurons a day, no card. Deploy synth-worker first; see the README.',
    '到 Google AI Studio 建立免費的 API Key。': 'Create a free API key in Google AI Studio.', '有免費額度（有每分鐘與每日限制）。多語言效果好。': 'Free allowance (per-minute and daily limits). Good across languages.',
    '到 jina.ai 的 Embeddings 頁面取得免費 API Key。': 'Get a free API key on the Embeddings page at jina.ai.', '註冊就有免費額度，多語言、中文效果好。': 'Free allowance on sign-up; good with many languages, including Chinese.',
    '到 siliconflow.com 註冊並建立 API Key。': 'Sign up at siliconflow.com and create an API key.', 'BAAI/bge-m3 是平台上免費可用的嵌入模型；中國站請改用 https://api.siliconflow.cn。': 'BAAI/bge-m3 is free on this platform; for the China site use https://api.siliconflow.cn.',
    '到 Mistral La Plateforme 建立 API Key（選 Experiment 免費方案）。': 'Create an API key at Mistral La Plateforme (free Experiment plan).', '免費方案有速率限制，英文效果比中文好。': 'The free plan is rate limited; better for English than for Chinese.',
    '到 voyageai.com 取得 API Key。': 'Get an API key at voyageai.com.', '新帳號有大量免費 token。': 'New accounts get plenty of free tokens.', 'API Key 留空。': 'Leave the API key empty.',
    '要在自己的電腦跑 Ollama，先執行 ollama pull bge-m3；並設定環境變數 OLLAMA_ORIGINS=* 讓網頁可以連線。手機無法使用。': 'To run Ollama on your computer, run ollama pull bge-m3 first and set OLLAMA_ORIGINS=* so web pages can connect. Not usable on phones.'
};
