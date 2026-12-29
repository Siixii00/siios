import Router from '../../router.js';
import { withReplyLanguage } from '../../core/i18n.js';
import { createElement, createIcon, createToast, createEmptyState } from '../../components.js';
import { SettingsDB, CharactersDB, UsersDB } from '../../db.js';
import APIClient from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { SELF, selfUserId, selfPairRule, usablePairs, makeNpcCp, npcPairs, npcPairOf, npcPairRule, npcInfo } from '../../core/fanfic-pairing.js';
import { loadNpcs, renderNpcManager } from '../../core/fanfic-npc-ui.js';
import { shareFanficToCharacter } from '../../core/fanfic-share.js';
import { startCoRead, stopCoRead } from '../../core/co-read.js';
import { filterPosts, togglePost, hasPost, likeState, sortLatest, coverTone, pairCharacterName } from './feed.js';
import { STORY_FORMAT, storyFrom, pickedSettings } from './story.js';
import { contentOf } from '../../core/api-response.js';

// 以前生成的文章可能把思考過程一起存了下來：顯示時拿掉，資料庫裡的原文不動
const bodyOf = post => { const raw = post.fullContent || post.text || ''; return storyFrom(raw) || raw; };

const STORAGE_KEYS = {
    cp_follow: 'lofter_cp_follow',
    follow_posts: 'lofter_follow_posts',
    idea_selection: 'lofter_idea_selection',
    selected_cp: 'lofter_selected_cp',
    content_rating: 'lofter_content_rating',
    content_length: 'lofter_content_length',
    bookmarks: 'lofter_bookmarks',
    cp_bodytypes: 'lofter_cp_bodytypes',
    generated_posts: 'lofter_generated_posts',
    coread: 'lofter_coread_mode'
};

const AUTHOR_NAMES = [
    '夜貓子', '路人甲', '匿名用戶', '潛水員', '路人乙',
    '小透明', '吃瓜群眾', '佛系青年', '鹹魚一條', '摸魚達人',
    '社畜日常', '打工人', '搬磚人', '碼農一號', '設計師阿'
];

const worldSettings = [
    { title: 'ABO 設定', desc: 'Alpha/Beta/Omega 三種第二性別，基於信息素與生理本能的階級社會。', tags: ['#ABO', '#世界觀'] },
    { title: '哨兵嚮導', desc: '感官極端敏銳的哨兵與精神力量強大的嚮導。', tags: ['#哨兵嚮導', '#世界觀'] },
    { title: '哈利波特', desc: '隱藏在現代倫敦之下的魔法世界。', tags: ['#HP', '#魔法校園'] },
    { title: '日式高中校園', desc: '青春曖昧的校園生活。', tags: ['#校園', '#青春'] },
    { title: '辦公室職場', desc: '權力等級與禁止戀愛的辦公室。', tags: ['#職場', '#辦公室'] }
];

const interactionTropes = [
    { title: '重逢', desc: '多年後再次相遇，彼此都變了卻又沒變。', tags: ['#重逢', '#情感'] },
    { title: '誤會解開', desc: '一直以來的誤會終於解開，但似乎太遲了。', tags: ['#誤會', '#虐心'] },
    { title: '告白', desc: '終於鼓起勇氣說出心意。', tags: ['#告白', '#甜'] },
    { title: '契約關係', desc: '因利益被迫假扮情侶或夫妻。', tags: ['#假戲真做', '#契約'] },
    { title: '死對頭', desc: '雙方處於完全對立的立場。', tags: ['#宿敵', '#對立'] },
    { title: '身體互換', desc: '因意外或詛咒交換靈魂/身體。', tags: ['#身體互換', '#靈魂'] }
];

// 版面照 LOFTER App 的習慣：頂部文字分頁、雙欄瀑布卡片、點開看全文、底部中間「＋」寫文
const PAGES = ['home', 'discover', 'likes', 'follow', 'profile'];
const PAGE_TITLES = { discover: '發現', likes: '寫一篇', follow: '追蹤', profile: '我的' };
const HOME_TABS = [['follow', '關注'], ['recommend', '推薦'], ['latest', '最新']];

let currentTab = 'recommend';
let searchText = '';
let characters = [];
let appEl = null;

function getRandomAuthorName() {
    return AUTHOR_NAMES[Math.floor(Math.random() * AUTHOR_NAMES.length)];
}

async function getStorageItem(key) {
    const value = await SettingsDB.get(key);
    return value !== undefined ? value : null;
}

async function setStorageItem(key, value) {
    await SettingsDB.set(key, value);
}

async function loadList(key) {
    const data = await getStorageItem(key);
    return Array.isArray(data) ? data : [];
}

const loadGeneratedPosts = () => loadList(STORAGE_KEYS.generated_posts);

