/* The emergency services at a train wreck. Everything that drives, walks, queues, carries and films is the aircraft's (jet/rescue*.js, evac.js);
   here is what is different about a train: several cars laid end to end count as one long cabin, the ways out are sliding doors, windows and torn
   ends, the crews come by road, and one walks on ballast and bridge decks.
     const R = new TrainRescue({ scene, world, line, look, bits })
       R.watch(crew, time)                once a picture from the first damage on: how hard everybody aboard is shaken
       R.start({ crew, fires, t })        plans it over the next pictures      R.tick(dt, t, fires) -> true in the picture in which they set out
       R.pause(on)  R.clear()  R.status(t)  R.view(k, t)  R.settled  R.active   as in jet/rescue.js; paused in a replay
   crew: [{ c: Car, load: Load }] of main.js, with load.walk = true while the people of that car may be somewhere else than in their seats */
import * as THREE from 'three';
import { Rescue } from '../jet/rescue.js';
import { Evac } from '../jet/evac.js';
import { Care } from '../jet/rescue-care.js';
import { Boats } from '../jet/rescue-boats.js';
import { Grid } from '../jet/rescue-route.js';
import { Eye } from '../jet/rescue-view.js';
import { Ways, rot } from '../jet/ways-out.js';
import { Toll } from '../jet/triage.js';
import { Cargo, GLASS } from '../jet/debris.js';
import { DECK } from './solids.js';
const { hypot, min, max, abs, floor, sin, cos, atan2, PI } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, STEP = .9;

/* the world as somebody on foot finds it: ballast, bridge decks, and posts that stand in the way. Fences are taken down where people come through */
function footing(world, L, look, deck, scene, wet) {
  const land = L.land, o = {}, w = Object.create(world), D = land.D.rail, on = (x, z) => D[(Math.round(z / 4) & 1023) << 10 | Math.round(x / 4) & 1023] < 9, lift = (f, x, z) => { const g = f.call(world, x, z); if (!on(x, z)) return g; const q = L.near(x, g + .8, z, undefined, o), a = abs(q.side), i = Math.round(q.s / L.h), k = L.Q[min(L.n, max(0, i))]; if (k === 3 || k === 4) return deck && a < DECK.w && look?.deck?.[i] ? L.Y[i] + DECK.y : g; if (a > 3.4) return g; const y = L.Y[min(L.n, max(0, i))] - .24 - max(0, a - 1.8) * .56; return y > g && y < g + 2 ? y : g; };
  w.height = (x, z) => lift(world.height, x, z); w.base = (x, z) => lift(world.base, x, z); const S = world.solids; w.solids = { get list() { return [...S.list, ...(S.posts || []).filter(b => look?.K.parts[b.part]?.tag !== 'fence')]; }, any: (x, y, z) => S.any(x, y, z) };
  /* the mountain's lake only matters to them when the wreck lies in it */ const Z = world.sea; w.sea = Z && wet ? Object.assign(Object.create(Z), { O: { ...Z.O, addWet: m => scene.add(m) } }) : null; return w;
}
/* little free pockets between the wreckage lead nowhere: whoever lies there is reached from the nearest place one can really walk to */
function seal(G, R) {
  const e = (R.cars.find(v => v.type === 'ambulance' && v.end) || R.cars.find(v => v.end))?.end, { n, m, b } = G, s = e && G.nearest(e[0], e[1], 60); if (!s) return; const on = new Uint8Array(n * m), q = [G.k(...s)]; on[q[0]] = 1; while (q.length) { const k = q.pop(), i = k % n; for (const e of [i ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k - n, k + n]) if (e >= 0 && e < n * m && !b[e] && !on[e]) { on[e] = 1; q.push(e); } } let c = 0; for (const v of on) c += v; if (c < n * m * .1) return; /* that was a pocket itself */ for (let k = 0; k < n * m; k++) if (!on[k]) b[k] = 1;
}
/* the medics walk by the map of the whole train, not only of the middle of the scene */
class TrainCare extends Care { /* they hurry while many are waiting */ step(dt, s) { super.step(dt * ((this.n_ = this.left) > 8 ? 1.5 : 1), s); }
  /* when a stretcher sets off for the ambulance, those lying near it who can walk at all get up and go along, a few at a time */
  team(q, dt, s) { const was = q.st; super.team(q, dt, s); if (was === 'lift' && q.st === 'back' && this.left > 4) this.along(q); }
  along(q) { const E = this.E, a = q.p, L = this.list.filter(p => p.st === 'down' && p.how === 'hurt' && (p.sec < 0 ? a.sec < 0 : p.sec === a.sec && q.e?.route && q.e.open) && !p.by && this.harm(p) < .8 && hypot(p.x - a.x, p.z - a.z) < 16).sort((b, c) => hypot(b.x - a.x, b.z - a.z) - hypot(c.x - a.x, c.z - a.z)).slice(0, 4); L.forEach((p, i) => { const inside = p.sec >= 0; p.e = inside ? q.e : null; p.loose = true; p.st = 'seat'; E.path(p); p.at = (inside ? 7 : .6) + i * 1.3; /* after the stretcher, not in front of it */ p.run = 1.15; p.helped = q; }); }
  harm(p) { return p.bad ?? .5; }
  route(q, p, e) { const R = this.R, own = R.pg; R.pg = this.E.G || own; try { return super.route(q, p, e); } finally { R.pg = own; } } }
