import Router from '../../router.js';
import { withReplyLanguage } from '../../core/i18n.js';
import { createElement, createIcon, createToast, createKakaoBottomSheet } from '../../components.js';
import { SettingsDB, CharactersDB } from '../../db.js';
import { rememberActivity } from '../../core/activity-memory.js';
import APIClient from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { getBalance, charge, formatMoney, WalletError } from '../../core/wallet.js';
import { addOrder, newOrderId } from '../../core/orders.js';
import { askConfirm, askForm } from '../../core/dialogs.js';
import { shareCardToCharacter } from '../../core/fanfic-share.js';
import { burst } from '../../core/motion.js';
import { compressImage } from '../../utils/image.js';

const STORAGE_KEYS = {
    stories: 'instagram_stories',
    posts: 'instagram_posts',
    userPosts: 'instagram_user_posts',
    saved: 'instagram_saved',
    memories: 'instagram_memories',
    reels: 'instagram_reels'
};

let storiesData = [
    { id: 'story-1', name: 'sunny._.lia', avatar: 'https://images.unsplash.com/photo-1503023345310-bd7c1de61c7d?auto=format&fit=crop&w=200&q=60' },
    { id: 'story-2', name: 'studiochoco', avatar: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=200&q=60' },
    { id: 'story-3', name: 'coffee.ca', avatar: 'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?auto=format&fit=crop&w=200&q=60' },
    { id: 'story-4', name: 'voyager', avatar: 'https://images.unsplash.com/photo-1459257868276-5e65389e2722?auto=format&fit=crop&w=200&q=60' }
];

let postsData = [
    { id: 'post-1', user: 'circularstudio', location: 'Kyoto, Japan', avatar: 'https://images.unsplash.com/photo-1544723795-3fb6469f5b39?auto=format&fit=crop&w=200&q=60', image: 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=800&q=60', liked: false, likes: 1287, caption: 'Color grading session with gradient murals. #art #studio', time: '1 小時前' },
    { id: 'post-2', user: 'neon.night', location: 'Shibuya', avatar: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=200&q=60', image: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=800&q=60', liked: true, likes: 40211, caption: '雨後的霓虹總是讓人重啟靈感。', time: '4 小時前' },
    { id: 'post-3', user: 'nomad.eats', location: 'Lisbon', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=60', image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=60', liked: false, likes: 987, caption: '橄欖油、海鹽與太陽的味道。', time: '昨天' }
];

let isGeneratingPosts = false;
let isGeneratingStories = false;
let isGeneratingReels = false;

async function getFromSettings(key, fallback = null) {
    const value = await SettingsDB.get(key);
    return value !== undefined ? value : fallback;
}

async function setToSettings(key, value) {
    await SettingsDB.set(key, value);
}

async function getPostMemories() {
    const raw = await getFromSettings(STORAGE_KEYS.memories, '[]');
    try {
        return JSON.parse(raw);
    } catch {
        return [];
    }
}

async function savePostMemories(memories) {
    const trimmed = memories.length > 500 ? memories.slice(-500) : memories;
    await setToSettings(STORAGE_KEYS.memories, JSON.stringify(trimmed));
}

async function addPostMemory(post) {
    if (post.isUserPost) return;
    const memories = await getPostMemories();
    if (memories.find(m => m.id === post.id)) return;
    const date = new Date(post.timestamp || Date.now());
    const dateStr = `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
    memories.push({ id: post.id, user: post.user, caption: post.caption, date: dateStr, timestamp: post.timestamp });
    await savePostMemories(memories);
}

async function getSavedPosts() {
    const raw = await getFromSettings(STORAGE_KEYS.saved, '[]');
    try {
        return JSON.parse(raw);
    } catch {
        return [];
    }
}

async function saveSavedPosts(savedIds) {
    await setToSettings(STORAGE_KEYS.saved, JSON.stringify(savedIds));
}

async function getUserPosts() {
    const raw = await getFromSettings(STORAGE_KEYS.userPosts, '[]');
    try {
        return JSON.parse(raw);
    } catch {
        return [];
    }
}

async function saveUserPosts(posts) {
    posts.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    await setToSettings(STORAGE_KEYS.userPosts, JSON.stringify(posts));
}

async function getStoredPosts() {
    const raw = await getFromSettings(STORAGE_KEYS.posts, '[]');
    try {
        return JSON.parse(raw);
    } catch {
        return [];
    }
}

async function saveStoredPosts(posts) {
    const savedIds = new Set(await getSavedPosts());
    const userIds = new Set((await getUserPosts()).map(p => p.id));
    const preservedIds = new Set([...savedIds, ...userIds]);
    const toRemove = posts.filter(p => !preservedIds.has(p.id));
    for (const post of toRemove) await addPostMemory(post);
    const preservedPosts = posts.filter(p => preservedIds.has(p.id));
    const regularPosts = posts.filter(p => !preservedIds.has(p.id));
    const trimmedRegular = regularPosts.slice(0, 50);
    const finalPosts = [...preservedPosts, ...trimmedRegular];
    finalPosts.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    await setToSettings(STORAGE_KEYS.posts, JSON.stringify(finalPosts));
}

async function getIgStories() {
    const raw = await getFromSettings(STORAGE_KEYS.stories, '[]');
    try {
        return JSON.parse(raw);
    } catch {
        return [];
    }
}

async function saveIgStory(story) {
    const stories = await getIgStories();
    stories.unshift({ ...story, id: `ig-story-${Date.now()}`, createdAt: Date.now() });
    const trimmed = stories.slice(0, 20);
    await setToSettings(STORAGE_KEYS.stories, JSON.stringify(trimmed));
}

// 「你的限動」：從手機選一張照片，縮小後存成一則限動（圓圈裡顯示這張照片）
async function addOwnStory(container) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const avatar = await compressImage(file, 300);
        if (!avatar) { createToast('讀不到這張圖片', 'error'); return; }
        await saveIgStory({ name: 'User', content: '', avatar });
        await renderStories(container);
        createToast('已新增限動');
    };
    input.click();
}

async function addIgStory(authorName, content) {
    const story = { name: authorName, content: content, avatar: '' };
    const characters = await CharactersDB.getAll();
    const charData = characters.find(c => c.name === authorName);
    if (charData && charData.avatar) story.avatar = charData.avatar;
    await saveIgStory(story);
}



async function buildInstagramContext() {
    const characters = await CharactersDB.getAll();
    const char = characters.length > 0 ? characters[0] : null;
    let context = '# 使用者設定\n名稱: User\n';
    if (char) {
        context += `\n# 角色設定\n名稱: ${char.name}\n`;
        if (char.personality) context += `性格: ${char.personality}\n`;
        if (char.description) context += `背景: ${char.description}\n`;
    }
    return { context, character: char };
}

async function callAPIWithMessages(systemPrompt, userPrompt, temperature = 0.85) {
    const settings = await APIClient.getSettings();
    if (!settings.api_url || !settings.api_key) {
        throw new Error('尚未設定 API');
    }
    const messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
    ];
    const response = await fetch(`${settings.api_url}/v1/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${settings.api_key}`
        },
        body: JSON.stringify({
            model: settings.model || 'gpt-3.5-turbo',
            messages: withReplyLanguage(messages),
            temperature: temperature,
            top_p: settings.top_p || 1.0,
            frequency_penalty: settings.frequency_penalty || 0,
            presence_penalty: settings.presence_penalty || 0
        })
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `API 錯誤 (${response.status})`);
    }
    const data = await response.json();
    return data.choices?.[0]?.message?.content || '';
}

