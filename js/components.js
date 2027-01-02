import { roomTitle } from './core/chat-rooms.js';
import Router from './router.js';
import { stripReasoning } from './core/reasoning-filter.js';
import { getLang } from './core/i18n.js';
import { splitEmoji } from './core/emoji-keep.js';

// 深色模式是把整頁反相，彩色表情會跟著變暗：表情單獨包起來、不反相（.sx-keep）
function setTextKeepingEmoji(el, text) {
    el.replaceChildren(...splitEmoji(String(text ?? '')).map((part) => part.emoji ? createElement('span', 'sx-keep', { textContent: part.text }) : part.text));
    return el;
}

function createElement(tag, className, attrs = {}) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    Object.entries(attrs).forEach(([key, value]) => {
        if (key === 'textContent') {
            el.textContent = value;
        } else if (key === 'innerHTML') {
            el.innerHTML = value;
        } else if (key.startsWith('data')) {
            el.dataset[key.slice(4).toLowerCase()] = value;
        } else if (key.startsWith('on')) {
            el.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (key === 'value') {
            el.value = value;
        } else if (typeof value === 'boolean' && key in el) {
            // checked／selected／disabled／hidden 這類布林屬性要設成屬性值：setAttribute('checked', false) 會寫成 checked="false"，
            // 瀏覽器只看有沒有這個屬性，反而變成「已勾選」（隱私設定頁的等級單選鈕、保留天數下拉都因此永遠選到最後一個）
            el[key] = value;
        } else {
            el.setAttribute(key, value);
        }
    });
    return el;
}

function createIcon(name, className = '', filled = false) {
    const span = createElement('span', `material-symbols-outlined ${className}`.trim());
    span.textContent = name;
    if (filled) {
        span.style.fontVariationSettings = "'FILL' 1";
    }
    return span;
}

function createIOSNavBar(options) {
    const { title, largeTitle = false, backPath, rightActions = [], onBack } = options;
    
    const header = createElement('header', 'ios-nav-bar');
    const inner = createElement('div', 'ios-nav-bar-inner');
    
    if (backPath || onBack) {
        const backBtn = createElement('button', 'ios-btn', {
            onClick: () => onBack ? onBack() : Router.up(backPath)
        });
        const backIcon = createIcon('chevron_left');
        backBtn.appendChild(backIcon);
        backBtn.appendChild(createElement('span', '', { textContent: '返回' }));
        inner.appendChild(backBtn);
    } else {
        inner.appendChild(createElement('div', ''));
    }
    
    if (largeTitle) {
        const titleContainer = createElement('div', 'ios-nav-bar-large');
        titleContainer.style.paddingTop = 'env(safe-area-inset-top)';
        
        const h1 = createElement('h1', 'ios-large-title', { textContent: title });
        titleContainer.appendChild(inner);
        titleContainer.appendChild(h1);
        
        rightActions.forEach(action => {
            const btn = createElement('button', 'ios-btn', {
                onClick: action.onClick
            });
            if (action.icon) {
                btn.appendChild(createIcon(action.icon, action.filled));
            } else {
                btn.textContent = action.label;
            }
            inner.appendChild(btn);
        });
        
        return titleContainer;
    }
    
    const titleEl = createElement('h1', 'ios-inline-title', { textContent: title });
    inner.appendChild(titleEl);
    
    if (rightActions.length > 0) {
        rightActions.forEach(action => {
            const btn = createElement('button', 'ios-btn', {
                onClick: action.onClick
            });
            if (action.icon) {
                btn.appendChild(createIcon(action.icon, action.filled));
            } else {
                btn.textContent = action.label;
            }
            inner.appendChild(btn);
        });
    } else {
        inner.appendChild(createElement('div', ''));
    }
    
    header.style.paddingTop = 'env(safe-area-inset-top)';
    header.appendChild(inner);
    
    return header;
}

