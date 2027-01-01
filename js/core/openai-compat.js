// OpenAI 的新版（推理）模型不收 max_tokens、自訂 temperature、top_p，錯誤訊息會指名是哪一個。
// 呼叫聊天服務的地方很多，所以在 fetch 這一層改好重送；其他服務、其他錯誤都原樣交回。
const learned = new Map(); // 「網址＋模型」→ 要改的參數（這次開著 App 期間記住，少花幾次請求）
const MIN_COMPLETION_TOKENS = 2048; // max_completion_tokens 把思考也算在內，原本幾十、幾百的上限常常只夠思考、回覆是空的

const FIXES = {
    max_tokens: {
        asks: message => message.includes('max_completion_tokens'),
        apply: body => { body.max_completion_tokens = Math.max(body.max_tokens, MIN_COMPLETION_TOKENS); delete body.max_tokens; }
    },
    temperature: {
        asks: message => /unsupported[^]*'temperature'/i.test(message),
        apply: body => { delete body.temperature; }
    },
    top_p: {
        asks: message => /unsupported[^]*'top_p'/i.test(message),
        apply: body => { delete body.top_p; }
    }
};

export function adaptingFetch(fetchImpl) {
    return async (url, init) => {
        if (!String(url).endsWith('/chat/completions') || typeof init?.body !== 'string') return fetchImpl(url, init);
        const body = JSON.parse(init.body);
        const key = url + ' ' + body.model;
        const fixes = learned.get(key) || new Set();
        const send = () => {
            const next = { ...body };
            for (const name of fixes) if (name in next) FIXES[name].apply(next);
            return fetchImpl(url, { ...init, body: JSON.stringify(next) });
        };
        let response = await send();
        while (response.status === 400) {
            const message = await response.clone().text();
            const name = Object.keys(FIXES).find(n => n in body && !fixes.has(n) && FIXES[n].asks(message));
            if (!name) break;
            fixes.add(name);
            learned.set(key, fixes);
            response = await send();
        }
        return response;
    };
}