function getSelectedCharacterId(container) {
    const selector = container.querySelector('#character-selector');
    return selector ? selector.value : null;
}

async function generateAIPosts(container) {
    if (isGeneratingPosts) { createToast('正在生成中，請稍候...'); return; }
    isGeneratingPosts = true;
    const generateBtn = container.querySelector('#ai-generate-posts-btn');
    if (generateBtn) { generateBtn.disabled = true; generateBtn.textContent = '生成中...'; }
    try {
        const characterId = getSelectedCharacterId(container);
        const context = await buildAppContext({ characterId });
        const systemPrompt = context.systemPrompt || '你是一位專業的社群媒體內容創作者，擅長根據角色設定和使用者背景創作符合人物性格的 Instagram 貼文。請使用繁體中文撰寫。輸出格式為 JSON: {"posts": [{"user": "用戶名", "location": "地點", "caption": "貼文說明", "likes": 隨機讚數}]}';
        const prompt = `${context.systemPrompt}\n\n請生成 3 則 Instagram 貼文，要求：\n1. 符合角色性格和使用者設定\n2. 每則貼文說明 30-100 字\n3. 可以包含適當的表情符號和標籤\n\n只輸出 JSON：{"posts":[{"user":"帳號","location":"地點","caption":"貼文說明","likes":數字}]}`;
        const result = await callAPIWithMessages(systemPrompt, prompt, 0.85);
        let parsed = null;
        try { parsed = JSON.parse(result); } catch (e) { const match = result.match(/\{[\s\S]*\}/); if (match) parsed = JSON.parse(match[0]); }
        const posts = Array.isArray(parsed && parsed.posts) ? parsed.posts : [];
        const storedPosts = await getStoredPosts();
        posts.forEach((post, index) => {
            if (post.caption) {
                const newPost = {
                    id: `ai-post-${Date.now()}-${index}`,
                    user: post.user || 'User',
                    location: post.location || '',
                    avatar: 'https://images.unsplash.com/photo-1544723795-3fb6469f5b39?auto=format&fit=crop&w=200&q=60',
                    image: 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=800&q=60',
                    liked: false,
                    likes: post.likes || Math.floor(Math.random() * 5000),
                    caption: post.caption,
                    time: '剛剛',
                    timestamp: Date.now(),
                    isUserPost: post.user === 'User'
                };
                storedPosts.unshift(newPost);
            }
        });
        await saveStoredPosts(storedPosts);
        if (posts.length > 0) { await renderFeed(container); } else { createToast('生成失敗，請稍後重試'); }
    } catch (err) { createToast(`生成失敗: ${err.message}`); } finally {
        isGeneratingPosts = false;
        if (generateBtn) { generateBtn.disabled = false; generateBtn.textContent = 'AI 生成貼文'; }
    }
}

