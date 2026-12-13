// 一次性遷移：createElement 修好之前，「隱私設定」頁沒點任何等級就按「保存設定」，會因為 checked="false"
// 被瀏覽器當成已勾選，最後一個選項（詳細）贏過去，悄悄存成「詳細」。
// 沒辦法分辨某個「詳細」是使用者自己選的還是這個 bug 造成的，所以（照使用者的決定）一律改回「基本」。
//
// 只跑一次：旗標放在 SettingsDB，不能放在隱私設定那筆紀錄裡——「保存設定」是整筆覆蓋，旗標會被洗掉，
// 使用者之後自己選的「詳細」就會在下次啟動又被改回去。沒有設定紀錄（新使用者）也要記旗標，原因相同。
export const PRIVACY_FIX_KEY = 'activity_privacy_level_fix_v1';

// 回傳這次有沒有改到設定。讀寫失敗會丟出去（旗標不會記，下次啟動再試）。
export async function fixBuggyPrivacyLevel(settingsDB, activitySettingsDB) {
    if (await settingsDB.get(PRIVACY_FIX_KEY)) return false;
    const saved = await activitySettingsDB.get();
    const changed = saved?.global_level === 'detailed';
    if (changed) await activitySettingsDB.set({ ...saved, global_level: 'basic' });
    await settingsDB.set(PRIVACY_FIX_KEY, true); // 先改再記旗標：中途失敗只會多跑一次（重複執行無害）
    return changed;
}
