/* Draws the Highway vehicles: every vehicle has its own mesh, all of them share one set of buffers, so the whole road
   is one draw call for metal, one for glass and light, one for the shadow. The cage bends them on the graphics side.
     const V = F.view(scene, haze, { max, quality })   haze as in the other modes: { hazeChunk, hazeUniforms } or null
     V.set(slot, spec)                     put a vehicle into a slot; null empties it. Trailers get a slot of their own.
                                           A third argument true builds even the far mesh in the background: use it in play
     V.pose(slot, cagePoints, partsOn, panesOn, lights, soot)
         cagePoints  Float32Array(3 n), world metres, same order as spec.cage.p
         partsOn     per part: 1 in place, 0 gone or loose (then draw it with V.free), between: hanging open, 0.01 widest
         panesOn     per pane: 1 whole, 0.5 crazed, 0 gone
         lights      bits: 1 head, 2 brake, 4 left indicator, 8 right indicator, 16 reverse, 32 beacons, 64 tail lamps
         soot        0..1;  the last four may be left out
     V.wheels(slot, i, matrix)             hub matrix of wheel i (Matrix4 or 16 numbers), axle along z; loose wheels too.
                                           Never called for a slot: the wheels follow the cage by themselves
     V.free(slot, partIndex, matrix)       a loose part: matrix places its centre part.c, axes as in the vehicle; null hides
     V.person(slot, seatIndex, matrices)   ten matrices in the order of figure(seat).parts, or null: back in the seat
     V.sync(camera, time)                  once per frame, after all of the above
     await V.ready()                       all meshes for the present view are built
     V.shards(slot, pane, n)               n places { p, r } on a pane, for the glass effects
     V.night 0..1                          strength of light halos and of the pools of light on the road
     V.info                                { slots, near, mid, far, tris, shadowTris }
   Damage is read from the cage itself (links that changed length), so running a replay backwards mends the metal. */
import * as THREE from 'three';
import { build } from './body-parts.js';
import { Mesh as Shape, PEOPLE, WHEELS } from './mesh.js';
import { paintAtlas } from './atlas.js';

const HW = 100, FRAME = 48, WH = 50, CW = 512, BONES = 16, PANES = 8;
const HEAD = /* glsl */`
precision highp sampler2D;
attribute vec4 nrm, tint, meta, aux, ida, idb, stu, cn; attribute vec2 auv;
uniform sampler2D tHot, tCold;
varying vec3 vRest, vTint; varying vec4 vMat; varying vec3 vDm; varying vec2 vAuv; flat varying vec4 vCar;
vec4 hot(int i, int s) { return texelFetch(tHot, ivec2(i, s), 0); }
vec4 cold(int i, int s) { return texelFetch(tCold, ivec2(i, s), 0); }
vec3 rq(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float hs(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float ns(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y), mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 gP, gN; int gSlot; float gDm, gPane;
void bend() {
  int s = int(stu.w * 32767. + .5), bone = int(meta.x + .5), pn = int(meta.y + .5); gSlot = s; gDm = 0.; gPane = 1.; vec3 n = nrm.xyz; bool hide = false;
  vec4 A = vec4(0., 0., 0., 1.), Q = vec4(0., 0., 0., 1.);
  if (bone >= ${WHEELS}) { int i = ${WH} + (bone - ${WHEELS}) * 2; A = hot(i, s); Q = hot(i + 1, s); gP = A.xyz + rq(Q, position); gN = rq(Q, n); hide = A.w < .5; gDm = aux.x; }
  else {
    if (bone > 0) { int i = ${BONES} + (bone - 1) * 2; A = cold(i, s); Q = cold(i + 1, s); hide = A.w < .25; }
    if (A.w > 1.5) { gP = A.xyz + rq(Q, position); gN = rq(Q, n); gDm = max(aux.x, .14); }
    else {
      vec3 w = stu.xyz * 16.; vec4 q0 = hot(int(ida.x + .5), s), q1 = hot(int(ida.y + .5), s), q2 = hot(int(ida.z + .5), s), q3 = hot(int(ida.w + .5), s), q4 = hot(int(idb.x + .5), s), q5 = hot(int(idb.y + .5), s), q6 = hot(int(idb.z + .5), s), q7 = hot(int(idb.w + .5), s);
      vec4 e0 = mix(q0, q1, w.x), e1 = mix(q2, q3, w.x), e2 = mix(q4, q5, w.x), e3 = mix(q6, q7, w.x), f0 = mix(e0, e1, w.y), f1 = mix(e2, e3, w.y);
      vec3 Ju = (f1 - f0).xyz, Jt = mix(e1 - e0, e3 - e2, w.z).xyz, Js = mix(mix(q1 - q0, q3 - q2, w.y), mix(q5 - q4, q7 - q6, w.y), w.z).xyz;
      gP = mix(f0.xyz, f1.xyz, w.z); vec3 c = clamp(w, 0., 1.); gDm = mix(mix(mix(q0.w, q1.w, c.x), mix(q2.w, q3.w, c.x), c.y), mix(mix(q4.w, q5.w, c.x), mix(q6.w, q7.w, c.x), c.y), c.z);
      vec3 cu = cross(Js, Jt); float dt = dot(cu, Ju); gN = normalize(cross(Jt, Ju) * cn.x + cross(Ju, Js) * cn.y + cu * cn.z + n * 1e-6) * (dt < 0. ? -1. : 1.);
      if (A.w < .9) { vec4 b = hot(${FRAME + 1}, s); gP += rq(b, A.xyz + rq(Q, position) - position); gN = rq(b, rq(Q, n)); }
      float d = smoothstep(.05, .8, gDm) * (meta.z > 13.5 && meta.z < 14.5 ? .15 : 1.); gP += gN * aux.y * smoothstep(.06, .6, gDm) * .42;
      gDm = max(gDm, aux.x); d = max(d, aux.x * .75) * (1. - aux.z);
      if (d > .01 && meta.z < 31.) { float r = ns(position * 3.7), k = 1. - abs(ns(position * 7.5) * 2. - 1.); gP += gN * ((r - .56) * .17 + (k - .6) * .055 + (meta.z > 1.5 && meta.z < 8.5 ? .06 : 0.)) * d; }
    }
  }
  if (pn > 0) { gPane = cold(${PANES} + (pn - 1) / 4, s)[(pn - 1) % 4]; if (gPane < .25) hide = true; }
  if (hide) gP = vec3(0., -9999., 0.);
}`;
const FRAG = /* glsl */`
varying vec3 vRest, vTint; varying vec4 vMat; varying vec3 vDm; varying vec2 vAuv; flat varying vec4 vCar;
uniform sampler2D tRough, tSign; uniform float uT, uNight; varying vec3 vWld;
bool bit(float v, float b) { return mod(floor(v / b), 2.) > .5; }
vec2 plane(vec3 p) { return vec2(p.x + p.z * .31, p.y + p.z * .57); }
vec3 bumped(vec3 pos, vec3 n, float h, float k) { vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx); float dt = dot(sx, r1); vec3 g = sign(dt) * (dFdx(h) * r1 + dFdy(h) * r2) * k; return normalize(abs(dt) * n - g); }`;

