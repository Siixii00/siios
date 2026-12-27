import { ActivityStorage } from '../utils/storage.js';
import { PrivacyFilter } from '../utils/privacy-filter.js';
import { CloudSync } from '../utils/cloud-sync.js';

const MAX_ACTIVITIES = 1000;
// 傳出去滿這麼久、雲端還在，才算送到。要長過 PWA 一次「下載→合併→寫回」
const CONFIRM_AFTER_MS = 60000;

let syncing = Promise.resolve();

// 把本機累積的活動，合併進 PWA 使用的加密 GitHub Gist（跟 PWA「跨裝置同步」是同一份資料）。
// 需要在擴充功能設定填 GitHub Token、Gist ID、加密金鑰（都從 PWA 的「設定 → 跨裝置同步」複製）。
class ActivitySync {
  static isConfigured(settings) {
    return !!(settings?.github_token && settings?.gist_id && settings?.encryption_key);
  }

  // 合併（以 id 去重，同一個 id 取較新的），最新的在前，最多保留 MAX_ACTIVITIES 筆
  static merge(remote, local) {
    const byId = new Map();
    for (const a of [...remote, ...local]) {
      if (!a || !a.id) continue;
      const existing = byId.get(a.id);
      if (!existing || (a.timestamp || 0) >= (existing.timestamp || 0)) byId.set(a.id, a);
    }
    return Array.from(byId.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, MAX_ACTIVITIES);
  }

  // 同步一次只跑一個：定時同步和「立即同步」重疊時，晚到的上傳會蓋掉另一次的，那幾筆本機和雲端都沒了。
  // 不能排 storage 那條寫入佇列：傳輸期間會卡住寫入，裡面的刪除還會等到自己
  static sync() {
    const run = syncing.then(() => this.runSync());
    syncing = run.catch(() => {});
    return run;
  }

  static async runSync() {
    const settings = await ActivityStorage.getSettings();

    if (!settings.enabled || !this.isConfigured(settings)) {
      return { success: false, error: '尚未設定 GitHub Token、Gist ID 與加密金鑰' };
    }

    const activities = await ActivityStorage.getActivities();

    if (activities.length === 0) {
      return { success: true, synced: 0 };
    }

    const filtered = activities.map(activity => PrivacyFilter.filter(activity, settings.privacy_level));

    try {
      const checkedAt = Date.now();
      const remote = await CloudSync.downloadFromGitHub(settings.github_token, settings.gist_id, settings.encryption_key);
      const inCloud = new Set((remote.activities || []).map(a => a.id));
      const merged = this.merge(remote.activities || [], filtered);
      // 雲端少了哪幾筆（還沒傳的，或傳過卻被蓋掉的）；都在就不用寫
      const missing = activities.filter(a => !inCloud.has(a.id));
      if (missing.length > 0) {
        await CloudSync.uploadToGitHub(merged, settings.github_token, settings.gist_id, settings.encryption_key);
      }
      // 傳上去不代表留得住：PWA 可能正拿著舊內容要寫回同一個 Gist，所以先記下傳出的時間（sent_at），
      // 之後下載時雲端還在才刪。上傳期間新進來的、被 MAX_ACTIVITIES 切掉的不在 merged 裡，原樣留著
      const sent = new Set(merged.map(a => a.id));
      await ActivityStorage.updateActivities(list => list
        .filter(a => !(inCloud.has(a.id) && checkedAt - a.sent_at >= CONFIRM_AFTER_MS))
        .map(a => sent.has(a.id) && !(inCloud.has(a.id) && a.sent_at) ? { ...a, sent_at: Date.now() } : a));
      return { success: true, synced: missing.filter(a => sent.has(a.id)).length, total: merged.length };
    } catch (error) {
      console.error('[ActivitySync] Sync failed:', error);
      return { success: false, error: error.message };
    }
  }
}

export { ActivitySync };
