/* Other people with cameras, for everything that stands on the ground or floats. Each is run by Studio (this = the studio), once a
   picture, and says where it would like to be; see studio.js for what comes and goes. The aircraft have their own versions of the
   nine styles in src/jet/cams.js, made for a subject that comes from a mile up; names and order are the same (list.js). */
import { sin, cos, tan, atan2, hypot, abs, min, max, exp, PI, floor, sqrt, D, clamp, mix, soft, near, dist, add, blend, spring, noise, lens } from './kit.js';
import { lensFor } from './studio.js';
import { DIRECTING } from './impact.js';
import { placed } from './place.js';

/* a tripod somewhere about: rings of places, judged like all others */
function tripod(S, q, { rings, eye = 2, person, T = 3, from = 0, ahead = 14 }) {
  const h = S.host, K = h.K, u = S.dir(q), a0 = atan2(u[1], u[0]) + from, eyes = [].concat(eye), k = min(1, q.speed / 12), X = q.x + u[0] * ahead * k * K, Z = q.z + u[1] * ahead * k * K; let best = null, bs = 1e9;
  const judge = (P, w) => { if (h.far?.(P)) w += 40; if (h.inside(P, .6, 0)) w += 20; for (const t of [0, 1, 2, T]) { w += h.ray(P, add([q.x, q.y + q.high * .5, q.z], q.v, t), q.group, t) * 4; if (h.inside(P, .5, t)) w += 4; if (w > bs) return; } if (w < bs) { bs = w; best = P; } };
  for (const P of h.spots?.(X, Z, rings) || []) judge(P, .6 + S.rnd() * .5);
  for (const [j, up] of eyes.entries()) for (const r of rings) { if (bs < 1.6) break; for (let i = 0; i < 14; i++) {
    const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .44, x = X + cos(a) * r * K, z = Z + sin(a) * r * K, P = [x, (h.level && !(person && up < 3) ? h.level(x, z, q) : h.ground(x, z)) + up, z]; let w = j * .6 + abs(near(a - a0)) * .5 + S.rnd() * .5; if (person && h.stand && !h.stand(x, z)) w += 7; if (h.far?.(P)) w += 40;
    if (h.inside(P, 1, 0)) w += 20; for (const t of [0, 1, 2, T]) { w += h.ray(P, add([q.x, q.y + q.high * .5, q.z], q.v, t), q.group, t) * 4; if (h.inside(P, .9, t)) w += 4; if (t < 1.5) w += S.clutter(P, [q.x + q.vx * t, q.y, q.z + q.vz * t], t, q.group) * 1.5; if (w > bs) break; } if (w < bs) { bs = w; best = P; }
  } }
  return best;
}
/* who to follow: stay with one until it is over for them, or the person asks for something else */
function who(S, hold = 6, glide) {
  const h = S.host, s = S.s, old = s.id === undefined ? null : h.at(s.id);
  if (!old || S.age > hold && s.id !== h.star() || h.sent?.(true)) {
    const n = h.star(), q = h.at(n); if (q && n !== s.id) { if (old && (!glide || hypot(q.x - old.x, q.z - old.z) > 34 * h.K)) S.jump = true; if (old && !glide) s.next = true; s.id = n; }
  }
  return S.aim(s.id);
}
/* the seconds of a shot are over, or it no longer sees anything */
const over = (S, sec) => S.age > sec || S.age > 2.4 && (S.shot.blind || S.shot.bad > 1.1);
const watch = (S, q, P) => { const s = S.shot, c = S.c; if (!(c.real >= (s.wt || 0))) return s.bad || 0; s.wt = c.real + .15; return s.bad = S.host.ray(P, [q.x, q.y + q.high * .5, q.z], q.group, 0) > .55 ? (s.bad || 0) + .15 : max(0, (s.bad || 0) - .3); };

