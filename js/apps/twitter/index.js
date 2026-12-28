import Router from '../../router.js';
import { isWorldRoom } from '../../core/chat-rooms.js';
import { withReplyLanguage, weekdayHead } from '../../core/i18n.js';
import { createElement, createIcon, createToast, createEmptyState, createKakaoSideMenu, createKakaoBottomSheet } from '../../components.js';
import { SettingsDB, CharactersDB, UsersDB, ChatsDB, MemoryDB } from '../../db.js';
import { rememberActivity } from '../../core/activity-memory.js';
import APIClient from '../../api.js';
import { extractArray } from '../../core/json-extract.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { burst } from '../../core/motion.js';
import { isAdult, minorSafetyPrompt } from '../../core/age-gate.js';
import { effectiveAccount, scopedKey, accountPrompt, ADULT_ACCOUNT } from './account.js';
import { adultFeaturesOn } from '../../core/edition.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { buildThread, tweetIdOf } from './thread.js';
import { npcAvatarGradient } from './avatar.js';

let userTweets = [];
let npcTweets = [];
let bookmarks = [];
let notifications = [];
let pendingReactions = [];
let activeTab = 'forYou';
let reloadFeed = null; // 動態頁在畫面上時，發文／回覆後用它重畫列表
let storedAccount = 'main'; // 使用者選的帳號（主帳／成年小帳），存在設定裡
let onNotifChange = null; // 動態頁在畫面上時，新通知進來就用它更新鈴鐺上的紅點
let onTweetDeleted = null; // 對話串頁在畫面上時，刪掉推文後用它重畫
let fabMenuOpen = false;
let notificationInterval = null;
let selectedCharacterId = null;
let characters = [];
const followingCache = new Map();

const DEFAULT_AVATAR = 'linear-gradient(135deg, #2d89ef, #8ec5ff)';
const ADULT_AVATAR = 'linear-gradient(135deg, #b5179e, #560bad)';

const BLOCKED_KEYWORDS = [
    'racist', 'racism', 'sexist', 'sexism', 
    'nazi', 'hitler', 'holocaust',
    'terrorist', 'terrorism', 'isis',
    'pedophile', 'pedophilia',
    'suicide', 'kill yourself',
    'hate speech', 'discrimination',
    'kkk', 'white supremacy',
    'genocide', 'ethnic cleansing',
    '人身攻擊', '仇恨言論', '種族歧視',
    '性別歧視', '暴力', '恐怖主義',
    '納粹', '種族滅絕'
];

const SENSITIVE_POLITICS = [
    'election fraud', 'rigged election',
    'conspiracy theory', 'deep state',
    'qanon', 'pizzagate',
    'antifa', 'blm riots',
    'capitol riot', 'insurrection',
    'impeach', 'impeachment',
    'trump 2024', 'biden crime family',
    'fake news', 'mainstream media lies',
    '選舉舞弊', '陰謀論', '政治鬥爭',
    '政變', '煽動', '暴動'
];

function isContentBlocked(title) {
    const titleLower = title.toLowerCase();
    
    for (const keyword of BLOCKED_KEYWORDS) {
        if (titleLower.includes(keyword.toLowerCase())) {
            console.warn(`[Twitter] 阻擋敏感內容: "${title}" (關鍵字: ${keyword})`);
            return true;
        }
    }
    
    for (const keyword of SENSITIVE_POLITICS) {
        if (titleLower.includes(keyword.toLowerCase())) {
            console.warn(`[Twitter] 阻擋政治敏感內容: "${title}" (關鍵字: ${keyword})`);
            return true;
        }
    }
    
    return false;
}

async function fetchRealContentForCategory(category) {
    console.log('[Twitter] 嘗試從快取載入內容，類別:', category);
    
    try {
        const cacheResponse = await fetch('data/twitter_content_cache.json');
        console.log('[Twitter] 快取檔案回應狀態:', cacheResponse.status, cacheResponse.ok);
        
        if (cacheResponse.ok) {
            const cacheData = await cacheResponse.json();
            console.log('[Twitter] 快取載入成功，最後更新:', cacheData.metadata?.last_updated);
            console.log('[Twitter] 快取中的類別:', Object.keys(cacheData.content || {}));
            
            const categoryMap = {
                '科技': 'tech',
                '新聞': 'news',
                '藝術': 'art',
                '科學': 'science',
                '遊戲': 'gaming',
                'AI': 'ai',
                'Steam': 'steam',
                'GitHub': 'github'
            };
            
            const cacheKey = categoryMap[category] || 'tech';
            console.log('[Twitter] 查詢類別:', category, '-> 快取鍵:', cacheKey);
            
            const cachedContent = cacheData.content?.[cacheKey] || [];
            console.log('[Twitter] 找到的內容數量:', cachedContent.length);
            
            if (cachedContent.length > 0) {
                console.log(`[Twitter] ✅ 從快取返回 ${cachedContent.length} 則 ${category} 內容`);
                console.log('[Twitter] 前 3 則內容:', cachedContent.slice(0, 3).map(c => c.title));
                return cachedContent;
            } else {
                console.warn('[Twitter] 快取中該類別無內容');
            }
        } else {
            console.warn('[Twitter] 快取檔案無法載入，狀態:', cacheResponse.status);
        }
    } catch (error) {
        console.error('[Twitter] 快取載入錯誤:', error);
    }
    
    console.log('[Twitter] 執行即時抓取...');
    
    const sources = {
        '科技': 'https://hacker-news.firebaseio.com/v0/topstories.json',
        '新聞': 'https://feeds.bbci.co.uk/news/world/rss.xml',
        '藝術': 'https://www.creativebloq.com/feed',
        '科學': 'https://www.sciencedaily.com/rss/all.xml',
        '遊戲': 'https://www.polygon.com/rss/index.xml',
        'AI': 'https://hacker-news.firebaseio.com/v0/topstories.json',
        'Steam': 'https://store.steampowered.com/feeds/news.xml',
        'GitHub': 'https://github.blog/feed/'
    };
    
    const endpoint = sources[category] || sources['科技'];
    
    try {
        if (endpoint.includes('hacker-news')) {
            const response = await fetch(endpoint);
            const ids = await response.json();
            const topIds = ids.slice(0, 15);
            
            const stories = await Promise.all(
                topIds.map(async id => {
                    const res = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
                    const story = await res.json();
                    return {
                        title: story.title,
                        url: story.url || `https://news.ycombinator.com/item?id=${story.id}`,
                        source: 'Hacker News',
                        score: story.score
                    };
                })
            );
            
            const validStories = stories.filter(s => !isContentBlocked(s.title));
            
            if (category === 'AI') {
                const aiKeywords = [
                    'ai', 'llm', 'gpt', 'machine learning', 'neural', 
                    'chatbot', 'openai', 'claude', 'deep learning',
                    'text to speech', 'tts', 'speech synthesis', 'voice cloning',
                    'stable diffusion', 'midjourney', 'dall-e', 'image generation',
                    'embedding', 'transformer', 'bert', 'diffusion model',
                    'artificial intelligence', 'nlp', 'computer vision',
                    'reinforcement learning', 'gan', 'autoencoder',
                    'langchain', 'hugging face', 'anthropic', 'mistral',
                    'gemini', 'copilot', 'codex', 'whisper',
                    'retro', 'rag', 'fine-tuning', 'prompt engineering',
                    'multimodal', 'vision language model', 'vlm',
                    'voice recognition', 'speech to text', 'stt',
                    'sora', 'runway', 'pika', 'video generation',
                    'musicgen', 'audio generation', 'audiocraft'
                ];
                
                const aiStories = validStories.filter(s => 
                    aiKeywords.some(k => s.title.toLowerCase().includes(k))
                );
                return aiStories.length > 0 ? aiStories : validStories.slice(0, 5);
            }
            
            return validStories.slice(0, 5);
        } else if (endpoint.includes('steampowered.com')) {
            const response = await fetch(endpoint);
            const text = await response.text();
            const items = [];
            
            const matches = text.matchAll(/<item>([\s\S]*?)<\/item>/g);
            let count = 0;
            
            for (const match of matches) {
                if (count >= 7) break;
                
                const itemText = match[1];
                const titleMatch = itemText.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/);
                const linkMatch = itemText.match(/<link>(.*?)<\/link>/);
                
                if (titleMatch && linkMatch) {
                    const title = titleMatch[1].trim();
                    
                    if (!isContentBlocked(title)) {
                        items.push({
                            title: title,
                            url: linkMatch[1].trim(),
                            source: 'Steam News'
                        });
                        count++;
                    }
                }
            }
            
            return items;
        } else {
            const response = await fetch(endpoint);
            const text = await response.text();
            const items = [];
            
            const matches = text.matchAll(/<item>([\s\S]*?)<\/item>/g);
            let count = 0;
            
            for (const match of matches) {
                if (count >= 7) break;
                
                const item = match[1];
                const titleMatch = item.match(/<title>(.*?)<\/title>/);
                const linkMatch = item.match(/<link>(.*?)<\/link>/);
                
                if (titleMatch && linkMatch) {
                    const title = titleMatch[1].trim();
                    
                    if (!isContentBlocked(title)) {
                        items.push({
                            title: title,
                            url: linkMatch[1].trim(),
                            source: category
                        });
                        count++;
                    }
                }
            }
            
            return items;
        }
    } catch (error) {
        console.warn('[Twitter] Content fetch failed:', error);
        return [];
    }
}

