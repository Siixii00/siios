// 盼日子：日期計算（純函式）。日期一律是本機的 'YYYY-MM-DD' 字串。
// 事件：{ kind: 'countdown' | 'anniversary', date, repeat: 'none' | 'yearly', pinned }
const pad = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const utc = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = t => new Date(t).toISOString().slice(0, 10);
export const dayDiff = (from, to) => Math.round((utc(to) - utc(from)) / 86400000);
const addDays = (key, n) => fromUtc(utc(key) + n * 86400000);

// 同一個月日的某一年；2/29 在平年算 2/28
function inYear(key, year) {
    const [, m, d] = key.split('-').map(Number);
    const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
    return `${year}-${pad(m)}-${pad(Math.min(d, last))}`;
}

const signed = days => (days > 0 ? `D-${days}` : days === 0 ? 'D-Day' : `D+${-days}`);

// days 是「距離 target 還有幾天」，負數是已經過了
export function describeEvent(ev, today = dayKey()) {
    if (ev.kind === 'anniversary') {
        const passed = dayDiff(ev.date, today);
        if (passed < 0) return { days: -passed, target: ev.date, label: signed(-passed) };
        return { days: -passed, target: ev.date, label: `第 ${passed + 1} 天` };
    }
    let target = ev.date, nth = 0;
    if (ev.repeat === 'yearly' && ev.date < today) {
        let year = Number(today.slice(0, 4));
        if (inYear(ev.date, year) < today) year++;
        target = inYear(ev.date, year);
        nth = year - Number(ev.date.slice(0, 4));
    }
    const days = dayDiff(today, target);
    return { days, target, nth, label: signed(days) };
}

// 紀念日接下來的里程碑：整百天與週年
export function milestones(ev, today = dayKey(), count = 3) {
    if (ev.kind !== 'anniversary') return [];
    const out = [];
    const passed = Math.max(0, dayDiff(ev.date, today));
    for (let n = (Math.floor(passed / 100) + 1) * 100, i = 0; i < count; i++, n += 100) out.push({ name: `${n} 天`, date: addDays(ev.date, n - 1) });
    const first = Number(ev.date.slice(0, 4));
    for (let y = Math.max(1, Number(today.slice(0, 4)) - first), found = 0; found < count; y++) {
        const date = inYear(ev.date, first + y);
        if (date >= today) { out.push({ name: `${y} 週年`, date }); found++; }
    }
    return out.filter(m => m.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, count);
}

// 置頂 → 快到的（倒數由近到遠、紀念日照天數）→ 已經過去的
export function sortEvents(events, today = dayKey()) {
    const rank = ev => {
        if (ev.pinned) return [0, 0];
        const d = describeEvent(ev, today);
        if (ev.kind === 'anniversary') return d.days > 0 ? [1, d.days] : [2, -d.days];
        return d.days >= 0 ? [1, d.days] : [3, -d.days];
    };
    return [...events].sort((a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1]; });
}

export const pickForWidget = (events, today = dayKey()) => sortEvents(events, today)[0] || null;
