/* The camera crew that every mode can hire. A mode describes its world; the crew decides where to stand, when to cut and how to move.

     const C = new Studio(host)
     C.frame(id, view, f) -> shot | null     one picture. id: 'auto', a style (list.js), 'chase', 'ground', 'drone', 'over', 'place'
        f: { rt, real, now, speed, aspect }  seconds since the last picture, of the wall clock and of the world; time scale; width / height
        shot: { p, d, r, f, u }              place, direction, roll, lens (degrees), up; or { p, q, f } with a full orientation
              + tag (a caption or ''), slow (time scale it asks for, or 0), cut (true on the first picture of a shot), sharp (a lens right in the metal)
     C.cut()                                 start over with the next picture
     C.subject, C.point                      id of what it is looking at, or the place itself        C.kind   name of the shot, for tests
     C.handover(p, d, fov)                   glide on from there instead of cutting

     C.eye                                   where the lens is meant to look, or null when it is bolted to something

   host, everything in metres and seconds, positions as [x, y, z]:
     star()               id of what matters most just now, or -1
     at(id)               { x, y, z, vx, vy, vz, hx, hz, len, high, group, show } or null; show: how much of it a close picture needs, if not all; hx, hz is where its nose points
     all()                ids of what is worth a look: wrecks first, then whatever moves near the action
     next(sec)            who will hit whom: see predict.js. In a replay it knows.
     past(sec)            what has happened in the last seconds: [{ t, x, y, z, e, a, b }], e the violence in m/s, oldest first
     ground(x, z)         height of the ground           inside(p, pad, ahead, group)   is something there, `ahead` seconds from now? (leaving out one group)
     ray(a, b, group, ahead)   how much is in the way: 0 clear .. 1 nothing to see, leaving out one group
     stand(x, z)          may a person stand there without being run over?       axis(x, z)   [ux, uz] of the road, or null
     frameOf(id)          { p, x, y, z } place and axes (nose, roof, right) of a thing, for cameras bolted to it
     bolts(id)            [{ p, look, fov }] places on it for a camera, in its own axes       seats(id)   likewise for people inside, unharmed(id)  is the inside fit to be seen?
     watching(q)          optional: told whom we film, so that it can prepare        K   size of things here: 1 for a car                       skip                 optional: kinds of shot that make no sense here
     ceil, reach          optional, indoors: how high a camera may go, and how far away        brisk  optional: how much faster it may turn
     far(p)   optional: keep the lens inside the world
     level(x, z, q)       optional: the height a camera's own is counted from, if that is not the ground (beside an abyss)
     spots(x, z, rings)   optional: special places for a tripod about there, [[x, y, z], ...]   */
import { sin, cos, tan, atan, atan2, hypot, abs, min, max, exp, PI, floor, sqrt, sign, D, clamp, mix, soft, near, dist, flat, add, blend, noise, spring, ease, Mount } from './kit.js';
import { DIRECTING, calm } from './impact.js';

/* A kind of shot is a list of places relative to the subject: [ahead, aside, up], in car lengths of K; the best one wins.
   ride: goes along with the subject. wide: metres across the picture. w: how much we like it anyway. */
export const KINDS = {
  /* calm and wide enough to understand */
  high: { at: [[34, 30, 15], [44, 26, 17], [22, 36, 15], [-26, 32, 16], [30, 22, 21]], wide: 44 },
  bank: { at: [[14, 27, 6.5], [26, 26, 7], [36, 26, 8], [-14, 27, 7], [20, 34, 9]], wide: 34 },
  fly: { ride: 1, at: [[8, 25, 9], [-9, 26, 10], [2, 30, 12], [15, 22, 10], [-16, 22, 12]], wide: 38, drift: [-1.1, 0, .12] },
  road: { at: [[62, 5, 9], [74, 9, 12], [54, -4, 10], [48, 10, 13]], wide: 32 },
  crane: { ride: 1, at: [[20, 26, 22], [-18, 28, 22], [6, 32, 24]], wide: 50, drift: [0, 0, .5] },
  /* tight */
  low: { at: [[9, 3.4, .5], [11, -3.4, .6], [7, 4.6, .6], [13, 2.4, .8], [-7, 4, .6], [10, 5.5, 1.2], [8, -5, 1.4]], wide: 11, tilt: .09 },
  chase: { ride: 1, at: [[-8, 0, 1.9], [-8.5, 1.5, 2.6], [-9, -1.5, 3.4], [-8, 0, 4.4]], wide: 11, turn: 90 },
  ditch: { at: [[9, 8, .9], [14, 7, .8], [-8, 8, .9], [12, 11, 1.4], [5, 10, 2]], wide: 14, tilt: -.07 },
  wheel: { ride: 1, at: [[2, 4.3, .5], [-2, 4.3, .5], [3.5, -4.4, .6], [2, 4.6, 2.2], [-5, 3, 2.6]], wide: 9, turn: 90 },
  over: { ride: 1, at: [[-7, 3, 13], [-4, 7, 15], [6, 4, 14]], wide: 19 },
  /* everything */
  heli: { ride: 1, at: [[-34, 56, 30], [30, 60, 32], [4, 66, 34]], wide: 96, orbit: .045 },
  along: { ride: 1, at: [[-56, 12, 20], [58, 12, 20], [64, 24, 24]], wide: 84, drift: [1.6, 0, .1] },
  far: { at: [[40, 62, 18], [10, 64, 18], [-44, 60, 20], [70, 52, 22]], wide: 88 },
};
/* what is needed for one picture of this width at this distance; upright screens show less width and more height */
export const lensFor = (wide, d, aspect, lo = 8, hi = 64) => clamp(2 * atan(wide / (2 * max(d, .5) * (aspect < 1 ? max(aspect, .42) * 1.55 : clamp(aspect, 1, 1.9)))) / D, lo, hi);

