// 書庫的內容規範（取用頁與作者頁共用）
import { h } from './common.js';
import { COMMUNITY_DISCORD } from '../js/core/community-config.js';

export const policy = () => h('section', { class: 'card', id: 'policy' },
    h('h2', { text: '書庫的內容規範' }),
    h('ul', {},
        h('li', { text: '未滿 18 歲角色的性相關內容不收，會直接擋下。成年一律以 18 歲為準。同齡之間單純的青梅竹馬、暗戀（沒有性內容）沒有問題。' }),
        h('li', { text: 'SIIOS 作者不支持：辱女（製作者是女性）、性虐待、人口販賣、帶有政治立場或扭曲事實的內容。' }),
        h('li', { text: '偵測到相關字詞時，上傳前會請你再確認一次要不要放上書庫，讀者匯入前也會看到提醒。含「強制愛」題材的，讀者要先確認自己知道。' }),
        h('li', { text: '貼圖只收你有權分享的圖，字體只收下載網址。未滿 18 歲角色或真人的性相關圖片一律不收。' }),
        h('li', { text: '上傳一定要署名（筆名）。' })),
    h('p', { text: '作者個人不喜歡沒來由的大男人主義或霸總行為；讀者自己喜歡是另一回事，這類不會擋，也不提醒。' }),
    h('p', { class: 'muted' }, '提醒是用關鍵字判斷的，可能誤判或漏掉。看到不該出現的內容，請到 ',
        h('a', { href: COMMUNITY_DISCORD.tc, rel: 'noopener', target: '_blank' }, 'Discord 群'), ' 回報。'));
