#!/usr/bin/env python3
"""Turn an OpenStreetMap extract of UT Dallas into data/campus.json for the game.

  curl -o map.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-96.764,32.975,-96.740,32.998"
  python3 tools/build_campus.py map.osm data/campus.json

Coordinates come out in metres: +x east, +z south, origin at the Plinth. Map data (c) OpenStreetMap contributors, ODbL.
"""
import json, math, random, sys
import xml.etree.ElementTree as ET
from collections import defaultdict

BBOX = (32.975, -96.764, 32.998, -96.740)  # south, west, north, east
LAT0, LON0 = 32.98730, -96.74837           # the Plinth
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110574
src, dst = sys.argv[1], sys.argv[2]
root = ET.parse(src).getroot()
rnd = random.Random(1969)

def proj(lat, lon): return (round((lon - LON0) * KX, 1), round(-(lat - LAT0) * KZ, 1))
nodes = {n.get('id'): proj(float(n.get('lat')), float(n.get('lon'))) for n in root.iter('node')}
tags = lambda e: {t.get('k'): t.get('v') for t in e.findall('tag')}
ways = {w.get('id'): w for w in root.iter('way')}
refs = lambda w: [r.get('ref') for r in w.findall('nd') if r.get('ref') in nodes]
pts = lambda w: [nodes[r] for r in refs(w)]
MINX, MAXZ = proj(BBOX[0], BBOX[1]); MAXX, MINZ = proj(BBOX[2], BBOX[3])
inbox = lambda p, m=0: MINX - m <= p[0] <= MAXX + m and MINZ - m <= p[1] <= MAXZ + m

def ring(p):
    if len(p) > 1 and p[0] == p[-1]: p = p[:-1]
    out = []
    for q in p:
        if not out or out[-1] != q: out.append(q)
    return out if len(out) >= 3 else None
