// 越南文對照表：原文 → 越南文。分檔和英文版一樣；原文重複時後面的蓋掉前面的
import skin from './skin.js';
import common from './common.js';
import onboarding from './onboarding.js';
import onboardingExtra from './onboarding-extra.js';
import settings from './settings.js';
import chat from './chat.js';
import messages from './messages.js';
import chatMessages from './chat-messages.js';
import miniApps from './mini-apps.js';
import moreOmikuji from './more-omikuji.js';
import moreRecipes from './more-recipes.js';
import moreApps from './more-apps.js';
import moreShared from './more-shared.js';
import moreFarm from './more-farm.js';
import morePomodoro from './more-pomodoro.js';
import moreIncome from './more-income.js';
import moreMusic from './more-music.js';
import moreDating from './more-dating.js';
import morePatterns from './more-patterns.js';

export default { ...moreOmikuji, ...moreRecipes, ...moreApps, ...moreShared, ...moreFarm, ...morePomodoro, ...moreIncome, ...moreMusic, ...moreDating, ...morePatterns, ...skin, ...common, ...onboarding, ...onboardingExtra, ...settings, ...chat, ...messages, ...chatMessages, ...miniApps };
