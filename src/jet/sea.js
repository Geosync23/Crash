// The sea of the ocean map: the ship mode's Ocean under the aircraft mode's sky.
//   what it can be asked: see basin.js, shared with lake.js. Its live patch is stepped by ripples.js from a log, so that a replay
//   shows the same water, and the ship's foam pass, which remembers the last picture, is replaced by one that does not.
import * as THREE from 'three';
import { Ocean } from '../ship/ocean.js';
import { hazeChunk as SEAHAZE, PANO as SEAPANO } from '../ship/sky-sea.js';
import { hazeChunk, hazeUniforms, SKYFRAG } from './sky.js';
import { Basin } from './basin.js';
// foam as it stands in the ripples, broken up a little; no memory of its own, so it can be shown in any order
const FOAM = /* glsl */`precision highp float; in vec2 u; out vec4 o; uniform sampler2D tW, tN; uniform vec2 uCell; void main(){ vec2 n=vec2(textureSize(tW,0)), e=.5/n; vec4 a=texture(tW,u+vec2(e.x,0.)), b=texture(tW,u-vec2(e.x,0.)), c=texture(tW,u+vec2(0.,e.y)), d=texture(tW,u-vec2(0.,e.y)), w=(a+b+c+d)*.25; vec2 z=min(u,1.-u); float k=texture(tN,u*7.).b; o=vec4(vec2(a.x-b.x,c.x-d.x)*uCell*n,w.w*(.62+.76*k)*smoothstep(0.,.05,min(z.x,z.y)),w.x); }`;
// what Ocean expects of a sky, filled from ours: chiefly a mip-mapped map of it for reflections
class SkyMap {
  constructor(w) { this.w = w; this.sun = w.sun; this.env = w.env; this.fogColor = w.fogColor; }
  async build() { const w = this.w, b = w.b, M = w.q >= .9 ? 1024 : 512; this.rt = new THREE.WebGLRenderTarget(M, M, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.map = this.rt.texture; const f = SEAPANO.replace(/E0/g, 'F0').replace(/dir2uv/g, 'seaUv').replace(/uv2dir/g, 'seaDir') + SKYFRAG.replace('in vec3 vD;', '').replace('normalize(vD)', 'normalize(seaDir(vU))').replace(/#include <\w+>/g, ''); const m = b.mat(f, { ...w.sky.U, uEnv: { value: 0 }, uDisc: { value: 0 } }); b.pass(this.rt, m); m.dispose(); await b.pace(0); }
  fog() { return { visible: false }; }
  update() { }
  dispose() { this.rt.dispose(); }
}
export class Sea extends Basin {
  constructor(w) { super(w); this.uv = { h: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, vz: 0 }; }
  async build(P) {
    const w = this.w, L = w.look, q = w.opts.quality, O = this.O = new Ocean(w.r, w.scene, { quality: q === 'phone' || q === 'low' ? q : 'high', wind: 6.6, dir: .7, swell: .55, chop: 1, seed: 5, fog: false, tune: this.size, sky: new SkyMap(w) }); O.patch = this.rip.P; O.advance = d => { O.fdt = d; }; await O.build(f => P(f)); O.mF.fragmentShader = FOAM; w.scene.environment = w.env;
    const m = O.mesh.material, sub = (a, b) => { if (!m.fragmentShader.includes(a)) console.warn('sea.js: ocean shader changed near', a.slice(0, 40)); m.fragmentShader = m.fragmentShader.replace(a, b); }; sub(SEAHAZE, hazeChunk); Object.assign(m.uniforms, hazeUniforms); Object.assign(O.U, hazeUniforms); O.underM.uniforms.uSun = hazeUniforms.uSun; O.U.uSunC.value.set(...L.sunC).multiplyScalar(3.3); O.U.uMss.value = .040;
    sub('vec3 Lw=vec3(.050,.066,.115)+uSunC*.030;', 'vec3 Lw=vec3(.30,.42,.55)+uSunC*.10;'); sub('vec3(.050,.29,.38)*(.95', 'vec3(.012,.105,.205)*(.95'); sub('vec3(.006,.060,.052)*thn', 'vec3(.016,.150,.130)*thn'); sub('vec3(.012,.060,.062)*tur*.30', 'vec3(.05,.20,.20)*tur*.35'); sub('vec3(.105,.135,.215)*(.55', 'vec3(.40,.47,.56)*(.55'); m.needsUpdate = true;
    if (w.comp) { w.comp.insertPass(O.pass, 1); O.attach(w.comp); } this.over = [...w.overlay, w.airport.lights, w.sky.low]; for (const o of this.over) O.addWet(o); O.setHull(null); this.last = null;
  }
  settime(t) { const W = this.O.waves; W.set(t); if (W.t !== this.wt) { this.wt = W.t; this.stamp++; } }
  ambient(x, z) { return this.O.waves.height(x, z); }
  slopes(x, z, out) { const s = this.O.waves.sample(x, z, this.uv); out.h = s.h; out.sx = -s.nx / s.ny; out.sz = -s.nz / s.ny; }
  update(cam, t, dt, focus) { const O = this.O, w = this.w, r = this.rip; if (w.comp) O.attach(w.comp); if (r.live) r.run(t); this.settime(t); this.stamp++; const d = this.last === null || t < this.last ? 0 : Math.min(.1, t - this.last); this.last = t; const e = r.fresh ? Math.max(d, 1e-6) : d; if (r.fresh) { r.upload(O.half); O.tW.needsUpdate = true; } O.old = true; O.update(cam, t, e, focus); }
  dispose() { const w = this.w, O = this.O; if (!O) return; for (const o of w.overlay) w.scene.add(o); w.comp?.removePass(O.pass); O.dispose(); for (const m of [O.mA, O.mB, O.mF, O.copyM, O.underM, O.voidM, O.voidF]) m.dispose(); O.pass.quad.dispose(); }
}
