// 推特的帳號切換（主帳／成年小帳）的純邏輯，沒有任何瀏覽器相依，方便自動化測試。
// 小帳的資料存在另一組 key，且只有「目前是成年」時才會生效：
// 未成年（或成年後把生日改成未成年）一律回到主帳，讀不到、也寫不到小帳。
export const MAIN_ACCOUNT = 'main';
export const ADULT_ACCOUNT = 'adult';

export const effectiveAccount = (stored, adult) => (stored === ADULT_ACCOUNT && adult ? ADULT_ACCOUNT : MAIN_ACCOUNT);

// twitter_xxx（主帳）→ twitter_adult_xxx（小帳）
export const scopedKey = (key, account) => (account === ADULT_ACCOUNT ? key.replace(/^twitter_/, 'twitter_adult_') : key);

export const ADULT_ACCOUNT_PROMPT = '【成年小帳】這是成年使用者的私人小帳（裏垢），內容可以比主帳更私密、直白，也可以帶有成人向的曖昧與情慾氛圍，但不要過度露骨。所有出現的人物都必須是成年人，不得出現任何與未成年人有關的性內容。';

// 小帳用成人提示；主帳用傳進來的提示（未成年的保護提示，成年時是空字串）
export const accountPrompt = (account, mainPrompt = '') => (account === ADULT_ACCOUNT ? ADULT_ACCOUNT_PROMPT : mainPrompt);
