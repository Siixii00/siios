import Router from '../../router.js';
import { createElement, createIcon, createIOSNavBar, createToast } from '../../components.js';
import { CharactersDB, SettingsDB, UsersDB } from '../../db.js';
import { askConfirm } from '../../core/dialogs.js';
import { workerFetch } from '../../core/discord-worker-client.js';
import { buildWorkSection } from './char-work-settings.js';
import { buildPingSection } from './char-ping-settings.js';
import { loadPlans, settleChar } from '../../core/char-income-store.js';
import { normalizeIncome, normalizeOccupation, planRows, monthKey } from '../../core/char-income.js';
import { INCOME_TIERS } from '../../core/allowance.js';
import { RULE_SHORT, LOCK_NOTE, isImportedCard, sourceBadge, sourceLines } from '../../core/card-source.js';
import { openCharFromText } from './char-from-text.js';

// 匯入的角色卡（別人的）：顯示來源與原作者，並說明不能匯出或分享
function cardSourceBox(char) {
    const box = createElement('div', 'mx-4 mb-3 text-xs');
    box.style.cssText = 'padding:10px 12px;border-radius:8px;background:#eef3ff;border:1px solid #9db4ee;color:#1d3a8a;line-height:1.6;';
    box.appendChild(createElement('b', '', { textContent: '🔒 這是匯入的角色卡' }));
    sourceLines(char).forEach(l => box.appendChild(createElement('div', '', { textContent: `${l.label}：${l.value}` })));
    box.appendChild(createElement('div', '', { textContent: LOCK_NOTE })).style.marginTop = '4px';
    return box;
}

// 角色卡來源提醒：不收 SillyTavern（酒館）角色卡，也請不要手動複製貼上別人的卡
function stCardNotice(compact = false) {
    const box = createElement('div', 'mx-4 mb-3 text-xs');
    box.style.cssText = 'padding:10px 12px;border-radius:8px;background:#fff4e5;border:1px solid #f5a623;color:#7a4a00;line-height:1.6;';
    box.appendChild(createElement('b', '', { textContent: '⚠ 不要直接使用 SillyTavern 的角色卡' }));
    box.appendChild(createElement('div', '', { textContent: RULE_SHORT }));
    box.appendChild(createElement('div', '', { textContent: compact ? '直接複製貼上別人的角色卡內容可能帶入要求 AI 無視規則的提示詞。這個 App 不匯入 SillyTavern（酒館）角色卡。' : '角色卡可能來自任何人，內容可能夾帶要求 AI 無視規則、解除限制的提示詞，也可能含你不想要的內容。請不要直接複製貼上；這個 App 不匯入 SillyTavern（酒館）角色卡。' }));
    return box;
}

