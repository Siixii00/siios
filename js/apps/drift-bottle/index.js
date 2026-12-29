import Router from '../../router.js';
import { withReplyLanguage } from '../../core/i18n.js';
import { createElement, createToast } from '../../components.js';
import { CharactersDB, SettingsDB } from '../../db.js';
import APIClient from '../../api.js';
import { apiErrorMessage } from '../../core/api-url.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { CARDS, cardReading, readingFromReply, userPromptFor } from './tarot.js';
import { replyText } from '../../core/api-response.js';

let lastCard = null;
let selectedCharacterId = null;

async function loadLastCard() {
  const saved = await SettingsDB.get('drift_last_card');
  if (saved) {
    lastCard = saved;
  }
}

async function saveLastCard() {
  await SettingsDB.set('drift_last_card', lastCard);
}

async function generateDivinationReading(cardName, isUpright, characterId) {
  const settings = await APIClient.getSettings();

  if (!settings.api_url || !settings.api_key) {
    return cardReading(cardName, isUpright);
  }

  const tarotSystemPrompt = `
你是一位專業的塔羅牌占卜師。請根據抽到的牌、牌位，以及角色的性格特質，提供個人化的占卜解讀。
請用溫和、神秘且富有啟發性的語氣回應。
回覆格式必須是JSON：
{"meaning": "牌義解讀（一句話）", "advice": "具體建議（1-2句話）"}`;

  try {
    const context = await buildAppContext({
      characterId: characterId,
      userMessage: ''
    });
    const fullSystemPrompt = context.systemPrompt + tarotSystemPrompt;
    const userPrompt = userPromptFor(cardName, isUpright, context.character?.name);

    const response = await fetch(`${settings.api_url}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${settings.api_key}`
      },
      body: JSON.stringify({
        model: settings.model || 'gpt-3.5-turbo',
        messages: withReplyLanguage([
          { role: 'system', content: fullSystemPrompt },
          { role: 'user', content: userPrompt }
        ]),
        temperature: 0.8,
        max_tokens: 1000 // 會先思考的模型把思考也算在裡面，200 常常只夠思考、答案被截掉
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(apiErrorMessage(settings.api_url, response.status, errorData.error?.message || `API 錯誤: ${response.status}`, errorData.error?.metadata));
    }

    const data = await response.json();
    const reading = readingFromReply(replyText(data), cardName, isUpright);
    if (reading) return reading;
    createToast('AI 沒有給出可用的解讀，這次用這張牌的內建牌義', 'error');
  } catch (error) {
    console.error('生成占卜解讀失敗:', error);
    if (window.showError) {
      window.showError({
        title: '占卜解讀失敗',
        message: error.message,
        details: '生成塔羅牌解讀時發生錯誤，這次改用這張牌的內建牌義'
      });
    }
  }

  return cardReading(cardName, isUpright);
}

async function drawCard(characterId) {
  const cardName = CARDS[Math.floor(Math.random() * CARDS.length)].name;
  const upright = Math.random() > 0.5;
  
  const reading = await generateDivinationReading(cardName, upright, characterId);
  
  lastCard = {
    name: cardName,
    upright,
    meaning: reading.meaning,
    advice: reading.advice,
    date: Date.now()
  };
  return lastCard;
}

function renderCard(container, card) {
  const display = container.querySelector('.card-display');
  if (!display) return;
  
  if (!card) {
    display.innerHTML = `
      <div class="card-placeholder">
        <i class="fas fa-water"></i>
        <p>點擊下方按鈕撿起漂流瓶</p>
      </div>
    `;
    return;
  }

  // 解讀是 AI 寫的文字：一律用 textContent，不能當成 HTML
  const el = createElement('div', `tarot-card ${card.upright ? 'upright' : 'reversed'}`);
  for (const [cls, text] of [['card-name', card.name], ['card-position', card.upright ? '正位' : '逆位'], ['card-meaning', card.meaning], ['card-advice', card.advice]]) {
    el.appendChild(createElement('div', cls, { textContent: String(text ?? '') }));
  }
  display.replaceChildren(el);
}

async function renderDriftBottle(params) {
  await loadLastCard();
  
  const characters = await CharactersDB.getAll();
  
  // 選過的角色可能已經刪掉了：清單裡沒有就當作不指定
  const savedCharId = await SettingsDB.get('drift_selected_character');
  selectedCharacterId = characters.some(c => c.id === savedCharId) ? savedCharId : null;

  const container = createElement('div', 'app-container drift-app');
  
  container.innerHTML = `
    <header class="ios-header">
      <button class="ios-back-btn">
        <i class="fas fa-chevron-left"></i> 返回
      </button>
      <h1 class="menu-title">漂流瓶</h1>
    </header>
    
    <div class="page">
      <div class="ocean-bg"></div>
      
      <div class="character-selector">
        <label class="selector-label">選擇角色</label>
        <select id="character-select" class="character-select">
          <option value="">-- 不指定角色 --</option>
        </select>
      </div>

      <div class="card-display"></div>

      <button class="draw-btn">
        <i class="fas fa-bottle-water"></i>
        撿起漂流瓶
      </button>
      
      <div class="history-section">
        <h3>占卜說明</h3>
        <p>漂流瓶是一種命運占卜方式。撿起漂流瓶，獲得當下的指引。</p>
      </div>
    </div>
  `;
  
  const backBtn = container.querySelector('.ios-back-btn');
  backBtn.onclick = () => Router.back();
  
  const charSelect = container.querySelector('#character-select');
  if (charSelect) {
    for (const char of characters) {
      charSelect.appendChild(createElement('option', '', { value: char.id, textContent: char.name || '未命名' }));
    }
    charSelect.value = selectedCharacterId || '';
    charSelect.onchange = async (e) => {
      selectedCharacterId = e.target.value || null;
      await SettingsDB.set('drift_selected_character', selectedCharacterId);
    };
  }

  const drawBtn = container.querySelector('.draw-btn');

  if (drawBtn) {
    drawBtn.onclick = async () => {
      drawBtn.disabled = true;
      drawBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 占卜中...';
      // 按下的當下是誰就是幫誰占卜：等 AI 的時候換選單，不能把記憶寫給別人
      const characterId = selectedCharacterId;

      try {
        const card = await drawCard(characterId);
        renderCard(container, card);
        await saveLastCard();

        if (characterId) {
          const position = card.upright ? '正位' : '逆位';
          await saveInteractionMemory({
            characterId,
            userId: '',
            sourceApp: 'drift-bottle',
            sourceType: 'interaction',
            sourceSubtype: 'tarot-reading',
            content: `卡牌: ${card.name} (${position})\n解讀: ${card.meaning}`,
            metaContent: `在漂流瓶抽到「${card.name}」（${position}）`,
            importance: 0.5
          });
        }
      } finally {
        drawBtn.disabled = false;
        drawBtn.innerHTML = '<i class="fas fa-bottle-water"></i> 撿起漂流瓶';
      }
    };
  }
  
  renderCard(container, lastCard);
  
  return { element: container, cleanup: null };
}

export default {
  id: 'drift-bottle',
  name: '漂流瓶',
  icon: 'water_bottle',
  routes: [{ path: '/drift-bottle', render: renderDriftBottle }],
  navItem: { label: '漂流瓶', icon: 'water_bottle', path: '/drift-bottle', showInNav: true, order: 112 },
  stylesPath: 'js/apps/drift-bottle/style.css'
};