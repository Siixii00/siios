const STORAGE_KEY = 'siios_activities';
const SETTINGS_KEY = 'siios_settings';

let writing = Promise.resolve();

class ActivityStorage {
  static async getActivities() {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    return result[STORAGE_KEY] || [];
  }

  // 常常好幾筆同時送到，各自讀出、改、寫回會互相蓋掉，所以排隊寫
  static queue(task) {
    const write = writing.then(task);
    writing = write.catch(() => {});
    return write;
  }

  static addActivity(activity) {
    return this.queue(() => this.appendActivity(activity));
  }

  static async appendActivity(activity) {
    const activities = await this.getActivities();
    activities.push({
      ...activity,
      id: `ext_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now(),
      source: 'extension'
    });
    
    // Keep only last 1000 activities locally
    if (activities.length > 1000) {
      activities.splice(0, activities.length - 1000);
    }
    
    await chrome.storage.local.set({ [STORAGE_KEY]: activities });
    return activities;
  }

  // 只刪掉指定 id 的紀錄，回傳刪了幾筆
  static removeActivities(ids) {
    const remove = new Set(ids);
    return this.queue(async () => {
      const activities = await this.getActivities();
      const kept = activities.filter(a => !remove.has(a.id));
      await chrome.storage.local.set({ [STORAGE_KEY]: kept });
      return activities.length - kept.length;
    });
  }

  static async getSettings() {
    const result = await chrome.storage.local.get(SETTINGS_KEY);
    return result[SETTINGS_KEY] || {
      enabled: false,
      github_token: '',
      gist_id: '',
      encryption_key: '',
      sync_interval: 300000, // 5 minutes
      platforms: {},
      privacy_level: 'basic',
      retention_days: 30
    };
  }

  static async updateSettings(settings) {
    await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
  }
}

export { ActivityStorage };