async function saveGeneratedPost(post) {
    const posts = await loadGeneratedPosts();
    posts.unshift(post);
    await setStorageItem(STORAGE_KEYS.generated_posts, posts.slice(0, 50));
}

// 同一篇可能同時在推薦、追蹤、收藏三份清單裡，愛心要一起改
async function updateStored(id, patch) {
    for (const key of [STORAGE_KEYS.generated_posts, STORAGE_KEYS.follow_posts, STORAGE_KEYS.bookmarks]) {
        const list = await loadList(key);
        if (list.some(p => p.id === id)) await setStorageItem(key, list.map(p => (p.id === id ? { ...p, ...patch } : p)));
    }
}

async function loadCharacters() {
    characters = await CharactersDB.getAll();
    return characters;
}

async function renderLofterApp() {
    await loadCharacters();
    currentTab = 'recommend';
    searchText = '';

    const container = createElement('div', 'lofter-app');
    appEl = container;

    container.appendChild(createHeader());

    const main = createElement('main', 'lofter-content');
    main.appendChild(createHomePage());
    main.appendChild(createDiscoverPage());
    main.appendChild(createLikesPage());
    main.appendChild(createFollowPage());
    main.appendChild(await createProfilePage());
    container.appendChild(main);

    container.appendChild(createBottomNav());
    await refreshFeeds();

    return { element: container, cleanup: () => { stopCoRead(); appEl = null; } };
}

function createHeader() {
    const header = createElement('header', 'lofter-topbar');

    const backBtn = createElement('button', 'icon-btn', { onClick: () => Router.back(), 'aria-label': '返回' });
    backBtn.appendChild(createIcon('chevron_left'));
    header.appendChild(backBtn);

    const tabList = createElement('div', 'tab-list');
    HOME_TABS.forEach(([tab, label]) => {
        tabList.appendChild(createElement('button', `tab-btn ${tab === 'recommend' ? 'active' : ''}`, {
            textContent: label,
            dataTab: tab,
            onClick: () => switchTab(tab)
        }));
    });
    header.appendChild(tabList);
    header.appendChild(createElement('h1', 'lf-page-title', { hidden: true }));

    const viewToggle = createElement('button', 'icon-btn view-toggle', { onClick: toggleView, 'aria-label': '切換單欄／雙欄' });
    viewToggle.appendChild(createIcon('view_agenda'));
    header.appendChild(viewToggle);

    return header;
}

function createHomePage() {
    const page = createElement('section', 'page page-home is-active');
    page.dataset.page = 'home';

    const search = createElement('label', 'lf-search');
    search.appendChild(createIcon('search'));
    search.appendChild(createElement('input', '', {
        type: 'search',
        placeholder: '搜尋標題、CP、標籤',
        'aria-label': '搜尋文章',
        onInput: e => { searchText = e.target.value; refreshFeeds(); }
    }));
    page.appendChild(search);

    const feed = createElement('section', 'feed waterfall');
    feed.id = 'lofter-feed';
    page.appendChild(feed);

    return page;
}

function createDiscoverPage() {
    const page = createElement('section', 'page page-discover');
    page.dataset.page = 'discover';

    const grid = createElement('section', 'discover-grid');

    grid.appendChild(createCpSetupCard());
    grid.appendChild(createIdeaCard());
    grid.appendChild(createWorldBookCard());

    page.appendChild(grid);
    return page;
}

function createWorldBookCard() {
    const card = createElement('article', 'discover-card');
    card.appendChild(createElement('h3', '', { textContent: '世界書管理' }));
    card.appendChild(createElement('p', '', { textContent: '分類主題與時間線，集中管理角色、地點與事件條目。' }));

    const list = createElement('div', 'worldbook-list');
    list.id = 'lofter-worldbook-list';
    card.appendChild(list);

    const btn = createElement('button', 'discover-action', {
        textContent: '開啟世界書',
        onClick: () => Router.navigate('/world-info')
    });
    card.appendChild(btn);

    return card;
}

