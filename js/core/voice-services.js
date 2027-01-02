// 語音通話用的各家服務（文字轉語音、語音轉文字）。瀏覽器直接呼叫，用使用者自己的金鑰。
// 「browser」（手機內建）和「worker」（合成服務）不在這裡送請求。
import { extractVoiceId } from './voice-call.js';

export const FIELDS = {
    fishKey: { label: 'Fish API 金鑰', secret: true },
    geminiKey: { label: 'Gemini API 金鑰', secret: true },
    groqKey: { label: 'Groq API 金鑰', secret: true },
    elevenKey: { label: 'ElevenLabs API 金鑰', secret: true },
    azureKey: { label: 'Azure 語音資源金鑰', secret: true },
    azureRegion: { label: 'Azure 地區（例如 eastasia）' },
    openaiUrl: { label: '服務網址（空白＝OpenAI 官方）', optional: true },
    openaiKey: { label: '服務的 API 金鑰', secret: true },
    openaiTtsModel: { label: '朗讀模型名稱' },
    openaiSttModel: { label: '聽寫模型名稱（空白＝gpt-transcribe）', optional: true }
};

export const TTS_PROVIDERS = {
    fish: { name: 'Fish Audio', label: 'Fish Audio（s3-pro-free 免費模型）', link: 'https://fish.audio/app/developers/get-started/', fields: ['fishKey'], steps: [
        '點下面藍色的連結，到 Fish Audio 註冊或登入（要收驗證信）',
        '按「Create API key」，複製整串金鑰',
        '回來貼到上面那一格，按「試聽預設聲音」；聽得到就按最下面的「儲存」'
    ] },
    browser: { name: '內建朗讀', label: '手機／瀏覽器內建朗讀（免費、免金鑰）', fields: [] },
    gemini: { name: 'Gemini', label: 'Google Gemini（有免費層）', link: 'https://aistudio.google.com/apikey', fields: ['geminiKey'] },
    eleven: { name: 'ElevenLabs', label: 'ElevenLabs（免費方案有每月額度）', link: 'https://elevenlabs.io', fields: ['elevenKey'] },
    azure: { name: 'Azure', label: 'Microsoft Azure（有台灣腔；要先開 Azure 帳號）', link: 'https://portal.azure.com', fields: ['azureKey', 'azureRegion'] },
    openai: { name: 'OpenAI 相容服務', label: 'OpenAI 相容服務（自己填網址）', fields: ['openaiKey', 'openaiUrl', 'openaiTtsModel'] }
};

export const STT_PROVIDERS = {
    browser: { name: '內建辨識', label: '瀏覽器內建辨識（免費；iPhone 主畫面版不一定能用）', fields: [] },
    groq: { name: 'Groq', label: 'Groq Whisper（有免費額度）', link: 'https://console.groq.com/keys', fields: ['groqKey'] },
    gemini: { name: 'Gemini', label: 'Google Gemini（有免費層）', link: 'https://aistudio.google.com/apikey', fields: ['geminiKey'] },
    eleven: { name: 'ElevenLabs', label: 'ElevenLabs Scribe（免費方案有額度）', link: 'https://elevenlabs.io', fields: ['elevenKey'] },
    azure: { name: 'Azure', label: 'Microsoft Azure（免費層每月 5 小時音訊）', link: 'https://portal.azure.com', fields: ['azureKey', 'azureRegion'] },
    fish: { name: 'Fish Audio', label: 'Fish（付費，官方標價每小時音訊 US$0.06，2027 年起 US$0.16）', link: 'https://fish.audio/app/developers/get-started/', fields: ['fishKey'] },
    openai: { name: 'OpenAI 相容服務', label: 'OpenAI 相容服務（自己填網址）', fields: ['openaiKey', 'openaiUrl', 'openaiSttModel'] },
    worker: { name: '合成服務', label: '合成服務的語音辨識', fields: [] }
};

export const DEFAULT_VOICE = { gemini: 'Kore', eleven: 'JBFqnCBsd6RMkjVDRZzb', azure: 'zh-TW-HsiaoChenNeural', openai: 'alloy' };

export const GEMINI_VOICES = ['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar', 'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi', 'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat'].map(v => [v, v]);

