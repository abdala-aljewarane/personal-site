// UT Dallas Simulator multiplayer relay: one Durable Object is the shared campus. It relays positions and chat
// between everyone connected, using the same messages as ../server.mjs. WebSocket hibernation keeps it free while idle.
import { DurableObject } from 'cloudflare:workers';

const ORIGINS = [/^https:\/\/utdsimulator\.vercel\.app$/, /^https:\/\/utdsimulator-[a-z0-9-]+\.vercel\.app$/, /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];
const MAX_PLAYERS = 150;
// A short list of slurs and the like; matches are masked, not blocked.
const BLOCK = /\b(n[i1]gg(a|er)s?|f[a@]gg?(ot)?s?|retards?|k[i1]kes?|ch[i1]nks?|sp[i1]cs?|tr[a@]nn(y|ies))\b/gi;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/health') return new Response('ok');
    if (url.pathname !== '/ws') return new Response('UT Dallas Simulator relay', { status: 404 });
    const origin = req.headers.get('Origin') || '';
    if (!ORIGINS.some(r => r.test(origin))) return new Response('Forbidden origin', { status: 403 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    return env.CAMPUS.get(env.CAMPUS.idFromName('campus')).fetch(req);
  },
};

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);
const num = v => (Number.isFinite(+v) ? Math.round(+v * 100) / 100 : 0);
const look = l => ({ body: num(l?.body) & 1, top: num(l?.top) & 1, hair: num(l?.hair) % 16 | 0, cloth: num(l?.cloth) % 16 | 0, skin: num(l?.skin) % 16 | 0, pack: num(l?.pack) & 1, packColor: num(l?.packColor) % 16 | 0 });

export class Campus extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.nextId = 1; for (const ws of ctx.getWebSockets()) this.nextId = Math.max(this.nextId, (ws.deserializeAttachment()?.id || 0) + 1); }

  async fetch() {
    const named = this.players().length;
    if (this.ctx.getWebSockets().length >= MAX_PLAYERS + 20 || named >= MAX_PLAYERS) return new Response('Campus is full', { status: 503 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ id: this.nextId++, name: '', look: null, s: null, last: 0, msgs: 0, win: Date.now() });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  players() { return this.ctx.getWebSockets().map(ws => [ws, ws.deserializeAttachment()]).filter(([, a]) => a?.name); }
  send(ws, msg) { try { ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch {} }
  broadcast(msg, except) { const data = JSON.stringify(msg); for (const [ws] of this.players()) if (ws !== except) this.send(ws, data); }

  async webSocketMessage(ws, raw) {
    const me = ws.deserializeAttachment(); if (!me) return;
    // flood guard: 40 messages a second is far above what the game sends
    const now = Date.now(); if (now - me.win > 1000) { me.win = now; me.msgs = 0; } if (++me.msgs > 40) return ws.close(1008, 'Too many messages');
    if (typeof raw !== 'string' || raw.length > 4096) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'hello') {
      const first = !me.name; me.name = clean(m.name, 18).replace(BLOCK, '***') || 'Comet'; me.look = look(m.look); ws.serializeAttachment(me);
      if (first) this.send(ws, { t: 'welcome', id: me.id, peers: this.players().filter(([w]) => w !== ws).map(([, a]) => ({ id: a.id, name: a.name, look: a.look, s: a.s })) });
      this.broadcast({ t: 'join', id: me.id, name: me.name, look: me.look }, ws);
      this.broadcast({ t: 'count', n: this.players().length });
    } else if (!me.name) return;
    else if (m.t === 's' && m.s) { me.s = { x: num(m.s.x), y: num(m.s.y), z: num(m.s.z), r: num(m.s.r), s: num(m.s.s), b: num(m.s.b) | 0, g: m.s.g ? 1 : 0 }; ws.serializeAttachment(me); this.broadcast({ t: 's', id: me.id, s: me.s }, ws); }
    else if (m.t === 'chat') { if (now - me.last < 800) return; me.last = now; ws.serializeAttachment(me); const text = clean(m.text, 160).replace(BLOCK, '***'); if (text) this.broadcast({ t: 'chat', id: me.id, name: me.name, text }, ws); }
    else if (m.t === 'ping') this.send(ws, { t: 'pong', n: this.players().length });
  }

  async webSocketClose(ws) { this.leave(ws); }
  async webSocketError(ws) { this.leave(ws); }
  leave(ws) { const me = ws.deserializeAttachment(); if (!me?.name) return; me.name = ''; ws.serializeAttachment(me); this.broadcast({ t: 'leave', id: me.id }); this.broadcast({ t: 'count', n: this.players().length }); }
}
