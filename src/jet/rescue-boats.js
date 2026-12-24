// Picking people out of the water. Every lifeboat that has arrived hauls in whoever is near: from the rafts, swimming, or drifting
// hurt in their life vests; three on the line at a time, eight to a boat. Live only, like everybody else on the scene.
//   const B = new Boats(rescue, evac);  B.step(dt, s)   s = seconds since the call;   B.count -> how many are aboard
import * as THREE from 'three';
const { hypot, min, max, atan2, sin, cos } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, va = new THREE.Vector3();
const SEAT = [[2.7, .5], [2.7, -.5], [1.3, .62], [1.3, -.62], [-3.1, .5], [-3.1, -.5], [-2.45, -.6], [.7, -.62]], SIDE = [-2.2, -.7, .8], FAR = 75;
export class Boats {
  constructor(R, E) { this.R = R; this.E = E; this.L = new Map(); this.count = 0; }
  // the water around a boat: a point of it in the world
  at(v, x, y, z) { va.set(x, y, z).applyQuaternion(v.q); return [v.x + va.x, v.y + va.y, v.z + va.z]; }
  waiting(p) { if (p.st === 'there') return !!p.raft; if (p.st === 'out') return !!p.tread; return p.st === 'down' && p.how === 'hurt' && p.sec < 0 && this.R.w.base(p.x, p.z) < -1; }
  step(dt, s) {
    const { R, E } = this, sea = R.w.sea; if (!sea || !E.up || !(dt > 0)) return; for (const v of [...R.cars, ...R.late.flatMap(P => P.cars || [])]) {
      if (v.type !== 'boat' || v.hid || !v.q || s < v.path.t1 + 8) continue; let b = this.L.get(v); if (!b) this.L.set(v, b = { seats: SEAT.map(() => null), line: SIDE.map(() => null), rest: 0 });
      const k = b.line.indexOf(null), n = b.seats.indexOf(null); if (k >= 0 && n >= 0 && (b.rest -= dt) < 0) { let p = null, d = FAR; for (const q of E.people) { if (!this.waiting(q)) continue; if (q.st === 'down') { const c = E.shown(q.c).p; q.x = c[0]; q.z = c[2]; } const l = hypot(q.x - v.x, q.z - v.z) + (q.st === 'down' ? 0 : 8); if (l < d) { d = l; p = q; } } b.rest = p ? 1.5 : 2.5; if (p) this.hook(p, v, b, k, n); }
      b.line.forEach((p, i) => { if (p) this.haul(p, v, b, i, dt); }); for (const p of b.seats) if (p?.st === 'boat' && p.aboard) this.sit(p, v);
    }
  }
  hook(p, v, b, k, n) { const { E } = this; E.lie(p); if (p.raft) p.raft = null; p.tread = null; if (p.st === 'down') p.y = E.shown(p.c).p[1] - 1.1; E.blend(p, 1.6); p.st = 'boat'; p.mode = 'tread'; p.sp = 0; p.seatN = n; b.line[k] = p; b.seats[n] = p; }
  haul(p, v, b, k, dt) {
    const side = this.at(v, SIDE[k], 0, 1.95 * (k & 1 ? -1 : 1)), dx = side[0] - p.x, dz = side[2] - p.z, l = hypot(dx, dz), m = min(l, 1.5 * dt); if (l > .25) { p.x += dx / l * m; p.z += dz / l * m; const h = atan2(dz, dx) - p.h; p.h += clamp(atan2(sin(h), cos(h)), -2 * dt, 2 * dt); const w = this.R.w.sea.level(p.x, p.z) - 1.45; p.y += (w - p.y) * min(1, dt * 4); return; }
    this.E.blend(p, 2.2); p.mode = 'sitdown'; p.aboard = true; this.count++; b.line[k] = null; this.sit(p, v);
  }
  sit(p, v) { const [x, z] = SEAT[p.seatN], q = this.at(v, x, .62, z); [p.x, p.y, p.z] = q; p.h = v.h + (z > 0 ? -1.57 : 1.57); }
}
