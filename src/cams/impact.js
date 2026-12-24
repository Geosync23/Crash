/* The directors. Classic, Action and Wide follow the story; Impact and Impact, drone work out where the next collision will be and
   are there before it happens; Blame is a single shot that goes from whoever hits to whoever is hit.
   Each is a function run by Studio (this = the studio), one call for a picture. Aircraft, cars and ship keep directors of their own for
   the first three and use only the last three from here. */
import { sin, cos, atan2, hypot, abs, min, max, exp, PI, sqrt, D, clamp, mix, soft, near, dist, flat, add, blend, spring, noise } from './kit.js';
import { lensFor, KINDS } from './studio.js';

const CLASSIC = { kinds: ['high', 'fly', 'bank', 'road', 'crane'], open: ['high', 'crane'], least: 3, most: 5.2, calm: 7, room: .22, jump: 55 };
const ACTION = { kinds: ['low', 'chase', 'ditch', 'wheel', 'low', 'over', 'wheel'], open: ['chase', 'low'], least: 1.7, most: 3.6, calm: 4.5, room: .12, jump: 14 };
const WIDE = { kinds: ['heli', 'far', 'along'], open: ['heli'], least: 6, most: 11, calm: 14, room: .12, jump: 160 };

/* ---- the story: who to look at ------------------------------------------------------------------------------------------------
   The front of a chain reaction is where the next blow falls, not where the first one was. Take the hardest of what is about to
   happen and what has just happened, prefer what is close to where we are already looking, and stay with it for the whole shot. */
function story(S, c) {
  const h = S.host, here = S.S, L = [], add1 = (id, w, x, z, t) => { if (id >= 0 && h.at(id)) L.push([id, w, x, z, t]); };
  for (const q of h.next(2.6)) if (q.t > .15) add1(q.a >= 0 ? q.a : q.b, power(q) * (q.t < 1.8 ? 1.25 : .8), q.x, q.z, q.t);
  for (const q of h.past(3)) add1(q.a, q.e * 1.1 * (1 - (c.now - q.t) / 4), q.x, q.z, 0);
  let b = null, bs = 0; for (const [id, w, x, z, t] of L) { const s = w / (1 + (here ? hypot(x - here.x, z - here.z) / 90 : 0)); if (s > bs) { bs = s; b = { id, w, x, z, t }; } }
  return b;
}
/* how much there is to see in a collision that has not happened yet: speed counts, and so does the weight of the lighter one */
const power = q => q.speed * clamp((q.mass / 700) ** .25, .6, 1.7) * (q.sure ?? 1);

function direct(spec) {
  return function (c) {
    const h = this.host, s = this.s, age = this.age, st = this.first ? null : this.shot; let q = null;
    if (s.id === undefined) { s.id = h.star(); s.n = 0; }
    if (!h.at(s.id)) { s.id = h.star(); s.gone = true; }
    /* time for something else? never early, and best on a blow */
    let next = !st?.name || s.gone && age > 1.2; const hot = h.past(6).length > 0, near1 = this.S && h.past(.35).some(p => hypot(p.x - this.S.x, p.z - this.S.z) < 40 && p.e > 5 && c.now - p.t > .12);
    const most = hot ? spec.most : spec.calm; if (!next && age > spec.least && c.speed > .02) { if (age > most || this.shot.blind && age > spec.least) next = true; else if (near1 && age > spec.least + .5) next = true; }
    const star = h.star(); if (!next && star !== s.id && star !== s.star && age > max(1.5, spec.least * .6)) { const a = h.at(star); if (a && h.sent?.()) { s.id = star; next = true; } } s.star = star; /* the person has asked for something: go and look */
    if (next) {
      s.gone = false; const b = story(this, c); let id = b ? b.id : star; const a = h.at(id), o = h.at(s.id); if (o && a && !h.sent?.() && hypot(o.vx, o.vz) > 6 && b?.t !== 0 && hypot(a.x - o.x, a.z - o.z) < 12) id = s.id; /* the same corner: stay with whom we know */ if (h.sent?.(true)) id = star;
      s.id = id >= 0 ? id : s.id; this.jump = true; this.slip = null; q = this.aim(s.id); if (!q) return null; s.n++; this.begin(q, s.n === 1 ? spec.open : spec.kinds, { strict: spec === ACTION }); this.jump = true;
    } else q = this.aim(s.id); if (!q) return null; return this.hold(q, { room: spec.room });
  };
}

