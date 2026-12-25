// 比對用的繁→簡：簡體介面的使用者打簡體字，程式裡的關鍵字是繁體，兩邊都換成簡體再比。
// 只拿來比對，不存、不顯示。一次換一個字、長度不變，找到的位置可以拿回原字串切。
// 轉換檔只有簡體介面會載入（i18n.js）；其他介面沒有它，原樣回傳，行為和以前一樣。
const cache = new Map();
let convert = null;

export function fold(text) {
    const s = String(text ?? '');
    if (!globalThis.OpenCC) return s;
    convert ||= globalThis.OpenCC.Converter({ from: 't', to: 'cn' });
    return s.replace(/[\u3400-\u9fff]/g, ch => {
        let out = cache.get(ch);
        if (out === undefined) {
            out = convert(ch);
            if (out.length !== 1) out = ch;
            cache.set(ch, out);
        }
        return out;
    });
}

export const foldRe = re => (globalThis.OpenCC ? new RegExp(fold(re.source), re.flags) : re);