/* the director of the scene, seeing the wreckage of every car and whatever has come out of it */
class TrainEye extends Eye {
  look() { const P = this.P = [], o = [0, 0, 0], L = this.R.shown || []; for (const e of L) { const c = e.c, n = c.S.nn, k = max(5, Math.ceil(n * L.length / 2400)); if (c.soft || c.free || c.shape) for (let i = 0; i < n; i += k) { c.node(i, o); P.push(o[0], o[1], o[2]); } if (e.load.loose) for (const q of e.load.items) if (q.on && !q.up && !q.sp && q.r > .4) P.push(q.p[0], q.p[1], q.p[2]); } }
}
/* how everybody in one car has come through: as in triage.js, but a car in one piece moves as a whole */
class CarToll extends Toll {
  constructor(e) { super({ S: e.c.S, cargo: { items: [] } }); this.e = e; this.cargo = e.load; this.seed = floor(Math.random() * 977); this.L = e.load.people.map((P, i) => ({ c: P.body, i, g: 0, dose: 0, H: [], out: false })); }
  step(t) {
    if (t - this.t < .018) return; const dt = min(.1, t - this.t), { c: w } = this.e; this.t = t; if (w.still) return; const V = w.S.v; for (const m of this.L) { const { c, H } = m, a = c.a; let x, y, z; if (c.on) [x, y, z] = c.v; else if (w.soft) { x = (V[a[0] * 3] + V[a[1] * 3] + V[a[2] * 3]) / 3; y = (V[a[0] * 3 + 1] + V[a[1] * 3 + 1] + V[a[2] * 3 + 1]) / 3; z = (V[a[0] * 3 + 2] + V[a[1] * 3 + 2] + V[a[2] * 3 + 2]) / 3; } else [x, y, z] = w.V;
      if (c.on !== m.out) { m.out = c.on; m.v0 = hypot(x - w.V[0], y - w.V[1], z - w.V[2]); /* seen from the car: a train that runs fast hurts nobody by that */ H.length = 0; } H.push([t, x, y, z]); while (H.length > 2 && H[1][0] < t - .08) H.shift(); const o = H[0], s = t - o[0]; if (s < .05) continue; const g = hypot(x - o[1], y - o[2], z - o[3]) / s / 9.81; m.g = max(m.g, g); if (g > 12) m.dose += (g - 12) * dt; }
  }
}
/* the ways out of all cars. Stations run through the whole train at even steps; x means that running measure everywhere outside this class */
class TrainWays extends Ways {
  constructor(o) { super({ craft: { id: 'train' }, J: o.crew[0].c.J, S: o.crew[0].c.S, cargo: null, world: o.world }); this.crew = o.crew; this.spec = { step: STEP, rad: 1.25, axis: 0, floor: 0, doors: [] }; }
  use(e) { this.e = e; this.J = e.c.J; this.S = e.c.S; this.cargo = e.rides ||= Object.assign(Object.create(Cargo.prototype), { S: e.c.S, v: new THREE.Vector3() }); if (!e.c.soft) e.c.spread(true); return e; }
  *scan() {
    const L = this.sta; for (const e of this.crew) {
      this.use(e); const { J, S } = this, X = S.x0, P = S.p, half = J.spec.len / 2, xs = e.load.people.map(q => q.body.x[0]), top = min(half - .7, max(...xs) + (e.load.isDoor.length ? 99 : 1.4)), end = max(-half + .7, min(...xs) - (e.load.isDoor.length ? 99 : 1.4)), y = J.spec.floorY, n0 = L.length, at = n => [P[n * 3], P[n * 3 + 1], P[n * 3 + 2]], near = x => { let b = 0; J.XS.forEach((q, i) => { if (abs(q - x) < abs(J.XS[b] - x)) b = i; }); return b; }; e.near = near; e.run = x => -(n0 * STEP) - (top - x); e.k0 = n0; const f = J.spec.floor;
      for (let x = top; x >= end - .01; x -= STEP) {
        const i = near(x), j = min(i, J.NR - 3), c = this.pin([x, y, 0], [J.N(j, f[0]), J.N(j, f[1]), J.N(j + 2, (f[0] + f[1]) >> 1)]), up = rot(c.q, [0, 1, 0]), fw = rot(c.q, [1, 0, 0]), rt = rot(c.q, [0, 0, 1]), R = J.ring[i], C = [0, 1, 2].map(k => c.p[k] + up[k] * 1.15), roof = at(R[0]), rest = X[R[0] * 3 + 1] - y;
        /* underfoot: the floor while the car stands, else whichever wall is lowest now */
        const k = -fw[1]; let s = [-fw[0] * k, -1 - fw[1] * k, -fw[2] * k]; const l = hypot(...s) || 1; s = s.map(q => q / l * 1.2); const u = clamp((.85 - up[1]) / .25), F = [0, 1, 2].map(q => lerp(c.p[q], C[q] + s[q], u)), rad = R.reduce((a, n) => { const q = at(n); return a + hypot(q[0] - C[0], q[1] - C[1], q[2] - C[2]); }, 0) / R.length, rad0 = R.reduce((a, n) => a + hypot(X[n * 3] - x, X[n * 3 + 1] - y - 1.15, X[n * 3 + 2]), 0) / R.length, room = u > .5 ? rest * clamp(rad / rad0) : hypot(roof[0] - F[0], roof[1] - F[1], roof[2] - F[2]);
        L.push({ x: e.run(x), pin: c, C, F, up, fw, rt, room, rest, i, e, bad: !F.every(Number.isFinite) || rad > rad0 * 1.7 || rad < rad0 * .5 || room < min(.85, rest * .62), sec: -1 }); if (L.length % 5 === 0) yield; this.use(e);
      }
      let sec = null; const own = []; for (let k = n0; k < L.length; k++) { const a = L[k - 1], b = L[k]; if (b.bad) { sec = null; continue; } const d = k > n0 && !a.bad ? hypot(b.F[0] - a.F[0], b.F[1] - a.F[1], b.F[2] - a.F[2]) : 99; if (!sec || d > STEP * 1.6 || abs(b.F[1] - a.F[1]) > STEP * .95) { sec = []; this.secs.push(sec); own.push(sec); } b.sec = this.secs.length - 1; sec.push(k); }
      yield; this.use(e); const D = new Map(); for (const c of e.load.isDoor) { const k = c.dx + '|' + c.sd; D.has(k) ? D.get(k).push(c) : D.set(k, [c]); } for (const leaves of D.values()) { this.gate(leaves); yield; this.use(e); }
      for (const q of own) { this.tears(q); if (!this.exits.some(x => x.sec === L[q[0]].sec && !x.why)) this.panes(q); yield; this.use(e); }
    }
  }
  /* a pair of sliding leaves: is the frame still its shape, does it still belong to this piece of the car, and is there room outside? */
  gate(leaves) {
    const { S, J, e: car } = this, X = S.x0, P = S.p, s = leaves[0].sd, dx = leaves[0].dx, y0 = J.spec.floorY, y1 = y0 + 1.9, ym = (y0 + y1) / 2, i = car.near(dx), R = J.ring, n = J.NA, pick = (r, y) => { let b = -1, e = 1e9; for (const o of r) { const z = X[o * 3 + 2] * s, q = abs(X[o * 3 + 1] - y); if (z > .4 && q < e) { e = q; b = o; } } return b; }, j = i + 1 < J.NR ? i + 1 : i - 1, a = [pick(R[i], y1), pick(R[i], y0), pick(R[j], ym)]; if (new Set(a).size < 3 || a.includes(-1)) return; void n;
    const z = this.skin(i, ym, s) * s, c = this.pin([dx, ym, z], a), k = this.station(car.run(dx)), st = this.sta[k], e = { kind: 'door', d: { x: car.run(dx), y0, y1, w: 1.3 }, side: s, k, sec: st.sec, c, i, car, leaves, open: false, forced: false, why: '', use: 0 }; this.exits.push(e); let err = 0, m = 0; for (const r of [i - 1, i, i + 1]) if (R[r]) for (const o of R[r]) { const y = X[o * 3 + 1], zz = X[o * 3 + 2] * s; if (zz < .3 || y < y0 - .3 || y > y1 + .3) continue; const v = rot(c.q, [X[o * 3] - dx, y - ym, X[o * 3 + 2] - z]); err += hypot(P[o * 3] - c.p[0] - v[0], P[o * 3 + 1] - c.p[1] - v[1], P[o * 3 + 2] - c.p[2] - v[2]); m++; } e.err = m ? err / m : 9;
    const sill = rot(c.q, [0, y0 - ym, 0]), S0 = e.sill = [0, 1, 2].map(q => c.p[q] + sill[q]), I = this.inside(e.d.x, z * .55, st.sec); e.gap = hypot(S0[0] - I[0], (S0[1] - I[1]) * .6, S0[2] - I[2]); const o = rot(c.q, [0, 0, s]), l = hypot(o[0], o[2]) || 1; e.out = [o[0] / l, o[2] / l]; e.tilt = o[1]; e.up = rot(c.q, [0, 1, 0])[1]; if (st.bad) e.why = 'crushed'; else if (e.err > (leaves.some(q => q.on) ? .5 : .26)) e.why = 'jammed'; else if (e.up < .55) { if (e.tilt < .5) e.why = 'on its side'; else e.top = true; } else if (e.gap > 1.2) e.why = 'torn away'; this.lead(e);
  }
  /* no door left: through a window, the hammer is behind the little glass */
  panes(q) {
    const L = this.sta, J = this.J, e0 = this.e, a = L[q[0]], b = L[q[q.length - 1]], y = J.spec.floorY + .95; for (const s of [1, -1]) { let best = null, c = 1e9; for (const w of e0.load.panes) { if (w.z * s < .5 || (w.w ?? 0) < .3) continue; const x = e0.run(w.x); if (x > a.x + .3 || x < b.x - .3) continue; const v = abs(x - (a.x + b.x) / 2) - (w.gone ? 3 : 0); if (v < c) { c = v; best = w; } } if (!best) continue;
      const k = this.station(e0.run(best.x)), t = L[k], l = hypot(t.rt[0], t.rt[2]) || 1, out = [t.rt[0] / l * s, t.rt[2] / l * s]; if (t.up[1] < .5) continue; const h = J.spec.half || 1.45, sill = [0, 1, 2].map(m => t.pin.p[m] + t.up[m] * (y - J.spec.floorY) + t.rt[m] * s * h), e = { kind: 'window', pane: best, car: e0, side: s, k, sec: t.sec, open: false, why: '', out, sill, up: t.up[1], top: true, use: 0 }; this.exits.push(e); this.lead(e); }
  }
  /* an open end of a broken car; a car's own end only counts once its wall is torn out */
  tears(q) {
    const L = this.sta, { S, J, e: car } = this; if (q.length < 2) return; const last = L.findLastIndex(t => t.e === car); for (const [k, m, o] of [[q[0], q[1], -1], [q[q.length - 1], q[q.length - 2], 1]]) { if (k === (o < 0 ? car.k0 : last)) { const w = J.walls.find(z => z.i === (o < 0 ? J.NR - 1 : 0) && z.T); let n = 0; if (w) for (const t of w.T) if (S.torn[t] & 7) n++; if (!w || n < 6) continue; } const A = L[k].F, B = L[m].F, l = hypot(A[0] - B[0], A[2] - B[2]) || 1, out = [(A[0] - B[0]) / l, (A[2] - B[2]) / l], e = { kind: 'tear', side: 0, k, car, sec: L[k].sec, open: false, why: '', out, sill: [A[0] + out[0] * .5, A[1], A[2] + out[1] * .5], up: L[k].up[1], use: 0 }; this.exits.push(e); this.lead(e); }
  }
  cut(sec) { this.use(this.sta[this.secs[sec][0]].e); const e = super.cut(sec); if (e) e.car = this.e; return e; }
  /* the other cars are in the way too */
  blocked(A, F, out, r) { const why = super.blocked(A, F, out, r); if (why) return why; for (const e of this.crew) { if (e === this.e) continue; const c = e.c, x = F[0] - c.c[0], z = F[2] - c.c[2]; if (abs(x * c.m[0] + z * c.m[6]) < c.J.spec.len / 2 + .3 && abs(x * c.m[2] + z * c.m[8]) < 1.7 && c.c[1] < F[1] + 4) return 'wreckage'; } return ''; }
}
class TrainEvac extends Evac {
  constructor(o) {
    const all = o.crew; super({ scene: o.scene, world: o.world, S: all[0].c.S, J: all[0].c.J, craft: { id: 'train', len: 60 }, cargo: null, toll: null, rescue: o.rescue }); this.crew = all; this.bits = o.bits; this.ways = new TrainWays({ crew: all, world: o.world });
    const face = new Map(), self = this; this.toll = { verdict: fires => all.flatMap(e => (e.toll || (e.toll = new CarToll(e))).verdict(fires).map(v => { const c = Object.create(v.c); c.real = v.c; c.e = e; c.x = [e.run ? e.run(v.c.x[0]) : 0, v.c.x[1], v.c.x[2]]; face.set(v.c, c); return { ...v, c, bad: v.x }; })) }; this.cargo = { people: all[0].load.people, ride: c => { if (c.e) { if (!c.e.c.soft) c.e.c.spread(true); c.e.load.ride(c.real); } } }; void self;
  }
  still(dt) { let v = 0; for (const e of this.crew) if (!e.c.still) v = max(v, hypot(...e.c.V)); this.quiet = v < .5 || this.t > 24 ? this.quiet + dt : 0; return this.quiet > 2.5; }
  rise(p, sec) { const L = p.P.parts, body = p.c.real; if (!body.on && !body.person.live) { p.c.e.load.ride(body); for (const q of L) if (q.up) p.c.e.load.ride(q); } p.c.e.load.walk = true; super.rise(p, sec); }
  leaf() { }
  /* a walking map round all the cars. Like the crews' own, with everything they have parked on it */
  grid() {
    const { w, R: M } = this, C = this.crew.flatMap(e => [e.c.c, ...e.load.people.filter(P => P.body.on && hypot(P.body.p[0] - M.x, P.body.p[2] - M.z) < 260).map(P => P.body.p)]) /* also those who left the train on its way */, pad = 40, x0 = min(M.x - 60, ...C.map(c => c[0] - pad)), x1 = max(M.x + 60, ...C.map(c => c[0] + pad)), z0 = min(M.z - 60, ...C.map(c => c[2] - pad)), z1 = max(M.z + 60, ...C.map(c => c[2] + pad)), g = this.G = new Grid(w, { x0, z0, x1, z1, cell: max(1.5, max(x1 - x0, z1 - z0) / 150), pad: .25 /* one can walk through a wood */, slope: .75, bit: true }), it = g.rest, W = M.wreck;
    g.rest = (function* () { yield* it; for (let i = 0; i < W.length; i += 2) { g.block(W[i], W[i + 1], 1.7); if (i % 400 === 398) yield; } for (const v of M.cars || []) if (v.end) g.block(v.end[0], v.end[1], 2.6); yield; seal(g, M); })();
  }
  step(dt, fires) { if (this.st === 'plan' && dt > 0) { this.t += dt; this.fires = this.ways.fires = fires; const t = performance.now(); while (performance.now() - t < 2) if (this.job.next().done) { this.st = 'go'; this.job = null; break; } return; } super.step(dt, fires); if (this.up && dt > 0) for (const e of this.exits) { if (!e.st || e.why) continue; if (e.leaves && (e.k1 ?? 0) < 1) { e.k1 = min(1, (e.k1 || 0) + dt / 1.1); slide(e, e.k1 * e.k1 * (3 - 2 * e.k1)); } if (e.pane && !e.broke) { e.broke = true; this.smash(e); } } }
  smash(e) { const w = e.pane, S = e.car.c.S; if (w.gone) return; w.gone = true; for (const t of w.t) S.torn[t] |= 8; S.topo = true; for (let i = 0; i < 40; i++) this.bits.add(GLASS, e.sill[0] + (Math.random() - .5) * 1.2, e.sill[1] + Math.random() * .7, e.sill[2] + (Math.random() - .5) * 1.2, e.out[0] * 2 + Math.random() - .5, 1 + Math.random() * 2, e.out[1] * 2 + Math.random() - .5, .03 + Math.random() * .06, 20); }
  hide(on) { super.hide(on); for (const e of this.crew) e.load.raw = on; }
  dispose() { for (const e of this.exits) if (e.leaves) slide(e, 0); for (const e of this.crew) { e.load.walk = e.load.raw = false; e.load.drawn = null; for (const P of e.load.people) for (const c of P.parts) c.sp = c.sq = null; e.toll = null; } super.dispose(); }
}
/* the leaves of one doorway, 0 shut .. 1 open */
function slide(e, k) { const L = e.car.load; for (const c of e.leaves) { if (c.on) continue; c.loc.add(L.v.set(c.door * k * .66 - (c.slid || 0), 0, 0).applyQuaternion(L.frame(c.a, L.S.x0).q.invert())); c.slid = c.door * k * .66; } L.shape = L.drawn = null; }

