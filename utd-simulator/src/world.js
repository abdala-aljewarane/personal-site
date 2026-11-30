import * as THREE from '../vendor/three.module.min.js';
import { facade, groundDetail, leaves, bark, BAYS } from './textures.js';

export function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export const toPts = f => { const p = []; for (let k = 0; k < f.length; k += 2) p.push([f[k], f[k + 1]]); return p; };
export const ringArea = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
export const centroid = p => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
export const inRing = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
// Triangles of a polygon with holes, each wound to face up (+y) when laid on the ground.
export function triangulate(rings) {
  const v = rings.map(r => r.map(q => new THREE.Vector2(q[0], q[1]))), all = rings.flat(), out = [];
  let faces; try { faces = THREE.ShapeUtils.triangulateShape(v[0], v.slice(1)); } catch { return out; }
  for (const [i, j, k] of faces) { const a = all[i], b = all[j], c = all[k]; if (!a || !b || !c) continue; const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(cr) < 1e-6) continue; out.push(cr < 0 ? [a, b, c] : [a, c, b]); }
  return out;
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
  tri(a, b, c, color, n) { // n optional; otherwise computed from the winding
    const o = this.p.length / 3; this.col.set(color);
    let nx, ny, nz;
    if (n) [nx, ny, nz] = n; else { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; }
    for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.c.push(this.col.r, this.col.g, this.col.b); this.n.push(nx, ny, nz); }
    this.i.push(o, o + 1, o + 2);
  }
  poly(rings, y, color) { // flat polygon with holes, facing up
    for (const [a, b, c] of triangulate(rings)) this.tri([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], color, [0, 1, 0]);
  }
  line(pts, w, y, color) { for (let k = 0; k + 1 < pts.length; k++) this.strip(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], w, y, color); }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    const uv = new Float32Array(this.p.length / 3 * 2); // planar world-space UVs, 5 m per texture tile
    for (let k = 0, j = 0; k < this.p.length; k += 3, j += 2) { const nx = Math.abs(this.n[k]), ny = Math.abs(this.n[k + 1]), nz = Math.abs(this.n[k + 2]);
      if (ny >= nx && ny >= nz) { uv[j] = this.p[k] / 5; uv[j + 1] = this.p[k + 2] / 5; } else if (nx >= nz) { uv[j] = this.p[k + 2] / 5; uv[j + 1] = this.p[k + 1] / 5; } else { uv[j] = this.p[k] / 5; uv[j + 1] = this.p[k + 1] / 5; } }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(this.i);
    return new THREE.Mesh(g, mat);
  }
}

// ---------- window textures ----------
const STYLES = {
  brick: { mat: 'brick', wall: '#a67c5b', glass: '#2b3843', ww: .55, wh: .52, cw: 4, ch: 3.8, lit: .4, roof: '#8f8474' },
  concrete: { mat: 'concrete', wall: '#c9c1b2', glass: '#2c3a45', ww: .8, wh: .42, cw: 4, ch: 3.8, lit: .4, roof: '#9a958a' },
  glass: { mat: 'curtain', wall: '#5f7a88', glass: '#3a5d73', glassTop: '#a8c6dc', frame: '#5d6973', ww: 1, wh: 1, cw: 3, ch: 3.8, lit: .5, roof: '#8a9094' },
  white: { mat: 'panel', wall: '#e8e4da', glass: '#304556', ww: .62, wh: .62, cw: 4, ch: 4, lit: .55, roof: '#b9b5ab', frame: '#8b8f93' },
  green: { mat: 'metal', wall: '#b5653a', glass: '#2f4a43', ww: .5, wh: .7, cw: 3, ch: 3.8, lit: .45, roof: '#6f8f5a' },
  steel: { mat: 'metal', wall: '#8ea2a6', glass: '#31424a', ww: .5, wh: .5, cw: 4, ch: 4, lit: .35, roof: '#7d8a8c', iri: true },
  parking: { mat: 'concrete', wall: '#b3aea3', glass: '#16191d', glassTop: '#16191d', frame: '#9a958c', ww: 1, wh: .5, cw: 5, ch: 3, lit: 1, roof: '#77746e', dim: true },
  dorm: { mat: 'panel', wall: '#cdb08b', glass: '#2f3e4a', ww: .42, wh: .52, cw: 3, ch: 3.2, lit: .55, roof: '#8d8172', frame: '#e8e2d6' },
  north: { mat: 'brick', wall: '#93533a', glass: '#2c3a45', ww: .45, wh: .55, cw: 3, ch: 3.4, lit: .55, roof: '#6e625a', frame: '#e8e2d6' },
  house1: { mat: 'brick', wall: '#a8805f', glass: '#2d3943', ww: .34, wh: .44, cw: 3.4, ch: 2.9, lit: .5, roof: '#6b5a4c', frame: '#efe9dd' },
  house2: { mat: 'panel', wall: '#d2c5aa', glass: '#2d3943', ww: .34, wh: .44, cw: 3.4, ch: 2.9, lit: .5, roof: '#5d5753', frame: '#efe9dd' },
  house3: { mat: 'brick', wall: '#9c6c5c', glass: '#2d3943', ww: .34, wh: .44, cw: 3.4, ch: 2.9, lit: .5, roof: '#74604f', frame: '#efe9dd' },
  esports: { mat: 'panel', wall: '#24252d', glass: '#2b2140', glassTop: '#3a2d58', frame: '#141418', ww: .92, wh: .8, cw: 3, ch: 4, lit: .95, roof: '#2a2a30', pal: ['#9b5cff', '#ff7a1a', '#38d6ff', '#ff4fb0'], day: .55 },
  ssc: { mat: 'panel', wall: '#eeede8', glass: '#456a80', glassTop: '#a9c7da', frame: '#c9ccd0', ww: .86, wh: .8, cw: 3.2, ch: 4.4, lit: .6, roof: '#b9b5ab' },
  apt: { mat: 'panel', wall: '#d8c9aa', glass: '#31404b', ww: .36, wh: .46, cw: 3.4, ch: 3, lit: .5, roof: '#7a5f4c', frame: '#efe9dd' },
};


// ---------- the world ----------
const FLOOR = 0.1; // walking surface: the top of the paving layers
const CODES = [[/Arts & Technology/, 'ATC'], [/Jindal/, 'JSOM'], [/Computer Science West/, 'ECSW'], [/Davidson Building/, 'JSOM II'], [/Athenaeum/, 'ATH']];
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

function styleOf(b, c, area) {
  if (b.s && STYLES[b.s]) return b.s;
  const n = b.n || '', k = b.k, h = hash(c[0], c[1]);
  if (/Parking Structure/.test(n) || (k === 'garage' && area > 1500)) return 'parking';
  if (/Natural Science and Engineering/.test(n)) return 'steel';
  if (/Student Services Building$/.test(n)) return 'green';
  if (/Jindal|Science West|Bioengineering|Science Learning|Sciences Building|Addition|Davidson Building|Synergy|Waterview|Lennox/.test(n)) return 'glass';
  if (/Arts & Technology|Student Union|Athenaeum|Alumni|Visitor|Dining|Activity|Recreation|LANding/.test(n)) return 'white';
  if (/Northside/.test(n)) return h < .5 ? 'north' : 'dorm';
  if (k === 'dormitory') return 'dorm';
  if (k === 'apartments' || k === 'terrace' || k === 'residential') return 'apt';
  if (k === 'house' || k === 'detached' || k === 'garage' || k === 'shed') return 'house' + (1 + (h * 3 | 0));
  if (k === 'university') return h < .7 ? 'brick' : 'concrete';
  if (k === 'church') return 'brick';
  return h < .4 ? 'glass' : h < .75 ? 'concrete' : 'white';
}

