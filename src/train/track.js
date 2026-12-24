/* A railway line as a curve. No rendering, no three.js: runs in node.

     const L = new Track('field' | 'mountain')          or new Track(plan) with a plan as in plans.js
     L.length  L.loop  L.start  L.crossing  L.points  L.breaks  L.halt  L.works
     L.at(s, o)                 o = { p, t, u, r, k, g, v, kind }; o and its arrays are reused when given
     L.near(x, y, z, hint, o)   { s, side, up }; hint: the s found for the same thing a moment ago (makes it cheap); o is reused
     L.tip(s, h)                speed at which a body with its weight h metres above the rail goes over in the curve there
     L.startFor(v, t)           where to begin so that the first event is t seconds away at speed v
     L.tear(s, len, kind)       records damage in L.breaks and returns it;  L.mend() forgets all of it
     L.broken(s)                the break at s, or null
     L.land                     the country round it (land.js): L.land.ground() is a ground object for tests without a browser

   Directions: x and z lie flat, y is up, s grows forward, +k and +side are to the right. The line is stored once a metre;
   curves have easings in which curvature and cant grow evenly. On a loop any s is allowed and is taken round; on an open line
   whatever lies beyond an end is straight on. */
import { PLANS } from './plans.js';
import { Land } from './land.js';
export const GAUGE = 1.435;
export const KINDS = ['ground', 'cut', 'bank', 'bridge', 'trestle', 'tunnel'];
const { abs, atan2, cos, sin, sqrt, hypot, floor, max, min, round, PI } = Math, G = 9.81;
const turn = a => a - 2 * PI * round(a / (2 * PI));
const HALF = GAUGE / 2 + .035;                       /* half the distance between the middles of the rail heads */
const CELL = 32, CN = 160, C0 = -CN * CELL / 2, REACH = 40;   /* look-up squares */

export class Track {
  constructor(place = 'field') {
    const P = this.plan = typeof place === 'string' ? PLANS[place] : place; if (!P) throw new Error('No such line: ' + place);
    this.id = P.id; this.name = P.name; this.loop = !!P.loop; this.breaks = []; this.points = []; this.crossing = null; this.halt = null; this.works = [];
    this.lay(P.raw || this.trace(P.pis, P)); if (P.raw) return;
    this.heights(P); this.ranges(P); this.index();
    for (const b of P.branch || []) this.fork(b);
    this.land = new Land(this); this.sort(); for (const p of this.points) { p.to.land = this.land; p.to.sort(); }
    if (P.cross) { const c = P.cross, q = { s: c.s ?? this.near(c.x, this.yAt(c.x, c.z), c.z).s }, o = this.at(q.s), l = hypot(...c.dir); this.crossing = { s: q.s, p: [...o.p], dir: [c.dir[0] / l, c.dir[1] / l], width: c.width }; }
    if (P.halt) { const c = P.halt, s = c.s ?? this.near(c.x, this.yAt(c.x, c.z), c.z).s; this.halt = { s0: s - c.len / 2, s1: s + c.len / 2, side: c.side, name: c.name, w: 3.2, h: .82, gap: 1.62 }; }
    this.first = P.first ?? (this.crossing ? this.crossing.s : this.length * .3); this.start = this.startFor(62);
  }

