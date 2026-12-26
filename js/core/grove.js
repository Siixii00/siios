// 小樹時光：樹種解鎖、成長階段、離開就枯掉的判定（純函式）
export const GRACE_MS = 15000; // 離開畫面多久以內不算

export const SPECIES = [
    { id: 'sprout', name: '嫩芽樹', unlock: 0, leaf: '#8bc34a', shape: 'round' },
    { id: 'pine', name: '小松樹', unlock: 120, leaf: '#2e7d5b', shape: 'pine' },
    { id: 'sakura', name: '櫻花樹', unlock: 300, leaf: '#f6a5c0', shape: 'round' },
    { id: 'maple', name: '楓樹', unlock: 600, leaf: '#e8743b', shape: 'round' },
    { id: 'willow', name: '柳樹', unlock: 1200, leaf: '#a5c663', shape: 'willow' },
    { id: 'star', name: '星光樹', unlock: 2400, leaf: '#8fb8ff', shape: 'pine' }
];

export const unlocked = minutes => SPECIES.filter(s => minutes >= s.unlock);

// 0 種子、1 嫩芽、2 小樹、3 長成
export const stageOf = progress => (progress >= 1 ? 3 : progress >= 0.5 ? 2 : progress >= 0.2 ? 1 : 0);

// session：{ startAt, minutes, leftAt? }。回傳 'running' | 'done' | 'withered'
export function resolveSession(session, now = Date.now()) {
    const end = session.startAt + session.minutes * 60000;
    if (session.leftAt != null && Math.min(now, end) - session.leftAt > GRACE_MS) return 'withered';
    return now >= end ? 'done' : 'running';
}

// trees：{ minutes, done, at, species }
export function forestStats(trees, now = Date.now()) {
    const done = trees.filter(t => t.done);
    const day = t => new Date(t).toDateString();
    const sum = list => list.reduce((n, t) => n + t.minutes, 0);
    return { total: sum(done), trees: done.length, withered: trees.length - done.length, today: sum(done.filter(t => day(t.at) === day(now))) };
}