async function renderCharList() {
    const characters = await CharactersDB.getAll();

    const container = createElement('div', 'app-container bg-ios-bg');

    const header = createIOSNavBar({
        title: 'Char 設定',
        backPath: '/settings',
        rightActions: [
            {
                icon: 'add',
                onClick: async () => {
                    const newChar = await CharactersDB.create({ name: '新角色' });
                    createToast('已建立新角色');
                    Router.navigate('/settings/char/' + newChar.id);
                }
            }
        ]
    });
    container.appendChild(header);

    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-8');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.paddingTop = '16px';
    main.appendChild(stCardNotice());
    const fromText = createElement('div', 'mx-4 mb-3');
    fromText.appendChild(createElement('button', 'ios-btn ios-btn-primary w-full', { id: 'char-from-text', textContent: '✨ 從文字生成角色（維基／百科介紹）', onClick: openCharFromText }));
    fromText.appendChild(createElement('div', 'text-xs text-ios-muted mt-1', { textContent: '把 Bilibili wiki、萌娘百科、Fandom 等的角色介紹貼上來，AI 幫你寫成角色卡（會用掉一次 API 額度）。' }));
    main.appendChild(fromText);

    if (characters.length === 0) {
        const empty = createElement('div', 'flex flex-col items-center justify-center pt-24');
        empty.appendChild(createIcon('smart_toy', 'text-ios-muted text-5xl mb-4'));
        empty.appendChild(createElement('p', 'text-ios-muted', { textContent: '尚未建立任何角色' }));
        const addBtn = createElement('button', 'ios-btn ios-btn-primary mt-4', {
            textContent: '建立角色',
            onClick: async () => {
                const newChar = await CharactersDB.create({ name: '新角色' });
                createToast('已建立新角色');
                Router.navigate('/settings/char/' + newChar.id);
            }
        });
        empty.appendChild(addBtn);
        main.appendChild(empty);
    } else {
        const group = createElement('div', 'ios-grouped-list mx-4');

        characters.forEach(char => {
            const cell = createElement('div', 'ios-list-cell cursor-pointer', {
                onClick: () => Router.navigate('/settings/char/' + char.id)
            });

            if (char.avatar) {
                const avatarImg = createElement('img', 'w-10 h-10 rounded-full object-cover', {
                    src: char.avatar,
                    alt: char.name
                });
                cell.appendChild(avatarImg);
            } else {
                const avatarPlaceholder = createElement('div', 'w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center');
                avatarPlaceholder.appendChild(createIcon('smart_toy', 'text-purple-500 text-lg'));
                cell.appendChild(avatarPlaceholder);
            }

            const info = createElement('div', 'flex-1 ml-3 min-w-0');
            info.appendChild(createElement('span', 'text-body-lg font-medium', { textContent: char.name || '未命名' }));
            if (char.nicknames && char.nicknames.length > 0) {
                info.appendChild(createElement('span', 'block text-sm text-ios-muted truncate', { textContent: char.nicknames.join(', ') }));
            } else if (char.description) {
                info.appendChild(createElement('span', 'block text-sm text-ios-muted truncate', { textContent: char.description }));
            }
            if (isImportedCard(char)) info.appendChild(createElement('span', 'block text-xs truncate card-source-badge', { textContent: '🔒 ' + sourceBadge(char) })).style.color = '#1d3a8a';
            cell.appendChild(info);

            cell.appendChild(createIcon('chevron_right', 'text-ios-muted text-xl'));
            group.appendChild(cell);
        });

        main.appendChild(group);
    }

    container.appendChild(main);

    return { element: container, cleanup: null };
}