function createIOSGroupedList(sections) {
    const container = createElement('div', '');
    
    sections.forEach(section => {
        if (section.header) {
            const headerEl = createElement('div', 'ios-section-header', {
                textContent: section.header
            });
            container.appendChild(headerEl);
        }
        
        const group = createElement('div', 'ios-grouped-list shadow-sm');
        
        section.items.forEach((item, index) => {
            const cell = createElement('div', 'ios-list-cell' + (item.fullBorder ? ' ios-list-cell-full' : ''), {
                onClick: item.onClick
            });
            
            if (item.icon) {
                const iconBadge = createElement('div', `ios-icon-badge ${item.iconBg || 'bg-ios-blue'}`);
                iconBadge.appendChild(createIcon(item.icon, 'text-white text-sm', item.iconFilled));
                cell.appendChild(iconBadge);
            }
            
            const content = createElement('div', 'flex-1');
            
            if (item.label) {
                const labelEl = createElement('span', 'text-body-lg', { textContent: item.label });
                content.appendChild(labelEl);
            }
            
            cell.appendChild(content);
            
            const right = createElement('div', 'flex items-center');
            
            if (item.value !== undefined) {
                const valueEl = createElement('span', 'text-ios-muted', { textContent: item.value });
                right.appendChild(valueEl);
            }
            
            if (item.chevron) {
                right.appendChild(createIcon('chevron_right', 'text-ios-muted text-xl'));
            }
            
            if (item.toggle !== undefined) {
                const toggle = createElement('div', `ios-toggle ${item.toggle ? 'active' : ''}`);
                toggle.addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggle.classList.toggle('active');
                    if (item.onToggle) item.onToggle(toggle.classList.contains('active'));
                });
                right.appendChild(toggle);
            }
            
            cell.appendChild(right);
            group.appendChild(cell);
        });
        
        container.appendChild(group);
    });
    
    return container;
}

function createIOSSearchBar(onSearch) {
    const searchBar = createElement('div', 'ios-search-bar');
    searchBar.appendChild(createIcon('search', 'text-ios-muted'));
    
    const input = createElement('input', '', {
        type: 'text',
        placeholder: '搜尋'
    });
    input.addEventListener('input', (e) => {
        if (onSearch) onSearch(e.target.value);
    });
    searchBar.appendChild(input);
    
    return searchBar;
}

function createIOSSegmentedControl(segments, onChange, activeIndex = 0) {
    const control = createElement('div', 'ios-segmented-control');
    
    segments.forEach((segment, index) => {
        const seg = createElement('div', `ios-segment ${index === activeIndex ? 'active' : ''}`, {
            textContent: segment,
            onClick: () => {
                control.querySelectorAll('.ios-segment').forEach(s => s.classList.remove('active'));
                seg.classList.add('active');
                if (onChange) onChange(index, segment);
            }
        });
        control.appendChild(seg);
    });
    
    return control;
}

function createIOSToggle(checked, onChange) {
    const toggle = createElement('div', `ios-toggle ${checked ? 'active' : ''}`);
    toggle.addEventListener('click', () => {
        toggle.classList.toggle('active');
        if (onChange) onChange(toggle.classList.contains('active'));
    });
    return toggle;
}

function createIOSSlider(min, max, step, value, onChange) {
    const container = createElement('div', 'w-full');
    
    const slider = createElement('input', 'ios-slider', {
        type: 'range',
        min: min.toString(),
        max: max.toString(),
        step: step.toString(),
        value: value.toString()
    });
    
    const display = createElement('div', 'text-right text-ios-muted text-sm mt-1', {
        textContent: value.toString()
    });
    
    slider.addEventListener('input', (e) => {
        display.textContent = e.target.value;
        if (onChange) onChange(parseFloat(e.target.value));
    });
    
    container.appendChild(slider);
    container.appendChild(display);
    
    return { container, slider, display };
}

function createKakaoBottomNav(tabs, activeTab, onTabChange) {
    const nav = createElement('nav', 'kakao-bottom-nav');
    
    tabs.forEach((tab, index) => {
        const item = createElement('a', `kakao-bottom-nav-item ${index === activeTab ? 'active' : ''}`, {
            href: tab.path,
            onClick: (e) => {
                e.preventDefault();
                if (onTabChange) onTabChange(index, tab);
                Router.navigate(tab.path);
            }
        });
        item.appendChild(createIcon(tab.icon, '', index === activeTab));
        nav.appendChild(item);
    });
    
    return nav;
}