/* ---- Impact ----------------------------------------------------------------------------------------------------------------------- */
/* places round the spot where it will happen: angle to the way they travel, distance, height of the eye */
const CLOSE = [[1.2, 10, 1], [.8, 11, 1.1], [1.7, 10, 1.3], [.45, 13, 1.5], [2.3, 11, 1.4], [1.1, 12, 2.6], [.6, 14, 3], [1.9, 12, 3], [.25, 15, 3.4], [2.8, 13, 3.2], [1.3, 13, 4.6], [.7, 15, 5]];
const ABOVE = [[1.1, 27, 15], [.7, 29, 17], [1.6, 26, 16], [2.2, 28, 17], [.35, 31, 19], [2.7, 30, 19]];
function target(S, c, ab) {
  const h = S.host, L = h.next(4.2), now = S.shot.goal; let b = null, bs = 0;
  for (const q of L) {
    if (q.t < .35) continue; const lead = q.t / max(c.speed, .3); let w = power(q) * (lead < .8 ? .4 : lead < 1.4 ? .8 : lead < 3.4 ? 1 : .65);
    if (now) { const d = hypot(q.x - now.x, q.z - now.z); w *= d < 30 ? 1.3 : d > 160 ? .7 : 1; } if (w > bs) { bs = w; b = q; }
  }
  return bs > (ab ? 2.2 : 3) ? { ...b, w: bs } : null;
}
function place(S, g, c, ab) {
  const h = S.host, A = h.at(g.a), B = h.at(g.b), K = h.K, f = A && B ? (hypot(A.vx, A.vz) > hypot(B.vx, B.vz) ? A : B) : A || B; if (!f) return null; const u = atan2(f.vz, f.vx), big = max(A?.len || 0, B?.len || 0), P0 = [g.x, g.y + .5 * K, g.z]; let best = null, bs = 1e9;
  for (const [a, r0, y] of ab ? ABOVE : CLOSE) for (const sd of [S.side, -S.side]) {
    const r = r0 * K * (h.room || 1) + (ab ? big * .8 : max(0, big - 5 * K) * .45), x = g.x + cos(u + a * sd) * r, z = g.z + sin(u + a * sd) * r, P = [x, max(h.ground(x, z), g.y - 3) + (ab ? y * K + big * .5 : y), z]; let w = (ab ? 0 : max(0, y - 1.5) * .3) + (sd !== S.side ? .8 : 0) + S.rnd() * .4; if (h.far?.(P)) w += 30;
    for (const k of [0, .3, .6, .85, 1, 1.25, 1.5]) if (h.inside(P, ab ? 2 : 1.3, g.t * k)) w += k > 1.1 ? 3 : 6; for (const k of [.35, .75, 1]) w += h.ray(P, k < 1 && f ? add([f.x, f.y + f.high * .3, f.z], [f.vx, 0, f.vz], g.t * k) : P0, f.group, g.t * k) * (k === 1 ? 6 : h.room ? 3 : 1.4); w += S.clutter(P, P0, g.t, f.group) * 1.2; if (w < bs) { bs = w; best = P; }
  }
  return { P: best, w: bs, f: hypot(A?.vx || 0, A?.vz || 0) > hypot(B?.vx || 0, B?.vz || 0) || !B ? g.a : g.b };
}
function impact(ab) {
  return function (c) {
    const h = this.host, s = this.s; let g = this.shot.goal; const age = this.age, name = ab ? 'above' : 'close';
    if (g) { /* keep the sums up to date: the same two, or whoever else arrives at the same spot */
      if (g.t0 === undefined && c.real >= (s.ck2 || 0)) { s.ck2 = c.real + .1; const far = h.room ? 60 * h.K : ab ? 24 : 13; /* something that falls out of the sky changes its mind more often than a car */ const L = h.next(3); const q = L.find(q => q.a === g.a && q.b === g.b || q.a === g.b && q.b === g.a) || L.find(q => hypot(q.x - g.x, q.z - g.z) < 9 && q.t < 2.2); if (q && h.room && q.t > .9 && age > 1.2 && dist([q.x, q.y, q.z], g.at) > 45 * h.K) { s.nextG = q; g = null; } else if (q && dist([q.x, q.y, q.z], g.at) < far) { g.when = c.now + q.t; g.x = q.x; g.y = h.room ? q.y : g.y; g.z = q.z; g.a = q.a; g.b = q.b; } }
      if (g) { const near1 = (ab ? 22 : 11) * (h.room ? 5 * h.K : 1), L = h.past(.5).filter(q => q.t > g.from && hypot(q.x - g.x, q.z - g.z) < near1); if (L.length && g.t0 === undefined) this.stats.came++; if (L.length && (g.t0 === undefined || c.now > g.t0 + .4)) { g.t0 ??= L[0].t; g.last = c.now; g.real ??= c.real; }
      const over = g.t0 !== undefined ? c.now > g.last + (ab ? 2 : 1.5) && c.real > g.real + 1.9 : c.now > g.when + .9, ok = age > (ab ? 3 : 1.9); if (over && ok || age > 11) { const n = target(this, c, ab); if (n || age > (g.t0 !== undefined ? 6 : 2.6)) g = null, s.nextG = n; } }
    }
    const idle = this.kind !== name; if (!g && (idle ? age > (this.first ? 0 : 2.2) || !this.shot.name : true)) {
      const n = s.nextG || target(this, c, ab); s.nextG = null; const p = n && place(this, n, c, ab);
      if (p && p.w < (ab ? 5.2 : 6.5)) {
        this.stats.planned++; const G = { ...n, from: c.now, when: c.now + n.t, at: [n.x, n.y, n.z] }, d = this.kind === name && this.shot.P ? dist(p.P, this.m.p) : 1e9; this.subject = p.f;
        if (ab && d < 55 && age > 1) { const z = this.shot; this.shot = { P: p.P, goal: G, f: p.f, a: 0, ld: z.ld, lk: z.lk }; this.born = c.real; } /* near enough to glide there */ else { this.newShot(name); this.shot = { P: p.P, goal: G, f: p.f, a: 0 }; }
        g = G;
      }
    }
    if (!g) { /* nobody is about to hit anybody: an unhurried look at the state of things */ return this.calm(c, ab); }
    const z = this.shot, P = z.P.slice(), A = h.at(z.f), til = (g.t0 !== undefined ? 0 : max(0, g.when - c.now)); let L = [g.x, g.y + (ab ? 0 : .3), g.z];
    if (A) { const k = h.room ? .62 + .2 * clamp(til / 2) : clamp(til / 1.6) * (ab ? .35 : .5); L = blend(L, [A.x, A.y + A.high * .2, A.z], k); } if (g.t0 !== undefined && A) { const d = hypot(A.x - g.x, A.z - g.z), e = soft((c.now - g.t0) / .7) * clamp(.6 + d * .05, .6, 1); if (d < 40 * max(1, h.K) * (h.room || 1)) L = blend(L, [A.x, A.y, A.z], e); }
    /* the place itself stays in the picture while we wait for them */
    if (g.t0 === undefined && !h.room) { const G = [g.x - P[0], g.y - P[1], g.z - P[2]], V = L.map((v, i) => v - P[i]), a = Math.acos(clamp((G[0] * V[0] + G[1] * V[1] + G[2] * V[2]) / hypot(...G) / hypot(...V), -1, 1)), room = .55 * Math.atan(Math.tan(this.m.f * D / 2) * min(1.6, c.aspect)); if (a > room) L = blend([g.x, g.y + .3, g.z], L, room / a); }
    z.lk ||= L.map(x => ({ x, v: 0 })); z.lk.forEach((q, i) => spring(q, L[i], 5, c.rt)); L = z.lk.map(q => q.x); z.t = (z.t || 0) + c.rt; const d = dist(P, L);
    if (ab) { const a = .035 * z.t * this.side, x = P[0] - g.x, zz = P[2] - g.z; P[0] = g.x + x * cos(a) - zz * sin(a); P[2] = g.z + x * sin(a) + zz * cos(a); P[1] -= min(5, z.t * .5) * h.K; } else { P[0] += (L[0] - P[0]) / d * min(1.4, z.t * .22) * h.K; P[2] += (L[2] - P[2]) / d * min(1.4, z.t * .22) * h.K; }
    /* slow motion, eased in just before */
    const r = c.speed > 0 ? til / max(c.speed, .05) : 9; if (g.t0 === undefined && til < .28 && g.speed > 5 || g.t0 !== undefined && c.now < g.t0 + .3 && c.real < g.real + 2.4) this.out.slow = g.t0 === undefined ? mix(.16, .6, clamp(til / .28)) : .14;
    this.subject = z.f; if (g.t0 === undefined || c.now < g.t0 + .5) { this.point = [g.x, g.y + .6, g.z]; this.point.who = [g.a, g.b]; } const size = (A?.len || 4.5 * h.K) + (h.room && A && g.t0 === undefined ? min(60 * h.K, hypot(A.x - g.x, A.y - g.y, A.z - g.z)) * .5 : 0); /* both the aircraft and the spot it is heading for */ return { pos: P, look: L, fov: lensFor(ab ? 36 * h.K + size : 10 * h.K + size * .9, d, c.aspect, h.room ? 6 : 20, 66), roll: ab ? 0 : .05 * this.side, stiff: ab ? 1.1 : 3, turn: h.room ? 170 : ab ? 30 : 75, quick: h.room ? 7 : ab ? 4 : 8, group: -9, ride: 0, see: L };
  };
}

