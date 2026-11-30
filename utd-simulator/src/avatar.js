import * as THREE from '../vendor/three.module.min.js';

export const HAIR = ['#2a1f1a', '#0e0e10', '#5a3a22', '#8a5a2b', '#b98237', '#e0bd68', '#a4441f', '#bcb6ac', '#e48fb0', '#4f7fc4'];
export const CLOTH = ['#e87500', '#154734', '#f4f1ea', '#1f2126', '#737a82', '#2c4268', '#b3202a', '#e2b032', '#70489a', '#85b8dc', '#eaa3b8', '#5f7f3f'];
export const SKIN = ['#f3d2b4', '#e2b48c', '#c68d5e', '#a06a3f', '#6f4527', '#4a2d1a'];
export const DEFAULT_LOOK = { name: '', body: 0, top: 0, hair: 0, cloth: 0, skin: 1 };

export function randomLook(r = Math.random) {
  return { name: '', body: r() < .5 ? 0 : 1, top: r() < .55 ? 0 : 1, hair: r() * HAIR.length | 0, cloth: r() < .45 ? (r() < .6 ? 0 : 1) : r() * CLOTH.length | 0, skin: r() * SKIN.length | 0 };
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const mats = new Map();
const mat = c => { if (!mats.has(c)) mats.set(c, new THREE.MeshLambertMaterial({ color: c })); return mats.get(c); };
function part(parent, c, w, h, d, x, y, z) { const m = new THREE.Mesh(BOX, mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }

// A blocky student, 1.75 m tall, facing +z, origin at the feet.
export function makeAvatar(look) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const av = { group: g, body, look: null, phase: Math.random() * 6, tag: null };
  av.setLook = l => {
    av.look = { ...DEFAULT_LOOK, ...l };
    while (body.children.length) body.remove(body.children[0]);
    const k = av.look, fem = k.body === 1, skin = SKIN[k.skin] || SKIN[1], hair = HAIR[k.hair] || HAIR[0], cloth = CLOTH[k.cloth] || CLOTH[0], hood = k.top === 0;
    const sw = fem ? 0.36 : 0.44, pants = k.cloth === 3 ? '#3a4a66' : '#262a33';
    av.torso = new THREE.Group(); av.torso.position.y = 0.9; body.add(av.torso);
    part(av.torso, cloth, sw + (hood ? .04 : 0), 0.62, hood ? 0.27 : 0.23, 0, 0.31, 0);
    if (hood) { part(av.torso, cloth, 0.26, 0.2, 0.14, 0, 0.6, -0.15); part(av.torso, cloth, sw * .7, 0.14, 0.05, 0, 0.12, 0.15); }
    av.head = new THREE.Group(); av.head.position.y = 0.64; av.torso.add(av.head);
    part(av.head, skin, 0.25, 0.26, 0.25, 0, 0.13, 0);
    part(av.head, hair, 0.28, 0.1, 0.28, 0, 0.29, -0.005); part(av.head, hair, 0.28, 0.2, 0.08, 0, 0.18, -0.115);
    if (fem) { part(av.head, hair, 0.3, 0.42, 0.1, 0, 0.0, -0.13); part(av.head, hair, 0.05, 0.3, 0.2, 0.14, 0.1, -0.04); part(av.head, hair, 0.05, 0.3, 0.2, -0.14, 0.1, -0.04); }
    part(av.head, '#1a1a1a', 0.04, 0.04, 0.02, 0.06, 0.15, 0.126); part(av.head, '#1a1a1a', 0.04, 0.04, 0.02, -0.06, 0.15, 0.126);
    av.arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * (sw / 2 + 0.075), 0.58, 0); av.torso.add(p);
      part(p, cloth, 0.13, hood ? 0.56 : 0.24, 0.14, 0, hood ? -0.26 : -0.1, 0); if (!hood) part(p, skin, 0.11, 0.34, 0.12, 0, -0.38, 0); part(p, skin, 0.1, 0.1, 0.11, 0, -0.6, 0); return p; });
    av.legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.105, 0.9, 0); body.add(p);
      part(p, pants, 0.17, 0.8, 0.19, 0, -0.4, 0); part(p, '#ece8df', 0.18, 0.1, 0.3, 0, -0.85, 0.04); return p; });
  };
  av.setLook(look);

  // state: speed (m/s), grounded, riding
  av.animate = (dt, speed, grounded = true, riding = false) => {
    const run = Math.min(speed / 7, 1.3);
    if (riding) {
      av.phase += dt * (2 + speed * .9);
      body.position.y = 0.2; av.torso.rotation.x = 0.42; av.head.rotation.x = -0.35;
      av.arms.forEach(a => { a.rotation.x = -1.05; a.rotation.z = 0; });
      av.legs.forEach((l, i) => { l.rotation.x = -0.9 + Math.sin(av.phase + i * Math.PI) * 0.5; });
      return;
    }
    av.head.rotation.x = 0;
    if (!grounded) {
      body.position.y = 0; av.torso.rotation.x = 0.1;
      av.arms.forEach((a, i) => { a.rotation.x = -0.4; a.rotation.z = (i ? 1 : -1) * 0.9; });
      av.legs.forEach((l, i) => { l.rotation.x = i ? 0.5 : -0.3; });
      return;
    }
    if (speed > 0.2) {
      av.phase += dt * (5 + speed * 1.25);
      const amp = 0.45 + run * 0.5, s = Math.sin(av.phase);
      av.legs[0].rotation.x = s * amp; av.legs[1].rotation.x = -s * amp;
      av.arms[0].rotation.x = -s * amp * .9; av.arms[1].rotation.x = s * amp * .9;
      av.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * 0.06; });
      av.torso.rotation.x = 0.04 + run * 0.16; body.position.y = Math.abs(Math.cos(av.phase)) * 0.05 * (1 + run);
    } else {
      av.phase += dt; const b = Math.sin(av.phase * 1.6) * 0.012;
      av.legs.forEach(l => { l.rotation.x *= 0.8; }); av.arms.forEach((a, i) => { a.rotation.x *= 0.8; a.rotation.z = (i ? 1 : -1) * (0.06 + b); });
      av.torso.rotation.x *= 0.8; body.position.y = b;
    }
  };

  av.setName = (text, color = '#ffffff') => {
    if (av.tag) { g.remove(av.tag); av.tag.material.map.dispose(); av.tag.material.dispose(); av.tag = null; }
    if (!text) return;
    const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
    x.font = '300 30px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 6; x.fillStyle = color; x.fillText(text, 256, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    av.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: .9 }));
    av.tag.scale.set(3.6, 0.45, 1); av.tag.position.y = 2.1; g.add(av.tag);
  };
  return av;
}

