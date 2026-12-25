// Landing gear. Every leg is point masses in the aircraft's own shell: a cylinder braced to the airframe by members that
// bend and break, a piston sliding in it on gas and oil, torque links that steer, and wheels of two hub masses each.
// Tyres carry load, spin up, skid, brake and burst. Stowed legs weigh nothing and follow the hull; on their way out they
// are driven by the actuators; locked down they are ordinary structure. A wheel that comes off keeps rolling.
import { FRAME } from './shell.js';
const { hypot, abs, min, max, sqrt, sign, cos, sin, acos } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const turn = (v, n, a) => { const c = cos(a), s = sin(a), d = dot(v, n) * (1 - c), x = cross(n, v); return [v[0] * c + x[0] * s + n[0] * d, v[1] * c + x[1] * s + n[1] * d, v[2] * c + x[2] * s + n[2] * d]; };
// grip, rolling drag, roughness (m) of what a tyre may meet
export const GRIP = { tarmac: [.82, .013, .004], soil: [.5, .07, .035], rock: [.62, .05, .07], snow: [.22, .11, .03], water: [.05, .9, 0] };
const NIL = 1e6; // inverse mass of a stowed leg's nodes: they push on nothing
export class Gear {
  // spec: { legs: [{ id, T, hub, stow, R, wide, off, stroke, steer, brake, mass, wheel, area, pool(x, y, z) }], time }: hub is where the axle sits at rest on the ground
  constructor(J, spec) {
    const S = this.S = J.S; this.J = J; this.spec = spec; this.pos = 0; this.want = 0; this.out = false; this.hyd = 1; this.brake = 0; this.skidless = true; this.wheels = []; this.nodes = []; this.fx = [];
    let M = 0, cx = 0; const n0 = this.n0 = S.nn, X = S.x0; for (let i = 0; i < n0; i++) { const m = 1 / S.w[i]; M += m; cx += X[i * 3] * m; } cx /= M; this.M = M; const main = spec.legs.filter(l => l.id !== 'N'), nose = spec.legs.find(l => l.id === 'N'), share = (cx - main[0].hub[0]) / (nose.hub[0] - main[0].hub[0]), sheet = new Uint8Array(n0); for (let i = 0; i < S.nt * 3; i++) sheet[S.t[i]] = 1;
    this.floor = min(...spec.legs.map(l => l.hub[1] - l.R)); // body height of the ground when standing
    this.legs = spec.legs.map(l => {
      const Fs = M * 9.81 * (l === nose ? max(share, .15) : (1 - share) / main.length), T0 = l.T, a0 = unit(sub(l.hub, T0)), hx = mad(l.hub, a0, l.stroke * .5), len = hypot(...sub(hx, T0)), aft = unit(mad([1, 0, 0], a0, -a0[0])), Lc = len * .54, m = l.mass, mk = (p, q) => { const i = S.node(p[0], p[1], p[2], q); this.nodes.push(i); return i; };
      const T = mk(T0, m * .18), C = mk(mad(T0, a0, Lc), m * .17), D = mk(mad(mad(T0, a0, Lc * .8), aft, len * .17), m * .17), P = mk(mad(T0, a0, Lc - len * .23), m * .1), Q = mk(mad(mad(hx, a0, -len * .1), aft, len * .17), m * .08), side = unit(cross(aft, a0)); if (side[2] < 0) for (let k = 0; k < 3; k++) side[k] *= -1;
      const L = { ...l, T_: T0, Fs, u0: a0, aft, side, len, Lc, T, C, D, P, Q, sP: Lc - len * .23, beams: [], att: [], brace: [], state: 'up', load: 0, x: 0, lat: 0, turn: 0, stuck: 1, weak: false, wheels: [] };
      const wm = l.wheel, hard = l.hard || 1; const axl = [0, 0, 1]; for (const o of l.off) { const c = mad(hx, axl, o), b = l.wide * .42, W = { leg: L, i: mk(mad(c, axl, -b / 2), wm / 2), o: mk(mad(c, axl, b / 2), wm / 2), b, R: l.R, R0: l.R, t: l.wide / 2, s: 0, N: 0, m: wm, free: false, burst: 0, heat: 0, h: -1e9, n: [0, 1, 0], sf: 'tarmac', mu: 0, rr: 0, side: o, k: Fs / l.off.length / (l.R * .1), skid: 0, id: this.wheels.length }; W.c = .55 * sqrt(W.k * wm); L.wheels.push(W); this.wheels.push(W); }
      L.hubs = L.wheels.flatMap(w => [w.i, w.o]); L.un = [P, Q, ...L.hubs]; L.all = [T, C, D, ...L.un]; L.mu = 0; for (const n of L.un) L.mu += 1 / S.w[n]; L.kg = L.all.map(n => 1 / S.w[n]);
      const beam = (a, b, k, fy, fb, z = .35) => { const i = S.beam(a, b, FRAME, k, fy, fb, z); S.c[i] = 2 * z * sqrt(k / (S.w[a] + S.w[b])); L.beams.push(i); S.ctl[i] = 1; return i; }, K = Fs * 300;
      beam(T, C, K * 1.6, Fs * 7, Fs * 10); beam(T, D, K, Fs * 4, Fs * 6); beam(C, D, K, Fs * 4, Fs * 6); const U = L.un; L.hold = []; for (let i = 0; i < U.length; i++) for (let j = i + 1; j < U.length; j++) { const w = L.wheels.find(q => q.i === U[i] && q.o === U[j]); L.hold.push([beam(U[i], U[j], K * .8, Fs * (w ? 30 : 3.6), Fs * (w ? 50 : 5)), U[i], U[j]]); }
      // which parts of the airframe carry it
      const pool = []; for (let i = 0; i < n0; i++) if (sheet[i] && l.pool(X[i * 3], X[i * 3 + 1], X[i * 3 + 2], J, i)) pool.push(i); const P3 = n => [X[n * 3], X[n * 3 + 1], X[n * 3 + 2]], from = (p, no) => pool.filter(n => !no.has(n)).map(n => [n, hypot(...sub(P3(n), p))]).sort((a, b) => a[1] - b[1]), used = new Set();
      for (const [n, d] of from(T0, used)) { if (L.att.length > 9) break; if (d < .05) continue; L.att.push(n); used.add(n); L.brace.push(beam(T, n, K, Fs * 2 * hard, Fs * 3.1 * hard)); } L.down = []; const sp = l.spread || len * .75;
      for (const [f, s] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.8, .7], [.8, -.7], [-.8, .7], [-.8, -.7]]) { const q = from([T0[0] + f * sp, T0[1], T0[2] + s * sp * .8], used); if (!q.length) continue; const n = q[0][0]; used.add(n); L.att.push(n); L.down.push([beam(f > 0 ? D : C, n, K, Fs * 1.7 * hard, Fs * 2.7 * hard), n]); } L.brace.push(...L.down.map(q => q[0]));
      // the piece of hull it is bolted to, as a moving frame
      const mean = k => { const s = L.att.slice().sort((a, b) => X[a * 3 + k] - X[b * 3 + k]), h = s.length >> 1; return [s.slice(-h), s.slice(0, h)]; }; L.fa = mean(0); L.fc = mean(2); L.rest = this.frame(L, X); L.loc = L.all.map(n => this.into(L.rest, P3(n))); L.locT = L.loc[0]; const d1 = unit(sub(l.stow, T0)); L.ax = this.dirIn(L.rest, unit(cross(a0, d1))); L.ang = -acos(clamp(dot(a0, d1), -1, 1)); L.uLoc = this.dirIn(L.rest, a0); L.back = pool; return L; });
    if (S.whole) { const o = S.whole, a = new Int32Array(S.nn); a.set(o.subarray(0, n0)); for (let i = n0; i < S.nn; i++) a[i] = i; S.whole = a; } this.n1 = S.nn;
    const probe = S.probe, contact = S.contact; S.probe = () => { probe.call(S); this.feel(); }; S.contact = () => { contact.call(S); this.run(S.h); };
    for (const L of this.legs) this.stow(L);
  }
  frame(L, P) { const m = l => { let x = 0, y = 0, z = 0; for (const n of l) { x += P[n * 3]; y += P[n * 3 + 1]; z += P[n * 3 + 2]; } const k = l.length; return [x / k, y / k, z / k]; }, a = unit(sub(m(L.fa[0]), m(L.fa[1]))), s = sub(m(L.fc[0]), m(L.fc[1])), b = unit(cross(s, a)); return { o: m(L.att), a, b, c: cross(a, b) }; }
  into(F, p) { return this.dirIn(F, sub(p, F.o)); } dirIn(F, d) { return [dot(d, F.a), dot(d, F.b), dot(d, F.c)]; }
  outof(F, q) { return [0, 1, 2].map(k => F.o[k] + F.a[k] * q[0] + F.b[k] * q[1] + F.c[k] * q[2]); } dirOut(F, q) { return [0, 1, 2].map(k => F.a[k] * q[0] + F.b[k] * q[1] + F.c[k] * q[2]); }
  P(n) { const p = this.S.p; return [p[n * 3], p[n * 3 + 1], p[n * 3 + 2]]; } V(n) { const p = this.S.v; return [p[n * 3], p[n * 3 + 1], p[n * 3 + 2]]; }
  // how fast a node really moved over the last step: its velocity in mid-step still holds pushes the beams have yet to answer
  went(n, h) { const p = this.S.p, q = this.was, a = n * 3, x = (p[a] - q[a]) / h, y = (p[a + 1] - q[a + 1]) / h, z = (p[a + 2] - q[a + 2]) / h; return abs(x) + abs(y) + abs(z) < 900 ? [x, y, z] : this.V(n); }
  push(n, d, j) { const v = this.S.v, w = this.S.w[n] * j; v[n * 3] += d[0] * w; v[n * 3 + 1] += d[1] * w; v[n * 3 + 2] += d[2] * w; }
  stow(L) { const S = this.S; L.state = 'up'; L.load = 0; for (const b of L.beams) S.on[b] = 0; for (const n of L.all) S.w[n] = NIL; for (const w of L.wheels) w.N = w.skid = 0; }
  // where a leg's nodes belong when it is this far out
  pose(L, F, g) { const a = (1 - g) * -L.ang; return L.loc.map(q => this.outof(F, a ? mad(L.locT, turn(sub(q, L.locT), L.ax, a), 1) : q)); }
  settle(L) { L.g = this.reach(L); const q = this.pose(L, this.frame(L, this.S.p), L.g), p = this.S.p, v = this.S.v, o = this.meanV(L); L.all.forEach((n, i) => { for (let k = 0; k < 3; k++) { p[n * 3 + k] = q[i][k]; v[n * 3 + k] = o[k]; } }); }
  meanV(L) { const v = this.S.v, o = [0, 0, 0]; for (const n of L.att) for (let k = 0; k < 3; k++) o[k] += v[n * 3 + k] / L.att.length; return o; }
  reach(L) { const t = clamp((this.pos - .16) / .8, 0, 1); return min(L.stuck, t * t * (3 - 2 * t)); }
  lock(L) { // down: from here on it is structure
    const S = this.S; L.state = 'down'; L.all.forEach((n, i) => { S.w[n] = 1 / L.kg[i]; S.gh[n] = -1e9; }); for (const b of L.beams) { S.on[b] = 1; S.L[b] = S.L0[b]; } S.replan?.(); for (const b of L.brace) S.L[b] = hypot(...sub(this.P(S.ba[b]), this.P(S.bb[b]))); if (L.weak) for (const [b] of L.down) { S.fy[b] *= .05; S.fb[b] *= .07; } }
  // used when a flight is put in place: 0 tucked away, 1 down, 2 standing on it
  ready(down) { this.pos = this.want = down ? 1 : 0; this.out = !!down; for (const L of this.legs) { this.settle(L); if (down) this.lock(L); if (down === 2) { const u = this.dirOut(this.frame(L, this.S.p), L.uLoc), k = -L.stroke * .5; for (const n of L.un) for (let j = 0; j < 3; j++) this.S.p[n * 3 + j] += u[j] * k; } } for (const w of this.wheels) w.s = 0; }
  get down() { return this.legs.every(l => l.state !== 'up'); }
  get wow() { let n = 0; for (const L of this.legs) if (L.load > L.Fs * .06) n++; return n; }
  get mains() { let n = 0; for (const L of this.legs) if (L.id !== 'N' && L.load > L.Fs * .06) n++; return n; }
  get sound() { return this.legs.filter(l => l.state === 'down' && !l.bent).length; }
  // ---- every 8 physics steps: actuators, locks, what has broken. q is dynamic pressure
  step(dt, q) {
    const { S } = this, T = this.spec.time, go = this.want ? 1 : 0; if (go) this.out = true; if (this.pos !== go && !(go === 0 && this.wow)) { const r = this.hyd > .3 ? 1 : go && this.freefall ? .45 : 0; this.pos = clamp(this.pos + sign(go - this.pos) * dt / T * r, 0, 1); } if (!this.pos && !go) this.out = false;
    for (const L of this.legs) {
      if (L.state === 'down' && !go && this.pos < .985 && !L.bent) this.stow(L);
      if (L.state === 'up') { const F = this.frame(L, S.p); if (!Number.isFinite(F.a[0])) continue; const g = L.g = this.reach(L); if (g >= .9999 && this.pos >= .97 && go) { this.settle(L); this.lock(L); this.fx.push({ k: 'lock', leg: L.id }); continue; } const o = this.meanV(L), t = this.pose(L, F, g), v = S.v; L.all.forEach((n, i) => { for (let k = 0; k < 3; k++) { const c = n * 3 + k, e = t[i][k] - S.p[c]; if (abs(e) > 3) { S.p[c] = t[i][k]; v[c] = o[k]; } else v[c] = o[k] + clamp(e / dt, -40, 40); } }); if (g > .02) this.airdrag(L, q, g, o, dt); }
      else { this.airdrag(L, q, 1, this.V(L.C), dt); this.inspect(L); } }
    for (const w of this.wheels) { S.dmg[w.i] = min(1.2, abs(w.s) / 100); S.dmg[w.o] = w.free ? 1 : 0; w.heat = max(0, w.heat - dt * .004 * (1 + hypot(...this.V(w.i)) * .04)); if (w.fire) { w.heat = min(1.2, w.heat + dt * .05); w.cook = (w.cook || 0) + dt; if (w.cook > 9) this.pop(w); } S.soot[w.i] = w.burst ? min(1, .5 + w.burst * .4) : 0; S.soot[w.o] = min(1, w.heat); }
    for (const L of this.legs) { S.soot[L.T] = L.state === 'up' ? L.g : 1; S.soot[L.C] = min(1, this.pos); S.soot[L.Q] = min(1.2, abs(L.wheels[0].s) / 100); } /* the tape keeps soot and damage, so a replay knows how far out the legs were */
  }
  airdrag(L, q, g, v, dt) { const s = hypot(...v); if (s < 5) return; const f = q * L.area * g / s, A = L.state === 'up' ? L.att : L.all; for (const n of A) this.push(n, v, -f * dt / A.length); }
  inspect(L) { const { S } = this; let k = 0; for (const b of L.brace) if (S.on[b]) k++; if (!L.gone && k < 3) { L.gone = L.bent = true; L.state = 'broken'; this.fx.push({ k: 'collapse', leg: L.id }); } if (!L.bent) { const u = unit(sub(this.P(L.C), this.P(L.T))); if (dot(u, this.dirOut(this.frame(L, S.p), L.uLoc)) < .87) { L.bent = true; this.fx.push({ k: 'collapse', leg: L.id }); } }
    for (const w of L.wheels) if (!w.free) { let on = 0; for (const [b, i, j] of L.hold) if (S.on[b] && (i === w.i || i === w.o) !== (j === w.i || j === w.o)) on++; if (on < 2) this.loose(w); } }
  loose(w) { const S = this.S, L = w.leg; if (w.free) return; w.free = true; for (const [b, i, j] of L.hold) if ((i === w.i || i === w.o) !== (j === w.i || j === w.o)) S.on[b] = 0; this.fx.push({ k: 'wheel', p: this.P(w.i) }); if (L.wheels.every(q => q.free)) { L.bent = true; L.state = 'broken'; } }
  pop(w) { if (w.burst) return; w.burst = .1; w.R = w.R0 * .74; this.fx.push({ k: 'burst', p: this.P(w.i), v: this.V(w.i) }); }
  snap(L) { if (L.free) return; L.free = L.bent = true; L.state = 'broken'; this.fx.push({ k: 'collapse', leg: L.id }); }
  // ---- every 4 steps: the ground under each tyre
  feel() { const { S } = this, G = S.ground; if (!G) return; const n = this.gn ||= new Float64Array(3); for (const w of this.wheels) { S.gh[w.i] = S.gh[w.o] = -1e9; if (w.leg.state === 'up') { w.h = -1e9; continue; } const x = (S.p[w.i * 3] + S.p[w.o * 3]) / 2, y = (S.p[w.i * 3 + 1] + S.p[w.o * 3 + 1]) / 2, z = (S.p[w.i * 3 + 2] + S.p[w.o * 3 + 2]) / 2; if (y > G.max + 2) { w.h = -1e9; continue; } w.h = G.height(x, z, n, 0); w.n[0] = n[0]; w.n[1] = n[1]; w.n[2] = n[2]; if (y - w.h > w.R + 1) continue; const s = this.surface ? this.surface(x, z) : null; w.sf = s ? s.type || 'soil' : 'tarmac'; const g = GRIP[w.sf] || GRIP.soil, a = Math.floor(x * 1.6), b = Math.floor(z * 1.6), q = Math.imul(a * 374761393 + b * 668265263 | 0, 1274126177); w.mu = g[0]; w.rr = g[1]; w.h += ((q ^ q >>> 13) & 255) / 255 * g[2]; }
    for (const L of this.legs) if (L.state === 'up') for (const n of L.all) S.gh[n] = -1e9; }
  // ---- every step
  run(h) { this.was ||= this.S.p.slice(0, this.S.maxN * 3); this.legsRun(h); const { S, was } = this; for (const n of this.nodes) for (let k = n * 3; k < n * 3 + 3; k++) was[k] = S.p[k]; }
  legsRun(h) { for (const L of this.legs) if (L.state !== 'up') { if (!L.free) this.strut(L, h); L.load = 0; for (const w of L.wheels) { this.tyre(w, h); if (!w.free) L.load += w.N; } } }
  strut(L, h) {
    const { S } = this, w = S.w, T = this.P(L.T), C = this.P(L.C), P = this.P(L.P), vT = this.V(L.T), d = sub(C, T), Lc = hypot(...d) || 1, u = [d[0] / Lc, d[1] / Lc, d[2] / Lc]; if (!(Lc < L.Lc * 1.6 && Lc > L.Lc * .5)) { this.snap(L); return; }
    const vP = this.V(L.P), s = dot(sub(P, T), u), x = L.x = L.sP - s, xd = -dot(sub(this.went(L.P, h), this.went(L.T, h)), u), Fs = L.Fs, t = x / L.stroke, c = L.c ||= 1.1 * Fs / sqrt(L.stroke * .25 * 9.81), mc = L.kg[0] + L.kg[1] + L.kg[2], we = 1 / L.mu + 1 / mc; let F = x < 0 ? x * Fs * 60 : Fs * .35 * (1 - .884 * min(t, 1)) ** -1.8 + (t > 1 ? (x - L.stroke) * Fs * 260 : 0); const cc = c * (x < 0 ? 1.2 : xd > 0 ? 1 : 1.5); F = clamp(F + xd * cc / (1 + h * we * cc), -Fs * 3, Fs * 14); if (L.flat) F *= .3; const j = F * h; for (const n of L.un) this.push(n, u, j / L.mu / w[n]); for (const n of [L.T, L.C, L.D]) this.push(n, u, -j / mc / w[n]);
    if (s < -.05 * L.len || s > L.Lc * 1.25) { this.snap(L); return; }
    { const o = this.meanV(L), k = min(.5, h * 90); for (const n of [L.T, L.C, L.D]) { const v = this.V(n), q = [0, 1, 2].map(i => (o[i] - v[i]) * k / w[n]); this.push(n, q, 1); for (const a of L.att) this.push(a, q, -1 / L.att.length); } } // friction in the joints: no leg may sing
    // piston and axle ride on the cylinder's line
    let peak = 0; const line = (p, v, wp, set) => { const r = sub(p, T), sp = dot(r, u), b = sp / Lc, a = 1 - b, e = mad(r, u, -sp), vt = this.V(L.T), vc = this.V(L.C), vr = [0, 1, 2].map(k => v[k] - a * vt[k] - b * vc[k]), vu = dot(vr, u), g = 1 / (wp + a * a * w[L.T] + b * b * w[L.C]), q = [0, 1, 2].map(k => -((vr[k] - vu * u[k]) * .55 + e[k] * .08 / h) * g), m = hypot(...q); if (m > Fs * 9 * h) for (let k = 0; k < 3; k++) q[k] *= Fs * 9 * h / m; peak = max(peak, m / h); set(q); this.push(L.T, q, -a); this.push(L.C, q, -b); return hypot(...e); };
    const e1 = line(P, vP, w[L.P], q => this.push(L.P, q, 1)), on = L.wheels.filter(q => !q.free), nH = on.length * 2; if (nH) { let c0 = [0, 0, 0]; const v0 = [0, 0, 0]; for (const q of on) for (const n of [q.i, q.o]) { const a = this.P(n), b = this.V(n); for (let k = 0; k < 3; k++) { c0[k] += a[k] / nH; v0[k] += b[k] / nH; } } if (on.length < L.off.length) c0 = mad(c0, unit(sub(this.P(on[0].o), this.P(on[0].i))), -on[0].side); const e2 = line(c0, v0, w[on[0].i] / nH, q => { for (const o of on) { this.push(o.i, q, 1 / nH); this.push(o.o, q, 1 / nH); } }); if (e2 > L.len * .2 || e1 > L.len * .14) { this.snap(L); return; } }
    L.lat += (peak - L.lat) * min(1, h * 60); if (L.lat > Fs * 3.4) { this.snap(L); return; }
    // torque links, which on a nose leg are the steering
    if (!L.castor) { const D = this.P(L.D), r = sub(D, T), g = unit(mad(r, u, -dot(r, u))), sd = cross(u, g), st = L.steer ? L.turn : 0, tn = cross(u, [0, 1, 2].map(k => g[k] * cos(st) + sd[k] * sin(st))), rq = max(.05, dot(mad(sub(this.P(L.Q), P), u, -dot(sub(this.P(L.Q), P), u)), [0, 1, 2].map(k => g[k] * cos(st) + sd[k] * sin(st)))), e = dot(sub(this.P(L.Q), P), tn) / rq, rd = dot(r, g) || .1, vax = [0, 1, 2].map(i => vT[i] * .2 + this.V(L.C)[i] * .8), sg = this.V(L.D), spinD = dot(sub(sg, vax), cross(u, g)) / rd, spinU = dot(sub(this.V(L.Q), this.V(L.P)), tn) / rq;
      let Iu = 0; const arm = L.un.map(n => { const a = sub(this.P(n), P), b = mad(a, u, -dot(a, u)); Iu += dot(b, b) / w[n]; return cross(u, b); }), Ic = rd * rd / w[L.D], tq = clamp(-((spinU - spinD) * .7 + e * .1 / h) / (1 / Iu + 1 / Ic), -Fs * L.len * h, Fs * L.len * h); L.un.forEach((n, i) => this.push(n, arm[i], tq / Iu / w[n])); this.push(L.D, sd, -tq / rd); this.push(L.C, sd, tq / rd * .8); this.push(L.T, sd, tq / rd * .2); }
  }
  tyre(w, h) {
    w.N = 0; if (w.asleep) return; const pi = this.P(w.i), po = this.P(w.o), cy = (pi[1] + po[1]) / 2, n = unit(sub(po, pi)); if (w.free) this.gyro(w, n, h); if (w.h < -1e8) { w.s *= 1 - h * .12; return; }
    const g = w.n, gn = dot(g, n), l = sqrt(max(1e-4, 1 - gn * gn)), gap = (cy - w.h) * g[1] - w.R * l - w.t * max(0, abs(gn) - .5) * 2; if (gap > 0) { w.s *= 1 - h * (w.leg.braking ? 6 : .12); w.skid = 0; return; }
    const vi = this.went(w.i, h), vo = this.went(w.o, h), v = [(vi[0] + vo[0]) / 2, (vi[1] + vo[1]) / 2, (vi[2] + vo[2]) / 2], vn = dot(v, g); let N = max(0, -gap * w.k * (w.burst ? 2 : 1) * (1 - gap / (w.R * .25)) - vn * w.c); N = min(N, w.k * w.R * .6); w.N = N; if (N <= 0) return; if (N > w.k * w.R * .55 && !w.free) this.pop(w);
    const e = unit(cross(g, n)), sdw = cross(e, g), vx = dot(v, e), vy = dot(v, sdw) + (w.free ? dot(sub(vo, vi), g) * w.R * l / w.b : dot(sub(v, this.went(w.leg.P, h)), sdw) * w.R / (w.leg.len * .69)), I = w.m * .55, mu = w.burst ? min(w.mu, .42) : w.mu;
    let B = 0; if (!w.free && (w.leg.brake || w.locked)) { const cmd = w.locked ? 1 : clamp(this.brake + (w.leg.id === 'R' ? 1 : -1) * (this.diff || 0), 0, 1) * (w.fade ?? 1); B = (this.skidless && !w.locked && w.s < vx * .55 - 1 ? 0 : cmd) * mu * N * (this.skidless && !w.locked ? .86 : 1.7) + (this.park ? N : 0); w.leg.braking = cmd > .1; w.heat += B * abs(w.s) * h / (w.m * 7e5); } const dB = B * h / I; w.s = abs(w.s) <= dB ? 0 : w.s - sign(w.s) * dB; if (w.burst) w.s *= 1 - h * 3;
    const slip = vx - w.s; const sl = w.R * .9, kq = N / sl * (w.free ? .06 : 1), cq = .5 * sqrt(kq * 10 * w.m), rl = abs(vx); w.qx = (w.qx || 0) + (slip - max(rl, abs(w.s)) * (w.qx || 0) / sl) * h; w.qy = (w.qy || 0) + (vy - rl * (w.qy || 0) / sl) * h; let fx = 14 * kq * w.qx, fy = 9 * kq * w.qy; const f = hypot(fx, fy), lim = mu * N; if (f > lim) { const r = lim / f; fx *= r; fy *= r; w.qx *= r; w.qy *= r; } else if (rl < 6) { fx += clamp(slip * cq * .5, -lim * .5, lim * .5); fy += clamp(vy * cq, -lim * .5, lim * .5); } w.s += fx * h / I; const roll = N * w.rr * min(1, abs(vx) * .7) * sign(vx) * (w.burst ? 3 : 1); w.skid = abs(slip) > 4 ? abs(slip) * mu : abs(vy) > 3 ? abs(vy) : 0;
    if (abs(slip) > 15 && w.s < 8 && !w.burst) { w.wear = (w.wear || 0) + abs(slip) * h; if (w.wear > 130) this.pop(w); } else if (w.burst) w.burst = min(1, w.burst + abs(vx) * h * .003);
    const jN = N * h / 2, jx = -(fx + roll) * h / 2, jy = -fy * h / 2, j = [0, 1, 2].map(k => g[k] * jN + e[k] * jx + sdw[k] * jy); this.push(w.i, j, 1); this.push(w.o, j, 1);
    if (w.free) { const up = clamp((-fy + N * gn / l) * w.R * l * h / w.b, -jN * 14, jN * 14); this.push(w.i, g, -up); this.push(w.o, g, up); } // the push arrives at the bottom of the tyre: the strut feels the lever
    else { const L = w.leg, p = this.P(L.P), H = [(pi[0] + po[0]) / 2, cy, (pi[2] + po[2]) / 2], a = sub(p, H), l2 = dot(a, a), br = w.s && Math.abs(B) > 1 ? Math.min(B, Math.abs(fx)) * Math.sign(fx) : 0, r = [0, 1, 2].map(k => (n[k] * gn - g[k]) * w.R / l), F = [0, 1, 2].map(k => (g[k] * N - sdw[k] * fy - e[k] * br) * h), t = cross(r, F), f = cross(t, a).map(q => q / l2); this.push(L.P, f, 1); this.push(w.i, f, -.5); this.push(w.o, f, -.5); }
    if (w.free && abs(vx) + abs(vy) < .15 && hypot(...sub(vo, vi)) < .2) { w.rest = (w.rest || 0) + h; if (w.rest > .6) w.asleep = true; } else w.rest = 0;
  }
  // a loose wheel is a gyroscope: pushed over, it turns instead
  gyro(w, n, h) { const v = this.S.v, a = w.i * 3, b = w.o * 3, u = [0, 1, 2].map(k => v[b + k] - v[a + k]), p = mad(u, n, -dot(u, n)), r = turn(p, n, -7 * w.s / w.R * h); for (let k = 0; k < 3; k++) { const d = (r[k] * (1 - h * .4) - p[k]) / 2; v[b + k] += d; v[a + k] -= d; } }
}
// one spec per aircraft
const hull = (x0, x1) => (x, y, z) => x > x0 && x < x1 && y < .3;
export const GEARS = {
  light: { time: 5.5, legs: [
    { id: 'N', T: [5.1, -.42, 0], hub: [5.2, -1.46, 0], stow: [6.0, -.42, 0], R: .19, wide: .12, off: [-.11, .11], stroke: .24, steer: .9, mass: 26, wheel: 7, hard: 1.4, area: .16, bay: [5.0, 6.15, -.2, .2], pool: hull(3.9, 6.3) },
    ...[-1, 1].map(s => ({ id: s > 0 ? 'R' : 'L', T: [-1.1, -.55, .72 * s], hub: [-1.2, -1.42, 1.14 * s], stow: [-2.1, -.5, .5 * s], R: .25, wide: .2, off: [0], stroke: .28, brake: true, mass: 38, wheel: 18, hard: 1.6, area: .22, bay: s > 0 ? [-2.35, -1.0, .12, .66] : [-2.35, -1.0, -.66, -.12], pool: hull(-2.6, .4) }))] },
  a320: { time: 7.5, legs: [
    { id: 'N', T: [11.8, -1.35, 0], hub: [11.9, -3.62, 0], stow: [13.9, -1.35, 0], R: .38, wide: .24, off: [-.25, .25], stroke: .4, steer: 1.1, mass: 260, wheel: 42, area: 1.1, bay: [11.6, 14.3, -.42, .42], pool: hull(9.6, 14.5) },
    ...[-1, 1].map(s => ({ id: s > 0 ? 'R' : 'L', T: [-.72, -1.3, 3.72 * s], hub: [-.85, -3.42, 3.8 * s], stow: [-.85, -1.55, 1.5 * s], R: .58, wide: .4, off: [-.46, .46], stroke: .46, brake: true, mass: 720, wheel: 150, area: 1.6, spread: 1.7, bay: s > 0 ? [-1.6, -.1, .25, 1.9] : [-1.6, -.1, -1.9, -.25], pool: (x, y, z) => z * s > 1.9 && z * s < 5.6 && y < -.6 && y > -2 && x > -3 && x < 3.6 }))] },
  dolphin: { time: 4, legs: [
    { id: 'N', T: [2.4, -.5, 0], hub: [2.44, -1.47, 0], stow: [1.5, -.6, 0], R: .18, wide: .11, off: [-.12, .12], stroke: .26, steer: 1.2, mass: 20, wheel: 5, hard: 2, area: .12, bay: [1.3, 2.6, -.2, .2], pool: hull(1.2, 3.6) },
    ...[-1, 1].map(s => ({ id: s > 0 ? 'R' : 'L', T: [-1.2, -.42, .72 * s], hub: [-1.25, -1.44, .98 * s], stow: [-2.15, -.4, .5 * s], R: .21, wide: .17, off: [0], stroke: .3, brake: true, mass: 26, wheel: 11, hard: 1.4, area: .16, bay: s > 0 ? [-2.35, -1.05, .3, .78] : [-2.35, -1.05, -.78, -.3], pool: hull(-2.8, 0) }))] },
};
