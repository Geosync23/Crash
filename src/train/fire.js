/* Things that burn: pools on the ground and fires that ride on a car. Flames, soot and embers go through the mode's own smoke, so a replay has them.
     const F = new Fires(X)      X as in effects.js
     F.pool(x, z, kg)   F.on(car, node, kg)   F.step(dt)   F.clear()   .list                                                          */
const R = Math.random, rr = (a, b) => a + (b - a) * R(), SMOG = [.05, .045, .042], { min, max, sqrt, sin } = Math;
export class Fires {
  constructor(X) { this.X = X; this.list = []; }
  clear() { this.list.length = 0; }
  pool(x, z, kg) { if (kg > .3 && this.list.length < 26) this.list.push({ x, z, kg, all: kg, a: 0, b: 0, s: .2, ph: R() * 99, soot: 0 }); }
  on(car, node, kg) { if (this.list.length < 26) this.list.push({ car, node, kg, all: kg, a: 0, b: 0, s: .2, ph: R() * 99, soot: 0, q: [0, 0, 0] }); }
  step(dt) {
    const { puff, sparks, world, train: T, smoke } = this.X, full = smoke.P.length > smoke.n * .8, t = T.time; for (const f of this.list) { let y, vx = 0, vz = 0; if (f.car) { f.car.node(f.node, f.q); f.x = f.q[0]; y = f.q[1]; f.z = f.q[2]; vx = f.car.V[0] * .8; vz = f.car.V[2] * .8; } else y = f.y ??= world.height(f.x, f.z);
      const lull = .5 + .5 * sin(t * 1.7 + f.ph) * sin(t * .63 + f.ph * 2.1), want = min(2.6, .2 + sqrt(f.kg) * .16); f.s += (want - f.s) * min(1, dt * 1.2); f.kg -= dt * (.08 + .5 * f.s * f.s * (.6 + .8 * lull)); f.a += dt * (2 + 5 * lull) * min(2, .6 + f.s); while (f.a > 1) { f.a--; if (!full) puff(4, f.x + rr(-.8, .8) * f.s, y + .25, f.z + rr(-.8, .8) * f.s, vx + rr(-.5, .5), rr(1.2, 3.4) * (.7 + f.s * .4), vz + rr(-.5, .5), f.s * rr(.4, .8), { life: rr(.5, 1.2), grow: .5, a: .6 }); if (R() < .1) sparks.add(f.x, y + 1, f.z, vx + rr(-1, 2), rr(2, 6), vz + rr(-1, 1), rr(.6, 1.8), .006); }
      f.b += dt * (.5 + 3 * lull * lull) * min(1.5, f.s); while (f.b > 1) { f.b--; if (!full) puff(3, f.x + rr(-.7, .7) * f.s, y + rr(1, 2.4) * f.s, f.z + rr(-.7, .7) * f.s, vx * .5 + rr(-1, 1), rr(1.5, 6), vz * .5 + rr(-1, 1), f.s * rr(.4, 1.1), { life: rr(1.4, 3.6), grow: rr(.25, .6), c: SMOG, a: rr(.6, 1.35) }); }
      f.soot += dt; if (f.soot > .5) { for (const e of this.X.crew) { const c = e.c, d2 = (c.c[0] - f.x) ** 2 + (c.c[2] - f.z) ** 2; if (d2 > 260) continue; const o = [0, 0, 0], S = c.S, r = 1.2 + f.s * 1.6; let any = false; for (let i = R() * 3 | 0; i < S.nn; i += 3) { c.node(i, o); const d = Math.hypot(o[0] - f.x, (o[1] - y) * .55, o[2] - f.z); if (d < r && S.soot[i] < 1) { S.soot[i] = min(1, S.soot[i] + f.soot * .16 * (1 - d / r) * 3); any = true; } } if (any) S.topo = true; } f.soot = 0; } }
    this.list = this.list.filter(f => f.kg > 0); void max;
  }
}
