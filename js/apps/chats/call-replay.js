// 聽通話錄音：點一句聽一句，或從頭播到尾
import { createToast } from '../../components.js';
import { getCall, deleteCall } from '../../core/call-audio.js';
import { speakable } from '../../core/voice-call.js';
import { speakBuiltIn } from '../../core/voice-services.js';

function el(tag, css, text) {
    const node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (text !== undefined) node.textContent = text;
    return node;
}

export async function openCallReplay(callId) {
    const call = await getCall(callId);
    if (!call) { createToast('這支通話的錄音已經刪掉，或不在這支手機上'); return; }

    const player = new Audio(); // 一直用同一個播放器，iPhone 才不會擋下一句
    let run = 0, cancel = () => {};
    // 角色用手機內建朗讀時沒有音檔，重聽就是再唸一次
    const playable = clip => clip.audio || (call.tts === 'browser' && clip.who === 'them' && speakable(clip.text));

    function playOne(clip) {
        return new Promise(resolve => {
            const url = clip.audio && URL.createObjectURL(clip.audio);
            const done = () => { if (url) URL.revokeObjectURL(url); resolve(); };
            cancel = done;
            if (url) {
                player.onended = player.onerror = done;
                player.src = url;
                player.play().catch(done);
            } else speakBuiltIn(speakable(clip.text), { voice: call.voice, lang: call.lang }).then(done);
        });
    }

    function stop() {
        run++;
        player.pause();
        window.speechSynthesis?.cancel();
        cancel();
        for (const item of items) item.line.style.outline = 'none';
    }

    async function play(list) {
        stop();
        const mine = run;
        for (const { clip, line } of list) {
            line.style.outline = '2px solid #007aff';
            await playOne(clip);
            if (mine !== run) return;
            line.style.outline = 'none';
        }
    }

    const close = () => { stop(); window.removeEventListener('hashchange', close); root.remove(); };
    const button = (text, color, onClick) => {
        const b = el('button', `border:none;border-radius:999px;background:${color};color:#fff;font-size:15px;font-weight:600;padding:12px 18px;cursor:pointer;`, text);
        b.onclick = onClick;
        return b;
    };

    const root = el('div', 'position:fixed;inset:0;z-index:9500;display:flex;flex-direction:column;background:#fff;color:#141413;padding:calc(env(safe-area-inset-top, 0px) + 16px) 16px calc(env(safe-area-inset-bottom, 0px) + 16px);');
    root.className = 'call-replay-view';
    const list = el('div', 'flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:12px 4px;');
    const items = call.clips.map(clip => {
        const line = el('button', `border:none;border-radius:14px;padding:10px 14px;max-width:85%;text-align:left;font-size:16px;line-height:1.6;align-self:${clip.who === 'me' ? 'flex-end' : 'flex-start'};background:${clip.who === 'me' ? '#f9e000' : '#f2f2f7'};color:#141413;cursor:pointer;`);
        line.append(el('span', '', playable(clip) ? '▶ ' : ''), el('span', '', clip.text));
        const item = { clip, line };
        if (playable(clip)) line.onclick = () => play([item]);
        list.appendChild(line);
        return item;
    });

    const buttons = el('div', 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center;');
    buttons.append(
        button('全部播放', '#007aff', () => play(items.filter(i => playable(i.clip)))),
        button('停止', '#8e8e93', stop),
        button('刪除錄音', '#e5484d', async () => {
            if (!confirm('刪除這支通話的錄音？文字紀錄會留著。')) return;
            close();
            await deleteCall(callId);
            createToast('錄音已刪除');
        }),
        button('關閉', '#4a5366', close)
    );

    root.appendChild(el('div', 'font-size:18px;font-weight:700;text-align:center;', '通話錄音'));
    if (call.clips.some(c => c.who === 'me' && !c.audio)) {
        root.appendChild(el('div', 'font-size:13px;opacity:0.6;text-align:center;margin-top:6px;', '聽寫用瀏覽器內建辨識時，只錄得到角色那一邊。'));
    }
    root.append(list, buttons);
    window.addEventListener('hashchange', close);
    document.body.appendChild(root);
}
