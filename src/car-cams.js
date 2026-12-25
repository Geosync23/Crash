/* The cameras of the cars: the test hall and Downtown as the shared crew sees them (src/cams/studio.js explains the interface), and what
   main.js needs of the crew. The director Classic and the free camera's gestures are in main.js as before.

     const C = new CarCams({ G, W, rep, stage, controls, focus, street: () => street })
     C.run(rt, cut)      one picture; false: nothing to show            C.owns  the camera in use belongs to the crew       C.free  you are flying it
     C.set(id, view)     C.views(id)    C.view    C.setTrack(on)        C.restart()  a new run        C.slow, C.tag        C.eyes  whose eyes, or null
     C.tray(el, set)     fills the camera tray                          C.grip  the hand on a director's picture
   Subjects are the numbers of the cars in G.cars. */
import * as THREE from 'three';
import { Studio } from './cams/studio.js';
import { Places } from './cams/place.js';
import { Grip } from './cams/grip.js';
import { Tray } from './cams/tray.js';
import { wear, setHere } from './cams/wear.js';
import { forecast } from './cams/predict.js';
import { DIRECTORS } from './cams/list.js';
import { trail } from './cams/steady.js';
import { Pan } from './cams/pan.js';
const { abs, min, max, hypot, PI } = Math, unit = v => { const l = hypot(...v) || 1; return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const IDS = ['auto', 'orbit', 'place', 'chase', 'inside', 'ground', 'drone', 'over'];

class Host {
  constructor(x) { this.x = x; this.K = .45; this.doc = [58, 46, 36]; this.phone = [22, 16, 28]; this.hill = [44, 34]; this.brisk = 3; this.clear(); }
  clear() { this.hits = []; this.was = []; this.F = []; this.ft = -9; this.shape = new Map(); this.lead = undefined; }
  /* the hall has lamps hanging from its ceiling */
  get reach() { return this.town ? 1e9 : 20; }
  get ceil() { return this.town ? 1e9 : 9.4; }
  get town() { return this.x.G.town ? this.x.street() : null; }
  star() { const { G, rep } = this.x, L = G.cars, on = L.map((q, i) => [q, i]).filter(([q]) => q.hitAt >= 0 && (!rep.on || q.hitAt <= this.x.W.time)); if (on.length) return on.reduce((a, b) => b[0].peakG > a[0].peakG ? b : a)[1]; let b = 0; L.forEach((q, i) => { if (q.speed > L[b].speed) b = i; }); return b; }
  sent() { return false; }
  /* what a car looks like on the drawing board: how long, and three pairs of corners of its cabin that give it an axis each */
  form(q) { let s = this.shape.get(q); if (s) return s; const p = q.T.W.p, n = q.T.W.nn; let x0 = 9, x1 = -9, y1 = 0, w = 0; for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1]; if (y < 0) continue; x0 = min(x0, x); x1 = max(x1, x); y1 = max(y1, y); w = max(w, abs(p[i * 3 + 2])); } const c = q.T.cabin, mid = k => c.reduce((a, i) => a + p[i * 3 + k], 0) / c.length, M = [mid(0), mid(1), mid(2)], half = [0, 1, 2].map(k => [c.filter(i => p[i * 3 + k] > M[k] + .05), c.filter(i => p[i * 3 + k] < M[k] - .05)]); this.shape.set(q, s = { x0, x1, y1, w, c, M, half, p }); return s; }
  frame(q) { const f = this.form(q), P = this.x.W.p, of = L => { const o = [0, 0, 0]; for (const i of L) for (let k = 0; k < 3; k++) o[k] += P[(i + q.n0) * 3 + k] / L.length; return o; }, ax = k => { const [a, b] = f.half[k]; if (!a.length || !b.length) return null; const u = of(a), v = of(b); return [u[0] - v[0], u[1] - v[1], u[2] - v[2]]; }; const X0 = unit(ax(0) || [1, 0, 0]), z = ax(2) || cross(X0, [0, 1, 0]), d = dot(z, X0), Z = unit(z.map((v, k) => v - X0[k] * d)), Y = cross(Z, X0), c = of(f.c); return { x: X0, y: Y, z: Z, p: [0, 1, 2].map(k => c[k] - X0[k] * f.M[0] - Y[k] * f.M[1] - Z[k] * f.M[2]) }; }
  frameOf(i) { const q = this.x.G.cars[i]; return q ? this.frame(q) : null; }
  /* in a replay nothing has a speed: it is worked out from where things were a picture ago */
  tick() { const { G, rep, W } = this.x, t = W.time; G.cars.forEach((q, i) => { const c = q.centre(), w = this.was[i]; if (!w) this.was[i] = { c, t, v: q.vel() }; else { if (rep.on) { const d = t - w.t; if (abs(d) > 1e-5) w.v = abs(d) < .2 ? c.map((x, k) => (x - w.c[k]) / d) : [0, 0, 0]; } else { w.v = q.vel(); if (q.hitAt >= 0 && !this.hits.some(h => h.a === i)) this.hits.push({ t: q.hitAt, x: c[0], y: .6, z: c[2], e: min(20, q.speed * .6 + 5), a: i, b: -1 }); } w.c = c; w.t = t; } }); }
  at(i) { const q = this.x.G.cars[i], w = this.was[i]; if (!q || !w) return null; const f = this.form(q), F = this.frame(q), l = hypot(F.x[0], F.x[2]) || 1; return { id: i, x: w.c[0], y: w.c[1] - .1, z: w.c[2], vx: w.v[0], vy: w.v[1], vz: w.v[2], hx: F.x[0] / l, hz: F.x[2] / l, len: f.x1 - f.x0, high: f.y1, group: i }; }
  all() { return this.x.G.cars.map((q, i) => i).sort((a, b) => this.x.G.cars[b].speed - this.x.G.cars[a].speed); }
  boxes() { const { W } = this.x, L = W.statics.map(s => s.box), T = this.town; if (T) { for (const b of T.boxes()) L.push([b.x - b.a, 0, b.z - b.b, b.x + b.a, 40, b.z + b.b]); /* the elevated line and whatever else hangs over the street */ if (this.hung?.at !== T.at) { this.hung = []; this.hung.at = T.at; for (const q of T.land.solids.list) if (q.y0 > 1.5 && hypot(q.x - T.at[0], q.z - T.at[1]) < 90 + q.hl) for (let k = 0, n = max(1, Math.ceil(q.hl / 4)); k < n; k++) { const e = q.hl / n, u = -q.hl + e * (2 * k + 1), x = q.x + q.c * u, z = q.z + q.s * u, a = abs(q.c) * e + abs(q.s) * q.hw, b = abs(q.s) * e + abs(q.c) * q.hw; this.hung.push([x - a, q.y0, z - b, x + a, q.y1, z + b]); } } L.push(...this.hung); } return L; }
  next(sec) {
    const { G, W, rep } = this.x, t = W.time; if (rep.on) return this.hits.filter(h => h.t > t && h.t < t + sec).map(h => ({ ...h, t: h.t - t, speed: h.e * 2, mass: 700 }));
    if (abs(t - this.ft) > .1) { this.ft = t; const B = Object.fromEntries('id x y z vx vz ax az hx hz mass group'.split(' ').map(k => [k, []])); let n = 0; const put = (id, x, z, vx, vz, hx, hz, m) => { B.id[n] = id; B.x[n] = x; B.y[n] = .6; B.z[n] = z; B.vx[n] = vx; B.vz[n] = vz; B.ax[n] = B.az[n] = 0; B.hx[n] = hx; B.hz[n] = hz; B.mass[n] = m; B.group[n++] = id < 0 ? -9 : id; }; G.cars.forEach((q, i) => { const a = this.at(i); if (!a) return; const f = this.form(q), c = abs(a.hx), s = abs(a.hz); put(i, a.x, a.z, a.vx, a.vz, c * a.len / 2 + s * f.w, s * a.len / 2 + c * f.w, 1400); }); for (const b of this.boxes()) if (b[4] > .5 && b[1] < 1) put(-1, (b[0] + b[3]) / 2, (b[2] + b[5]) / 2, 0, 0, (b[3] - b[0]) / 2, (b[5] - b[2]) / 2, 9000); B.n = n; this.F = forecast(B, 4).map(q => ({ ...q, at: t + q.t, ...(q.a < 0 ? { a: q.b, b: q.a } : {}) })); /* whoever has hit one thing will not get to the next */ const met = new Set(); this.F = this.F.filter(q => { const no = met.has(q.a) || q.b >= 0 && met.has(q.b); met.add(q.a); if (q.b >= 0) met.add(q.b); return !no; }); }
    return this.F.filter(q => q.at > t && q.at - t < sec && q.speed > 2).map(q => ({ ...q, t: q.at - t }));
  }
  past(sec) { const t = this.x.W.time; return this.hits.filter(h => h.t <= t && h.t > t - sec); }
  ground() { return 0; }
  stand() { return true; }
  far(p) { return !this.town && hypot(p[0], p[2]) > 60; }
  inside(p, pad = .5, ahead = 0, group = -1) { const [x, y, z] = p; if (y < .15) return true; for (let i = 0; i < this.x.G.cars.length; i++) { if (i === group) continue; const a = this.at(i); if (!a) continue; const dx = x - a.x - a.vx * ahead, dz = z - a.z - a.vz * ahead, u = dx * a.hx + dz * a.hz, v = dz * a.hx - dx * a.hz; if (abs(u) < a.len / 2 + pad && abs(v) < 1 + pad && y < a.high + pad) return true; } for (const b of this.boxes()) if (x > b[0] - pad && x < b[3] + pad && z > b[2] - pad && z < b[5] + pad && y < b[4] + pad && y > b[1] - pad) return true; return false; }
  ray(a, b, group) { const hit = (B) => { let s = 0, e = .93; for (let k = 0; k < 3; k++) { const d = b[k] - a[k]; if (abs(d) < 1e-6) { if (a[k] < B[k] || a[k] > B[k + 3]) return false; continue; } let p = (B[k] - a[k]) / d, q = (B[k + 3] - a[k]) / d; if (p > q) [p, q] = [q, p]; s = max(s, p); e = min(e, q); } return s < e; }; let n = 0; for (const B of this.boxes()) if (B[3] - B[0] > .6 && hit(B)) return 1; this.x.G.cars.forEach((q, i) => { if (i === group) return; const c = this.at(i); if (c && hit([c.x - 1.3, 0, c.z - 1.3, c.x + 1.3, c.high * .9, c.z + 1.3])) n = .6; }); return n; }
  bolts(i) { const q = this.x.G.cars[i]; if (!q) return null; const f = this.form(q); return [{ p: [f.x1 * .2, f.y1 * .62, f.w + .3], look: [1, -.04, -.12], fov: 74 }, { p: [f.x0 * .55, f.y1 + .3, f.w * .3], look: [1, -.14, -.04], fov: 70 }, { p: [f.x1 + .12, .55, f.w * .4], look: [1, .03, 0], fov: 78 }, { p: [f.x0 - .15, .8, -f.w * .4], look: [-1, -.03, 0], fov: 76 }]; }
}

