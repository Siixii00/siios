// 棉花窩與碎碎念共用：挑角色、呼叫 AI、頭像與時間。只有使用者按按鈕才會呼叫 AI
import APIClient from '../../api.js';
import Router from '../../router.js';
import { createToast } from '../../components.js';
import { CharactersDB, UsersDB } from '../../db.js';
import { parseSpeakers, pickSpeakers } from '../../core/social-ai.js';
import { el, asTyped } from './shell.js';

// preferred 是已經在對話裡的角色（先讓他們回），不夠再隨機補到 n 個
export async function castFor(n, preferred = []) {
    const all = await CharactersDB.getAll();
    if (!all.length) throw new Error('還沒有角色，先到「Char 設定」新增一個');
    const first = all.filter(c => preferred.includes(c.id)).slice(0, n);
    const picked = [...first, ...pickSpeakers(all.filter(c => !first.includes(c)), n - first.length)];
    return Promise.all(picked.map(async c => {
        const user = c.bound_user_id ? await UsersDB.getById(c.bound_user_id) : null;
        return { id: c.id, name: c.name, personality: c.personality, background: c.background, userName: user?.name || '' };
    }));
}

export async function askCast(messages, characters) {
    const speakers = parseSpeakers(await APIClient.complete(messages, { maxTokens: 1500, temperature: 0.9 }), characters);
    if (!speakers.length) throw new Error('AI 的回覆讀不出來，再按一次試試');
    return speakers;
}

// 按鈕按下去到 AI 回來之前鎖住；回來時如果使用者已經換頁就不重畫
export async function busy(btn, path, work) {
    if (btn.disabled) return;
    const text = btn.textContent;
    btn.disabled = true;
    btn.textContent = '等角色打字…';
    try {
        await work();
        if (location.hash === '#' + path) Router.handleRoute();
    } catch (error) {
        createToast(error.message);
        btn.disabled = false;
        btn.textContent = text;
    }
}

export async function avatarMap() {
    return new Map((await CharactersDB.getAll()).map(c => [c.id, c.avatar]));
}

export function avatar(src, name) {
    if (src) return Object.assign(el('img', 'mn-avatar'), { src, alt: '' });
    const node = asTyped(el('span', 'mn-avatar', String(name || '?').slice(0, 1)));
    node.style.background = `hsl(${hue(name)} 45% 55%)`;
    return node;
}

export const hue = text => [...String(text || '')].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 360, 7);

export function ago(at, now = Date.now()) {
    const minutes = Math.floor((now - at) / 60000);
    if (minutes < 1) return '剛剛';
    if (minutes < 60) return `${minutes} 分鐘前`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)} 小時前`;
    return new Date(at).toLocaleDateString();
}