export const AZURE_VOICES = [
    ['zh-TW-HsiaoChenNeural', 'zh-TW ♀ HsiaoChen'], ['zh-TW-HsiaoYuNeural', 'zh-TW ♀ HsiaoYu'], ['zh-TW-YunJheNeural', 'zh-TW ♂ YunJhe'],
    ['zh-CN-XiaoxiaoNeural', 'zh-CN ♀ Xiaoxiao'], ['zh-CN-XiaoyiNeural', 'zh-CN ♀ Xiaoyi'], ['zh-CN-YunxiNeural', 'zh-CN ♂ Yunxi'], ['zh-CN-YunyangNeural', 'zh-CN ♂ Yunyang'],
    ['en-US-JennyNeural', 'en-US ♀ Jenny'], ['en-US-GuyNeural', 'en-US ♂ Guy'],
    ['ja-JP-NanamiNeural', 'ja-JP ♀ Nanami'], ['ja-JP-KeitaNeural', 'ja-JP ♂ Keita']
];

/** 缺哪一格就講哪一格；不缺回空字串 */
export function missingSetting(provider, kind, cfg) {
    const field = (kind === 'tts' ? TTS_PROVIDERS : STT_PROVIDERS)[provider].fields.find(f => !FIELDS[f].optional && !cfg[f]);
    return field ? `還沒填：${FIELDS[field].label}` : '';
}

/** 聲音欄位：Fish、ElevenLabs 可以貼網址；看不出 ID 回空字串 */
export function voiceIdFrom(provider, input) {
    const text = String(input || '').trim();
    if (provider === 'fish') return extractVoiceId(text);
    // 不用 (?<! )：iOS 16.4 以前看不懂，這個檔啟動就會載入，整個 App 會一片白
    if (provider === 'eleven') return text.match(/(?:^|[^A-Za-z0-9])([A-Za-z0-9]{20})(?![A-Za-z0-9])/)?.[1] || '';
    return text;
}

async function call(name, url, options, fetchImpl, ms = 60000) {
    let res;
    try {
        res = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(ms) });
    } catch { throw new Error(`連不到 ${name}，請檢查網路`); }
    if (res.ok) return res;
    const info = await res.json().catch(() => ({}));
    const detail = info.error?.message || info.detail?.message || info.message || '';
    const message = res.status === 401 || res.status === 403 ? `${name} 的金鑰不對或沒有權限`
        : res.status === 402 ? `${name} 帳號餘額不足`
        : res.status === 429 ? `${name} 超過用量限制，等一下再試`
        : `${name} 回應 ${res.status}${detail ? '：' + detail : ''}`;
    throw Object.assign(new Error(message), { status: res.status });
}

const post = (name, url, headers, body, fetchImpl, ms) => call(name, url, { method: 'POST', headers, body }, fetchImpl, ms);

function azureHost(cfg, kind) {
    const region = String(cfg.azureRegion || '').trim().toLowerCase();
    if (!/^[a-z0-9-]+$/.test(region)) throw new Error('Azure 地區要填像 eastasia 這樣的代號');
    return `https://${region}.${kind}.speech.microsoft.com`;
}

