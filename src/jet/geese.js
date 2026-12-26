// A skein of geese that is really there. Each bird flies on its own wings, sees the aircraft too late, and hits whatever is in
// the way: nodes are pushed by the momentum of the bird, the skin is weakened there, and the bird falls to the ground.
//   F.flock = new Flock(F, { aims: [{ n: node, kind, must }], extra, strike(kind, node, near, goose) })   F.flock.step(dt)
// Drawn and recorded by missiles.js (one mesh for everything that comes up to meet an aircraft).
import { rnd } from './shell.js';
const { hypot, min, max, sin, cos, atan2, asin } = Math, rr = (a, b) => a + (b - a) * rnd(), mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const KG = 5.5, AIR = 17, CELL = 1.6, { floor } = Math;
/* where the corners of the aircraft are, in boxes of 1.6 m, so that a goose looks only at what it is about to meet */
const HEAD = new Int32Array(4096); let NEXT = new Int32Array(8192); const slot = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 4095;
function chart(S) { if (NEXT.length < S.nn) NEXT = new Int32Array(S.maxN); HEAD.fill(-1); const p = S.p; for (let i = 0; i < S.nn; i++) { const o = i * 3, k = slot(floor(p[o] / CELL), floor(p[o + 1] / CELL), floor(p[o + 2] / CELL)); NEXT[i] = HEAD[k]; HEAD[k] = i; } return true; }
export class Flock {
  constructor(F, { aims, extra = 7, strike, delay = 0, spread = 0, mild = false }) {
    this.mild = mild;
    /* another skein joins the ones already there; those keep flying, falling and lying about */ const was = F.flock; this.old = was ? [...was.old, was] : []; if (was) was.old = [];
    this.F = F; this.strike = strike; this.t = 0; this.fx = []; const { S } = F, w = 1 + Math.max(0, spanOf(S) / 15 - 1) * .8, side = rnd() < .5 ? -1 : 1, a = rr(.35, .8) * side, hd = atan2(F.f3[2], F.f3[0]) + Math.PI + a, up = rr(-.6, 1.2); this.v = [cos(hd) * AIR, up, sin(hd) * AIR];
    const V = F.vel, rel = [0, 1, 2].map(k => V[k] - this.v[k]), one = (at, t, o) => { const p = at.map((x, k) => x + rel[k] * t); p[1] = max(p[1], this.high(p) + 1.5); this.g.push({ p, v: this.v.slice(), q: [0, 0, 0, 1], w: [0, 0, 0], beat: rr(.85, 1.2), left: t, fresh: true, ...o }); }; this.g = [];
    for (const m of aims) one([0, 1, 2].map(k => S.p[m.n * 3 + k]), rr(1.45, 1.85) + delay + rnd() * spread, { aim: m }); const c = [0, 1, 2].map(k => F.pos[k] + F.f3[k] * 2); for (let i = 0; i < extra; i++) { const s = i % 2 ? 1 : -1, r = (3 + (i >> 1) % 9 * 2.1 + rnd()) * w, h = rr(-1.5, 3.5) * w; one([c[0] + F.r3[0] * r * s, c[1] + h + 1, c[2] + F.r3[2] * r * s], 1.6 + min(i >> 1, 9) * .09 + rnd() * .1 + delay + rnd() * spread, {}); }
  }
  high(p) { return this.F.S.ground?.height ? this.F.S.ground.height(p[0], p[2], this.nv ||= [0, 1, 0], 0) : 0; }
  shift(dx) { for (const g of this) g.p[0] += dx; }
  *[Symbol.iterator]() { for (const o of this.old) yield* o.g; yield* this.g; }
  // everything there is to show, from every skein
  puffs() { const L = this.fx.splice(0); for (const o of this.old) L.push(...o.fx.splice(0)); return L; }
  get busy() { let n = 0; for (const g of this) if (!g.still && !g.gone) n++; return n; }
  get waiting() { return this.g.some(g => g.aim && !g.dead); }
  step(dt) {
    for (const o of this.old) o.step(dt); if (this.t > 40) return; this.t += dt; const { F } = this, S = F.S, len = spanOf(S), R = .3 + .012 * len; let grid = false;
    for (const g of this.g) {
      if (g.still || g.gone) continue; const { p, v } = g;
      if (!g.dead) {
        g.left -= dt; if (g.aim) { const o = g.aim.n * 3, tt = max(.03, g.left), d = [0, 1, 2].map(k => (S.p[o + k] - p[k]) / tt + F.vel[k] - v[k]), l = hypot(...d) || 1, u = min(l, (g.left < 1.6 ? 40 : 14) * dt); if (Number.isFinite(l)) for (let k = 0; k < 3; k++) v[k] += d[k] / l * u; } else if (g.left < .5 && g.left > -2) { g.v[1] += dt * 7; g.beat = 1.7; /* seen it */ } else if (g.left < -2) { g.v[1] += (1 - g.v[1]) * dt; g.beat = 1; }
        const near = hypot(p[0] - F.pos[0], p[1] - F.pos[1], p[2] - F.pos[2]); let b = -1, bd = R * R; if (near < len * .75 + 4 && !grid) grid = chart(S); if (near < len * .75 + 4 && !(g.aim && g.aim.thru && g.left > .05)) { const ux = F.vel[0] - v[0], uy = F.vel[1] - v[1], uz = F.vel[2] - v[2], L = (ux * ux + uy * uy + uz * uz) * dt * dt || 1e-9; const X = floor(p[0] / CELL), Y = floor(p[1] / CELL), Z = floor(p[2] / CELL); for (let c = 0; c < 27; c++) for (let i = HEAD[slot(X + c % 3 - 1, Y + (c / 3 | 0) % 3 - 1, Z + (c / 9 | 0) - 1)]; i >= 0; i = NEXT[i]) { const o = i * 3, x = p[0] - S.p[o], y = p[1] - S.p[o + 1], z = p[2] - S.p[o + 2]; if (x * x + y * y + z * z > 2.6) continue; const t = min(1, max(0, (x * ux + y * uy + z * uz) * dt / L)), e = (x - ux * dt * t) ** 2 + (y - uy * dt * t) ** 2 + (z - uz * dt * t) ** 2; if (e < bd) { bd = e; b = i; } } }
        for (let k = 0; k < 3; k++) p[k] += v[k] * dt; if (b < 0 && g.aim && g.left < -.02) { const o = g.aim.n * 3; if (g.aim.must || hypot(S.p[o] - p[0], S.p[o + 1] - p[1], S.p[o + 2] - p[2]) < 4) b = g.aim.n; else g.aim = null; } if (b >= 0) this.hit(g, b); else { const h = hypot(v[0], v[2]), y = -atan2(v[2], v[0]) / 2, e = atan2(v[1], h) / 2; g.q = mul([0, sin(y), 0, cos(y)], [0, 0, sin(e), cos(e)]); if (this.t > 14 && near > 400) g.gone = true; }
      } else { const s = hypot(...v), d = Math.exp(-dt * .012 * s); for (let k = 0; k < 3; k++) { v[k] *= d; p[k] += v[k] * dt; } v[1] -= 9.81 * dt; const [a, b, c] = g.w, l = hypot(a, b, c) || 1, h = l * dt / 2, q = mul([a / l * sin(h), b / l * sin(h), c / l * sin(h), cos(h)], g.q), m = hypot(...q); g.q = q.map(x => x / m); const y = this.high(p) + .14; if (p[1] < y) { p[1] = y; if (v[1] < -5) this.fx.push([p.slice(), [v[0] * .2, 2, v[2] * .2], 5]); v[1] *= -.2; v[0] *= .55; v[2] *= .55; g.w = g.w.map(x => x * .5); if (hypot(...v) < .7) { g.still = true; g.dead = 3; } } }
    }
  }
  hit(g, b) {
    const { F } = this, S = F.S, o = b * 3, at = [S.p[o], S.p[o + 1], S.p[o + 2]], rel = [0, 1, 2].map(k => g.v[k] - S.v[o + k]), l = hypot(...rel) || 1, near = [], r = .35 + .022 * spanOf(S); let kg = 0; for (let i = 0; i < S.nn; i++) { const e = i * 3; if (hypot(S.p[e] - at[0], S.p[e + 1] - at[1], S.p[e + 2] - at[2]) < r) { near.push(i); kg += 1 / max(1e-6, S.w[i]); } }
    const A = g.aim, i = A ? A.n * 3 : 0, as = A && (A.must || hypot(S.p[i] - at[0], S.p[i + 1] - at[1], S.p[i + 2] - at[2]) < 1.1) ? A.kind : null, u = min(l * .4, KG * l / max(KG, kg)), v0 = [S.v[o], S.v[o + 1], S.v[o + 2]], kind = this.strike(as, b, near, g, rel.map(x => x / l), u) || 'hull'; for (const i of near) S.dmg[i] = min(1, S.dmg[i] + (this.mild ? 0 : .3)); this.fx.push([at, v0, kind === 'engine' ? 34 : 22]); g.dead = 2; g.aim = null; g.p = at.map((x, k) => x - rel[k] / l * .2);
    if (kind === 'engine' || kind === 'inside') { g.gone = true; g.p[1] = -999; } const c = rr(.35, .7); g.v = v0.map((x, k) => x * c + g.v[k] * (1 - c) * .6 + rr(-5, 5)); g.v[1] += rr(1, 7); g.w = [rr(-14, 14), rr(-14, 14), rr(-14, 14)];
  }
}
function spanOf(S) { if (S.span_) return S.span_; let a = 1e9, b = -1e9; for (let i = 0; i < S.nn; i++) { const x = S.x0[i * 3]; if (x < a) a = x; if (x > b) b = x; } return S.span_ = b - a; }
// which engine face or blade a node belongs to
export const faceOf = (J, S, n) => { const s = S.src[n]; for (const e of ['L', 'R']) if (J.eng[e].rs[0].includes(s) || J.eng[e].rs[1].includes(s)) return e; return null; };
/* A goose against the aircraft anywhere but the engines. Metal holds: it dents, and only a place that has already been hit four times
   starts to open. A window may give way, and then the goose is inside, which is bad news for whoever sits behind it.
   F.panes: Map node -> window, set by main.js. */
