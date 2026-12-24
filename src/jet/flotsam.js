// What floats. A loose thing in the water is a body for a second or two: it splashes, bobs up, is braked and turns flat side up. Then
// it becomes a raft: it rides the waves by formula, from the moment and the pose in which it settled and a slow path across the
// water. That costs one look at the surface now and then, and a replay needs only the start and a point of the path each second.
//   swim(cargo, c, dt)     one piece of cargo in the water, from Cargo.step        bit(bits, i, dt)  a small piece, true once it has settled
//   stage(cargo, bits, cam)  whose things they are         frame(cargo, t)   once a picture, live and in the replay: drift, knocks and the pose of every raft
//   floatTrack(tape, get)  makes the water and the rafts part of the replay
import { PAPER, FOAM, SCRAP } from './debris.js';
const { floor, sin, cos, sqrt, hypot, min, max, abs, exp, PI } = Math, R = Math.random, KEY = 1, TICK = 8, MAX = 1400;
const SINKS = new Set(['core', 'bcore', 'fan', 'bfan', 'blade', 'strut', 'wheel', 'batt', 'avio', 'pump', 'fdr', 'galley', 'gal', 'panel', 'pedestal', 'glassc', 'laptop', 'wall', 'lav', 'oxy', 'yoke', 'tray', 'turb', 'bblade', 'fblade', 'fhub', 'eng', 'exh', 'gbox', 'shaft', 'mastT', 'swash', 'stator', 'apu', 'winch', 'cutter', 'leg', 'bigwh', 'nwheel', 'gal1', 'pedals', 'link', 'pitot', 'screen', 'ohead', 'lever', 'stick']);
const LIGHT = { cushion: 4, duck: 4, table: 1.6, seat: 1.45, sofa: 1.45, divider: 1.7, ledge: 1.7, strip: 1.6, mag: 1.3, fizz: 1.8 }; // how many times lighter than water; everything else 1.5, people in their vests 1.35
const mul = (a, b, o) => { const [x, y, z, w] = a, [i, j, k, l] = b; o[0] = w * i + x * l + y * k - z * j; o[1] = w * j - x * k + y * l + z * i; o[2] = w * k + x * j - y * i + z * l; o[3] = w * l - x * i - y * j - z * k; return o; };
const turn = (q, x, y, z, o) => { const a = 2 * (q[1] * z - q[2] * y), b = 2 * (q[2] * x - q[0] * z), c = 2 * (q[0] * y - q[1] * x); o[0] = x + q[3] * a + q[1] * c - q[2] * b; o[1] = y + q[3] * b + q[2] * a - q[0] * c; o[2] = z + q[3] * c + q[0] * b - q[1] * a; return o; };
// the smallest turn that brings (x, y, z) upright
const upright = (x, y, z, o) => { const w = 1 + y; if (w < 1e-4) { o[0] = 1; o[1] = o[2] = o[3] = 0; return o; } const l = 1 / hypot(z, x, w); o[0] = -z * l; o[1] = 0; o[2] = x * l; o[3] = w * l; return o; };
const S = { h: 0, sx: 0, sz: 0 }, Q1 = [0, 0, 0, 1], Q2 = [0, 0, 0, 1], Q3 = [0, 0, 0, 1], V = [0, 0, 0];
const thin = h => h[0] < h[1] ? h[0] < h[2] ? 0 : 2 : h[1] < h[2] ? 1 : 2, AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export class Flotsam {
  constructor(sea) { this.sea = sea; this.L = []; this.play = false; this.main = null; this.reset(); }
  reset() { this.L = []; this.by = null; this.tick = -1; this.n = 0; this.last = -9; this.crowd = 0; }
  // ---- still a body
  swim(C, c, dt) {
    const { p, v, w, q, h } = c, sea = this.sea; if (p[1] > 6) { c.wet = 0; return; } const heavy = SINKS.has(c.type); if (heavy && p[1] < -4) { this.drown(v, w, dt, .25); return; }
    const up = c.up, x = q[0], y = q[1], z = q[2], s = q[3], a1 = 2 * (x * y + z * s), b1 = 1 - 2 * (x * x + z * z), c1 = 2 * (y * z - x * s), ext = abs(a1) * h[0] + abs(b1) * h[1] + abs(c1) * h[2] + .01, H = sea.height(p[0], p[2]), sub = (H - p[1] + ext) / (2 * ext); if (sub <= 0) return;
    const sp = hypot(v[0], v[1], v[2]), k = min(1, sub), b = heavy ? .25 : c.person ? 1.35 : LIGHT[c.type] || 1.5; if (!c.wet && sp > 4 && !up) { const m = min(3, 8 * h[0] * h[1] * h[2] * (c.person ? 3 : 1) * 6) * min(1, sp / 25); sea.disturb(p[0], p[2], 1.1 + c.r, -m, v[0] * .1, v[2] * .1); sea.foam(p[0], p[2], .9 + c.r, .4 + min(.8, sp * .02)); }
    const d = exp(-dt * k * (1.5 + sp * .5)); v[0] *= d; v[2] *= d; v[1] = v[1] * d + 9.81 * C.grav * b * k * dt; const r = exp(-dt * k * 2.6); w[0] *= r; w[1] *= r; w[2] *= r; c.wet = (c.wet || 0) + dt; if (heavy || up) return;
    const t = c.person ? 0 : thin(h), ax = t === 0 ? 1 - 2 * (y * y + z * z) : t === 1 ? 2 * (x * y - z * s) : 2 * (x * z + y * s), ay = t === 0 ? a1 : t === 1 ? b1 : c1, az = t === 0 ? 2 * (x * z - y * s) : t === 1 ? 2 * (y * z + x * s) : 1 - 2 * (x * x + y * y), g = (ay < 0 && !c.person ? -1 : 1) * dt * k * 9; w[0] -= az * g; w[2] += ax * g; // flat side up, people face up
    if (c.wet > .9 && hypot(v[0], v[2]) < 1.4 && abs(v[1]) < 1.6 || c.wet > 5) if (this.L.length < MAX) this.settle(C, c, b);
  }
  drown(v, w, dt, b) { const d = exp(-dt * (1.5 + hypot(v[0], v[1], v[2]) * .5)); v[0] *= d; v[2] *= d; v[1] = v[1] * d + 9.81 * b * dt; const r = exp(-dt * 2.5); w[0] *= r; w[1] *= r; w[2] *= r; }
  floats(bits, i) { const k = bits.kind[i]; return k === PAPER || k === FOAM || k === SCRAP && i % 3 === 0; } // every third scrap is honeycomb panel
  bit(B, i, dt) {
    const a = i * 3, { p, v, w } = B, y = p[a + 1]; if (y > 6) return false; const fl = this.floats(B, i); if (y < -3) { const s = hypot(v[a], v[a + 1], v[a + 2]), d = exp(-dt * (1.6 + s * .5)), r = exp(-dt * 2.5); v[a] *= d; v[a + 1] = v[a + 1] * d + 9.81 * (fl ? 1.7 : .2) * dt; v[a + 2] *= d; w[a] *= r; w[a + 1] *= r; w[a + 2] *= r; return false; }
    const h = this.sea.height(p[a], p[a + 2]) - y; if (h < 0) return false; const s = min(1, h * 5 + .1), sp = hypot(v[a], v[a + 1], v[a + 2]), d = exp(-dt * s * (1.8 + sp * .5)), r = exp(-dt * 2.5 * s); if (sp > 9 && h < sp * dt * 2 && i % 5 === 0) this.sea.foam(p[a], p[a + 2], .9, min(.5, sp * .02));
    v[a] *= d; v[a + 1] = v[a + 1] * d + 9.81 * (fl ? 1.7 : .2) * s * dt; v[a + 2] *= d; w[a] *= r; w[a + 1] *= r; w[a + 2] *= r; if (!fl || h > .3 || v[a] ** 2 + v[a + 2] ** 2 > 1 || this.L.length >= MAX) return false; const q = B.q, n = i * 4;
    this.add({ src: 2, id: i, o: [p[a], y, p[a + 2]], q: [q[n], q[n + 1], q[n + 2], q[n + 3]], ax: 2, r: B.r[i], half: .02, low: 0, soak: 0, k: [] }, v[a], v[a + 2]); return true;
  }
  // ---- from body to raft
  settle(C, c, b) {
    const t = c.person ? 0 : thin(c.h), hy = c.h[t], src = C === this.main ? 0 : 1; for (const e of c.person ? c.person.parts : [c]) { e.asleep = true; e.raft = true; } if (c.person) c.person.asleep = true; const id = C.items.indexOf(c);
    this.add({ src, id, o: c.p.slice(), q: c.q.slice(), ax: t, r: c.person ? .55 : hypot(c.h[0], c.h[1], c.h[2]) * .8, half: hy, low: c.person ? -.05 : hy * (1 - 2 / b), soak: c.person ? 0 : /^case|seat|sofa|brief|hamper|golf|uld/.test(c.type) ? hy * .42 : 0, k: [] }, c.v[0], c.v[2]);
  }
  add(r, vx, vz) { r.t0 = this.now ?? 0; this.ready(r); r.h0 = this.sea.height(r.o[0], r.o[2]); r.x = r.px = r.o[0]; r.z = r.pz = r.o[2]; r.vx = vx; r.vz = vz; r.w = (R() - .5) * .16; r.a = r.pa = 0; r.g = .6 + R() * .8; r.k = [r.x, r.z, 0]; this.L.push(r); this.by = null; }
  // everything that follows from the recorded values
  ready(r) { const s = r.ax, q = r.q, a = turn(q, AX[s][0], AX[s][1], AX[s][2], [0, 0, 0]), f = a[1] < 0 && !(s === 0 && abs(r.low + .05) < 1e-6) ? -1 : 1; r.up = mul(upright(a[0] * f, a[1] * f, a[2] * f, [0, 0, 0, 1]), q, [0, 0, 0, 1]); if (r.up[0] * q[0] + r.up[1] * q[1] + r.up[2] * q[2] + r.up[3] * q[3] < 0) for (let i = 0; i < 4; i++) r.up[i] *= -1; r.ph = (r.o[0] * 7.3 + r.o[2] * 3.1) % 6.28; r.P = r.o.slice(); r.Q = q.slice(); r.at = -9; }
  // ---- drift and knocks, eight times a second and only live
  drift() {
    const L = this.L, sea = this.sea, D = 1 / TICK, hash = this.hash ||= new Map(), W = sea.wind || [.09, .05]; hash.clear(); const cell = 1.3, key = (i, j) => (i + 40000) * 100000 + j + 40000, C = this.main, s = C?.S, near = s?.head && s.crashed && s.pn >= 0 ? s : null;
    for (const r of L) { r.px = r.x; r.pz = r.z; r.pa = r.a; const fx = sea.flow(r.x, r.z, V), slow = r.dry ? 0 : 1, k = r.dry ? .5 : .06; r.vx += ((W[0] * r.g + fx[0] * .5) * slow - r.vx) * k; r.vz += ((W[1] * r.g + fx[2] * .5) * slow - r.vz) * k; r.w *= .985; if (r.src === 2) continue; const e = key(floor(r.x / cell), floor(r.z / cell)); r.nx = hash.get(e); hash.set(e, r); }
    for (const r of L) { if (r.src === 2) continue; const i = floor(r.x / cell), j = floor(r.z / cell); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let q = hash.get(key(i + a, j + b)); q; q = q.nx) { if (q === r) continue; const dx = r.x - q.x, dz = r.z - q.z, d = hypot(dx, dz) + 1e-4, m = (r.r + q.r) * .8 - d; if (m <= 0) continue; const f = min(.10, m * .30) / d, n = ((r.vx - q.vx) * dx + (r.vz - q.vz) * dz) / d, g = n < 0 ? -n * .35 / d : 0; r.vx += dx * (f + g); r.vz += dz * (f + g); if (n < -.05) r.w += (R() - .5) * min(.5, -n); } // two things that meet push each other off and turn a little
      if (near) { const C1 = 1 / near.cell, X = floor(r.x * C1), Y = floor(r.P[1] * C1), Z = floor(r.z * C1), p = near.p; let n = 0; for (let dy = -1; dy < 2 && n < 3; dy++) for (let e = near.head[((X * 73856093) ^ ((Y + dy) * 19349663) ^ (Z * 83492791)) & 8191]; e >= 0 && n < 3; e = near.next[e]) { const o = e * 3, dx = r.x - p[o], dz = r.z - p[o + 2], d = hypot(dx, dz) + .01; if (d > r.r + .15 || abs(p[o + 1] - r.P[1]) > .7) continue; n++; r.vx += dx / d * .12 + near.v[o] * .1; r.vz += dz / d * .12 + near.v[o + 2] * .1; } } }
    for (const r of L) { const l = hypot(r.vx, r.vz); if (l > 2) { r.vx *= 2 / l; r.vz *= 2 / l; } r.x += r.vx * D; r.z += r.vz * D; r.a += r.w * D; const at = (this.tick + 1) / TICK - r.t0; for (let n = r.k.length / 3; n * KEY <= at; n++) { const o = at - n * KEY; r.k.push(r.x - r.vx * o, r.z - r.vz * o, r.a - r.w * o); } }
  }
  // place and turn of one raft at time t: where it is on its path, how high the water stands there and which way it leans
  pose(r, t) {
    let x, z, a; if (this.play) { const k = r.k, n = k.length / 3 - 1, u = max(0, (t - r.t0) / KEY), i = min(n, floor(u)), f = u - i, o = i * 3; if (i >= n) { x = k[o]; z = k[o + 1]; a = k[o + 2]; } else { const g = c => { const p0 = k[o + c], p1 = k[o + 3 + c], m0 = i ? (p1 - k[o - 3 + c]) / 2 : p1 - p0, m1 = i + 1 < n ? (k[o + 6 + c] - p0) / 2 : p1 - p0, f2 = f * f, f3 = f2 * f; return p0 * (2 * f3 - 3 * f2 + 1) + p1 * (3 * f2 - 2 * f3) + m0 * (f3 - 2 * f2 + f) + m1 * (f3 - f2); }; x = g(0); z = g(1); a = g(2); } } else { const f = min(1, max(0, t * TICK - this.tick)); x = r.px + (r.x - r.px) * f; z = r.pz + (r.z - r.pz) * f; a = r.pa + (r.a - r.pa) * f; }
    const sea = this.sea, d = max(0, t - r.t0); sea.surface(x, z, S); const rest = r.low - r.soak * (1 - exp(-d / 70)), e = exp(-d * 1.5), bed = sea.w.base(x, z); let y = S.h + rest + (r.o[1] - r.h0 - rest) * e * (cos(d * 3.1) + .3 * sin(d * 3.1)) + .018 * min(1, d) * sin(d * 1.7 + r.ph) * min(1, r.r * 1.6); r.dry = y < bed + r.half; if (r.dry) y = bed + r.half;
    const P = r.P, Q = r.Q; P[0] = x; P[1] = y; P[2] = z; const u = 1 - exp(-d * 1.6), g = r.dry ? 0 : u, rock = .05 * u * (r.dry ? 0 : 1), m = 1.6; let nx = -S.sx * g * .9 + rock * sin(d * 1.3 + r.ph) * m * .5, nz = -S.sz * g * .9 + rock * cos(d * 1.05 + r.ph * 2) * m * .5; const l = 1 / hypot(nx, 1, nz); nx *= l; nz *= l;
    const h = sin(a / 2), c = cos(a / 2), w = 1 + l, v = 1 / hypot(nz, nx, w); Q1[0] = nz * v; Q1[1] = 0; Q1[2] = -nx * v; Q1[3] = w * v; Q2[0] = 0; Q2[1] = h; Q2[2] = 0; Q2[3] = c; mul(Q1, Q2, Q3); const b = r.up, q = r.q; let s = 0; for (let i = 0; i < 4; i++) s += (Q1[i] = q[i] + (b[i] - q[i]) * u) ** 2; s = 1 / sqrt(s); for (let i = 0; i < 4; i++) Q1[i] *= s; mul(Q3, Q1, Q);
  }
  // ---- once a picture
  stage(C, bits, cam) { this.main = C; this.bits = bits; this.cam = cam; }
  frame(C, t) {
    const { cam, bits } = this;
    if (C !== this.main) { this.lay(C); return; } this.now = t; const L = this.L; if (!L.length) { this.tick = floor(t * TICK); return; } this.n++; const jump = this.play && (t < this.last || t - this.last > .12); this.last = t; if (!this.play) { const k = floor(t * TICK); if (k - this.tick > 40) this.tick = k - 1; while (this.tick < k) { this.tick++; this.drift(); } }
    const kinds = this.kinds ||= new Set(); this.sea.settime(t); kinds.clear(); for (let i = 0; i < L.length; i++) { const r = L[i]; if (t < r.t0) { r.at = -9; continue; } const d = cam ? hypot(r.P[0] - cam.x, r.P[2] - cam.z) : 0, every = d < 45 ? r.src === 2 ? 2 : 1 : d < 140 ? 3 : 12; if (!jump && r.at >= 0 && every > 1 && (i + this.n) % every) { if (this.play && r.src === 2) this.small(r, bits, kinds); continue; } this.pose(r, t); r.at = t; if (r.src === 2) this.small(r, bits, kinds); }
    for (const k of kinds) bits.dirty[k] = 1; this.lay(C); if (this.play && kinds.size) bits.sync(0);
  }
  small(r, B, kinds) { if (!B || B.on[r.id] === 1) return; const i = r.id, a = i * 3, b = i * 4, k = B.kind[i]; if (i - B.off[k] >= B.cnt[k]) return; B.p[a] = r.P[0]; B.p[a + 1] = r.P[1]; B.p[a + 2] = r.P[2]; for (let j = 0; j < 4; j++) B.q[b + j] = r.Q[j]; B.on[i] = 2; B.matrix(i, 0, B.m[k].instanceMatrix.array, i - B.off[k]); kinds.add(k); }
  // cargo keeps the place where it settled; only the picture moves
  lay(C) {
    const src = C === this.main ? 0 : 1, D = C.data, t = this.now; for (const r of this.L) { if (r.src !== src || t < r.t0) continue; const c = C.items[r.id]; if (!c || !c.on || c.sp && !C.raw) continue; /* being fetched by a boat: drawn there */ const parts = c.person ? c.person.parts : null, q = r.q, inv = Q2; inv[0] = -q[0]; inv[1] = -q[1]; inv[2] = -q[2]; inv[3] = q[3]; mul(r.Q, inv, Q3); if (!parts) { this.set(D, r.id * 8, r.P[0], r.P[1], r.P[2], r.Q); continue; } const ids = r.ids ||= parts.map(e => C.items.indexOf(e)); for (let i = 0; i < parts.length; i++) { const e = parts[i]; turn(Q3, e.p[0] - r.o[0], e.p[1] - r.o[1], e.p[2] - r.o[2], V); mul(Q3, e.q, Q1); this.set(D, ids[i] * 8, r.P[0] + V[0], r.P[1] + V[1], r.P[2] + V[2], Q1); } }
  }
  set(D, o, x, y, z, q) { D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 4] = q[0]; D[o + 5] = q[1]; D[o + 6] = q[2]; D[o + 7] = q[3]; }
  // ---- the recording. The path is closed with one more point, a little ahead, while it is being shown or saved
  close() { for (const r of this.L) { const o = (r.k.length / 3) * KEY - ((this.tick + 1) / TICK - r.t0); r.k.push(r.x + r.vx * o, r.z + r.vz * o, r.a + r.w * o); } }
  open() { for (const r of this.L) r.k.length -= 3; }
  save() { if (!this.play) { this.close(); this.play = true; const s = this.save(); this.play = false; this.open(); return s; } const H = [], K = []; for (const r of this.L) { H.push(r.src, r.id, r.t0, ...r.o, ...r.q, r.ax, r.r, r.half, r.low, r.soak, r.h0, r.k.length / 3); for (const v of r.k) K.push(v); } return { h: Float32Array.from(H), k: Float32Array.from(K) }; }
  load(d) {
    this.reset(); const W = 17; if (!d || !(d.h instanceof Float32Array) || !(d.k instanceof Float32Array) || d.h.length % W || d.h.length > MAX * W || !d.h.every(Number.isFinite) || !d.k.every(v => abs(v) < 1e5)) return; let o = 0; const L = []; for (let i = 0; i < d.h.length; i += W) { const h = d.h.subarray(i, i + W), n = h[16]; if (![0, 1, 2].includes(h[0]) || !Number.isInteger(h[1]) || h[1] < 0 || h[1] > 65535 || ![0, 1, 2].includes(h[10]) || !Number.isInteger(n) || n < 1 || o + n * 3 > d.k.length || h.subarray(3, 6).some(v => abs(v) > 1e5) || abs(hypot(h[6], h[7], h[8], h[9]) - 1) > .02 || h.subarray(11, 16).some(v => abs(v) > 20)) return; L.push({ src: h[0], id: h[1], t0: h[2], o: [...h.subarray(3, 6)], q: [...h.subarray(6, 10)], ax: h[10], r: h[11], half: h[12], low: h[13], soak: h[14], h0: h[15], k: d.k.slice(o, o + n * 3) }); o += n * 3; } for (const r of L) this.ready(r); this.L = L;
  }
}
// get: { sea: () => the water of this place or nothing }
export function floatTrack(tape, get) {
  tape.track('water', {
    save: () => { const s = get.sea(); return s ? { v: 1, log: s.rip.save(), rafts: s.flot.save() } : null; },
    load: d => { const s = get.sea(); if (!s || !d || d.v !== 1) return; s.rip.load(d.log); s.flot.load(d.rafts); },
    reset: () => { const s = get.sea(); if (!s) return; s.rip.live = true; s.rip.reset(); s.flot.play = false; s.flot.reset(); },
    enter: loaded => { const s = get.sea(); if (!s) return; s.rip.enter(); s.flot.loaded = !!loaded; if (!loaded) s.flot.close(); s.flot.play = true; for (const r of s.flot.L) r.at = -9; }, exit: () => { const s = get.sea(); if (!s) return; s.rip.exit(); s.flot.play = false; if (!s.flot.loaded) s.flot.open(); for (const r of s.flot.L) r.at = -9; },
    pose: t => { const s = get.sea(); if (s) { s.rip.run(t); s.settime(t); } } });
}