async function generateAIStories(container) {
    if (isGeneratingStories) { createToast('正在生成中，請稍候...'); return; }
    isGeneratingStories = true;
    const generateBtn = container.querySelector('#ai-generate-story-btn');
    if (generateBtn) { generateBtn.disabled = true; generateBtn.textContent = '生成中...'; }
    try {
        const characterId = getSelectedCharacterId(container);
        const context = await buildAppContext({ characterId });
        const characters = await CharactersDB.getAll();
        const authors = ['User'].concat(characters.slice(0, 1).map(c => c.name));
        const systemPrompt = context.systemPrompt || '你是一位專業的社群媒體內容創作者，擅長創作 Instagram 限時動態。請使用繁體中文撰寫。輸出格式為 JSON: {"stories": [{"author": "作者名", "content": "限動內容"}]}';
        const prompt = `${context.systemPrompt}\n\n請為以下作者各生成 1 則限時動態：${authors.join('、')}\n\n要求：\n1. 符合各角色性格和設定\n2. 簡短有趣、生活化\n3. 20-50 字\n\n只輸出 JSON：{"stories":[{"author":"作者名","content":"限動內容"}]}（author 要用上面列的名字）`;
        const result = await callAPIWithMessages(systemPrompt, prompt, 0.85);
        let parsed = null;
        try { parsed = JSON.parse(result); } catch (e) { const match = result.match(/\{[\s\S]*\}/); if (match) parsed = JSON.parse(match[0]); }
        const stories = Array.isArray(parsed && parsed.stories) ? parsed.stories : [];
        for (const story of stories) { if (story.author && story.content) await addIgStory(story.author, story.content); }
        if (stories.length > 0) { await renderStories(container); } else { createToast('生成失敗，請稍後重試'); }
    } catch (err) { createToast(`生成失敗: ${err.message}`); } finally {
        isGeneratingStories = false;
        if (generateBtn) { generateBtn.disabled = false; generateBtn.textContent = 'AI 生成限動'; }
    }
}

function formatLikes(num) {
    if (num >= 10000) return `${(num / 1000).toFixed(1)}k`;
    return num.toLocaleString('zh-TW');
}

