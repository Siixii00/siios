// 英文對照表：原文 → 英文。分檔只是好找；原文重複時後面的蓋掉前面的
import skin from './skin.js';
import common from './common.js';
import onboarding from './onboarding.js';
import onboardingExtra from './onboarding-extra.js';
import settings from './settings.js';
import chat from './chat.js';
import messages from './messages.js';
import chatMessages from './chat-messages.js';
import miniApps from './mini-apps.js';
import moreDating from './more-dating.js';
import moreAppsAL from './more-apps-a-l.js';
import moreAppsMZ from './more-apps-m-z.js';
import moreCore from './more-core.js';
import moreManual from './more-manual.js';
import food from './more-food.js';

// core：日韓越的對照表要收錄一樣的原文；more-* 是英文多翻的部分（原文重複時用 core 的）
export const core = { ...skin, ...common, ...onboarding, ...onboardingExtra, ...settings, ...chat, ...messages, ...chatMessages, ...miniApps };
export default { ...food, ...moreDating, ...moreAppsAL, ...moreAppsMZ, ...moreCore, ...moreManual, ...core };
