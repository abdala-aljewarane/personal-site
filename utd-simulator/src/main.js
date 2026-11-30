import * as THREE from '../vendor/three.module.min.js';
import { BOT_LINES } from './data.js';
import { buildWorld, loadCampus } from './world.js';
import { createSky, dallasHour } from './sky.js';
import { HAIR, CLOTH, SKIN, DEFAULT_LOOK } from './avatar.js';
import { createPlayer, createCrowd, createRemotes, tagStep } from './entities.js';
import { connect } from './net.js';

const $ = id => document.getElementById(id);
const frame = () => new Promise(r => requestAnimationFrame(r));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('utdsim.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('utdsim.' + k, JSON.stringify(v)); } catch {} } };
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const isTouch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('is-touch', isTouch);

const bar = $('bar'), title = $('title'), note = $('title-note');
const progress = f => { bar.style.transform = `scaleX(${f})`; };
const fail = m => { if (!title.classList.contains('ready')) { note.textContent = 'Could not start the game: ' + String(m).slice(0, 140) + '. Try reloading, or a newer browser.'; } console.error(m); };
addEventListener('error', e => e.message && fail(e.message));
addEventListener('unhandledrejection', e => fail(e.reason?.message ?? e.reason));

boot().catch(fail);

async function boot() {
  const canvas = $('view');
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('this browser has no WebGL 2, which the game needs');
  const settings = { time: 'live', quality: isTouch ? 'low' : 'high', labels: '1', ...store.get('settings', {}) };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.3, 6000);
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize);
  progress(0.12); await frame();

  const sky = createSky(scene);
  progress(0.3); await frame();
  const campus = await loadCampus();
  progress(0.45); await frame();
  const world = buildWorld(scene, campus), WORLD = world.bounds, CHECKPOINTS = world.checkpoints, TOUR = world.tour;
  progress(0.7); await frame();
  const look = { ...DEFAULT_LOOK, ...store.get('look', {}) };
  const player = createPlayer(scene, world, look);
  const crowd = createCrowd(scene, world, 64);
  const remotes = createRemotes(scene);
  const mapImg = world.drawMap();
  progress(0.9); await frame();

  // ---------- settings ----------
  const applySettings = () => {
    const high = settings.quality === 'high';
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, high ? 2 : 1)); renderer.shadowMap.enabled = high; sky.sun.castShadow = high; resize();
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    crowd.showNames = settings.labels === '1'; world.labelGroup.visible = settings.labels === '1';
    for (const [id, key] of [['set-time', 'time'], ['set-quality', 'quality'], ['set-labels', 'labels']]) for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === String(settings[key]));
    store.set('settings', settings);
  };
  for (const [id, key] of [['set-time', 'time'], ['set-quality', 'quality'], ['set-labels', 'labels']]) $(id).addEventListener('click', e => { const v = e.target.dataset?.v; if (v == null) return; settings[key] = v; applySettings(); });
  applySettings();
  const hourNow = () => settings.time === 'live' ? dallasHour() : +settings.time;

  // ---------- state ----------
  let mode = 'title', modal = null, view = 0, camYaw = 0, camPitch = 0.22, camDist = 6, tourI = 0, tourT = 0, time = 0;
  const keys = new Set(), touch = { mx: 0, mz: 0, run: false, jump: false };
  const camTarget = new THREE.Vector3(), tmp = new THREE.Vector3();
  const net = connect({
    hello: () => ({ name: look.name || 'Comet', look }),
    onJoin: p => { remotes.join(p.id, p.name, p.look); say(null, `${p.name} arrived on campus`); },
    onLeave: id => { const r = remotes.map.get(id); if (r) say(null, `${r.name} left`); remotes.leave(id); },
    onPeers: list => list.forEach(p => { remotes.join(p.id, p.name, p.look); if (p.s) remotes.state(p.id, p.s); }),
    onState: (id, s) => remotes.state(id, s),
    onChat: (name, text) => say(name, text),
  });

  // ---------- title ----------
  const place = $('title-place');
  const setCaption = () => { place.style.opacity = 0; setTimeout(() => { place.textContent = TOUR[tourI].cap; place.style.opacity = 1; }, 600); };
  const census = () => { $('title-count').textContent = `${crowd.bots.length + remotes.map.size + 1} Comets on campus${net.online ? ' · live' : ''}`; };
  setCaption(); census(); setInterval(census, 3000);
  const startPlay = () => { mode = 'play'; title.classList.add('off'); $('look').hidden = true; $('hud').hidden = false; camYaw = player.facing + Math.PI; toast(isTouch ? 'Drag to look · tap the map to teleport' : 'WASD to move · H for Comet Dash · M for map', 6000); net.hello(); canvas.focus(); };
  const openLook = from => { mode = 'look'; lookFrom = from; closeModal(); title.classList.add('sub'); $('look').hidden = false; $('hud').hidden = true; if (document.pointerLockElement) document.exitPointerLock(); };
  let lookFrom = 'title';
  title.addEventListener('click', e => { const a = e.target.dataset?.act; if (a === 'play') startPlay(); if (a === 'look') openLook('title'); });

  // ---------- character panel ----------
  const fill = (key, list) => { const el = document.querySelector(`.swatches[data-key=${key}]`); list.forEach((c, i) => { const b = document.createElement('button'); b.style.background = c; b.dataset.i = i; b.setAttribute('aria-label', `${key} ${i + 1}`); el.append(b); }); };
  fill('skin', SKIN); fill('hair', HAIR); fill('cloth', CLOTH);
  const syncLook = () => { for (const el of document.querySelectorAll('#look [data-key]')) [...el.children].forEach((b, i) => b.classList.toggle('on', look[el.dataset.key] === i)); $('look-name').value = look.name; };
  const commitLook = () => { player.av.setLook(look); store.set('look', look); syncLook(); };
  for (const el of document.querySelectorAll('#look [data-key]')) el.addEventListener('click', e => { const i = [...el.children].indexOf(e.target); if (i < 0) return; look[el.dataset.key] = i; commitLook(); });
  $('look-name').addEventListener('input', e => { look.name = e.target.value.trim().slice(0, 18); store.set('look', look); });
  $('look-reset').addEventListener('click', () => { Object.assign(look, DEFAULT_LOOK); commitLook(); });
  $('look-done').addEventListener('click', () => { $('look').hidden = true; title.classList.remove('sub'); if (lookFrom === 'play') { mode = 'play'; $('hud').hidden = false; net.hello(); } else mode = 'title'; });
  syncLook();

  // ---------- HUD helpers ----------
  let toastT = 0;
  function toast(text, ms = 3200) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
  function say(name, text) { const p = document.createElement('p'); if (name) { const b = document.createElement('b'); b.textContent = name + '  '; p.append(b, text); } else { p.className = 'sys'; p.textContent = text; } const log = $('chat-log'); log.append(p); while (log.children.length > 7) log.firstChild.remove(); setTimeout(() => p.remove(), 14000); }
  const prompts = $('prompts'); let promptKey = '';
  const setPrompts = list => { const k = list.map(p => p.join()).join('|'); if (k === promptKey) return; promptKey = k; prompts.replaceChildren(...list.map(([key, text]) => { const d = document.createElement('div'); d.className = 'prompt'; const kb = document.createElement('kbd'); kb.textContent = key; d.append(kb, text); return d; })); };

  // ---------- modals ----------
  function closeModal() { if (modal) $(modal).hidden = true; modal = null; }
  function openModal(id) { closeModal(); modal = id; $(id).hidden = false; keys.clear(); if (document.pointerLockElement) document.exitPointerLock(); }
  $('gear').addEventListener('click', () => openModal('settings')); $('set-close').addEventListener('click', closeModal);
  $('set-look').addEventListener('click', () => openLook('play'));
  $('mini-wrap').addEventListener('click', () => openMap()); $('map-close').addEventListener('click', closeModal);
  for (const id of ['settings', 'map-modal']) $(id).addEventListener('pointerdown', e => { if (e.target === $(id)) closeModal(); });

  // ---------- map ----------
  const VIEW = world.view, mapC = $('map'); mapC.height = Math.round(mapC.width * (VIEW.maxZ - VIEW.minZ) / (VIEW.maxX - VIEW.minX)); mapC.style.aspectRatio = `${mapC.width} / ${mapC.height}`;
  const mapG = mapC.getContext('2d'), MS = mapC.width / (VIEW.maxX - VIEW.minX); let marker = null;
  const toMap = (x, z) => [(x - VIEW.minX) * MS, (z - VIEW.minZ) * MS];
  function drawMap() {
    mapG.drawImage(mapImg, VIEW.minX - WORLD.minX, VIEW.minZ - WORLD.minZ, VIEW.maxX - VIEW.minX, VIEW.maxZ - VIEW.minZ, 0, 0, mapC.width, mapC.height);
    const dot = (x, z, r, fill, stroke = '#2a2320') => { const [mx, my] = toMap(x, z); mapG.beginPath(); mapG.arc(mx, my, r, 0, 7); mapG.fillStyle = fill; mapG.fill(); mapG.lineWidth = 1.5; mapG.strokeStyle = stroke; mapG.stroke(); };
    for (const b of crowd.bots) dot(b.pos.x, b.pos.z, 3.2, '#fff');
    for (const r of remotes.map.values()) dot(r.pos.x, r.pos.z, 4.5, '#ffb467');
    if (dash.on) CHECKPOINTS.forEach((c, i) => { if (!dash.done[i]) dot(c.x, c.z, 6, '#e87500', '#fff'); });
    if (marker) { const [mx, my] = toMap(marker.x, marker.z); mapG.fillStyle = '#154734'; mapG.strokeStyle = '#fff'; mapG.lineWidth = 2; mapG.beginPath(); mapG.moveTo(mx, my); mapG.arc(mx, my - 14, 7, Math.PI * .75, Math.PI * .25); mapG.closePath(); mapG.fill(); mapG.stroke(); }
    const [px, py] = toMap(player.pos.x, player.pos.z); mapG.save(); mapG.translate(px, py); mapG.rotate(Math.PI - player.facing);
    mapG.beginPath(); mapG.moveTo(0, -11); mapG.lineTo(7, 8); mapG.lineTo(0, 4); mapG.lineTo(-7, 8); mapG.closePath(); mapG.fillStyle = '#fff'; mapG.fill(); mapG.strokeStyle = '#c0392b'; mapG.lineWidth = 2; mapG.stroke(); mapG.restore();
  }
  function openMap() { marker = null; $('map-tp').disabled = true; $('map-note').textContent = 'Tap the map to drop a marker'; openModal('map-modal'); drawMap(); }
  mapC.addEventListener('click', e => { const r = mapC.getBoundingClientRect(); marker = { x: (e.clientX - r.left) / r.width * (VIEW.maxX - VIEW.minX) + VIEW.minX, z: (e.clientY - r.top) / r.height * (VIEW.maxZ - VIEW.minZ) + VIEW.minZ }; const [a] = world.areaAt(marker.x, marker.z); $('map-note').textContent = a; $('map-tp').disabled = false; drawMap(); });
  $('map-tp').addEventListener('click', () => { if (!marker) return; if (dash.on) endDash(false); player.teleport(marker.x, marker.z); closeModal(); toast(world.areaAt(player.pos.x, player.pos.z)[0]); });

  // ---------- minimap ----------
  const mini = $('mini'), mg = mini.getContext('2d'), miniN = $('mini-n');
  function drawMini() {
    const S = 1.5, c = mini.width / 2; mg.save(); mg.fillStyle = '#dcc892'; mg.fillRect(0, 0, mini.width, mini.height);
    mg.translate(c, c); mg.rotate(camYaw); mg.scale(S, S); mg.translate(-player.pos.x, -player.pos.z);
    const vx = player.pos.x - WORLD.minX - 130, vz = player.pos.z - WORLD.minZ - 130; mg.drawImage(mapImg, vx, vz, 260, 260, player.pos.x - 130, player.pos.z - 130, 260, 260);
    mg.fillStyle = '#fff'; mg.strokeStyle = '#2a2320'; mg.lineWidth = 1;
    for (const b of crowd.bots) if (Math.abs(b.pos.x - player.pos.x) < 120 && Math.abs(b.pos.z - player.pos.z) < 120) { mg.beginPath(); mg.arc(b.pos.x, b.pos.z, 2.6, 0, 7); mg.fill(); mg.stroke(); }
    mg.fillStyle = '#ffb467'; for (const r of remotes.map.values()) { mg.beginPath(); mg.arc(r.pos.x, r.pos.z, 3.4, 0, 7); mg.fill(); mg.stroke(); }
    if (dash.on) { mg.fillStyle = '#e87500'; mg.strokeStyle = '#fff'; mg.lineWidth = 1.5; CHECKPOINTS.forEach((p, i) => { if (dash.done[i]) return; let dx = p.x - player.pos.x, dz = p.z - player.pos.z; const d = Math.hypot(dx, dz), m = 80; if (d > m) { dx *= m / d; dz *= m / d; } mg.beginPath(); mg.arc(player.pos.x + dx, player.pos.z + dz, d > m ? 3.5 : 5, 0, 7); mg.fill(); mg.stroke(); }); }
    mg.restore();
    mg.save(); mg.translate(c, c); mg.rotate(camYaw + Math.PI - player.facing); mg.beginPath(); mg.moveTo(0, -13); mg.lineTo(9, 10); mg.lineTo(0, 5); mg.lineTo(-9, 10); mg.closePath(); mg.fillStyle = '#fff'; mg.fill(); mg.strokeStyle = '#c0392b'; mg.lineWidth = 2.5; mg.stroke(); mg.restore();
    miniN.style.transform = `translate(${Math.sin(camYaw) * 55}px, ${-Math.cos(camYaw) * 55}px)`;
  }

  // ---------- Comet Dash ----------
  const dash = { on: false, t: 0, done: [], splits: [] }, beams = [];
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ff9a3c', transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  for (const c of CHECKPOINTS) { const m = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 90, 20, 1, true), beamMat); m.position.set(c.x, 45, c.z); m.visible = false; scene.add(m); beams.push(m); }
  const dashList = $('dash-list');
  const renderDash = () => { dashList.replaceChildren(...CHECKPOINTS.map((c, i) => { const li = document.createElement('li'); li.textContent = c.name; if (dash.done[i]) { li.className = 'done'; } return li; })); const best = store.get('best', null); $('dash-best').textContent = best ? `Best ${fmt(best)}` : 'Touch all five, any order'; };
  function startDash() { if (tag.on) return; Object.assign(dash, { on: true, t: 0, done: CHECKPOINTS.map(() => false) }); beams.forEach(b => b.visible = true); $('dash').hidden = false; renderDash(); toast('Comet Dash — go!'); }
  function endDash(finished) {
    dash.on = false; beams.forEach(b => b.visible = false); $('dash').hidden = true;
    if (!finished) return toast('Dash abandoned');
    const best = store.get('best', null), pb = !best || dash.t < best; if (pb) store.set('best', +dash.t.toFixed(2));
    toast(`Whoosh! ${fmt(dash.t)}${pb ? ' · new best' : ` · best ${fmt(best)}`}`, 6000); say(null, `You finished Comet Dash in ${fmt(dash.t)}`); net.chat(`finished Comet Dash in ${fmt(dash.t)} ☄️`);
  }
  $('dash-quit').addEventListener('click', () => endDash(false));

  // ---------- tag ----------
  const tag = { on: false, bot: null, botIt: true, left: 0, cool: 0, you: 0, them: 0, offer: null };
  function startTag(bot) { if (dash.on) endDash(false); Object.assign(tag, { on: true, bot, botIt: true, left: 120, cool: 3, you: 0, them: 0 }); bot.mode = 'tag'; if (bot.riding) bot.riding = false; $('tagbar').hidden = false; toast(`${bot.name} is it — run! 2 minutes, least time "it" wins`, 4500); }
  function endTag(done) { const b = tag.bot; tag.on = false; b.mode = 'walk'; $('tagbar').hidden = true; const best = world.nearestNode(b.pos.x, b.pos.z); b.from = best; b.to = best.next[0] || best;
    if (done) { const win = tag.you < tag.them; toast(`Tag over · ${win ? 'you win' : tag.you === tag.them ? 'draw' : b.name + ' wins'} · it for ${fmt(tag.you)} vs ${fmt(tag.them)}`, 6500); } else toast('Left the game'); }
  $('tag-leave').addEventListener('click', () => endTag(false));
  function updateTag(dt) {
    tag.left -= dt; tag.cool -= dt; if (tag.botIt) tag.them += dt; else tag.you += dt;
    const frozen = tag.cool > 0 && tag.botIt, d = frozen ? player.pos.distanceTo(tag.bot.pos) : tagStep(tag.bot, dt, player, world, tag.botIt);
    if (frozen) tag.bot.speed = 0;
    if (d < 1.25 && tag.cool <= 0 && Math.abs(player.pos.y - tag.bot.pos.y) < 1.6) { tag.botIt = !tag.botIt; tag.cool = 2.2; toast(tag.botIt ? `Tagged ${tag.bot.name}!` : "You're it!", 1800); }
    $('tag-state').textContent = tag.botIt ? `${tag.bot.name} is it` : "You're it"; $('tagbar').classList.toggle('it', !tag.botIt);
    $('tag-time').textContent = fmt(Math.max(0, tag.left)); $('tag-score').textContent = `you ${tag.you.toFixed(0)}s · ${tag.them.toFixed(0)}s`;
    if (tag.left <= 0) endTag(true);
  }

  // ---------- chat ----------
  const chatForm = $('chat-form'), chatIn = $('chat-input');
  const openChat = () => { chatForm.hidden = false; $('chat-open').hidden = true; keys.clear(); if (document.pointerLockElement) document.exitPointerLock(); chatIn.focus(); };
  const closeChat = () => { chatForm.hidden = true; $('chat-open').hidden = false; chatIn.value = ''; chatIn.blur(); };
  $('chat-open').addEventListener('click', openChat);
  chatForm.addEventListener('submit', e => { e.preventDefault(); const t = chatIn.value.trim(); if (t) { say(look.name || 'You', t); net.chat(t); } closeChat(); });
  chatIn.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeChat(); });
  chatIn.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== chatIn) closeChat(); }, 100));
  let chatter = 9;
  const whoosh = () => { say(look.name || 'You', 'whoosh 🧡💚'); net.chat('whoosh 🧡💚'); if (player.grounded) player.vy = 5, player.grounded = false; };

  // ---------- input ----------
  const typing = () => document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
  addEventListener('keydown', e => {
    if (typing()) return; const k = e.key.toLowerCase();
    if (k === 'escape') { if (modal) closeModal(); else if (mode === 'play') openModal('settings'); return; }
    if (mode !== 'play') { if (mode === 'title' && k === 'enter') startPlay(); return; }
    if (modal) { if (k === 'm' && modal === 'map-modal') closeModal(); return; }
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (e.repeat) return; keys.add(k);
    if (k === 'e') player.toggleRide();
    else if (k === 'v') { view = (view + 1) % 3; document.body.classList.toggle('fp', view === 1); if (view === 1) player.av.group.visible = false; }
    else if (k === 'm') openMap();
    else if (k === 'h') dash.on ? endDash(false) : startDash();
    else if (k === 't') { if (!tag.on && tag.offer) startTag(tag.offer); }
    else if (k === 'g') whoosh();
    else if (k === 'enter') { e.preventDefault(); openChat(); }
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  let drag = null;
  const lookBy = (dx, dy, s = 0.0026) => { camYaw -= dx * s; camPitch = THREE.MathUtils.clamp(camPitch + dy * s, -0.5, 1.35); };
  canvas.addEventListener('pointerdown', e => { if (mode !== 'play' || modal) return; if (e.pointerType === 'mouse') { canvas.requestPointerLock?.()?.catch?.(() => {}); } drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', e => { if (mode !== 'play' || modal) return; if (document.pointerLockElement === canvas) lookBy(e.movementX, e.movementY); else if (drag && drag.id === e.pointerId) { lookBy(e.clientX - drag.x, e.clientY - drag.y, 0.005); drag.x = e.clientX; drag.y = e.clientY; } });
  addEventListener('pointerup', e => { if (drag && drag.id === e.pointerId) drag = null; });
  canvas.addEventListener('wheel', e => { camDist = THREE.MathUtils.clamp(camDist * (1 + Math.sign(e.deltaY) * 0.1), 2.5, 18); }, { passive: true });
  // touch controls
  const stick = $('stick'), knob = stick.firstElementChild; let stickId = null;
  const stickMove = e => { const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } touch.mx = x; touch.mz = y; knob.style.transform = `translate(${x * 33}px, ${y * 33}px)`; };
  stick.addEventListener('pointerdown', e => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); stickMove(e); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === stickId) stickMove(e); });
  const stickEnd = e => { if (e.pointerId !== stickId) return; stickId = null; touch.mx = touch.mz = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', stickEnd); stick.addEventListener('pointercancel', stickEnd);
  $('t-jump').addEventListener('pointerdown', () => { touch.jump = true; }); $('t-ride').addEventListener('pointerdown', () => player.toggleRide());
  $('t-dash').addEventListener('pointerdown', () => dash.on ? endDash(false) : startDash());
  $('t-run').addEventListener('pointerdown', e => { touch.run = !touch.run; e.currentTarget.classList.toggle('on', touch.run); });

  // ---------- frame ----------
  const clock = new THREE.Clock(); let hudT = 0, miniT = 0, netT = 0, frames = 0;
  function tick() {
    requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05); time += dt; frames++;
    const hour = hourNow();

    if (mode === 'play' && !modal) {
      let ix = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + touch.mx;
      let iz = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + touch.mz;
      const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; }
      const c = Math.cos(camYaw), s = Math.sin(camYaw), mx = ix * c + iz * s, mz = -ix * s + iz * c;
      const frozen = tag.on && !tag.botIt && tag.cool > 0.7; // a beat of freeze after being tagged
      player.update(dt, frozen ? 0 : mx, frozen ? 0 : mz, keys.has('shift') || touch.run, keys.has(' ') || touch.jump); touch.jump = false;
    } else player.update(dt, 0, 0, false, false);
    $('ride-text').textContent = player.riding ? 'Walk' : 'Ride';

    if (tag.on) updateTag(dt);
    crowd.update(dt, player, camera); remotes.update(dt);

    if (dash.on) {
      dash.t += dt; $('dash-time').textContent = fmt(dash.t);
      CHECKPOINTS.forEach((c, i) => { if (!dash.done[i] && Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 5) { dash.done[i] = true; beams[i].visible = false; renderDash(); toast(`${c.name} · ${fmt(dash.t)}`, 1800); } });
      if (dash.done.every(Boolean)) endDash(true);
      beamMat.opacity = .26 + Math.sin(time * 3) * .08;
    }

    // camera
    if (mode === 'title') {
      tourT += dt; if (tourT > 16) { tourT = 0; tourI = (tourI + 1) % TOUR.length; setCaption(); }
      const t = TOUR[tourI], f = tourT / 16, e = f * f * (3 - 2 * f);
      camera.position.set(t.from[0] + (t.to[0] - t.from[0]) * e, t.from[1] + (t.to[1] - t.from[1]) * e, t.from[2] + (t.to[2] - t.from[2]) * e); camTarget.set(...t.at); camera.lookAt(camTarget);
    } else if (mode === 'look') {
      const f = player.facing, w = innerWidth > 760 ? 0.9 : 0;
      camTarget.set(player.pos.x + Math.cos(f) * w, player.pos.y + 1.05, player.pos.z - Math.sin(f) * w);
      camera.position.set(camTarget.x + Math.sin(f + Math.sin(time * .3) * .5) * 3.6, player.pos.y + 1.5, camTarget.z + Math.cos(f + Math.sin(time * .3) * .5) * 3.6); camera.lookAt(camTarget);
    } else {
      const eye = player.riding ? 1.75 : 1.6;
      if (view === 1) { camera.position.set(player.pos.x, player.pos.y + eye, player.pos.z); tmp.set(-Math.sin(camYaw) * Math.cos(camPitch), -Math.sin(camPitch), -Math.cos(camYaw) * Math.cos(camPitch)); camera.lookAt(camTarget.copy(camera.position).add(tmp)); }
      else {
        camTarget.set(player.pos.x, player.pos.y + eye, player.pos.z);
        const want = view === 2 ? camDist * 2.6 : camDist, cp = Math.cos(camPitch), dx = Math.sin(camYaw) * cp, dy = Math.sin(camPitch), dz = Math.cos(camYaw) * cp;
        let d = want; for (let k = 1; k <= 24; k++) { const q = want * k / 24; if (world.inside(camTarget.x + dx * q, camTarget.y + dy * q, camTarget.z + dz * q)) { d = Math.max(0.5, want * (k - 1) / 24 - 0.2); break; } }
        player.av.group.visible = d > 1.3; // backed against a wall: get the avatar out of the lens
        camera.position.set(camTarget.x + dx * d, Math.max(camTarget.y + dy * d, 0.25), camTarget.z + dz * d); camera.lookAt(camTarget);
      }
    }

    if (window.utd.debugCam) { const c = window.utd.debugCam; camera.position.set(c[0], c[1], c[2]); camTarget.set(c[3], c[4], c[5]); camera.lookAt(camTarget); }
    world.labelGroup.visible = mode === 'play' && settings.labels === '1';
    sky.update(hour, mode === 'title' ? camTarget : player.pos);
    world.update(time, sky.night, sky.water);
    renderer.render(scene, camera);

    if (mode === 'play') {
      if ((miniT += dt) > 0.05) { miniT = 0; drawMini(); }
      if ((hudT += dt) > 0.25) {
        hudT = 0;
        const [a, d] = world.areaAt(player.pos.x, player.pos.z); $('place').textContent = a; $('district').textContent = d;
        const h = Math.floor(hour), m = Math.floor((hour - h) * 60); $('clock').textContent = `${(h + 11) % 12 + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
        const list = [];
        tag.offer = tag.on ? null : crowd.nearest(player.pos, 4.5);
        if (tag.offer) list.push(['T', `Challenge ${tag.offer.name} to tag`]);
        if (!dash.on && !tag.on && CHECKPOINTS.some(c => Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 16)) list.push(['H', 'Start Comet Dash speedrun']);
        if (player.inWater) list.push(['☄', 'Pool hop']);
        setPrompts(list);
        if (modal === 'map-modal') drawMap();
      }
      if ((netT += dt) > 0.1) { netT = 0; net.state(player.state()); }
      if ((chatter -= dt) < 0) { chatter = 14 + Math.random() * 22; const b = crowd.bots[Math.random() * crowd.bots.length | 0]; say(b.name, BOT_LINES[Math.random() * BOT_LINES.length | 0]); }
    }
  }
  // Debug/test handle
  window.utd = { player, world, crowd, sky, settings, applySettings, startPlay, dash, tag, startTag, get frames() { return frames; }, set yaw(v) { camYaw = v; }, renderer };
  tick();
  await frame(); await frame();
  progress(1);
  setTimeout(() => { $('boot').classList.add('done'); title.classList.replace('loading', 'ready'); setTimeout(() => $('boot').remove(), 1500); }, 150);
}
