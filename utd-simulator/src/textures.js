import * as THREE from '../vendor/three.module.min.js';

// Procedural PBR textures: every surface is drawn on a canvas at load time, so the game ships no image files.

const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const texture = (c, srgb = true, repeat = true) => {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
};

// Normal map from a grayscale height canvas (white = raised).
function normalFrom(hc, strength = 2.5) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data, out = canvas(w, h), g = out.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (-dx / l * .5 + .5) * 255; d[i + 1] = (dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return texture(out, false);
}

function speckle(g, w, h, rand, n, alpha, light = false) {
  for (let k = 0; k < n; k++) { const v = light ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${rand() * alpha})`; g.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2); }
}

export const BAYS = 4; // window bays per texture side

// Facade: BAYS x BAYS window bays, each one storey high and one bay wide.
export function facade(s, rand) {
  const P = 128, S = BAYS * P, A = canvas(S), E = canvas(S), Hc = canvas(S), R = canvas(S);
  const a = A.getContext('2d'), e = E.getContext('2d'), h = Hc.getContext('2d'), r = R.getContext('2d');
  a.fillStyle = s.wall; a.fillRect(0, 0, S, S); e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  h.fillStyle = '#9a9a9a'; h.fillRect(0, 0, S, S); r.fillStyle = '#d8d8d8'; r.fillRect(0, 0, S, S);
  const mat = s.mat || 'panel';
  // wall surface
  if (mat === 'brick') {
    const ch = 5, cw = 15;
    for (let y = 0, row = 0; y < S; y += ch, row++) for (let x = -(row % 2) * cw / 2; x < S; x += cw) {
      const v = (rand() - .5) * 26; a.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 220 : 0},${v > 0 ? 200 : 0},${Math.abs(v) / 255})`; a.fillRect(x, y, cw - 1, ch - 1);
      a.fillStyle = 'rgba(235,228,215,.35)'; a.fillRect(x, y + ch - 1, cw, 1); a.fillRect(x + cw - 1, y, 1, ch);
      h.fillStyle = '#6a6a6a'; h.fillRect(x, y + ch - 1, cw, 1); h.fillRect(x + cw - 1, y, 1, ch);
    }
  } else if (mat === 'metal') {
    for (let x = 0; x < S; x += 8) { a.fillStyle = 'rgba(255,255,255,.08)'; a.fillRect(x, 0, 2, S); h.fillStyle = '#c4c4c4'; h.fillRect(x, 0, 3, S); }
    r.fillStyle = '#8c8c8c'; r.fillRect(0, 0, S, S);
  } else {
    speckle(a, S, S, rand, 9000, .06); speckle(a, S, S, rand, 4000, .05, true);
    const jw = mat === 'concrete' ? 2 : 1;
    for (let y = 0; y < S; y += P / 2) { a.fillStyle = 'rgba(0,0,0,.12)'; a.fillRect(0, y, S, jw); h.fillStyle = '#5a5a5a'; h.fillRect(0, y, S, jw); }
    for (let x = 0; x < S; x += P / 2) { a.fillStyle = 'rgba(0,0,0,.08)'; a.fillRect(x, 0, jw, S); h.fillStyle = '#5a5a5a'; h.fillRect(x, 0, jw, S); }
  }
  // floor slab line
  for (let y = 0; y < BAYS; y++) { a.fillStyle = 'rgba(0,0,0,.10)'; a.fillRect(0, y * P + P - 6, S, 6); h.fillStyle = '#b0b0b0'; h.fillRect(0, y * P + P - 6, S, 6); }
  // windows
  const pal = s.pal;
  for (let y = 0; y < BAYS; y++) for (let x = 0; x < BAYS; x++) {
    const curtain = mat === 'curtain', ww = curtain ? P : P * s.ww, wh = curtain ? P - 6 : P * s.wh, ox = x * P + (P - ww) / 2, oy = curtain ? y * P : y * P + (P - wh) * .42;
    const gr = a.createLinearGradient(0, oy, 0, oy + wh); gr.addColorStop(0, s.glassTop || '#7d97ad'); gr.addColorStop(.55, s.glass); gr.addColorStop(1, s.glass);
    a.fillStyle = gr; a.fillRect(ox, oy, ww, wh);
    if (s.iri) { a.fillStyle = ['rgba(127,176,168,.45)', 'rgba(155,143,192,.45)', 'rgba(201,178,122,.45)', 'rgba(127,160,196,.45)'][(x + y * 3) % 4]; a.fillRect(ox, oy, ww, wh); }
    h.fillStyle = '#2a2a2a'; h.fillRect(ox, oy, ww, wh); r.fillStyle = '#141414'; r.fillRect(ox, oy, ww, wh);
    // mullions and frame
    const fc = s.frame || '#3b3f44', mull = curtain ? 4 : Math.max(1, Math.round(ww / 46));
    a.fillStyle = fc; h.fillStyle = '#d0d0d0'; r.fillStyle = '#7a7a7a';
    for (const g of [a, h, r]) { if (g !== a) g.fillStyle = g === h ? '#d0d0d0' : '#7a7a7a'; else g.fillStyle = fc;
      g.fillRect(ox, oy, ww, 3); g.fillRect(ox, oy + wh - 3, ww, 3); g.fillRect(ox, oy, 3, wh); g.fillRect(ox + ww - 3, oy, 3, wh);
      for (let m = 1; m < mull; m++) g.fillRect(ox + ww * m / mull - 1, oy, 3, wh);
      if (curtain) g.fillRect(ox, oy + wh * .62, ww, 2); }
    if (!curtain) { a.fillStyle = 'rgba(255,255,255,.18)'; a.fillRect(ox, oy + wh, ww, 4); h.fillStyle = '#e0e0e0'; h.fillRect(ox - 2, oy + wh, ww + 4, 4); } // sill
    // blinds and interior light at night
    if (rand() < .35) { a.fillStyle = 'rgba(225,220,205,.35)'; a.fillRect(ox + 3, oy + 3, ww - 6, wh * (.2 + rand() * .5)); }
    if (rand() < s.lit) { e.fillStyle = pal ? pal[rand() * pal.length | 0] : s.dim ? '#3a3524' : rand() < .2 ? '#bcd3f0' : rand() < .5 ? '#ffd9a0' : '#ffbf73'; e.fillRect(ox + 3, oy + 3, ww - 6, wh - 6); }
  }
  return { map: texture(A), emissiveMap: texture(E), normalMap: normalFrom(Hc, 3), roughnessMap: texture(R, false) };
}

