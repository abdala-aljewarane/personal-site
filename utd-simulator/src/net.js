// Optional multiplayer. When the page is served by server.mjs there is a WebSocket at /ws that relays positions and
// chat between everyone connected. On plain static hosting the socket never opens and the game runs solo.
export function connect(h) {
  const net = { online: false, id: null };
  let ws = null, greeted = false, wantHello = false, retry = 0;
  const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  function open() {
    if (/\.vercel\.app$/.test(location.hostname)) return; // static hosting: no relay, play solo without console noise
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); } catch { return; }
    ws.onopen = () => { net.online = true; retry = 0; greeted = false; if (wantHello) net.hello(); };
    ws.onclose = () => { const was = net.online; net.online = false; ws = null; if (was || retry < 2) setTimeout(open, 2000 * ++retry); };
    ws.onerror = () => {};
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'welcome') { net.id = m.id; h.onPeers(m.peers || []); }
      else if (m.t === 'join') h.onJoin(m);
      else if (m.t === 'leave') h.onLeave(m.id);
      else if (m.t === 's') h.onState(m.id, m.s);
      else if (m.t === 'chat') h.onChat(m.name, m.text);
    };
  }
  net.hello = () => { wantHello = true; send({ t: 'hello', ...h.hello() }); greeted = true; };
  net.state = s => { if (greeted) send({ t: 's', s }); };
  net.chat = text => { if (greeted) send({ t: 'chat', text }); };
  open();
  return net;
}