export async function loadCampus() { const r = await fetch('data/campus.json'); if (!r.ok) throw new Error('campus data missing'); return r.json(); }

export function buildWorld(scene, D) {
  const rand = rng(1969); // UTD's founding year
  const [minX, maxX, minZ, maxZ] = D.bounds;
  const world = { bounds: { minX, maxX, minZ, maxZ }, colliders: [], pits: [], labels: [], named: [], nightMats: [] };
  const campusRing = toPts(D.campus || []);
  world.onCampus = (x, z) => !campusRing.length || inRing(x, z, campusRing);

  // ---- collision: polygons in a uniform grid ----
  const CELL = 40, grid = new Map(), key = (ix, iz) => ix * 8192 + iz;
  function addCollider(rings, y1, name, y0 = 0) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (const q of rings[0]) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }
    const col = { rings, minx: a, maxx: b, minz: c, maxz: d, y1, y0, name }; world.colliders.push(col);
    for (let ix = Math.floor(a / CELL); ix <= Math.floor(b / CELL); ix++) for (let iz = Math.floor(c / CELL); iz <= Math.floor(d / CELL); iz++) { const k = key(ix, iz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(col); }
    return col;
  }
  const addBox = (x, z, hw, hd, y1) => addCollider([[[x - hw, z - hd], [x + hw, z - hd], [x + hw, z + hd], [x - hw, z + hd]]], y1);
  const near = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || [];
  const within = (c, x, z) => { if (x < c.minx || x > c.maxx || z < c.minz || z > c.maxz) return false; let s = false; for (const r of c.rings) if (inRing(x, z, r)) s = !s; return s; };
  // nearest point on the collider's outline; returns squared distance and writes the point to np
  const np = [0, 0];
  const nearest = (c, x, z) => { let best = Infinity; for (const r of c.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ax = r[j][0], az = r[j][1], dx = r[i][0] - ax, dz = r[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + dx * t, pz = az + dz * t, d = (x - px) ** 2 + (z - pz) ** 2; if (d < best) { best = d; np[0] = px; np[1] = pz; } } return best; };

  world.groundAt = (x, z, y) => {
    let g = FLOOR;
    for (const p of world.pits) if (x > p.minx && x < p.maxx && z > p.minz && z < p.maxz && inRing(x, z, p.ring)) { g = -0.32; break; }
    for (const c of near(x, z)) if (c.y1 <= y + 0.4 && c.y1 > g && (c.y0 < 0.5 || y > c.y0) && within(c, x, z)) g = c.y1;
    return g;
  };
  world.collide = (pos, r) => {
    const seen = new Set();
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const list = grid.get(key(Math.floor((pos.x + ox * r) / CELL), Math.floor((pos.z + oz * r) / CELL))); if (!list) continue;
      for (const c of list) {
        if (seen.has(c)) continue; seen.add(c);
        if (pos.y >= c.y1 - 0.4 || pos.y + 1.8 < c.y0 || pos.x < c.minx - r || pos.x > c.maxx + r || pos.z < c.minz - r || pos.z > c.maxz + r) continue;
        const inside = within(c, pos.x, pos.z), d2 = nearest(c, pos.x, pos.z);
        if (!inside && d2 >= r * r) continue;
        const d = Math.sqrt(d2) || 1e-4, ux = (pos.x - np[0]) / d, uz = (pos.z - np[1]) / d, s = inside ? -1 : 1;
        pos.x = np[0] + ux * s * r; pos.z = np[1] + uz * s * r;
      }
    }
    pos.x = Math.max(minX + 6, Math.min(maxX - 6, pos.x)); pos.z = Math.max(minZ + 6, Math.min(maxZ - 6, pos.z));
  };
  world.inside = (x, y, z) => { for (const c of near(x, z)) if (y < c.y1 && y > c.y0 && within(c, x, z)) return true; return false; };

  // ---- ground layers ----
  const flat = new Batch(), deco = new Batch();
  const GRASS = '#6d8c4c', LAWN = '#7aa052', WALK = '#cfc7b6', ROAD = '#55565c', LOT = '#5f6066', PLAZA = '#d6cebd';
  for (const g of D.grass) flat.poly([toPts(g.r)], 0.03, g.k === 'golf_course' ? '#74a04f' : g.k === 'garden' ? '#6f9a52' : LAWN);
  for (const r of D.parking) flat.poly([toPts(r)], 0.04, LOT);
  const PITCH = { soccer: '#5f9a4a', baseball: '#6aa04f', softball: '#6aa04f', tennis: '#2f6f8e', pickleball: '#2f6f8e', basketball: '#b5653a', volleyball: '#dcc89a', beachvolleyball: '#dcc89a', multi: '#5f9a4a' };
  for (const p of D.pitches) { const r = toPts(p.r); flat.poly([r], 0.05, PITCH[p.s] || '#5f9a4a'); flat.line([...r, r[0]], 0.18, 0.075, '#f3f3ee'); if (p.n) world.named.push({ name: `Field ${p.n}`, ring: r }); }
  for (const r of D.roads) { const p = toPts(r.p); flat.line(p, r.w, 0.06, ROAD);
    if (r.k === 'secondary' || r.k === 'tertiary') for (let k = 0; k + 1 < p.length; k++) { const dx = p[k + 1][0] - p[k][0], dz = p[k + 1][1] - p[k][1], l = Math.hypot(dx, dz); for (let s = 3; s + 3 < l; s += 11) flat.strip(p[k][0] + dx / l * s, p[k][1] + dz / l * s, p[k][0] + dx / l * (s + 3), p[k][1] + dz / l * (s + 3), 0.2, 0.08, '#d9cf9a'); } }
  for (const p of D.plazas) { const r = toPts(p.r); flat.poly([r], 0.085, PLAZA); if (p.n) world.named.push({ name: p.n, ring: r }); }
  for (const w of D.walks) flat.line(toPts(w.p), w.w, w.k === 'crossing' ? 0.09 : 0.1, w.k === 'crossing' ? '#e4e0d6' : w.k === 'steps' ? '#b3ab9b' : w.k === 'cycleway' ? '#bdb6a6' : WALK);

  // ---- water ----
  const waterTris = [];
  for (const w of D.water) {
    const r = toPts(w.r); for (const t of triangulate([r])) waterTris.push(t);
    if (w.k !== 'swim') { flat.line([...r, r[0]], 0.9, 0.12, '#b7ae9c'); let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const q of r) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); } world.pits.push({ ring: r, minx: a, maxx: b, minz: c, maxz: d }); }
    if (w.n) world.named.push({ name: w.n, ring: r });
  }
  const waterMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, sky: { value: new THREE.Color('#6fa8dc') }, deep: { value: new THREE.Color('#1d4a5c') } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }',
    fragmentShader: `uniform float t; uniform vec3 sky, deep; varying vec3 w;
      void main(){ float a = sin(w.x*1.7+t*1.3)+sin(w.z*2.3-t*1.1)+sin((w.x+w.z)*1.1+t*.7); float f = .5+.5*sin(a*1.6);
        vec3 c = mix(deep, sky, .42+.2*f); c += smoothstep(.96,1.,f)*.07; gl_FragColor = vec4(c, .93);
        #include <colorspace_fragment>
      }`, transparent: true,
  });
  { const p = []; for (const t of waterTris) for (const q of t) p.push(q[0], 0.15, q[1]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); scene.add(new THREE.Mesh(g, waterMat)); }

  // ---- buildings ----
  const walls = {};
  const wall = (st, a, b, h, uo, vo, y0 = 0) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); if (len < 0.25) return;
    const w = walls[st] ||= { p: [], n: [], u: [], i: [] }, s = STYLES[st], o = w.p.length / 3, cols = Math.max(len / s.cw, .25) / BAYS, rows = Math.max(1, Math.round((h - y0) / s.ch)) / BAYS;
    const off = st === 'esports' ? .25 : 0, ox = -dz / len * off, oz = dx / len * off; // sits flush against the old SU: keep the facades from fighting
    w.p.push(a[0] + ox, y0, a[1] + oz, b[0] + ox, y0, b[1] + oz, b[0] + ox, h, b[1] + oz, a[0] + ox, h, a[1] + oz);
    for (let k = 0; k < 4; k++) w.n.push(-dz / len, 0, dx / len);
    w.u.push(uo, vo, uo + cols, vo, uo + cols, vo + rows, uo, vo + rows); w.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const signs = [], cranes = [];
  for (const b of D.buildings) {
    const rings = b.r.map(toPts).filter(r => r.length >= 3); if (!rings.length) continue;
    rings.forEach((r, k) => { if ((ringArea(r) > 0) === (k === 0)) r.reverse(); }); // outer walls face out, courtyard walls face in
    const c = centroid(rings[0]), area = Math.abs(ringArea(rings[0])), st = styleOf(b, c, area), s = STYLES[st], h = b.h, y0 = b.y0 || 0, uo = (rand() * BAYS | 0) / BAYS, vo = (rand() * BAYS | 0) / BAYS;
    for (const r of rings) for (let i = 0; i < r.length; i++) wall(st, r[i], r[(i + 1) % r.length], h, uo + i / BAYS, vo, y0);
    if (y0) for (const [p, q, t] of triangulate(rings)) deco.tri([p[0], y0, p[1]], [t[0], y0, t[1]], [q[0], y0, q[1]], '#8c877d', [0, -1, 0]); // skybridge underside
    let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity; for (const q of rings[0]) { bx0 = Math.min(bx0, q[0]); bx1 = Math.max(bx1, q[0]); bz0 = Math.min(bz0, q[1]); bz1 = Math.max(bz1, q[1]); }
    // a hip roof only suits compact footprints; L- and U-shaped blocks get a flat one
    const pitched = /^house|apt/.test(st) && rings.length === 1 && area < 1400 && rings[0].length <= 12 && area > (bx1 - bx0) * (bz1 - bz0) * 0.72 && inRing(c[0], c[1], rings[0]);
    if (pitched) { const rise = Math.min(3.2, Math.sqrt(area) * 0.16), r = rings[0], top = [c[0], h + rise, c[1]]; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; deco.tri([q[0], h, q[1]], [p[0], h, p[1]], top, s.roof); } }
    else { deco.poly(rings, h, s.roof);
      if (area > 900 && st !== 'parking') for (let k = 0, n = 1 + (rand() * 3 | 0); k < n; k++) { const x = c[0] + (rand() - .5) * Math.sqrt(area) * .5, z = c[1] + (rand() - .5) * Math.sqrt(area) * .5; if (inRing(x, z, rings[0]) && !rings.slice(1).some(r => inRing(x, z, r))) deco.box(x, h, z, 4 + rand() * 5, 1.4 + rand() * 1.4, 4 + rand() * 4, '#9c9a94'); } }
    const code = b.c || (CODES.find(([re]) => re.test(b.n || '')) || [])[1];
    addCollider(rings, h, b.n, y0);
    if (b.sign) signs.push({ text: b.sign, ring: rings[0], h, st, face: b.face });
    if (b.crane) cranes.push({ ring: rings[0], h, c });
    if (b.n && !/^\d+$/.test(b.n)) world.named.push({ name: b.n, ring: rings[0], pad: 9, status: b.status, kind: b.k, code: b.c });
    if (code && world.onCampus(c[0], c[1])) world.labels.push({ code, name: b.n, x: c[0], z: c[1], h });
  }
  // canopies and shelters: a slab on posts
  for (const r of D.roofs) {
    const rings = r.r.map(toPts).filter(q => q.length >= 3); if (!rings.length) continue; const h = r.n === 'The Plinth' ? 7 : r.h, o = rings[0];
    deco.poly(rings, h + 0.3, '#e9e6df'); for (const [a, b, c] of triangulate(rings)) deco.tri([a[0], h, a[1]], [c[0], h, c[1]], [b[0], h, b[1]], '#d8d4cb', [0, -1, 0]);
    for (const q of rings) for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; deco.quad([a[0], h, a[1]], [b[0], h, b[1]], [b[0], h + .3, b[1]], [a[0], h + .3, a[1]], '#dedad1'); deco.quad([b[0], h, b[1]], [a[0], h, a[1]], [a[0], h + .3, a[1]], [b[0], h + .3, b[1]], '#dedad1'); }
    const c = centroid(o), step = Math.max(1, Math.ceil(o.length / 8)); for (let i = 0; i < o.length; i += step) { const x = o[i][0] + (c[0] - o[i][0]) * .08, z = o[i][1] + (c[1] - o[i][1]) * .08; deco.box(x, 0, z, 0.3, h, 0.3, '#d8d5cd'); }
    if (r.n && !/Mail|Texaco/.test(r.n)) world.named.unshift({ name: r.n, ring: o });
  }

  // ---- walking graph: mapped footpaths, minus anything that runs through a building ----
  const gn = D.graph.nodes, ge = D.graph.edges, all = [];
  for (let k = 0; k < gn.length; k += 2) all.push({ x: gn[k], z: gn[k + 1], next: [], ok: !world.inside(gn[k], 1, gn[k + 1]) });
  for (let k = 0; k < ge.length; k += 2) { const a = all[ge[k]], b = all[ge[k + 1]]; if (!a.ok || !b.ok) continue; let clear = true; for (const t of [.25, .5, .75]) if (world.inside(a.x + (b.x - a.x) * t, 1, a.z + (b.z - a.z) * t)) clear = false; if (clear) { a.next.push(b); b.next.push(a); } }
  let nodes = []; for (const s0 of all) { if (s0.seen || !s0.ok) continue; const comp = [], stack = [s0]; s0.seen = true; while (stack.length) { const u = stack.pop(); comp.push(u); for (const v of u.next) if (!v.seen) { v.seen = true; stack.push(v); } } if (comp.length > nodes.length) nodes = comp; }
  world.graph = { nodes };
  world.nearestNode = (x, z) => { let best = nodes[0], bd = Infinity; for (const n of nodes) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } } return best; };

  // ---- small things ----
  const B = D.benches; for (let k = 0; k < B.length; k += 2) { deco.box(B[k], FLOOR, B[k + 1], 1.7, 0.42, 0.5, '#8a7a66'); }
  const F = D.flags; for (let k = 0; k < F.length; k += 2) { deco.box(F[k], 0, F[k + 1], 0.12, 10, 0.12, '#c9c9c9'); deco.box(F[k] + 0.85, 8.6, F[k + 1], 1.6, 1, 0.05, k % 6 === 0 ? '#e87500' : k % 6 === 2 ? '#154734' : '#f2efe8'); }

  // ---- landmarks from the map's points of interest ----
  const steel = new THREE.MeshLambertMaterial({ color: '#4a3a34' }), bronze = '#7a5a3a';
  const figure = (x, z, base, col) => { deco.box(x, 0, z, 1.2, base, 1.2, '#a8a092'); deco.box(x - .12, base, z, .16, .8, .18, col); deco.box(x + .12, base, z, .16, .8, .18, col); deco.box(x, base + .8, z, .46, .62, .26, col); deco.box(x, base + 1.42, z, .26, .26, .26, col); deco.box(x - .3, base + .85, z, .12, .55, .14, col); deco.box(x + .34, base + 1.3, z, .12, .6, .14, col); addBox(x, z, .6, .6, base + 1.7); };
  for (const p of D.pois) {
    const q = { x: p.x, y: FLOOR, z: p.z }; if (p.k !== 'food') world.collide(q, 1.5); // a few are mapped just inside a wall
    const { x, z } = q, { n, k } = p;
    if (n === 'Love Jack') { const jack = new THREE.Group(); for (const r of [[0, 0, 0], [0, 0, Math.PI / 2], [Math.PI / 2, 0, 0]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6.4, 0.5), steel); m.rotation.set(...r); m.castShadow = true; jack.add(m); } jack.rotation.set(0.62, 0.4, 0.78); jack.position.set(x, 2.5, z); scene.add(jack); addBox(x, z, .7, .7, 5); }
    else if (n === 'Temoc') { figure(x, z, 1.4, bronze); deco.box(x, 3.1, z, .34, .5, .3, '#e87500'); deco.box(x, 3.6, z - .1, .2, .4, .2, '#ffa53c'); }
    else if (k === 'statue') figure(x, z, 0.5, bronze);
    else if (k === 'sculpture') { const m = new THREE.Mesh(new THREE.TorusKnotGeometry(1.1, 0.22, 48, 6, 2, 3), new THREE.MeshLambertMaterial({ color: ['#b3472c', '#3a4a52', '#c9c4b8'][hash(x, z) * 3 | 0], flatShading: true })); m.position.set(x, 2.3, z); m.rotation.set(hash(x, 1) * 3, hash(z, 2) * 3, 0); m.castShadow = true; scene.add(m); deco.box(x, 0, z, 1.4, 0.7, 1.4, '#a8a092'); addBox(x, z, .7, .7, 3.5); }
    else if (k === 'memorial' || k === 'monument') { if (/Fountain/.test(n)) { flat.disc(x, z, 2.6, 0.16, '#3d7890', 20); deco.box(x, 0, z, 0.7, 1.3, 0.7, '#a8a092'); addBox(x, z, .35, .35, 1.3); } else { deco.box(x, 0, z, 1.1, 1.1, 0.4, '#8f887c'); addBox(x, z, .55, .2, 1.1); } }
    else if (k === 'fountain') { flat.disc(x, z, 3.2, 0.16, '#3d7890', 20); deco.box(x, 0, z, 0.8, 1.5, 0.8, '#a8a092'); addBox(x, z, .4, .4, 1.5); }
    if (n) world.named.unshift({ name: n, x, z, pad: k === 'food' ? 7 : k === 'station' ? 60 : 11, kind: k });
  }
  const find = name => world.named.find(a => a.name === name), at = a => a ? (a.ring ? centroid(a.ring) : [a.x, a.z]) : null;
  const chess = at(find('Chess Plaza'));
  if (chess) { const [x, z] = chess, size = 9.6, s = size / 8;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) flat.rect(x - size / 2 + (i + .5) * s, z - size / 2 + (j + .5) * s, s, s, 0.12, (i + j) % 2 ? '#3d3a36' : '#ece6d8');
    const piece = (i, j, c, tall) => { const px = x - size / 2 + (i + .5) * s, pz = z - size / 2 + (j + .5) * s; deco.box(px, 0.1, pz, .6, .14, .6, c); deco.box(px, .24, pz, .36, tall, .36, c); deco.box(px, .24 + tall, pz, .52, .26, .52, c); };
    for (const [i, j, t] of [[0, 0, .9], [4, 0, 1.2], [3, 0, 1.1], [2, 1, .6], [5, 1, .6], [6, 2, .8], [1, 2, .6]]) piece(i, j, '#f1ede4', t);
    for (const [i, j, t] of [[7, 7, .9], [4, 7, 1.2], [3, 7, 1.1], [2, 6, .6], [5, 5, .6], [1, 5, .8], [6, 6, .6]]) piece(i, j, '#2a2826', t); }
  const rocks = at(find('Rock Garden'));
  if (rocks) [['#e87500', -2.6, 0, 1.3], ['#154734', 0, 1, 1.6], ['#f2efe8', 2.8, -0.4, 1.2]].forEach(([c, ox, oz, r], k) => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
    m.position.set(rocks[0] + ox, r * .62, rocks[1] + oz); m.rotation.set(k, k * 2.1, k * .7); m.scale.y = .8; m.castShadow = true; scene.add(m); addBox(rocks[0] + ox, rocks[1] + oz, r * .7, r * .7, r * 1.25); });

  // ---- parked cars ----
  { const n = D.cars.length, body = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.75, 4.2), new THREE.MeshLambertMaterial(), n), cab = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.55, 2.2), new THREE.MeshLambertMaterial({ color: '#27313a' }), n);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), cols = ['#c8c8c8', '#2c2f36', '#8d2f2a', '#3a5a86', '#e7e4dc', '#55595f', '#1f3d2d'];
    D.cars.forEach(([x, z, a, ci], k) => { Q.setFromAxisAngle(Y, a); M.compose(V.set(x, 0.62, z), Q, S); body.setMatrixAt(k, M); body.setColorAt(k, C.set(cols[ci])); M.compose(V.set(x, 1.27, z), Q, S); cab.setMatrixAt(k, M);
      const c = Math.cos(a), s = Math.sin(a), pt = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c]; addCollider([[pt(-.9, -2.1), pt(.9, -2.1), pt(.9, 2.1), pt(-.9, 2.1)]], 1.5); });
    body.castShadow = cab.castShadow = true; scene.add(body, cab); }

  // ---- blocked-area mask (1 px = 2 m) for scattering trees and extra lamps ----
  const MS = 0.5, mw = Math.ceil((maxX - minX) * MS), mh = Math.ceil((maxZ - minZ) * MS), mc = document.createElement('canvas'); mc.width = mw; mc.height = mh;
  const mg = mc.getContext('2d', { willReadFrequently: true }); mg.scale(MS, MS); mg.translate(-minX, -minZ); mg.fillStyle = mg.strokeStyle = '#fff'; mg.lineCap = mg.lineJoin = 'round';
  const path = r => { mg.beginPath(); r.forEach((q, i) => i ? mg.lineTo(q[0], q[1]) : mg.moveTo(q[0], q[1])); };
  const fillRing = (f, pad) => { path(toPts(f)); mg.closePath(); mg.fill(); if (pad) { mg.lineWidth = pad; mg.stroke(); } };
  for (const b of D.buildings) fillRing(b.r[0], 9); for (const r of D.roofs) fillRing(r.r[0], 4); for (const r of D.parking) fillRing(r, 3);
  for (const w of D.water) fillRing(w.r, 5); for (const p of D.pitches) fillRing(p.r, 4); for (const p of D.plazas) fillRing(p.r, 3);
  for (const r of D.roads) { path(toPts(r.p)); mg.lineWidth = r.w + 7; mg.stroke(); } for (const w of D.walks) { path(toPts(w.p)); mg.lineWidth = w.w + 4.5; mg.stroke(); }
  const mask = mg.getImageData(0, 0, mw, mh).data;
  const blocked = (x, z) => { const px = Math.floor((x - minX) * MS), pz = Math.floor((z - minZ) * MS); return px < 0 || pz < 0 || px >= mw || pz >= mh || mask[(pz * mw + px) * 4] > 60; };

  // ---- trees ----
  const trees = [], T = D.trees;
  for (let k = 0; k < T.length; k += 2) trees.push([T[k], T[k + 1], hash(T[k], T[k + 1]) < .45 ? 1 : 0]);
  for (const f of D.woods) { const r = toPts(f); let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const q of r) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); } const n = Math.min(260, (b - a) * (d - c) / 70); for (let k = 0; k < n; k++) { const x = a + rand() * (b - a), z = c + rand() * (d - c); if (inRing(x, z, r) && !blocked(x, z)) trees.push([x, z, 0]); } }
  for (let k = 0, n = trees.length; k < 9000 && trees.length < n + 2300; k++) { const x = minX + 8 + rand() * (maxX - minX - 16), z = minZ + 8 + rand() * (maxZ - minZ - 16); if (blocked(x, z)) continue; if (!world.onCampus(x, z) && rand() < .45) continue; trees.push([x, z, rand() < .16 ? 1 : rand() < .22 ? 2 : 0]); }
  // Each tree is a trunk with a few limbs and a crown of crossed leaf cards; a handful of templates are instanced.
  const merge = geoms => { const p = [], n = [], u = []; for (let g of geoms) { g = g.index ? g.toNonIndexed() : g; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...g.attributes.uv.array); } const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return out; };
  const template = (kind, r0) => {
    const th = [3.6, 3.2, 2.6][kind], cr = [4.4, 2.6, 2.1][kind], tall = kind === 1, wood = [], leaf = [];
    const t = new THREE.CylinderGeometry(.09 * cr / 3, .17 * cr / 3, th + cr * .5, 7); t.translate(0, (th + cr * .5) / 2, 0); wood.push(t);
    for (let b = 0; b < (kind === 2 ? 2 : 4); b++) { const a = b / 4 * Math.PI * 2 + r0() * .8, len = cr * (.55 + r0() * .25), g = new THREE.CylinderGeometry(.025 * cr / 3, .06 * cr / 3, len, 5); g.translate(0, len / 2, 0); g.rotateZ(.7 + r0() * .35); g.rotateY(a); g.translate(0, th * (.8 + r0() * .25), 0); wood.push(g); }
    const cy = th + cr * (tall ? 1.1 : .55), n = kind === 0 ? 26 : kind === 1 ? 20 : 14, ctr = new THREE.Vector3(0, cy, 0), v = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      const ang = r0() * Math.PI * 2, rr = Math.sqrt(r0()), yy = r0() * 2 - 1, size = cr * (kind === 1 ? .9 : .82) * (.75 + r0() * .4);
      const sx = Math.cos(ang) * rr * cr * (tall ? .75 * (1 - yy * .35) : .9), sz = Math.sin(ang) * rr * cr * (tall ? .75 * (1 - yy * .35) : .9), sy = Math.max(yy * cr * (tall ? 1.1 : .55), th + .4 + size * .5 - cy); // keep the crown above head height
      for (let c = 0; c < 2; c++) { const g = new THREE.PlaneGeometry(size, size); g.rotateY(c * Math.PI / 2 + r0() * .6); g.rotateX((r0() - .5) * 1.1); g.translate(cx(sx), cy + sy, sz);
        const pos = g.attributes.position, nor = g.attributes.normal; for (let q = 0; q < pos.count; q++) { v.fromBufferAttribute(pos, q).sub(ctr); v.y += cr * .6; v.normalize(); nor.setXYZ(q, v.x, v.y, v.z); } leaf.push(g); }
    }
    function cx(x) { return x; }
    return { wood: merge(wood), leaf: merge(leaf) };
  };
  const leafTex = [leaves(rand, 0), leaves(rand, 1), leaves(rand, 0)], barkMat = new THREE.MeshStandardMaterial({ map: bark(rand), roughness: 1 });
  const groups = []; for (let kind = 0; kind < 3; kind++) for (let vrt = 0; vrt < 3; vrt++) { let seed = kind * 31 + vrt * 7 + 1; groups.push({ kind, ...template(kind, () => (seed = (seed * 16807) % 2147483647) / 2147483647), list: [] }); }
  trees.forEach((t, k) => groups[t[2] * 3 + k % 3].list.push(t));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
  for (const g of groups) {
    if (!g.list.length) continue;
    const map = leafTex[g.kind], leafMat = new THREE.MeshStandardMaterial({ map, alphaTest: .45, side: THREE.DoubleSide, roughness: .85 });
    const wood = new THREE.InstancedMesh(g.wood, barkMat, g.list.length), leaf = new THREE.InstancedMesh(g.leaf, leafMat, g.list.length);
    leaf.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .45 });
    g.list.forEach(([x, z, kind], k) => {
      const sc = .75 + rand() * .55; Q.setFromAxisAngle(Y, rand() * Math.PI * 2); M.compose(V.set(x, 0, z), Q, S.set(sc, sc * (.9 + rand() * .25), sc)); wood.setMatrixAt(k, M); leaf.setMatrixAt(k, M);
      const base = kind === 1 ? [0.29, 0.5, 0.26] : kind === 2 ? [0.22, 0.45, 0.33] : [0.25, 0.42, 0.32];
      C.setHSL(base[0] + (rand() - .5) * .06, base[1] + (rand() - .5) * .14, base[2] + (rand() - .5) * .08); leaf.setColorAt(k, C);
      addBox(x, z, .3, .3, 20);
    });
    wood.castShadow = leaf.castShadow = true; leaf.receiveShadow = true; scene.add(wood, leaf);
  }
  world.treeCount = trees.length;

  // ---- lamps: the mapped ones, plus fill-in along campus paths that have none nearby ----
  const lamps = [], lg = new Map(), lk = (x, z) => Math.floor(x / 30) * 8192 + Math.floor(z / 30);
  const lampNear = (x, z) => { for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) for (const q of lg.get(lk(x + ox * 30, z + oz * 30)) || []) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < 28 * 28) return true; return false; };
  const addLamp = (x, z) => { const q = [x, z]; lamps.push(q); const k = lk(x, z); if (!lg.has(k)) lg.set(k, []); lg.get(k).push(q); };
  for (let k = 0; k < D.lamps.length; k += 2) addLamp(D.lamps[k], D.lamps[k + 1]);
  for (const w of D.walks) { if (w.k === 'crossing' || lamps.length > 1500) continue; const p = toPts(w.p); let acc = 20; for (let k = 0; k + 1 < p.length; k++) { const dx = p[k + 1][0] - p[k][0], dz = p[k + 1][1] - p[k][1], l = Math.hypot(dx, dz) || 1; acc += l; if (acc < 38) continue; acc = 0; const x = p[k][0] + dx / 2 - dz / l * (w.w / 2 + .7), z = p[k][1] + dz / 2 + dx / l * (w.w / 2 + .7); if (world.onCampus(x, z) && !lampNear(x, z) && !world.inside(x, 1, z)) addLamp(x, z); } }
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 5), new THREE.MeshLambertMaterial({ color: '#2b2d33' }), lamps.length);
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff1cf' }), bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.3, 0.42), bulbMat, lamps.length);
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,150,1)'); r.addColorStop(.35, 'rgba(255,190,110,.42)'); r.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false });
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
  const glow = new THREE.InstancedMesh(pg, poolMat, lamps.length), haloPos = [];
  lamps.forEach(([x, z], k) => { M.compose(V.set(x, 2.1, z), Q.identity(), S.set(1, 1, 1)); posts.setMatrixAt(k, M); M.compose(V.set(x, 4.3, z), Q, S); bulbs.setMatrixAt(k, M); M.compose(V.set(x, 0.2, z), Q, S.set(17, 1, 17)); glow.setMatrixAt(k, M); haloPos.push(x, 4.3, z); });
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
  const haloMat = new THREE.PointsMaterial({ map: glowTex, size: 5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, sizeAttenuation: true, fog: false });
  const halos = new THREE.Points(hg, haloMat); glow.renderOrder = 2; halos.renderOrder = 3; halos.frustumCulled = glow.frustumCulled = false; scene.add(posts, bulbs, glow, halos);

  // ---- rooftop signs on the new buildings ----
  for (const sg of signs) {
    let best = null, bl = 0; const r = sg.ring;
    const want = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[sg.face || 's'];
    for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, sc = l * Math.max(0, nx * want[0] + nz * want[1]) ** 2; if (sc > bl) { bl = sc; best = [a, b, l]; } }
    if (!best) continue;
    const [a, b, l] = best, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, w = Math.min(l * .85, sg.text.length * 2.1), hgt = w / sg.text.length * 1.5;
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * hgt / w); const g = cv.getContext('2d');
    g.font = `600 ${cv.height * .72}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const neon = sg.st === 'esports'; g.shadowColor = neon ? '#b47bff' : 'rgba(0,0,0,.35)'; g.shadowBlur = neon ? 28 : 6; g.fillStyle = neon ? '#f3e9ff' : '#e87500'; g.fillText(sg.text, cv.width / 2, cv.height * .55);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hgt), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    m.position.set((a[0] + b[0]) / 2 + nx * .35, sg.h + hgt / 2 + .3, (a[1] + b[1]) / 2 + nz * .35); m.rotation.y = Math.atan2(nx, nz); scene.add(m);
  }
  // ---- tower cranes over sites still being built ----
  world.cranes = [];
  for (const k of cranes) {
    let far = k.ring[0], fd = 0; for (const q of k.ring) { const d = (q[0] - k.c[0]) ** 2 + (q[1] - k.c[1]) ** 2; if (d > fd) { fd = d; far = q; } }
    const x = far[0] + (far[0] - k.c[0]) * .12, z = far[1] + (far[1] - k.c[1]) * .12, H = k.h + 24, Y = '#e8b31a', crane = new THREE.Group();
    const bx = (w, h, d, px, py, pz, col) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: col })); m.position.set(px, py, pz); m.castShadow = true; crane.add(m); };
    bx(2.4, 1, 2.4, 0, H, 0, Y); bx(2.6, 2.4, 2.6, 0, H + 1.6, 1.4, '#d9d6cf'); bx(1.2, .9, 44, 0, H + 1.2, 16, Y); bx(1.3, 1, 14, 0, H + 1.2, -9, Y); bx(3, 2.6, 3.6, 0, H + .4, -14, '#7c7a75'); bx(.1, 18, .1, 0, H - 8, 30, '#333');
    crane.position.set(x, 0, z); crane.userData.phase = hash(x, z) * 6; scene.add(crane); world.cranes.push(crane);
    deco.box(x, 0, z, 1.8, H, 1.8, Y); addBox(x, z, 1, 1, H);
    const fence = [...k.ring, k.ring[0]]; for (let i = 0; i + 1 < fence.length; i++) { const p = fence[i], q = fence[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), ox = -dz / l * 6, oz = dx / l * 6; for (let s0 = 0; s0 < l; s0 += 2.4) deco.box(p[0] + dx * s0 / l + ox, 0, p[1] + dz * s0 / l + oz, .08, 1.9, .08, '#8a8f94'); flat.strip(p[0] + ox, p[1] + oz, q[0] + ox, q[1] + oz, .9, .11, '#e87500'); }
  }
  // ---- the DART Silver Line: track, platforms and a train ----
  const offsetLine = (p, d) => p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [q[0] - dz / l * d, q[1] + dx / l * d]; });
  for (const r of D.rails || []) { const p = toPts(r.p); flat.line(p, 3.6, 0.07, '#7b736a'); for (let k = 0; k + 1 < p.length; k++) { const dx = p[k + 1][0] - p[k][0], dz = p[k + 1][1] - p[k][1], l = Math.hypot(dx, dz); for (let s0 = 0; s0 < l; s0 += 0.9) flat.strip(p[k][0] + dx * s0 / l - dz / l * 1.3, p[k][1] + dz * s0 / l + dx / l * 1.3, p[k][0] + dx * s0 / l + dz / l * 1.3, p[k][1] + dz * s0 / l - dx / l * 1.3, .22, .085, '#5e5249'); } for (const d of [-.72, .72]) flat.line(offsetLine(p, d), .12, .12, '#a9adb3'); }
  for (const pf of D.platforms || []) { const r = toPts(pf.r); if ((ringArea(r) > 0)) r.reverse(); deco.poly([r], 1, '#d3cdc1'); for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; deco.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 1, b[1]], [a[0], 1, a[1]], '#a8a296'); }
    flat.line([...offsetLine(r, -.4), offsetLine(r, -.4)[0]], .5, 1.02, '#e2c23a'); addCollider([r], 1);
    const c = centroid(r); let ax = 1, az = 0, ll = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > ll) { ll = l; ax = (b[0] - a[0]) / l; az = (b[1] - a[1]) / l; } }
    let lo = Infinity, hi = -Infinity, wl = Infinity, wh = -Infinity; for (const q of r) { const t = (q[0] - c[0]) * ax + (q[1] - c[1]) * az, u = -(q[0] - c[0]) * az + (q[1] - c[1]) * ax; lo = Math.min(lo, t); hi = Math.max(hi, t); wl = Math.min(wl, u); wh = Math.max(wh, u); }
    const P2 = (t, u, y) => [c[0] + ax * t - az * u, y, c[1] + az * t + ax * u], um = (wl + wh) / 2, uw = Math.min(2.4, (wh - wl) / 2 - .3);
    for (let t = lo + 4; t < hi - 3; t += 9) { const q = P2(t, um, 1); deco.box(q[0], 1, q[2], .3, 3.6, .3, '#5d6670'); }
    const A = P2(lo + 2, um - uw - .6, 4.7), B = P2(hi - 2, um - uw - .6, 4.7), C = P2(hi - 2, um + uw + .6, 4.7), D2 = P2(lo + 2, um + uw + .6, 4.7);
    deco.quad(A, D2, C, B, '#c7ccd2', 0, 1, 0); deco.quad(A, B, C, D2, '#aeb4ba', 0, -1, 0); }
  if (D.train && D.train.length > 4) {
    const path = toPts(D.train), cum = [0]; for (let k = 1; k < path.length; k++) cum.push(cum[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
    const L = cum[cum.length - 1], stn = world.named.find(a => /Silver Line/.test(a.name)); let sStop = L / 2;
    // stop at the platform nearest the mapped station, not the middle of the station grounds
    let st = stn ? { x: stn.x, z: stn.z } : null; if (stn) { let bd = Infinity; for (const pf of D.platforms || []) { const c = centroid(toPts(pf.r)), d = (c[0] - stn.x) ** 2 + (c[1] - stn.z) ** 2; if (d < bd) { bd = d; st = { x: c[0], z: c[1] }; } } }
    if (st) { let bd = Infinity; for (let k = 0; k < path.length; k++) { const d = (path[k][0] - st.x) ** 2 + (path[k][1] - st.z) ** 2; if (d < bd) { bd = d; sStop = cum[k]; } } }
    const at2 = s0 => { s0 = Math.max(0, Math.min(L, s0)); let k = 1; while (k < cum.length - 1 && cum[k] < s0) k++; const f = (s0 - cum[k - 1]) / (cum[k] - cum[k - 1] || 1); return [path[k - 1][0] + (path[k][0] - path[k - 1][0]) * f, path[k - 1][1] + (path[k][1] - path[k - 1][1]) * f]; };
    const cars = [], CAR = 21; for (let i = 0; i < 4; i++) { const g = new THREE.Group(), add = (w, h, d, y, col, basic) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic ? new THREE.MeshBasicMaterial({ color: col }) : new THREE.MeshLambertMaterial({ color: col })); m.position.y = y; m.castShadow = true; g.add(m); return m; };
      add(3, 3.3, CAR - 1, 2.3, '#c9ccd1'); const win = add(3.04, 1.1, CAR - 3, 2.9, '#1f2a33'); add(3.06, .3, CAR - 1, 1.6, '#8a8f96'); add(2.6, .5, CAR - 2, .45, '#2b2d31'); g.userData.win = win; scene.add(g); cars.push(g); }
    // run end to end, stopping at the UT Dallas platform for 25 s each way
    const SPEED = 22, half = 1.5 * CAR, legs = [[0, sStop + half], [sStop + half, L], [L, sStop - half], [sStop - half, 0]], dur = legs.map(([a, b]) => Math.abs(b - a) / SPEED), cycle = dur.reduce((a, b) => a + b, 0) + 25 * 4;
    world.moveTrain = time => { let t = time % cycle, s0 = 0, dir = 1; for (let i = 0; i < 4; i++) { if (t < dur[i]) { const [a, b] = legs[i], f = t / dur[i], e = f < .1 ? f * f * 5 : f > .9 ? 1 - (1 - f) * (1 - f) * 5 : f - .05; s0 = a + (b - a) * Math.max(0, Math.min(1, e / .9)); dir = b > a ? 1 : -1; break; } t -= dur[i]; if (t < 25) { s0 = legs[i][1]; dir = legs[i][1] > legs[i][0] ? 1 : -1; break; } t -= 25; }
      cars.forEach((g, i) => { const c0 = s0 - dir * i * CAR, p = at2(c0 - CAR / 2 + .5), q = at2(c0 + CAR / 2 - .5); g.position.set((p[0] + q[0]) / 2, .1, (p[1] + q[1]) / 2); g.rotation.y = Math.atan2(q[0] - p[0], q[1] - p[1]); }); };
    world.trainCars = cars;
  }

  // ---- meshes ----
  const detail = groundDetail(rand);
  const groundG = new THREE.PlaneGeometry(6400, 6400, 64, 64); groundG.rotateX(-Math.PI / 2);
  { const u = groundG.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * 1280, u.getY(k) * 1280); }
  const ground = new THREE.Mesh(groundG, new THREE.MeshStandardMaterial({ color: GRASS, map: detail.map, normalMap: detail.normalMap, roughness: .95, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 })); ground.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2); ground.receiveShadow = true; scene.add(ground);
  const flatMesh = flat.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, map: detail.map, normalMap: detail.normalMap, roughness: .93, metalness: 0 })); flatMesh.receiveShadow = true; scene.add(flatMesh);
  const decoMesh = deco.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, map: detail.map, normalMap: detail.normalMap, roughness: .82, metalness: .05 })); decoMesh.castShadow = decoMesh.receiveShadow = true; scene.add(decoMesh);
  for (const st in walls) {
    const w = walls[st], g = new THREE.BufferGeometry(), tx = facade(STYLES[st], rand);
    g.setAttribute('position', new THREE.Float32BufferAttribute(w.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(w.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(w.u, 2)); g.setIndex(w.i);
    const mat = new THREE.MeshStandardMaterial({ ...tx, emissive: 0xffffff, emissiveIntensity: 0, roughness: 1, metalness: STYLES[st].mat === 'metal' ? .35 : 0, normalScale: new THREE.Vector2(.9, .9) }); mat.userData.day = STYLES[st].day || 0;
    world.nightMats.push(mat); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m);
  }

  // ---- building code labels ----
  const labelGroup = new THREE.Group(); scene.add(labelGroup); world.labelGroup = labelGroup;
  for (const l of world.labels) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.font = '300 34px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,.92)'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8; g.fillText(l.code, 128, 34);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); s.scale.set(24, 6, 1); s.position.set(l.x, l.h + 7, l.z); labelGroup.add(s);
  }

  world.update = (time, night, sky) => {
    waterMat.uniforms.t.value = time; waterMat.uniforms.sky.value.copy(sky); waterMat.uniforms.deep.value.set(night > .5 ? '#0c1c33' : '#1d4a5c');
    for (const m of world.nightMats) m.emissiveIntensity = Math.max(night * 1.25, m.userData.day || 0);
    for (const k of world.cranes) k.rotation.y = time * 0.05 + k.userData.phase;
    if (world.moveTrain) { world.moveTrain(time); for (const c of world.trainCars) c.userData.win.material.color.set(night > .5 ? '#f6e3b0' : '#1f2a33'); }
    poolMat.opacity = night * .5; haloMat.opacity = night * .95; bulbMat.color.set('#fff1cf').multiplyScalar(.35 + night * .65);
  };

  // ---- named place lookup ----
  const roadNames = D.roads.filter(r => r.n).map(r => ({ name: r.n, p: toPts(r.p), w: r.w }));
  world.areaAt = (x, z) => {
    const district = world.onCampus(x, z) ? 'UT Dallas' : 'Richardson, TX';
    for (const a of world.named) {
      if (a.ring) { const pad = a.pad || 0; if (inRing(x, z, a.ring)) return [a.name, a.status || district]; if (pad) { let hit = false; for (let i = 0, j = a.ring.length - 1; i < a.ring.length && !hit; j = i++) { const ax = a.ring[j][0], az = a.ring[j][1], dx = a.ring[i][0] - ax, dz = a.ring[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); hit = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < pad * pad; } if (hit) return [a.name, a.status || district]; } }
      else if ((a.x - x) ** 2 + (a.z - z) ** 2 < a.pad * a.pad) return [a.name, district];
    }
    for (const r of roadNames) for (let k = 0; k + 1 < r.p.length; k++) { const ax = r.p[k][0], az = r.p[k][1], dx = r.p[k + 1][0] - ax, dz = r.p[k + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < (r.w / 2 + 5) ** 2) return [r.name, district]; }
    let best = null, bd = 130 * 130; for (const l of world.labels) { const d = (l.x - x) ** 2 + (l.z - z) ** 2; if (d < bd) { bd = d; best = l; } }
    if (best && district === 'UT Dallas') return [`Near ${best.code}`, best.name || district];
    return [district === 'UT Dallas' ? 'Campus grounds' : 'Richardson', district === 'UT Dallas' ? 'UT Dallas' : 'Texas'];
  };

  // ---- gameplay anchors, all from mapped features ----
  const pools = world.named.filter(a => a.name === 'Reflection Pools').map(a => centroid(a.ring)).sort((a, b) => a[1] - b[1]);
  const plinth = at(find('The Plinth')) || [0, 0], pool = pools[pools.length >> 1] || [plinth[0], plinth[1] + 120];
  world.checkpoints = [['Reflection Pools', pool], ['The Plinth', plinth], ['Chess Plaza', chess], ['Love Jack', at(find('Love Jack'))], ['Temoc', at(find('Temoc'))]].filter(c => c[1]).map(([name, [x, z]]) => ({ name, x, z }));
  const sp = chess || plinth, sn = world.nearestNode(sp[0], sp[1] + 14); world.spawn = { x: sn.x, z: sn.z, yaw: Math.PI };
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const q of campusRing) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }
  world.view = campusRing.length ? { minX: Math.max(minX, a - 50), maxX: Math.min(maxX, b + 50), minZ: Math.max(minZ, c - 50), maxZ: Math.min(maxZ, d + 50) } : world.bounds;
  { const stn = world.named.find(a => /Silver Line/.test(a.name)); if (stn) world.view.minZ = Math.max(minZ, Math.min(world.view.minZ, stn.z - 80)); }
  const bc = n => at(world.named.find(a => a.ring && a.name === n)) || plinth, ecs = bc('Engineering and Computer Science South'), jsom = bc('Naveen Jindal School of Management'), ssc = bc('Student Success Center / Student Union');
  world.tour = [
    { from: [pool[0] + 2, 30, pool[1] + 170], to: [pool[0] - 2, 24, pool[1] + 60], at: [plinth[0], 6, plinth[1]], cap: 'Campus Mall · Reflection Pools · The Plinth' },
    { from: [plinth[0] - 150, 78, plinth[1] - 190], to: [plinth[0] + 110, 70, plinth[1] - 210], at: [pool[0], 0, pool[1] - 40], cap: 'Student Union · McDermott Library · Heart of campus' },
    { from: [ssc[0] + 190, 58, ssc[1] + 150], to: [ssc[0] + 200, 50, ssc[1] - 110], at: [ssc[0], 8, ssc[1]], cap: 'New Student Success Center / Student Union · Comets LANding' },
    { from: [ecs[0] - 250, 70, ecs[1] + 190], to: [ecs[0] - 270, 62, ecs[1] - 70], at: [ecs[0], 0, ecs[1]], cap: 'Engineering · ECSS · ECSN · ECSW' },
    { from: [jsom[0] + 40, 64, jsom[1] + 290], to: [jsom[0] + 230, 70, jsom[1] + 170], at: [jsom[0], 0, jsom[1]], cap: 'Naveen Jindal School of Management' },
  ];

  // ---- 2D map, one pixel per metre ----
  world.drawMap = () => {
    const c = document.createElement('canvas'), W = Math.ceil(maxX - minX), H = Math.ceil(maxZ - minZ); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.translate(-minX, -minZ); g.lineCap = g.lineJoin = 'round';
    const P = r => { g.beginPath(); r.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); }, fill = (f, col) => { P(toPts(f)); g.closePath(); g.fillStyle = col; g.fill(); };
    g.fillStyle = '#dcc892'; g.fillRect(minX, minZ, W, H);
    if (campusRing.length) { P(campusRing); g.closePath(); g.fillStyle = '#d3c688'; g.fill(); }
    for (const a of D.grass) fill(a.r, '#a9c478'); for (const r of D.parking) fill(r, '#c9c3b3');
    for (const p of D.pitches) fill(p.r, /tennis|pickle|basket/.test(p.s) ? '#7fae8e' : '#8fb866');
    g.strokeStyle = '#a39f98'; for (const r of D.roads) { P(toPts(r.p)); g.lineWidth = r.w; g.stroke(); }
    for (const p of D.plazas) fill(p.r, '#efe6cf');
    g.strokeStyle = '#f4ecd8'; for (const w of D.walks) { P(toPts(w.p)); g.lineWidth = Math.max(2, w.w * .8); g.stroke(); }
    g.fillStyle = 'rgba(86,128,70,.5)'; for (const t of trees) { g.beginPath(); g.arc(t[0], t[1], 2.6, 0, 7); g.fill(); }
    g.strokeStyle = '#6e655c'; for (const r of D.rails || []) { P(toPts(r.p)); g.lineWidth = 3.5; g.stroke(); }
    for (const pf of D.platforms || []) fill(pf.r, '#b9b2a4');
    for (const w of D.water) fill(w.r, '#6fa9c9');
    for (const r of D.roofs) fill(r.r[0], '#e3d3ae');
    g.strokeStyle = '#8e6235'; g.lineWidth = 1.2;
    for (const b of D.buildings) { g.beginPath(); for (const f of b.r) { const r = toPts(f); r.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); } g.fillStyle = /house|detached|garage|shed/.test(b.k) ? '#cdb089' : '#c4925c'; g.fill('evenodd'); g.stroke(); }
    g.fillStyle = '#4a3016'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const l of world.labels) { g.font = `600 ${l.code.length > 4 ? 9 : 11}px Inter, system-ui, sans-serif`; g.fillText(l.code, l.x, l.z); }
    return c;
  };
  return world;
}