  /* ---------- the plan view: straight pieces, easings and arcs ---------- */
  trace(pis, P) {
    const n = pis.length, loop = this.loop, C = [], vc = P.cant || .1;
    for (let i = 0; i < n; i++) {
      if (!loop && (i === 0 || i === n - 1)) { C.push({ T: 0, x: pis[i][0], z: pis[i][1], pts: null }); continue; }
      const a = pis[(i + n - 1) % n], b = pis[i], c = pis[(i + 1) % n], h0 = atan2(b[1] - a[1], b[0] - a[0]), d = turn(atan2(c[1] - b[1], c[0] - b[0]) - h0), R = b[2] || 300, sg = d < 0 ? -1 : 1;
      if (abs(d) < 1e-4) { C.push({ T: 0, x: b[0], z: b[1], pts: null }); continue; }
      const Ls = min(b[3] || max(24, 5.2 * sqrt(R)), R * abs(d) * .9), Lc = R * abs(d) - Ls, len = Lc + 2 * Ls, m = Math.ceil(len * 4), ds = len / m;
      /* heading is exact at every point; places come from the middle of each short step */
      const kk = s => s < Ls ? s / Ls / R : s > len - Ls ? (len - s) / Ls / R : 1 / R, hh = s => s < Ls ? s * s / (2 * Ls * R) : s > len - Ls ? abs(d) - (len - s) ** 2 / (2 * Ls * R) : Ls / (2 * R) + (s - Ls) / R;
      let x = 0, z = 0; const pts = [[0, 0, 0, 0, 0]]; for (let j = 0; j < m; j++) { const h = hh((j + .5) * ds); x += cos(h) * ds; z += sin(h) * ds; const s = (j + 1) * ds; pts.push([s, x, z, hh(s), kk(s)]); }
      const T = hypot(x, z) / (2 * cos(abs(d) / 2)), cc = cos(h0), ss = sin(h0), X = b[0] - cc * T, Z = b[1] - ss * T;
      C.push({ T, len, R, pts: pts.map(([s, u, v, h, k]) => [s, X + cc * u - ss * v * sg, Z + ss * u + cc * v * sg, h0 + h * sg, k * sg]) });
    }
    const raw = []; let s = 0; const put = (q, s0) => raw.push([s0 + q[0], q[1], q[2], q[3], q[4]]); this.spare = [];
    const N = loop ? n : n - 1; for (let i = 0; i < N; i++) {
      const A = C[i], B = C[(i + 1) % n], a = pis[i], b = pis[(i + 1) % n], h = atan2(b[1] - a[1], b[0] - a[0]), l = hypot(b[0] - a[0], b[1] - a[1]), free = l - A.T - B.T; this.spare.push(round(free)); if (free < -.01) throw new Error(`Curves ${i} and ${i + 1} of ${P.id} overlap by ${(-free).toFixed(0)} m`);
      const x = a[0] + cos(h) * A.T, z = a[1] + sin(h) * A.T; put([0, x, z, h, 0], s); s += free; if (!B.pts) { if (i === N - 1) put([0, b[0], b[1], h, 0], s); continue; } for (let j = 0; j < B.pts.length; j++) put(B.pts[j], s); s += B.len;
    }
    /* headings must run on without a jump of a full turn */
    for (let i = 1; i < raw.length; i++) raw[i][3] = raw[i - 1][3] + turn(raw[i][3] - raw[i - 1][3]); return { L: s, raw };
  }
  /* one sample per metre */
  lay({ L, raw, y, bank }) {
    const n = this.n = round(L), h = this.h = L / n, N = n + 1, mk = () => new Float64Array(N); this.length = L; const X = this.X = mk(), Y = this.Y = mk(), Z = this.Z = mk(), A = this.A = mk(), K = this.K = mk(), W = this.W = mk(), S = this.Sl = mk(), V = this.V = mk(); this.Q = new Uint8Array(N);
    for (let i = 0, j = 0; i < N; i++) { const s = min(i * h, L); while (j < raw.length - 2 && raw[j + 1][0] <= s) j++; const a = raw[j], b = raw[j + 1], d = b[0] - a[0], f = d > 1e-9 ? min(1, (s - a[0]) / d) : 0; A[i] = a[3] + (b[3] - a[3]) * f; K[i] = a[4] + (b[4] - a[4]) * f;
      /* between two raw points: along the mean direction, so that long straights stay exact */
      X[i] = a[1] + (b[1] - a[1]) * f; Z[i] = a[2] + (b[2] - a[2]) * f; if (y) { Y[i] = y(s)[0]; S[i] = y(s)[1]; } if (bank) W[i] = bank(s); }
    this.speeds(this.plan?.vmax || 40);
  }
  speeds(vmax) {
    const { n, K, W, V, h } = this, Vc = this.cantMax = this.plan?.cant ?? .1;
    if (!this.plan?.raw) for (let i = 0; i <= n; i++) W[i] = max(-Vc, min(Vc, K[i] * 60)) * (abs(K[i]) > 0 ? 1 : 0);
    if (!this.plan?.raw) { /* full cant at the full curvature of this curve, growing evenly along the easing */ let i = 0; while (i <= n) { if (K[i] === 0) { W[i++] = 0; continue; } let j = i, m = 0; while (j <= n && K[j] !== 0 && K[j] > 0 === K[i] > 0) { m = max(m, abs(K[j])); j++; } const c = min(Vc, m * 60) / m; for (let q = i; q < j; q++) W[q] = K[q] * c; i = j; } }
    for (let i = 0; i <= n; i++) V[i] = min(vmax, sqrt((1 + G * abs(W[i])) / max(abs(K[i]), 1e-6)));
    /* the board stands 40 m before the curve, and the limit ends where the whole curve does */
    const q = round(40 / h), O = Float64Array.from(V); for (let i = 0; i <= n; i++) { let m = O[i]; for (let j = 1; j <= q; j++) { const a = this.loop ? (i + j) % n : min(n, i + j); if (O[a] < m) m = O[a]; } V[i] = m; }
  }
  /* rail height: straight slopes, their breaks rounded by a sliding mean taken twice */
  heights(P) {
    const { n, h, Y, Sl, loop, length: L } = this, G0 = (P.grade || [[0, P.y0 || 0]]).map(([s, y]) => [s < 0 ? L + s + (s === -1 ? 1 : 0) : s, y]); if (loop) G0.push([L, G0[0][1]]);
    let A = new Float64Array(n + 1); for (let i = 0, j = 0; i <= n; i++) { const s = i * h; while (j < G0.length - 2 && G0[j + 1][0] < s) j++; const a = G0[j], b = G0[j + 1] || a, f = b === a ? 0 : max(0, min(1, (s - a[0]) / (b[0] - a[0]))); A[i] = a[1] + (b[1] - a[1]) * f; }
    for (let q = 0; q < 2; q++) { const w = 45, B = new Float64Array(n + 1), at = i => loop ? A[(i % n + n) % n] : i < 0 ? 2 * A[0] - A[min(n, -i)] : i > n ? 2 * A[n] - A[max(0, 2 * n - i)] : A[i]; let m = 0; for (let i = -w; i <= w; i++) m += at(i); for (let i = 0; i <= n; i++) { B[i] = m / (2 * w + 1); m += at(i + w + 1) - at(i - w); } A = B; }
    for (let i = 0; i <= n; i++) { Y[i] = A[i]; const a = loop ? (i + n - 1) % n : max(0, i - 1), b = loop ? (i + 1) % n : min(n, i + 1); Sl[i] = (A[b] - A[a]) / ((loop || i > 0 && i < n ? 2 : 1) * h); } if (loop) { Y[n] = Y[0]; Sl[n] = Sl[0]; }
  }
  ranges(P) { for (const w of P.works || []) { const q = { ...w }; if (q.s0 === undefined) { const s = this.flat(w.x, w.z); q.s0 = s - w.len / 2; q.s1 = s + w.len / 2; } this.works.push(q); const k = KINDS.indexOf(q.kind); for (let i = Math.ceil(q.s0 / this.h); i * this.h < q.s1; i++) this.Q[this.loop ? (i % this.n + this.n) % this.n : max(0, min(this.n, i))] = k; } }
  /* open ground: is it dug in or heaped up? */
  sort() { const o = {}; for (let i = 0; i <= this.n; i++) if (this.Q[i] < 3) { const d = this.land.wild(this.X[i], this.Z[i]) - (this.Y[i] - .9); this.Q[i] = d > 1.6 ? 1 : d < -1.6 ? 2 : 0; } }
  flat(x, z) { let b = 0, m = 1e18; for (let i = 0; i <= this.n; i++) { const d = (this.X[i] - x) ** 2 + (this.Z[i] - z) ** 2; if (d < m) { m = d; b = i; } } return b * this.h; }
  yAt(x, z) { return this.Y[round(this.flat(x, z) / this.h)]; }