export class Studio {
  constructor(host) { this.host = host; this.m = new Mount(); this.id = ''; this.n = 0; this.seed = 11; this.kind = ''; this.subject = -1; this.side = 1; this.s = {}; this.lift = { x: 0, v: 0 }; this.recent = []; this.stats = { planned: 0, came: 0 }; this.point = null; this.out = { p: this.m.p, d: this.m.d, u: this.m.u, r: 0, f: 45, q: null, tag: '', slow: 0, cut: true, sharp: false }; }
  rnd() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  cut() { this.want = true; }
  handover(p, d, f) { this.m.from(p, d, f); this.glide = true; }
  get age() { return this.c.real - this.born; }
  calm(c, ab) { return calm.call(this, c, ab); }

  frame(id, view, f) {
    const c = this.c = f, o = this.out, key = id + ':' + (view | 0);
    if (this.want || key !== this.key || abs(f.now - (this.was ?? f.now)) > 1.5 * max(1, f.speed)) { this.key = key; this.s = {}; this.born = c.real; this.kind = ''; this.first = true; this.sideAt = -99; this.S = null; this.recent.length = 0; this.want = false; this.newShot('0'); if (this.glide) { this.jump = false; this.first = false; this.glide = false; } }
    this.was = f.now; o.tag = ''; o.slow = 0; o.q = null; o.sharp = false; this.point = null;
    const q = id === 'auto' ? DIRECTING[view | 0].call(this, c) : STYLE[id]?.call(this, c, view | 0); if (!q) return null;
    o.cut = !!this.jump; this.jump = false; this.first = false;
    if (q.basis) { this.eye = null; this.bolt(q, o.cut); return o; } this.eye = q.look;
    q.pos = this.free(q, c); if (this.host.brisk) { q.turn = (q.turn ?? 60) * this.host.brisk; q.quick = (q.quick ?? 6) * 1.5; } this.m.to(q, c.rt, o.cut); o.p = this.m.p; o.f = this.m.f; o.r = this.m.r; o.u = q.up || UP;
    if (q.up) { const d = [0, 1, 2].map(k => q.look[k] - this.m.p[k]), l = hypot(...d) || 1; o.d = d.map(v => v / l); } else o.d = this.m.d;
    return o;
  }
  /* begins a shot: everything it remembers is forgotten, the lens jumps */
  newShot(kind) { this.kind = kind; this.shot = {}; this.born = this.c.real; this.jump = true; this.n++; this.lift.x = this.lift.v = 0; this.hid = 0; this.stepped = -9; this.look = null; }