function createCpSetupCard() {
    const card = createElement('article', 'discover-card');
    card.appendChild(createElement('h3', '', { textContent: '正在關注的CP' }));
    card.appendChild(createElement('p', '', { textContent: '「角色 × 我」選一個角色就好；也可以在下面自訂 NPC，配成一對單純嗑 CP。' }));

    const form = createElement('div', 'cp-form');

    const charSelect = createElement('select', '');
    charSelect.id = 'lofter-cp-char';
    charSelect.appendChild(createElement('option', '', { value: '', textContent: '選擇角色' }));
    characters.forEach(c => {
        charSelect.appendChild(createElement('option', '', { value: c.name, textContent: c.name }));
    });
    form.appendChild(createLabel('角色 × 我', charSelect));

    const addBtn = createElement('button', 'discover-action', {
        textContent: '加入關注',
        onClick: handleAddCp
    });
    form.appendChild(addBtn);

    // 自訂 NPC × NPC：單純嗑 CP，不接角色、不聊天
    form.appendChild(createElement('div', 'cp-npc-title', { textContent: '自訂 NPC × NPC（不會用到你的角色）' }));
    const npcBox = createElement('div', '');
    const npcA = createElement('select', '');
    const npcB = createElement('select', '');
    const fillNpcSelects = async list => {
        const npcs = list || await loadNpcs();
        for (const sel of [npcA, npcB]) {
            const keep = sel.value;
            sel.replaceChildren(createElement('option', '', { value: '', textContent: '選擇 NPC' }), ...npcs.map(n => createElement('option', '', { value: n.id, textContent: n.name })));
            sel.value = npcs.some(n => n.id === keep) ? keep : '';
        }
    };
    renderNpcManager(npcBox, { onChange: fillNpcSelects });
    fillNpcSelects();
    form.appendChild(npcBox);
    form.appendChild(createLabel('NPC A', npcA));
    form.appendChild(createLabel('NPC B', npcB));
    form.appendChild(createElement('button', 'discover-action', { textContent: '加入關注', onClick: () => handleAddNpcCp(npcA, npcB) }));

    const cpList = createElement('div', 'cp-list');
    cpList.id = 'lofter-cp-list';
    renderCpListElement(cpList);
    form.appendChild(cpList);

    card.appendChild(form);
    return card;
}

function createIdeaCard() {
    const card = createElement('article', 'discover-card');
    card.appendChild(createElement('h3', '', { textContent: '梗集便利貼' }));
    card.appendChild(createElement('p', '', { textContent: '快速收錄「如果…」的靈感。' }));

    const btn = createElement('button', 'discover-action', {
        textContent: '進入梗集',
        onClick: () => switchPage('likes')
    });
    card.appendChild(btn);

    return card;
}

function createLabel(text, input) {
    const label = createElement('label', 'cp-field');
    label.appendChild(createElement('span', '', { textContent: text }));
    label.appendChild(input);
    return label;
}

function createLikesPage() {
    const page = createElement('section', 'page page-likes');
    page.dataset.page = 'likes';

    const panel = createElement('section', 'likes-panel');

    panel.appendChild(createCpSelectSection());
    panel.appendChild(createContentSettings());

    const worldSection = createElement('section', 'trope-section');
    worldSection.appendChild(createElement('h3', 'trope-section-title', { textContent: '世界觀設定' }));
    const worldGrid = createElement('section', 'idea-grid');
    worldGrid.id = 'worldsetting-grid';
    renderIdeaGrid(worldGrid, worldSettings);
    worldSection.appendChild(worldGrid);
    panel.appendChild(worldSection);

    const interactionSection = createElement('section', 'trope-section');
    interactionSection.appendChild(createElement('h3', 'trope-section-title', { textContent: '互動梗' }));
    const interactionGrid = createElement('section', 'idea-grid');
    interactionGrid.id = 'interaction-grid';
    renderIdeaGrid(interactionGrid, interactionTropes);
    interactionSection.appendChild(interactionGrid);
    panel.appendChild(interactionSection);

    page.appendChild(panel);
    return page;
}

function createCpSelectSection() {
    const section = createElement('div', '');

    const cpList = createElement('div', 'cp-checkbox-list');
    cpList.id = 'lofter-cp-checkbox-list';
    renderCpCheckboxList(cpList);

    const label = createLabel('選擇 CP', cpList);
    section.appendChild(label);

    return section;
}

