// Tearable riveted shell. Every sheet is triangles over shared point masses; every triangle edge is an elastoplastic
// beam. When an edge fails, the node at the crack tip is split in two along the line of the tear, the sheets on either
// side go their own way, and the load moves on to the next node. Joints fail one rivet at a time.
import { attach } from './solver.js';
import { hasten } from './fast.js';
import { MU, PUSH, HEAVE, DEEP, DIGS } from './surface.js';
export const H = 1 / 1200, G9 = 9.81;
let seed = 7; export const srand = s => { seed = Math.imul(s >>> 0 || 1, 2654435761) >>> 0 || 1; for (let i = 0; i < 12; i++) rnd(); }; export const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
export const WEAR = { k: 4.2e-4 }, TUF = { e: 1.45 };
export const SOIL = { q: 1.6e5, rho: 500 };
export const DRAG = { mu: .62, plough: 9, bite: .1, deep: .3 };
// The rules one shell lives by. tune.js gives an aircraft its own set; at these values every sum below is exactly what it was without them.
export const LAW = Object.freeze({ e: TUF.e, wear: WEAR.k, q: SOIL.q, rho: SOIL.rho, ...DRAG, grav: 1, air: 1, bounce: 0, sink: 1, run: 1, zip: 0, kick: 0 });
export const EDGE = 0, BEND = 1, FRAME = 2;

