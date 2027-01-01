import { minorSafetyPrompt, isRestricted } from './core/age-gate.js';
import { withReplyLanguage } from './core/i18n.js';
import Router from './router.js';
import { SettingsDB, ChatsDB, CharactersDB, UsersDB, HealthDB, ZiweiCacheDB } from './db.js';
import { loadWorldInfoContext } from './core/world-info-loader.js';
import { characterSheet } from './core/character-sheet.js';
import { modelPrompt } from './core/model-identity.js';
import { generateRPPrompt, buildResponseModePrompt, getResponseMode, withResponseReminder, mergeReplyParts } from './constants/rp-system-prompt.js';
import { stripReasoning } from './core/reasoning-filter.js';
import { normalizeState, splitVars, applyUpdates, tick, promptFor, snapshot, today } from './core/world-vars.js';
import { contentOf, reasoningOf, sseData, parseWholeResponse, parseSseText, describeEmpty, shouldVerifyReply } from './core/api-response.js';
import { normalizeApiBase, apiErrorMessage } from './core/api-url.js';
import { penaltyParams, postChat } from './core/penalty.js';
import { buildMemoryFilters } from './core/memory-prefs.js';
import { inRoom, isWorldRoom } from './core/chat-rooms.js';
import { loadActivityContext } from './core/activity-context.js';
import { MEMORY_SOURCES } from './core/memory-sources.js';
import { buildRealWorldContext } from './core/real-world-context.js';
import { getDislikePrompt } from './core/dislikes.js';
import { describeRecentShopping, describeGiftMessage, GIFT_REPLY_HINT } from './core/gift-ideas.js';
import { fundPromptFor } from './core/fund.js';
import { incomePromptFor } from './core/char-income.js';
import { PeriodCalculator } from './core/period-calculator.js';
import { createErrorModal } from './components.js';
import { mcpManager } from './core/mcp-client.js';

// 非文字訊息轉成文字描述，讓角色知道使用者傳了什麼（文字訊息原樣回傳）
// 歷史裡舊的回覆如果帶著思考過程，模型會照著繼續輸出；送給模型前先去掉（去完是空的就保留原文）
function cleanAssistantText(text) {
    return typeof text === 'string' ? (stripReasoning(text) || text) : text;
}

export function describeMessageForAI(m) {
    const meta = m.meta || {};
    switch (m.type) {
        case 'sticker': return `[貼圖：${meta.name || m.content}]`;
        case 'image': return `[圖片：${m.content || '一張圖片'}]`;
        case 'card': return `[卡片：${[meta.title, meta.desc, meta.url].filter((v, i, all) => v && all.indexOf(v) === i).join('，') || m.content}]${meta.text ? '\n【卡片內容】\n' + meta.text : ''}`; // meta.text：分享同人文時附上的全文
        case 'gift': return describeGiftMessage(meta, m.content);
        case 'transfer': return `[轉帳：$${Number(meta.amount || 0).toLocaleString()}${meta.note ? '，備註：' + meta.note : ''}]`;
        case 'icon': return `[圖示：${meta.name || m.content}]`;
        case 'video': return `[影片：${meta.name || m.content}]`;
        case 'audio':
            if (meta.kind === 'music') return `[音樂：${meta.caption || m.content}]`;
            return meta.transcript ? `[語音訊息，內容：${meta.transcript}]` : '[語音訊息，無法辨識內容]';
        case 'file': return `[檔案：${meta.name || m.content}]`;
        case 'location': return `[位置：${meta.label || '位置'}（${Number(meta.lat).toFixed(4)}, ${Number(meta.lng).toFixed(4)}）]`;
        default: return m.content;
    }
}

