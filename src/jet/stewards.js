/* Who opens the doors, and in what order people leave (part of evac.js). A door, and the slide that comes with it, only opens because somebody who
   is able stands there and opens it: first the cabin crew from their jump seats, else a pilot, else after a good while a passenger who happens to
   sit next to it, and then not at every door. Where nobody is able, door and slide stay shut. The crew stand beside their door and wave the others
   out; pilots come from the flight deck when the cabin is nearly empty, and the crew leave last. In a small cabin with no room to stand aside, the
   one who opened the door waits just outside it instead. Also the doors of the furniture: a pan folds up, the flight deck door swings open.
     const D = new Duty(evac);  D.assign()  once the ways out are known, before people are shared out;  D.step(dt)
     D.opened(e)   somebody has opened it;   D.holds(p)   not their turn yet;   D.guides(p, dt)   is waiting outside for the others */
import { rot } from './ways-out.js';
const { hypot, abs, min, max, atan2, cos, sin, PI } = Math, R = Math.random, rr = (a, b) => a + (b - a) * R(), FAR = [0, -9e3, 0];
export const rank = c => c.who === 'Cabin crew' ? 2 : c.who === 'Pilot' ? 1 : 0;
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export class Duty {
  constructor(E) { this.E = E; this.L = []; this.t = 0; this.chk = 0; this.swing = []; this.big = E.ways.spec.crew === 'inside'; }
  able(p) { return p.how === 'ok' && p.st === 'seat' && !p.trapped && p.sec >= 0 && !p.loose; }
  dizzy(p) { const m = p.m; return m ? max(0, min(25, (m.dazed || 0) - this.E.toll.now)) : 0; }
  assign() {
    const { E, big } = this, P = E.people, fit = P.filter(p => this.able(p)), crew = fit.filter(p => p.rank), free = e => e.d && !e.why && !e.st && !e.by, X = E.exits; let D = X.filter(e => free(e) && e.kind === 'door'); const give = (p, e, wait) => { e.by = p; if (!p.jobs) { p.jobs = []; this.L.push(p); p.st = 'duty'; p.phase = 'sit'; p.clock = wait + this.dizzy(p); p.e = null; } p.jobs.push(e); };
    /* almost nobody left who could: nothing opens from the inside */ if (big && P.length > 20 && fit.length < 4 && !crew.length) { for (const e of X) if (free(e)) e.why = 'shut'; return; }
    for (const r of [2, 1]) { const C = crew.filter(p => p.rank === r).concat(r === 2 ? this.L.filter(p => p.rank === 2 && p.phase === 'wave') : []); for (let n = 0; n < 12; n++) { let b = null, c = 1e9; for (const e of D) if (!e.by) for (const p of C) { if (p.sec !== e.sec || (p.jobs?.length || 0) > 1) continue; const d = abs(p.cx - e.d.x); if (d > (r === 2 ? big ? 4.5 : 3 : 5)) continue; const v = d + (p.cz * e.side < -.1 ? .8 : 0) + (p.jobs?.length || 0) * 5; if (v < c) { c = v; b = [p, e]; } } if (!b) break; give(...b, r === 2 ? rr(.5, 1.5) : big ? rr(7, 11) : rr(1.5, 3.5)); if (b[0].phase === 'wave') { b[0].phase = 'go'; b[0].pts = null; } } }
    const led = this.L.some(p => p.rank === 2) || crew.some(p => p.rank === 2); D = D.filter(e => !e.by).sort(() => R() - .5);
    for (const e of D) { const other = X.some(o => o !== e && o.sec === e.sec && !o.why && (o.by || o.kind === 'tear')), p = this.beside(e, big ? 3.4 : 2.6); if (p && (!other || R() < .5)) give(p, e, rr(15, 25)); else e.why = 'shut'; }
    /* over the wing it is always the people in that row; with a crew shouting it goes faster */
    for (const e of X) if (free(e) && e.kind === 'wing') { const p = this.beside(e, 1.5, true); if (!p || !led && R() < .4) { e.why = 'shut'; continue; } e.by = p; e.go = E.now + (led ? rr(3.5, 8) : rr(15, 25)) + this.dizzy(p); }
  }
  beside(e, d, wing) { let b = null, c = 1e9; for (const p of this.E.people) { if (!this.able(p) || p.rank || p.sec !== e.sec) continue; const l = abs(p.cx - e.d.x), v = l + (p.cz * e.side < 0 ? 1 : 0) - (wing ? abs(p.cz) * .4 : 0); if (l < d && v < c) { c = v; b = p; } } return b; }
  opened(e) { return e.kind !== 'door' && e.kind !== 'wing' || e.go !== undefined && this.E.now >= e.go; }
  /* where they stand while the others go past */
  post(e, p) { const x = e.d.x, s = e.side, toward = p.cx > x ? 1 : -1; return p.rank === 2 && this.big ? [x + toward * (x > 0 ? .6 : .42), s * (x > 0 ? 1.12 : .98)] : [x + toward * .12, s * .12]; }
  holds(p) { const { E } = this; if (E.now > 150) return false; if (!p.rank) return false; if (this.L.some(q => q.rank < p.rank && q.sec === p.sec && q.st === 'duty')) return true; return E.people.some(o => o !== p && o.rank < p.rank && o.sec === p.sec && (o.st === 'in' || o.st === 'seat' && o.e && !o.e.why)); }
  step(dt) {
    const { E } = this, W = E.ways; this.t += dt; for (const q of this.swing) if (q.u < 1) { q.u = min(1, q.u + dt / q.T); this.turn(q); }
    for (const p of this.L) {
      if (p.st !== 'duty') continue; const off = E.off?.[p.sec], put = (x, z) => { p.cx = x; p.cz = z; [p.x, p.y, p.z] = W.inside(x, z, p.sec); if (off) { p.x += off[0]; p.y += off[1]; p.z += off[2]; } }, face = (x, z) => { const a = atan2(z - p.z, x - p.x) - p.h, d = atan2(sin(a), cos(a)); p.h += Math.max(-5 * dt, Math.min(5 * dt, d)); }; p.clock -= dt; const e = p.jobs[p.at_ || 0]; p.sp = 0;
      if (p.phase === 'sit') { if (p.clock > 0) continue; const yaw = p.c.yaw || 0; put(p.cx + .2 * cos(yaw), p.cz); E.wake(p); E.blend(p, 1.1); const f = rot(E.shown(p.c).q, [1, 0, 0]); p.h = atan2(f[2], f[0]); p.mode = 'walk'; p.phase = 'go'; p.clock = .9; p.pts = null; this.fold(p); continue; }
      if (p.phase === 'go') { if (p.clock > 0) continue; if (!p.pts) { const [x, z] = this.post(e, p); p.pts = p.cz * z < 0 ? [[x, 0], [x, z]] : [[x, z]]; if (p.rank === 1 && p.cx > W.spec.deck && x < W.spec.deck) { p.pts = [[p.cx - .3, p.cz], [p.cx - .45, 0], [W.spec.deck, 0], [x, 0], [x, z]]; this.deckDoor(); } } const t = p.pts[0], dx = t[0] - p.cx, dz = t[1] - p.cz, l = hypot(dx, dz), v = 1.15 * dt, a = W.inside(t[0], t[1], p.sec); if (l > .04) { face(a[0] + (off?.[0] || 0), a[2] + (off?.[2] || 0)); put(p.cx + dx / l * min(l, v), p.cz + dz / l * min(l, v)); p.sp = 1.1; } else { p.pts.shift(); if (!p.pts.length) { p.phase = 'open'; p.clock = 1.4; E.blend(p, .4); p.mode = 'open'; } } continue; }
      if (p.phase === 'open') { face(e.sill[0], e.sill[2]); if (e.why) { if (e.why !== 'fire') this.next(p); continue; } if (p.clock > 0) continue; e.go = E.now; this.stow(e); this.next(p); continue; }
      /* standing beside the way out: looks at whoever is coming, waves them on */ face(...(d => [d[0], d[2]])(W.inside(e.d.x, 0, p.sec))); if ((this.chk -= dt) > 0) continue; this.chk = .35; if (!p.guide && this.others(p)) continue; this.leave(p);
    }
  }
  others(p) { const { E } = this; if (E.now > 170) return false; return E.people.some(o => { if (o === p || o.sec !== p.sec) return false; if (o.st === 'in' && (o.lane < 3) && o.rank <= p.rank) return o.rank < p.rank || p.jobs.includes(o.e) && o.i < p.i; if (o.st === 'seat') return o.rank < p.rank && o.e && !o.e.why; return o.st === 'duty' && (o.rank < p.rank || o.rank === p.rank && o.phase !== 'wave' && o.phase !== 'wait'); }); }
  next(p) { p.at_ = (p.at_ || 0) + 1; if (p.at_ < p.jobs.length) { p.phase = 'go'; p.clock = .3; p.pts = null; p.mode = 'walk'; this.E.blend(p, .4); return; } p.at_ = p.jobs.length - 1; if (p.rank === 2 && this.big) { p.phase = 'wave'; p.clock = 0; p.mode = 'wave'; this.E.blend(p, .6); return; } p.phase = 'wait'; p.guide = !this.big && p.rank > 0; this.chk = 0; this.leave(p); }
  /* out by a door of their own, or by whatever is still open */
  leave(p) {
    const { E } = this, W = E.ways, J = p.jobs.filter(e => !e.why).reverse(), e = J.find(e => e.st === 'open') || J.find(e => e.go !== undefined); if (e && e.st !== 'open') return; if (!e) { if (E.exits.some(q => q.sec === p.sec && !q.why && q.route)) { p.st = 'seat'; p.at = 0; p.pts = null; p.jobs = null; p.c0 = true; E.share(); } return; }
    p.e = e; e.use++; const a = W.inside(p.cx, p.cz, p.sec), L = e.line.slice(1, -1).map(q => q); E.track(p, [[...a, ''], ...L.map(q => q.slice())], e); p.st = 'in'; p.mode = 'walk'; E.blend(p, .5); p.wait = .1;
  }
  guides(p, dt) {
    const { E } = this, e = p.e; if (!p.guide || !e) return false; if (!E.people.some(o => o !== p && o.sec === p.sec && (o.st === 'in' || o.st === 'seat' && o.e && !o.e.why || o.st === 'duty')) || E.now > 120) { p.guide = false; E.blend(p, .5); p.mode = 'walk'; return false; }
    const [x, z] = p.wait_ ??= this.beside_(e), dx = x - p.x, dz = z - p.z, l = hypot(dx, dz); p.vx = p.vz = 0; if (l > .12) { const v = min(l, 1.3 * dt); p.x += dx / l * v; p.z += dz / l * v; p.sp = 1.2; p.h = atan2(dz, dx); if (p.mode !== 'walk') { p.mode = 'walk'; } } else { p.sp = 0; const a = atan2(e.foot[2] - e.way[1] * 1.2 - p.z, e.foot[0] - e.way[0] * 1.2 - p.x) - p.h; p.h += max(-4 * dt, min(4 * dt, atan2(sin(a), cos(a)))); if (p.mode !== 'wave') { p.mode = 'wave'; E.blend(p, .5); } } p.y = E.w.height(p.x, p.z); return true;
  }
  /* outside, next to this way out, and not at the foot of another */
  beside_(e) { const { E } = this, f = e.foot, w = e.way; let b = [f[0] + w[0] * 2.4, f[2] + w[1] * 2.4], c = 1e9; for (const u of [.5, 1.4, 2.4]) for (const v of [1.25, -1.25, 1.9, -1.9]) { const x = f[0] + w[0] * u - w[1] * v, z = f[2] + w[1] * u + w[0] * v; if (E.ways.hull?.count([f[0], f[1] + .9, f[2]], [x, f[1] + .9, z])) continue; let q = u * .3 + abs(v) * .2; for (const o of E.exits) if (o !== e && !o.why && hypot(o.foot[0] - x, o.foot[2] - z) < 1.3) q += 5; for (const o of E.people) if (o.wait_ && hypot(o.wait_[0] - x, o.wait_[1] - z) < 1) q += 3; if (q < c) { c = q; b = [x, z]; } } return b; }
  // ---- furniture: a turn about a hinge, drawn only; the thing itself stays where the simulation has it
  near(type, x, z = 0, d = .9) { let b = null, c = d; for (const q of this.E.cargo.items) if (q.type === type && !q.on && !q.sp) { const l = hypot(q.x[0] - x, q.x[2] - z); if (l < c) { c = l; b = q; } } return b; }
  hang(c, hinge, axis, a, T = .6) { this.E.cargo.ride(c); const q = { c, h: hinge, ax: axis, a, u: 0, T }; this.swing.push(q); }
  turn({ c, h, ax, a, u }) { this.E.cargo.ride(c); const w = u * u * (3 - 2 * u) * a / 2, s = sin(w), t = [ax[0] * s, ax[1] * s, ax[2] * s, cos(w)], q = qm(c.q, t), A = rot(c.q, h), B = rot(q, h); c.sp = [0, 1, 2].map(k => c.p[k] + A[k] - B[k]); c.sq = q; }
  fold(p) { if (p.c.kit) { const c = this.near('jumppan', p.c.x[0], p.c.x[2], .5); if (c) this.hang(c, [-.2, .03, 0], [0, 0, 1], 1.45, .5); } }
  deckDoor() { if (this.deck) return; this.deck = true; const c = this.near('cdoor', this.E.ways.spec.deck, 0, .5); if (c) this.hang(c, [0, 0, -.35], [0, 1, 0], -1.6, .9); }
  /* the slide leaves its box in the door */ stow(e) { if (!e.slide) return; const c = this.near('slide', e.d.x, e.side * 1.2, 1); if (c) { this.E.cargo.ride(c); c.sp = FAR; c.sq = c.q.slice(); } }
}
