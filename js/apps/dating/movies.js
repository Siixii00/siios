// 電影院的節目單：內建一份經典片單，每週輪換 6 部；有 TMDB 金鑰的話改用真實的「本週上映中」，一週更新一次。
// 簡介是自己寫的短句。純資料與一個網路請求（可以換成假的來測試）。
import { hashStr } from './pixel.js';
import { seeded } from './nails.js';

const M = (id, title, year, genres, minutes, synopsis) => ({ id, title, year, genres, minutes, synopsis });
export const CLASSICS = [
    M('c-totoro', '龍貓', 1988, ['動畫', '溫馨'], 86, '兩個小女孩搬到鄉下，遇見森林裡毛茸茸的守護者。'),
    M('c-spirited', '神隱少女', 2001, ['動畫', '奇幻'], 125, '小女孩誤闖神明的澡堂，靠自己的努力找回名字與家人。'),
    M('c-kiki', '魔女宅急便', 1989, ['動畫', '溫馨'], 103, '十三歲的小魔女離家獨立，在海邊的城市開起快遞店。'),
    M('c-howl', '哈爾移動城堡', 2004, ['動畫', '愛情', '奇幻'], 119, '被施了魔法的少女，住進一座會走路的城堡。'),
    M('c-yourname', '你的名字。', 2016, ['動畫', '愛情'], 106, '兩個素未謀面的高中生，在夢裡交換了彼此的人生。'),
    M('c-roman', '羅馬假期', 1953, ['愛情', '喜劇'], 118, '逃出宮廷的公主，與記者共度羅馬的一天。'),
    M('c-abouttime', '真愛每一天', 2013, ['愛情', '喜劇', '奇幻'], 123, '家族的男人都能回到過去，他想用這個能力追到心上人。'),
    M('c-loveletter', '情書', 1995, ['愛情', '劇情'], 117, '一封寄往天國的信，意外喚醒了雪地裡的回憶。'),
    M('c-lalaland', '樂來越愛你', 2016, ['音樂', '愛情'], 128, '洛杉磯的演員與爵士鋼琴家，在夢想與彼此之間做選擇。'),
    M('c-midnight', '午夜巴黎', 2011, ['愛情', '奇幻', '喜劇'], 94, '作家每到午夜就會回到一百年前的巴黎。'),
    M('c-cape7', '海角七號', 2008, ['愛情', '音樂', '喜劇'], 130, '一群小鎮居民組成樂團，還有一封遲到六十年的情書。'),
    M('c-girl', '那些年，我們一起追的女孩', 2011, ['愛情', '喜劇'], 109, '高中時暗戀的那個女孩，和一群吵吵鬧鬧的朋友。'),
    M('c-shaonu', '我的少女時代', 2015, ['愛情', '喜劇'], 134, '平凡的女孩，和學校裡最難搞的壞學生之間的奇妙交換。'),
    M('c-inception', '全面啟動', 2010, ['科幻', '懸疑'], 148, '潛入夢境偷走祕密的團隊，這次要把一個念頭放進別人腦中。'),
    M('c-interstellar', '星際效應', 2014, ['科幻', '劇情'], 169, '為了尋找新家園出發的太空人，和留在地球上的女兒。'),
    M('c-goodwill', '心靈捕手', 1997, ['劇情'], 126, '天才清潔工，和一位願意聽他說話的心理學教授。'),
    M('c-insideout', '腦筋急轉彎', 2015, ['動畫', '喜劇', '溫馨'], 95, '住在小女孩腦袋裡的五種情緒，一起手忙腳亂地過日子。'),
    M('c-shawshank', '刺激1995', 1994, ['劇情'], 142, '被冤枉入獄的銀行家，用二十年的耐心挖出一條路。'),
    M('c-parasite', '寄生上流', 2019, ['劇情', '懸疑'], 132, '半地下室的一家人，慢慢住進了豪宅的生活裡。'),
    M('c-alien', '異形', 1979, ['恐怖', '科幻'], 117, '太空貨船收到了求救訊號，船員們帶回了不該帶的東西。'),
    M('c-moonrise', '月升王國', 2012, ['喜劇', '愛情'], 94, '兩個十二歲的孩子約好一起逃走，整座島的大人都在找他們。'),
    M('c-kungfu', '功夫熊貓', 2008, ['動畫', '喜劇'], 92, '最愛吃麵的胖熊貓，意外成了傳說中的神龍大俠。'),
    M('c-silence', '沉默的羔羊', 1991, ['懸疑', '恐怖'], 118, '年輕的探員，必須向一位危險的天才求助。'),
    M('c-life', '美麗人生', 1997, ['劇情', '溫馨'], 116, '一位父親用想像力，替兒子守住一個溫柔的世界。')
];

