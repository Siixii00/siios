// 設定 → 語音通話：朗讀、聽寫各選一家；Fish 可以用一段錄音做自己的聲音
import Router from '../../router.js';
import { createElement, createIcon, createToast } from '../../components.js';
import { SettingsDB, CharactersDB } from '../../db.js';
import { getSynthConfig } from '../../core/synth-client.js';
import { getLang, localText } from '../../core/i18n.js';
import {
    FIELDS, TTS_PROVIDERS, STT_PROVIDERS, DEFAULT_VOICE, GEMINI_VOICES, AZURE_VOICES, SPEECH_LANG,
    missingSetting, voiceIdFrom, synthesizeSpeech, speakBuiltIn, cloneFishVoice, listFishVoices, toWav
} from '../../core/voice-services.js';

const VOICE_HINT = {
    fish: '貼聲音頁面的網址或 ID，空白＝Fish 預設',
    eleven: '貼聲音 ID，空白＝文件範例聲音',
    openai: '聲音名稱，空白＝alloy'
};
const SCRIPT = '可以照著念：「嗨，是我。今天過得怎麼樣？我剛剛走在路上，看到一隻很可愛的貓，牠一直跟著我，我差點就想把牠帶回家了。對了，你晚餐吃了沒？不要又隨便吃喔。累了就早點休息，明天我再打給你。」';