export function bump(F, b, near, dir, v) {
  const { S } = F, H = F.hits ||= new Map(), src = S.src[b], w = F.panes?.get(src) || near.map(n => F.panes?.get(S.src[n])).find(Boolean), deck = w && S.x0[src * 3] > (F.deckX ?? 1e9);
  if (w && !w.gone && !w.smash) { w.knocks = (w.knocks || 0) + 1; if (rnd() < (deck ? .2 : .3) * w.knocks) { w.smash = true; if (deck) { F.guests = (F.guests || 0) + 1; (F.inlet ||= []).push(b); } F.fx?.push({ k: 'glass', p: [S.p[b * 3], S.p[b * 3 + 1], S.p[b * 3 + 2]], v: F.vel.slice() }); return 'inside'; } if (deck) F.thumps = (F.thumps || 0) + 1; for (const n of near) S.dmg[n] = max(S.dmg[n], min(.3, S.dmg[n] + .12)); return 'glass'; }
  if (w && w.smash && deck && rnd() < ((F.guests || 0) > 2 ? .06 : .2)) { F.guests = (F.guests || 0) + 1; (F.inlet ||= []).push(b); return 'inside'; } /* the hole is already there */
  const c = H.get(src) || 0; H.set(src, c + 1); const torn = c >= 4, u = torn ? min(13, 5 + c * 1.5) : min(6, max(2.5, v * .35));
  for (const n of near) { const o = n * 3, d = hypot(S.p[o] - S.p[b * 3], S.p[o + 1] - S.p[b * 3 + 1], S.p[o + 2] - S.p[b * 3 + 2]), f = 1 / (1 + d * 2); for (let k = 0; k < 3; k++) S.v[o + k] += dir[k] * u * f; S.dmg[n] = torn ? min(1, S.dmg[n] + .22) : max(S.dmg[n], min(.34, S.dmg[n] + .16 * f)); if (torn && f > .6) for (const q of S.adjB[n]) { S.fb[q] *= .6; S.fy[q] *= .6; } }
  if (!torn) for (const n of near) for (const q of S.adjB[n]) if (S.fy[q] > 0 && !(S.dented ||= new Set()).has(q)) { S.dented.add(q); S.fy[q] *= .7; } /* gives, but does not part */ return 'hull';
}
/* A goose down an engine. It may cost some power, or the engine; two engines are never a foregone conclusion */
export function swallow(F, e, big) {
  const { J } = F, E = J.eng[e], T = F.crew_?.trouble; F.eaten ||= { L: 0, R: 0 }; F.eaten[e]++; E.luck ??= rnd() < .32 ? .3 : 1; const p = (big ? .15 : .26) * E.luck; for (const i of E.rs[0]) for (let k = 0; k < 3; k++) F.S.v[i * 3 + k] -= F.f3[k] * 2; if (!T) { if (rnd() < p) { E.on = false; E.jam = true; } return; }
  const K = T.k.birds ||= {}, at = E.rs[4][0], t = F.S.time, key = 'goose' + e; let q = T.trail.find(x => x.key === key); if (!q) T.trail.push(q = { k: 'soot', n: at, rate: 0, size: .34 + big * .4, key }); T.fx('sparks', E.rs[0][0]);
  if (!E.on) { K['lit' + e] = max(K['lit' + e] || 0, t + .8); return; } if (rnd() < p) { T.stop(e); E.jam = true; K['lit' + e] = t + 4.5; K['cough' + e] = 0; q.rate = 95; q.size = .62 + big * .75; T.fx('bang', at, { size: 1.5 + big * 1.6 }); T.fx('bang', E.rs[0][0], { size: 1 + big }); T.lamps.push({ at: t + .6, text: (e === 'L' ? 'Left' : 'Right') + ' engine has stopped. Goose', level: 2 }); }
  else { T.pw[e] = min(T.pw[e], .95) * (.62 + rnd() * .25); K['cough' + e] = 1; q.rate = min(60, q.rate + 24); T.fx('bang', at, { size: .6 + big * .7 }); }
}
/* More geese, as often as asked: at the windscreen, the nose, down the intakes, at the leading edges, or into the rotor */
export function gaggle(F, id, n, { spread = .5, extra = 6, delay = 0 } = {}) {
  const { S, J } = F, up = i => S.x0[i * 3 + 1], pick = L => L[rnd() * L.length | 0], heli = id === 'dolphin', big = id === 'a320' ? 1 : 0, aims = [], front = L => L.slice().sort((a, b) => up(b) - up(a)).slice(0, Math.ceil(L.length * .4)), noses = J.ring.slice(1, heli ? 7 : 7);
  for (let i = 0; i < n; i++) { const u = rnd(); if (u < .2) aims.push({ n: pick(front(pick(noses))), kind: 'screen' }); else if (u < .42) aims.push({ n: pick(pick(noses)), kind: 'nose' }); else if (heli) { const B = pick(J.blades).st; aims.push(u < .64 ? { n: B[B.length * (.3 + rnd() * .5) | 0][0], kind: 'rotor' } : { n: pick(pick(J.ring.slice(3, 12))), kind: 'nose' }); } else { const e = rnd() < .5 ? 'L' : 'R'; if (u < .72) aims.push({ n: pick(J.eng[e].rs[0]), kind: 'engine' + e, thru: true }); else { const W = J.wing[e].loops; aims.push({ n: W[W.length * (.2 + rnd() * .7) | 0][0], kind: 'wing' }); } } }
  return F.flock = new Flock(F, { aims, extra, delay, spread, mild: true, strike: (as, node, near, g, dir, v) => {
    if (heli && J.rot.has(S.src[node])) { for (const i of near) for (const b of S.adjB[i]) { S.fb[b] *= .92; S.fy[b] *= .92; } return 'rotor'; }
    const e = heli ? null : as && as.startsWith('engine') ? as[6] : faceOf(J, S, node); if (e) { swallow(F, e, big); return 'engine'; } return bump(F, node, near, dir, v); } });
}
