// The ways out of a wreck: where the cabin floor has ended up, how far one can still walk along it, and which doors, wing exits
// and tears lead outside. Everything is measured on the wreck as it lies; nothing is decided by how it crashed.
//
//   const W = new Ways({ craft, J, S, cargo, world });  for (const _ of W.scan()) ...   a few milliseconds each
//   W.sta    stations along the aisle: { x, F: floor point, up, rt, room, sec }        W.secs   stretches that hang together: [[k, k, ...], ...]
//   W.exits  { kind: 'door' | 'wing' | 'tear' | 'cut', sec, k, side, line: [[x, y, z, how], ...], h, open, why }   how: '' walk | 'slide' | 'drop'
//   W.inside(x, z) -> [x, y, z]     a point of the cabin floor, given where it was in the undamaged aircraft
//   W.cut(sec) -> exit | null       where the rescuers get in when there is no other way
import * as THREE from 'three';
const { hypot, min, max, abs, floor, round, sin, cos, atan2, PI } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
export const rot = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
// floor height, clear radius, aisle from nose to tail, and the doors: x, sill, top, width, sides (1 right, -1 left), how the leaf opens
export const CABIN = {
  a320: { floor: -.53, axis: .1, rad: 1.62, x0: 12.6, x1: -12.9, step: .82, doors: [{ x: 11.98, y0: -.5, y1: 1.34, w: .82, sides: [1, -1], leaf: 'front', slide: true }, { x: -13, y0: -.44, y1: 1.34, w: .82, sides: [1, -1], leaf: 'front', slide: true }, { x: 2.02, y0: -.06, y1: 1, w: .5, sides: [1, -1], leaf: 'gone', wing: true, slide: true }, { x: .96, y0: -.06, y1: 1, w: .5, sides: [1, -1], leaf: 'gone', wing: true, slide: true }] },
  light: { floor: -.46, axis: .1, rad: .62, x0: 5.1, x1: -2.3, step: .48, doors: [{ x: 4.13, y0: -.48, y1: .6, w: .8, sides: [-1], leaf: 'stairs' }] },
  dolphin: { floor: -.6, axis: .1, rad: .8, x0: 2.6, x1: -1.3, step: .36, doors: [{ x: .59, y0: -.55, y1: .72, w: 1.5, sides: [1, -1], leaf: 'back' }, { x: 2.42, y0: -.45, y1: .6, w: .9, sides: [1, -1], leaf: 'front' }] },
};
export class Ways {
  constructor({ craft, J, S, cargo, world }) { Object.assign(this, { craft, J, S, cargo, w: world }); this.spec = CABIN[craft.id]; this.sta = []; this.secs = []; this.exits = []; this.fires = []; }
  // a point of the undamaged aircraft carried along by three nodes
  pin(x, a) { const c = { x, yaw: 0, how: 'cabin', type: 'way', p: [0, 0, 0], q: [0, 0, 0, 1] }; c.a = a || this.craft.hold(this.J, c)[0]; const m = this.cargo.frame(c.a, this.S.x0), inv = m.q.clone().invert(); c.loc = new THREE.Vector3(...x).sub(m.o).applyQuaternion(inv); c.lq = inv; this.cargo.ride(c); return c; }
  *scan() {
    const { spec, S, J } = this, L = this.sta; if (!spec) return; const X = S.x0, P = S.p, at = n => [P[n * 3], P[n * 3 + 1], P[n * 3 + 2]], near = x => J.ring.reduce((b, r, i) => abs(X[r[0] * 3] - x) < abs(X[J.ring[b][0] * 3] - x) ? i : b, 0), yaw = [0, 0, 1];
    for (let x = spec.x0; x >= spec.x1 - .01; x -= spec.step) {
      const c = this.pin([x, spec.axis, 0]), up = rot(c.q, [0, 1, 0]), fw = rot(c.q, [1, 0, 0]), rt = rot(c.q, yaw), i = near(x), top = at(J.ring[i][0]), rest = X[J.ring[i][0] * 3 + 1] - spec.floor;
      /* what is underfoot: the floor while she sits upright, else whichever part of the shell is lowest now */
      const f = rot(c.q, [0, spec.floor - spec.axis, 0]), d = -up[1], g = [0, -1, 0], k = -fw[1]; let s = [g[0] - fw[0] * k, g[1] - fw[1] * k, g[2] - fw[2] * k]; const l = hypot(...s) || 1; s = s.map(q => q / l * spec.rad); const u = clamp((d + .85) / .25), F = [0, 1, 2].map(e => c.p[e] + lerp(f[e], s[e], u)), wall = J.ring[i].map(at), rad = wall.reduce((a, q) => a + hypot(q[0] - c.p[0], q[1] - c.p[1], q[2] - c.p[2]), 0) / wall.length, rad0 = J.ring[i].reduce((a, n) => a + hypot(X[n * 3] - x, X[n * 3 + 1] - spec.axis, X[n * 3 + 2]), 0) / wall.length;
      /* how high it still is inside: the roof over the floor, or the narrowest way through if she lies on her side */
      const room = u > .5 ? rest * clamp(rad / rad0, 0, 1) : hypot(top[0] - F[0], top[1] - F[1], top[2] - F[2]); L.push({ x, pin: c, C: c.p, F, up, fw, rt, room, rest, i, bad: !F.every(Number.isFinite) || rad > rad0 * 1.7 || rad < rad0 * .5 || room < min(.85, rest * .62), sec: -1 }); if (L.length % 5 === 0) yield;
    }
    /* where the way along the aisle is broken */
    let sec = null; for (let k = 0; k < L.length; k++) { const a = L[k - 1], b = L[k]; if (b.bad) { sec = null; continue; } const d = a && !a.bad ? hypot(b.F[0] - a.F[0], b.F[1] - a.F[1], b.F[2] - a.F[2]) : 99; if (!sec || d > spec.step * 1.55 + .1 || abs(b.F[1] - a.F[1]) > spec.step * .95) { sec = []; this.secs.push(sec); } b.sec = this.secs.length - 1; sec.push(k); }
    yield; for (const d of spec.doors) for (const s of d.sides) { this.door(d, s, near); yield; }
    for (const q of this.secs) { this.tears(q); yield; }
  }
  station(x) { let b = 0; this.sta.forEach((q, k) => { if (abs(q.x - x) < abs(this.sta[b].x - x)) b = k; }); return b; }
  inside(x, z, sec = -1) {
    const L = this.sta, st = this.spec.step; let u = clamp((L[0].x - x) / st, 0, L.length - 1); if (sec >= 0) { const q = this.secs[sec]; u = clamp(u, q[0], q[q.length - 1]); } const i = min(L.length - 2, floor(u)), t = u - i, A = L[i], B = L[i + 1]; const p = [0, 1, 2].map(k => t < 1e-6 ? A.F[k] : lerp(A.F[k], B.F[k], t)), r = A.rt, lvl = hypot(r[0], r[2]) || 1; return [p[0] + r[0] / lvl * z, p[1] + r[1] * z * .8, p[2] + r[2] / lvl * z];
  }
  room(x) { return this.sta[this.station(x)].room; }
  // how far out the skin is at this height, on the undamaged aircraft
  skin(i, y, s) { const X = this.S.x0, R = this.J.ring[i], n = R.length; let z = 0; for (let a = 0; a < n / 2; a++) { const p = R[s > 0 ? a : (n - a) % n], q = R[s > 0 ? a + 1 : n - a - 1], y1 = X[p * 3 + 1], y2 = X[q * 3 + 1]; if (y <= y1 && y >= y2) z = lerp(abs(X[p * 3 + 2]), abs(X[q * 3 + 2]), (y1 - y) / (y1 - y2 || 1)); } return z; }
  door(d, s, near) {
    const { S, J, sta } = this, X = S.x0, P = S.p, i = near(d.x), R = J.ring, n = R[i].length, pick = (r, y) => { let b = -1, e = 1e9; for (let a = 0; a < n; a++) { const o = r[a], z = X[o * 3 + 2] * s, q = abs(X[o * 3 + 1] - y); if (z > .15 && q < e) { e = q; b = o; } } return b; }, j = i + 1 < R.length ? i + 1 : i - 1, ym = (d.y0 + d.y1) / 2, a = [pick(R[i], d.y1), pick(R[i], d.y0), pick(R[j], ym)]; if (new Set(a).size < 3) return;
    const z = this.skin(i, ym, s) * s, c = this.pin([d.x, ym, z], a), k = this.station(d.x), st = sta[k], e = { kind: d.wing ? 'wing' : 'door', d, side: s, k, sec: st.sec, c, i, open: false, forced: false, why: '', use: 0 }; this.exits.push(e);
    /* is the frame of the door still the shape it was, and still on this piece of the cabin? */
    let err = 0, m = 0; const inv = c.lq; for (const r of [i - 1, i, i + 1]) if (R[r]) for (const o of R[r]) { const y = X[o * 3 + 1], zz = X[o * 3 + 2] * s; if (zz < .2 || y < d.y0 - .25 || y > d.y1 + .25) continue; const v = rot([c.q[0], c.q[1], c.q[2], c.q[3]], [X[o * 3] - d.x, y - ym, X[o * 3 + 2] - z]); err += hypot(P[o * 3] - c.p[0] - v[0], P[o * 3 + 1] - c.p[1] - v[1], P[o * 3 + 2] - c.p[2] - v[2]); m++; } e.err = m ? err / m : 9;
    const sill = rot(c.q, [0, d.y0 - ym, 0]), S0 = e.sill = [0, 1, 2].map(q => c.p[q] + sill[q]), I = this.inside(d.x, z * .55); e.gap = hypot(S0[0] - I[0], (S0[1] - I[1]) * .6, S0[2] - I[2]); const o = rot(c.q, [0, 0, s]), l = hypot(o[0], o[2]) || 1; e.out = [o[0] / l, o[2] / l]; e.tilt = o[1]; e.up = rot(c.q, [0, 1, 0])[1];
    if (st.bad) e.why = 'crushed'; else if (e.err > (this.craft.id === 'a320' ? .3 : .2)) e.why = 'jammed'; else if (e.up < .55) { /* on her side: out through the door that looks at the sky, if it is not too far up */ if (e.tilt < .5 || this.craft.id === 'a320') e.why = 'on its side'; else e.top = true; } else if (e.gap > (this.craft.id === 'a320' ? 1.7 : 1.1)) e.why = 'torn away'; this.lead(e);
  }
  // from the sill to the ground, and whether there is room for it
  lead(e) {
    const { d, side: s } = e, w = this.w, S0 = e.sill, inn = this.inside(d ? d.x : this.sta[e.k].x, (this.spec.rad * .55) * s, e.sec), head = this.inside(d ? d.x : this.sta[e.k].x, 0, e.sec); let from = S0, out = e.out; const line = [[...head, ''], [...inn, ''], [S0[0], S0[1], S0[2], '']];
    if (e.kind === 'wing' && !e.why) { /* over the wing and off its back edge, if there still is one */ const q = this.wing(d, s); if (q) { const [a, b] = q, l = hypot(b[0] - a[0], b[2] - a[2]) || 1; if (hypot(a[0] - S0[0], a[1] - S0[1], a[2] - S0[2]) < 2.6 && a[1] - S0[1] < .8 && S0[1] - a[1] < 1.6) { line.push([...a, ''], [...b, '']); from = b; out = [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; e.over = true; } } }
    const g = (r) => w.height(from[0] + out[0] * r, from[2] + out[1] * r); let h = from[1] - g(.8); const slide = d?.slide && !e.why && h > .95 && h < 6 && abs(e.up ?? 1) > .86 && (e.over || e.kind === 'door'); let r = slide ? max(1.8, h * 1.38) : e.top ? 1.9 : h > .5 ? .9 : .7; if (slide) { h = from[1] - g(r); r = max(1.8, h * 1.38); } e.h = h; e.reach = r; e.slide = slide; const F = e.foot = [from[0] + out[0] * r, 0, from[2] + out[1] * r]; F[1] = w.height(F[0], F[2]); e.from = from; e.way = out;
    if (!e.why && w.sea && w.base(F[0], F[2]) < -.6 && !e.over) { /* over water the slide is a raft: it lies flat, tied to the sill */ const L = this.craft.id === 'a320' ? 7.2 : 3.8, lv = w.sea.level(F[0], F[2]); e.h = h = S0[1] - lv; e.raft = true; e.slide = true; e.from = S0; e.way = e.out; e.len = L; e.cap = floor((L - .9) / .62) * 2; e.foot = [S0[0] + e.out[0] * L, lv, S0[2] + e.out[1] * L]; line.push([S0[0] + e.out[0] * .7, lv + .34, S0[2] + e.out[1] * .7, '']); e.line = line; e.why = h < -.35 ? 'under water' : h > 3.4 ? 'too high' : this.hot(e.foot) ? 'fire' : ''; return; }
    line.push([F[0], F[1], F[2], slide ? 'slide' : h > .5 ? 'drop' : '']); const O = [F[0] + out[0] * 1.1, 0, F[2] + out[1] * 1.1]; O[1] = w.height(O[0], O[2]); line.push([...O, '']); e.line = line; if (!e.why) { if (h < -.7) e.why = 'buried'; else if (!slide && h > (e.top ? 3.1 : 2.3)) e.why = 'too high'; else e.why = this.blocked(from, F, out, r); }
  }
  /* anything standing in the way: ground, buildings, trees, another piece of wreckage, fire, water */
  blocked(A, F, out, r) {
    const w = this.w, P = this.S.p, n = this.S.nn; if (w.kind(F[0], F[2]) === 4 || w.sea && w.base(F[0], F[2]) < .2) return 'water'; for (let t = .4; t <= 1.25; t += .2) { const x = lerp(A[0], F[0], t), z = lerp(A[2], F[2], t), y = lerp(A[1], F[1], min(1, t)); if (w.height(x, z) > y + .55) return 'no room'; if (w.solids?.any?.(x, y + .6, z)) return 'no room'; if (w.trees?.near(x, z, .7).length) return 'a tree'; }
    let c = 0; for (let i = 0; i < n; i += 2) { const x = P[i * 3] - A[0], z = P[i * 3 + 2] - A[2], u = x * out[0] + z * out[1]; if (u < min(1, r * .6) || u > r + 1) continue; if (abs(z * out[0] - x * out[1]) > .6) continue; const y = lerp(A[1], F[1], min(1, u / r)); if (P[i * 3 + 1] > y + .35 && P[i * 3 + 1] < y + 1.9) c++; } if (c > 2) return 'wreckage'; if (this.hot(F)) return 'fire'; return '';
  }
  // a wreck afloat moves: how far each stretch of it has drifted since it was measured
  drift() { const D = this.off ||= this.secs.map(() => [0, 0, 0]); this.secs.forEach((q, s) => { let n = 0; const o = [0, 0, 0]; for (let i = 0; i < q.length; i += max(1, q.length >> 2)) { const t = this.sta[q[i]]; t.pin.p = [0, 0, 0]; this.cargo.ride(t.pin); for (let k = 0; k < 3; k++) o[k] += t.pin.p[k] - t.C[k]; n++; } for (let k = 0; k < 3; k++) D[s][k] += (o[k] / n - D[s][k]) * .2; }); return D; }
  hot(F, d = 3.2) { return this.fires.some(f => !f.out && f.kg > .4 && hypot(f.x - F[0], f.z - F[2]) < d); }
  wing(d, s) {
    const W = this.J.wing?.[s > 0 ? 'R' : 'L']?.loops; if (!W) return null; const X = this.S.x0, P = this.S.p, zOf = l => abs(l.reduce((a, n) => a + X[n * 3 + 2], 0) / l.length), pick = z => W.reduce((b, l) => abs(zOf(l) - z) < abs(zOf(b) - z) ? l : b, W[0]), top = (l, x) => { let b = -1, y = -1e9; for (const n of l) if (abs(X[n * 3] - x) < 1.1 && X[n * 3 + 1] > y) { y = X[n * 3 + 1]; b = n; } return b; }, A = pick(3), B = pick(4.1), a = top(A, d.x - .5), te = B.reduce((b, n) => X[n * 3] < X[b * 3] ? n : b, B[0]); if (a < 0) return null; const at = n => [P[n * 3], P[n * 3 + 1] + .06, P[n * 3 + 2]], p = at(a), q = at(te), L = hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), L0 = hypot(X[a * 3] - X[te * 3], X[a * 3 + 1] - X[te * 3 + 1], X[a * 3 + 2] - X[te * 3 + 2]); return abs(L - L0) < .7 && abs(p[1] - q[1]) < 1.7 ? [p, q] : null;
  }
  // an open end of a broken cabin
  tears(q) {
    const L = this.sta; if (q.length < 2) return; const N = L.length; for (const [k, m, o] of [[q[0], q[1], -1], [q[q.length - 1], q[q.length - 2], 1]]) { if (k === (o < 0 ? 0 : N - 1)) continue; const A = L[k].F, B = L[m].F, l = hypot(A[0] - B[0], A[2] - B[2]) || 1, out = [(A[0] - B[0]) / l, (A[2] - B[2]) / l], sill = [A[0] + out[0] * .5, A[1], A[2] + out[1] * .5], e = { kind: 'tear', side: 0, k, sec: L[k].sec, open: false, why: '', out, sill, up: L[k].up[1], use: 0 }; this.exits.push(e); this.lead(e); }
  }
  cut(sec) { // no way out: through the wall, where it is lowest and there is room to stand
    let best = null, c = 1e9; const q = this.secs[sec]; for (const k of q) for (const s of [1, -1]) { const t = this.sta[k], l = hypot(t.rt[0], t.rt[2]) || 1, out = [t.rt[0] / l * s, t.rt[2] / l * s], rad = this.spec.rad + .35, sill = [t.F[0] + out[0] * rad, t.F[1] + .05, t.F[2] + out[1] * rad], e = { kind: 'cut', side: s, k, sec, open: false, why: '', out, sill, up: t.up[1], use: 0 }; this.lead(e); const bad = e.why === 'too high' ? 3 : e.why ? 30 : 0, v = abs(k - q[q.length >> 1]) * .15 + max(0, e.h) + bad; if (v < c && bad < 30) { c = v; best = e; } } return best;
  }
}