  /* a siding beside the line, or a spur that leaves it on a curve of its own */
  fork(b) {
    const s0 = b.s ?? this.near(b.x, this.yAt(b.x, b.z), b.z).s, side = b.side || 1, raw = [], ys = []; let x = 0, z = 0, a = 0, s = 0, y = 0; const o = this.at(s0);
    if (b.off) { /* out and beside: two easy bends, then the same way as the line */
      const m = b.lead || 62, step = .5; let px, pz; for (let u = 0; u <= b.len; u += step) { this.at(s0 + u, o); const f = min(1, u / m), e = b.off * (f * f * f * (f * (f * 6 - 15) + 10)), X = o.p[0] + o.r[0] * e * side, Z = o.p[2] + o.r[2] * e * side; if (u) s += hypot(X - px, Z - pz); px = X; pz = Z; const de = b.off / m * 30 * f * f * (f - 1) * (f - 1), q = atan2(o.t[2], o.t[0]) + Math.atan(de * side); raw.push([s, X, Z, raw.length ? raw[raw.length - 1][3] + turn(q - raw[raw.length - 1][3]) : q, 0]); ys.push([o.p[1] - (b.drop || 0) * f, o.g]); }
      for (let i = 1; i < raw.length - 1; i++) raw[i][4] = (raw[i + 1][3] - raw[i - 1][3]) / (raw[i + 1][0] - raw[i - 1][0]);
    } else { /* k: curvature reached after 40 m, kept for `turn` radians */
      x = o.p[0]; z = o.p[2]; a = atan2(o.t[2], o.t[0]); y = o.p[1]; const step = .5, k1 = b.k * side; let left = b.turn ?? 1e9, g = o.g; raw.push([0, x, z, a, o.k]); ys.push([y, g]); for (; s < b.len;) { const f = min(1, s / 40), kk = left > 0 ? o.k * (1 - f) + k1 * f : raw[raw.length - 1][4] * .9; left -= abs(kk) * step; a += kk * step / 2; x += cos(a) * step; z += sin(a) * step; a += kk * step / 2; g += ((b.g ?? g) - g) * .02; y += g * step; s += step; raw.push([s, x, z, a, kk]); ys.push([y, g]); }
    }
    const L = raw[raw.length - 1][0], look = s => ys[min(ys.length - 1, round(s / L * (ys.length - 1)))], to = new Track({ id: this.id + ' ' + (b.name || 'branch'), name: b.name, raw: { L, raw, y: look, bank: () => 0 }, vmax: b.vmax || 11, cant: 0 }); to.index(); to.parent = this; to.side = side; const p = { s: s0, len: 26, to, open: false, side, off: b.off || 0, name: b.name }; this.points.push(p); return p;
  }