export function makeBike(color = '#e87500') {
  const g = new THREE.Group(), tire = mat('#16171a'), fr = mat(color), wheelG = new THREE.TorusGeometry(0.33, 0.035, 6, 18);
  const wheels = [-0.52, 0.52].map(z => { const w = new THREE.Mesh(wheelG, tire); w.rotation.y = Math.PI / 2; w.position.set(0, 0.36, z); w.castShadow = true; g.add(w); return w; });
  const tube = (x, y, z, len, rx) => { const m = new THREE.Mesh(BOX, fr); m.scale.set(0.05, 0.05, len); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m; };
  tube(0, 0.62, 0.0, 0.62, -0.15); tube(0, 0.5, 0.1, 0.72, 0.75); tube(0, 0.55, -0.3, 0.55, -0.85); tube(0, 0.62, 0.47, 0.6, 1.25); tube(0, 0.38, -0.3, 0.45, 0);
  part(g, '#16171a', 0.14, 0.05, 0.26, 0, 0.82, -0.2); part(g, '#2a2a2a', 0.5, 0.04, 0.04, 0, 0.95, 0.38); part(g, color, 0.04, 0.3, 0.04, 0, 0.8, 0.4);
  return { group: g, wheels };
}

// Tobor: the six-wheeled delivery robots that roam campus.
export function makeTobor() {
  const g = new THREE.Group();
  part(g, '#f1f1ee', 0.5, 0.32, 0.68, 0, 0.36, 0); part(g, '#1b1c20', 0.52, 0.08, 0.7, 0, 0.2, 0); part(g, '#dcdcd8', 0.46, 0.06, 0.6, 0, 0.55, 0);
  for (const z of [-0.26, 0, 0.26]) for (const x of [-0.27, 0.27]) part(g, '#111', 0.06, 0.16, 0.16, x, 0.09, z);
  part(g, '#888', 0.015, 0.8, 0.015, 0.2, 0.95, -0.28); part(g, '#e87500', 0.01, 0.12, 0.18, 0.2, 1.3, -0.19);
  const eye = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: '#ffe1a8' })); eye.scale.set(0.3, 0.03, 0.02); eye.position.set(0, 0.4, 0.345); g.add(eye);
  return g;
}
