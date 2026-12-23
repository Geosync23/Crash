// What the ground is made of, and solid things standing on it.
//
//   SURFACES[kind]  { type, mu, hard }   kind: 0 soil, 1 tarmac, 2 rock, 3 snow, 4 water     world.surface(x, z) returns one of these
//   MU, PUSH, HEAVE, DEEP                per kind, relative to soil: friction, resistance to pressing in, resistance to speed, furrow depth
//   DIGS[kind]                           whether wreckage can dig it
//   new Solids(list)                     boxes { x, z, hl, hw, c, s, y0, y1, kind, home: stands once, not in every tile }: .contact(shell), .bit(p, v, a, r) for loose things
import { rnd } from './shell.js';
export const SURFACES = [{ type: 'soil', mu: .62, hard: .5 }, { type: 'tarmac', mu: .42, hard: 1 }, { type: 'rock', mu: .55, hard: 1 }, { type: 'snow', mu: .16, hard: .12 }, { type: 'water', mu: .02, hard: 0 }].map(Object.freeze);
export const MU = [1, .68, .9, .27, .8], PUSH = [1, 1, 1, .13, 1], HEAVE = [1, 1, 1, .42, 1], DEEP = [1, 1, 1, 3.4, 1], DIGS = [1, 0, 0, 1, 0];
const T = 4096, wrap = d => d - T * Math.round(d / T), C = 64, N = T / C, key = (i, j) => ((j % N + N) % N) * N + (i % N + N) % N;
export class Solids {
  constructor(list = []) { this.list = list; this.grid = new Map(); for (const b of list) { const r = Math.hypot(b.hl, b.hw); for (let j = Math.floor((b.z - r) / C); j <= Math.floor((b.z + r) / C); j++) for (let i = Math.floor((b.x - r) / C); i <= Math.floor((b.x + r) / C); i++) { const k = key(i, j); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(b); } } this.o = { nx: 0, ny: 0, nz: 0, d: 0, b: null }; }
  // boxes with .barn belong to barn.js, which does its own collisions; they are here for whoever asks what is in the way, until the thing is broken open
  drop(b) { const i = this.list.indexOf(b); if (i < 0) return; this.list.splice(i, 1); for (const L of this.grid.values()) { const j = L.indexOf(b); if (j >= 0) L.splice(j, 1); } }
  put(b) { if (this.list.includes(b)) return; this.list.push(b); const r = Math.hypot(b.hl, b.hw); for (let j = Math.floor((b.z - r) / C); j <= Math.floor((b.z + r) / C); j++) for (let i = Math.floor((b.x - r) / C); i <= Math.floor((b.x + r) / C); i++) { const k = key(i, j); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(b); } }
  at(x, z) { return this.grid.get(key(Math.floor(x / C), Math.floor(z / C))); }
  // inside box b? leaves the shortest way out in this.o
  test(b, x, y, z) {
    if (y > b.y1 || y < b.y0) return false; const dx = b.home ? x - b.x : wrap(x - b.x), dz = b.home ? z - b.z : wrap(z - b.z), u = dx * b.c + dz * b.s, v = dz * b.c - dx * b.s, a = b.hl - Math.abs(u), e = b.hw - Math.abs(v); if (a < 0 || e < 0) return false; const o = this.o, t = b.y1 - y, f = b.y0 > b.y1 - 60 && b.lift ? y - b.y0 : 1e9; o.b = b; const m = Math.min(a, e, t, f); o.d = m; o.nx = o.ny = o.nz = 0;
    if (m === t) o.ny = 1; else if (m === f) o.ny = -1; else if (m === a) { const s = u < 0 ? -1 : 1; o.nx = b.c * s; o.nz = b.s * s; } else { const s = v < 0 ? -1 : 1; o.nx = -b.s * s; o.nz = b.c * s; } return true;
  }
  any(x, y, z) { const L = this.at(x, z); if (L) for (const b of L) if (this.test(b, x, y, z)) return this.o; return null; }
  // one physics step of a Shell against everything solid nearby
  contact(S) {
    const { p, v, w, nn } = S, W = S.walls ||= { near: [], hit: [], on: false }; if (S.tick % 48 === 0) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9, y = 1e9; for (let i = 0; i < nn; i++) { const o = i * 3; if (p[o] < a) a = p[o]; if (p[o] > b) b = p[o]; if (p[o + 2] < c) c = p[o + 2]; if (p[o + 2] > d) d = p[o + 2]; if (p[o + 1] < y) y = p[o + 1]; } W.near.length = 0; if (b - a < 1500 && d - c < 1500) { const s = new Set(); for (let j = Math.floor((c - 12) / C); j <= Math.floor((d + 12) / C); j++) for (let i = Math.floor((a - 12) / C); i <= Math.floor((b + 12) / C); i++) { const L = this.grid.get(key(i, j)); if (L) for (const q of L) if (y < q.y1 + 12 && !q.barn) s.add(q); } W.near.push(...s); } }
    if (!W.near.length) return; if ((S.tick & 3) === 0) { W.hit.length = 0; for (let i = 0; i < nn; i++) { const o = i * 3; for (const b of W.near) if (this.test(b, p[o], p[o + 1], p[o + 2])) { W.hit.push(i, b); break; } } }
    for (let q = 0; q < W.hit.length; q += 2) { const i = W.hit[q], k = i * 3; if (!this.test(W.hit[q + 1], p[k], p[k + 1], p[k + 2])) continue; const { nx, ny, nz, d, b } = this.o, vn = v[k] * nx + v[k + 1] * ny + v[k + 2] * nz, tgt = Math.min(d * 25, 2.5); if (vn >= tgt) continue; const j = tgt - vn, tx = v[k] - vn * nx, ty = v[k + 1] - vn * ny, tz = v[k + 2] - vn * nz, s = Math.hypot(tx, ty, tz), f = Math.min(1, .5 * j / (s + 1e-6)); v[k] += nx * j - tx * f; v[k + 1] += ny * j - ty * f; v[k + 2] += nz * j - tz * f; S.slp[i] = 0; if (vn < -1) { S.hitE += j * j / w[i]; S.crashed = true; if (vn < -14 && b.y1 - b.y0 > 6) S.struck ??= i; if (S.ev.length < 400 && rnd() < .08 + j * .02) S.ev.push([2, p[k], p[k + 1], p[k + 2], v[k] + nx * 3, v[k + 1] + ny * 3 + 1, v[k + 2] + nz * 3, j, b.kind === 'plane' ? 9 : 8]); } }
  }
  bit(p, v, a, r) { if (!this.list.length) return false; const L = this.at(p[a], p[a + 2]); if (!L) return false; for (const b of L) if (!b.barn && this.test(b, p[a], p[a + 1], p[a + 2])) { const { nx, ny, nz, d } = this.o, vn = v[a] * nx + v[a + 1] * ny + v[a + 2] * nz, q = Math.min(d, .5) + (ny ? 0 : r * .3); p[a] += nx * q; p[a + 1] += ny * q; p[a + 2] += nz * q; if (vn < 0) { const j = -1.3 * vn; v[a] = (v[a] + nx * j) * .9; v[a + 1] = (v[a + 1] + ny * j) * .9; v[a + 2] = (v[a + 2] + nz * j) * .9; } return true; } return false; }
}
