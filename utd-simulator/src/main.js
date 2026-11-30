import * as THREE from '../vendor/three.module.min.js';
import { BOT_LINES } from './data.js';
import { buildWorld, loadCampus, inRing, centroid } from './world.js';
import { createSky, dallasHour } from './sky.js';
import { HAIR, CLOTH, SKIN, PACK, DEFAULT_LOOK } from './avatar.js';
import { createPlayer, createCrowd, createRemotes, tagStep, MODES, MODE_LIST } from './entities.js';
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
  const hourNow = () => settings.time === 'live' ? dallasHour() : +settings.time;
  const clockText = hr => { const h = Math.floor(hr), m = Math.floor((hr - h) * 60); return `${(h + 11) % 12 + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  const titleTime = () => { $('title-time').textContent = settings.time === 'live' ? `Live Dallas time · ${clockText(dallasHour())}` : `Showing ${clockText(+settings.time)} · Dallas time is ${clockText(dallasHour())}`; };
  const applySettings = () => {
    const high = settings.quality === 'high';
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, high ? 2 : 1)); renderer.shadowMap.enabled = high; sky.sun.castShadow = high; resize();
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    crowd.showNames = settings.labels === '1'; world.labelGroup.visible = settings.labels === '1';
    for (const [id, key] of [['set-time', 'time'], ['set-quality', 'quality'], ['set-labels', 'labels']]) for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === String(settings[key]));
    store.set('settings', settings); titleTime();
  };
  for (const [id, key] of [['set-time', 'time'], ['set-quality', 'quality'], ['set-labels', 'labels']]) $(id).addEventListener('click', e => { const v = e.target.dataset?.v; if (v == null) return; settings[key] = v; applySettings(); });
  applySettings();

  // ---------- state ----------
  let mode = 'title', modal = null, view = 0, camYaw = 0, camPitch = 0.22, camDist = 6, tourI = 0, tourT = 0, time = 0;
  const keys = new Set(), touch = { mx: 0, mz: 0, run: false, jump: false, up: 0 };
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
  setCaption(); census(); titleTime(); setInterval(() => { census(); titleTime(); }, 3000);
  const startPlay = () => { if (mode === 'play') return; mode = 'play'; title.classList.add('off'); $('look').hidden = true; $('hud').hidden = false; camYaw = player.facing + Math.PI; toast(isTouch ? 'Drag to look · tap the map to search and teleport' : 'WASD to move · 1–5 to change how you travel · M for the map', 6500); net.hello(); canvas.focus(); };
  const openLook = from => { mode = 'look'; lookFrom = from; closeModal(); title.classList.add('sub'); $('look').hidden = false; $('hud').hidden = true; if (document.pointerLockElement) document.exitPointerLock(); };
  let lookFrom = 'title';
  title.addEventListener('click', e => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'play') startPlay(); if (a === 'look') openLook('title'); if (a === 'settings') openModal('settings'); });

  // ---------- character panel ----------
  const fill = (key, list) => { const el = document.querySelector(`.swatches[data-key=${key}]`); list.forEach((c, i) => { const b = document.createElement('button'); b.style.background = c; b.dataset.i = i; b.setAttribute('aria-label', `${key} ${i + 1}`); el.append(b); }); };
  fill('skin', SKIN); fill('hair', HAIR); fill('cloth', CLOTH); fill('packColor', PACK);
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
  function closeModal() { if (modal) $(modal).hidden = true; if (modal === 'settings' && mode === 'title') title.classList.remove('sub'); modal = null; }
  function openModal(id) { closeModal(); if (id === 'settings' && mode === 'title') title.classList.add('sub'); modal = id; $(id).hidden = false; keys.clear(); if (document.pointerLockElement) document.exitPointerLock(); }
  $('gear').addEventListener('click', () => openModal('settings')); $('set-close').addEventListener('click', closeModal);
  $('set-look').addEventListener('click', () => openLook('play'));
  $('mini-wrap').addEventListener('click', () => openMap()); $('map-btn').addEventListener('click', () => openMap()); $('map-close').addEventListener('click', closeModal);
  $('time-pill').addEventListener('click', () => openModal('settings'));
  $('settings').addEventListener('pointerdown', e => { if (e.target === $('settings')) closeModal(); });

  // ---------- places and discovery ----------
  const SUB = {
    'Erik Jonsson Academic Center': 'Classrooms and offices', 'Engineering and Computer Science South': 'Jonsson School of Engineering', 'Engineering and Computer Science North': 'Jonsson School of Engineering',
    'Engineering and Computer Science West': 'Jonsson School of Engineering · 2018', 'Sciences Building': 'Physics · opened 2020', "Edith O'Donnell Arts & Technology Building": 'Arts, Technology & Emerging Communication',
    'Naveen Jindal School of Management': 'Business school', 'Charles and Nancy Davidson Building (JSOM 3)': 'Jindal School addition · 2026', 'Eugene McDermott Library': 'Main library',
    'Student Union': 'Food court and Comet Café', 'Comets LANding': 'Esports and gaming centre · opened Jan 2025', 'Student Success Center / Student Union': 'New student building · 360,000 sq ft',
    "O'Donnell Athenaeum · Crow Museum of Asian Art": 'Art museums · opened 2024', 'Natural Science and Engineering Research Lab': 'Research labs', 'Bioengineering Science Building': 'Bioengineering',
    'Activity Center': 'Gym, pool and courts', 'Parking Structure 3 · Visitor Center': 'Visitor Center moved here in 2025', 'The Plinth': 'Trellis Plaza and misting columns', 'Reflection Pools': 'Campus Mall',
    'Chess Plaza': 'Outdoor chess', 'Love Jack': 'Steel sculpture', 'Temoc': 'Comet mascot statue', 'Jack S. Kilby': 'Statue · Nobel laureate, inventor of the integrated circuit',
    'Student Memorial Fountain': 'Memorial fountain', 'DART Silver Line · UT Dallas Station': 'Silver Line rail · north of campus', 'Rock Garden': 'Garden',
  };
  const LANDMARKS = new Set(['The Plinth', 'Reflection Pools', 'Chess Plaza', 'Comets LANding', 'Student Success Center / Student Union', 'Eugene McDermott Library', "O'Donnell Athenaeum · Crow Museum of Asian Art", 'Performance Hall & Music Building', 'Rock Garden']);
  const kindSub = k => ({ dormitory: 'Residence hall', apartments: 'Student apartments', residential: 'Student apartments', university: 'Campus building', garage: 'Parking', sculpture: 'Sculpture', statue: 'Statue', memorial: 'Memorial', monument: 'Monument', fountain: 'Fountain', mural: 'Mural', food: 'Food and coffee', attraction: 'Landmark', station: 'Rail station' })[k] || 'Campus';
  const places = [], seenNames = new Set();
  for (const a of world.named) {
    if (!a.name || /^\d+$/.test(a.name) || /^Field /.test(a.name) || seenNames.has(a.name)) continue;
    const [x, z] = a.ring ? centroid(a.ring) : [a.x, a.z];
    if (!world.onCampus(x, z) && !/Silver Line/.test(a.name)) continue;
    seenNames.add(a.name);
    const type = a.kind === 'food' ? 'food' : (!a.ring || LANDMARKS.has(a.name)) ? 'land' : 'bldg';
    places.push({ name: a.name, x, z, ring: a.ring, type, sub: SUB[a.name] || a.status || kindSub(a.kind), r: a.kind === 'station' ? 60 : 14 });
  }
  const visited = new Set(store.get('visited', []).filter(n => seenNames.has(n)));
  const near = (p, x, z) => { if (!p.ring) return (p.x - x) ** 2 + (p.z - z) ** 2 < p.r * p.r; if (inRing(x, z, p.ring)) return true; const r = p.ring; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ax = r[j][0], az = r[j][1], dx = r[i][0] - ax, dz = r[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < 100) return true; } return false; };
  let discT = 0;
  const showDiscovery = p => { $('disc-name').textContent = p.name; $('disc-sub').textContent = p.sub; $('disc-count').textContent = `${visited.size} / ${places.length}`; const d = $('discover'); d.classList.add('on'); clearTimeout(discT); discT = setTimeout(() => d.classList.remove('on'), 4200); };
  const checkDiscovery = () => { if (player.mode === 'fly' && player.pos.y > 30) return; for (const p of places) { if (visited.has(p.name) || Math.abs(p.x - player.pos.x) > 260 || Math.abs(p.z - player.pos.z) > 260) continue; if (near(p, player.pos.x, player.pos.z)) { visited.add(p.name); store.set('visited', [...visited]); showDiscovery(p); break; } } $('disc').textContent = `${visited.size} / ${places.length} places discovered`; };
  const fmtDist = m => { const ft = m * 3.281; return ft < 1000 ? `${Math.max(50, Math.round(ft / 50) * 50)} ft` : `${(m / 1609).toFixed(1)} mi`; };

  // ---------- full-screen map ----------
  const VIEW = world.view, mapC = $('map'), mapG = mapC.getContext('2d'), mv = { x: 0, z: 0, s: 1 }, mapDpr = Math.min(devicePixelRatio || 1, 2);
  let marker = null, selected = null, mapTab = 'all';
  const mapSize = () => { mapC.width = innerWidth * mapDpr; mapC.height = innerHeight * mapDpr; };
  const toScreen = (x, z) => [(x - mv.x) * mv.s + innerWidth / 2, (z - mv.z) * mv.s + innerHeight / 2];
  const toWorld = (sx, sy) => [(sx - innerWidth / 2) / mv.s + mv.x, (sy - innerHeight / 2) / mv.s + mv.z];
  const COL = { land: '#e87500', bldg: '#154734', food: '#8a5a2b' };
  function drawMap() {
    const W = innerWidth, H = innerHeight; mapG.setTransform(mapDpr, 0, 0, mapDpr, 0, 0); mapG.fillStyle = '#dcc892'; mapG.fillRect(0, 0, W, H);
    mapG.save(); mapG.translate(W / 2 - mv.x * mv.s, H / 2 - mv.z * mv.s); mapG.scale(mv.s, mv.s); mapG.imageSmoothingQuality = 'high'; mapG.drawImage(mapImg, WORLD.minX, WORLD.minZ); mapG.restore();
    const dot = (x, z, r, fill, stroke = '#fff') => { const [sx, sy] = toScreen(x, z); mapG.beginPath(); mapG.arc(sx, sy, r, 0, 7); mapG.fillStyle = fill; mapG.fill(); mapG.lineWidth = 1.5; mapG.strokeStyle = stroke; mapG.stroke(); };
    for (const b of crowd.bots) dot(b.pos.x, b.pos.z, 2.6, '#ffffff', '#2a2320');
    for (const r of remotes.map.values()) dot(r.pos.x, r.pos.z, 4.5, '#ffb467', '#2a2320');
    const q = $('map-search').value.trim().toLowerCase(), labels = [];
    for (const p of places) {
      const [sx, sy] = toScreen(p.x, p.z); if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) continue;
      const match = !q || p.name.toLowerCase().includes(q), big = p.type === 'land' || p === selected, r = big ? 9 : 6.5;
      if (!big && mv.s < .7 && !q) continue;
      mapG.globalAlpha = match ? 1 : .25; dot(p.x, p.z, r, COL[p.type]);
      if (visited.has(p.name)) { mapG.fillStyle = '#fff'; mapG.beginPath(); mapG.arc(sx, sy, r * .38, 0, 7); mapG.fill(); }
      if (match && (big ? mv.s > .45 : mv.s > 1.3)) labels.push([p.name, sx, sy + r + 12, big]);
      mapG.globalAlpha = 1;
    }
    mapG.textAlign = 'center'; mapG.lineJoin = 'round';
    for (const [t, x, y, big] of labels) { mapG.font = `${big ? 600 : 500} ${big ? 13 : 11}px Inter, system-ui, sans-serif`; mapG.lineWidth = 3.5; mapG.strokeStyle = 'rgba(255,255,255,.9)'; mapG.strokeText(t, x, y); mapG.fillStyle = '#2a2320'; mapG.fillText(t, x, y); }
    if (dash.on) CHECKPOINTS.forEach((c, i) => { if (!dash.done[i]) dot(c.x, c.z, 8, '#e87500'); });
    if (marker) { const [sx, sy] = toScreen(marker.x, marker.z); mapG.fillStyle = '#154734'; mapG.strokeStyle = '#fff'; mapG.lineWidth = 2; mapG.beginPath(); mapG.moveTo(sx, sy); mapG.arc(sx, sy - 16, 8, Math.PI * .75, Math.PI * .25); mapG.closePath(); mapG.fill(); mapG.stroke(); }
    const [px, py] = toScreen(player.pos.x, player.pos.z); mapG.save(); mapG.translate(px, py);
    mapG.rotate(Math.PI - player.facing); mapG.fillStyle = 'rgba(47,125,246,.22)'; mapG.beginPath(); mapG.moveTo(0, 0); mapG.arc(0, 0, 34, -Math.PI / 2 - .5, -Math.PI / 2 + .5); mapG.closePath(); mapG.fill(); mapG.restore();
    dot(player.pos.x, player.pos.z, 7, '#2f7df6');
  }
  function renderList() {
    const q = $('map-search').value.trim().toLowerCase(), ul = $('map-list');
    const list = places.filter(p => (!q || p.name.toLowerCase().includes(q) || p.sub.toLowerCase().includes(q)) && (mapTab === 'all' || (mapTab === 'land' ? p.type === 'land' : !visited.has(p.name))))
      .map(p => [p, Math.hypot(p.x - player.pos.x, p.z - player.pos.z)]).sort((a, b) => a[1] - b[1]).slice(0, 150);
    ul.replaceChildren(...list.map(([p, d]) => { const li = document.createElement('li'); if (p === selected) li.className = 'sel';
      li.innerHTML = `<span class="ic ${p.type}"><svg><use href="#i-${p.type === 'food' ? 'cup' : p.type === 'land' ? 'star' : 'building'}"/></svg></span><div><b></b><i></i></div><span class="dist"></span>`;
      li.querySelector('b').textContent = p.name; if (visited.has(p.name)) li.querySelector('b').insertAdjacentHTML('beforeend', '<span class="seen-dot" title="Visited"></span>'); li.querySelector('i').textContent = p.sub; li.querySelector('.dist').textContent = fmtDist(d);
      li.addEventListener('click', () => selectPlace(p, true)); li.addEventListener('dblclick', () => goTo(p.x, p.z)); return li; }));
    if (!list.length) { const li = document.createElement('li'); li.innerHTML = '<div></div><div><i>No places match.</i></div>'; ul.append(li); }
  }
  function selectPlace(p, centre) { selected = p; marker = null; if (centre) { mv.x = p.x; mv.z = p.z; mv.s = Math.max(mv.s, 1.4); } $('map-pop-name').textContent = p.name; $('map-pop-sub').textContent = `${p.sub} · ${fmtDist(Math.hypot(p.x - player.pos.x, p.z - player.pos.z))}`; $('map-pop').hidden = false; renderList(); drawMap(); }
  function goTo(x, z) { if (dash.on) endDash(false); player.teleport(x + 4, z + 4); closeModal(); toast(world.areaAt(player.pos.x, player.pos.z)[0]); }
  function openMap() { mapSize(); marker = null; selected = null; $('map-pop').hidden = true; mv.x = player.pos.x; mv.z = player.pos.z; mv.s = Math.min(innerWidth / (VIEW.maxX - VIEW.minX), innerHeight / (VIEW.maxZ - VIEW.minZ)) * 2.2; openModal('map-modal'); renderList(); drawMap(); }
  $('map-tp').addEventListener('click', () => { const t = selected || marker; if (t) goTo(t.x, t.z); });
  $('map-search').addEventListener('input', () => { renderList(); drawMap(); });
  $('map-search').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.target.blur(); } if (e.key === 'Enter') { const first = $('map-list').querySelector('li'); first?.click(); } });
  $('map-tabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (!t) return; mapTab = t.dataset.tab; for (const b of $('map-tabs').children) b.classList.toggle('on', b === t); renderList(); });
  const zoomAt = (f, sx = innerWidth / 2, sy = innerHeight / 2) => { const [wx, wz] = toWorld(sx, sy); mv.s = THREE.MathUtils.clamp(mv.s * f, .15, 6); const [nx, nz] = toWorld(sx, sy); mv.x += wx - nx; mv.z += wz - nz; drawMap(); };
  $('map-zin').addEventListener('click', () => zoomAt(1.5)); $('map-zout').addEventListener('click', () => zoomAt(1 / 1.5));
  $('map-me').addEventListener('click', () => { mv.x = player.pos.x; mv.z = player.pos.z; drawMap(); });
  mapC.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
  let mdrag = null; const pts = new Map();
  mapC.addEventListener('pointerdown', e => { mapC.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); mdrag = { x: e.clientX, y: e.clientY, moved: 0, pinch: pts.size === 2 ? Math.hypot(...[...pts.values()].reduce((a, b) => [a[0] - b[0], a[1] - b[1]])) : 0 }; mapC.classList.add('drag'); });
  mapC.addEventListener('pointermove', e => { if (!mdrag || !pts.has(e.pointerId)) return; const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const d = Math.hypot(...[...pts.values()].reduce((a, b) => [a[0] - b[0], a[1] - b[1]])); if (mdrag.pinch) zoomAt(d / mdrag.pinch); mdrag.pinch = d; mdrag.moved = 99; return; }
    mv.x -= (e.clientX - prev[0]) / mv.s; mv.z -= (e.clientY - prev[1]) / mv.s; mdrag.moved += Math.abs(e.clientX - prev[0]) + Math.abs(e.clientY - prev[1]); drawMap(); });
  mapC.addEventListener('pointerup', e => { pts.delete(e.pointerId); mapC.classList.remove('drag'); if (!mdrag) return; const click = mdrag.moved < 6; mdrag = pts.size ? mdrag : null; if (!click) return;
    let best = null, bd = 16; for (const p of places) { const [sx, sy] = toScreen(p.x, p.z), d = Math.hypot(sx - e.clientX, sy - e.clientY); if (d < bd && (p.type === 'land' || mv.s >= .7)) { bd = d; best = p; } }
    if (best) return selectPlace(best, false);
    const [x, z] = toWorld(e.clientX, e.clientY); marker = { x, z }; selected = null; $('map-pop-name').textContent = world.areaAt(x, z)[0]; $('map-pop-sub').textContent = fmtDist(Math.hypot(x - player.pos.x, z - player.pos.z)) + ' away'; $('map-pop').hidden = false; drawMap(); });
  addEventListener('resize', () => { if (modal === 'map-modal') { mapSize(); drawMap(); } });

  // ---------- minimap ----------
  const mini = $('mini'), mg = mini.getContext('2d'), miniN = $('mini-n');
  function drawMini() {
    const S = 1.9, c = mini.width / 2, R = 120; mg.save(); mg.fillStyle = '#dcc892'; mg.fillRect(0, 0, mini.width, mini.height);
    mg.translate(c, c); mg.rotate(camYaw); mg.scale(S, S); mg.translate(-player.pos.x, -player.pos.z);
    mg.drawImage(mapImg, player.pos.x - WORLD.minX - R, player.pos.z - WORLD.minZ - R, R * 2, R * 2, player.pos.x - R, player.pos.z - R, R * 2, R * 2);
    for (const p of places) { if (Math.abs(p.x - player.pos.x) > R || Math.abs(p.z - player.pos.z) > R) continue; mg.beginPath(); mg.arc(p.x, p.z, p.type === 'land' ? 4 : 3, 0, 7); mg.fillStyle = COL[p.type]; mg.fill(); mg.lineWidth = 1; mg.strokeStyle = '#fff'; mg.stroke(); }
    mg.fillStyle = '#fff'; mg.strokeStyle = '#2a2320'; mg.lineWidth = .8;
    for (const b of crowd.bots) if (Math.abs(b.pos.x - player.pos.x) < R && Math.abs(b.pos.z - player.pos.z) < R) { mg.beginPath(); mg.arc(b.pos.x, b.pos.z, 1.8, 0, 7); mg.fill(); mg.stroke(); }
    mg.fillStyle = '#ffb467'; for (const r of remotes.map.values()) { mg.beginPath(); mg.arc(r.pos.x, r.pos.z, 3, 0, 7); mg.fill(); mg.stroke(); }
    if (dash.on) { mg.fillStyle = '#e87500'; mg.strokeStyle = '#fff'; mg.lineWidth = 1.5; CHECKPOINTS.forEach((p, i) => { if (dash.done[i]) return; let dx = p.x - player.pos.x, dz = p.z - player.pos.z; const d = Math.hypot(dx, dz), m = 70; if (d > m) { dx *= m / d; dz *= m / d; } mg.beginPath(); mg.arc(player.pos.x + dx, player.pos.z + dz, d > m ? 3.5 : 5, 0, 7); mg.fill(); mg.stroke(); }); }
    mg.restore();
    mg.save(); mg.translate(c, c); mg.rotate(camYaw + Math.PI - player.facing); mg.fillStyle = 'rgba(47,125,246,.25)'; mg.beginPath(); mg.moveTo(0, 0); mg.arc(0, 0, 46, -Math.PI / 2 - .45, -Math.PI / 2 + .45); mg.closePath(); mg.fill(); mg.restore();
    mg.beginPath(); mg.arc(c, c, 9, 0, 7); mg.fillStyle = '#2f7df6'; mg.fill(); mg.lineWidth = 3; mg.strokeStyle = '#fff'; mg.stroke();
    const rr = mini.clientWidth / 2 - 16; miniN.style.transform = `translate(${Math.sin(camYaw) * rr}px, ${-Math.cos(camYaw) * rr}px)`;
  }

  // ---------- travel modes and speed ----------
  const syncModes = () => { for (const b of $('modebar').querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === player.mode); };
  const setMode = m => { if (tag.on && m === 'fly') return toast('No flying during tag'); player.setMode(m); syncModes(); if (m === 'fly') { camDist = Math.max(camDist, 9); toast('Flying · Space to climb, Q to descend', 3000); } };
  $('modebar').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); });
  const bumpSpeed = f => { player.speedMul = THREE.MathUtils.clamp(+(player.speedMul * f).toFixed(2), .5, 3); };
  $('spd-up').addEventListener('click', () => bumpSpeed(1.25)); $('spd-down').addEventListener('click', () => bumpSpeed(.8));
  syncModes();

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
    if (modal) { if (k === 'm' && modal === 'map-modal') closeModal(); if (k === '/' && modal === 'map-modal') { e.preventDefault(); $('map-search').focus(); } return; }
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (e.repeat) return; keys.add(k);
    if (k === 'e') { player.toggleRide(); syncModes(); }
    else if ('12345'.includes(k) && k.length === 1) setMode(MODE_LIST[+k - 1]);
    else if (k === '+' || k === '=') bumpSpeed(1.25); else if (k === '-' || k === '_') bumpSpeed(.8);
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
  $('t-jump').addEventListener('pointerdown', () => { touch.jump = true; touch.up = 1; }); $('t-jump').addEventListener('pointerup', () => { touch.up = 0; });
  $('t-down').addEventListener('pointerdown', () => { touch.up = -1; }); $('t-down').addEventListener('pointerup', () => { touch.up = 0; });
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
      const up = (keys.has(' ') ? 1 : 0) - (keys.has('q') || keys.has('control') ? 1 : 0) + touch.up;
      player.update(dt, frozen ? 0 : mx, frozen ? 0 : mz, keys.has('shift') || touch.run, keys.has(' ') || touch.jump, THREE.MathUtils.clamp(up, -1, 1)); touch.jump = false;
    } else player.update(dt, 0, 0, false, false);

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
      const eye = player.mode === 'fly' ? .4 : player.riding ? 1.75 : 1.6;
      if (view === 1) { camera.position.set(player.pos.x, player.pos.y + eye, player.pos.z); tmp.set(-Math.sin(camYaw) * Math.cos(camPitch), -Math.sin(camPitch), -Math.cos(camYaw) * Math.cos(camPitch)); camera.lookAt(camTarget.copy(camera.position).add(tmp)); }
      else {
        camTarget.set(player.pos.x, player.pos.y + eye, player.pos.z);
        const want = view === 2 ? camDist * 2.6 : camDist, cp = Math.cos(camPitch), dx = Math.sin(camYaw) * cp, dy = Math.sin(camPitch), dz = Math.cos(camYaw) * cp;
        let d = want; for (let k = 1; k <= 24; k++) { const q = want * k / 24; if (world.inside(camTarget.x + dx * q, camTarget.y + dy * q, camTarget.z + dz * q)) { d = Math.max(0.5, want * (k - 1) / 24 - 0.2); break; } }
        player.av.group.visible = d > 1.3 && player.mode !== 'fly'; // backed against a wall: get the avatar out of the lens
        camera.position.set(camTarget.x + dx * d, Math.max(camTarget.y + dy * d, 0.25), camTarget.z + dz * d); camera.lookAt(camTarget);
      }
    }

    if (window.utd.debugCam) { const c = window.utd.debugCam; camera.position.set(c[0], c[1], c[2]); camTarget.set(c[3], c[4], c[5]); camera.lookAt(camTarget); }
    world.labelGroup.visible = mode === 'play' && settings.labels === '1';
    sky.update(hour, mode === 'title' ? camTarget : player.pos);
    sky.updateEnv(renderer);
    world.update(time, sky.night, sky.water);
    renderer.render(scene, camera);

    if (mode === 'play') {
      if ((miniT += dt) > 0.05) { miniT = 0; drawMini(); }
      if ((hudT += dt) > 0.25) {
        hudT = 0;
        const [a] = world.areaAt(player.pos.x, player.pos.z); $('place').textContent = player.mode === 'fly' && player.pos.y > 40 ? 'Above ' + a : a;
        $('clock').textContent = clockText(hour); $('time-icon').firstElementChild.setAttribute('href', sky.night > .5 ? '#i-moon' : '#i-sun');
        const mph = Math.round((player.speed > .5 ? player.speed : MODES[player.mode][0] * player.speedMul) * 2.237); $('speed').textContent = `${mph} mph`;
        checkDiscovery();
        const list = [];
        tag.offer = tag.on ? null : crowd.nearest(player.pos, 4.5);
        if (tag.offer) list.push(['T', `Challenge ${tag.offer.name} to tag`]);
        if (!dash.on && !tag.on && CHECKPOINTS.some(c => Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 16)) list.push(['H', 'Start Comet Dash speedrun']);
        if (player.inWater) list.push(['☄', 'Pool hop']);
        setPrompts(list);
        if (modal === 'map-modal' && !mdrag) drawMap();
      }
      if ((netT += dt) > 0.1) { netT = 0; net.state(player.state()); }
      if ((chatter -= dt) < 0) { chatter = 14 + Math.random() * 22; const b = crowd.bots[Math.random() * crowd.bots.length | 0]; say(b.name, BOT_LINES[Math.random() * BOT_LINES.length | 0]); }
    }
  }
  // Debug/test handle
  window.utd = { player, world, crowd, sky, settings, applySettings, startPlay, dash, tag, startTag, places, visited, openMap, setMode, get frames() { return frames; }, set yaw(v) { camYaw = v; }, renderer };
  tick();
  await frame(); await frame();
  progress(1);
  setTimeout(() => { $('boot').classList.add('done'); title.classList.replace('loading', 'ready'); setTimeout(() => $('boot').remove(), 1500); }, 150);
}
