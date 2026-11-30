import * as THREE from '../vendor/three.module.min.js';
import { WORLD, BUILDINGS, ROADS, CIRCLE, LOTS, FIELDS, POOLS, PONDS, PLAZAS, PLINTH, CHESS, LOVEJACK, ROCKS, TRELLIS, NODES, EDGES, AREAS } from './data.js';

export function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---------- geometry batchers ----------
class Batch {
  constructor() { this.p = []; this.c = []; this.n = []; this.i = []; this.col = new THREE.Color(); }
  quad(a, b, c, d, color, nx = 0, ny = 1, nz = 0) { // four corners, counter-clockwise seen from the normal side
    const o = this.p.length / 3; this.col.set(color);
    for (const v of [a, b, c, d]) { this.p.push(v[0], v[1], v[2]); this.c.push(this.col.r, this.col.g, this.col.b); this.n.push(nx, ny, nz); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  rect(x, z, w, d, y, color) { const hw = w / 2, hd = d / 2; this.quad([x - hw, y, z + hd], [x + hw, y, z + hd], [x + hw, y, z - hd], [x - hw, y, z - hd], color); }
  strip(x0, z0, x1, z1, w, y, color) {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, px = -dz / l * w / 2, pz = dx / l * w / 2, ex = dx / l * w / 2, ez = dz / l * w / 2;
    this.quad([x0 - px - ex, y, z0 - pz - ez], [x0 + px - ex, y, z0 + pz - ez], [x1 + px + ex, y, z1 + pz + ez], [x1 - px + ex, y, z1 - pz + ez], color);
  }
  disc(x, z, r, y, color, seg = 28) {
    const o = this.p.length / 3; this.col.set(color);
    this.p.push(x, y, z); this.c.push(this.col.r, this.col.g, this.col.b); this.n.push(0, 1, 0);
    for (let k = 0; k <= seg; k++) { const a = -k / seg * Math.PI * 2; this.p.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r); this.c.push(this.col.r, this.col.g, this.col.b); this.n.push(0, 1, 0); }
    for (let k = 1; k <= seg; k++) this.i.push(o, o + k, o + k + 1);
  }
  box(x, y, z, w, h, d, color, top = color) { // y is the base
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top, 0, 1, 0);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, 0, 0, 1);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, 0, 0, -1);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, 1, 0, 0);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, -1, 0, 0);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setIndex(this.i);
    return new THREE.Mesh(g, mat);
  }
}

// ---------- window textures ----------
const STYLES = {
  brick: { wall: '#ad8763', glass: '#33424d', ww: .55, wh: .5, cw: 4, ch: 3.8, lit: .4, roof: '#8f8474' },
  concrete: { wall: '#c5bdae', glass: '#2e3b45', ww: .8, wh: .42, cw: 4, ch: 3.8, lit: .4, roof: '#9a958a' },
  glass: { wall: '#6f8c99', glass: '#3f6679', ww: .9, wh: .86, cw: 3, ch: 3.8, lit: .5, roof: '#8a9094' },
  white: { wall: '#e6e2d8', glass: '#34495a', ww: .6, wh: .62, cw: 4, ch: 4, lit: .55, roof: '#b9b5ab' },
  green: { wall: '#b5653a', glass: '#2f4a43', ww: .5, wh: .7, cw: 3, ch: 3.8, lit: .45, roof: '#6f8f5a' },
  steel: { wall: '#8ea2a6', glass: '#31424a', ww: .5, wh: .5, cw: 4, ch: 4, lit: .35, roof: '#7d8a8c', iri: true },
  parking: { wall: '#b3aea3', glass: '#1c2126', ww: 1, wh: .5, cw: 5, ch: 3, lit: 1, roof: '#77746e', dim: true },
  dorm: { wall: '#c7a57e', glass: '#31404c', ww: .4, wh: .5, cw: 3, ch: 3.2, lit: .55, roof: '#8d8172' },
  north: { wall: '#9a5638', glass: '#2e3c47', ww: .45, wh: .55, cw: 3, ch: 3.4, lit: .55, roof: '#6e625a' },
  apt: { wall: '#d6c6a6', glass: '#33414b', ww: .35, wh: .45, cw: 3.4, ch: 3, lit: .5, roof: '#7a5f4c' },
};