function createContentSettings() {
    const container = createElement('div', '');

    const ratingLabel = createElement('label', 'cp-field');
    ratingLabel.appendChild(createElement('span', '', { textContent: '內容分級' }));
    const ratingBtns = createElement('div', 'rating-buttons');
    ['general', 'r18'].forEach(rating => {
        const btn = createElement('button', `rating-btn ${rating === 'general' ? 'active' : ''}`, {
            textContent: rating === 'general' ? '一般向' : 'R18 成人向',
            dataRating: rating,
            onClick: (e) => {
                ratingBtns.querySelectorAll('.rating-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                setStorageItem(STORAGE_KEYS.content_rating, rating);
            }
        });
        ratingBtns.appendChild(btn);
    });
    ratingLabel.appendChild(ratingBtns);
    container.appendChild(ratingLabel);

    const lengthLabel = createElement('label', 'cp-field');
    lengthLabel.appendChild(createElement('span', '', { textContent: '文章長度' }));
    const lengthBtns = createElement('div', 'length-buttons');
    [{ key: 'short', text: '短篇' }, { key: 'medium', text: '長篇' }, { key: 'series', text: '連載' }].forEach(item => {
        const btn = createElement('button', `length-btn ${item.key === 'medium' ? 'active' : ''}`, {
            textContent: item.text,
            dataLength: item.key,
            onClick: (e) => {
                lengthBtns.querySelectorAll('.length-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                setStorageItem(STORAGE_KEYS.content_length, item.key);
            }
        });
        lengthBtns.appendChild(btn);
    });
    lengthLabel.appendChild(lengthBtns);
    container.appendChild(lengthLabel);

    // 按鈕要顯示上次存的選擇：畫面寫「一般向」、實際卻照存著的 R18 生成會很意外
    Promise.all([getStorageItem(STORAGE_KEYS.content_rating), getStorageItem(STORAGE_KEYS.content_length)]).then(([rating, length]) => {
        if (rating) ratingBtns.querySelectorAll('.rating-btn').forEach(b => b.classList.toggle('active', b.dataset.rating === rating));
        if (length) lengthBtns.querySelectorAll('.length-btn').forEach(b => b.classList.toggle('active', b.dataset.length === length));
    });

    const generateBtn = createElement('button', 'idea-primary', {
        textContent: '生成同人文',
        onClick: handleGenerate
    });
    container.appendChild(generateBtn);

    return container;
}

function createFollowPage() {
    const page = createElement('section', 'page page-follow');
    page.dataset.page = 'follow';

    const feed = createElement('section', 'feed waterfall');
    feed.id = 'follow-feed';
    page.appendChild(feed);

    return page;
}

async function createProfilePage() {
    const page = createElement('section', 'page page-profile');
    page.dataset.page = 'profile';

    const name = (await UsersDB.getAll())[0]?.name || '我';
    const head = createElement('header', 'lf-profile');
    head.appendChild(avatar(name, 'big'));
    head.appendChild(createElement('div', 'lf-profile-name', { textContent: name }));
    const stats = createElement('div', 'lf-stats');
    [['posts', '文章'], ['followed', '追蹤'], ['saved', '收藏']].forEach(([key, label]) => {
        const item = createElement('div', '');
        item.appendChild(createElement('b', '', { textContent: '0', dataStat: key }));
        item.appendChild(createElement('span', '', { textContent: label }));
        stats.appendChild(item);
    });
    head.appendChild(stats);
    page.appendChild(head);

    page.appendChild(createElement('h3', 'trope-section-title', { textContent: '我的收藏' }));
    const feed = createElement('section', 'feed waterfall');
    feed.id = 'bookmark-feed';
    page.appendChild(feed);

    return page;
}

function createBottomNav() {
    const nav = createElement('nav', 'bottom-nav');

    const items = [
        { page: 'home', icon: 'home', label: '首頁' },
        { page: 'discover', icon: 'explore', label: '發現' },
        { page: 'likes', icon: 'add', label: '寫一篇' },
        { page: 'follow', icon: 'star', label: '追蹤' },
        { page: 'profile', icon: 'person', label: '我的' }
    ];

    items.forEach(item => {
        const plus = item.page === 'likes';
        const btn = createElement('button', `nav-item${plus ? ' nav-plus' : ''}${item.page === 'home' ? ' active' : ''}`, {
            onClick: () => switchPage(item.page),
            dataNav: item.page,
            'aria-label': item.label
        });
        btn.appendChild(createIcon(item.icon));
        if (!plus) btn.appendChild(createElement('span', '', { textContent: item.label }));
        nav.appendChild(btn);
    });

    return nav;
}

function switchPage(pageName) {
    const container = appEl;
    if (!container || !PAGES.includes(pageName)) return;

    container.querySelectorAll('.page').forEach(page => {
        page.classList.toggle('is-active', page.dataset.page === pageName);
    });
    container.querySelectorAll('.nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.nav === pageName);
    });

    const home = pageName === 'home';
    container.querySelector('.tab-list').hidden = !home;
    container.querySelector('.view-toggle').style.visibility = home ? '' : 'hidden';
    const title = container.querySelector('.lf-page-title');
    title.hidden = home;
    title.textContent = PAGE_TITLES[pageName] || '';
    container.querySelector('.lofter-content').scrollTop = 0;
}

function switchTab(tab) {
    currentTab = tab;
    appEl?.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    refreshFeeds();
}

function toggleView() {
    const feed = appEl?.querySelector('#lofter-feed');
    if (!feed) return;
    feed.classList.toggle('waterfall');
    appEl.querySelector('.view-toggle span').textContent = feed.classList.contains('waterfall') ? 'view_agenda' : 'grid_view';
}

function renderFeed(feed, posts, empty) {
    if (!feed) return;
    feed.replaceChildren();
    if (!posts.length) { feed.appendChild(createEmptyState(...empty)); return; }
    posts.forEach(post => feed.appendChild(createPostCard(post)));
}

async function refreshFeeds() {
    const root = appEl;
    if (!root) return;
    const [generated, followed, saved] = await Promise.all([loadGeneratedPosts(), loadList(STORAGE_KEYS.follow_posts), loadList(STORAGE_KEYS.bookmarks)]);

    const source = currentTab === 'follow' ? followed : currentTab === 'latest' ? sortLatest(generated) : generated;
    const followEmpty = ['star', '還沒有追蹤的文章', '打開文章按右上角的「追蹤」'];
    const homeEmpty = searchText.trim() ? ['search', '找不到符合的文章', '換個關鍵字試試']
        : currentTab === 'follow' ? followEmpty
        : ['article', '尚無文章', '按下面的「＋」，選好 CP 後按「生成同人文」'];

    renderFeed(root.querySelector('#lofter-feed'), filterPosts(source, searchText), homeEmpty);
    renderFeed(root.querySelector('#follow-feed'), followed, followEmpty);
    renderFeed(root.querySelector('#bookmark-feed'), saved, ['bookmark', '還沒有收藏', '打開文章按下面的書籤']);

    const counts = { posts: generated.length, followed: followed.length, saved: saved.length };
    root.querySelectorAll('[data-stat]').forEach(el => { el.textContent = counts[el.dataset.stat]; });
}

function avatar(name, size = '') {
    return createElement('span', `lf-avatar ${size}`.trim(), { textContent: [...String(name || '?')][0] });
}

function createPostCard(post) {
    const open = () => openReader(post);
    const card = createElement('article', 'lf-card', {
        tabindex: '0',
        role: 'button',
        onClick: open,
        onKeydown: e => { if (e.key === 'Enter') open(); }
    });

    const cover = createElement('div', `lf-cover tone-${coverTone(post)}`);
    cover.appendChild(createElement('p', '', { textContent: bodyOf(post).replace(/[#*>]/g, '').trim().slice(0, 90) }));
    card.appendChild(cover);
    card.appendChild(createElement('h2', 'lf-title', { textContent: post.title }));

    const meta = createElement('div', 'lf-meta');
    meta.appendChild(avatar(post.author));
    meta.appendChild(createElement('span', 'lf-author', { textContent: post.author }));
    const heart = createElement('span', `lf-heart${post.liked ? ' on' : ''}`);
    heart.append(createIcon('favorite', '', !!post.liked), createElement('span', '', { textContent: String(post.likes || 0) }));
    meta.appendChild(heart);
    card.appendChild(meta);

    return card;
}

function closeReader() {
    stopCoRead();
    appEl?.querySelector('.lf-reader')?.remove();
}

function iconButton(icon, label, onClick, className = 'icon-btn') {
    const btn = createElement('button', className, { onClick, 'aria-label': label });
    btn.appendChild(createIcon(icon));
    return btn;
}

// 全螢幕閱讀頁：上面作者列、中間全文、下面陪讀／愛心／收藏
async function openReader(post) {
    closeReader();
    const root = appEl;
    if (!root) return;
    const [followed, saved, coread] = await Promise.all([loadList(STORAGE_KEYS.follow_posts), loadList(STORAGE_KEYS.bookmarks), getStorageItem(STORAGE_KEYS.coread)]);
    if (appEl !== root) return; // 讀資料的時候已經離開了

    const reader = createElement('section', 'lf-reader');
    const text = bodyOf(post);

    const head = createElement('header', 'lf-reader-head');
    head.appendChild(iconButton('chevron_left', '回到列表', () => { closeReader(); refreshFeeds(); }));
    head.appendChild(avatar(post.author));
    head.appendChild(createElement('span', 'lf-author', { textContent: post.author }));
    const followBtn = createElement('button', 'lf-follow');
    const paintFollow = on => { followBtn.textContent = on ? '已追蹤' : '追蹤'; followBtn.classList.toggle('on', on); };
    paintFollow(hasPost(followed, post));
    followBtn.onclick = async () => {
        const next = togglePost(await loadList(STORAGE_KEYS.follow_posts), post);
        await setStorageItem(STORAGE_KEYS.follow_posts, next.slice(0, 100));
        paintFollow(hasPost(next, post));
    };
    head.appendChild(followBtn);
    head.appendChild(iconButton('send', '分享給角色', () => shareFanficToCharacter({ title: post.title, author: post.author, source: 'LOFTER', text })));
    reader.appendChild(head);

    const scroll = createElement('div', 'lf-reader-body');
    scroll.dataset.readViewport = '1'; // 陪讀算「讀到哪」用這個框的底，不是整個畫面
    scroll.appendChild(createElement('h1', 'lf-reader-title', { textContent: post.title }));
    const tags = createElement('div', 'post-tags');
    (post.tags || []).forEach(tag => tags.appendChild(createElement('span', 'post-tag', { textContent: tag })));
    scroll.appendChild(tags);
    const body = createElement('div', 'post-full-content', { textContent: text });
    scroll.appendChild(body);
    scroll.appendChild(createElement('div', 'lf-reader-end', { textContent: `${post.time || ''}　AI 生成的虛構內容` }));
    reader.appendChild(scroll);

    const startRead = open => startCoRead({
        platform: 'lofter', title: post.title, author: post.author, getText: () => text, textEl: body, host: reader, open,
        characterId: post.npc ? '' : post.characterId || characters.find(c => c.name === pairCharacterName(post))?.id || ''
    });

    const bar = createElement('footer', 'lf-reader-bar');
    let reading = !!coread;
    const readBtn = createElement('button', 'lf-coread');
    const paintRead = () => { readBtn.textContent = reading ? '👀 陪讀中（按一下關閉）' : '👀 陪讀模式'; readBtn.classList.toggle('on', reading); };
    paintRead();
    readBtn.onclick = async () => {
        reading = !reading;
        paintRead();
        await setStorageItem(STORAGE_KEYS.coread, reading);
        if (reading) await startRead(true); else stopCoRead();
    };
    bar.appendChild(readBtn);

    const likeBtn = createElement('button', 'lf-like');
    const paintLike = () => {
        likeBtn.classList.toggle('on', !!post.liked);
        likeBtn.replaceChildren(createIcon('favorite', '', !!post.liked), createElement('span', '', { textContent: String(post.likes || 0) }));
        likeBtn.setAttribute('aria-label', post.liked ? '取消愛心' : '愛心');
    };
    paintLike();
    likeBtn.onclick = async () => {
        Object.assign(post, likeState(post));
        paintLike();
        await updateStored(post.id, { liked: post.liked, likes: post.likes });
    };
    bar.appendChild(likeBtn);

    const markBtn = createElement('button', 'lf-like');
    const paintMark = on => {
        markBtn.classList.toggle('on', on);
        markBtn.replaceChildren(createIcon('bookmark', '', on), createElement('span', '', { textContent: on ? '已收藏' : '收藏' }));
    };
    paintMark(hasPost(saved, post));
    markBtn.onclick = async () => {
        const next = togglePost(await loadList(STORAGE_KEYS.bookmarks), { ...post, bookmarkedAt: Date.now() });
        await setStorageItem(STORAGE_KEYS.bookmarks, next.slice(0, 100));
        paintMark(hasPost(next, post));
        createToast(hasPost(next, post) ? '已加入收藏' : '已取消收藏');
    };
    bar.appendChild(markBtn);
    reader.appendChild(bar);

    root.appendChild(reader);
    // 陪讀模式開著：每篇打開就帶上陪讀按鈕（視窗收著，不擋文章；按「開始一起讀」才會呼叫 AI）
    if (reading) await startRead(false);
}

function renderIdeaGrid(grid, items) {
    grid.innerHTML = '';
    items.forEach((item, index) => {
        const card = createElement('article', 'idea-card', {
            onClick: () => card.classList.toggle('selected')
        });
        card.dataset.index = index;
        card.appendChild(createElement('h3', '', { textContent: item.title }));
        card.appendChild(createElement('p', '', { textContent: item.desc }));

        const tags = createElement('div', 'idea-tags');
        item.tags.forEach(tag => {
            tags.appendChild(createElement('span', 'idea-tag', { textContent: tag }));
        });
        card.appendChild(tags);

        grid.appendChild(card);
    });
}

async function renderCpCheckboxList(container) {
    const cpList = usablePairs(await getStorageItem(STORAGE_KEYS.cp_follow));

    if (cpList.length === 0) {
        container.innerHTML = '';
        container.appendChild(createElement('div', 'cp-empty', { textContent: '尚未設定關注 CP' }));
        return;
    }

    const selectedCp = await getStorageItem(STORAGE_KEYS.selected_cp) || [];
    const selectedSet = new Set(selectedCp);

    container.innerHTML = '';
    cpList.forEach((item, index) => {
        const cpName = `${item.top} × ${item.bottom}`;
        const isSelected = selectedSet.has(cpName);

        const itemDiv = createElement('div', `cp-checkbox-item ${isSelected ? 'selected' : ''}`);
        itemDiv.dataset.cp = cpName;

        const checkbox = createElement('input', '');
        checkbox.type = 'radio'; // 一篇只寫一對
        checkbox.name = 'lofter-cp';
        checkbox.id = `cp-${index}`;
        checkbox.checked = isSelected;
        checkbox.addEventListener('change', () => saveCpSelection(container));

        const label = createElement('label', '');
        label.htmlFor = checkbox.id;
        label.textContent = cpName;

        itemDiv.appendChild(checkbox);
        itemDiv.appendChild(label);
        container.appendChild(itemDiv);
    });
}

async function saveCpSelection(container) {
    const selected = [];
    container.querySelectorAll('input[type="radio"]:checked').forEach(cb => {
        const item = cb.closest('.cp-checkbox-item');
        if (item?.dataset?.cp) selected.push(item.dataset.cp);
    });
    await setStorageItem(STORAGE_KEYS.selected_cp, selected);
}

async function handleAddCp() {
    const charSelect = document.getElementById('lofter-cp-char');

    if (!charSelect?.value) {
        createToast('請選擇角色');
        return;
    }

    const cpList = await getStorageItem(STORAGE_KEYS.cp_follow) || [];
    cpList.unshift({ top: charSelect.value, bottom: SELF });
    await setStorageItem(STORAGE_KEYS.cp_follow, cpList);

    charSelect.value = '';

    const cpListEl = document.getElementById('lofter-cp-list');
    if (cpListEl) renderCpListElement(cpListEl);

    const cpCheckboxList = document.getElementById('lofter-cp-checkbox-list');
    if (cpCheckboxList) renderCpCheckboxList(cpCheckboxList);

    createToast('已加入關注');
}

async function handleAddNpcCp(selA, selB) {
    if (!selA.value || !selB.value) { createToast('請選兩位 NPC'); return; }
    if (selA.value === selB.value) { createToast('要選兩位不同的 NPC'); return; }
    const pair = npcPairOf(await loadNpcs(), [selA.value, selB.value]);
    if (!pair) { createToast('找不到這兩位 NPC，請重新選'); return; }
    const cp = makeNpcCp(...pair);
    const cpList = await getStorageItem(STORAGE_KEYS.cp_follow) || [];
    if (npcPairs(cpList).some(x => x.top === cp.top && x.bottom === cp.bottom)) { createToast('已經關注這一對了'); return; }
    cpList.unshift(cp);
    await setStorageItem(STORAGE_KEYS.cp_follow, cpList);
    selA.value = '';
    selB.value = '';
    const cpListEl = document.getElementById('lofter-cp-list');
    if (cpListEl) renderCpListElement(cpListEl);
    const cpCheckboxList = document.getElementById('lofter-cp-checkbox-list');
    if (cpCheckboxList) renderCpCheckboxList(cpCheckboxList);
    createToast('已加入關注');
}

async function renderCpListElement(container) {
    const stored = await getStorageItem(STORAGE_KEYS.cp_follow) || [];
    const cpList = usablePairs(stored);

    container.innerHTML = '';
    if (cpList.length === 0) {
        container.appendChild(createElement('div', 'cp-item', { textContent: '尚未設定關注 CP' }));
        return;
    }

    cpList.forEach(item => {
        const itemDiv = createElement('div', 'cp-item');
        itemDiv.appendChild(createElement('span', '', { textContent: `${item.top} × ${item.bottom}` }));

        const removeBtn = createElement('button', '', {
            textContent: '移除',
            onClick: async () => {
                await setStorageItem(STORAGE_KEYS.cp_follow, stored.filter(cp => cp !== item));
                renderCpListElement(container);
                const checkboxList = document.getElementById('lofter-cp-checkbox-list');
                if (checkboxList) renderCpCheckboxList(checkboxList);
            }
        });
        itemDiv.appendChild(removeBtn);
        container.appendChild(itemDiv);
    });
}

async function handleGenerate() {
    const selectedCp = await getStorageItem(STORAGE_KEYS.selected_cp) || [];
    const cp = usablePairs(await getStorageItem(STORAGE_KEYS.cp_follow))
        .find(item => selectedCp.includes(`${item.top} × ${item.bottom}`));
    if (!cp) {
        createToast('請先選擇 CP');
        return;
    }
    const cpName = `${cp.top} × ${cp.bottom}`;
    const char = cp.npc ? null : characters.find(c => c.name === cp.top);
    if (!cp.npc && !char) {
        createToast(`找不到角色「${cp.top}」，請重新加入關注`);
        return;
    }

    const worldGrid = document.getElementById('worldsetting-grid');
    const interactionGrid = document.getElementById('interaction-grid');

    const selectedWorldSettings = [];
    worldGrid?.querySelectorAll('.idea-card.selected').forEach(card => {
        const index = parseInt(card.dataset.index);
        if (worldSettings[index]) selectedWorldSettings.push(worldSettings[index]);
    });

    const selectedInteractions = [];
    interactionGrid?.querySelectorAll('.idea-card.selected').forEach(card => {
        const index = parseInt(card.dataset.index);
        if (interactionTropes[index]) selectedInteractions.push(interactionTropes[index]);
    });

    const rating = await getStorageItem(STORAGE_KEYS.content_rating) || 'general';
    const length = await getStorageItem(STORAGE_KEYS.content_length) || 'medium';

    createToast('正在生成同人文...');

    const settings = await APIClient.getSettings();

    if (!settings.api_url || !settings.api_key) {
        createToast('請先設定 API URL 和 API Key');
        return;
    }

    // 自訂 NPC × NPC：不帶任何角色或面具的設定，也不寫進角色的記憶
    const context = cp.npc ? {} : await buildAppContext({ characterId: char.id, userId: selfUserId(char, await UsersDB.getAll()) });

    let prompt = '請根據以下設定生成一篇同人文：\n\n';

    prompt += `CP 配對：\n- ${cpName}\n\n${cp.npc ? npcPairRule(cp.a, cp.b) : selfPairRule(char.name, context.user?.name)}\n\n`;

    if (cp.npc && npcInfo(cp.a, cp.b)) {
        prompt += `角色設定：\n${npcInfo(cp.a, cp.b)}\n\n`;
    }

    if (!cp.npc && char.personality) {
        prompt += `角色性格設定：\n${char.name}：${char.personality}\n\n`;
    }

    const lengthMap = { short: '短篇（約500-1000字）', medium: '長篇（約2000-3000字）', series: '連載風格（開放式結局）' };
    prompt += `文章長度：${lengthMap[length] || '長篇（約2000-3000字）'}\n\n`;

    if (rating === 'r18') {
        prompt += '內容分級：R18 成人向（可包含成人內容）\n\n';
    } else {
        prompt += '內容分級：一般向（適合所有年齡層）\n\n';
    }

    // 放在最後面：模型對越後面的要求越照做
    prompt += pickedSettings(selectedWorldSettings, selectedInteractions);

    prompt += '請以流暢的中文撰寫，包含完整的劇情發展、角色互動和情感描寫。角色和使用者的性格、身分、說話方式照上面的設定寫，不要自行改寫。\n\n';
    prompt += STORY_FORMAT;

    const messages = [];

    if (context.systemPrompt) {
        messages.push({ role: 'system', content: context.systemPrompt });
    }

    messages.push({ role: 'user', content: prompt });

    try {
        const response = await fetch(`${settings.api_url}/v1/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${settings.api_key}`
            },
            body: JSON.stringify({
                model: settings.model || 'gpt-3.5-turbo',
                messages: withReplyLanguage(messages),
                temperature: settings.temperature || 0.8,
                top_p: settings.top_p || 1.0,
                stream: false
            })
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.error?.message || `API 錯誤: ${response.status}`);
        }

        const data = await response.json();
        const reply = contentOf(data.choices?.[0]);
        const generatedContent = storyFrom(reply);

        if (!generatedContent) {
            throw new Error(reply ? '模型只輸出了思考過程、沒有正式回覆，請重新生成' : '無法生成內容');
        }

        const summary = generatedContent.slice(0, 150) + '...';
        const title = selectedInteractions.length > 0
            ? `${cpName} - ${selectedInteractions[0].title}`
            : `${cpName} - 同人文`;

        const allTags = [cpName, '#同人文', '#AI生成'];
        selectedWorldSettings.forEach(ws => allTags.push(...ws.tags));
        selectedInteractions.forEach(inter => allTags.push(...inter.tags));

        const post = {
            id: Date.now().toString(),
            title: title,
            author: getRandomAuthorName(),
            category: '同人文',
            text: summary,
            fullContent: generatedContent,
            summary: summary,
            tags: allTags,
            time: '剛剛',
            likes: 0,
            comments: 0,
            isR18: rating === 'r18',
            contentLength: length,
            generatedAt: Date.now(),
            characterId: char?.id || '', // 陪讀時預選這位角色
            npc: !!cp.npc
        };

        await saveGeneratedPost(post);

        if (char) await saveInteractionMemory({
            characterId: char.id,
            sourceApp: 'lofter',
            sourceType: 'interaction',
            sourceSubtype: 'social',
            content: `標題：${title}\n${summary}`,
            importance: 0.5
        });

        createToast('同人文生成完成');
        switchPage('home');
        switchTab('recommend');

    } catch (error) {
        if (window.showError) {
            window.showError({
                title: 'Lofter 同人文生成失敗',
                message: error.message || '未知錯誤',
                details: error.stack || ''
            });
        } else {
            createToast('生成失敗: ' + (error.message || '未知錯誤'));
        }
    }
}

export default {
    id: 'lofter',
    name: 'LOFTER',
    icon: 'article',
    routes: [
        { path: '/lofter', render: renderLofterApp }
    ],
    navItem: {
        label: 'LOFTER',
        icon: 'article',
        path: '/lofter',
        showInNav: true,
        order: 17
    },
    stylesPath: 'js/apps/lofter/style.css'
};
