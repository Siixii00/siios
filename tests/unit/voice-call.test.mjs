import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractVoiceId, speakable, createSilenceDetector, buildCallMessages, formatDuration, callRecord } from '../../js/core/voice-call.js';
import { TTS_PROVIDERS, STT_PROVIDERS, synthesizeSpeech, transcribeSpeech, voiceIdFrom, missingSetting, encodeWav, cloneFishVoice, listFishVoices } from '../../js/core/voice-services.js';

const ID = '7f92f8afb8ec43bf81429cc1c9199cb1';

test('聲音 ID：貼 ID 或聲音頁面的網址都可以，看不出來就當沒填', () => {
    assert.equal(extractVoiceId(ID.toUpperCase()), ID);
    assert.equal(extractVoiceId(`https://fish.audio/zh-CN/m/${ID}/?x=1`), ID);
    assert.equal(extractVoiceId('小夜的聲音'), '');
    assert.equal(extractVoiceId(''), '');
});

test('念出來之前拿掉動作描寫、符號和表情', () => {
    assert.equal(speakable('（笑）好啊～*揮揮手* 走吧😊'), '好啊～ 走吧');
    assert.equal(speakable('**真的**嗎 (小聲)'), '嗎');
    assert.equal(speakable('（沉默）'), '');
});

test('偵測說完：講一段再停 1.2 秒才算說完，短短一聲雜音不算', () => {
    const d = createSilenceDetector();
    let t = 0;
    const feed = (rms, ms) => { let last; for (let i = 0; i < ms; i += 100) last = d.push(rms, t += 100); return last; };
    assert.equal(feed(0.004, 500), 'none');
    assert.equal(feed(0.1, 600), 'speaking');
    assert.equal(feed(0.004, 800), 'speaking');
    assert.equal(feed(0.004, 600), 'done');
    const n = createSilenceDetector();
    t = 0;
    n.push(0.1, 100);
    let last;
    for (let i = 200; i <= 2000; i += 100) last = n.push(0.004, i);
    assert.equal(last, 'none');
});

test('給 AI 的內容：帶角色設定、通話規則、最近聊天和這通電話講過的話', () => {
    const history = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: '舊 ' + i }));
    const m = buildCallMessages({ systemPrompt: '你是小夜', history, turns: [{ role: 'user', content: '喂' }, { role: 'assistant', content: '在呢' }] });
    assert.equal(m[0].role, 'system');
    assert.ok(m[0].content.startsWith('你是小夜'));
    assert.match(m[0].content, /語音通話/);
    assert.equal(m.length, 1 + 20 + 2);
    assert.equal(m[1].content, '舊 10');
    assert.deepEqual(m.slice(-2), [{ role: 'user', content: '喂' }, { role: 'assistant', content: '在呢' }]);
});

test('剛接通：請角色先開口', () => {
    const m = buildCallMessages({ systemPrompt: '你是小夜', history: [], turns: [] });
    assert.equal(m.at(-1).role, 'user');
    assert.match(m.at(-1).content, /接通/);
});

test('通話紀錄：長度和內容；你一句都沒講就不留', () => {
    assert.equal(formatDuration(65), '1 分 5 秒');
    assert.equal(formatDuration(9), '9 秒');
    assert.equal(callRecord({ charName: '小夜', userName: '小遙', turns: [{ role: 'assistant', content: '喂？' }], seconds: 3 }), null);
    const r = callRecord({ charName: '小夜', userName: '小遙', turns: [{ role: 'assistant', content: '喂？' }, { role: 'user', content: '是我' }], seconds: 65 });
    assert.equal(r.meta.title, '語音通話');
    assert.equal(r.meta.desc, '1 分 5 秒');
    assert.equal(r.meta.text, '小夜：喂？\n小遙：是我');
});

const fake = (seen, { status = 200, json = {}, bytes = 8 } = {}) => async (url, options) => {
    seen.push({ url, options });
    return { ok: status < 300, status, arrayBuffer: async () => new ArrayBuffer(bytes), json: async () => json };
};
const webm = () => new Blob(['x'], { type: 'audio/webm;codecs=opus' });
const body = r => JSON.parse(r.options.body);
const CFG = { fishKey: 'f', geminiKey: 'g', elevenKey: 'e', groqKey: 'q', azureKey: 'a', azureRegion: 'eastasia', openaiKey: 'o', openaiTtsModel: 'tts-x' };