// Fine grain for the ground and roofs, multiplied over vertex colours.
export function groundDetail(rand) {
  const S = 512, A = canvas(S), H = canvas(S), a = A.getContext('2d'), h = H.getContext('2d');
  a.fillStyle = '#e9e9e9'; a.fillRect(0, 0, S, S); h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
  for (let k = 0; k < 60; k++) { const x = rand() * S, y = rand() * S, r = 20 + rand() * 70, v = rand() < .5 ? 0 : 255, gr = a.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${v},${v},${v},.05)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); a.fillStyle = gr; for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { a.save(); a.translate(ox, oy); a.fillRect(x - r, y - r, r * 2, r * 2); a.restore(); } }
  for (let k = 0; k < 26000; k++) { const v = rand() < .5 ? 0 : 255, al = rand() * .1, x = rand() * S, y = rand() * S, s = 1 + rand() * 1.6; a.fillStyle = `rgba(${v},${v},${v},${al})`; a.fillRect(x, y, s, s); h.fillStyle = `rgba(${v},${v},${v},${al * 2})`; h.fillRect(x, y, s, s); }
  return { map: texture(A), normalMap: normalFrom(H, 1.6) };
}

// A cluster of leaves on a transparent background; tinted per tree by instance colour.
export function leaves(rand, kind = 0) {
  const S = 256, A = canvas(S), a = A.getContext('2d');
  const n = kind === 1 ? 420 : 900;
  for (let k = 0; k < n; k++) {
    const ang = rand() * Math.PI * 2, dist = Math.sqrt(rand()) * S * .44, x = S / 2 + Math.cos(ang) * dist, y = S / 2 + Math.sin(ang) * dist * .9;
    const v = 150 + rand() * 105 | 0, l = kind === 1 ? 5 + rand() * 4 : 3 + rand() * 3;
    a.save(); a.translate(x, y); a.rotate(rand() * Math.PI * 2); a.fillStyle = `rgb(${v},${v},${v})`; a.beginPath(); a.ellipse(0, 0, l, l * .45, 0, 0, Math.PI * 2); a.fill();
    a.fillStyle = 'rgba(0,0,0,.18)'; a.fillRect(-l, -.5, l * 2, 1); a.restore();
  }
  const t = texture(A, true, false); t.anisotropy = 4; return t;
}

export function bark(rand) {
  const S = 128, A = canvas(S), a = A.getContext('2d'); a.fillStyle = '#6a5442'; a.fillRect(0, 0, S, S);
  for (let k = 0; k < 90; k++) { a.fillStyle = `rgba(${rand() < .5 ? '30,20,12' : '150,130,110'},${.15 + rand() * .25})`; a.fillRect(rand() * S, 0, 1 + rand() * 3, S); }
  return texture(A);
}

export function cloud(rand) {
  const S = 256, A = canvas(S, S / 2), a = A.getContext('2d');
  for (let k = 0; k < 26; k++) { const x = S * (.18 + rand() * .64), y = S / 2 * (.45 + rand() * .3), r = 18 + rand() * 34, g = a.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); a.fillStyle = g; a.fillRect(x - r, y - r, r * 2, r * 2); }
  return texture(A, true, false);
}
