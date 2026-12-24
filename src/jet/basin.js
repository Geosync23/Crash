// What the open ocean (sea.js) and the calmer waters (lake.js) have in common. One surface for everybody: the physics, whatever floats
// and the picture all ask for the same waves plus the same live ripples.
//   height(x, z, t)     where the water stands; without t: at the time set last        surface(x, z, out)   out = { h, sx, sz }, with its slopes
//   level(x, z)         the same, remembered for each square metre: for smoke, cameras and whoever asks very often
//   flow(x, z, out)     how the ripples push along there: out[0], out[2]
//   disturb(x, z, r, vol, vx, vz)  foam(x, z, r, a)     live only, kept in the log of ripples.js; `boat`: it does not carry the grid along
//   rip (ripples.js)   flot (flotsam.js)   water (water.js: aircraft in the water)
import * as THREE from 'three';
import { Ripples, SIZE } from './ripples.js';
import { Flotsam } from './flotsam.js';
import { Water } from './water.js';
const N = 4096, O_ = { h: 0, sx: 0, sz: 0 };
export class Basin {
  constructor(w) { this.w = w; this.k = new Int32Array(N * 2).fill(1e9); this.s = new Int32Array(N); this.v = new Float32Array(N); this.stamp = 1; this.time = 0; this.size = SIZE(w.q); this.rip = new Ripples({ ...this.size, dry: (x, z) => w.base(x, z) > -.05 }); this.flot = new Flotsam(this); this.water = new Water(this, w); this.wind = [.09, .05]; }
  // set by the two kinds: ambient(x, z), slopes(x, z, out), settime(t)
  height(x, z, t) { if (t !== undefined) this.settime(t); const h = this.ambient(x, z); return this.rip.busy ? h + this.ripple(x, z) : h; }
  ripple(x, z) { return this.rip.height(x, z); }
  surface(x, z, out = O_) { this.slopes(x, z, out); if (this.rip.busy) { const h = this.ripple(x, z); out.h += h; if (h) { const d = this.size.cell; out.sx += (this.ripple(x + d, z) - this.ripple(x - d, z)) / (2 * d); out.sz += (this.ripple(x, z + d) - this.ripple(x, z - d)) / (2 * d); } } return out; }
  level(x, z) { const i = Math.floor(x), j = Math.floor(z), h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 4 & N - 1; if (this.s[h] === this.stamp && this.k[h * 2] === i && this.k[h * 2 + 1] === j) return this.v[h]; this.k[h * 2] = i; this.k[h * 2 + 1] = j; this.s[h] = this.stamp; return this.v[h] = this.height(i + .5, j + .5); }
  flow(x, z, out) { const r = this.rip; if (!r.busy) { out[0] = out[2] = 0; return out; } const a = r.look(x, z, 1), b = r.look(x, z, 2), { ax, az } = r.P; out[0] = a * ax - b * az; out[2] = a * az + b * ax; return out; }
  disturb(x, z, r, vol, vx = 0, vz = 0, boat) { this.rip.push(boat ? 11 : 1, x, z, r, vol, vx, vz); }
  foam(x, z, r, a, boat) { if (a > .02) this.rip.push(boat ? 12 : 2, x, z, r, a); }
  calm() { } // the log is cleared with the tape (floatTrack), not with the marks on the ground
  // the ripples as a texture, sent only when they have changed
  ripTexture() { const { nx, nz } = this.size; this.half = new Uint16Array(nx * nz * 4); const t = new THREE.DataTexture(this.half, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
}
