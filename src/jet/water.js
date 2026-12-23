// Aircraft in the water. Every sheet that moves into the sea is pushed back by the water it has to shove aside: at speed
// that is a wall, at a shallow angle it is a ski. Hulls and wings float on the air inside them; torn edges let the sea in,
// it spreads from node to node, and the piece settles by its open end.
import { rnd } from './shell.js';
const RHO = 1025, C1 = 1.05, C2 = .30, CF = .0042, GN = 22;
export const SWIM = { leak: 1 / 150, flood: .11, spread: .32 }; // seconds^-1: closed hull, torn edge, along the structure
export class Water {
  constructor(sea, w) { this.sea = sea; this.w = w; }
  // air volume carried by each node, and which way each hull sheet faces
  fit(S) {
    const X = S.x0, n = S.nn, V = new Float32Array(n), sg = new Int8Array(S.nt), bins = new Map(); for (let i = 0; i < S.nt; i++) if (S.kind[i] === 0) for (let k = 0; k < 3; k++) { const o = S.t[i * 3 + k] * 3, b = Math.round(X[o] / S.gap / 2); let q = bins.get(b); if (!q) bins.set(b, q = [1e9, -1e9, 1e9, -1e9]); q[0] = Math.min(q[0], X[o + 1]); q[1] = Math.max(q[1], X[o + 1]); q[2] = Math.min(q[2], X[o + 2]); q[3] = Math.max(q[3], X[o + 2]); }
    for (let i = 0; i < S.nt; i++) { const [a, b, c] = [0, 1, 2].map(k => S.t[i * 3 + k] * 3), u = [0, 1, 2].map(k => X[b + k] - X[a + k]), v = [0, 1, 2].map(k => X[c + k] - X[a + k]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], k = S.kind[i]; let vol = 0; if (k === 0) { const q = bins.get(Math.round((X[a] + X[b] + X[c]) / 3 / S.gap / 2)); if (q) { const y = (X[a + 1] + X[b + 1] + X[c + 1]) / 3 - (q[0] + q[1]) / 2, z = (X[a + 2] + X[b + 2] + X[c + 2]) / 3 - (q[2] + q[3]) / 2, d = N[1] * y + N[2] * z; sg[i] = d < 0 ? -1 : 1; vol = Math.abs(d) / 4; } } else if (k === 1 || k === 2 || k === 8) vol = S.area[i] * S.gap * .30; for (const e of [a, b, c]) V[S.src[e / 3]] += vol / 3; }
    let tot = 0, m = 0; for (let i = 0; i < n; i++) { tot += V[i]; m += 1 / S.w[i]; } return { V, sg, tot, mass: m, wet: new Float32Array(S.maxN), par: n, h: new Float32Array(S.maxN), tri: new Int32Array(S.nt), n: 0, share: new Uint8Array(S.maxN), g: new Float32Array(GN * GN), on: false, box: [0, 0, 1, 1] };
  }
  contact(S) {
    const W = S.wtr ||= this.fit(S), { p } = S; if (S.tick % 16 === 0) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9, y = 1e9; for (let i = 0; i < S.nn; i++) { const o = i * 3; if (p[o] < a) a = p[o]; if (p[o] > b) b = p[o]; if (p[o + 2] < c) c = p[o + 2]; if (p[o + 2] > d) d = p[o + 2]; if (p[o + 1] < y) y = p[o + 1]; } W.on = y < 5; W.box = [a - 3, c - 3, Math.max(b - a + 6, 8) / (GN - 1), Math.max(d - c + 6, 8) / (GN - 1)]; W.gt = -1; }
    if (!W.on) { W.n = 0; return; } if ((S.tick & 3) === 0) this.sense(S, W); if (W.n) this.push(S, W);
  }
  sense(S, W) {
    const { p, v, w, nn, gh, slp, edgeN, t } = S, dt = S.h * 4, waves = this.sea.O.waves, tq = Math.floor(S.time * 60) / 60, [x0, z0, sx, sz] = W.box, g = W.g; if (tq !== W.gt) { W.gt = tq; waves.set(tq); for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) g[j * GN + i] = waves.height(x0 + i * sx, z0 + j * sz); }
    for (; W.par < nn; W.par++) { const i = W.par; W.wet[i] = W.wet[S.par[i]]; } const tears = W.tears !== S.tears; if (tears) { W.tears = S.tears; W.share.fill(0); for (let i = 0; i < nn; i++) if (W.share[S.src[i]] < 255) W.share[S.src[i]]++; } const d = 1 / (S.gap * 2), { h, wet, V, share } = W;
    for (let i = 0; i < nn; i++) { const o = i * 3, a = (p[o] - x0) / sx, b = (p[o + 2] - z0) / sz; if (!(a >= 0 && b >= 0 && a < GN - 1 && b < GN - 1)) { h[i] = -p[o + 1]; } else { const q = a | 0, r = b | 0, f = a - q, e = b - r, k = r * GN + q; h[i] = (g[k] * (1 - f) + g[k + 1] * f) * (1 - e) + (g[k + GN] * (1 - f) + g[k + GN + 1] * f) * e - p[o + 1]; }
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