function windowTextures(s, rand) {
  const N = 8, P = 32, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N * P; return c; };
  const a = mk(), e = mk(), ca = a.getContext('2d'), ce = e.getContext('2d');
  ca.fillStyle = s.wall; ca.fillRect(0, 0, a.width, a.height); ce.fillStyle = '#000'; ce.fillRect(0, 0, e.width, e.height);
  const iri = ['#7fb0a8', '#9b8fc0', '#c9b27a', '#7fa0c4', '#a9c08f', '#c08fa6'];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (s.iri) { ca.fillStyle = iri[(x + y * 3 + (rand() * 2 | 0)) % iri.length]; ca.fillRect(x * P, y * P, P, P); ca.fillStyle = 'rgba(255,255,255,.12)'; ca.fillRect(x * P, y * P, P, 2); }
    else { ca.fillStyle = `rgba(0,0,0,${rand() * .05})`; ca.fillRect(x * P, y * P, P, P); }
    const w = P * s.ww, h = P * s.wh, ox = x * P + (P - w) / 2, oy = y * P + (P - h) * .45;
    ca.fillStyle = s.glass; ca.fillRect(ox, oy, w, h);
    ca.fillStyle = 'rgba(255,255,255,.10)'; ca.fillRect(ox, oy, w, h * .3);
    if (rand() < s.lit) { ce.fillStyle = s.dim ? '#3a3524' : rand() < .2 ? '#bcd3f0' : rand() < .5 ? '#ffd9a0' : '#ffbf73'; ce.fillRect(ox, oy, w, h); }
  }
  const tex = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  return [tex(a), tex(e)];
}

// ---------- the world ----------
const FLOOR = 0.1; // walking surface: the top of the paving layers

