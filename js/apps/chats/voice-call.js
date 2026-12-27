// 聊天 + 號「語音通話」：你說話 → 轉文字 → 角色回 → 唸出來，輪流講。按「撥打」才開始。
import Router from '../../router.js';
import { createToast } from '../../components.js';
import { MessagesDB, SettingsDB } from '../../db.js';
import APIClient, { describeMessageForAI } from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { rememberActivity } from '../../core/activity-memory.js';
import { saveCall } from '../../core/call-audio.js';
import { getLang } from '../../core/i18n.js';
import { transcribe } from '../../core/synth-client.js';
import { blobToDataURL } from './chat-media.js';
import { speakable, createSilenceDetector, buildCallMessages, formatDuration, callRecord } from '../../core/voice-call.js';
import { TTS_PROVIDERS, STT_PROVIDERS, SPEECH_LANG, missingSetting, synthesizeSpeech, transcribeSpeech, speakBuiltIn, toWav } from '../../core/voice-services.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

function el(tag, css, text) {
    const node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (text !== undefined) node.textContent = text;
    return node;
}

function roundButton(label, color, onClick) {
    const b = el('button', `min-width:96px;height:52px;border:none;border-radius:999px;background:${color};color:#fff;font-size:16px;font-weight:600;padding:0 18px;cursor:pointer;`, label);
    b.onclick = onClick;
    return b;
}

