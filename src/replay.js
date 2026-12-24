// Crash recorder. Nothing is re-simulated for the cars, loose parts, glass or scraps: their recorded motion is played
// back and interpolated. Sparks, smoke and floor marks are re-emitted from a log of every one that was born.
const lerp = (a, b, t) => a + (b - a) * t;

class Log { // growing table of floats, column 0 is time
  constructor(w) { this.w = w; this.n = 0; this.d = new Float32Array(w * 256); }
  push(...a) { const o = this.n * this.w; if (o + this.w > this.d.length) { const e = new Float32Array(this.d.length * 2); e.set(this.d); this.d = e; } this.d.set(a, o); this.n++; }
  t(i) { return this.d[i * this.w]; }
  row(i) { return this.d.subarray(i * this.w, (i + 1) * this.w); }
  after(t) { let a = 0, b = this.n; while (a < b) { const m = (a + b) >> 1; this.t(m) < t ? a = m + 1 : b = m; } return a; }
}

// Automatic slow motion: speed for a given number of real seconds since the event, and the inverse
// (how many real seconds that schedule takes to reach a given moment of the crash).
export const crashSpeed = t => t < 1.8 ? .01 : t < 5.6 ? .03 : t < 8 ? .09 : t < 9.4 ? lerp(.09, 1, (t - 8) / 1.4) : 1;
export const boomSpeed = t => t < 1.3 ? .015 : t < 3.6 ? .05 : t < 5 ? lerp(.05, 1, (t - 3.6) / 1.4) : 1;
const crashReal = s => s < .018 ? s / .01 : s < .132 ? 1.8 + (s - .018) / .03 : s < .348 ? 5.6 + (s - .132) / .09 : s < 1.111 ? 8 + (s - .348) / .545 : 9.4 + s - 1.111;
const boomReal = s => s < .0195 ? s / .015 : s < .1345 ? 1.3 + (s - .0195) / .05 : s < .87 ? 3.6 + (s - .1345) / .525 : 5 + s - .87;

const LIMIT = 180e6, PAST = 3.5;
export class Replay {
  constructor(ctx) {
    this.c = ctx; this.reset(); const { W, G, sparks, smoke, stage } = ctx, live = () => !this.on && G.mode === 'run';
    sparks.tap = (...a) => live() && this.sp.push(W.time, ...a); smoke.tap = o => live() && this.sm.push([W.time, { ...o }]); stage.tap = (...a) => live() && this.mk.push(W.time, ...a);
  }
  reset() { this.on = false; this.F = []; this.T = []; this.ev = []; this.sp = new Log(10); this.sm = []; this.mk = new Log(9); this.st = new Log(20); this.fr = []; this.seen = null; this.booms = []; this.hot = -1; this.last = -99; this.pl = 0; this.force = false; this.bytes = 0; this.nearAt = -1; }
  get end() { return this.T.length ? this.T[this.T.length - 1] : 0; }
  get ready() { return this.T.length > 3; }
  sets() { return [...this.c.G.glass.map(g => g.F), this.c.chunks.F]; }
  wheels() { return this.c.G.cars.flatMap(q => q.wheels); }

