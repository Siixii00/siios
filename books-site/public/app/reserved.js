// 書庫不開放上傳的角色：原神的艾爾海森。角色卡的任何欄位出現他的名字就擋；貼圖與字體的名稱、貼圖包的書名與簡介也擋；世界書（含角色卡附帶的）不擋。
// 內容在瀏覽器裡就加密了，伺服器看不到，所以跟酒館卡一樣只能在上傳頁擋；刻意避開名字不寫的卡認不出來。

// 比對前：全形轉半形、轉小寫、拿掉聲調與濁點之類的記號、拿掉名字中間常塞的空格與符號
const norm = s => String(s ?? '').normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\p{M}ˊˇˋ˙\s·・•.*_\-‐-―\u200B-\u200D\uFEFF]/gu, '');

const ALIASES = [
    '艾爾海森', '艾尔海森', 'アルハイゼン', 'あるはいぜん', '알하이탐',
    'alhaitham', 'alhaitam', 'aierhaisen', 'aruhaizen', 'ㄞㄦㄏㄞㄙㄣ', 'альхайтам', 'อัลไฮแธม'
].map(norm).join('|');
const SHORT_NAMES = ['海森', 'haitham'].map(norm); // 太短、只在卡名整個就是它時才算（避免誤擋「海森堡」）

const NAME = new RegExp(ALIASES);
const names = text => NAME.test(norm(text)) || SHORT_NAMES.includes(norm(text));

function isReserved(card) {
    const name = norm(card.name);
    if (SHORT_NAMES.includes(name)) return true;
    return [card.name, card.description, card.personality, card.scenario, card.first_message, card.creator_notes, ...(card.tags || [])].some(text => NAME.test(norm(text)));
}

// 回傳被擋的名稱：角色卡、貼圖、字體、貼圖包的書名（空陣列＝沒事）
export function findReservedCards(pkg) {
    const hit = [...pkg.cards.filter(isReserved), ...[...(pkg.stickers || []), ...(pkg.fonts || [])].filter(x => names(x.name))].map(x => x.name);
    if (pkg.stickers?.length && [pkg.name, pkg.description].some(names)) hit.push(pkg.name);
    return hit;
}
