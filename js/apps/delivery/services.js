// 真實的外送服務：只開它們自己的官網／App，SIIOS 不經手付款，也拿不到訂單。
// 依裝置時區先挑幾家，使用者可以自己改。2026-12 查證：有些公司退出了部分市場（Deliveroo、Wolt、foodpanda），表裡已拿掉。

export const SERVICES = [
    { id: 'ubereats', name: 'Uber Eats', url: 'https://www.ubereats.com/', search: 'https://www.ubereats.com/search?q=' },
    { id: 'foodpanda', name: 'foodpanda', url: 'https://www.foodpanda.com/' },
    { id: 'doordash', name: 'DoorDash', url: 'https://www.doordash.com/' },
    { id: 'grubhub', name: 'Grubhub', url: 'https://www.grubhub.com/' },
    { id: 'grabfood', name: 'GrabFood', url: 'https://food.grab.com/' },
    { id: 'deliveroo', name: 'Deliveroo', url: 'https://deliveroo.co.uk/' },
    { id: 'justeat', name: 'Just Eat', url: 'https://www.just-eat.co.uk/' },
    { id: 'wolt', name: 'Wolt', url: 'https://wolt.com/' },
    { id: 'demaecan', name: '出前館', url: 'https://demae-can.com/' },
    { id: 'meituan', name: '美团外卖', url: 'https://waimai.meituan.com/' },
    { id: 'baemin', name: '배달의민족', url: 'https://www.baemin.com/' },
    { id: 'coupangeats', name: 'Coupang Eats', url: 'https://www.coupangeats.com/' },
    { id: 'swiggy', name: 'Swiggy', url: 'https://www.swiggy.com/' },
    { id: 'zomato', name: 'Zomato', url: 'https://www.zomato.com/' }
];

const panda = domain => ['foodpanda', `https://www.foodpanda.${domain}/`];
const roo = domain => ['deliveroo', `https://deliveroo.${domain}/`];

// 時區 → 服務（字串用官網首頁，[id, 網址] 用當地分站）
const BY_ZONE = {
    'Asia/Taipei': ['ubereats', panda('com.tw')],
    'Asia/Hong_Kong': [panda('hk')],
    'Asia/Singapore': ['grabfood', panda('sg')],
    'Asia/Kuala_Lumpur': ['grabfood', panda('my')],
    'Asia/Kuching': ['grabfood', panda('my')],
    'Asia/Manila': ['grabfood', panda('ph')],
    'Asia/Bangkok': ['grabfood'],
    'Asia/Jakarta': ['grabfood'],
    'Asia/Ho_Chi_Minh': ['grabfood'],
    'Asia/Saigon': ['grabfood'],
    'Asia/Tokyo': ['ubereats', 'demaecan'],
    'Asia/Seoul': ['coupangeats', 'baemin'],
    'Asia/Shanghai': ['meituan'],
    'Asia/Chongqing': ['meituan'],
    'Asia/Urumqi': ['meituan'],
    'Asia/Kolkata': ['swiggy', 'zomato'],
    'Asia/Calcutta': ['swiggy', 'zomato'],
    'Asia/Dubai': [roo('ae')],
    'Europe/London': ['ubereats', 'deliveroo', 'justeat'],
    'Europe/Dublin': ['ubereats', roo('ie'), ['justeat', 'https://www.just-eat.ie/']],
    'Europe/Paris': ['ubereats', roo('fr')],
    'Europe/Brussels': ['ubereats', roo('be')],
    'Europe/Rome': [roo('it')]
};

const WOLT_ZONES = ['Helsinki', 'Stockholm', 'Oslo', 'Copenhagen', 'Warsaw', 'Prague', 'Budapest', 'Vienna', 'Athens', 'Tallinn', 'Riga', 'Vilnius'].map(c => 'Europe/' + c).concat('Asia/Jerusalem');
const US_CA_ZONES = ['New_York', 'Chicago', 'Denver', 'Phoenix', 'Los_Angeles', 'Anchorage', 'Detroit', 'Toronto', 'Vancouver', 'Edmonton', 'Winnipeg', 'Halifax'].map(c => 'America/' + c).concat('Pacific/Honolulu');

function zoneList(zone) {
    if (BY_ZONE[zone]) return BY_ZONE[zone];
    if (WOLT_ZONES.includes(zone)) return ['wolt'];
    if (US_CA_ZONES.includes(zone) || zone.startsWith('Australia/') || zone === 'Pacific/Auckland') return ['ubereats', 'doordash'];
    return ['ubereats'];
}

export function guessServices(zone) {
    return zoneList(String(zone || '')).map(entry => {
        const [id, url] = Array.isArray(entry) ? entry : [entry];
        const base = SERVICES.find(s => s.id === id);
        return url ? { ...base, url } : base;
    });
}

export function serviceLink(service, query) {
    const q = String(query || '').trim();
    return service.search && q ? service.search + encodeURIComponent(q) : service.url;
}

// 使用者自己挑的服務 id；沒挑過（或全取消）回 null＝照時區猜
export function sanitizeChoice(list) {
    if (!Array.isArray(list)) return null;
    const out = [...new Set(list)].filter(id => SERVICES.some(s => s.id === id));
    return out.length ? out : null;
}
