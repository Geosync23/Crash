// The scene that builds up behind the emergency services. Two later parties, each planned a little at a time while the first
// vehicles are at work, each with a mesh of its own:
//   0  a little after the first ones: another ambulance or two with their crews, and two police cars early on
//   1  over the next minutes: a row of news vans at the nearest road (or at a decent distance where there is none), reporters,
//      camera crews and photographers held back by the officers, and then the investigators, who walk the wreck with clipboards,
//      cameras and numbered markers
// At sea: a third lifeboat and a police launch, then a press boat and a press helicopter. Where nothing on wheels gets
// through, only the helicopter comes. What cannot be reached or parked decently is left out.
//
// Everything is a function of the time since the call, like the first party. The first party is
// never touched: these cars wait for a gap in its traffic, and nothing here draws from its random numbers.
//
//   const Party = later(Rescue);  const P = new Party(rescue, 0 | 1);  yield* P.plan();  P.pose(t);  P.news(s);  P.look(k, s)
import * as THREE from 'three';
import { Grid, Path } from './rescue-route.js';
import { busParty } from './rescue-bus.js';
import { VEH, MAST, HEAD, DISH, TRIPOD, TVCAM, STILL, MIC, MARK, FLAP } from './rescue-models.js';
const { hypot, min, max, floor, sin, cos, atan2, abs, PI } = Math, Q = THREE.Quaternion, V = THREE.Vector3, T = 4096;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ease = x => { x = clamp(x); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t, near = (a, b) => a + T * Math.round((b - a) / T);
const Y = new V(0, 1, 0), Z = new V(0, 0, 1), va = new V(), vb = new V(), qa = new Q(), qb = new Q(), qc = new Q(), yaw = (q, h) => q.setFromAxisAngle(Y, -h);
const hash = n => { const x = sin(n * 127.1 + 311.7) * 43758.5453; return x - floor(x); };

// ways to stand, by name: joint angles for rescue.js human(); s = time, k = 0..1 how far into the pose, i = which person
const still = o => { o.L = [.03, -.03]; o.N = [.02, .02]; };
export const POSE = {
  /* hands behind the back, looking about */
  guard(s, k, i, o) { still(o); o.A = [-.32, -.32]; o.E = [.55, .55]; o.sw = [.02, .02]; o.hy = sin(s * .27 + i * 1.7) * .7; o.lean = -.01 + o.br; return o; },
  /* arms out: that is far enough, thank you */
  hold(s, k, i, o) { still(o); const w = clamp(sin(s * .23 + i * 2.1) * 3 + 1.4), p = sin(s * 1.7 + i) * .06; o.sw = [lerp(.12, 1.28 + p, w * k), lerp(.12, 1.28 - p, w * k)]; o.A = [lerp(-.05, .30, w * k), lerp(-.05, .30, w * k)]; o.E = [lerp(.25, .12, w), lerp(.25, .12, w)]; o.hy = sin(s * .55 + i * 1.3) * .5; o.lean = .02 + o.br; o.L = [.10, -.10]; return o; },
  /* a slow wave of the arm: this way, keep moving */
  wave(s, k, i, o) { still(o); const w = clamp(sin(s * .19 + i) * 4 + 2.4) * k, a = sin(s * 3.1); o.A = [lerp(.05, 1.35 + a * .22, w), .1]; o.E = [lerp(.15, .75 + a * .55, w), .2]; o.sw = [lerp(.1, .75, w), .1]; o.hy = sin(s * .4 + i) * .5; return o; },
  /* behind a camera on its legs */
  film(s, k, i, o) { still(o); o.A = [1.02 * k, .92 * k + sin(s * .7 + i) * .04]; o.E = [.95, 1.05]; o.sw = [-.12, -.10]; o.head = .10 * k; o.lean = .10 * k + o.br; o.L = [.22 * k, -.16 * k]; o.N = [.16 * k, .06]; return o; },
  /* a still camera held to the eye; now and then on one knee's worth lower */
  snap(s, k, i, o) { const d = clamp(sin(s * .37 + i * 2.3) * 5 - 3.4) * k; o.hip = lerp(.93, .70, d); o.L = [lerp(.10, .95, d), lerp(-.08, .45, d)]; o.N = [lerp(.05, 1.35, d), lerp(.05, 1.25, d)]; const u = k * clamp(sin(s * .9 + i * 1.9) * 4 + 2.8); o.A = [lerp(.55, 1.32, u), lerp(.5, 1.26, u)]; o.E = [lerp(1.3, 1.92, u), lerp(1.35, 1.92, u)]; o.sw = [-.22, -.22]; o.head = lerp(.35, .02, u); o.lean = .05 + d * .12 + o.br; return o; },
  /* a piece to camera: the microphone up, the other hand helping */
  report(s, k, i, o) { still(o); const on = clamp(sin(s * .16 + i * 2.4) * 5 + 3.4) * k, g = sin(s * 1.9 + i) * .5 + sin(s * 3.3) * .3; o.A = [lerp(.15, .82, on), lerp(.05, .55 + g * .22, on)]; o.E = [lerp(.5, 1.95, on), lerp(.2, 1.05 + g * .35, on)]; o.sw = [-.12 * on, .18]; o.head = -.02 + sin(s * 2.3 + i) * .05 * on; o.hy = sin(s * .8 + i) * .12; return o; },
  /* down by something on the ground, one hand out to it */
  crouch(s, k, i, o) { o.hip = lerp(.93, .47, k); o.L = [1.55 * k, .95 * k]; o.N = [2.0 * k, 1.95 * k]; o.lean = .42 * k + o.br; o.A = [(1.05 + sin(s * 1.3 + i) * .12) * k, .75 * k]; o.E = [.35, 1.1]; o.sw = [-.05, -.1]; o.head = .25 * k; o.hy = sin(s * .7 + i) * .2 * k; return o; },
  /* sitting on a step; hands between the knees, sometimes a look round */
  sit(s, k, i, o) { o.hip = lerp(.93, .52, k); o.L = [1.42 * k, 1.36 * k]; o.N = [1.38 * k, 1.22 * k]; o.lean = .22 * k + o.br; const w = clamp(sin(s * .21 + i * 1.3) * 5 - 3); o.A = [(.62 + .5 * w) * k, .60 * k]; o.E = [(.75 + .9 * w) * k + .1, .80 * k + .1]; o.sw = [-.10 * k, -.10 * k]; o.head = .16 * k - .1 * w; o.hy = sin(s * .33 + i * 1.9) * .55; return o; },
  /* hands on the hips, weight on one leg */
  hips(s, k, i, o) { still(o); o.A = [lerp(.05, -.42, k), lerp(.05, -.42, k)]; o.E = [lerp(.15, 1.55, k), lerp(.15, 1.55, k)]; o.sw = [.62 * k, .62 * k]; o.L = [.02, .12 * k]; o.N = [.02, .20 * k]; o.hy = sin(s * .29 + i * 1.7) * .6; o.head = .10 + sin(s * .4 + i) * .10; o.lean = -.03 * k + o.br; return o; },
  /* a word into the radio on the shoulder */
  radio(s, k, i, o) { still(o); o.A = [.95 * k, .06]; o.E = [2.25 * k, .2]; o.sw = [-.10, .1]; o.head = .10 * k; o.hy = -.35 * k + sin(s * .5 + i) * .12; return o; },
  /* the back of a glove across the forehead */
  wipe(s, k, i, o) { still(o); const w = clamp(sin(s * .5 + i) * 4 - 1.5) * k; o.A = [lerp(.05, 1.75 + sin(s * 5) * .08, w), .06]; o.E = [lerp(.2, 1.95, w), .2]; o.sw = [lerp(.1, .25, w), .1]; o.head = .12 * k; o.hy = sin(s * .37 + i) * .3; return o; },
  /* a word with somebody */
  talk(s, k, i, o) { still(o); const g = sin(s * 1.6 + i * 2) * .5 + sin(s * 2.9 + i) * .4, w = clamp(sin(s * .31 + i * 1.9) * 4 + .8); o.A = [.15 + (.42 + g * .2) * w, .1 + .3 * w]; o.E = [.4 + (.9 + g * .4) * w, .3 + .9 * w]; o.sw = [.1, .1]; o.head = .03 + sin(s * 1.9 + i) * .06; o.hy = sin(s * .45 + i) * .3; return o; },
};

export const later = Base => class Party extends Base {
  constructor(M, wave) { super({ scene: M.scene, world: M.w }); this.M = M; this.wave = wave; this.late = []; const q = this.w.q ?? 1; this.size = q < .5 ? 0 : q < .9 ? 1 : 2; } // 0 low, 1 phone, 2 desktop

  // ---- planning ----------------------------------------------------------------
  *plan() {
    const M = this.M; for (const k of ['t0', 'x', 'z', 'r', 'wreck', 'sea', 'fire', 'hurt', 'grid', 'pg', 'shore']) this[k] = M[k]; this.cars = []; this.men = []; this.jets = []; this.hoses = []; this.cots = []; this.crews = []; this.cones = []; this.blobs = []; this.marks = []; this.flashers = []; this.heli = null; this.n0 = 40 + this.wave * 7;
    this.base = max(20, ...M.cars.map(c => c.path ? c.path.t1 : c.t1), ...M.late.filter(P => P !== this).flatMap(P => P.cars.map(c => c.path ? c.path.t1 : c.t1)));
    if (this.wave === 2) { if (this.sea || !this.grid || !this.pg) return; this.S = M.lateS || M.from; if (this.S) yield* busParty(this); } else if (this.sea) yield* this.seaParty(); else if (this.grid && this.pg) { this.S = M.lateS ||= yield* this.gate(); this.from = { ...this.S, station: false }; if (this.wave) yield* this.pressParty(); else yield* this.helpParty(); } else if (this.wave) yield* this.pressHeli();
    if (!this.cars.length) return; this.first = min(...this.cars.map(c => c.path ? c.path.t0 : c.t0)); yield; yield* this.build(); this.up = true;
  }
  // where the later ones come from: the same road as the first; not out of the fire station, though
  *gate() { const M = this.M, S = M.from, g = this.grid; if (!S.station) return S; let b = null, bd = 0; for (const o of M.starts()) { const d = hypot(o.x - this.x, o.z - this.z); if (!o.station && d > bd && d < 420 && g.nearest(o.x, o.z, 12) && g.route(o.x, o.z, S.x, S.z)) { b = o; bd = d; } yield; } return b || { x: S.x + 44, z: S.z }; }
  get all() { return [...this.M.cars, ...this.M.late.flatMap(P => P.cars || [])].filter(c => c.path); }
  // a car on its way: it leaves when asked, or as soon after that as the road is free
  *drive(type, route, t0, { at, from, n } = {}) {
    const w = this.w, H = VEH[type], speed = H.sea ? () => 14 : (a, b) => { const g = w.kind(a, b); return g === 1 ? 26 : g === 3 ? 12 : 14; }, opt = H.sea ? { t0, vmax: speed, acc: 1.8, dec: 1.5, lat: 5, round: 24, v0: 7 } : { t0, vmax: speed, acc: 2.6, dec: 2.4, lat: 3.2, round: 16, v0: 8 };
    const p = new Path(route, opt); if (at) p.shift(max(at - p.t1, 6 - t0)); if (from > p.t1) p.shift(from - p.t1); const v = { type, path: p, i: 20 + this.cars.length, seed: this.cars.length * 2.3 + this.wave, late: true, n }, others = { cars: this.all, from: { station: !!this.M.from?.station } }, e = p.at(p.len), q = {}, passed = () => others.cars.every(c => { if (c.path.t1 < p.t1) return true; for (let u = max(c.path.t0, p.t1); u < c.path.t1; u += .4) { c.path.at(c.path.s(u), q); if (hypot(q.x - e.x, q.z - e.z) < 6.5) return false; } return true; }); /* nor may it park in front of one still coming */ let ok = false; for (let k = 0; k < 60 && !ok; k++) { ok = passed() && !Base.prototype.clash.call(others, v); if (!ok) p.shift(.9); if (k % 3 === 2) yield; } if (!ok) { if (globalThis.LATELOG) console.warn('no gap', type, n, passed()); return null; } this.cars.push(v); yield; this.place(v, p.t1 + 30); v.end = [v.x, v.z, v.h]; return v;
  }
  man(role, seg) { const m = { role, seg, i: this.n0 + this.men.length }; this.men.push(m); return m; }
  // keep walkers out of a parked car
  shut(G, x, z, h, H) { for (let u = -H.len / 2; u <= H.len / 2; u += 1) G.block(x + cos(h) * u, z + sin(h) * u, H.wid / 2 + .3); }
  *helpParty() {
    const { M, grid: g, S, x, z } = this; for (const c of M.cones) if (c.t < 1e8) g.block(c.x, c.z, 2.2); yield; const site = M.site = (yield* this.choose([2, 3, 4][this.size])) || (yield* this.choose(1, 60)); /* one van with one camera, if there is no room for a row */ const T0 = min(...M.cars.map(c => c.path.t1)) - 20, TA = max(...M.cars.filter(c => c.type === 'ambulance' || c === M.cars[0]).map(c => c.path.t1)); /* from the fire station it is a long way for the others: police nearby, but not absurdly early; more ambulances only after the first */ const taken = M.cars.filter(c => c.end).map(c => [c.end[0], c.end[1]]);
    // the first police car keeps the far end of the row for itself
    if (site) { taken.push(site.E, ...site.slots); /* nobody else parks there */ const v = yield* this.drive('police', this.lane(site, site.slots.length - 1), 0, { from: T0 }); if (v) { this.shut(site.g, ...v.end, VEH.police); g.block(v.end[0], v.end[1], 4.8); taken.push([v.end[0], v.end[1]]); yield* this.crewLine(v, site); } }
    // the second goes on to the wreck
    if (M.all > 10 || M.load > 3) { const s = (yield* this.slot(g, 'police', S, taken)) || (yield* this.slot(g, 'police', S, taken, 24)) || this.behind(), v = s && (yield* this.drive('police', s.route, -2.4, { from: T0 })); if (v) { g.block(v.end[0], v.end[1], 4.8); this.shut(this.pg, ...v.end, VEH.police); taken.push([v.end[0], v.end[1]]); yield; yield* this.crewCordon(v); } }
    /* one to look after the survivors, one to look after everybody else */ if (M.need.ok) { const L = this.helpers = [], cars = [M.cars.find(c => c.type === 'ambulance' && c.end), this.cars.at(-1) || M.cars.find(c => c.type === 'van' && c.end)]; for (const [i, role] of ['medic', 'police'].entries()) { const v = cars[i]; if (!v?.end || !v.path) continue; const a = this.door(v, 1), t = v.path.t1 + 4 + i * 2, m = this.man(role, [{ t0: t, t1: 1e9, live: { x: a[0], z: a[1], h: v.end[2], sp: 0, d: 0, mode: 'idle' } }]); m.live = m.seg[0].live; L.push(m); } yield; }
    const amb = min([1, 3, 4][this.size], floor((M.load + 3) / 8)); /* one for every eight who cannot walk, after the first */ for (let k = 0; k < amb; k++) { yield; const s = (yield* this.slot(g, 'ambulance', S, taken, 13.5)) || this.behind(), v = s && (yield* this.drive('ambulance', s.route, 20 + k * 6, { from: TA + 5 + k * 7 })); if (!v) continue; g.block(v.end[0], v.end[1], 5.7); this.shut(this.pg, ...v.end, VEH.ambulance); taken.push([v.end[0], v.end[1]]); yield; yield* this.crewMedic(v, k); yield; if (M.need.hurt) this.crewBag(v, k); }
  }
  // ---- the row at the road ----
  // N vans and a police car, one behind the other, along the nearest road that has a view; off the road only if there is none
  *choose(N, more = 0) {
    const { M, w, x, z, r, grid: g, S } = this, step = 9.2, C = [], reach = r + 100 + more, town = w.town && w.home(x, z) && w.town.away(x, z) < 60; let nt = 0; const lanes = []; for (const v of M.cars) if (v.path) for (let i = 0; i < v.path.n; i += 8) lanes.push(v.path.X[i], v.path.Z[i]);
    const row = (cx, cz, tx, tz, off, far) => {
      const d = hypot(cx - x, cz - z); if (d < 30 || d > reach) return; const ux = (x - cx) / d, uz = (z - cz) / d; let nx = -tz, nz = tx; if (nx * ux + nz * uz < 0) { nx = -nx; nz = -nz; } const side = nx * ux + nz * uz > .55; if (!side && tx * ux + tz * uz < 0) { tx = -tx; tz = -tz; }
      for (const m of off ? [-1, 1] : [0]) {
        const X = cx + nx * off * m, Z = cz + nz * off * m, H = []; let e = 1e9, ok = true; for (let i = 0; i <= N && ok; i++) { const k = (i - N / 2) * step, a = X + tx * k, b = Z + tz * k; ok = g.free(a, b) && g.free(a + tx * 3, b + tz * 3) && g.free(a - tx * 3, b - tz * 3); if (ok) { e = min(e, this.gap(a, b)); H.push(w.base(a, b)); ok = e > (more ? 18 : 27); } } if (!ok) continue;
        let c = abs(e - 36) * .7 + far + (m < 0 ? 0 : 2) + hypot(X - S.x, Z - S.z) * .03; for (let i = 1; i < H.length; i++) c += abs(H[i] - H[i - 1]) * 4; /* can they see anything from here? */ const fx = side ? X : X + tx * N / 2 * step, fz = side ? Z : Z + tz * N / 2 * step; for (let q = 4; q < d - 8; q += 4) { const a = fx + (x - fx) * q / d, b = fz + (z - fz) * q / d, k = g.k(a, b); if (k < 0) continue; if (g.b[k] && this.gap(a, b) > 8) c += 7; else if (g.w[k] > 20) c += 5; }
        if (!town && w.air && w.home(X, Z) && w.air.sd(X, Z) < -7) c += 12; for (let i = 0; i < lanes.length; i += 2) if (abs(lanes[i] - X) < N * 5 && abs(lanes[i + 1] - Z) < N * 5 && abs((lanes[i] - X) * tx + (lanes[i + 1] - Z) * tz) < N * step / 2 && abs((lanes[i + 1] - Z) * tx - (lanes[i] - X) * tz) < 4) { c += 13; break; } /* the first ones come through here */ if (abs(w.base(fx, fz) - w.base(x, z)) > 14) c += 12; C.push({ c, X, Z, tx, tz, nx, nz, side, off: off * m });
      }
    };
    if (town) for (const q of w.town.streets) { const W = w.town, n = hypot(q.u1 - q.u0, q.v1 - q.v0), tx = (q.u1 - q.u0) / n, tz = (q.v1 - q.v0) / n; for (let s = 10; s < n - 10; s += 9) { row(W.x + q.u0 + tx * s, W.z + q.v0 + tz * s, tx, tz, q.w / 2 - 1.3, q.core ? 0 : 8); if (++nt % 14 === 0) yield; } }
    else if (w.lines && !(w.def?.n > 0)) for (const l of w.lines) if (l.type >= 2 && l.seg?.length === 2) { const [a, b] = l.seg, n = hypot(b[0] - a[0], b[1] - a[1]), at = s => w._unwarp(a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n); for (let s = 5; s < n - 10; s += 10) { const X = near(a[0] + (b[0] - a[0]) * s / n, x), Z = near(a[1] + (b[1] - a[1]) * s / n, z); if (abs(X - x) > reach + 60 || abs(Z - z) > reach + 60) continue; const p = at(s), q = at(s + 6), h = hypot(q[0] - p[0], q[1] - p[1]) || 1, px = near(p[0], x), pz = near(p[1], z); if (w.air && w.home(px, pz) && w.air.away(px, pz) < 4) continue; row(px, pz, (q[0] - p[0]) / h, (q[1] - p[1]) / h, l.type === 3 ? 3.2 : 1.3, l.type === 3 ? 0 : 4); if (++nt % 14 === 0) yield; } if (n > 1500) yield; }
    for (const d of [36, 50, 66]) for (let i = 0; i < 26; i++) { const a = i * .2417, q = r * .8 + d; row(x + cos(a) * q, z + sin(a) * q, -sin(a), cos(a), 0, 62); if (++nt % 14 === 0) yield; }
    C.sort((a, b) => a.c - b.c); const seen = []; let tries = 0;
    for (const c of C) { if (tries >= 7) break; if (seen.some(q => hypot(q.X - c.X, q.Z - c.Z) < 9 && q.side === c.side)) continue; seen.push(c); tries++; const D = c.side ? [1, -1] : [1], L = N / 2 * step; if (c.side && c.tx * (c.X - S.x) + c.tz * (c.Z - S.z) < 0) D.reverse();
      for (const m of D) { const tx = c.tx * m, tz = c.tz * m; let E = null; for (const q of [15, 10, 7]) { const a = c.X - tx * (L + q), b = c.Z - tz * (L + q); if (g.free(a, b)) { E = [a, b]; break; } } if (!E) continue; yield; const R = yield* g.routing(S.x, S.z, ...E); if (!R || R.length < 2) continue; const e = R[R.length - 1], p = R[R.length - 2]; if (hypot(e[0] - E[0], e[1] - E[1]) > g.c * 1.6) continue; const l = hypot(e[0] - p[0], e[1] - p[1]) || 1; if (((e[0] - p[0]) * tx + (e[1] - p[1]) * tz) / l < -.35) continue; /* nobody turns a van round in a lane */
        const slots = []; for (let i = 0; i <= N; i++) slots.push([c.X + tx * (i - N / 2) * step, c.Z + tz * (i - N / 2) * step]); const last = slots[N], s = { ...c, tx, tz, R, E, slots, N, h: atan2(tz, tx) }; if (c.side) { s.L = [c.X, c.Z]; s.f = [c.nx, c.nz]; s.q = [tx, tz]; s.mid = 0; } else { s.L = [last[0] + tx * 3.2, last[1] + tz * 3.2]; s.f = [tx, tz]; s.q = [c.nx, c.nz]; s.mid = -c.off; }
        const G = s.g = new Grid(w, { x0: s.L[0] - 30, z0: s.L[1] - 30, x1: s.L[0] + 30, z1: s.L[1] + 30, cell: 1.1, pad: .5, slope: .7, bit: true }); yield* G.rest; for (const q of slots) this.shut(G, ...q, s.h, VEH.news); for (const v of this.all) if (v.end) this.shut(G, ...v.end, VEH[v.type]); s.used = []; yield; return s; } }
    return null;
  }
  lane(s, i) { return [...s.R, s.slots[i]]; }
  // a free place to stand near (lat, fwd) metres from the middle of the line
  spot(s, lat, fwd, gap = 1.3) { const G = s.g, X = s.L[0] + s.q[0] * (lat + s.mid) + s.f[0] * fwd, Z = s.L[1] + s.q[1] * (lat + s.mid) + s.f[1] * fwd; for (let r = 0; r < 5; r += .7) for (let a = 0; a < 6.28; a += r ? .7 / r : 7) { const p = [X + cos(a) * r, Z + sin(a) * r], k = G.k(...p); if (k < 0 || G.b[k] || G.w[k] > 20 || s.used.some(u => hypot(u[0] - p[0], u[1] - p[1]) < gap)) continue; s.used.push(p); return p; } return null; }
  go(G, a, b, t0, sp) { const R = G.route(a[0], a[1], b[0], b[1]); return R && new Path(R, { t0, vmax: () => sp, acc: 3, dec: 3, lat: 2.5, round: 1.6, step: .25 }); }
  // from the car door to a place, then whatever they do there
  send(role, G, v, d, p, t, sp, how, h, more) { const a = this.door(v, d), seg = [{ t0: t, t1: t + 1.2, x: a[0], z: a[1], h: v.end[2] + PI / 2, mode: 'reach' }], w = p && this.go(G, a, p, t + 1.2, sp); if (!w) return null; const e = w.at(w.len); if (hypot(e.x - p[0], e.z - p[1]) > 1.6) return null; seg.push({ t0: t + 1.2, t1: w.t1, path: w, mode: 'walk' }, { t0: w.t1, t1: 1e9, x: e.x, z: e.z, h, mode: how }); const m = this.man(role, seg); m.at = [e.x, e.z]; m.there = w.t1; if (more) Object.assign(m, more); return m; }
  *crewLine(v, s) {
    const t = v.path.t1 + 1.2, back = atan2(-s.f[1], -s.f[0]), n = this.size ? 3 : 2, F = s.side ? 10.4 : 9.6, W = s.side ? 6.2 : 3.4; s.guards = []; for (let i = 0; i < n; i++) { const p = this.spot(s, (i - (n - 1) / 2) * W, F, 2), m = this.send('police', s.g, v, i, p, t + i * .9, 1.9, 'guard', back); if (m) s.guards.push(m); yield; }
  }
  *crewCordon(v) {
    const t = v.path.t1 + 1, [x, z, h] = v.end; const a = this.door(v, 0), out = [x - cos(h) * 4.2 + sin(h) * 1.6, z - sin(h) * 4.2 - cos(h) * 1.6], p = this.walk(a, out, t + 1, 1.8); if (p) { const e = p.at(p.len); this.man('police', [{ t0: t, t1: t + 1, x: a[0], z: a[1], h: h + PI / 2, mode: 'reach' }, { t0: t + 1, t1: p.t1, path: p, mode: 'walk' }, { t0: p.t1, t1: 1e9, x: e.x, z: e.z, h: h + PI, mode: 'wave' }]); }
    // the other one walks a piece of the cordon, up and down
    const R = yield* this.ring(10.2, 14); if (R.length < 3) return; const b = this.door(v, 1); let s = 0, d = 1e9; R.forEach((q, i) => { const e = hypot(q[0] - b[0], q[1] - b[1]); if (e < d) { d = e; s = i; } }); let at = b, u = t + 1.8, k0 = 0, tl = 0; const seg = [{ t0: t + .6, t1: u, x: b[0], z: b[1], h: h - PI / 2, mode: 'reach' }]; for (const k of [0, 1, 2, 1, 0]) { yield; const q = R[(s + k) % R.length], w = this.walk(at, q, u, 1.3); if (!w) continue; seg.push({ t0: u, t1: w.t1, path: w, mode: 'walk' }); const e = w.at(w.len); at = [e.x, e.z]; seg.push({ t0: w.t1, t1: w.t1 + 9, x: e.x, z: e.z, h: atan2(e.z - this.z, e.x - this.x), mode: 'guard' }); u = w.t1 + 9; if (!k0 && k === 0) { k0 = seg.length; tl = u; } } if (seg.length < 4) seg.push({ t0: u, t1: 1e9, x: at[0], z: at[1], h, mode: 'guard' }); const m = this.man('police', seg); if (k0 && u > tl + 5) m.loop = [tl, u, k0];
  }
  // a paramedic with a bag, who looks in on somebody and then waits by the ambulance
  crewBag(v, k) {
    const t = v.path.t1 + 3, a = this.door(v, k), W = this.wreck, u = this.hurt[(k * 2 + 1) % max(1, this.hurt.length)], i = floor(hash(k + this.x) * W.length / 2) * 2, c = u ? [u.x, u.z] : [W[i], W[i + 1]]; const p = this.stand(c[0], c[1], u ? 2.4 : 3.4, atan2(a[1] - c[1], a[0] - c[0])); if (!p) return; const go = this.walk(a, p, t + 1, 2.3); if (!go) return; const e = go.at(go.len), h = atan2(c[1] - e.z, c[0] - e.x), T1 = go.t1 + 24 + k * 9, b = this.door(v, k + 1), bk = this.walk([e.x, e.z], b, T1, 1.5), seg = [{ t0: t, t1: t + 1, x: a[0], z: a[1], h: v.end[2], mode: 'reach' }, { t0: t + 1, t1: go.t1, path: go, mode: 'walk' }, { t0: go.t1, t1: T1, x: e.x, z: e.z, h, mode: 'kneel' }]; if (bk) { const q = bk.at(bk.len); seg.push({ t0: T1, t1: bk.t1, path: bk, mode: 'walk' }, { t0: bk.t1, t1: 1e9, x: q.x, z: q.z, h: atan2(this.z - q.z, this.x - q.x), mode: 'talk' }); } else seg[2].t1 = 1e9; const m = this.man('medic', seg); m.at = p; m.bag = [[e.x + cos(h + 1.2) * .7, e.z + sin(h + 1.2) * .7], go.t1 + .6];
  }
  // ---- the press, then the investigators ----
  *pressParty() {
    const s = this.M.site, B = max(this.base, 62); /* they hear of it later than the crews, and it shows */ let first = 1e9; if (s) { const R = yield* this.grid.routing(this.S.x, this.S.z, ...s.E); if (R && R.length > 1 && hypot(R[R.length - 1][0] - s.E[0], R[R.length - 1][1] - s.E[1]) < 6) s.R = R; } /* round whoever has parked since */ if (s) for (let k = 0; k < s.N; k++) { const v = yield* this.drive('news', this.lane(s, s.N - 1 - k), B - 20, { at: B + [13, 22, 33, 45][k], n: k }); if (!v) continue; this.shut(s.g, ...v.end, VEH.news); this.grid.block(v.end[0], v.end[1], 5.4); yield; yield* this.crewNews(v, k, s); first = min(first, v.path.t1 + 4); }
    // the officers start holding them back when there is somebody to hold
    if (first < 1e8) for (const m of s.guards || []) { const g = m.seg[m.seg.length - 1], t = max(first, g.t0 + 1); m.seg.push({ ...g, t0: t, mode: 'hold' }); g.t1 = t; } this.tp = first; if (first > 1e8 && this.size) yield* this.pressHeli(); /* nowhere to park: one of them has a helicopter */ const last = max(B + 26, /* late enough to be one more thing, not so late that nobody sees it */ ...this.cars.filter(c => c.path).map(c => c.path.t1)); yield* this.bureau(last);
  }
  *crewNews(v, k, s) {
    const t = v.path.t1, back = atan2(-s.f[1], -s.f[0]), fw = back + PI, N = s.N, lat = s.side ? (N - 1 - k - (N - 1) / 2 - .5) * 9.2 : [0, -3.6, 3.6, -1.6][k], F = s.side ? 2.9 : 1.2 + (k & 1) * 1.1; const say = this.spot(s, lat, F + 3.1), cam = this.spot(s, lat, F + .5); yield;
    const m = cam && say && this.send('camera', s.g, v, 0, cam, t + 2.6, 1.35, 'film', atan2(say[1] - cam[1], say[0] - cam[0])); if (m) m.tv = m.there + .8; yield; const p = m && this.send('press', s.g, v, 1, say, t + 5.5, 1.3, 'report', atan2(m.at[1] - say[1], m.at[0] - say[0]), { mic: true }); if (p && k & 1) p.seg[0].mode = 'talk'; yield;
    // photographers do not stand still: three places, round and round
    if (k === 3 || !this.size && k) return; const P = [0, 1, 2].map(i => this.spot(s, lat + [2.6, -2.7, .6][i] * (s.side ? 1 : .8), F + [4.6, 3.6, 5.4][i], 1.1)).filter(Boolean); if (!P.length) return; const f = this.send('camera', s.g, v, 2, P[0], t + 1.6, 2.2, 'snap', fw, { still: true }); if (!f) return; this.flashers.push(f); f.beat = 2.1 + k * .37; let at = f.at, u = f.there, g = f.seg[f.seg.length - 1]; const tl = u, k0 = f.seg.length - 1, w0 = 12 + k * 2.3, aim = q => atan2(this.z - q[1], this.x - q[0]); g.h = aim(at);
    if (P.length < 2) return; g.t1 = u += w0; for (const q of [...P.slice(1), P[0]]) { const w = this.go(s.g, at, q, u, 1.5); if (!w) { g.t1 = 1e9; f.seg.length = f.seg.indexOf(g) + 1; return; } const e = w.at(w.len); f.seg.push({ t0: u, t1: w.t1, path: w, mode: 'walk' }); u = w.t1; if (q === P[0]) break; at = [e.x, e.z]; f.seg.push(g = { t0: u, t1: u + w0 * .8, x: e.x, z: e.z, h: aim(at), mode: 'snap' }); u += w0 * .8; } f.loop = [tl, u, k0];
  }
  *bureau(B) {
    const { M, grid: g, S } = this, J = [3, 5, 6][this.size], cars = J > 3 ? 2 : 1, taken = this.all.filter(c => c.end).map(c => [c.end[0], c.end[1]]), W = this.wreck, all = []; for (let k = 0; k < cars; k++) { const s = (yield* this.slot(g, 'bureau', S, taken)) || (yield* this.slot(g, 'bureau', S, [], 24)), v = s && (yield* this.drive('bureau', s.route, B - 10, { at: B + 13 + k * 10 })); if (!v) continue; g.block(v.end[0], v.end[1], 5); this.shut(this.pg, ...v.end, VEH.bureau); taken.push([v.end[0], v.end[1]]); all.push(v); yield; } if (!all.length) return; this.ti = all[0].path.t1;
    // places worth a look: spread over the wreck, as far apart as they come
    const O = [], K = J * 3, step = max(1, floor(W.length / 2 / 260)); { const P = []; for (let i = 0; i < W.length / 2; i += step) if (hypot(W[i * 2] - this.x, W[i * 2 + 1] - this.z) < this.r + 12) P.push([W[i * 2], W[i * 2 + 1], 1e9]); let c = P[0]; for (let n = 0; c && n < K + 6; n++) { const p = this.stand(c[0], c[1], 2.6, hash(n) * 6.28); if (p) { const o = { p, c: [c[0], c[1]] }; O.push(o); this.men.push({ at: p, off: true }); } let b = null; for (const q of P) { q[2] = min(q[2], hypot(q[0] - c[0], q[1] - c[1])); if (!b || q[2] > b[2]) b = q; } c = b && b[2] > 1.5 ? b : null; yield; } this.men = this.men.filter(m => !m.off); }
    if (!O.length) return; O.sort((a, b) => atan2(a.p[1] - this.z, a.p[0] - this.x) - atan2(b.p[1] - this.z, b.p[0] - this.x)); let nm = 0; const per = max(1, floor(O.length / J));
    for (let j = 0; j < J; j++) {
      const v = all[j % all.length], a = this.door(v, floor(j / all.length)), L = []; for (let n = 0; n < per; n++) { const o = O[(j * per + n) % O.length]; if (o) L.push(o); } let t = v.path.t1 + 1 + j * .6, at = a, k0 = 0, tl = 0; const wh = atan2(this.z - a[1], this.x - a[0]), seg = [{ t0: t, t1: t + 1.3, x: a[0], z: a[1], h: v.end[2] + PI / 2, mode: 'reach' }, { t0: t + 1.3, t1: t + 7 + j * .8, x: a[0] + cos(wh) * .3, z: a[1] + sin(wh) * .3, h: wh, mode: j % 3 === 0 ? 'point' : j % 3 === 1 ? 'write' : 'talk' }]; t += 7 + j * .8; const board = j % 3 !== 2, photo = !board, my = [];
      for (let lap = 0; lap < 2; lap++) for (let n = 0; n < L.length; n++) { const o = L[n]; if (lap && !n) { k0 = seg.length; tl = t; } const w = this.walk(at, o.p, t, 1.2); if (!w) continue; const e = w.at(w.len); at = [e.x, e.z]; if (w.len > .3) { seg.push({ t0: t, t1: w.t1, path: w, mode: 'walk' }); t = w.t1; } const h = atan2(o.c[1] - at[1], o.c[0] - at[0]), put = (mode, d) => { seg.push({ t0: t, t1: t + d, x: at[0], z: at[1], h, mode }); t += d; }; put('crouch', 6 + (j + n) % 3); if (!lap && nm < 8 && (n + j) % 2 === 0) { const d = min(1.0, this.gap(...at) - .6); this.marks.push({ x: at[0] + cos(h) * max(.45, d) + sin(h) * .25, z: at[1] + sin(h) * max(.45, d) - cos(h) * .25, h: h + PI + .4, t: t - 2.2, n: nm++ }); } put(photo ? 'snap' : 'write', 7 + (j * 2 + n) % 4); if ((j + n) % 3 === 0) put('point', 5); yield; }
      if (seg.length < 3) seg[1].t1 = 1e9; const m = this.man('inv', seg); if (k0 && t > tl + 5) m.loop = [tl, t, k0]; else seg[seg.length - 1].t1 = 1e9; if (board) m.board = true; else { m.still = true; m.beat = 3.1; this.flashers.push(m); } if (!j) this.lead = m; yield;
    }
  }
  // ---- at sea, and where only a helicopter gets to ----
  *berth(d0, d1, side, turn = 0) { // open water that far from the wreck, on the side the boats come from
    const { x, z, grid: g, shore: s } = this, a0 = atan2(s[1] - z, s[0] - x) + turn, C = []; for (let i = 0; i < 24; i++) { const a = a0 + (i + 1 >> 1) * .2 * (i & 1 ? 1 : -1); for (let q = 8; q < this.r + d1 + 10; q += 3) { const X = x + cos(a) * q, Z = z + sin(a) * q; if (!g.free(X, Z)) continue; const e = this.gap(X, Z); if (e < d0 || e > d1) continue; C.push([i * 1.2 + abs(e - (d0 + d1) / 2) * .3, X, Z]); } if (i % 6 === 5) yield; } C.sort((a, b) => a[0] - b[0]); for (let i = 0; i < min(4, C.length); i++) { const R = yield* g.routing(s[0], s[1], C[i][1], C[i][2]); if (R) return R; } return null;
  }
  *boat(type, d0, d1, turn, t0, opt) { const R = yield* this.berth(d0, d1, 1, turn), v = R && (yield* this.drive(type, R, t0, opt)); if (v) this.grid.block(v.end[0], v.end[1], 8); return v; }
  crew(role, v, at, legs, more) { const m = this.man(role, legs.map(([t0, t1, h, mode]) => ({ t0, t1, ride: v, at, h, mode }))); return Object.assign(m, more); }
  *seaParty() {
    const B = this.base, to = v => atan2(this.z - v.end[1], this.x - v.end[0]) - v.end[2]; for (const c of this.M.cars) if (c.path && !c.end) { this.place(c, c.path.t1 + 30); c.end = [c.x, c.z, c.h]; }
    if (!this.wave) {
      const p = yield* this.boat('launch', 15, 24, .5, 10); if (p) { const t = p.path.t1; this.crew('police', p, [-1.95, .65, .35], [[0, 1e9, 0, 'helm']]); this.crew('police', p, [2.5, .8, 0], [[0, t + 1, 0, 'guard'], [t + 1, 1e9, to(p) + PI, 'hold']]); if (this.size) this.crew('police', p, [-3.0, .65, -.45], [[0, t, 0, 'brace'], [t, 1e9, to(p) + PI * .8, 'wave']]); }
      const v = yield* this.boat('boat', 6, 13, -.4, 14); if (v) { const t = v.path.t1, u = this.hurt.find(c => !c.seen && !this.M.cots.some(q => q.u === c)); this.crew('crew', v, [-1.0, .55, 0], [[0, 1e9, 0, 'helm']]); this.crew('medic', v, [-1.7, .55, .72], [[0, t + 1, 0, 'brace'], [t + 1, 1e9, PI / 2, u ? 'haul2' : 'guard']]); if (u) this.cots.push({ u, boat: v, lift: t + 6 }); } return;
    }
    const v = yield* this.boat('pboat', 26, 40, .15, B - 20, { at: B + 14 }); if (v) { const t = v.path.t1, h = to(v), z = sin(h) > 0 ? .55 : -.55; this.tp = t; this.crew('camera', v, [.5, .65, -z * .4], [[0, 1e9, 0, 'helm']]); const f = this.crew('camera', v, [-1.0, .65, z], [[0, t - 2, 0, 'brace'], [t - 2, 1e9, h, 'snap']], { still: true, beat: 2.3 }); this.flashers.push(f); if (this.size) { const g = this.crew('camera', v, [-2.6, .65, z], [[0, t, 0, 'brace'], [t, 1e9, h + .15, 'snap']], { still: true, beat: 3.1 }); this.flashers.push(g); } this.crew('press', v, [-1.8, .65, -z * .5], [[0, t, 0, 'brace'], [t, 1e9, h + PI, 'report']], { mic: true }); }
    if (this.size || !v) yield* this.pressHeli(v ? 48 : 16); /* and the people with clipboards, on the police launch's business */ const q = yield* this.boat('launch', 11, 24, -.9, B + 8, { at: B + 50 }); if (q) { const t = q.path.t1; this.ti = t; this.crew('police', q, [-1.95, .65, .35], [[0, 1e9, 0, 'helm']]); this.crew('inv', q, [-2.5, .65, -.55], [[0, t, 0, 'brace'], [t, 1e9, to(q), 'write']], { board: true }); this.crew('inv', q, [-3.3, .65, .3], [[0, t, 0, 'brace'], [t, t + 12, to(q), 'point'], [t + 12, 1e9, to(q), 'write']], { board: true }); }
  }
  // it hangs back, side on, well clear of the ground on the way in and where it stays
  *pressHeli(dt = 16) {
    const { x, z, r, w } = this, far = r + 42; let best = null, bc = 1e9; for (let i = 0; i < 16; i++) { const a = i * .3927, tx = x + cos(a) * far, tz = z + sin(a) * far; let top = -1e9, spot = -1e9; for (let q = 0; q <= 620; q += 20) { const h = w.base(x + cos(a) * (far + q), z + sin(a) * (far + q)); top = max(top, h - q * .02); if (q < 60) spot = max(spot, h); } for (let b = 0; b < 6.28; b += .8) spot = max(spot, w.base(tx + cos(b) * 24, tz + sin(b) * 24)); const c = top + spot * 2 + (w.solids?.any?.(tx, spot + 30, tz) ? 500 : 0) + abs(sin(a - 2.2)) * 6; if (c < bc) { bc = c; best = { a, tx, tz, top, spot }; } if (i % 4 === 3) yield; } if (!best || this.M.cars.some(c => c.type === 'heli' && hypot(c.tx - best.tx, c.tz - best.tz) < 25)) return; const { a, tx, tz, top, spot } = best, d = 560, sx = tx + cos(a) * d, sz = tz + sin(a) * d, up = spot + 34 - max(this.ground(tx, tz), 0), t0 = max(12, this.base + dt - 24), v = { type: 'nheli', sx, sz, y0: max(top + 40, spot + 60), tx, tz, up, face: a + PI + 1.1, t0, t1: t0 + d / 30 + 6, i: 20 + this.cars.length, seed: 3, late: true }; this.cars.push(v); this.tp = min(this.tp || 1e9, v.t1);
  }

  // ---- drawing -----------------------------------------------------------------------
  *gear(K) {
    for (const v of this.cars) if (FLAP[v.type]) v.flap = [1, -1].map(s => K.bone('flap', FLAP[v.type](s))); for (const v of this.cars) if (v.type === 'news') { const m = v.n % 2 === 0; if (m) v.mast = [...MAST, HEAD].map(q => K.bone('mast', q)); else v.dish = K.bone('dish', DISH); } yield;
    for (const m of this.men) { if (m.tv) { m.cam = K.bone('tvcam', TVCAM); m.legs = K.bone('tripod', TRIPOD); } if (m.still) m.st = K.bone('still', STILL); if (m.mic) m.mi = K.bone('mic', MIC); } for (const k of this.marks) k.b = K.bone('mark', MARK(k.n)); yield;
  }
  *stuff() { this.lamps(this.cars.length * 6 + this.flashers.length); this.glow.geometry.instanceCount = this.cars.length * 6 + this.flashers.length; }
  pose(t) {
    if (!this.active) return; const s = this.s = t - this.t0, K = this.K, on = s >= this.first - .1; K.mesh.visible = this.glow.visible = on; if (!on) { this.last = s; return; }
    for (const v of this.cars) this.vehicle(v, s); for (const m of this.men) this.human(m, s); for (const c of this.cots) this.cot(c, s); for (const k of this.marks) { const u = ease((s - k.t) * 3); if (u <= 0) K.hide(k.b); else K.set(k.b, k.x, this.ground(k.x, k.z), k.z, yaw(qa, k.h), u); } this.lights(s); K.flush(t); this.last = s;
  }
  vehicle(v, s) {
    super.vehicle(v, s); const K = this.K; if (v.flap) { for (const [i, d] of [1, -1].entries()) { if (v.hid) { K.hide(v.flap[i]); continue; } const u = ease((v.openU || 0)) * (d === v.side ? 1 : 0); va.set(-1.02 * u, 0, .06 * d * ease(u * 4)).applyQuaternion(v.q); K.set(v.flap[i], v.x + va.x, (v.by ?? v.y) + va.y, v.z + va.z, v.q); } } if (v.mast) { if (v.hid) { for (const b of v.mast) K.hide(b); return; } const u = ease((s - v.path.t1 - 5) / 16), y = v.by ?? v.y; let h = 2.62; const put = (b, e, turn = 0) => { va.set(-1.2, e, .55).applyQuaternion(v.q); K.set(b, v.x + va.x, y + va.y, v.z + va.z, qb.copy(v.q).multiply(yaw(qa, turn))); }; put(v.mast[0], h - 1.55); for (let i = 1; i < 3; i++) put(v.mast[i], h - 1.55 + i * 1.62 * u); put(v.mast[3], h + .1 + 3.4 * u, lerp(0, 2.2 + v.seed, ease((s - v.path.t1 - 20) / 7))); }
    if (v.dish !== undefined) { if (v.hid) return K.hide(v.dish); const u = ease((s - v.path.t1 - 6) / 9), y = v.by ?? v.y; va.set(-2.2, 2.86, .1).applyQuaternion(v.q); qb.copy(v.q).multiply(yaw(qa, lerp(0, 1.1 + v.seed, u))).multiply(qc.setFromAxisAngle(Z, lerp(1.5, .55, u))); K.set(v.dish, v.x + va.x, y + va.y, v.z + va.z, qb); }
  }
  human(m, s) {
    super.human(m, s); const K = this.K, any = m.cam ?? m.st ?? m.mi; if (any === undefined) return; if (!m.on) { for (const k of ['cam', 'legs', 'st', 'mi']) if (m[k] !== undefined) K.hide(m[k]); return; } const ride = m.g.ride; if (ride) qc.copy(ride.q).multiply(yaw(qa, m.g.h || 0)); else yaw(qc, m.h);
    if (m.cam !== undefined) { if (s < m.tv) { K.hide(m.legs); va.set(.06, .66, .24).applyQuaternion(qc); K.set(m.cam, m.hp.x + va.x, m.hp.y + va.y, m.hp.z + va.z, qc); } else { const x = m.x + cos(m.h) * .62, z = m.z + sin(m.h) * .62, y = this.ground(x, z), u = ease((s - m.tv) * 1.6); K.set(m.legs, x, y + 1.42, z, qc, max(.02, u)); K.set(m.cam, x, y + 1.42, z, qc); } }
    if (m.st !== undefined) { va.copy(m.handR).add(m.handL).multiplyScalar(.5); if (m.g.mode === 'snap') K.set(m.st, va.x, va.y + .03, va.z, qc); else { va.set(.17, .2, 0).applyQuaternion(qc); K.set(m.st, m.hp.x + va.x, m.hp.y + va.y, m.hp.z + va.z, qc); } }
    if (m.mi !== undefined) K.set(m.mi, m.handR.x, m.handR.y + .02, m.handR.z, qc);
  }
  // camera flashes: whether one goes off depends on the time only
  lights(s) {
    const g = this.glow, A = g.a.array, B = g.b.array, n = this.cars.length * 6; this.flashers.forEach((m, i) => { const o = (n + i) * 4; A[o + 3] = 0; if (!m.on || m.g.mode !== 'snap' || s - m.g.t0 < .8) return; const T = (s + i * .77) / m.beat, k = floor(T), f = (T - k) * m.beat, two = hash(k * 1.7 + i) > .7; if (hash(k + i * 13.1) < .42 || !(f < .085 || two && f > .26 && f < .33)) return; A[o] = m.hp.x + cos(m.h) * .42; A[o + 1] = m.hp.y + .80; A[o + 2] = m.hp.z + sin(m.h) * .42; A[o + 3] = 3.2; B[o] = .85; B[o + 1] = .93; B[o + 2] = 1; B[o + 3] = 1.9; }); g.a.needsUpdate = g.b.needsUpdate = true;
  }
  news(s) { return this.wave > 1 ? '' : this.wave && s > (this.ti || 1e9) ? 'The investigators have arrived. With clipboards' : this.wave && s > (this.tp || 1e9) + 3 ? 'The press has arrived. Nobody has a comment' : ''; }
  look(k, s) {
    const at = (x, z, h) => this.w.height(x, z) + h; if (this.wave !== 1 || s < this.first) return null; const w = s * .02;
    if (k === 1 && s > (this.tp || 1e9) - 14) { const q = this.M.site; if (q) { /* from the wreck's side: the officers, and everybody with a question behind them */ const b = sin(w * 3) * 5; for (const e of this.eyeAt ? [this.eyeAt] : [17.5, 15, 13, 20]) { const mx = q.L[0] + q.q[0] * q.mid, mz = q.L[1] + q.q[1] * q.mid, fx = mx + q.f[0] * e + q.q[0] * b, fz = mz + q.f[1] * e + q.q[1] * b, tx = mx + q.f[0] * 4.5, tz = mz + q.f[1] * 4.5; if (!this.eyeAt && !(q.g.free(mx + q.f[0] * e, mz + q.f[1] * e) && this.gap(fx, fz) > 1.6 && ![0, .3, .6].some(u => this.wall(lerp(fx, tx, u), at(fx, fz, 2.3), lerp(fz, tz, u))))) continue; this.eyeAt = e; return { p: [fx, at(fx, fz, 2.3), fz], t: [tx, at(tx, tz, 1.4), tz], fov: 50 }; } const a = sin(w * 2) * 7, open = [11, 8, 6].find(d => q.g.free(q.L[0] - q.f[0] * d + q.q[0] * a, q.L[1] - q.f[1] * d + q.q[1] * a)), d = open || 3, up = open ? 6.2 : 9.5, F = open ? 11 : 7, /* trees behind the vans: from above them instead */ x = q.L[0] - q.f[0] * d + q.q[0] * a, z = q.L[1] - q.f[1] * d + q.q[1] * a, X = q.L[0] + q.f[0] * F, Z = q.L[1] + q.f[1] * F; return { p: [x, at(x, z, up), z], t: [X, at(X, Z, .8), Z], fov: 52 }; } const v = this.cars[0]; if (v && !v.hid && v.x !== undefined) { const a = atan2(v.z - this.z, v.x - this.x), x = v.x + cos(a + .5) * 13, z = v.z + sin(a + .5) * 13; return { p: [x, max(at(x, z, 4), v.y + 1), z], t: [v.x, v.y + .8, v.z], fov: 50 }; } }
    if (k === 2 && s > (this.ti || 1e9)) { const m = this.lead?.on ? this.lead : this.men.find(q => q.role === 'inv' && q.on); if (m) { const x = m.x + cos(w * 4) * 7, z = m.z + sin(w * 4) * 7; return { p: [x, max(at(x, z, 2.3), m.y + 1.6), z], t: [m.x, m.y + 1, m.z], fov: 46 }; } }
    return null;
  }
};