async function renderStories(container) {
    const storiesTrack = container.querySelector('#stories-track');
    if (!storiesTrack) return;
    storiesTrack.innerHTML = '';
    const igStories = await getIgStories();
    igStories.forEach((story) => {
        const button = createElement('button', 'story');
        if (story.avatar) {
            button.innerHTML = `<div class="avatar"><img src="${story.avatar}" alt="${story.name} story"></div><span>${story.name}</span>`;
        } else {
            button.innerHTML = `<div class="avatar" style="background: linear-gradient(135deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888);"></div><span>${story.name}</span>`;
        }
        button.addEventListener('click', () => button.classList.add('seen'));
        storiesTrack.appendChild(button);
    });
    storiesData.forEach((story) => {
        const button = createElement('button', 'story');
        button.innerHTML = `<div class="avatar"><img src="${story.avatar}" alt="${story.name} story"></div><span>${story.name}</span>`;
        button.addEventListener('click', () => button.classList.add('seen'));
        storiesTrack.appendChild(button);
    });
}

async function removePost(postId) {
    await saveUserPosts((await getUserPosts()).filter(p => p.id !== postId));
    await setToSettings(STORAGE_KEYS.posts, JSON.stringify((await getStoredPosts()).filter(p => p.id !== postId)));
    await saveSavedPosts((await getSavedPosts()).filter(id => id !== postId));
}

function showPostMenu(article, post) {
    createKakaoBottomSheet([
        {
            icon: 'content_copy',
            label: '複製貼文文字',
            onSelect: async () => {
                try { await navigator.clipboard.writeText(post.caption || ''); createToast('已複製'); }
                catch { createToast('無法複製，請手動選取文字', 'error'); }
            }
        },
        {
            icon: 'delete',
            label: '刪除這則貼文',
            onSelect: async () => {
                if (!await askConfirm('刪除這則貼文？', { confirmLabel: '刪除' })) return;
                await removePost(post.id);
                article.remove();
            }
        }
    ], { title: '更多選項' }).open();
}

function createPostElement(post) {
    const article = createElement('article', 'post');
    article.dataset.postId = post.id;
    article.innerHTML = `
        <div class="post-header">
            <div class="post-user">
                <div class="avatar-ring"><img src="${post.avatar}" alt="${post.user}"></div>
                <div>
                    <strong>${post.user}</strong>
                    <div class="post-meta">${post.location}</div>
                </div>
            </div>
            <button class="icon-btn post-more-btn" aria-label="更多選項"><i class="fa-solid fa-ellipsis"></i></button>
        </div>
        <div class="post-image">
            <img src="${post.image}" alt="${post.user} post">
            <i class="fa-solid fa-heart like-heart"></i>
        </div>
        <div class="post-actions">
            <div>
                <button class="like-btn"><i class="fa${post.liked ? '-solid' : '-regular'} fa-heart"></i></button>
                <button class="comment-btn" aria-label="留言"><i class="fa-regular fa-comment"></i></button>
                <button class="share-btn" aria-label="分享給角色"><i class="fa-regular fa-paper-plane"></i></button>
            </div>
            <button class="bookmark-btn" data-post-id="${post.id}"><i class="fa-regular fa-bookmark"></i></button>
        </div>
        <div class="post-stats"><strong class="likes-count">${formatLikes(post.likes)} 個讚</strong></div>
        <div class="caption"><strong>${post.user}</strong>${post.caption}</div>
        <div class="view-comments">查看全部 37 則留言</div>
        <div class="view-comments">${post.time}</div>
    `;
    bindPostInteractions(article, post);
    return article;
}

