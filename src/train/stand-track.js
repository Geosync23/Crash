/* A small stand-in line for tests and for places that have no line of their own yet. Same interface as track.js (see docs/trains.md):
     new StandTrack({ parts: [[length, curvature]...], cant, x, z, heading, y(s) })   curvature 1/m, + to the right; ends eased over 60 m */
export const GAUGE = 1.435;
const DS = 1;
export class StandTrack {
  constructor(o = {}) {
    const parts = o.parts || [[1500, 0], [420, 1 / 420], [900, 0], [500, -1 / 600], [2200, 0]];
    let len = 0; for (const p of parts) len += p[0];
    const n = this.n = Math.round(len / DS) + 1, K = new Float64Array(n); this.length = (n - 1) * DS; this.loop = false;
    let s0 = 0; for (const [l, k] of parts) { for (let i = 0; i < n; i++) { const s = i * DS; if (s >= s0 && s < s0 + l) K[i] = k; } s0 += l; }
    for (let q = 0; q < 2; q++) { const C = [0]; for (let i = 0; i < n; i++) C.push(C[i] + K[i]); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 15), b = Math.min(n, i + 16); K[i] = (C[b] - C[a]) / (b - a); } }
    this.K = K; this.X = new Float64Array(n); this.Y = new Float64Array(n); this.Z = new Float64Array(n); this.A = new Float64Array(n); this.C = new Float64Array(n);
    let x = o.x || 0, z = o.z || 0, a = o.heading || 0; const y = o.y || (() => 0), cant = o.cant ?? .09;
    for (let i = 0; i < n; i++) { this.X[i] = x; this.Z[i] = z; this.Y[i] = y(i * DS); this.A[i] = a; this.C[i] = Math.max(-cant, Math.min(cant, K[i] * 45)); const m = a + K[i] * DS / 2; x += Math.cos(m) * DS; z += Math.sin(m) * DS; a += K[i] * DS; }
    this.v = o.v || 33; const c = o.crossing ?? 1000, e = this.at(c, {}); this.crossing = { s: c, p: e.p.slice(), dir: [-e.t[2], e.t[0]], width: 7 };
    this.points = []; this.breaks = []; this.start = o.start ?? 400; this.kind = o.kind || 'ground';
  }
  at(s, o) {
    const q = Math.max(0, Math.min(this.n - 1.000001, s / DS)), i = q | 0, u = q - i, { X, Y, Z, A, C, K } = this, L = (D) => D[i] + (D[i + 1] - D[i]) * u, a = L(A), c = L(C), g = (Y[i + 1] - Y[i]) / DS, ca = Math.cos(a), sa = Math.sin(a), l = 1 / Math.hypot(1, g), cc = Math.cos(c), sc = Math.sin(c);
    const p = o.p ||= [0, 0, 0], t = o.t ||= [0, 0, 0], up = o.u ||= [0, 0, 0], r = o.r ||= [0, 0, 0], over = s < 0 ? s : s > this.length ? s - this.length : 0;
    t[0] = ca * l; t[1] = g * l; t[2] = sa * l; p[0] = L(X) + t[0] * over; p[1] = L(Y) + t[1] * over; p[2] = L(Z) + t[2] * over;
    const bx = -ca * g * l, by = l, bz = -sa * g * l; /* up without cant */ up[0] = bx * cc - sa * sc; up[1] = by * cc; up[2] = bz * cc + ca * sc; r[0] = -sa * cc - bx * sc; r[1] = -by * sc; r[2] = ca * cc - bz * sc;
    o.k = L(K); o.g = g; o.v = this.v; o.kind = this.kind; return o;
  }
  near(x, y, z, hint) {
    const { X, Z, n } = this; let b = 0, m = 1e18; const scan = (a, e, st) => { for (let i = Math.max(0, a | 0); i < Math.min(n, e); i += st) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < m) { m = d; b = i; } } };
    if (hint === undefined) { scan(0, n, 8); scan(b - 9, b + 10, 1); } else scan(hint / DS - 12, hint / DS + 13, 1);
    const o = this._o ||= {}; let s = b * DS; for (let k = 0; k < 2; k++) { this.at(s, o); s = Math.max(0, Math.min(this.length, s + (x - o.p[0]) * o.t[0] + (y - o.p[1]) * o.t[1] + (z - o.p[2]) * o.t[2])); } this.at(s, o);
    const dx = x - o.p[0], dy = y - o.p[1], dz = z - o.p[2]; return { s, side: dx * o.r[0] + dy * o.r[1] + dz * o.r[2], up: dx * o.u[0] + dy * o.u[1] + dz * o.u[2] };
  }
}