const KEY = new Int32Array(9);
export class Shell {
  constructor(maxN = 4200, maxB = 24000, maxT = 3200, o = {}) {
    this.h = o.h || H; this.gap = o.gap || .26; this.cell = this.gap * 1.3; this.foot = o.foot || .38; this.sole = o.sole || .07; this.perEdge = o.rivets || 5; // step length, sheet-to-sheet spacing, footprint in soil, rivets per joint edge
    this.maxN = maxN; this.maxB = maxB; const F = Float64Array;
    this.p = new F(maxN * 3); this.v = new F(maxN * 3); this.w = new F(maxN); this.x0 = new Float32Array(maxN * 3); this.dmg = new Float32Array(maxN); this.src = new Int32Array(maxN); this.par = new Int32Array(maxN); this.soot = new Float32Array(maxN); this.joint = new Uint8Array(maxN); this.str = new Float32Array(maxN).fill(1); this.edgeN = new Uint8Array(maxN); this.slp = new Uint8Array(maxN); this.give = new Uint8Array(maxN); this.dep = new Float32Array(maxN); this.sf = new Uint8Array(maxN); /* surface under each node */
    this.ba = new Int32Array(maxB); this.bb = new Int32Array(maxB); for (const k of ['L', 'k', 'c', 'fy', 'fb']) this[k] = new F(maxB); this.L0 = new F(maxB); this.on = new Uint8Array(maxB); this.bt = new Uint8Array(maxB); this.riv = new Uint8Array(maxB); this.rivN = new Uint8Array(maxB); this.cool = new Int32Array(maxB); this.ctl = new Uint8Array(maxB);
    this.t = new Int32Array(maxT * 3); this.kind = new Uint8Array(maxT); this.cl = new Float32Array(maxT); this.torn = new Uint8Array(maxT); this.area = new Float32Array(maxT); this.carry = new Int32Array(maxT * 2).fill(-1);
    this.gh = new F(maxN).fill(-1e9); this.gn = new F(maxN * 3); this.adjB = []; this.adjT = []; this.nn = this.nb = this.nt = 0;
    this.tick = 0; this.time = 0; this.rivets = 0; this.popped = 0; this.tears = 0; this.plastic = 0; this.ev = []; this.fail = []; this.pairs = new Int32Array(60000); this.pn = 0; this.ground = null; this.crashed = false; this.hitN = 0; this.hitE = 0; this.bendOf = new Map(); this.strength = 1; this.log = null; this.law = LAW; this.fast = o.js ? false : !o.plain && hasten(this) ? 2 : attach(this);
  }
  node(x, y, z, m) { const i = this.nn++; this.p.set([x, y, z], i * 3); this.x0.set([x, y, z], i * 3); this.w[i] = 1 / m; this.src[i] = i; this.adjB[i] = []; this.adjT[i] = []; return i; }
  mass(i, m) { this.w[i] = 1 / (1 / this.w[i] + m); }
  beam(a, b, type, k, fy, fb, z = .25) { const i = this.nb++, p = this.x0; this.ba[i] = a; this.bb[i] = b; this.L[i] = this.L0[i] = Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); this.k[i] = k; this.c[i] = z; this.fy[i] = fy; this.fb[i] = fb; this.on[i] = 1; this.bt[i] = type; this.adjB[a].push(i); this.adjB[b].push(i); return i; }
  tri(a, b, c, kind, cl) { const i = this.nt++, o = i * 3, p = this.x0; this.t[o] = a; this.t[o + 1] = b; this.t[o + 2] = c; this.kind[i] = kind; this.cl[i] = cl; const u = [0, 1, 2].map(k => p[b * 3 + k] - p[a * 3 + k]), v = [0, 1, 2].map(k => p[c * 3 + k] - p[a * 3 + k]); this.area[i] = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; for (const n of [a, b, c]) this.adjT[n].push(i); return i; }
  // edges, bending beams and joint rivets from the finished triangle list; mat(kind) gives strengths
  sew(mat) {
    const E = this.E = new Map(), key = (a, b) => a < b ? a * 65536 + b : b * 65536 + a; for (let i = 0; i < this.nt; i++) for (let e = 0; e < 3; e++) { const a = this.t[i * 3 + e], b = this.t[i * 3 + (e + 1) % 3], o = this.t[i * 3 + (e + 2) % 3], q = key(a, b); let r = E.get(q); if (!r) E.set(q, r = { a, b, t: [], o: [] }); r.t.push(i); r.o.push(o); }
    for (const r of E.values()) { const m = r.t.map(t => mat(this.kind[t])).reduce((x, y) => y.fb > x.fb ? y : x), s = Math.min(this.str[r.a], this.str[r.b]), i = r.id = this.beam(r.a, r.b, EDGE, m.k, m.fy * s, m.fb * s); if (this.joint[r.a] || this.joint[r.b]) { this.riv[i] = this.rivN[i] = this.perEdge; this.rivets += this.perEdge; } if (r.t.length > 1 && m.bend) for (let j = 1; j < r.o.length; j++) { const q = this.beam(r.o[0], r.o[j], BEND, m.bend, m.fy * .1, 1e12, .5); if (!this.bendOf.has(i)) this.bendOf.set(i, []); this.bendOf.get(i).push(q); } }
  }
  finish() { this.whole = this.pieces().slice(0, this.nn); this.cutAt = this.tears; for (let i = 0; i < this.nb; i++) this.c[i] = 2 * this.c[i] * Math.sqrt(this.k[i] / (this.w[this.ba[i]] + this.w[this.bb[i]])); }

  // ---- solver ----------------------------------------------------------------
  step() {
    const H = this.h, g = G9 * H * this.law.grav; this.tick++; this.time += H;
    const rest = this.crashed; if (rest && this.tick % 40 === 0) this.doze(); this.fall(g, rest);
    if (this.hand) this.hand(H); if (this.guard && (this.tick & 3) === 0) this.guard();
    if ((this.tick & 3) === 0) { this.aero(H * 4); this.probe(); if (this.crashed && this.tick % (this.asleep > this.nn * .8 ? 60 : 20) === 0) this.near(); }
    this.solve(); this.contact(); if (this.ground && this.ground.solids) this.ground.solids.contact(this); if (this.ground && this.ground.wood) this.ground.wood.contact(this); if (this.ground && this.ground.barns) this.ground.barns.contact(this); if (this.ground && this.ground.water) this.ground.water.contact(this); if (this.ground && this.ground.city) this.ground.city.contact(this); if (this.pn && this.tick & 1) this.repel(); if (this.rub) this.rub.step();
    this.move(H);
    if (this.fail.length) this.tear(); if (this.tears !== this.cutAt && this.tick % 24 === 0) { this.sever(); if (this.rub) this.rub.sort(); }
  }
  /* fast.js replaces these, solve, aero, near, repel, contact and probe by compiled versions; what is changed here has to be changed there */
  fall(g, rest) { const { v, slp: Z } = this; for (let i = 0, n = this.nn; i < n; i++) { const o = i * 3; if (rest && Z[i] > 15) { if (v[o] * v[o] + v[o + 1] * v[o + 1] + v[o + 2] * v[o + 2] > .02 * (this.lax || 1)) Z[i] = 0; else { v[o] = v[o + 1] = v[o + 2] = 0; continue; } } v[o + 1] -= g; } }
  move(h) { const { p, v } = this; for (let i = 0, n = this.nn * 3; i < n; i++) p[i] += v[i] * h; }
  solve() {
    const { p, v, w, ba, bb, L, L0, k, c, fy, fb, on, bt, riv, rivN, cool, dmg, nb, tick, slp } = this; let work = 0; const h = this.h;
    for (let i = 0; i < nb; i++) {
      if (on[i] === 0) continue; const na = ba[i], n2 = bb[i]; if (slp[na] > 15 && slp[n2] > 15) continue; const a = na * 3, b = n2 * 3, wa = w[na], wb = w[n2], dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, il = 1 / l, ki = k[i]; let ext = l - L[i]; const f = ki * ext, af = f < 0 ? -f : f;
      if (af > fy[i]) {
        const t = bt[i];
        if (t === 0) { if (f > 0 && cool[i] < tick) { if (riv[i]) { // a joint carries load on however many rivets are left
              if (f > fb[i] * (.45 + .55 * riv[i] / rivN[i])) { riv[i]--; cool[i] = tick + 1; this.popped++; this.pop(i); if (!riv[i]) this.fail.push(i); } } else if (f > fb[i] || l > L0[i] * this.law.e) { cool[i] = tick + 6; this.fail.push(i); } } }
        else if (t === 2 && (af > fb[i] || l > L0[i] * 1.4 || l < L0[i] * .45)) { on[i] = 0; continue; }
        let y = fy[i]; const s = l / L0[i]; if (s < .45) y *= 1 + 12 * (.45 - s);
        if (af > y) { const e = (f < 0 ? -y : y) / ki, d = l - e - L[i]; L[i] += d; ext = e; const q = d < 0 ? -d : d; work += q * y; if (t !== 1) { const z = Math.fround(q / L0[i] * .8); dmg[na] += z; dmg[n2] += z; } else { const z = Math.fround(q * .1); dmg[na] += z; dmg[n2] += z; } }
      }
      const nx = dx * il, ny = dy * il, nz = dz * il, rel = (v[b] - v[a]) * nx + (v[b + 1] - v[a + 1]) * ny + (v[b + 2] - v[a + 2]) * nz, j = -h * (ki * (ext + h * rel) + c[i] * rel) / (1 + h * (wa + wb) * (h * ki + c[i])), ja = j * wa, jb = j * wb;
      v[a] -= nx * ja; v[a + 1] -= ny * ja; v[a + 2] -= nz * ja; v[b] += nx * jb; v[b + 1] += ny * jb; v[b + 2] += nz * jb;
    }
    this.plastic += work;
  }
  doze() { const { v, slp, nn } = this; if (!this.crashAt) this.crashAt = this.time; let q = 0; for (let i = 0; i < nn; i++) q += (v[i * 3] ** 2 + v[i * 3 + 1] ** 2 + v[i * 3 + 2] ** 2); this.meanV = Math.sqrt(q / nn); if (this.meanV > 1.5) this.slowAt = this.time; const f = this.lax = (1 + Math.max(0, this.time - (this.slowAt || this.crashAt) - 1)) ** 2; for (let i = 0; i < nn; i++) { const o = i * 3, s = v[o] * v[o] + v[o + 1] * v[o + 1] + v[o + 2] * v[o + 2]; if (s < .09 * f) { if (slp[i] < 20) slp[i]++; } else slp[i] = 0; } this.asleep = 0; for (let i = 0; i < nn; i++) if (slp[i] > 15) this.asleep++; } // sheet metal at rest costs nothing until something hits it
  pop(i) { if (this.ev.length > 6000) return; const a = this.ba[i] * 3, b = this.bb[i] * 3, u = this.joint[this.ba[i]] ? .06 : .94, { p, v } = this; this.ev.push([0, p[a] + (p[b] - p[a]) * u, p[a + 1] + (p[b + 1] - p[a + 1]) * u, p[a + 2] + (p[b + 2] - p[a + 2]) * u, v[a], v[a + 1], v[a + 2]]); }
  // Once the sheets between two pieces have parted, nothing unseen may go on holding them: bending members and internal
  // frames that now run from one piece to another let go. Parts that were only ever joined by frames (a rotor head, an
  // engine core) keep those joints until they fail on their own.
  pieces() { const u = this.root ||= new Int32Array(this.maxN), t = this.t, n = this.nn; for (let i = 0; i < n; i++) u[i] = i; const r = i => { while (u[i] !== i) i = u[i] = u[u[i]]; return i; }; for (let i = 0, e = this.nt * 3; i < e; i += 3) { const a = r(t[i]); u[r(t[i + 1])] = a; u[r(t[i + 2])] = a; } for (let i = 0; i < n; i++) u[i] = r(i); return u; }
  sever() {
    this.cutAt = this.tears; const u = this.pieces(), { ba, bb, on, bt, src, whole: W } = this; let n = 0; if (!W) return 0;
    for (let i = 0; i < this.nb; i++) { if (!on[i] || bt[i] === EDGE) continue; const a = ba[i], b = bb[i]; if (u[a] === u[b]) continue; if (bt[i] === FRAME && W[src[a]] !== W[src[b]]) continue; on[i] = 0; n++; } this.severed = (this.severed || 0) + n; return n;
  }
  tear() {
    let n = 0; for (const i of this.fail) { if (n > 30) break; if (!this.on[i]) continue; const a = this.ba[i], b = this.bb[i], q = this.edgeN, first = this.joint[a] !== this.joint[b] && this.rivN[i] ? this.joint[a] > 0 : q[a] !== q[b] ? q[a] > q[b] : rnd() < .5, p = this.p; let x = p[b * 3] - p[a * 3], y = p[b * 3 + 1] - p[a * 3 + 1], z = p[b * 3 + 2] - p[a * 3 + 2]; if (this.split(first ? a : b, x, y, z) || this.split(first ? b : a, x, y, z)) { n++; if (this.law.zip) this.zip(x, y, z); } }
    this.fail.length = 0;
  }
  zip(x, y, z) { let u = this.tip, k = this.law.zip * (.4 + rnd() * 1.2) | 0; while (k-- > 0 && u >= 0 && this.split(u, x, y, z)) u = this.tip; } // the tear runs on through the next few sheets at once
  split(u, nx, ny, nz) { // partition the sheets around node u by the plane through it; false if they all sit on one side
    if (this.nn + 4 >= this.maxN) return false; const { p, t } = this, T = this.adjT[u], ux = p[u * 3], uy = p[u * 3 + 1], uz = p[u * 3 + 2], side = T.map(i => { let s = 0; for (let k = 0; k < 3; k++) { const o = t[i * 3 + k]; if (o !== u) s += (p[o * 3] - ux) * nx + (p[o * 3 + 1] - uy) * ny + (p[o * 3 + 2] - uz) * nz; } return s > 0; });
    return this.divide(u, side);
  }
  divide(u, side) {
    const { p, t, w, x0, v } = this, T = this.adjT[u], other = i => { const o = i * 3, a = t[o], b = t[o + 1], c = t[o + 2]; return a === u ? [b, c] : b === u ? [c, a] : [a, b]; }, O = T.map(other), g = T.map((_, i) => i), root = i => { while (g[i] !== i) i = g[i]; return i; };
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) if (side[i] === side[j] && (O[i][0] === O[j][0] || O[i][0] === O[j][1] || O[i][1] === O[j][0] || O[i][1] === O[j][1])) g[root(i)] = root(j);
    const groups = new Map(); T.forEach((q, i) => { const r = root(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); }); if (groups.size < 2) return false; const L = [...groups.values()].sort((a, b) => b.length - a.length), B = this.adjB[u].slice(), W = 1 / w[u], nT = T.length;
    const own = L.map(l => { const s = new Set(); let cx = 0, cy = 0, cz = 0; for (const i of l) for (const o of O[i]) { s.add(o); cx += p[o * 3] - p[u * 3]; cy += p[o * 3 + 1] - p[u * 3 + 1]; cz += p[o * 3 + 2] - p[u * 3 + 2]; } const m = Math.hypot(cx, cy, cz) || 1; return { s, c: [cx / m, cy / m, cz / m] }; });
    const ids = L.map((l, k) => { if (!k) return u; const n = this.nn++; for (let j = 0; j < 3; j++) { p[n * 3 + j] = p[u * 3 + j]; v[n * 3 + j] = v[u * 3 + j]; x0[n * 3 + j] = x0[u * 3 + j]; this.gn[n * 3 + j] = this.gn[u * 3 + j]; } this.gh[n] = this.gh[u]; this.sf[n] = this.sf[u]; this.src[n] = this.src[u]; this.par[n] = u; this.soot[n] = this.soot[u]; this.joint[n] = this.joint[u]; this.str[n] = this.str[u]; this.dmg[n] = this.dmg[u] + .1; w[n] = nT / (W * l.length); this.adjB[n] = []; this.adjT[n] = l.map(i => T[i]); return n; }); w[u] = nT / (W * L[0].length); this.dmg[u] += .1;
    // which sheet edges just opened
    const cut = (i, o) => { const q = T[i] * 3; for (let e = 0; e < 3; e++) { const a = t[q + e], b = t[q + (e + 1) % 3]; if ((a === u && b === o) || (b === u && a === o)) this.torn[T[i]] |= 1 << e; } };
    const seen = new Map(); own.forEach((g, k) => g.s.forEach(o => { if (seen.has(o)) seen.get(o).push(k); else seen.set(o, [k]); })); for (const [o, ks] of seen) if (ks.length > 1) { this.edgeN[o] = 1; this.tip = o; for (const k of ks) for (const i of L[k]) if (O[i][0] === o || O[i][1] === o) cut(i, o); }
    this.adjB[u] = []; for (const b of B) { const A = this.ba[b] === u, o = A ? this.bb[b] : this.ba[b], place = k => { (A ? this.ba : this.bb)[b] = ids[k]; this.adjB[ids[k]].push(b); }; let ks = this.bt[b] === EDGE ? seen.get(o) : null;
      if (!ks) { let m = -9, q = 0; const dx = p[o * 3] - p[u * 3], dy = p[o * 3 + 1] - p[u * 3 + 1], dz = p[o * 3 + 2] - p[u * 3 + 2]; own.forEach((g, k) => { const d = dx * g.c[0] + dy * g.c[1] + dz * g.c[2]; if (d > m) { m = d; q = k; } }); place(q); if (this.bt[b] === FRAME) this.fb[b] *= .7; continue; }
      place(ks[0]); if (ks.length > 1) for (const q of this.bendOf.get(b) || []) this.on[q] = 0; for (let j = 1; j < ks.length && this.nb < this.maxB; j++) { const n = this.nb++; for (const f of ['L', 'L0', 'k', 'c', 'fy', 'fb', 'on', 'bt', 'ctl']) this[f][n] = this[f][b]; this.cool[n] = this.tick + 6; this.riv[n] = this.rivN[n] = 0; this.ba[n] = ids[ks[j]]; this.bb[n] = o; this.adjB[ids[ks[j]]].push(n); this.adjB[o].push(n); }
    }
    if (this.law.run !== 1 || this.law.kick) this.aftermath(ids, own, seen);
    L.forEach((l, k) => { if (k) for (const i of l) { const q = T[i] * 3; for (let e = 0; e < 3; e++) if (t[q + e] === u) t[q + e] = ids[k]; } }); this.adjT[u] = L[0].map(i => T[i]); for (const i of ids) this.edgeN[i] = 1; this.tears++; if (this.log) this.log(T); if (this.ev.length < 6000) this.ev.push([1, p[u * 3], p[u * 3 + 1], p[u * 3 + 2], v[u * 3], v[u * 3 + 1], v[u * 3 + 2], u]); this.topo = this.topo2 = true;
    for (const [o, ks] of seen) if (ks.length > 1) { const s = this.adjT[o].map(() => true); if (s.length > 1) this.divide(o, s); } return true; // neighbours held together only by a corner part too
  }
  aftermath(ids, own, seen) { // brittle metal weakens ahead of the crack, tough metal blunts it; stored strain throws the lips apart
    const { v, fy, fb, bt, on } = this, q = this.law.run; if (q !== 1) for (const [o, ks] of seen) if (ks.length > 1) for (const b of this.adjB[o]) if (on[b] && bt[b] === EDGE) { fy[b] *= q; fb[b] *= q; }
    if (this.law.kick) ids.forEach((n, k) => { const c = own[k].c, j = this.law.kick * Math.min(1, this.w[n] * 6); v[n * 3] += c[0] * j; v[n * 3 + 1] += c[1] * j; v[n * 3 + 2] += c[2] * j; });
  }
  aero(dt) { // each sheet feels the air it is actually meeting
    const { p, v, w, t, cl, torn, area, nt, carry } = this, R0 = .5 * 1.2 * (this.air || 1) * dt / 3, R1 = R0 * this.law.air;
    for (let i = 0; i < nt; i++) { let C = cl[i]; const T = torn[i]; let at = .85; if (T) { if (C < .9) C = .9; at = 0; } else if (C === 0) continue; const R = T ? R1 : R0, A = t[i * 3] * 3, B = t[i * 3 + 1] * 3, D = t[i * 3 + 2] * 3, vx = (v[A] + v[B] + v[D]) / 3, vy = (v[A + 1] + v[B + 1] + v[D + 1]) / 3, vz = (v[A + 2] + v[B + 2] + v[D + 2]) / 3, s = Math.sqrt(vx * vx + vy * vy + vz * vz); if (s < 3) continue;
      const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], qx = p[D] - p[A], qy = p[D + 1] - p[A + 1], qz = p[D + 2] - p[A + 2]; let nx = uy * qz - uz * qy, ny = uz * qx - ux * qz, nz = ux * qy - uy * qx; const m = Math.sqrt(nx * nx + ny * ny + nz * nz); if (m < 1e-6) continue; nx /= m; ny /= m; nz /= m;
      const a = (vx * nx + vy * ny + vz * nz) / s, b = a < 0 ? -a : a; let f = b < .25 ? C * b : C * .19 + (.65 - C * .19) * (b - .25) / .75; if (a < 0) f = -f; const q = R * area[i] * s * s, j = -q * f, cf = -R * area[i] * s * .004 - at * j * a / s, fx = j * nx + cf * vx, fy = j * ny + cf * vy, fz = j * nz + cf * vz;
      if (carry[i * 2] >= 0 && !T) { for (let e = 0; e < 2; e++) { const n = carry[i * 2 + e], o = n * 3, k = w[n] * 1.5; v[o] += fx * k; v[o + 1] += fy * k; v[o + 2] += fz * k; } continue; }
      for (let e = 0; e < 3; e++) { const o = e === 0 ? A : e === 1 ? B : D; let k = w[o / 3]; const lim = 25 / ((Math.abs(j) + 1e-9)); if (k > lim) k = lim; v[o] += fx * k; v[o + 1] += fy * k; v[o + 2] += fz * k; } }
  }
  probe() { const n = this.nn; if (this.ground) for (let i = 0; i < n; i++) this.sound(i); }
  sound(i) { const { p, v, gh, gn, ground, slp } = this, rest = this.crashed && this.asleep > 0; { const o = i * 3; if (rest && slp[i] > 15 && this.tick & 60) return; /* asleep: look now and then */ if (this.tick & 12 && gh[i] > -1e8) { const up = p[o + 1] - gh[i]; if (up > 2.5 && up > 2 + (Math.abs(v[o]) + Math.abs(v[o + 1]) + Math.abs(v[o + 2])) * .03) return; } /* well clear of the ground: every fourth time will do */ if (ground.over ? ground.over(p[o], p[o + 1], p[o + 2]) : p[o + 1] > ground.max) { gh[i] = -1e9; return; } const soil = ground.soil; if (ground.kind && (p[o + 1] < gh[i] + 1 || gh[i] < -1e8)) this.sf[i] = ground.kind(p[o], p[o + 2]); const deep = this.law.deep * DEEP[this.sf[i]]; if (DIGS[this.sf[i]] && p[o + 1] < gh[i] + .5 && soil && soil.live && soil.inside(p[o], p[o + 2])) { if (this.give[i] === 2) soil.dig(p[o], p[o + 1], p[o + 2], this.foot, v[o], v[o + 2]); else if (this.give[i] === 3) { const s = Math.hypot(v[o], v[o + 2]), D = this.dep[i]; if (D < deep) soil.dig(p[o], gh[i] - Math.min(this.law.bite, s * .002) * (1 - D / deep), p[o + 2], this.foot * .95, v[o], v[o + 2], 1); } this.give[i] = 1; } else this.give[i] = 0; gh[i] = ground.height(p[o], p[o + 2], gn, o); this.dep[i] = this.give[i] ? Math.max(0, -(soil.again ? soil.again(p[o], p[o + 2]) : soil.at(p[o], p[o + 2]))) : 0; if (p[o + 1] < gh[i] + .4) { const a = Math.floor(p[o] * 1.1), b = Math.floor(p[o + 2] * 1.1), q = Math.imul(a * 374761393 + b * 668265263 | 0, 1274126177); gh[i] += ((q ^ q >>> 13) & 255) * 1.2e-4 + .01; } } }
  contact() { this.touch(null, this.nn); }
  touch(list, n) { // the ground under corners 0 to n, or under those in the list
    const H = this.h, { p, v, w, gh, gn, tick } = this; let e = 0; for (let a = 0; a < n; a++) { const i = list ? list[a] : a; if (gh[i] < -1e8) continue; const o = i * 3, d = (p[o + 1] - gh[i]) * gn[o + 1] - .02; if (d > 0) continue; const nx = gn[o], ny = gn[o + 1], nz = gn[o + 2], vn = v[o] * nx + v[o + 1] * ny + v[o + 2] * nz, tgt = Math.min(-d * 30, 1.5) + (vn < -1 ? -vn * this.law.bounce : 0); if (vn >= tgt) continue; let j = tgt - vn; if (this.give[i]) { const D = this.dep[i] * this.law.sink, cap = (1 + this.law.bounce * 8) * w[i] * H * this.sole * (this.law.q * PUSH[this.sf[i]] * (1 + D * 2 + D * D * D * 6) + this.law.rho * HEAVE[this.sf[i]] * (vn < 0 ? vn * vn : 0)); if (j > cap) { j = cap; this.give[i] = 2; } } let tx = v[o] - vn * nx, ty = v[o + 1] - vn * ny, tz = v[o + 2] - vn * nz; const s = Math.sqrt(tx * tx + ty * ty + tz * tz), f = Math.min(1, (this.law.mu * MU[this.sf[i]] * j + (s > 1 ? Math.min(.1, -d * .7) * (this.give[i] ? this.law.plough : 1) : .006)) / (s + 1e-6)); if (s > 5 && this.give[i] === 1) this.give[i] = 3; if (s > 12 && tick % 12 === i % 12) this.wear(i, s); // friction, plus soil ploughed aside
      v[o] += nx * j - tx * f; v[o + 1] += ny * j - ty * f; v[o + 2] += nz * j - tz * f; if (vn < -1) { e += j * j / w[i]; if (this.ev.length < 400 && rnd() < .06 + j * .02) this.ev.push([2, p[o], gh[i], p[o + 2], v[o], v[o + 1], v[o + 2], j, this.sf[i]]); } else if (s > 6 && rnd() < .012 && this.ev.length < 400) this.ev.push([3, p[o], gh[i], p[o + 2], v[o], v[o + 1], v[o + 2], s, this.sf[i]]); this.hitN++; }
    this.hitE += e; if (e > 0) this.crashed = true;
  }
  wear(i, s) { const u = 1 - s * this.law.wear, { fy, fb, bt } = this; for (const b of this.adjB[i]) if (bt[b] === 0) { fy[b] *= u; fb[b] *= u; } this.dmg[i] += s * 4e-4; } // skin ground thin by the slide
  near() { // pieces that were never neighbours push each other apart
    const { p, x0, nn } = this, g = this.gap, C = 1 / this.cell, r2 = (g * 1.154) ** 2, rest = (g * 2.1) ** 2, M = 8191; if (!this.head) { this.head = new Int32Array(8192); this.next = new Int32Array(this.maxN); } const { head, next, pairs } = this; head.fill(-1); let n = 0; const K = KEY; /* K: hash parts of the three cells either way, worked out once per corner */
    for (let i = 0; i < nn; i++) { const a = i * 3, X = Math.floor(p[a] * C), Y = Math.floor(p[a + 1] * C), Z = Math.floor(p[a + 2] * C), px = p[a], py = p[a + 1], pz = p[a + 2]; for (let d = 0; d < 3; d++) { K[d] = Math.imul(X + d - 1, 73856093); K[3 + d] = Math.imul(Y + d - 1, 19349663); K[6 + d] = Math.imul(Z + d - 1, 83492791); }
      for (let dx = 0; dx < 3; dx++) for (let dy = 3; dy < 6; dy++) { const h2 = K[dx] ^ K[dy]; for (let dz = 6; dz < 9; dz++) for (let j = head[(h2 ^ K[dz]) & M]; j >= 0; j = next[j]) { const b = j * 3, x = px - p[b], y = py - p[b + 1], z = pz - p[b + 2]; if (x * x + y * y + z * z > r2) continue; const u = x0[a] - x0[b], q = x0[a + 1] - x0[b + 1], r = x0[a + 2] - x0[b + 2]; if (u * u + q * q + r * r < rest || n > 59000) continue; pairs[n++] = i; pairs[n++] = j; } } const k = (K[1] ^ K[4] ^ K[7]) & M; next[i] = head[k]; head[k] = i; } this.pn = n;
  }
  repel() { const { p, v, w, pairs, pn, gap } = this; for (let q = 0; q < pn; q += 2) { const i = pairs[q], j = pairs[q + 1], a = i * 3, b = j * 3, x = p[a] - p[b], y = p[a + 1] - p[b + 1], z = p[a + 2] - p[b + 2], d = Math.sqrt(x * x + y * y + z * z); if (d > gap || d < 1e-5) continue; const nx = x / d, ny = y / d, nz = z / d, vn = (v[a] - v[b]) * nx + (v[a + 1] - v[b + 1]) * ny + (v[a + 2] - v[b + 2]) * nz, tgt = Math.min((gap - d) * 8, 1); if (vn >= tgt) continue; const J = (tgt - vn) / (w[i] + w[j]) * .6, ja = J * w[i], jb = J * w[j]; v[a] += nx * ja; v[a + 1] += ny * ja; v[a + 2] += nz * ja; v[b] -= nx * jb; v[b + 1] -= ny * jb; v[b + 2] -= nz * jb; } }
  blast(x, y, z, R, s) { const { p, v } = this; for (let i = 0; i < this.nn; i++) { const o = i * 3, dx = p[o] - x, dy = p[o + 1] - y + .3, dz = p[o + 2] - z, d = Math.hypot(dx, dy, dz) + .3; if (d > R) continue; const f = s * (1 - d / R) / d * Math.min(1, this.w[i] * 4); v[o] += dx * f; v[o + 1] += dy * f; v[o + 2] += dz * f; } }
}
