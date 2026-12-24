/* The ballast bed of a line as ground, for places without a prepared one: looked up in half-metre cells worked out the first time they are asked for.
     new Bed(track, base, { drop, half, slope })   base(x, z): the land   .height(x, z)   .on(x, z): metres from the middle of the line, or 99   */
const C = 2, T = 64; // cells per metre, cells per tile side
export class Bed {
  constructor(track, base, o = {}) { this.track = track; this.base = base; this.drop = o.drop ?? .2; this.half = o.half ?? 1.75; this.slope = o.slope ?? .62; this.tiles = new Map(); this.pts = new Map(); const q = {}; for (let s = 0; s < track.length; s += 4) { track.at(s, q); const k = this.key(Math.floor(q.p[0] * C / T), Math.floor(q.p[2] * C / T)); if (!this.pts.has(k)) this.pts.set(k, s); } }
  key(i, j) { return (i + 4096) * 8192 + j + 4096; }
  tile(i, j) {
    const k = this.key(i, j); let t = this.tiles.get(k); if (t !== undefined) return t; let near; for (let a = -1; a < 2 && near === undefined; a++) for (let b = -1; b < 2; b++) { const s = this.pts.get(this.key(i + a, j + b)); if (s !== undefined) { near = s; break; } }
    if (near === undefined) { this.tiles.set(k, null); return null; } t = new Float32Array((T + 1) * (T + 1) * 2); const n = this.track.near((i + .5) * T / C, 0, (j + .5) * T / C, near), h0 = this.track.near((i + .5) * T / C, this.track.at(near, {}).p[1], (j + .5) * T / C, n.s).s, o = {};
    for (let b = 0; b <= T; b++) { let h = h0; for (let a = 0; a <= T; a++) { const x = (i * T + a) / C, z = (j * T + b) / C, y = this.track.at(h, o).p[1]; let q = this.track.near(x, y, z, h); if (Math.abs(q.s - h) > 9) q = this.track.near(x, y, z, q.s); h = q.s; const d = Math.abs(q.side), e = (b * (T + 1) + a) * 2; this.track.at(q.s, o); t[e] = o.p[1] - this.drop - Math.max(0, d - this.half) * this.slope; t[e + 1] = d; } } this.tiles.set(k, t); return t;
  }
  look(x, z, w) { const u = x * C, v = z * C, i = Math.floor(u / T), j = Math.floor(v / T); if (this.li !== i || this.lj !== j) { this.lt = this.tile(i, j); this.li = i; this.lj = j; } const t = this.lt; if (!t) return w ? 99 : -1e9; const a = u - i * T, b = v - j * T, p = a | 0, q = b | 0, f = a - p, g = b - q, e = (q * (T + 1) + p) * 2 + w, r = e + (T + 1) * 2; return (t[e] * (1 - f) + t[e + 2] * f) * (1 - g) + (t[r] * (1 - f) + t[r + 2] * f) * g; }
  on(x, z) { return this.look(x, z, 1); }
  height(x, z) { return Math.max(this.base(x, z), this.look(x, z, 0)); }
}
