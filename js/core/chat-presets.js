// 新手用的「免費聊天服務捷徑」：選了就把 API URL 和模型填好，API Key 要使用者自己申請。
// 網址都只填到主機那一段（SIIOS 會自己接 /v1/chat/completions）。前面四項（HF Space、Groq、OpenRouter、Mistral）已用 SIIOS 的網域實測過瀏覽器可以直接呼叫（CORS 放行）；標「要先部署自己的轉接」的（NVIDIA、Gemini、Workers AI、Ollama）不能直連或路徑不同，url 留空，使用者要填自己部署的 .pages.dev 網址。
// 免費額度會變，這裡只寫大方向，實際數字以各服務官方為準。model 留空的，是還沒核對過確切名稱，請使用者按「抓取模型」。
export const CHAT_PRESETS = [
    {
        id: 'hf-qwen4',
        name: '新手首選：Hugging Face 共用 Space（Qwen4 35B，免費）',
        url: 'https://apathy-exe-qwen4-35b-a3b.hf.space',
        model: 'qwen4-35b-a3b',
        keyHint: 'API Key 不能留空：填你自己的 Hugging Face 金鑰（hf_ 開頭，到 huggingface.co/settings/tokens 建立，Read 權限就夠）',
        note: '免費、不用信用卡。每天有免費 GPU 時間（登入的免費帳號比沒登入多），用完會變慢；它會先「思考」再回答，所以回覆比較慢。注意：這是別人（apathy-exe）的個人 Space，不是官方服務，對話會經過對方的伺服器，你填的 Hugging Face 金鑰也可能一併送過去（所以請建一把專門給這裡用的，不用時到 Access Tokens 頁面刪掉）；它還可能隨時改版或下架。私密的內容請改用自己的轉接或付費服務。',
        link: 'https://huggingface.co/spaces/apathy-exe/Qwen4-35B-A3B'
    },
    {
        id: 'groq',
        name: 'Groq（有免費層）',
        url: 'https://api.groq.com/openai',
        model: 'openai/gpt-oss-20b',
        keyHint: '到 Groq 後台建立 API Key',
        note: '有免費層，速度快。免費層每分鐘可用的 token 數不多，角色設定或記憶很長時可能被拒絕。',
        link: 'https://console.groq.com/keys'
    },
    {
        id: 'openrouter',
        name: 'OpenRouter（有免費模型）',
        url: 'https://openrouter.ai/api',
        model: '',
        keyHint: '到 OpenRouter 建立 API Key',
        note: '按「抓取模型」後，挑名稱結尾是 :free 的免費模型。免費模型每分鐘和每天都有次數上限（儲值後上限會提高）。',
        link: 'https://openrouter.ai/keys'
    },
    {
        id: 'mistral',
        name: 'Mistral（Experiment 免費方案）',
        url: 'https://api.mistral.ai',
        model: '',
        keyHint: '到 Mistral 後台建立 API Key，選 Experiment 免費方案',
        note: '按「抓取模型」挑一個模型。免費方案要手機驗證，而且依官方說明，請求可能被拿去訓練他們的模型。',
        link: 'https://console.mistral.ai/api-keys'
    },
    {
        id: 'nvidia-relay',
        name: 'NVIDIA（免費試用；要先部署自己的轉接）',
        url: '',
        model: '',
        keyHint: 'API Key 填 NVIDIA 金鑰（nvapi- 開頭，到 build.nvidia.com 登入後建立）',
        note: 'NVIDIA 的網址是 https://integrate.api.nvidia.com，免費試用，每分鐘次數有限（網友回報約 40 次，官方沒公布），請自行確認使用條款。但它只放行自家網站（build.nvidia.com）從瀏覽器呼叫，SIIOS 直接連會被擋（2026-12-19 實測），要先把「NVIDIA 轉接」部署到自己的 Cloudflare（上傳一個檔案，步驟見下方連結）。API URL 填你自己的 .pages.dev 網址，然後按「抓取模型」；轉接也會把 NVIDIA 的錯誤原因顯示出來。',
        link: 'https://github.com/Siixii00/siios/blob/main/nvidia-relay/README.md'
    },
    {
        id: 'gemini-relay',
        name: 'Google Gemini（要先部署自己的轉接）',
        url: '',
        model: '',
        keyHint: 'API Key 填 Gemini 金鑰（到 Google AI Studio 建立）',
        note: 'Gemini 的網址路徑和 SIIOS 不同，要先把「Gemini 轉接」部署到自己的 Cloudflare（上傳一個檔案，步驟見下方連結），API URL 再填你自己的 .pages.dev 網址，然後按「抓取模型」。',
        link: 'https://github.com/Siixii00/siios/blob/main/gemini-relay/README.md'
    },
    {
        id: 'workers-ai-relay',
        name: 'Cloudflare Workers AI（要先部署自己的轉接，有免費額度）',
        url: '',
        model: '',
        keyHint: 'API Key 填 Cloudflare 的 API 權杖（用「Workers AI」範本建立，步驟見下方連結）',
        note: '每天有免費額度，對話只經過你自己的 Cloudflare 帳號。Cloudflare 的 API 不允許網頁直接呼叫，要先把「Workers AI 轉接」部署到自己的 Cloudflare（上傳一個檔案，步驟見下方連結）。API URL 填你自己的 .pages.dev 網址，後面接上你的帳號 ID（例如 https://名稱.pages.dev/帳號ID），然後按「抓取模型」。',
        link: 'https://github.com/Siixii00/siios/blob/main/workers-ai-relay/README.md'
    },
    {
        id: 'ollama-relay',
        name: 'Ollama 雲端（要先部署自己的轉接，按量計費）',
        url: '',
        model: '',
        keyHint: 'API Key 填 Ollama 金鑰（到 ollama.com/settings/keys 建立）',
        note: 'Ollama 雲端模型是按用量付費，不是免費。要先把「Ollama 轉接」部署到自己的 Cloudflare（上傳一個檔案，步驟見下方連結），API URL 再填你自己的 .pages.dev 網址，然後按「抓取模型」。',
        link: 'https://github.com/Siixii00/siios/blob/main/ollama-relay/README.md'
    }
];

export function findChatPreset(id) {
    return CHAT_PRESETS.find(p => p.id === id) || null;
}