function analyzeCharacterInterests(personality) {
    if (!personality) return '科技';
    
    const categories = {
        '科技': ['工程師', '科技', '程式', '電腦', '技術', '開發', 'hacker', 'programmer'],
        '新聞': ['記者', '新聞', '時事', '政治', '社會', '國際'],
        '藝術': ['藝術', '設計', '畫家', '音樂', '創作', '繪畫'],
        '科學': ['科學', '研究', '學者', '實驗', '物理', '化學', '生物'],
        '遊戲': ['遊戲', '玩家', '動漫', 'gamer', 'anime'],
        'AI': ['ai', '機器學習', 'artificial', '智能', 'gpt', 'llm', '語音合成', '影像生成', '模型'],
        'Steam': ['steam', 'steam遊戲', '遊戲'],
        'GitHub': ['github', '開源', 'open source', '程式']
    };
    
    const lower = personality.toLowerCase();
    
    for (const [cat, keywords] of Object.entries(categories)) {
        if (keywords.some(k => lower.includes(k.toLowerCase()))) {
            if (cat === 'Steam' || cat === '遊戲') {
                return '遊戲';
            }
            if (cat === 'AI' || cat === 'GitHub') {
                return 'AI';
            }
            return cat;
        }
    }
    
    return '科技';
}

async function getCharacterContext(characterId) {
    if (!characterId) return null;
    
    if (characterId.startsWith('user_')) {
        const userId = characterId.replace('user_', '');
        return await UsersDB.getById(userId);
    }
    
    if (characterId.startsWith('char_')) {
        const charId = characterId.replace('char_', '');
        return await CharactersDB.getById(charId);
    }
    
    return null;
}

async function inferFollowingFromMemory(selectedCharacterId) {
    const cached = followingCache.get(selectedCharacterId);
    if (cached && Date.now() - cached.timestamp < 5 * 60 * 1000) {
        return cached.following;
    }
    
    const character = await getCharacterContext(selectedCharacterId);
    if (!character) return [];
    
    const allChats = await ChatsDB.getAll();
    const relevantChats = allChats.filter(chat => 
        chat.character_name === character.name && !isWorldRoom(chat)
    );
    
    const allMemories = await MemoryDB.getAll();
    const relevantMemories = allMemories.filter(m => 
        relevantChats.some(chat => chat.id === m.chat_id)
    ).slice(0, 20);
    
    if (relevantMemories.length === 0) {
        const fallback = character?.assigned_chars || [];
        followingCache.set(selectedCharacterId, { 
            following: fallback, 
            timestamp: Date.now() 
        });
        return fallback;
    }
    
    const memoryText = relevantMemories.map(m => 
        `${m.content?.slice(0, 200)}`
    ).join('\n');
    
    const prompt = `分析以下記憶片段，推断這個使用者會追蹤哪些人：

使用者：${character.name || '匿名'}
性格：${character.personality || ''}

記憶片段：
${memoryText}

請输出 3-5 個最適合的追蹤對象名稱，以 JSON 陣列格式：
["角色名稱1", "角色名稱2", ...]`;

    const settings = await SettingsDB.getAll();
    
    if (!settings.api_url || !settings.api_key) {
        const fallback = character?.assigned_chars || [];
        followingCache.set(selectedCharacterId, { 
            following: fallback, 
            timestamp: Date.now() 
        });
        return fallback;
    }
    
    const response = await fetch(`${settings.api_url}/v1/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${settings.api_key}`
        },
        body: JSON.stringify({
            model: settings.model,
            messages: withReplyLanguage([{ role: 'user', content: prompt }]),
            temperature: 0.7
        })
    });
    
    if (!response.ok) {
        console.warn('[Twitter] API error:', response.status);
        return character?.assigned_chars || [];
    }
    
    const data = await response.json();
    let following;
    
    // 模型常用 ``` 圍起來或前後加說明：用寬鬆的方式取出陣列；取不到就用角色原本設定的追蹤對象
    following = extractArray(data.choices?.[0]?.message?.content);
    if (!following.length) following = character?.assigned_chars || [];
    
    followingCache.set(selectedCharacterId, { 
        following, 
        timestamp: Date.now() 
    });
    
    return following;
}

async function generateRecommendedTweets(selectedCharacterId) {
    console.log('[Twitter] generateRecommendedTweets 被調用，角色ID:', selectedCharacterId);
    
    const character = await getCharacterContext(selectedCharacterId);
    console.log('[Twitter] 獲取到的角色:', character);
    
    if (!character) {
        console.warn('[Twitter] 未找到角色，請先選擇角色');
        createToast('請先選擇角色');
        return [];
    }
    
    // 小帳的動態是角色自己的私密推文，不混入公開新聞
    if (currentAccount() === ADULT_ACCOUNT) return await generateAIOnlyTweets(character);

    const interestCategory = analyzeCharacterInterests(character.personality);
    console.log(`[Twitter] 角色 ${character.name} 興趣類別: ${interestCategory}`);
    
    let realContent = await fetchRealContentForCategory(interestCategory);
    console.log('[Twitter] 抓取到的真實內容數量:', realContent.length);
    
    const shouldAddAIContent = Math.random() < 0.3;
    if (shouldAddAIContent && interestCategory !== 'AI') {
        console.log('[Twitter] 加入 AI 相關推薦內容');
        const aiContent = await fetchRealContentForCategory('AI');
        realContent = [...realContent, ...aiContent.slice(0, 2)];
    }
    
    if (realContent.length === 0) {
        console.warn('[Twitter] 無法抓取真實內容，使用 AI 生成');
        return await generateAIOnlyTweets(character);
    }
    
    const settings = await SettingsDB.getAll();
    console.log('[Twitter] API 設定:', { 
        hasApiUrl: !!settings.api_url, 
        hasApiKey: !!settings.api_key,
        model: settings.model 
    });
    
    if (!settings.api_url || !settings.api_key) {
        console.log('[Twitter] ✅ 未設定 API，直接使用真實內容（共', realContent.length, '則）');
        console.log('[Twitter] 內容來源:', realContent.map(c => c.source));
        
        const sourceAuthors = {
            'Hacker News': 'TechNews_Bot',
            'Hacker News AI': 'AI_Weekly',
            'BBC World': 'World_News',
            'Creative Bloq': 'Design_Daily',
            'Science Daily': 'ScienceNow',
            'Polygon': 'GamingHub',
            'Steam News': 'Steam_Updates',
            'GitHub Blog': 'GitHub_Developers'
        };
        
        const tweets = realContent.map(content => {
            const authorName = sourceAuthors[content.source] || 'NewsBot';
            console.log('[Twitter] 內容來源:', content.source, '-> 作者:', authorName);
            return {
                author: authorName,
                content: `${content.title}`,
                stats: { 
                    reply: Math.floor(Math.random() * 50), 
                    retweet: Math.floor(Math.random() * 200), 
                    like: Math.floor(Math.random() * 500) 
                },
                source: content.source,
                url: content.url
            };
        });
        console.log('[Twitter] 生成的推文:', tweets);
        console.log('[Twitter] 推文作者列表:', [...new Set(tweets.map(t => t.author))]);
        return tweets;
    }
    
    const contentDesc = realContent.map((c, i) => `${i + 1}. ${c.title}`).join('\n');
    
    const prompt = `你是角色「${character.name}」，性格：${character.personality}

以下是一些真實的新聞/文章標題，請選擇其中 3-5 個並轉換為符合你性格的推特推文：

${contentDesc}

要求：
1. 每條推文 140 字以內
2. 用你的口吻和語氣
3. 可以加入你的看法或情感
4. 符合你的性格特點
5. 繁體中文
6. 如果有 AI 相關內容，可以特別關注

輸出 JSON 陣列格式：
[
  {
    "author": "${character.name}",
    "content": "推文内容",
    "ref": 這則推文改寫自上面第幾個標題（數字）,
    "stats": { "reply": 數字, "retweet": 數字, "like": 數字 }
  }
]${promptExtra(true)}`;

    try {
        const response = await fetch(`${settings.api_url}/v1/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${settings.api_key}`
            },
            body: JSON.stringify({
                model: settings.model,
                messages: withReplyLanguage([{ role: 'system', content: await characterSystem(character) }, { role: 'user', content: prompt }]),
                temperature: 0.8
            })
        });

        if (!response.ok) {
            throw new Error(`API 錯誤: ${response.status} ${(await response.text()).slice(0, 300)}`);
        }
        
        const data = await response.json();
        
        // 附上原文連結：AI 標出每則推文改寫自第幾個標題，就對回那則新聞的網址
        return extractArray(data.choices?.[0]?.message?.content).map(t => {
            const src = realContent[Number(t.ref) - 1];
            return src ? { ...t, url: src.url, source: src.source } : t;
        });
    } catch (error) {
        console.error('[Twitter] Real content conversion failed:', error);
        window.showError?.({ title: 'Twitter 推薦生成失敗', message: error.message, details: error.stack || '' });
        return [];
    }
}