test('服務清單：兩邊都沒有 MiniMax，都有免金鑰的內建選項', () => {
    assert.deepEqual(Object.keys(TTS_PROVIDERS), ['fish', 'browser', 'gemini', 'eleven', 'azure', 'openai']);
    assert.deepEqual(Object.keys(STT_PROVIDERS), ['browser', 'groq', 'gemini', 'eleven', 'azure', 'fish', 'openai', 'worker']);
});

test('Fish 唸出來：一定用免費模型、不帶語速音量', async () => {
    const seen = [];
    const audio = await synthesizeSpeech('fish', '你好', CFG, { voice: ID, fetchImpl: fake(seen) });
    assert.equal(audio.byteLength, 8);
    assert.equal(seen[0].url, 'https://api.fish.audio/v1/tts');
    assert.equal(seen[0].options.headers.model, 's3-pro-free');
    assert.equal(seen[0].options.headers.Authorization, 'Bearer f');
    assert.deepEqual(body(seen[0]), { text: '你好', format: 'mp3', reference_id: ID });
    await synthesizeSpeech('fish', '你好', CFG, { fetchImpl: fake(seen) });
    assert.equal('reference_id' in body(seen[1]), false);
});

test('Gemini 唸出來：不讓 Google 保存，從回應裡取出音訊', async () => {
    const seen = [];
    const json = { steps: [{ type: 'model_output', content: [{ type: 'audio', data: Buffer.from('RIFFabc').toString('base64') }] }] };
    const audio = await synthesizeSpeech('gemini', '你好', CFG, { fetchImpl: fake(seen, { json }) });
    assert.equal(Buffer.from(audio).toString(), 'RIFFabc');
    assert.equal(seen[0].url, 'https://generativelanguage.googleapis.com/v1beta/interactions');
    assert.equal(seen[0].options.headers['x-goog-api-key'], 'g');
    assert.equal('Api-Revision' in seen[0].options.headers, false); // 帶了跨網域會被擋
    const b = body(seen[0]);
    assert.equal(b.store, false);
    assert.equal(b.model, 'gemini-3.8-flash-tts');
    assert.deepEqual(b.response_format, { type: 'audio' });
    assert.deepEqual(b.generation_config, { speech_config: [{ voice: 'Kore' }] });
    assert.equal(b.input[0].content[0].text, '你好');
    await assert.rejects(synthesizeSpeech('gemini', 'x', CFG, { fetchImpl: fake([], { json: { steps: [] } }) }), /沒有回傳聲音/);
});

test('ElevenLabs 唸出來：聲音 ID 在網址裡，沒填用文件範例的聲音', async () => {
    const seen = [];
    await synthesizeSpeech('eleven', '你好', CFG, { fetchImpl: fake(seen) });
    assert.equal(seen[0].url, 'https://api.elevenlabs.io/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb?output_format=mp3_44100_128');
    assert.equal(seen[0].options.headers['xi-api-key'], 'e');
    assert.deepEqual(body(seen[0]), { text: '你好', model_id: 'eleven_multilingual_v2' });
});

test('Azure 唸出來：SSML 要跳脫，語言跟著聲音走', async () => {
    const seen = [];
    await synthesizeSpeech('azure', 'A<B & "C"', CFG, { voice: 'zh-CN-YunxiNeural', fetchImpl: fake(seen) });
    assert.equal(seen[0].url, 'https://eastasia.tts.speech.microsoft.com/cognitiveservices/v1');
    assert.equal(seen[0].options.headers['Ocp-Apim-Subscription-Key'], 'a');
    assert.equal(seen[0].options.headers['Content-Type'], 'application/ssml+xml');
    assert.equal(seen[0].options.headers['X-Microsoft-OutputFormat'], 'audio-24khz-48kbitrate-mono-mp3');
    assert.equal(seen[0].options.body, "<speak version='1.0' xml:lang='zh-CN'><voice name='zh-CN-YunxiNeural'>A&lt;B &amp; &quot;C&quot;</voice></speak>");
    await assert.rejects(synthesizeSpeech('azure', 'x', { ...CFG, azureRegion: 'evil.example/x?' }, { fetchImpl: fake(seen) }), /地區/);
});

