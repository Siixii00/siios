// Token 沒有 Gist 權限時，GitHub 建立 Gist 會回 404（不是「沒權限」），使用者只會看到 Not Found；改成說清楚缺什麼、怎麼補
export const GIST_PERMISSION_HELP = '到 GitHub 的 Settings → Developer settings → Personal access tokens，編輯這把 Token：classic 勾選 gist；fine-grained 在 Account permissions 把 Gists 設成 Read and write。存檔後 Token 字串不變，不用重貼。';

// classic Token 的權限清單在回應標頭 X-OAuth-Scopes；fine-grained Token 沒有（看不出來，不下結論，等真的建立失敗時再說明）
export function gistPermission(scopesHeader) {
  const scopes = String(scopesHeader ?? '').split(',').map(x => x.trim()).filter(Boolean);
  if (!scopes.length) return 'unknown';
  return scopes.includes('gist') ? 'ok' : 'missing';
}

class GitHubSync {
  constructor(token) {
    this.token = token;
    this.baseUrl = 'https://api.github.com';
  }

  async createGist(description, files) {
    const response = await fetch(`${this.baseUrl}/gists`, {
      method: 'POST',
      headers: {
        'Authorization': `token ${this.token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/vnd.github.v3+json'
      },
      body: JSON.stringify({
        description,
        public: false,
        files
      })
    });

    if (!response.ok) {
      const error = await response.json();
      if (response.status === 404 || (response.status === 403 && /not accessible/i.test(error.message))) {
        throw new Error(`這把 Token 沒有 Gist 權限，沒辦法建立同步資料（GitHub 回覆：${error.message}）。${GIST_PERMISSION_HELP}`);
      }
      throw new Error(`GitHub API error: ${error.message}`);
    }

    const data = await response.json();
    return data;
  }

  async updateGist(gistId, files) {
    const response = await fetch(`${this.baseUrl}/gists/${gistId}`, {
      method: 'PATCH',
      headers: {
        'Authorization': `token ${this.token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/vnd.github.v3+json'
      },
      body: JSON.stringify({
        files
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`GitHub API error: ${error.message}`);
    }

    const data = await response.json();
    return data;
  }

  async getGist(gistId) {
    const response = await fetch(`${this.baseUrl}/gists/${gistId}`, {
      headers: {
        'Authorization': `token ${this.token}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });

    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      const error = await response.json();
      throw new Error(`GitHub API error: ${error.message}`);
    }

    const data = await response.json();
    return data;
  }

  // 讀 gist 裡的某個檔案內容；檔案太大時 API 只回傳截斷的內容，要另外抓完整的 raw_url
  async readFile(gist, name) {
    const file = gist?.files?.[name];
    if (!file) return null;
    if (!file.truncated || !file.raw_url) return file.content;
    const response = await fetch(file.raw_url, { headers: { 'Authorization': `token ${this.token}` } });
    if (!response.ok) throw new Error(`GitHub 檔案讀取失敗：${response.status}`);
    return response.text();
  }

  async deleteGist(gistId) {
    const response = await fetch(`${this.baseUrl}/gists/${gistId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `token ${this.token}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });

    if (!response.ok && response.status !== 204) {
      const error = await response.json();
      throw new Error(`GitHub API error: ${error.message}`);
    }

    return true;
  }

  async listGists() {
    const response = await fetch(`${this.baseUrl}/gists`, {
      headers: {
        'Authorization': `token ${this.token}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`GitHub API error: ${error.message}`);
    }

    const data = await response.json();
    return data;
  }

  async testConnection() {
    try {
      const response = await fetch(`${this.baseUrl}/user`, {
        headers: {
          'Authorization': `token ${this.token}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      });

      if (!response.ok) {
        return { success: false, error: 'Invalid token' };
      }

      const user = await response.json();
      return { success: true, user, gist: gistPermission(response.headers.get('X-OAuth-Scopes')) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  static async validateToken(token) {
    const github = new GitHubSync(token);
    return await github.testConnection();
  }
}

export { GitHubSync };