/* ---- Blame ---------------------------------------------------------------------------------------------------------------------------- */
/* One long shot. It stays with whoever has the momentum; at a collision that is whoever is still moving afterwards. */
function blame(c) {
  const h = this.host, s = this.s; if (s.id === undefined || !h.at(s.id)) { s.id = h.star(); if (!h.at(s.id)) return null; s.since = c.real; s.a = undefined; }
  let q = h.at(s.id); const v = hypot(q.vx, q.vz), stay = c.real - s.since;
  if (stay > 1.6) { let to = -1;
    for (const p of h.past(1.1)) if (p.t > (s.t0 ?? -9) && (p.a === s.id || p.b === s.id)) { const o = p.a === s.id ? p.b : p.a, O = o >= 0 && h.at(o); if (O && hypot(O.vx, O.vz) > v + .5) { to = o; s.t0 = p.t; } }
    if (to < 0 && v < 2.5 && stay > 3) { let b = 1e9; for (const p of [...h.next(3), ...h.past(1.5)]) { const d = hypot(p.x - q.x, p.z - q.z), id = [p.a, p.b].map(i => [i, i >= 0 && h.at(i)]).filter(i => i[1]).sort((x, y) => hypot(y[1].vx, y[1].vz) - hypot(x[1].vx, x[1].vz))[0]; if (id && id[0] !== s.id && d < b && d < 36 * h.K && hypot(id[1].vx, id[1].vz) > 4) { b = d; to = id[0]; } } }
    if (to < 0 && v < 2.5 && stay > 3) { let b = 7; for (const i of h.all()) { const o = i !== s.id && h.at(i), w = o ? hypot(o.vx, o.vz) - hypot(o.x - q.x, o.z - q.z) / (9 * h.K) : 0; if (w > b) { b = w; to = i; } } }
    if (h.sent?.(true)) to = h.star(); if (to >= 0 && to !== s.id && h.at(to)) { s.id = to; s.since = c.real; } }
  if (!this.shot.name) { this.newShot('blame'); this.shot.name = 'blame'; }
  q = this.aim(s.id, 3); const u = this.dir(q), side = this.side, K = h.K, slow = soft(1 - q.speed / 8); s.w = (s.w || 0) + c.rt * .05 * c.speed;
  const R = (12 + q.len * .7 + 3 * slow) * (c.aspect < 1 ? 1.25 : 1), a0 = atan2(u[1], u[0]) + PI - .62 * side, first = s.a === undefined;
  s.a = first ? a0 : s.a + clamp(near(a0 - s.a), -.5, .5) * (1 - exp(-c.rt * .8));
  const y = (4.4 + q.high * .7 + 1.6 * slow) * (K < 1.5 ? 1 : sqrt(K));
  const spot = w => { const a = s.a + w * side, x = q.x + cos(a) * R, z = q.z + sin(a) * R, g = h.ground(q.x, q.z); return [x, g + y + max(0, q.y - q.high * .6 - g - 1.2 * K), z]; };
  /* nothing to see from here: start on a side with a clear view, and later walk round to the nearest one */
  const goal = [q.x, q.y + q.high * .4, q.z], far = o => { let w = abs(o) * .2; const A = spot(s.w + o); for (const t of [0, .7]) w += h.ray([A[0] + q.v[0] * t, A[1], A[2] + q.v[2] * t], [goal[0] + q.v[0] * t, goal[1], goal[2] + q.v[2] * t], q.group, t); return w + (h.inside(A, 1.2, 0) ? 1 : 0); };
  const best = () => { let b = 1e9, r = 0; for (const o of [0, .4, -.4, .8, -.8, 1.3, -1.3, 1.9, -1.9, 2.6]) { const w = far(o); if (w < b) { b = w; r = o; } if (b < abs(o) * .2 + .01) break; } return r; };
  if (first) { s.w += best(); s.to = 0; }
  if (c.real >= (s.look || 0)) { s.look = c.real + .2; const w = h.ray(this.m.p, goal, q.group, 0); s.blind = w > .5 ? min(2, (s.blind || 0) + .2) : max(0, (s.blind || 0) - .4); if (s.blind > .5 && abs(s.to || 0) < .05) s.to = best(); }
  { const v = clamp((s.to || 0) * 1.6, -.9, .9); s.go = (s.go || 0) + (v - (s.go || 0)) * (1 - exp(-c.rt * 3)); s.w += s.go * c.rt; s.to = (s.to || 0) - s.go * c.rt; }
  const P = spot(s.w);
  const look = [q.x, q.y + q.high * .2, q.z], d = dist(P, q.p); this.lead(look, q, P, d, 52, .18); this.shot.cv ||= q.v.slice(); return { pos: P, look, fov: c.aspect < 1 ? 62 : 52, vel: this.carry(q), stiff: 1.9, turn: 95, quick: 6.5, group: q.group, ride: 1, see: q.p, pad: 1.7 };
}

/* what there is to see while nothing happens: a slow three-quarter view, shared by the two above */
export function calm(c, ab) {
  if (!this.shot.name) { const b = story(this, c), id = b ? b.id : this.host.star(); this.jump = true; const q = this.aim(id); if (!q) return null; this.begin(q, this.host.quiet || (ab ? ['crane', 'high'] : ['fly', 'high', 'bank'])); this.s.id = id; }
  else if (this.kind === 'close' || this.kind === 'above' || this.age > 8) { this.shot = {}; return calm.call(this, c, ab); }
  if (!this.host.at(this.s.id)) this.s.id = this.host.star(); const q = this.aim(this.s.id); return q && this.hold(q);
}
export const DIRECTING = [direct(CLASSIC), direct(ACTION), direct(WIDE), impact(false), impact(true), blame];