export class CarCams {
  constructor(x) { this.pan = new Pan();
    this.x = x; this.host = new Host(x); this.crew = new Studio(this.host); this.places = this.crew.places = new Places('cars'); this.slow = 0; this.tag = ''; this.eyes = null; this.v = new THREE.Vector3(); this.track = true; this.G = x.G; this.G.view = { auto: 0 }; this.aim = new THREE.Vector3();
    this.grip = new Grip(x.controls.domElement, { on: () => this.G.mode === 'run' && !this.free && this.G.cam !== 'place' && this.G.cam !== 'inside', key: () => this.G.cam + this.view(), K: () => .7 });
  }
  views(id) { return id === 'auto' ? DIRECTORS : id === 'chase' ? ['Standard', 'Close, low', 'High, far', 'Looking back'] : id === 'ground' ? ['Passer-by', 'In its path', 'From the back'] : id === 'inside' ? (this.G.cars[this.host.star()]?.T.dummies || []).map((_, i) => i ? 'Passenger' + (i > 1 ? ' ' + i : '') : 'Driver') : []; }
  view(id = this.G.cam) { return min(this.G.view[id] || 0, max(0, this.views(id).length - 1)); }
  get free() { const { G } = this; return G.cam === 'orbit' || G.cam === 'place' && this.places.setting; }
  get owns() { const { G } = this; return !this.free && !(G.cam === 'auto' && this.view('auto') === 0); }
  restart() { this.host.clear(); this.crew.cut(); this.crew.S = null; }
  setTrack(on) { this.track = on; this.pan.reset(); this.x.controls.enablePan = this.x.controls.screenSpacePanning = true; this.T?.show(); }
  /* the dummies' eyes: which car and who in it */
  whose(rt) { const { G } = this, id = G.cam; if (id === 'inside') return [this.host.star(), this.view()]; const n = Math.floor((this.sit = (this.sit || 0) + rt) / 5), L = G.cars.flatMap((q, i) => q.T.dummies.map((_, k) => [i, k])); return L[n * 3 % L.length] || [0, 0]; }
  run(rt, cut) {
    const { G, W, stage } = this.x, C = stage.camera; this.slow = 0; this.tag = ''; this.eyes = null; if (G.cam === 'inside' || G.cam === 'seat') { this.eyes = this.whose(rt); return true; }
    if (cut) this.crew.cut(); const q = this.crew.frame(G.cam, this.view(), { rt, real: G.real, now: W.time, speed: G.ts, aspect: C.aspect, look: null }); if (!q) return false; this.slow = q.slow; this.tag = q.tag; C.near = q.sharp || G.cam === 'place' ? .05 : .1; wear(C, q, this.v); return true;
  }
  /* the free camera: tracking keeps the cars in the middle, evenly */
  fly(rt, focus) { const t = this.x.controls.target, a = this.aim; if (a.distanceTo(focus) > 6 + rt * 110) { a.copy(focus); } /* farther than anything drives in one long picture: another car */ if (this.track) { const P = this.pan, o = P.off; if (P.on) o.add(P.a.copy(t).sub(P.end)); for (const k of ['x', 'y', 'z']) t[k] = trail(t[k], a[k] + o[k], focus[k] + o[k], 2, rt); P.a.copy(t); this.x.controls.update(); o.add(P.a.subVectors(t, P.a)); if (t.y < .1) { o.y += .1 - t.y; t.y = .1; } P.end.copy(t); P.on = true; } else this.x.controls.update(); a.copy(focus); }
  hold(rt) { const h = this.host, a = this.crew.subject, F = this.x.focus; const mine = this.owns && !this.eyes; this.grip.after(this.x.stage.camera, rt, { id: mine ? a : -1, cut: mine && this.crew.out.cut, eye: !mine && this.G.cam === 'auto' && this.G.look ? this.G.look.toArray() : null, hull: p => p[1] > h.ceil, at: i => { if (i < 0) return [F.x, F.y, F.z]; const q = h.at(i); return q && [q.x, q.y, q.z]; }, inside: !!this.eyes || !!this.crew.out.q && this.G.cam === 'wreck', frame: i => { const f = h.frameOf(this.eyes?.[0] ?? max(0, i)); return f && new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.v.set(...f.x), new THREE.Vector3(...f.y), new THREE.Vector3(...f.z))).toArray(); }, ground: () => 0, solid: p => h.inside(p, .3) }); }
  tray(el, set) { this.T = new Tray(el, { ids: IDS, views: id => this.views(id), get: () => ({ cam: this.G.cam, view: this.view(), track: this.track }), set, track: () => this.setTrack(!this.track), places: this.places, setHere: () => setHere(this.x.stage.camera, this.places, this.host, this.host.star(), this.v), placing: () => set('place'), vehicle: 'vehicle' }); return this.T; }
}
