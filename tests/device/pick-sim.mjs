// 從 `xcrun simctl list devices available --json`（由 stdin 傳入）挑出指定 iOS 大版本裡最新的 iPhone 模擬器
// 用法：xcrun simctl list devices available --json | node pick-sim.mjs 18 "iPhone 16"   → 印出  UDID|名稱|iOS 版本
import { readFileSync } from 'node:fs';
const [major, name] = process.argv.slice(2);
const list = JSON.parse(readFileSync(0, 'utf8')).devices;
let best = null;
for (const [runtime, devs] of Object.entries(list)) {
    const m = runtime.match(/iOS-(\d+)-(\d+)$/);
    if (!m || m[1] !== major) continue;
    const d = devs.find(x => x.name === name && x.isAvailable);
    if (d && (!best || +m[2] > best.minor)) best = { udid: d.udid, name: d.name, version: `${m[1]}.${m[2]}`, minor: +m[2] };
}
if (!best) { console.error('找不到模擬器', major, name, Object.keys(list)); process.exit(1); }
console.log(`${best.udid}|${best.name}|${best.version}`);
