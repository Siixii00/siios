// 把網頁版整理成打包 App 用的資料夾：node scripts/build-app.mjs <store|web> <輸出資料夾>
// 檔案放在 <輸出>/siios/ 下面，程式裡的 /siios/ 絕對路徑就不用改。
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const COPY = ['index.html', 'manifest.json', 'privacy.html', 'terms.html', 'disclaimer.html', 'credits.html', 'android-app.html', 'LICENSE', 'js', 'css', 'assets', 'data', 'worldbook'];

export function buildWww({ edition, out }) {
    if (!['store', 'web'].includes(edition)) throw new Error('版本只能是 store 或 web');
    const www = join(out, 'siios');
    rmSync(out, { recursive: true, force: true });
    mkdirSync(www, { recursive: true });
    for (const name of COPY) cpSync(join(ROOT, name), join(www, name), { recursive: true });
    cpSync(join(ROOT, 'native', 'native-bridge.js'), join(www, 'js', 'native-bridge.js'));

    const patch = (file, from, to) => {
        const text = readFileSync(file, 'utf8');
        if (!from.test(text)) throw new Error(`找不到要改的地方：${file}`);
        writeFileSync(file, text.replace(from, to));
    };
    patch(join(www, 'js', 'core', 'edition.js'), /export const EDITION = 'web';/, `export const EDITION = '${edition}';`);
    patch(join(www, 'index.html'), /<script type="module" src="\/siios\/js\/app\.js/, m => `<script src="/siios/js/native-bridge.js"></script>\n    ${m}`);
    writeFileSync(join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><title>SIIOS</title><script>location.replace(\'/siios/index.html\')</script>\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [edition, out] = process.argv.slice(2);
    buildWww({ edition, out });
    console.log(`已產生 ${edition} 版：${out}`);
}