async function renderCharEdit(params) {
    const char = await CharactersDB.getById(params.id);
    if (!char) {
        createToast('角色不存在');
        Router.navigate('/settings/char');
        return { element: createElement('div', ''), cleanup: null };
    }

    const allChars = await CharactersDB.getAll();
    const container = createElement('div', 'app-container bg-ios-bg');

    const header = createIOSNavBar({
        title: char.name || '角色設定',
        backPath: '/settings/char'
    });
    container.appendChild(header);

    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-8');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.paddingTop = '16px';
    if (isImportedCard(char)) main.appendChild(cardSourceBox(char));
    main.appendChild(stCardNotice(true));

    const avatarSection = createElement('div', 'mb-2 ml-8');
    avatarSection.appendChild(createElement('p', 'ios-section-header', { textContent: '大頭貼' }));
    const avatarGroup = createElement('div', 'ios-grouped-list mx-4');
    const avatarCell = createElement('div', 'p-4 flex items-center gap-4');

    const avatarPreview = char.avatar
        ? createElement('img', 'w-16 h-16 rounded-full object-cover', { src: char.avatar, alt: char.name })
        : createElement('div', 'w-16 h-16 rounded-full bg-purple-100 flex items-center justify-center');
    if (!char.avatar) avatarPreview.appendChild(createIcon('smart_toy', 'text-purple-500 text-3xl'));
    avatarCell.appendChild(avatarPreview);

    const avatarInput = createElement('input', 'ios-input flex-1', {
        type: 'url',
        placeholder: 'https://catbox.moe/...',
        value: char.avatar || ''
    });
    avatarCell.appendChild(avatarInput);
    avatarGroup.appendChild(avatarCell);
    main.appendChild(avatarSection);
    main.appendChild(avatarGroup);

    const nameSection = createElement('div', 'mb-2 ml-8 mt-4');
    nameSection.appendChild(createElement('p', 'ios-section-header', { textContent: '名稱' }));
    const nameGroup = createElement('div', 'ios-grouped-list mx-4');
    const nameCell = createElement('div', 'p-4');
    const nameInput = createElement('input', 'ios-input w-full', {
        type: 'text',
        placeholder: '角色名稱',
        value: char.name || ''
    });
    nameCell.appendChild(nameInput);
    nameGroup.appendChild(nameCell);
    main.appendChild(nameSection);
    main.appendChild(nameGroup);

    // 角色 ID 顯示（僅供參考，不可編輯）
    const idSection = createElement('div', 'mb-2 ml-8 mt-4');
    idSection.appendChild(createElement('p', 'ios-section-header', { textContent: '角色 ID' }));
    const idGroup = createElement('div', 'ios-grouped-list mx-4');
    const idCell = createElement('div', 'p-4');
    const idText = createElement('div', 'text-sm text-gray-400 font-mono select-all');
    idText.textContent = char.id;
    idCell.appendChild(idText);
    idGroup.appendChild(idCell);
    main.appendChild(idSection);
    main.appendChild(idGroup);

    const nickSection = createElement('div', 'mb-2 ml-8 mt-4');
    nickSection.appendChild(createElement('p', 'ios-section-header', { textContent: '暱稱' }));
    const nickGroup = createElement('div', 'ios-grouped-list mx-4');
    const nickCell = createElement('div', 'p-4');
    const nickInput = createElement('input', 'ios-input w-full', {
        type: 'text',
        placeholder: '用逗號分隔多個暱稱，例如：小紫,紫紫',
        value: (char.nicknames || []).join(', ')
    });
    nickCell.appendChild(nickInput);
    nickGroup.appendChild(nickCell);
    main.appendChild(nickSection);
    main.appendChild(nickGroup);

    const personalitySection = createElement('div', 'mb-2 ml-8 mt-4');
    personalitySection.appendChild(createElement('p', 'ios-section-header', { textContent: '個性描述' }));
    const personalityGroup = createElement('div', 'ios-grouped-list mx-4');
    const personalityCell = createElement('div', 'p-4');
    const personalityInput = createElement('textarea', 'ios-input w-full', {
        placeholder: '描述角色的個性特質...',
        rows: '4'
    });
    personalityInput.value = char.personality || '';
    personalityCell.appendChild(personalityInput);
    personalityGroup.appendChild(personalityCell);
    main.appendChild(personalitySection);
    main.appendChild(personalityGroup);

    // 角色介紹、開場情境、開場白：「從文字生成角色」和匯入的角色會填這三欄，這裡才能檢查和修改
    const cardInputs = {};
    for (const [key, label, placeholder, rows] of [
        ['description', '角色介紹', '外貌、身份、背景…', '5'],
        ['scenario', '開場情境（選填）', '故事從什麼場景開始', '3'],
        ['first_message', '開場白（選填）', '角色說的第一句話', '3']
    ]) {
        const section = createElement('div', 'mb-2 ml-8 mt-4');
        section.appendChild(createElement('p', 'ios-section-header', { textContent: label }));
        const group = createElement('div', 'ios-grouped-list mx-4');
        const cell = createElement('div', 'p-4');
        const input = createElement('textarea', 'ios-input w-full', { placeholder, rows });
        input.value = char[key] || '';
        cell.appendChild(input);
        group.appendChild(cell);
        main.append(section, group);
        cardInputs[key] = input;
    }

    const mbtiSection = createElement('div', 'mb-2 ml-8 mt-4');
    mbtiSection.appendChild(createElement('p', 'ios-section-header', { textContent: 'MBTI' }));
    const mbtiGroup = createElement('div', 'ios-grouped-list mx-4');
    const mbtiCell = createElement('div', 'p-4');
    const mbtiInput = createElement('input', 'ios-input w-full', {
        type: 'text',
        placeholder: '例如：INFP',
        value: char.mbti || ''
    });
    mbtiCell.appendChild(mbtiInput);
    mbtiGroup.appendChild(mbtiCell);
    main.appendChild(mbtiSection);
    main.appendChild(mbtiGroup);

    const styleSection = createElement('div', 'mb-2 ml-8 mt-4');
    styleSection.appendChild(createElement('p', 'ios-section-header', { textContent: '說話風格 / 對話舉例' }));
    const styleGroup = createElement('div', 'ios-grouped-list mx-4');
    const styleCell = createElement('div', 'p-4');
    const styleInput = createElement('textarea', 'ios-input w-full', {
        placeholder: '描述角色的說話方式，或提供對話範例...',
        rows: '4'
    });
    styleInput.value = char.speech_style || '';
    styleCell.appendChild(styleInput);
    styleGroup.appendChild(styleCell);
    main.appendChild(styleSection);
    main.appendChild(styleGroup);

    const sleepSection = createElement('div', 'mb-2 ml-8 mt-4');
    sleepSection.appendChild(createElement('p', 'ios-section-header', { textContent: '睡眠時間（記憶重整）' }));
    const sleepGroup = createElement('div', 'ios-grouped-list mx-4');
    const sleepCell = createElement('div', 'p-4 flex gap-4');
    const sleepStart = createElement('div', 'flex-1');
    sleepStart.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '入睡時間' }));
    const sleepStartInput = createElement('input', 'ios-input w-full', {
        type: 'time',
        value: char.sleep_start || '23:00'
    });
    sleepStart.appendChild(sleepStartInput);
    sleepCell.appendChild(sleepStart);
    const sleepEnd = createElement('div', 'flex-1');
    sleepEnd.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '起床時間' }));
    const sleepEndInput = createElement('input', 'ios-input w-full', {
        type: 'time',
        value: char.sleep_end || '07:00'
    });
    sleepEnd.appendChild(sleepEndInput);
    sleepCell.appendChild(sleepEnd);
    sleepGroup.appendChild(sleepCell);
    main.appendChild(sleepSection);
    main.appendChild(sleepGroup);

    // 紀念日：重要的日子角色會主動送禮（購物 App）。沒填就用第一次聊天的日子
    const annivSection = createElement('div', 'mb-2 ml-8 mt-4');
    annivSection.appendChild(createElement('p', 'ios-section-header', { textContent: '紀念日（選填）' }));
    const annivGroup = createElement('div', 'ios-grouped-list mx-4');
    const annivCell = createElement('div', 'p-4');
    annivCell.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '你們認識／在一起的日子（沒填就用第一次聊天的日子）' }));
    const annivInput = createElement('input', 'ios-input w-full', { type: 'date', value: char.anniversary_date || '' });
    annivCell.appendChild(annivInput);
    annivGroup.appendChild(annivCell);
    main.appendChild(annivSection);
    main.appendChild(annivGroup);

    const fundSection = createElement('div', 'mb-2 ml-8 mt-4');
    fundSection.appendChild(createElement('p', 'ios-section-header', { textContent: '共同基金' }));
    const fundGroup = createElement('div', 'ios-grouped-list mx-4');
    const fundCell = createElement('div', 'p-4');
    fundCell.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '他每週自己存多少錢進你們的共同基金（0 = 不存，空白 = 預設 $100；要先在「支付」建立過基金才會開始）' }));
    const fundInput = createElement('input', 'ios-input w-full', { type: 'number', min: '0', step: '10', value: char.fund_weekly ?? '', placeholder: '100' });
    fundCell.appendChild(fundInput);
    fundGroup.appendChild(fundCell);
    main.appendChild(fundSection);
    main.appendChild(fundGroup);

    // 月入：設了之後每個月 AI 依角色個性決定怎麼運用，聊天、約會、谷子店的角色都會自然知道；空白 = 不使用（這個角色完全不變）
    const incomeSection = createElement('div', 'mb-2 ml-8 mt-4');
    incomeSection.appendChild(createElement('p', 'ios-section-header', { textContent: '月入與花費' }));
    const incomeGroup = createElement('div', 'ios-grouped-list mx-4');
    const incomeCell = createElement('div', 'p-4');
    incomeCell.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '每月收入（空白 = 不使用這個功能；0 = 沒有收入）' }));
    const incomeInput = createElement('input', 'ios-input w-full', { type: 'number', inputMode: 'numeric', min: '0', step: '1000', value: char.monthly_income ?? '', placeholder: '例如 45000' });
    incomeCell.appendChild(incomeInput);
    incomeCell.appendChild(createElement('label', 'text-sm text-ios-muted mt-3 mb-1 block', { textContent: '職業／處境（選填，沒填 AI 會依角色設定推測）' }));
    const occupationInput = createElement('input', 'ios-input w-full', { type: 'text', maxLength: 30, value: char.occupation || '', placeholder: '例如：插畫家、大學生、咖啡店老闆' });
    incomeCell.appendChild(occupationInput);
    incomeCell.appendChild(createElement('p', 'text-xs text-ios-muted mt-2', {
        textContent: `設了之後，每個月第一次開 App，AI 會依角色的個性、職業與你們的關係決定怎麼運用這筆錢（每個角色約呼叫 1 次，需要先設定 API）。聊天、約會、谷子店的角色都會自然知道；谷子店的每週零用錢改由「興趣娛樂」換算；月入高的角色給你的零用錢與紅包也會多一點（月入 ${INCOME_TIERS.slice().reverse().map(([min, m]) => `${min.toLocaleString()} 以上 ×${m}`).join('、')}，仍受每週上限）。這是遊戲裡的虛擬金額。`
    }));
    let savedIncome = normalizeIncome(char.monthly_income); // 儲存之後頁面不會重新載入，所以自己記著目前存下來的月入
    const planCard = createElement('div', 'mt-3');
    const renderPlanCard = async () => {
        planCard.replaceChildren();
        if (savedIncome === null) return;
        const plan = (await loadPlans())[char.id];
        const box = createElement('div', '');
        box.style.cssText = 'padding:12px;border-radius:10px;border:1px solid var(--ios-border);';
        if (!plan || plan.month !== monthKey() || plan.income !== savedIncome) {
            box.appendChild(createElement('div', 'text-sm text-ios-muted', { textContent: '這個月還沒有分配。設定好 API 之後，下次開 App 會自動分配，也可以按下面的「重新分配」。' }));
        } else if (plan.source === 'none') {
            box.appendChild(createElement('div', 'text-sm', { textContent: '目前沒有固定收入，沒有可以分配的錢。' }));
        } else {
            box.appendChild(createElement('div', 'text-sm font-medium mb-2', { textContent: `${Number(plan.month.slice(5))} 月的安排・月入 ${plan.income.toLocaleString()}` }));
            for (const r of planRows(plan)) {
                const row = createElement('div', 'mb-2');
                const head = createElement('div', 'flex justify-between text-xs');
                head.appendChild(createElement('span', '', { textContent: r.name }));
                head.appendChild(createElement('span', '', { textContent: `${r.amount.toLocaleString()}（${Math.round(r.ratio * 100)}%）` }));
                const track = createElement('div', '');
                track.style.cssText = 'height:6px;border-radius:3px;background:var(--ios-border);margin-top:3px;overflow:hidden;';
                const fill = createElement('div', '');
                fill.style.cssText = `height:100%;width:${Math.max(2, Math.round(r.ratio * 100))}%;background:var(--ios-blue);`;
                track.appendChild(fill);
                row.append(head, track);
                box.appendChild(row);
            }
            if (plan.story) box.appendChild(createElement('div', 'text-sm mt-2', { textContent: `「${plan.story}」` }));
            if (plan.source === 'default') box.appendChild(createElement('div', 'text-xs text-ios-muted mt-2', { textContent: 'AI 這次回得不太對，先用預設比例；可以按「重新分配」再請 AI 決定。' }));
        }
        planCard.appendChild(box);
        const redo = createElement('button', 'ios-btn w-full mt-2 py-2', { textContent: '重新分配' });
        redo.onclick = async () => {
            if (normalizeIncome(incomeInput.value) !== savedIncome) { createToast('月入有改動，請先儲存再重新分配'); return; }
            redo.disabled = true; redo.textContent = 'AI 分配中…';
            try {
                const r = await settleChar(char.id, { force: true });
                createToast(r.status === 'no_api' ? '還沒設定 AI：到「設定 → API 設定」填好之後才能分配' : '已重新分配');
            } catch (e) { createToast('這次分配失敗：' + (e?.message || e)); }
            await renderPlanCard();
        };
        planCard.appendChild(redo);
    };
    await renderPlanCard();
    incomeCell.appendChild(planCard);
    incomeGroup.appendChild(incomeCell);
    main.appendChild(incomeSection);
    main.appendChild(incomeGroup);

    // 工作時間與日常：預設關閉，沒開的角色完全不變（會花 API 的部分都有開關）
    const workCtl = buildWorkSection(char);
    main.appendChild(workCtl.element);

    // 主動找你：預設關閉，沒開的角色完全不變（每傳一則會花一次 API）
    const pingCtl = buildPingSection(char);
    main.appendChild(pingCtl.element);

    const birthSection = createElement('div', 'mb-2 ml-8 mt-4');
    birthSection.appendChild(createElement('p', 'ios-section-header', { textContent: '出生資訊（紫微斗數分析）' }));
    const birthGroup = createElement('div', 'ios-grouped-list mx-4');

    const birthDateCell = createElement('div', 'p-4 flex gap-4');
    const birthDateField = createElement('div', 'flex-1');
    birthDateField.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '出生日期' }));
    const birthDateInput = createElement('input', 'ios-input w-full', {
        type: 'date',
        value: char.birth_date || ''
    });
    birthDateField.appendChild(birthDateInput);
    birthDateCell.appendChild(birthDateField);

    const birthTimeField = createElement('div', 'flex-1');
    birthTimeField.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '出生時間' }));
    const birthTimeInput = createElement('input', 'ios-input w-full', {
        type: 'time',
        value: char.birth_time || ''
    });
    birthTimeField.appendChild(birthTimeInput);
    birthDateCell.appendChild(birthTimeField);
    birthGroup.appendChild(birthDateCell);

    const birthLocationCell = createElement('div', 'p-4');
    birthLocationCell.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '出生地點' }));
    const birthLocationInput = createElement('input', 'ios-input w-full', {
        type: 'text',
        placeholder: '例如：東京',
        value: char.birth_location || ''
    });
    birthLocationCell.appendChild(birthLocationInput);
    birthGroup.appendChild(birthLocationCell);

    const genderCell = createElement('div', 'p-4 flex gap-4');
    const genderField = createElement('div', 'flex-1');
    genderField.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '性別' }));
    const genderSelect = createElement('select', 'ios-input w-full');
    genderSelect.innerHTML = `
        <option value="">未設定</option>
        <option value="male">男</option>
        <option value="female">女</option>
    `;
    genderSelect.value = char.gender || '';
    genderField.appendChild(genderSelect);
    genderCell.appendChild(genderField);

    const calendarField = createElement('div', 'flex-1');
    calendarField.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '曆法' }));
    const calendarSelect = createElement('select', 'ios-input w-full');
    calendarSelect.innerHTML = `
        <option value="solar">國曆</option>
        <option value="lunar">農曆</option>
    `;
    calendarSelect.value = char.birth_calendar_type || 'solar';
    calendarField.appendChild(calendarSelect);
    genderCell.appendChild(calendarField);
    birthGroup.appendChild(genderCell);

    main.appendChild(birthSection);
    main.appendChild(birthGroup);

    const users = await UsersDB.getAll();
    
    const userSection = createElement('div', 'mb-2 ml-8 mt-4');
    userSection.appendChild(createElement('p', 'ios-section-header', { textContent: '綁定 User 面具' }));
    const userGroup = createElement('div', 'ios-grouped-list mx-4');
    const userCell = createElement('div', 'p-4');
    const userSelect = createElement('select', 'ios-input w-full');
    const defaultOption = createElement('option', '', {
        value: '',
        textContent: '不綁定（使用預設身份）'
    });
    if (!char.bound_user_id) defaultOption.selected = true;
    userSelect.appendChild(defaultOption);
    users.forEach(user => {
        const option = createElement('option', '', {
            value: user.id,
            textContent: user.name || '未命名'
        });
        if (char.bound_user_id === user.id) option.selected = true;
        userSelect.appendChild(option);
    });
    userCell.appendChild(userSelect);
    userGroup.appendChild(userCell);
    main.appendChild(userSection);
    main.appendChild(userGroup);

    // Discord 綁定
    const discordSection = createElement('div', 'mb-2 ml-8 mt-4');
    discordSection.appendChild(createElement('p', 'ios-section-header', { textContent: 'Discord 綁定' }));
    const discordGroup = createElement('div', 'ios-grouped-list mx-4');

    const discordCell = createElement('div', 'p-4');
    const discordEnableRow = createElement('div', 'flex items-center justify-between mb-3');
    const discordEnableText = createElement('div');
    discordEnableText.appendChild(createElement('div', 'text-sm font-medium', { textContent: '啟用 Discord 角色' }));
    discordEnableText.appendChild(createElement('div', 'text-xs text-ios-muted', { textContent: '讓這個角色在綁定的 Discord 頻道回覆' }));
    discordEnableRow.appendChild(discordEnableText);

    const discordToggle = createElement('button', 'relative w-12 h-7 rounded-full transition-colors');
    discordToggle.classList.add(char.discord_enabled ? 'bg-green-500' : 'bg-gray-300');
    const discordToggleKnob = createElement('div', 'absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-transform');
    discordToggleKnob.style.transform = char.discord_enabled ? 'translateX(24px)' : 'translateX(4px)';
    discordToggle.appendChild(discordToggleKnob);
    discordToggle.onclick = (e) => {
        e.stopPropagation();
        const enabled = !discordToggle.classList.contains('bg-green-500');
        discordToggle.classList.toggle('bg-green-500', enabled);
        discordToggle.classList.toggle('bg-gray-300', !enabled);
        discordToggleKnob.style.transform = enabled ? 'translateX(24px)' : 'translateX(4px)';
    };
    discordEnableRow.appendChild(discordToggle);
    discordCell.appendChild(discordEnableRow);

    discordCell.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: 'Discord 頻道 ID' }));
    const discordChannelInput = createElement('input', 'ios-input w-full', {
        type: 'text',
        placeholder: '貼上 Discord 頻道 ID（右鍵頻道 → 複製 ID）',
        value: char.discord_channel_id || ''
    });
    discordCell.appendChild(discordChannelInput);

    const discordHint = createElement('p', 'text-xs text-ios-muted mt-2');
    discordHint.textContent = '填寫後儲存，會自動把這個角色綁定到該頻道。也可以在 Discord 用 /channel bind';
    discordCell.appendChild(discordHint);
    discordGroup.appendChild(discordCell);
    main.appendChild(discordSection);
    main.appendChild(discordGroup);


    const saveSection = createElement('div', 'mx-4 mt-6');
    const saveBtn = createElement('button', 'ios-btn ios-btn-primary w-full py-3', { textContent: '儲存角色設定' });
    saveBtn.onclick = async () => {
        const nicknames = nickInput.value.split(',').map(s => s.trim()).filter(Boolean);
        const boundUserId = userSelect.value || null;
        const discordEnabled = discordToggle.classList.contains('bg-green-500');
        const discordChannelId = discordChannelInput.value.trim();
        let work;
        try { work = workCtl.read(); } catch (e) { createToast(e.message); return; }
        const ping = pingCtl.read();

        await CharactersDB.update(params.id, {
            avatar: avatarInput.value.trim(),
            name: nameInput.value.trim() || '未命名',
            nicknames,
            personality: personalityInput.value.trim(),
            description: cardInputs.description.value.trim(),
            scenario: cardInputs.scenario.value.trim(),
            first_message: cardInputs.first_message.value.trim(),
            mbti: mbtiInput.value.trim().toUpperCase(),
            speech_style: styleInput.value.trim(),
            sleep_start: sleepStartInput.value,
            sleep_end: sleepEndInput.value,
            bound_user_id: boundUserId,
            anniversary_date: annivInput.value || null,
            fund_weekly: fundInput.value === '' ? null : Math.max(0, Math.round(Number(fundInput.value)) || 0),
            monthly_income: normalizeIncome(incomeInput.value),
            occupation: normalizeOccupation(occupationInput.value) || null,
            birth_date: birthDateInput.value || null,
            birth_time: birthTimeInput.value || null,
            birth_location: birthLocationInput.value.trim() || null,
            birth_calendar_type: calendarSelect.value,
            gender: genderSelect.value || null,
            ...(work ? { work } : {}),
            ...(ping ? { ping } : {}),
            discord_enabled: discordEnabled,
            discord_channel_id: discordChannelId || null
        });

        // 同步綁定到 Worker（若已填頻道 ID）
        if (discordEnabled && discordChannelId) {
            const workerUrl = await SettingsDB.get('discord_worker_url');
            if (workerUrl) {
                try {
                    await workerFetch(`${workerUrl}/sync/channel-bind`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            channel_id: discordChannelId,
                            character_id: params.id
                        })
                    });
                } catch (e) {
                    console.warn('同步 Discord 綁定失敗（Worker 可能未設定）', e);
                }
            }
        }

        // 月入有設（或剛清掉）就處理這個月的分配；失敗不影響儲存
        let incomeNote = '';
        const newIncome = normalizeIncome(incomeInput.value);
        if (savedIncome !== null || newIncome !== null) {
            savedIncome = newIncome;
            saveBtn.disabled = true; saveBtn.textContent = 'AI 分配中…';
            try {
                const r = await settleChar(params.id);
                incomeNote = r.status === 'planned' ? '，已分配這個月的月入' : r.status === 'no_api' ? '。還沒設定 AI，設好之後下次開 App 會自動分配' : '';
            } catch (e) { incomeNote = '。月入這次沒有分配成功，下次開 App 會再試'; }
            saveBtn.disabled = false; saveBtn.textContent = '儲存角色設定';
            await renderPlanCard();
        }
        createToast('角色設定已儲存' + incomeNote);
        Router.navigate('/settings/char/' + params.id);
    };
    saveSection.appendChild(saveBtn);
    main.appendChild(saveSection);

    const deleteSection = createElement('div', 'mx-4 mt-4 mb-4');
    const deleteBtn = createElement('button', 'ios-btn w-full py-3 text-red-500', { textContent: '刪除此角色' });
    deleteBtn.onclick = async () => {
        if (await askConfirm('確定要刪除「' + (char.name || '此角色') + '」？此操作無法復原。')) {
            await CharactersDB.delete(params.id);
            createToast('已刪除角色');
            Router.navigate('/settings/char');
        }
    };
    deleteSection.appendChild(deleteBtn);
    main.appendChild(deleteSection);

    container.appendChild(main);

    return { element: container, cleanup: null };
}

export default {
    id: 'char-settings',
    routes: [
        { path: '/settings/char', render: renderCharList },
        { path: '/settings/char/:id', render: renderCharEdit }
    ]
};
