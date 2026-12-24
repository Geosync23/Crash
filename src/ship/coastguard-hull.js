// Boats of the sea rescue service as rigid bodies on the real sea. No drawing, no three.js: runs headless.
//
//   const H = new Hull('rib', env)      env: { sea(x, z) height, water(x, z, out) velocity out.vx, vy, vz }
//   H.place(x, z, heading, speed)       heading in radians: forward is (cos h, sin h) in x and z
//   H.steer(heading, speed)             under way: throttle and rudder
//   H.keep(x, z, face, vx, vz)          stay near a point that may move, looking along `face`
//   H.step(dt)                          forces of the sea on a dozen floats, engine, integration
//   H.hit(r, n, depth, u, mu, inv)      one contact: r from the centre of gravity, n away from the obstacle, u its velocity there
//   H.at(x, y, z, out)                  a point of the boat in the world        H.into(x, y, z, out)   and back
//   H.up, H.head, H.fwd                 how upright (1 is upright), heading, speed ahead
//
// Boat axes: x forward, y up, z to starboard, like everything else here. p is the origin of the drawn model.
const { abs, max, min, hypot, sin, cos, sqrt, atan2, PI } = Math;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, wrap = a => atan2(sin(a), cos(a)), G = 9.81, RHO = 1025;
const both = L => L.flatMap(([x, y, z, ...r]) => z ? [[x, y, z, ...r], [x, y, -z, ...r]] : [[x, y, z, ...r]]);

/* m mass, cg height of the centre of gravity, floats [x, y, z, radius, volume], drag ahead and sideways [linear, square],
   heave damping, thrust and yaw power, edge points that touch things, circles for boats among each other, hard: speed of a knock
   it shrugs off, frail: damage per m/s above that. bag: a righting bag that fills when she lies upside down */
export const KIND = {
  rib: { L: 8.6, B: 3, m: 3600, cg: .30, top: 16, thrust: 22e3, drag: [260, 65], side: [4600, 2600], heave: [17e3, 6e3], yaw: 38e3, sway: 6.5e3, seats: 12, deck: .53, hard: 2.8, frail: .10, lift: .34, bag: [-2.9, 2.75, 0, .62, 3.4],
    floats: both([[-3.3, .35, 1.05, .5, 1.3], [-1.1, .35, 1.15, .5, 1.3], [1.1, .35, 1.1, .5, 1.3], [3.3, .45, .6, .5, 1.3], [.1, 1.2, 0, .5, .7]]),
    edge: both([[4.2, .7, 0], [3.2, .6, 1.0], [1.2, .55, 1.48], [-1.2, .55, 1.48], [-3.7, .55, 1.4], [-2.9, 2.5, .8]]), circ: [[-2.7, 1.5], [0, 1.5], [2.7, 1.35]] },
  press: { L: 7.4, B: 2.7, m: 2700, cg: .45, top: 13, thrust: 14e3, drag: [240, 66], side: [3600, 2100], heave: [12e3, 4.5e3], yaw: 24e3, sway: 4e3, seats: 4, deck: .66, hard: 2.4, frail: .14, lift: .25, bag: null,
    floats: both([[-2.8, .3, .9, .5, .95], [-.9, .3, 1, .5, .95], [1.1, .3, .95, .5, .95], [3, .45, .5, .5, .95]]),
    edge: both([[3.8, .6, 0], [2.6, .5, .8], [.6, .5, 1.12], [-1.4, .5, 1.12], [-3.4, .5, 1.1]]), circ: [[-2.2, 1.3], [0, 1.3], [2.3, 1.2]] },
  cutter: { L: 30, B: 7.4, m: 19e4, cg: 1.25, top: 11.5, thrust: 3e5, drag: [3000, 1900], side: [11e4, 6e4], heave: [5.2e5, 9e4], yaw: 3.2e6, sway: 9e4, seats: 104, deck: 2.02, hard: 3.6, frail: .05, lift: 0, bag: null,
    floats: both([[-12.5, 1.3, 2.5, 1.9, 40], [-7.5, 1.3, 2.8, 1.9, 40], [-2.5, 1.3, 2.9, 1.9, 40], [2.5, 1.3, 2.8, 1.9, 40], [7.5, 1.4, 2.2, 1.9, 40], [12.3, 1.8, 1, 1.9, 40], [3.2, 5.2, 0, 1.7, 140], [5.4, 7.9, 0, 1.2, 40]]),
    edge: both([[15, 3.2, 0], [13, 2.6, 1.7], [10, 2.3, 2.9], [6, 2, 3.65], [2, 1.9, 3.7], [-2, 1.8, 3.7], [-6, 1.8, 3.7], [-10, 1.8, 3.65], [-14.6, 1.8, 3.3], [4, 6.4, 2.4]]), circ: [[-12, 3.5], [-8, 3.7], [-4, 3.7], [0, 3.7], [4, 3.7], [8, 3.2], [12, 2]] },
};

