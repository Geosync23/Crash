/* What a wreck can run into along a railway: everything of jet/surface.js, and the line itself, felt as a smooth shape
   that follows the curve: the bed of ballast, bridge decks with their railings, tunnel walls and mouths, platforms.

     const S = new RailSolids(boxes, line, { deck, wall, on })     deck: Uint8Array per sample, 1 while the deck there still carries
     S.contact(shell)  S.bit(p, v, a, r)  S.any(x, y, z)           as in jet/surface.js
     boxes may carry { hp, W, snap(p, v) }: hp is the work in J they take before snap is called and they are out of the way
     S.on = { ballast(p, v, j), rail(s, side), scrape(p, v, j) }   told about what happens, for dust and noise */
import { Solids } from '../jet/surface.js';
import { rnd } from '../jet/shell.js';
const { abs, min, max, hypot, floor, round, sqrt } = Math;
export const BORE = { w: 2.7, spring: 2.5, top: 5.35 };          /* half width, height of the springing and of the crown above the rail */
export const DECK = { w: 2.75, rail: 1.15, y: -.3 };
/* masts, fences, lattice: solid, but no reason for a camera to move or for a road planner to ask; kept in S.posts, not in S.list */
const thin = b => b.part !== undefined && !b.big;
export class RailSolids extends Solids {
  constructor(list, line, o = {}) { super(list.filter(b => !thin(b))); this.posts = []; for (const b of list) if (thin(b)) this.put(b); this.L = line; Object.assign(this, { deck: null, wall: null, on: {} }, o); this.F = { x: 0, z: 0, c: 1, e: 0, k: 0, i: 0 }; this.q = { i: 0, side: 0, up: 0 }; this.probe = {}; }
  put(b) { if (!thin(b)) return super.put(b); if (this.posts.includes(b)) return; this.posts.push(b); const r = hypot(b.hl, b.hw); for (let j = floor((b.z - r) / 64); j <= floor((b.z + r) / 64); j++) for (let i = floor((b.x - r) / 64); i <= floor((b.x + r) / 64); i++) { const k = (j & 63) * 64 + (i & 63); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(b); } }
  drop(b) { if (!thin(b)) return super.drop(b); const i = this.posts.indexOf(b); if (i < 0) return; this.posts.splice(i, 1); for (const L of this.grid.values()) { const j = L.indexOf(b); if (j >= 0) L.splice(j, 1); } }
  /* line frame round a place; false when the line is further off than m */
  frame(x, y, z, m, hint) { const L = this.L, n = L.near(x, y, z, hint, this.probe); if (abs(n.side) > m || abs(n.up) > 90 && L.Q[round(n.s / L.h)] < 3) return false; const F = this.F, i = F.i = min(L.n, round(n.s / L.h)); F.x = L.X[i]; F.z = L.Z[i]; F.c = Math.cos(L.A[i]); F.e = Math.sin(L.A[i]); F.k = L.K[i]; return true; }
  /* a place in line terms, from the frame: i nearest sample, side, up. Two short steps instead of a search */
  local(F, x, y, z) {
    const L = this.L, q = this.q, n = L.n; let dx = x - F.x, dz = z - F.z, al = dx * F.c + dz * F.e, sd = dz * F.c - dx * F.e, i = F.i + round(al / max(.3, 1 - F.k * sd) / L.h); if (L.loop) i = (i % n + n) % n; else if (i < 0 || i > n) return null; const c = this.C[i], e = this.S[i]; dx = x - L.X[i]; dz = z - L.Z[i]; al = dx * c + dz * e; sd = dz * c - dx * e;
    if (abs(al) > .8) { i += round(al / max(.3, 1 - L.K[i] * sd) / L.h); if (L.loop) i = (i % n + n) % n; else if (i < 0 || i > n) return null; dx = x - L.X[i]; dz = z - L.Z[i]; sd = dz * this.C[i] - dx * this.S[i]; al = dx * this.C[i] + dz * this.S[i]; }
    q.i = i; q.side = sd; q.up = y - L.Y[i] - al * L.Sl[i] + sd * L.W[i]; return q;
  }
  get C() { return this.C_ ||= Float64Array.from(this.L.A, Math.cos); }
  get S() { return this.S_ ||= Float64Array.from(this.L.A, Math.sin); }
  /* the way out of the line's own shapes: fills this.o, true when inside something */
  shape(F, x, y, z) {
    const q = this.local(F, x, y, z); if (!q) return false; const { i, side, up } = q, L = this.L, k = L.Q[i], a = abs(side), o = this.o, sg = side < 0 ? -1 : 1, c = this.C[i], e = this.S[i]; o.b = null;
    const flat = d => { o.nx = o.nz = 0; o.ny = 1; o.d = d; return true; }, across = (d, s) => { o.nx = -e * s; o.ny = 0; o.nz = c * s; o.d = d; return true; }, H = L.halt;
    if (this.heaps && this.heaps.length) for (const h of this.heaps) { const t = this.heapAt(h, i * L.h, side) - up; if (t > 0 && t < 5) { o.b = this.earth; return flat(t); } }
    if (k === 5) { /* tunnel: walls push in, the vault pushes down; the mouths stop whatever misses them */
      const arch = up > BORE.spring ? BORE.w * sqrt(max(0, 1 - ((up - BORE.spring) / (BORE.top - BORE.spring)) ** 2)) : BORE.w; const w = this.mouth(i); if (w && w.d < 1.4 && up < 7.4 && a < 6.6 && (a > BORE.w + .05 || up > BORE.top)) { o.nx = c * w.e; o.ny = 0; o.nz = e * w.e; o.d = w.d; o.b = this.stone; return true; }
      if (up > 6.2 && a < 11) { const hv = L.land.sample(L.land.g.V, x, z) - y; if (hv > 0 && hv < 40) { o.b = this.stone; return flat(hv); } return false; } /* the hill above it */
      if (a > arch && a < BORE.w + 6) { o.b = this.stone; if (up > BORE.spring && a < BORE.w + .3) { const ny = -(up - BORE.spring) / (BORE.top - BORE.spring), nh = -side / BORE.w, l = hypot(ny, nh); o.nx = -e * nh / l; o.nz = c * nh / l; o.ny = ny / l; o.d = min(.6, (a - arch) * abs(nh) / l + .02); return true; } return across(min(a - BORE.w, 1.2), -sg); } }
    if (k === 3 || k === 4) { if (!this.deck || !this.deck[i]) return false; o.b = this.plate; if (a < DECK.w) { if (up < DECK.y && up > -1.3) return flat(DECK.y - up); if (this.wall && this.wall[i] && a > DECK.w - .22 && up < DECK.rail && up >= DECK.y) { o.b = this.parapet; o.at = i; return across(a - DECK.w + .22, -sg); } } return false; }
    if (a < 3 && up < -.24) { const top = a < 1.8 ? -.24 : -.24 - (a - 1.8) * .56; if (up < top && up > top - 1) { if (a < 1.8) flat(top - up); else { const l = 1 / hypot(1, .56); o.nx = -e * sg * .56 * l; o.nz = c * sg * .56 * l; o.ny = l; o.d = (top - up) * l; } o.b = this.stones; return true; } }
    if (H && up < H.h && up > -1.2) { const s = i * L.h; if (s > H.s0 && s < H.s1) { const u = side * H.side - H.gap; if (u > 0 && u < H.w) { o.b = this.stone; const t = H.h - up; return t < u && t < H.w - u ? flat(t) : u < H.w - u ? across(u, -H.side) : across(H.w - u, H.side); } } }
    return false;
  }
  mouth(i) { const s = i * this.L.h; for (const w of this.L.works) if (w.kind === 'tunnel' && s >= w.s0 - 1 && s <= w.s1 + 1) { const a = s - w.s0, b = w.s1 - s; return a < b ? { d: max(.05, a), e: -1 } : { d: max(.05, b), e: 1 }; } return null; }
  /* does the straight line from a to b (three numbers each) pass a standing box, however thin? pad: metres added all round. For cameras: a row of points
     along the line would miss a cabinet. Returns how far along, 0..1, or -1 */
  cut(a, b, pad = .15) {
    const X = min(a[0], b[0]) - 4, U = max(a[0], b[0]) + 4, Z = min(a[2], b[2]) - 4, W = max(a[2], b[2]) + 4, dy = b[1] - a[1]; let best = 2; for (const G of [this.list, this.posts]) for (const q of G) { /* thin things have a list of their own */
      const h = q.hl + q.hw; if (q.x < X - h || q.x > U + h || q.z < Z - h || q.z > W + h) continue; let lo = 0, hi = 1; const x = a[0] - q.x, z = a[2] - q.z, dx = b[0] - a[0], dz = b[2] - a[2];
      for (let k = 0; k < 3; k++) { const o = k === 0 ? x * q.c + z * q.s : k === 1 ? z * q.c - x * q.s : a[1] - (q.y0 + q.y1) / 2, d = k === 0 ? dx * q.c + dz * q.s : k === 1 ? dz * q.c - dx * q.s : dy, r = (k === 0 ? q.hl : k === 1 ? q.hw : (q.y1 - q.y0) / 2) + pad; if (abs(d) < 1e-7) { if (abs(o) > r) lo = 3; continue; } const u = (-r - o) / d, v = (r - o) / d; lo = max(lo, min(u, v)); hi = min(hi, max(u, v)); } if (lo <= hi && lo < best) best = lo; }
    return best > 1 ? -1 : best;
  }
  any(x, y, z) { const r = super.any(x, y, z); if (r) return r; return this.frame(x, y, z, 12) && this.shape(this.F, x, y, z) ? this.o : null; }
  contact(S) {
    const { p, v, w, nn } = S, W = S.line ||= { hit: [], F: { ...this.F }, near: false, s: undefined };
    this.boxes(S);
    if (S.tick % 48 === 0) { let m = 0, x = 0, y = 0, z = 0; for (let i = 0; i < nn; i += 7) { x += p[i * 3]; y += p[i * 3 + 1]; z += p[i * 3 + 2]; m++; } x /= m; y /= m; z /= m; let r = 0; for (let i = 0; i < nn; i += 7) r = max(r, abs(p[i * 3] - x) + abs(p[i * 3 + 2] - z)); W.near = this.frame(x, y, z, min(r, 60) + 9, W.s); if (W.near) { W.s = this.probe.s; Object.assign(W.F, this.F); /* on open track only what is lower than the rails can touch anything */ const L = this.L, m = Math.ceil(r / L.h) + 4; let top = -1e9, sp = !!this.heaps?.length; const H = L.halt; for (let j = -m; j <= m; j += 2) { let i = W.F.i + j; if (L.loop) i = (i % L.n + L.n) % L.n; else if (i < 0 || i > L.n) continue; if (L.Y[i] > top) top = L.Y[i]; if (L.Q[i] > 2 || H && i * L.h > H.s0 - 2 && i * L.h < H.s1 + 2) sp = true; } W.low = !sp; W.top = sp ? top + (L.id === 'mountain' ? 60 : 8) : top + .1; } else { W.s = undefined; W.hit.length = 0; } }
    if (!W.near) return; if ((S.tick & 3) === 0) { W.hit.length = 0; const gh = W.low ? S.gh : null; /* on open track the bed is never more than a metre above the land */ for (let i = 0; i < nn; i++) { const o = i * 3; if (p[o + 1] < W.top && !(gh && gh[i] > -1e8 && p[o + 1] - gh[i] > 1.3) && this.shape(W.F, p[o], p[o + 1], p[o + 2])) W.hit.push(i); } }
    for (let q = 0; q < W.hit.length; q++) { const i = W.hit[q], k = i * 3; if (!this.shape(W.F, p[k], p[k + 1], p[k + 2])) continue; this.push(S, i, k); }
  }
  push(S, i, k) {
    const { p, v, w } = S, { nx, ny, nz, d, b } = this.o, vn = v[k] * nx + v[k + 1] * ny + v[k + 2] * nz, tgt = min(d * 25, 2.5); if (vn >= tgt) return; const soft = b?.soft || 0, j = tgt - vn, tx = v[k] - vn * nx, ty = v[k + 1] - vn * ny, tz = v[k + 2] - vn * nz, s = hypot(tx, ty, tz), f = min(1, (b?.mu ?? .5) * j / (s + 1e-6));
    v[k] += nx * j - tx * f; v[k + 1] += ny * j - ty * f; v[k + 2] += nz * j - tz * f; S.slp[i] = 0; if (b && b.kind === 'ballast' && s > 3) { if (rnd() < .02) this.on.ballast?.([p[k], p[k + 1], p[k + 2]], [tx, ty, tz], j, this.q.i * this.L.h, this.q.side); }
    if (b && b.hp && vn < 0) { b.W = (b.W || 0) + (-vn) * j / w[i]; if (b.W > b.hp) { if (b === this.parapet) { b.W = 0; this.on.parapet?.(this.o.at, [p[k], p[k + 1], p[k + 2]], [v[k] - nx * j, v[k + 1], v[k + 2] - nz * j]); } else if (b.snap) { const f = b.snap; b.snap = null; f([p[k], p[k + 1], p[k + 2]], [v[k] - nx * j, v[k + 1] - ny * j, v[k + 2] - nz * j]); this.drop(b); const n = S.walls.near.indexOf(b); if (n >= 0) S.walls.near.splice(n, 1); } } }
    if (vn < -1) { S.hitE += j * j / w[i] * (1 - soft); S.crashed = true; if (vn < -14 && b && b.big) S.struck ??= i; if (S.ev.length < 400 && rnd() < .08 + j * .02) S.ev.push([2, p[k], p[k + 1], p[k + 2], v[k] + nx * 3, v[k + 1] + ny * 3 + 1, v[k + 2] + nz * 3, j, b && b.kind === 'ballast' ? 2 : b && b.kind === 'steel' ? 1 : 8]); }
  }
  /* the boxes of the parent class, with the ones that can be knocked over */
  boxes(S) {
    const { p, nn } = S, W = S.walls ||= { near: [], hit: [], on: false }; if (S.tick % 48 === 0) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9, y = 1e9, t = -1e9; for (let i = 0; i < nn; i++) { const o = i * 3; if (p[o] < a) a = p[o]; if (p[o] > b) b = p[o]; if (p[o + 2] < c) c = p[o + 2]; if (p[o + 2] > d) d = p[o + 2]; if (p[o + 1] < y) y = p[o + 1]; if (p[o + 1] > t) t = p[o + 1]; } W.near.length = 0; if (b - a < 1500 && d - c < 1500) { const s = new Set(); for (let j = floor((c - 6) / 64); j <= floor((d + 6) / 64); j++) for (let i = floor((a - 6) / 64); i <= floor((b + 6) / 64); i++) { const l = this.at(i * 64 + 1, j * 64 + 1); if (l) for (const q of l) if (!q.barn && y < q.y1 + 6 && t > q.y0 - 6) { const r = hypot(q.hl, q.hw) + 6; if (q.x > a - r && q.x < b + r && q.z > c - r && q.z < d + r) s.add(q); } } W.near.push(...s); } }
    if (!W.near.length) return; if ((S.tick & 3) === 0) { W.hit.length = 0; for (let i = 0; i < nn; i++) { const o = i * 3; for (const b of W.near) if (this.test(b, p[o], p[o + 1], p[o + 2])) { W.hit.push(i, b); break; } } } for (let q = 0; q < W.hit.length; q += 2) { const i = W.hit[q], k = i * 3; if (this.test(W.hit[q + 1], p[k], p[k + 1], p[k + 2])) this.push(S, i, k); }
  }
  bit(p, v, a, r) {
    if (this.list.length ? super.bit(p, v, a, r) : false) return true; const x = p[a], y = p[a + 1], z = p[a + 2], L = this.L, g = L.G[floor((z + 2560) / 32) * 160 + floor((x + 2560) / 32)]; if (!g) return false; const sp = abs(v[a]) + abs(v[a + 1]) + abs(v[a + 2]); if (sp < .05 ) return false; const at = this.nearby(x, z); if (at < 0) return false;
    if (!this.frame(x, y, z, 7, at) || !this.shape(this.F, x, y - r * .5, z)) return false; const { nx, ny, nz, d } = this.o, vn = v[a] * nx + v[a + 1] * ny + v[a + 2] * nz, q = min(d, .5); p[a] += nx * q; p[a + 1] += ny * q; p[a + 2] += nz * q; if (vn < 0) { const j = -1.28 * vn, k = ny > .5 ? .93 : .85; v[a] = (v[a] + nx * j) * k; v[a + 1] = (v[a + 1] + ny * j) * k; v[a + 2] = (v[a + 2] + nz * j) * k; } return true;
  }
  /* where the line is nearest, in squares of 8 m: the place to begin looking from; -1 when it is more than 24 m away and nothing of its own can be there */
  nearby(x, z) {
    let M = this.M_; if (!M) { const { X, Z, n } = this.L, D = new Float32Array(640 * 640).fill(1e9); M = this.M_ = new Int32Array(640 * 640).fill(-1); for (let i = 0; i <= n; i++) { const a = floor((X[i] + 2560) / 8), b = floor((Z[i] + 2560) / 8); for (let j = max(0, b - 4); j <= min(639, b + 4); j++) for (let k = max(0, a - 4); k <= min(639, a + 4); k++) { const d = hypot(k * 8 - 2556 - X[i], j * 8 - 2556 - Z[i]), o = j * 640 + k; if (d < D[o]) { D[o] = d; M[o] = i; } } } }
    if (!(x > -2560 && x < 2560 && z > -2560 && z < 2560)) return NaN; const i = M[floor((z + 2560) / 8) * 640 + floor((x + 2560) / 8)]; return i < 0 ? -1 : i * this.L.h;
  }
  materials() { this.stone = { kind: 'stone', mu: .5, big: true }; this.plate = { kind: 'steel', mu: .45, big: true }; this.stones = { kind: 'ballast', mu: .62, soft: .6 }; this.earth = { kind: 'ballast', mu: .7, soft: .8 }; this.parapet = { kind: 'steel', mu: .3, hp: 4.5e4, W: 0 }; return this; }
}