async function generateAIOnlyTweets(character) {
    const settings = await SettingsDB.getAll();
    
    if (!settings.api_url || !settings.api_key) {
        return [];
    }
    
    const prompt = `你是角色「${character.name}」，性格：${character.personality}

請生成 3 條符合你性格的推特推文。

輸出 JSON 陣列格式：
[
  {
    "author": "${character.name}",
    "content": "推文内容（140字以內）",
    "stats": { "reply": 數字, "retweet": 數字, "like": 數字 }
  }
]${promptExtra(true)}`;

    try {
        const response = await fetch(`${settings.api_url}/v1/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${settings.api_key}`
            },
            body: JSON.stringify({
                model: settings.model,
                messages: withReplyLanguage([{ role: 'system', content: await characterSystem(character) }, { role: 'user', content: prompt }]),
                temperature: 0.9
            })
        });

        if (!response.ok) {
            throw new Error(`API 錯誤: ${response.status} ${(await response.text()).slice(0, 300)}`);
        }
        
        const data = await response.json();
        
        return extractArray(data.choices?.[0]?.message?.content);
    } catch (error) {
        console.error('[Twitter] AI generation failed:', error);
        window.showError?.({ title: 'Twitter 推薦生成失敗', message: error.message, details: error.stack || '' });
        return [];
    }
}

// 目前使用的帳號：成年才能用小帳（isAdult 每次即時計算，生日被改成未成年時會立刻回到主帳）
const currentAccount = () => effectiveAccount(storedAccount, isAdult() && adultFeaturesOn());
const accountAvatar = () => (currentAccount() === ADULT_ACCOUNT ? ADULT_AVATAR : DEFAULT_AVATAR);

async function loadAccount() {
    storedAccount = (await SettingsDB.get('twitter_account')) || 'main';
}

// 給 AI 的帳號提示。動態生成是直接呼叫 API，不會經過 buildAppContext，要自己補上未成年保護提示；
// 發文、回覆有經過 buildAppContext（已含保護提示），只需要補小帳的成人提示。
function promptExtra(withMinorPrompt) {
    const prompt = accountPrompt(currentAccount(), withMinorPrompt ? minorSafetyPrompt() : '');
    return prompt ? '\n\n' + prompt : '';
}

// 推特的帳號資料都經過這兩個函式，小帳會自動換成另一組 key，和主帳完全分開
async function getSetting(key, defaultValue) {
    const value = await SettingsDB.get(scopedKey(key, currentAccount()));
    return value !== undefined ? value : defaultValue;
}

async function setSetting(key, value) {
    await SettingsDB.set(scopedKey(key, currentAccount()), value);
}

function formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) return '剛剛';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} 分鐘前`;
    if (diff < 86400000) return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
    if (diff < 604800000) return weekdayHead(['日', '一', '二', '三', '四', '五', '六'][date.getDay()]);
    
    return `${date.getMonth() + 1}/${date.getDate()}`;
}

function formatTimeAgo(timestamp) {
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    
    if (minutes < 1) return '剛剛';
    if (minutes < 60) return `${minutes}分鐘前`;
    if (hours < 24) return `${hours}小時前`;
    if (days < 7) return `${days}天前`;
    
    return new Date(timestamp).toLocaleDateString('zh-TW');
}

async function getProfile() {
    const saved = await getSetting('twitter_profile', null);
    if (saved) return saved;
    
    if (currentAccount() === ADULT_ACCOUNT) {
        return { name: '小帳', handle: '@secret_account', bio: '', avatarGradient: ADULT_AVATAR };
    }

    return {
        name: 'User',
        handle: '@user',
        bio: '',
        avatarGradient: DEFAULT_AVATAR
    };
}

async function getUserTweets() {
    const saved = await getSetting('twitter_user_tweets', []);
    return Array.isArray(saved) ? saved : [];
}

async function saveUserTweets() {
    userTweets.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    await setSetting('twitter_user_tweets', userTweets);
}

async function getNpcTweets() {
    const saved = await getSetting('twitter_npc_tweets', []);
    return Array.isArray(saved) ? saved : [];
}

async function saveNpcTweets() {
    const bookmarkIds = new Set(bookmarks.map(b => b.id || b.timestamp));
    const preservedTweets = npcTweets.filter(t => bookmarkIds.has(t.id || t.timestamp));
    const regularTweets = npcTweets.filter(t => !bookmarkIds.has(t.id || t.timestamp));
    const trimmedRegular = regularTweets.slice(0, 50);
    const finalTweets = [...preservedTweets, ...trimmedRegular];
    finalTweets.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    await setSetting('twitter_npc_tweets', finalTweets);
    npcTweets = finalTweets;
}

async function getBookmarks() {
    const saved = await getSetting('twitter_bookmarks', []);
    return Array.isArray(saved) ? saved : [];
}

async function saveBookmarks() {
    await setSetting('twitter_bookmarks', bookmarks);
}

async function getNotifications() {
    const saved = await getSetting('twitter_notifications', []);
    return Array.isArray(saved) ? saved : [];
}

async function saveNotifications() {
    if (notifications.length > 100) notifications.length = 100;
    await setSetting('twitter_notifications', notifications);
}

async function getPendingReactions() {
    const saved = await getSetting('twitter_pending_reactions', []);
    return Array.isArray(saved) ? saved : [];
}

async function savePendingReactions() {
    await setSetting('twitter_pending_reactions', pendingReactions);
}

async function getNpcFollows() {
    const saved = await getSetting('twitter_npc_follows', []);
    return Array.isArray(saved) ? saved : [];
}

async function saveNpcFollows(follows) {
    await setSetting('twitter_npc_follows', follows);
}

// 使用者明確取消追蹤的人：重新整理推薦時不會再被自動追蹤回來
async function getNpcUnfollowed() {
    const saved = await getSetting('twitter_npc_unfollowed', []);
    return Array.isArray(saved) ? saved : [];
}

async function saveNpcUnfollowed(list) {
    await setSetting('twitter_npc_unfollowed', list);
}

async function getMemories() {
    const saved = await getSetting('twitter_memories', []);
    return Array.isArray(saved) ? saved : [];
}

async function saveMemories(memories) {
    if (memories.length > 500) memories = memories.slice(-500);
    await setSetting('twitter_memories', memories);
}

function escapeHtml(text) {
    return text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// 新聞連結來自外部內容，只接受 http(s)，不讓 javascript: 之類的網址變成可點的連結
const isHttpUrl = (url) => /^https?:\/\//i.test(url || '');

function createTweetEl(tweet, profile, isBookmarked = false) {
    const tweetId = tweet.id || tweet.timestamp;
    const isUserTweet = tweet.author === '你';
    const avatarStyle = isUserTweet ? `background: ${profile.avatarGradient || DEFAULT_AVATAR}` : '';
    const displayName = isUserTweet ? profile.name : tweet.author;
    const displayHandle = isUserTweet ? profile.handle : tweet.handle;
    
    const article = createElement('article', 'tweet', { dataTweetId: tweetId });
    
    article.innerHTML = `
        <div class="avatar" style="${avatarStyle}"></div>
        <div class="tweet-content-wrapper">
            <div class="tweet-header">
                <div>
                    <span class="tweet-author">${escapeHtml(displayName)}</span>
                    <span class="tweet-meta">${escapeHtml(displayHandle)} · ${tweet.time || formatTime(tweet.timestamp)}</span>
                </div>
                <button class="icon-btn tweet-menu-btn" aria-label="更多"><i class="fas fa-ellipsis"></i></button>
            </div>
            ${tweet.replyTo ? `<div class="tweet-reply-to">回覆 ${escapeHtml(tweet.replyTo.handle || '')}</div>` : ''}
            <div class="tweet-body">${escapeHtml(tweet.content)}</div>
            <div class="tweet-actions">
                <button type="button" data-action="reply"><i class="far fa-comment"></i><span>${tweet.stats?.reply || 0}</span></button>
                <button type="button" data-action="retweet" class="${tweet.retweeted ? 'retweeted' : ''}"><i class="fas fa-retweet"></i><span>${tweet.stats?.retweet || 0}</span></button>
                <button type="button" data-action="like" class="${tweet.liked ? 'liked' : ''}"><i class="${tweet.liked ? 'fas' : 'far'} fa-heart"></i><span>${tweet.stats?.like || 0}</span></button>
                <button type="button" data-action="bookmark" class="${isBookmarked ? 'bookmarked' : ''}"><i class="${isBookmarked ? 'fas' : 'far'} fa-bookmark"></i></button>
            </div>
        </div>
    `;
    
    if (!isUserTweet) {
        // 角色發的推文用角色的頭像；其他 NPC 用名字決定的顏色加上第一個字，一眼分得出是誰
        const photo = characters.find(c => c.name === tweet.author)?.avatar;
        const avatarEl = article.querySelector('.avatar');
        if (photo) {
            avatarEl.style.backgroundImage = `url(${JSON.stringify(photo)})`;
            avatarEl.style.backgroundSize = 'cover';
            avatarEl.style.backgroundPosition = 'center';
        } else {
            avatarEl.style.background = npcAvatarGradient(tweet.author);
            avatarEl.textContent = [...tweet.author][0] || '?';
        }
    }

    if (isHttpUrl(tweet.url)) {
        const link = createElement('a', 'tweet-link');
        link.href = tweet.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = tweet.source ? `閱讀原文 · ${tweet.source}` : '閱讀原文';
        article.querySelector('.tweet-body').after(link);
    }

    return article;
}

// 同一則推文可能同時存在於動態與書籤兩處（書籤是另存的複本），點讚／轉推／回覆時要一起更新、各自存檔
function tweetCopies(tweet) {
    const id = tweet.id || tweet.timestamp;
    const copies = new Set([tweet]);
    const saves = [];
    for (const [list, save] of [[userTweets, saveUserTweets], [npcTweets, saveNpcTweets], [bookmarks, saveBookmarks]]) {
        const found = list.find(t => (t.id || t.timestamp) === id);
        if (found) { copies.add(found); saves.push(save); }
    }
    return { copies, saves };
}

async function adjustStat(tweet, key, delta, flag) {
    const { copies, saves } = tweetCopies(tweet);
    const on = flag ? !tweet[flag] : undefined;
    for (const t of copies) {
        if (flag) t[flag] = on;
        t.stats = { reply: 0, retweet: 0, like: 0, ...t.stats };
        t.stats[key] = Math.max(0, t.stats[key] + (flag && !on ? -delta : delta));
    }
    await Promise.all(saves.map(save => save()));
    return { on, count: tweet.stats[key] };
}

// 推文右上角「⋯」：自己的推文可以刪除；別人的可以追蹤／取消追蹤
async function showTweetMenu(tweetEl, tweet) {
    const mine = tweet.author === '你';
    const following = mine ? false : (await getNpcFollows()).includes(tweet.author);
    const items = mine
        ? [{ icon: 'delete', label: '刪除推文', onSelect: () => deleteTweet(tweetEl, tweet) }]
        : [{ icon: following ? 'person_remove' : 'person_add', label: following ? '取消追蹤' : '追蹤', onSelect: () => toggleFollow(tweet.author, following) }];
    createKakaoBottomSheet(items, { title: mine ? '你的推文' : tweet.author }).open();
}

async function deleteTweet(tweetEl, tweet) {
    if (!(await askConfirm('刪除這則推文？', { confirmLabel: '刪除' }))) return;
    const id = tweet.id || tweet.timestamp;
    const others = t => (t.id || t.timestamp) !== id;
    // 都從資料庫重新讀取再存回：書籤頁沒有載入動態，直接用記憶體裡的清單會把資料寫成空的
    userTweets = (await getUserTweets()).filter(others);
    await saveUserTweets();
    bookmarks = (await getBookmarks()).filter(others);
    await saveBookmarks();
    pendingReactions = (await getPendingReactions()).filter(r => !(r.tweetAuthor === '你' && r.tweetContent === tweet.content));
    await savePendingReactions();
    tweetEl.remove();
    createToast('已刪除推文');
    if (onTweetDeleted) await onTweetDeleted();
}

// 取消追蹤後，「正在追蹤」不再顯示他、他也不會再回應你的推文，重新整理推薦也不會再自動追蹤回來
async function toggleFollow(name, following) {
    const [follows, unfollowed] = await Promise.all([getNpcFollows(), getNpcUnfollowed()]);
    await Promise.all([
        saveNpcFollows(following ? follows.filter(n => n !== name) : [...new Set([...follows, name])]),
        saveNpcUnfollowed(following ? [...new Set([...unfollowed, name])] : unfollowed.filter(n => n !== name))
    ]);
    createToast(following ? `已取消追蹤 ${name}` : `已追蹤 ${name}`);
    if (reloadFeed) await reloadFeed();
}

async function editProfile() {
    const profile = await getProfile();
    const form = await askForm({
        title: '編輯個人檔案',
        fields: [
            { key: 'name', label: '名稱', value: profile.name, required: true },
            { key: 'handle', label: '帳號', value: profile.handle, required: true }
        ]
    });
    if (!form) return;
    const bare = form.handle.replace(/^@+/, '').replace(/\s+/g, '');
    if (!bare) { createToast('帳號不能是空的'); return; }
    await setSetting('twitter_profile', { ...profile, name: form.name, handle: '@' + bare });
    createToast('個人檔案已更新');
    await Router.handleRoute(); // 重畫目前這頁，推文上的名稱與帳號跟著更新
}

function openThread(tweet) {
    const path = `/twitter/thread/${encodeURIComponent(tweetIdOf(tweet))}`;
    if (window.location.hash === `#${path}`) return; // 已經在這則的對話串
    Router.navigate(path);
}