export class Hull {
  constructor(kind, env) {
    const K = this.K = KIND[kind]; this.kind = kind; this.env = env; this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.m = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    this.c = [0, 0, 0]; this.load = 0; this.dmg = 0; this.bag = 0; this.over = 0; this.power = 1; this.surge = this.sway = this.turn = 0; this.knock = 0; this.wet = new Float32Array(K.floats.length).fill(1); this.o = { vx: 0, vy: 0, vz: 0 };
    const h = K.L > 20 ? 5 : 1.6, a = K.B, L = K.L; this.J = [(a * a + h * h) / 10, (L * L + a * a) / 13, (L * L + h * h) / 13];
  }
  place(x, z, h, speed = 0) { this.q = [0, sin(-h / 2), 0, cos(h / 2)]; this.p = [x, this.env.sea(x, z) - .18, z]; this.v = [cos(h) * speed, 0, sin(h) * speed]; this.w = [0, 0, 0]; this.dmg = this.bag = this.over = this.load = 0; this.wet.fill(1); this.mat(); }
  mat() { const [x, y, z, w] = this.q, m = this.m; m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - z * w); m[2] = 2 * (x * z + y * w); m[3] = 2 * (x * y + z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - x * w); m[6] = 2 * (x * z - y * w); m[7] = 2 * (y * z + x * w); m[8] = 1 - 2 * (x * x + y * y); const g = this.K.cg; this.c[0] = this.p[0] + m[1] * g; this.c[1] = this.p[1] + m[4] * g; this.c[2] = this.p[2] + m[7] * g; }
  get up() { return this.m[4]; }
  get head() { return atan2(this.m[6], this.m[0]); }
  get fwd() { const h = hypot(this.m[0], this.m[6]) || 1; return (this.v[0] * this.m[0] + this.v[2] * this.m[6]) / h; }
  get able() { return this.dmg < 1 && this.m[4] > .4; }
  at(x, y, z, o = [0, 0, 0]) { const m = this.m, p = this.p; o[0] = p[0] + m[0] * x + m[1] * y + m[2] * z; o[1] = p[1] + m[3] * x + m[4] * y + m[5] * z; o[2] = p[2] + m[6] * x + m[7] * y + m[8] * z; return o; }
  into(X, Y, Z, o = [0, 0, 0]) { const m = this.m, p = this.p, x = X - p[0], y = Y - p[1], z = Z - p[2]; o[0] = m[0] * x + m[3] * y + m[6] * z; o[1] = m[1] * x + m[4] * y + m[7] * z; o[2] = m[2] * x + m[5] * y + m[8] * z; return o; }

  // ---- the helmsman's hands
  steer(h, speed) {
    const e = wrap(h - this.head), K = this.K, slow = K.L > 20 ? 1.3 : 2.6;
    this.turn = clamp(e * slow + this.w[1] * (K.L > 20 ? 5 : 1.3), -1, 1); // w about the up axis turns the bow the other way round
    this.surge = clamp((speed * clamp(cos(e) * 1.4, -.2, 1) - this.fwd) * (K.L > 20 ? .5 : .55), -.6, 1); this.sway = 0;
  }
  keep(x, z, face, vx = 0, vz = 0) {
    const m = this.m, K = this.K, big = K.L > 20, l = hypot(m[0], m[6]) || 1, ax = m[0] / l, az = m[6] / l; let dx = x - this.p[0], dz = z - this.p[2]; const d = hypot(dx, dz), cap = big ? 2.6 : 3.6, k = big ? .28 : .7, s = d > 1e-3 ? min(cap, d * k) / d : 0;
    const wx = vx + dx * s - this.v[0], wz = vz + dz * s - this.v[2], a = wx * ax + wz * az, b = -wx * az + wz * ax; this.surge = clamp(a * (big ? .7 : .6), -.7, .9); this.sway = clamp(b * (big ? 1.2 : 1), -1, 1); const e = wrap(face - this.head); this.turn = clamp(e * (big ? 1.4 : 2) + this.w[1] * (big ? 6 : 1.5), -1, 1);
  }

  step(dt, again) { // again: the sea under her floats is as it was in the step before
    const { K, m, v, w, q, p, c, env, o } = this, M = K.m + this.load * 80, N = K.floats.length, k = 1 / N; this.mat(); env.water(p[0], p[2], o);
    let fx = 0, fy = -M * G, fz = 0, tx = 0, ty = 0, tz = 0, under = 0, aft = 0;
    const lv = this.lv ||= new Float32Array(N + 1), float = (i, x, y, z, r, V, drag) => {
      y -= K.cg; const X = m[0] * x + m[1] * y + m[2] * z, Y = m[3] * x + m[4] * y + m[5] * z, Z = m[6] * x + m[7] * y + m[8] * z, f = clamp((again ? lv[i] : lv[i] = env.sea(c[0] + X, c[2] + Z)) / (2 * r) - (c[1] + Y - r) / (2 * r)); if (!f) return 0;
      const ux = v[0] + w[1] * Z - w[2] * Y - o.vx, uy = v[1] + w[2] * X - w[0] * Z - o.vy * .8, uz = v[2] + w[0] * Y - w[1] * X - o.vz, a = ux * m[0] + uy * m[3] + uz * m[6], b = ux * m[1] + uy * m[4] + uz * m[7], d = ux * m[2] + uy * m[5] + uz * m[8], g = f * k * drag;
      const A = -g * (K.drag[0] + K.drag[1] * abs(a)) * a * 2.4, B = -g * (K.heave[0] + K.heave[1] * abs(b)) * b * 1.6, D = -g * (K.side[0] + K.side[1] * abs(d)) * d * 2;
      const Fx = A * m[0] + B * m[1] + D * m[2], Fy = A * m[3] + B * m[4] + D * m[5] + RHO * G * V * f, Fz = A * m[6] + B * m[7] + D * m[8]; fx += Fx; fy += Fy; fz += Fz; tx += Y * Fz - Z * Fy; ty += Z * Fx - X * Fz; tz += X * Fy - Y * Fx; return f;
    };
    for (let i = 0; i < N; i++) { const s = K.floats[i], f = float(i, s[0], s[1], s[2], s[3], s[4] * this.wet[i], 1); under += f; if (s[0] < -K.L * .3 && s[1] < 1.4) aft = max(aft, f); }
    if (K.bag) { /* upside down: a bag on the arch fills and turns her back */ this.over = m[4] < .15 ? this.over + dt : 0; this.bag = clamp(this.bag + (this.over > 1.4 ? dt / 1.2 : m[4] > .7 ? -dt / 5 : 0)); if (this.bag > .02) float(N, K.bag[0], K.bag[1], K.bag[2], K.bag[3], K.bag[4] * this.bag, .4); }
    this.under = under * k; const live = this.dmg < 1 && m[4] > .3 ? this.power : 0, T = aft > .04 ? live : 0; let s = this.surge * K.thrust * T; if (s < 0) s *= .7; const u = this.fwd, sw = this.sway * K.sway * T * clamp(1.6 - abs(u) / 4); fx += m[0] * s + m[2] * sw; fy += m[3] * s; fz += m[6] * s + m[8] * sw;
    if (T) { const y = -this.turn * K.yaw * (.45 + .55 * clamp(abs(u) / 5)); tx += m[1] * y; ty += m[4] * y; tz += m[7] * y; if (K.lift && u > 2) { /* planing: the bow comes up, and she leans into a turn */ const g = clamp(u / K.top) ** 2, L = K.lift * M * G * g * clamp(under * k * 3), X = m[0] * .55; fy += L; tz += X * L; tx += -(m[6] * .55) * L; const r = clamp(this.turn * u / K.top, -1, 1) * M * 2.6; tx += m[0] * r; ty += m[3] * r; tz += m[6] * r; } }
    const a = dt / M; v[0] += fx * a; v[1] += fy * a; v[2] += fz * a; const J = this.J, b0 = m[0] * tx + m[3] * ty + m[6] * tz, b1 = m[1] * tx + m[4] * ty + m[7] * tz, b2 = m[2] * tx + m[5] * ty + m[8] * tz; let w0 = m[0] * w[0] + m[3] * w[1] + m[6] * w[2], w1 = m[1] * w[0] + m[4] * w[1] + m[7] * w[2], w2 = m[2] * w[0] + m[5] * w[1] + m[8] * w[2];
    const g0 = (J[1] - J[2]) * w1 * w2 / J[0], g1 = (J[2] - J[0]) * w2 * w0 / J[1], g2 = (J[0] - J[1]) * w0 * w1 / J[2], lose = 1 - min(.4, dt * .35); w0 = (w0 + dt * (b0 / (M * J[0]) + g0)) * lose; w1 = (w1 + dt * (b1 / (M * J[1]) + g1)) * lose; w2 = (w2 + dt * (b2 / (M * J[2]) + g2)) * lose; const l = hypot(w0, w1, w2); if (l > 5) { w0 *= 5 / l; w1 *= 5 / l; w2 *= 5 / l; }
    w[0] = m[0] * w0 + m[1] * w1 + m[2] * w2; w[1] = m[3] * w0 + m[4] * w1 + m[5] * w2; w[2] = m[6] * w0 + m[7] * w1 + m[8] * w2; this.move(dt); this.knock *= 1 - min(1, dt * 1.5);
  }
  move(dt) { const { q, w, c, v, p } = this, [x, y, z, s] = q, h = dt / 2; q[0] += h * (w[0] * s + w[1] * z - w[2] * y); q[1] += h * (w[1] * s + w[2] * x - w[0] * z); q[2] += h * (w[2] * s + w[0] * y - w[1] * x); q[3] -= h * (w[0] * x + w[1] * y + w[2] * z); const l = 1 / hypot(q[0], q[1], q[2], q[3]); for (let k = 0; k < 4; k++) q[k] *= l; const cx = c[0] + v[0] * dt, cy = c[1] + v[1] * dt, cz = c[2] + v[2] * dt, g = this.K.cg; this.mat(); const m = this.m; p[0] = cx - m[1] * g; p[1] = cy - m[4] * g; p[2] = cz - m[7] * g; c[0] = cx; c[1] = cy; c[2] = cz; }
  shift(x, y, z) { const { p, c } = this; if (!isFinite(x + y + z)) return; p[0] += x; p[1] += y; p[2] += z; c[0] += x; c[1] += y; c[2] += z; }

  hit(r, n, depth, u, mu = .2, inv = 0) {
    const { v, w, m, J } = this, M = this.K.m + this.load * 80, [rx, ry, rz] = r, [nx, ny, nz] = n, ux = v[0] + w[1] * rz - w[2] * ry - u[0], uy = v[1] + w[2] * rx - w[0] * rz - u[1], uz = v[2] + w[0] * ry - w[1] * rx - u[2], un = ux * nx + uy * ny + uz * nz, want = min(depth * 4, 2.2); if (un >= want) return 0;
    const turn = (ax, ay, az, k) => { const a = (m[0] * ax + m[3] * ay + m[6] * az) * k / (M * J[0]), b = (m[1] * ax + m[4] * ay + m[7] * az) * k / (M * J[1]), d = (m[2] * ax + m[5] * ay + m[8] * az) * k / (M * J[2]); return [m[0] * a + m[1] * b + m[2] * d, m[3] * a + m[4] * b + m[5] * d, m[6] * a + m[7] * b + m[8] * d]; };
    const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx, I = turn(cx, cy, cz, 1), k = 1 / M + inv + I[0] * cx + I[1] * cy + I[2] * cz, j = (want - un) / k; for (let e = 0; e < 3; e++) { v[e] += n[e] * j / M; w[e] += I[e] * j; }
    const gx = ux - un * nx, gy = uy - un * ny, gz = uz - un * nz, g = hypot(gx, gy, gz); if (g > .05) { const f = min(mu * j, g * M * .3) / g; v[0] -= gx * f / M; v[1] -= gy * f / M; v[2] -= gz * f / M; const t = turn(-(ry * gz - rz * gy), -(rz * gx - rx * gz), -(rx * gy - ry * gx), f); for (let e = 0; e < 3; e++) w[e] += t[e]; }
    const s = min(depth, .5) * .25; this.shift(nx * s, ny * s, nz * s); const b = -un; if (b > this.K.hard) { const d = (b - this.K.hard) * this.K.frail; this.dmg += d; if (this.tell) this.tell(b, d, u); this.knock = max(this.knock, b); /* a hard one also opens a float near the place */ if (d > .25) { const L = this.into(this.c[0] + rx, this.c[1] + ry, this.c[2] + rz); let q = 0, e = 1e9; this.K.floats.forEach((f, i) => { const x = hypot(f[0] - L[0], f[1] - L[1], f[2] - L[2]); if (x < e) { e = x; q = i; } }); this.wet[q] = max(.35, this.wet[q] - d * .6); } } return j;
  }
}
export { clamp, wrap, both, PI, sqrt };
