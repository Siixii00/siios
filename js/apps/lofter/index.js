import Router from '../../router.js';
import { createElement, createIcon, createToast, createEmptyState } from '../../components.js';
import { SettingsDB, CharactersDB, UsersDB } from '../../db.js';
import APIClient from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { SELF, selfUserId, selfPairRule, usablePairs, makeNpcCp, npcPairs, npcPairOf, npcPairRule, npcInfo } from '../../core/fanfic-pairing.js';
import { loadNpcs, renderNpcManager } from '../../core/fanfic-npc-ui.js';
import { shareFanficToCharacter } from '../../core/fanfic-share.js';
import { startCoRead, stopCoRead } from '../../core/co-read.js';

const STORAGE_KEYS = {
    cp_follow: 'lofter_cp_follow',
    follow_posts: 'lofter_follow_posts',
    idea_selection: 'lofter_idea_selection',
    selected_cp: 'lofter_selected_cp',
    content_rating: 'lofter_content_rating',
    content_length: 'lofter_content_length',
    bookmarks: 'lofter_bookmarks',
    cp_bodytypes: 'lofter_cp_bodytypes',
    generated_posts: 'lofter_generated_posts'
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

let currentPage = 'home';
let currentTab = 'recommend';
let postData = { recommend: [], follow: [], latest: [] };
let characters = [];

function escapeHTML(str = '') {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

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

async function loadGeneratedPosts() {
    const data = await getStorageItem(STORAGE_KEYS.generated_posts);
    return Array.isArray(data) ? data : [];
}

async function saveGeneratedPost(post) {
    const posts = await loadGeneratedPosts();
    posts.unshift(post);
    await setStorageItem(STORAGE_KEYS.generated_posts, posts.slice(0, 50));
}

async function loadCharacters() {
    characters = await CharactersDB.getAll();
    return characters;
}

async function renderLofterApp() {
    await loadCharacters();
    const generatedPosts = await loadGeneratedPosts();
    postData.recommend = [...generatedPosts];
    postData.follow = [...generatedPosts];

    const container = createElement('div', 'lofter-app');
    
    const header = createHeader();
    container.appendChild(header);
    
    const main = createElement('main', 'lofter-content');
    main.appendChild(createHomePage());
    main.appendChild(createDiscoverPage());
    main.appendChild(createLikesPage());
    main.appendChild(createFollowPage());
    main.appendChild(createProfilePage());
    container.appendChild(main);
    
    const nav = createBottomNav();
    container.appendChild(nav);
    
    bindEvents(container);
    
    return { element: container, cleanup: stopCoRead };
}

function createHeader() {
    const header = createElement('header', 'lofter-topbar');
    
    const backBtn = createElement('button', 'icon-btn', {
        onClick: () => Router.back()
    });
    backBtn.appendChild(createIcon('chevron_left', 'text-white'));
    header.appendChild(backBtn);
    
    const brand = createElement('div', 'brand');
    const logoMark = createElement('span', 'logo-mark', { textContent: 'L' });
    const logoText = createElement('span', 'logo-text', { textContent: 'LOFTER' });
    brand.appendChild(logoMark);
    brand.appendChild(logoText);
    header.appendChild(brand);
    
    const publishBtn = createElement('button', 'publish-btn', {
        textContent: '發佈',
        onClick: handlePublish
    });
    header.appendChild(publishBtn);
    
    return header;
}

function createHomePage() {
    const page = createElement('section', 'page page-home is-active');
    page.dataset.page = 'home';
    
    const tabStrip = createElement('div', 'tab-strip');
    const tabList = createElement('div', 'tab-list');
    
    ['recommend', 'follow', 'latest'].forEach(tab => {
        const btn = createElement('button', `tab-btn ${tab === 'recommend' ? 'active' : ''}`, {
            textContent: tab === 'recommend' ? '推薦' : tab === 'follow' ? '關注' : '最新',
            dataTab: tab,
            onClick: () => switchTab(tab, page)
        });
        tabList.appendChild(btn);
    });
    
    tabStrip.appendChild(tabList);
    
    const viewToggle = createElement('button', 'view-toggle', {
        textContent: '瀑布流',
        onClick: () => toggleView(page)
    });
    tabStrip.appendChild(viewToggle);
    page.appendChild(tabStrip);
    
    const feed = createElement('section', 'feed');
    feed.id = 'lofter-feed';
    page.appendChild(feed);
    
    renderFeed(feed);
    
    return page;
}

function createDiscoverPage() {
    const page = createElement('section', 'page page-discover');
    page.dataset.page = 'discover';
    
    const grid = createElement('section', 'discover-grid');
    
    grid.appendChild(createWorldBookCard());
    grid.appendChild(createCpSetupCard());
    grid.appendChild(createIdeaCard());
    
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
        onClick: () => switchPage('idea')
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
    
    const header = createElement('header', 'discover-header');
    header.appendChild(createElement('h2', '', { textContent: '追蹤' }));
    page.appendChild(header);
    
    const feed = createElement('section', 'feed');
    feed.id = 'follow-feed';
    page.appendChild(feed);
    
    renderFollowFeed(feed);
    
    return page;
}

function createProfilePage() {
    const page = createElement('section', 'page page-profile');
    page.dataset.page = 'profile';
    
    const card = createElement('article', 'post-card');
    const postHead = createElement('header', 'post-head');
    postHead.appendChild(createElement('div', 'avatar'));
    
    const info = createElement('div', '');
    info.appendChild(createElement('div', 'author', { textContent: '霧夜寫手' }));
    info.appendChild(createElement('div', 'meta', { textContent: 'ID：sx-0413' }));
    postHead.appendChild(info);
    card.appendChild(postHead);
    
    card.appendChild(createElement('p', 'post-text', { textContent: '偏好：長篇連載 · 角色獨白 · AU' }));
    page.appendChild(card);
    
    return page;
}

function createBottomNav() {
    const nav = createElement('nav', 'bottom-nav');
    
    const items = [
        { page: 'home', icon: 'home', label: '首頁' },
        { page: 'discover', icon: 'explore', label: '發現' },
        { page: 'likes', icon: 'favorite', label: '喜歡' },
        { page: 'follow', icon: 'star', label: '追蹤' },
        { page: 'profile', icon: 'person', label: '我的' }
    ];
    
    items.forEach(item => {
        const btn = createElement('button', `nav-item ${item.page === 'home' ? 'active' : ''}`, {
            onClick: () => switchPage(item.page)
        });
        btn.appendChild(createIcon(item.icon, ''));
        btn.appendChild(createElement('span', '', { textContent: item.label }));
        nav.appendChild(btn);
    });
    
    return nav;
}

function switchPage(pageName) {
    currentPage = pageName;
    const container = document.querySelector('.lofter-app');
    if (!container) return;
    
    container.querySelectorAll('.page').forEach(page => {
        page.classList.toggle('is-active', page.dataset.page === pageName);
    });
    
    container.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    const activeNav = container.querySelector(`.nav-item:nth-child(${['home', 'discover', 'likes', 'follow', 'profile'].indexOf(pageName) + 1})`);
    if (activeNav) activeNav.classList.add('active');
}

function switchTab(tab, page) {
    currentTab = tab;
    const tabList = page.querySelector('.tab-list');
    if (!tabList) return;
    
    tabList.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    
    const feed = page.querySelector('#lofter-feed');
    if (feed) renderFeed(feed);
}

function toggleView(page) {
    const feed = page.querySelector('#lofter-feed');
    if (!feed) return;
    feed.classList.toggle('waterfall');
}

async function renderFeed(feed) {
    if (!feed) return;
    
    const posts = postData[currentTab] || [];
    
    if (posts.length === 0) {
        feed.innerHTML = '';
        const empty = createEmptyState('article', '尚無文章', '點右上角「發佈」，選好 CP 後按「生成同人文」，文章就會出現在這裡');
        feed.appendChild(empty);
        return;
    }
    
    feed.innerHTML = '';
    posts.forEach((post, index) => {
        const card = createPostCard(post, index);
        feed.appendChild(card);
    });
}

function createPostCard(post, index) {
    const card = createElement('article', 'post-card post-card-compact');
    card.dataset.index = index;
    
    const header = createElement('div', 'post-card-header', {
        onClick: () => card.classList.toggle('is-expanded')
    });
    header.appendChild(createElement('h2', 'post-title', { textContent: post.title }));
    header.appendChild(createElement('p', 'post-summary', { textContent: post.summary || post.text?.slice(0, 100) }));
    
    const meta = createElement('div', 'post-card-meta');
    meta.appendChild(createElement('span', 'post-author', { textContent: post.author }));
    meta.appendChild(createElement('span', 'post-time', { textContent: post.time }));
    header.appendChild(meta);
    
    card.appendChild(header);
    
    const content = createElement('div', 'post-card-content');
    const body = createElement('div', 'post-full-content', { textContent: post.fullContent || post.text });
    // 陪讀的入口要在文章前面：放在底下的按鈕列的話，得先捲到文末才按得到，那時已經讀完了
    const readBtn = createElement('button', 'action', {
        textContent: '👀 陪我讀',
        onClick: () => startCoRead({ platform: 'lofter', title: post.title, author: post.author, getText: () => post.fullContent || post.text, textEl: body, host: card })
    });
    readBtn.style.cssText = 'padding:0 14px;margin-bottom:10px';
    content.append(readBtn, body);
    
    const tags = createElement('div', 'post-tags');
    (post.tags || []).forEach(tag => {
        tags.appendChild(createElement('span', 'post-tag', { textContent: tag }));
    });
    content.appendChild(tags);
    
    const actions = createElement('footer', 'post-actions');
    actions.appendChild(createElement('button', 'action', { textContent: '♥ ' + (post.likes || 0) }));
    actions.appendChild(createElement('button', 'action', { textContent: '💬 ' + (post.comments || 0) }));
    actions.appendChild(createElement('button', 'action', {
        textContent: '📨 分享給角色',
        onClick: () => shareFanficToCharacter({ title: post.title, author: post.author, source: 'LOFTER', text: post.fullContent || post.text })
    }));
    actions.appendChild(createElement('button', 'action', {
        textContent: '🔖 書籤',
        onClick: async () => {
            await saveBookmark(post);
            createToast('已加入書籤');
        }
    }));
    content.appendChild(actions);
    
    card.appendChild(content);
    return card;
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

async function renderFollowFeed(feed) {
    if (!feed) return;
    
    const followPosts = await getStorageItem(STORAGE_KEYS.follow_posts) || [];
    
    if (followPosts.length === 0) {
        feed.innerHTML = '';
        const empty = createEmptyState('star', '尚未追蹤任何文章', '在文章中點擊「追蹤」按鈕即可追蹤');
        feed.appendChild(empty);
        return;
    }
    
    feed.innerHTML = '';
    followPosts.forEach((post, index) => {
        const card = createPostCard(post, index);
        feed.appendChild(card);
    });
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

async function handlePublish() {
    const selectedCp = await getStorageItem(STORAGE_KEYS.selected_cp) || [];
    if (selectedCp.length === 0) {
        createToast('請先選擇要生成的 CP');
        switchPage('likes');
        return;
    }
    await handleGenerate();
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

    if (selectedWorldSettings.length > 0) {
        prompt += '世界觀設定：\n';
        selectedWorldSettings.forEach(ws => {
            prompt += `- ${ws.title}：${ws.desc}\n`;
        });
        prompt += '\n';
    }
    
    if (selectedInteractions.length > 0) {
        prompt += '互動梗：\n';
        selectedInteractions.forEach(inter => {
            prompt += `- ${inter.title}：${inter.desc}\n`;
        });
        prompt += '\n';
    }
    
    const lengthMap = { short: '短篇（約500-1000字）', medium: '長篇（約2000-3000字）', series: '連載風格（開放式結局）' };
    prompt += `文章長度：${lengthMap[length] || '長篇（約2000-3000字）'}\n\n`;
    
    if (rating === 'r18') {
        prompt += '內容分級：R18 成人向（可包含成人內容）\n\n';
    } else {
        prompt += '內容分級：一般向（適合所有年齡層）\n\n';
    }
    
    prompt += '請以流暢的中文撰寫，包含完整的劇情發展、角色互動和情感描寫。注意保持角色性格的一致性。';
    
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
                messages: messages,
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
        const generatedContent = data.choices?.[0]?.message?.content || '';
        
        if (!generatedContent) {
            throw new Error('無法生成內容');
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
            generatedAt: Date.now()
        };
        
        await saveGeneratedPost(post);
        postData.recommend.unshift(post);
        postData.follow.unshift(post);
        
        if (char) await saveInteractionMemory({
            characterId: char.id,
            sourceApp: 'lofter',
            sourceType: 'interaction',
            sourceSubtype: 'social',
            content: `標題：${title}\n${summary}`,
            importance: 0.5
        });
        
        const feed = document.getElementById('lofter-feed');
        if (feed) renderFeed(feed);
        
        createToast('同人文生成完成');
        switchPage('home');
        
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

async function saveBookmark(post) {
    const bookmarks = await getStorageItem(STORAGE_KEYS.bookmarks) || [];
    bookmarks.unshift({ ...post, bookmarkedAt: Date.now() });
    await setStorageItem(STORAGE_KEYS.bookmarks, bookmarks.slice(0, 100));
}

function bindEvents(container) {
    container.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => {
            const pageIndex = Array.from(container.querySelectorAll('.nav-item')).indexOf(item);
            const pages = ['home', 'discover', 'likes', 'follow', 'profile'];
            if (pages[pageIndex]) switchPage(pages[pageIndex]);
        });
    });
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