  /* ---- the subject -------------------------------------------------------------------------------------------------------- */
  /* position of what we film; when the interest passes to something else within one shot, the aim glides over */
  aim(id, w = 3) {
    const h = this.host, q = h.at(id), c = this.c; if (!q) return this.S; h.watching?.(q);
    if (this.S && id !== this.subject && !this.jump) { const L = this.S; this.slip = [0, 1, 2].map(k => ({ x: [L.x, L.y, L.z][k] - [q.x, q.y, q.z][k], v: 0 })); this.slipV = [L.vx - q.vx, L.vy - q.vy, L.vz - q.vz]; }
    if (this.jump) this.slip = null;
    this.subject = id;
    if (this.slip) { let l = 0; for (const s of this.slip) { spring(s, 0, w, c.rt); l += abs(s.x); } q.x += this.slip[0].x; q.y += this.slip[1].x; q.z += this.slip[2].x; if (l < .05) this.slip = null; }
    /* heading of travel, slow to change: a spin must not swing the camera round */
    const v = hypot(q.vx, q.vz); let g = this.head; const want = v > 2.5 ? atan2(q.vz, q.vx) : g ?? atan2(q.hz, q.hx);
    if (g === undefined || this.jump) g = want; else g += clamp(near(want - g) * (1 - exp(-c.rt * 1.6)), -c.rt * .8, c.rt * .8); this.head = g; q.g = g; q.speed = v; q.p = [q.x, q.y, q.z]; q.v = [q.vx, q.vy, q.vz];
    return this.S = q;
  }
  /* along the road where there is one: cameras line up with it, not with a car that is going sideways */
  dir(q) { const a = this.host.axis?.(q.x, q.z), g = q.g; if (!a) return [cos(g), sin(g)]; const k = q.speed > 2.5 ? a[0] * cos(g) + a[1] * sin(g) : a[0] * q.hx + a[1] * q.hz; if (abs(k) < .4 && this.way) return this.way; return this.way = k < 0 ? [-a[0], -a[1]] : a; }