test('OpenAI 相容：網址可自填（多打的 /v1 和斜線會拿掉）', async () => {
    const seen = [];
    await synthesizeSpeech('openai', '你好', { ...CFG, openaiUrl: 'https://my.example/v1/' }, { fetchImpl: fake(seen) });
    assert.equal(seen[0].url, 'https://my.example/v1/audio/speech');
    assert.deepEqual(body(seen[0]), { model: 'tts-x', input: '你好', voice: 'alloy', response_format: 'mp3' });
    await transcribeSpeech('openai', webm(), CFG, { fetchImpl: fake(seen, { json: { text: ' 嗨 ' } }) });
    assert.equal(seen[1].url, 'https://api.openai.com/v1/audio/transcriptions');
    assert.equal(seen[1].options.body.get('model'), 'gpt-transcribe');
    assert.equal(seen[1].options.body.has('language'), false); // gpt-transcribe 不收 language
});

test('Groq 聽寫：免費的 Whisper，提示它寫繁體', async () => {
    const seen = [];
    const text = await transcribeSpeech('groq', webm(), CFG, { lang: 'zh', fetchImpl: fake(seen, { json: { text: ' 晚安 ' } }) });
    assert.equal(text, '晚安');
    assert.equal(seen[0].url, 'https://api.groq.com/openai/v1/audio/transcriptions');
    assert.equal(seen[0].options.headers.Authorization, 'Bearer q');
    const form = seen[0].options.body;
    assert.equal(form.get('model'), 'whisper-large-v3-turbo');
    assert.equal(form.get('language'), 'zh');
    assert.match(form.get('prompt'), /繁體/);
    assert.equal(form.get('file').name, 'speech.webm');
    assert.equal('Content-Type' in seen[0].options.headers, false);
});

test('Gemini 聽寫：音訊用 base64 放進請求，iPhone 的 mp4 標成 m4a', async () => {
    const seen = [];
    const json = { steps: [{ type: 'model_output', content: [{ type: 'text', text: '晚安\n' }] }] };
    const text = await transcribeSpeech('gemini', new Blob(['hi'], { type: 'audio/mp4' }), CFG, { lang: 'zh', fetchImpl: fake(seen, { json }) });
    assert.equal(text, '晚安');
    const b = body(seen[0]);
    assert.equal(b.store, false);
    assert.equal(b.model, 'gemini-flash-latest');
    assert.deepEqual(b.input[1], { type: 'audio', data: Buffer.from('hi').toString('base64'), mime_type: 'audio/m4a' });
});

test('ElevenLabs、Fish、Azure 聽寫', async () => {
    const seen = [];
    assert.equal(await transcribeSpeech('eleven', webm(), CFG, { lang: 'zh', fetchImpl: fake(seen, { json: { text: '嗨' } }) }), '嗨');
    assert.equal(seen[0].url, 'https://api.elevenlabs.io/v1/speech-to-text');
    assert.equal(seen[0].options.body.get('model_id'), 'scribe_v2');
    assert.equal(seen[0].options.body.get('language_code'), 'zh');
    assert.equal(await transcribeSpeech('fish', webm(), CFG, { lang: 'zh', fetchImpl: fake(seen, { json: { text: '<|speaker:0|>晚安' } }) }), '晚安');
    assert.equal(seen[1].options.headers.model, 'transcribe-2-pro');
    assert.ok(seen[1].options.body.get('audio'));
    assert.equal(await transcribeSpeech('azure', new Blob(['w'], { type: 'audio/wav' }), CFG, { lang: 'zh', fetchImpl: fake(seen, { json: { RecognitionStatus: 'Success', DisplayText: '好喔。' } }) }), '好喔。');
    assert.equal(seen[2].url, 'https://eastasia.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=zh-TW');
    assert.equal(seen[2].options.headers['Content-Type'], 'audio/wav; codecs=audio/pcm; samplerate=16000');
    assert.equal(await transcribeSpeech('azure', webm(), CFG, { fetchImpl: fake(seen, { json: { RecognitionStatus: 'NoMatch' } }) }), '');
});