/* Bolted to a vehicle or carried by a person: a place and a view in its own axes. low: how fast the head follows */
export function mounted(S, id, b, look) {
  const F = S.host.frameOf(id); if (!F) return null; const at = v => [0, 1, 2].map(k => F.x[k] * v[0] + F.y[k] * v[1] + F.z[k] * v[2]), P = at(b.p).map((v, k) => v + F.p[k]); let X = at(b.look), Y = at(b.up || [0, 1, 0]); const unit = v => { const l = hypot(...v) || 1; return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  X = unit(X); if (look && (look.yaw || look.pitch)) { let Z = unit(cross(X, Y)); Y = cross(Z, X); const c = cos(-look.yaw), s = sin(-look.yaw); X = X.map((v, k) => v * c + Z[k] * s); Z = unit(cross(X, Y)); const e = cos(look.pitch), f = sin(look.pitch), X0 = X; X = X.map((v, k) => v * e + Y[k] * f); Y = Y.map((v, k) => v * e - X0[k] * f); }
  const Z = unit(cross(X, Y)); Y = cross(Z, X); const g = S.host.ground(P[0], P[2]) + .25; if (P[1] < g) P[1] = g; S.subject = id; return { basis: [X, Y, Z], pos: P, fov: b.fov || 70, quick: b.quick };
}

export const STYLE = {
  /* ---- a documentary crew on a hill, a very long lens. Ten seconds a shot, nothing hurried */
  doc(c) {
    const h = this.host, K = h.K, s = this.s, q = who(this, 7); if (!q) return null; const hot = h.past(8).length > 0;
    if (!this.shot.at || s.next || over(this, hot ? 9 : 13)) { s.next = false; const P = tripod(this, q, { rings: h.doc || [120, 85, 60], eye: [3.2, 9], from: this.side * 1.05, person: true, T: 6 }); this.newShot('long'); if (P) this.shot = { at: P }; else return null; }
    const z = this.shot; this.aside(q, z); const d = dist(z.at, q.p), w = d * .0022, look = [q.x + noise(c.real * .7, 1) * w, q.y + q.high * .1 + noise(c.real * .8, 5) * w, q.z + noise(c.real * .6, 9) * w], wide = (17 + this.age * .35) * K + q.len * .5, fov = lensFor(wide, d, c.aspect, 2.4, 40);
    this.lead(look, q, z.at, d, fov, .3); return { pos: z.at, look, fov, stiff: 1, turn: 130, quick: 4.4, zoomer: .9, group: q.group };
  },
  /* ---- a phone at eye height: late, shaky, zoomed in too far, then walking towards it */
  phone(c) {
    const h = this.host, K = h.K, s = this.s, q = who(this, 5); if (!q) return null; const slow = clamp(c.speed * 2.5, .2, 1); s.t = (s.t || 0) + c.rt * slow; const t = s.t;
    if (!this.shot.at || s.next || over(this, 14)) { s.next = false; const P = tripod(this, q, { rings: h.phone || [26, 19, 36], eye: 1.68, from: this.side * .95, person: true, T: 3.5 }); this.newShot('phone'); if (!P) return null; this.shot = { at: P, step: 0, zoom: 1 }; }
    const z = this.shot, hit = h.past(3), jolt = hit.reduce((m, p) => max(m, exp(-(c.now - p.t) * 2.2) * clamp(p.e / 9) * clamp(40 / (dist([p.x, p.y, p.z], z.at) + 20))), 0), P = z.at, dx = q.x - P[0], dz = q.z - P[2], far = hypot(dx, dz); watch(this, q, P);
    /* when it has stopped, a few steps closer; never onto the road while things still move there */
    const go = q.speed < 1.5 && this.age > 2.5 && far > (13 + q.len) * K ? 1.5 : 0, X = P[0] + dx / far * 1.2, Z = P[2] + dz / far * 1.2; z.v = mix(z.v || 0, go && !h.inside([X, P[1], Z], .8, .5) ? go : 0, 1 - exp(-c.rt * 2)); P[0] += dx / far * z.v * c.rt * slow; P[2] += dz / far * z.v * c.rt * slow; z.step += z.v * c.rt * slow * 3.2;
    const run = z.v / 1.5, d = dist(P, q.p), pos = [P[0] + noise(t * 1.1, 2) * .05, h.ground(P[0], P[2]) + 1.68 + abs(sin(z.step)) * .05 * run + noise(t * 1.4, 7) * .02, P[2] + noise(t, 4) * .05];
    const want = 60 / lensFor(12 * K + q.len * .6, d, c.aspect, 8, 60), Zs = [1, 2, 3, 5], step = Zs.reduce((a, b) => abs(b - want) < abs(a - want) ? b : a); if (step !== z.zoom && this.age - (z.zt ?? -9) > 1.8) { z.zoom = step; z.zt = this.age; } const fov = 60 / z.zoom, k = d * fov / 60;
    const look = [q.x - dz / far * (noise(t * 1.7, 11) * .035 + noise(t * 4, 3) * .02 * jolt) * k, q.y + q.high * .1 + (noise(t * 1.5, 17) * .028 + noise(t * 4.4, 8) * (.02 * jolt + .004 * run)) * k, q.z + dx / far * (noise(t * 1.7, 11) * .035) * k];
    return { pos, look, fov, roll: noise(t * .9, 21) * .045, stiff: 14, turn: 110, quick: 6, zoomer: 7, group: q.group };
  },
  /* ---- a helicopter with a gyro mount, circling */
  news(c) {
    const h = this.host, K = h.K, s = this.s, q = who(this, 9, true); if (!q) return null; if (!this.shot.name) { this.newShot('news'); this.shot.name = 'news'; } const u = this.dir(q); s.a = (s.a ?? atan2(u[1], u[0]) + this.side * 1.9) + c.rt * .035 * (c.speed < .3 ? .5 : 1);
    const R = min(78 * K, h.reach ?? 1e9), H = 44 * K, P = [q.x + cos(s.a) * R, h.ground(q.x, q.z) + H, q.z + sin(s.a) * R], d = dist(P, q.p), beat = [50, 34, 70][floor(this.age / 9) % 3] * K + q.len; const look = [q.x + noise(c.real * .5, 3) * .008 * d, q.y + noise(c.real * .4, 8) * .005 * d, q.z + noise(c.real * .45, 6) * .008 * d], fov = lensFor(beat, d, c.aspect, 6, 60); this.lead(look, q, P, d, fov, .2);
    if (watch(this, q, P) > 1.1) { this.shot.bad = 0; s.a += 1.4; this.jump = true; } /* flies on to where it can see */ this.out.tag = 'LIVE'; this.shot.cv ||= q.v.slice(); return { pos: P, look, fov, vel: this.carry(q), roll: .03 * sin(c.real * .21), stiff: .8, turn: 40, quick: 3, zoomer: .8, group: q.group, ride: 1, see: q.p, floor: 20 };
  },
  /* ---- never more than three seconds, never level */
  action(c) { const q = DIRECTING[1].call(this, c); if (!q) return q; const s = this.s; if (this.jump) s.tilt = (s.tilt || 1) * -1; q.roll = .13 * (s.tilt || 1) + this.age * .008; return q; },
  /* ---- a box on a pole. It does not pan. If you leave its picture you are the next box's problem */
  cctv(c) {
    const h = this.host, K = h.K, s = this.s, q = who(this, 5); if (!q) return null; const z0 = this.shot; let gone = false;
    if (z0.at) { const v = [q.x - z0.at[0], q.y - z0.at[1], q.z - z0.at[2]], l = hypot(...v), g = z0.look.map((x, k) => x - z0.at[k]), a = (v[0] * g[0] + v[1] * g[1] + v[2] * g[2]) / l / hypot(...g); gone = a < cos(z0.fov * D * .5 * (c.aspect < 1 ? .6 : 1.15)) || l > 95 * K; watch(this, q, z0.at); }
    if (!z0.at || (s.next || gone) && this.age > 1.6 || over(this, 16)) { s.next = false; const t = q.speed > 4 ? 1.3 : 0, F = { ...q, x: q.x + q.vx * t, z: q.z + q.vz * t }, P = tripod(this, F, { rings: [22, 30, 38], eye: 8.5 * min(1, K), from: this.side * .9 + (this.n % 3 - 1) * .5, T: 3.5, ahead: 6 }); this.newShot('box'); if (!P) return null; const L = [F.x, F.y, F.z]; this.shot = { at: P, look: L, fov: lensFor(40 * K, dist(P, L), c.aspect, 40, 74) }; s.cam = 1 + (this.n * 3 + 1) % 7; }
    const z = this.shot; this.out.tag = 'CAM ' + s.cam; return { pos: z.at, look: z.look, fov: z.fov, roll: .02, stiff: 1, turn: 20, group: q.group };
  },
  /* ---- bolted on. When that part of the story is over, it is somebody else's bumper */
  wreck(c) {
    const h = this.host, s = this.s, q = s.id === undefined ? null : h.at(s.id), v = q ? hypot(q.vx, q.vz) : 0; if (q && v > 2) s.moving = c.real; const done = this.age > 9 || c.real - (s.moving ?? this.born) > 2.6;
    if (!q || h.sent?.(true) || done && this.age > 3.5) { const N = h.next(3.5), L = N.length ? N.sort((a, b) => b.speed - a.speed).slice(0, 3).flatMap(p => [p.a, p.b]).filter(i => i >= 0 && i !== s.id && h.at(i) && h.bolts(i)?.length) : [], F = L.sort((a, b) => { const A = h.at(a), B = h.at(b); return hypot(B.vx, B.vz) - hypot(A.vx, A.vz); })[0] ?? (this.first || !q ? h.star() : h.all().find(i => i !== s.id && h.bolts(i)?.length) ?? h.star()); s.id = F; s.moving = c.real; const B = h.bolts(F); if (!B?.length) return null; /* facing whoever is on the way */
      const p = N.find(p => p.a === F || p.b === F), O = p && h.at(p.a === F ? p.b : p.a), A = h.at(F); s.b = B[this.n % B.length]; if (O && A) { const x = O.x - A.x, z = O.z - A.z, l = hypot(x, z) || 1, f = (x * A.hx + z * A.hz) / l, g = (z * A.hx - x * A.hz) / l; s.b = B.reduce((a, b) => b.look[0] * f + b.look[2] * g > a.look[0] * f + a.look[2] * g ? b : a); } this.newShot('bolt'); }
    return mounted(this, s.id, s.b);
  },
  /* ---- from seat to seat: whoever is about to have the worst view */
  seat(c) {
    const h = this.host, s = this.s; if (h.unharmed?.(s.id) ?? true) s.fine = c.real; /* a crushed cab has little left to look at */ if (s.id === undefined || !h.at(s.id) || this.age > 5.5 || c.real - s.fine > 1.8 && this.age > 2 || h.sent?.(true)) { const N = h.next(3).sort((a, b) => b.speed - a.speed).flatMap(p => [p.a, p.b]).concat(h.past(2).reverse().map(p => p.a), h.star(), h.all()).filter(i => i >= 0 && h.at(i) && h.seats(i)?.length), i = N.find(i => i !== s.id && (h.unharmed?.(i) ?? true)) ?? N.find(i => i !== s.id) ?? N[0]; if (i === undefined) return null; s.id = i; const L = h.seats(i); s.k = L[this.n % 3 === 2 ? min(1, L.length - 1) : 0]; this.newShot('seat'); }
    this.out.who = s.id; this.out.seat = s.k; return mounted(this, s.id, s.k, c.look);
  },
  /* ---- plan view for the file */
  top(c) {
    const h = this.host, K = h.K, q = who(this, 1e9, true); if (!q) return null; if (!this.shot.name) { this.newShot('plan'); this.shot.name = 'plan'; const u = this.dir(q); this.s.up = h.axis ? [abs(u[1]) < .7 ? 0 : 1, 0, abs(u[1]) < .7 ? -1 : 0] : [1, 0, 0]; }
    const L = h.past(20), r = L.length ? min(46 * K, max(...L.map(p => hypot(p.x - q.x, p.z - q.z)).sort((a, b) => a - b).slice(0, max(1, L.length * .7 | 0)))) : 0, s = this.s; s.H ||= { x: 34 * K, v: 0 }; spring(s.H, (34 * K + q.len) + r * .7, .6, c.rt); this.out.tag = 'Exhibit A'; this.shot.cv ||= q.v.slice(); const H = s.H.x * (c.aspect < 1 ? 1.35 : 1);
    return { pos: [q.x, h.ground(q.x, q.z) + H, q.z], look: [q.x, q.y - 1, q.z], up: s.up, fov: 46, vel: this.carry(q), stiff: 2.2, group: q.group, loose: true };
  },
  /* ---- one camera on a very long wire: distance, bearing and height glide, nothing ever cuts */
  take(c) {
    const h = this.host, K = h.K, s = this.s, q = who(this, 5, true); if (!q) return null; if (!this.shot.name) { this.newShot('take'); this.shot.name = 'take'; } s.t = (s.t || 0) + c.rt; const u = this.dir(q), hit = h.past(4).length > 0, still = 1 - clamp(q.speed / 9), t = s.t;
    s.a = (s.a ?? atan2(u[1], u[0]) + PI - .8 * this.side) + c.rt * (.05 + .05 * still) * this.side; const R = ((hit ? 11 : 16 + 5 * sin(t * .13)) + 3 * still) * K + q.len * .7, y = (hit ? 3 : 4.6 + 2.4 * sin(t * .19)) * K + q.high * .6; s.R ||= { x: R, v: 0 }; s.y ||= { x: y, v: 0 }; spring(s.R, R, .7, c.rt); spring(s.y, y, .9, c.rt); const w = c.aspect < 1 ? 1.3 : 1, P = [q.x + cos(s.a) * s.R.x * w, max(h.ground(q.x, q.z), q.y - q.high) + s.y.x, q.z + sin(s.a) * s.R.x * w], look = q.p.slice(); this.lead(look, q, P, dist(P, look), 48, .16); this.shot.cv ||= q.v.slice();
    return { pos: P, look, fov: 48, vel: this.carry(q), stiff: 1.6, turn: 60, quick: 4, group: q.group, ride: 1, see: q.p };
  },

  /* ---- views to choose yourself */
  chase(c, n) {
    const h = this.host, K = h.K, q = who(this, 1e9, true); if (!q) return null; if (!this.shot.name) { this.newShot('chase' + n); this.shot = { name: 'chase', cv: q.v.slice() }; } const L = q.rear ?? q.len / 2, F = q.len / 2, a = q.g, u = [cos(a), sin(a)], up = q.high; const [b, y, sd, fov, ly] = [[L / K + 7.5, up * .55 / K + 2, 1.2, 56, .8], [L / K + 4, up * .25 / K + .8, 1.6, 66, .5], [L / K + 24, up * .5 / K + 13, 4, 42, 0], [-(F / K + 9), up * .3 / K + 1.6, 3, 54, .3]][n] || []; const w = (c.aspect < 1 ? 1.3 : 1) * K;
    const P = [q.x - u[0] * b * w - u[1] * sd * K, max(h.ground(q.x, q.z), q.y - up) + y * K, q.z - u[1] * b * w + u[0] * sd * K]; return { pos: P, look: [q.x + u[0] * (n < 2 ? 3 : 0) * K, q.y + ly * K, q.z + u[1] * (n < 2 ? 3 : 0) * K], fov, vel: this.carry(q), stiff: [3.4, 4, 2, 3][n], turn: 80, quick: 7, group: q.group, ride: 1, see: q.p };
  },
  ground(c, n) {
    const h = this.host, K = h.K, s = this.s, q = who(this, 4); if (!q) return null; const z0 = this.shot, d0 = z0.at ? hypot(q.x - z0.at[0], q.z - z0.at[2]) : 0; if (z0.at) watch(this, q, z0.at);
    if (!z0.at || s.next && d0 > 45 * K || d0 > [60, 80, 170][n] * K && this.age > 2 || (z0.bad > 1.4 && this.age > 3)) { const [rings, eye, from, ahead] = [[[19, 26, 14], 1.7, this.side * 1.2, 16], [[34, 46, 24], 1.2, 0, 10], [h.hill || [66, 85, 50], 9, this.side * 1.25, 10]][n]; const P = tripod(this, q, { rings, eye, from, ahead, person: n < 2 || h.hillStand, T: 2.5 }); this.newShot('stand' + n); if (!P) return null; this.shot = { at: P }; } s.next = false;
    const z = this.shot, d = dist(z.at, q.p), look = [q.x, q.y + q.high * .15, q.z], fov = lensFor(([15, 14, 40][n]) * K + q.len * .6, d, c.aspect, n === 2 ? 8 : 14, 62); this.lead(look, q, z.at, d, fov, .22); return { pos: z.at, look, fov, stiff: 2, turn: 120, quick: 8, zoomer: 3, group: q.group };
  },
  drone(c, n) {
    const h = this.host, K = h.K, q = who(this, 1e9, true); if (!q) return null; if (n === 1 && h.line) return h.line.call(this, c, q); if (!this.shot.name) { this.newShot('drone'); this.shot = { name: 'drone', cv: q.v.slice() }; const u = this.dir(q); this.s.a = atan2(u[1], u[0]) + PI - .7 * this.side; } const s = this.s, u = this.dir(q), v = soft(q.speed / 8), a1 = atan2(u[1], u[0]) + PI - .7 * this.side; s.a += c.rt * (.07 * (1 - v) * this.side + clamp(near(a1 - s.a), -.4, .4) * v * .5); const R = (25 * K + q.len * .5) * (c.aspect < 1 ? 1.2 : 1), P = [q.x + cos(s.a) * R, h.ground(q.x, q.z) + (12 + q.high) * K, q.z + sin(s.a) * R], look = q.p.slice(); this.lead(look, q, P, dist(P, look), 52, .2);
    return { pos: P, look, fov: 52, vel: this.carry(q), roll: .03 * sin(c.real * .3), stiff: 1.6, turn: 50, quick: 4, group: q.group, ride: 1, see: q.p };
  },
  over(c) {
    const h = this.host, K = h.K, q = who(this, 1e9, true); if (!q) return null; if (!this.shot.name) { this.newShot('over'); this.shot = { name: 'over', cv: q.v.slice(), u: this.dir(q).slice() }; } const u = this.dir(q), z = this.shot, e = 1 - exp(-c.rt * .6), w = [mix(z.u[0], u[0], e), mix(z.u[1], u[1], e)], l = hypot(...w) || 1; z.u = [w[0] / l, w[1] / l]; const H = (38 * K + q.len) * (c.aspect < 1 ? 1.1 : 1), r = c.aspect < 1 ? .12 : 0;
    /* upright: the road runs up the picture; lying down: along it */ const up = c.aspect < 1 ? [z.u[0], 0, z.u[1]] : [z.u[1], 0, -z.u[0]], x = q.x + z.u[0] * 7 * K * soft(q.speed / 9) - up[0] * H * r, y = q.z + z.u[1] * 7 * K * soft(q.speed / 9) - up[2] * H * r; return { pos: [x, max(h.ground(q.x, q.z), q.y - q.high) + H, y], look: [x, q.y - 1, y], up, fov: 46, vel: this.carry(q), stiff: 2, group: q.group, loose: true };
  },
  inside(c, n) { const h = this.host, q = who(this, 1e9); if (!q) return null; const L = h.seats(this.s.id); if (!L?.length) return null; const k = L[min(n, L.length - 1)]; if (this.s.k !== k.name || this.s.next) { this.s.k = k.name; this.s.next = false; this.newShot('inside'); } this.out.who = this.s.id; this.out.seat = k; return mounted(this, this.s.id, k, c.look); },
  rescue(c, n) { const h = this.host, W = h.helpShot?.(); if (W) { if (this.shot.wid !== W.id) { this.newShot('rescue'); this.shot.name = 'rescue'; this.shot.wid = W.id; } return { pos: W.p, look: W.t, fov: W.fov, stiff: 3, turn: 60, ride: 1, see: W.t }; } if (this.shot.wid) this.shot = {}; const f = h.help?.(); if (!f) return null; const s = this.s; if (!this.shot.name) { this.newShot('rescue'); this.shot.name = 'rescue'; s.a = this.rnd() * 6; s.f = f.map(x => ({ x, v: 0 })); } s.f.forEach((q, i) => spring(q, f[i], 1.4, c.rt)); const F = s.f.map(q => q.x); if (dist(F, f) > 80) this.shot = {}; s.a += c.rt * .06; const R = 15, at = () => [F[0] + cos(s.a) * R, h.ground(F[0], F[2]) + 5.5, F[2] + sin(s.a) * R]; if (h.walled) for (let i = 0; i < 12 && h.walled(at(), F); i++) { s.a += .52; this.jump = true; } /* on their side of the wall */ const P = at(); return { pos: P, look: [F[0], F[1] + .5, F[2]], fov: 50, stiff: 1.4, turn: 40, ride: 1, see: F }; },
  place: placed,
};
