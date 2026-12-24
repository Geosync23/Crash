// Aircraft in the water. Every sheet that moves into the sea is pushed back by the water it has to shove aside: at speed
// that is a wall, at a shallow angle it is a ski. Hulls and wings float on the air inside them; torn edges let the sea in,
// it spreads from node to node, and the piece settles by its open end.
import { rnd } from './shell.js';
const RHO = 1025, C1 = 1.05, C2 = .30, CF = .0042, CELL = 2.5, CN = 4096;
export const SWIM = { leak: 1 / 150, flood: .11, spread: .32 }; // seconds^-1: closed hull, torn edge, along the structure
export class Water {
  constructor(sea, w) { this.sea = sea; this.w = w; }
  // air volume carried by each node, and which way each hull sheet faces
  fit(S) {
    const X = S.x0, n = S.nn, V = new Float32Array(n), sg = new Int8Array(S.nt), bins = new Map(); for (let i = 0; i < S.nt; i++) if (S.kind[i] === 0) for (let k = 0; k < 3; k++) { const o = S.t[i * 3 + k] * 3, b = Math.round(X[o] / S.gap / 2); let q = bins.get(b); if (!q) bins.set(b, q = [1e9, -1e9, 1e9, -1e9]); q[0] = Math.min(q[0], X[o + 1]); q[1] = Math.max(q[1], X[o + 1]); q[2] = Math.min(q[2], X[o + 2]); q[3] = Math.max(q[3], X[o + 2]); }
    for (let i = 0; i < S.nt; i++) { const [a, b, c] = [0, 1, 2].map(k => S.t[i * 3 + k] * 3), u = [0, 1, 2].map(k => X[b + k] - X[a + k]), v = [0, 1, 2].map(k => X[c + k] - X[a + k]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], k = S.kind[i]; let vol = 0; if (k === 0) { const q = bins.get(Math.round((X[a] + X[b] + X[c]) / 3 / S.gap / 2)); if (q) { const y = (X[a + 1] + X[b + 1] + X[c + 1]) / 3 - (q[0] + q[1]) / 2, z = (X[a + 2] + X[b + 2] + X[c + 2]) / 3 - (q[2] + q[3]) / 2, d = N[1] * y + N[2] * z; sg[i] = d < 0 ? -1 : 1; vol = Math.abs(d) / 4; } } else if (k === 1 || k === 2 || k === 8) vol = S.area[i] * S.gap * .30; for (const e of [a, b, c]) V[S.src[e / 3]] += vol / 3; }
    let tot = 0, m = 0; for (let i = 0; i < n; i++) { tot += V[i]; m += 1 / S.w[i]; } return { V, sg, tot, mass: m, wet: new Float32Array(S.maxN), par: n, h: new Float32Array(S.maxN), tri: new Int32Array(S.nt), n: 0, share: new Uint8Array(S.maxN), on: false, top: new Float32Array(S.maxN), ci: new Int32Array(CN), cj: new Int32Array(CN), cv: new Float32Array(CN), cs: new Int32Array(CN), stamp: 0, bin: new Map(), every: Math.max(4, Math.round(1 / 32 / S.h / 4) * 4) };
  }
  contact(S) {
    const W = S.wtr ||= this.fit(S), { p } = S; if (S.tick % 16 === 0) { let y = 1e9; for (let i = 1; i < S.nn * 3; i += 3) if (p[i] < y) y = p[i]; if (!W.on) W.gt = -1; W.on = y < 5; }
    if (!W.on) { W.n = 0; return; } if ((S.tick & 3) === 0) this.sense(S, W); if (W.n) { this.push(S, W); if (S.tick % W.every === 0) this.plough(S, W); }
  }
  // height of the water over every node, sixty times a second: worked out once for each corner of a coarse grid that something is
  // near, whatever the size of the wreck, and blended in between
  look(S, W, t) {
    const { p, nn } = S, sea = this.sea, { ci, cj, cv, cs, top } = W, st = ++W.stamp, at = (i, j) => { let h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & CN - 1; while (cs[h] === st) { if (ci[h] === i && cj[h] === j) return cv[h]; h = h + 1 & CN - 1; } cs[h] = st; ci[h] = i; cj[h] = j; return cv[h] = sea.height(i * CELL, j * CELL); }; sea.settime(t); let n = 0, u = NaN, v = NaN, a = 0, b = 0, c = 0, d = 0;
    for (let i = 0; i < nn; i++) { const o = i * 3; if (p[o + 1] > 6) { top[i] = 0; continue; } const x = p[o] / CELL, z = p[o + 2] / CELL, X = Math.floor(x), Z = Math.floor(z), f = x - X, e = z - Z; if (X !== u || Z !== v) { if (n++ > CN / 6) { top[i] = 0; continue; } u = X; v = Z; a = at(X, Z); b = at(X + 1, Z); c = at(X, Z + 1); d = at(X + 1, Z + 1); } top[i] = (a * (1 - f) + b * f) * (1 - e) + (c * (1 - f) + d * f) * e; }
  }
  // what the wreck does to the water: wet sheets are gathered in squares of 3.5 m, and each square presses down what falls on it,
  // pushes a bow wave ahead and leaves foam
  plough(S, W) {
    const { p, v, t, area } = S, { h, tri, bin } = W, dt = S.h * W.every, sea = this.sea; bin.clear(); for (let q = 0; q < W.n; q++) { const i = tri[q], n = t[i * 3], o = n * 3, d = h[n]; if (d < -.6 || d > 3) continue; const s2 = v[o] ** 2 + v[o + 1] ** 2 + v[o + 2] ** 2; if (s2 < 9) continue; /* rocking on the waves is not ploughing, or the two would feed each other */ const k = Math.floor(p[o] / 3.5) * 8192 + Math.floor(p[o + 2] / 3.5); let b = bin.get(k); if (!b) { if (bin.size > 40) continue; bin.set(k, b = [0, 0, 0, 0, 0, 0]); } const a = area[i]; b[0] += a; b[1] += p[o] * a; b[2] += p[o + 2] * a; b[3] += v[o] * a; b[4] += v[o + 1] * a; b[5] += v[o + 2] * a; }
    let n = 0; for (const b of bin.values()) { const a = b[0]; if (a < .5 || n > 14) continue; const x = b[1] / a, z = b[2] / a, vx = b[3] / a, vy = b[4] / a, vz = b[5] / a, sh = Math.hypot(vx, vz), m = Math.min(1, a / 7); const go = Math.min(1, (Math.hypot(sh, vy) - 3) / 5); if (!(go > .03)) continue; n++; const r = 1.6 + Math.sqrt(a) * .55, dn = vy < 0 ? -vy : -vy * .35; sea.disturb(x, z, r, -Math.min(26, a * 1.9 * (dn + sh * .09) * dt * go), vx * m * go * .08, vz * m * go * .08); sea.foam(x, z, r * .9, Math.min(.22, (sh + Math.abs(vy)) * .0045 * m * go)); }
  }
  sense(S, W) {
    const { p, v, w, nn, gh, slp, edgeN, t } = S, dt = S.h * 4, tq = Math.floor(S.time * 60) / 60, top = W.top; if (tq !== W.gt) { W.gt = tq; this.look(S, W, tq); }
    for (; W.par < nn; W.par++) { const i = W.par; W.wet[i] = W.wet[S.par[i]]; top[i] = top[S.par[i]]; } const tears = W.tears !== S.tears; if (tears) { W.tears = S.tears; W.share.fill(0); for (let i = 0; i < nn; i++) if (W.share[S.src[i]] < 255) W.share[S.src[i]]++; } const d = 1 / (S.gap * 2), { h, wet, V, share } = W;
    for (let i = 0; i < nn; i++) { const o = i * 3; h[i] = top[i] - p[o + 1];
      const s = h[i] * d + .5; if (s <= 0) { if (wet[i] > 0) wet[i] -= dt * .05; continue; } if (p[o + 1] > gh[i] + .5) slp[i] = 0; const sub = s < 1 ? s : 1, src = S.src[i]; v[o + 1] += Math.min(6, RHO * 9.81 * (S.law?.grav ?? 1) * V[src] / share[src] * (1 - wet[i]) * sub * w[i] * dt); const q = 1 - .35 * dt * sub; v[o] *= q; v[o + 1] *= q; v[o + 2] *= q; }
    if (S.tick % 24 === 0) { const e = S.h * 24, { ba, bb, on, bt, nb } = S; for (let i = 0; i < nn; i++) if (h[i] > 0 && wet[i] < 1) wet[i] = Math.min(1, wet[i] + e * (edgeN[i] ? SWIM.flood * Math.min(2, .5 + h[i]) : SWIM.leak)); const k = Math.min(.45, e * SWIM.spread); for (let i = 0; i < nb; i++) { if (!on[i] || bt[i] !== 0) continue; const a = ba[i], b = bb[i], q = (wet[a] - wet[b]) * k; if (q > 0 ? h[b] > -.2 : h[a] > -.2) { if (q > 0) wet[b] += q; else wet[a] -= q; } } if (S.crashed && S.ev.length < 400) for (let c = 0; c < 5; c++) { const i = rnd() * nn | 0, o = i * 3; if (Math.abs(h[i]) < .6 && Math.abs(v[o]) + Math.abs(v[o + 2]) > 1) S.ev.push([3, p[o], p[o + 1] + h[i], p[o + 2], v[o], v[o + 1], v[o + 2], 1, 4]); } }
    let n = 0; const T = W.tri; for (let i = 0; i < S.nt; i++) if (h[t[i * 3]] > 0 || h[t[i * 3 + 1]] > 0 || h[t[i * 3 + 2]] > 0) T[n++] = i; W.n = n;
  }
  push(S, W) {
    const { p, v, w, t, area, kind, torn } = S, { h, tri, sg } = W, R = .5 * RHO * S.h / 3; for (let q = 0; q < W.n; q++) {
      const i = tri[q], na = t[i * 3], nb = t[i * 3 + 1], nc = t[i * 3 + 2], A = na * 3, B = nb * 3, C = nc * 3, vx = (v[A] + v[B] + v[C]) / 3, vy = (v[A + 1] + v[B + 1] + v[C + 1]) / 3, vz = (v[A + 2] + v[B + 2] + v[C + 2]) / 3, s2 = vx * vx + vy * vy + vz * vz; if (s2 < .04) continue; const s = Math.sqrt(s2), sub = ((h[na] > 0) + (h[nb] > 0) + (h[nc] > 0)) / 3;
      const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], qx = p[C] - p[A], qy = p[C + 1] - p[A + 1], qz = p[C + 2] - p[A + 2]; let nx = uy * qz - uz * qy, ny = uz * qx - ux * qz, nz = ux * qy - uy * qx; const m = Math.sqrt(nx * nx + ny * ny + nz * nz); if (m < 1e-6) continue; nx /= m; ny /= m; nz /= m; const vn = vx * nx + vy * ny + vz * nz, a = vn < 0 ? -vn : vn; let k = R * area[i] * sub; if (kind[i] === 0 && !(torn[i] & 7) && vn * sg[i] < 0) k *= .12;
      const f = k * a * (C1 * a + C2 * s) / (a + 1e-6), fr = k * CF * s; for (let e = 0; e < 3; e++) { const n = e === 0 ? na : e === 1 ? nb : nc, o = n * 3, g = Math.min(.75, f * w[n]) * vn, c = 1 - Math.min(.2, fr * w[n]); v[o] = v[o] * c - nx * g; v[o + 1] = v[o + 1] * c - ny * g; v[o + 2] = v[o + 2] * c - nz * g; }
      if (a > 2) { S.crashed = true; if (S.ev.length < 400 && rnd() < .0035 * a) S.ev.push([2, p[A], p[A + 1] + h[na], p[A + 2], vx, vy, vz, a, 4]); }
    }
  }
}