test('出錯說人話，帶上是哪一家', async () => {
    const run = (status, json) => synthesizeSpeech('eleven', 'a', CFG, { fetchImpl: fake([], { status, json }) });
    await assert.rejects(run(401, {}), /ElevenLabs 的金鑰/);
    await assert.rejects(run(402, {}), /餘額/);
    await assert.rejects(run(429, {}), /用量限制/);
    await assert.rejects(run(400, { detail: { message: 'voice not found' } }), /voice not found/);
    await assert.rejects(synthesizeSpeech('fish', 'a', CFG, { fetchImpl: async () => { throw new TypeError('x'); } }), /連不到 Fish/);
});

test('缺什麼設定要講得出來；內建的不用設定', () => {
    assert.equal(missingSetting('browser', 'tts', {}), '');
    assert.equal(missingSetting('browser', 'stt', {}), '');
    assert.equal(missingSetting('worker', 'stt', {}), '');
    assert.match(missingSetting('fish', 'tts', {}), /Fish/);
    assert.match(missingSetting('groq', 'stt', {}), /Groq/);
    assert.match(missingSetting('azure', 'tts', { azureKey: 'a' }), /地區/);
    assert.match(missingSetting('openai', 'tts', { openaiKey: 'o' }), /模型/);
    assert.equal(missingSetting('openai', 'stt', { openaiKey: 'o' }), '');
    assert.equal(missingSetting('azure', 'stt', CFG), '');
});

test('聲音欄位：各家看得懂的寫法', () => {
    assert.equal(voiceIdFrom('fish', `https://fish.audio/m/${ID}/`), ID);
    assert.equal(voiceIdFrom('eleven', 'https://elevenlabs.io/app/voice-library?voiceId=JBFqnCBsd6RMkjVDRZzb'), 'JBFqnCBsd6RMkjVDRZzb');
    assert.equal(voiceIdFrom('eleven', 'JBFqnCBsd6RMkjVDRZzb'), 'JBFqnCBsd6RMkjVDRZzb');
    assert.equal(voiceIdFrom('eleven', '小夜'), '');
    assert.equal(voiceIdFrom('openai', ' nova '), 'nova');
});

test('Azure 要的 WAV：16 kHz 單聲道 16 位元', () => {
    const v = new DataView(encodeWav(new Float32Array([0, 1, -1, 2]), 16000));
    const tag = o => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
    assert.equal(v.byteLength, 44 + 8);
    assert.deepEqual([tag(0), tag(8), tag(36)], ['RIFF', 'WAVE', 'data']);
    assert.equal(v.getUint16(22, true), 1);
    assert.equal(v.getUint32(24, true), 16000);
    assert.deepEqual([0, 1, 2, 3].map(i => v.getInt16(44 + i * 2, true)), [0, 32767, -32767, 32767]);
});

test('Fish 建立自己的聲音：私人、快速訓練，回傳 ID', async () => {
    const seen = [];
    const id = await cloneFishVoice(new Blob(['x'], { type: 'audio/wav' }), { key: 'f', title: '我的聲音', fetchImpl: fake(seen, { status: 201, json: { _id: ID, state: 'trained' } }) });
    assert.equal(id, ID);
    assert.equal(seen[0].url, 'https://api.fish.audio/model');
    assert.equal(seen[0].options.method, 'POST');
    assert.equal(seen[0].options.headers.Authorization, 'Bearer f');
    const form = seen[0].options.body;
    assert.deepEqual(['type', 'title', 'train_mode', 'visibility'].map(k => form.get(k)), ['tts', '我的聲音', 'fast', 'private']);
    assert.equal(form.get('voices').name, 'speech.wav');
    await cloneFishVoice(new File(['x'], '備忘錄.m4a', { type: 'audio/x-m4a' }), { key: 'f', title: 'a', fetchImpl: fake(seen, { status: 201, json: { _id: ID } }) });
    assert.equal(seen[1].options.body.get('voices').name, '備忘錄.m4a');
});

test('Fish 列出自己的聲音：訓練好的才列', async () => {
    const seen = [];
    const list = await listFishVoices('f', fake(seen, { json: { items: [{ _id: ID, title: '我', state: 'trained' }, { _id: 'b', title: '失敗', state: 'failed' }] } }));
    assert.equal(seen[0].url, 'https://api.fish.audio/model?self=true&page_size=50');
    assert.equal(seen[0].options.method, 'GET');
    assert.deepEqual(list, [[ID, '我']]);
});
