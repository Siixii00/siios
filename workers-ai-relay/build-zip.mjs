// 把 upload/_worker.js 打包成 siios-workers-ai-relay.zip（改過 _worker.js 之後執行：node workers-ai-relay/build-zip.mjs）
// 不壓縮（STORE）、日期固定，同樣的內容每次都產生一樣的檔案。
import fs from 'node:fs';
import zlib from 'node:zlib';

const here = new URL('.', import.meta.url);
const data = Buffer.from(fs.readFileSync(new URL('upload/_worker.js', here), 'utf8').replace(/\r\n/g, '\n'), 'utf8');
const name = Buffer.from('_worker.js');
const crc = zlib.crc32(data);
const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01

const local = Buffer.alloc(30);
local.writeUInt32LE(0x04034b50, 0);
local.writeUInt16LE(20, 4);               // 解壓需要的版本
local.writeUInt16LE(DOS_DATE, 12);
local.writeUInt32LE(crc, 14);
local.writeUInt32LE(data.length, 18);     // 壓縮後大小
local.writeUInt32LE(data.length, 22);     // 原始大小
local.writeUInt16LE(name.length, 26);

const central = Buffer.alloc(46);
central.writeUInt32LE(0x02014b50, 0);
central.writeUInt16LE(20, 4);
central.writeUInt16LE(20, 6);
central.writeUInt16LE(DOS_DATE, 14);
central.writeUInt32LE(crc, 16);
central.writeUInt32LE(data.length, 20);
central.writeUInt32LE(data.length, 24);
central.writeUInt16LE(name.length, 28);

const centralStart = local.length + name.length + data.length;
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(1, 8);
end.writeUInt16LE(1, 10);
end.writeUInt32LE(central.length + name.length, 12);
end.writeUInt32LE(centralStart, 16);

fs.writeFileSync(new URL('siios-workers-ai-relay.zip', here), Buffer.concat([local, name, data, central, name, end]));
console.log('已更新 workers-ai-relay/siios-workers-ai-relay.zip');
