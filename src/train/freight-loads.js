/* What a freight wagon carries, once it stops being carried. Extends Load (load.js) with
     round things   logs, pipes, coils: cylinders that roll, stack and knock each other about     item: { round: 'x' | 'z', kg }
     lumps          coal, gravel, grain: they lie in the wagon as a heap and pour out of it       item: { lump: true, kg }
                    { bed: true }: the settled bottom of the heap, which only goes when the wagon tips over
     glued things   a crate, a car, a yacht made of parts that ride on it until it is hit hard    item: { host: the item it belongs to, tough: m/s }
     inner things   what is in a closed container is not drawn until the wagon is damaged         item: { inner: true }, placed after all others
     shell nodes    an item with how 'node' hangs on points of a container                        (holder() in look-kit.js)
   Made by main.js in place of Load when a train's LOOK has a `Load`. Everything loose is an ordinary item, so replays need nothing extra.
     sliding doors  once such a door has flown off, whatever is inside can leave through the doorway   item: { gate: side, dx: middle }
   A load that has come off takes its weight with it (shed() in wagons.js). */
import { Load } from './load.js';
import { TYPES } from '../jet/debris.js';
import { shed } from './wagons.js';
const { hypot, min, max, abs, sqrt, floor } = Math, R = Math.random, rr = (a, b) => a + (b - a) * R();
const turn = (q, x, y, z, o) => { const a = 2 * (q[1] * z - q[2] * y), b = 2 * (q[2] * x - q[0] * z), c = 2 * (q[0] * y - q[1] * x); o[0] = x + q[3] * a + q[1] * c - q[2] * b; o[1] = y + q[3] * b + q[2] * a - q[0] * c; o[2] = z + q[3] * c + q[0] * b - q[1] * a; return o; };
const A = [0, 0, 0], B = [0, 0, 0], N = [0, 1, 0], M = 1023, hash = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & M;

export class FreightLoad extends Load {
  constructor(car, scene, world, haze, look) {
    super(car, scene, world, haze, look);
    const L = this.items, J = car.J, by = new Map(L.filter(c => c.tok).map(c => [c.tok, c])); for (const c of L) if (c.host) c.host = by.get(c.host); this.rolls = L.filter(c => c.round || c.lump); this.plain = L.filter(c => !c.round && !c.lump); this.kids = L.filter(c => c.host); this.hosts = [...new Set(this.kids.map(c => c.host))];
    for (const c of L) {
      if (c.g !== undefined) c.grip = c.g * rr(.8, 1.25); if (c.host) c.grip = 0; if (c.tip !== undefined) c.tilt = c.tip;
      if (c.round) { c.rad = c.h[1]; c.half = c.round === 'x' ? c.h[0] : c.h[2]; c.ia = 1 / (c.hollow ? .9 : .5) / c.rad ** 2; c.ip = 1 / ((3 * c.rad ** 2 + 4 * c.half ** 2) / 12); c.ax = [1, 0, 0]; }
      if (c.lump) { c.rad = (c.h[0] + c.h[1] + c.h[2]) / 3 * .92; c.half = 0; c.ia = c.ip = 1 / (.4 * c.rad ** 2); }
    }
    for (const c of this.kids) { const h = c.host, s = Math.sin(-h.yaw / 2), k = Math.cos(-h.yaw / 2); c.off = turn([0, s, 0, k], c.x[0] - h.x[0], c.x[1] - h.x[1], c.x[2] - h.x[2], [0, 0, 0]); const d = (c.yaw - h.yaw) / 2; c.oq = [0, Math.sin(d), 0, Math.cos(d)]; (h.kids ||= []).push(c); }
    /* closed cargo sits at the end of the mesh and is left out while nobody can see it */
    const at = L.findIndex(c => c.inner); this.all = this.m.geometry.attributes.position.count; this.outerV = at < 0 ? this.all : L.slice(0, at).reduce((a, c) => a + TYPES[c.type][3].reduce((p, g) => p + g.attributes.position.count, 0), 0); this.outer = Math.round(this.outerV / 3);
    this.head = new Int32Array(M + 1); this.link = new Int32Array(this.rolls.length + 1); this.pairs = new Int32Array(this.rolls.length * 16); this.pn = 0; this.beat = 0; this.gates = L.filter(c => c.gate); this.stakes = J.tub?.deck ? L.filter(c => c.stake) : []; this.F = Array.from({ length: J.NR }, () => new Float64Array(15)); this.reset2();
  }
  reset2() { this.held = this.settled = true; if (this.S) this.S.gone = 0; this.pn = 0; this.shown = null; if (this.items) for (const c of this.items) { c.last = null; c.shed = false; c.told = false; } }
  reset() { super.reset(); this.reset2(); }