export class TrainRescue extends Rescue {
  constructor(o) { super({ scene: o.scene, world: o.world }); this.world = o.world; this.track = o.line; this.look = o.look; this.bits = o.bits; this.camera = o.camera; }
  watch(crew, t) { for (const e of crew) if (e.load.people.length) { if (e.toll?.S !== e.c.S) e.toll = new CarToll(e); e.toll.step(t); } }
  /* how it ended for everybody aboard, or how it stands: for the claim form */
  outcome(crew, fires) { const E = this.evac, L = E?.up ? E.people : crew.flatMap(e => { if (!e.load.people.length) return []; if (e.toll?.S !== e.c.S) e.toll = new CarToll(e); return e.toll.verdict(fires); }), c = h => L.filter(p => p.how === h).length; return { n: L.length, ok: c('ok'), hurt: c('hurt'), lost: c('lost') }; }
  start({ crew, fires, t }) {
    /* the middle of it: where most of the damage lies */
    const shown = crew.filter(e => e.on !== false), train = shown.filter(e => !e.c.thing), bent = train.filter(e => e.c.soft || e.c.free || e.c.shape), main = bent.length ? bent : train.slice(0, 1); /* whatever was on the crossing may lie half a mile back: help goes to the people */ let x = 0, z = 0, n = 0, y = 0; for (const e of main) { const w = 1 + min(9, e.c.S.tears / 60); x += e.c.c[0] * w; z += e.c.c[2] * w; y += e.c.c[1] * w; n += w; } x /= n; z /= n; y /= n; { let b = main[0], d = 1e9; for (const e of main) { const q = hypot(e.c.c[0] - x, e.c.c[2] - z); if (q < d) { d = q; b = e; } } if (d > 14) { x = b.c.c[0]; z = b.c.c[2]; y = b.c.c[1]; } } const cars = shown.filter(e => hypot(e.c.c[0] - x, e.c.c[2] - z) < 230);
    const q = this.track.near(x, y, z, undefined, {}); this.w = footing(this.world, this.track, this.look, abs(q.side) < 6 && q.up > -4, this.scene, !!this.world.sea && this.world.base(x, z) < -1.3); this.w.lens = this.camera; /* for the shape of the foam */ const wreck = [], D = [], o = [0, 0, 0]; for (const e of cars) { const S = e.c.S, k = max(1, floor(S.nn / 160)); for (let i = 0; i < S.nn; i += k) { e.c.node(i, o); if (Number.isFinite(o[0])) wreck.push(o[0], o[2]); } for (const c of e.load.items) if (c.on && !c.up && !c.person) wreck.push(c.p[0], c.p[2]); } for (let i = 0; i < wreck.length; i += 2) { const d = hypot(wreck[i] - x, wreck[i + 1] - z); if (d < 95) D.push(d); } D.sort((a, b) => a - b); const r = clamp(D[floor(D.length * .7)] || 12, 9, 48);
    const V = cars.flatMap(e => { if (!e.load.people.length) return []; if (e.toll?.S !== e.c.S) e.toll = new CarToll(e); if (!e.c.soft) e.c.spread(true); return e.toll.verdict(fires); }), need = { ok: 0, hurt: 0, lost: 0 }, survivors = []; for (const v of V) { need[v.how]++; const b = v.P.body; if (v.how !== 'ok' && b.on && hypot(b.p[0] - x, b.p[2] - z) < 70) survivors.push({ x: b.p[0], z: b.p[2], person: v.P }); } survivors.sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z));
    super.later({ x, z, r, fires, survivors, wreck, t, need, aboard: null }); /* everything the aircraft's rescue sets up for itself, then our own people */ const full = cars.filter(e => e.load.people.length); if (full.length) { this.evac = new TrainEvac({ crew: full, scene: this.scene, world: this.w, rescue: this, bits: this.bits }); this.care = new TrainCare(this, this.evac); this.boats = new Boats(this, this.evac); } this.shown = cars; this.eye = new TrainEye(this); return need;
  }
  /* the later parties are planned while the first is at work: two milliseconds a picture are enough */
  pump(ms) { super.pump(min(ms, 2)); }
  /* boats: the shared plan looks for a shore some way off and guesses when one is close, which in a mountain lake means a boat on dry land. So the
     place to start from is chosen here, open water with a free way to the wreck, and for the moment of that search the land is shown accordingly */
  *planSea() {
    const { w, x, z } = this, base = w.base, deep = (X, Z) => base(X, Z) < -1.9 && base(X + 8, Z) < -1.4 && base(X - 8, Z) < -1.4 && base(X, Z + 8) < -1.4 && base(X, Z - 8) < -1.4; let S = null, c = 1e9; for (let a = 0; a < 6.28; a += .2) for (let d = 84; d < 330; d += 12) { if (!deep(x + cos(a) * d, z + sin(a) * d)) continue; let v = abs(d - 170) * .02; for (let k = 20; k < d; k += 8) if (base(x + cos(a) * k, z + sin(a) * k) > -1.4) v += 1; if (v < c) { c = v; S = [a, d]; } }
    const it = super.planSea(); if (!S) { yield* it; return; } w.base = (X, Z) => { const d = hypot(X - x, Z - z), a = atan2(Z - z, X - x) - S[0]; return d > S[1] + 6 && abs(atan2(sin(a), cos(a))) < .1 ? 1 : -9; }; let q; try { q = it.next(); } finally { w.base = base; } if (!q.done) { yield; yield* it; }
  }
  /* only what a person can really be inside of: houses, platforms, the rock of a tunnel; not a post one is lying beside */
  wall(x, y, z) {
    const S = this.world.solids; if (!this.huts || this.hutsAt !== this.t0) { this.hutsAt = this.t0; this.huts = S.list.filter(q => q.hl > .7 && q.hw > .7 && hypot(q.x - this.x, q.z - this.z) < 320); } for (const q of this.huts) { const a = x - q.x, b = z - q.z; if (y > q.y0 && y < q.y1 && abs(a * q.c + b * q.s) < q.hl && abs(b * q.c - a * q.s) < q.hw) return true; } const L = this.track; if (!L.works.some(w => w.kind === 'tunnel')) return false; const n = L.near(x, y, z, undefined, this.wq ||= {}); return L.works.some(w => w.kind === 'tunnel' && n.s > w.s0 && n.s < w.s1) && abs(n.side) < 30 && n.up < 40 && (abs(n.side) > 2.6 || n.up > 5);
  }
  /* by road first: along the roads of this country, some way off, so that one sees them coming */
  starts() {
    const { x, z, r, w } = this, C = [], O = []; for (const q of this.track.land.roads) { const P = q.pts; for (let i = 0; i < P.length; i += 2) { const d = hypot(P[i][0] - x, P[i][1] - z); if (d > r + 90 && d < 620) C.push({ x: P[i][0], z: P[i][1], d: abs(d - r - 190), road: true }); } } C.sort((a, b) => a.d - b.d); for (let i = 0; i < C.length && O.length < 5; i++) if (!O.some(o => hypot(o.x - C[i].x, o.z - C[i].z) < 120)) O.push(C[i]); void w; return [...O, ...super.starts()];
  }
  tick(dt, t, fires) {
    this.people(dt, fires); let news = false; if (this.job && this.work(t - this.t0 > 5 ? 5 : 2) && this.active) { news = true; if (this.pg) seal(this.pg, this); this.fences(); } if (this.active) { this.step(dt, { fires }); this.pose(t); } return news;
  }
  /* the first thing they do is to take the fence down where they come through */
  fences() {
    const K = this.look?.K, S = this.world.solids; if (!K || !S.posts) return; const F = S.posts.filter(b => K.parts[b.part]?.tag === 'fence' && hypot(b.x - this.x, b.z - this.z) < this.r + 90); if (!F.length) return; const P = []; for (const v of this.cars) if (v.path) for (let i = 0; i < v.path.n; i += 2) P.push([v.path.X[i], v.path.Z[i], 2.6]); for (const m of this.men) for (const g of m.seg) if (g.path) for (let i = 0; i < g.path.n; i += 4) P.push([g.path.X[i], g.path.Z[i], 1.5]); if (this.evac?.spot) P.push([...this.evac.spot, 4]);
    for (const b of F) if (P.some(p => hypot(p[0] - b.x, p[1] - b.z) < p[2] + b.hl * .5)) this.look.off(b.part, [0, 0, 0]);
  }
}
void PI;