  /* ---- where to stand -------------------------------------------------------------------------------------------------------- */
  spot(q, off, u, sd, K) { const a = off[0], l = max(0, (a < 0 ? q.rear ?? q.len / 2 : q.len / 2) - 2.3 * K) / K * (a > 1 ? 1 : a < -1 ? -1 : 0); /* long things need more room at that end */ off = l ? [a + l, off[1], off[2]] : off; if (this.host.reach) { const f = min(1, this.host.reach / (hypot(off[0], off[1]) * K + .1)); if (f < 1) off = [off[0] * f, off[1] * f, off[2] * f]; } const x = q.x + (u[0] * off[0] - u[1] * off[1] * sd) * K, z = q.z + (u[1] * off[0] + u[0] * off[1] * sd) * K, g = this.host.level ? this.host.level(x, z, q) : this.host.ground(x, z), foot = q.y - q.high * .6, up = off[2] * (off[2] < 3 ? 1 : K); return [x, g + max(.5, up) + max(0, foot - this.host.ground(q.x, q.z) - 1.2 * K), z]; }
  /* the best of the places of one kind. lead: seconds the subject is given to come into the picture */
  choose(q, name, { goal, T = 2.6, strict } = {}) {
    const h = this.host, k = KINDS[name], K = h.K, u = this.dir(q), c = this.c; let best = null, bs = 1e9; const v = q.v, keep = c.real - this.sideAt < 25 && !strict;
    for (let i = 0; i < k.at.length; i++) for (const sd of keep ? [this.side, -this.side] : [1, -1]) {
      const lead = k.ride ? 0 : min(1.1, 20 / (q.speed + 1)), base = { x: q.x + v[0] * lead, y: q.y, z: q.z + v[2] * lead, high: q.high }, P = this.spot(base, k.at[i], u, sd, K); let w = i * .25 + (sd !== this.side ? keep ? 4 : .3 : 0) + this.rnd() * .6;
      if (h.far && h.far(P)) w += 30; if (!k.ride && k.wide < 20 && q.speed > 42) w += 8; /* nobody can turn a camera fast enough beside this */ if (!k.ride && P[1] < h.ground(P[0], P[2]) + 3 && h.stand && !h.stand(P[0], P[2])) w += k.wide < 20 ? .6 : 3;
      for (const t of [0, .4, .8, 1.3, 1.9, T]) { const A = k.ride ? add(P, v, t) : P, B = goal && t >= goal.t ? [goal.x, goal.y + .6, goal.z] : add(q.p, v, t); B[1] += q.high * .4; if (h.inside(A, k.wide < 20 ? .9 : 1.6, t)) w += t < 1 ? 14 : 8; w += h.ray(A, B, q.group, t) * (t < 1 ? 5 : 3); if (t < 2) w += this.clutter(A, B, t, q.group) * .7; if (w > bs) break; }
      if (w < bs) { bs = w; best = { P, off: k.at[i], sd, name, w }; }
    }
    return best;
  }
  /* something large right in front of the lens spoils a picture even when the subject itself can be seen past it */
  clutter(P, B, t, group) { const h = this.host, d = dist(P, B); let n = 0; for (const s of [5, 11]) { if (s * 1.6 > d) break; const k = s / d, A = [mix(P[0], B[0], k), 0, mix(P[2], B[2], k)]; A[1] = max(mix(P[1], B[1], k) - s * .14, h.ground(A[0], A[2]) + .4); if (h.inside(A, .5 + s * .1, t, group)) n++; } return n; }
  /* start whichever kind on the list sees best, but not the one we have just had */
  begin(q, list, opt = {}) {
    if (this.host.skip) list = list.filter(k => !this.host.skip.includes(k));
    let b = null; const n = list.length, s0 = this.n; for (let i = 0; i < n; i++) { const name = list[(s0 + i) % n]; if (n > 2 && this.recent.includes(name)) continue; const r = this.choose(q, name, opt); if (!r) continue; r.w += i * .5; if (!b || r.w < b.w) b = r; if (b.w < 1.8) break; }
    b ||= this.choose(q, list[0], opt); this.recent.push(b.name); while (this.recent.length > max(0, min(2, n - 2))) this.recent.shift(); if (b.sd !== this.side || this.sideAt < 0) { this.side = b.sd; this.sideAt = this.c.real; }
    const S = this.S; this.newShot(b.name); this.S = S; this.slip = null; const u = this.dir(q); this.shot = { ...b, u, at: b.P, K: this.host.K, cost: b.w }; return b;
  }
  /* one picture of the shot begun before. part: how far the subject is moved back to leave room in front of it */
  hold(q, { room = .2, wide, goal, stiff } = {}) {
    const s = this.shot, k = KINDS[s.name], c = this.c, h = this.host, K = h.K, t = this.age; let P = s.at;
    if (k.ride) { const u0 = this.dir(q), e = 1 - exp(-c.rt * 1.1); s.u = [mix(s.u[0], u0[0], e), mix(s.u[1], u0[1], e)]; const l = hypot(...s.u) || 1; s.u = [s.u[0] / l, s.u[1] / l]; const dr = k.drift || [0, 0, 0]; let off = [s.off[0] + dr[0] * t, s.off[1] + dr[1] * t, s.off[2] + dr[2] * t]; if (k.orbit) { const a = k.orbit * t * s.sd, x = off[0], y = off[1]; off = [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a), off[2]]; } P = this.spot(q, off, s.u, s.sd, K); }
    else this.aside(q, s);
    P = k.ride ? P : s.at; const d = dist(P, q.p), W = (wide || k.wide) * K, fov = lensFor(max(W, (q.show ?? q.len) * 1.25), d, c.aspect); const look = goal ? blend(q.p, goal, .5) : q.p.slice(); look[1] += q.high * .15;
    this.lead(look, q, P, d, fov, room);
    return { pos: P, look, fov, roll: (k.tilt || 0) * s.sd, vel: k.ride ? this.carry(q) : null, stiff: stiff || (k.ride ? 2.4 : 1.5), turn: k.turn || 45, group: q.group, ride: k.ride, quick: k.wide < 20 ? 8 : 5 };
  }
  /* the speed of the subject as the camera feels it: a crash stops a car at once, a camera takes half a second */
  carry(q) { const s = this.shot, e = 1 - exp(-this.c.rt * (this.c.speed || 1) * 5); if (!s.cv) s.cv = q.v.slice(); for (let k = 0; k < 3; k++) s.cv[k] += (q.v[k] - s.cv[k]) * e; const g = this.c.speed, off = [0, 1, 2].map(k => s.cv[k] * g); return off; }
  /* room in front of what moves; the subject stays in the middle third. On an upright phone the foot of the picture is under the buttons */
  lead(look, q, P, d, fov, room) {
    const c = this.c, T = tan(fov * D / 2), k = soft((q.speed - 1.5) / 9), s = this.shot; const x = P[0] - q.x, z = P[2] - q.z, l = hypot(x, z) || 1; let across = (-z * q.vx + x * q.vz) / l / (q.speed + .1); const want = across * k * room * T * d * min(c.aspect, 1.9); s.ld ||= { x: want, v: 0 }; spring(s.ld, want, 1.6, c.rt); look[0] += -z / l * s.ld.x; look[2] += x / l * s.ld.x; look[1] -= T * d * (c.aspect < 1 ? .16 : .05);
  }
  /* something has stopped in front of the lens: one step to where it can see, taken calmly */
  aside(q, s) {
    const c = this.c, h = this.host; if (!(c.real >= (s.ck || 0))) return; s.ck = c.real + .15; const at = add(q.p, [0, q.high * .4, 0]), w = h.ray(s.at, at, q.group, 0); this.hid = w > .5 ? this.hid + .15 : max(0, this.hid - .3); if (this.hid < .45 || c.real - this.stepped < 2.2) return;
    this.stepped = c.real; this.hid = 0; let best = null, bs = .5; const x = s.at[0] - q.x, z = s.at[2] - q.z, y0 = s.at[1] - h.ground(s.at[0], s.at[2]);
    for (const a of [0, .18, -.18, .36, -.36, .6, -.6]) for (const up of [0, 1.5, 3.5, 7]) { const X = q.x + x * cos(a) - z * sin(a), Z = q.z + x * sin(a) + z * cos(a), P = [X, h.ground(X, Z) + y0 + up, Z]; const k = abs(a) * .3 + up * .03 + (h.inside(P, 1.2, .5) ? 2 : 0) + h.ray(P, at, q.group, .3); if (k < bs) { bs = k; best = P; } } if (best) s.at = best; else s.blind = true;
  }
  /* last word on every shot: not in the ground, not in anything, and over whatever stands in front of a camera that travels */
  free(q, c) {
    const h = this.host, P = q.pos.slice(), pad = q.pad || .7; if (q.loose) { if (h.ceil) P[1] = min(P[1], h.ceil + (q.up ? 5 : 0)); return P; } let up = 0;
    if (c.real >= (this.fck || 0) || this.jump) {
      this.fck = c.real + .1; const at = q.see || q.look; for (const L of [0, .8, 1.8, 3.2, 5, 8, 12]) { up = L; const A = [P[0], P[1] + L, P[2]]; if (h.inside(A, pad, 0) || h.inside(q.ride && this.S?.v ? add(A, this.S.v, .35) : A, pad, .35) /* one that rides along will have moved on as well */ || !q.ride && (h.inside(A, pad, .7) || h.inside(A, pad, 1.05))) continue; if (q.ride && h.ray(A, at, q.group ?? -9, 0) > .5) continue; break; } if (up === 12 && q.ride) up = 0; /* coming at us: rise in good time, and come down slowly */ this.up = up;
    }
    if (this.jump) { this.lift.x = this.up; this.lift.v = 0; } else spring(this.lift, this.up, this.up > this.lift.x ? 5.5 : 1.2, c.rt); P[1] += this.lift.x; if (h.ceil && P[1] > h.ceil) { const over = P[1] - h.ceil; P[1] = h.ceil; if (over > 1 && !q.up) for (const k of [0, 2]) P[k] += (P[k] - q.look[k]) * min(.25, over / 30); } const g = h.ground(P[0], P[2]) + min(q.floor ?? h.floor ?? .45, h.ceil ?? 1e9); if (P[1] < g) P[1] = g; return P;
  }
  /* bolted to something: takes on its place at once and its attitude a moment later, which takes the sting out of a blow */
  bolt(q, cut) {
    const o = this.out, [X, Y, Z] = q.basis, m = [Z[0], Y[0], -X[0], Z[1], Y[1], -X[1], Z[2], Y[2], -X[2]]; /* columns: right, up, back */
    const Q = quat(m), e = cut || !this.bq ? 1 : 1 - exp(-this.c.rt * (q.quick || 16)), b = this.bq ||= Q.slice(); let s = b[0] * Q[0] + b[1] * Q[1] + b[2] * Q[2] + b[3] * Q[3] < 0 ? -1 : 1, l = 0; for (let k = 0; k < 4; k++) { b[k] += (Q[k] * s - b[k]) * e; l += b[k] * b[k]; } l = sqrt(l); for (let k = 0; k < 4; k++) b[k] /= l;
    o.p = q.pos; o.q = b; o.f = q.fov; o.r = 0; o.sharp = true; this.m.fresh = true; if (!cut) return; this.bq = Q;
  }
}
export const UP = [0, 1, 0];
/* rows of a matrix whose columns are right, up and back, as a quaternion */
function quat(m) {
  const [a, b, c, d, e, f, g, h, i] = m, t = a + e + i; let q; if (t > 0) { const s = sqrt(t + 1) * 2; q = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]; } else if (a > e && a > i) { const s = sqrt(1 + a - e - i) * 2; q = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]; } else if (e > i) { const s = sqrt(1 + e - a - i) * 2; q = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]; } else { const s = sqrt(1 + i - a - e) * 2; q = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s]; } return q;
}
import { STYLE } from './styles.js';
