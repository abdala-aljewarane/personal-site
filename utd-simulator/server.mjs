// UT Dallas Simulator local server: static files plus a small WebSocket relay for multiplayer and campus chat.
//   npm install && npm start     ->  http://localhost:3000
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = +process.env.PORT || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const PUBLIC = ['index.html', 'style.css', 'src', 'vendor', 'data'];

const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const rel = normalize(path).replace(/^[/\\]+/, ''), top = rel.split(sep)[0];
    if (rel.includes('..') || !PUBLIC.includes(top)) { res.writeHead(404).end('Not found'); return; }
    const file = join(ROOT, rel);
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(await readFile(file));
  } catch { res.writeHead(404).end('Not found'); }
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
const peers = new Map(); // socket -> { id, name, look, s }
let nextId = 1;
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const num = v => (Number.isFinite(+v) ? +v : 0);
const look = l => ({ body: num(l?.body) & 1, top: num(l?.top) & 1, hair: num(l?.hair) % 16 | 0, cloth: num(l?.cloth) % 16 | 0, skin: num(l?.skin) % 16 | 0 });
const broadcast = (msg, except) => { const data = JSON.stringify(msg); for (const [sock, p] of peers) if (sock !== except && p.name && sock.readyState === 1) sock.send(data); };

wss.on('connection', sock => {
  const me = { id: nextId++, name: '', look: null, s: null, last: 0 };
  peers.set(sock, me);
  sock.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'hello') {
      const first = !me.name; me.name = clean(m.name, 18) || 'Comet'; me.look = look(m.look);
      if (first) sock.send(JSON.stringify({ t: 'welcome', id: me.id, peers: [...peers.values()].filter(p => p !== me && p.name).map(({ id, name, look, s }) => ({ id, name, look, s })) }));
      broadcast({ t: 'join', id: me.id, name: me.name, look: me.look }, sock);
    } else if (!me.name) return;
    else if (m.t === 's' && m.s) { me.s = { x: num(m.s.x), y: num(m.s.y), z: num(m.s.z), r: num(m.s.r), s: num(m.s.s), b: m.s.b ? 1 : 0, g: m.s.g ? 1 : 0 }; broadcast({ t: 's', id: me.id, s: me.s }, sock); }
    else if (m.t === 'chat') { const now = Date.now(); if (now - me.last < 500) return; me.last = now; const text = clean(m.text, 160); if (text) broadcast({ t: 'chat', id: me.id, name: me.name, text }, sock); }
  });
  sock.on('close', () => { peers.delete(sock); if (me.name) broadcast({ t: 'leave', id: me.id }); });
  sock.on('error', () => {});
});

server.listen(PORT, () => console.log(`UT Dallas Simulator running at http://localhost:${PORT}`));