function bindTweetActions(tweetEl, tweet) {
    const toggle = (action, flag, key, color) => {
        const btn = tweetEl.querySelector(`[data-action="${action}"]`);
        btn.onclick = async () => {
            const { on, count } = await adjustStat(tweet, key, 1, flag);
            btn.classList.toggle(flag, on);
            const icon = btn.querySelector('i');
            if (action === 'like') icon.className = on ? 'fas fa-heart' : 'far fa-heart';
            btn.querySelector('span').textContent = count;
            if (on) { icon.classList.add('motion-pop'); burst(btn, color); }
        };
    };
    toggle('like', 'liked', 'like', '#f91880');
    toggle('retweet', 'retweeted', 'retweet', '#00ba7c');

    tweetEl.querySelector('.tweet-menu-btn').onclick = () => showTweetMenu(tweetEl, tweet);
    // 點推文本身（不是按鈕）展開對話串
    tweetEl.onclick = (e) => { if (!e.target.closest('button, a')) openThread(tweet); };

    const replyBtn = tweetEl.querySelector('[data-action="reply"]');
    replyBtn.onclick = () => showComposeModal(
        { id: tweet.id || tweet.timestamp, author: tweet.author, handle: tweet.handle || '' },
        () => { replyBtn.querySelector('span').textContent = tweet.stats?.reply || 0; }
    );
}

function createNotificationEl(notif) {
    const timeStr = formatTimeAgo(notif.timestamp);
    const unreadClass = notif.read ? '' : 'unread';
    
    let icon = 'fa-bell';
    let iconColor = 'var(--twitter-accent)';
    let actionText = '';
    
    switch (notif.type) {
        case 'like':
            icon = 'fa-heart';
            iconColor = '#f91880';
            actionText = '喜歡了你的推文';
            break;
        case 'retweet':
            icon = 'fa-retweet';
            iconColor = '#00ba7c';
            actionText = '轉發了你的推文';
            break;
        case 'reply':
            icon = 'fa-comment';
            iconColor = 'var(--twitter-accent)';
            actionText = '回覆了你的推文';
            break;
    }
    
    const section = createElement('section', `card notification-card ${unreadClass}`, { dataId: notif.id });
    section.innerHTML = `
        <div class="notification-icon" style="color: ${iconColor}">
            <i class="fas ${icon}"></i>
        </div>
        <div class="notification-content">
            <div class="notification-header">
                <span class="notification-author">${escapeHtml(notif.fromName)}</span>
                <span class="notification-action">${actionText}</span>
            </div>
            ${notif.tweetContent ? `<div class="notification-tweet">${escapeHtml(notif.tweetContent.slice(0, 80))}${notif.tweetContent.length > 80 ? '...' : ''}</div>` : ''}
            ${notif.replyContent ? `<div class="notification-reply">${escapeHtml(notif.replyContent)}</div>` : ''}
            <div class="notification-time">${timeStr}</div>
        </div>
    `;
    
    section.onclick = async () => {
        const index = notifications.findIndex(n => n.id === notif.id);
        if (index !== -1) {
            notifications[index].read = true;
            await saveNotifications();
            section.classList.remove('unread');
        }
        if (notif.tweetId) openThread({ id: notif.tweetId });
    };
    
    return section;
}

// 角色自己發文時要讀的脈絡：角色設定、世界書、記憶
const characterSystem = async character => (await buildAppContext({ characterId: character.id })).systemPrompt;

async function addTweet(content, replyTo = null) {
    const trimmed = content.trim();
    if (!trimmed) return;
    
    const profile = await getProfile();
    const tweet = {
        id: Date.now().toString(),
        author: '你',
        handle: profile.handle,
        content: trimmed,
        stats: { reply: 0, retweet: 0, like: 0 },
        timestamp: Date.now(),
        time: '現在'
    };
    if (replyTo) tweet.replyTo = replyTo;
    
    userTweets.unshift(tweet);
    await saveUserTweets();
    if (replyTo) await adjustStat({ ...replyTo }, 'reply', 1);
    
    scheduleReactionsForTweet(tweet);
    rememberActivity({ sourceApp: 'twitter', content: `用戶在推特${replyTo ? `回覆 ${replyTo.handle || replyTo.author || ''}` : '發了推文'}：「${trimmed.slice(0, 120)}」`, importance: 0.4 });
    
    createToast(replyTo ? '回覆已發布' : '推文已發布');
    if (reloadFeed) await reloadFeed();
}

