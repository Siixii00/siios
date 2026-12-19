// Char 設定：貼上維基／百科／官方的角色介紹文字，請 AI 寫成角色卡。
// 會花一次 API 用量：一定要使用者按「生成」並再確認一次才送出，預設什麼都不會自動做。建好後帶去編輯頁讓使用者檢查、修改。
import Router from '../../router.js';
import { createToast } from '../../components.js';
import { CharactersDB, SettingsDB } from '../../db.js';
import APIClient from '../../api.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { isTavernCardText, NO_ST_CARD } from '../../core/card-source.js';
import { planSend, buildCharacterFromTextMessages, parseCharacterResponse } from '../../core/importers/ai-assist.js';

const hostOf = url => { try { return new URL(url).host; } catch (_) { return url || '（未設定）'; } };
let busy = false;

export async function openCharFromText() {
    if (busy) return;
    const settings = await SettingsDB.getAll();
    if (!settings.api_url || !settings.api_key) { createToast('請先到「設定 → 聊天 API 串接」填好 API', 'error'); return; }
    const form = await askForm({
        title: '從文字生成角色',
        hint: '貼上維基、百科（例如 Bilibili wiki、萌娘百科、Fandom）或官方的角色介紹文字，AI 會寫成角色卡，建好後可以再修改。請貼公開的介紹文字，不要貼別人寫的角色卡內容。',
        fields: [
            { key: 'text', label: '角色介紹文字', type: 'textarea', required: true, placeholder: '把介紹文字整段貼在這裡（簡體、英文、日文也可以，會寫成繁體中文）' },
            { key: 'name', label: '角色名稱（選填）', placeholder: '不填的話由 AI 從文字裡找' }
        ],
        submitLabel: '生成'
    });
    if (!form) return;
    if (isTavernCardText(form.text)) { createToast(NO_ST_CARD, 'error'); return; }
    const plan = planSend(form.text, 'character');
    const what = `${plan.chars} 字的介紹文字${plan.truncated ? `（超過 ${plan.limit} 字的部分不會送出）` : ''}`;
    if (!await askConfirm(`將把${what}，送到你設定的 AI 服務（${hostOf(settings.api_url)}）生成角色，會用掉一次 API 額度。確定要送出嗎？`, { title: '請 AI 生成角色', confirmLabel: '送出' })) return;
    busy = true;
    createToast('AI 生成中，請稍候…');
    try {
        const draft = parseCharacterResponse(await APIClient.complete(buildCharacterFromTextMessages(plan.sample, form.name), { temperature: 0.7, maxTokens: 1800 }));
        if (!draft) { createToast('AI 沒有寫出可用的角色資料，可以換一段文字再試', 'error'); return; }
        const char = await CharactersDB.create({
            name: draft.name, description: draft.description, personality: draft.personality,
            scenario: draft.scenario, first_message: draft.first_message, tags: [], imported_from: 'wiki-text'
        });
        createToast(`已生成「${draft.name}」，請檢查內容後再使用`);
        Router.navigate('/settings/char/' + char.id);
    } catch (e) {
        createToast('生成失敗：' + (e?.message || e), 'error');
    } finally { busy = false; }
}
