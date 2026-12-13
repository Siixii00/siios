class PrivacyFilter {
  static filter(activity, privacyLevel) {
    const filtered = { ...activity };
    
    switch (privacyLevel) {
      case 'basic':
        return this.filterBasic(filtered);
      case 'summary':
        return this.filterSummary(filtered);
      case 'detailed':
        return this.filterDetailed(filtered);
      default:
        return this.filterBasic(filtered);
    }
  }

  static filterBasic(activity) {
    return {
      platform: activity.platform,
      activity_type: activity.activity_type,
      timestamp: activity.timestamp,
      source: activity.source,
      id: activity.id,
      metadata: {
        count: 1
      }
    };
  }

  static filterSummary(activity) {
    return {
      platform: activity.platform,
      activity_type: activity.activity_type,
      timestamp: activity.timestamp,
      source: activity.source,
      id: activity.id,
      summary: {
        title: activity.title ? this.truncate(activity.title, 50) : '',
        count: activity.count || 1
      },
      // 「摘要」只有標題、次數與時長：網址、影片 ID 這類 metadata 只有「詳細」才帶（以前整包 metadata 都送出去，會洩漏網址）
      metadata: typeof activity.metadata?.duration === 'number' ? { duration: activity.metadata.duration } : {}
    };
  }

  static filterDetailed(activity) {
    return {
      ...activity,
      title: activity.title ? this.truncate(activity.title, 100) : '',
      content: activity.content ? this.truncate(activity.content, 200) : ''
    };
  }

  static truncate(text, maxLength) {
    if (!text) return '';
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength - 3) + '...';
  }

  static shouldRecord(platform, activityType, settings) {
    if (!settings.enabled) return false;
    if (!settings.platforms[platform]?.enabled) return false;
    return true;
  }
}

export { PrivacyFilter };