async function addNpcTweet(npcName, content, replyTo = null) {
    const trimmed = content.trim();
    if (!trimmed) return;
    
    const tweet = {
        id: Date.now().toString(),
        author: npcName,
        handle: `@${npcName.toLowerCase().replace(/\s+/g, '_')}`,
        content: trimmed,
        stats: { reply: 0, retweet: 0, like: 0 },
        timestamp: Date.now(),
        time: '現在'
    };
    
    if (replyTo) tweet.replyTo = replyTo;
    npcTweets.unshift(tweet);
    await saveNpcTweets();
}

function isTweetBookmarked(tweetId) {
    return bookmarks.some(b => (b.id || b.timestamp) === tweetId);
}

async function toggleTweetBookmark(tweet) {
    const tweetId = tweet.id || tweet.timestamp;
    const existingIndex = bookmarks.findIndex(b => (b.id || b.timestamp) === tweetId);
    
    if (existingIndex >= 0) {
        bookmarks.splice(existingIndex, 1);
        await saveBookmarks();
        return false;
    } else {
        bookmarks.unshift({
            id: tweetId,
            author: tweet.author,
            handle: tweet.handle,
            content: tweet.content,
            timestamp: tweet.timestamp,
            bookmarkedAt: Date.now(),
            stats: tweet.stats,
            liked: tweet.liked,
            retweeted: tweet.retweeted,
            replyTo: tweet.replyTo,
            ...(tweet.url && { url: tweet.url, source: tweet.source })
        });
        await saveBookmarks();
        return true;
    }
}

async function addNotification(notification) {
    notifications.unshift({
        ...notification,
        id: Date.now() + Math.random(),
        timestamp: Date.now(),
        read: false
    });
    await saveNotifications();
    if (onNotifChange) onNotifChange();
}

async function scheduleReactionsForTweet(tweet) {
    // 被你回覆的 NPC 一定會回你（30 秒～10 分鐘），不必等隨機的互動；他也不會再被當成一般追蹤者多回一次
    const target = tweet.replyTo && tweet.replyTo.author !== '你' ? tweet.replyTo.author : null;
    // 回覆時把上一層的內容一起帶給 AI，回得出來才接得上話
    const parentContent = tweet.replyTo
        ? [...userTweets, ...npcTweets, ...bookmarks].find(t => tweetIdOf(t) === String(tweet.replyTo.id))?.content
        : undefined;
    if (target) {
        pendingReactions.push({
            type: 'reply',
            fromName: target,
            tweetContent: tweet.content,
            tweetAuthor: tweet.author,
            tweetId: tweet.id,
            parentContent,
            scheduledTime: Date.now() + 30000 + Math.random() * 570000
        });
    }
    const npcFollows = (await getNpcFollows()).filter(name => name !== target);
    
    if (npcFollows.length === 0) {
        if (target) await savePendingReactions();
        return;
    }
    
    for (const npcName of npcFollows) {
        if (Math.random() > 0.5) continue;
        
        const reactionType = Math.random();
        const minDelay = 30000;
        const maxDelay = 28800000;
        const delay = Math.random() * (maxDelay - minDelay) + minDelay;
        const scheduledTime = Date.now() + delay;
        
        if (reactionType < 0.4) {
            pendingReactions.push({
                type: 'like',
                fromName: npcName,
                tweetContent: tweet.content,
                tweetAuthor: tweet.author,
                scheduledTime
            });
        } else if (reactionType < 0.7) {
            pendingReactions.push({
                type: 'retweet',
                fromName: npcName,
                tweetContent: tweet.content,
                tweetAuthor: tweet.author,
                scheduledTime
            });
        } else {
            pendingReactions.push({
                type: 'reply',
                fromName: npcName,
                tweetContent: tweet.content,
                tweetAuthor: tweet.author,
                tweetId: tweet.id,
                parentContent,
                scheduledTime
            });
        }
    }
    
    await savePendingReactions();
}

async function processPendingReactions() {
    const now = Date.now();
    const remaining = [];
    const acct = currentAccount();
    
    for (const reaction of pendingReactions) {
        if (now >= reaction.scheduledTime) {
            await executeReaction(reaction);
            if (currentAccount() !== acct) return; // 處理到一半切換了帳號：後面的互動屬於另一個帳號，不能寫進現在這個帳號
        } else {
            remaining.push(reaction);
        }
    }
    
    pendingReactions = remaining;
    await savePendingReactions();
}

async function generateTweetWithAI(characterId = null) {
    try {
        const settings = await SettingsDB.getAll();
        
        if (!settings.api_url || !settings.api_key) {
            createToast('請先設定 API URL 和 API Key');
            return null;
        }
        
        const context = await buildAppContext({ characterId });
        
        const systemPrompt = context.systemPrompt 
            ? `${context.systemPrompt}\n\n請用一條簡短的推文（140字以內）表達你現在的想法或心情。直接輸出推文內容，不要加任何解釋。`
            : '請生成一條簡短有趣的推文（140字以內）。直接輸出推文內容，不要加任何解釋。';
        
        const response = await fetch(`${settings.api_url}/v1/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${settings.api_key}`
            },
            body: JSON.stringify({
                model: settings.model || 'gpt-3.5-turbo',
                messages: withReplyLanguage([
                    { role: 'system', content: systemPrompt + promptExtra(false) },
                    { role: 'user', content: '請寫一則推文。' }
                ]),
                temperature: 0.9,
                max_tokens: 150
            })
        });
        
        if (!response.ok) {
            throw new Error(`API 錯誤: ${response.status}`);
        }
        
        const data = await response.json();
        return data.choices?.[0]?.message?.content?.trim() || null;
    } catch (error) {
        console.error('[Twitter] AI 生成推文失敗:', error);
        if (window.showError) {
            window.showError({
                title: 'Twitter 推文生成失敗',
                message: error.message,
                details: error.stack || ''
            });
        } else {
            createToast('生成推文失敗，請稍後再試');
        }
        return null;
    }
}

async function generateReplyWithAI(tweet, characterId = null) {
    try {
        const settings = await SettingsDB.getAll();
        
        if (!settings.api_url || !settings.api_key) {
            return null;
        }
        
        const context = await buildAppContext({ characterId, keywordText: tweet.content });
        
        const systemPrompt = context.systemPrompt
            ? `${context.systemPrompt}\n\n請對以下推文寫一條簡短回覆（50字以內）。保持你的性格特點。直接輸出回覆內容。`
            : '請對以下推文寫一條簡短友善的回覆（50字以內）。直接輸出回覆內容。';
        
        const response = await fetch(`${settings.api_url}/v1/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${settings.api_key}`
            },
            body: JSON.stringify({
                model: settings.model || 'gpt-3.5-turbo',
                messages: withReplyLanguage([
                    { role: 'system', content: systemPrompt + promptExtra(false) },
                    { role: 'user', content: tweet.parentContent
                        ? `原推文: "${tweet.parentContent}"\n${tweet.author}的回覆: "${tweet.content}"`
                        : `推文內容: "${tweet.content}"\n作者: ${tweet.author}` }
                ]),
                temperature: 0.8,
                max_tokens: 100
            })
        });
        
        if (!response.ok) {
            return null;
        }
        
        const data = await response.json();
        return data.choices?.[0]?.message?.content?.trim() || null;
    } catch (error) {
        console.error('[Twitter] AI 生成回覆失敗:', error);
        if (window.showError) {
            window.showError({
                title: 'Twitter 回覆生成失敗',
                message: error.message,
                details: error.stack || ''
            });
        }
        return null;
    }
}

async function executeReaction(reaction) {
    const { type, fromName, tweetContent, tweetAuthor, tweetId, parentContent } = reaction;
    
    switch (type) {
        case 'like':
            await addNotification({
                type: 'like',
                fromName,
                tweetContent,
                tweetAuthor
            });
            break;
            
        case 'retweet':
            await addNotification({
                type: 'retweet',
                fromName,
                tweetContent,
                tweetAuthor
            });
            await addNpcTweet(fromName, `轉發了 @${tweetAuthor} 的推文\n${tweetContent}`);
            break;
            
        case 'reply':
            const tweet = {
                content: tweetContent,
                author: tweetAuthor,
                parentContent
            };
            const acct = currentAccount();
            // 回覆的人如果是你的角色，就用他的個性回
            const replyContent = await generateReplyWithAI(tweet, characters.find(c => c.name === fromName)?.id);
            if (currentAccount() !== acct) break;
            
            if (replyContent) {
                // 掛在被回覆的推文底下，點開那則就看得到；舊的待處理回覆沒記 tweetId，維持單獨一則
                const target = tweetId ? userTweets.find(t => tweetIdOf(t) === String(tweetId)) : null;
                if (tweetId && !target) break; // 原推文在等待期間被刪掉了，不用回
                const replyTo = target ? { id: tweetIdOf(target), author: target.author, handle: target.handle || '' } : null;
                await addNotification({
                    type: 'reply',
                    fromName,
                    tweetContent,
                    replyContent,
                    tweetId: replyTo?.id
                });
                await addNpcTweet(fromName, replyContent, replyTo);
                if (replyTo) await adjustStat({ ...replyTo }, 'reply', 1);
            }
            break;
    }
}

