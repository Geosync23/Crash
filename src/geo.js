// Small mesh builder. Every vertex carries its lattice part, surface properties and ids.
const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => a.map((x, i) => x + (b[i] - x) * t) };
export { V };
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(c => (c / 255) ** 2.2); };
// name: [colour, roughness, metalness, clearcoat, paint flag, light channel]
export const MAT = {
  paint: ['#ffffff', .42, .55, 1, 1, 0], under: ['#1a1b1d', .8, .3, 0, 0, 0], plastic: ['#0d0e0f', .62, 0, 0, 0, 0], gloss: ['#050607', .12, 0, 1, 0, 0], rubber: ['#0a0a0a', .9, 0, 0, 0, 0],
  chrome: ['#e8eaec', .1, 1, 0, 0, 0], steel: ['#8b8f94', .42, 1, 0, 0, 0], alloy: ['#b9bdc2', .3, 1, 0, 0, 0], iron: ['#4a4644', .65, .9, 0, 0, 0], rust: ['#4d3a30', .8, .6, 0, 0, 0],
  cloth: ['#2b2c30', .95, 0, 0, 0, 0], leather: ['#5b3a26', .55, 0, 0, 0, 0], dash: ['#17181a', .75, 0, 0, 0, 0], head: ['#ffffff', .2, 0, 0, 0, 1], tail: ['#b00808', .25, 0, 1, 0, 2], amber: ['#ff8a00', .3, 0, 1, 0, 3], plate: ['#f0f0ea', .5, 0, 0, 0, 0], ink: ['#101010', .5, 0, 0, 0, 0], red: ['#c01616', .5, 0, 0, 0, 0], yellow: ['#e6b400', .5, 0, 0, 0, 0], blue: ['#1f56a8', .5, 0, 0, 0, 0], copper: ['#b0683c', .35, 1, 0, 0, 0], glass: ['#ffffff', .03, 0, 0, 0, 0],
};
export class Geo {
  constructor() { this.P = []; this.N = []; this.C = []; this.M = []; this.I = []; this.U = []; this.part = []; this.idx = []; this.s = { part: 0, att: 0, pane: 0 }; this.mat('paint'); this.mir = 0; }
  mat(m) { const a = typeof m === 'string' ? MAT[m] : m; this.m = [...hex(a[0]), ...a.slice(1)]; return this; }
  on(part, att = 0, pane = 0) { this.s = { part, att, pane }; return this; }
  vtx(p, n, u = 0, v = 0) {
    const m = this.m, s = this.s; this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.C.push(m[0], m[1], m[2]); this.M.push(m[3], m[4], m[5], m[6]); this.I.push(s.att, s.pane, m[7]); this.U.push(u, v); this.part.push(s.part); return this.part.length - 1;
  }
  // Grid surface from fn(s,t). Winding and normals are made to face `out` (vector or function of position).
  patch(fn, ns, nt, o = {}) {
    const { s0 = 0, s1 = 1, t0 = 0, t1 = 1, out = null, flange = 0, skip = null, ease = null } = o, W = ns + 1, pts = [];
    for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) { const a = ease ? ease(i / ns) : i / ns; pts.push(fn(s0 + (s1 - s0) * a, t0 + (t1 - t0) * j / nt)); }
    const nor = pts.map(() => [0, 0, 0]), F = [];
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (skip && skip(i, j)) continue;
      for (const [x, y, z] of [[a, b, d], [a, d, c]]) { const n = V.cross(V.sub(pts[y], pts[x]), V.sub(pts[z], pts[x])); if (Math.hypot(...n) < 1e-9) continue; F.push([x, y, z]); for (const q of [x, y, z]) for (let k = 0; k < 3; k++) nor[q][k] += n[k]; }
    }
    let sgn = 0; pts.forEach((p, i) => { const q = typeof out === 'function' ? out(p) : out || [0, p[1] - .55, p[2] * 1.2]; sgn += V.dot(nor[i], q); }); sgn = sgn < 0 ? -1 : 1;
    const N = nor.map(n => V.norm(n).map(x => x * sgn)), id = pts.map((p, i) => this.vtx(p, N[i], (i % W) / ns, (i / W | 0) / nt));
    for (const [a, b, c] of F) sgn > 0 ? this.idx.push(id[a], id[b], id[c]) : this.idx.push(id[a], id[c], id[b]);
    if (flange) { const keep = this.m; this.mat('rubber'); // turn the panel edge inwards so gaps have depth
      const ring = []; for (let i = 0; i <= ns; i++) ring.push(i); for (let j = 1; j <= nt; j++) ring.push(j * W + ns); for (let i = ns - 1; i >= 0; i--) ring.push(nt * W + i); for (let j = nt - 1; j > 0; j--) ring.push(j * W);
      const cen = V.mix(pts[0], pts[pts.length - 1], .5); let pa = -1, pb = -1, fa, fb;
      for (let q = 0; q <= ring.length; q++) { const i = ring[q % ring.length], p = pts[i], n = V.norm(V.sub(p, cen)), a = this.vtx(p, n), b = this.vtx(V.add(p, N[i], -flange), n); if (q) this.idx.push(pa, pb, b, pa, b, a); pa = a; pb = b; }
      this.m = keep;
    }
    return { pts, N, ns, nt };
  }
  quad(a, b, c, d) { const n = V.norm(V.cross(V.sub(b, a), V.sub(d, a))), i = [this.vtx(a, n, 0, 0), this.vtx(b, n, 1, 0), this.vtx(c, n, 1, 1), this.vtx(d, n, 0, 1)]; this.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); }
  box(c, s, yaw = 0, pitch = 0, bev = 0) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), [a, b, d] = s.map(x => x / 2);
    const T = (x, y, z) => { const X = x * cp - y * sp, Y = x * sp + y * cp; return [c[0] + X * cy + z * sy, c[1] + Y, c[2] - X * sy + z * cy]; };
    const k = bev, f = (p, q, r, t) => this.quad(T(...p), T(...q), T(...r), T(...t));
    f([a, -b, d], [a, -b, -d], [a, b, -d], [a, b, d]); f([-a, -b, -d], [-a, -b, d], [-a, b, d], [-a, b, -d]);
    f([-a, b, d], [a, b, d], [a, b, -d], [-a, b, -d]); f([-a, -b, -d], [a, -b, -d], [a, -b, d], [-a, -b, d]);
    f([-a, -b, d], [a, -b, d], [a, b, d], [-a, b, d]); f([a, -b, -d], [-a, -b, -d], [-a, b, -d], [a, b, -d]);
  }
  // Tube along a polyline; radius may vary per point
  tube(path, r, seg = 8, cap = true) {
    const R = i => Array.isArray(r) ? r[i] : r; let prev = null; const rows = [];
    path.forEach((p, i) => {
      const d = V.norm(V.sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])); let u = V.cross(d, prev || (Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])); u = V.norm(u); const w = V.norm(V.cross(d, u)); prev = V.cross(u, d); 
      const row = []; for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, n = [0, 1, 2].map(q => u[q] * Math.cos(a) + w[q] * Math.sin(a)); row.push(this.vtx(V.add(p, n, R(i)), n, k / seg, i)); } rows.push(row);
      if (i) for (let k = 0; k < seg; k++) { const A = rows[i - 1], B = rows[i]; this.idx.push(A[k], A[k + 1], B[k + 1], A[k], B[k + 1], B[k]); }
      if (cap && (i === 0 || i === path.length - 1)) { const n = i ? d : d.map(x => -x), c = this.vtx(p, n), q = row.map((_, k) => { const a = k / seg * Math.PI * 2; return this.vtx(V.add(p, [0, 1, 2].map(z => u[z] * Math.cos(a) + w[z] * Math.sin(a)), R(i)), n); }); for (let k = 0; k < seg; k++) i ? this.idx.push(c, q[k], q[k + 1]) : this.idx.push(c, q[k + 1], q[k]); }
    });
  }
  cyl(a, b, r, seg = 12) { this.tube([a, b], r, seg); }
  // Surface of revolution about an axis through c. prof: [[along, radius], ...]
  lathe(c, axis, prof, seg = 32, sharp = false) {
    const d = V.norm(axis), u = V.norm(V.cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), w = V.cross(d, u);
    const ring = (p, na, nr) => { const row = []; for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, e = [0, 1, 2].map(q => u[q] * Math.cos(a) + w[q] * Math.sin(a)); row.push(this.vtx([0, 1, 2].map(q => c[q] + d[q] * p[0] + e[q] * p[1]), V.norm([0, 1, 2].map(q => d[q] * na + e[q] * nr)), k / seg, p[0])); } return row; };
    const sn = []; for (let i = 0; i < prof.length - 1; i++) { const x = prof[i + 1][0] - prof[i][0], y = prof[i + 1][1] - prof[i][1], l = Math.hypot(x, y) || 1; sn.push([-y / l, x / l]); }
    const link = (A, B) => { for (let k = 0; k < seg; k++) this.idx.push(A[k], B[k + 1], B[k], A[k], A[k + 1], B[k + 1]); };
    if (sharp) for (let i = 0; i < sn.length; i++) link(ring(prof[i], ...sn[i]), ring(prof[i + 1], ...sn[i]));
    else { let A = null; prof.forEach((p, i) => { const a = sn[Math.max(0, i - 1)], b = sn[Math.min(sn.length - 1, i)], B = ring(p, a[0] + b[0], a[1] + b[1]); if (A) link(A, B); A = B; }); }
  }
  ball(c, r, seg = 12, sq = 1) { const pr = []; for (let i = 0; i <= seg; i++) { const a = Math.PI * i / seg; pr.push([-Math.cos(a) * r * sq, Math.sin(a) * r]); } this.lathe(c, [1, 0, 0], pr, seg); }
}
