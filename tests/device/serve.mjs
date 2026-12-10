// 把整個專案以 /siios/ 為根目錄提供在 8091（和 GitHub Pages 的網址結構一樣），測試用
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(process.env.SITE_ROOT || fileURLToPath(new URL('../../', import.meta.url)));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!p.startsWith('/siios/')) { res.writeHead(404); return res.end('not found'); }
    if (p === '/siios/__calibrate__') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>calibrate</title><body style="margin:0;height:100vh">calibrate'); } // 觸控座標校準用的空白頁
    p = p.slice('/siios/'.length) || 'index.html';
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (e, buf) => {
        if (e) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(buf);
    });
}).listen(8091, () => console.log('serving', ROOT, 'on 8091'));