  // ---- recording -----------------------------------------------------------
  event(fn) { this.ev.push([this.c.W.time, fn]); this.force = true; }
  boom(p) { this.booms.push({ t: this.c.W.time, p }); this.hot = this.c.W.time + .3; this.force = true; }
  tick() { // after every physics step; samples up to 600 times a second while metal is bending
    const { W, G } = this.c, t = W.time; if (this.bytes > LIMIT) return; if (W.plastic - this.pl > 3000) this.hot = Math.max(this.hot, t + .06); if (G.near && this.nearAt < 0) { this.nearAt = t; this.hot = t + .3; }
    const gap = this.hot < 0 ? 12 : t < this.hot ? 2 : t < this.hot + 1 ? 4 : 20; if (!this.force && W.tick - this.last < gap) return; const quiet = G.still > 1.2 && W.bodies.every(b => b.asleep); if (!this.force && quiet && this.quiet) return; this.quiet = quiet; if (t <= this.end && this.T.length) return;
    this.last = W.tick; this.pl = W.plastic; this.force = false; const n = W.nn, wh = this.wheels(), f = new Float32Array(n * 4 + wh.length * 2 + G.cars.length * 2 + W.bodies.length * 7); let o = n * 3;
    f.set(W.p.subarray(0, o)); f.set(W.dmg.subarray(0, n), o); o = n * 4; for (const w of wh) { f[o++] = w.ang; f[o++] = w.r; } G.cars.forEach((q, i) => { f[o++] = q.bags; f[o++] = G.views[i].uni.uSoot.value; }); for (const b of W.bodies) { f.set(b.p, o); f.set(b.q, o + 3); o += 7; }
    this.F.push(f); this.T.push(t); this.bytes += f.byteLength;
  }
  frags(t, force) { // glass and scraps: only the pieces that are moving, plus one last entry as each comes to rest
    const last = this.fr.length ? this.fr[this.fr.length - 1].t : -1; if (t <= last || (!force && t - last < (t < this.hot ? .0032 : .0075)) || this.bytes > LIMIT) return false; const S = this.sets(); this.seen ||= S.map(F => new Uint8Array(F.n)); let n = 0; S.forEach((F, k) => { const s = this.seen[k]; for (let i = 0; i < F.n; i++) if (F.on[i] === 1 || F.on[i] !== s[i]) n++; }); if (!n) return true;
    const id = new Uint16Array(n), d = new Float32Array(n * 7); let e = 0, base = 0; S.forEach((F, k) => { const s = this.seen[k]; for (let i = 0; i < F.n; i++) if (F.on[i] === 1 || F.on[i] !== s[i]) { s[i] = F.on[i]; id[e] = base + i; const o = e++ * 7; for (let j = 0; j < 3; j++) d[o + j] = F.p[i * 3 + j]; for (let j = 0; j < 4; j++) d[o + 3 + j] = F.q[i * 4 + j]; } base += F.n; });
    this.fr.push({ t, id, d }); this.bytes += d.byteLength + id.byteLength; return true;
  }
  stats(total, peak, bent) { const { W, G, stage } = this.c, t = W.time; if (this.st.n && t - this.st.t(this.st.n - 1) < .0016) return; const [a, b] = stage.flash; this.st.push(t, total, peak, bent, G.glassN, G.shake, a.intensity, a.position.x, a.position.y, a.position.z, a.color.r, a.color.g, a.color.b, b.intensity, b.position.x, b.position.y, b.position.z, b.color.r, b.color.g, b.color.b); }

  // ---- entering and leaving --------------------------------------------------
  enter() {
    const { W, G, sparks, smoke } = this.c; const n = W.nn; this.force = true; this.tick(); this.frags(W.time, true); this.on = true; this.c.G.town && this.town?.enter();
    this.live = { p: W.p.slice(0, n * 3), dmg: W.dmg.slice(0, n), time: W.time, wh: this.wheels().map(w => [w.ang, w.r, w.on]), cars: G.cars.map((q, i) => ({ bags: q.bags, hitAt: q.hitAt, pane: q.paneState.slice(), att: q.attOn.slice(), soot: G.views[i].uni.uSoot.value })), bodies: W.bodies.map(b => [b.p.slice(), b.q.slice()]), fr: this.sets().map(F => [F.p.slice(), F.q.slice(), F.on.slice(), F.awake]), sp: [sparks.p.slice(), sparks.v.slice(), sparks.l.slice(), sparks.i], sm: smoke.P, G: { first: G.first, firstReal: G.firstReal, boomReal: G.boomReal, boomP: G.boomP, shock: G.shock, shake: G.shake, ts: G.ts, tsUser: G.tsUser, real: G.real } };
    smoke.P = []; this.firstT = G.first; this.N = this.sets().reduce((a, F) => a + F.n, 0); this.base = new Float32Array(this.N * 7); this.at = new Int32Array(this.N); this.t = 1e9; this.want = Math.max(this.T[0], this.firstT >= 0 ? this.firstT - .8 : 0); this.hold = false;
  }
  exit() { // finish the tape, then put back the exact live state
    this.discrete(1e9); const { W, G, sparks, smoke } = this.c, L = this.live; G.town && this.town?.exit(); W.p.set(L.p); W.dmg.set(L.dmg); W.time = L.time; this.wheels().forEach((w, i) => { [w.ang, w.r, w.on] = L.wh[i]; }); G.cars.forEach((q, i) => { const c = L.cars[i]; q.bags = c.bags; q.hitAt = c.hitAt; q.paneState.set(c.pane); q.attOn.set(c.att); G.views[i].uni.uSoot.value = c.soot; });
    W.bodies.forEach((b, i) => { b.p = L.bodies[i][0]; b.q = L.bodies[i][1]; }); this.sets().forEach((F, i) => { const [p, q, on, aw] = L.fr[i]; F.p.set(p); F.q.set(q); F.on.set(on); F.awake = aw; }); this.dirty(); sparks.p.set(L.sp[0]); sparks.v.set(L.sp[1]); sparks.l.set(L.sp[2]); sparks.i = L.sp[3]; sparks.step(0); smoke.P = L.sm;
    const d = G.real - L.G.real; Object.assign(G, L.G, { real: G.real, firstReal: L.G.firstReal + d, boomReal: L.G.boomReal === undefined ? undefined : L.G.boomReal + d, shot: -1 }); this.live = null; this.on = false;
  }
  dirty() { for (const g of this.c.G.glass) g.dirty = true; this.c.chunks.dirty = true; }