// 電影類型 → 口味標籤（和 menus.js 的 TASTES 對得起來）
const GENRE_TAGS = { 愛情: ['浪漫', '愛情'], 浪漫: ['浪漫', '愛情'], 動畫: ['動畫'], 溫馨: ['溫馨'], 家庭: ['溫馨'], 喜劇: ['喜劇', '輕鬆'], 科幻: ['懸疑'], 懸疑: ['懸疑'], 驚悚: ['懸疑'], 恐怖: ['懸疑'], 犯罪: ['劇情', '懸疑'], 劇情: ['劇情'], 音樂: ['浪漫'], 奇幻: ['動畫', '浪漫'], 紀錄: ['知識'] };
export const tagsOf = genres => [...new Set((genres || []).flatMap(g => GENRE_TAGS[g] || []))];
export const TICKET = 280;

// 每週輪換：同一週看到的片單固定，下一週換 6 部
// 以週一為一週的開始：同一個星期一到星期日看到同一份
export const weekKey = (d = new Date()) => { const t = new Date(d.getFullYear(), d.getMonth(), d.getDate()); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return `${t.getFullYear()}-${t.getMonth() + 1}-${t.getDate()}`; };
export function classicsFor(date = new Date(), n = 6) {
    const rng = seeded(hashStr(weekKey(date) + '|movies'));
    return [...CLASSICS].sort(() => rng() - 0.5).slice(0, n);
}

// 轉成選單的一項（和菜單用同一套介面）
export const toItem = m => ({
    id: m.id, group: m.genres[0] || '電影', name: `《${m.title}》`, icon: '🎬', price: TICKET, tags: tagsOf(m.genres), look: { kind: 'plate', color: '#7a6a9a' },
    desc: `${m.year}・${m.genres.join('／')}${m.minutes ? `・${m.minutes} 分鐘` : ''}${m.rating ? `・★${m.rating.toFixed(1)}` : ''}　${m.synopsis}`
});

// TMDB 的 now_playing 回應 → 片單
const TMDB_GENRES = { 28: '動作', 12: '冒險', 16: '動畫', 35: '喜劇', 80: '犯罪', 99: '紀錄', 18: '劇情', 10751: '家庭', 14: '奇幻', 36: '歷史', 27: '恐怖', 10402: '音樂', 9648: '懸疑', 10749: '愛情', 878: '科幻', 53: '驚悚', 10752: '戰爭', 37: '西部' };
export function parseTmdb(json, n = 8) {
    return (Array.isArray(json?.results) ? json.results : []).filter(r => r && r.id && r.title).slice(0, n).map(r => ({
        id: `tmdb-${r.id}`, title: String(r.title).slice(0, 40), year: Number(String(r.release_date || '').slice(0, 4)) || '', genres: (r.genre_ids || []).map(g => TMDB_GENRES[g]).filter(Boolean).slice(0, 3),
        minutes: null, rating: Number(r.vote_average) || 0, synopsis: String(r.overview || '').replace(/\s+/g, ' ').slice(0, 70) || '（沒有簡介）'
    }));
}

// 取得「現在的節目單」：有 TMDB 金鑰就抓真的（一週快取一次），失敗或沒金鑰就用內建的經典片單
export async function loadNowShowing({ db, now = new Date(), fetchImpl = globalThis.fetch } = {}) {
    const classics = extra => ({ list: classicsFor(now).map(toItem), source: 'classics', ...extra });
    try {
        const key = String((await db.get('tmdb_api_key')) || '').trim();
        if (!key || !fetchImpl) return classics();
        const stamp = hashStr(key), cache = await db.get('cinema_cache');
        if (cache?.list?.length && cache.stamp === stamp && now.getTime() - cache.at < 7 * 86400000) return { list: cache.list, source: 'tmdb' };
        const res = await fetchImpl(`https://api.themoviedb.org/3/movie/now_playing?api_key=${encodeURIComponent(key)}&language=zh-TW&region=TW&page=1`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const list = parseTmdb(await res.json()).map(toItem);
        if (!list.length) return classics({ error: '沒有取得上映中的電影' });
        await db.set('cinema_cache', { at: now.getTime(), list, stamp });
        return { list, source: 'tmdb' };
    } catch (e) {
        return classics({ error: String(e?.message || e) });
    }
}