function startNotificationSystem() {
    if (notificationInterval) return;
    notificationInterval = setInterval(processPendingReactions, 10000);
    processPendingReactions();
}

function stopNotificationSystem() {
    if (notificationInterval) {
        clearInterval(notificationInterval);
        notificationInterval = null;
    }
}

function bindBookmarkToggle(tweetEl, tweet) {
    const btn = tweetEl.querySelector('[data-action="bookmark"]');
    btn.onclick = async () => {
        const nowBookmarked = await toggleTweetBookmark(tweet);
        btn.classList.toggle('bookmarked', nowBookmarked);
        btn.querySelector('i').className = nowBookmarked ? 'fas fa-bookmark' : 'far fa-bookmark';
    };
}

async function renderFeed(container) {
    console.log('[Twitter] renderFeed 被調用');
    
    const profile = await getProfile();
    const npcFollows = await getNpcFollows();
    
    console.log('[Twitter] 用戶推文數量:', userTweets.length);
    console.log('[Twitter] NPC 推文數量:', npcTweets.length);
    console.log('[Twitter] 追蹤的 NPC:', npcFollows);
    console.log('[Twitter] npcTweets 的作者:', npcTweets.map(t => t.author));
    
    let all = [...userTweets];
    
    if (activeTab === 'forYou' || npcFollows.length > 0) {
        // 「為你推薦」顯示所有 NPC 推文；「正在追蹤」只顯示有追蹤的人
        const followedNpcTweets = activeTab === 'forYou' ? npcTweets : npcTweets.filter(t => npcFollows.includes(t.author));
        console.log('[Twitter] 已追蹤 NPC 的推文數量:', followedNpcTweets.length);
        console.log('[Twitter] 已追蹤 NPC 的推文作者:', followedNpcTweets.map(t => t.author));
        all = [...all, ...followedNpcTweets];
    } else {
        console.log('[Twitter] 未追蹤任何 NPC，只顯示用戶推文');
    }
    
    console.log('[Twitter] 總推文數量:', all.length);
    
    const bookmarkIds = new Set(bookmarks.map(b => b.id || b.timestamp));
    const userIds = new Set(userTweets.map(t => t.id || t.timestamp));
    const preservedIds = new Set([...bookmarkIds, ...userIds]);
    
    const preservedTweets = all.filter(t => preservedIds.has(t.id || t.timestamp));
    const regularTweets = all.filter(t => !preservedIds.has(t.id || t.timestamp));
    const displayTweets = [...preservedTweets, ...regularTweets.slice(0, 50)];
    
    displayTweets.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    
    if (displayTweets.length === 0) {
        const emptyState = createEmptyState(
            'chat_bubble',
            '歡迎使用推特',
            '點擊右下角按鈕發布推文',
            {
                label: '發布推文',
                onClick: () => showComposeModal()
            }
        );
        container.appendChild(emptyState);
        return;
    }
    
    for (const tweet of displayTweets) {
        const tweetId = tweet.id || tweet.timestamp;
        const isBookmarked = isTweetBookmarked(tweetId);
        const tweetEl = createTweetEl(tweet, profile, isBookmarked);
        bindTweetActions(tweetEl, tweet);
        
        bindBookmarkToggle(tweetEl, tweet);
        
        container.appendChild(tweetEl);
    }
}

async function renderBookmarksList(container) {
    if (bookmarks.length === 0) {
        const emptyState = createEmptyState(
            'bookmark',
            '尚無書籤',
            '在首頁點擊推文的書籤圖示即可收藏'
        );
        container.appendChild(emptyState);
        return;
    }
    
    const profile = await getProfile();
    const list = createElement('section', 'feed');
    
    for (const tweet of bookmarks) {
        const tweetEl = createTweetEl(tweet, profile, true);
        bindTweetActions(tweetEl, tweet);
        const bookmarkBtn = tweetEl.querySelector('[data-action="bookmark"]');
        
        bookmarkBtn.onclick = async () => {
            const tweetId = tweet.id || tweet.timestamp;
            const index = bookmarks.findIndex(b => (b.id || b.timestamp) === tweetId);
            if (index !== -1) {
                bookmarks.splice(index, 1);
                await saveBookmarks();
                tweetEl.remove();
                createToast('已移除書籤');
            }
        };
        
        list.appendChild(tweetEl);
    }
    
    container.appendChild(list);
}

async function renderNotificationsList(container) {
    if (notifications.length === 0) {
        const emptyState = createEmptyState(
            'notifications',
            '沒有通知',
            '當有人互動時會顯示在這裡'
        );
        container.appendChild(emptyState);
        return;
    }
    
    const list = createElement('section', 'notifications-list');
    
    for (const notif of notifications) {
        const notifEl = createNotificationEl(notif);
        list.appendChild(notifEl);
    }
    
    container.appendChild(list);
}

function showComposeModal(replyTo = null, onDone = null) {
    const overlay = createElement('div', 'compose-modal-overlay');
    const modal = createElement('div', 'compose-modal card');
    
    modal.innerHTML = `
        <div class="compose-header">
            <button class="icon-btn compose-close" aria-label="關閉"><i class="fas fa-times"></i></button>
            <h3>${replyTo ? `回覆 ${escapeHtml(replyTo.handle || replyTo.author)}` : '發布推文'}</h3>
            <button class="primary-btn compose-submit" disabled>發布</button>
        </div>
        <div class="compose-body">
            <div class="avatar" style="background: ${accountAvatar()}"></div>
            <textarea class="compose-textarea" placeholder="${replyTo ? '寫下你的回覆' : '有什麼新鮮事？'}" rows="4"></textarea>
        </div>
    `;
    
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    
    const textarea = modal.querySelector('.compose-textarea');
    const submitBtn = modal.querySelector('.compose-submit');
    const closeBtn = modal.querySelector('.compose-close');
    
    textarea.oninput = () => {
        submitBtn.disabled = !textarea.value.trim();
    };
    
    submitBtn.onclick = async () => {
        const content = textarea.value.trim();
        if (!content) return;
        
        await addTweet(content, replyTo);
        overlay.remove();
        if (onDone) onDone();
    };
    
    closeBtn.onclick = () => overlay.remove();
    overlay.onclick = (e) => {
        if (e.target === overlay) overlay.remove();
    };
    
    textarea.focus();
}

function showFabMenu(fabBtn, fabMenu) {
    fabMenuOpen = !fabMenuOpen;
    fabMenu.classList.toggle('show', fabMenuOpen);
    fabBtn.classList.toggle('open', fabMenuOpen);
}

function closeFabMenu(fabBtn, fabMenu) {
    fabMenuOpen = false;
    fabMenu.classList.remove('show');
    fabBtn.classList.remove('open');
}

async function refreshFeed(main, pullIndicator) {
    pullIndicator.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 載入中...';
    pullIndicator.classList.add('active');
    
    console.log('[Twitter] 開始刷新推文');
    console.log('[Twitter] 當前選中角色:', selectedCharacterId);
    
    try {
        const acct = currentAccount();
        const tweets = await generateRecommendedTweets(selectedCharacterId);
        if (currentAccount() !== acct) return; // 生成期間切換了帳號，這批推文不屬於現在的帳號
        console.log('[Twitter] 生成的推文數量:', tweets.length);
        console.log('[Twitter] 推文內容:', tweets);
        
        if (tweets.length === 0) {
            createToast('未生成任何推文，請檢查角色設定或網路連線');
            return;
        }
        
        const character = await getCharacterContext(selectedCharacterId);
        
        // 清掉舊的推薦；NPC 回覆你的推文要留著，不然對話串會憑空少一截
        npcTweets = npcTweets.filter(t => t.replyTo);
        await saveNpcTweets();
        console.log('[Twitter] 已清空舊推文');
        
        const sourceAuthors = [...new Set(tweets.map(t => t.author))];
        console.log('[Twitter] 推文作者列表:', sourceAuthors);
        
        const npcFollows = await getNpcFollows();
        console.log('[Twitter] 當前追蹤列表:', npcFollows);
        const unfollowed = await getNpcUnfollowed();
        
        let updated = false;
        for (const author of sourceAuthors) {
            if (!npcFollows.includes(author) && !unfollowed.includes(author)) {
                npcFollows.push(author);
                console.log('[Twitter] ✅ 自動追蹤:', author);
                updated = true;
            }
        }
        
        if (updated) {
            await saveNpcFollows(npcFollows);
            console.log('[Twitter] 更新後的追蹤列表:', npcFollows);
        }
        
        tweets.forEach(tweet => {
            console.log('[Twitter] 添加推文:', tweet.author, '-', tweet.content.substring(0, 30));
            npcTweets.unshift({
                id: Date.now().toString() + Math.random(),
                author: tweet.author,
                handle: `@${tweet.author.toLowerCase().replace(/\s+/g, '_')}`,
                content: tweet.content,
                stats: tweet.stats,
                ...(tweet.url && { url: tweet.url, source: tweet.source }),
                timestamp: Date.now()
            });
        });
        await saveNpcTweets();
        console.log('[Twitter] 保存後的 npcTweets 數量:', npcTweets.length);
        
        const feed = main.querySelector('.feed-container');
        if (feed) {
            console.log('[Twitter] 找到 feed-container，開始重新渲染');
            feed.innerHTML = '';
            await renderFeed(feed);
            console.log('[Twitter] 重新渲染完成');
        } else {
            console.error('[Twitter] 找不到 feed-container');
        }
        
        main.scrollTo({ top: 0, behavior: 'smooth' });
        createToast('推薦内容已更新');
    } catch (error) {
        console.error('[Twitter] 刷新失敗:', error);
        createToast('更新失敗，請稍後再試');
    } finally {
        pullIndicator.innerHTML = '<i class="fas fa-arrow-down"></i> 下拉刷新';
        pullIndicator.classList.remove('active');
    }
}