export async function openVoiceCall({ chat, character }) {
    const cfg = (await SettingsDB.get('voice_call')) || {};
    const tts = TTS_PROVIDERS[cfg.tts] ? cfg.tts : 'fish';
    const stt = STT_PROVIDERS[cfg.stt] ? cfg.stt : 'browser';
    const missing = missingSetting(tts, 'tts', cfg) || missingSetting(stt, 'stt', cfg);
    if (missing) {
        createToast(missing);
        Router.navigate('/settings/voice-call');
        return;
    }
    const name = character.name || chat.character_name || 'TA';
    const voice = cfg.voices?.[tts]?.chars?.[character.id] || cfg.voices?.[tts]?.default || '';
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

    const root = el('div', 'position:fixed;inset:0;z-index:9500;display:flex;flex-direction:column;align-items:center;gap:10px;background:#232a36;color:#fff;padding:calc(env(safe-area-inset-top, 0px) + 40px) 20px calc(env(safe-area-inset-bottom, 0px) + 28px);');
    root.className = 'voice-call-view';
    const avatar = el('div', 'width:104px;height:104px;border-radius:40px;background:#3a4456 center/cover;display:flex;align-items:center;justify-content:center;font-size:40px;flex:none;', character.avatar ? '' : name.slice(0, 1));
    if (character.avatar) avatar.style.backgroundImage = `url("${String(character.avatar).replace(/"/g, '%22')}")`;
    const status = el('div', 'font-size:14px;opacity:0.8;min-height:20px;text-align:center;', '語音通話');
    const timer = el('div', 'font-size:14px;opacity:0.6;min-height:20px;');
    const captions = el('div', 'flex:1;width:100%;max-width:520px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;font-size:16px;line-height:1.6;');
    const buttons = el('div', 'display:flex;gap:14px;flex-wrap:wrap;justify-content:center;flex:none;');
    root.append(avatar, el('div', 'font-size:22px;font-weight:700;', name), status, timer, captions, buttons);

    const turns = [];
    const clips = []; // 通話錄音：每一句的文字和聲音
    let heardAudio = null;
    let alive = false, ended = false, muted = false, startedAt = 0, ticker = null;
    let ctx = null, stream = null, recorder = null, recognition = null, playing = null, wakeLock = null;
    let finishUtterance = () => {}; // 這句說完了，送出去
    let dropUtterance = () => {};   // 這句不要了（靜音）
    let dialing = false;
    const seconds = () => startedAt ? Math.round((Date.now() - startedAt) / 1000) : 0;

    function caption(who, text) {
        const line = el('div', who === 'me' ? 'align-self:flex-end;background:#f9e000;color:#141413;border-radius:14px;padding:8px 12px;max-width:85%;' : 'align-self:flex-start;background:#fff;color:#141413;border-radius:14px;padding:8px 12px;max-width:85%;', text);
        captions.appendChild(line);
        captions.scrollTop = captions.scrollHeight;
    }

    async function hangUp() {
        if (ended) return;
        ended = true;
        alive = false;
        window.removeEventListener('hashchange', hangUp);
        clearInterval(ticker);
        const length = seconds();
        finishUtterance();
        try { recognition?.abort(); } catch { /* 已停止 */ }
        stopSpeaking();
        stream?.getTracks().forEach(t => t.stop());
        ctx?.close().catch(() => {});
        wakeLock?.release().catch(() => {});
        root.remove();

        const userName = (await buildAppContext({ characterId: character.id, userMessage: '', chatId: chat.id })).user?.name || '使用者';
        const record = callRecord({ charName: name, userName, turns, seconds: length });
        if (!record) return;
        const callId = `call-${Date.now().toString(36)}`;
        try {
            await saveCall({ id: callId, chatId: chat.id, tts, voice, lang: SPEECH_LANG[getLang()], clips });
            record.meta.callId = callId;
        } catch (e) {
            console.warn('[VoiceCall] 錄音存不下來：', e);
            createToast('錄音存不下來，手機空間可能不夠', 'error');
        }
        await MessagesDB.create(chat.id, 'user', record.content, null, { type: 'card', meta: record.meta });
        rememberActivity({ sourceApp: 'chat', characterId: character.id, content: `使用者和${name}語音通話了${formatDuration(length)}` });
        if (location.hash === '#/chat/' + chat.id) Router.handleRoute();
    }

    function stopSpeaking() {
        try { playing?.stop(); } catch { /* 已停止 */ }
        window.speechSynthesis?.cancel();
    }

    async function reply() {
        status.textContent = '想一下…';
        const history = (await MessagesDB.getByChatId(chat.id))
            .filter(m => m.role === 'user' || m.role === 'assistant')
            .slice(-20).map(m => ({ role: m.role, content: describeMessageForAI(m) }));
        const appCtx = await buildAppContext({ characterId: character.id, userMessage: turns.at(-1)?.content || '語音通話', chatId: chat.id });
        return APIClient.complete(buildCallMessages({ systemPrompt: appCtx.systemPrompt, history, turns }), { maxTokens: 600, temperature: 0.9 });
    }

    async function say(text) {
        if (!alive) return;
        turns.push({ role: 'assistant', content: text.trim() });
        caption('them', text.trim());
        const clip = { who: 'them', text: text.trim(), audio: null };
        clips.push(clip);
        const spoken = speakable(text);
        if (!spoken) return;
        status.textContent = '說話中…（點頭像可以打斷）';
        if (tts === 'browser') return speakBuiltIn(spoken, { voice, lang: SPEECH_LANG[getLang()] });
        const audio = await synthesizeSpeech(tts, spoken, cfg, { voice });
        // 解碼會把原本的資料拿走，先另外存一份
        const wav = new Uint8Array(audio, 0, Math.min(4, audio.byteLength))[0] === 0x52; // 'R'IFF
        clip.audio = new Blob([audio], { type: wav ? 'audio/wav' : 'audio/mpeg' });
        if (!alive) return;
        const buffer = await ctx.decodeAudioData(audio);
        await new Promise(resolve => {
            playing = ctx.createBufferSource();
            playing.buffer = buffer;
            playing.connect(ctx.destination);
            playing.onended = resolve;
            playing.start();
        });
        playing = null;
    }

    // 瀏覽器內建辨識：聽一句
    function listenBrowser() {
        return new Promise((resolve, reject) => {
            const r = recognition = new SR();
            r.lang = SPEECH_LANG[getLang()] || 'zh-TW';
            r.interimResults = true;
            r.continuous = false;
            let text = '', failed = '';
            r.onresult = e => { text = [...e.results].map(x => x[0].transcript).join(''); status.textContent = text; };
            r.onerror = e => { if (!['no-speech', 'aborted'].includes(e.error)) failed = e.error; };
            r.onend = () => {
                recognition = null;
                if (failed) reject(Object.assign(new Error(`內建語音辨識沒辦法用（${failed}）。到「設定 → 語音通話」換一種聽寫方式`), { fatal: true }));
                else resolve(text.trim());
            };
            finishUtterance = () => { try { r.stop(); } catch { /* 已停止 */ } };
            dropUtterance = () => { text = ''; try { r.abort(); } catch { /* 已停止 */ } };
            r.start();
        });
    }

    // 其他服務：錄到停頓為止，再整段送去聽寫
    async function listenRecorder() {
        const blob = await new Promise(resolve => {
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 2048;
            const source = ctx.createMediaStreamSource(stream);
            source.connect(analyser);
            const samples = new Float32Array(analyser.fftSize);
            const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(m => MediaRecorder.isTypeSupported(m));
            const rec = recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
            const chunks = [];
            const detector = createSilenceDetector();
            const began = Date.now();
            let keep = false, heard = false, poll = null;
            const stop = send => { keep = send; clearInterval(poll); if (rec.state === 'recording') rec.stop(); };
            finishUtterance = () => stop(true);
            dropUtterance = () => stop(false);
            rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
            rec.onstop = () => { source.disconnect(); recorder = null; resolve(keep && alive && chunks.length ? new Blob(chunks, { type: rec.mimeType }) : null); };
            rec.start();
            poll = setInterval(() => {
                if (!alive || muted) return stop(false);
                analyser.getFloatTimeDomainData(samples);
                const state = detector.push(Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length), Date.now());
                if (state === 'speaking') heard = true;
                if (state === 'done' || Date.now() - began > 60000) stop(true);
                else if (!heard && Date.now() - began > 20000) stop(false); // 一直沒聲音就重錄，檔案不會越長越大
            }, 80);
        });
        if (!blob) return '';
        heardAudio = blob;
        status.textContent = '聽寫中…';
        if (stt === 'worker') return (await transcribe(await blobToDataURL(blob))).trim();
        return transcribeSpeech(stt, stt === 'azure' ? await toWav(blob, 16000) : blob, cfg, { lang: getLang() });
    }

    async function conversation() {
        let failures = 0, empties = 0, greeted = false;
        while (alive) {
            try {
                if (!greeted) { greeted = true; await say(await reply()); continue; }
                if (muted) { status.textContent = '靜音中'; await sleep(300); continue; }
                status.textContent = '聽你說…';
                const began = Date.now();
                const text = stt === 'browser' ? await listenBrowser() : await listenRecorder();
                if (!alive) break;
                if (!text) {
                    // 有些手機的內建辨識一開就結束，別讓它原地空轉
                    empties = !muted && Date.now() - began < 1000 ? empties + 1 : 0;
                    if (empties >= 6) throw Object.assign(new Error('聽不到聲音。到「設定 → 語音通話」換一種聽寫方式'), { fatal: true });
                    await sleep(300);
                    continue;
                }
                turns.push({ role: 'user', content: text });
                clips.push({ who: 'me', text, audio: heardAudio });
                caption('me', text);
                await say(await reply());
                failures = 0;
            } catch (e) {
                if (!alive) break;
                createToast(e.message || '通話出錯', 'error');
                if (e.fatal || [401, 402, 403].includes(e.status) || ++failures >= 3) { status.textContent = e.message || '通話出錯'; await sleep(2500); hangUp(); }
            }
        }
    }

    async function dial() {
        if (dialing) return; // 等麥克風授權時又按了一次
        dialing = true;
        try {
            // 在點按的當下建立音訊，iPhone 之後才放得出聲音
            ctx = new (window.AudioContext || window.webkitAudioContext)();
            ctx.resume();
            if (tts === 'browser') {
                if (!window.speechSynthesis) throw new Error('這個瀏覽器沒有內建朗讀。到「設定 → 語音通話」換一種聲音服務');
                speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); // iPhone 要在點按當下先唸過一次
            }
            if (stt === 'browser') {
                if (!SR) throw new Error('這個瀏覽器沒有內建語音辨識。到「設定 → 語音通話」換一種聽寫方式');
            } else {
                stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
            }
        } catch (e) {
            createToast(e.name === 'NotAllowedError' ? '沒有允許使用麥克風' : e.message || '無法通話', 'error');
            ctx?.close().catch(() => {});
            dialing = false;
            return;
        }
        if (ended) { // 授權框還開著就取消或離開了：麥克風關掉，不要撥
            stream?.getTracks().forEach(t => t.stop());
            ctx?.close().catch(() => {});
            return;
        }
        alive = true;
        startedAt = Date.now();
        ticker = setInterval(() => { const s = seconds(); timer.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 500);
        navigator.wakeLock?.request('screen').then(lock => { wakeLock = lock; }).catch(() => {}); // 通話中螢幕不要暗掉

        const mute = roundButton('靜音', '#4a5366', () => { muted = !muted; mute.textContent = muted ? '取消靜音' : '靜音'; if (muted) dropUtterance(); });
        buttons.replaceChildren(mute, roundButton('說完了', '#4a5366', () => finishUtterance()), roundButton('掛斷', '#e5484d', hangUp));
        avatar.onclick = stopSpeaking;
        status.textContent = '接通中…';
        conversation();
    }

    buttons.replaceChildren(roundButton('取消', '#4a5366', hangUp), roundButton('撥打', '#30a46c', dial));
    window.addEventListener('hashchange', hangUp);
    document.body.appendChild(root);
}
