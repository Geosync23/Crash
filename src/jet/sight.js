/* Line of sight for the outside cameras. The last word on every shot: is a tree, hedge, bale, building, vehicle or hill
   in the lens, or between the lens and the aircraft? If so, a camera that travels rises over it, and one that stands still,
   or cannot rise enough, moves to the nearest place that can see. Shots that already see are left exactly as they are. */
const { abs, min, max, hypot, cos, sin, floor, sqrt } = Math, TILE = 4096, C = 128, wrap = d => d - TILE * Math.round(d / TILE);
/* as drawn (treeGeo in world.js), in tree heights: crown radius, height of its middle, half its height */
const CROWN = [[.44, .6, .4], [.26, .5, .45], [.25, .42, .5], [.82, .45, .5]];
const TURNS = [0, .3, -.3, .6, -.6, .95, -.95, 1.35, -1.35, 1.8, -1.8, 2.3, -2.3, 2.8, -2.8, 3.14], LIFTS = [0, 2.5, 5, 8, 12, 17, 24];
export class Sight {
  constructor(get) { this.get = get; this.key = ''; this.reset(); this.stats = { checks: 0, moves: 0 }; }
  reset() { this.a = 0; this.r = 1; this.up = this.lift = 0; this.d = null; this.bad = 0; this.next = 0; this.moved = -9; }
  /* everything but trees, as boxes: { x, z, hl, hw, c, s, y0, y1 }; refreshed a few times a second */
  props(now, x, z) {
    if (this.B && now - this.bt < .3 && now >= this.bt) return this.B; this.bt = now; const { world: w, cars, trucks } = this.get(), L = this.B = [], add = (q, m) => { if (hypot(wrap(q.x - x), wrap(q.z - z)) < m) L.push(q); };
    for (const q of w.footprints ? w.footprints(x, z, 500) : w.solids?.list || []) if (q.kind !== 'plane') add(q, 500); if (w.city && !w.footprints) for (const q of w.city.footprints()) add(q, 500);
    for (const v of cars) if (!v.hid && v.x !== undefined) L.push({ x: v.x, z: v.z, hl: 3.4, hw: 3.4, c: 1, s: 0, y0: v.y - 1, y1: v.y + 3.3 }); for (const t of trucks) L.push({ x: t.x, z: t.z, hl: 4, hw: 4, c: 1, s: 0, y0: t.y - 1, y1: t.y + 3.6 });
    for (const b of w.bales || []) if (hypot(wrap(b[0] - x), wrap(b[2] - z)) < 160) L.push({ x: b[0], z: b[2], hl: .85, hw: .85, c: 1, s: 0, y0: b[1] - .2, y1: b[1] + 1.55 }); return L;
  }
  /* the crowns within 150 m of the subject, kept while it stays about there: a search asks for them thousands of times */
  near(x, z, now) {
    const n = this.get().world.felled.size, N = this.N; if (N && hypot(N.x - x, N.z - z) < 20 && N.n === n && now - N.t < 2 && now >= N.t) return; const L = []; this.N = null;
    this.crowns(x - 150, z, x + 150, z, 150, (a, b, y, r, ry) => { if (hypot(a - x, b - z) < 150 + r) L.push(a, b, y, r, ry); return false; }); this.N = { x, z, n, t: now, L };
  }
  /* calls f(x, z, y, r, ry) for each crown (an ellipsoid) in the cells the line a-b passes; stops when f says true */
  crowns(ax, az, bx, bz, m, f) {
    const { world: w } = this.get(); if (!w.D) return false; const N = this.N; if (N && hypot(ax - N.x, az - N.z) < 144 && hypot(bx - N.x, bz - N.z) < 144) { const L = N.L; for (let i = 0; i < L.length; i += 5) if (f(L[i], L[i + 1], L[i + 2], L[i + 3], L[i + 4])) return true; return false; } const x0 = floor((min(ax, bx) - m) / C), x1 = floor((max(ax, bx) + m) / C), z0 = floor((min(az, bz) - m) / C), z1 = floor((max(az, bz) + m) / C), dx = bx - ax, dz = bz - az, l = hypot(dx, dz) || 1;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const mx = (i + .5) * C, mz = (j + .5) * C; if (abs((mx - ax) * dz - (mz - az) * dx) / l > 91 + m) continue; const c = ((j & 31) << 5) + (i & 31);
      for (let k = w.cellAt[c], e = w.cellAt[c + 1]; k < e; k++) { let x = mx + wrap(w.D[k * 4] - mx), z = mz + wrap(w.D[k * 4 + 1] - mz); const q = w.D[k * 4 + 3], sp = floor(q / 64), h = q - sp * 64, [cr, cy, ch] = w.crown?.[sp] || CROWN[sp] || CROWN[0], r = cr * h; if (abs((x - ax) * dz - (z - az) * dx) / l > r + m + h * .62) continue; if (!w.stands(k, x, z)) continue; let y = w.D[k * 4 + 2] + cy * h, ry = ch * h; const d = w.felled.get(k); if (d && d[2]) { x += cos(d[0]) * h * .62; z += sin(d[0]) * h * .62; y = w.D[k * 4 + 2] + r * .6; ry = r; } if (f(x, z, y, r, ry)) return true; } } return false;
  }
  /* is anything within reach of the lens itself? */
  lens(P) {
    const h = this.get().world.height(P.x, P.z); if (P.y < h + .5) return true; for (const b of this.B) { const x = wrap(P.x - b.x), z = wrap(P.z - b.z), u = x * b.c + z * b.s, v = z * b.c - x * b.s; if (abs(u) < b.hl + 1.6 && abs(v) < b.hw + 1.6 && P.y < b.y1 + 1 && P.y > b.y0 - 1) return true; }
    return this.crowns(P.x, P.z, P.x, P.z, 3, (x, z, y, r, ry) => ((x - P.x) ** 2 + (z - P.z) ** 2) / (r + 2.2) ** 2 + (y - P.y) ** 2 / (ry + 1.6) ** 2 < 1);
  }
  /* is the line from P to T cut? what the aircraft lies in, right at T, does not count */
  cut(P, T) {
    const dx = T.x - P.x, dy = T.y - P.y, dz = T.z - P.z, l = hypot(dx, dy, dz) || 1, end = max(.3, 1 - 5 / l), { world: w } = this.get();
    for (const u of [.05, .12, .2, .3, .42, .54, .66, .78, .88]) if (u < end && w.height(P.x + dx * u, P.z + dz * u) > P.y + dy * u + .1) return true;
    for (const b of this.B) { const x = wrap(P.x - b.x), z = wrap(P.z - b.z), tx = x + dx, tz = z + dz, tu = tx * b.c + tz * b.s, tv = tz * b.c - tx * b.s; if (abs(tu) < b.hl + 1 && abs(tv) < b.hw + 1 && T.y < b.y1 + 1) { /* it is in there: only the side it came in by has a hole to look through */ if (this.back && -dx * this.back[0] - dz * this.back[1] < 0) return true; continue; } let a = 0, e = end; for (const [o, d, lo, hi] of [[x * b.c + z * b.s, dx * b.c + dz * b.s, -b.hl, b.hl], [z * b.c - x * b.s, dz * b.c - dx * b.s, -b.hw, b.hw], [P.y, dy, b.y0, b.y1]]) { if (abs(d) < 1e-6) { if (o < lo || o > hi) a = 2; continue; } let p = (lo - o) / d, q = (hi - o) / d; if (p > q) [p, q] = [q, p]; a = max(a, p); e = min(e, q); } if (a < e) return true; }
    return this.crowns(P.x, P.z, T.x, T.z, 1, (x, z, y, r, ry) => { r *= .95; const k = r / ry, X = P.x - x, Y = (P.y - y) * k, Z = P.z - z, D = dy * k, q = dx * dx + D * D + dz * dz || 1, u = max(0, min(end, -(X * dx + Y * D + Z * dz) / q)); return (X + dx * u) ** 2 + (Y + D * u) ** 2 + (Z + dz * u) ** 2 < r * r; });
  }
  /* 0 = clear view .. 1 = nothing to see, more with something in the lens */
  cost(P, pts, enough = 9) { this.stats.checks++; let c = 0, n = 0; for (const q of pts) n += q[1]; if (this.lens(P)) c = 1.2 * n; for (const [T, k] of pts) { if (c >= enough * n) break; if (this.cut(P, T)) c += k; } return c / n; }
  place(p, t, a, r, up, o) { const x = (p.x - t.x) * r, z = (p.z - t.z) * r, c = cos(a), s = sin(a); o.set(t.x + x * c - z * s, p.y + up, t.z + x * s + z * c); const h = this.get().world.height(o.x, o.z) + (a || r !== 1 ? 1.7 : .6); if (o.y < h) o.y = h; return o; }
  /* p: camera, t: subject, look: where it points (turned along). opt: key, parked, turn (may it move round?), cut, real, rt, pts [[V3, weight]], vel. Returns true when it jumped. */
  guard(...a) { const t0 = performance.now(), r = this.guard_(...a), d = performance.now() - t0; this.worst = max(this.worst || 0, d); return r; }
  guard_(p, t, look, { key, parked, turn = true, cut, real, rt, pts, vel, back }) {
    this.back = back;
    let jump = false; if (cut || key !== this.key) { this.key = key; this.reset(); } if (this.d && this.p0 && this.p0.distanceTo(p) > 25) this.reset(); (this.p0 ||= p.clone()).copy(p);
    this.props(real, t.x, t.z); const o = (this.o ||= p.clone()), at = (up = this.lift) => this.d ? o.copy(p).add(this.d) : this.place(p, t, this.a, this.r, up, o);
    if (real >= this.next || real < this.next - 1) { const first = this.next === 0; this.next = real + .1; this.near(t.x, t.z, real); let c = this.cost(at(), pts); if (!parked && !this.d) { if (c < 1 && vel) { const q = (this.q ||= p.clone()).copy(o); q.x += vel[0] * .35; q.z += vel[2] * .35; if (this.lens(q)) c += 1.2; } if (c > .3 || this.up > 0) { const L = LIFTS.find(L => this.cost(at(L), pts) < .25); const want = L ?? 0; if (L !== undefined) c = 0; this.up = want; if (first && L !== undefined) this.lift = want; } }
      this.bad = c > .34 ? this.bad + .1 : 0; if (turn && this.bad && (first || this.bad > .25 && real - this.moved > 1.1)) { let best = null, bs = c - .12; const wide = hypot(p.x - t.x, p.z - t.z) > 80; for (const r of wide ? [1, .7, .48] : [1, .7, 1.4]) for (const up of wide ? [0, 13, 28, 45] : [0, 5, 13, 26]) for (const a of TURNS) { const w = abs(a) * .05 + abs(r - 1) * .12 + up * .008; if (w >= bs) continue; const q = w + this.cost(this.place(p, t, a, r, up, o), pts, bs - w); if (q < bs) { bs = q; best = [a, r, up]; } }
        if (best) { this.place(p, t, ...best, o); this.stats.moves++; jump = true; this.moved = real; this.bad = 0; if (parked) this.d = o.clone().sub(p); else { [this.a, this.r, this.up] = best; this.lift = this.up; } } else this.moved = real; } }
    this.lift += (this.up - this.lift) * (1 - Math.exp(-rt * (this.up > this.lift ? 5 : .9))); at(); if (look && !this.d && this.a) { const x = look.x - t.x, z = look.z - t.z, c = cos(this.a), s = sin(this.a); look.x = t.x + x * c - z * s; look.z = t.z + x * s + z * c; } p.copy(o); return jump;
  }
}
