// 書庫不開放上傳的角色：原神的艾爾海森。只擋「這個角色本人的角色卡」，背景世界書、附帶的世界書、別的角色提到他都不擋。
// 內容在瀏覽器裡就加密了，伺服器看不到，所以跟酒館卡一樣只能在上傳頁擋；刻意避開名字不寫的卡認不出來。

// 比對前：全形轉半形、轉小寫、拿掉聲調與濁點之類的記號、拿掉名字中間常塞的空格與符號
const norm = s => String(s ?? '').normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\p{M}ˊˇˋ˙\s·・•.*_\-‐-―\u200B-\u200D\uFEFF]/gu, '');

const ALIASES = [
    '艾爾海森', '艾尔海森', 'アルハイゼン', 'あるはいぜん', '알하이탐',
    'alhaitham', 'alhaitam', 'aierhaisen', 'aruhaizen', 'ㄞㄦㄏㄞㄙㄣ', 'альхайтам', 'อัลไฮแธม'
].map(norm).join('|');
const SHORT_NAMES = ['海森', 'haitham'].map(norm); // 太短、只在卡名整個就是它時才算（避免誤擋「海森堡」）

const NAME = new RegExp(ALIASES);
// 寫明是本人的句子：行首的「姓名：／Name:」後面緊接著他的名字，或「你是／扮演／You are」後面緊接著他的名字。
// 名字要緊接著，所以「姓名：卡維。室友是艾爾海森」不算；後面接「的／'s」也不算（你是艾爾海森的室友）
const LABEL = `^[#【\\[(]*(?:${['姓名', '名字', '本名', '中文名', '英文名', '日文名', '角色名稱', '角色名称', '角色名', 'name', '名前', '이름'].map(norm).join('|')})[】\\]]?[:：=]`;
const SELF = new RegExp(`(?:${LABEL}|你是|扮演|飾演|饰演|youare|you're|you’re)[「『“"'【\\[(（]*(?:原神的?|大?書記官|大?书记官)?(?:${ALIASES})(?!的|'s|’s)`);

function isReserved(card) {
    const name = norm(card.name);
    if (NAME.test(name) || SHORT_NAMES.includes(name)) return true;
    return [card.description, card.personality, card.scenario, card.first_message].join('\n').split('\n').some(line => SELF.test(norm(line)));
}

// 回傳被擋的角色卡名稱（空陣列＝沒事）
export const findReservedCards = pkg => pkg.cards.filter(isReserved).map(c => c.name);