  /* ---------- questions ---------- */
  at(s, o = {}) {
    const { n, h, X, Y, Z, A, K, W, Sl, V, length: L } = this; let out = 0; if (this.loop) { s %= L; if (s < 0) s += L; } else if (s < 0) { out = s; s = 0; } else if (s > L) { out = s - L; s = L; }
    let q = s / h, i = q | 0; if (i > n - 1) i = n - 1; const f = q - i, j = i + 1, p = o.p || (o.p = [0, 0, 0]), t = o.t || (o.t = [0, 0, 0]), u = o.u || (o.u = [0, 0, 0]), r = o.r || (o.r = [0, 0, 0]);
    const a = A[i] + (A[j] - A[i]) * f, g = Sl[i] + (Sl[j] - Sl[i]) * f, w = W[i] + (W[j] - W[i]) * f, c = cos(a), e = sin(a), k = K[i] + (K[j] - K[i]) * f;
    /* the bulge of the arc between two samples */
    const b = f * (1 - f) * h * h * .5 * k; p[0] = X[i] + (X[j] - X[i]) * f + e * b; p[1] = Y[i] + (Y[j] - Y[i]) * f; p[2] = Z[i] + (Z[j] - Z[i]) * f - c * b;
    const m = 1 / sqrt(1 + g * g); t[0] = c * m; t[1] = g * m; t[2] = e * m; const cw = cos(w), sw = sin(w), nx = -c * g * m, ny = m, nz = -e * g * m; /* n: up without cant; the level right is (-e, 0, c) */
    r[0] = -e * cw - nx * sw; r[1] = -ny * sw; r[2] = c * cw - nz * sw; u[0] = nx * cw - e * sw; u[1] = ny * cw; u[2] = nz * cw + c * sw;
    if (out) { p[0] += t[0] * out; p[1] += t[1] * out; p[2] += t[2] * out; } o.k = out ? 0 : k; o.g = g; o.cant = w; o.v = V[i]; o.kind = KINDS[this.Q[f < .5 ? i : j]]; o.over = out; return o;
  }
  index() {
    const { n, X, Z } = this, L = []; for (let i = 0; i < CN * CN; i++) L.push(null); for (let i = 0; i < n; i += 4) { const x = X[i], z = Z[i]; for (let b = floor((z - REACH - C0) / CELL); b <= floor((z + REACH - C0) / CELL); b++) for (let a = floor((x - REACH - C0) / CELL); a <= floor((x + REACH - C0) / CELL); a++) if (a >= 0 && b >= 0 && a < CN && b < CN) (L[b * CN + a] ||= []).push(i); }
    this.G = L.map(l => l && Int32Array.from(l));
  }
  near(x, y, z, hint, o = {}) {
    const { n, h, X, Y, Z, loop } = this; let b = -1, m = 1e18; const dist = i => { const a = X[i] - x, c = Z[i] - z, e = Y[i] - y; return a * a + c * c + e * e; };
    if (hint !== undefined && hint === hint) { b = round(hint / h); b = loop ? (b % n + n) % n : max(0, min(n, b)); m = dist(b); if (m > 900) b = -1; }
    if (b < 0) { const a = floor((x - C0) / CELL), c = floor((z - C0) / CELL), l = a >= 0 && c >= 0 && a < CN && c < CN ? this.G[c * CN + a] : null; m = 1e18; if (l) for (let q = 0; q < l.length; q++) { const d = dist(l[q]); if (d < m) { m = d; b = l[q]; } } else for (let i = 0; i < n; i += 16) { const d = dist(i); if (d < m) { m = d; b = i; } } }
    /* down the hill from there, in steps that shrink */
    for (let st = m > 25 ? 8 : 2; st >= 1; st >>= 1) for (;;) { let u = b + st, v = b - st; if (loop) { if (u >= n) u -= n; if (v < 0) v += n; } else { if (u > n) u = n; if (v < 0) v = 0; } const du = dist(u), dv = dist(v); if (du < m && du <= dv) { m = du; b = u; } else if (dv < m) { m = dv; b = v; } else break; }
    const c = cos(this.A[b]), e = sin(this.A[b]), g = this.Sl[b], q = 1 / (1 + g * g), dx = x - X[b], dy = y - Y[b], dz = z - Z[b], k = this.K[b]; let along = (dx * c + dz * e + dy * g) * q, side = dz * c - dx * e; const cr = 1 - k * side; if (cr > .2) along /= cr; const lim = loop || b > 0 && b < n ? h * 1.5 : 1e9; if (along > lim) along = lim; else if (along < -lim) along = -lim;
    const S = b * h + along, w = this.W[b], fw = dy - g * (dx * c + dz * e), lat = side + .5 * k * along * along * (abs(along) < 4 ? -1 : 0); o.s = loop ? (S + this.length) % this.length : S; /* side and height are measured square to the tilted track */
    const cw = cos(w), sw = sin(w); o.side = lat * cw - fw * sw; o.up = fw * cw + lat * sw; return o;
  }
  tip(s, h = 1.7) { const o = this.at(s, this.tmp ||= {}), k = abs(o.k); if (k < 1e-5) return 1e3; const b = HALF / h, c = Math.tan(abs(o.cant)); return sqrt(G * (b + c) / (1 - b * c) / k); }
  startFor(v, t = 20) { const s = this.first - v * t; return this.loop ? (s + this.length * 2) % this.length : max(this.plan.start || 0, s); }
  tear(s, len, kind = 'gap', more) { const b = { s, len, kind, ...more }; this.breaks.push(b); return b; }
  broken(s) { for (const b of this.breaks) { let d = s - b.s; if (this.loop) d -= this.length * round(d / this.length); if (d >= -b.len / 2 && d <= b.len / 2) return b; } return null; }
  mend() { this.breaks.length = 0; for (const p of this.points) { p.open = false; p.to.breaks.length = 0; } }
}
