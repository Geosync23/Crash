// The sea of the ocean map: the ship mode's Ocean under the aircraft mode's sky.
//   sea.level(x, z)      height of the water now (cached per metre: cheap enough for smoke, cameras and debris)
//   sea.disturb(x, z, r, vol, vx, vz)  sea.foam(x, z, r, a)     rings, wakes and white water; pure drawing, no physics
//   sea.float(p, v, w, a, dt, buoy)    one loose thing: buoy > 1 floats, < 1 sinks
//   sea.water.contact(S)               one physics step of a Shell in the water (water.js)
import * as THREE from 'three';
import { Ocean } from '../ship/ocean.js';
import { hazeChunk as SEAHAZE, PANO as SEAPANO } from '../ship/sky-sea.js';
import { hazeChunk, hazeUniforms, SKYFRAG } from './sky.js';
import { Water } from './water.js';
const N = 4096;
// what Ocean expects of a sky, filled from ours: chiefly a mip-mapped map of it for reflections
class SkyMap {
  constructor(w) { this.w = w; this.sun = w.sun; this.env = w.env; this.fogColor = w.fogColor; }
  async build() { const w = this.w, b = w.b, M = w.q >= .9 ? 1024 : 512; this.rt = new THREE.WebGLRenderTarget(M, M, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.map = this.rt.texture; const f = SEAPANO.replace(/E0/g, 'F0').replace(/dir2uv/g, 'seaUv').replace(/uv2dir/g, 'seaDir') + SKYFRAG.replace('in vec3 vD;', '').replace('normalize(vD)', 'normalize(seaDir(vU))').replace(/#include <\w+>/g, ''); const m = b.mat(f, { ...w.sky.U, uEnv: { value: 0 }, uDisc: { value: 0 } }); b.pass(this.rt, m); m.dispose(); await b.pace(0); }
  fog() { return { visible: false }; }
  update() { }
  dispose() { this.rt.dispose(); }
}
export class Sea {
  constructor(w) { this.w = w; this.k = new Int32Array(N * 2).fill(1e9); this.s = new Int32Array(N); this.v = new Float32Array(N); this.stamp = 1; this.live = 0; this.water = new Water(this, w); }
  async build(P) {
    const w = this.w, L = w.look, q = w.opts.quality, O = this.O = new Ocean(w.r, w.scene, { quality: q === 'phone' || q === 'low' ? q : 'high', wind: 6.6, dir: .7, swell: .55, chop: 1, seed: 5, fog: false, sky: new SkyMap(w) }); await O.build(f => P(f)); w.scene.environment = w.env;
    const m = O.mesh.material, sub = (a, b) => { if (!m.fragmentShader.includes(a)) console.warn('sea.js: ocean shader changed near', a.slice(0, 40)); m.fragmentShader = m.fragmentShader.replace(a, b); }; sub(SEAHAZE, hazeChunk); Object.assign(m.uniforms, hazeUniforms); Object.assign(O.U, hazeUniforms); O.underM.uniforms.uSun = hazeUniforms.uSun; O.U.uSunC.value.set(...L.sunC).multiplyScalar(3.3); O.U.uMss.value = .040;
    sub('vec3 Lw=vec3(.050,.066,.115)+uSunC*.030;', 'vec3 Lw=vec3(.30,.42,.55)+uSunC*.10;'); sub('vec3(.050,.29,.38)*(.95', 'vec3(.012,.105,.205)*(.95'); sub('vec3(.006,.060,.052)*thn', 'vec3(.016,.150,.130)*thn'); sub('vec3(.012,.060,.062)*tur*.30', 'vec3(.05,.20,.20)*tur*.35'); sub('vec3(.105,.135,.215)*(.55', 'vec3(.40,.47,.56)*(.55'); m.needsUpdate = true;
    if (w.comp) { w.comp.insertPass(O.pass, 1); O.attach(w.comp); } this.over = [...w.overlay, w.airport.lights, w.sky.low]; for (const o of this.over) O.addWet(o); O.setHull(null); this.last = null;
  }
  level(x, z) { const W = this.O.waves; if (W.t !== this.wt) { this.wt = W.t; this.stamp++; } const i = Math.floor(x), j = Math.floor(z), h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 4 & N - 1; if (this.s[h] === this.stamp && this.k[h * 2] === i && this.k[h * 2 + 1] === j) return this.v[h]; this.k[h * 2] = i; this.k[h * 2 + 1] = j; this.s[h] = this.stamp; return this.v[h] = W.height(i + .5, j + .5); }
  start(x, z, heading) { if (this.live <= 0) this.O.place(x, z, heading); this.live = 10; }
  disturb(x, z, r, vol, vx = 0, vz = 0) { this.start(x, z, Math.atan2(vz, vx)); this.O.disturb(x, z, r, vol, vx, vz); }
  foam(x, z, r, a) { this.start(x, z, 0); this.O.foam(x, z, r, a); }
  calm() { this.live = 0; this.O.place(0, 0, 0); }
  float(p, v, w, a, dt, buoy) {
    const h = this.level(p[a], p[a + 2]) - p[a + 1]; if (h < 0) return false; const s = Math.min(1, h * 3 + .1), sp = Math.hypot(v[a], v[a + 1], v[a + 2]), k = Math.exp(-dt * s * (1.6 + sp * .5)); if (sp > 9 && h < sp * dt * 2 && this.live > 0) this.O.foam(p[a], p[a + 2], .8, Math.min(1, sp * .04)); v[a] *= k; v[a + 2] *= k; v[a + 1] = v[a + 1] * k + 9.81 * buoy * s * dt; const q = Math.exp(-dt * 2.5 * s); w[a] *= q; w[a + 1] *= q; w[a + 2] *= q; return true;
  }
  update(cam, t, dt, focus) { const O = this.O, w = this.w; if (w.comp) O.attach(w.comp); const d = this.last === null || t < this.last ? 0 : Math.min(.1, t - this.last); this.last = t; this.live -= d; O.replaying = this.live <= 0; O.update(cam, t, d, focus); }
  dispose() { const w = this.w, O = this.O; if (!O) return; for (const o of w.overlay) w.scene.add(o); w.comp?.removePass(O.pass); O.dispose(); for (const m of [O.mA, O.mB, O.mF, O.copyM, O.underM, O.voidM, O.voidF]) m.dispose(); O.pass.quad.dispose(); }
}
