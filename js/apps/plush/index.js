// 棉花窩：棉花娃娃的日常。娃的檔案、自己發照片，按按鈕才請角色來留言或分享他們的娃
import Router from '../../router.js';
import { createToast } from '../../components.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { commentMessages, postMessages } from '../../core/social-ai.js';
import { getVisionMode, describeImage } from '../../core/vision-describe.js';
import { miniPage, loadList, saveList, newId, pickPhoto, el, asTyped, button } from '../mini/shell.js';
import { castFor, askCast, busy, avatar, avatarMap, ago, hue } from '../mini/cast.js';

const DOLLS_KEY = 'plush_dolls';
const POSTS_KEY = 'plush_posts';

// 自己畫的娃娃臉，顏色跟著名字
function face(name) {
    const h = hue(name);
    const node = el('span', 'mn-avatar pl-face');
    node.innerHTML = `<svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
        <circle cx="10" cy="10" r="7" fill="hsl(${h} 45% 62%)"/><circle cx="30" cy="10" r="7" fill="hsl(${h} 45% 62%)"/>
        <circle cx="20" cy="22" r="16" fill="hsl(${h} 50% 72%)"/><ellipse cx="20" cy="27" rx="8" ry="6" fill="#fff6ea"/>
        <circle cx="14" cy="20" r="2" fill="#3b2b22"/><circle cx="26" cy="20" r="2" fill="#3b2b22"/><ellipse cx="20" cy="25" rx="2.4" ry="1.8" fill="#3b2b22"/>
    </svg>`;
    return node;
}

const save = async change => saveList(POSTS_KEY, change(await loadList(POSTS_KEY)));
const patch = (id, change) => save(list => list.map(p => (p.id === id ? { ...p, ...change(p) } : p)));

async function editDoll(old = {}) {
    const out = await askForm({
        title: old.id ? '編輯娃娃' : '新增娃娃',
        submitLabel: '儲存',
        fields: [
            { key: 'photo', label: '照片', type: 'photo', value: old.photo, pick: () => pickPhoto(400) },
            { key: 'name', label: '娃娃名字', required: true, value: old.name },
            { key: 'birthday', label: '到家日（可不填）', type: 'date', value: old.birthday },
            { key: 'intro', label: '介紹', type: 'textarea', value: old.intro }
        ]
    });
    if (!out) return;
    const doll = { ...old, ...out, id: old.id || newId() };
    const list = await loadList(DOLLS_KEY);
    await saveList(DOLLS_KEY, list.some(d => d.id === doll.id) ? list.map(d => (d.id === doll.id ? doll : d)) : [...list, doll]);
    Router.handleRoute();
}

async function compose(dolls) {
    const out = await askForm({
        title: '發貼文',
        submitLabel: '發布',
        fields: [
            { key: 'photo', label: '照片', type: 'photo', pick: () => pickPhoto(900) },
            { key: 'doll', label: '是哪一隻', type: 'select', value: dolls[0]?.id || '', options: [...dolls.map(d => ({ value: d.id, label: d.name })), { value: '', label: '不指定' }] },
            { key: 'text', label: '想說的話', type: 'textarea' }
        ]
    });
    if (!out) return;
    if (!out.text && !out.photo) return createToast('照片或文字至少要有一個');
    const doll = dolls.find(d => d.id === out.doll);
    await save(list => [{ id: newId(), authorId: 'me', name: '我', dollName: doll?.name || '', photo: out.photo, text: out.text, at: Date.now(), liked: false, comments: [] }, ...list]);
    Router.handleRoute();
}

// 請角色留言。有照片而且 AI 看得到圖時，先描述一次照片（結果存起來，之後不重做）
async function invite(post) {
    let photoText = post.photoText || '';
    if (post.photo && !photoText && await getVisionMode() !== 'none') {
        try {
            photoText = await describeImage(post.photo);
            await patch(post.id, () => ({ photoText }));
        } catch (error) { createToast(error.message); }
    }
    const characters = await castFor(3, post.authorId === 'me' ? [] : [post.authorId]);
    const messages = commentMessages({
        characters, kind: 'plush', author: post.authorId === 'me' ? (characters.find(c => c.userName)?.userName || '使用者') : post.name,
        text: post.text, dollName: post.dollName, photoText, thread: post.comments
    });
    const speakers = await askCast(messages, characters);
    await patch(post.id, p => ({ comments: [...p.comments, ...speakers.map(s => ({ authorId: s.charId, name: s.name, text: s.text, at: Date.now() }))] }));
}

