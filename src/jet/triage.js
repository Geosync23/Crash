// One health record for everybody aboard, from take-off to the end of the rescue. It follows the jolts each seat (or each loose body)
// gets, what happens to the pilots (seats.js writes into the same record), the air in the cabin, smoke, fire and water, and says at
// any time how somebody is. It only looks: nothing here touches the simulation, so crashes stay what they were.
//
//   const T = health(S, cargo)          the record of this aircraft, made when first asked for
//   T.step(time, F, fires, world)       once a picture from take-off on; only the time is needed (the trains leave the rest out)
//   T.state(m) -> 'ok' | 'dazed' | 'hurt' | 'unconscious' | 'dead'      m = T.of(item) or one of T.L
//   T.verdict(fires) -> [{ c, P, how, state, m }]   c: the item in the seat (cargo.items), P: its jointed person or null,
//                                       how: 'ok' (gets up) | 'hurt' (is carried, also whoever is only out cold) | 'lost'
//   m.until, m.faint, m.dazed: out cold from a blow, out cold for want of air, not quite there: until that time; m.hurt, m.left: seats.js
//   m.away: has left the wreck, nothing in it matters to them any more
const { hypot, min, max, sin, floor } = Math, hash = n => { const x = sin(n * 91.7 + 47.3) * 43758.5453; return x - floor(x); };
export const aboard = c => !c.up && c.who && c.who !== 'Black box' && c.who !== 'A goose';
export const health = (S, cargo) => cargo.toll?.S === S ? cargo.toll : cargo.toll = new Toll({ S, cargo });
/* how fast a seat goes, by the three corners it hangs on. In the air a single sheet that is kicked, or rings like a bell, is not the seat: the middle one of the three counts */
const mid = (a, b, c) => max(min(a, b), min(max(a, b), c));
export const seatV = (S, a, o = [0, 0, 0]) => { const V = S.v, i = a[0] * 3, j = a[1] * 3, l = a[2] * 3; for (let k = 0; k < 3; k++) o[k] = S.crashed ? (V[i + k] + V[j + k] + V[l + k]) / 3 : mid(V[i + k], V[j + k], V[l + k]); return o; };
export class Toll {
  constructor({ S, cargo }) { this.S = S; this.cargo = cargo; this.t = -9; this.now = 0; this.seed = floor(Math.random() * 977); this.L = cargo.items.filter(aboard).map((c, i) => ({ c, i, g: 0, dose: 0, H: [], out: false, until: 0, faint: 0, dazed: 0, smoke: 0, burn: 0, wet: 0, luck: hash(i + this.seed), away: false })); }
  of(c) { return this.L.find(m => m.c === c); }
  step(t, F = null, fires = null, world = null) {
    if (t < this.t - .5) for (const m of this.L) m.H.length = 0; else if (t - this.t < .018) return; const dt = max(0, min(.1, t - this.t)), { S } = this, up = !!F && !F.gone; this.t = this.now = t; const air = F && !F.gone && this.air(F);
    for (const m of this.L) {
      if (m.away) continue; const { c, H } = m, a = c.a; let x, y, z; [x, y, z] = c.on ? c.v : seatV(S, a);
      if (c.on !== m.out || m.aloft && !up) { m.out = c.on; m.aloft = c.on && up; m.v0 = up ? 0 : hypot(x, y, z); H.length = 0; } /* coming loose is not a jolt, landing is; and at altitude everything aboard is fast, which hurts nobody */
      if (air) this.breathe(m, air, dt); if (fires || world) this.around(m, fires, world, dt);
      H.push([t, x, y, z]); while (H.length > 2 && H[1][0] < t - .08) H.shift(); const o = H[0], s = t - o[0]; if (s < .05) continue; const g = hypot(x - o[1], y - o[2], z - o[3]) / s / 9.81; m.g = max(m.g, g); if (g > 12) m.dose += (g - 12) * dt;
      /* a blow: out cold for a while, or only not quite there. In the air the pilots are a matter for seats.js, which the aircraft listens to */
      if (g > 9 + 7 * m.luck) m.dazed = max(m.dazed, t + 3 + min(20, g - 9) * .8); if (g > 19 + 30 * m.luck && t > m.until && !(F && !F.gone && c.who === 'Pilot')) m.until = t + 12 + 70 * hash(m.i * 3 + this.seed);
    }
  }
  /* thin air and a fire on board, as the flight has them (failures.js) */
  air(F) { const C = F.crew_, k = C?.trouble?.k, thin = !!F.f?.drowsy, q = k?.smoke; return thin || q && !q.gone_ ? { thin, awake: C.awake, smoke: q && !q.gone_ ? q : null } : null; }
  breathe(m, A, dt) { const t = this.now, a = A.awake - m.luck * .08; if (A.thin) { if (a < .12) m.faint = t + 4 + 22 * m.luck; else if (a < .5) m.dazed = max(m.dazed, t + 5); } if (A.smoke) { const X = this.S.x0, o = A.smoke.src * 3, d = hypot(X[o] - m.c.x[0], X[o + 1] - m.c.x[1], X[o + 2] - m.c.x[2]), r = (A.smoke.spread || 0) + 1.6; if (d < r) m.smoke += dt * (1 - d / r) * 1.6; if (m.smoke > 25) m.dazed = max(m.dazed, t + 8); if (m.smoke > 60 + 40 * m.luck) m.faint = t + 30; } }
  /* on the ground: heat, and water over the head */
  around(m, fires, w, dt) {
    const { c } = m, P = this.S.p, o = c.a[0] * 3, x = c.on ? c.p[0] : P[o], y = c.on ? c.p[1] : P[o + 1], z = c.on ? c.p[2] : P[o + 2]; if (fires) for (const f of fires) if (!f.out && f.kg > .5 && hypot(f.x - x, f.z - z) < 2.2) { m.burn += dt * .02; break; }
    if (w?.sea?.level && w.base(x, z) < -1 && y + .35 < w.sea.level(x, z)) m.wet += dt; else m.wet = max(0, m.wet - dt * .5);
  }
  /* the speed at which somebody came loose counts little: what stops them is a jolt of its own and is in m.g already */
  harm(m, fires = []) { const { c } = m, { dmg, edgeN } = this.S; let d = 0; for (const n of c.watch) d += min(1, dmg[n]) + .5 * min(1, edgeN[n]); d /= c.watch.length; const p = c.on ? c.p : [0, 1, 2].map(k => this.S.p[c.a[0] * 3 + k]), hot = fires.some(f => !f.out && f.kg > .5 && hypot(f.x - p[0], f.z - p[2]) < 2.2);
    return max(0, m.g - 16) / 75 + max(0, d - .55) * .36 + (m.out && !m.aloft ? .1 + min(.15, (m.v0 || 0) / 520) : 0) + (m.hurt || c.man?.hurt ? .52 : 0) + max(hot ? .35 : 0, min(1.2, m.burn || 0)) + max(0, (m.smoke || 0) - 60) / 160 + max(0, (m.wet || 0) - 50) / 60 + (hash(m.i + this.seed) - .5) * .44; }
  state(m, fires, x = this.harm(m, fires)) { const t = this.now; return x >= .95 ? 'dead' : max(m.until || 0, m.faint || 0) > t ? 'unconscious' : x >= .36 ? 'hurt' : (m.dazed || 0) > t ? 'dazed' : 'ok'; }
  /* for the claim form: how many left on their own feet */
  /* how it ended, or how it stands if the rescue is skipped: everybody is in one of the three */
  outcome(fires, evac) { const n = this.L.length, L = evac?.up ? evac.people : this.verdict(fires), c = h => L.filter(p => p.how === h).length, ok = c('ok'), hurt = c('hurt'); return { n, ok, hurt, lost: Math.max(0, n - ok - hurt) }; }
  walked(fires, evac) { const n = this.L.length, k = evac?.up ? evac.people.filter(p => p.how === 'ok').length : this.verdict(fires).filter(v => v.how === 'ok').length; return `${k} of ${n}`; }
  verdict(fires) { return this.L.map(m => { const x = this.harm(m, fires), state = this.state(m, fires, x); return { c: m.c, P: m.c.person || null, how: state === 'dead' ? 'lost' : state === 'hurt' || state === 'unconscious' ? 'hurt' : 'ok', state, x, g: m.g, m }; }); }
}