const tmpM = new THREE.Matrix4(), frustum = new THREE.Frustum(), sphere = new THREE.Sphere();

class Multi extends THREE.Mesh { // many index ranges in one draw call; uses the batched path of the renderer without its matrices
  constructor(g, m, max) { super(g, m); this.isBatchedMesh = true; this._multiDrawInstances = null; this._colorsTexture = null; this.colorTexture = null; this._multiDrawCount = 0; this.main = Multi.list(max); this.frustumCulled = false; this.use(this.main); }
  static list(max) { return { s: new Int32Array(max * 2), c: new Int32Array(max * 2), n: 0 }; }
  use(l) { this._multiDrawStarts = l.s; this._multiDrawCounts = l.c; this._multiDrawCount = l.n; }
}

class Pool { // first fit with merging; sizes are vertices or indices
  constructor(n) { this.size = n; this.free = [[0, n]]; }
  take(n) { for (let i = 0; i < this.free.length; i++) { const f = this.free[i]; if (f[1] >= n) { const o = f[0]; f[0] += n; f[1] -= n; if (!f[1]) this.free.splice(i, 1); return o; } } return -1; }
  give(o, n) { const L = this.free; let i = 0; while (i < L.length && L[i][0] < o) i++; L.splice(i, 0, [o, n]); if (i + 1 < L.length && L[i][0] + L[i][1] === L[i + 1][0]) { L[i][1] += L[i + 1][1]; L.splice(i + 1, 1); } if (i && L[i - 1][0] + L[i - 1][1] === L[i][0]) { L[i - 1][1] += L[i][1]; L.splice(i, 1); } }
}

