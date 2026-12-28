// 備份檔裡不帶 API 金鑰、登入權杖與 Cookie：換手機時自己重填。還原時反過來，不讓備份洗掉這台裝置已經填好的金鑰。
import { FIELDS } from './voice-services.js';
import { normalizeLayout } from './home-layout.js';

// 整個設定值就是憑證的（之後新增的 *_api_key／*_token／*_cookie 也會算進來）
const SECRET_SETTING = /(^|_)(api_key|token|cookie)$|^discord_(worker|backup)_key$|^cross_device_sync$/;

// 金鑰 → 跟著它的設定（第一個是它會被送去的網址）
const GOES_WITH = {
    api_key: ['api_url', 'model'],
    embedding_api_key: ['embedding_url', 'embedding_model', 'embedding_dimensions'],
    memory_api_key: ['memory_api_url', 'memory_model'],
    vision_api_key: ['vision_api_url', 'vision_api_model'],
    discord_worker_key: ['discord_worker_url']
};
// 這兩項沒有專用金鑰時會改用主要金鑰：有專用金鑰的，網址和模型也不備份，不然還原後主要金鑰會被送到那一家
const FALLS_BACK = ['embedding_api_key', 'memory_api_key'];

// 只有某幾欄是金鑰的設定：[金鑰欄位, ...跟著它的欄位]
const NESTED = {
    voice_call: Object.keys(FIELDS).filter(k => FIELDS[k].secret).map(k => (k === 'openaiKey' ? [k, 'openaiUrl'] : [k])),
    wiki_notion_config: [['token', 'mcpUrl']],
    synth_config: [['token', 'url']],
    push_config: [['key', 'url', 'deviceId', 'enabled']]
};
const SYNTH_KIND = ['key', 'provider', 'providerUrl'];

// 一個設定裡每一處金鑰：[那一層物件, 本機對應的那一層, 欄位]
function secretSpots(name, value, local) {
    const spots = (NESTED[name] || []).map(fields => [value, local, fields]);
    if (name === 'synth_config') {
        for (const kind of Object.keys(value?.kinds || {})) spots.push([value.kinds[kind], local?.kinds?.[kind], SYNTH_KIND]);
    }
    return spots;
}

// 備份沒帶這把金鑰、這台裝置有：金鑰和跟著它的欄位都用本機的，免得把金鑰送到別的網址
function keepLocal(incoming, local, [key, ...rest]) {
    if (!incoming || incoming[key] || !local?.[key]) return;
    for (const field of [key, ...rest]) incoming[field] = local[field];
}

/** 匯出前把金鑰拿掉。傳入的資料不會被改到。 */
export function stripSecrets(data) {
    const out = { ...data };
    if (data.settings) {
        const settings = structuredClone(data.settings);
        for (const key of FALLS_BACK) {
            if (settings[key] && settings[GOES_WITH[key][0]]) GOES_WITH[key].forEach(f => delete settings[f]);
        }
        for (const [name, value] of Object.entries(settings)) {
            if (SECRET_SETTING.test(name)) { delete settings[name]; continue; }
            for (const [record, , [key]] of secretSpots(name, value)) if (record?.[key]) record[key] = '';
        }
        if (settings.push_config) {
            settings.push_config.enabled = false; // 沒有密鑰、也沒訂閱，新手機要自己重新開啟
            delete settings.push_config.deviceId; // 帶到別台會蓋掉原本那台在伺服器上的登記
        }
        out.settings = settings;
    }
    if (data.mcpConfigs) out.mcpConfigs = data.mcpConfigs.map(config => ({ ...config, apiKey: '' }));
    return out;
}

/** 還原時要寫回的設定（local 是這台裝置現在的設定） */
export function settingsForRestore(incoming, local = {}) {
    const settings = structuredClone(incoming);
    for (const [key, fields] of Object.entries(GOES_WITH)) {
        if (!settings[key] && local[key]) fields.forEach(f => delete settings[f]);
    }
    for (const [name, value] of Object.entries(settings)) {
        for (const spot of secretSpots(name, value, local[name])) keepLocal(...spot);
    }
    // 舊備份沒有排列紀錄（當時是完整桌面）：還原到只放聊天和設定的新裝置時，把桌面改回完整版
    if (!settings.home_layout && local.home_layout?.installed) settings.home_layout = normalizeLayout(null);
    const push = settings.push_config;
    if (push) { // 裝置 ID 只用這台自己的；舊備份裡帶的不拿來用
        delete push.deviceId;
        if (local.push_config?.deviceId) push.deviceId = local.push_config.deviceId;
        else push.enabled = false;
    }
    return settings;
}

export function mcpForRestore(incoming, local) {
    const config = { ...incoming, apiKey: incoming.apiKey || '' };
    keepLocal(config, local, ['apiKey', 'endpoint']);
    return config;
}
