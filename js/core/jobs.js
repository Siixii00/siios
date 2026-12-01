// 打工的純邏輯：選一份工開工，真實時間倒數（沒開 App 也照算），回來領薪水。每天最多 2 班，一次只能做一班。
// 不碰瀏覽器與資料庫；時間用時間戳，所以沒有任何「狂點加速」的空間。
export const MIN = 60000;
export const DAILY_SHIFTS = 2;

// pay 依班長排：越長時薪越低（短班最划算，但要常回來），每天最多 2 班所以長班才拿得到大錢
export const JOBS = [
    { id: 'flyer', icon: '📣', name: '發傳單', minutes: 30, pay: 300, desc: '站在路口發傳單，輕鬆的小差事。', lines: ['傳單發完了，路人比想像中友善。', '發到一半下起毛毛雨，還好帶了傘。', '店長說你很會笑，下次再來。'] },
    { id: 'cafe', icon: '☕', name: '咖啡廳店員', minutes: 120, pay: 850, desc: '點單、做飲料、擦桌子。', lines: ['拉花終於拉出一顆像樣的愛心。', '尖峰時段手忙腳亂，但客人都很有耐心。', '收班時店長請了一塊蛋糕。'] },
    { id: 'books', icon: '📚', name: '書店店員', minutes: 240, pay: 1400, desc: '上架、結帳、整理書櫃，安靜的長班。', lines: ['整理新書時翻到一本很想買的書。', '有位老先生來問了三次同一本書，最後笑著離開。', '下班前把最後一排書排整齊了。'] }
];
export const jobById = id => JOBS.find(j => j.id === id) || null;

export const emptyWork = () => ({ day: '', count: 0, current: null, shifts: 0, earned: 0 });

// 換了一天，今天已經開工的班數歸零（進行中的班不受影響）
const rolled = (s, day) => (s.day === day ? { ...s } : { ...s, day, count: 0 });

export const shiftsLeft = (s, day) => Math.max(0, DAILY_SHIFTS - (s.day === day ? s.count : 0));

export function startShift(state, jobId, now, day) {
    const job = jobById(jobId);
    if (!job) throw new Error('沒有這份工作');
    if (state.current) throw new Error('你已經在上班了，先把這班做完（或放棄）');
    const s = rolled(state, day);
    if (s.count >= DAILY_SHIFTS) throw new Error(`今天已經上過 ${DAILY_SHIFTS} 班了，明天再來`);
    s.count += 1;
    s.current = { job: job.id, start: now, end: now + job.minutes * MIN };
    return s;
}

// 目前這班的狀態：{ job, end, done, leftMs }；沒有在上班回傳 null
export function shiftStatus(state, now) {
    const c = state.current;
    const job = c && jobById(c.job);
    if (!job) return null;
    return { job, start: c.start, end: c.end, done: now >= c.end, leftMs: Math.max(0, c.end - now) };
}

// 領薪水：班還沒結束不能領。回傳 { state, pay, job }
export function claimShift(state, now) {
    const st = shiftStatus(state, now);
    if (!st) throw new Error('目前沒有在上班');
    if (!st.done) throw new Error('這班還沒結束');
    return { state: { ...state, current: null, shifts: state.shifts + 1, earned: state.earned + st.job.pay }, pay: st.job.pay, job: st.job };
}

// 放棄這班：沒有薪水，今天的班數也不退（所以開工前想清楚）
export function abandonShift(state) {
    if (!state.current) throw new Error('目前沒有在上班');
    return { ...state, current: null };
}

// 領薪水之後寫進記憶的一句話（所有角色都看得到，讓聊天時知道你去打工了）
export const workMemoryText = (job, pay) => `用戶打工：${job.name}，做了 ${job.minutes >= 60 ? job.minutes / 60 + ' 小時' : job.minutes + ' 分鐘'}，領了 $${pay.toLocaleString()} 的薪水。`;

// 一天最多能靠打工賺多少（給測試與說明用）
export const maxDailyPay = () => Math.max(...JOBS.map(j => j.pay)) * DAILY_SHIFTS;
