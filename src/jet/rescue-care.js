// The medics' rounds. Two of them and a stretcher walk from their ambulance to whoever cannot walk, in through the same exits the
// others came out of if need be, bring them back, and go again until nobody is left. Those beyond help are covered and carried
// away the same way, last. One team at a time in a doorway; the others wait their turn outside.
//
//   const C = new Care(rescue, evac);  C.join({ kit, men: [{ live }, { live }], home: [x, z], back: heading, t })   a team, ready at time t
//   C.step(dt, s)   live only: s = seconds since the call;   C.left -> how many still wait
import * as THREE from 'three';
const { hypot, min, max, abs, sin, cos, atan2, PI } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, ease = x => { x = clamp(x); return x * x * (3 - 2 * x); }, Q = THREE.Quaternion, V = THREE.Vector3, va = new V(), vb = new V(), qa = new Q(), qb = new Q(), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
// a way in three dimensions: [x, y or null for the ground, z]
class Way {
  constructor(P, w) { this.P = P; this.w = w; const D = this.D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + max(.01, hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]))); this.len = D[D.length - 1]; }
  at(d, o = [0, 0, 0]) { const { P, D, w } = this, n = P.length; let i = 0; while (i < n - 2 && D[i + 1] < d) i++; const u = (d - D[i]) / (D[i + 1] - D[i]), A = P[i], B = P[i + 1], c = clamp(u); o[0] = lerp(A[0], B[0], u); o[2] = lerp(A[2], B[2], u); o[1] = A[1] === null && B[1] === null ? w.height(o[0], o[2]) : lerp(A[1] ?? w.height(A[0], A[2]), B[1] ?? w.height(B[0], B[2]), c); return o; }
}
export class Care {
  constructor(R, E) { this.R = R; this.E = E; this.w = R.w; this.teams = []; this.list = null; }
  join(q) { q.st = 'idle'; q.rest = 0; q.i = this.teams.length; this.teams.push(q); }
  get left() { return this.list ? this.list.filter(p => p.st === 'down').length : 0; }
  gather() { const own = new Set(this.E.people.map(p => p.P)), L = this.E.people.filter(p => p.how !== 'ok'); for (const u of this.R.hurt || []) if (u.person && !own.has(u.person) && !u.seen) L.push({ c: u.person.body, P: u.person, how: 'lost', st: 'down', x: u.x, z: u.z, sec: -1 }); /* whoever went through a wall is a matter for the owner of the building */ for (const p of L) if (p.sec < 0 && this.R.wall(p.x, this.w.height(p.x, p.z) + .6, p.z)) p.skip = 1e9; return L; }
  step(dt, s) {
    if (!this.E.up || !(dt > 0)) return; this.list ||= this.gather(); this.E.hard = this.hard ||= []; this.hard.length = 0; for (const q of this.teams) { if (s < q.t) continue; for (let u = min(dt, .4); u > 1e-6; u -= .1) this.team(q, min(u, .1), s); this.draw(q); if (q.st !== 'idle') for (const m of q.men) this.hard.push(m.live); }
  }
  // the nearest one who can be reached now; the living first
  choose(q) {
    const E = this.E; let b = null, c = 1e9; for (const p of this.list) { if (p.st !== 'down' || p.by || p.skip > this.now || this.teams.some(o => o !== q && o.p && (o.st === 'go' || o.st === 'tend' || o.st === 'lift') && hypot(o.p.x - p.x, o.p.z - p.z) < 3.4)) continue; /* not on top of the colleagues */ let e = null; if (p.sec >= 0) { if (!E.clear(p.sec)) continue; const X = E.exits.filter(x => x.sec === p.sec && x.open && !x.why); if (!X.length) continue; const at = x => x.d ? x.d.x : E.ways.sta[x.k].x; e = X.reduce((a, x) => abs(at(x) - p.cx) + (x.lock ? 9 : 0) + x.h * 1.5 < abs(at(a) - p.cx) + (a.lock ? 9 : 0) + a.h * 1.5 ? x : a); } else if (p.trapped) { if (!p.xe) continue; /* somebody has to cut them out first */ e = p.xe; } const v = hypot(p.x - q.home[0], p.z - q.home[1]) + (p.how === 'lost' ? 200 : 0) + (e ? 15 : 0); if (v < c) { c = v; b = [p, e]; } } return b;
  }
  route(q, p, e) {
    const G = this.R.pg, E = this.E, T = e ? e.line[e.line.length - 1] : this.beside(p); let r = G?.route(...q.home, T[0], T[2]); if (r && E.metal?.(r.slice(-4))) { const o = E.G?.route(...q.home, T[0], T[2]); if (o && !E.metal(o.slice(-4))) r = o; } if (!r) return null; const L = [[q.home[0], null, q.home[1]], ...r.map(a => [a[0], null, a[1]])]; q.gate = 1e9;
    if (e) { for (let i = e.line.length - 1; i >= 0; i--) { const a = e.line[i]; L.push([a[0], i >= e.line.length - 2 ? null : a[1], a[2]]); if (i === e.line.length - 1) q.gate = new Way(L, this.w).len; } if (e.sec < 0) return new Way(L, this.w); const xe = e.d ? e.d.x : E.ways.sta[e.k].x, d = p.cx > xe ? 1 : -1, st = E.ways.spec.step; for (let u = xe + d * st; (p.cx - u) * d > st * .3; u += d * st) L.push(E.ways.inside(u, 0, p.sec)); L.push(E.ways.inside(p.cx - d * .5, 0, p.sec)); }
    else if (T.length > 3) { L.push([T[0], null, T[2]]); } else { const a = L[L.length - 1]; let x = p.x - a[0], z = p.z - a[2]; const l = hypot(x, z); if (l > 1.1) L.push([p.x - x / l * .8, null, p.z - z / l * .8]); else if (l < .5) L.pop(); }
    if (L.length < 2) L.push([p.x, null, p.z]); return new Way(L, this.w);
  }
  /* where to kneel down next to somebody on the ground: not on the other side of a sheet of metal */
  beside(p) { const H = this.E.ways?.hull, G = this.R.pg, T = [p.x, 0, p.z]; if (!H) return T; const y = this.w.height(p.x, p.z) + .6; let b = T, c = 1e9; for (let i = 0; i < 16; i++) { const a = i * PI / 8, at = r => [p.x + cos(a) * r, y, p.z + sin(a) * r]; if (H.count([p.x, y, p.z], at(.85))) continue; let r = .85; while (r < 7 && !G.free(p.x + cos(a) * r, p.z + sin(a) * r)) r += .5; const v = r + H.count(at(.85), at(r)) * 9; if (v < c) { c = v; const o = at(.85); b = [o[0], 0, o[2], true]; } } return c < 9 ? b : T; }
  team(q, dt, s) {
    this.now = s; q.u = (q.u || 0) + dt; const E = this.E, [A, B] = q.men, stop = () => { q.v = 0; };
    if (q.st === 'idle') { stop(); this.stand(A, q.home[0] + cos(q.back + 1.5) * .8, q.home[1] + sin(q.back + 1.5) * .8, q.back, q.trips ? 'talk' : 'idle', dt, s); this.stand(B, q.home[0] - cos(q.back + 1.5) * .8, q.home[1] - sin(q.back + 1.5) * .8, q.back, 'idle', dt, s); if ((q.rest -= dt) > 0) return; q.rest = 1.3; const g = this.choose(q); if (!g) return; const [p, e] = g, W = this.route(q, p, e); if (!W) { p.skip = s + 12; return; } p.by = q; Object.assign(q, { p, e, W, d: 0, st: 'go', u: 0, v: 0, trips: (q.trips || 0) + 1, from: null }); return; }
    const W = q.W, indoors = q.d > q.gate - .3; if (q.st === 'go' || q.st === 'back') {
      const out = q.st === 'go' ? 1 : -1; let v = indoors ? .85 : q.st === 'go' ? 2.1 : 1.35; const e = q.e; if (e && out > 0 && q.d < q.gate) { /* one team in a doorway: the rest queue outside it */ const rank = this.teams.filter(o => o !== q && o.e === e && (o.st === 'go' && o.d < o.gate && (o.gate - o.d < q.gate - q.d || o.gate - o.d === q.gate - q.d && o.i < q.i))).length, busy = e.lock && e.lock !== q || !E.clear(q.p.sec); if ((busy || rank) && q.d > q.gate - 4 - rank * 3.6) v = 0; else if (q.gate - q.d < .6) e.lock = q; } if (e && e.lock === q && out < 0 && q.d < q.gate - 3) e.lock = null;
      q.v = lerp(q.v, v, min(1, dt * 4)); if (v === 0) q.v = 0; q.d = clamp(q.d + out * q.v * dt, 0, W.len); const o = W.at(q.d + 1.2 * out), b = W.at(q.d - 1.2 * out); this.carry1(A, o, b, dt, s, q); this.carry1(B, b, o, dt, s, q, true); if (out > 0 && q.d >= W.len - .02) { q.st = 'tend'; q.u = 0; q.len = q.p.how === 'hurt' ? 8 : 4.5; } if (out < 0 && q.d <= .02) { q.st = 'load'; q.u = 0; } return;
    }
    if (q.st === 'tend' || q.st === 'lift') { const c = W.at(q.d), p = q.p, a = q.h, nx = -sin(a), nz = cos(a), si = (p.x - c[0]) * nx + (p.z - c[2]) * nz < 0 ? -1 : 1, off = q.e ? 0 : .55 * -si; for (const [m, k] of [[A, 1], [B, -1]]) { const w = q.st === 'lift' && q.u > 1.2, x = c[0] + cos(a) * k * (w ? 1.2 : .7) + nx * off * (w ? 0 : 1), z = c[2] + sin(a) * k * (w ? 1.2 : .7) + nz * off * (w ? 0 : 1); this.stand(m, x, z, w ? a + PI : atan2(p.z - z, p.x - x), w ? 'lower' : k > 0 ? 'treat' : 'kneel', dt, s, c[1]); }
      if (q.st === 'tend' && q.u > q.len) { q.st = 'lift'; q.u = 0; E.lie?.(p); q.from = p.P.parts.map(c => { const { p: a, q: b } = E.shown ? E.shown(c) : { p: c.sp || c.p, q: c.sq || c.q }; return { p: a.slice(), q: b.slice() }; }); p.st = 'taken'; } else if (q.st === 'lift' && q.u > 3) { q.st = 'back'; q.u = 0; } return; }
    if (q.st === 'load') { stop(); const a = q.back; for (const [m, k] of [[A, .75], [B, -.75]]) this.stand(m, q.home[0] + cos(a + PI / 2) * k + cos(a) * .3, q.home[1] + sin(a + PI / 2) * k + sin(a) * .3, a, q.u < 2.4 ? 'carry' : 'reach', dt, s); if (q.u > 3) { this.gone(q.p); q.p = q.from = null; q.st = 'idle'; q.rest = 2.5; } }
  }
  gone(p) { p.gone ||= 1; for (const c of p.P.parts) { c.sp = [0, -9e3, 0]; c.sq = [0, 0, 0, 1]; } }
  // both move to where they are needed at a walking pace, whatever changes
  move(m, x, z, dt, y) { const L = m.live, dx = x - L.x, dz = z - L.z, l = hypot(dx, dz), k = min(1, 3.1 * dt / (l || 1)); L.x += dx * k; L.z += dz * k; const v = l * k / dt; L.sp = lerp(L.sp || 0, v, min(1, dt * 8)); L.d = (L.d || 0) + l * k; L.y = y ?? this.w.height(L.x, L.z); return l; }
  turn(L, h, dt) { const d = atan2(sin(h - L.h), cos(h - L.h)); L.h += clamp(d, -5 * dt, 5 * dt); }
  mode(m, k, s) { const L = m.live; if (L.mode !== k) { L.mode = k; m.g0.t0 = s; } }
  stand(m, x, z, h, how, dt, s, y) { const l = this.move(m, x, z, dt, y), L = m.live; if (l > .3) { this.turn(L, atan2(z - L.z, x - L.x), dt); this.mode(m, 'run', s); } else { this.turn(L, h, dt); this.mode(m, how, s); } }
  carry1(m, o, b, dt, s, q, rear) { const x = o[0] - b[0], z = o[2] - b[2], h = atan2(z, x) + (rear ? PI : 0); this.move(m, o[0], o[2], dt, o[1]); this.turn(m.live, h, dt); this.mode(m, 'carry', s); }
  draw(q) {
    const K = q.kit, W = q.W, id = q.b; if (!K?.data) return; let y = .76, c, a, pitch = 0; if (q.st === 'idle' || !W) { c = [q.home[0] + cos(q.back) * .9, 0, q.home[1] + sin(q.back) * .9]; c[1] = this.w.height(c[0], c[2]); a = q.back + PI / 2; y = .11; } else { const f = W.at(min(W.len + .8, q.d + .9)), r = W.at(q.d - .9); c = W.at(q.d); c[1] = (f[1] + r[1]) / 2; a = atan2(f[2] - r[2], f[0] - r[0]); pitch = atan2(f[1] - r[1], 1.8); q.h = a; if (q.st === 'tend') y = lerp(.76, .11, ease(q.u)); else if (q.st === 'lift') y = lerp(.11, .76, ease(q.u - 1.9)); else if (q.st === 'load') { const u = ease((q.u - .8) / 1.6); c[0] -= cos(q.back) * -2.3 * u; c[2] -= sin(q.back) * -2.3 * u; } } q.h ??= a;
    if (q.st === 'tend' || q.st === 'lift') { const p = q.p, s = q.e ? 0 : clamp((p.x - c[0]) * -sin(a) + (p.z - c[2]) * cos(a), -.35, .35); c[0] += -sin(a) * s; c[2] += cos(a) * s; } va.set(c[0], c[1] + y, c[2]); qa.setFromAxisAngle(Y, -a).multiply(qb.setFromAxisAngle(Z, pitch)); K.set(id.s, va.x, va.y, va.z, qa); K.hide(id.bl); K.hide(id.co);
    if (q.from && q.p) { const o = va.clone(), r = qa.clone(), u = q.st === 'lift' ? ease(q.u / 1.6) : 1; this.R.carry(q.p.P, q.from, o, r, u); if (u > .95) { const lost = q.p.how === 'lost', k = lost ? id.co : id.bl; vb.set(lost ? .03 : .14, lost ? .19 : .2, 0).applyQuaternion(r); K.set(k, o.x + vb.x, o.y + vb.y, o.z + vb.z, r); } }
  }
}