function roughSheet() { // R crumpled height, G soft noise, B scratches, A cracks; repeats without a seam
  const N = 256, d = new Uint8Array(N * N * 4), h = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); }, L = (a, b, t) => a + (b - a) * t;
  const nz = (x, y, c, s) => { const X = x * c / N, Y = y * c / N, i = Math.floor(X), j = Math.floor(Y), f = t => t * t * (3 - 2 * t), u = f(X - i), v = f(Y - j), g = (a, b) => h((a + c) % c, (b + c) % c, s); return L(L(g(i, j), g(i + 1, j), u), L(g(i, j + 1), g(i + 1, j + 1), u), v); };
  const cell = (x, y, c, s) => { const X = x * c / N, Y = y * c / N, i = Math.floor(X), j = Math.floor(Y); let a = 9, b = 9; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const u = (i + p + c) % c, v = (j + q + c) % c, e = Math.hypot(i + p + h(u, v, s) - X, j + q + h(u, v, s + 5) - Y); if (e < a) { b = a; a = e; } else if (e < b) b = e; } return b - a; };
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) {
    const r = c => 1 - Math.abs(nz(x, y, c, c) * 2 - 1), f = cell(x, y, 7, 3), fold = Math.min(1, f * 1.7); d[o] = 255 * (fold * .34 + r(5) * .36 + r(3) * .3); d[o + 1] = 255 * (nz(x, y, 5, 1) * .5 + nz(x, y, 13, 2) * .3 + nz(x, y, 41, 3) * .2);
    d[o + 2] = 255 * Math.max(0, nz(x + y * .15, y, 4, 9) * .35 + (1 - Math.abs(nz(x * .5, y * 1, 64, 7) * 2 - 1)) * .65); d[o + 3] = 255 * Math.max(1 - cell(x, y, 11, 11) / .07, (1 - cell(x, y, 27, 17) / .09) * .75, 0);
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const QUAL = { high: { near: 16, mid: 150, nearAt: 15, midAt: 78, vn: 210e3, atlas: 1 }, medium: { near: 10, mid: 110, nearAt: 12, midAt: 60, vn: 130e3, atlas: .5 }, low: { near: 5, mid: 70, nearAt: 9, midAt: 42, vn: 70e3, atlas: .5 } };
let sheet = null, signs = null;

export class FleetView {
  constructor(scene, haze, o = {}) {
    const max = this.max = o.max || 320, Q = this.Q = { ...QUAL[o.quality] || QUAL.high, ...o.tune }; this.scene = scene; this.S = new Array(max).fill(null); this.night = 0; this.info = { slots: 0, near: 0, mid: 0, far: 0, tris: 0, shadowTris: 0 }; this.top = 0;
    const nv = Math.ceil(max * 800 + Math.min(max, Q.mid * 1.12) * 3100 + Q.vn), ni = nv * 4; this.vp = new Pool(nv); this.ip = new Pool(ni);
    const g = this.geo = new THREE.BufferGeometry(), at = (k, T, n, norm) => { const a = new THREE.BufferAttribute(new T(nv * n), n, norm); a.setUsage(THREE.DynamicDrawUsage); if (T === Uint8Array || T === Int16Array) a.gpuType = THREE.FloatType; g.setAttribute(k, a); return a; };
    this.A = { pos: at('position', Float32Array, 3), nrm: at('nrm', Int8Array, 4, true), color: at('tint', Uint8Array, 4, true), meta: at('meta', Uint8Array, 4), aux: at('aux', Uint8Array, 4, true), uv: at('auv', Uint16Array, 2, true), stu: at('stu', Int16Array, 4, true), cn: at('cn', Int16Array, 4, true) }; this.ida = at('ida', Uint8Array, 4); this.idb = at('idb', Uint8Array, 4);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(ni), 1)); g.index.setUsage(THREE.DynamicDrawUsage); this.bytes = nv * 56 + ni * 4;
    const tex = (w, h) => { const t = new THREE.DataTexture(new Float32Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }; this.tHot = tex(HW, max); this.tCold = tex(CW, max); this.hot = this.tHot.image.data; this.cold = this.tCold.image.data;
    if (!signs) { signs = new THREE.CanvasTexture(paintAtlas(Q.atlas)); signs.flipY = false; signs.colorSpace = THREE.SRGBColorSpace; signs.anisotropy = 8; } sheet ||= roughSheet();
    const H = haze || {}, U = this.U = { tHot: { value: this.tHot }, tCold: { value: this.tCold }, tRough: { value: sheet }, tSign: { value: signs }, uT: { value: 0 }, uNight: { value: 0 }, uEye: { value: new THREE.Vector3() }, uSnow: o.snow || { value: 0 }, ...(H.hazeUniforms || {}) }; const fog = H.hazeChunk || '';
    const vert = s => { Object.assign(s.uniforms, U); s.vertexShader = '#undef USE_BATCHING\n' + s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD + 'varying vec3 vWld;uniform float uT, uNight;uniform vec3 uEye;').replace('void main() {', 'void main() {\nbend(); vRest = position; vTint = tint.rgb * tint.rgb; vMat = vec4(tint.a, meta.z, meta.w / 255., nrm.w); vDm = vec3(gDm, gPane, aux.x); vAuv = auv; vCar = cold(0, gSlot);').replace('#include <begin_vertex>', 'vec3 transformed = gP; vWld = (modelMatrix * vec4(gP, 1.)).xyz;'); };
    // metal, paint, rubber, cloth
    const solid = this.solid = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .5, metalness: 0, ...(o.material || {}) }); solid.onBeforeCompile = s => {
      vert(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = gN;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + 'uniform float uSnow;\n' + FRAG + fog + '\nvec4 rgh; float bare, wet; int kd;').replace('#include <color_fragment>', /* glsl */`
        kd = int(vMat.y + .5); vec2 pq = plane(vRest); float dm = clamp(vDm.x, 0., 1.), soot = vCar.y, dirt = vCar.z; vec3 c = vTint; rgh = texture2D(tRough, pq * .43); vec4 r2 = texture2D(tRough, pq * 1.9 + .3); bare = 0.; wet = 0.;
        if (kd == 1) { float dm = max(0., dm - vDm.z); float edge = 1. - smoothstep(.02, .2, rgh.r), scr = smoothstep(.74, .98, r2.b * .72 + dm * .28 + edge * .22) * smoothstep(.12, .5, dm), chip = smoothstep(.66, .84, dm * .32 + rgh.g * .5 + edge * .24) * smoothstep(.35, .8, dm); vec3 prim = mix(vec3(.21, .2, .19), vec3(.4, .41, .42), scr); bare = clamp(scr * .8 + chip, 0., 1.); c = mix(c, prim, bare * .85);
          float ru = vMat.w; if (ru > .02) { float q = smoothstep(.1, .5, ru * (1.2 - vRest.y * 1.15) + (r2.g - .5) * 1.1 + (rgh.g - .55) * .9); c = mix(c, mix(vec3(.19, .07, .025), vec3(.33, .13, .045), r2.g), q); wet = q; } }
        else if (kd == 2) { vec4 t = texture2D(tSign, vAuv); c *= t.rgb; bare = smoothstep(.6, .9, dm * .8 + rgh.g * .5); c = mix(c, vec3(.4), bare * .7); }
        else if (kd == 15) { float g = texture2D(tRough, vec2(vRest.x * .35, (vRest.y + vRest.z) * 2.6)).g, h = texture2D(tRough, vec2(vRest.x * 1.1, (vRest.y + vRest.z) * 9.)).g; c *= .55 + g * .55 + h * .4; }
        else if (kd == 12) { c *= .8 + r2.g * .5; }
        else if (kd == 19) { float g = smoothstep(.55, .75, abs(fract(vAuv.y * 5.) - .5) * 2.) * clamp(1.3 - length(vViewPosition) * .012, 0., 1.); c = mix(c, vec3(.3), g); }
        else if (kd == 9) { c *= .82 + .3 * rgh.g; }
        float low = clamp(1.15 - vRest.y * 1.15, 0., 1.), grime = clamp(dirt * (.08 + low * low * .95) * (.3 + rgh.g * 1.1 + r2.g * .35) - .05, 0., .8); if (kd != 14 && kd != 10 && kd != 18 && kd != 16) { c = mix(c, vec3(.15, .125, .095), grime * .8); wet = max(wet, grime); }
        c = mix(c, vec3(.012, .011, .01), clamp(soot * 1.5 - .35 + (rgh.g - .5) * .8, 0., .94) * step(.01, soot)); if (!gl_FrontFacing && kd != 14) c = mix(c, vec3(.05), .72);
        if (kd == 3) c = mix(vec3(.62, .64, .65), vec3(.2, .21, .22), smoothstep(.1, .5, abs(fract(length(vAuv - .5) * 5.) - .5)) * .6); if (kd > 2 && kd < 9) c = mix(c, vec3(.03), smoothstep(.4, .75, dm)); if (kd == 1) c *= mix(.86, 1.12, clamp(dot(normalize(vNormal), normalize(vViewPosition)) * (gl_FrontFacing ? 1. : -1.), 0., 1.)); diffuseColor.rgb = c;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vMat.x, .92, wet * .85); roughnessFactor = mix(roughnessFactor, .42, bare); if (kd == 1) roughnessFactor = clamp(roughnessFactor + clamp(vDm.x, 0., 1.) * .16, .05, 1.); roughnessFactor = mix(roughnessFactor, .95, clamp(vCar.y * 1.4 - .2, 0., 1.));')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kd == 16 ? .97 : kd == 17 ? .72 : kd == 3 ? .5 : bare * .6; metalnessFactor *= (1. - wet * .8) * (1. - clamp(vCar.y * 1.3, 0., .9));')
        .replace('#include <normal_fragment_maps>', /* glsl */`{ float dm = clamp(vDm.x, 0., 1.), D = length(vViewPosition), near = clamp(1.6 - D * .03, 0., 1.); if (kd != 14 && dm > .03) { vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); normal = normalize(mix(normal, fn, smoothstep(.12, .7, dm) * .36)); float h = rgh.r * .07 + texture2D(tRough, plane(vRest) * 1.05 + .17).r * .012; normal = bumped(-vViewPosition, normal, h * smoothstep(.02, .5, dm), near); }
          if (kd == 9) { float h = clamp(abs(fract(vRest.x * 3.6) - .5) * 4. - .5, 0., 1.) * .035; normal = bumped(-vViewPosition, normal, h, clamp(1.4 - D * .02, 0., 1.)); }
          if (kd == 1) { normal = normalize(normal + (rgh.rgb - .5) * .004); } }`)
        .replace('#include <emissivemap_fragment>', /* glsl */`{ float L = vCar.x, ok = (1. - step(.5, vDm.x)) * (1. - step(.4, vCar.y)), blink = step(.5, fract(uT * 1.45 + vCar.w)), e = 0.; vec3 k = vTint; float r = length(vAuv - .5) * 2.;
          if (kd == 3 && bit(L, 1.)) { e = 5. * (1.15 - r * .8); k = vec3(1., .93, .8); } else if (kd == 4) e = bit(L, 2.) ? 4.5 : bit(L, 64.) || bit(L, 1.) ? 1.1 : .0; else if (kd == 5 && bit(L, 4.) || kd == 6 && bit(L, 8.)) e = 4. * blink; else if (kd == 7 && bit(L, 16.)) e = 3.; else if (kd == 8 && bit(L, 32.)) e = 6. * pow(.5 + .5 * sin(uT * 8. + vRest.z * 5.), 4.); else if (kd == 18) { ok = 1. - step(.55, vDm.x); e = .35 + 1.3 * uNight; } totalEmissiveRadiance += k * e * ok; }`)
        .replace('#include <lights_physical_fragment>', `if (uSnow > .01 && kd != 14) { float sy = inverseTransformDirection(normal, viewMatrix).y, sn = smoothstep(.55, .85, sy + .35 * (texture2D(tRough, vRest.xz * .23).r - .5)) * uSnow * step(.55, vRest.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.76, .80, .87), sn * .9); roughnessFactor = mix(roughnessFactor, .9, sn); }\n#include <lights_physical_fragment>\nif (kd == 1 || kd == 11 || kd == 2) material.specularColor = mix(vec3(kd == 11 ? .07 : .062 * (1. - wet * .8)), material.specularColor, bare);`)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vMat.z; reflectedLight.indirectSpecular *= vMat.z; if (kd == 14) { reflectedLight.indirectDiffuse *= .8; reflectedLight.indirectSpecular *= .3; }')
        .replace('#include <opaque_fragment>', (fog ? 'outgoingLight = haze(outgoingLight, vWld);\n' : '') + '#include <opaque_fragment>'); if (fog) s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', ''); };
    solid.customProgramCacheKey = () => 'road-solid' + !!fog;
    // glass and light
    const glass = this.glassM = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, roughness: .05, metalness: 0, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation }); glass.onBeforeCompile = s => {
      vert(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = gN;').replace('vec3 transformed = gP; vWld = (modelMatrix * vec4(gP, 1.)).xyz;', /* glsl */`
        if (meta.z > 31.) { float k = meta.z - 32., L = vCar.x, on = 0.; vec2 q = auv * 2. - 1.; float bl = step(.5, fract(uT * 1.45 + vCar.w));
          if (k > 19.5) { vec4 b = hot(${FRAME + 1}, gSlot); vec3 f = rq(b, vec3(1., 0., 0.)), u = rq(b, vec3(0., 1., 0.)); on = mod(L, 2.) * uNight * smoothstep(.75, .95, u.y) * (1. - step(.5, gDm)) * (1. - step(.4, vCar.y)); f = normalize(vec3(f.x, 0., f.z)); float a = auv.x;
            gP = vec3(gP.x, gP.y - position.y + .05, gP.z) + (f * mix(.15, 17., a) + vec3(-f.z, 0., f.x) * q.y * mix(.9, 4.2, a)) * step(.001, on); vDm.y = on; vRest.xy = vec2(a, q.y); } else {
          if (k < 3.5) on = mod(L, 2.); else if (k < 4.5) on = mod(floor(L / 2.), 2.) > .5 ? 1.3 : max(mod(floor(L / 64.), 2.), mod(L, 2.)) * .45; else if (k < 5.5) on = mod(floor(L / 4.), 2.) * bl; else if (k < 6.5) on = mod(floor(L / 8.), 2.) * bl; else if (k < 7.5) on = mod(floor(L / 16.), 2.); else on = mod(floor(L / 32.), 2.) * pow(.5 + .5 * sin(uT * 8. + position.z * 5.), 4.);
          on *= (1. - step(.5, gDm)) * (1. - step(.4, vCar.y)); vec3 e = uEye - gP; float D = length(e); e /= D; float face = k > 7.5 ? 1. : clamp(dot(e, gN) * 1.3 + .1, 0., 1.); on *= face;
          vec3 rt = normalize(cross(vec3(0., 1., 0.), e)), up = cross(e, rt); gP += e * .12 + (rt * q.x + up * q.y) * tint.a * (1. + uNight * .9) * (1. + D * .009) * step(.001, on); vDm.y = on; vRest.xy = q; } }
        vec3 transformed = gP; vWld = (modelMatrix * vec4(gP, 1.)).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG + fog + '\nfloat ga;').replace('#include <color_fragment>', /* glsl */`
        if (vMat.y > 51.) { if (vDm.y < .001) discard; float a = vRest.x, b = abs(vRest.y), g = smoothstep(0., .12, a) * pow(1. - a, 1.5) * (1. - smoothstep(.35, 1., b)) * (.75 + .5 * exp(-pow((b - .38) * 4., 2.))); gl_FragColor = vec4(vTint * g * vDm.y * .34, 0.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return; }
        if (vMat.y > 31.) { float r = dot(vRest.xy, vRest.xy); if (r > 1. || vDm.y < .001) discard; float g = pow(1. - sqrt(r), 2.6) * .75 + exp(-r * 60.) * 1.6; gl_FragColor = vec4(vTint * g * vDm.y * mix(.3, 1.3, uNight), 0.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return; }
        vec2 b = min(vAuv, 1. - vAuv), fw = fwidth(vAuv); float px = min(b.x / max(fw.x, 1e-5), b.y / max(fw.y, 1e-5)), rim = 1. - smoothstep(.018, .032, min(b.x, b.y)); float cz = vDm.y < .75 ? 1. : smoothstep(.28, .5, vDm.x); vec2 pq = abs(vRest.z) > .5 && abs(normalize(cross(dFdx(vRest), dFdy(vRest))).x) < .5 ? vRest.xy : vRest.zy; vec4 t = texture2D(tRough, pq * 1.1);
        float line = cz * max(t.a, texture2D(tRough, pq * 2.7 + .4).a * .7); diffuseColor.rgb = mix(vec3(.02, .035, .035), vec3(.72, .8, .8), cz * (.12 + line * .88)); ga = mix(vMat.w * .85 + .1, .2 + line * .72, cz); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.008), rim * (1. - cz)); ga = mix(ga, .97, rim); ga = mix(ga, .95, clamp(vCar.y * 1.2, 0., 1.)); ga = mix(ga, .75, vCar.z * .18 * t.g);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.04, .3, cz * .8);').replace('#include <normal_fragment_maps>', 'if (cz > .5) normal = normalize(normal + (texture2D(tRough, pq * 2.3).rgb - .5) * .5);')
        .replace('#include <opaque_fragment>', `outgoingLight = totalDiffuse * ga + totalSpecular * 1.35 + totalEmissiveRadiance; float fr = pow(1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), 5.); ga = clamp(ga + fr * .6, 0., 1.);\n${fog ? 'outgoingLight = mix(outgoingLight, haze(outgoingLight, vWld), ga);' : ''}\ngl_FragColor = vec4(outgoingLight, ga);`); if (fog) s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', ''); };
    glass.customProgramCacheKey = () => 'road-glass' + !!fog;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); depth.onBeforeCompile = s => vert(s); depth.customProgramCacheKey = () => 'road-depth';
    const A = this.mesh = new Multi(g, solid, max), B = this.glass = new Multi(g, glass, max); A.castShadow = A.receiveShadow = true; A.customDepthMaterial = depth; B.renderOrder = 3; this.sh = Multi.list(max); A.onBeforeShadow = () => A.use(this.sh); A.onBeforeRender = () => A.use(A.main); A.name = 'road-metal'; B.name = 'road-glass'; scene.add(A, B);
    this.M = new Shape(4000); this.G = new Shape(400); this.jobs = new Map(); this.jid = 0; this.done = []; this.wait = []; this.order = []; this.coldDirty = new Uint8Array(max); this.coldSpan = new Uint16Array(max * 2); this.hotDirty = new Uint8Array(max); this.anyCold = this.anyHot = false; this.clock = 0; this.startWorkers(o.workers ?? 2);
  }
  startWorkers(n) {
    this.W = []; this.queue = []; if (typeof Worker === 'undefined' || !n) return;
    for (let i = 0; i < n; i++) try { const w = new Worker(new URL('./mesh-worker.js', import.meta.url), { type: 'module' }); w.busy = 1; w.onmessage = e => { w.busy = 0; if (!e.data.ready) { this.done.push(e.data); } this.pump(); this.settle(); }; w.onerror = () => { const k = this.W.indexOf(w); if (k >= 0) this.W.splice(k, 1); w.terminate(); if (w.job) this.queue.push(w.job); this.settle(); }; this.W.push(w); } catch { break; }
  }
  pump() { for (const w of this.W) { if (w.busy) continue; const j = this.queue.shift(); if (!j) return; w.busy = 1; w.job = j; w.postMessage({ job: j.id, spec: j.s.plain, level: j.q, slot: j.s.slot }); } }
  settle() { if (!this.wait.length) return; this.collect(1e9); if (!this.jobs.size) { const w = this.wait; this.wait = []; for (const f of w) f(); } }
  ready() { return new Promise(f => { this.wait.push(f); this.settle(); this.pump(); }); }

  set(slot, spec, soon = false) {
    const old = this.S[slot]; if (old) { for (const l of old.lod) if (l) this.release(l); for (const [id, j] of this.jobs) if (j.s === old) this.jobs.delete(id); this.queue = this.queue.filter(j => j.s !== old); this.S[slot] = null; } if (!spec) return;
    const C = spec.cage, n = C.m.length, links = C.links, k = links.length / 2, L0 = new Float32Array(k), p = C.p, c = [0, 0, 0]; for (let i = 0; i < k; i++) { const a = links[i * 2] * 3, b = links[i * 2 + 1] * 3; L0[i] = 1 / Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) c[j] += p[i * 3 + j] / n; const wx = new Float32Array(n), wz = new Float32Array(n); let sx = 0, sz = 0, xz = 0; for (let i = 0; i < n; i++) { const x = p[i * 3] - c[0], z = p[i * 3 + 2]; sx += x * x; sz += z * z; xz += x * (p[i * 3 + 1] - c[1]); } for (let i = 0; i < n; i++) { wx[i] = (p[i * 3] - c[0]) / sx; wz[i] = p[i * 3 + 2] / sz; }
    const s = this.S[slot] = { slot, spec, n, k, L0, c, wx, wz, skew: xz / sx, lod: [null, null, null], want: [0, 0, 0], seen: 0, center: new Float32Array(3), rad: Math.hypot(spec.L, spec.H, spec.W) / 2 + .3, reach: 0, on: new Float32Array(spec.parts.length).fill(1), pn: new Float32Array(spec.panes.length).fill(1), free: new Map(), wheelsSet: false, lights: -1, soot: -1, people: [], q: [0, 0, 0, 1], o: [0, 0, 0], dmg: 0, bent: new Float32Array(n), plain: { look: spec.look, cage: { p: C.p, cells: C.cells, m: C.m }, seats: spec.seats, wheels: spec.wheels, panes: spec.panes.map(() => 0), lamps: spec.lamps } }; let a = 0; for (const e of spec.seats) s.people.push(e.who && a < 11 ? a++ : -1);
    const o = slot * CW * 4, D = this.cold; for (let i = 0; i < CW; i++) { D[o + i * 4] = D[o + i * 4 + 1] = D[o + i * 4 + 2] = 0; D[o + i * 4 + 3] = 1; } for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) D[o + (PANES + i) * 4 + j] = 1; D[o + 2] = spec.look.dirt || 0; D[o + 3] = (spec.id * .37) % 1; this.touch(slot);
    if (soon) this.ask(s, 0); else { build(s.plain, 0, this.M, this.G); this.store(s, 0, this.M.take(C, slot), this.G.take(C, slot)); } this.pose(slot, C.p); this.top = Math.max(this.top, slot + 1);
  }
  /* columns a to b of its row have changed */
  touch(slot, a = 0, b = CW) { const L = this.coldSpan, o = slot * 2; if (!this.coldDirty[slot]) { L[o] = a; L[o + 1] = b; this.coldDirty[slot] = 1; } else { if (a < L[o]) L[o] = a; if (b > L[o + 1]) L[o + 1] = b; } this.anyCold = true; }
  release(l) { this.vp.give(l.v, l.nv); this.ip.give(l.i, l.ni); }
  store(s, q, a, b) {
    const nv = a.n + b.n, ni = a.ni + b.ni; let v = this.vp.take(nv), i = v < 0 ? -1 : this.ip.take(ni); if (v >= 0 && i < 0) { this.vp.give(v, nv); v = -1; }
    if (v < 0) { if (!this.evict(q, s)) return false; return this.store(s, q, a, b); }
    let o = v; for (const m of [a, b]) { for (const k in this.A) { const t = this.A[k]; t.array.set(m[k], o * t.itemSize); } const A = this.ida.array, B = this.idb.array, d = m.ids; for (let j = 0, e = o * 4; j < m.n * 8; j += 8, e += 4) { A[e] = d[j]; A[e + 1] = d[j + 1]; A[e + 2] = d[j + 2]; A[e + 3] = d[j + 3]; B[e] = d[j + 4]; B[e + 1] = d[j + 5]; B[e + 2] = d[j + 6]; B[e + 3] = d[j + 7]; } o += m.n; }
    const I = this.geo.index.array; for (let j = 0; j < a.ni; j++) I[i + j] = a.index[j] + v; for (let j = 0; j < b.ni; j++) I[i + a.ni + j] = b.index[j] + v + a.n;
    for (const k in this.geo.attributes) { const t = this.geo.attributes[k]; t.addUpdateRange(v * t.itemSize, nv * t.itemSize); t.needsUpdate = true; } this.geo.index.addUpdateRange(i, ni); this.geo.index.needsUpdate = true;
    if (s.lod[q]) this.release(s.lod[q]); s.lod[q] = { v, nv, i, ni, a: a.ni, b: b.ni, used: this.clock }; return true;
  }
  evict(q, keep) { // the finer mesh that was not shown for the longest time goes first
    let best = null, bq = 0; for (const s of this.S) if (s && s !== keep) for (const l of [2, 1]) if (s.lod[l] && s.lod[l].used < this.clock - 1 && (!best || s.lod[l].used < best.lod[bq].used)) { best = s; bq = l; } if (!best) return false; this.release(best.lod[bq]); best.lod[bq] = null; return true;
  }
  ask(s, q) { if (s.want[q]) return; s.want[q] = 1; const j = { id: ++this.jid, s, q }; this.jobs.set(j.id, j); if (q) this.queue.push(j); else this.queue.unshift(j); /* a vehicle without any mesh comes first */ }
  collect(ms) {
    const t = performance.now(); let n = 0; while (this.done.length && (n++ < 1 || performance.now() - t < ms)) { const r = this.done.shift(), j = this.jobs.get(r.job); if (!j) continue; this.jobs.delete(r.job); j.s.want[j.q] = 0; if (!this.store(j.s, j.q, r.solid, r.glass)) j.s.want[j.q] = 0; }
    if (!this.W.length) while (this.queue.length && performance.now() - t < ms) { const j = this.queue.shift(); this.jobs.delete(j.id); j.s.want[j.q] = 0; build(j.s.plain, j.q, this.M, this.G); this.store(j.s, j.q, this.M.take(j.s.spec.cage, j.s.slot), this.G.take(j.s.spec.cage, j.s.slot)); }
  }

  pose(slot, P, on, panes, lights, soot) {
    const s = this.S[slot]; if (!s) return; const { n, k, L0, bent, c } = s, C = s.spec.cage, K = C.links, D = this.hot, o = slot * HW * 4; bent.fill(0); let worst = 0;
    for (let i = 0, j = 0; i < k; i++, j += 2) { const a = K[j] * 3, b = K[j + 1] * 3, x = P[a] - P[b], y = P[a + 1] - P[b + 1], z = P[a + 2] - P[b + 2], r = Math.sqrt(x * x + y * y + z * z) * L0[i] - 1, e = r < 0 ? -r : r * .8; if (e > .02) { const A = K[j], B = K[j + 1]; if (e > bent[A]) bent[A] = e; if (e > bent[B]) bent[B] = e; } }
    let cx = 0, cy = 0, cz = 0, xx = 0, xy = 0, xz = 0, zx = 0, zy = 0, zz = 0; const { wx, wz } = s;
    for (let i = 0, a = 0, d = o; i < n; i++, a += 3, d += 4) { const x = P[a], y = P[a + 1], z = P[a + 2], u = wx[i], v = wz[i]; let e = (bent[i] - .02) * 3.1; e = e < 0 ? 0 : e > 1 ? 1 : e; if (e > worst) worst = e; D[d] = x; D[d + 1] = y; D[d + 2] = z; D[d + 3] = e; cx += x; cy += y; cz += z; xx += x * u; xy += y * u; xz += z * u; zx += x * v; zy += y * v; zz += z * v; }
    cx /= n; cy /= n; cz /= n; s.center[0] = cx; s.center[1] = cy; s.center[2] = cz; s.dmg = worst;
    // turning frame of the whole body: right from z, then up, then forward
    let l = 1 / (Math.sqrt(zx * zx + zy * zy + zz * zz) || 1); zx *= l; zy *= l; zz *= l; let ux = zy * xz - zz * xy, uy = zz * xx - zx * xz, uz = zx * xy - zy * xx; l = 1 / (Math.sqrt(ux * ux + uy * uy + uz * uz) || 1); ux *= l; uy *= l; uz *= l; xx = uy * zz - uz * zy; xy = uz * zx - ux * zz; xz = ux * zy - uy * zx;
    if (s.skew) { const t = Math.atan(s.skew), a = Math.cos(t), b = Math.sin(t), x0 = xx, y0 = xy, z0 = xz; xx = x0 * a - ux * b; xy = y0 * a - uy * b; xz = z0 * a - uz * b; ux = ux * a + x0 * b; uy = uy * a + y0 * b; uz = uz * a + z0 * b; }
    const Q = quat(xx, xy, xz, ux, uy, uz, zx, zy, zz, s.q), O = s.o; O[0] = cx - xx * c[0] - ux * c[1] - zx * c[2]; O[1] = cy - xy * c[0] - uy * c[1] - zy * c[2]; O[2] = cz - xz * c[0] - uz * c[1] - zz * c[2]; const f = o + FRAME * 4; D[f] = O[0]; D[f + 1] = O[1]; D[f + 2] = O[2]; D[f + 3] = 1; D[f + 4] = Q[0]; D[f + 5] = Q[1]; D[f + 6] = Q[2]; D[f + 7] = Q[3];
    if (!s.wheelsSet) { const W = s.spec.wheels; for (let i = 0; i < W.length; i++) { const w = W[i], d = o + (WH + i * 2) * 4; D[d] = O[0] + xx * w.x + ux * w.r + zx * w.z; D[d + 1] = O[1] + xy * w.x + uy * w.r + zy * w.z; D[d + 2] = O[2] + xz * w.x + uz * w.r + zz * w.z; D[d + 3] = 1; D[d + 4] = Q[0]; D[d + 5] = Q[1]; D[d + 6] = Q[2]; D[d + 7] = Q[3]; } }
    this.anyHot = true; this.hotDirty[slot] = 1;
    if (on) { const U = s.on, m = U.length; for (let i = 0; i < m; i++) { const v = +on[i]; if (v !== U[i]) { U[i] = v; if (v > 0) { if (s.free.delete(i)) this.measure(s); } this.hang(s, i, v); } } }
    if (panes) { const U = s.pn, d = slot * CW * 4 + PANES * 4; for (let i = 0; i < U.length && i < 32; i++) if (panes[i] !== U[i]) { U[i] = panes[i]; this.cold[d + i] = +panes[i]; this.touch(slot, PANES, PANES + 8); } }
    if (lights != null && lights !== s.lights) { s.lights = lights; this.cold[slot * CW * 4] = lights; this.touch(slot, 0, 1); } if (soot != null && soot !== s.soot) { s.soot = soot; this.cold[slot * CW * 4 + 1] = soot; this.touch(slot, 0, 1); }
  }
  /* a part that hangs: turned about its hinge while it still rides on the cage */
  hang(s, i, v) {
    const d = (s.slot * CW + BONES + i * 2) * 4, D = this.cold, p = s.spec.parts[i]; this.touch(s.slot, BONES + i * 2, BONES + i * 2 + 2); if (p.wheel != null) { this.hot[(s.slot * HW + WH + p.wheel * 2) * 4 + 3] = v > 0 || s.wheelsSet ? 1 : 0; return; }
    if (v >= .995) { D[d] = D[d + 1] = D[d + 2] = 0; D[d + 3] = 1; D[d + 4] = D[d + 5] = D[d + 6] = 0; D[d + 7] = 1; return; } if (v <= 0) { if (!s.free.has(i)) D[d + 3] = 0; return; }
    const w = 1 - v, n = p.name, sd = p.c[2] < 0 ? -1 : 1; let h, ax, a; if (/door|Door/.test(n) && !/Rear door$|Shutter/.test(n)) { const back = p.h[0] < .08 || /rear door$/i.test(n) && Math.abs(p.c[0]) > s.spec.L * .4; h = back ? [p.c[0], 0, p.c[2] + sd * p.h[2]] : [p.c[0] + p.h[0], 0, p.c[2]]; ax = 1; a = (back ? 1.9 : 1.15) * w * (back ? sd : -sd) * (back ? 1 : -1) * -1; if (!back) a = -sd * 1.15 * w * -1; } else if (/Bonnet/.test(n)) { h = [p.c[0] - p.h[0], p.c[1] + p.h[1], 0]; ax = 2; a = 1.05 * w; } else if (/lid|Tailgate|Rear door|Shutter|board|Tail/.test(n)) { const down = /board|Shutter/.test(n) || s.spec.look.rear === 'bed'; h = down ? [p.c[0], p.c[1] - p.h[1], 0] : [p.c[0] + p.h[0], p.c[1] + p.h[1], 0]; ax = 2; a = down ? 1.6 * w : -1.1 * w; } else { h = [p.c[0], p.c[1] + p.h[1], p.c[2] + p.h[2]]; ax = 0; a = .5 * w; }
    const q = [0, 0, 0, Math.cos(a / 2)]; q[ax] = Math.sin(a / 2); const r = turn(q, h); D[d] = h[0] - r[0]; D[d + 1] = h[1] - r[1]; D[d + 2] = h[2] - r[2]; D[d + 3] = .5; D.set(q, d + 4);
  }
  wheels(slot, i, m) { const s = this.S[slot]; if (!s || i >= 24) return; const e = m && (m.elements || m), d = (slot * HW + WH + i * 2) * 4, D = this.hot; if (!e) { if (D[d + 3]) { D[d + 3] = 0; this.anyHot = true; this.hotDirty[slot] = 1; } return; } if (!s.wheelsSet) s.wheelsSet = true; D[d] = e[12]; D[d + 1] = e[13]; D[d + 2] = e[14]; D[d + 3] = 1; quat(e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10], Q4); D[d + 4] = Q4[0]; D[d + 5] = Q4[1]; D[d + 6] = Q4[2]; D[d + 7] = Q4[3]; this.anyHot = true; this.hotDirty[slot] = 1; const x = e[12] - s.center[0], z = e[14] - s.center[2], r = Math.sqrt(x * x + z * z) + 1; if (r > s.reach && r > s.rad) s.reach = r; }
  free(slot, i, m) {
    const s = this.S[slot]; if (!s) return; const p = s.spec.parts[i]; if (!p) return; if (p.wheel != null) return this.wheels(slot, p.wheel, m); const d = (slot * CW + BONES + i * 2) * 4, D = this.cold; this.touch(slot, BONES + i * 2, BONES + i * 2 + 2); if (!m) { s.free.delete(i); D[d + 3] = 0; return; }
    this.rigid(D, d, m, p.c); const e = m.elements || m, r = Math.hypot(e[12] - s.center[0], e[13] - s.center[1], e[14] - s.center[2]) + Math.hypot(...p.h); s.free.set(i, r); if (r > s.reach) s.reach = r;
  }
  rigid(D, d, m, c) { const e = m.elements || m; quat(e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10], Q4); const r = turn(Q4, c); D[d] = e[12] - r[0]; D[d + 1] = e[13] - r[1]; D[d + 2] = e[14] - r[2]; D[d + 3] = 2; D[d + 4] = Q4[0]; D[d + 5] = Q4[1]; D[d + 6] = Q4[2]; D[d + 7] = Q4[3]; }
  measure(s) { s.reach = 0; for (const r of s.free.values()) s.reach = Math.max(s.reach, r); }
  person(slot, seat, L) {
    const s = this.S[slot]; if (!s) return; const k = s.people[seat]; if (k == null || k < 0) return; const D = this.cold, d = (slot * CW + BONES + (PEOPLE - 1 + k * 10) * 2) * 4; this.touch(slot, BONES + (PEOPLE - 1 + k * 10) * 2, BONES + (PEOPLE + 9 + k * 10) * 2); if (!L) { for (let i = 0; i < 10; i++) { const o = d + i * 8; D[o] = D[o + 1] = D[o + 2] = 0; D[o + 3] = 1; } return; }
    s.fig ||= {}; const F = s.fig[seat] ||= FIG(s.spec.seats[seat]).parts; for (let i = 0; i < 10; i++) this.rigid(D, d + i * 8, L[i], F[i].c); const e = L[0].elements || L[0]; s.reach = Math.max(s.reach, Math.hypot(e[12] - s.center[0], e[13] - s.center[1], e[14] - s.center[2]) + 1.2);
  }
  shards(slot, pane, n = 24) { // places on a pane for the glass effects, in world coordinates
    const s = this.S[slot]; if (!s) return []; const p = s.spec.panes[pane], out = [], a = Math.hypot(...p.u), b = Math.hypot(...p.v), r = Math.sqrt(a * b * 4 / n) * .6; s.b ||= {}; for (let i = 0; i < n; i++) { const u = ((i * .618034) % 1) * 2 - 1, v = ((i + .5) / n) * 2 - 1, q = [0, 1, 2].map(k => p.c[k] + p.u[k] * u + p.v[k] * v), w = turn(s.q, q); out.push({ p: [w[0] + s.o[0], w[1] + s.o[1], w[2] + s.o[2]], r: r * (.6 + .8 * ((i * .37) % 1)) }); } return out;
  }

  sync(camera, time) {
    this.clock++; this.U.uT.value = time ?? performance.now() / 1000; this.U.uNight.value = this.night; const cp = this.U.uEye.value.setFromMatrixPosition(camera.matrixWorld), Q = this.Q, I = this.info;
    tmpM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(tmpM); const zoom = camera.projectionMatrix.elements[5] / 1.9, L = this.order; L.length = 0; let slots = 0;
    for (let i = 0; i < this.top; i++) { const s = this.S[i]; if (!s) continue; slots++; const c = s.center, dx = c[0] - cp.x, dy = c[1] - cp.y, dz = c[2] - cp.z; s.d = Math.max(0, Math.sqrt(dx * dx + dy * dy + dz * dz) - s.spec.L * .42) / zoom; sphere.center.set(c[0], c[1], c[2]); sphere.radius = Math.max(s.rad, s.reach); s.vis = frustum.intersectsSphere(sphere); L.push(s); }
    L.sort((a, b) => a.d - b.d); const A = this.mesh.main, B = this.glass.main, H = this.sh; A.n = B.n = H.n = 0; const kq = this.near_ ?? 1; /* graphics settings: vehicles in full from nearer by */ let near = 0, mid = 0, far = 0, tris = 0, sh = 0, asked = 0;
    for (const s of L) {
      let q = s.d < Q.nearAt * kq && near < Q.near * kq ? 2 : s.d < Q.midAt * kq && near + mid < Q.mid * kq ? 1 : 0; if (s.vis) { if (q === 2) near++; else if (q === 1) mid++; else far++; } else if (q === 2) q = 1; const ahead = s.vis || s.d < 25;
      if (ahead) for (let k = q; k > 0; k--) if (!s.lod[k] && asked < 40) { this.ask(s, k); asked++; } while (q > 0 && !s.lod[q]) q--; for (let k = 1; k <= q; k++) if (s.lod[k]) s.lod[k].used = this.clock;
      const l = s.lod[q]; if (!l) continue; if (s.vis) { A.s[A.n] = l.i * 4; A.c[A.n++] = l.a; s.g = l; tris += (l.a + l.b) / 3; }
      if (s.d < (Q.shadow || 90)) { const m = s.d < (Q.shadowFine ?? 24) && s.lod[1] || s.lod[0]; if (m) { H.s[H.n] = m.i * 4; H.c[H.n++] = m.a; sh += m.a / 3; } }
    }
    for (let i = L.length - 1; i >= 0; i--) { const s = L[i]; if (s.vis && s.g && s.g.b) { B.s[B.n] = (s.g.i + s.g.a) * 4; B.c[B.n++] = s.g.b; } } this.mesh.use(A); this.glass.use(B); this.mesh.visible = A.n + H.n > 0; this.glass.visible = B.n > 0;
    if (this.W.length) this.pump(); this.collect(this.budget ?? 1.5);
    if (this.anyHot) { this.rows(this.tHot, this.hotDirty, HW, this.hotOnce, () => 0, i => { const s = this.S[i]; return s ? WH + Math.min(25, s.spec.wheels.length) * 2 : HW; }); this.hotOnce = true; this.anyHot = false; }
    if (this.anyCold) { this.rows(this.tCold, this.coldDirty, CW, this.coldOnce, i => this.coldSpan[i * 2], i => this.coldSpan[i * 2 + 1]); this.coldOnce = true; this.anyCold = false; }
    I.slots = slots; I.near = near; I.mid = mid; I.far = far; I.tris = tris | 0; I.shadowTris = sh | 0;
  }
  /* only the rows of vehicles that changed, and of those only the part in use, go to the graphics chip, one range for each because three.js wants it so; all of them when most did */
  rows(t, dirty, w, some, from, to) { t.clearUpdateRanges(); let n = 0; for (let i = 0; i < this.top; i++) n += dirty[i]; const all = !some || n > this.max * (w === CW ? .9 : .6); if (!all) for (let i = 0; i < this.top; i++) if (dirty[i]) { const a = from(i); t.addUpdateRange((i * w + a) * 4, (to(i) - a) * 4); } dirty.fill(0); if (all || n) t.needsUpdate = true; }
  /* lamps alone, for a vehicle that otherwise lies still */
  lamps(slot, l) { const s = this.S[slot]; if (!s || s.lights === l) return; s.lights = l; this.cold[slot * CW * 4] = l; this.touch(slot, 0, 1); }
  dispose() { for (const w of this.W) w.terminate(); this.mesh.removeFromParent(); this.glass.removeFromParent(); this.geo.dispose(); this.solid.dispose(); this.glassM.dispose(); this.mesh.customDepthMaterial.dispose(); this.tHot.dispose(); this.tCold.dispose(); }
}
import { figure as FIG } from './figures.js';
const Q4 = [0, 0, 0, 1], turn = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
function quat(a, b, c, d, e, f, g, h, i, o) { // columns x, y, z of a turning matrix
  const t = a + e + i; let x, y, z, w; if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (f - h) / s; y = (g - c) / s; z = (b - d) / s; } else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; w = (f - h) / s; x = s / 4; y = (d + b) / s; z = (g + c) / s; } else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; w = (g - c) / s; x = (d + b) / s; y = s / 4; z = (h + f) / s; } else { const s = Math.sqrt(1 + i - a - e) * 2; w = (b - d) / s; x = (g + c) / s; y = (h + f) / s; z = s / 4; }
  const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1); o[0] = x * l; o[1] = y * l; o[2] = z * l; o[3] = w * l; return o;
}
