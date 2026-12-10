// 本機假 AI（只給影片錄製／測試用，全部虛構）：相容 OpenAI chat/completions。
// POST /__queue  body: ["回覆1","回覆2",...]  → 之後每次呼叫依序回覆；佇列空了就回預設句
import http from 'node:http';
const PORT = Number(process.argv[2] || 8093);
let queue = [], calls = [], latency = 0;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
http.createServer((req, res) => {
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    let body = '';
    req.on('data', d => { body += d; });
    req.on('end', () => {
        if (req.url === '/__queue') { queue = JSON.parse(body || '[]'); res.writeHead(200, cors); return res.end('ok'); }
        if (req.url === '/__latency') { latency = Number(body) || 0; res.writeHead(200, cors); return res.end('ok'); }
        if (req.url === '/__calls') { res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); return res.end(JSON.stringify(calls)); }
        if (req.url.endsWith('/v1/models')) { res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ data: [{ id: 'mock' }] })); }
        let j = {}; try { j = JSON.parse(body); } catch { /* 不是 JSON 就略過 */ }
        const last = (j.messages || []).slice(-1)[0]?.content || '';
        calls.push({ url: req.url, last: String(last).slice(0, 400), sys: String((j.messages || [])[0]?.content || ''), max_tokens: j.max_tokens });
        const text = queue.length ? queue.shift() : '嗯，我在看。';
        setTimeout(() => {
            res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ id: 'mock', object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }));
        }, latency);
    });
}).listen(PORT, '127.0.0.1', () => console.log('mock ai on', PORT));
