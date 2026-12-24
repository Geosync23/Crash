/* The country round a railway line: heights, water, roads, what the ground is made of. No rendering, runs in node.

     const D = new Land(track)
     D.wild(x, z)            the land as it was before the railway came
     D.grids()               { H, V, F }: 1024 x 1024 heights, 4 m apart, index (z/4 & 1023) << 10 | (x/4 & 1023)
                             H what things land on (tunnels are open slots), V what is drawn (hills closed), F the tiles round about
     D.ground()              ground object for tests: height(x, z), heightN(x, z, N, o), kind(x, z), over(x, y, z), base(x, z)
     D.way(x, z, o)          { road, rail, water }: metres to the edge of the nearest road, to the middle of the line, to open water
     D.level(x, z)           height of open water there, or -1e9
     D.roads                 [{ pts: [[x, z], ...], w: half width, hard }] smoothed
   The land repeats every 4096 m; the railway and all that belongs to it stands once, in the tile round the origin. */
const { abs, min, max, hypot, floor, round, sqrt, sin, cos, exp } = Math;
export const T = 4096, GN = 1024, FORM = .86;       /* FORM: the ground under the ballast lies this far below the rail */
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
export const RNG = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* the same periodic noise as world.js: P squares to the period, about -0.7 .. 0.7 */
const PERM = new Uint8Array(1024), GX = new Float32Array(256), GZ = new Float32Array(256);
{ const r = RNG(91), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 1024; i++) PERM[i] = p[i & 255]; for (let i = 0; i < 256; i++) { const a = i / 256 * 6.2831853; GX[i] = cos(a); GZ[i] = sin(a); } }
export function pn(x, z, P, s) {
  const fx = floor(x), fz = floor(z), u = x - fx, v = z - fz; let a = fx % P, c = fz % P; if (a < 0) a += P; if (c < 0) c += P; const b = a + 1 === P ? 0 : a + 1, d = c + 1 === P ? 0 : c + 1;
  const A = PERM[a + s & 255], B = PERM[b + s & 255], q = PERM[A + c], r = PERM[B + c], t = PERM[A + d], w = PERM[B + d], k = u * u * u * (u * (u * 6 - 15) + 10), l = v * v * v * (v * (v * 6 - 15) + 10);
  const m = GX[q] * u + GZ[q] * v, n = GX[r] * (u - 1) + GZ[r] * v, o = GX[t] * u + GZ[t] * (v - 1), p = GX[w] * (u - 1) + GZ[w] * (v - 1), e = m + (n - m) * k, f = o + (p - o) * k; return e + (f - e) * l;
}
const nz = (x, z, P, s) => pn(x / T * P, z / T * P, P, s);
/* sharp crests: turbulence folded upwards */
function ridges(x, z, P, oct, s) { const wx = x + 150 * nz(x, z, 5, 61), wz = z + 150 * nz(x, z, 5, 77); let A = 1, g = 1, t = 0, q = P; for (let o = 0; o < oct; o++) { let k = max(1 - abs(nz(wx, wz, q, s + o)) * 1.8, 0) ** (o ? 2 : 1.45) * g; t += k * A; g = clamp(k * 1.7); A *= .48; q = q * 2 + (o & 1); if (q > 250) break; } return t; }
/* a smooth curve through points, every `step` metres */
export function spline(P, step = 4) { const O = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)], n = max(1, round(hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; O.push(b.map((_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } } O.push([...P[P.length - 1]]); return O; }

/* ---------- the two countries ---------- */
const COUNTRY = {
  field: {
    reach: 90, cut: .6, fill: .55, flat: 5.6,
    /* the same land in every tile, so that only the railway is there once */
    far(x, z) { return this.home(x, z); },
    home(x, z) { const q = max(abs(x), abs(z)), k = ss(1480, 2040, q), n = 5.2 + 2.6 * nz(x, z, 7, 1) + 1.3 * nz(x, z, 15, 2) + .25 * nz(x, z, 41, 3); return n + 9 * k * (1 + nz(x, z, 5, 4)) + 80 * k * ss(-.05, .45, nz(x, z, 6, 8) + .3 * nz(x, z, 13, 9)); },
    river: { pts: [[-1960, -300, 2.6], [-1700, -560, 2.5], [-1420, -800, 2.4], [-1230, -930, 2.35], [-1000, -1160, 2.2], [-760, -1420, 2.1], [-600, -1700, 2], [-420, -1960, 1.9]], w: 5, deep: 1.3, bank: .5, gorge: 0 },
  },
  mountain: {
    reach: 170, cut: 1.5, fill: .75, flat: 4.6,
    far(x, z) { const h = 90 + 60 * nz(x, z, 3, 7) + ridges(x, z, 4, 6, 50) * (440 + 300 * nz(x, z, 5, 33)); return h > 560 ? 560 + (h - 560) * .72 : h; }, drops: 84000, steep: 1.75,
    axis(z) { return 70 * sin(z / 330 + .4) + 38 * sin(z / 141 + 1.9); },
    floor(z) { const up = mix(228, 172, ss(-2100, -262, z)); return z < -262 ? up : z > 960 ? -6 : mix(124, -6, clamp((z + 230) / 1190) ** .86) + 90 * ss(1640, 1900, z); },
    lake(x, z) { const n = 60 * nz(x, z, 9, 21) + 22 * nz(x, z, 23, 22); return (hypot((x + 130) / 760, (z - 1430) / 390) - 1) * 430 + n; },
    home(x, z, far = this.far(x, z)) {
      const d0 = abs(x - this.axis(z)), wide = mix(208, -4, ss(-1150, 900, z)), d = d0 * (1 + .25 * nz(x, z, 11, 5)) + 26 * nz(x, z, 26, 6) * ss(20, 120, d0), f = mix(this.floor(z), wide, .8 * ss(30, 330, d0)), down = ss(-262, -215, z), g = 14 + 40 * down * ss(1000, 500, z);
      let h = f + g * ss(7, 26 + g * .8, d) + .11 * max(0, d - 60) + 34 * ss(240, 760, d); h += 10 * nz(x, z, 13, 15) * ss(60, 260, d) + 5 * nz(x, z, 31, 16) * ss(40, 160, d);
      const k = ss(560, 1350, d + 240 * nz(x, z, 7, 18) + 500 * ss(-1250, -1900, z) + 420 * ss(1350, 1900, z)); h = mix(h, max(far, h * .8 + far * .5), k); if (d > 300) h += (ridges(x, z, 14, 4, 90) - .8) * 46 * ss(300, 800, d);
      for (const [a, b, H, w, tw] of this.peaks) { const r = hypot(x - a, z - b); if (r > w * 1.25) continue; const an = Math.atan2(z - b, x - a), c = 1 - r / w * (1 + .32 * cos(an * 3 + tw) + .16 * cos(an * 7 + tw * 2)) - .10 * ridges(x, z, 17, 4, 70) * min(1, r / 160), p = H * (c > 0 ? c * (.80 + .20 * c) : c * .80); h = h > p + 60 ? h : p > h + 60 ? p : mix(h, p, (p - h + 60) / 120) + 60 * (1 - ((p - h) / 60) ** 2) * .25; }
      const L = this.lake(x, z); if (L < 190) h = L < 0 ? min(h, -1.2 - 15 * ss(0, -150, L)) : min(h, mix(.6, h, ss(0, 190, L)) + 0); return h;
    },
    peaks: [[1230, -1050, 1080, 1050, .7], [-1480, 420, 900, 860, 2.1], [60, -1950, 930, 800, 4], [1650, 1250, 780, 800, 3], [-1700, -1750, 820, 620, 1], [-900, 1950, 640, 560, .2]],
    river: { w: 6, deep: 1.4, bank: 1.6, along: true },
  },
};

export class Land {
  constructor(track) { this.L = track; this.id = track.plan.id; const C = this.C = COUNTRY[this.id]; this.riverline(C); this.adjust(C); this.roads = (track.plan.roads || []).map(r => ({ ...r, pts: spline(r.pts) })); }
  riverline(C) { if (C.river.along) { const P = []; for (let z = -2040; z < 1130 && C.lake(C.axis(z), z) > -30; z += 6) P.push([C.axis(z), z, C.floor(z) + 1.2]); this.river = { ...C.river, pts: P }; } else this.river = { ...C.river, pts: spline(C.river.pts, 6) }; }
  /* The line was drawn first. Lift and lower the country smoothly so that on the average it meets the line. At a trestle
     it is pulled down into a ravine, at a tunnel up into a spur, both running across the line; a bridge finds its gorge there. */
  adjust(C) {
    const { L } = this, N = 257, S = 16, A = new Float32Array(N * N), W = new Float32Array(N * N), r = C.reach, m = Math.ceil(r * 1.7 / S), top = new Float32Array(L.n + 1).fill(1e9);
    for (const w of L.works) if (w.rise !== undefined) for (let i = 0; i <= L.n; i++) { const s = i * L.h, a = w.s0, b = w.s1, up = w.kind === 'tunnel' ? 9 : 0, out = up ? 30 : 0; if (s < a - out || s > b + out) continue; const t = (s - a) / (b - a), f = 1 - abs(2 * t - 1) ** 1.6; top[i] = t < 0 ? up * (1 + (s - a) / out) : t > 1 ? up * (1 - (s - b) / out) : up + (w.rise - up) * f; }
    const put = (x, z, e, k, far) => { const a = round((x + 2048) / S), b = round((z + 2048) / S); for (let v = max(0, b - m); v <= min(N - 1, b + m); v++) for (let u = max(0, a - m); u <= min(N - 1, a + m); u++) { const d2 = (u * S - 2048 - x) ** 2 + (v * S - 2048 - z) ** 2, w = k * ((far ? exp(-d2 / (r * r) * 3.2) : 0) + 5 * exp(-d2 / 1150)); A[v * N + u] += w * e; W[v * N + u] += w; } };
    for (let i = 0; i <= L.n; i += 6) { const f = top[i], x = L.X[i], z = L.Z[i]; if (L.Q[i] > 2 && f === 1e9) continue; const e = L.Y[i] - FORM - C.home(x, z) + (f === 1e9 ? 0 : f); put(x, z, e, 1, f === 1e9); if (f !== 1e9) for (let o = 24; o <= 150; o += 24) for (const q of [-o, o]) { const X = x - sin(L.A[i]) * q, Z = z + cos(L.A[i]) * q, y = L.Y[i] - FORM + f - C.home(X, Z); put(X, Z, clamp(e * (1 - o / 230), y - .3 * o, y + .45 * o), .5 * (1 - o / 190), false); } }
    for (const p of L.points) for (let i = 0, K = p.to; i <= K.n; i += 6) put(K.X[i], K.Z[i], K.Y[i] - FORM - C.home(K.X[i], K.Z[i]), .8, true);
    for (let i = 0; i < N * N; i++) A[i] /= max(W[i], 1.1); this.off = A;
  }
  shift(x, z) { const a = clamp((x + 2048) / 16, 0, 255.999), b = clamp((z + 2048) / 16, 0, 255.999), i = a | 0, j = b | 0, u = a - i, v = b - j, A = this.off, o = j * 257 + i; return (A[o] * (1 - u) + A[o + 1] * u) * (1 - v) + (A[o + 257] * (1 - u) + A[o + 258] * u) * v; }
  wild(x, z, far) { const h = this.C.home(x, z, far) + this.shift(x, z); return h < 6 && this.C.lake && this.C.lake(x, z) > 90 ? 6 + (h - 6) * .04 : h; }

  /* ---------- the height tiles ---------- */
  grids() { if (this.g) return this.g; const G = this.work(); let r; do r = G.next(); while (!r.done); return this.g; }
  /* the same in small steps, so that a loading page stays alive: for (const f of land.work()) ... f runs from 0 to 1 */
  *work() {
    if (this.g) return; const { C, L } = this, N = GN, V = new Float32Array(N * N), F = new Float32Array(N * N), at = (i, j) => (j & 1023) << 10 | i & 1023;
    for (let j = 0; j < N; j++) { const z = (j < 512 ? j : j - N) * 4; for (let i = 0; i < N; i++) { const x = (i < 512 ? i : i - N) * 4, o = j * N + i; F[o] = C.far(x, z); } if (!(j & 31)) yield j / N * .3; }
    if (this.id === 'field') for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) V[j * N + i] = F[j * N + i] + this.shift((i < 512 ? i : i - N) * 4, (j < 512 ? j : j - N) * 4);
    else { /* every second place worked out, the others between them with a little roughness of their own */
      for (let j = 0; j < N; j += 2) { const z = (j < 512 ? j : j - N) * 4; for (let i = 0; i < N; i += 2) V[j * N + i] = this.wild((i < 512 ? i : i - N) * 4, z, F[j * N + i]); if (!(j & 63)) yield .45 + j / N * .25; }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (i & 1 || j & 1) { const a = j & ~1, b = i & ~1, c = j & 1 ? a + 2 & 1023 : a, d = i & 1 ? b + 2 & 1023 : b, h = (V[a * N + b] + V[a * N + d] + V[c * N + b] + V[c * N + d]) / 4; V[j * N + i] = h + ((Math.imul(i * 73 + 19, j * 151 + 7) >>> 4 & 255) / 255 - .5) * min(1.2, max(0, h) * .004); } }
    if (C.drops) for (const [A, k, q] of [[F, C.drops * .5, .72], [V, C.drops, .8]]) for (const f of erode(A, N, 4, k, RNG(33))) yield q + f * .08;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i < 512 ? i : i - N) * 4, z = (j < 512 ? j : j - N) * 4, o = j * N + i, k = ss(this.id === 'mountain' ? 1560 : 1840, 2030, max(abs(x), abs(z))); if (k && !(this.id === 'mountain' && z > 0 && this.C.lake(x, z) < 60)) V[o] += (F[o] - V[o]) * k; }
    if (C.steep) for (const A of [F, V]) talus(A, N, C.steep * 4, 7);
    /* water, roads, line: nearest place on each, as far as it matters */
    const D = { rail: new Float32Array(N * N).fill(99), si: new Int32Array(N * N), road: new Float32Array(N * N).fill(99), hard: new Uint8Array(N * N), water: new Float32Array(N * N).fill(99) }; this.D = D;
    const near = (x, z, R, f) => { const a = Math.ceil((x - R) / 4), b = floor((x + R) / 4), c = Math.ceil((z - R) / 4), d = floor((z + R) / 4); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) f(at(i, j), hypot(i * 4 - x, j * 4 - z), i * 4, j * 4); };
    this.carve(V, D, near); yield .92;
    const H = V.slice(), lines = [L, ...L.points.map(p => p.to)]; lines.forEach((K, q) => {
      const d0 = q ? new Float32Array(N * N).fill(99) : D.rail, si = q ? new Int32Array(N * N) : D.si; for (let i = 0; i <= K.n; i++) { const w = K.Q[i] === 5 ? 12 : 46; near(K.X[i], K.Z[i], w, (o, d) => { if (d < d0[o]) { d0[o] = d; si[o] = i; } }); }
      const w = C.flat; for (let o = 0; o < N * N; o++) { const d = d0[o]; if (d > 46) continue; const i = si[o], k = K.Q[i], yf = K.Y[i] - FORM; if (k === 5) { if (d < 9.5) H[o] = yf; const m = K.works.find(w => w.kind === 'tunnel' && i * K.h >= w.s0 && i * K.h <= w.s1); if (m && min(i * K.h - m.s0, m.s1 - i * K.h) < 5) V[o] = min(V[o], yf + max(0, d - 6.4) * 5); continue; } if (k > 2) { V[o] = H[o] = min(V[o], yf - 1.6 + max(0, d - 6) * .7); continue; } const e = max(0, d - w), far = q && D.rail[o] < d; if (far) continue; V[o] = H[o] = clamp(V[o], yf - e * C.fill, yf + e * (this.mouth(K, i * K.h) ? 5 : C.cut)); }
      if (q) for (let o = 0; o < N * N; o++) if (d0[o] < D.rail[o]) D.rail[o] = d0[o];
    });
    if (L.plan.quay) { /* the line ends at the water's edge */ const e = L.at(L.length), c = e.t[0], q = e.t[2]; near(e.p[0] + c * 130, e.p[2] + q * 130, 190, (o, d, x, z) => { const a = (x - e.p[0]) * c + (z - e.p[2]) * q, b = abs((z - e.p[2]) * c - (x - e.p[0]) * q); if (a < L.plan.quay || b > 60 + a * .9 || a > 230) return; const w = max(ss(60, 60 + a * .9, b), ss(170, 230, a)), h = -4 - 7 * ss(L.plan.quay, 110, a); if (V[o] > h) { V[o] += (h - V[o]) * (1 - w); H[o] = V[o]; } }); }
    this.pave(V, H, D, near); this.g = { H, V, F }; yield 1;
  }
  /* close to a tunnel mouth the walls of the cutting stand steep */
  mouth(K, s) { for (const w of K.works) if (w.kind === 'tunnel' && (s < w.s0 && s > w.s0 - 14 || s > w.s1 && s < w.s1 + 14)) return true; return false; }
  /* rivers and the lake cut their beds */
  carve(V, D, near) {
    const { C, river: R } = this; for (let q = 0; q + 1 < R.pts.length; q++) { const [x, z, y] = R.pts[q], [x1, z1] = R.pts[q + 1]; near(x, z, 40, (o, d, X, Z) => { d = seg(X, Z, x, z, x1, z1); if (d - R.w < D.water[o]) { D.water[o] = d - R.w; this.lev ||= new Float32Array(GN * GN).fill(-1e9); this.lev[o] = y; } }); }
    for (let o = 0; o < GN * GN; o++) { const d = D.water[o]; if (d > 34) continue; const y = this.lev[o], bed = y - R.deep; V[o] = d <= 1.5 ? min(V[o], bed + max(0, d + 2) * .2) : min(V[o], y + (d - 1.5) * R.bank * 2 + .1); if (d > 3 && d < 10) V[o] = max(V[o], y + .35); }
  }
  /* roads lie level across and gentle along; at the crossing they meet the rail heads */
  pave(V, H, D, near) {
    const { L } = this, X = L.crossing, c = X || (L.plan.cross && this.crossAt()); for (const r of this.roads) {
      const n = r.pts.length, Y = new Float32Array(n); r.pts.forEach(([x, z], i) => { Y[i] = this.sample(V, x, z); const o = (round(z / 4) & 1023) << 10 | round(x / 4) & 1023; if (D.water[o] < 3 && this.lev) Y[i] = this.lev[o] + 1.4; }); for (let k = 0; k < (this.id === 'mountain' ? 60 : 6); k++) { let p = Y[0]; for (let i = 1; i < n - 1; i++) { const q = Y[i]; Y[i] = (p + q + Y[i + 1]) / 3; p = q; } }
      /* no steeper than a fire engine likes: what is too steep is shared out between the neighbours */
      { const g = this.id === 'mountain' ? .25 : .08, l = r.pts.map((q, i) => i ? hypot(q[0] - r.pts[i - 1][0], q[1] - r.pts[i - 1][1]) * g : 0); let pin = null; for (const q of this.roads) { if (q === r) break; q.pts.forEach(([x, z], i) => { if (q.y && hypot(x - r.pts[0][0], z - r.pts[0][1]) < 9) pin = q.y[i]; }); } for (let k = 0; k < 5000; k++) { let m = 0; if (pin !== null) Y[0] = Y[1] = Y[2] = pin; for (let i = 1; i < n; i++) { const d = Y[i] - Y[i - 1], x = abs(d) - l[i]; if (x > .01) { const e = x * .5 * (d > 0 ? 1 : -1); Y[i] -= e; Y[i - 1] += e; m = 1; } } for (let i = n - 1; i > 0; i--) { const d = Y[i] - Y[i - 1], x = abs(d) - l[i]; if (x > .01) { const e = x * .5 * (d > 0 ? 1 : -1); Y[i] -= e; Y[i - 1] += e; m = 1; } } if (!m) break; } }
      if (c) { let b = -1, m = 40; r.pts.forEach(([x, z], i) => { const d = hypot(x - c.p[0], z - c.p[2]); if (d < m) { m = d; b = i; } }); if (b >= 0 && m < 14) { const lim = (this.id === 'mountain' ? .19 : .055) * 4; Y[b] = c.p[1] - .12; for (const e of [1, -1]) for (let i = b + e, k = 1; i >= 0 && i < n; i += e, k++) { const top = c.p[1] - .12, g = k < 4 ? 0 : (k - 3) * lim; Y[i] = clamp(Y[i], top - g, top + g); } } }
      r.y = Y; const best = new Map(); r.pts.forEach(([x, z], i) => near(x, z, 26, (o, d, X, Z) => { const e = r.pts[i + 1]; if (e) d = seg(X, Z, x, z, e[0], e[1]); const q = best.get(o); if (!q || d < q[0]) best.set(o, [d, i]); }));
      for (const [o, [d, i]] of best) { if (r.y0 !== undefined && i < 3) continue; const e = max(0, d - r.w - (this.id === 'mountain' ? 6 : 2.6)), k = L.crossing && D.rail[o] < 4.2 && e === 0; const X9 = D.rail[o] < 9.5 && L.Q[D.si[o]] < 3 && !(c && hypot(r.pts[i][0] - c.p[0], r.pts[i][1] - c.p[2]) < 30); if (!k && !X9 && D.rail[o] > 4.2) { const h = clamp(V[o], Y[i] - e * .45, Y[i] + e * .5); if (H[o] === V[o]) H[o] = h; V[o] = h; } if (d - r.w < D.road[o]) { D.road[o] = d - r.w; D.hard[o] = r.hard ? 1 : 0; } }
    }
  }
  crossAt() { const c = this.L.plan.cross, s = c.s ?? this.L.flat(c.x, c.z); return { p: this.L.at(s).p }; }
  sample(H, x, z) { x /= 4; z /= 4; const a = floor(x), b = floor(z), u = x - a, v = z - b, q = (i, j) => H[(j & 1023) << 10 | i & 1023]; return u > v ? q(a, b) + u * (q(a + 1, b) - q(a, b)) + v * (q(a + 1, b + 1) - q(a + 1, b)) : q(a, b) + v * (q(a, b + 1) - q(a, b)) + u * (q(a + 1, b + 1) - q(a, b + 1)); }

  /* ---------- questions ---------- */
  soft(A, x, z) { x /= 4; z /= 4; const a = floor(x), b = floor(z), u = x - a, v = z - b, q = (i, j) => A[(j & 1023) << 10 | i & 1023]; return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v; }
  way(x, z, o = {}) { this.grids(); const D = this.D; o.road = this.soft(D.road, x, z); o.rail = this.soft(D.rail, x, z); o.water = this.soft(D.water, x, z); o.hard = D.hard[(round(z / 4) & 1023) << 10 | round(x / 4) & 1023]; return o; }
  level(x, z) { this.grids(); if (this.id === 'mountain' && z > 850 && z < 2000 && x > -1200 && x < 900 && this.sample(this.g.H, x, z) < 0) return 0; const D = this.D, o = (round(z / 4) & 1023) << 10 | round(x / 4) & 1023; return D.water[o] < 1.5 && this.lev ? this.lev[o] : -1e9; }
  /* 0 soil, 1 paved, 2 rock, 4 water */
  kindAt(x, z, h, slope) { const D = this.D, o = (round(z / 4) & 1023) << 10 | round(x / 4) & 1023; if (D.road[o] < 6 && D.hard[o] && this.soft(D.road, x, z) < 0) return 1; if (D.rail[o] < 12 && this.L.Q[D.si[o]] === 5 && this.L.id === this.id) return 1; if (this.level(x, z) > h) return 4; return slope > (this.id === 'mountain' ? .85 : 1.2) ? 2 : 0; }
  ground() {
    const { H, F } = this.grids(), me = this, home = (x, z) => x >= -2048 && x < 2048 && z >= -2048 && z < 2048, G = { maxHeight: 1200, base: (x, z) => me.sample(home(x, z) ? H : F, x, z), height: (x, z) => G.base(x, z), over: (x, y, z) => y > G.base(x, z) + 14,
      heightN(x, z, N, o = 0) { const h = G.base(x, z), e = .5, a = G.base(x + e, z) - G.base(x - e, z), b = G.base(x, z + e) - G.base(x, z - e), l = 1 / hypot(a, 2 * e, b); N[o] = -a * l; N[o + 1] = 2 * e * l; N[o + 2] = -b * l; return h; },
      kind(x, z) { if (!home(x, z)) return 0; const e = 3, a = G.base(x + e, z) - G.base(x - e, z), b = G.base(x, z + e) - G.base(x, z - e); return me.kindAt(x, z, G.base(x, z), hypot(a, b) / 6); } }; return G;
  }
}
const seg = (x, z, a, b, c, d) => { const p = c - a, q = d - b, t = clamp(((x - a) * p + (z - b) * q) / (p * p + q * q)); return hypot(x - a - p * t, z - b - q * t); };
/* running water, a drop at a time: gullies, and fans at the foot of the walls (as on the High Alps map) */
function* erode(H, N, cell, drops, rnd) {
  const M = N - 1, G = [0, 0, 0], g = (x, z) => { const i = floor(x), j = floor(z), u = x - i, v = z - j, a = (j & M) * N, b = (j + 1 & M) * N, c = i & M, d = i + 1 & M, A = H[a + c], B = H[a + d], C = H[b + c], E = H[b + d]; G[0] = (B - A) * (1 - v) + (E - C) * v; G[1] = (C - A) * (1 - u) + (E - B) * u; G[2] = A * (1 - u) * (1 - v) + B * u * (1 - v) + C * (1 - u) * v + E * u * v; return G; }, add = (x, z, q) => { const i = floor(x), j = floor(z), u = x - i, v = z - j, a = (j & M) * N, b = (j + 1 & M) * N, c = i & M, d = i + 1 & M; H[a + c] += q * (1 - u) * (1 - v); H[a + d] += q * u * (1 - v); H[b + c] += q * (1 - u) * v; H[b + d] += q * u * v; };
  for (let n = 0; n < drops; n++) { let x = rnd() * N, z = rnd() * N, dx = 0, dz = 0, sp = 1, w = 1, s = 0; g(x, z); let gx = G[0], gz = G[1], h = G[2]; if (h < 25) continue; for (let k = 0; k < 48; k++) { dx = dx * .25 - gx * .75; dz = dz * .25 - gz * .75; const l = hypot(dx, dz); if (l < 1e-3) break; dx /= l; dz /= l; const X = x + dx, Z = z + dz; g(X, Z); const dh = G[2] - h, cap = max(-dh / cell, .02) * sp * w * 5.5; if (dh > 0 || s > cap) { const q = dh > 0 ? min(dh, s) : (s - cap) * .22; s -= q; add(x, z, q); } else { const q = min((cap - s) * .30, -dh * .8); s += q; add(x, z, -q); } sp = min(7, sqrt(max(.01, sp * sp - dh * .35))); w *= .97; x = X; z = Z; gx = G[0]; gz = G[1]; h = G[2]; if (h < 4) break; } if (!(n & 4095)) yield n / drops; }
}
/* nothing stands steeper than its rock allows: what is too much slides to the next cell */
function talus(H, N, lim, rounds) { const M = N - 1; for (let r = 0; r < rounds; r++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i; for (const q of [j * N + (i + 1 & M), (j + 1 & M) * N + i]) { const d = H[o] - H[q]; if (d > lim) { const e = (d - lim) * .45; H[o] -= e; H[q] += e; } else if (d < -lim) { const e = (-d - lim) * .45; H[o] += e; H[q] -= e; } } } }