  /* ---- glued parts ---- */
  ride(c) { const h = c.host; if (!h) return super.ride(c); turn(h.q, c.off[0], c.off[1], c.off[2], A); for (let k = 0; k < 3; k++) c.p[k] = h.p[k] + A[k]; const [x, y, z, w] = h.q, [a, b, d, e] = c.oq; c.q[0] = w * a + x * e + y * d - z * b; c.q[1] = w * b - x * d + y * e + z * a; c.q[2] = w * d + x * b - y * a + z * e; c.q[3] = w * e - x * a - y * b - z * d; }
  free(c, cb) {
    if (c.host) { if (!c.host.on) this.free(c.host, cb); return; }
    super.free(c, cb); const V = this.S.v, a = c.a; if (c.round || c.lump || c.kg > 150) for (let k = 0; k < 3; k++) { c.v[k] = (V[a[0] * 3 + k] + V[a[1] * 3 + k] + V[a[2] * 3 + k]) / 3 + rr(-.3, .3); c.w[k] = rr(-.2, .2); }
    if (c.stake || c.how === 'node') c.in = 0; else if (c.round || c.lump) c.in = 1; else if (this.car.J.tub?.deck) c.in = 0; if (c.kg && !c.shed) { c.shed = true; if (c.how !== 'node') shed(this.car, c.kg); } c.last = null; if (c.stake) this.held = false;
  }
  /* a hard knock shakes the parts off, the loosest first */
  crack(cb) {
    for (const h of this.hosts) { if (!h.on || h.asleep) continue; if (h.last) { const d = hypot(h.v[0] - h.last[0], h.v[1] - h.last[1], h.v[2] - h.last[2]) - .4; if (d > 1.2) for (const c of h.kids) if (!c.on && d * rr(.6, 1.4) > c.tough) this.part(c, h, d, cb); } (h.last ||= [0, 0, 0]); for (let k = 0; k < 3; k++) h.last[k] = h.v[k]; }
  }
  part(c, h, d, cb) {
    this.ride(c); const x = c.p[0] - h.p[0], y = c.p[1] - h.p[1], z = c.p[2] - h.p[2], s = min(3, d * .22); c.on = true; c.asleep = false; c.still = 0; c.t = this.S.time; this.loose++; c.in = 0; c.last = null; const l = hypot(x, y, z) + .2;
    c.v = [h.v[0] + h.w[1] * z - h.w[2] * y + x / l * s + rr(-1, 1), h.v[1] + h.w[2] * x - h.w[0] * z + y / l * s + rr(0, 1.5), h.v[2] + h.w[0] * y - h.w[1] * x + z / l * s + rr(-1, 1)]; c.w = [h.w[0] + rr(-3, 3), h.w[1] + rr(-3, 3), h.w[2] + rr(-3, 3)]; if (cb && c.claim) cb(c);
  }
  check(dt, onFree) {
    /* one stake or strap gone: the whole stack is free to go */
    super.check(dt, onFree); this.onFree = onFree; if (this.stakes.length) { const a = this.gs || 0, up = this.car.m[4]; if (this.held && (a > 2.6 || up < .72 || this.stakes.some(c => c.on))) { this.held = false; for (const c of this.stakes) if (!c.on && R() < .6) this.free(c, onFree); } if (!this.held) for (const c of this.rolls) if (!c.on) this.free(c, onFree); }
    /* a heap does not hang on to its wagon: once the wagon leans or a sheet beside it opens, it runs */
    else if (this.rolls.length && this.rolls[0].lump) { const up = this.car.m[4]; if (up < .86 || (this.gs || 0) > 3 || this.S.tears > 3) { let n = 24; for (const c of this.rolls) if (!c.on && !c.bed && n-- > 0) this.free(c, onFree); } if (this.settled && (up < .5 || (this.gs || 0) > 14)) { this.settled = false; for (const c of this.rolls) if (c.bed && !c.on) this.free(c, onFree); } }
  }