async function bindPostInteractions(article, post) {
    const likeBtn = article.querySelector('.like-btn');
    const likesCount = article.querySelector('.likes-count');
    const heartOverlay = article.querySelector('.like-heart');
    const image = article.querySelector('.post-image');
    const bookmarkBtn = article.querySelector('.bookmark-btn');
    article.querySelector('.post-more-btn').addEventListener('click', () => showPostMenu(article, post));
    const updateIcon = () => {
        likeBtn.innerHTML = `<i class="fa${post.liked ? '-solid' : '-regular'} fa-heart"></i>`;
        likeBtn.classList.toggle('active', post.liked);
        likesCount.textContent = `${formatLikes(post.likes)} 個讚`;
    };
    const toggleLike = (triggerOverlay) => {
        post.liked = !post.liked;
        post.likes += post.liked ? 1 : -1;
        updateIcon();
        if (post.liked) { likeBtn.querySelector('i')?.classList.add('motion-pop'); burst(likeBtn); }
        if (triggerOverlay) {
            heartOverlay.classList.remove('active');
            void heartOverlay.offsetWidth;
            heartOverlay.classList.add('active');
        }
    };
    likeBtn.addEventListener('click', () => toggleLike(false));
    image.addEventListener('dblclick', () => {
        if (!post.liked) toggleLike(true);
        else {
            heartOverlay.classList.remove('active');
            void heartOverlay.offsetWidth;
            heartOverlay.classList.add('active');
        }
    });
    bookmarkBtn.addEventListener('click', async () => {
        const savedIds = await getSavedPosts();
        const isSaved = savedIds.includes(post.id);
        if (isSaved) {
            const newSavedIds = savedIds.filter(id => id !== post.id);
            await saveSavedPosts(newSavedIds);
            bookmarkBtn.innerHTML = '<i class="fa-regular fa-bookmark"></i>';
        } else {
            savedIds.push(post.id);
            await saveSavedPosts(savedIds);
            bookmarkBtn.innerHTML = '<i class="fa-solid fa-bookmark"></i>';
        }
    });
    article.querySelector('.share-btn').addEventListener('click', () => {
        const title = `${post.user} 的貼文`;
        shareCardToCharacter({ type: 'card', content: title, meta: { title, desc: post.caption || '', url: '', text: post.caption || '' } });
    });

    const comments = createElement('div', 'post-comments');
    article.querySelector('.view-comments').before(comments);
    const showComment = text => {
        const line = createElement('div', 'caption');
        line.append(createElement('strong', '', { textContent: '我' }), text);
        comments.appendChild(line);
    };
    article.querySelector('.comment-btn').addEventListener('click', async () => {
        const input = await askForm({ title: '留言', fields: [{ key: 'text', label: '想說什麼？', required: true }], submitLabel: '送出' });
        if (!input) return;
        const all = (await SettingsDB.get('instagram_comments')) || {};
        all[post.id] = [...(all[post.id] || []), input.text];
        await SettingsDB.set('instagram_comments', all);
        showComment(input.text);
        rememberActivity({ sourceApp: 'instagram', content: `用戶在 Instagram 回覆了 ${post.user} 的貼文「${String(post.caption || '').slice(0, 40)}」：「${input.text.slice(0, 80)}」`, importance: 0.3 });
    });
    ((await SettingsDB.get('instagram_comments'))?.[post.id] || []).forEach(showComment);
}

async function renderFeed(container) {
    const feedEl = container.querySelector('#feed');
    if (!feedEl) return;
    const userPosts = await getUserPosts();
    const storedPosts = await getStoredPosts();
    const savedIds = new Set(await getSavedPosts());
    let allPosts = userPosts.concat(storedPosts);
    const userIds = new Set(userPosts.map(p => p.id));
    const preservedIds = new Set(Array.from(savedIds).concat(Array.from(userIds)));
    const preservedPosts = allPosts.filter(p => preservedIds.has(p.id));
    const regularPosts = allPosts.filter(p => !preservedIds.has(p.id));
    const displayPosts = preservedPosts.concat(regularPosts.slice(0, 50));
    displayPosts.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    if (displayPosts.length === 0) displayPosts.push.apply(displayPosts, postsData);
    feedEl.innerHTML = '';
    displayPosts.forEach(post => feedEl.appendChild(createPostElement(post)));
}

async function renderTabContent(container, tab) {
    const feed = container.querySelector('#feed');
    const stories = container.querySelector('.stories');
    if (!feed) return;

    // 清空並重置狀態
    feed.innerHTML = '';
    if (stories) stories.style.display = tab === 'home' ? 'flex' : 'none';

    switch (tab) {
        case 'home':
            await renderFeed(container);
            break;
        case 'search':
            renderSearch(feed);
            break;
        case 'profile':
            await renderProfile(feed);
            break;
        case 'reels':
            await renderReels(container, feed);
            break;
        case 'shop':
            await renderShop(feed);
            break;
    }
}

