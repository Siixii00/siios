// 請 AI 代寫世界書：組提示詞、清理回覆、寫法教學。純函式，不碰網路（呼叫 API 的是 js/apps/world-info/ai-worldbook.js）。
// AI 的回覆沿用「# 標題／關鍵字：甲, 乙／內容」的純文字格式（和手動匯入同一種），交給 worldbook-parser 解析：沒有關鍵字＝一直帶入，有關鍵字＝出現才帶入。

export const KINDS = [
    { id: 'rule', label: '世界規則' },
    { id: 'place', label: '地點' },
    { id: 'faction', label: '組織與勢力' },
    { id: 'person', label: '重要人物' },
    { id: 'item', label: '道具與技術' },
    { id: 'history', label: '歷史與傳說' },
    { id: 'custom', label: '日常與風俗' }
];
export const DEFAULT_KINDS = ['rule', 'place', 'faction', 'person'];
export const COUNTS = [5, 8, 12];
export const EXAMPLE_BRIEF = '現代都市，異能者躲在普通人之間生活，必須向「管理局」登記。氣氛偏溫柔日常，偶爾有一點懸疑。主要場景是舊港區的咖啡店和管理局的分部。';

// 「怎麼寫世界書」教學：給手動寫的人，也給要請 AI 代寫的人（怎麼跟 AI 說）
export const GUIDE = [
    { title: '世界書是什麼', lines: ['聊天時 AI 會讀到的「世界背景資料」：規則、地點、組織、人物關係、歷史。', '角色本人的個性、說話方式不放這裡，那是角色設定的事。'] },
    { title: '兩種條目，花費不同', lines: ['【一直帶入】不寫關鍵字。每一則訊息都會跟著送出去，會花額度。只放最重要的規則、時代與基調，2～5 條、每條 200 字內。', '【關鍵字帶入】寫了關鍵字。訊息裡出現關鍵字才送出。地點、組織、人物、道具都放這種，一條 80～250 字。'] },
    { title: '一條只講一件事', lines: ['「星辰學院」一條、「院長」一條，不要把整個世界塞進同一條。分開寫，AI 才會在需要的時候只拿到需要的。'] },
    { title: '關鍵字怎麼挑', lines: ['挑聊天時真的會打出來的詞，包含別稱與簡稱（例如「星辰學院」「學院」「魔法學校」）。', '不要用太常見的字（「人」「去」「好」），不然每次都會被觸發。'] },
    { title: '內容怎麼寫', lines: ['用「在這個世界……」「某某是……」這種描述，寫具體的名字、數字、規則、限制與後果，少用形容詞。', '不要寫命令（「你必須……」），不要替角色或使用者寫台詞與劇情。條目之間不要互相矛盾，同一個東西的名字前後要一致。'] },
    { title: '怎麼跟 AI 說（簡介怎麼寫）', lines: ['用一句話講類型、時代、地點。', '列出 1～3 個這個世界最特別的規則。', '點名想出現的地點、組織、人物；也可以寫氣氛，和不想要的東西。', '寫得越具體越好：只寫「奇幻世界」會得到最普通的設定，給它名字和細節它才會寫出你的世界。'] },
    { title: '寫完之後', lines: ['AI 寫的是草稿，匯入前請自己讀一遍，不要的條目取消勾選（點內容可以展開全文）。', '不滿意就改簡介再按一次，新的會追加在預覽後面，不會蓋掉舊的。', '匯入後可以在「全局設定」「關鍵字設定」裡逐條修改。'] }
];

const clip = (s, n) => String(s ?? '').replace(/\r/g, '').trim().slice(0, n);
const BRIEF_MAX = 2000, EXTRA_MAX = 500, EXISTING_MAX = 60;

export function buildWorldbookMessages({ brief, kinds = DEFAULT_KINDS, count = 8, extra = '', existing = [] }) {
    const labels = KINDS.filter(k => kinds.includes(k.id)).map(k => k.label);
    const always = kinds.includes('rule') ? Math.max(1, Math.min(3, Math.round(count / 4))) : 0; // 一直帶入的條目每則訊息都送，要少
    const system = `你是角色扮演「世界書」的撰寫助手。世界書是一組短條目，聊天時會依需要附給 AI 角色當背景資料。請依使用者的簡介寫條目。

輸出格式（嚴格遵守；只輸出條目，前後不要寫任何說明，也不要用程式碼區塊）：
# 條目標題
關鍵字：詞1, 詞2, 詞3
條目內容

寫法：
1. 每個條目只講一件事，內容 80～250 字。用中性的描述寫事實（「在這個世界……」「某某是……」），不要寫給角色的命令（「你必須……」），不要替使用者或角色寫台詞或劇情。
2. ${always ? `「一直生效」的條目（世界的基本規則、時代、基調）寫 ${always} 條，這種條目不寫「關鍵字：」那一行；其他條目` : '所有條目'}都要有「關鍵字：」那一行，列 2～5 個聊天時真的會打出來的詞，要包含別稱與簡稱，不要用太常見的字。
3. 具體勝過形容詞：寫出名稱、數字、規則、限制與後果。條目之間不可矛盾，同一個東西的名字前後要一致。
4. 使用繁體中文。`;
    const names = existing.slice(0, EXISTING_MAX);
    const user = [
        `請寫 ${count} 個條目。`,
        `世界簡介：${clip(brief, BRIEF_MAX)}`,
        labels.length && `想要的條目類型：${labels.join('、')}`,
        clip(extra, EXTRA_MAX) && `補充：${clip(extra, EXTRA_MAX)}`,
        names.length && `已經有這些條目了，請寫不同的：${names.join('、')}`
    ].filter(Boolean).join('\n');
    return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

// 不接 API 時：把同一份提示詞合成一段文字，讓使用者複製去別的 AI 對話，再把回覆貼回來
export const messagesToPrompt = ([system, user]) => `${system.content}\n\n————\n\n${user.content}`;

// 每個條目約 250 字，留餘裕；各家 API 的上限不同，不要求太多
export const maxTokensFor = count => Math.min(6000, 600 + count * 450);

// 去掉整段包住的程式碼區塊，和第一個標題之前的客套話；找不到標題就原樣交給解析器
export function cleanAiOutput(text) {
    let t = String(text ?? '').replace(/\r\n?/g, '\n').trim();
    t = t.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim();
    const m = /^[ \t]{0,3}#{1,6}[ \t]+\S/m.exec(t);
    return m ? t.slice(m.index) : t;
}