  /* ---- time ---- */
  step(dt, at, of) { const L = this.items; this.items = this.plain; super.step(dt, at, of); this.items = L; const n = this.awake; if (this.hosts.length) this.crack(this.onFree); if (this.gates.length && at === 0) this.leave(); if (this.rolls.length && this.loose) this.roll(dt); this.awake = n + (this.rolling || 0); }
  /* is there an open doorway in this bay, on this side? */
  gate(i, s) { for (const d of this.gates) if (d.on && d.gate === s) { const x = (this.car.J.XS[i] + this.car.J.XS[i + 1]) / 2; if (abs(x - d.dx) < 1.35) return true; } return false; }
  leave() { if (!this.gates.some(d => d.on)) return; this.frames(); for (const c of this.plain) { if (!c.on || !c.in || c.asleep || c.bay === undefined) continue; const F = this.F[c.bay], side = (c.p[0] - F[0]) * F[6] + (c.p[1] - F[1]) * F[7] + (c.p[2] - F[2]) * F[8]; if (abs(side) > .85 && this.gate(c.bay, side > 0 ? 1 : -1)) c.in = 0; } }
  /* the floor under the load, ring by ring: middle of the floor, along, up, right, and how fast it moves */
  frames() {
    const { S, J } = this.car, { p, v } = S, { ring, NA, NR } = J, h = NA >> 1, q = NA >> 2, deck = J.tub?.deck; for (let i = 0; i < NR; i++) { const F = this.F[i], r = ring[i], t = r[0] * 3, b = r[h] * 3, a = r[q] * 3, c = r[NA - q] * 3, o = deck ? t : b; let ux = p[t] - p[b], uy = p[t + 1] - p[b + 1], uz = p[t + 2] - p[b + 2], l = 1 / (hypot(ux, uy, uz) + 1e-6); ux *= l; uy *= l; uz *= l; let x = p[a] - p[c], y = p[a + 1] - p[c + 1], z = p[a + 2] - p[c + 2]; const d = x * ux + y * uy + z * uz; x -= ux * d; y -= uy * d; z -= uz * d; l = 1 / (hypot(x, y, z) + 1e-6); F[0] = p[o]; F[1] = p[o + 1]; F[2] = p[o + 2]; F[3] = ux; F[4] = uy; F[5] = uz; F[6] = x * l; F[7] = y * l; F[8] = z * l; F[9] = (v[a] + v[c]) / 2; F[10] = (v[a + 1] + v[c + 1]) / 2; F[11] = (v[a + 2] + v[c + 2]) / 2; F[12] = d; }
  }
  roll(dt) {
    const { rolls: L, g, S } = this, J = this.car.J, tub = J.tub; let awake = 0, any = 0; this.beat++; for (const c of L) if (c.on && !c.asleep) { any++; } this.rolling = any; if (!any) return;
    if (tub) this.frames();
    for (const c of L) {
      if (!c.on || c.asleep) continue; const { p, v, w, q } = c; awake++; v[1] -= 9.81 * this.grav * dt; const sp = hypot(v[0], v[1], v[2]), dr = 1 / (1 + dt * .005 * sp); for (let k = 0; k < 3; k++) { v[k] *= dr; p[k] += v[k] * dt; }
      const hx = w[0] * dt / 2, hy = w[1] * dt / 2, hz = w[2] * dt / 2, [x, y, z, s] = q; q[0] = x + hx * s + hy * z - hz * y; q[1] = y + hy * s + hz * x - hx * z; q[2] = z + hz * s + hx * y - hy * x; q[3] = s - hx * x - hy * y - hz * z; const l = 1 / hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; if (c.round) c.round === 'x' ? turn(q, 1, 0, 0, c.ax) : turn(q, 0, 0, 1, c.ax);
      c.hits = 0; if (tub && c.in) this.inside(c, dt, tub, J);
      if (g.sea) g.sea.float(p, v, w, 0, dt, c.kg > 200 && c.type[0] !== 'f' ? .25 : c.floats ? 1.3 : .25); if (g.solids && g.solids.bit(p, v, 0, c.rad)) c.hits++; if (g.brick && g.brick(p, v, 0, c.rad)) c.hits++; if (g.wood && g.wood.bit(p, v, 0, c.rad)) c.hits++;
      if (g.over ? !g.over(p[0], p[1] - c.half, p[2]) : p[1] < (g.ceil || g.maxHeight + 2) + c.half) this.land(c, dt); if (!c.in && S.head && S.crashed && ((this.beat + c.rad * 99 | 0) & 1) === 0) this.metal(c, S);
    }
    if (L.length > 1) { if (this.beat % 3 === 1) this.meet(); this.knock(dt); }
    for (const c of L) { if (!c.on || c.asleep) continue; const { v, w } = c, a = hypot(v[0], v[1], v[2]), b = hypot(w[0], w[1], w[2]); if (b > 40) for (let k = 0; k < 3; k++) w[k] *= 40 / b; if (c.hits && a < .28 && b < .9 && (!c.in || this.car.still)) { c.still += dt; if (c.still > .45) { c.asleep = true; c.gy = g.height(c.p[0], c.p[2]); } } else c.still = 0; } void awake;
  }
  /* push at a point (offset o from the middle) along n until the approach speed is `want`; ux..uz: how fast the other side moves */
  push(c, ox, oy, oz, nx, ny, nz, want, mu, ux = 0, uy = 0, uz = 0) {
    const { v, w } = c, rx = v[0] + w[1] * oz - w[2] * oy - ux, ry = v[1] + w[2] * ox - w[0] * oz - uy, rz = v[2] + w[0] * oy - w[1] * ox - uz, vn = rx * nx + ry * ny + rz * nz; if (vn >= want) return 0;
    const K = (x, y, z) => { const a = oy * z - oz * y, b = oz * x - ox * z, d = ox * y - oy * x, e = c.round ? a * c.ax[0] + b * c.ax[1] + d * c.ax[2] : 0; return 1 + c.ip * (a * a + b * b + d * d - e * e) + c.ia * e * e; }, j = (want - vn) / K(nx, ny, nz); let tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz; const t = hypot(tx, ty, tz); let f = 0; if (t > 1e-4) { tx /= t; ty /= t; tz /= t; f = min(mu * j, t / K(tx, ty, tz)); }
    this.kick(c, ox, oy, oz, nx * j - tx * f, ny * j - ty * f, nz * j - tz * f); c.hits++; return j;
  }
  kick(c, ox, oy, oz, x, y, z) { const { v, w } = c, a = oy * z - oz * y, b = oz * x - ox * z, d = ox * y - oy * x, e = c.round ? a * c.ax[0] + b * c.ax[1] + d * c.ax[2] : 0, i = c.ip, k = c.round ? (c.ia - i) * e : 0; v[0] += x; v[1] += y; v[2] += z; w[0] += a * i; w[1] += b * i; w[2] += d * i; if (k) { w[0] += c.ax[0] * k; w[1] += c.ax[1] * k; w[2] += c.ax[2] * k; } }
  /* the lowest point towards a surface with normal n: a ball's own, or that of either end of a cylinder */
  foot(c, e, nx, ny, nz, o) { if (!c.round) { o[0] = -nx * c.rad; o[1] = -ny * c.rad; o[2] = -nz * c.rad; return; } const [x, y, z] = c.ax, d = nx * x + ny * y + nz * z; let a = nx - x * d, b = ny - y * d, f = nz - z * d; const l = hypot(a, b, f), k = l > .05 ? -c.rad / l : 0; o[0] = x * c.half * e + a * k; o[1] = y * c.half * e + b * k; o[2] = z * c.half * e + f * k; }
  land(c, dt) {
    const { p, w } = c, g = this.g, soft = g.soil, two = c.round ? 2 : 1; for (let s = 0; s < two; s++) { const e = s ? -1 : 1, X = p[0] + (c.round ? c.ax[0] * c.half * e : 0), Z = p[2] + (c.round ? c.ax[2] * c.half * e : 0), H = g.heightN(X, Z, N, 0); this.foot(c, e, N[0], N[1], N[2], A); const d = (p[0] + A[0] - X) * N[0] + (p[1] + A[1] - H) * N[1] + (p[2] + A[2] - Z) * N[2]; if (d > 0) continue; const vn = -(c.v[0] * N[0] + c.v[1] * N[1] + c.v[2] * N[2]); this.push(c, A[0], A[1], A[2], N[0], N[1], N[2], min(-d * 10, 1.2) + (vn > 2 ? vn * (c.lump ? .12 : .22) : 0), c.lump ? .7 : .5); if (vn > 5 && soft && soft.live && (c.kg > 200 || R() < .1) && soft.inside(X, Z)) soft.dig(X, H - min(.4, vn * .012 * min(2, c.rad * 3)), Z, max(.32, min(.7, c.rad)), c.v[0], c.v[2], .9); if (-d > .02) for (let k = 0; k < 3; k++) p[k] += N[k] * (-d - .01) * .4; }
    if (c.hits) { const f = 1 - min(.5, dt * (c.lump ? 7 : c.kg > 5000 ? .35 : .8)); w[0] *= f; w[1] *= f; w[2] *= f; }
  }
  /* on the deck between its stakes, or in the tub between its walls */
  inside(c, dt, T, J) {
    const { p, v } = c, X = J.XS, F = this.F, n = J.NR; let i = c.bay ?? 0; const flat = c.round === 'x' ? 2 : 1; for (let s = 0; s < flat; s++) {
      const e = flat === 1 ? 0 : s ? -1 : 1, px = p[0] + (e ? c.ax[0] * c.half * e : 0), py = p[1] + (e ? c.ax[1] * c.half * e : 0), pz = p[2] + (e ? c.ax[2] * c.half * e : 0); let t = 0, a, b; for (let k = 0; k < 6; k++) { a = F[i]; b = F[i + 1]; const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]; t = ((px - a[0]) * x + (py - a[1]) * y + (pz - a[2]) * z) / (x * x + y * y + z * z + 1e-6); if (t < 0 && i > 0) i--; else if (t > 1 && i < n - 2) i++; else break; }
      if (t < -.6 || t > 1.6) { if (e === 0) c.in = 0; else c.out = (c.out || 0) + 1; if (c.out > 60) c.in = 0; continue; } const u = max(0, min(1, t)), m = 1 - u, f = (k) => a[k] * m + b[k] * u, ux = f(3), uy = f(4), uz = f(5), rx = f(6), ry = f(7), rz = f(8), dx = px - f(0), dy = py - f(1), dz = pz - f(2), up = dx * ux + dy * uy + dz * uz, side = dx * rx + dy * ry + dz * rz, vx = f(9), vy = f(10), vz = f(11), S = this.S;
      if (up < -.35 || abs(side) > T.z + .5 || uy < -.2 && up > 2.2) { c.in = 0; return; }
      const bay = this.bay[i], open = q => { let k = 0; for (const x of q) if (S.torn[x] & 7) k++; return k > 1; };
      const wall = T.deck ? this.held ? 2.6 : 0 : T.top, lean = T.slope && up < T.slope[1] - 1.1 ? T.slope[0] + (T.z - T.slope[0]) * up / (T.slope[1] - 1.1) : T.z;
      const fill = T.fill && this.settled && !c.bed ? T.fill : 0; if (up < c.rad + fill && abs(side) < T.z + c.rad * .3 && !(T.deck ? false : open(bay.f))) { const o = c.rad, h = e ? c.half * e : 0, X1 = c.ax || A; this.push(c, (h && X1[0] * h) - ux * o, (h && X1[1] * h) - uy * o, (h && X1[2] * h) - uz * o, ux, uy, uz, min((c.rad + fill - up) * 9, 1.4), .55, vx, vy, vz); }
      if (up < wall - 1.0 + c.rad && abs(side) > lean - c.rad) { const s1 = side > 0 ? 1 : -1; if (T.deck || !open(s1 > 0 ? bay.r : bay.l) && !this.gate(i, s1)) this.push(c, 0, 0, 0, -rx * s1, -ry * s1, -rz * s1, min((abs(side) - lean + c.rad) * 8, 1.4), .3, vx, vy, vz); }
      /* closed on top, and end walls */ if (T.top > 5) { const h = f(12) * 0 + 2.7; if (up > h - c.rad && !open(bay.c)) this.push(c, 0, 0, 0, -ux, -uy, -uz, min((up - h + c.rad) * 8, 1.4), .3, vx, vy, vz); }
      const edge = t < 0 ? 0 : t > 1 ? 1 : -1; if (edge >= 0 && !T.deck) { const W = this.ends[edge]; let k = 0; if (W) for (const x of W.T) if (S.torn[x] & 7) k++; if (k < 6 && up < T.top - 1) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = (edge ? -1 : 1) / hypot(x, y, z); this.push(c, 0, 0, 0, x * l, y * l, z * l, 1, .2, vx, vy, vz); } }
    } c.bay = i; void v; void X; void dt;
  }
  /* own wreckage: light things are pushed by the metal, heavy ones push back */
  metal(c, S) {
    const { p, v } = c, P = S.p, V = S.v, C = 1 / S.cell, heavy = c.kg > 250, r0 = heavy ? c.rad + .06 : min(.34, c.rad + .12), k0 = c.round ? min(5, Math.ceil(c.half / .7)) : 0; if (S.box && (p[0] < S.box[0] - 3 || p[0] > S.box[3] + 3 || p[2] < S.box[2] - 3 || p[2] > S.box[5] + 3)) return; let n = 0; const e = heavy ? min(2, Math.ceil(r0 * C)) : 1;
    for (let s = -k0; s <= k0 && n < 10; s++) { const u = k0 ? s / k0 * (c.half - .1) : 0, x = p[0] + (c.ax ? c.ax[0] * u : 0), y = p[1] + (c.ax ? c.ax[1] * u : 0), z = p[2] + (c.ax ? c.ax[2] * u : 0), X = floor(x * C), Y = floor(y * C), Z = floor(z * C);
      for (let a = -e; a <= e; a++) for (let b = -e; b <= e; b++) for (let d = -e; d <= e && n < 10; d++) for (let j = S.head[((Math.imul(X + a, 73856093)) ^ (Math.imul(Y + b, 19349663)) ^ (Math.imul(Z + d, 83492791))) & 8191]; j >= 0 && n < 10; j = S.next[j]) {
        const o = j * 3, dx = x - P[o], dy = y - P[o + 1], dz = z - P[o + 2], l = sqrt(dx * dx + dy * dy + dz * dz); if (l > r0 || l < .02) continue; n++; const nx = dx / l, ny = dy / l, nz = dz / l, vn = (v[0] - V[o]) * nx + (v[1] - V[o + 1]) * ny + (v[2] - V[o + 2]) * nz, want = min((r0 - l) * 5, .8); if (vn >= want) continue; const wi = 1 / c.kg, wj = S.w[j], J = (want - vn) / (wi + wj) * .5, a1 = J * wi, a2 = min(5, J * wj); v[0] += nx * a1; v[1] += ny * a1; v[2] += nz * a1; V[o] -= nx * a2; V[o + 1] -= ny * a2; V[o + 2] -= nz * a2; if (a2 > .3) S.slp[j] = 0; c.hits++; } }
  }
  meet() {
    const { rolls: L, head, link, pairs } = this; let R0 = 0; for (const c of L) if (c.on) R0 = max(R0, c.rad + c.half); const C = 1 / (2 * R0 + .15); head.fill(-1); let n = 0; const lim = pairs.length - 2;
    for (let i = 0; i < L.length; i++) { const c = L[i]; if (!c.on) continue; const X = floor(c.p[0] * C), Y = floor(c.p[1] * C), Z = floor(c.p[2] * C); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) for (let j = head[hash(X + a, Y + b, Z + d)]; j >= 0; j = link[j]) { const o = L[j]; if (c.asleep && o.asleep || n > lim) continue; const r = c.rad + o.rad + c.half + o.half + .12, x = c.p[0] - o.p[0], y = c.p[1] - o.p[1], z = c.p[2] - o.p[2]; if (x * x + y * y + z * z < r * r) { pairs[n++] = i; pairs[n++] = j; } } const h = hash(X, Y, Z); link[i] = head[h]; head[h] = i; } this.pn = n;
  }
  /* two cylinders or balls: nearest points of their axes */
  knock() {
    const { rolls: L, pairs, pn } = this; for (let q = 0; q < pn; q += 2) {
      const a = L[pairs[q]], b = L[pairs[q + 1]], x = a.p[0] - b.p[0], y = a.p[1] - b.p[1], z = a.p[2] - b.p[2]; let s = 0, t = 0; const la = max(0, a.half - a.rad * .35), lb = max(0, b.half - b.rad * .35);
      if (la || lb) { const u = a.ax || A, w = b.ax || A, e = la && lb ? u[0] * w[0] + u[1] * w[1] + u[2] * w[2] : 0, d = la ? u[0] * x + u[1] * y + u[2] * z : 0, f = lb ? w[0] * x + w[1] * y + w[2] * z : 0, k = 1 - e * e; if (la && lb && k > .02) s = (e * f - d) / k; else if (la && lb) { /* side by side: the middle of the stretch they share */ const g = e < 0 ? -1 : 1, lo = max(-la, -d - lb), hi = min(la, -d + lb); s = (lo + hi) / 2; void g; } else s = -d; s = max(-la, min(la, s)); t = lb ? max(-lb, min(lb, f + s * e)) : 0; if (la) s = max(-la, min(la, t * e - d)); }
      const ax = a.ax && la ? a.ax[0] * s : 0, ay = a.ax && la ? a.ax[1] * s : 0, az = a.ax && la ? a.ax[2] * s : 0, bx = b.ax && lb ? b.ax[0] * t : 0, by = b.ax && lb ? b.ax[1] * t : 0, bz = b.ax && lb ? b.ax[2] * t : 0, dx = x + ax - bx, dy = y + ay - by, dz = z + az - bz, l = sqrt(dx * dx + dy * dy + dz * dz), r = a.rad + b.rad; if (l > r || l < 1e-4) continue;
      const nx = dx / l, ny = dy / l, nz = dz / l, oa = [ax - nx * a.rad, ay - ny * a.rad, az - nz * a.rad], ob = [bx + nx * b.rad, by + ny * b.rad, bz + nz * b.rad], va = a.asleep ? null : a, vb = b.asleep ? null : b, vel = (c, o, k) => c ? c.v[k] + c.w[(k + 1) % 3] * o[(k + 2) % 3] - c.w[(k + 2) % 3] * o[(k + 1) % 3] : 0, ux = vel(va, oa, 0) - vel(vb, ob, 0), uy = vel(va, oa, 1) - vel(vb, ob, 1), uz = vel(va, oa, 2) - vel(vb, ob, 2), vn = ux * nx + uy * ny + uz * nz, want = min((r - l) * 9, 1) + (vn < -2 ? -vn * .1 : 0); if (vn >= want) continue;
      const K = (c, o) => { const p = o[1] * nz - o[2] * ny, q = o[2] * nx - o[0] * nz, r = o[0] * ny - o[1] * nx, e = c.round ? p * c.ax[0] + q * c.ax[1] + r * c.ax[2] : 0; return (1 + c.ip * (p * p + q * q + r * r - e * e) + c.ia * e * e) / c.kg; }; if (vn < -.6) { for (const c of [a, b]) if (c.asleep) { c.asleep = false; c.still = 0; } }
      const wa = a.asleep ? 0 : K(a, oa), wb = b.asleep ? 0 : K(b, ob); if (wa + wb === 0) continue; const j = (want - vn) / (wa + wb) * .85, tx = ux - vn * nx, ty = uy - vn * ny, tz = uz - vn * nz, tl = sqrt(tx * tx + ty * ty + tz * tz) + 1e-6, f = min(.35 * j, tl / (wa + wb) * .4) / tl, jx = nx * j - tx * f, jy = ny * j - ty * f, jz = nz * j - tz * f; if (!a.asleep) { this.kick(a, oa[0], oa[1], oa[2], jx / a.kg, jy / a.kg, jz / a.kg); a.hits++; } if (!b.asleep) { this.kick(b, ob[0], ob[1], ob[2], -jx / b.kg, -jy / b.kg, -jz / b.kg); b.hits++; }
    }
  }
  stir() { super.stir(); }

  /* ---- drawing ---- */
  sync(lag) {
    const open = this.car.soft || this.open > .02 || this.loose > 0; if (open !== this.shown) { this.shown = open; this.m.geometry.setDrawRange(0, open ? this.all : this.outerV); } super.sync(lag);
    if (lag && this.car.soft && !this.car.still && this.kids.length) { const D = this.data; this.items.forEach((c, i) => { const h = c.host; if (h && !c.on && h.on && !h.asleep) for (let k = 0; k < 3; k++) D[i * 8 + k] -= h.v[k] * lag; }); }
  }
}
