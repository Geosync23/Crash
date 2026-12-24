/* What is inside a car and what is bolted to it: seats, doors, people, luggage, boxes under the floor (src/jet/debris.js does the rest).
   As long as the car is rigid everything is drawn as one piece in the car's own frame. Once it is soft, whatever comes loose stays in the
   car, knocking about between floor, walls and ceiling, until it finds an opening.
     new Load(car, scene, world, haze, look)    .wake()   .check(dt, onFree)   .step(dt, i, n)   .sync(lag)   .doors(0..1)
     .panes: [{ t: sheets, gone }]  windows of the car, from look.windows                                                            */
import { Cargo } from '../jet/debris.js';
import { poseOf } from './car-skin.js';
const { hypot, min, max, abs } = Math, rr = (a, b) => a + (b - a) * Math.random();
export class Load extends Cargo {
  constructor(car, scene, world, haze, look) {
    super(car.J, scene, world, haze, { cargo: (J, at, r) => look.cargo(J, at, r), hold: (J, c) => look.hold(J, c) }); this.car = car; this.look = look; this.m.matrixAutoUpdate = false; this.panes = look.windows ? look.windows(car.J) : []; this.open = 0; this.fresh = true; this.isDoor = this.items.filter(c => c.door !== undefined); this.calm = 0;
    for (const c of this.items) { c.home = c.x.slice(); c.grip = c.up ? 0 : c.person ? rr(.9, 3.4) : c.loose ? rr(.35, 1.4) : 0; c.tilt = c.person ? rr(.5, .95) : rr(.35, .8); }
    const { S, NR, ring, spec } = car.J, X = S.x0; this.bay = Array.from({ length: NR - 1 }, () => ({ f: [], r: [], l: [], c: [] })); for (let t = 0; t < S.nt; t++) { const u = car.J.uv[t]; if (!u || u[0].length === 3) continue; let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const n = S.t[t * 3 + k] * 3; x += X[n] / 3; y += X[n + 1] / 3; z += X[n + 2] / 3; } let i = 0; while (i < NR - 2 && (u[0][0] + u[1][0] + u[2][0]) / 3 < car.J.XS[i + 1]) i++; const B = this.bay[i]; (y < spec.floorY + .12 ? B.f : y > spec.eaves ? B.c : z > 0 ? B.r : B.l).push(t); } void ring;
    this.ends = car.J.walls.filter(w => w.i === 0 || w.i === NR - 1).sort((a, b) => a.i - b.i); this.A = [0, 0, 0]; this.was = [];
  }
  wake() { if (this.fresh) { this.fresh = false; this.rouse(); } }
  reset() { super.reset(); this.fresh = true; if (this.items) for (const c of this.items) c.in = undefined; }
  /* 0 shut, 1 open: the leaves slide along the outside */
  doors(k) { if (abs(k - this.open) < 1e-3) return; this.open = k; for (const c of this.isDoor) { if (c.on) continue; c.loc.add(this.v.set(c.door * (k * .66) - (c.slid || 0), 0, 0).applyQuaternion(this.inv(c))); c.slid = c.door * k * .66; } this.fresh0 = false; }
  inv(c) { return this.frame(c.a, this.S.x0).q.invert(); }
  check(dt, onFree) {
    super.check(dt, onFree); const V = this.car.V, W = this.was; W.push([this.S.time, V[0], V[1], V[2]]); while (W.length > 2 && W[0][0] < this.S.time - .14) W.shift(); const o = W[0], T = this.S.time - o[0]; if (T < .05) return; const a = hypot(V[0] - o[1], V[1] - o[2], V[2] - o[3]) / T / 9.81, up = this.car.m[4]; this.gs = a;
    for (const c of this.items) { if (c.on || !c.grip) continue; if (a > c.grip || up < c.tilt) { this.free(c, onFree); for (const q of c.person ? c.person.parts : [c]) for (let k = 0; k < 3; k++) q.v[k] = o[k + 1] + rr(-.5, .5); } }
  }
  free(c, cb) { super.free(c, cb); const how = c.how; for (const q of c.person ? c.person.parts : [c]) { q.in = how === 'side' && c.door === undefined || how === 'floor' ? 1 : 0; q.bay = c.bay ?? this.near(c.x[0]); } }
  near(x) { const X = this.car.J.XS; let i = 0; while (i < X.length - 2 && X[i + 1] > x) i++; return i; }
  step(dt, at, of) { super.step(dt, at, of); if ((at & 1) === 0) this.keep(dt * min(2, of - at)); }
  keep(dt) { // walls, floor and ceiling of the bent car, one bay at a time
    const { J, S } = this.car, { ring, NR, NA } = J, { p: P, v: V, torn } = S, h = NA >> 1, q1 = NA >> 2, at = (i, a, k) => P[ring[i][a] * 3 + k]; for (const c of this.items) {
      if (!c.on || !c.in || c.asleep) continue; const p = c.p, v = c.v; let i = c.bay, u = 0, g = 0, cx, cy, cz, dx, dy, dz; for (;;) { cx = (at(i, 0, 0) + at(i, h, 0)) / 2; cy = (at(i, 0, 1) + at(i, h, 1)) / 2; cz = (at(i, 0, 2) + at(i, h, 2)) / 2; dx = (at(i + 1, 0, 0) + at(i + 1, h, 0)) / 2 - cx; dy = (at(i + 1, 0, 1) + at(i + 1, h, 1)) / 2 - cy; dz = (at(i + 1, 0, 2) + at(i + 1, h, 2)) / 2 - cz; u = ((p[0] - cx) * dx + (p[1] - cy) * dy + (p[2] - cz) * dz) / (dx * dx + dy * dy + dz * dz + 1e-6); if (g++ > 5) break; if (u > 1 && i < NR - 2) i++; else if (u < 0 && i > 0) i--; else break; } c.bay = i;
      const end = u < 0 ? 0 : u > 1 ? 1 : -1; if (end >= 0) { const w = this.ends[end]; let open = 0; if (w) for (const t of w.T) if (torn[t] & 7) open++; if (!w || open > 5) { if (u < -.6 || u > 1.6) c.in = 0; continue; } const L = hypot(dx, dy, dz), s = end ? -1 : 1, nx = dx / L * s, ny = dy / L * s, nz = dz / L * s, pen = (end ? u - 1 : -u) * L + c.r * .4; this.wall(c, nx, ny, nz, min(pen, .3), ring[end ? NR - 1 : 0][h], dt); continue; }
      const t = u, m = 1 - u; cx += dx * t; cy += dy * t; cz += dz * t; let ux = 0, uy = 0, uz = 0, rx = 0, ry = 0, rz = 0; { ux = (at(i, 0, 0) - at(i, h, 0)) * m + (at(i + 1, 0, 0) - at(i + 1, h, 0)) * t; uy = (at(i, 0, 1) - at(i, h, 1)) * m + (at(i + 1, 0, 1) - at(i + 1, h, 1)) * t; uz = (at(i, 0, 2) - at(i, h, 2)) * m + (at(i + 1, 0, 2) - at(i + 1, h, 2)) * t; const b = NA - q1; rx = (at(i, q1, 0) - at(i, b, 0)) * m + (at(i + 1, q1, 0) - at(i + 1, b, 0)) * t; ry = (at(i, q1, 1) - at(i, b, 1)) * m + (at(i + 1, q1, 1) - at(i + 1, b, 1)) * t; rz = (at(i, q1, 2) - at(i, b, 2)) * m + (at(i + 1, q1, 2) - at(i + 1, b, 2)) * t; }
      const hu = hypot(ux, uy, uz) / 2 + 1e-6, hr = hypot(rx, ry, rz) / 2 + 1e-6; ux /= 2 * hu; uy /= 2 * hu; uz /= 2 * hu; rx /= 2 * hr; ry /= 2 * hr; rz /= 2 * hr; const y = (p[0] - cx) * ux + (p[1] - cy) * uy + (p[2] - cz) * uz, z = (p[0] - cx) * rx + (p[1] - cy) * ry + (p[2] - cz) * rz, B = this.bay[i], r = min(c.h[0], c.h[1], c.h[2]) + .03, gap = L => { let n = 0; for (const e of L) if (torn[e] & 7) n++; return n > 1; };
      if (abs(y) > hu + .7 || abs(z) > hr + .7) { c.in = 0; continue; }
      if (y < -hu + r) { if (gap(B.f)) { if (y < -hu - .1) c.in = 0; } else this.wall(c, ux, uy, uz, -hu + r - y, ring[i][h], dt); } else if (y > hu - r - .1) { if (gap(B.c)) { if (y > hu + .1) c.in = 0; } else this.wall(c, -ux, -uy, -uz, y - hu + r + .1, ring[i][0], dt); }
      if (abs(z) > hr - r - .04) { const s = z > 0 ? 1 : -1; let out = gap(s > 0 ? B.r : B.l); if (!out && y > -.1 && y < 1) for (const w of this.panes) if (w.gone && w.z * s > .5) { const X = J.XS[i] + (J.XS[i + 1] - J.XS[i]) * u; if (abs(X - w.x) < w.w) { out = true; break; } } if (out) { if (abs(z) > hr + .1) c.in = 0; } else this.wall(c, -rx * s, -ry * s, -rz * s, abs(z) - hr + r + .04, ring[i][s > 0 ? q1 + 1 : NA - q1 - 1], dt); }
    } void V;
  }
  wall(c, x, y, z, pen, n, dt) { const { v, p } = c, V = this.S.v, o = n * 3, a = v[0] - V[o], b = v[1] - V[o + 1], d = v[2] - V[o + 2], vn = a * x + b * y + d * z, k = min(pen, .12) * .5; p[0] += x * k; p[1] += y * k; p[2] += z * k; if (vn >= 0) return; const tx = a - vn * x, ty = b - vn * y, tz = d - vn * z, t = hypot(tx, ty, tz) + 1e-6, f = min(1, (.45 * -vn + 2 * dt) / t), j = -vn * (vn < -2 ? 1.25 : 1); v[0] += x * j - tx * f; v[1] += y * j - ty * f; v[2] += z * j - tz * f; for (let e = 0; e < 3; e++) c.w[e] *= .93; c.w[0] += (Math.random() - .5) * -vn * .6; c.w[2] += (Math.random() - .5) * -vn * .6; }
  sync(lag) { const c = this.car; if (!c.soft) { if (this.fresh0 !== this.S) { this.fresh0 = this.S; super.sync(0); } poseOf(c, lag, this.m.matrix); this.m.matrixWorldNeedsUpdate = true; this.idle = false; return; } this.fresh0 = null; if (this.idle && c.still && !this.awake) return; this.m.matrix.identity(); this.m.matrixWorldNeedsUpdate = true; if (lag && !c.still) { /* bolted things keep to the drawn hull */ const { p, v, nn } = this.S; for (let i = 0; i < nn * 3; i++) p[i] -= v[i] * lag; super.sync(lag); for (let i = 0; i < nn * 3; i++) p[i] += v[i] * lag; } else super.sync(0); this.idle = c.still && !this.awake; }
  dispose() { const m = this.m; m.removeFromParent(); m.geometry.dispose(); this.tex.dispose(); m.material.dispose(); m.customDepthMaterial.dispose(); }
}
