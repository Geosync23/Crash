// The rescue camera's own director: it looks for whatever is worth watching at the scene, stays with it for a while and moves on.
// People leaving the wreck come first, then stretchers, the tape going up, the crowd at a distance; the press and the investigators
// when they turn up, at once and then in turn with the rest. Live only.
//   const E = new Eye(rescue);  E.shot(s) -> { p, t, fov, id } or null (nothing to see yet: the caller follows the vehicles)
const { hypot, min, max, sin, cos, atan2, abs, PI } = Math;
export class Eye {
  constructor(R) { this.R = R; this.n = 0; this.until = -1; this.seen = new Map(); this.told = new Set(); }
  // everything that could be shown now: what, how much it matters, where, how far off and how high, and from which side if that matters
  menu(s) {
    const R = this.R, E = R.evac, C = R.care, L = [], put = (id, w, at, d, h, a, o = {}) => L.push({ id, w, at, d, h, a, ...o });
    if (E?.up) {
      const by = new Map(); for (const p of E.people) if (p.st === 'in' && p.e) by.set(p.e, (by.get(p.e) || 0) + 1); for (const [e, n] of by) put('exit' + E.exits.indexOf(e), 7 + min(4, n * .4) + (e.slide ? 2 : 0), () => [(e.foot[0] + e.from[0]) / 2, (e.foot[1] + e.from[1]) / 2 + .3, (e.foot[2] + e.from[2]) / 2], e.slide ? 11 : 8, 2.4, atan2(e.way[1], e.way[0]) + (e.side || 1) * .75);
      const T = E.people.filter(p => p.st === 'there'); if (T.length > 2 && !E.sea) put('crowd', 3, () => [E.spot[0], this.y(...E.spot) + 1, E.spot[1]], 9 + T.length * .1, 2.6, atan2(E.spot[1] - R.z, E.spot[0] - R.x) + .5, { back: true });
    }
    for (const q of C?.teams || []) if (q.st !== 'idle' && s > q.t) { const m = q.men[0].live, o = q.men[1].live, inside = q.d > q.gate - 1 && q.e; if (!inside) put('team' + q.i + q.st, { go: 2.5, tend: 6, lift: 6, back: 5.5, load: 5 }[q.st] || 1, () => [(m.x + o.x) / 2, (m.y + o.y) / 2 + .8, (m.z + o.z) / 2], 6.5, 1.9, null, { near: true }); }
    if (E?.sea) for (const e of E.slides) if (e.raft && e.n) put('raft' + E.exits.indexOf(e), 4.5, () => [(e.foot[0] + e.from[0]) / 2, e.foot[1] + 1, (e.foot[2] + e.from[2]) / 2], 9, 2.6, atan2(e.way[1], e.way[0]) + .8);
    { const m = R.men.find(q => q.cone && q.on && s < q.cone - 2 && q.g?.path); if (m) put('tape' + m.i, 4, () => [m.x, m.y + 1, m.z], 7.5, 2.1, null, { near: true }); }
    { const j = R.jets.find(q => q.man?.on && R.jetAt(q, s) && !R.jetAt(q, s).off); if (j) put('foam', 3.4, () => [j.man.x, j.man.y + 1.2, j.man.z], 8, 2.2, null); }
    for (const P of R.late) if (P.up && P.wave) { if (s > (P.tp ?? 1e9) + 2) for (const [k, w] of [[1, 5]]) { const v = P.look(k, s); if (v && !R.wall(...v.p)) L.push({ id: 'press', w: this.told.has('press') ? w : 30, fix: () => P.look(k, this.s), hold: 11 }); } if (s > (P.tp ?? 1e9) + 2 && P.cars.some(c => c.type === 'news')) { const f = P.flashers.find(m => m.on && m.g.mode === 'snap'); if (f) put('photo', 4.4, () => [f.x, f.y + 1.2, f.z], 5, 1.8, () => f.h + .7, { near: true, over: () => !f.on || f.g.mode !== 'snap' }); } if (s > (P.ti ?? 1e9) + 6) { const v = P.look(2, s); if (v && !R.wall(...v.p)) L.push({ id: 'inv', w: this.told.has('inv') ? 4.6 : 28, fix: () => P.look(2, this.s), hold: 10 }); } }
    put('wide', 2.2, () => [R.x, this.y(R.x, R.z) + 1.5, R.z], max(24, min(52, R.r * 1.05)), max(9, R.r * .34), null, { hold: 7 }); return L;
  }
  y(x, z) { return this.R.w.height(x, z); }
  // somewhere to stand with a clear view of it
  stand(q) {
    const { R } = this, w = R.w, T = q.at(), a0 = typeof q.a === 'function' ? q.a() : q.a ?? atan2(T[2] - R.z, T[0] - R.x) + (this.n % 2 ? .6 : -.6); const G = R.pg, hedge = (x, z) => { const k = G ? G.k(x, z) : -1; return k >= 0 && G.w[k] > 20; }; let b = null, c = 1e9; for (const hi of [0, 1]) { if (hi && c < 9) break; /* no luck near the ground: from higher up */ for (let i = 0; i < 13; i++) { const a = a0 + (i + 1 >> 1) * .42 * (i & 1 ? 1 : -1), D = q.d * (hi ? .75 : 1), x = T[0] + cos(a) * D, z = T[2] + sin(a) * D, y = max(this.y(x, z) + q.h, T[1] + q.h * .5) + hi * (4 + q.d * .4); let v = i * (q.a == null ? .35 : .8) + hi * 5; if (R.wall(x, y, z)) v += 60; if (R.sea ? R.gap(x, z) < 5 : R.gap(x, z) < 1.5 && y < 5 + this.y(x, z)) v += 9; if (w.trees?.near(x, z, 2.5).length || hedge(x, z)) v += 12; for (const u of [.15, .3, .5, .7, .85]) { const X = x + (T[0] - x) * u, Z = z + (T[2] - z) * u, Y = y + (T[1] - y) * u; if (this.y(X, Z) > Y - .3) v += 6; if (R.wall(X, Y, Z)) v += 14; if (u < .8 && w.trees?.near(X, Z, 1.2).length) v += 4; if (u < .8 && Y < this.y(X, Z) + 2.2 && hedge(X, Z)) v += 5; if (u < .75 && Y < this.y(X, Z) + 3 && R.gap(X, Z) < 1) v += 3; for (const C of [R.cars, ...R.late.map(P => P.cars || [])]) for (const k of C) if (!k.hid && k.x !== undefined && hypot(k.x - X, k.z - Z) < 3 && Y < k.y + 3.4) v += 5; } if (v < c) { c = v; b = [a, y - T[1], D]; } } } return { a: b[0], up: b[1], d: b[2], c };
  }
  shot(s) {
    const R = this.R; this.s = s; if (!R.crews.length && !R.evac?.up) return null; const first = min(...R.cars.map(c => c.path?.t1 ?? c.t1)); if (!R.evac?.busy && s < first + 3) return null; const back = this.last !== undefined && (s < this.last || s - this.last > 2); this.last = s;
    if (!this.now || back || s > this.until || this.now.over?.()) { const M = this.menu(s); let b = null; for (const q of M) { /* what was on lately has to wait */ const t = this.seen.get(q.id); q.v = q.w - (t === undefined ? 0 : max(0, 9 - (s - t) * .12)) + sin(q.id.length * 7.3 + this.n * 2.1) * .5; } M.sort((x, y) => y.v - x.v); for (const q of M.slice(0, 4)) { /* only the best few are worth looking for a place */ if (!q.fix) { q.place = this.stand(q); q.v -= q.place.c * .35; } if (!b || q.v > b[0]) b = [q.v, q]; } const q = this.now = b[1]; this.n++; this.seen.set(q.id, s); this.told.add(q.id); this.until = s + (q.hold || 8); this.s0 = s; this.T = null; }
    const q = this.now, u = s - this.s0; if (q.fix) { const v = q.fix(); if (v) return { ...v, id: q.id + this.n }; this.until = -1; return null; } const T = q.at(), a = q.place.a + u * .012 * (this.n % 2 ? 1 : -1), k = this.T ||= T.slice(); for (let i = 0; i < 3; i++) k[i] += (T[i] - k[i]) * (hypot(T[0] - k[0], T[2] - k[2]) > 8 ? 1 : .06); const x = k[0] + cos(a) * q.place.d, z = k[2] + sin(a) * q.place.d; return { p: [x, max(k[1] + q.place.up, this.y(x, z) + 1.2), z], t: k.slice(), fov: q.near ? 48 : 52, id: q.id + this.n };
  }
}