async function renderVoiceCallSettings() {
    const draft = structuredClone((await SettingsDB.get('voice_call')) || {});
    if (!TTS_PROVIDERS[draft.tts]) draft.tts = 'fish';
    if (!STT_PROVIDERS[draft.stt]) draft.stt = 'browser';
    draft.voices ||= {};
    const characters = await CharactersDB.getAll();
    const synth = await getSynthConfig();
    let myVoices = [], sample = null, recording = null, closed = false;

    const container = createElement('div', 'app-container bg-ios-bg');
    const header = createElement('header', 'ios-nav-bar');
    header.style.paddingTop = 'env(safe-area-inset-top)';
    const inner = createElement('div', 'ios-nav-bar-inner');
    const backBtn = createElement('button', 'ios-btn');
    backBtn.appendChild(createIcon('chevron_left'));
    backBtn.appendChild(createElement('span', '', { textContent: '返回' }));
    backBtn.onclick = () => Router.up('/settings');
    inner.appendChild(backBtn);
    inner.appendChild(createElement('h1', 'ios-inline-title', { textContent: '語音通話' }));
    inner.appendChild(createElement('div', ''));
    header.appendChild(inner);
    container.appendChild(header);

    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.paddingTop = '4px';
    for (const value of [
        '在聊天室按「＋」→「語音通話」和角色講電話。朗讀和聽寫可以各選一家服務，用你自己的金鑰。',
        '每講一句呼叫 1 次聊天 AI。角色說的文字會傳給朗讀服務；你的聲音會傳給聽寫服務（選內建時由瀏覽器處理）。',
        '通話會自動錄音存在這支手機，掛斷後在聊天室的通話紀錄上可以重聽或刪除（不會進備份）。聽寫用瀏覽器內建辨識時只錄得到角色那一邊。',
        '請不要用沒經過本人同意的真人聲音。'
    ]) main.appendChild(createElement('p', 'text-sm text-ios-muted px-4 mt-4', { textContent: value }));
    const dynamic = createElement('div', '');
    main.appendChild(dynamic);

    const group = () => dynamic.appendChild(createElement('div', 'ios-grouped-list mx-4 mt-4 p-4'));
    const label = (box, text) => box.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: text }));
    const note = (box, text) => box.appendChild(createElement('p', 'text-sm text-ios-muted mb-2', { textContent: text }));
    const input = (box, attrs, onInput) => {
        const node = createElement('input', 'ios-input w-full mb-2', { autocomplete: 'off', ...attrs });
        node.oninput = () => onInput(node.value);
        box.appendChild(node);
        return node;
    };
    const select = (box, options, value, onChange) => {
        const node = createElement('select', 'ios-input w-full mb-2');
        for (const [v, text] of options) node.appendChild(createElement('option', '', { value: v, textContent: text }));
        node.value = value;
        node.onchange = () => onChange(node.value);
        box.appendChild(node);
        return node;
    };
    function button(box, text, primary, run) {
        const b = createElement('button', 'ios-btn', { textContent: text });
        b.style.cssText = `display:block;width:100%;margin:8px 0 0;padding:12px;border-radius:12px;justify-content:center;font-weight:600;border:1px solid #007aff;background:${primary ? '#007aff' : '#fff'};color:${primary ? '#fff' : '#007aff'};`;
        b.onclick = async () => {
            b.disabled = true;
            b.textContent = '處理中…';
            try { await run(); }
            catch (e) { createToast(e.message || '失敗', 'error'); }
            b.textContent = text;
            b.disabled = false;
        };
        box.appendChild(b);
    }

    const voiceStore = () => (draft.voices[draft.tts] ||= { default: '', chars: {} });
    function voiceList() {
        if (draft.tts === 'gemini') return GEMINI_VOICES;
        if (draft.tts === 'azure') return AZURE_VOICES;
        if (draft.tts === 'fish') return myVoices;
        if (draft.tts !== 'browser') return [];
        const prefix = getLang().split('-')[0];
        return (window.speechSynthesis?.getVoices() || []).filter(v => v.lang.toLowerCase().startsWith(prefix)).map(v => [v.name, `${v.name} (${v.lang})`]);
    }

    function voiceRow(box, title, current, set, emptyLabel) {
        label(box, title);
        const list = voiceList();
        const hint = VOICE_HINT[draft.tts];
        if (!hint) { // 固定清單：直接選
            const options = [['', emptyLabel || (DEFAULT_VOICE[draft.tts] ? `預設（${DEFAULT_VOICE[draft.tts]}）` : '系統預設')], ...list];
            if (current && !list.some(([v]) => v === current)) options.push([current, current]);
            select(box, options, current, set);
            return;
        }
        let field;
        if (list.length) select(box, [['', '從我的聲音挑…'], ...list], '', v => { if (v) { field.value = v; set(v); } });
        field = input(box, { type: 'text', value: current, placeholder: emptyLabel || hint }, set);
    }

    function cloneSection() {
        const box = group();
        box.appendChild(createElement('p', 'mb-2', { textContent: '做自己的聲音' }));
        note(box, '錄或選一段 10～90 秒的人聲（大約 30 秒最好：只有一個人、安靜、不要配樂）。聲音會存在你自己的 Fish 帳號，設成私人。');
        note(box, SCRIPT);
        const name = input(box, { type: 'text', placeholder: '聲音名稱' }, () => {});
        const status = createElement('p', 'text-sm mb-2', { textContent: sample?.label || '' });
        button(box, '開始錄音／停止', false, () => toggleRecord(status));
        label(box, '或選一個音檔（wav、mp3、m4a）');
        const file = createElement('input', 'w-full mb-2', { type: 'file', accept: '.wav,.mp3,.m4a,.opus,audio/*' });
        file.onchange = () => {
            const picked = file.files[0];
            if (!picked) return;
            sample = { blob: picked, label: `已選 ${picked.name}` };
            status.textContent = sample.label;
        };
        box.appendChild(file);
        box.appendChild(status);
        const agree = createElement('label', 'text-sm mb-2 block');
        const consent = createElement('input', '', { type: 'checkbox' });
        consent.style.marginRight = '8px';
        agree.append(consent, createElement('span', '', { textContent: '這是我自己的聲音，或本人同意我這樣用' }));
        box.appendChild(agree);
        button(box, '上傳並建立聲音', true, async () => {
            if (!draft.fishKey?.trim()) throw new Error(missingSetting('fish', 'tts', {}));
            if (!sample) throw new Error('先錄音或選一個音檔');
            if (!consent.checked) throw new Error('請先勾選聲音的同意確認');
            const audio = sample.recorded ? await toWav(sample.blob, 44100) : sample.blob;
            const title = name.value.trim() || '我的聲音';
            const id = await cloneFishVoice(audio, { key: draft.fishKey.trim(), title });
            myVoices = [[id, title], ...myVoices];
            voiceStore().default = id;
            sample = null;
            await save();
            createToast('聲音建好了，已設成預設聲音', 'success');
            render();
        });
        button(box, '載入我的 Fish 聲音', false, async () => {
            if (!draft.fishKey?.trim()) throw new Error(missingSetting('fish', 'tts', {}));
            myVoices = await listFishVoices(draft.fishKey.trim());
            createToast(myVoices.length ? '載入好了，在聲音欄位上面挑' : '你的 Fish 帳號還沒有聲音');
            render();
        });
    }

    async function toggleRecord(status) {
        if (recording) { recording.stop(); return; }
        let stream;
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
        catch { createToast('沒有允許使用麥克風', 'error'); return; }
        const recorder = new MediaRecorder(stream);
        const chunks = [], began = Date.now();
        const elapsed = () => Math.round((Date.now() - began) / 1000);
        const show = () => { status.textContent = `錄音中 ${elapsed()} 秒（最多 90 秒），再按一次停止`; };
        const tick = setInterval(() => { show(); if (elapsed() >= 90) recording?.stop(); }, 500);
        recorder.ondataavailable = e => chunks.push(e.data);
        recorder.onstop = () => {
            clearInterval(tick);
            stream.getTracks().forEach(t => t.stop());
            recording = null;
            if (closed) return;
            const length = elapsed();
            sample = length < 10 ? null : { blob: new Blob(chunks, { type: recorder.mimeType }), recorded: true, label: `錄好了 ${length} 秒` };
            if (!sample) createToast('錄音太短，至少要 10 秒', 'error');
            status.textContent = sample?.label || '';
        };
        recorder.start();
        recording = { stop: () => { if (recorder.state === 'recording') recorder.stop(); } };
        show();
    }

    function render() {
        dynamic.replaceChildren();
        const choose = group();
        label(choose, '角色的聲音用什麼');
        select(choose, Object.entries(TTS_PROVIDERS).map(([v, p]) => [v, p.label]), draft.tts, v => { recording?.stop(); draft.tts = v; render(); });
        label(choose, '聽你說話用什麼');
        const stt = Object.entries(STT_PROVIDERS).filter(([v]) => v !== 'worker' || (synth.url && synth.token));
        if (!stt.some(([v]) => v === draft.stt)) draft.stt = 'browser';
        select(choose, stt.map(([v, p]) => [v, p.label]), draft.stt, v => { draft.stt = v; render(); });

        const chosen = [TTS_PROVIDERS[draft.tts], STT_PROVIDERS[draft.stt]];
        const fields = [...new Set(chosen.flatMap(p => p.fields))];
        if (fields.length) {
            const box = group();
            for (const key of fields) {
                label(box, FIELDS[key].label);
                input(box, { type: FIELDS[key].secret ? 'password' : 'text', value: draft[key] || '' }, v => { draft[key] = v; });
            }
            const steps = chosen.flatMap(p => p.steps || []);
            if (steps.length) {
                const list = createElement('ol', 'text-sm text-ios-muted mt-2');
                list.style.cssText = 'list-style:decimal;padding-left:1.4em;';
                for (const step of steps) list.appendChild(createElement('li', 'mb-1', { textContent: step }));
                box.appendChild(list);
            }
            for (const provider of new Map(chosen.filter(p => p.link).map(p => [p.link, p])).values()) {
                const link = createElement('a', 'block text-sm mt-4', { textContent: `到 ${provider.name} 申請金鑰`, href: provider.link, target: '_blank', rel: 'noopener noreferrer' });
                link.style.color = '#007aff';
                box.appendChild(link);
            }
        }

        const voices = group();
        const store = voiceStore();
        voiceRow(voices, '預設聲音', store.default || '', v => { store.default = v; });
        for (const c of characters) voiceRow(voices, c.name || '角色', store.chars?.[c.id] || '', v => { (store.chars ||= {})[c.id] = v; }, '（用預設聲音）');
        button(voices, '試聽預設聲音', false, preview);

        if (draft.tts === 'fish') cloneSection();
    }

    // 填了字卻看不出聲音 ID 就擋下來，免得以為換了聲音其實沒換
    function collect() {
        const voices = {};
        for (const [provider, store] of Object.entries(draft.voices)) {
            const read = raw => {
                const id = voiceIdFrom(provider, raw);
                if (!id && String(raw || '').trim()) throw new Error('看不出聲音 ID：' + String(raw).trim().slice(0, 40));
                return id;
            };
            const chars = {};
            for (const [charId, raw] of Object.entries(store.chars || {})) { const id = read(raw); if (id) chars[charId] = id; }
            voices[provider] = { default: read(store.default), chars };
        }
        const value = { tts: draft.tts, stt: draft.stt, voices };
        for (const key of Object.keys(FIELDS)) value[key] = String(draft[key] || '').trim();
        return value;
    }
    const save = () => SettingsDB.set('voice_call', collect());

    async function preview() {
        const value = collect();
        const missing = missingSetting(value.tts, 'tts', value);
        if (missing) throw new Error(missing);
        const voice = value.voices[value.tts]?.default || '';
        const line = localText('你好，聽得到我的聲音嗎？');
        if (value.tts === 'browser') return speakBuiltIn(line, { voice, lang: SPEECH_LANG[getLang()] });
        const ctx = new (window.AudioContext || window.webkitAudioContext)(); // 要在點按當下建立
        ctx.resume();
        const source = ctx.createBufferSource();
        source.buffer = await ctx.decodeAudioData(await synthesizeSpeech(value.tts, line, value, { voice }));
        source.connect(ctx.destination);
        source.onended = () => ctx.close();
        source.start();
    }

    render();
    // 內建聲音清單常常晚一點才載好
    window.speechSynthesis?.addEventListener?.('voiceschanged', () => { if (!closed && draft.tts === 'browser') render(); }, { once: true });
    const footer = createElement('div', 'mx-4 mt-4');
    button(footer, '儲存', true, async () => { await save(); createToast('設定已儲存', 'success'); });
    main.appendChild(footer);

    container.appendChild(main);
    return { element: container, cleanup: () => { closed = true; recording?.stop(); } };
}

export default {
    id: 'voice-call-settings',
    name: '語音通話',
    icon: 'call',
    routes: [
        { path: '/settings/voice-call', render: renderVoiceCallSettings }
    ]
};