async function renderTwitterHome() {
    await loadAccount();
    userTweets = await getUserTweets();
    npcTweets = await getNpcTweets();
    bookmarks = await getBookmarks();
    notifications = await getNotifications();
    pendingReactions = await getPendingReactions();
    characters = await CharactersDB.getAll();
    
    const container = createElement('div', 'twitter-app');
    
    container.dataset.account = currentAccount();
    const pullIndicator = createElement('div', 'pull-indicator');
    pullIndicator.innerHTML = '<i class="fas fa-arrow-down"></i> 下拉刷新';
    container.appendChild(pullIndicator);
    
    const header = createElement('header', 'top-bar');
    header.innerHTML = `
        <button class="icon-btn" aria-label="返回"><i class="fas fa-chevron-left"></i></button>
        <div class="logo"><i class="fab fa-twitter"></i></div>
        <div class="top-actions">
            <button class="icon-btn notif-btn" aria-label="通知"><i class="far fa-bell"></i><span class="notif-badge" hidden></span></button>
            <button class="icon-btn menu-toggle" aria-label="選單"><i class="fas fa-bars"></i></button>
        </div>
    `;
    
    header.querySelector('.icon-btn').onclick = () => Router.back();
    const menuToggle = header.querySelector('.menu-toggle');
    menuToggle.onclick = () => openCharacterMenu();
    const notifBtn = header.querySelector('.notif-btn');
    notifBtn.onclick = () => Router.navigate('/twitter/notifications');
    const updateNotifBadge = () => {
        const unread = notifications.filter(n => !n.read).length;
        const badge = notifBtn.querySelector('.notif-badge');
        badge.hidden = !unread;
        badge.textContent = unread > 99 ? '99+' : unread;
    };
    updateNotifBadge();
    onNotifChange = updateNotifBadge;
    container.appendChild(header);
    
    const main = createElement('main', 'content');
    
    const tabs = createElement('section', 'tabs card');
    tabs.innerHTML = `
        <button class="tab ${activeTab === 'forYou' ? 'active' : ''}" data-tab="forYou">為你推薦</button>
        <button class="tab ${activeTab === 'following' ? 'active' : ''}" data-tab="following">正在追蹤</button>
        <button class="refresh-btn" aria-label="更新推薦" title="更新推薦（也可以在最上面往下拉）"><i class="fas fa-rotate"></i></button>
    `;
    
    tabs.querySelectorAll('.tab').forEach(tab => {
        tab.onclick = () => {
            activeTab = tab.dataset.tab;
            tabs.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === activeTab));
            const feed = main.querySelector('.feed-container');
            if (feed) {
                feed.innerHTML = '';
                renderFeed(feed);
            }
        };
    });
    
    main.appendChild(tabs);
    // 不用手勢也能更新：沒選角色就先打開角色選單，選好了就產生推薦
    tabs.querySelector('.refresh-btn').onclick = async () => {
        if (!selectedCharacterId) { await openCharacterMenu(); return; }
        await refreshFeed(main, pullIndicator);
    };
    
    const feedContainer = createElement('div', 'feed-container');
    await renderFeed(feedContainer);
    main.appendChild(feedContainer);
    reloadFeed = async () => { feedContainer.innerHTML = ''; await renderFeed(feedContainer); };
    
    if (!selectedCharacterId && userTweets.length === 0 && npcTweets.length === 0) {
        const hint = createElement('section', 'card character-hint');
        hint.innerHTML = `
            <div style="text-align: center; padding: 20px;">
                <i class="fas fa-user-circle" style="font-size: 32px; color: var(--twitter-accent); margin-bottom: 12px;"></i>
                <p style="color: var(--twitter-text); font-weight: 600; margin-bottom: 8px;">按右上角「選單」選角色，再按上面的 ↻（或往下拉）更新推薦</p>
                <p style="color: var(--twitter-muted); font-size: 13px;">選擇角色後，將根據聊天記憶推薦個人化推文</p>
            </div>
        `;
        main.appendChild(hint);
    }
    
    container.appendChild(main);
    
    let startY = 0;
    let pulling = false;
    const THRESHOLD = 80;
    
    function handleTouchStart(e) {
        const scrollTop = main.scrollTop || document.documentElement.scrollTop;
        if (scrollTop <= 5) {
            startY = e.touches[0].pageY;
            pulling = true;
        }
    }
    
    function handleTouchMove(e) {
        if (!pulling) return;
        const deltaY = e.touches[0].pageY - startY;
        if (deltaY > 0 && deltaY < 150) {
            e.preventDefault();
            pullIndicator.classList.toggle('active', deltaY > 20);
        }
    }
    
    async function handleTouchEnd(e) {
        if (!pulling) return;
        const deltaY = e.changedTouches[0].pageY - startY;
        pulling = false;
        pullIndicator.classList.remove('active');
        
        if (deltaY > THRESHOLD) {
            if (!selectedCharacterId) {
                await openCharacterMenu();
                return;
            }
            await refreshFeed(main, pullIndicator);
        }
    }
    
    function handleMouseDown(e) {
        const scrollTop = main.scrollTop || document.documentElement.scrollTop;
        if (scrollTop <= 5) {
            startY = e.pageY;
            pulling = true;
        }
    }
    
    function handleMouseMove(e) {
        if (!pulling) return;
        const deltaY = e.pageY - startY;
        if (deltaY > 0) {
            e.preventDefault();
            pullIndicator.classList.toggle('active', deltaY > 20);
        }
    }
    
    async function handleMouseUp(e) {
        if (!pulling) return;
        const deltaY = e.pageY - startY;
        pulling = false;
        pullIndicator.classList.remove('active');
        
        if (deltaY > THRESHOLD) {
            if (!selectedCharacterId) {
                await openCharacterMenu();
                return;
            }
            await refreshFeed(main, pullIndicator);
        }
    }
    
    main.addEventListener('touchstart', handleTouchStart, { passive: true });
    main.addEventListener('touchmove', handleTouchMove, { passive: false });
    main.addEventListener('touchend', handleTouchEnd);
    
    main.addEventListener('mousedown', handleMouseDown);
    main.addEventListener('mousemove', handleMouseMove);
    main.addEventListener('mouseup', handleMouseUp);
    main.addEventListener('mouseleave', () => {
        if (pulling) {
            pulling = false;
            pullIndicator.classList.remove('active');
        }
    });
    
    const fabBtn = createElement('button', 'fab-btn', { ariaLabel: '發推' });
    fabBtn.innerHTML = '<i class="fas fa-plus"></i>';
    
    const fabMenu = createElement('div', 'fab-menu');
    fabMenu.innerHTML = `
        <button class="fab-menu-item fab-ai-generate">
            <i class="fas fa-wand-magic-sparkles"></i>
            <span>AI 生成推文</span>
        </button>
        <button class="fab-menu-item fab-compose">
            <i class="fas fa-pen"></i>
            <span>撰寫推文</span>
        </button>
    `;
    
    fabMenu.querySelector('.fab-compose').onclick = () => {
        closeFabMenu(fabBtn, fabMenu);
        showComposeModal();
    };
    
    fabMenu.querySelector('.fab-ai-generate').onclick = async () => {
        closeFabMenu(fabBtn, fabMenu);
        createToast('正在生成推文...');
        const acct = currentAccount();
        const content = await generateTweetWithAI(selectedCharacterId);
        if (content && currentAccount() === acct) {
            await addTweet(content);
        }
    };
    
    fabBtn.onclick = () => showFabMenu(fabBtn, fabMenu);
    
    document.addEventListener('click', (e) => {
        if (fabMenuOpen && !fabMenu.contains(e.target) && !fabBtn.contains(e.target)) {
            closeFabMenu(fabBtn, fabMenu);
        }
    });
    
    container.appendChild(fabMenu);
    container.appendChild(fabBtn);
    
    startNotificationSystem();
    
    const cleanupPullToRefresh = () => {
        main.removeEventListener('touchstart', handleTouchStart);
        main.removeEventListener('touchmove', handleTouchMove);
        main.removeEventListener('touchend', handleTouchEnd);
        main.removeEventListener('mousedown', handleMouseDown);
        main.removeEventListener('mousemove', handleMouseMove);
        main.removeEventListener('mouseup', handleMouseUp);
    };
    
    return { 
        element: container, 
        cleanup: () => {
            reloadFeed = null;
            onNotifChange = null;
            stopNotificationSystem();
            cleanupPullToRefresh();
        }
    };
}