export function buildWorld(scene) {
  const rand = rng(1969); // UTD's founding year
  const world = { colliders: [], pits: [], labels: [], lampPos: [], nightMats: [], graph: null };
  const CELL = 40, grid = new Map();
  const cellKey = (ix, iz) => ix * 4096 + iz;
  function addCollider(minx, maxx, minz, maxz, y1, y0 = 0) {
    const c = { minx, maxx, minz, maxz, y0, y1 }; world.colliders.push(c);
    for (let ix = Math.floor(minx / CELL); ix <= Math.floor(maxx / CELL); ix++) for (let iz = Math.floor(minz / CELL); iz <= Math.floor(maxz / CELL); iz++) {
      const k = cellKey(ix, iz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
    }
  }
  const near = (x, z) => grid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) || [];

  // Feet height of the highest surface that can be stood on from height y.
  world.groundAt = (x, z, y) => {
    let g = FLOOR;
    for (const p of world.pits) if (x > p.minx && x < p.maxx && z > p.minz && z < p.maxz) { g = -0.32; break; }
    for (const c of near(x, z)) if (x >= c.minx && x <= c.maxx && z >= c.minz && z <= c.maxz && c.y1 <= y + 0.4 && c.y1 > g) g = c.y1;
    return g;
  };
  // Push a circle out of anything it cannot step onto. Mutates pos.
  world.collide = (pos, r) => {
    const seen = new Set();
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const list = grid.get(cellKey(Math.floor((pos.x + ox * r) / CELL), Math.floor((pos.z + oz * r) / CELL))); if (!list) continue;
      for (const c of list) {
        if (seen.has(c)) continue; seen.add(c);
        if (pos.y >= c.y1 - 0.4 || pos.y + 1.7 < c.y0) continue;
        const cx = Math.max(c.minx, Math.min(pos.x, c.maxx)), cz = Math.max(c.minz, Math.min(pos.z, c.maxz));
        let dx = pos.x - cx, dz = pos.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); pos.x = cx + dx / d * r; pos.z = cz + dz / d * r; }
        else { // centre is inside: leave by the nearest face
          const l = pos.x - c.minx, rr = c.maxx - pos.x, t = pos.z - c.minz, b = c.maxz - pos.z, m = Math.min(l, rr, t, b);
          if (m === l) pos.x = c.minx - r; else if (m === rr) pos.x = c.maxx + r; else if (m === t) pos.z = c.minz - r; else pos.z = c.maxz + r;
        }
      }
    }
    pos.x = Math.max(WORLD.minX + 5, Math.min(WORLD.maxX - 5, pos.x)); pos.z = Math.max(WORLD.minZ + 5, Math.min(WORLD.maxZ - 5, pos.z));
  };
  world.inside = (x, y, z) => { for (const c of near(x, z)) if (x > c.minx && x < c.maxx && z > c.minz && z < c.maxz && y < c.y1 && y > c.y0) return true; return false; };

  // ---- walkway graph ----
  const nodes = Object.entries(NODES).map(([id, [x, z]]) => ({ id, x, z, next: [] })), byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  const edges = EDGES.map(e => { const [a, b] = e.split(' ').map(k => byId[k]); a.next.push(b); b.next.push(a); return [a, b]; });
  world.graph = { nodes, edges };

  // ---- flat ground layers ----
  const flat = new Batch(), deco = new Batch();
  const GRASS = '#6d8c4c', LAWN = '#7aa052', WALK = '#c9c0ae', ROAD = '#55565c', LOT = '#626369';
  flat.rect(-33, 205, 22, 395, 0.03, LAWN); flat.rect(33, 205, 22, 395, 0.03, LAWN);
  for (const [x, z, w, d] of [[-150, -262, 30, 40], [150, 60, 60, 60], [-10, -480, 0, 0]]) if (w) flat.rect(x, z, w, d, 0.03, LAWN);
  for (const [x, z, w, d] of ROADS) flat.rect(x, z, w, d, 0.06, ROAD);
  for (const [x, z, w, d] of ROADS) { // centre dashes
    if (w > d) for (let k = x - w / 2 + 6; k < x + w / 2; k += 12) flat.rect(k, z, 4, 0.25, 0.09, '#d9cf9a');
    else if (w > 8) for (let k = z - d / 2 + 6; k < z + d / 2; k += 12) flat.rect(x, k, 0.25, 4, 0.09, '#d9cf9a');
  }
  flat.disc(CIRCLE.x, CIRCLE.z, CIRCLE.r, 0.07, ROAD, 40); flat.disc(CIRCLE.x, CIRCLE.z, CIRCLE.inner, 0.1, LAWN, 32);
  for (const [x, z, w, d] of LOTS) {
    flat.rect(x, z, w, d, 0.04, LOT);
    const rows = Math.max(1, Math.round(d / 17));
    for (let r = 0; r < rows; r++) { const zz = z - d / 2 + (r + .5) * d / rows; flat.rect(x, zz, w - 6, 0.2, 0.07, '#c9c9c4'); for (let k = x - w / 2 + 4; k < x + w / 2 - 3; k += 2.8) flat.rect(k, zz, 0.14, 10, 0.07, '#c9c9c4'); }
    // parked cars
    for (let r = 0; r < rows; r++) for (let k = x - w / 2 + 5.4; k < x + w / 2 - 4; k += 2.8) for (const s of [-1, 1]) if (rand() < .55) {
      const zz = z - d / 2 + (r + .5) * d / rows + s * 2.9, col = ['#c8c8c8', '#2c2f36', '#8d2f2a', '#3a5a86', '#e7e4dc', '#55595f', '#1f3d2d'][rand() * 7 | 0];
      deco.box(k, 0.25, zz, 1.8, 0.75, 4.2, col); deco.box(k, 1.0, zz + .2 * s, 1.6, 0.55, 2.2, '#27313a', col);
    }
  }
  for (const [x, z, w, d, c] of PLAZAS) flat.rect(x, z, w, d, 0.085, c);
  for (const [a, b] of edges) flat.strip(a.x, a.z, b.x, b.z, 4.4, 0.1, WALK);
  for (const [x, z, w, d, kind] of FIELDS) {
    if (kind === 'soccer') { flat.rect(x, z, w, d, 0.03, '#5f9a4a'); for (let k = 0; k < 6; k++) flat.rect(x, z - d / 2 + (k + .5) * d / 6, w, d / 12, 0.035, '#69a653'); flat.rect(x, z, w - 4, 0.3, 0.05, '#f3f3ee'); flat.rect(x, z - d / 2 + 2, w - 4, 0.3, 0.05, '#f3f3ee'); flat.rect(x, z + d / 2 - 2, w - 4, 0.3, 0.05, '#f3f3ee'); flat.rect(x - w / 2 + 2, z, 0.3, d - 4, 0.05, '#f3f3ee'); flat.rect(x + w / 2 - 2, z, 0.3, d - 4, 0.05, '#f3f3ee');
      for (const s of [-1, 1]) { deco.box(x - 3.6, 0, z + s * (d / 2 - 2), 0.15, 2.4, 0.15, '#fff'); deco.box(x + 3.6, 0, z + s * (d / 2 - 2), 0.15, 2.4, 0.15, '#fff'); deco.box(x, 2.4, z + s * (d / 2 - 2), 7.4, 0.15, 0.15, '#fff'); } }
    else if (kind === 'baseball') { flat.rect(x, z, w, d, 0.03, '#5f9a4a'); flat.disc(x - w * .25, z + d * .25, w * .3, 0.04, '#b98a5c', 24); flat.rect(x - w * .25, z + d * .25, w * .22, w * .22, 0.05, '#5f9a4a'); deco.box(x - w / 2 + 1, 0, z + d / 2 - 1, 14, 5, 0.3, '#4a4f55'); }
    else if (kind === 'tennis') { flat.rect(x, z, w, d, 0.03, '#2f6f5e'); flat.rect(x, z, w * .6, d * .82, 0.045, '#e87500'); flat.rect(x, z, w * .6, 0.2, 0.06, '#fff'); flat.rect(x, z, 0.2, d * .82, 0.06, '#fff'); deco.box(x, 0, z, w * .64, 1, 0.08, '#e9e9e9'); }
    else { flat.rect(x, z, w, d, 0.03, '#dcc89a'); deco.box(x, 0, z, 0.1, 2.3, d * .7, '#f1f1f1'); }
  }
  // Mall pools
  const water = [];
  for (const [x, z, w, d] of POOLS) {
    flat.rect(x, z, w + 1.6, d + 1.6, 0.12, '#b7ae9c');
    world.pits.push({ minx: x - w / 2, maxx: x + w / 2, minz: z - d / 2, maxz: z + d / 2 }); water.push([x, z, w, d, 0]);
  }
  for (const [x, z, r] of PONDS) {
    flat.disc(x, z, r + 1, 0.12, '#b7ae9c', 24); world.pits.push({ minx: x - r * .7, maxx: x + r * .7, minz: z - r * .7, maxz: z + r * .7 }); water.push([x, z, r, 0, 1]);
    deco.box(x, 0, z, 0.8, 1.4, 0.8, '#a8a092'); addCollider(x - .4, x + .4, z - .4, z + .4, 1.4);
  }

  // ---- buildings ----
  const walls = {}; // style -> {p,n,u,i}
  const wallSide = (st, a, b, h, nx, nz, uo, vo) => {
    const w = walls[st] ||= { p: [], n: [], u: [], i: [] }, s = STYLES[st], o = w.p.length / 3, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const cols = Math.max(1, Math.round(len / s.cw)), rows = Math.max(1, Math.round(h / s.ch));
    w.p.push(a[0], 0, a[1], b[0], 0, b[1], b[0], h, b[1], a[0], h, a[1]);
    for (let k = 0; k < 4; k++) w.n.push(nx, 0, nz);
    w.u.push(uo, vo, uo + cols / 8, vo, uo + cols / 8, vo + rows / 8, uo, vo + rows / 8);
    w.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  for (const [code, name, x, z, w, d, h, st] of BUILDINGS) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, s = STYLES[st], uo = (rand() * 8 | 0) / 8, vo = (rand() * 8 | 0) / 8;
    wallSide(st, [x0, z1], [x1, z1], h, 0, 1, uo, vo); wallSide(st, [x1, z0], [x0, z0], h, 0, -1, uo + .25, vo);
    wallSide(st, [x1, z1], [x1, z0], h, 1, 0, uo + .5, vo); wallSide(st, [x0, z0], [x0, z1], h, -1, 0, uo + .75, vo);
    deco.box(x, h, z, w + 0.8, 0.5, d + 0.8, s.roof);
    if (st !== 'parking') { deco.box(x, 0, z, w + 0.5, 0.7, d + 0.5, '#6f675c'); const dw = Math.min(9, w * .18); deco.box(x, 0, z1 + 0.2, dw, 3.1, 0.5, '#20303a'); deco.box(x, 3.1, z1 + 1.2, dw + 3, 0.3, 3, s.roof); }
    if (st === 'apt') { deco.box(x, h + .5, z, w * .96, 0.9, d * .7, s.roof); deco.box(x, h + 1.4, z, w * .92, 0.7, d * .36, s.roof); }
    else if (st !== 'parking' && w > 40) { const n = 1 + (rand() * 3 | 0); for (let k = 0; k < n; k++) deco.box(x + (rand() - .5) * w * .6, h + .5, z + (rand() - .5) * d * .6, 5 + rand() * 6, 1.6 + rand() * 1.5, 4 + rand() * 5, '#9c9a94'); }
    else if (st === 'parking') for (let k = 0; k < 14; k++) deco.box(x - w / 2 + 6 + (k % 7) * (w - 12) / 6, h + .5, z + (k < 7 ? -1 : 1) * d * .25, 1.8, 1.3, 4.2, ['#c8c8c8', '#2c2f36', '#8d2f2a', '#3a5a86'][k % 4]);
    addCollider(x0, x1, z0, z1, h + 0.5);
    if (code) world.labels.push({ code, name, x, z, h });
    world.labels.named ||= []; world.labels.named.push({ name, x, z, w, d });
  }
  // Landmark massing on top of the generic boxes
  deco.box(0, 20.5, -75, 88, 5, 78, '#cfc7b8', '#9a958a');                                   // McDermott's overhanging top floors
  deco.box(85, 18.5, -175, 60, 5, 40, '#f0ede6', '#b9b5ab'); deco.box(40, 0, -138, 30, 9, 4, '#e87500'); // ATEC upper volume + orange entry wall
  deco.box(165, 12.5, -45, 40, 4, 50, '#f4f1ea', '#b9b5ab'); deco.box(124, 5, -45, 6, 0.4, 60, '#e9e6df'); // Student Union clerestory + canopy
  for (const zz of [-70, -45, -20]) deco.box(122, 0, zz, 0.4, 5, 0.4, '#d8d5cd');
  deco.box(-80, 20.5, -440, 124, 0.6, 64, '#7d8a8c');
  deco.box(300, 18.5, 262, 50, 6, 60, '#7f9aa8', '#8a9094');                                   // JSOM atrium

  // The Plinth: a raised lawn terrace with steps on its south and west edges
  { const { x, z, w, d, h } = PLINTH, C = '#d6cebd';
    deco.box(x, 0, z, w, h, d, C, '#cfc6b4'); addCollider(x - w / 2, x + w / 2, z - d / 2, z + d / 2, h);
    flat.rect(x, z, w - 14, d - 14, h + 0.02, LAWN);
    for (let k = 1; k <= 3; k++) { const hh = h - k * 0.3, off = k * 0.9;
      deco.box(x, 0, z + d / 2 + off - .45, w, hh, 0.9, C); addCollider(x - w / 2, x + w / 2, z + d / 2 + off - .9, z + d / 2 + off, hh);
      deco.box(x - w / 2 - off + .45, 0, z, 0.9, hh, d, C); addCollider(x - w / 2 - off, x - w / 2 - off + .9, z - d / 2, z + d / 2, hh); }
    for (const [bx, bz] of [[-16, -12], [16, -12], [-16, 12], [16, 12]]) { deco.box(x + bx, h, z + bz, 5, 0.45, 1.2, '#a89f8f'); }
    deco.box(x, h, z - d / 2 + 3, 30, 0.5, 2.4, '#bdb4a2'); // stage edge
  }
  // Trellis
  { const { x, z, w, d } = TRELLIS;
    for (let ix = 0; ix < 5; ix++) for (let iz = 0; iz < 3; iz++) { const px = x - w / 2 + ix * w / 4, pz = z - d / 2 + iz * d / 2; deco.box(px, 0, pz, 0.35, 4.4, 0.35, '#e9e6df'); addCollider(px - .2, px + .2, pz - .2, pz + .2, 4.4); }
    for (let iz = 0; iz < 3; iz++) deco.box(x, 4.4, z - d / 2 + iz * d / 2, w + 2, 0.3, 0.3, '#e9e6df');
    for (let k = 0; k <= 22; k++) deco.box(x - w / 2 + k * w / 22, 4.7, z, 0.14, 0.22, d + 2, '#f3f1ec');
  }
  // Chess Plaza
  { const { x, z, size } = CHESS, s = size / 8;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) flat.rect(x - size / 2 + (i + .5) * s, z - size / 2 + (j + .5) * s, s, s, 0.12, (i + j) % 2 ? '#3d3a36' : '#ece6d8');
    const piece = (i, j, c, tall) => { const px = x - size / 2 + (i + .5) * s, pz = z - size / 2 + (j + .5) * s; deco.box(px, 0.05, pz, .7, .15, .7, c); deco.box(px, .2, pz, .42, tall, .42, c); deco.box(px, .2 + tall, pz, .6, .3, .6, c); };
    for (const [i, j, t] of [[0, 0, 1], [4, 0, 1.4], [3, 0, 1.3], [2, 1, .7], [5, 1, .7], [6, 2, .9], [1, 2, .7]]) piece(i, j, '#f1ede4', t);
    for (const [i, j, t] of [[7, 7, 1], [4, 7, 1.4], [3, 7, 1.3], [2, 6, .7], [5, 5, .7], [1, 5, .9], [6, 6, .7]]) piece(i, j, '#2a2826', t);
  }
  // Benches and planters down the Mall
  for (let zz = 60; zz < 390; zz += 30) for (const sx of [-21, 21]) { deco.box(sx, 0, zz, 0.6, 0.45, 2.2, '#8a7a66'); }
  // Entrance monuments
  deco.box(0, 0, 846, 16, 2.2, 1.4, '#e87500', '#c96500'); addCollider(-8, 8, 845.3, 846.7, 2.2);
  deco.box(0, 0, 846, 18, 0.5, 2.4, '#cfc6b4');

  // Richardson beyond the campus edge: low filler blocks, never reachable
  for (let k = 0; k < 420; k++) {
    const side = k % 4, t = rand() * 2 - 1, far = 60 + rand() * 420;
    const x = side === 0 ? WORLD.minX - far : side === 1 ? WORLD.maxX + far : t * 1300, z = side === 2 ? WORLD.minZ - far : side === 3 ? WORLD.maxZ + far : 100 + t * 1300;
    const h = rand() < .06 ? 14 + rand() * 30 : 4 + rand() * 5, w = 10 + rand() * 14;
    deco.box(x, 0, z, w, h, 10 + rand() * 12, ['#cdbfa5', '#b9a98f', '#a8b0b5', '#c4b8a8'][k % 4], '#7d6a5a');
  }

  const groundG = new THREE.PlaneGeometry(5600, 5600, 56, 56); groundG.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundG, new THREE.MeshLambertMaterial({ color: GRASS, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 })); ground.position.set(0, 0, 100); ground.receiveShadow = true; scene.add(ground);
  const flatMesh = flat.mesh(new THREE.MeshLambertMaterial({ vertexColors: true })); flatMesh.receiveShadow = true; scene.add(flatMesh);
  const decoMesh = deco.mesh(new THREE.MeshLambertMaterial({ vertexColors: true })); decoMesh.castShadow = decoMesh.receiveShadow = true; scene.add(decoMesh);
  for (const st in walls) {
    const w = walls[st], g = new THREE.BufferGeometry(), [map, emissiveMap] = windowTextures(STYLES[st], rand);
    g.setAttribute('position', new THREE.Float32BufferAttribute(w.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(w.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(w.u, 2)); g.setIndex(w.i);
    const mat = new THREE.MeshLambertMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0 });
    world.nightMats.push(mat); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m);
  }

  // ---- water ----
  const waterMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, sky: { value: new THREE.Color('#6fa8dc') }, deep: { value: new THREE.Color('#1d4a5c') } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }',
    fragmentShader: `uniform float t; uniform vec3 sky, deep; varying vec3 w;
      void main(){ float a = sin(w.x*1.7+t*1.3)+sin(w.z*2.3-t*1.1)+sin((w.x+w.z)*1.1+t*.7); float f = .5+.5*sin(a*1.6);
        vec3 c = mix(deep, sky, .4+.3*f); c += smoothstep(.95,1.,f)*.14; gl_FragColor = vec4(c, .93);
        #include <colorspace_fragment>
      }`, transparent: true,
  });
  for (const [x, z, a, b, round] of water) {
    const m = new THREE.Mesh(round ? new THREE.CircleGeometry(a, 24) : new THREE.PlaneGeometry(a, b), waterMat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.15, z); scene.add(m);
  }
  world.waterMat = waterMat;

  // ---- sculptures ----
  const steel = new THREE.MeshLambertMaterial({ color: '#4a3a34' });
  const jack = new THREE.Group(); // Love Jack: three crossed I-beams
  for (const r of [[0, 0, 0], [0, 0, Math.PI / 2], [Math.PI / 2, 0, 0]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6.4, 0.5), steel); b.rotation.set(...r); b.castShadow = true; jack.add(b); }
  jack.rotation.set(0.62, 0.4, 0.78); jack.position.set(LOVEJACK.x, 2.5, LOVEJACK.z); scene.add(jack);
  addCollider(LOVEJACK.x - .7, LOVEJACK.x + .7, LOVEJACK.z - .7, LOVEJACK.z + .7, 5);
  [['#e87500', -3.2, 0, 1.7], ['#154734', 0, 1.2, 2.0], ['#f2efe8', 3.4, -0.4, 1.5]].forEach(([c, ox, oz, r], k) => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
    m.position.set(ROCKS.x + ox, r * .62, ROCKS.z + oz); m.rotation.set(k, k * 2.1, k * .7); m.scale.y = .8; m.castShadow = true; scene.add(m);
    addCollider(ROCKS.x + ox - r * .7, ROCKS.x + ox + r * .7, ROCKS.z + oz - r * .7, ROCKS.z + oz + r * .7, r * 1.25);
  });
  const sign = (text, x, y, z, w, h, ry, bg = '#e87500') => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.font = `600 ${c.height * .5}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, c.height * .54);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .25 }));
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
  };
  sign('THE UNIVERSITY OF TEXAS AT DALLAS', 0, 1.2, 846.72, 15.4, 1.6, 0); sign('THE UNIVERSITY OF TEXAS AT DALLAS', 0, 1.2, 845.28, 15.4, 1.6, Math.PI);
  sign('ATEC', 40, 5.5, -135.95, 12, 4, 0);

  // ---- trees ----
  const blockers = [];
  for (const [, , x, z, w, d] of BUILDINGS) blockers.push([x, z, w + 10, d + 10]);
  for (const a of [ROADS, LOTS, FIELDS, POOLS, PLAZAS]) for (const [x, z, w, d] of a) blockers.push([x, z, w + 5, d + 5]);
  blockers.push([PLINTH.x, PLINTH.z, PLINTH.w + 8, PLINTH.d + 8], [CIRCLE.x, CIRCLE.z, 66, 66], [ROCKS.x, ROCKS.z, 20, 14]);
  const blocked = (x, z) => {
    for (const [bx, bz, w, d] of blockers) if (Math.abs(x - bx) < w / 2 && Math.abs(z - bz) < d / 2) return true;
    for (const [a, b] of edges) { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); if (Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < 5) return true; }
    return false;
  };
  const trees = [];
  for (let z = 46; z < 398; z += 10.5) if (![120, 210, 300].some(c => Math.abs(z - c) < 4.5)) for (const sx of [-13.5, 13.5]) trees.push([sx, z, 1]);          // magnolia allée
  for (let z = 540; z < 840; z += 15) for (const sx of [0, -30, 30]) trees.push([sx, z + (sx ? 7 : 0), 0]); // University Parkway oaks
  for (let k = 0; k < 8; k++) trees.push([CIRCLE.x + Math.cos(k * .785) * 9, CIRCLE.z + Math.sin(k * .785) * 9, 1]);
  for (let k = 0; k < 2600 && trees.length < 1150; k++) {
    const x = -690 + rand() * 1380, z = -530 + rand() * 1390; if (blocked(x, z)) continue;
    trees.push([x, z, rand() < .18 ? 1 : rand() < .25 ? 2 : 0]);
  }
  for (const [rx, rz, rw, rd] of ROADS.slice(0, 5)) { const n = Math.max(rw, rd) / 22 | 0; for (let k = 0; k < n; k++) { const t = (k + .5) / n - .5, s = k % 2 ? 1 : -1; const x = rw > rd ? rx + t * rw : rx + s * (rw / 2 + 7), z = rw > rd ? rz + s * (rd / 2 + 7) : rz + t * rd; if (!blocked(x, z)) trees.push([x, z, 0]); } }
  const trunkG = new THREE.CylinderGeometry(0.16, 0.3, 1, 6), canG = new THREE.IcosahedronGeometry(1, 1);
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: '#5b4636' }), trees.length);
  const canopy = new THREE.InstancedMesh(canG, new THREE.MeshLambertMaterial({ flatShading: true }), trees.length * 2);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  trees.forEach(([x, z, kind], k) => {
    const th = kind === 1 ? 2.2 + rand() : kind === 2 ? 1.6 + rand() : 3 + rand() * 1.6, r = kind === 1 ? 2.3 + rand() * .6 : kind === 2 ? 2 + rand() : 4 + rand() * 2.2;
    M.compose(V.set(x, th / 2, z), Q.identity(), S.set(1, th, 1)); trunks.setMatrixAt(k, M);
    Q.setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
    const hy = kind === 1 ? r * 1.5 : r * .78;
    M.compose(V.set(x, th + hy * .75, z), Q, S.set(r, hy, r)); canopy.setMatrixAt(k * 2, M);
    M.compose(V.set(x + (rand() - .5) * r, th + hy * (kind === 1 ? 1.5 : 1.25), z + (rand() - .5) * r), Q, S.set(r * .62, hy * .6, r * .62)); canopy.setMatrixAt(k * 2 + 1, M);
    const base = kind === 1 ? [0.30, 0.55, 0.20] : kind === 2 ? [0.2, 0.5, 0.38] : [0.27, 0.45, 0.27];
    C.setHSL(base[0] + (rand() - .5) * .05, base[1] + (rand() - .5) * .1, base[2] + (rand() - .5) * .07); canopy.setColorAt(k * 2, C);
    C.offsetHSL(0, 0, .04); canopy.setColorAt(k * 2 + 1, C);
    addCollider(x - .3, x + .3, z - .3, z + .3, 20);
  });
  trunks.castShadow = canopy.castShadow = true; canopy.receiveShadow = true; scene.add(trunks, canopy);
  world.treeCount = trees.length;

  // ---- lamps ----
  const lamps = [];
  for (const [a, b] of edges) { const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(l / 34)); for (let k = 0; k < n; k++) { const t = (k + .5) / n, s = k % 2 ? 1 : -1; lamps.push([a.x + (b.x - a.x) * t - (b.z - a.z) / l * 3.1 * s, a.z + (b.z - a.z) * t + (b.x - a.x) / l * 3.1 * s]); } }
  for (let z = 50; z < 400; z += 35) lamps.push([-22.5, z], [22.5, z + 17]);
  for (const [x, z, w, d] of LOTS) for (let ix = 0; ix < Math.round(w / 45); ix++) for (let iz = 0; iz < Math.round(d / 45); iz++) lamps.push([x - w / 2 + (ix + .5) * w / Math.round(w / 45), z - d / 2 + (iz + .5) * d / Math.round(d / 45)]);
  const usable = lamps.filter(([x, z]) => !world.inside(x, 1, z));
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 5), new THREE.MeshLambertMaterial({ color: '#2b2d33' }), usable.length);
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff1cf' });
  const bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.3, 0.42), bulbMat, usable.length);
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,150,1)'); r.addColorStop(.35, 'rgba(255,190,110,.42)'); r.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false });
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(pg, poolMat, usable.length);
  const haloPos = [];
  usable.forEach(([x, z], k) => {
    M.compose(V.set(x, 2.1, z), Q.identity(), S.set(1, 1, 1)); posts.setMatrixAt(k, M);
    M.compose(V.set(x, 4.3, z), Q, S); bulbs.setMatrixAt(k, M);
    M.compose(V.set(x, 0.2, z), Q, S.set(17, 1, 17)); pools.setMatrixAt(k, M);
    haloPos.push(x, 4.3, z); world.lampPos.push([x, z]);
  });
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
  const haloMat = new THREE.PointsMaterial({ map: glowTex, size: 5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, sizeAttenuation: true, fog: false });
  const halos = new THREE.Points(hg, haloMat);
  pools.renderOrder = 2; halos.renderOrder = 3; halos.frustumCulled = false;
  scene.add(posts, bulbs, pools, halos);

  // ---- building code labels ----
  const labelGroup = new THREE.Group(); scene.add(labelGroup); world.labelGroup = labelGroup;
  for (const l of world.labels) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.font = '300 34px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,.92)'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8;
    g.fillText(l.code.split('').join(' '), 128, 34);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: true }));
    s.scale.set(28, 7, 1); s.position.set(l.x, l.h + 8, l.z); labelGroup.add(s);
  }

  world.update = (time, night, sky) => {
    waterMat.uniforms.t.value = time; waterMat.uniforms.sky.value.copy(sky).multiplyScalar(.9 + night * .1);
    waterMat.uniforms.deep.value.set(night > .5 ? '#0c1c33' : '#1d4a5c');
    for (const m of world.nightMats) m.emissiveIntensity = night * 1.25;
    poolMat.opacity = night * .5; haloMat.opacity = night * .95; bulbMat.color.setScalar(.35 + night * .65).multiply(new THREE.Color('#fff1cf'));
  };

  // ---- named place lookup ----
  world.areaAt = (x, z) => {
    for (const b of world.labels.named) if (Math.abs(x - b.x) < b.w / 2 + 7 && Math.abs(z - b.z) < b.d / 2 + 7) { for (const a of AREAS.slice(9)) if (Math.abs(x - a[2]) < a[4] / 2 && Math.abs(z - a[3]) < a[5] / 2) return [b.name, a[0]]; return [b.name, 'UT Dallas']; }
    for (const a of AREAS) if (Math.abs(x - a[2]) < a[4] / 2 && Math.abs(z - a[3]) < a[5] / 2) return [a[0], a[1]];
    for (const [rx, rz, rw, rd, name] of ROADS) if (Math.abs(x - rx) < rw / 2 + 6 && Math.abs(z - rz) < rd / 2 + 6) return [name, 'Richardson, TX'];
    return [z > 430 ? 'South Campus' : z < -150 ? 'North Campus' : x < -160 ? 'West Campus' : x > 220 ? 'East Campus' : 'Central Campus', 'UT Dallas'];
  };

  // ---- 2D map, one pixel per metre ----
  world.drawMap = () => {
    const c = document.createElement('canvas'), W = WORLD.maxX - WORLD.minX, H = WORLD.maxZ - WORLD.minZ; c.width = W; c.height = H;
    const g = c.getContext('2d'); g.translate(-WORLD.minX, -WORLD.minZ);
    const R = (x, z, w, d, col) => { g.fillStyle = col; g.fillRect(x - w / 2, z - d / 2, w, d); };
    R(0, 100, W, H, '#dcc892');
    R(0, 170, 1380, 1410, '#d3c688');
    for (const [x, z, w, d, k] of FIELDS) R(x, z, w, d, k === 'tennis' ? '#7fae8e' : '#8fb866');
    R(-33, 205, 22, 395, '#9dbf6c'); R(33, 205, 22, 395, '#9dbf6c');
    for (const [x, z, w, d] of LOTS) R(x, z, w, d, '#c9c3b3');
    for (const [x, z, w, d] of ROADS) R(x, z, w, d, '#a39f98');
    g.fillStyle = '#a39f98'; g.beginPath(); g.arc(CIRCLE.x, CIRCLE.z, CIRCLE.r, 0, 7); g.fill(); g.fillStyle = '#9dbf6c'; g.beginPath(); g.arc(CIRCLE.x, CIRCLE.z, CIRCLE.inner, 0, 7); g.fill();
    for (const [x, z, w, d] of PLAZAS) R(x, z, w, d, '#efe6cf');
    g.strokeStyle = '#f4ecd8'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); for (const [a, b] of edges) { g.moveTo(a.x, a.z); g.lineTo(b.x, b.z); } g.stroke();
    g.fillStyle = 'rgba(86,128,70,.5)'; for (let k = 0; k < trees.length; k += 1) { g.beginPath(); g.arc(trees[k][0], trees[k][1], 3, 0, 7); g.fill(); }
    R(PLINTH.x, PLINTH.z, PLINTH.w, PLINTH.d, '#b9d08a');
    for (const [x, z, w, d] of POOLS) R(x, z, w, d, '#6fa9c9');
    for (const [x, z, r] of PONDS) { g.fillStyle = '#6fa9c9'; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); }
    for (const [, , x, z, w, d] of BUILDINGS) { R(x, z, w, d, '#c4925c'); g.strokeStyle = '#8e6235'; g.lineWidth = 1.5; g.strokeRect(x - w / 2, z - d / 2, w, d); }
    R(CHESS.x, CHESS.z, CHESS.size, CHESS.size, '#555');
    g.fillStyle = '#5a3d1e'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const l of world.labels) { g.font = `600 ${l.code.length > 4 ? 11 : 14}px Inter, system-ui, sans-serif`; g.fillText(l.code, l.x, l.z); }
    return c;
  };
  return world;
}
