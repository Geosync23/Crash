// Diggable ground: a 640 x 160 m strip of 25 cm cells laid along the crash. Each cell holds how far the surface has moved
// and how churned it is. Wreckage that overloads the soil pushes it down; the spoil is shoved ahead and aside, then slumps.
import { room } from './arena.js';
import { digger } from './fast.js';
export const NX = 2560, NZ = 640, CELL = .25, TC = 40, TX = NX / TC, TZ = NZ / TC, PERIOD = 4096;
export const GRIP = { wall: .5 }; // steepest wall wreckage feels: loose soil gives way instead of stopping it dead
const wrap = d => d - PERIOD * Math.round(d / PERIOD), HX = NX * CELL / 2, HZ = NZ * CELL / 2;
export class Soil {
  constructor(base) { this.base = base; this.D = room(Float32Array, NX * NZ * 2); this.touched = room(Uint8Array, TX * TZ); this.active = room(Uint8Array, TX * TZ); this.dirtyT = new Uint8Array(TX * TZ); this.flag = room(Uint8Array, NX * NZ); this.list = room(Int32Array, NX * NZ); this.m = 0; /* cells that changed since the last tick */ this.log = []; this.live = false; this.x = this.z = this.s = 0; this.c = 1; this.gx = this.gz = 0; this.last = 0; this.n = 0; this.maskDirty = true; this.moved = 0; this.floor = -2.2; }
  place(x, z, c, s) { this.reset(); this.log.length = 0; const l = Math.hypot(c, s) || 1; this.x = x; this.z = z; this.c = c / l; this.s = s / l; this.live = true; this.last = 0; this.moved = 0; this.survey(); }
  off() { this.reset(); this.log.length = 0; this.live = false; }
  reset() { const { D, touched } = this; for (let t = 0; t < touched.length; t++) if (touched[t]) { const i0 = t % TX * TC, j0 = (t / TX | 0) * TC; for (let j = 0; j < TC; j++) D.fill(0, ((j0 + j) * NX + i0) * 2, ((j0 + j) * NX + i0 + TC) * 2); touched[t] = 0; this.dirtyT[t] = 1; } this.active.fill(0); for (let q = 0; q < this.m; q++) this.flag[this.list[q]] = 0; this.m = 0; this.n = 0; this.maskDirty = true; }
  stuck(i, j) { const u = (i + .5) * CELL - HX, v = (j + .5) * CELL - HZ; return this.lock(this.x + u * this.c - v * this.s, this.z + u * this.s + v * this.c); }
  // is there anything in the strip that cannot be dug at all?
  survey() { this.locked = false; if (this.lock) for (let j = 2; j < NZ && !this.locked; j += 24) for (let i = 2; i < NX; i += 24) if (this.stuck(i, j)) { this.locked = true; break; } }
  inside(x, z) { if (!this.live) return false; const a = wrap(x - this.x), b = wrap(z - this.z), u = a * this.c + b * this.s, v = b * this.c - a * this.s; return u > 1.5 - HX && u < HX - 1.5 && v > 1.5 - HZ && v < HZ - 1.5; }
  // the same again for the spot just asked about (height() has usually been there a moment before)
  again(x, z) { return this.live && this.qx === x && this.qz === z ? this.hold : this.at(x, z); }
  // surface offset at a point; slope left in gx, gz (world axes)
  at(x, z) {
    this.gx = this.gz = 0; if (!this.live) return 0; this.qx = x; this.qz = z; this.hold = 0; let a = x - this.x, b = z - this.z; if (a > 2048 || a < -2048) a = wrap(a); if (b > 2048 || b < -2048) b = wrap(b); const u = (a * this.c + b * this.s + HX) * 4 - .5, v = (b * this.c - a * this.s + HZ) * 4 - .5; if (!(u >= 0 && v >= 0 && u < NX - 1 && v < NZ - 1)) return 0;
    const i = u | 0, j = v | 0; if (!this.touched[(j / TC | 0) * TX + (i / TC | 0)]) return 0; const D = this.D, o = (j * NX + i) * 2, p = u - i, q = v - j, A = D[o], B = D[o + 2], C = D[o + NX * 2], E = D[o + NX * 2 + 2]; let du = ((B - A) * (1 - q) + (E - C) * q) * 4, dv = ((C - A) * (1 - p) + (E - B) * p) * 4; if (du * du + dv * dv > GRIP.wall * GRIP.wall * .999) { const m = Math.hypot(du, dv); if (m > GRIP.wall) { du *= GRIP.wall / m; dv *= GRIP.wall / m; } }
    this.gx = du * this.c - dv * this.s; this.gz = du * this.s + dv * this.c; return this.hold = (A * (1 - p) + B * p) * (1 - q) + (C * (1 - p) + E * p) * q;
  }
  put(i, j, h, d) { // every write goes through here: keeps a clear margin so touched blocks always meet untouched ground level
    if (i < 6 || j < 6 || i > NX - 7 || j > NZ - 7) return;
    if (h < 0 && this.locked && this.D[(j * NX + i) * 2] + h < 0 && this.stuck(i, j)) return; /* tarmac and rock do not dig */
    const k = j * NX + i, D = this.D; if (h) D[k * 2] = Math.max(this.floor, Math.min(1.1, D[k * 2] + h)); if (d > D[k * 2 + 1]) D[k * 2 + 1] = d; if (!this.flag[k]) { this.flag[k] = 1; this.list[this.m++] = k; }
    const a = (i - 4) / TC | 0, b = (i + 4) / TC | 0, c = (j - 4) / TC | 0, e = (j + 4) / TC | 0; for (let y = c; y <= e; y++) for (let x = a; x <= b; x++) { const t = y * TX + x; if (!this.touched[t]) { this.touched[t] = 1; this.maskDirty = true; } this.active[t] = 1; }
  }
  // press a body of radius r at height y into the soil, moving at (vx, vz)
  dig(x, y, z, r, vx, vz, rate = .7) {
    const a = wrap(x - this.x), b = wrap(z - this.z), u = (a * this.c + b * this.s + HX) * 4 - .5, v = (b * this.c - a * this.s + HZ) * 4 - .5; if (!(u > 8 && v > 8 && u < NX - 9 && v < NZ - 9)) return 0; const rel = y - this.base(x, z), D = this.D, R = r * 4; let V = 0;
    for (let j = Math.ceil(v - R); j <= v + R; j++) for (let i = Math.ceil(u - R); i <= u + R; i++) { const q = ((i - u) ** 2 + (j - v) ** 2) / (R * R); if (q > 1) continue; const h = D[(j * NX + i) * 2], over = h - (rel + q * r * .45); if (over <= .004) continue; const e = Math.min(over * rate, .16); this.put(i, j, -e, Math.min(1, .55 + (e - h) * 1.6)); V += e; }
    if (V < 1e-3) return 0; this.moved += V * CELL * CELL; let du = vx * this.c + vz * this.s, dv = vz * this.c - vx * this.s; const s = Math.hypot(du, dv); if (s > 1) { du /= s; dv /= s; } else { const q = Math.random() * 6.283; du = Math.cos(q); dv = Math.sin(q); }
    for (const [f, g, k] of [[.55, .95, .26], [.55, -.95, .26], [1.25, .3, .13], [1.25, -.3, .13]]) this.heap(u + (du * f - dv * g) * (R + 1), v + (dv * f + du * g) * (R + 1), V * k); return V;
  }
  heap(u, v, V) { const i = Math.round(u), j = Math.round(v); if (i < 8 || j < 8 || i > NX - 9 || j > NZ - 9) return; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const w = (x ? .5 : 1) * (y ? .5 : 1) / 4, h = V * w; if (h > 1e-4) this.put(i + x, j + y, h, Math.min(.75, .2 + (this.D[((j + y) * NX + i + x) * 2] + h) * 5)); } }
  scuff(x, z, d) { const a = wrap(x - this.x), b = wrap(z - this.z), i = Math.round((a * this.c + b * this.s + HX) * 4 - .5), j = Math.round((b * this.c - a * this.s + HZ) * 4 - .5); this.put(i, j, 0, d); this.put(i + 1, j, 0, d * .6); this.put(i, j + 1, 0, d * .6); }
  spade() { if (this.locked || this.X === null) return false; this.X ??= digger(this); if (!this.X) return false; const X = this.X; this.lend(X); X.slump(); this.take(X); return true; }
  /* the compiled versions of put, dig and slump (fast.js) work on the same arrays; these two hand over what they count */
  lend(X) { X.spade(this.locked ? 1 : 0, this.flag.byteOffset, this.list.byteOffset, this.active.byteOffset, this.floor, this.m); }
  take(X) { this.m = X.ncell.value; if (X.mask.value) this.maskDirty = true; this.moved += X.moved.value; }
  slump() { // loose soil will not stand steeper than its angle of repose; undisturbed soil holds a steeper wall
    const { D, active } = this; for (let t = 0; t < active.length; t++) { if (!active[t]) continue; let m = 0; const i0 = Math.max(6, t % TX * TC), j0 = Math.max(6, (t / TX | 0) * TC), i1 = Math.min(NX - 7, (t % TX + 1) * TC), j1 = Math.min(NZ - 7, ((t / TX | 0) + 1) * TC);
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = (j * NX + i) * 2, h = D[k]; for (let e = 0; e < 2; e++) { const n = e ? k + NX * 2 : k + 2, d = h - D[n]; if (d < .17 && d > -.17) continue; const hi = d > 0 ? k : n, lim = D[hi + 1] > .3 ? .17 : .34, x = Math.abs(d) - lim; if (x <= .004) continue; const f = Math.min(x * .3, .06) * (d > 0 ? 1 : -1), a = d > 0 ? D[k + 1] : D[n + 1]; this.put(i, j, -f, d > 0 ? .45 : Math.min(.7, a)); this.put(e ? i : i + 1, e ? j + 1 : j, f, d > 0 ? Math.min(.7, Math.max(a, .4)) : .45); m++; } }
      if (!m) active[t] = 0; }
  }
  // settle and log what changed; returns the log entry number, or -1
  tick(t) { if (!this.live || t - this.last < 1 / 60) return -1; this.last = t; if (!this.spade()) this.slump(); const n = this.m; if (!n) return -1; const I = this.list.slice(0, n), F = new Float32Array(n * 2); for (let q = 0; q < n; q++) { const k = I[q]; F[q * 2] = this.D[k * 2]; F[q * 2 + 1] = this.D[k * 2 + 1]; this.flag[k] = 0; this.see(k); } this.m = 0; this.log.push([I, F]); this.n = this.log.length; return this.n - 1; }
  see(k) { const i = k % NX, j = k / NX | 0; this.dirtyT[(j / TC | 0) * TX + (i / TC | 0)] = 1; }
  play(e) { if (!this.log[e]) return; const [I, F] = this.log[e]; for (let q = 0; q < I.length; q++) { const k = I[q], i = k % NX, j = k / NX | 0; this.D[k * 2] = F[q * 2]; this.D[k * 2 + 1] = F[q * 2 + 1]; this.see(k); const a = (i - 4) / TC | 0, b = (i + 4) / TC | 0, c = (j - 4) / TC | 0, g = (j + 4) / TC | 0; for (let y = c; y <= g; y++) for (let x = a; x <= b; x++) if (!this.touched[y * TX + x]) { this.touched[y * TX + x] = 1; this.maskDirty = true; } } this.n = e + 1; }
  finish() { for (let e = this.n; e < this.log.length; e++) this.play(e); }
  get bytes() { let b = 0; for (const [I, F] of this.log) b += I.byteLength + F.byteLength; return b; }
}
