/* The survivors are looked after, and in the end they are fetched. A medic goes round among them with blankets, an officer keeps an eye on them, and
   some minutes after the call minibuses roll up beside the gathering place (gather.js), one for every thirteen people. They queue at the door, are
   counted, climb in one after the other, the doors close, and off they go the way the bus came. Where there is no road, lorries do it. Ambulances
   leave when they are full and come back empty while there is anybody left to carry; after the last one they stay away.
     yield* busParty(P)             the third turnout (rescue-late.js): where the buses stop, who drives them
     const F = new Fetch(rescue)    everybody else, live;  F.step(dt, s)   F.due -> are there people still waiting for a bus?   F.news(s)
   Planning asks for patience by yielding 'wait' (rescue.js, pump). */
import { Path } from './rescue-route.js';
import { VEH } from './rescue-models.js';
const { hypot, min, max, abs, floor, ceil, sin, cos, atan2, PI } = Math, SEATS = 13, turnTo = (a, h, d) => { const e = atan2(sin(h - a), cos(h - a)); return a + max(-d, min(d, e)); };
/* the place, once the survivors know it themselves */
const spotOf = M => { const E = M.evac; return E?.up && E.gather ? E.gather.place : null; };
export function* busParty(P) {
  const { M, grid: g, S } = P; while (!spotOf(M)) { const E = M.evac; if (!E || E.st === 'gone' || M.sea || E.up && !E.gather || (M.s ?? 0) > 100) return; yield 'wait'; }
  const E = M.evac, G = E.gather, [x, z] = G.place, n = E.people.filter(p => p.how === 'ok' || p.state === 'unconscious').length; if (!n) return; /* some may come round yet */ const N = min(P.size > 1 ? 7 : 6, ceil(n / SEATS)), type = S.road || M.from?.road || M.from?.station ? 'minibus' : 'lorry', H = VEH[type], all = P.all.filter(c => c.end).map(c => c.end), used = G.slots.slice(0, E.people.length); yield;
  const tp = min(1e9, ...M.late.map(q => q.tp ?? 1e9)), T0 = max(150, tp < 1e9 ? tp + 12 : 0); let k = 0; const spots = [];
  for (const back of [0, 14, 28]) { if (spots.length >= N * 3) break; const C = []; for (let r = 7 + back; r < 23 + back; r += 1.6) for (let a = 0; a < 6.28; a += 2.2 / r) { const X = x + cos(a) * r, Z = z + sin(a) * r; if (!g.free(X, Z)) continue; const o = G.beyond(X, Z); if (o < 3.4) continue; let d = 99; for (const q of used) d = min(d, hypot(q[0] - X, q[1] - Z)); if (d < 3.6 || all.some(e => hypot(e[0] - X, e[1] - Z) < 6)) continue; C.push([d + abs(o - 9) * .15 + hypot(X - S.x, Z - S.z) * .02, X, Z]); } C.sort((a, b) => a[0] - b[0]); spots.push(...C); yield; }
  for (const c of spots) {
    if (k >= N || P.tries > 26) break; if (all.some(e => hypot(e[0] - c[1], e[1] - c[2]) < 6.4)) continue; P.tries = (P.tries || 0) + 1; const R = yield* g.routing(S.x, S.z, c[1], c[2]); if (!R || R.length < 2 || hypot(R.at(-1)[0] - c[1], R.at(-1)[1] - c[2]) > g.c * 1.6) continue; const v = yield* P.drive(type, R, T0 - 25 + k * 9, { at: T0 + k * 9 }); if (!v) continue; const [X, Z, h] = v.end; let near = 9; for (const q of used) near = min(near, hypot(q[0] - X, q[1] - Z)); if (near < 1.5) { P.cars.pop(); continue; }
    g.block(X, Z, 3.4); P.shut(P.pg, X, Z, h, H); all.push(v.end); v.bus = k++; v.side = (x - X) * -sin(h) + (z - Z) * cos(h) > 0 ? 1 : -1; const a = P.door(v, 1), m = P.man('bus', [{ t0: v.path.t1 + 1.6, t1: 1e9, live: { x: a[0], z: a[1], h, sp: 0, d: 0, mode: 'idle' } }]); m.live = m.seg[0].live; m.board = true; v.driver = m; v.in = v.path; yield;
  }
  P.buses = P.cars.slice(); P.base0 = S;
}
/* back to the road: on ahead a little, round, and away */
function* wayOut(R, g, v) {
  const S = R.late[0]?.S || R.from, [x, z, h] = v.end, H = VEH[v.type]; let b = null; for (const d of [6, 3.5]) for (const a of b ? [] : [0, .35, -.35, .7, -.7, 1, -1]) { const p = [x + cos(h) * (H.len / 2 + .5) + cos(h + a) * d, z + sin(h) * (H.len / 2 + .5) + sin(h + a) * d]; if (g.free(...p)) { b = p; break; } } if (!S) return null; if (!b) return backOut(R, v); const old = []; for (let u = 0; u < H.len + 3; u += 1.5) { const X = x - cos(h) * u, Z = z - sin(h) * u, k = g.k(X, Z); if (k >= 0) { old.push([k, g.b[k]]); g.b[k] = 1; } } let r; try { r = yield* g.routing(...b, S.x, S.z); } finally { for (const [k, q] of old) g.b[k] = q; } if (!r || r.length < 2) return backOut(R, v); const w = R.w; return new Path([[x, z], [x + cos(h) * 3, z + sin(h) * 3], ...r], { t0: 0, vmax: (a, c) => w.kind(a, c) === 1 ? 24 : 12, acc: 2, dec: 2.6, lat: 3, round: 9, v0: 0 });
}
/* boxed in at the front: the whole way back in reverse, if nobody has parked behind */
function backOut(R, v) { const P = v.path; if (v.away || !P.X) return null; const L = []; for (let i = P.n - 1; i >= 0; i -= 6) L.push([P.X[i], P.Z[i]]); const M = [...R.cars, ...R.late.flatMap(q => q.cars || [])].filter(c => c !== v && c.end && !c.gone_ && !c.away); for (const p of L.slice(0, 30)) for (const c of M) { const X = p[0] - c.end[0], Z = p[1] - c.end[1], a = cos(c.end[2]), b = sin(c.end[2]), H = VEH[c.type]; if (abs(X * a + Z * b) < H.len / 2 + (v.tight ? .2 : .9) && abs(Z * a - X * b) < H.wid / 2 + (v.tight ? .95 : 1.2)) return null; } if (L.length < 3) return null; const q = new Path(L, { t0: 0, vmax: () => 4.2, acc: 1.2, dec: 2, lat: 2.2, round: 6, v0: 0 }); q.rev = true; return q; }
export class Fetch {
  constructor(R) { this.R = R; this.B = null; this.got = 0; this.capes = null; this.job = null; this.jobs = []; this.amb = new Map(); this.at = null; }
  get due() { const P = this.R.late[2]; return !!this.R.evac?.up && !!P?.up && P.buses?.some(v => !v.left); }
  step(dt, s) {
    const { R } = this, E = R.evac; if (!E?.up || !(dt > 0) || R.sea) return; this.s = s; const t = performance.now(); if (this.job) while (performance.now() - t < 1.5) if (this.job.next().done) { this.job = this.jobs.shift() || null; break; }
    if (E.gather) this.helpers(dt, s); this.ambulances(dt, s); this.walkers(dt); const P = R.late[2]; if (P?.up && P.buses?.length && s >= P.first - .1) { for (const v of P.buses) this.bus(P, v, dt, s); this.again(P, dt, s); }
  }
  /* more people than seats: the first one back comes again */
  again(P, dt, s) { if ((this.ck = (this.ck || 0) - dt) > 0 || !P.buses.some(v => v.left && !v.stay)) return; this.ck = 2; const n = this.R.evac.people.filter(p => p.st === 'there' && p.how === 'ok').length; let seats = 0; for (const v of P.buses) if (!v.left && !v.away) seats += SEATS - (v.load?.n || 0) - (v.load?.L.length || 0); if (n <= seats) return; const v = P.buses.find(q => q.left && !q.stay && s > q.path.t1 + 6); if (!v || !v.in || !this.leave(v, s, v.in)) return; v.left = v.away = v.gone_ = false; v.load = null; const m = v.driver, a = P.door(v, 1); if (m) { m.gone_ = false; m.to = null; Object.assign(m.live, { x: a[0], z: a[1], h: v.end[2], sp: 0, mode: 'idle' }); m.seg[0].t0 = v.path.t1 + 1.6; } }
  plan(v, g) { if (v.outJob) return; v.outJob = true; const self = this, it = (function* () { v.out = (yield* wayOut(self.R, g, v)) || null; v.ready = true; })(); this.job ? this.jobs.push(it) : this.job = it; }
  /* is the way clear of whoever is still driving about? */
  leave(v, s, path) { const o = { cars: [...this.R.cars, ...this.R.late.flatMap(P => P.cars || [])].filter(c => c !== v && c.path && !c.gone_ && c.path.t1 > s), from: { station: true } }; path.shift(s - path.t0); if (this.R.constructor.prototype.clash.call(o, { type: v.type, path })) return false; v.path = path; return true; }
  // ---- somebody on foot who is told where to go --------------------------------------------------------------------------------------------
  go(m, x, z, dt, v = 1.5) {
    const L = m.live, G = this.R.pg; if (!m.to || hypot(m.to[0] - x, m.to[1] - z) > 1.2) { m.to = [x, z]; m.way = hypot(L.x - x, L.z - z) > 3 && G?.route(L.x, L.z, x, z) || []; m.wi = 0; } let t = [x, z]; while (m.wi < m.way.length - 1 && hypot(m.way[m.wi][0] - L.x, m.way[m.wi][1] - L.z) < .5) m.wi++; if (m.wi < m.way.length - 1) t = m.way[m.wi]; const dx = t[0] - L.x, dz = t[1] - L.z, l = hypot(dx, dz), far = hypot(x - L.x, z - L.z); if (far < .12) { L.sp = 0; return true; } const k = min(1, v * dt / (l || 1)); L.x += dx * k; L.z += dz * k; L.sp = v; L.d += l * k; L.h = turnTo(L.h, atan2(dz, dx), 6 * dt); L.y = undefined; this.mode(m, 'walk'); return false;
  }
  mode(m, k) { const L = m.live; if (L.mode !== k) { L.mode = k; m.seg[0].t0 = min(this.s - .01, this.s); } }
  helpers(dt, s) {
    const { R } = this, E = R.evac, P = E.people, L = R.late[0]?.helpers || []; const here = P.filter(p => p.st === 'there' && !p.grp); if (this.capes === null) this.capes = (E.capes || []).slice();
    for (const m of L) {
      if (s < m.seg[0].t0 && !m.awake) continue; m.awake = true; const [x, z] = E.gather.place, a = m.live; if (!here.length) { if (!m.idle) { m.idle = true; const q = R.stand?.(a.x, a.z, 3) || [a.x, a.z]; m.rest = q; } if (this.go(m, ...m.rest, dt)) this.mode(m, 'idle'); continue; } m.idle = false;
      if (m.role === 'police') { const c = here.reduce((o, p) => [o[0] + p.x / here.length, o[1] + p.z / here.length], [0, 0]), d = atan2(R.z - c[1], R.x - c[0]), r = 2.2 + Math.sqrt(here.length) * .75; m.goal ||= [c[0] + cos(d) * r, c[1] + sin(d) * r]; if (hypot(m.goal[0] - c[0], m.goal[1] - c[1]) > r + 5) m.goal = null; else if (this.go(m, ...m.goal, dt, 1.7)) { a.h = turnTo(a.h, atan2(c[1] - a.z, c[0] - a.x), 3 * dt); this.mode(m, floor(s / 9) % 3 ? 'guard' : 'talk'); } continue; }
      /* the medic: from one to the next, those who are not well first */ let p = m.p; if (!p || p.st !== 'there') { m.p = p = null; let c = 1e9; for (const q of here) { const v = hypot(q.x - a.x, q.z - a.z) + (q.seen_ || 0) * 30 - (q.state === 'dazed' && !q.seen_ ? 14 : 0); if (v < c) { c = v; p = q; } } m.p = p; m.u = 0; if (!p) continue; }
      const f = [p.x + cos(p.h) * .85, p.z + sin(p.h) * .85]; if (!m.u && !this.go(m, ...f, dt, 1.4)) { m.slow = (m.slow || 0) + dt; if (m.slow > 14) { p.seen_ = (p.seen_ || 0) + 1; m.p = null; m.slow = 0; } continue; } m.slow = 0; m.u += dt; a.h = turnTo(a.h, atan2(p.z - a.z, p.x - a.x), 5 * dt); this.mode(m, p.mode === 'sitdown' ? 'kneel' : 'talk'); if (m.u > 2.2 && p.cape === undefined && this.capes.length && (p.state === 'dazed' || p.i % 3 === 0)) p.cape = this.capes.pop(); if (m.u > 6) { p.seen_ = (p.seen_ || 0) + 1; m.p = null; }
    }
  }
  // ---- a bus and its people --------------------------------------------------------------------------------------------------------------------
  door(v, out = 0) { const [a, b] = VEH[v.type].entry, [x, z, h] = v.end, A = a - (b ? 0 : out), B = (b + (b ? out : 0)) * v.side; return [x + cos(h) * A - sin(h) * B, z + sin(h) * A + cos(h) * B]; }
  bus(P, v, dt, s) {
    const { R } = this, E = R.evac, H = VEH[v.type], b = v.load ||= { st: 'come', L: [], n: 0, open: 0, t: 0 }; b.t += dt; b.open = max(0, min(1, b.open + (b.st === 'load' ? 1.2 : -1.2) * dt)); this.flap(P, v, b.open); const m = v.driver, a = m?.live;
    if (b.st === 'come') { if (s < v.path.t1 + 2) return; this.plan(v, P.grid); b.st = 'load'; b.t = 0; return; }
    if (b.st === 'load') {
      const D = this.door(v), [x, z, h] = v.end, by = this.door(v, 1.15), side = H.entry[1] ? 1.25 : 1.5; if (m) { const q = H.entry[1] ? [by[0] + cos(h) * side, by[1] + sin(h) * side] : [by[0] - sin(h) * side, by[1] + cos(h) * side]; if (this.go(m, ...q, dt, 1.6)) { a.h = turnTo(a.h, atan2(by[1] - a.z, by[0] - a.x) , 4 * dt); this.mode(m, 'write'); } }
      if (b.t < 2.5) return; const wait = E.people.filter(p => p.st === 'there' && p.how === 'ok' && !p.grp && !p.bus), last = P.buses.filter(q => !q.load || q.load.st === 'come' || q.load.st === 'load').at(-1) === v;
      /* three or four at a time come over and stand in line */ if (b.L.length + b.n < SEATS + (last ? 2 : 0) && b.L.length < 5 && (b.next = (b.next ?? 0) - dt) < 0 && wait.length) { b.next = .8; let p = null, c = 1e9; for (const q of wait) { const d = hypot(q.x - by[0], q.z - by[1]) + (q.rank ? 60 : 0) + (q.seen_ ? 0 : 1); if (d < c) { c = d; p = q; } } p.bus = v; p.st = 'bus'; p.way = E.G.route(p.x, p.z, ...this.door(v, 1.2)) || []; p.wi = 1; p.run = 1.25 + (p.i % 5) * .05; p.look = null; E.blend(p, .5); p.mode = 'walk'; p.up_ = 0; b.L.push(p); }
      let q0 = 0; for (const p of b.L) {
        if (p.up_ > 0) { /* on the step, and in */ p.up_ += dt; const u = min(1, p.up_ / .9), i = this.door(v, -.75), o = this.door(v, .35); p.x = o[0] + (i[0] - o[0]) * u; p.z = o[1] + (i[1] - o[1]) * u; p.y = E.w.height(o[0], o[1]) + (H.step_ || .55) * min(1, u * 1.6); p.sp = 1; p.h = turnTo(p.h, atan2(i[1] - o[1], i[0] - o[0]), 8 * dt); if (u >= 1) { p.done_ = true; } continue; }
        const k = q0++, w = this.door(v, .35 + k * .78), first = k === 0; let t = w; const near = hypot(w[0] - p.x, w[1] - p.z); if (near > 3.4 && p.wi < p.way.length - 1) { t = p.way[p.wi]; if (hypot(t[0] - p.x, t[1] - p.z) < .6) p.wi++; } const dx = t[0] - p.x, dz = t[1] - p.z, l = hypot(dx, dz); if (near > .1) { const v0 = min(l, p.run * dt * (near < 1 ? .7 : 1)); p.x += dx / l * v0; p.z += dz / l * v0; p.sp = v0 / dt; if (p.sp > .3) p.h = turnTo(p.h, atan2(dz, dx), 6 * dt); } else { p.sp = 0; const f = this.door(v, -1); p.h = turnTo(p.h, atan2(f[1] - p.z, f[0] - p.x), 5 * dt); } p.y = E.w.height(p.x, p.z);
        if (first && near < .22 && !b.L.some(o => o.up_ > 0) && b.t - (b.last ?? -9) > 1.15 && b.open >= 1) { b.last = b.t; p.up_ = .01; }
      }
      for (const p of b.L) if (p.done_) { p.st = 'gone'; if (p.cape !== undefined) { E.K?.hide(p.cape); p.cape = undefined; } R.care.gone(p); if (p.bones) for (const i of p.bones) E.K.hide(i); b.n++; this.got++; } b.L = b.L.filter(p => p.st === 'bus');
      const more = E.people.some(p => (p.st === 'in' || p.st === 'out' || p.st === 'duty' || p.st === 'seat' && !p.trapped && p.e || p.grp) && p.how === 'ok'); if (!b.L.length && (b.n >= SEATS || !wait.length && (b.n > 0 && !more || !more && b.t > 6 || b.t > 50))) { b.st = 'shut'; b.t = 0; b.D = D; void x; void z; } return;
    }
    if (b.st === 'shut') { /* the driver walks round to the front, gets in, and waits for a gap */ if (m && !m.gone_) { const c = R.constructor.prototype.door.call(P, v, 0); if (this.go(m, ...c, dt, 1.7) || b.t > 12) { m.gone_ = true; m.seg[0].t0 = 1e9; } return; } if (!v.ready || b.t < 3 || (b.try_ = (b.try_ || 0) - dt) > 0) return; b.try_ = 1.5; if (!v.out) { /* parked in: once more when the others have gone */ if (b.t > 60) { b.st = 'stay'; v.left = v.stay = true; } else if (b.t > (b.again || 4)) { b.again = b.t + 7; v.tight = b.t > 18; v.outJob = v.ready = false; this.plan(v, P.grid); } return; } if (b.t < 40 && !this.leave(v, s, v.out)) return; if (v.path !== v.out) { v.out.shift(s - v.out.t0); v.path = v.out; } b.st = 'away'; v.away = true; return; }
    if (b.st === 'away' && s > v.path.t1) { v.left = v.gone_ = true; b.st = 'gone'; }
  }
  flap(P, v, u) { const K = P.K, e = v.flap?.[v.side > 0 ? 0 : 1]; if (!K || e === undefined || v.q === undefined) return; v.openU = u; }
  /* hurt, but they came out on their own feet beside a stretcher (the trains): to the nearest ambulance that is there, and in at the back */
  walkers(dt) {
    const E = this.R.evac, C = this.R.care, L = this.lame = E.people.filter(p => p.how === 'hurt' && (p.st === 'there' && !p.grp || p.st === 'bus' && p.lame_ || p.helped && (p.st === 'seat' || p.st === 'in' || p.st === 'out'))); if (!L.length || !C?.teams) return; const here = [...this.amb].filter(([v, a]) => a.st === 'here' && (v.cargo_ || 0) < (a.miss > 1 ? 12 : 8)).map(([v]) => v), back = v => [v.end[0] - cos(v.end[2]) * 3.9, v.end[1] - sin(v.end[2]) * 3.9];
    for (const p of L) {
      if (p.st !== 'there' && p.st !== 'bus') continue; if (!p.amb_ || !here.includes(p.amb_)) { let b = null, c = 1e9; for (const v of here) { const q = back(v), d = hypot(q[0] - p.x, q[1] - p.z) + (v.cargo_ || 0) * 6; if (d < c) { c = d; b = v; } } if (!b) { p.sp = 0; p.amb_ = null; continue; } p.amb_ = b; p.way = E.G.route(p.x, p.z, ...back(b)) || []; p.wi = 1; if (p.st === 'there') { p.st = 'bus'; p.lame_ = true; E.blend(p, .6); p.mode = 'walk'; } }
      const T = back(p.amb_); let t = T; while (p.wi < p.way.length - 1 && hypot(p.way[p.wi][0] - p.x, p.way[p.wi][1] - p.z) < .6) p.wi++; if (p.wi < p.way.length - 1) t = p.way[p.wi]; const dx = t[0] - p.x, dz = t[1] - p.z, l = hypot(dx, dz), v = min(l, .95 * dt); if (hypot(T[0] - p.x, T[1] - p.z) < .35) { p.st = 'gone'; if (p.cape !== undefined) { E.K?.hide(p.cape); p.cape = undefined; } C.gone(p); if (p.bones) for (const i of p.bones) E.K.hide(i); p.amb_.cargo_ = (p.amb_.cargo_ || 0) + 1; continue; } if (l > .01) { p.x += dx / l * v; p.z += dz / l * v; p.h = turnTo(p.h, atan2(dz, dx), 5 * dt); } p.sp = .95; p.y = E.w.height(p.x, p.z);
    }
  }
  // ---- ambulances --------------------------------------------------------------------------------------------------------------------------------
  ambulances(dt, s) {
    const { R } = this, C = R.care; if (!C?.teams?.length || !C.list) return; for (const v of new Set(C.teams.map(q => q.v0))) {
      if (!v?.end) continue; let a = this.amb.get(v); if (!a) this.amb.set(v, a = { n: 0, st: 'here', in: v.path }); const T = C.teams.filter(q => q.v0 === v), P = R.cars.includes(v) ? R : R.late[0]; a.n = v.cargo_ || 0;
      if (a.st === 'here') { if (a.n < 1) continue; const none = !C.list.some(p => p.st === 'down' && !(p.skip > 1e8)) && !(this.lame?.length), idle = T.every(q => q.st === 'idle'), full = a.n >= 3; if (!(none && idle || full && !T.some(q => q.st === 'load'))) continue; this.plan(v, P.grid || R.grid); if (v.ready && !v.out && s > (a.again || 0)) { /* parked in: try again later */ if (a.again) v.outJob = v.ready = false; a.again = s + 7; a.miss = (a.miss || 0) + 1; v.tight = a.miss > 2; } if (!v.ready || !v.out || (a.wait = (a.wait || 0) - dt) > 0) continue; a.wait = 1.2; a.last = none && idle; if (!this.leave(v, s, v.out)) continue; v.busy_ = true; v.cargo_ = 0; a.st = 'off'; if (a.last) for (const q of T) { q.st = 'done'; for (const m of q.men) m.seg[1].t1 = m.seg[0].t0 = 1e9; for (const k in q.b) q.kit.hide(q.b[k]); } continue; }
      if (a.st === 'off' && s > v.path.t1) { if (a.last) { a.st = 'gone'; v.left = v.gone_ = true; continue; } a.st = 'away'; a.t = s + 14; v.left = true; continue; }
      if (a.st === 'away' && s > a.t) { if (!this.leave(v, s, a.in)) { a.t = s + 2; if ((a.try_ = (a.try_ || 0) + 1) < 8) continue; v.path = a.in; } a.try_ = 0; v.left = false; a.st = 'back'; }
      if (a.st === 'back' && s > v.path.t1 + 1) { a.st = 'here'; v.busy_ = false; }
    }
  }
  news(s) { const P = this.R.late[2]; if (!P?.buses?.length) return ''; const v = P.buses.find(q => q.load && (q.load.st === 'load' || q.load.st === 'shut')); void s; if (v) return `Boarding: ${this.got} counted, some of them twice`; return this.got && !this.due ? 'The survivors have been driven off. The rest is paperwork' : ''; }
}
