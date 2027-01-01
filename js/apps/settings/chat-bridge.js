// 設定 → 聊天橋接：把角色、世界書、記憶送到自己部署的聊天機器人，聊過的內容拉回來變成記憶。
import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { SettingsDB, CharactersDB, UsersDB, MemoryDB, WorldInfoDB, GlobalSettingsDB, GlobalForbiddenDB, KeywordSettingsDB } from '../../db.js';
import { filterByBooks } from '../../core/worldbook-store.js';
import { loadDislikes, formatDislikePrompt } from '../../core/dislikes.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { buildBundle, toMemoryContent, PLATFORM_NAMES } from '../../core/chat-bridge.js';

const KEY = 'chat_bridges';
const CODE_URL = 'https://github.com/Siixii00/siios/tree/main/chat-bridge';

async function call(link, path, init = {}) {
    const res = await fetch(link.url + path, { ...init, headers: { ...(init.headers || {}), Authorization: 'Bearer ' + link.key } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || `機器人回應 ${res.status}`);
    return data;
}

// 先拉聊天內容回來，再把最新的角色資料送過去
export async function syncBridge(link) {
    const character = await CharactersDB.getById(link.characterId);
    if (!character) throw new Error('找不到這個角色');
    const user = link.userId ? await UsersDB.getById(link.userId) : null;
    let pulled = 0, page;
    do {
        page = await call(link, `/sync/export?since=${link.since || 0}`);
        const said = page.characterId ? await CharactersDB.getById(page.characterId) : null;
        for (const item of page.items) {
            if (said) {
                await saveInteractionMemory({ characterId: said.id, userId: link.userId, content: toMemoryContent(item, { platform: page.platform, userName: user?.name, characterName: said.name }) });
                pulled++;
            }
            link.since = item.at;
        }
    } while (page.items.length === 200);
    link.platform = page.platform;
    const [globalSettings, globalForbidden, keywords, worldInfo, memories, dislikes] = await Promise.all([
        GlobalSettingsDB.getAll().then(l => filterByBooks(l, character.id)),
        GlobalForbiddenDB.getAll().then(l => filterByBooks(l, character.id)),
        KeywordSettingsDB.getAll().then(l => filterByBooks(l, character.id)),
        WorldInfoDB.getAll().then(l => filterByBooks(l, character.id)),
        MemoryDB.getAll(),
        loadDislikes(),
    ]);
    const bundle = buildBundle({ platform: page.platform, character, user, globalSettings, globalForbidden, keywords, worldInfo, memories, dislikes: formatDislikePrompt(dislikes) || '' });
    await call(link, '/sync/bundle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bundle) });
    return { pulled, entries: bundle.entries.length, memories: bundle.memories.length };
}

async function render() {
    const container = createElement('div', 'app-container bg-ios-bg');
    const header = createElement('header', 'ios-header');
    header.style.paddingTop = 'env(safe-area-inset-top, 0px)';
    const back = createElement('button', 'ios-back-btn', { onClick: () => Router.up('/settings') });
    back.innerHTML = '<i class="fas fa-chevron-left"></i> 返回';
    header.append(back, createElement('h1', 'menu-title', { textContent: '聊天橋接' }));
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar p-4 flex flex-col gap-3');
    container.append(header, main);

    const [characters, users] = await Promise.all([CharactersDB.getAll(), UsersDB.getAll()]);
    let links = (await SettingsDB.get(KEY)) || [];

    const draw = () => {
        main.replaceChildren();
        const intro = createElement('div', 'p-4 bg-white rounded-xl text-sm text-gray-600');
        intro.appendChild(createElement('p', '', { textContent: '讓角色在微信、LINE、臉書、KakaoTalk、Telegram 回你。機器人部署在你自己的 Cloudflare，一個平台一個。' }));
        const guide = createElement('a', 'text-blue-600 underline', { textContent: '程式碼與部署步驟' });
        Object.assign(guide, { href: CODE_URL, target: '_blank', rel: 'noopener noreferrer' });
        intro.appendChild(guide);
        main.appendChild(intro);

        for (const link of links) {
            const card = createElement('div', 'p-4 bg-white rounded-xl flex flex-col gap-2');
            const name = characters.find(c => c.id === link.characterId)?.name || '?';
            card.append(
                createElement('p', 'font-semibold text-sm', { textContent: `${PLATFORM_NAMES[link.platform] || ''} · ${name}` }),
                createElement('p', 'text-xs text-gray-500 break-all', { textContent: link.url }),
            );
            const sync = createElement('button', 'ios-btn', { textContent: '同步' });
            sync.style.cssText = 'background:#059669;color:#fff';
            sync.onclick = () => run(sync, link);
            const del = createElement('button', 'ios-btn', { textContent: '刪除' });
            del.style.cssText = 'background:#E5E5EA;color:#111827';
            del.onclick = async () => { links = links.filter(l => l !== link); await SettingsDB.set(KEY, links); draw(); };
            card.append(sync, del);
            main.appendChild(card);
        }

        const form = createElement('div', 'p-4 bg-white rounded-xl flex flex-col gap-2');
        const input = (type, placeholder) => Object.assign(createElement('input', 'w-full px-3 py-2 border rounded-lg'), { type, placeholder });
        const select = (list, empty) => {
            const s = createElement('select', 'w-full px-3 py-2 border rounded-lg');
            if (empty) s.appendChild(new Option(empty, ''));
            list.forEach(x => s.appendChild(new Option(x.name, x.id)));
            return s;
        };
        const url = input('url', '機器人網址 https://…workers.dev');
        const key = input('password', '密碼（部署時設的 ACCESS_KEY）');
        const character = select(characters);
        const user = select(users, '不帶面具');
        const add = createElement('button', 'ios-btn', { textContent: '新增並同步' });
        add.style.cssText = 'background:#059669;color:#fff';
        add.onclick = () => {
            const link = { url: url.value.trim().replace(/\/+$/, ''), key: key.value.trim(), characterId: character.value, userId: user.value, since: 0 };
            if (!link.url.startsWith('https://') || !link.key || !link.characterId) return createToast('網址、密碼、角色都要填', 'error');
            run(add, link, true);
        };
        form.append(url, key, character, user, add);
        main.appendChild(form);
    };

    async function run(button, link, isNew = false) {
        button.disabled = true;
        try {
            const r = await syncBridge(link);
            if (isNew) links = [...links.filter(l => l.url !== link.url), link];
            await SettingsDB.set(KEY, links);
            createToast(`已同步：世界書 ${r.entries} 條、記憶 ${r.memories} 條，取回 ${r.pulled} 則對話`, 'success');
            draw();
        } catch (error) {
            await SettingsDB.set(KEY, links); // 已經拉回來的位置要記住，免得重複
            createToast('同步失敗：' + error.message, 'error');
            button.disabled = false;
        }
    }

    draw();
    return { element: container, cleanup: null };
}

export default {
    id: 'chat-bridge-settings',
    name: '聊天橋接',
    icon: 'forum',
    routes: [{ path: '/settings/chat-bridge', render }],
    navItem: null,
};
