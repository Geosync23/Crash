/* What can happen to a railway: the moving and breaking half of line-look.js (its methods are added to LineLook there).
   Everything works on the kit's parts and on the line texture; nothing here needs a browser, so it can be tested in node. */
import { V } from './kit.js';
const { abs, min, max, hypot, floor, round, ceil, sin, cos, atan2, sqrt, PI, exp } = Math, rr = (a, b) => a + (b - a) * Math.random();
const MISS = -99;
export const Damage = {
  /* ---------- every frame ---------- */
  act(dt, t) {
    const { K, gate: g } = this; for (const b of this.L.breaks) if (!this.seen.has(b)) { this.seen.add(b); this.show(b); } if (this.seen.size && !this.L.breaks.length && !this.broke) this.seen.clear();
    if (dt > 0) { for (let i = this.later.length - 1; i >= 0; i--) { const q = this.later[i]; if ((q.t -= dt) <= 0) { this.later.splice(i, 1); q.f(); } } if (K.live.length) this.fall(min(dt, .05)); for (const h of this.heaps) if (h.f < 1) this.flow(h, dt); }
    /* the bars take six seconds down and up; the lamps start at once */
    if (g.works && g.down !== g.want) { g.down = g.want > g.down ? min(g.want, g.down + dt / 5) : max(g.want, g.down - dt / 4); this.swing(); } const on = g.works && (g.want > 0 || g.down > 0), f = floor(t * 1.7) % 2; this.lit[0] = on && f ? 1 : 0; this.lit[1] = on && !f ? 1 : 0;
  },
  fall(dt) {
    const S = this.solids, K = this.K; const G = this.gnd ||= { heightN: (x, z, N, o) => this.w.heightN(x, z, N, o) }; const was = K.live.slice(), a = [0, 0, 0], v = [0, 0, 0];
    K.step(dt, G, S ? (x, w, r) => { for (let i = 0; i < 3; i++) { a[i] = x[i]; v[i] = w[i]; } if (S.bit(a, v, 0, r)) for (let i = 0; i < 3; i++) { x[i] = a[i]; w[i] = v[i]; } } : null);
    for (const p of was) { if (!p.on && p.x[1] > -300 && p.h[1] > .3 && p.m > 300 && (p.tag === 'stone')) this.settle(p); const h = p.v[1] < -7 && !p.thud; if (h) p.thud = true; if (p.thud && p.v[1] > -2) { p.thud = false; this.on.dust([...p.x], min(6, .5 + sqrt(p.m) * .03), [...p.v]); this.on.noise(p.tag === 'rail' || p.tag === 'mast' || p.tag === 'arch' ? 'steel' : 'thud', [...p.x], min(1, p.m / 3000)); } }
  },
  /* a stone that has come to rest is in the way until something heavier says otherwise */
  settle(p) { const S = this.solids; if (!S) return; if (p.box) S.drop(p.box); const c = Math.cos(p.a), s = Math.sin(p.a); const b = p.box = { x: p.x[0], z: p.x[2], hl: p.h[0], hw: p.h[2], c, s, y0: p.x[1] - p.h[1], y1: p.x[1] + p.h[1], home: true, kind: 'wall', hp: p.m * 9, W: 0, big: true, loose: true, snap: (q, v) => { p.box = null; this.K.loose(p.id, V.add([0, 0, 0], v, .75), [rr(-3, 3), rr(-3, 3), rr(-3, 3)]); } }; S.put(b); this.boxes.push(b); },
  after(t, f) { this.later.push({ t, f }); },

  /* ---------- crossing and signals ---------- */
  gates(down, works = true) { this.gate.works = works; this.gate.want = down ? 1 : 0; },
  /* called with the train's front and rear and its speed: lamps and gates 22 seconds before it arrives, open again behind it */
  watch(front, rear, v) { const X = this.L.crossing; if (!X || !this.gate.works) return; const l = this.L.length; let d = X.s - front, e = X.s - rear; if (this.L.loop) { d -= l * floor(d / l); e -= l * floor(e / l); } const over = this.L.loop ? d > e : d <= 0 && e > 0; this.gates(over || d > 0 && d < max(60, v * 22) && v > .5); },
  swing() { const g = this.gate; for (const b of g.bars) { const p = this.K.parts[b.id]; if (p.on || p.gone || p.moved && !p.swung) continue; const f = g.down * g.down * (3 - 2 * g.down), a = (1 - f) * 1.38, s = sin(a / 2), k = V.cross(b.dir, [0, 1, 0]); p.q = [k[0] * s, k[1] * s, k[2] * s, cos(a / 2)]; p.moved = p.swung = true; this.K.write(p);
    if (this.solids) { if (f > .8 && !b.box) { const c = V.add(b.p, b.dir, b.len / 2), h = atan2(b.dir[2], b.dir[0]); b.box = { x: c[0], z: c[2], hl: b.len / 2, hw: .08, c: cos(h), s: sin(h), y0: c[1] - .12, y1: c[1] + .12, home: true, kind: 'wood', hp: 2600, part: b.id, snap: (q, v) => { b.box = null; this.off(b.id, v); } }; this.solids.put(b.box); } else if (f < .7 && b.box) { this.solids.drop(b.box); b.box = null; } } } },
  signal(i, aspect) { const s = this.signals[i]; if (!s) return; s.aspect = aspect; for (const k in s.lamps) { const p = this.K.parts[s.lamps[k]]; p.gone = k !== aspect; this.K.write(p); } },

  /* ---------- single things ---------- */
  off(id, v = [0, 0, 0], q = 1) { const K = this.K, p = K.parts[id]; if (p.on || p.gone) return p; const l = hypot(...v), f = min(1, 26 / (l + 1e-6)) * .7 * q; K.loose(id, [v[0] * f + rr(-.4, .4), max(0, v[1] * f) + rr(0, 1) + min(3, l * .06), v[2] * f + rr(-.4, .4)], [rr(-1, 1) * (1 + l * .1), rr(-1, 1), rr(-1, 1) * (1 + l * .1)]); if (this.solids) for (const b of this.boxes) if (b.part === id) this.solids.drop(b); const m = this.masts.find(m => m.id === id); if (m && !m.pole && !m.down) { m.down = true; this.each(m.s - this.spanM * .98, m.s + this.spanM * .98, o => { this.D[o + 7] = 9; }); this.on.noise('wire', [...p.x], 1); } this.on.noise(p.tag === 'fence' || p.tag === 'bar' ? 'crack' : 'clang', [...p.x], min(1, p.m / 500)); return p; },
  snapMast(s, v = [0, 0, 2]) { let b = null, m = 1e9; for (const q of this.masts) { let d = abs(q.s - s); if (this.L.loop) d = min(d, this.L.length - d); if (d < m && !this.K.parts[q.id].on) { m = d; b = q; } } if (b) this.off(b.id, v); return b; },
  spare(kind, p, a = 0, v = [0, 0, 0], w = [rr(-4, 4), rr(-3, 3), rr(-4, 4)]) { const L = this.store[kind], n = (this.next ||= {})[kind] = ((this.next[kind] ?? -1) + 1) % L.length, q = this.K.parts[L[n]]; if (q.box) { this.solids?.drop(q.box); q.box = null; } const live = this.K.live.indexOf(q); if (live >= 0) this.K.live.splice(live, 1); q.on = q.gone = false; q.moved = true; q.used = true; this.used = true; q.x = [...p]; q.v = [0, 0, 0]; q.w = [0, 0, 0]; q.q = [0, sin(-a / 2), 0, cos(-a / 2)]; q.a = 0; this.K.loose(q.id, v, w); this.K.write(q); return q; },

  /* ---------- the track ---------- */
  show(b) {
    const L = this.L, D = this.D, m = max(b.len, 1); if (b.look) return; const s0 = b.s - m / 2, s1 = b.s + m / 2, F = this.fr(b.s);
    if (b.kind === 'gap') { const both = b.rail === 'both' || m > 14, side = b.rail === 'left' ? -1 : 1; this.each(s0 - 7, s1 + 7, (o, s) => { const inn = s > s0 - .5 && s < s1 + .5, u = inn ? 0 : max(0, 1 - (s < s0 ? s0 - s : s - s1) / 7); for (const e of both ? [-1, 1] : [side]) { const k = o + (e < 0 ? 8 : 10); if (inn) D[k + 1] = MISS; else if (D[k + 1] > -50) { D[k] += u * u * u * e * .26; D[k + 1] += u ** 3 * (e > 0 ? .20 : -.05); } } }); if (m > 1.5) this.spare('rail', this.pt(F, 0, .1, side * 1.9), F.a + .2, [0, .5, 0], [0, .3, 0]); }
    else if (b.kind === 'buckle') { const w = max(m, 14), amp = b.amp || .42; this.each(b.s - w / 2, b.s + w / 2, (o, s) => { const u = (s - b.s) / w, e = amp * cos(PI * u) ** 2 * sin(u * 2 * PI * 1.5); D[o + 8] += e; D[o + 10] += e; D[o + 9] += abs(e) * .1; D[o + 11] += abs(e) * .1; D[o + 12] = max(D[o + 12], abs(e) * .18); }); }
    else if (b.kind === 'washout') { const S = this.w.soil; this.each(s0 - 6, s1 + 6, (o, s) => { const inn = s > s0 && s < s1, u = inn ? 1 : max(0, 1 - (s < s0 ? s0 - s : s - s1) / 6); if (inn) D[o + 6] = 9; else D[o + 6] = max(D[o + 6], u * .4); const t = (s - b.s) / (m / 2 + 6), g = -.5 * max(0, 1 - t * t); for (const k of [9, 11]) if (D[o + k] > -50) D[o + k] += g; if (inn && Math.random() < .55) D[o + 12] = 2; }); if (S?.live) for (let k = 0; k < 26; k++) for (let e = -7; e <= 7; e += 1.6) for (let s = s0; s <= s1; s += 1.6) { const G = this.fr(s), p = this.pt(G, 0, 0, e); if (S.inside(p[0], p[2])) S.dig(p[0], this.w.base(p[0], p[2]) - 2.1, p[2], 1.5, G.q[0] * 4, G.q[2] * 4, .9); } }
    this.on.dust(this.pt(F, 0, .2, 0), 1 + m * .1, [0, 1, 0]);
  },
  plough(s, side, force, small) {
    const D = this.D, sg = side < 0 ? -1 : 1, F = min(1, force); this.each(s - 2.5, s + 2.5, (o, q) => { const u = exp(-((q - s) ** 2) / 2.2) * F; D[o + 6] < 5 && (D[o + 6] = min(.5, D[o + 6] + u * .22)); if (D[o + 12] < 1.5) D[o + 12] = min(1, D[o + 12] + u * .4); if (!small || F > .15) for (const k of [8, 10]) if (D[o + k + 1] > -50) { D[o + k] += sg * u * .22; if (abs(D[o + k]) > .9 && abs(q - s) < .6) { D[o + k + 1] = MISS; if ((this.torn = (this.torn || 0) + 1) % 5 === 1) { const G = this.fr(s); this.spare('rail', this.pt(G, 0, .5, sg * 1.2), G.a + rr(-.3, .3), [G.f[0] * 6 + G.q[0] * sg * 4, rr(2, 5), G.f[2] * 6 + G.q[2] * sg * 4]); } } } });
    if (F > .3 && Math.random() < F * .25) { const G = this.fr(s); this.spare('sleeper', this.pt(G, 0, .3, side), G.a + PI / 2 + rr(-.6, .6), [G.f[0] * rr(1, 7) + G.q[0] * sg * rr(1, 5), rr(1, 5), G.f[2] * rr(1, 7) + G.q[2] * sg * rr(1, 5)]); }
  },
  burn(s, half = 5) { this.each(s - half, s + half, (o, q) => { this.D[o + 13] = min(1, this.D[o + 13] + 1 - ((q - s) / half) ** 2); }); },

  /* ---------- bridges and trestles ---------- */
  breakRail(s, p, v) { for (const q of this.spans) if (q.up && s >= q.a && s <= q.b) { const e = this.local(s, p); const id = q.rails.length > 1 ? q.rails[e < 0 ? 0 : 1] : q.rails[0]; this.off(id, v); this.each(q.a, q.b, (o, u) => { const i = round(u / this.L.h) % (this.L.n + 1); this.wall[i] = 0; }); return; } },
  local(s, p) { const o = this.L.at(s); return (p[0] - o.p[0]) * o.r[0] + (p[2] - o.p[2]) * o.r[2]; },
  drop(q, v = [0, 0, 0], d = 0) {
    if (!q || !q.up) return; q.up = false; this.broke = true; const L = this.L; for (const id of q.ids) this.off(id, V.add([rr(-.5, .5), 0, rr(-.5, .5)], v, .25)); for (let i = max(0, floor(q.a / L.h)); i <= min(L.n, ceil(q.b / L.h)); i++) this.deck[i] = this.wall[i] = 0; const F = this.fr((q.a + q.b) / 2); for (let k = 0; k < 3; k++) this.spare('sleeper', this.pt(F, rr(-3, 3), .1, rr(-.5, .5)), F.a + PI / 2, [rr(-1, 1), 0, rr(-1, 1)]); this.on.dust(this.pt(F, 0, -1, 0), 3, [0, -2, 0]); this.on.noise('collapse', F.p, 1);
    const b = L.breaks.find(b => b.look && abs(b.s - (q.a + q.b) / 2) < b.len / 2 + (q.b - q.a)); if (b) { const a0 = min(b.s - b.len / 2, q.a), b0 = max(b.s + b.len / 2, q.b); b.s = (a0 + b0) / 2; b.len = b0 - a0; } else { const n = L.tear((q.a + q.b) / 2, q.b - q.a, 'gap', { rail: 'both', look: true, deep: true }); this.seen.add(n); } this.hang();
  },
  /* rails across a short hole hang in it, across a long one they are gone and their ends droop */
  hang() { const D = this.D, B = this.L.breaks.filter(b => b.look); for (const b of B) { const s0 = b.s - b.len / 2, s1 = b.s + b.len / 2, short = b.len < 13; this.each(s0 - 8, s1 + 8, (o, s) => { const inn = s > s0 && s < s1, e = 4; if (inn) { D[o + 12] = short && ((s * 7.3 | 0) % 3) ? .3 : 2; const d = min(s - s0, s1 - s), dy = short ? -.9 * sin(PI * (s - s0) / b.len) : d < e ? -((d / e) ** 2) * 2.2 : MISS; D[o + 9] = dy; D[o + 11] = dy < -50 ? dy : dy * .8 - .1; D[o + 8] = short ? .12 : d * .06; } }); } },
  knock(B, k, v) { for (let i = 0; i <= k; i++) this.off(B.tiers[i], v, i === k ? 1 : .3); this.on.dust([...this.K.parts[B.tiers[k]].x], 3, [0, 1, 0]); for (const q of this.spans) if (q.up && q.legs.includes(B)) this.after(rr(.15, .5), () => this.drop(q)); },
  pierOut(w, s, v = [0, 0, 0]) { let B = null, m = 1e9; for (const b of w.bents || []) if (b.tiers.length && abs(b.s - s) < m) { m = abs(b.s - s); B = b; } if (!B) return null; for (const id of B.tiers) this.off(id, v); for (const q of w.spans) if (q.up && (q.legs.includes(B) || B.s >= q.a - .6 && B.s <= q.b + .6)) this.after(rr(.3, .8), () => this.drop(q)); return B.s; },
  work(s) { return this.L.works.find(w => w.spans && s >= w.s0 - 5 && s <= w.s1 + 5) || null; },
  cutPier(s) { const w = this.work(s); if (!w) return null; if (w.arch && abs(s - w.arch.c) < w.arch.half) { this.collapse(s, 8); return s; } return this.pierOut(w, s, [rr(-2, 2), 0, rr(-2, 2)]); },
  /* v: metres along the bridge per second at which the collapse travels */
  collapse(s, half = 30, v = 28) {
    const w = this.work(s); if (!w) return null; let a = max(w.s0, s - half), b = min(w.s1, s + half); if (w.arch && b > w.arch.c - w.arch.half && a < w.arch.c + w.arch.half) { a = min(a, w.arch.c - w.arch.half); b = max(b, w.arch.c + w.arch.half); }
    for (const q of w.spans) { const c = (q.a + q.b) / 2; if (c > a && c < b) this.after(abs(c - s) / v + rr(0, .12), () => this.drop(q)); } for (const B of w.bents || []) if (B.s > a - 1 && B.s < b + 1) this.after(abs(B.s - s) / v + rr(.05, .3), () => { const F = this.fr(B.s), e = Math.random() < .5 ? -1 : 1; B.tiers.forEach((id, i) => this.off(id, [F.q[0] * e * rr(1, 3) + F.f[0] * rr(-2, 2), 0, F.q[2] * e * rr(1, 3) + F.f[2] * rr(-2, 2)], 1)); this.on.dust([...this.K.parts[B.tiers[0]]?.x || F.p], 4, [0, 0, 0]); }); this.broke = true; return [a, b];
  },

  /* ---------- the mountain joins in ---------- */
  uphill(s) { const F = this.fr(s), h = e => { const p = this.pt(F, 0, 0, e * 17); return this.ground(p[0], p[2]); }; return h(1) > h(-1) ? 1 : -1; },
  rockfall(s, n = 14) { const e = this.uphill(s); for (let i = 0; i < n; i++) this.after(rr(0, 1.6), () => { const F = this.fr(s + rr(-9, 9)), d = rr(12, 24), p = this.pt(F, 0, 0, e * d); p[1] = this.ground(p[0], p[2]) + rr(2, 5); const k = rr(3, 7) + d * .12; this.spare('stone', p, rr(0, 6), [-F.q[0] * e * k + rr(-1, 1), rr(0, 2), -F.q[2] * e * k + rr(-1, 1)], [rr(-4, 4), rr(-2, 2), rr(-4, 4)]); this.on.dust(p, 2, [0, 1, 0]); this.on.noise('rock', p, .7); }); return e; },
  slide(s, len = 26) { const e = this.uphill(s), h = { s, len, side: e, f: 0, t: 0, top: min(3.4, 1.4 + len * .06), reach: 6.5 }; this.heaps.push(h); this.solids && (this.solids.heaps = this.heaps); this.mound?.(h); this.after(.3, () => this.rockfall(s, 18)); this.on.noise('slide', this.fr(s).p, 1); return h; },
  flow(h, dt) { h.t += dt; h.f = min(1, h.t / 2.6); h.draw?.(); if (Math.random() < dt * 24) { const F = this.fr(h.s + rr(-.5, .5) * h.len); this.on.dust(this.pt(F, 0, 1, h.side * rr(-1, 9)), 4, [-F.q[0] * h.side * 5, 1, -F.q[2] * h.side * 5]); } if (h.f > .4 && !h.pushed) { h.pushed = true; this.each(h.s - h.len / 2, h.s + h.len / 2, (o, q) => { const u = max(0, 1 - ((q - h.s) / h.len * 2) ** 2); for (const k of [8, 10]) if (this.D[o + k + 1] > -50) this.D[o + k] -= h.side * u * .35; this.D[o + 12] = max(this.D[o + 12], u * .4); }); } },
  /* height of the heap above the rail at line place s, side */
  heapAt(h, s, side) { let d = s - h.s; if (this.L.loop) d -= this.L.length * round(d / this.L.length); const u = 2 * d / h.len; if (abs(u) >= 1) return -9; const x = side * h.side, front = 13 - h.f * (13 + h.reach), a = x < front ? 0 : min(1, (x - front) / 5.5), end = x > 9 ? max(0, 1 - (x - 9) / 6) : 1; return -1.1 + (h.top + 1.1) * sqrt(1 - u * u) * (a * a * (3 - 2 * a)) * (.35 + .65 * end) * (.80 + .12 * sin(d * 1.7 + x) + .10 * sin(d * 3.1 - x * 2.3) + .06 * sin(d * 5.3 + x * 4.1)); },

  /* ---------- replay and mending ---------- */
  pose() { return { parts: this.K.pose(), gate: this.gate.down, want: this.gate.want, works: this.gate.works, heaps: this.heaps.map(h => ({ ...h, draw: undefined, mesh: undefined })), track: this.track0(), n: this.L.breaks.length }; },
  setPose(x) { this.K.setPose(x.parts); this.gate.down = x.gate; this.gate.want = x.want; this.gate.works = x.works; for (const b of this.gate.bars) { const p = this.K.parts[b.id]; if (p.swung && !p.on) this.K.write(p); } this.heaps.forEach((h, i) => { const q = x.heaps[i]; h.f = q ? q.f : 0; h.draw?.(); }); if (x.track) { this.D.set(this.D0); for (let i = 0; i < x.track.i.length; i++) this.D[x.track.i[i]] = x.track.v[i]; this.touched = true; } },
  /* only the numbers that differ from the undamaged line; the same object as long as nothing changed */
  track0() { if (!this.touched && this.lastTrack) return this.lastTrack; const { D, D0 } = this, i = [], v = []; for (let k = 0; k < D.length; k++) if (D[k] !== D0[k]) { i.push(k); v.push(D[k]); } return this.lastTrack = { i: Int32Array.from(i), v: Float32Array.from(v) }; },
  heal() {
    this.later.length = 0; this.L.mend(); this.seen.clear(); this.broke = false; this.lastTrack = null; for (const k in this.store) for (const id of this.store[k]) { const p = this.K.parts[id]; if (p.box) p.box = null; } this.K.heal(); for (const k in this.store) for (const id of this.store[k]) { this.K.parts[id].gone = true; this.K.write(this.K.parts[id]); } this.used = false; this.next = {}; this.D.set(this.D0); this.touched = true; for (const q of this.spans) q.up = true; for (const m of this.masts) m.down = false;
    const L = this.L; for (let i = 0; i <= L.n; i++) this.deck[i] = this.wall[i] = L.Q[i] === 3 || L.Q[i] === 4 ? 1 : 0; for (const h of this.heaps) h.free?.(); this.heaps.length = 0; const S = this.solids; if (S) { this.boxes = this.boxes.filter(b => { if (b.loose) { S.drop(b); return false; } b.W = 0; if (b.make) b.snap = b.make; S.put(b); return true; }); for (const b of this.gate.bars) if (b.box) { S.drop(b.box); b.box = null; } } this.gate.works = true; this.gate.want = this.gate.down = 0; for (const b of this.gate.bars) this.K.parts[b.id].swung = false; this.swing(); this.signals.forEach((s, i) => this.signal(i, 'green'));
  },
};