const APIClient = {
    showError(errorInfo) {
        const info = typeof errorInfo === 'string' 
            ? { message: errorInfo } 
            : errorInfo;
        createErrorModal({
            title: info.title || 'API 錯誤',
            message: info.message,
            details: info.details || '',
            timestamp: new Date().toISOString()
        });
    },
    
    async getSettings() {
        const settings = await SettingsDB.getAll();
        if (settings.api_url) settings.api_url = normalizeApiBase(settings.api_url); // 舊的設定可能多了斜線或 /v1
        return settings;
    },
    
    async getCharacterData(chatId) {
        const chat = await ChatsDB.getById(chatId);
        if (!chat || !chat.character_id) return null;
        
        const character = await CharactersDB.getById(chat.character_id);
        return inRoom(character, chat);
    },
    
    async getUserData(chatId) {
        const chat = await ChatsDB.getById(chatId);
        if (!chat || !chat.bound_user_id) return null;
        
        const user = await UsersDB.getById(chat.bound_user_id);
        return user;
    },
    
    async buildMessages(chatId, userMessage, settings, messages, memoryContext = null, characterData = null, userData = null) {
        const systemMessages = [];
        
        const chat = await ChatsDB.getById(chatId);
        
        if (chat && chat.enable_real_world_info) {
            const realWorldInfo = await buildRealWorldContext(chat);
            if (realWorldInfo) {
                systemMessages.push({
                    role: 'system',
                    content: realWorldInfo
                });
            }
        }
        
        if (chat && chat.bound_user_id) {
            try {
                const memoryTemplate = await HealthDB.getMemoryTemplate(chat.bound_user_id);
                const prediction = await PeriodCalculator.shouldRemind(chat.bound_user_id);
                
                if (memoryTemplate || prediction) {
                    const healthContext = PeriodCalculator.buildHealthContext(prediction, memoryTemplate);
                    if (healthContext) {
                        systemMessages.push({
                            role: 'system',
                            content: healthContext
                        });
                    }
                }
            } catch (e) {
            }
        }
        
        const activityContext = await loadActivityContext();
        if (activityContext) systemMessages.push({ role: 'system', content: activityContext });

        if (characterData?.ziwei_cache_id) {
            try {
                const ziweiCache = await ZiweiCacheDB.getById(characterData.ziwei_cache_id);
                
                if (ziweiCache && !ziweiCache.is_stale) {
                    const ziweiContext = this.buildZiweiContext(ziweiCache);
                    if (ziweiContext) {
                        systemMessages.push({
                            role: 'system',
                            content: ziweiContext
                        });
                    }
                }
            } catch (e) {
                console.error('[API] Ziwei context injection failed:', e);
            }
        }
        
        // 宅家的精力值偏低時，讓角色知道使用者的狀態（只有低精力才提示，避免每句都被干擾）
        try {
            const home = await SettingsDB.get('home_state');
            if (home && typeof home.energy === 'number') {
                // 精力只在開啟宅家時才會結算自然恢復，這裡用基本速度（每 6 分鐘 +1，不含家具加成）估算現在的值
                const regen = Math.max(0, Math.floor((Date.now() - (home.energyTs || Date.now())) / (6 * 60000)));
                const energy = Math.min(100, home.energy + regen);
                if (energy <= 30) {
                    systemMessages.push({ role: 'system', content: '【使用者近況】使用者在「宅家」裡的精力值偏低（' + energy + '%），看起來有點疲憊。可以自然地關心他，必要時提醒他休息，但不要每句話都提。' });
                }
            }
        } catch (e) { /* 讀不到就略過 */ }

        const minorPrompt = minorSafetyPrompt();
        if (minorPrompt) {
            systemMessages.push({ role: 'system', content: minorPrompt });
        }

        const charName = characterData?.name || 'AI';
        const rpPrompt = generateRPPrompt(charName);
        systemMessages.push({
            role: 'system',
            content: rpPrompt
        });
        
        const modePrompt = buildResponseModePrompt(chat?.response_mode, chat?.custom_response_prompt);
        if (modePrompt) {
            systemMessages.push({
                role: 'system',
                content: modePrompt
            });
        }
        
        const worldInfoOptions = {};
        if (characterData?.id) {
            worldInfoOptions.characterId = characterData.id;
        }
        if (userData?.id) {
            worldInfoOptions.userId = userData.id;
        }
        const worldInfoContext = await loadWorldInfoContext(chatId, userMessage, worldInfoOptions);
        
        const frontEntries = worldInfoContext.filter(e => e.priority === 'front');
        const middleEntries = worldInfoContext.filter(e => e.priority === 'middle');
        const backEntries = worldInfoContext.filter(e => e.priority === 'back');
        
        for (const entry of frontEntries) {
            if (entry.isForbidden) {
                systemMessages.push({
                    role: 'system',
                    content: `[FORBIDDEN]\n${entry.content}\n[/FORBIDDEN]`
                });
            } else {
                systemMessages.push({
                    role: 'system',
                    content: `[${entry.name}]\n${entry.content}`
                });
            }
        }
        
        let promptContent = '';
        if (characterData) {
            const sheet = characterSheet(characterData);
            if (sheet) promptContent += sheet + '\n\n';
            if (characterData.personality) {
                promptContent += characterData.personality;
            }
            if (characterData.scenario) {
                promptContent += '\n\n場景設定:\n' + characterData.scenario;
            }
        }
        
        if (memoryContext && memoryContext.length > 0) {
            const maxChars = Math.min(2000, (settings.context_size || 4096) * 0.3);
            let usedChars = 0;
            const memoryLines = [];
            for (const m of memoryContext) {
                const sanitized = (m.displayContent || m.content || '').replace(/[\r\n]/g, ' ').replace(/\[.*?\]/g, '');
                const source = m.source_app && m.source_app !== 'chat' ? MEMORY_SOURCES.find(s => s.id === m.source_app)?.name : '';
                const line = `- ${source ? '（' + source + '）' : ''}${sanitized}`;
                if (usedChars + line.length > maxChars) break;
                memoryLines.push(line);
                usedChars += line.length;
            }
            if (memoryLines.length > 0) {
                promptContent += `\n\n[Related Memories]\n${memoryLines.join('\n')}`;
            }
        }
        
        if (promptContent) {
            systemMessages.push({
                role: 'system',
                content: promptContent
            });
        }
        
        for (const entry of middleEntries) {
            systemMessages.push({
                role: 'system',
                content: `[${entry.name}]\n${entry.content}`
            });
        }
        
        // 模型支援視覺時，把最近 3 張圖片真的送給模型；其餘退回文字標記
        // 最後一則使用者文字訊息已經存在資料庫裡（傳送時就存了），下面會再把它（附上回應格式提醒）接在最後，
        // 所以這裡先從歷史拿掉，避免同一句話在提示詞裡出現兩次
        const lastStored = messages[messages.length - 1];
        const historyMessages = (lastStored && lastStored.role === 'user' && (!lastStored.type || lastStored.type === 'text') && lastStored.content === userMessage)
            ? messages.slice(0, -1)
            : messages;
        const visionIds = new Set(settings.vision_enabled
            ? historyMessages.filter(m => m.type === 'image' && m.meta?.src).slice(-3).map(m => m.id)
            : []);
        const conversationMessages = mergeReplyParts(historyMessages).map(m => ({
            role: m.role,
            content: visionIds.has(m.id)
                ? [
                    { type: 'text', text: m.content || '圖片' },
                    { type: 'image_url', image_url: { url: m.meta.src } }
                ]
                : (m.role === 'assistant' ? cleanAssistantText(describeMessageForAI(m)) : describeMessageForAI(m))
        }));
        
        const backMessages = backEntries.map(entry => ({
            role: 'system',
            content: `[${entry.name}]\n${entry.content}`
        }));
        // 用戶剛送了禮物的那一輪：提醒要自然反應（不誇張、不立刻回禮）
        if (lastStored?.type === 'gift' && lastStored.role === 'user') backMessages.push({ role: 'system', content: GIFT_REPLY_HINT });
        // 最近在購物 App 的事（收下、真的買了、不需要的禮物）：讓角色可以自然地帶到
        const otherWorld = isWorldRoom(chat);
        if (characterData?.id && !otherWorld) {
            const shopText = describeRecentShopping(await SettingsDB.get('shop_records'), characterData.id);
            if (shopText) backMessages.push({ role: 'system', content: shopText });
            const fundText = fundPromptFor(await SettingsDB.get('shared_funds'), characterData);
            if (fundText) backMessages.push({ role: 'system', content: fundText });
            const incomeText = incomePromptFor(await SettingsDB.get('char_income_plans'), characterData);
            if (incomeText) backMessages.push({ role: 'system', content: incomeText });
        }
        // 對方現在戴著的美甲（約會的美甲店做的）：聊天室的角色也看得到，可以自然地帶到。只有做過美甲才會載入約會的模組
        if (characterData?.id && !otherWorld && !isRestricted('dating')) {
            try {
                const key = userData?.id || 'me';
                const [salonAll, oldAll] = await Promise.all([SettingsDB.get('dating_nailsalon'), SettingsDB.get('dating_nails')]);
                if (salonAll?.[key] || oldAll?.[key]) {
                    const { loadSalon, nailsPromptFor } = await import('./apps/dating/nail-salon.js');
                    const nailText = nailsPromptFor(await loadSalon({ get: k => SettingsDB.get(k) }, key));
                    if (nailText) backMessages.push({ role: 'system', content: nailText });
                }
            } catch (e) { console.warn('[Chat] 讀不到美甲資料，略過：', e); }
        }
        // 角色現在在做什麼（只有使用者開了工作時間的角色才有；用已經排好的行程、不呼叫 AI；沒開的角色不會載入這個模組）
        if (characterData?.work?.enabled) {
            try {
                const { statusPromptFor } = await import('./core/char-schedule-live.js');
                const workText = await statusPromptFor(characterData);
                if (workText) backMessages.push({ role: 'system', content: workText });
            } catch (e) { console.warn('[Chat] 讀不到角色行程，略過：', e); }
        }
        // 用戶討厭的事：不靠檢索，每次都帶，放在最後
        const dislikeText = await getDislikePrompt();
        if (dislikeText) backMessages.push({ role: 'system', content: dislikeText });
        backMessages.push({ role: 'system', content: modelPrompt(settings.model) });

        return [
            ...systemMessages,
            ...conversationMessages,
            { role: 'user', content: withResponseReminder(userMessage, chat?.response_mode, chat?.custom_response_prompt) },
            ...backMessages
        ];
    },
    
    // 輸出的 token 上限：預設看上下文大小；回應模式（例如單句）有自己的上限時以它為準
    outputLimit(settings) {
        return Math.min(4096, settings.output_max_tokens || settings.context_size || 4096);
    },

    // 世界狀態（變量）：把目前的數值帶給角色；回覆裡回報的加減由程式算好，再把那一段拿掉
    async withWorldState(chatId, apiMessages, onComplete) {
        const { ChatsDB } = await import('./db.js');
        const state = tick(normalizeState((await ChatsDB.getById(chatId)).world_state), today()).state;
        const prompt = promptFor(state);
        if (!prompt) return onComplete;
        apiMessages.push({ role: 'system', content: prompt });
        await ChatsDB.update(chatId, { world_state: state });
        return async content => {
            const { text, lines } = splitVars(content);
            if (!lines.length) return onComplete(text);
            const latest = normalizeState((await ChatsDB.getById(chatId)).world_state);
            const result = applyUpdates(latest, lines);
            await ChatsDB.update(chatId, { world_state: result.state });
            return onComplete(text || '…', { world: { before: snapshot(latest), changes: result.changes, fired: result.fired } });
        };
    },

    async stream(chatId, userMessage, onChunk, onComplete, onError, options = {}) {
        const settings = await this.getSettings();
        
        if (!settings.api_url || !settings.api_key) {
            const errorMsg = 'API URL 或 API Key 未設定。請前往設定頁面進行配置。';
            onError(errorMsg);
            this.showError({ message: errorMsg, title: '設定錯誤' });
            return;
        }
        
        const { MessagesDB, CharactersDB, UsersDB, ChatsDB } = await import('./db.js');
        const messages = await MessagesDB.getByChatId(chatId);
        
        const chat = await ChatsDB.getById(chatId);
        settings.output_max_tokens = getResponseMode(chat?.response_mode, chat?.custom_response_prompt).maxTokens || undefined;
        const enabledMcpIds = chat?.enabled_mcp_ids || null;
        
        let characterData = null;
        if (options.characterId) {
            characterData = inRoom(await CharactersDB.getById(options.characterId), chat);
        } else {
            characterData = await this.getCharacterData(chatId);
        }
        
        let userData = null;
        if (characterData?.bound_user_id) {
            userData = await UsersDB.getById(characterData.bound_user_id);
        } else {
            userData = await this.getUserData(chatId);
        }
        
        let memoryContext = null;
        if (settings.memory_enabled && window.App?.memorySystem) {
            try {
                // 只取這個角色自己的記憶，避免其他角色的對話內容混進來
                // 套用「記憶設定」的來源／虛構內容偏好；其他 App 寫入的記憶會標示來源
                memoryContext = await window.App.memorySystem.retrieveMemories(
                    userMessage, chatId, 5, await buildMemoryFilters({ characterId: characterData?.id, chatId })
                );
            } catch {
                memoryContext = null;
            }
        }

        await mcpManager.loadConfigs();
        const characterId = characterData?.id || null;
        const mcpTools = chat?.mcp_enabled === false ? [] : mcpManager.getToolsForLLM(characterId, enabledMcpIds);
        
        const apiMessages = await this.buildMessages(chatId, userMessage, settings, messages, memoryContext, characterData, userData);
        if (chat?.world_state?.enabled && !chat.is_group) onComplete = await this.withWorldState(chatId, apiMessages, onComplete);
        
        try {
            const requestBody = {
                model: settings.model || 'gpt-3.5-turbo',
                messages: withReplyLanguage(apiMessages),
                temperature: settings.temperature || 0.7,
                top_p: settings.top_p || 1.0,
                ...penaltyParams(settings),
                max_tokens: this.outputLimit(settings),
                stream: true
            };

            if (mcpTools.length > 0) {
                requestBody.tools = mcpTools;
                requestBody.tool_choice = 'auto';
            }

            const response = await postChat(`${settings.api_url}/v1/chat/completions`, {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${settings.api_key}`
            }, requestBody);

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(apiErrorMessage(settings.api_url, response.status, errorData.error?.message || `API 錯誤: ${response.status}`, errorData.error?.metadata));
            }
            
            await this.processStreamWithTools(response, apiMessages, settings, characterData, onChunk, onComplete, onError);
            
        } catch (error) {
            const errorMsg = error.message || '連線失敗，請檢查網路設定。';
            onError(errorMsg);
            this.showError({
                message: errorMsg,
                title: 'API 請求失敗',
                details: error.stack || ''
            });
        }
    },
    
    // 單次補全（用串流接收、回傳完整文字），供總結、思維鏈、日記、劇場等輔助功能使用；失敗時丟出 Error
    async complete(messages, options = {}) {
        const settings = await this.getSettings();
        if (!settings.api_url || !settings.api_key) {
            throw new Error('API URL 或 API Key 未設定。請前往設定頁面進行配置。');
        }
        const response = await fetch(`${settings.api_url}/v1/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${settings.api_key}`
            },
            body: JSON.stringify({
                model: settings.model || 'gpt-3.5-turbo',
                messages: withReplyLanguage(messages),
                temperature: options.temperature ?? settings.temperature ?? 0.7,
                max_tokens: options.maxTokens || 1024,
                // 用串流接收：整段生成完才回第一個位元組的話，慢速／免費模型寫長內容（劇場一次 4000 token）時連線會閒置太久，
                // iPhone（約 60 秒）與 Cloudflare 代理（約 100 秒）會直接斷線，畫面上什麼都跑不出來。
                // 資料一路流過來就不會被當成閒置；下面照樣處理「服務忽略串流、回整包 JSON」的情況。
                stream: true
            })
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(apiErrorMessage(settings.api_url, response.status, errorData.error?.message || `API 錯誤: ${response.status}`, errorData.error?.metadata));
        }
        const raw = await response.text();
        let data;
        try { data = JSON.parse(raw); } catch (_) {
            // 有些服務忽略 stream:false、回的是 SSE 文字
            const sse = parseSseText(raw);
            data = { choices: [{ message: { content: sse.content, reasoning_content: sse.reasoning }, finish_reason: sse.finishReason }], _raw: raw.slice(0, 300) };
        }
        const choice = data.choices?.[0];
        const text = stripReasoning(contentOf(choice));
        if (!text) throw new Error(describeEmpty({ raw: data._raw || JSON.stringify(data), reasoning: reasoningOf(choice), finishReason: choice?.finish_reason }));
        return text;
    },

    async processStreamWithTools(response, apiMessages, settings, characterData, onChunk, onComplete, onError, options = {}) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullContent = '';
                let toolCalls = [];
        let currentToolCall = null;
        let buffer = '';
        let rawText = ''; // 原始回應的開頭（服務不支援串流、回整包 JSON 時用得到，也方便回報問題）
        let reasoningSeen = false;
        let finishReason = '';
        
        const processLine = (line) => {
            const data = sseData(line);
            if (data === null) return;
            if (data === '[DONE]') return;
            
            try {
                const parsed = JSON.parse(data);
                const delta = parsed.choices?.[0]?.delta;
                
                const choice0 = parsed.choices?.[0];
                if (reasoningOf(choice0)) reasoningSeen = true;
                if (choice0?.finish_reason) finishReason = choice0.finish_reason;
                const textPiece = contentOf(choice0);
                // 不逐字顯示：想完（去掉思考內容）才一次送出最終的對話，畫面上不會出現思考過程或中間草稿
                if (textPiece) fullContent += textPiece;
                
                if (delta?.tool_calls) {
                    for (const toolCallDelta of delta.tool_calls) {
                        const index = toolCallDelta.index;
                        
                        if (!toolCalls[index]) {
                            toolCalls[index] = {
                                id: toolCallDelta.id,
                                type: 'function',
                                function: {
                                    name: '',
                                    arguments: ''
                                }
                            };
                        }
                        
                        if (toolCallDelta.id) {
                            toolCalls[index].id = toolCallDelta.id;
                        }
                        if (toolCallDelta.function?.name) {
                            toolCalls[index].function.name = toolCallDelta.function.name;
                        }
                        if (toolCallDelta.function?.arguments) {
                            toolCalls[index].function.arguments += toolCallDelta.function.arguments;
                        }
                    }
                }
            } catch (e) {
            }
        };
        
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            const chunkText = decoder.decode(value, { stream: true });
            if (rawText.length < 20000) rawText += chunkText;
            buffer += chunkText;
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            
            for (const line of lines) {
                processLine(line);
            }
        }
        
        buffer += decoder.decode();
        if (buffer.trim()) {
            processLine(buffer);
        }
        if (!fullContent && toolCalls.length === 0) {
            const whole = parseWholeResponse(rawText);
            if (whole && whole.content) {
                fullContent = whole.content;
            } else {
                onError(describeEmpty({ raw: rawText, reasoning: reasoningSeen || whole?.reasoning, finishReason: finishReason || whole?.finishReason }));
                return;
            }
        }
        
        if (toolCalls.length > 0) {
            await this.handleToolCalls(toolCalls, apiMessages, settings, characterData, onChunk, onComplete, onError);
        } else if (fullContent) {
            const finalContent = stripReasoning(fullContent);
            if (!finalContent) {
                onError('模型只輸出了思考過程、沒有正式回覆，請重新生成');
            } else if (!shouldVerifyReply(settings, options)) {
                onComplete(finalContent);
            } else {
                await this.verifyReply(apiMessages, finalContent, settings, characterData, onChunk, onComplete, onError);
            }
        } else {
            onComplete('');
        }
    },
    
    async verifyReply(apiMessages, draftContent, settings, characterData, onChunk, complete, onError) {
        // 檢查那一輪只重寫給人看的話；數值回報沿用草稿的，免得被檢查掉或算兩次
        const { text: draft, block } = splitVars(draftContent);
        const onComplete = block ? content => complete(splitVars(content).text + '\n' + block) : complete;
        const verifyMessages = [
            ...apiMessages,
            { role: 'assistant', content: draft },
            {
                role: 'user',
                content: '請檢查你剛才的那則回覆：句子是否完整、語氣是否符合角色、是否使用自然口語（避免文言文或書面語）。同時確認回覆的格式與長度符合上面最後一則使用者訊息結尾的「回應格式」要求。如果沒有問題，就直接原樣重複一次；如果有問題，修正後重新輸出完整回覆。只輸出回覆內容本身，不要解釋或說明。'
            }
        ];
        
        try {
            const response = await postChat(`${settings.api_url}/v1/chat/completions`, {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${settings.api_key}`
            }, {
                model: settings.model || 'gpt-3.5-turbo',
                messages: withReplyLanguage(verifyMessages),
                temperature: settings.temperature || 0.7,
                top_p: settings.top_p || 1.0, // 不帶 penalty：這裡要模型能原樣重複
                max_tokens: this.outputLimit(settings),
                stream: true
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error?.message || `API 錯誤: ${response.status}`);
            }
            
            // 檢查那一輪若只回了思考過程（沒有正式內容），沿用原本的草稿，不要當成錯誤
            await this.processStreamWithTools(response, verifyMessages, settings, characterData, onChunk, onComplete, () => onComplete(draft), { skipVerify: true });
            
        } catch (error) {
            console.error('[API] Reply verification failed, using draft:', error);
            onComplete(draft);
        }
    },
    
    async handleToolCalls(toolCalls, apiMessages, settings, characterData, onChunk, onComplete, onError) {
        const toolMessages = [];
        
        const context = {
            characterId: characterData?.id || null,
            characterName: characterData?.name || null,
            characterPersonality: characterData?.personality || null
        };
        
        for (const toolCall of toolCalls) {
            const toolName = toolCall.function.name;
            let toolArgs = {};
            
            try {
                toolArgs = JSON.parse(toolCall.function.arguments);
            } catch (e) {
                toolArgs = {};
            }
            
            const tool = mcpManager.findToolByName(toolName);
            
            if (tool) {
                try {
                    const result = await mcpManager.callTool(tool.mcpId, toolName, toolArgs, context);
                    
                    toolMessages.push({
                        role: 'tool',
                        tool_call_id: toolCall.id,
                        name: toolName,
                        content: JSON.stringify(result.success ? result.result : { error: result.error })
                    });
                } catch (error) {
                    toolMessages.push({
                        role: 'tool',
                        tool_call_id: toolCall.id,
                        name: toolName,
                        content: JSON.stringify({ error: error.message })
                    });
                }
            } else {
                toolMessages.push({
                    role: 'tool',
                    tool_call_id: toolCall.id,
                    name: toolName,
                    content: JSON.stringify({ error: `Tool ${toolName} not found` })
                });
            }
        }
        
        apiMessages.push({
            role: 'assistant',
            tool_calls: toolCalls
        });
        
        for (const toolMsg of toolMessages) {
            apiMessages.push(toolMsg);
        }
        
        try {
            const followUpResponse = await postChat(`${settings.api_url}/v1/chat/completions`, {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${settings.api_key}`
            }, {
                model: settings.model || 'gpt-3.5-turbo',
                messages: withReplyLanguage(apiMessages),
                temperature: settings.temperature || 0.7,
                top_p: settings.top_p || 1.0,
                ...penaltyParams(settings),
                max_tokens: this.outputLimit(settings),
                stream: true
            });

            if (!followUpResponse.ok) {
                const errorData = await followUpResponse.json().catch(() => ({}));
                throw new Error(apiErrorMessage(settings.api_url, followUpResponse.status, errorData.error?.message || `API 錯誤: ${followUpResponse.status}`, errorData.error?.metadata));
            }
            
            await this.processStreamWithTools(followUpResponse, apiMessages, settings, characterData, onChunk, onComplete, onError);
            
        } catch (error) {
            const errorMsg = error.message || '工具調用後續處理失敗。';
            onError(errorMsg);
            this.showError({
                message: errorMsg,
                title: 'API 請求失敗',
                details: error.stack || ''
            });
        }
    },
    
    async groupStream(chatId, userMessage, memberCharacterIds, callbacks) {
        const promises = memberCharacterIds.map((memberId, index) => {
            return this.stream(chatId, userMessage,
                callbacks[index].onChunk,
                callbacks[index].onComplete,
                callbacks[index].onError,
                { characterId: memberId }
            );
        });
        return Promise.allSettled(promises);
    },
    
    async groupBuildMessages(chatId, userMessage, characterId, settings, messages, memoryContext = null) {
        const { CharactersDB, UsersDB } = await import('./db.js');
        const characterData = characterId ? await CharactersDB.getById(characterId) : null;
        let userData = null;
        if (characterData?.bound_user_id) {
            userData = await UsersDB.getById(characterData.bound_user_id);
        }
        return this.buildMessages(chatId, userMessage, settings, messages, memoryContext, characterData, userData);
    },
    
    async testConnection() {
        const settings = await this.getSettings();
        
        if (!settings.api_url) {
            return { success: false, message: 'API URL 未設定' };
        }
        
        try {
            const response = await fetch(`${settings.api_url}/v1/models`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${settings.api_key || ''}`
                }
            });
            
            if (response.ok) {
                return { success: true, message: '連線成功' };
            } else {
                return { success: false, message: `錯誤: ${response.status}` };
            }
        } catch (error) {
            return { success: false, message: error.message || '連線失敗' };
        }
    },
    
    buildZiweiContext(cache) {
        const { fortune_summary, liu_ri_temple, events, sihua } = cache;
        
        if (!fortune_summary || !liu_ri_temple) return null;
        
        let context = '[今日命理提示]\n';
        context += `流日命宮：${liu_ri_temple}\n`;
        context += `整體運勢：${fortune_summary.daily || '暫無資料'}\n`;
        // 命盤本身與流年焦點（由真實排盤產生；舊版快取沒有這兩欄就略過）
        if (fortune_summary.base) context += `命盤：${fortune_summary.base}\n`;
        if (fortune_summary.yearly) context += `流年：${fortune_summary.yearly}\n`;
        
        if (sihua) {
            const sihuaParts = [];
            if (sihua.祿) sihuaParts.push(`祿(${sihua.祿})`);
            if (sihua.權) sihuaParts.push(`權(${sihua.權})`);
            if (sihua.科) sihuaParts.push(`科(${sihua.科})`);
            if (sihua.忌) sihuaParts.push(`忌(${sihua.忌})`);
            if (sihuaParts.length > 0) {
                context += `四化：${sihuaParts.join(' ')}\n`;
            }
        }
        
        if (events && events.length > 0) {
            const topEvents = events.filter(e => e.confidence > 0.7).slice(0, 3);
            if (topEvents.length > 0) {
                context += `可能事件：${topEvents.map(e => e.description).join('、')}\n`;
            }
        }
        
        context += '\n這些是命盤上的客觀資訊（各宮位代表的關注面向），不是吉凶預言。請根據它們，自然地融入角色的日常對話中，不要斷言會發生什麼事。';
        context += '例如：流日命宮在財帛宮時，角色可能隨口聊到買東西或理財的小事；在疾厄宮時，可能關心作息與身體。';
        
        return context;
    }
};

export default APIClient;