  // ---- playback ----------------------------------------------------------------
  speed(t) { const b = this.booms.filter(b => b.t <= t).pop(), F = this.firstT; if (b && t - b.t < .87) return boomSpeed(boomReal(t - b.t)); if (F < 0 || t < F - .03) return 1; return t < F ? .06 : crashSpeed(crashReal(t - F)); }
  play(rt) { // advance the tape; returns simulated seconds moved
    const { G } = this.c; let t = this.t, jump = false; if (this.want !== undefined) { t = this.want; this.want = undefined; jump = true; G.ts = G.tsUser === '0' ? 0 : G.tsUser === 'auto' ? this.speed(t) : +G.tsUser; }
    else if (G.tsUser === '0' || this.hold) G.ts = 0; else { const w = G.tsUser === 'auto' ? this.speed(t) : +G.tsUser, slowAt = this.firstT - .03; G.ts = w < G.ts ? w : Math.abs(w - G.ts) < w * .03 ? w : lerp(G.ts, w, 1 - Math.exp(-rt * 14)); const u = t; t += rt * G.ts; if (G.tsUser === 'auto') for (const s of [slowAt, ...this.booms.map(b => b.t)]) if (u < s - 1e-6 && t > s) { t = s; break; } }
    t = Math.min(Math.max(t, this.T[0]), this.end); const d = this.seek(t, jump, rt); this.done = t >= this.end; return d;
  }
  seek(t, jump, rt) {
    const { W, G, sparks, smoke, stage } = this.c, back = t < this.t, far = back || Math.abs(t - this.t) > .3, dt = far ? 0 : t - this.t; if (back) this.rewind(); this.discrete(t);
    if (far) { sparks.clear(); smoke.clear(); this.iS = this.sp.after(t - PAST); this.iM = this.sm.findIndex(e => e[0] >= t - PAST); if (this.iM < 0) this.iM = this.sm.length; for (let s = Math.max(this.T[0], t - PAST); s < t - 1e-6;) { const e = Math.min(1 / 40, t - s); s += e; this.births(s); sparks.step(e); smoke.advance(e); } } else { this.births(t); if (dt) { sparks.step(dt); smoke.advance(dt); } }
    this.t = W.time = t; this.pose(t); G.town && this.town?.pose(t, back); this.pieces(t); this.numbers(t);
    G.cars.forEach((q, i) => { const h = this.live.cars[i].hitAt; q.hitAt = h >= 0 && t >= h ? h : -1; }); // what the director needs to know
    const F = this.firstT, hit = F >= 0 && t >= F; if (hit && (G.first < 0 || jump)) G.firstReal = G.real - (jump ? crashReal(t - F) : 0); else if (!G.ts) G.firstReal += rt; G.first = hit ? F : -1;
    const b = this.booms.filter(b => b.t <= t).pop(); if (!b) G.boomReal = undefined; else if (b !== this.boomNow || jump) G.boomReal = G.real - boomReal(t - b.t); else if (!G.ts) G.boomReal += rt; this.boomNow = b; if (b) G.boomP = b.p; G.shock = b && t - b.t < .6 ? { t: t - b.t, p: b.p } : null; if (!G.shock) stage.fin.uniforms.uW.value.z = -1; return dt;
  }
  rewind() {
    const { G, stage, chunks, onRewind } = this.c; this.iE = this.iK = this.iF = 0; stage.pN = 0; stage.clearPaint = true; onRewind(); for (const q of G.cars) { q.paneState.fill(0); q.attOn.fill(1); for (const w of q.wheels) w.on = true; } for (const [m] of G.loose) m.visible = false; for (const g of G.glass) { g.F.on.fill(0); g.data.fill(0); } chunks.clear(); this.at.fill(-1);
  }
  discrete(t) {
    const { stage } = this.c; for (; this.iE < this.ev.length && this.ev[this.iE][0] <= t; this.iE++) this.ev[this.iE][1]();
    for (; this.iK < this.mk.n && this.mk.t(this.iK) <= t; this.iK++) { if (stage.pN >= stage.pMax) stage.flushPaint(); const r = this.mk.row(this.iK); stage.mark(r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8]); }
  }
  births(t) { const { sparks, smoke } = this.c; for (; this.iS < this.sp.n && this.sp.t(this.iS) <= t; this.iS++) { const r = this.sp.row(this.iS); sparks.add(r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9]); } for (; this.iM < this.sm.length && this.sm[this.iM][0] <= t; this.iM++) smoke.push({ ...this.sm[this.iM][1] }); }
  pose(t) { // cubic between samples; a jump of metres in one sample is a part being taken away, so hold instead
    const { W, G } = this.c, T = this.T; let a = 0, b = T.length - 1; while (b - a > 1) { const m = (a + b) >> 1; T[m] <= t ? a = m : b = m; } const h = T[b] - T[a], u = Math.min(1, Math.max(0, (t - T[a]) / h)), A = this.F[a], B = this.F[b], z = Math.max(0, a - 1), y = Math.min(T.length - 1, b + 1), Z = this.F[z], Y = this.F[y], ka = h / (T[b] - T[z]), kb = h / (T[y] - T[a]);
    const u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = 1 - h0, g0 = u3 - 2 * u2 + u, g1 = u3 - u2, n = W.nn, { p, dmg } = W;
    for (let j = 0, e = n * 3; j < e; j++) { const q = A[j], r = B[j], d = r - q; if (d > 3 || d < -3) { p[j] = u < 1 ? q : r; continue; } let s = (r - Z[j]) * ka, w = (Y[j] - q) * kb; if (s > 3 || s < -3) s = d; if (w > 3 || w < -3) w = d; p[j] = q * h0 + r * h1 + s * g0 + w * g1; }
    let o = n * 3; for (let i = 0; i < n; i++, o++) dmg[i] = lerp(A[o], B[o], u); for (const w of this.wheels()) { w.ang = lerp(A[o], B[o], u); w.r = lerp(A[o + 1], B[o + 1], u); o += 2; } G.cars.forEach((q, i) => { q.bags = lerp(A[o], B[o], u); G.views[i].uni.uSoot.value = lerp(A[o + 1], B[o + 1], u); o += 2; });
    for (const c of W.bodies) { if (o >= B.length) break; const S = o < A.length ? A : B; for (let k = 0; k < 3; k++) c.p[k] = lerp(S[o + k], B[o + k], u); let l = 0; for (let k = 0; k < 4; k++) l += (c.q[k] = lerp(S[o + 3 + k], B[o + 3 + k], u)) ** 2; l = Math.sqrt(l) || 1; for (let k = 0; k < 4; k++) c.q[k] /= l; o += 7; }
  }
  pieces(t) {
    const R = this.fr, { base, at } = this, S = this.sets(), off = []; let s = 0; for (const F of S) { off.push(s); s += F.n; } const put = (id, d, o, e, u) => { let k = S.length - 1; while (off[k] > id) k--; const F = S[k], i = id - off[k]; F.on[i] = 2; for (let j = 0; j < 3; j++) F.p[i * 3 + j] = e ? lerp(d[o + j], e.d[e.o + j], u) : d[o + j]; let l = 0; for (let j = 0; j < 4; j++) l += (F.q[i * 4 + j] = e ? lerp(d[o + 3 + j], e.d[e.o + 3 + j], u) : d[o + 3 + j]) ** 2; l = Math.sqrt(l) || 1; for (let j = 0; j < 4; j++) F.q[i * 4 + j] /= l; };
    for (; this.iF < R.length && R[this.iF].t <= t; this.iF++) { const { id, d } = R[this.iF]; for (let e = 0; e < id.length; e++) { base.set(d.subarray(e * 7, e * 7 + 7), id[e] * 7); at[id[e]] = this.iF; put(id[e], d, e * 7); } }
    const c = this.iF - 1, f = R[this.iF]; if (f && c >= 0) { const u = (t - R[c].t) / (f.t - R[c].t), E = { d: f.d, o: 0 }; for (let e = 0; e < f.id.length; e++) { const id = f.id[e], o = id * 7; E.o = e * 7; if (at[id] !== c || Math.abs(base[o] - f.d[E.o]) + Math.abs(base[o + 2] - f.d[E.o + 2]) > 1.5) continue; put(id, base, o, E, u); } } this.dirty();
  }
  numbers(t) {
    const { G, stage } = this.c, L = this.st, b = Math.min(L.n - 1, L.after(t)), a = Math.max(0, b - 1); if (b < 0) return; const A = L.row(a), B = L.row(b), u = Math.min(1, Math.max(0, (t - A[0]) / (B[0] - A[0] || 1))); this.stat = { total: lerp(A[1], B[1], u), peak: lerp(A[2], B[2], u), bent: lerp(A[3], B[3], u), glass: A[4] }; G.shake = lerp(A[5], B[5], u);
    stage.flash.forEach((f, i) => { const o = 6 + i * 7; f.intensity = lerp(A[o], B[o], u); f.position.set(B[o + 1], B[o + 2], B[o + 3]); f.color.setRGB(B[o + 4], B[o + 5], B[o + 6]); });
  }
}