function renderSearch(container) {
    container.innerHTML = `
        <div class="search-container">
            <div class="search-bar">
                <i class="fa-solid fa-magnifying-glass"></i>
                <input type="text" placeholder="搜尋" readonly>
            </div>
            <div class="search-grid">
                ${Array.from({ length: 12 }).map((_, i) => `
                    <div class="grid-item">
                        <img src="https://images.unsplash.com/photo-${1500000000000 + i * 1000}?auto=format&fit=crop&w=300&q=60" alt="search result">
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

async function renderProfile(container) {
    const characters = await CharactersDB.getAll();
    const userPosts = await getUserPosts();
    
    container.innerHTML = `
        <div class="profile-container">
            <header class="profile-header">
                <div class="profile-avatar">
                    <img src="https://images.unsplash.com/photo-1544723795-3fb6469f5b39?auto=format&fit=crop&w=200&q=60" alt="User">
                </div>
                <div class="profile-stats">
                    <div class="stat-item"><strong>${userPosts.length}</strong><span>貼文</span></div>
                    <div class="stat-item"><strong>${Math.floor(Math.random() * 1000)}</strong><span>粉絲</span></div>
                    <div class="stat-item"><strong>${Math.floor(Math.random() * 1000)}</strong><span>追蹤中</span></div>
                </div>
            </header>
            <div class="profile-info">
                <strong>User</strong>
                <p>AI 角色互動平台探索者 🚀</p>
            </div>
            <div class="profile-tabs">
                <button class="active"><i class="fa-solid fa-grid-cells"></i></button>
                <button><i class="fa-solid fa-clapperboard"></i></button>
                <button><i class="fa-regular fa-id-card"></i></button>
            </div>
            <div class="profile-grid">
                ${userPosts.length > 0 ? userPosts.map(post => `
                    <div class="grid-item">
                        <img src="${post.image}" alt="user post">
                    </div>
                `).join('') : '<div class="empty-msg">尚無貼文</div>'}
            </div>
        </div>
    `;
}

// ===== Reels =====
const REEL_GRADIENTS = [
    'linear-gradient(160deg, #833ab4, #fd1d1d 60%, #fcb045)',
    'linear-gradient(160deg, #0f2027, #203a43 55%, #2c5364)',
    'linear-gradient(160deg, #ff9a9e, #fad0c4)',
    'linear-gradient(160deg, #1d976c, #93f9b9)',
    'linear-gradient(160deg, #373b44, #4286f4)'
];
const MAX_REELS = 30;

async function getReels() {
    const list = await getFromSettings(STORAGE_KEYS.reels, []);
    return Array.isArray(list) ? list : [];
}

async function generateAIReels(container, feed) {
    if (isGeneratingReels) { createToast('正在生成中，請稍候...'); return; }
    isGeneratingReels = true;
    const btn = feed.querySelector('.reels-generate');
    if (btn) { btn.disabled = true; btn.textContent = '生成中...'; }
    try {
        const characterId = getSelectedCharacterId(container);
        const context = await buildAppContext({ characterId });
        const systemPrompt = context.systemPrompt || '你是社群媒體短影音創作者。請使用繁體中文。';
        const prompt = `${context.systemPrompt || ''}\n\n請生成 3 則 Instagram Reels 短影音的文案，要求：\n1. 符合角色性格與使用者設定\n2. caption 20-60 字，可含表情符號與標籤\n3. music 為虛構的配樂名稱\n\n只輸出 JSON：{"reels":[{"user":"帳號","caption":"文案","music":"配樂","likes":數字,"comments":數字}]}`;
        const result = await callAPIWithMessages(systemPrompt, prompt, 0.9);
        let parsed = null;
        try { parsed = JSON.parse(result); } catch (e) { const match = result.match(/\{[\s\S]*\}/); if (match) parsed = JSON.parse(match[0]); }
        const fresh = (Array.isArray(parsed && parsed.reels) ? parsed.reels : []).filter(r => r && r.caption).map((r, i) => ({
            id: `reel-${Date.now()}-${i}`,
            user: String(r.user || 'creator').slice(0, 30),
            caption: String(r.caption).slice(0, 200),
            music: String(r.music || '原創音樂').slice(0, 60),
            likes: Math.max(0, parseInt(r.likes, 10) || Math.floor(Math.random() * 9000)),
            comments: Math.max(0, parseInt(r.comments, 10) || Math.floor(Math.random() * 300)),
            liked: false
        }));
        if (fresh.length === 0) throw new Error('模型沒有產生可用的內容，請再試一次');
        await setToSettings(STORAGE_KEYS.reels, fresh.concat(await getReels()).slice(0, MAX_REELS));
        await renderReels(container, feed);
    } catch (err) {
        createToast(`生成失敗: ${err.message}`);
        if (btn) { btn.disabled = false; btn.textContent = 'AI 生成 Reels'; }
    } finally {
        isGeneratingReels = false;
    }
}

async function renderReels(container, feed) {
    const reels = await getReels();
    feed.innerHTML = '';
    const wrap = createElement('div', 'reels-wrap');
    const bar = createElement('div', 'reels-bar');
    const gen = createElement('button', 'reels-generate', { textContent: 'AI 生成 Reels' });
    gen.onclick = () => generateAIReels(container, feed);
    bar.appendChild(gen);
    wrap.appendChild(bar);
    if (reels.length === 0) {
        wrap.appendChild(createElement('div', 'reels-empty', { textContent: '還沒有 Reels，點上方按鈕讓 AI 為你生成' }));
    }
    const list = createElement('div', 'reels-list');
    reels.forEach((reel, i) => {
        const card = createElement('div', 'reel');
        card.style.background = REEL_GRADIENTS[i % REEL_GRADIENTS.length];
        card.innerHTML = '<div class="reel-info"><strong class="reel-user"></strong><p class="reel-caption"></p><span class="reel-music"></span></div><div class="reel-side"></div>';
        card.querySelector('.reel-user').textContent = '@' + reel.user;
        card.querySelector('.reel-caption').textContent = reel.caption;
        card.querySelector('.reel-music').textContent = '🎵 ' + reel.music;
        const side = card.querySelector('.reel-side');
        const like = createElement('button', 'reel-like' + (reel.liked ? ' liked' : ''));
        like.setAttribute('aria-label', '按讚');
        const likeLabel = () => (reel.liked ? '♥ ' : '♡ ') + formatLikes(reel.likes);
        like.textContent = likeLabel();
        like.onclick = async () => {
            reel.liked = !reel.liked;
            reel.likes += reel.liked ? 1 : -1;
            like.classList.toggle('liked', reel.liked);
            like.textContent = likeLabel();
            const all = await getReels();
            const target = all.find(r => r.id === reel.id);
            if (target) { target.liked = reel.liked; target.likes = reel.likes; await setToSettings(STORAGE_KEYS.reels, all); }
        };
        side.append(like, createElement('span', 'reel-comments', { textContent: '💬 ' + formatLikes(reel.comments) }));
        const del = createElement('button', 'reel-del', { textContent: '刪除' });
        del.onclick = async () => {
            await setToSettings(STORAGE_KEYS.reels, (await getReels()).filter(r => r.id !== reel.id));
            await renderReels(container, feed);
        };
        side.appendChild(del);
        list.appendChild(card);
    });
    wrap.appendChild(list);
    feed.appendChild(wrap);
}

// ===== 商店：用「支付」餘額購買，訂單會出現在「購物」app =====
const SHOP_ITEMS = [
    { id: 'ig-s1', name: '手工陶瓷杯', price: 380, image: '☕', seller: 'clay.studio' },
    { id: 'ig-s2', name: '復古底片相機', price: 1450, image: '📷', seller: 'filmroom' },
    { id: 'ig-s3', name: '香氛蠟燭', price: 520, image: '🕯️', seller: 'lumi.home' },
    { id: 'ig-s4', name: '帆布托特包', price: 690, image: '👜', seller: 'canvas.co' },
    { id: 'ig-s5', name: '手繪明信片組', price: 180, image: '💌', seller: 'paper.mood' },
    { id: 'ig-s6', name: '小型盆栽', price: 260, image: '🪴', seller: 'green.corner' }
];

async function buyShopItem(item) {
    const balance = await getBalance();
    if (!await askConfirm(`購買「${item.name}」？價格 ${formatMoney(item.price)}，餘額 ${formatMoney(balance)}`)) return;
    try {
        await charge(item.price, `Instagram 商店：${item.name}`, { category: 'shopping' });
        await addOrder('taobao_orders', { id: newOrderId(), date: Date.now(), total: item.price, items: [{ id: item.id, name: item.name, image: item.image, price: item.price, qty: 1 }] });
        createToast(`已購買「${item.name}」，可到「購物」查看訂單`);
    } catch (e) {
        createToast(e instanceof WalletError ? e.message : '購買失敗', 'error');
    }
}

async function renderShop(feed) {
    feed.innerHTML = '';
    const wrap = createElement('div', 'shop-wrap');
    wrap.appendChild(createElement('div', 'shop-balance', { textContent: '餘額 ' + formatMoney(await getBalance()) }));
    const grid = createElement('div', 'shop-grid');
    SHOP_ITEMS.forEach(item => {
        const card = createElement('div', 'shop-item');
        card.append(
            createElement('div', 'shop-image', { textContent: item.image }),
            createElement('div', 'shop-name', { textContent: item.name }),
            createElement('div', 'shop-seller', { textContent: '@' + item.seller }),
            createElement('div', 'shop-price', { textContent: formatMoney(item.price) })
        );
        const btn = createElement('button', 'shop-buy', { textContent: '購買' });
        btn.onclick = async () => { btn.disabled = true; await buyShopItem(item); renderShop(feed); };
        card.appendChild(btn);
        grid.appendChild(card);
    });
    wrap.appendChild(grid);
    feed.appendChild(wrap);
}

async function renderInstagram(params) {
    const characters = await CharactersDB.getAll();
    const container = createElement('div', 'ig-app');
    container.innerHTML = `
        <header class="ig-header">
            <button class="icon-btn" id="back-btn" aria-label="返回">
                <i class="fa-solid fa-chevron-left"></i>
            </button>
            <h1 class="logo">Instagram</h1>
            <div class="header-actions">
                <select id="character-selector" class="character-select" aria-label="選擇角色">
                    <option value="">選擇角色</option>
                    ${characters.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                </select>
                <button class="icon-btn" id="ai-generate-story-btn" aria-label="生成限動">
                    <i class="fa-solid fa-wand-magic-sparkles"></i>
                </button>
                <button class="icon-btn" id="ai-generate-posts-btn" aria-label="生成貼文">
                    <i class="fa-solid fa-robot"></i>
                </button>
            </div>
        </header>
        <section class="stories" aria-label="Stories">
            <button class="story camera" id="add-story-btn" aria-label="Add Story">
                <div class="avatar">
                    <i class="fa-solid fa-plus"></i>
                </div>
                <span>你的限動</span>
            </button>
            <div class="stories-track" id="stories-track"></div>
        </section>
        <main class="feed" id="feed" aria-live="polite"></main>
        <nav class="bottom-nav" aria-label="主要導覽">
            <button class="nav-btn active" data-tab="home"><i class="fa-solid fa-house"></i></button>
            <button class="nav-btn" data-tab="search"><i class="fa-regular fa-compass"></i></button>
            <button class="nav-btn" data-tab="reels"><i class="fa-solid fa-clapperboard"></i></button>
            <button class="nav-btn" data-tab="shop"><i class="fa-solid fa-bag-shopping"></i></button>
            <button class="nav-btn" data-tab="profile" id="profile-btn">
                <span class="nav-avatar"></span>
            </button>
        </nav>
    `;
    container.querySelector('#back-btn').onclick = () => Router.back();
    container.querySelector('#ai-generate-posts-btn').onclick = () => generateAIPosts(container);
    container.querySelector('#ai-generate-story-btn').onclick = () => generateAIStories(container);
    
    const navButtons = container.querySelectorAll('.bottom-nav .nav-btn');
    navButtons.forEach(btn => {
        btn.addEventListener('click', async () => {
            const tab = btn.dataset.tab;
            navButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            await renderTabContent(container, tab);
        });
    });

    container.querySelector('#add-story-btn').onclick = () => addOwnStory(container);
    await renderStories(container);
    await renderFeed(container);

    return { element: container, cleanup: null };
}

export default {
    id: 'instagram',
    name: 'Instagram',
    icon: 'photo_camera',
    routes: [{ path: '/instagram', render: renderInstagram }],
    navItem: { label: 'Instagram', icon: 'photo_camera', path: '/instagram', showInNav: true, order: 24 },
    stylesPath: 'js/apps/instagram/style.css'
};
