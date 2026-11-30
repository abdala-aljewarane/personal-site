import * as THREE from '../vendor/three.module.min.js';
import { makeAvatar, makeBike, makeScooter, makeBoard, makeDrone, makeTobor, randomLook } from './avatar.js';
import { BOT_NAMES } from './data.js';
import { rng } from './world.js';

const GRAVITY = 24, JUMP = 7.6;
// top speed, sprint speed (m/s), acceleration, turn rate
export const MODES = { walk: [1.8, 6.5, 14, 12], bike: [7, 11, 5, 6], scooter: [6.5, 9.5, 6, 7], board: [5.5, 8.5, 5, 6], fly: [14, 34, 3, 5] };
export const MODE_LIST = ['walk', 'bike', 'scooter', 'board', 'fly'];
const turnTo = (cur, target, k) => { let d = ((target - cur + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return cur + d * Math.min(1, k); };

export function createPlayer(scene, world, look) {
  const av = makeAvatar(look), rides = { bike: makeBike(), scooter: makeScooter(), board: makeBoard() }, drone = makeDrone();
  for (const r of Object.values(rides)) { r.group.visible = false; av.group.add(r.group); }
  drone.group.visible = false; scene.add(av.group, drone.group);
  const SPAWN = world.spawn, p = { av, pos: new THREE.Vector3(SPAWN.x, 0.1, SPAWN.z), vy: 0, facing: SPAWN.yaw, speed: 0, grounded: true, mode: 'walk', speedMul: 1, vel: new THREE.Vector2(), inWater: false };
  Object.defineProperty(p, 'riding', { get: () => p.mode !== 'walk' && p.mode !== 'fly' });
  p.setMode = m => { if (!MODES[m]) return; const wasFly = p.mode === 'fly'; p.mode = m; for (const [k, r] of Object.entries(rides)) r.group.visible = k === m; av.group.visible = m !== 'fly'; drone.group.visible = m === 'fly';
    if (m === 'fly') { p.pos.y = Math.max(p.pos.y + 15, world.groundAt(p.pos.x, p.pos.z, 400) + 4); p.grounded = false; } else if (wasFly) p.vy = 0; };
  p.toggleRide = () => p.setMode(p.mode === 'walk' ? (p.lastRide || 'bike') : 'walk');
  p.teleport = (x, z) => { p.pos.set(x, world.groundAt(x, z, 2.5), z); world.collide(p.pos, 0.6); p.pos.y = world.groundAt(p.pos.x, p.pos.z, p.pos.y) + (p.mode === 'fly' ? 3 : 0); p.vy = 0; p.vel.set(0, 0); };
  // mx,mz: desired direction in world space (unit or zero); up: -1..1 climb in fly mode
  p.update = (dt, mx, mz, sprint, jump, up = 0) => {
    if (p.riding) p.lastRide = p.mode;
    const [base, fast, acc, turn] = MODES[p.mode], moving = mx || mz, max = (sprint ? fast : base) * p.speedMul, k = Math.min(1, acc * dt), fly = p.mode === 'fly';
    p.vel.x += ((moving ? mx * max : 0) - p.vel.x) * k; p.vel.y += ((moving ? mz * max : 0) - p.vel.y) * k;
    if (p.inWater && !fly) p.vel.multiplyScalar(1 - Math.min(1, 3 * dt));
    p.speed = p.vel.length();
    if (p.speed > 0.3) p.facing = turnTo(p.facing, Math.atan2(p.vel.x, p.vel.y), turn * dt);
    // sub-step so a fast ride cannot tunnel through a thin wall
    const steps = Math.max(1, Math.ceil(p.speed * dt / 0.3)), rad = fly ? .5 : .34;
    for (let s = 0; s < steps; s++) { const px = p.pos.x, pz = p.pos.z; p.pos.x += p.vel.x * dt / steps; p.pos.z += p.vel.y * dt / steps; world.collide(p.pos, rad); world.collide(p.pos, rad);
      if (world.inside(p.pos.x, p.pos.y + 0.6, p.pos.z)) { p.pos.x = px; p.pos.z = pz; p.vel.set(0, 0); break; } } // squeezed between two walls: stay put
    const g = world.groundAt(p.pos.x, p.pos.z, p.pos.y);
    if (fly) {
      p.vy += (up * max * .6 - p.vy) * Math.min(1, 4 * dt); p.pos.y = Math.min(300, Math.max(g + .6, p.pos.y + p.vy * dt)); p.grounded = false;
      if (world.inside(p.pos.x, p.pos.y, p.pos.z)) p.pos.y = world.groundAt(p.pos.x, p.pos.z, 400) + .6; // never end up inside a roof
      drone.group.position.set(p.pos.x, p.pos.y + .25 + Math.sin(performance.now() / 400) * .06, p.pos.z); drone.group.rotation.set(p.vel.y / 60, p.facing, -p.vel.x / 60);
      drone.rotors.forEach((r, i) => { r.rotation.y += dt * (40 + i); });
    } else {
      if (p.grounded && jump) { p.vy = JUMP; p.grounded = false; }
      if (!p.grounded || p.pos.y > g + 0.02) {
        p.vy -= GRAVITY * dt; p.pos.y += p.vy * dt;
        if (p.pos.y <= g) { p.pos.y = g; p.vy = 0; p.grounded = true; } else p.grounded = p.pos.y - g < 0.25 && p.vy <= 0 && p.vy > -2 ? p.grounded : false;
      } else { p.pos.y += (g - p.pos.y) * Math.min(1, 18 * dt); p.grounded = true; }
    }
    p.inWater = !fly && p.pos.y < -0.1;
    av.group.position.copy(p.pos); av.group.rotation.y = p.facing;
    av.animate(dt, p.speed, p.grounded, p.mode === 'walk' || fly ? false : p.mode === 'bike' ? true : p.mode);
  };
  p.state = () => ({ x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), r: +p.facing.toFixed(2), s: +p.speed.toFixed(1), b: MODE_LIST.indexOf(p.mode), g: p.grounded ? 1 : 0 });
  return p;
}

// Students and delivery robots that walk the sidewalk graph.
export function createCrowd(scene, world, count = 44) {
  const rand = rng(2024), { nodes } = world.graph, bots = [], tobors = [];
  const pick = a => a[rand() * a.length | 0];
  const central = nodes.filter(n => n.next.length && Math.hypot(n.x - world.spawn.x, n.z - world.spawn.z) < 420);
  const route = b => { const opts = b.to.next.filter(n => n !== b.from); const nx = opts.length ? pick(opts) : b.from; b.from = b.to; b.to = nx; b.off = (rand() - .5) * 2.6; };
  for (let k = 0; k < count; k++) {
    const look = randomLook(rand), av = makeAvatar(look), start = pick(k < count * .7 ? central : nodes);
    const b = { id: 'bot' + k, name: BOT_NAMES[k % BOT_NAMES.length] + (k >= BOT_NAMES.length ? ' ' + (1 + (k / BOT_NAMES.length | 0)) : ''), av, look, pos: new THREE.Vector3(start.x, 0, start.z), from: start, to: pick(start.next) || start, off: 0, facing: 0,
      base: rand() < .12 ? 6.2 : 1.5 + rand() * 1.4, riding: rand() < .1, wait: 0, mode: 'walk', speed: 0 };
    if (b.riding) { b.base = 7 + rand() * 3; const bk = makeBike(pick(['#154734', '#e87500', '#3a5a86', '#b3202a'])); av.group.add(bk.group); }
    const t = rand(); b.pos.x += (b.to.x - b.from.x) * t; b.pos.z += (b.to.z - b.from.z) * t;
    av.setName(b.name); scene.add(av.group); bots.push(b);
  }
  for (let k = 0; k < 12; k++) {
    const start = pick(central), g = makeTobor(); scene.add(g);
    tobors.push({ g, pos: new THREE.Vector3(start.x, 0.1, start.z), from: start, to: pick(start.next) || start, off: 1.6, facing: 0, base: 1.7, wait: 0 });
  }
  const step = (b, dt, player) => {
    if (b.wait > 0) { b.wait -= dt; b.speed = 0; return; }
    const dx = b.to.x - b.from.x, dz = b.to.z - b.from.z, l = Math.hypot(dx, dz) || 1;
    const tx = b.to.x - dz / l * b.off, tz = b.to.z + dx / l * b.off, ex = tx - b.pos.x, ez = tz - b.pos.z, d = Math.hypot(ex, ez);
    if (d < 0.8) { route(b); if (rand() < .08 && !b.riding) b.wait = 2 + rand() * 8; return; }
    let sp = b.base;
    // yield to the player instead of walking through them
    const px = player.pos.x - b.pos.x, pz = player.pos.z - b.pos.z, pd = Math.hypot(px, pz);
    if (pd < 1.1 && (px * ex + pz * ez) > 0) sp *= 0.15;
    b.speed = sp; b.pos.x += ex / d * sp * dt; b.pos.z += ez / d * sp * dt; b.facing = turnTo(b.facing, Math.atan2(ex, ez), 8 * dt);
  };
  const crowd = { bots, tobors };
  crowd.update = (dt, player, cam) => {
    for (const b of bots) {
      if (b.mode === 'walk') step(b, dt, player);
      b.pos.y = Math.max(0.1, world.groundAt(b.pos.x, b.pos.z, b.pos.y + 0.3));
      const g = b.av.group; g.position.copy(b.pos); g.rotation.y = b.facing;
      const dist = g.position.distanceTo(cam.position); g.visible = dist < 420;
      if (dist < 140) b.av.animate(dt, b.speed, true, b.riding);
      if (b.av.tag) b.av.tag.visible = crowd.showNames && dist < 60;
    }
    for (const t of tobors) { step(t, dt, player); t.g.position.copy(t.pos); t.g.rotation.y = t.facing; t.g.visible = t.g.position.distanceTo(cam.position) < 300; }
  };
  crowd.showNames = true;
  crowd.nearest = (pos, max) => { let best = null, bd = max; for (const b of bots) { if (b.mode !== 'walk') continue; const d = b.pos.distanceTo(pos); if (d < bd) { bd = d; best = b; } } return best; };
  return crowd;
}

// Other people connected to the same server.
export function createRemotes(scene) {
  const map = new Map(), R = { map };
  R.join = (id, name, look) => { if (map.has(id)) R.leave(id); const av = makeAvatar(look || {}); av.setName(name || 'Comet', '#ffd9a8'); const bike = makeBike('#154734'); bike.group.visible = false; av.group.add(bike.group); av.group.visible = false; scene.add(av.group); map.set(id, { av, bike, name, pos: new THREE.Vector3(), target: null, r: 0, s: 0, b: 0, g: 1 }); };
  R.leave = id => { const r = map.get(id); if (r) { scene.remove(r.av.group); map.delete(id); } };
  R.state = (id, s) => { const r = map.get(id); if (!r) return; if (!r.target) { r.pos.set(s.x, s.y, s.z); r.av.group.visible = true; } r.target = s; };
  R.update = dt => { for (const r of map.values()) { if (!r.target) continue; const t = r.target, k = Math.min(1, 10 * dt);
    r.pos.x += (t.x - r.pos.x) * k; r.pos.y += (t.y - r.pos.y) * k; r.pos.z += (t.z - r.pos.z) * k; r.r = turnTo(r.r, t.r, k);
    r.av.group.position.copy(r.pos); r.av.group.rotation.y = r.r; r.bike.group.visible = t.b === 1 || t.b === true; r.av.group.visible = t.b !== 4; r.av.animate(dt, t.s, !!t.g, t.b === 1 || t.b === true ? true : t.b === 2 ? 'scooter' : t.b === 3 ? 'board' : false); } };
  return R;
}

// A bot playing tag against the player.
export function tagStep(b, dt, player, world, botIsIt) {
  const dx = player.pos.x - b.pos.x, dz = player.pos.z - b.pos.z, d = Math.hypot(dx, dz) || 1;
  let vx = dx / d, vz = dz / d, sp = 6.6;
  if (!botIsIt) { // run away, veering so it does not just pin itself against a wall
    const veer = Math.sin(performance.now() / 900 + b.pos.x) * 0.9; vx = -dx / d * Math.cos(veer) + dz / d * Math.sin(veer); vz = -dz / d * Math.cos(veer) - dx / d * Math.sin(veer); sp = d < 14 ? 6.9 : 3.2;
  }
  const before = b.pos.clone();
  b.pos.x += vx * sp * dt; b.pos.z += vz * sp * dt; world.collide(b.pos, 0.34);
  const moved = Math.hypot(b.pos.x - before.x, b.pos.z - before.z);
  if (moved < sp * dt * 0.4) { b.pos.x += -vz * sp * dt; b.pos.z += vx * sp * dt; world.collide(b.pos, 0.34); } // slide along obstacles
  b.speed = sp; b.facing = turnTo(b.facing, Math.atan2(b.pos.x - before.x, b.pos.z - before.z), 10 * dt);
  return d;
}
