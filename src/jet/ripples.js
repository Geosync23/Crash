// The water round a crash: the ship's live patch (../ship/patch.js) run in fixed steps from a log of everything that struck the
// water. The same log gives the same waves, so a replay needs nothing else: forwards it goes on stepping, backwards it starts
// from the nearest of the states kept on the way.
//   push(kind, x, z, r, a, vx, vz)   live only. kind 1: water pressed down or up (a = m3) and dragged along; 2: foam; +10: does not move the grid
//   run(t)         bring the water to time t (live and replay)             height(x, z)   what is drawn: blended between two steps
//   upload(half)   RGBA half floats: height, nothing, nothing, foam              busy / fresh   is there anything to draw, has it changed
import { DataUtils } from 'three';
import { Patch } from '../ship/patch.js';
const RATE = 32, KEY = 64, FINE = 8, W = 8, { floor, max, min, abs, hypot, exp, atan2 } = Math, still = 32 * 3;
const HALF = (() => { const a = new Uint16Array(65536); for (let i = 0; i < 65536; i++) a[i] = DataUtils.toHalfFloat((i - 32768) / 3276.8); return a; })();
export const SIZE = q => q >= .9 ? { nx: 224, nz: 160, cell: .85 } : { nx: 160, nz: 128, cell: 1 };
export class Ripples {
  constructor({ nx, nz, cell, dry }) { this.P = new Patch({ nx, nz, cell }); const n = this.n = nx * nz; this.dry = dry; this.mask = new Uint8Array(n); this.fo = new Float32Array(n); this.a = new Float32Array(n * 4); this.b = new Float32Array(n * 4); this.live = true; this.reset(); }
  reset() { this.log = new Float32Array(W * 256); this.rows = 0; this.at = 0; this.k = -1; this.keys = []; this.fine = []; this.fr = 0; this.mx = undefined; this.clear(); this.fresh = true; }
  clear() { this.busy = false; this.calm = 0; this.P.place(0, 0, 0); this.fo.fill(0); this.a.fill(0); this.b.fill(0); }
  push(kind, x, z, r, a, vx = 0, vz = 0) { if (!this.live || !(this.rows < 60000)) return; const o = this.rows * W; if (o + W > this.log.length) { const e = new Float32Array(this.log.length * 2); e.set(this.log); this.log = e; } this.log.set([this.k + 1, kind, x, z, r, a, vx, vz], o); this.rows++; }
  // ---- one step of 1/32 s
  step(still_) {
    const P = this.P, L = this.log, k = ++this.k; let sx = 0, sz = 0, sm = 0, any = false; const c = this.at; for (; this.at < this.rows && L[this.at * W] <= k; this.at++) { const o = this.at * W; if (L[o + 1] > 9) { any ||= this.busy || this.mx !== undefined; continue; } any = true; const m = L[o + 4] + abs(L[o + 5]); sx += L[o + 2] * m; sz += L[o + 3] * m; sm += m; }
    if (!any && !this.busy) return; if (!this.busy && !sm) { this.busy = true; P.place(this.mx, this.mz, this.hd); this.shade(); } /* a boat comes to where it happened */ else if (!this.busy) { let u = 0, v = 0; for (let i = c; i < this.at; i++) { u += L[i * W + 6]; v += L[i * W + 7]; } const l = hypot(u, v), g = l > .05 ? P.nx * P.cell * .22 / l : 0; this.busy = true; this.hd = l > .05 ? atan2(v, u) : 0; P.place(sx / sm + u * g, sz / sm + v * g, this.hd); this.mx = sx / sm; this.mz = sz / sm; this.shade(); }
    if (sm) { // the grid goes with whatever is making the waves, in jumps of whole cells that nobody sees
      this.mx += (sx / sm - this.mx) * .12; this.mz += (sz / sm - this.mz) * .12; const i = P.gi(this.mx, this.mz) - P.nx / 2, j = P.gj(this.mx, this.mz) - P.nz / 2, u = P.nx * .24, v = P.nz * .18, q = d => floor(d / 8) * 8, di = i > u ? q(i - u) + 8 : i < -u ? -q(-i - u) - 8 : 0, dj = j > v ? q(j - v) + 8 : j < -v ? -q(-j - v) - 8 : 0; if (di || dj) this.shift(di, dj); }
    if (still_) return; for (let i = c; i < this.at; i++) { const o = i * W, kind = L[o + 1] % 10; if (kind === 1) P.disturb(L[o + 2], L[o + 3], L[o + 4], L[o + 5], L[o + 6], L[o + 7]); else P.foam(L[o + 2], L[o + 3], L[o + 4], L[o + 5]); }
    P.step(1 / RATE); const { fo, mask, n } = this, { data: D, e, f } = P; { const q = this.a; this.a = this.b; this.b = q; } const B = this.b; let top = 0;
    for (let i = 0, o = 0; i < n; i++, o += 4) { if (mask[i]) { e[i] = f[i] = fo[i] = B[o] = B[o + 1] = B[o + 2] = B[o + 3] = 0; continue; } const x = e[i], y = f[i]; if (x < 1e-9 && x > -1e-9) e[i] = 0; if (y < 1e-9 && y > -1e-9) f[i] = 0; /* numbers next to nothing are slow to reckon with */ let q = fo[i]; q -= q * (q > .6 ? .010 : .0042) + .0004; q += D[o + 3] * .4 * (1.15 - q); q = q < 0 ? 0 : q > 1.1 ? 1.1 : q; fo[i] = q; if (q > top) top = q; B[o] = D[o]; B[o + 1] = D[o + 1]; B[o + 2] = D[o + 2]; B[o + 3] = q; }
    if (!any && P.energy < .014) for (let i = 0; i < n; i++) { e[i] *= .985; f[i] *= .985; } /* the last of it dies away sooner */ this.calm = any || P.energy > .003 || top > .05 ? 0 : this.calm + 1; if (this.calm > still) this.clear(); this.fresh = true;
    if (this.busy) { if (k % KEY === 0 && !this.keys.some(q => q.k === k)) this.keys.push(this.keep()); else if (!this.live && k % FINE === 0) { this.fine.push(this.keep()); if (this.fine.length > 12) this.fine.shift(); } }
  }
  shift(di, dj) { const P = this.P, { nx, nz } = P; P.shift(di, dj); for (const [A, w] of [[this.b, 4], [this.fo, 1]]) { const T = A.slice(); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = i + di, b = j + dj, o = (j * nx + i) * w, s = a >= 0 && b >= 0 && a < nx && b < nz ? (b * nx + a) * w : -1; for (let c = 0; c < w; c++) A[o + c] = s < 0 ? 0 : T[s + c]; } } this.shade(); }
  shade() { const P = this.P, { nx, nz } = P; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) this.mask[j * nx + i] = this.dry(P.wx(i, j), P.wz(i, j)) ? 1 : 0; }
  // ---- states kept for going back: whole numbers, scaled to the largest value
  keep() { const P = this.P, n = this.n, w = A => { let m = 1e-6; for (let i = 0; i < n; i++) { const v = abs(A[i]); if (v > m) m = v; } const q = new Int16Array(n), s = 32000 / m; for (let i = 0; i < n; i++) q[i] = A[i] * s; return [q, m / 32000]; }; return { k: this.k, at: this.at, calm: this.calm, mx: this.mx, mz: this.mz, hd: this.hd, g: [P.ix, P.iz, P.x0, P.z0, P.ax, P.az], e: w(P.e), f: w(P.f), o: w(this.fo) }; }
  put(s) { const P = this.P, r = ([q, m], A) => { for (let i = 0; i < this.n; i++) A[i] = q[i] * m; }; this.k = s.k; this.at = s.at; this.calm = s.calm; this.mx = s.mx; this.mz = s.mz; this.hd = s.hd; [P.ix, P.iz, P.x0, P.z0, P.ax, P.az] = s.g; r(s.e, P.e); r(s.f, P.f); r(s.o, this.fo); P.src.fill(0); this.busy = true; this.shade(); const B = this.b; for (let i = 0, o = 0; i < this.n; i++, o += 4) { B[o] = P.e[i]; B[o + 1] = B[o + 2] = 0; B[o + 3] = this.fo[i]; } this.a.set(B); this.fresh = true; }
  run(t) {
    const to = floor(t * RATE); if (this.live) { if (to < this.k) this.k = to; } else if (to < this.k || to - this.k > KEY) { let s = null; for (const L of [this.keys, this.fine]) for (const q of L) if (q.k <= to && (!s || q.k > s.k)) s = q; if (s && (to < this.k || s.k > this.k)) this.put(s); else if (to < this.k) { this.clear(); this.mx = undefined; this.k = -1; this.at = 0; } }
    /* a long jump in a replay from a file, where no state was kept yet: older waves have died away, only the grid's place counts */ if (!this.live && to - this.k > 400) while (this.k < to - 320) { this.idle(to - 320); if (this.k < to - 320) this.step(true); }
    while (this.k < to) { this.idle(to); if (this.k < to) this.step(); } const fr = min(1, max(0, t * RATE - this.k)); if (this.busy && fr !== this.fr) this.fresh = true; this.fr = fr;
  }
  idle(to) { if (this.busy) return; const n = this.at < this.rows ? this.log[this.at * W] : 1e9; this.k = max(this.k, min(to, n - 1)); } // nothing moves until the next thing falls in
  height(x, z) { return this.busy ? this.look(x, z, 0) : 0; }
  look(x, z, ch) { const P = this.P, { nx, nz } = P, u = P.gi(x, z), v = P.gj(x, z), i = floor(u), j = floor(v); if (!(i >= 0 && j >= 0 && i < nx - 1 && j < nz - 1)) return 0; const g = A => { const o = (j * nx + i) * 4 + ch, p = u - i, q = v - j, w = nx * 4; return (A[o] * (1 - p) + A[o + 4] * p) * (1 - q) + (A[o + w] * (1 - p) + A[o + w + 4] * p) * q; }, s = (u + .5) / nx, r = (v + .5) / nz, m = min(s, r, 1 - s, 1 - r) / .08, a = g(this.a); return (a + (g(this.b) - a) * this.fr) * (m >= 1 ? 1 : m <= 0 ? 0 : m * m * (3 - 2 * m)); }
  upload(H) { const { a, b, fr } = this, n = H.length; for (let i = 0; i < n; i += 4) { const v = (a[i] + (b[i] - a[i]) * fr) * 3276.8 + 32768.5; H[i] = HALF[v < 0 ? 0 : v > 65535 ? 65535 : v | 0]; H[i + 3] = HALF[(a[i + 3] + (b[i + 3] - a[i + 3]) * fr) * 3276.8 + 32768.5 | 0]; } this.fresh = false; }
  centre(pc, pa) { const P = this.P, i = (P.nx - 1) / 2, j = (P.nz - 1) / 2; pc.set(P.wx(i, j), P.wz(i, j), 0, 0); pa.set(P.ax, P.az, 1 / (P.nx * P.cell), 1 / (P.nz * P.cell)); }
  // ---- replay
  enter() { this.held = this.busy ? this.keep() : null; this.heldK = this.k; this.live = false; }
  exit() { if (this.held) this.put(this.held); else { this.clear(); this.k = this.heldK; this.at = this.rows; } this.held = null; this.fine = []; this.live = true; this.fresh = true; }
  save() { const L = this.log, I = []; for (let i = 0; i < this.rows; i++) if (L[i * W + 1] < 10) for (let c = 0; c < W; c++) I.push(Math.round(L[i * W + c] * [1, 1, 32, 32, 32, 256, 64, 64][c])); return Int32Array.from(I); }
  load(I) { this.reset(); if (!(I instanceof Int32Array) || I.length % W || I.length > 60000 * W) return; const n = I.length / W, L = new Float32Array(max(256, n) * W); let last = 0; for (let i = 0; i < n; i++) { for (let c = 0; c < W; c++) L[i * W + c] = I[i * W + c] / [1, 1, 32, 32, 32, 256, 64, 64][c]; const o = i * W; if (L[o] < last || L[o] > 1e6 || (L[o + 1] !== 1 && L[o + 1] !== 2) || abs(L[o + 2]) > 1e5 || abs(L[o + 3]) > 1e5 || L[o + 4] < 0 || L[o + 4] > 40 || abs(L[o + 5]) > 5e3 || abs(L[o + 6]) > 500 || abs(L[o + 7]) > 500) return; last = L[o]; } this.log = L; this.rows = n; }
}
