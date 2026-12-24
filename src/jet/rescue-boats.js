// Picking people out of the water. Every lifeboat that has arrived hauls in whoever is near: from the rafts, swimming, or drifting
// hurt in their life vests; three on the line at a time, eight to a boat. A full boat, or one with nobody left near it, takes them
// ashore and comes back for more, to wherever somebody is still waiting. Live only, like everybody else on the scene.
//   const B = new Boats(rescue, evac);  B.step(dt, s)   s = seconds since the call;   B.count -> how many are aboard
import * as THREE from 'three';
import { Path } from './rescue-route.js';
const { hypot, min, max, atan2, sin, cos } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, va = new THREE.Vector3();
const SEAT = [[2.7, .5], [2.7, -.5], [1.3, .62], [1.3, -.62], [-3.1, .5], [-3.1, -.5], [-2.45, -.6], [.7, -.62]], SIDE = [-2.2, -.7, .8], FAR = 75;
export class Boats {
  constructor(R, E) { this.R = R; this.E = E; this.L = new Map(); this.count = 0; }
  // the water around a boat: a point of it in the world
  at(v, x, y, z) { va.set(x, y, z).applyQuaternion(v.q); return [v.x + va.x, v.y + va.y, v.z + va.z]; }
  waiting(p) { if (p.st === 'there') return !!p.raft; if (p.st === 'out') return !!p.tread || !!p.raft && p.ru === undefined; return p.st === 'down' && p.how === 'hurt' && p.sec < 0 && this.R.w.base(p.x, p.z) < -1; }
  step(dt, s) {
    const { R, E } = this, sea = R.w.sea; if (!sea || !E.up || !(dt > 0)) return; for (const v of [...R.cars, ...R.late.flatMap(P => P.cars || [])]) {
      if (v.type !== 'boat' || v.hid || !v.q) continue; let b = this.L.get(v); if (b) for (const p of b.seats) if (p?.aboard) this.sit(p, v); if (s < v.path.t1 + (b ? 1 : 8)) continue; if (b?.away) { this.ashore(v, b, s); continue; } if (!b) this.L.set(v, b = { home: [v.x, v.z], none: 0, seats: SEAT.map(() => null), line: SIDE.map(() => null), rest: 0 });
      const k = b.line.indexOf(null), n = b.seats.indexOf(null); if (k >= 0 && n >= 0 && (b.rest -= dt) < 0) { let p = null, d = FAR; for (const q of E.people) { if (!this.waiting(q)) continue; if (q.st === 'down') { const c = E.shown(q.c).p; q.x = c[0]; q.z = c[2]; } const l = hypot(q.x - v.x, q.z - v.z) + (q.st === 'down' ? 0 : 8); if (l < d) { d = l; p = q; } } b.rest = p ? 1.5 : 2.5; if (p) { b.none = 0; this.hook(p, v, b, k, n); } else b.none++; }
      b.line.forEach((p, i) => { if (p) this.haul(p, v, b, i, dt); }); const n1 = b.seats.filter(Boolean).length; if (n1 && !b.line.some(Boolean) && (n1 === SEAT.length || b.none > 3) && this.sail(v, R.shore, s)) b.away = true; else if (!n1 && !b.line.some(Boolean) && b.none > 3) { b.none = 0; this.seek(v, s); }
    }
  }
  // round in a bow and off: a boat does not turn on the spot
  sail(v, to, s) { const G = this.R.grid, w = this.R.w; if (!G || !to) return false; const wet = (a, b) => { for (let u = .1; u < .96; u += .05) if (w.base(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u) > -1.7) return false; return true; }; const c = cos(v.h), n = sin(v.h), side = [1, -1].find(k => G.free(v.x + c * 9 - n * 13 * k, v.z + n * 9 + c * 13 * k)) || 1, at = (a, b) => [v.x + c * a - n * b * side, v.z + n * a + c * b * side], Q = at(-3, 19), ahead = cos(v.h) * (to[0] - v.x) + sin(v.h) * (to[1] - v.z) > 0; let r = !ahead && G.free(...Q) && G.route(...Q, to[0], to[1]); const bow = r ? [at(9, 1), at(13, 9), at(6, 17), Q] : []; r ||= G.route(v.x, v.z, to[0], to[1]); /* beyond the chart, over open water: straight there */ if (!r && wet([v.x, v.z], to)) r = [to]; if (!r) return false; v.path = new Path([[v.x, v.z], ...bow, ...r], { t0: s, vmax: () => 14, acc: 1.8, dec: 1.5, lat: 5, round: 12, v0: 0 }); return true; }
  ashore(v, b, s) { b.seats.forEach((p, i) => { if (!p) return; p.st = 'taken'; p.gone = 1; for (const c of p.P.parts) { c.sp = [0, -9e3, 0]; c.sq = [0, 0, 0, 1]; } b.seats[i] = null; }); if (s < (b.again || 0)) return; b.again = s + 4; if (this.seek(v, s)) { b.away = false; b.none = 0; } }
  // to wherever somebody is still waiting: a wreck afloat drifts, and so do they
  seek(v, s) { const { E, R } = this, G = R.grid, L = E.people.filter(p => this.waiting(p) && p.st !== 'boat').map(p => { const c = p.st === 'down' ? E.shown(p.c).p : [p.x, 0, p.z]; return [c[0], c[2]]; }); if (!L.length || !G) return false; const i = [...this.L.keys()].indexOf(v), [x, z] = L.sort((a, b) => a[0] - b[0])[Math.min(L.length - 1, Math.floor(L.length * (i + .5) / Math.max(1, this.L.size)))]; for (const d of [9, 16, 26]) for (let k = 0; k < 8; k++) { const a = Math.atan2(v.z - z, v.x - x) + k * .8, X = x + cos(a) * d, Z = z + sin(a) * d; if ((G.free(X, Z) || G.k(X, Z) < 0 || d > 12 && R.w.base(X, Z) < -1.9) && ![...this.L.keys()].some(o => o !== v && hypot(o.x - X, o.z - Z) < 10)) return hypot(v.x - X, v.z - Z) > 6 && this.sail(v, [X, Z], s); } return false; }
  hook(p, v, b, k, n) { const { E } = this; E.lie(p); if (p.raft) p.raft = null; p.tread = null; if (p.st === 'down') p.y = E.shown(p.c).p[1] - 1.1; E.blend(p, 1.6); p.st = 'boat'; p.mode = 'tread'; p.sp = 0; p.seatN = n; b.line[k] = p; b.seats[n] = p; }
  haul(p, v, b, k, dt) {
    const side = this.at(v, SIDE[k], 0, 1.95 * (k & 1 ? -1 : 1)), dx = side[0] - p.x, dz = side[2] - p.z, l = hypot(dx, dz), m = min(l, 2.2 * dt); if (l > .25) { p.x += dx / l * m; p.z += dz / l * m; const h = atan2(dz, dx) - p.h; p.h += clamp(atan2(sin(h), cos(h)), -2 * dt, 2 * dt); const w = this.R.w.sea.level(p.x, p.z) - 1.45; p.y += (w - p.y) * min(1, dt * 4); return; }
    this.E.blend(p, 2.2); p.mode = 'sitdown'; p.aboard = true; this.count++; b.line[k] = null; this.sit(p, v);
  }
  sit(p, v) { const [x, z] = SEAT[p.seatN], q = this.at(v, x, .62, z); [p.x, p.y, p.z] = q; p.h = v.h + (z > 0 ? -1.57 : 1.57); }
}