async function switchAccount(next) {
    if (next === currentAccount() || (next === ADULT_ACCOUNT && !isAdult())) return;
    await SettingsDB.set('twitter_account', next);
    storedAccount = next;
    createToast(next === ADULT_ACCOUNT ? '已切換到成年小帳' : '已切換到主帳');
    await Router.handleRoute(); // 重畫目前這頁，改讀另一個帳號的資料
}

async function openCharacterMenu() {
    const [userMasks, charMasks, settings] = await Promise.all([
        UsersDB.getAll(),
        CharactersDB.getAll(),
        SettingsDB.getAll()
    ]);
    
    const avatarGradient = settings.avatarGradient || 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    
    const allOptions = [];
    
    if (userMasks.length > 0) {
        userMasks.forEach(user => {
            allOptions.push({
                avatar: avatarGradient,
                label: user.name || '未命名面具',
                value: selectedCharacterId === `user_${user.id}` ? '目前' : undefined,
                onClick: () => {
                    selectedCharacterId = `user_${user.id}`;
                    createToast(`已切換為 ${user.name || '未命名面具'}`);
                }
            });
        });
    }
    
    if (charMasks.length > 0) {
        charMasks.forEach(char => {
            allOptions.push({
                avatar: avatarGradient,
                label: char.name || '未命名角色',
                value: selectedCharacterId === `char_${char.id}` ? '目前' : undefined,
                onClick: () => {
                    selectedCharacterId = `char_${char.id}`;
                    createToast(`已切換為 ${char.name || '未命名角色'}`);
                }
            });
        });
    }
    
    // 只有成年才看得到帳號切換；未成年的選單和以前完全一樣
    const account = currentAccount();
    const accountSection = isAdult() && adultFeaturesOn() ? [{
        title: '帳號',
        items: [
            { avatar: DEFAULT_AVATAR, label: '主帳', value: account === ADULT_ACCOUNT ? undefined : '目前', onClick: () => switchAccount('main') },
            { avatar: ADULT_AVATAR, label: '成年小帳（18+）', value: account === ADULT_ACCOUNT ? '目前' : undefined, onClick: () => switchAccount(ADULT_ACCOUNT) }
        ]
    }] : [];

    const mySection = {
        title: '我的',
        items: [
            { icon: 'bookmark', label: '書籤', onClick: () => Router.navigate('/twitter/bookmarks') },
            { icon: 'edit', label: '編輯個人檔案', onClick: editProfile }
        ]
    };

    const menu = createKakaoSideMenu({
        title: '選單',
        sections: [
            ...accountSection,
            mySection,
            {
                title: '以不同角色瀏覽',
                items: allOptions
            }
        ]
    });
    menu.open();
}

async function renderTwitterBookmarks() {
    await loadAccount();
    bookmarks = await getBookmarks();
    
    const container = createElement('div', 'twitter-app');
    
    const header = createElement('header', 'top-bar');
    header.innerHTML = `
        <button class="icon-btn" aria-label="返回"><i class="fas fa-chevron-left"></i></button>
        <div class="logo"><i class="fab fa-twitter"></i></div>
        <button class="icon-btn" aria-label="選單" style="visibility:hidden"><i class="fas fa-bars"></i></button>
    `;
    
    header.querySelector('.icon-btn').onclick = () => Router.navigate('/twitter');
    container.appendChild(header);
    
    const main = createElement('main', 'content');
    
    const titleCard = createElement('section', 'card');
    titleCard.innerHTML = `
        <div class="tweet-header">
            <div>
                <span class="tweet-author">書籤</span>
            </div>
        </div>
    `;
    main.appendChild(titleCard);
    
    const feedContainer = createElement('div', 'feed-container');
    container.dataset.account = currentAccount();
    await renderBookmarksList(feedContainer);
    main.appendChild(feedContainer);
    
    container.appendChild(main);
    
    return { element: container, cleanup: null };
}

async function renderTwitterNotifications() {
    await loadAccount();
    notifications = await getNotifications();
    
    const container = createElement('div', 'twitter-app');
    
    const header = createElement('header', 'top-bar');
    header.innerHTML = `
        <button class="icon-btn" aria-label="返回"><i class="fas fa-chevron-left"></i></button>
        <div class="logo"><i class="fab fa-twitter"></i></div>
        <button class="icon-btn" aria-label="選單" style="visibility:hidden"><i class="fas fa-bars"></i></button>
    `;
    
    header.querySelector('.icon-btn').onclick = () => Router.navigate('/twitter');
    container.appendChild(header);
    
    const main = createElement('main', 'content');
    
    const titleCard = createElement('section', 'card');
    titleCard.innerHTML = `
        <div class="tweet-header">
            <div>
                <span class="tweet-author">通知</span>
            </div>
        </div>
    `;
    main.appendChild(titleCard);
    
    const feedContainer = createElement('div', 'feed-container');
    container.dataset.account = currentAccount();
    await renderNotificationsList(feedContainer);
    // 列表已經用「未讀」樣式畫好了，看過就全部標成已讀，首頁鈴鐺的紅點才會消失
    if (notifications.some(n => !n.read)) {
        notifications.forEach(n => { n.read = true; });
        await saveNotifications();
    }
    main.appendChild(feedContainer);
    
    container.appendChild(main);
    
    startNotificationSystem();
    
    return { element: container, cleanup: stopNotificationSystem };
}

// 對話串：往上是它回覆的那些推文，中間是被點開的這則，往下是直接回覆它的推文
async function renderTwitterThread({ id }) {
    await loadAccount();

    const container = createElement('div', 'twitter-app');
    container.dataset.account = currentAccount();

    const header = createElement('header', 'top-bar');
    header.innerHTML = `
        <button class="icon-btn" aria-label="返回"><i class="fas fa-chevron-left"></i></button>
        <div class="logo"><i class="fab fa-twitter"></i></div>
        <button class="icon-btn" aria-label="選單" style="visibility:hidden"><i class="fas fa-bars"></i></button>
    `;
    // 直接開著這頁重新整理時沒有上一頁可退，就回動態首頁
    header.querySelector('.icon-btn').onclick = () => (Router.history.length ? Router.back() : Router.navigate('/twitter'));
    container.appendChild(header);

    const main = createElement('main', 'content');
    const titleCard = createElement('section', 'card');
    titleCard.innerHTML = `
        <div class="tweet-header">
            <div>
                <span class="tweet-author">對話串</span>
            </div>
        </div>
    `;
    main.appendChild(titleCard);

    const feedContainer = createElement('div', 'feed-container');
    main.appendChild(feedContainer);
    container.appendChild(main);

    let firstDraw = true;
    const draw = async () => {
        // 按讚、書籤、回覆都靠這些清單存檔，所以每次畫之前都重新讀
        [userTweets, npcTweets, bookmarks] = await Promise.all([getUserTweets(), getNpcTweets(), getBookmarks()]);
        const profile = await getProfile();
        const { focus, ancestors, missingParent, replies } = buildThread(id, [...userTweets, ...npcTweets], bookmarks);

        feedContainer.innerHTML = '';
        if (!focus) {
            feedContainer.appendChild(createEmptyState('chat_bubble', '找不到這則推文', '它可能已經被刪除了'));
            return;
        }

        const list = createElement('section', 'feed');
        const add = (tweet, className) => {
            const el = createTweetEl(tweet, profile, isTweetBookmarked(tweet.id || tweet.timestamp));
            if (className) el.classList.add(className);
            bindTweetActions(el, tweet);
            bindBookmarkToggle(el, tweet);
            list.appendChild(el);
            return el;
        };
        const note = (text) => {
            const el = createElement('div', 'thread-note');
            el.textContent = text;
            list.appendChild(el);
        };

        if (missingParent) note(`回覆 ${missingParent.handle || missingParent.author || ''} 的推文已不存在`);
        ancestors.forEach(t => add(t));
        const focusEl = add(focus, 'is-focus');
        note(replies.length ? `${replies.length} 則回覆` : '還沒有回覆');
        replies.forEach(t => add(t));
        feedContainer.appendChild(list);

        // 上面還有推文時，一打開就停在被點開的這則，上層往上滑才看得到
        if (firstDraw && (ancestors.length || missingParent)) requestAnimationFrame(() => focusEl.scrollIntoView({ block: 'start' }));
        firstDraw = false;
    };

    reloadFeed = draw; // 發文／回覆／追蹤後重畫這一串
    onTweetDeleted = draw;
    await draw();

    return { element: container, cleanup: () => { reloadFeed = null; onTweetDeleted = null; } };
}

export default {
    id: 'twitter',
    name: 'Twitter',
    icon: 'tag',
    routes: [
        { path: '/twitter', render: renderTwitterHome },
        { path: '/twitter/bookmarks', render: renderTwitterBookmarks },
        { path: '/twitter/notifications', render: renderTwitterNotifications },
        { path: '/twitter/thread/:id', render: renderTwitterThread }
    ],
    navItem: {
        label: 'Twitter',
        icon: 'tag',
        path: '/twitter',
        showInNav: true,
        order: 6
    },
    stylesPath: 'js/apps/twitter/style.css'
};