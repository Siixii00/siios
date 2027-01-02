// 依介面語言拿使用說明：英文、日文、韓文、越南文、泰文各自一份；中文（含簡體）用原文，不走這裡。
import { englishHelp, buildHelp, NOTE } from './help-data-en.js';

export async function loadHelp(lang) {
    if (lang === 'en') return { help: englishHelp(), NOTE };
    const m = await import(`./help-data-${lang}.js`);
    return { help: buildHelp(m.DATA), NOTE: m.NOTE };
}
