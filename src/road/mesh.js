/* A growing triangle list for one vehicle, with the few solids every piece is made of. No three.js.
   State set before drawing: bone (part number + 1, 120.. people, 232.. wheels, 0 fixed), pane, k (MAT), r roughness,
   ao, col, dent, buckle, and an offset with an optional half turn for nested vehicles.
   take() binds every vertex to the cage and returns plain typed arrays. */
import { locate } from './cage.js';

export const PEOPLE = 120, WHEELS = 232;
const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const cache = new Map();
const rgb = c => { // square root of the linear colour in 0..255: even steps for the eye, one multiplication to undo
  let q = cache.get(c); if (q) return q;
  const n = c.length === 4 ? parseInt(c.slice(1).replace(/./g, '$&$&'), 16) : parseInt(c.slice(1), 16);
  q = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.round(Math.sqrt(LIN[v]) * 255)); cache.set(c, q); return q;
};
export const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, y, z) => { // smooth, 0..1
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
};
const BENT = Array.from({ length: 25 }, (_, n) => Array.from({ length: n + 1 }, (_, i) => [Math.cos(i / n * Math.PI * 2), Math.sin(i / n * Math.PI * 2)]));

export class Mesh {
  constructor(cap = 6000) { this.n = 0; this.ni = 0; this.cap = 0; this.icap = 0; this.grow(cap); this.igrow(cap * 4); this.o = [0, 0, 0]; this.turn = 0; this.sy = 1; this.reset(); }
  reset() { this.bone = 0; this.pane = 0; this.k = 0; this.r = .6; this.ao = 1; this.dent = 0; this.buckle = 0; this.still = 0; this.c = rgb('#888888'); this.wear = 0; return this; }
  clear() { this.n = this.ni = 0; this.o = [0, 0, 0]; this.turn = 0; return this.reset(); }
  grow(c) { const old = this.cap ? this : null; const f = (T, k, a) => { const b = new T(c * k); if (a) b.set(a); return b; }; this.pos = f(Float32Array, 3, old && this.pos); this.nrm = f(Int8Array, 4, old && this.nrm); this.color = f(Uint8Array, 4, old && this.color); this.meta = f(Uint8Array, 4, old && this.meta); this.aux = f(Uint8Array, 4, old && this.aux); this.uv = f(Uint16Array, 2, old && this.uv); this.cap = c; }
  igrow(c) { const b = new Uint32Array(c); if (this.icap) b.set(this.index); this.index = b; this.icap = c; }
  set(o) { for (const k in o) if (k === 'col') this.c = rgb(o.col); else this[k] = o[k]; return this; }
  v(x, y, z, nx, ny, nz, u = 0, w = 0) {
    if (this.n >= this.cap) this.grow(this.cap * 2);
    const i = this.n++, a = i * 3, b = i * 4, l = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), t = this.turn ? -1 : 1;
    this.pos[a] = x * t + this.o[0]; this.pos[a + 1] = y + this.o[1]; this.pos[a + 2] = z * t + this.o[2];
    this.nrm[b] = nx * l * t; this.nrm[b + 1] = ny * l; this.nrm[b + 2] = nz * l * t; this.nrm[b + 3] = Math.min(127, this.wear * 127);
    this.color[b] = this.c[0]; this.color[b + 1] = this.c[1]; this.color[b + 2] = this.c[2]; this.color[b + 3] = this.r * 255;
    this.meta[b] = this.bone; this.meta[b + 1] = this.pane; this.meta[b + 2] = this.k; this.meta[b + 3] = this.ao * 255;
    let d = this.dent; if (d > .02) d *= Math.max(0, noise(x * 2.1 + 9, y * 2.6, z * 2.1) * 2.4 - 1.05); this.aux[b] = d > 1 ? 255 : d * 255; this.aux[b + 1] = this.buckle * 255; this.aux[b + 2] = this.still * 255;
    this.uv[i * 2] = u * 65535; this.uv[i * 2 + 1] = w * 65535; return i;
  }
  t(a, b, c) { if (this.ni + 3 > this.icap) this.igrow(this.icap * 2); this.index[this.ni++] = a; this.index[this.ni++] = b; this.index[this.ni++] = c; }
  q(a, b, c, d) { this.t(a, b, c); this.t(a, c, d); }

  /* a sheet over fn(a, b) for the given lists; out = rough outward direction, decides which face is the front.
     opt.uv maps the sheet to 0..1, opt.buckle(i, j) and opt.n(normal, i, j) adjust single vertices */
  sheet(fn, A, B, out, opt = {}) {
    const na = A.length, nb = B.length, P = [], ea = (A[na - 1] - A[0]) * .02 || 1e-3, eb = (B[nb - 1] - B[0]) * .02 || 1e-3, base = this.n;
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) P.push(fn(A[i], B[j], i, j));
    let flip = 0;
    for (let j = 0, k = 0; j < nb; j++) for (let i = 0; i < na; i++, k++) {
      const p = P[k], pa = opt.flat ? P[j * na + Math.min(na - 1, i + 1)] : fn(A[i] + (i === na - 1 ? -ea : ea), B[j], i, j), pb = opt.flat ? P[Math.min(nb - 1, j + 1) * na + i] : fn(A[i], B[j] + (j === nb - 1 ? -eb : eb), i, j), sa = !opt.flat && i === na - 1 ? -1 : 1, sb = !opt.flat && j === nb - 1 ? -1 : 1;
      const ux = (pa[0] - p[0]) * sa, uy = (pa[1] - p[1]) * sa, uz = (pa[2] - p[2]) * sa, vx = (pb[0] - p[0]) * sb, vy = (pb[1] - p[1]) * sb, vz = (pb[2] - p[2]) * sb;
      let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n); if (l < 1e-12) n = out.slice(); else { const s = (n[0] * out[0] + n[1] * out[1] + n[2] * out[2]) < 0 ? -1 : 1; n = n.map(q => q * s / l); flip += s; }
      if (opt.n) opt.n(n, i, j); if (opt.buckle) this.buckle = opt.buckle(i / (na - 1), j / (nb - 1));
      const h = opt.off || 0; this.v(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h, n[0], n[1], n[2], opt.uv ? opt.uv[0] + (opt.uv[2] - opt.uv[0]) * i / (na - 1) : 0, opt.uv ? opt.uv[1] + (opt.uv[3] - opt.uv[1]) * j / (nb - 1) : 0);
    }
    if (opt.buckle) this.buckle = 0;
    for (let j = 0; j < nb - 1; j++) for (let i = 0; i < na - 1; i++) { const a = base + j * na + i, b = a + 1, c = b + na, d = a + na; flip < 0 ? this.q(a, d, c, b) : this.q(a, b, c, d); }
    return base;
  }
  /* block with softened edges when b > 0; axes given by yaw about y, pitch about z, roll about x */
  box(c, h, b = 0, o = {}) {
    let R = null;
    if (o.yaw || o.pitch || o.roll) { const cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0), cp = Math.cos(o.pitch || 0), sp = Math.sin(o.pitch || 0), cr = Math.cos(o.roll || 0), sr = Math.sin(o.roll || 0); R = (x, y, z) => { let a = y * cr - z * sr, e = y * sr + z * cr; const f = x * cp - a * sp; a = x * sp + a * cp; return [f * cy + e * sy, a, -f * sy + e * cy]; }; }
    const tp = o.tp || 0, V = (x, y, z, nx, ny, nz) => { if (tp) { const k = 1 - tp * (y / h[1] * .5 + .5); x *= k; z *= k; } if (R) { const p = R(x, y, z), n = R(nx, ny, nz); return this.v(c[0] + p[0], c[1] + p[1], c[2] + p[2], n[0], n[1], n[2]); } return this.v(c[0] + x, c[1] + y, c[2] + z, nx, ny, nz); };
    b = Math.min(b, h[0] * .7, h[1] * .7, h[2] * .7); const X = h[0], Y = h[1], Z = h[2], x = X - b, y = Y - b, z = Z - b, f = [], u = b > 1e-4 ? .32 : 0;
    // six faces; with a bevel the corner normals lean outward, which reads as a rounded edge
    for (const s of [1, -1]) {
      const a = [V(s * X, -y, -z, s, -u, -u), V(s * X, y, -z, s, u, -u), V(s * X, y, z, s, u, u), V(s * X, -y, z, s, -u, u)]; s > 0 ? this.q(a[0], a[1], a[2], a[3]) : this.q(a[0], a[3], a[2], a[1]);
      const e = [V(-x, s * Y, -z, -u, s, -u), V(-x, s * Y, z, -u, s, u), V(x, s * Y, z, u, s, u), V(x, s * Y, -z, u, s, -u)]; s > 0 ? this.q(e[0], e[1], e[2], e[3]) : this.q(e[0], e[3], e[2], e[1]);
      const g = [V(-x, -y, s * Z, -u, -u, s), V(x, -y, s * Z, u, -u, s), V(x, y, s * Z, u, u, s), V(-x, y, s * Z, -u, u, s)]; s > 0 ? this.q(g[0], g[1], g[2], g[3]) : this.q(g[0], g[3], g[2], g[1]); f.push({ a, e, g });
    }
    if (!u) return; const [p, m] = f, A = [p.a, m.a], E = [p.e, m.e], G = [p.g, m.g]; // 0 = plus side, 1 = minus side
    this.seam(A, E, G);
  }
  seam(A, E, G) { // edges and corners of a softened block; the winding is checked against the outside
    const P = this.pos, N = this.nrm, tri = (a, b, d) => { const x = P[b * 3] - P[a * 3], y = P[b * 3 + 1] - P[a * 3 + 1], z = P[b * 3 + 2] - P[a * 3 + 2], u = P[d * 3] - P[a * 3], v = P[d * 3 + 1] - P[a * 3 + 1], w = P[d * 3 + 2] - P[a * 3 + 2]; const s = (y * w - z * v) * N[a * 4] + (z * u - x * w) * N[a * 4 + 1] + (x * v - y * u) * N[a * 4 + 2]; s >= 0 ? this.t(a, b, d) : this.t(a, d, b); }, Q = (a, b, d, e) => { tri(a, b, d); tri(a, d, e); };
    for (const s of [0, 1]) { // s: which x side
      const a = A[s]; // -y-z, +y-z, +y+z, -y+z
      const e = (t, z) => E[t][s ? (z ? 1 : 0) : (z ? 2 : 3)], g = (t, y) => G[t][s ? (y ? 3 : 0) : (y ? 2 : 1)];
      Q(a[1], a[2], e(0, 1), e(0, 0)); Q(a[0], a[3], e(1, 1), e(1, 0)); Q(a[2], a[3], g(0, 0), g(0, 1)); Q(a[1], a[0], g(1, 0), g(1, 1));
      tri(a[2], e(0, 1), g(0, 1)); tri(a[1], e(0, 0), g(1, 1)); tri(a[3], e(1, 1), g(0, 0)); tri(a[0], e(1, 0), g(1, 0));
    }
    for (const t of [0, 1]) for (const z of [0, 1]) { const e = E[t], g = G[z ? 0 : 1], y = t === 0; Q(e[z ? 1 : 0], e[z ? 2 : 3], g[y ? 2 : 1], g[y ? 3 : 0]); }
  }
  cyl(a, b, r0, r1, n, o = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1e-6; for (let k = 0; k < 3; k++) d[k] /= l; n = Math.max(3, Math.min(24, n | 0));
    const e = Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0], u = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], m = Math.hypot(...u); for (let k = 0; k < 3; k++) u[k] /= m; const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const sl = (r0 - r1) / l, C = BENT[n], base = this.n; for (const [cs, sn] of C) { const x = u[0] * cs + w[0] * sn, y = u[1] * cs + w[1] * sn, z = u[2] * cs + w[2] * sn; this.v(a[0] + x * r0, a[1] + y * r0, a[2] + z * r0, x + d[0] * sl, y + d[1] * sl, z + d[2] * sl); this.v(b[0] + x * r1, b[1] + y * r1, b[2] + z * r1, x + d[0] * sl, y + d[1] * sl, z + d[2] * sl); }
    for (let i = 0; i < n; i++) { const p = base + i * 2; this.q(p, p + 2, p + 3, p + 1); }
    if (o.open) return; const keep = this.c, kk = this.k; if (o.cap) { this.c = rgb(o.cap); }
    for (const [p, r, s] of [[a, r0, -1], [b, r1, 1]]) { if (r < .004) continue; const q = this.v(p[0], p[1], p[2], d[0] * s, d[1] * s, d[2] * s, .5, .5), f = this.n; for (const [cs, sn] of C) this.v(p[0] + (u[0] * cs + w[0] * sn) * r, p[1] + (u[1] * cs + w[1] * sn) * r, p[2] + (u[2] * cs + w[2] * sn) * r, d[0] * s, d[1] * s, d[2] * s, .5 + cs * .5, .5 + sn * .5); for (let i = 0; i < n; i++) s > 0 ? this.t(q, f + i, f + i + 1) : this.t(q, f + i + 1, f + i); }
    this.c = keep; this.k = kk;
  }
  ball(c, h, n, o = {}) {
    const m = Math.max(3, Math.ceil(n * .6)), N = Math.max(5, Math.min(24, Math.round(n))), C = BENT[N], base = this.n;
    for (let j = 0; j <= m; j++) { const t = j / m * Math.PI, y = Math.cos(t), r = Math.sin(t); for (let i = 0; i <= N; i++) { const [cs, sn] = C[i], x = cs * r, z = sn * r, k = o.rough ? .82 + .36 * hash(((i % N) * 7.3) | 0, j * 3, c[0] * 10 | 0) : 1; this.v(c[0] + x * h[0] * k, c[1] + y * h[1] * k, c[2] + z * h[2] * k, x / h[0], y / h[1], z / h[2], i / N, j / m); } }
    for (let j = 0; j < m; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i, b = a + N + 1; if (j) this.t(a, a + 1, b); if (j < m - 1) this.t(a + 1, b + 1, b); }
  }
  ring(c, R, q, ax, n, m, o = {}) { // torus
    n = Math.max(6, Math.min(24, n | 0)); m = Math.max(3, Math.min(24, m | 0)); const C = BENT[n], D = BENT[m], base = this.n, P = ax === 'x' ? (a, b, e) => [e, a, b] : ax === 'y' ? (a, b, e) => [b, e, a] : (a, b, e) => [a, b, e];
    for (const [a, b] of C) for (const [e, f] of D) { const r = R + e * q, p = P(a * r, b * r, f * (o.w || q)), k = P(a * e, b * e, f); this.v(c[0] + p[0], c[1] + p[1], c[2] + p[2], k[0], k[1], k[2]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base + i * (m + 1) + j, b = a + m + 1; this.q(a, b, b + 1, a + 1); }
  }
  quad(a, b, c, d, n, uv = [0, 0, 1, 1]) { // corners: lower left, lower right, upper right, upper left as seen from outside
    const i = this.v(...a, ...n, uv[0], uv[1]), j = this.v(...b, ...n, uv[2], uv[1]), k = this.v(...c, ...n, uv[2], uv[3]), l = this.v(...d, ...n, uv[0], uv[3]), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] >= 0 ? this.q(i, j, k, l) : this.q(i, l, k, j); return i;
  }
  hex(q) { // eight free corners
    const c = [0, 1, 2].map(k => q.reduce((s, p) => s + p[k], 0) / 8);
    for (const f of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) { const [a, b, d, e] = f.map(i => q[i]), u = [0, 1, 2].map(k => d[k] - a[k]), w = [0, 1, 2].map(k => e[k] - b[k]); let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const m = [0, 1, 2].map(k => (a[k] + b[k] + d[k] + e[k]) / 4 - c[k]); if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) n = n.map(v => -v); this.quad(a, b, d, e, n); }
  }
  /* binds every vertex to the cage: eight point numbers, the place in the cell (1/16 units) and the normal seen from
     the cell, so that the deformed cage gives the deformed normal */
  take(C, slot = 0) {
    const n = this.n, ids = new Uint8Array(n * 8), stu = new Int16Array(n * 4), cn = new Int16Array(n * 4), T = [0, 0, 0], k = 32767 / 16, { cells, p } = C, { pos, nrm } = this, D = new Float64Array(9);
    for (let i = 0; i < n; i++) {
      const c = locate(C, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], T) * 8, [s, t, u] = T; D.fill(0);
      for (let j = 0; j < 8; j++) {
        const id = cells[c + j], o = id * 3, a = j & 1 ? s : 1 - s, b = j & 2 ? t : 1 - t, e = j & 4 ? u : 1 - u, ws = (j & 1 ? 1 : -1) * b * e, wt = (j & 2 ? 1 : -1) * a * e, wu = (j & 4 ? 1 : -1) * a * b; ids[i * 8 + j] = id;
        D[0] += ws * p[o]; D[1] += ws * p[o + 1]; D[2] += ws * p[o + 2]; D[3] += wt * p[o]; D[4] += wt * p[o + 1]; D[5] += wt * p[o + 2]; D[6] += wu * p[o]; D[7] += wu * p[o + 1]; D[8] += wu * p[o + 2];
      }
      const x = nrm[i * 4], y = nrm[i * 4 + 1], z = nrm[i * 4 + 2], a = x * D[0] + y * D[1] + z * D[2], b = x * D[3] + y * D[4] + z * D[5], e = x * D[6] + y * D[7] + z * D[8], l = 32767 / (Math.max(Math.abs(a), Math.abs(b), Math.abs(e)) || 1);
      cn[i * 4] = a * l; cn[i * 4 + 1] = b * l; cn[i * 4 + 2] = e * l;
      for (let j = 0; j < 3; j++) stu[i * 4 + j] = Math.max(-32767, Math.min(32767, Math.round(T[j] * k))); stu[i * 4 + 3] = slot;
    }
    return { n, ni: this.ni, pos: pos.slice(0, n * 3), nrm: nrm.slice(0, n * 4), color: this.color.slice(0, n * 4), meta: this.meta.slice(0, n * 4), aux: this.aux.slice(0, n * 4), uv: this.uv.slice(0, n * 2), ids, stu, cn, index: this.index.slice(0, this.ni) };
  }
}
