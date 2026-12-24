/* The railway as the shared camera crew sees it (src/cams/studio.js explains the interface). Used by the directors Impact, Impact, drone and
   Blame, by the styles, Chase, Place and Overhead. What is rock, tunnel, timber or house is asked of cams.js, which knows it already.

     const H = new TrainHost(cams, { ask })      H.clear()  with every new run
   Subjects are the numbers of the cars in T.cars, a second train included; 500 + n is the n-th thing on the line. */
import * as THREE from 'three';
import { forecast } from '../cams/predict.js';
const { abs, min, max, hypot } = Math, V3 = THREE.Vector3;
export class TrainHost {
  constructor(cams, x) { this.c = cams; this.x = x; this.K = 1.5; this.room = 1.2; this.brisk = 2.6; this.skip = ['chase']; /* behind a car there is the next one */ /* what falls off a bridge is followed all the way down */ this.doc = [110, 85, 60]; this.phone = [30, 22, 42]; this.hill = [60, 80, 45]; this.va = new V3(); this.vb = new V3(); this.clear(); }
  clear() { this.hits = []; this.soft = []; this.nt = -9; this.F = []; this.T0 = null; }
  /* the thin things beside the track (cabinets, posts) are in solids.cut; where that is missing, cameras stay above them */
  get floor() { return this.c.world().solids?.cut ? .45 : 2.2; }
  get T() { return this.c.train(); }
  get now() { return this.c.clock(); }
  star() { return max(0, this.T.cars.indexOf(this.c.hero())); }
  /* what the crews at the scene are worth seeing for: jet/rescue-view.js, 0 crews, 1 press line, 2 investigators. cams.js goes round it until the view is clear */
  helpShot(k = 0) { const r = this.c.rescue?.(), t = this.T.time; return r?.active ? r.view(k, t) || (k ? r.view(0, t) : null) : null; }
  help() { const r = this.c.rescue?.(); return r?.active ? r.focus() : null; }
  sent(take) { return this.x.ask(take); }
  body(i) { return i >= 500 ? this.T.others[i - 500] : this.T.cars[i]; }
  at(i) {
    const c = this.body(i); if (!c) return null; const l = c.still || c.soft && !this.c.lag ? 0 : this.c.lag || 0, m = c.m, d = c.dir || 1, n = hypot(m[0], m[6]) || 1, s = c.J.spec, V = c.still ? [0, 0, 0] : c.V, front = i === 0 && this.T.first < 0 ? d * s.len * .28 : 0; /* while all is well the front car is looked at near its nose */
    return { id: i, x: c.c[0] - V[0] * l + m[0] * front, y: c.c[1] - V[1] * l, z: c.c[2] - V[2] * l + m[6] * front, vx: V[0], vy: V[1], vz: V[2], hx: m[0] / n * d, hz: m[6] / n * d, len: s.len, high: s.tall || 3.9, group: i, rear: front ? s.len * .8 : s.len / 2 };
  }
  all() { const T = this.T; return T.cars.map((c, i) => i).filter(i => !T.cars[i].still).sort((a, b) => hypot(...T.cars[b].V) * (T.cars[b].soft ? 2 : 1) - hypot(...T.cars[a].V) * (T.cars[a].soft ? 2 : 1)); }
  /* a car that has to bend, or leaves the rails, has hit something: remembered with its place, so that a replay knows what is coming */
  note() {
    const T = this.T; if (this.T0 !== T) { this.clear(); this.T0 = T; } if (this.c.tape().on) return; T.cars.forEach((c, i) => { const s = c.soft ? 2 : c.free || c.bog?.some(b => !b.on) ? 1 : 0; if (s > (this.soft[i] || 0)) this.hits.push({ t: T.time, x: c.c[0], y: c.c[1] - 1, z: c.c[2], e: min(20, hypot(...c.V) * .45 + (s === 2 ? 5 : 2)), a: i, b: -1 }); this.soft[i] = max(this.soft[i] || 0, s); });
  }
  next(sec) {
    this.note(); const T = this.T, now = this.now; if (this.c.tape().on) return this.hits.filter(h => h.t > now && h.t < now + sec).map(h => ({ ...h, t: h.t - now, speed: h.e * 1.6, mass: 9000 }));
    if (abs(now - this.nt) > .2) {
      this.nt = now; const L = this.c.line(), out = [], f = T.cars[0], o = {}, own = T.cars.filter(c => !c.rake), say = (s, v, b, sure = 1) => { const gap = this.along(s - T.lead.s) - f.J.spec.len / 2; if (gap <= 0 || T.first >= 0) return; const t = gap / max(1, v); if (t < 5) { L.at(L.loop ? s : min(L.length, max(0, s)), o); out.push({ a: 0, b, t, x: o.p[0], y: o.p[1] + 1.2, z: o.p[2], speed: max(10, v), mass: 9000, sure }); } };
      /* what lies ahead on the line: gaps, things on the crossing, bends that are too tight for this speed */
      for (const b of L.breaks) say(b.s, T.v, -1, .95); (T.others || []).forEach((c, i) => { if (!c.still || c.soft) return; const q = L.near(c.c[0], c.c[1], c.c[2], undefined, {}); if (abs(q.side) < 3) say(q.s, T.v, 500 + i); });
      for (let d = 30; d < T.v * 5; d += 15) if (T.v > L.tip(T.lead.s + d, 1.75)) { say(T.lead.s + d + 25, T.v, -1, .7); break; }
      /* cars against each other, and a second train */
      const B = Object.fromEntries('id x y z vx vz ax az hx hz mass group'.split(' ').map(k => [k, []])); let n = 0; T.cars.forEach((c, i) => { if (!c.rake && T.first < 0 && i) return; const s = c.J.spec, C = abs(c.m[0]), S = abs(c.m[6]), l = s.len / 2, w = s.half || 1.45, V = c.still ? [0, 0, 0] : c.V, v = hypot(V[0], V[2]), br = c.soft || c.free ? -4 : 0; B.id[n] = i; B.x[n] = c.c[0]; B.y[n] = c.c[1]; B.z[n] = c.c[2]; B.vx[n] = V[0]; B.vz[n] = V[2]; B.ax[n] = v > 1 ? V[0] / v * br : 0; B.az[n] = v > 1 ? V[2] / v * br : 0; B.hx[n] = C * l + S * w; B.hz[n] = S * l + C * w; B.mass[n] = 9000; B.group[n++] = i; }); B.n = n;
      if (n > 1) for (const q of forecast(B, 4.5)) out.push({ ...q, sure: abs(q.a - q.b) === 1 ? .55 : .85 }); this.F = out.sort((a, b) => a.t - b.t).map(q => ({ ...q, at: now + q.t })); void own;
    }
    return this.F.filter(q => q.at > now && q.at - now < sec).map(q => ({ ...q, t: q.at - now }));
  }
  along(d) { const L = this.c.line(); return L.loop ? d - L.length * Math.round(d / L.length) : d; }
  past(sec) { this.note(); const t = this.now; return this.hits.filter(h => h.t <= t && h.t > t - sec); }
  /* ---- the land. Over a tunnel the hill counts, not the slot the physics uses */
  ground(x, z) { const L = this.c.line(), h = this.c.world().height(x, z); return L.works.length ? max(h, this.hill_(x, z, h)) : h; }
  hill_(x, z, h) { const L = this.c.line(); return L.works.some(w => w.kind === 'tunnel') ? L.land.sample(L.land.grids().V, x, z) : h; }
  axis(x, z) { const L = this.c.line(), q = L.near(x, this.c.focus.y, z, undefined, this.q1 ||= {}); if (abs(q.side) > 45) return null; const o = L.at(q.s, this.o1 ||= {}), l = hypot(o.t[0], o.t[2]) || 1; return [o.t[0] / l, o.t[2] / l]; }
  stand(x, z) { return abs(this.c.line().near(x, this.c.focus.y, z, undefined, this.q2 ||= {}).side) > 3; }
  inside(p, pad = .5, ahead = 0, group = -1) {
    const [x, y, z] = p, T = this.T; if (y < this.c.world().height(x, z) + .2) return true; if (this.c.hid(x, y, z, min(1, pad))) return true; if (this.tree(x, y, z, pad)) return true;
    const L = [...T.cars, ...T.others || []]; for (let i = 0; i < L.length; i++) { if (i === group) continue; const c = L[i], V = c.still ? [0, 0, 0] : c.V, a = x - c.c[0] - V[0] * ahead, b = y - c.c[1] - V[1] * ahead, d = z - c.c[2] - V[2] * ahead, s = c.J.spec, m = c.m; if (abs(a) + abs(d) > s.len + 6) continue; if (abs(a * m[0] + b * m[3] + d * m[6]) < s.len / 2 + pad && abs(a * m[2] + b * m[5] + d * m[8]) < (s.half || 1.45) + pad && abs(a * m[1] + b * m[4] + d * m[7]) < (s.tall || 3.9) * .6 + pad) return true; } return false;
  }
  tree(x, y, z, r) { const W = this.c.world(); if (!W.trees?.near) return false; for (const i of W.trees.near(x, z, 6)) { const t = W.trees.tree(i); if (t && !t.down && y < t.y + t.h + .5 && y > t.y - 1 && hypot(t.x - x, t.z - z) < (t.bush ? 1.6 : 2.6) + r) return true; } return false; }
  /* one line over land, rock, timber and trees, and one past the other cars */
  ray(a, b, group, ahead = 0) {
    const v = this.c.veil(this.va.set(...a), this.vb.set(b[0], b[1] + .8, b[2])); if (v >= 3) return 1; { const k = this.c.world().solids?.cut?.(a, [b[0], b[1] + .8, b[2]]); if (k >= 0 && k < .93) return 1; } let n = v / 5; const T = this.T; for (let i = 0; i < T.cars.length; i++) { if (i === group) continue; const c = T.cars[i], V = c.still ? [0, 0, 0] : c.V; for (let k = 2; k < 9; k++) { const t = k / 10, x = a[0] + (b[0] - a[0]) * t - c.c[0] - V[0] * ahead, y = a[1] + (b[1] + .8 - a[1]) * t - c.c[1], z = a[2] + (b[2] - a[2]) * t - c.c[2] - V[2] * ahead, m = c.m; if (abs(x * m[0] + y * m[3] + z * m[6]) < c.J.spec.len / 2 && abs(x * m[2] + y * m[5] + z * m[8]) < 1.5 && abs(y) < 2) { n += .5; break; } } } return min(1, n);
  }
  frameOf(i) { const c = this.body(i); if (!c) return null; const m = c.m, d = c.dir || 1, l = c.still ? 0 : this.c.lag || 0, p = c.pt(0, 0, 0, [0, 0, 0]); return { p: [0, 1, 2].map(k => p[k] - (c.still ? 0 : c.V[k]) * l), x: [m[0] * d, m[3] * d, m[6] * d], y: [m[1], m[4], m[7]], z: [m[2] * d, m[5] * d, m[8] * d] }; }
  bolts(i) { const c = this.body(i); if (!c || i >= 500) return null; const s = c.J.spec, l = s.len / 2, w = s.half || 1.45, h = s.tall || 3.9; return [{ p: [l * .35, 2.2, w + .35], look: [1, -.03, -.06], fov: 72 }, { p: [-l * .5, h + .75, 0], look: [1, -.07, 0], fov: 70 }, { p: [-l * .6, .75, -(w + .45)], look: [1, .03, .05], fov: 76 }, { p: [l * .4, 2.4, -(w + .35)], look: [-1, -.03, .06], fov: 72 }, ...i === 0 ? [{ p: [l + .35, 1.25, .5], look: [1, .02, 0], fov: 80 }] : []]; }
}