def flat(p): return [c for q in p for c in q]
def area(p): return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2
def centroid(p): return (round(sum(q[0] for q in p) / len(p), 1), round(sum(q[1] for q in p) / len(p), 1))
def inside(pt, p):
    x, z = pt; c = False; j = len(p) - 1
    for i in range(len(p)):
        (xi, zi), (xj, zj) = p[i], p[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi: c = not c
        j = i
    return c
def num(v, d=None):
    try: return float(str(v).split()[0].replace('m', ''))
    except Exception: return d

# Recent projects that OpenStreetMap still tags as under construction or describes thinly. Facts from UT Dallas
# news (2024-2025 construction updates); heights are estimates from storeys. `status` shows in the HUD.
OVERRIDES = {
    'Comets LANding': dict(h=11.5, c='LAN', s='esports', sign='COMETS LANDING', face='n'),
    'Student Union / Student Success Center': dict(n='Student Success Center / Student Union', h=24, c='SSC', s='ssc', sign='STUDENT UNION', face='s'),
    'Performance Hall and Music Building': dict(n='Performance Hall & Music Building', h=17, c='PHM', s='white', status='Under construction · opening 2027', crane=True),
    'Charles and Nancy Davidson Building': dict(n='Charles and Nancy Davidson Building (JSOM 3)', h=15, c='JSOM3', s='glass'),
    'Naveen Jindal School of Management': dict(c='JSOM'),
    'Edith and Peter O\u2019Donnell Jr. Athenaeum': dict(n="O'Donnell Athenaeum · Crow Museum of Asian Art", h=12, c='ATH', s='white'),
    'Sciences Building': dict(h=21, s='glass'),
    'Parking Structure 3': dict(n='Parking Structure 3 · Visitor Center'),
}

out = dict(origin=[LAT0, LON0], bounds=[MINX, MAXX, MINZ, MAXZ], buildings=[], roofs=[], roads=[], walks=[], plazas=[], parking=[], grass=[],
           pitches=[], water=[], rails=[], platforms=[], trees=[], lamps=[], benches=[], flags=[], pois=[], cars=[], woods=[])

def height(t):
    h = num(t.get('height'))
    if h: return round(h, 1)
    lv = num(t.get('building:levels'))
    if lv: return round(lv * 4.2, 1)
    return {'house': 5, 'detached': 5, 'terrace': 6, 'garage': 3.2, 'shed': 2.8, 'roof': 4.5, 'apartments': 9, 'university': 9}.get(t.get('building'), 7)

def add_building(t, outer, holes=()):
    o = ring(outer)
    if not o or not inbox(centroid(o), 40) or abs(area(o)) < 6: return
    kind = t.get('building')
    if kind == 'construction': kind = t.get('construction', 'university')
    rings = [flat(o)] + [flat(r) for r in (ring(h) for h in holes) if r]
    if kind == 'roof' or t.get('amenity') == 'shelter':
        out['roofs'].append(dict(n=t.get('name', ''), h=min(height(t), 9), r=rings)); return
    b = dict(k=kind, h=height(t) if t.get('building') != 'construction' else 7, r=rings)
    if t.get('name'): b['n'] = t['name']
    if t.get('short_name'): b['c'] = t['short_name']
    # unnamed, raised and slim: a skybridge or covered link between buildings, so leave room to walk underneath
    xs, zs = [q[0] for q in o], [q[1] for q in o]
    if not t.get('name') and t.get('layer') in ('1', '2') and min(max(xs) - min(xs), max(zs) - min(zs)) < 12:
        b['y0'] = 4.5; b['h'] = max(b['h'], 8.5)
    ov = OVERRIDES.get(t.get('name', ''))
    if ov:
        b.update({k: v for k, v in ov.items() if k in ('n', 'h', 'c', 'status', 'crane', 'sign', 'face')})
        if 's' in ov: b['s'] = ov['s']
    out['buildings'].append(b)

def assemble(pieces):
    # Join open ways that share end nodes into closed rings (OSM often splits a long outline into several ways).
    pieces = [list(p) for p in pieces if len(p) >= 2]
    rings, changed = [], True
    while pieces:
        cur = pieces.pop(0)
        while cur[0] != cur[-1]:
            for i, q in enumerate(pieces):
                if q[0] == cur[-1]: cur += q[1:]
                elif q[-1] == cur[-1]: cur += q[-2::-1]
                elif q[-1] == cur[0]: cur = q + cur[1:]
                elif q[0] == cur[0]: cur = q[::-1] + cur[1:]
                else: continue
                pieces.pop(i); break
            else: break  # cannot close this one
        if cur[0] == cur[-1] and len(cur) > 3: rings.append(cur)
    return rings
dropped = []

campus = None
in_relation = set()
for r in root.iter('relation'):
    t = tags(r)
    if t.get('type') != 'multipolygon': continue
    mem = [(m.get('role'), ways.get(m.get('ref'))) for m in r.findall('member') if m.get('type') == 'way']
    to_pts = lambda rs: [[nodes[r] for r in ring if r in nodes] for ring in rs]
    outers = to_pts(assemble([refs(w) for role, w in mem if w is not None and role == 'outer']))
    inners = to_pts(assemble([refs(w) for role, w in mem if w is not None and role == 'inner']))
    if t.get('amenity') == 'university' and outers: campus = ring(max(outers, key=len))
    if 'building' in t:
        for role, w in mem:
            if w is not None: in_relation.add(w.get('id'))
        if not outers and t.get('name'): dropped.append(t['name'])
        for o in outers:
            if len(o) > 3 and o[0] == o[-1]:
                add_building(t, o, [h for h in inners if len(h) > 3 and inside(h[0], o)])

ROAD_W = dict(primary=16, secondary=14, tertiary=10.5, residential=7.5, unclassified=7.5, service=5.5, secondary_link=7, tertiary_link=6.5, primary_link=7)
WALK_W = dict(footway=2.6, path=2.2, cycleway=3, pedestrian=6, steps=2.6)
graph_ways, aisles, drive_segs, lots = [], [], [], []
for w in ways.values():
    t = tags(w); p = pts(w)
    if len(p) < 2 or 'indoor' in t or t.get('level') not in (None, '0'): continue
    closed = len(p) > 3 and p[0] == p[-1]
    if 'building' in t:
        if w.get('id') not in in_relation and closed: add_building(t, p)
        continue
    if t.get('amenity') == 'shelter' and closed: add_building(dict(t, building='roof'), p); continue
    hw = t.get('highway')
    if hw == 'construction': hw = t.get('construction')  # the new pedestrian mall etc. are finished by now
    if t.get('railway') == 'rail' and t.get('service') != 'crossover':
        out['rails'].append(dict(n=t.get('name', ''), b=1 if t.get('bridge') else 0, p=flat(p))); continue
    if (t.get('railway') == 'platform' or t.get('public_transport') == 'platform') and closed:
        r = ring(p)
        if r and inbox(centroid(r), 50): out['platforms'].append(dict(n=t.get('name', ''), r=flat(r)))
        continue
    if t.get('railway') == 'station' and closed:
        r = ring(p)
        if r: c = centroid(r); out['pois'].append(dict(n='DART Silver Line · ' + t.get('name', 'UT Dallas') + ' Station', k='station', x=c[0], z=c[1]))
        continue
    if hw:
        if not any(inbox(q) for q in p): continue
        if hw in WALK_W:
            if closed and t.get('area') == 'yes':
                out['plazas'].append(dict(n=t.get('name', ''), r=flat(ring(p)))); continue
            if t.get('tunnel') or t.get('layer') in ('1', '2', '-1'): continue
            out['walks'].append(dict(k=hw if t.get('footway') != 'crossing' else 'crossing', w=num(t.get('width'), WALK_W[hw]) if hw != 'footway' else WALK_W[hw], p=flat(p)))
            graph_ways.append(refs(w))
        elif hw in ROAD_W:
            if t.get('tunnel') or t.get('layer') in ('1', '2'): continue
            width = ROAD_W[hw]
            lanes = num(t.get('lanes'))
            if lanes and hw != 'service': width = max(width, lanes * 3.4 + 1)
            if t.get('service') in ('driveway', 'drive-through', 'alley'): width = 4
            d = dict(k=hw, w=width, p=flat(p))
            if t.get('name'): d['n'] = t['name']
            out['roads'].append(d)
            for a, b in zip(p, p[1:]): drive_segs.append((a, b))
            if t.get('service') == 'parking_aisle': aisles.append(p)
        continue
    if not closed: continue
    r = ring(p)
    if not r or not inbox(centroid(r), 30): continue
    if t.get('amenity') == 'parking' and t.get('parking') not in ('multi-storey', 'underground'): out['parking'].append(flat(r)); lots.append(r)
    elif t.get('natural') == 'water' or t.get('leisure') == 'swimming_pool' or t.get('amenity') == 'fountain':
        k = 'swim' if t.get('leisure') == 'swimming_pool' else t.get('water', 'pond')
        out['water'].append(dict(k=k, n=t.get('name', ''), r=flat(r)))
    elif t.get('leisure') == 'pitch': out['pitches'].append(dict(s=t.get('sport', ''), n=t.get('name', ''), r=flat(r)))
    elif t.get('natural') == 'wood' or t.get('landuse') == 'forest': out['woods'].append(flat(r))
    elif t.get('landuse') in ('grass', 'recreation_ground', 'village_green') or t.get('leisure') in ('park', 'garden', 'golf_course') or t.get('natural') in ('grassland', 'shrubbery'):
        out['grass'].append(dict(n=t.get('name', ''), k=t.get('leisure') or t.get('natural') or 'grass', r=flat(r)))

for n in root.iter('node'):
    t = tags(n)
    if not t: continue
    p = nodes[n.get('id')]
    if not inbox(p): continue
    if t.get('natural') == 'tree': out['trees'].append(p)
    elif t.get('highway') == 'street_lamp': out['lamps'].append(p)
    elif t.get('amenity') == 'bench': out['benches'].append(p)
    elif t.get('man_made') == 'flagpole': out['flags'].append(p)
    elif t.get('tourism') in ('artwork', 'attraction') or t.get('historic') or t.get('amenity') == 'fountain':
        out['pois'].append(dict(n=t.get('name', ''), k=t.get('artwork_type') or t.get('historic') or t.get('tourism') or t.get('amenity'), x=p[0], z=p[1]))
    elif t.get('amenity') in ('cafe', 'restaurant', 'fast_food') and t.get('name'):
        out['pois'].append(dict(n=t['name'], k='food', x=p[0], z=p[1]))

# ---- walking graph: the largest connected piece of the on-campus footpath network ----
on_campus = lambda p: campus is None or inside(p, campus)
adj = defaultdict(set)
for rf in graph_ways:
    for a, b in zip(rf, rf[1:]):
        if a != b and on_campus(nodes[a]) and on_campus(nodes[b]): adj[a].add(b); adj[b].add(a)
seen, best = set(), []
for s in list(adj):
    if s in seen: continue
    comp, stack = [], [s]; seen.add(s)
    while stack:
        u = stack.pop(); comp.append(u)
        for v in adj[u]:
            if v not in seen: seen.add(v); stack.append(v)
    if len(comp) > len(best): best = comp
idx = {r: i for i, r in enumerate(best)}
out['graph'] = dict(nodes=[nodes[r] for r in best], edges=sorted({tuple(sorted((idx[a], idx[b]))) for a in best for b in adj[a]}))

# ---- parked cars along parking aisles ----
CELL = 12; seg_grid = defaultdict(list)
for a, b in drive_segs:
    for gx in range(int(min(a[0], b[0]) // CELL) - 1, int(max(a[0], b[0]) // CELL) + 2):
        for gz in range(int(min(a[1], b[1]) // CELL) - 1, int(max(a[1], b[1]) // CELL) + 2): seg_grid[(gx, gz)].append((a, b))
def seg_dist(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]; l2 = dx * dx + dz * dz or 1e-9
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2))
    return math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t)
placed = defaultdict(list)
for p in aisles:
    for a, b in zip(p, p[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dz)
        if l < 6: continue
        ux, uz = dx / l, dz / l
        for side in (-1, 1):
            s = 2.2
            while s < l - 2.2:
                c = (a[0] + ux * s - uz * side * 5.6, a[1] + uz * s + ux * side * 5.6); s += 2.75
                if rnd.random() > 0.6 or not inbox(c) or not any(inside(c, lot) for lot in lots): continue
                g = (int(c[0] // CELL), int(c[1] // CELL))
                if any(seg_dist(c, sa, sb) < 4.6 for sa, sb in seg_grid[g]): continue
                if any(math.hypot(c[0] - q[0], c[1] - q[1]) < 2.4 for dg in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)) for q in placed[(g[0] + dg[0], g[1] + dg[1])]): continue
                placed[g].append(c); out['cars'].append([round(c[0], 1), round(c[1], 1), round(math.atan2(-uz * side, ux * side) + math.pi / 2, 2), rnd.randrange(7)])

# ---- the Silver Line: join the DART track pieces into one line for the train to run along ----
segs = [[(r['p'][k], r['p'][k + 1]) for k in range(0, len(r['p']), 2)] for r in out['rails'] if 'DART' in r['n']]
def merge(segs):
    segs = [list(x) for x in segs]
    changed = True
    while changed:
        changed = False
        for i in range(len(segs)):
            for j in range(len(segs)):
                if i == j or not segs[i] or not segs[j]: continue
                a, b = segs[i], segs[j]
                close = lambda p, q: math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5
                if close(a[-1], b[0]): segs[i] = a + b[1:]
                elif close(a[-1], b[-1]): segs[i] = a + b[-2::-1]
                elif close(a[0], b[-1]): segs[i] = b + a[1:]
                elif close(a[0], b[0]): segs[i] = b[::-1] + a[1:]
                else: continue
                segs[j] = []; changed = True
    return [x for x in segs if x]
lines = merge(segs)
if lines:
    line = max(lines, key=lambda l: sum(math.hypot(l[k + 1][0] - l[k][0], l[k + 1][1] - l[k][1]) for k in range(len(l) - 1)))
    out['train'] = flat([q for q in line if inbox(q, 400)])
out['rails'] = [r for r in out['rails'] if any(inbox((r['p'][k], r['p'][k + 1]), 300) for k in range(0, len(r['p']), 2))]

out['campus'] = flat(campus) if campus else []
out['graph']['nodes'] = flat(out['graph']['nodes']); out['graph']['edges'] = flat(out['graph']['edges'])
for k in ('trees', 'lamps', 'benches', 'flags'): out[k] = flat(out[k])
json.dump(out, open(dst, 'w'), separators=(',', ':'))
print('relations that still could not be closed:', dropped)
print({k: (len(v) if hasattr(v, '__len__') else v) for k, v in out.items()}, 'graph nodes', len(best))
