// The open sea as a sum of travelling waves with true deep-water dispersion, evaluated by small FFTs on the CPU.
// Three square patches of 64 x 64 (640, 97 and 17 m, each turned to a different angle so repeats never line up) cover
// wavelengths from 320 m to 1.1 m. The grids are B-spline coefficients: the GPU and the CPU read the very same smooth
// surface. Everything is a pure function of time, so replays need no log.
//
//   const w = new Waves({ wind: 8, dir: rad, chop: 1, swell: .6, seed: 3 })
//   w.set(t)                      evaluate the sea at time t (about 0.6 ms); cheap no-op when t has not changed
//   w.height(x, z)                surface height above still water, choppiness included
//   w.sample(x, z, out, y)        out = { h, nx, ny, nz, vx, vy, vz } ; velocity decays with depth when y is given
//   w.tex[i] / w.L[i] / w.rot[i]  GPU data: RGBA32F-ready Float32Array (Dx, h, Dz, dh/dt) coefficients per patch
export const N = 64, NC = 3;
const TAU = Math.PI * 2, G = 9.81;
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// in-place inverse FFT of an N x N complex grid, no scaling
export function makeFFT(n) {
  const lg = Math.log2(n), sw = [], C = [], S = []; for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < lg; b++) if (i >> b & 1) r |= 1 << lg - 1 - b; if (r > i) sw.push(i, r); }
  for (let m = 1; m < n; m <<= 1) for (let k = 0; k < m; k++) { C.push(Math.cos(Math.PI * k / m)); S.push(Math.sin(Math.PI * k / m)); } const SW = new Uint16Array(sw), Ct = new Float64Array(C), St = new Float64Array(S), ns = SW.length;
  const rows = (re, im, skipA, skipB) => { for (let r = 0; r < n; r++) { if (r > skipA && r < skipB) continue; const o = r * n, e = o + n;
    for (let i = 0; i < ns; i += 2) { const a = o + SW[i], b = o + SW[i + 1]; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; }
    for (let a = o; a < e; a += 4) { const b = a + 1, c = a + 2, d = a + 3, p = re[a] + re[b], q = im[a] + im[b], u = re[a] - re[b], v = im[a] - im[b], x = re[c] + re[d], y = im[c] + im[d], w = re[c] - re[d], z = im[c] - im[d]; re[a] = p + x; im[a] = q + y; re[c] = p - x; im[c] = q - y; re[b] = u - z; im[b] = v + w; re[d] = u + z; im[d] = v - w; }
    for (let m = 4; m < n; m <<= 1) for (let k = 0; k < m; k++) { const c = Ct[m - 1 + k], d = St[m - 1 + k]; for (let a = o + k; a < e; a += m << 1) { const b = a + m, p = re[b], q = im[b], x = p * c - q * d, y = p * d + q * c, g = re[a], h = im[a]; re[b] = g - x; im[b] = h - y; re[a] = g + x; im[a] = h + y; } } } };
  const flip = A => { for (let j = 0; j < n; j++) for (let i = j + 1; i < n; i++) { const a = j * n + i, b = i * n + j, t = A[a]; A[a] = A[b]; A[b] = t; } };
  return (re, im, top = n) => { rows(re, im, top, n - top); flip(re); flip(im); rows(re, im, n, 0); flip(re); flip(im); }; // rows top+1 .. n-top-1 are known to be zero
}
const abs1 = Math.abs, RATE = 15;
export class Waves {
  constructor(o = {}) {
    Object.assign(this, { wind: 8, dir: .5, chop: 1, swell: .7, seed: 3, scale: 1, ...o }); this.L = [640, 97, 17.3]; this.rot = [.35, 1.31, 2.4].map(a => [Math.cos(a), Math.sin(a)]);
    this.fft = makeFFT(N); this.tex = this.L.map(() => new Float32Array(N * N * 4)); this.re = new Float32Array(N * N); this.im = new Float32Array(N * N); this.t = null; this.s = { h: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, vz: 0 }; this.spectrum();
  }
  // Directional wind sea (Pierson-Moskowitz shape) plus a long swell from a storm far away
  energy(k, c) { const g = G, w = this.wind, kp = .74 * g / (w * w) * 1.0, a = .0081 / 2 * Math.exp(-1.25 * (kp / k) ** 2) / k ** 4; const s = k < kp ? 5 : 5 * (k / kp) ** -.6, D = (Math.max(0, c) ** (2 * s * .5) + .012) * (.42 + .11 * Math.sqrt(s)); return a * D; }
  spectrum() {
    const r = rng(this.seed), ga = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r()), cd = Math.cos(this.dir), sd = Math.sin(this.dir), c2 = Math.cos(this.dir + 1.05), s2 = Math.sin(this.dir + 1.05); let m0 = 0; this.h0 = []; this.slope2 = 0;
    const lim = this.L.map(L => TAU / L); const cut = [[0, lim[1] * 2.2], [lim[1] * 2.2, lim[2] * 2.2], [lim[2] * 2.2, lim[2] * 15.5]];
    for (let c = 0; c < NC; c++) { const L = this.L[c], dk = TAU / L, H = { re: new Float32Array(N * N), im: new Float32Array(N * N), w: new Float32Array(N * N), kx: new Float32Array(N * N), kz: new Float32Array(N * N), b: new Float32Array(N * N), ex: new Float32Array(N * N), ez: new Float32Array(N * N) }, [rc, rs] = this.rot[c];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, m = i < N / 2 ? i : i - N, n = j < N / 2 ? j : j - N, kx = m * dk, kz = n * dk, k = Math.hypot(kx, kz), a = ga(), b = ga(); H.kx[o] = kx; H.kz[o] = kz; H.ex[o] = kx / (k || 1) * this.chop; H.ez[o] = kz / (k || 1) * this.chop; if (k < 1e-6 || Math.abs(m) > 21 || Math.abs(n) > 21) continue; // world direction of this wave
        const wx = (kx * rc - kz * rs) / k, wz = (kx * rs + kz * rc) / k; let e = k >= cut[c][0] && k < cut[c][1] ? this.energy(k, wx * cd + wz * sd) : 0; if (c === 0) { const q = (k - TAU / 165) / (TAU / 165 * .17), d = wx * c2 + wz * s2; e += this.swell ** 2 * .032 / (TAU / 165) ** 2 * Math.exp(-q * q) * Math.max(0, d) ** 60 * 3; }
        const A = Math.sqrt(e) / 2 * dk * this.scale; H.re[o] = a * A; H.im[o] = b * A; m0 += (a * a + b * b) * A * A * 2; this.slope2 += (a * a + b * b) * A * A * 2 * k * k; H.w[o] = Math.sqrt(G * k); // undo the B-spline's smoothing here, exactly
        const f = q => (2 + Math.cos(q)) / 3; H.b[o] = 1 / (f(TAU * m / N) * f(TAU * n / N)); }
      this.h0.push(H); }
    this.Hs = 4 * Math.sqrt(m0); this.t = null; this.slices = null;
  }
  // how much of everything: 1 is the sea as designed. Sideways motion grows more slowly, or the crests would fold over
  setGain(g) { if (abs1(g - (this.gain ?? 1)) < .002) return; this.gain = g; const t = this.t; this.t = null; if (t !== null) this.set(t); }
  // one long ridge crossing the sea: { nx, nz direction, c where its crest is, w its width, a its height }
  ridge(x, z) { const r = this.roll, d = (x * r.nx + z * r.nz - r.c) / r.w, l = ((x - r.x) * r.nz - (z - r.z) * r.nx) / 190, e = 1 / Math.cosh(d < -40 ? -40 : d > 40 ? 40 : d); return r.a * (e * e - .35 * Math.exp(-((d - 1.9) ** 2) * .9)) * Math.exp(-l * l); }
  // The transforms are worked out for fixed moments, 15 a second and each patch at its own, and blended in between: the sea stays a pure
  // function of time, and no single picture has to pay for more than one of them. `gain` is applied while blending.
  set(t) {
    if (t === this.t) return; this.t = t; const K = this.slices ||= this.L.map(() => ({ k: NaN, a: new Float32Array(N * N * 4), b: new Float32Array(N * N * 4) })), gy = this.gain ?? 1, gx = gy < 1 ? gy : 1 + (gy - 1) * .28;
    for (let c = 0; c < NC; c++) { const s = K[c], q = t * RATE + c / NC, k = Math.floor(q), f = q - k; if (k !== s.k) { if (k === s.k + 1) { const h = s.a; s.a = s.b; s.b = h; } else this.grid(c, (k - c / NC) / RATE, s.a); this.grid(c, (k + 1 - c / NC) / RATE, s.b); s.k = k; }
      const A = s.a, B = s.b, T = this.tex[c], x1 = f * gx, x0 = gx - x1, y1 = f * gy, y0 = gy - y1; for (let o = 0, n = T.length; o < n; o += 4) { T[o] = A[o] * x0 + B[o] * x1; T[o + 1] = A[o + 1] * y0 + B[o + 1] * y1; T[o + 2] = A[o + 2] * x0 + B[o + 2] * x1; T[o + 3] = A[o + 3] * y0 + B[o + 3] * y1; } } }
  grid(c, t, T) {
    const H = this.h0[c], { re, im } = this, NN = N * N; // h(k,t) = h0 e^{-iwt} + conj(h0(-k)) e^{iwt}
    const R = this.hr ||= new Float32Array(NN), I = this.hi ||= new Float32Array(NN), M = N - 1, { ex, ez, w: Hw, b: Hb, re: Hr, im: Hi } = H, V = this.wr ||= new Float32Array(NN), W = this.wi ||= new Float32Array(NN);
    for (let j = 0; j <= N / 2; j++) for (let i = 0; i < N; i++) { const o = j * N + i, w = Hw[o], q = (N - j & M) * N + (N - i & M); if (j === N / 2 || !w) { R[o] = I[o] = V[o] = W[o] = R[q] = I[q] = V[q] = W[q] = 0; continue; } const a = w * t % TAU, C = Math.cos(a), S = Math.sin(a), b = Hb[o], x = (Hr[o] * C + Hi[o] * S) * b, y = (Hi[o] * C - Hr[o] * S) * b, X = (Hr[q] * C + Hi[q] * S) * b, Y = -(Hi[q] * C - Hr[q] * S) * b; R[o] = R[q] = x + X; I[o] = y + Y; I[q] = -I[o]; V[o] = V[q] = w * (y - Y); W[o] = -w * (x - X); W[q] = -W[o]; }
    // two real fields per transform, A + iB. Displacement i k/|k| h pushes water toward the crests; the fourth field is dh/dt
    for (let o = 0; o < NN; o++) { const e = ex[o]; re[o] = I[o] * e - I[o]; im[o] = R[o] - R[o] * e; } this.fft(re, im, 21); for (let o = 0; o < NN; o++) { T[o * 4] = re[o]; T[o * 4 + 1] = im[o]; }
    for (let o = 0; o < NN; o++) { const e = ez[o]; re[o] = I[o] * e - W[o]; im[o] = V[o] - R[o] * e; } this.fft(re, im, 21); for (let o = 0; o < NN; o++) { T[o * 4 + 2] = re[o]; T[o * 4 + 3] = im[o]; }
  }
  // sum of B-spline values (and slopes) of all patches at one undisplaced point -> S[]
  eval(x, z, grad) {
    const S = this.S ||= new Float64Array(9); S.fill(0); for (let c = 0; c < NC; c++) {
      const [rc, rs] = this.rot[c], s = N / this.L[c], u = (x * rc + z * rs) * s, v = (-x * rs + z * rc) * s, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, T = this.tex[c], M = N - 1; const f2 = f * f, f3 = f2 * f, g2 = g * g, g3 = g2 * g;
      const a0 = (1 - 3 * f + 3 * f2 - f3) / 6, a1 = (4 - 6 * f2 + 3 * f3) / 6, a2 = (1 + 3 * f + 3 * f2 - 3 * f3) / 6, a3 = f3 / 6, b0 = (1 - 3 * g + 3 * g2 - g3) / 6, b1 = (4 - 6 * g2 + 3 * g3) / 6, b2 = (1 + 3 * g + 3 * g2 - 3 * g3) / 6, b3 = g3 / 6, p0 = (i - 1 & M) * 4, p1 = (i & M) * 4, p2 = (i + 1 & M) * 4, p3 = (i + 2 & M) * 4;
      let X = 0, H = 0, Z = 0, Y = 0, Hu = 0, Hv = 0, Xu = 0, Zv = 0; const d0 = -.5 * (1 - f) * (1 - f), d1 = 1.5 * f2 - 2 * f, d2 = -1.5 * f2 + f + .5, d3 = .5 * f2;
      for (let n = 0; n < 4; n++) { const r = (j + n - 1 & M) * N * 4, w = n === 0 ? b0 : n === 1 ? b1 : n === 2 ? b2 : b3, h0 = T[r + p0 + 1], h1 = T[r + p1 + 1], h2 = T[r + p2 + 1], h3 = T[r + p3 + 1], q = a0 * h0 + a1 * h1 + a2 * h2 + a3 * h3; X += w * (a0 * T[r + p0] + a1 * T[r + p1] + a2 * T[r + p2] + a3 * T[r + p3]); H += w * q; Z += w * (a0 * T[r + p0 + 2] + a1 * T[r + p1 + 2] + a2 * T[r + p2 + 2] + a3 * T[r + p3 + 2]);
        if (grad) { Hu += w * (d0 * h0 + d1 * h1 + d2 * h2 + d3 * h3); Y += w * (a0 * T[r + p0 + 3] + a1 * T[r + p1 + 3] + a2 * T[r + p2 + 3] + a3 * T[r + p3 + 3]); const e = n === 0 ? -.5 * (1 - g) * (1 - g) : n === 1 ? 1.5 * g2 - 2 * g : n === 2 ? -1.5 * g2 + g + .5 : .5 * g2; Hv += e * q; } }
      S[0] += X * rc - Z * rs; S[1] += H; S[2] += X * rs + Z * rc; if (grad) { S[5] += Y; S[3] += (Hu * rc - Hv * rs) * s; S[4] += (Hu * rs + Hv * rc) * s; } }
    return S;
  }
  // the two halves of eval() that a height needs, apart: sideways displacement while searching, height at the end
  shove(x, z) {
    const S = this.D ||= new Float64Array(2); let U = 0, V = 0; for (let c = 0; c < NC; c++) {
      const R = this.rot[c], rc = R[0], rs = R[1], s = N / this.L[c], u = (x * rc + z * rs) * s, v = (-x * rs + z * rc) * s, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, T = this.tex[c], M = N - 1, f2 = f * f, f3 = f2 * f, g2 = g * g, g3 = g2 * g;
      const a0 = (1 - 3 * f + 3 * f2 - f3) / 6, a1 = (4 - 6 * f2 + 3 * f3) / 6, a2 = (1 + 3 * f + 3 * f2 - 3 * f3) / 6, a3 = f3 / 6, b0 = (1 - 3 * g + 3 * g2 - g3) / 6, b1 = (4 - 6 * g2 + 3 * g3) / 6, b2 = (1 + 3 * g + 3 * g2 - 3 * g3) / 6, b3 = g3 / 6, p0 = (i - 1 & M) * 4, p1 = (i & M) * 4, p2 = (i + 1 & M) * 4, p3 = (i + 2 & M) * 4; let X = 0, Z = 0;
      for (let n = 0; n < 4; n++) { const r = (j + n - 1 & M) * N * 4, w = n === 0 ? b0 : n === 1 ? b1 : n === 2 ? b2 : b3; X += w * (a0 * T[r + p0] + a1 * T[r + p1] + a2 * T[r + p2] + a3 * T[r + p3]); Z += w * (a0 * T[r + p0 + 2] + a1 * T[r + p1 + 2] + a2 * T[r + p2 + 2] + a3 * T[r + p3 + 2]); }
      U += X * rc - Z * rs; V += X * rs + Z * rc; } S[0] = U; S[1] = V; return S;
  }
  lift(x, z) {
    let U = 0; for (let c = 0; c < NC; c++) {
      const R = this.rot[c], rc = R[0], rs = R[1], s = N / this.L[c], u = (x * rc + z * rs) * s, v = (-x * rs + z * rc) * s, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, T = this.tex[c], M = N - 1, f2 = f * f, f3 = f2 * f, g2 = g * g, g3 = g2 * g;
      const a0 = (1 - 3 * f + 3 * f2 - f3) / 6, a1 = (4 - 6 * f2 + 3 * f3) / 6, a2 = (1 + 3 * f + 3 * f2 - 3 * f3) / 6, a3 = f3 / 6, b0 = (1 - 3 * g + 3 * g2 - g3) / 6, b1 = (4 - 6 * g2 + 3 * g3) / 6, b2 = (1 + 3 * g + 3 * g2 - 3 * g3) / 6, b3 = g3 / 6, p0 = (i - 1 & M) * 4 + 1, p1 = (i & M) * 4 + 1, p2 = (i + 1 & M) * 4 + 1, p3 = (i + 2 & M) * 4 + 1; let H = 0;
      for (let n = 0; n < 4; n++) { const r = (j + n - 1 & M) * N * 4, w = n === 0 ? b0 : n === 1 ? b1 : n === 2 ? b2 : b3; H += w * (a0 * T[r + p0] + a1 * T[r + p1] + a2 * T[r + p2] + a3 * T[r + p3]); }
      U += H; } return U;
  }
  find(x, z) { let a = this.shove(x, z), px = x - a[0], pz = z - a[1]; for (let i = 0; i < 2; i++) { a = this.shove(px, pz); px = x - a[0]; pz = z - a[1]; } this.px = px; this.pz = pz; }
  height(x, z) { this.find(x, z); return this.roll ? this.lift(this.px, this.pz) + this.ridge(x, z) : this.lift(this.px, this.pz); }
  sample(x, z, out = this.s, y) {
    this.find(x, z); const S = this.eval(this.px, this.pz, true); let h = S[1], sx = S[3], sz = S[4]; if (this.roll) { const q = this.ridge(x, z); h += q; sx += (this.ridge(x + .5, z) - q) * 2; sz += (this.ridge(x, z + .5) - q) * 2; } out.h = h; const l = 1 / Math.hypot(sx, sz, 1); out.nx = -sx * l; out.ny = l; out.nz = -sz * l;
    // orbital velocity: the horizontal part follows the displacement's own frequency; one representative rate is close enough for drift and drag; the vertical part is exact
    const w = .95, dep = y === undefined ? 0 : Math.max(0, h - y), k = Math.exp(-dep * .09), cd = Math.cos(this.dir), sd = Math.sin(this.dir); out.vx = (h * w * cd + .015 * this.wind * cd) * k; out.vz = (h * w * sd + .015 * this.wind * sd) * k; out.vy = S[5] * k; return out;
  }
}
