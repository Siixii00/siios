// 碎碎念：短短的串文。自己發、回覆；按按鈕才請角色發文或回覆
import Router from '../../router.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { buildThreads, removeWithReplies, commentMessages, postMessages } from '../../core/social-ai.js';
import { miniPage, loadList, saveList, newId, el, asTyped, button } from '../mini/shell.js';
import { castFor, askCast, busy, avatar, avatarMap, ago } from '../mini/cast.js';

const KEY = 'murmur_posts';
const save = async change => saveList(KEY, change(await loadList(KEY)));
const post = (authorId, name, text, parentId = '', at = Date.now()) => ({ id: newId(), authorId, name, text, parentId, at, liked: false });

async function reply(target) {
    const out = await askForm({ title: '回覆', submitLabel: '送出', fields: [{ key: 'text', label: '回覆內容', type: 'textarea', required: true }] });
    if (!out) return;
    await save(list => [...list, post('me', '我', out.text, target.id)]);
    Router.handleRoute();
}

// 回覆 target：同一串裡出現過的角色先回
async function invite(target) {
    const list = await loadList(KEY);
    const byId = new Map(list.map(p => [p.id, p]));
    const chain = [];
    for (let p = target; p; p = byId.get(p.parentId)) chain.unshift(p);
    const characters = await castFor(2, chain.map(p => p.authorId));
    const nameOf = p => (p.authorId === 'me' ? characters.find(c => c.userName)?.userName || '使用者' : p.name);
    const messages = commentMessages({
        characters, kind: 'murmur', author: nameOf(chain[0]), text: chain[0].text,
        thread: chain.slice(1).map(p => ({ name: nameOf(p), text: p.text }))
    });
    const speakers = await askCast(messages, characters);
    const now = Date.now();
    await save(all => [...all, ...speakers.map((s, i) => post(s.charId, s.name, s.text, target.id, now + i))]);
}

async function wander() {
    const characters = await castFor(3);
    const recent = (await loadList(KEY)).filter(p => !p.parentId).slice(-8).map(p => p.text);
    const speakers = await askCast(postMessages({ characters, kind: 'murmur', recent }), characters);
    const now = Date.now();
    await save(all => [...all, ...speakers.map((s, i) => post(s.charId, s.name, s.text, '', now - i))]);
}

function node(p, avatars) {
    const box = el('div', 'mu-post');
    const head = el('div', 'mn-row');
    const who = el('div', 'mn-grow');
    const name = el('span', 'mn-title', p.name);
    who.append(p.authorId === 'me' ? name : asTyped(name), el('span', 'mn-sub', '　' + ago(p.at)));
    head.append(avatar(avatars.get(p.authorId), p.name), who);
    box.append(head, asTyped(el('div', 'mn-text', p.text)));
    const actions = el('div', 'mn-actions');
    const ask = button('mn-link', '請角色回覆', () => busy(ask, '/murmur', () => invite(p)));
    actions.append(
        button('mn-link', p.liked ? '♥' : '♡', async () => { await save(list => list.map(x => (x.id === p.id ? { ...x, liked: !x.liked } : x))); Router.handleRoute(); }),
        button('mn-link', '回覆', () => reply(p)),
        ask,
        button('mn-link', '刪除', async () => {
            if (!await askConfirm('刪除這則和底下的回覆？')) return;
            await save(list => removeWithReplies(list, p.id));
            Router.handleRoute();
        })
    );
    box.appendChild(actions);
    if (p.replies.length) {
        const replies = el('div', 'mu-replies');
        for (const r of p.replies) replies.appendChild(node(r, avatars));
        box.appendChild(replies);
    }
    return box;
}

async function render() {
    const [posts, avatars] = await Promise.all([loadList(KEY), avatarMap()]);
    const { container, main } = miniPage('碎碎念');

    const composer = el('div', 'mn-card');
    const input = Object.assign(el('textarea', 'ios-input w-full'), { rows: 2, placeholder: '現在在想什麼？', maxLength: 500 });
    const bar = el('div', 'mn-actions');
    const send = button('mn-btn mn-primary', '發布', async () => {
        const text = input.value.trim();
        if (!text || send.disabled) return;
        send.disabled = true;
        await save(list => [...list, post('me', '我', text)]);
        Router.handleRoute();
    });
    const look = button('mn-btn', '看看角色在想什麼', () => busy(look, '/murmur', wander));
    bar.append(send, look);
    composer.append(input, bar, el('div', 'mn-sub', '角色的發文和回覆由 AI 產生，按按鈕才會呼叫一次。'));
    main.appendChild(composer);

    const threads = buildThreads(posts);
    if (!threads.length) main.appendChild(el('div', 'mn-empty', '還沒有人說話。'));
    for (const t of threads) {
        const box = el('div', 'mu-thread');
        box.appendChild(node(t, avatars));
        main.appendChild(box);
    }
    return { element: container };
}

export default {
    id: 'murmur',
    name: '碎碎念',
    icon: 'forum',
    routes: [{ path: '/murmur', render }],
    navItem: { label: '碎碎念', icon: 'forum', path: '/murmur', showInNav: true, order: 130 },
    stylesPath: 'js/apps/mini/style.css'
};