function openaiBase(cfg) {
    const url = String(cfg.openaiUrl || 'https://api.openai.com').trim().replace(/\/+$/, '').replace(/\/v1$/i, '');
    if (!/^https?:\/\//i.test(url)) throw new Error('服務網址要以 https:// 開頭');
    return url;
}

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
// 只送這兩個標頭：多帶 Api-Revision 會被跨網域擋掉
const geminiHeaders = cfg => ({ 'x-goog-api-key': cfg.geminiKey, 'Content-Type': 'application/json' });
const geminiParts = data => (data.steps || []).filter(s => s.type === 'model_output').flatMap(s => s.content || []);
const xml = s => s.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
const json = { 'Content-Type': 'application/json' };

/** 回傳整段音訊（mp3 或 wav）的 ArrayBuffer */
export async function synthesizeSpeech(provider, text, cfg, { voice = '', fetchImpl = fetch } = {}) {
    const name = TTS_PROVIDERS[provider].name;
    const chosen = voice || DEFAULT_VOICE[provider] || '';
    if (provider === 'fish') {
        // 模型名寫死：Fish 對拼錯的 model 不會報錯，而是當成付費模型計費。免費模型不能改語速、音量
        const res = await post(name, 'https://api.fish.audio/v1/tts', { Authorization: `Bearer ${cfg.fishKey}`, model: 's3-pro-free', ...json },
            JSON.stringify({ text, format: 'mp3', ...(chosen ? { reference_id: chosen } : {}) }), fetchImpl);
        return res.arrayBuffer();
    }
    if (provider === 'gemini') {
        const res = await post(name, GEMINI_URL, geminiHeaders(cfg), JSON.stringify({
            model: 'gemini-3.8-flash-tts',
            input: [{ type: 'user_input', content: [{ type: 'text', text }] }],
            response_format: { type: 'audio' },
            generation_config: { speech_config: [{ voice: chosen }] },
            store: false // 預設會讓 Google 保存一天
        }), fetchImpl);
        const audio = geminiParts(await res.json()).find(p => p.type === 'audio')?.data;
        if (!audio) throw new Error(`${name} 沒有回傳聲音`);
        return Uint8Array.from(atob(audio), c => c.charCodeAt(0)).buffer;
    }
    if (provider === 'eleven') {
        const res = await post(name, `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(chosen)}?output_format=mp3_44100_128`,
            { 'xi-api-key': cfg.elevenKey, ...json }, JSON.stringify({ text, model_id: 'eleven_multilingual_v2' }), fetchImpl);
        return res.arrayBuffer();
    }
    if (provider === 'azure') {
        const lang = chosen.split('-').slice(0, 2).join('-');
        const res = await post(name, `${azureHost(cfg, 'tts')}/cognitiveservices/v1`,
            { 'Ocp-Apim-Subscription-Key': cfg.azureKey, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3' },
            `<speak version='1.0' xml:lang='${xml(lang)}'><voice name='${xml(chosen)}'>${xml(text)}</voice></speak>`, fetchImpl);
        return res.arrayBuffer();
    }
    const res = await post(name, `${openaiBase(cfg)}/v1/audio/speech`, { Authorization: `Bearer ${cfg.openaiKey}`, ...json },
        JSON.stringify({ model: cfg.openaiTtsModel, input: text, voice: chosen, response_format: 'mp3' }), fetchImpl);
    return res.arrayBuffer();
}

function audioForm(field, blob, extra) {
    const type = blob.type || '';
    const ext = /mp4|m4a|aac/.test(type) ? 'mp4' : /ogg/.test(type) ? 'ogg' : /wav/.test(type) ? 'wav' : 'webm';
    const form = new FormData(); // 邊界讓瀏覽器自己帶，不設 Content-Type
    form.append(field, blob, `speech.${ext}`);
    for (const [key, value] of Object.entries(extra)) if (value) form.append(key, value);
    return form;
}

async function toBase64(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
}

/** lang 是介面語言（zh／zh-Hans／en／ja／ko／vi）。回傳聽到的文字，沒聽到回空字串。Azure 只收 16 kHz WAV */
export async function transcribeSpeech(provider, blob, cfg, { lang = '', fetchImpl = fetch } = {}) {
    const name = STT_PROVIDERS[provider].name;
    const zh = !lang || lang.startsWith('zh');
    const code = lang && zh ? 'zh' : lang;
    const hint = !zh ? '' : lang === 'zh-Hans' ? '以下是简体中文的对话。' : '以下是繁體中文的對話。';
    const clean = text => String(text || '').replace(/<\|speaker:\d+\|>/g, '').trim();
    const send = async (url, headers, body) => (await post(name, url, headers, body, fetchImpl)).json();

    if (provider === 'groq') {
        return clean((await send('https://api.groq.com/openai/v1/audio/transcriptions', { Authorization: `Bearer ${cfg.groqKey}` },
            audioForm('file', blob, { model: 'whisper-large-v3-turbo', language: code, prompt: hint }))).text);
    }
    if (provider === 'gemini') {
        const prompt = !zh ? 'Transcribe this audio word for word. Output only what is said; output nothing if nobody speaks.'
            : `把這段錄音逐字聽寫成${lang === 'zh-Hans' ? '简体' : '繁體'}中文，只輸出聽到的內容；沒有人說話就什麼都不要輸出。`;
        const data = await send(GEMINI_URL, geminiHeaders(cfg), JSON.stringify({
            model: 'gemini-flash-latest',
            input: [{ type: 'text', text: prompt }, { type: 'audio', data: await toBase64(blob), mime_type: (blob.type.split(';')[0] || 'audio/webm').replace('audio/mp4', 'audio/m4a') }],
            store: false
        }));
        return clean(geminiParts(data).filter(p => p.type === 'text').map(p => p.text).join(''));
    }
    if (provider === 'eleven') {
        return clean((await send('https://api.elevenlabs.io/v1/speech-to-text', { 'xi-api-key': cfg.elevenKey },
            audioForm('file', blob, { model_id: 'scribe_v2', language_code: code }))).text);
    }
    if (provider === 'fish') {
        return clean((await send('https://api.fish.audio/v1/asr', { Authorization: `Bearer ${cfg.fishKey}`, model: 'transcribe-2-pro' },
            audioForm('audio', blob, { language: code }))).text);
    }
    if (provider === 'azure') {
        const locale = SPEECH_LANG[lang] || 'zh-TW';
        return clean((await send(`${azureHost(cfg, 'stt')}/speech/recognition/conversation/cognitiveservices/v1?language=${locale}`,
            { 'Ocp-Apim-Subscription-Key': cfg.azureKey, 'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000', Accept: 'application/json' }, blob)).DisplayText);
    }
    return clean((await send(`${openaiBase(cfg)}/v1/audio/transcriptions`, { Authorization: `Bearer ${cfg.openaiKey}` },
        audioForm('file', blob, { model: cfg.openaiSttModel || 'gpt-transcribe', prompt: hint }))).text);
}

export function encodeWav(samples, rate) {
    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const tag = (offset, text) => { for (let i = 0; i < 4; i++) view.setUint8(offset + i, text.charCodeAt(i)); };
    tag(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); tag(8, 'WAVE'); tag(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    tag(36, 'data'); view.setUint32(40, samples.length * 2, true);
    samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
    return view.buffer;
}

/** 用一段錄音在使用者自己的 Fish 帳號建立私人聲音，回傳聲音 ID */
export async function cloneFishVoice(audio, { key, title, fetchImpl = fetch }) {
    const form = new FormData();
    for (const [name, value] of Object.entries({ type: 'tts', title, train_mode: 'fast', visibility: 'private' })) form.append(name, value);
    form.append('voices', audio, audio.name || 'speech.wav');
    const res = await post('Fish Audio', 'https://api.fish.audio/model', { Authorization: `Bearer ${key}` }, form, fetchImpl, 180000);
    return (await res.json())._id;
}

/** 自己帳號裡可以用的聲音：[[id, 名稱]] */
export async function listFishVoices(key, fetchImpl = fetch) {
    const res = await call('Fish Audio', 'https://api.fish.audio/model?self=true&page_size=50', { method: 'GET', headers: { Authorization: `Bearer ${key}` } }, fetchImpl);
    return ((await res.json()).items || []).filter(m => m.state === 'trained').map(m => [m._id, m.title]);
}

/** 瀏覽器專用：把錄音解碼後轉成單聲道 WAV（解碼時會順便換取樣率）。Azure 聽寫和聲音複製要用 */
export async function toWav(blob, rate) {
    const audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await blob.arrayBuffer());
    return new Blob([encodeWav(audio.getChannelData(0), rate)], { type: 'audio/wav' });
}

export const SPEECH_LANG = { zh: 'zh-TW', 'zh-Hans': 'zh-CN', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', vi: 'vi-VN', th: 'th-TH' };

/** 瀏覽器專用：用內建聲音唸一句，唸完才 resolve */
export function speakBuiltIn(text, { voice = '', lang = 'zh-TW' } = {}) {
    return new Promise(resolve => {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        const picked = speechSynthesis.getVoices().find(v => v.name === voice);
        if (picked) utterance.voice = picked;
        // 有些瀏覽器偶爾不通知唸完了，給個上限以免通話卡住
        const timer = setTimeout(done, 4000 + text.length * 350);
        function done() { clearTimeout(timer); resolve(); }
        utterance.onend = utterance.onerror = done;
        speechSynthesis.speak(utterance);
    });
}