function createKakaoFAB(onClick) {
    const fab = createElement('button', 'kakao-fab', {
        onClick
    });
    fab.appendChild(createIcon('add_comment', 'text-kakao-brown text-2xl'));
    return fab;
}

function createKakaoChatCell(chat, onClick) {
    const cell = createElement('div', 'kakao-chat-cell', { onClick });
    
    const avatarMargin = createElement('div', 'kakao-avatar-margin');
    const avatarContainer = createElement('div', 'relative');
    const avatar = createElement('img', 'kakao-avatar', {
        src: chat.character_avatar || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23E5E5EA"/><text x="50" y="60" text-anchor="middle" font-size="40" fill="%238E8E93">AI</text></svg>',
        alt: chat.character_name
    });
    avatarContainer.appendChild(avatar);
    
    if (chat.online) {
        const dot = createElement('div', 'kakao-online-dot');
        avatarContainer.appendChild(dot);
    }
    
    avatarMargin.appendChild(avatarContainer);
    cell.appendChild(avatarMargin);
    
    const content = createElement('div', 'kakao-chat-cell-content');
    
    const topRow = createElement('div', 'kakao-chat-cell-top');
    topRow.appendChild(createElement('span', 'kakao-chat-cell-name', { textContent: roomTitle(chat) }));
    topRow.appendChild(createElement('span', 'kakao-chat-cell-time', { textContent: formatTime(chat.last_updated) }));
    content.appendChild(topRow);
    
    const bottomRow = createElement('div', 'kakao-chat-cell-bottom');
    const preview = createElement('span', 'kakao-chat-cell-msg', { textContent: chat.last_message || '開始新對話' });
    if (chat.last_message) preview.setAttribute('data-no-i18n', ''); // 訊息內容不翻
    bottomRow.appendChild(preview);
    
    if (chat.unread > 0) {
        const badge = createElement('span', 'kakao-unread-badge', { textContent: chat.unread.toString() });
        bottomRow.appendChild(badge);
    }
    
    content.appendChild(bottomRow);
    cell.appendChild(content);
    
    return cell;
}

function formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) return '剛剛';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} 分鐘前`;
    if (diff < 86400000) return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
    if (diff < 604800000) {
        const days = {
            en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ja: ['日', '月', '火', '水', '木', '金', '土'],
            ko: ['일', '월', '화', '수', '목', '금', '토'], vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
            th: ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
        };
        return (days[getLang()] || ['日', '一', '二', '三', '四', '五', '六'])[date.getDay()];
    }
    
    return `${date.getMonth() + 1}/${date.getDate()}`;
}

// 依訊息型別建立氣泡內容。回傳 { el, framed }：framed=false 表示不套用氣泡底色（貼圖、圖片）
function createBubbleBody(content, type, meta) {
    meta = meta || {};
    if (type === 'sticker') {
        if (meta.src) { // 自己上傳的貼圖
            const img = createElement('img', 'kakao-bubble-sticker', { src: meta.src, alt: meta.name || content || '貼圖' });
            img.style.cssText = 'width:120px;height:120px;object-fit:contain;';
            return { el: img, framed: false };
        }
        return { el: createElement('span', 'kakao-bubble-sticker', { textContent: meta.icon || content }), framed: false };
    }
    if (type === 'image' && meta.src) {
        return { el: createElement('img', 'kakao-bubble-image', { src: meta.src, alt: content || '圖片' }), framed: false };
    }
    if (type === 'gift') {
        const card = createElement('div', 'kakao-bubble-card');
        card.appendChild(createElement('div', 'kakao-bubble-gift-icon', { textContent: meta.icon || '🎁' }));
        card.appendChild(createElement('div', 'kakao-bubble-card-title', { textContent: '送出禮物：' + (meta.name || content) }));
        return { el: card, framed: true };
    }
    if (type === 'transfer') {
        const card = createElement('div', 'kakao-bubble-card');
        card.appendChild(createElement('div', 'kakao-bubble-card-title', { textContent: '💸 轉帳 $' + Number(meta.amount || 0).toLocaleString() }));
        if (meta.note) card.appendChild(createElement('div', 'kakao-bubble-card-desc', { textContent: meta.note }));
        return { el: card, framed: true };
    }
    if (type === 'icon' && meta.src) {
        return { el: createElement('img', 'kakao-bubble-icon', { src: meta.src, alt: meta.name || content || '圖示' }), framed: false };
    }
    if (type === 'video' && meta.src) {
        const video = createElement('video', 'kakao-bubble-video', { src: meta.src, preload: 'metadata' });
        video.controls = true;
        video.playsInline = true;
        return { el: video, framed: false };
    }
    if (type === 'audio' && meta.src) {
        const wrap = createElement('div', 'kakao-bubble-audio');
        const audio = createElement('audio', '', { src: meta.src, preload: 'metadata' });
        audio.controls = true;
        wrap.appendChild(audio);
        const caption = meta.transcript || meta.caption;
        if (caption) wrap.appendChild(createElement('div', 'kakao-bubble-audio-text', { textContent: caption }));
        return { el: wrap, framed: true };
    }
    if (type === 'file' && meta.src && /^(data|blob):/i.test(meta.src)) {
        const card = createElement('div', 'kakao-bubble-card');
        card.appendChild(createElement('div', 'kakao-bubble-card-title', { textContent: meta.name || content }));
        if (meta.size) card.appendChild(createElement('div', 'kakao-bubble-card-desc', { textContent: (meta.size / 1024 < 1024 ? (meta.size / 1024).toFixed(1) + ' KB' : (meta.size / 1024 / 1024).toFixed(1) + ' MB') }));
        card.appendChild(createElement('a', 'kakao-bubble-card-link', { textContent: '下載', href: meta.src, download: meta.name || 'file' }));
        return { el: card, framed: true };
    }
    if (type === 'location' && typeof meta.lat === 'number' && typeof meta.lng === 'number') {
        const card = createElement('div', 'kakao-bubble-card');
        card.appendChild(createElement('div', 'kakao-bubble-card-title', { textContent: '📍 ' + (meta.label || '位置') }));
        card.appendChild(createElement('div', 'kakao-bubble-card-desc', { textContent: meta.lat.toFixed(5) + ', ' + meta.lng.toFixed(5) }));
        card.appendChild(createElement('a', 'kakao-bubble-card-link', {
            textContent: '在地圖上查看',
            href: 'https://www.openstreetmap.org/?mlat=' + meta.lat + '&mlon=' + meta.lng + '#map=16/' + meta.lat + '/' + meta.lng,
            target: '_blank',
            rel: 'noopener noreferrer'
        }));
        return { el: card, framed: true };
    }
    if (type === 'card') {
        const card = createElement('div', 'kakao-bubble-card');
        card.appendChild(createElement('div', 'kakao-bubble-card-title', { textContent: meta.title || content }));
        if (meta.desc) card.appendChild(createElement('div', 'kakao-bubble-card-desc', { textContent: meta.desc }));
        if (meta.url && /^https?:\/\//i.test(meta.url)) {
            card.appendChild(createElement('a', 'kakao-bubble-card-link', { textContent: meta.url, href: meta.url, target: '_blank', rel: 'noopener noreferrer' }));
        }
        if (meta.callId) {
            const replay = createElement('button', 'kakao-bubble-card-link', { textContent: '▶ 聽通話錄音' });
            replay.style.cssText = 'background:none;border:none;padding:0;cursor:pointer;';
            replay.onclick = e => { e.stopPropagation(); import('./apps/chats/call-replay.js').then(m => m.openCallReplay(meta.callId)); };
            card.appendChild(replay);
        }
        return { el: card, framed: true };
    }
    const text = setTextKeepingEmoji(createElement('span', 'kakao-bubble-text'), content);
    if (meta.tts_src && String(meta.tts_src).toLowerCase().startsWith('data:audio/')) {
        const wrap = createElement('div', 'kakao-bubble-audio');
        const audio = createElement('audio', '', { src: meta.tts_src, preload: 'metadata' });
        audio.controls = true;
        wrap.append(text, audio);
        return { el: wrap, framed: true };
    }
    return { el: text, framed: true };
}

function createKakaoBubble(role, content, avatar, name, characterId = null, type = 'text', meta = null) {
    const row = createElement('div', `kakao-message-row ${role}`);
    row.dataset.messageType = type || 'text';
    if (characterId) {
        row.dataset.characterId = characterId;
    }
    // 以前存下來的 AI 回覆可能還帶著思考過程（<thinking>、ECoT 註解），顯示時去掉；資料庫裡的原文不動
    const isAiText = (role === 'ai' || role === 'assistant') && (!type || type === 'text');
    const body = createBubbleBody(isAiText ? (stripReasoning(content) || content) : content, type, meta);

    if (role === 'ai' || role === 'assistant') {
        if (avatar) {
            const avatarEl = createElement('img', 'kakao-message-avatar', {
                src: avatar,
                alt: name || 'AI'
            });
            row.appendChild(avatarEl);
        }
        
        const messageContent = createElement('div', 'kakao-message-content');
        if (name) {
            messageContent.appendChild(createElement('span', 'kakao-message-name has-name', { textContent: name }));
        }
        
        const bubble = createElement('div', body.framed ? 'kakao-bubble-left' : 'kakao-media-wrap');
        bubble.appendChild(body.el);
        messageContent.appendChild(bubble);
        row.appendChild(messageContent);
    } else {
        const bubble = createElement('div', body.framed ? 'kakao-bubble-right' : 'kakao-media-wrap');
        bubble.appendChild(body.el);
        row.appendChild(bubble);
    }

    return row;
}

function createGroupTypingIndicator(avatar, name) {
    const row = createElement('div', 'kakao-message-row ai group-typing-indicator');
    
    if (avatar) {
        const avatarEl = createElement('img', 'kakao-message-avatar', {
            src: avatar,
            alt: name || 'AI'
        });
        row.appendChild(avatarEl);
    }
    
    const messageContent = createElement('div', 'kakao-message-content');
    if (name) {
        messageContent.appendChild(createElement('span', 'kakao-message-name has-name', { textContent: name }));
    }
    
    const bubble = createElement('div', 'kakao-bubble-left');
    bubble.appendChild(createElement('span', 'kakao-bubble-text', { textContent: '輸入中...' }));
    messageContent.appendChild(bubble);
    row.appendChild(messageContent);
    
    return row;
}

function createToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = createElement('div', `toast ${type}`, { textContent: message });
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.remove();
    }, 3000);
}

function createErrorModal(errorInfo) {
    const { title = '發生錯誤', message, details = '', timestamp = new Date().toISOString() } = errorInfo;
    
    const existingModal = document.getElementById('error-modal-overlay');
    if (existingModal) existingModal.remove();
    
    const overlay = createElement('div', 'error-modal-overlay', { id: 'error-modal-overlay' });
    const modal = createElement('div', 'error-modal');
    
    const header = createElement('div', 'error-modal-header');
    header.appendChild(createIcon('error', 'error-modal-icon'));
    header.appendChild(createElement('h3', 'error-modal-title', { textContent: title }));
    modal.appendChild(header);
    
    const content = createElement('div', 'error-modal-content');
    content.appendChild(createElement('p', 'error-modal-message', { textContent: message }));
    modal.appendChild(content);
    
    const errorText = '=== 錯誤報告 ===\n時間: ' + timestamp + '\n標題: ' + title + '\n訊息: ' + message + (details ? '\n詳情: ' + details : '');
    
    const detailSection = createElement('div', 'error-modal-details');
    const detailHeader = createElement('div', 'error-modal-details-header', {
        onClick: () => {
            const pre = detailSection.querySelector('pre');
            const icon = detailHeader.querySelector('.material-symbols-outlined');
            const isHidden = pre.style.display === 'none';
            pre.style.display = isHidden ? 'block' : 'none';
            icon.textContent = isHidden ? 'expand_less' : 'expand_more';
        }
    });
    detailHeader.appendChild(createElement('span', '', { textContent: '詳細資訊' }));
    detailHeader.appendChild(createIcon('expand_more', ''));
    detailSection.appendChild(detailHeader);
    
    const detailPre = createElement('pre', 'error-modal-details-content', { textContent: errorText });
    detailPre.style.display = 'none';
    detailSection.appendChild(detailPre);
    modal.appendChild(detailSection);
    
    const actions = createElement('div', 'error-modal-actions');
    
    const copyBtn = createElement('button', 'error-modal-btn copy', {
        onClick: async () => {
            try {
                await navigator.clipboard.writeText(errorText);
                copyBtn.textContent = '已複製!';
                setTimeout(() => copyBtn.textContent = '複製錯誤訊息', 2000);
            } catch (e) {
                const textarea = document.createElement('textarea');
                textarea.value = errorText;
                textarea.style.position = 'fixed';
                textarea.style.opacity = '0';
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                copyBtn.textContent = '已複製!';
                setTimeout(() => copyBtn.textContent = '複製錯誤訊息', 2000);
            }
        }
    });
    copyBtn.textContent = '複製錯誤訊息';
    actions.appendChild(copyBtn);
    
    const closeBtn = createElement('button', 'error-modal-btn close', {
        onClick: () => {
            overlay.classList.add('closing');
            setTimeout(() => overlay.remove(), 300);
        }
    });
    closeBtn.textContent = '關閉';
    actions.appendChild(closeBtn);
    
    modal.appendChild(actions);
    overlay.appendChild(modal);
    
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
            overlay.classList.add('closing');
            setTimeout(() => overlay.remove(), 300);
        }
    });
    
    document.body.appendChild(overlay);
    
    return { overlay, modal };
}

function createEmptyState(icon, title, text, action) {
    const container = createElement('div', 'empty-state');
    container.appendChild(createIcon(icon, 'empty-state-icon'));
    container.appendChild(createElement('h3', 'empty-state-title', { textContent: title }));
    container.appendChild(createElement('p', 'empty-state-text', { textContent: text }));
    
    if (action) {
        const btn = createElement('button', 'ios-btn ios-btn-primary mt-4', {
            textContent: action.label,
            onClick: action.onClick
        });
        container.appendChild(btn);
    }
    
    return container;
}

function createKakaoBottomSheet(items, options = {}) {
    const overlay = createElement('div', 'kakao-bottom-sheet-overlay');
    const sheet = createElement('div', 'kakao-bottom-sheet');
    
    const handle = createElement('div', 'kakao-bottom-sheet-handle');
    sheet.appendChild(handle);
    
    if (options.title) {
        const title = createElement('div', 'kakao-bottom-sheet-title', { textContent: options.title });
        sheet.appendChild(title);
    }
    
    if (options.customContent) {
        const scrollContainer = createElement('div');
        scrollContainer.style.flex = '1';
        scrollContainer.style.overflowY = 'auto';
        scrollContainer.style.minHeight = '0';
        scrollContainer.style.webkitOverflowScrolling = 'touch';
        scrollContainer.appendChild(options.customContent);
        sheet.appendChild(scrollContainer);
    } else {
        const grid = createElement('div', 'kakao-bottom-sheet-grid');
        
        items.forEach(item => {
            const gridItem = createElement('div', 'kakao-bottom-sheet-item');
            
            if (!item.icon && !item.label) {
                gridItem.style.visibility = 'hidden';
                grid.appendChild(gridItem);
                return;
            }
            
            gridItem.addEventListener('click', () => {
                close();
                if (item.onSelect) item.onSelect();
            });
            
            const iconWrap = createElement('div', 'kakao-bottom-sheet-item-icon');
            iconWrap.appendChild(createIcon(item.icon));
            gridItem.appendChild(iconWrap);
            
            const label = createElement('span', 'kakao-bottom-sheet-item-label', { textContent: item.label });
            gridItem.appendChild(label);
            
            grid.appendChild(gridItem);
        });
        
        sheet.appendChild(grid);
    }
    
    let isOpen = false;
    
    function open() {
        isOpen = true;
        const container = window.App?.getAppContainer() || document.getElementById('app');
        container.appendChild(overlay);
        container.appendChild(sheet);
        requestAnimationFrame(() => {
            overlay.classList.add('active');
            sheet.classList.add('active');
        });
    }
    
    function close() {
        isOpen = false;
        overlay.classList.remove('active');
        sheet.classList.remove('active');
        setTimeout(() => {
            overlay.remove();
            sheet.remove();
        }, 300);
    }
    
    overlay.addEventListener('click', close);
    
    return { open, close, overlay, sheet };
}

function createKakaoSideMenu(options) {
    const { title, sections = [], onClose } = options;
    const overlay = createElement('div', 'kakao-side-menu-overlay');
    const menu = createElement('div', 'kakao-side-menu');
    const header = createElement('div', 'kakao-side-menu-header');
    const titleEl = createElement('h2', 'kakao-side-menu-title', { textContent: title || 'Menu' });
    header.appendChild(titleEl);
    menu.appendChild(header);
    const content = createElement('div', 'kakao-side-menu-content');
    sections.forEach((section) => {
        if (section.title) {
            const sectionTitle = createElement('div', 'kakao-side-menu-section-title', { textContent: section.title });
            content.appendChild(sectionTitle);
        }
        const group = createElement('div', 'kakao-side-menu-group');
        section.items.forEach((item) => {
            if (item.divider) {
                const divider = createElement('div', 'kakao-side-menu-divider');
                content.appendChild(divider);
                return;
            }
            const itemClass = 'kakao-side-menu-item' + (item.danger ? ' kakao-side-menu-danger' : '');
            const menuItem = createElement('div', itemClass);
            if (item.avatar) {
                const avatarWrap = createElement('div', 'kakao-side-menu-item-avatar');
                avatarWrap.style.background = item.avatar;
                menuItem.appendChild(avatarWrap);
            } else if (item.icon) {
                const iconWrap = createElement('div', 'kakao-side-menu-item-icon');
                iconWrap.appendChild(createIcon(item.icon));
                menuItem.appendChild(iconWrap);
            }
            const labelWrap = createElement('div', 'kakao-side-menu-item-label');
            labelWrap.appendChild(createElement('span', '', { textContent: item.label }));
            if (item.value) {
                const valueEl = createElement('span', 'kakao-side-menu-item-value', { textContent: item.value });
                labelWrap.appendChild(valueEl);
            }
            menuItem.appendChild(labelWrap);
            if (item.toggle !== undefined) {
                const toggleClass = 'kakao-side-menu-toggle' + (item.toggle ? ' active' : '');
                const toggle = createElement('div', toggleClass);
                toggle.addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggle.classList.toggle('active');
                    if (item.onToggle) item.onToggle(toggle.classList.contains('active'));
                });
                menuItem.appendChild(toggle);
            } else {
                menuItem.appendChild(createIcon('chevron_right', 'kakao-side-menu-chevron'));
            }
            if (item.onClick) {
                menuItem.addEventListener('click', () => {
                    close();
                    item.onClick();
                });
            }
            group.appendChild(menuItem);
        });
        content.appendChild(group);
    });
    menu.appendChild(content);
    function open() {
        const container = window.App?.getAppContainer() || document.getElementById('app');
        container.appendChild(overlay);
        container.appendChild(menu);
        requestAnimationFrame(() => {
            overlay.classList.add('active');
            menu.classList.add('active');
        });
    }
    function close() {
        overlay.classList.remove('active');
        menu.classList.remove('active');
        setTimeout(() => {
            overlay.remove();
            menu.remove();
            if (onClose) onClose();
        }, 300);
    }
    overlay.addEventListener('click', close);
    return { open, close, overlay, menu };
}

export {
    createElement,
    createIcon,
    createIOSNavBar,
    createIOSGroupedList,
    createIOSSearchBar,
    createIOSSegmentedControl,
    createIOSToggle,
    createIOSSlider,
    createKakaoBottomNav,
    createKakaoFAB,
    createKakaoChatCell,
    createKakaoBubble,
    createToast,
    createErrorModal,
    createEmptyState,
    formatTime,
    createKakaoBottomSheet,
    createKakaoSideMenu,
    createGroupTypingIndicator,
    setTextKeepingEmoji
};