async function visit() {
    const characters = await castFor(3);
    const recent = (await loadList(POSTS_KEY)).slice(0, 8).map(p => p.text).filter(Boolean);
    const speakers = await askCast(postMessages({ characters, kind: 'plush', recent }), characters);
    const now = Date.now();
    await save(list => [...speakers.map((s, i) => ({ id: newId(), authorId: s.charId, name: s.name, dollName: s.doll, photo: '', text: s.text, at: now - i, liked: false, comments: [] })), ...list]);
}

async function reply(post) {
    const out = await askForm({ title: '留言', submitLabel: '送出', fields: [{ key: 'text', label: '留言', required: true }] });
    if (!out) return;
    await patch(post.id, p => ({ comments: [...p.comments, { authorId: 'me', name: '我', text: out.text, at: Date.now() }] }));
    Router.handleRoute();
}

function postCard(post, avatars) {
    const card = el('div', 'mn-card');
    const head = el('div', 'mn-row');
    const who = el('div', 'mn-grow');
    const name = el('div', 'mn-title', post.name);
    const sub = el('div', 'mn-sub');
    if (post.dollName) sub.appendChild(asTyped(el('span', '', `🧸 ${post.dollName}　`)));
    sub.appendChild(el('span', '', ago(post.at)));
    who.append(post.authorId === 'me' ? name : asTyped(name), sub);
    head.append(post.authorId === 'me' ? face(post.dollName || post.name) : avatar(avatars.get(post.authorId), post.name), who);
    card.appendChild(head);
    if (post.text) card.appendChild(asTyped(el('div', 'mn-text', post.text)));
    if (post.photo) card.appendChild(Object.assign(el('img', 'mn-photo'), { src: post.photo, alt: '' }));
    for (const c of post.comments) {
        const line = el('div', 'mn-text');
        const speaker = el('b', '', c.name + '　');
        line.append(c.authorId === 'me' ? speaker : asTyped(speaker), asTyped(el('span', '', c.text)));
        card.appendChild(line);
    }
    const actions = el('div', 'mn-actions');
    const like = button('mn-btn', post.liked ? '♥ 喜歡' : '♡ 喜歡', async () => { await patch(post.id, p => ({ liked: !p.liked })); Router.handleRoute(); });
    const ask = button('mn-btn', '請角色來留言', () => busy(ask, '/plush', () => invite(post)));
    actions.append(like, button('mn-btn', '留言', () => reply(post)), ask, button('mn-link', '刪除', async () => {
        if (!await askConfirm('刪除這則貼文？')) return;
        await save(list => list.filter(p => p.id !== post.id));
        Router.handleRoute();
    }));
    card.appendChild(actions);
    return card;
}

async function removeDoll(doll) {
    if (!await askConfirm(`移除「${doll.name}」的檔案？已經發的貼文會保留。`)) return;
    await saveList(DOLLS_KEY, (await loadList(DOLLS_KEY)).filter(d => d.id !== doll.id));
    Router.handleRoute();
}

async function render() {
    const [dolls, posts, avatars] = await Promise.all([loadList(DOLLS_KEY), loadList(POSTS_KEY), avatarMap()]);
    const { container, main } = miniPage('棉花窩', { action: '＋ 發文', onAction: () => compose(dolls) });

    for (const d of dolls) {
        const card = el('div', 'mn-card mn-row');
        const info = el('div', 'mn-grow');
        info.append(asTyped(el('div', 'mn-title', d.name)));
        if (d.birthday) info.appendChild(el('div', 'mn-sub', `${d.birthday} 到家`));
        if (d.intro) info.appendChild(asTyped(el('div', 'mn-sub', d.intro)));
        card.append(d.photo ? avatar(d.photo, d.name) : face(d.name), info, button('mn-link', '編輯', () => editDoll(d)), button('mn-link', '移除', () => removeDoll(d)));
        main.appendChild(card);
    }
    const bar = el('div', 'mn-actions');
    bar.style.marginBottom = '12px';
    const look = button('mn-btn mn-primary', '看看大家的娃', () => busy(look, '/plush', visit));
    bar.append(button('mn-btn', '＋ 娃娃', () => editDoll()), look);
    main.appendChild(bar);
    main.appendChild(el('div', 'mn-sub mb-2', '這裡的娃友是你的角色（AI），按按鈕才會呼叫一次聊天 AI，那時貼文會傳給你設定的 AI 服務。'));

    if (!posts.length) main.appendChild(el('div', 'mn-empty', '替你的娃拍張照，發第一則貼文吧。'));
    for (const post of posts) main.appendChild(postCard(post, avatars));
    return { element: container };
}

export default {
    id: 'plush',
    name: '棉花窩',
    icon: 'toys',
    routes: [{ path: '/plush', render }],
    navItem: { label: '棉花窩', icon: 'toys', path: '/plush', showInNav: true, order: 129 },
    stylesPath: 'js/apps/mini/style.css'
};
