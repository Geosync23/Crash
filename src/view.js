// Renderer, stage, GPU-side soft-body skinning and per-car visuals.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Geo } from './geo.js';

const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.1)*.28+vn(p*4.3)*.17;}
float ridge(vec3 p){return 1.-abs(vn(p)*2.-1.);}`;

// ---- materials -------------------------------------------------------------
const VERT_DECL = `
attribute vec3 color3;attribute vec4 pbr;attribute vec3 ids;
varying vec3 vC,vRest;varying vec4 vPbr;varying float vLamp,vDmg,vPane;
#ifdef SKIN
attribute float cell;attribute vec3 stu;
uniform sampler2D tCells,tNodes;uniform float uAtt[40];uniform float uPane[32];
vec4 nodeAt(float i){int k=int(i+.5);return texelFetch(tNodes,ivec2(k&31,k>>5),0);}
#endif
${NOISE}`;
const VERT_MAIN = `
vC=color3;vPbr=pbr;vRest=position;vLamp=ids.z;vDmg=0.;vPane=0.;
vec3 sP=position,sN=normal;
#ifdef SKIN
{int c=int(cell+.5);vec4 a=texelFetch(tCells,ivec2(0,c),0),b=texelFetch(tCells,ivec2(1,c),0);
vec4 q0=nodeAt(a.x),q1=nodeAt(a.y),q2=nodeAt(a.z),q3=nodeAt(a.w),q4=nodeAt(b.x),q5=nodeAt(b.y),q6=nodeAt(b.z),q7=nodeAt(b.w);
vec3 s=stu;vec4 e0=mix(q0,q1,s.x),e1=mix(q2,q3,s.x),e2=mix(q4,q5,s.x),e3=mix(q6,q7,s.x),f0=mix(e0,e1,s.y),f1=mix(e2,e3,s.y),P=mix(f0,f1,s.z);
vec3 Ju=(f1-f0).xyz,Jt=mix(e1-e0,e3-e2,s.z).xyz,Js=mix(mix(q1-q0,q3-q2,s.y),mix(q5-q4,q7-q6,s.y),s.z).xyz;
vec3 cu=cross(Js,Jt);float det=dot(cu,Ju);
sN=normalize(cross(Jt,Ju)*normal.x+cross(Ju,Js)*normal.y+cu*normal.z)*(det<0.?-1.:1.);
vDmg=clamp(P.w,0.,1.);sP=P.xyz;
float d=smoothstep(.04,.75,vDmg)*(pbr.w>.5?1.:.45);
sP+=sN*((vn(position*7.)-.55)*.075+(ridge(position*13.)-.6)*.03)*d;
int at=int(ids.x+.5),pn=int(ids.y+.5);
if(at>0&&uAtt[at]<.5)sP=vec3(0.,-90.,0.);
if(pn>0){vPane=uPane[pn];if(vPane>1.5)sP=vec3(0.,-90.,0.);}}
#endif
`;
const FRAG_DECL = `
varying vec3 vC,vRest;varying vec4 vPbr;varying float vLamp,vDmg,vPane;uniform vec3 uPaint;uniform vec3 uLamp;uniform float uSoot;
${NOISE}
vec2 vor(vec2 x){vec2 n=floor(x),f=fract(x);float a=8.,b=8.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j);float h=h31(vec3(n+g,3.1)),k=h31(vec3(n+g,9.7));vec2 r=g+vec2(h,k)-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return vec2(sqrt(a),sqrt(b));}`;

export function carMaterial(o = {}, uni = {}) {
  const m = o.glass
    ? new THREE.MeshPhysicalMaterial({ transparent: true, opacity: .3, roughness: .03, metalness: 0, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6, specularIntensity: 1 })
    : new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1 });
  const U = { uPaint: { value: new THREE.Color('#888') }, uLamp: { value: new THREE.Vector3(1, .35, .25) }, uSoot: { value: 0 }, ...uni }; m.userData.U = U; if (o.skin) m.defines = { ...m.defines, SKIN: '' }; if (o.glass) m.defines = { ...m.defines, GLASS: '' };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_DECL).replace('void main() {', 'void main() {\n' + VERT_MAIN)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=sN;').replace('#include <begin_vertex>', 'vec3 transformed=sP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_DECL)
      .replace('#include <color_fragment>', `
float bare=0.,dn=0.;vec3 base=vC;
#ifndef GLASS
if(vPbr.w>.5){base=uPaint;float fl=h31(floor(vRest*900.));base*=.93+.14*fl;
 dn=fbm(vRest*vec3(9.,14.,9.));float sc=ridge(vRest*vec3(5.,38.,22.)+dn*3.);
 float ex=smoothstep(.72,1.02,vDmg*1.15+dn*.5+sc*.22-.28);float pr=smoothstep(.55,.8,vDmg*1.1+dn*.5+sc*.2-.24);
 base=mix(base,vec3(.32,.31,.3),pr*.85);base=mix(base,vec3(.56,.57,.58),ex);bare=ex;}
base=mix(base,vec3(.012),uSoot*smoothstep(.25,.75,fbm(vRest*3.)+uSoot*.4));
diffuseColor.rgb=base;
#else
diffuseColor.rgb=vC;diffuseColor.a=vLamp>1.5?.72:.2;
if(vLamp<.5&&vC.r>.9)diffuseColor.rgb=vec3(.045,.075,.07);
if(vPane>.5){vec3 q=vRest;vec2 uv=abs(q.z)>.55&&abs(vRest.x)<1.9?q.xy:q.zy*vec2(1.,1.3);vec2 a=vor(uv*15.),b=vor(uv*38.+3.);float l=max(1.-smoothstep(.0,.07,a.y-a.x),.75*(1.-smoothstep(.0,.09,b.y-b.x)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.9,.9),l*.9+.1);diffuseColor.a=max(diffuseColor.a,l*.85+.16);}
#endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vPbr.x+(vPbr.w>.5?vDmg*.22:vDmg*.1),.38,bare);roughnessFactor=mix(roughnessFactor,.95,uSoot*.8);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(vPbr.y,1.,bare)*(1.-uSoot*.8);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifndef GLASS
{float amp=smoothstep(.03,.6,vDmg);if(amp>.001){vec3 r=vRest*11.;float hh=(ridge(r)*.6+vn(r*2.7)*.3+ridge(r*.55+4.)*.8)*amp*.05;vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 R1=cross(sy,normal),R2=cross(normal,sx);float dt=dot(sx,R1)*(gl_FrontFacing?1.:-1.);vec3 gr=sign(dt)*(dFdx(hh)*R1+dFdy(hh)*R2);vec3 nn=normalize(abs(dt)*normal-gr);normal=normalize(mix(normal,nn,.8));}}
#endif`)
      .replace('#include <clearcoat_normal_fragment_maps>', '#ifdef USE_CLEARCOAT\nclearcoatNormal=normal;\n#endif')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifndef GLASS\nmaterial.clearcoat*=vPbr.z*(1.-bare)*(1.-uSoot)*(1.-smoothstep(.4,1.,vDmg)*.6);\n#endif')
      .replace('#include <opaque_fragment>', 'outgoingLight=min(outgoingLight,vec3(9.));\n#include <opaque_fragment>')
      .replace('#include <emissivemap_fragment>', `
#ifndef GLASS
if(vLamp>.5&&vLamp<1.5)totalEmissiveRadiance+=vec3(1.,.96,.88)*7.*uLamp.x*(1.-smoothstep(.45,.6,vDmg));
else if(vLamp>1.5&&vLamp<2.5)totalEmissiveRadiance+=vec3(1.,.02,.015)*5.*uLamp.y*(1.-smoothstep(.45,.6,vDmg));
else if(vLamp>2.5)totalEmissiveRadiance+=vC*3.*uLamp.z;
#endif`);
  };
  m.customProgramCacheKey = () => 'car' + (o.skin ? 1 : 0) + (o.glass ? 1 : 0);
  return m;
}
function depthMaterial(uni) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.defines = { ...m.defines, SKIN: '' };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, uni); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_DECL).replace('void main() {', 'void main() {\n' + VERT_MAIN).replace('#include <begin_vertex>', 'vec3 transformed=sP;'); };
  m.customProgramCacheKey = () => 'cardepth'; return m;
}
function bufferFrom(b) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.stu ? b.nor : b.N, 3)); g.setAttribute('color3', new THREE.BufferAttribute(b.C, 3)); g.setAttribute('pbr', new THREE.BufferAttribute(b.M, 4)); g.setAttribute('ids', new THREE.BufferAttribute(b.I, 3));
  if (b.stu) { g.setAttribute('cell', new THREE.BufferAttribute(b.cell, 1)); g.setAttribute('stu', new THREE.BufferAttribute(b.stu, 3)); } g.setIndex(new THREE.BufferAttribute(b.idx, 1)); return g;
}
const geoBuffer = g => bufferFrom({ P: new Float32Array(g.P), N: new Float32Array(g.N), C: new Float32Array(g.C), M: new Float32Array(g.M), I: new Float32Array(g.I), idx: new Uint32Array(g.idx) });

// ---- wheel: tyre with tread blocks, rim, brake disc. Axis is local z, outside is +z
const wheelCache = {};
function wheelGeo(d, wd) {
  const k = d.name; if (wheelCache[k]) return wheelCache[k];
  const g = new Geo(), r = d.r, h = wd / 2, rr = r * (d.spoiler ? .74 : d.r > .38 ? .62 : .66), O = [0, 0, 0], Z = [0, 0, 1];
  g.mat('rubber').lathe(O, Z, [[-h * .82, rr], [-h * .98, rr + .02], [-h, r * .88], [-h * .9, r * .965], [-h * .72, r * .99], [-h * .3, r], [-h * .28, r - .008], [-h * .22, r - .008], [-h * .2, r], [h * .2, r], [h * .22, r - .008], [h * .28, r - .008], [h * .3, r], [h * .72, r * .99], [h * .9, r * .965], [h, r * .88], [h * .98, rr + .02], [h * .82, rr]], 48);
  for (let i = 0; i < 44; i++) for (const s of [-1, 1]) { const a = (i + (s > 0 ? .5 : 0)) / 44 * Math.PI * 2; const c = [Math.cos(a) * (r - .0045), Math.sin(a) * (r - .0045), s * h * .6]; g.box(c, [.012, .024, h * .5], 0, a); }
  const rim = [d.rim, .24, .95, 1, 0, 0]; g.mat(rim).lathe(O, Z, [[-h * .8, rr + .004], [-h * .78, rr - .018], [h * .5, rr - .03], [h * .78, rr - .02], [h * .86, rr + .004], [h * .84, rr + .012]], 40); g.mat('ink').lathe(O, Z, [[-h * .5, .05], [-h * .5, rr - .02]], 24);
  const n = d.spokes, zc = h * .52; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, w0 = .42 / n + .03, w1 = .5 / n + .045; g.mat(rim).patch((s, t) => { const R = .035 + (rr - .05) * t, q = a + (s - .5) * (lerp(w0, w1 * .55, t) * 2.2) * (.06 / (R * .5 + .03)); const e = 1 - (2 * s - 1) ** 2; return [Math.cos(q) * R, Math.sin(q) * R, zc + .012 * e + .018 * Math.sin(t * Math.PI) - .012 + t * .012]; }, 6, 6, { out: Z, flange: .028 }); }
  g.mat(rim).lathe([0, 0, zc], Z, [[.0, .062], [.02, .058], [.026, .03], [.026, .001]], 20); g.mat('steel'); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + .3; g.cyl([Math.cos(a) * .043, Math.sin(a) * .043, zc + .01], [Math.cos(a) * .043, Math.sin(a) * .043, zc + .03], .0075, 6); }
  g.mat('steel').lathe([0, 0, .0], Z, [[-.012, .06], [-.012, rr * .78], [.012, rr * .78], [.012, .06]], 32, true);
  const c = new Geo(), q = rr * .66; c.mat(d.spoiler ? 'yellow' : 'iron'); c.patch((s, t) => { const a = .6 + s * .9, R = q + (t - .5) * .075; return [Math.cos(a) * R, Math.sin(a) * R, .034]; }, 8, 2, { out: Z, flange: .07 }); c.mat('iron').cyl([0, 0, -.12], [0, 0, 0], .045, 12); c.box([0, .08, -.08], [.05, .26, .05]);
  return wheelCache[k] = [geoBuffer(g), geoBuffer(c)];
}
const lerp = (a, b, t) => a + (b - a) * t;

let rigidMat = null; const rigid = () => rigidMat || (rigidMat = carMaterial());
const paintMats = {}; const rigidPaint = c => paintMats[c] || (paintMats[c] = (() => { const m = carMaterial(); m.userData.U.uPaint.value = new THREE.Color(c); m.userData.U.uLamp.value.set(0, 0, 0); return m; })());

const texCache = new WeakMap();
const M4 = new THREE.Matrix4(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ZZ = new THREE.Vector3(0, 0, 1);

// every detachable part gets its own triangles up front, in one pass per model: doing it at the moment of impact showed
function attGeos(T) {
  if (T.attsReady) return; T.attsReady = true; const S = T.solid, by = new Map(T.atts.filter(Boolean).map(a => [a.id, { a, map: new Map(), P: [], N: [], C: [], M: [], I: [], idx: [] }]));
  for (let i = 0; i < S.idx.length; i++) { const v = S.idx[i], q = by.get(S.I[v * 3]); if (!q) continue; let n = q.map.get(v); if (n === undefined) { n = q.map.size; q.map.set(v, n); for (let k = 0; k < 3; k++) { q.P.push(S.P[v * 3 + k] - q.a.c[k]); q.N.push(S.N[v * 3 + k]); q.C.push(S.C[v * 3 + k]); } for (let k = 0; k < 4; k++) q.M.push(S.M[v * 4 + k]); q.I.push(0, 0, S.I[v * 3 + 2]); } q.idx.push(n); }
  for (const { a, P, N, C, M, I, idx } of by.values()) a.geo = bufferFrom({ P: new Float32Array(P), N: new Float32Array(N), C: new Float32Array(C), M: new Float32Array(M), I: new Float32Array(I), idx: new Uint32Array(idx) });
}
export class CarView {
  constructor(stage, car) {
    this.car = car; this.stage = stage; const T = car.T, g = this.group = new THREE.Group(); stage.scene.add(g);
    if (!T.gSolid) { T.gSolid = bufferFrom(T.solid); T.gGlass = bufferFrom(T.glass); T.tCells = new THREE.DataTexture(T.cellTex, 2, T.cells.length, THREE.RGBAFormat, THREE.FloatType); T.tCells.needsUpdate = true; }
    const rows = Math.ceil((car.n1 - car.n0) / 32); this.data = new Float32Array(32 * rows * 4); this.tNodes = new THREE.DataTexture(this.data, 32, rows, THREE.RGBAFormat, THREE.FloatType);
    attGeos(T); const uni = this.uni = { tCells: { value: T.tCells }, tNodes: { value: this.tNodes }, uAtt: { value: car.attOn }, uPane: { value: car.paneState }, uPaint: { value: new THREE.Color(car.color) }, uLamp: { value: new THREE.Vector3(1, .3, .3) }, uSoot: { value: 0 } };
    const add = (geo, mat, sh) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = sh; g.add(m); return m; };
    this.solid = add(T.gSolid, carMaterial({ skin: true }, uni), true); this.solid.customDepthMaterial = depthMaterial(uni);
    this.glass = add(T.gGlass, carMaterial({ skin: true, glass: true }, uni), false); this.glass.renderOrder = 5;
    const [wg, cg] = wheelGeo(car.d, T.wd); this.wheels = car.wheels.map(() => { const a = add(wg, rigid(), true), b = add(cg, rigid(), true); a.matrixAutoUpdate = b.matrixAutoUpdate = false; return [a, b]; });
    // dummies
    const suit = new THREE.MeshStandardMaterial({ color: '#d98a1f', roughness: .6 }), dark = new THREE.MeshStandardMaterial({ color: '#17181a', roughness: .5 }), headM = new THREE.MeshStandardMaterial({ map: stage.headTex, roughness: .4 });
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 12), sph = new THREE.SphereGeometry(1, 18, 12);
    this.dum = T.dummies.map(q => { const L = (a, b, r, m = suit) => { const e = add(cyl, m, true); e.matrixAutoUpdate = false; return [e, q.nodes[a] + car.n0, q.nodes[b] + car.n0, r]; }, J = (a, r, m = dark) => { const e = add(sph, m, true); e.matrixAutoUpdate = false; return [e, q.nodes[a] + car.n0, r]; };
      return { q, limbs: [L('sl', 'el', .045), L('sr', 'er', .045), L('el', 'hl', .036), L('er', 'hr', .036), L('pl', 'kl', .07), L('pr', 'kr', .07), L('kl', 'fl', .05), L('kr', 'fr', .05), L('sl', 'sr', .06), L('pl', 'pr', .1)], joints: [J('el', .05), J('er', .05), J('kl', .066), J('kr', .066), J('hl', .05, suit), J('hr', .05, suit), J('fl', .062), J('fr', .062), J('sl', .068), J('sr', .068)], torso: J('sp', 1, suit), head: J('hd', .115, headM), neck: L('sp', 'hd', .045, dark) }; });
    // airbags, lamp flares, pools of light
    const bag = new THREE.MeshStandardMaterial({ color: '#e9e6dd', roughness: .9 }); this.bags = [-1, 1].map(() => { const m = add(sph, bag, true); m.visible = false; return m; });
    this.flares = T.panes.filter(p => p.kind === 'lamp' || p.kind === 'tail').map(p => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.glowTex, color: p.kind === 'lamp' ? '#dfeaff' : '#ff1408', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.userData = p; g.add(s); return s; });
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: stage.beamTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, color: '#8f9ba8' })); this.beam.renderOrder = 1; g.add(this.beam);
    this.update();
  }
  setColor(c) { this.car.color = c; this.uni.uPaint.value.set(c); }
  frame(a, b, c) { } 
  update(dt = 0) {
    const { car, data } = this, W = car.world, P = W.p, D = W.dmg; for (let i = car.n0, o = 0; i < car.n1; i++, o += 4) { data[o] = P[i * 3]; data[o + 1] = P[i * 3 + 1]; data[o + 2] = P[i * 3 + 2]; data[o + 3] = D[i]; } this.tNodes.needsUpdate = true;
    car.wheels.forEach((w, i) => { const [a, b] = this.wheels[i]; if (!w.on) { a.visible = b.visible = false; return; } a.visible = b.visible = true; this.wheelBasis(w); const s = w.r / w.r0; a.matrix.copy(M4).multiply(new THREE.Matrix4().makeRotationZ(-(w.ang - w.w * (W.lag || 0)) * w.side)).scale(v1.set(s, s, 1)); b.matrix.copy(M4); a.matrixWorldNeedsUpdate = b.matrixWorldNeedsUpdate = true; });
    const at = (n, v) => v.set(P[n * 3], P[n * 3 + 1], P[n * 3 + 2]);
    const link = ([m, a, b, r]) => { at(a, v1); at(b, v2); v3.subVectors(v2, v1); const l = v3.length(); q1.setFromUnitVectors(UP, v3.divideScalar(l || 1)); m.matrix.compose(v1.add(v2).multiplyScalar(.5), q1, v2.set(r, l, r)); };
    const joint = ([m, a, r]) => m.matrix.compose(at(a, v1), q1.identity(), v2.set(r, r, r));
    for (const d of this.dum) {
      d.limbs.forEach(link); d.joints.forEach(joint); link(d.neck); const n = d.q.nodes, o = car.n0; const sl = at(n.sl + o, new THREE.Vector3()), sr = at(n.sr + o, new THREE.Vector3()), pl = at(n.pl + o, new THREE.Vector3()), pr = at(n.pr + o, new THREE.Vector3());
      const z = sr.clone().sub(sl).normalize(), top = sl.add(sr).multiplyScalar(.5), bot = pl.add(pr).multiplyScalar(.5), y = top.clone().sub(bot), h = y.length(); y.normalize(); const x = y.clone().cross(z).normalize(); z.crossVectors(x, y); M4.makeBasis(x, y, z).setPosition(top.add(bot).multiplyScalar(.5)); d.torso[0].matrix.copy(M4).scale(v1.set(.115, h * .62, .19));
      const hy = at(n.hd + o, v1).clone().sub(at(n.sp + o, v2)).normalize(), hz = z.clone(), hx = hy.clone().cross(hz).normalize(); hz.crossVectors(hx, hy); M4.makeBasis(hx, hy, hz).setPosition(v1); d.head[0].matrix.copy(M4).scale(v2.set(.112, .135, .1));
    }
    if (car.bags > 0) this.bags.forEach((m, i) => { const q = this.dum[i], n = q.q.nodes, a = car.bags, s = a < .05 ? a / .05 : Math.max(.35, 1 - (a - .05) * .5); if (!m.userData.e) { const T = car.T; m.userData.e = T.find([T.hipX + (i ? .52 : .36), T.hipY + .4, q.q.seatZ], 0); } const p = car.point(m.userData.e); m.visible = true; m.position.set(...p); m.scale.set(.2 * s, .24 * s, .25 * s); m.rotation.y = car.yaw; }); else for (const m of this.bags) m.visible = false;
    const lamp = this.uni.uLamp.value, cam = this.stage.camera.position; let on = 0;
    for (const s of this.flares) { const p = s.userData, ok = car.paneState[p.id] < 2, e = car.point(p.mid), f = car.point(p.edge[0]), g = car.point(p.edge[1]), h = car.point(p.edge[2]); v1.set(g[0] - f[0], g[1] - f[1], g[2] - f[2]); v2.set(h[0] - f[0], h[1] - f[1], h[2] - f[2]); v3.crossVectors(v1, v2).normalize(); const cc = car.centre(); v1.set(e[0] - cc[0], 0, e[2] - cc[2]); if (v3.dot(v1) < 0) v3.negate(); v2.set(cam.x - e[0], cam.y - e[1], cam.z - e[2]); const dist = v2.length(), fa = Math.max(0, v3.dot(v2) / dist), k = p.kind === 'lamp' ? lamp.x : lamp.y * .6; s.visible = ok && k * fa > .02; s.position.set(e[0] + v3.x * .06, e[1], e[2] + v3.z * .06); const z = (p.kind === 'lamp' ? .3 + fa * fa * .75 : .3) * (.6 + dist * .04); s.scale.set(z, z, 1); s.material.opacity = k * fa * (p.kind === 'lamp' ? .6 : .4); if (ok && p.kind === 'lamp') on++; }
    const c = car.point(car.T.panes.find(p => p.kind === 'screen').mid), v = car.T, f = car.world.p, i0 = (v.N(0, 2, 1) + car.n0) * 3, i1 = (v.N(v.xs.length - 1, 2, 1) + car.n0) * 3; const fx = f[i0] - f[i1], fz = f[i0 + 2] - f[i1 + 2], fl = Math.hypot(fx, fz) || 1; this.beam.visible = on > 0 && f[i0 + 1] < 1.3; this.beam.position.set(f[i0] + fx / fl * 5.2, .012, f[i0 + 2] + fz / fl * 5.2); this.beam.rotation.y = -Math.atan2(fz, fx); this.beam.scale.set(10, 1, 6); this.beam.material.opacity = .35 * on / 2 * lamp.x;
  }
  wheelBasis(w) { const P = this.car.world.p, a = w.in * 3, b = w.out * 3, t = w.top * 3, m = w.bot * 3; const z = new THREE.Vector3(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]).normalize(), y = new THREE.Vector3(P[t] - P[m], P[t + 1] - P[m + 1], P[t + 2] - P[m + 2]).normalize(), x = y.clone().cross(z).normalize(); y.crossVectors(z, x); M4.makeBasis(x, y, z).setPosition((P[a] + P[b]) / 2, (P[a + 1] + P[b + 1]) / 2, (P[a + 2] + P[b + 2]) / 2); return M4; }
  looseWheel(w) { const a = new THREE.Mesh(wheelGeo(this.car.d, this.car.T.wd)[0], rigid()); a.castShadow = a.receiveShadow = true; const s = w.r / w.r0; a.scale.set(s, s, 1); this.wheelBasis(w); a.quaternion.setFromRotationMatrix(M4).multiply(q1.setFromAxisAngle(ZZ, -w.ang * w.side)); a.position.set(w.cx, w.cy, w.cz); this.group.add(a); return a; }
  looseAtt(a) { // lift one attachment's triangles out of the shared mesh
attGeos(this.car.T);
    const m = new THREE.Mesh(a.geo, rigidPaint(this.car.color)); m.castShadow = true; this.group.add(m); return m;
  }
  dispose() { this.stage.scene.remove(this.group); this.tNodes.dispose(); this.solid.material.dispose(); this.glass.material.dispose(); this.solid.customDepthMaterial.dispose(); }
}

// ---- stage -----------------------------------------------------------------
const canvasTex = (w, h, f, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const SKY = '#1b2c30';
export class Stage {
  constructor(canvas) {
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.info.autoReset = false;
    const S = this.scene = new THREE.Scene(); S.background = new THREE.Color(SKY); S.fog = new THREE.Fog(SKY, 22, 70); this.camera = new THREE.PerspectiveCamera(42, 1, .1, 400);
    this.glowTex = canvasTex(128, 128, (c, w) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.08, 'rgba(255,255,255,.75)'); g.addColorStop(.25, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
    this.beamTex = canvasTex(256, 128, (c, w, h) => { const im = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = Math.abs(y / h - .5) * 2, s = .16 + u * .75, k = Math.max(0, 1 - (v / s) ** 2) ** 1.5 * Math.min(1, u * 5) * (1 - u) ** 1.4, i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * k; im.data[i + 3] = 255; } c.putImageData(im, 0, 0); });
    this.headTex = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#e0a032'; c.fillRect(0, 0, w, h); for (const x of [0, 64, 128, 192, 256]) { c.save(); c.translate(x, 60); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 15, 0, 7); c.fill(); c.fillStyle = '#111'; for (const a of [0, Math.PI]) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 15, a, a + Math.PI / 2); c.fill(); } c.restore(); } });
    this.buildEnv(); this.buildFloor();
    const L = this.sun = new THREE.DirectionalLight('#fff1dd', 2.1); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); L.shadow.bias = -.0004; L.shadow.normalBias = .03; const C = L.shadow.camera; C.left = C.bottom = -13; C.right = C.top = 13; C.near = 1; C.far = 60; S.add(L, L.target); S.add(new THREE.HemisphereLight('#a9c4c9', '#4a4038', .55));
    const rim = new THREE.DirectionalLight('#7fc7e0', 1.1); rim.position.set(-14, 9, -18); S.add(rim); this.hall = [L, rim, ...S.children.filter(o => o.isHemisphereLight), this.floor, this.pan]; /* what goes when the doors open on the town */
    this.flash = [0, 1].map(() => { const p = new THREE.PointLight('#ff9a3c', 0, 40, 1.6); S.add(p); return p; });
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); const K = this.composer = new EffectComposer(R, this.rt); K.addPass(new RenderPass(S, this.camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .34, .6, 1.7); K.addPass(this.bloom); K.addPass(new OutputPass());
    this.fin = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uCA: { value: 0 }, uV: { value: 1 }, uW: { value: new THREE.Vector4(.5, .5, -1, 0) }, uA: { value: 1 }, uBars: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float uT,uCA,uV,uA,uBars;uniform vec4 uW;
      void main(){vec2 q=u,d=q-.5;if(uW.z>0.){vec2 w=(q-uW.xy)*vec2(uA,1.);float r=length(w),e=exp(-pow((r-uW.z)/.05,2.))*uW.w;q-=w/max(r,.001)*e*.06;}
      float a=dot(d,d)*uCA;vec3 c=vec3(texture2D(tDiffuse,q-d*a).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q+d*a).b);
      float l=dot(c,vec3(.3,.6,.1));c=mix(c,c*vec3(.94,1.,1.03),(1.-l)*.6);c=mix(vec3(l),c,1.08);c*=1.-uV*smoothstep(.18,.85,dot(d,d)*1.7);
      c+=(fract(sin(dot(gl_FragCoord.xy+uT*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.028;if(abs(d.y)>.5-uBars)c=vec3(0.);gl_FragColor=vec4(c,1.);}` }); K.addPass(this.fin);
    this.quality = 1; this.mirrorOn = true; this.resize();
  }
  buildEnv() { // softbox studio baked to an environment map; the same panels hang over the floor
    const e = new THREE.Scene(); e.background = new THREE.Color('#1a282b'); const box = (x, y, z, w, h, d, c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); e.add(m); };
    box(0, -4, 0, 60, .1, 60, '#5d5a54', .55); for (const z of [-9, -3, 3, 9]) box(0, 9, z, 16, .2, 1.5, '#fff6ea', 9); box(17, 4, 0, .2, 5, 18, '#ffd9b0', 2.6); box(-17, 4, 0, .2, 5, 18, '#9fd6e8', 1.8); box(0, 3, -17, 22, 3, .2, '#e8f4f6', 1.5); box(0, 3, 17, 22, 2, .2, '#e8f4f6', 1.1);
    const p = new THREE.PMREMGenerator(this.renderer); this.scene.environment = p.fromScene(e, .015).texture; this.scene.environmentIntensity = .72; p.dispose();
  }
  buildFloor() {
    this.paintSize = 56; this.paintRT = new THREE.WebGLRenderTarget(2048, 2048, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 }); const P = this.paintSize / 2;
    this.paintCam = new THREE.OrthographicCamera(-P, P, P, -P, 0, 10); this.paintCam.position.set(0, 5, 0); this.paintCam.up.set(0, 0, -1); this.paintCam.lookAt(0, 0, 0); this.paintScene = new THREE.Scene();
    this.pMax = 1500; const g = this.pGeo = new THREE.BufferGeometry(); this.pPos = new Float32Array(this.pMax * 18); this.pCol = new Float32Array(this.pMax * 24); g.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.pCol, 4)); this.pN = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'attribute vec4 col;varying vec4 c;void main(){c=col;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec4 c;void main(){gl_FragColor=c;}' })); m.frustumCulled = false; this.paintScene.add(m);
    this.mirRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.mirCam = new THREE.PerspectiveCamera(); this.mirMat = new THREE.Matrix4();
    const U = this.floorU = { tPaint: { value: this.paintRT.texture }, tMir: { value: this.mirRT.texture }, uMir: { value: this.mirMat }, uMirOn: { value: 1 }, uGrid: { value: 1 } };
    const mat = new THREE.MeshStandardMaterial({ color: '#4b4b48', roughness: .62, metalness: 0, envMapIntensity: .55 });
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;varying vec4 mP;uniform mat4 uMir;').replace('#include <begin_vertex>', 'vec3 transformed=position;wP=(modelMatrix*vec4(position,1.)).xyz;mP=uMir*vec4(wP,1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;varying vec4 mP;uniform sampler2D tPaint,tMir;uniform float uMirOn,uGrid;float wet=0.;float pr=0.;' + NOISE + `
float ln(float x,float per,float w){float f=fwidth(x)+1e-5,d=abs(fract(x/per+.5)-.5)*per;return (1.-smoothstep(w,w+f,d))*min(1.,w*2./f+.15);}
float FW=.01;float bx(vec2 p,vec2 b){vec2 d=abs(p)-b;float f=FW;return 1.-smoothstep(0.,f,max(d.x,d.y));}`)
        .replace('#include <color_fragment>', `FW=fwidth(wP.x)+fwidth(wP.z);float n1=fbm(vec3(wP.xz*.35,1.)),n2=fbm(vec3(wP.xz*3.7,2.)),n3=h31(vec3(floor(wP.xz*160.),1.));
vec3 fc=diffuseColor.rgb*(.72+.42*n1)*(.9+.2*n2)*(.95+.1*n3);
fc*=1.-.45*max(ln(wP.x,7.,.008),ln(wP.z,7.,.008));
float wear=smoothstep(.25,.6,n2+.12);float g=max(ln(wP.x,1.,.006),ln(wP.z,1.,.006))*.22;fc=mix(fc,vec3(.8,.82,.8),g*wear*uGrid);
float r=length(wP.xz),fr=fwidth(r);float yl=bx(vec2(abs(wP.z)-3.7,wP.x),vec2(.06,24.));yl=max(yl,bx(vec2(wP.z,abs(wP.x)-14.),vec2(3.7,.06)));yl=max(yl,1.-smoothstep(.05,.05+fr,abs(r-3.)));fc=mix(fc,vec3(.78,.46,.03),yl*wear*.9);
float a=atan(wP.z,wP.x);float q=(1.-smoothstep(.7,.7+fr,r))*step(0.,sin(a*2.));float rg=1.-smoothstep(.04,.04+fr,abs(r-.74));fc=mix(fc,vec3(.82),max(q,rg)*wear*.85);
float tick=0.;for(int i=0;i<2;i++){float s=i==0?1.:-1.;tick=max(tick,bx(vec2(mod(wP.x+.5,1.)-.5,wP.z*s-3.95),vec2(.02,mod(floor(wP.x+.5),5.)<.5?.22:.1)));}fc=mix(fc,vec3(.8),tick*step(r,24.)*wear*.8*clamp(.05/FW,0.,1.));
vec2 pu=vec2(wP.x,-wP.z)/${this.paintSize.toFixed(1)}+.5;vec4 pt=(pu.x>0.&&pu.x<1.&&pu.y>0.&&pu.y<1.)?texture2D(tPaint,pu):vec4(0.);
fc=mix(fc,vec3(.012),min(pt.r,1.)*.86*(.7+.3*n2));fc=mix(fc,vec3(.5,.5,.49),min(pt.g,1.)*.7*step(.35,n3+pt.g*.5));fc=mix(fc,vec3(.02,.028,.024),smoothstep(.15,.6,pt.b)*.8);wet=smoothstep(.15,.5,pt.b);fc=mix(fc,vec3(.01),clamp(pt.r-1.,0.,1.));
pr=n1;diffuseColor.rgb=fc;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness*(.75+.5*pr),.06,wet);')
        .replace('#include <opaque_fragment>', `if(uMirOn>.5){vec3 V=normalize(cameraPosition-wP);float fr=pow(1.-max(V.y,0.),4.);vec2 m=mP.xy/mP.w;float rgh=mix(3.2,.4,max(wet,smoothstep(.58,.4,pr)*.7));vec3 rf=vec3(0.);vec2 o=vec2(.0035,.007)*rgh;rf+=textureLod(tMir,m+o*vec2(1.,.4),rgh).rgb+textureLod(tMir,m-o*vec2(.7,1.),rgh).rgb+textureLod(tMir,m+o*vec2(-1.,1.3),rgh).rgb+textureLod(tMir,m+o*vec2(.4,-2.),rgh).rgb;outgoingLight+=min(rf*.25,vec3(4.))*(.055+.5*fr)*mix(.75,1.5,wet);}
outgoingLight=mix(outgoingLight*mix(1.,.5,smoothstep(5.,24.,length(wP.xz))),fogColor,smoothstep(24.,62.,length(wP.xz)));
#include <opaque_fragment>`); };
    const f = this.floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), mat); f.receiveShadow = true; this.scene.add(f);
    const pan = new THREE.Group(), pm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4e2').multiplyScalar(2.2), fog: false }), dk = new THREE.MeshStandardMaterial({ color: '#121a1c', roughness: .7 }); for (const x of [-15, 0, 15]) for (const z of [-13, 13]) { const a = new THREE.Mesh(new THREE.BoxGeometry(9, .06, 1.1), pm), b = new THREE.Mesh(new THREE.BoxGeometry(9.3, .3, 1.4), dk); a.position.set(x, 10.4, z); b.position.set(x, 10.6, z); pan.add(a, b); } this.scene.add(pan); this.pan = pan;
  }
  // queue a strip on the floor: channels are rubber, scrape, fluid
  mark(x0, z0, x1, z1, w, r, g, b) { if (this.tap) this.tap(x0, z0, x1, z1, w, r, g, b); if (this.pN >= this.pMax) return; let dx = x1 - x0, dz = z1 - z0; const l = Math.hypot(dx, dz); if (l < 1e-4) return; dx *= w / 2 / l; dz *= w / 2 / l; const o = this.pN * 18, c = this.pN * 24, Q = [x0 - dz, z0 + dx, x0 + dz, z0 - dx, x1 + dz, z1 - dx, x0 - dz, z0 + dx, x1 + dz, z1 - dx, x1 - dz, z1 + dx]; for (let i = 0; i < 6; i++) { this.pPos[o + i * 3] = Q[i * 2]; this.pPos[o + i * 3 + 1] = 0; this.pPos[o + i * 3 + 2] = Q[i * 2 + 1]; this.pCol[c + i * 4] = r; this.pCol[c + i * 4 + 1] = g; this.pCol[c + i * 4 + 2] = b; this.pCol[c + i * 4 + 3] = 0; } this.pN++; }
  blob(x, z, R, r, g, b) { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI; this.mark(x - Math.cos(a) * R, z - Math.sin(a) * R, x + Math.cos(a) * R, z + Math.sin(a) * R, R * .8, r / 6, g / 6, b / 6); } }
  flushPaint() { if (!this.pN && !this.clearPaint) return; const R = this.renderer, a = R.autoClear; R.setRenderTarget(this.paintRT); if (this.clearPaint) { R.setClearColor(0, 0); R.clear(); this.clearPaint = false; } R.autoClear = false; if (this.pN) { this.pGeo.setDrawRange(0, this.pN * 6); this.pGeo.attributes.position.needsUpdate = this.pGeo.attributes.col.needsUpdate = true; R.render(this.paintScene, this.paintCam); } R.autoClear = a; R.setRenderTarget(null); this.pN = 0; }
  // skid marks and spilt oil go down round this spot
  paintAt(x, z) { this.paintCam.position.set(x, 5, z); this.paintCam.lookAt(x, 0, z); this.paintCam.updateMatrixWorld(); }
  resize() { const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2) * this.quality; this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(dpr); this.composer.setSize(w, h); this.mirRT.setSize(Math.max(2, w * dpr >> 1), Math.max(2, h * dpr >> 1)); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.fin.uniforms.uA.value = w / h; }
  mirror() {
    const c = this.camera, m = this.mirCam; if (c.position.y < .05) return; c.updateMatrixWorld(); const d = c.getWorldDirection(v1), up = v2.set(0, 1, 0).applyQuaternion(c.quaternion); m.position.set(c.position.x, -c.position.y, c.position.z); m.up.set(up.x, -up.y, up.z); m.lookAt(c.position.x + d.x, -c.position.y - d.y, c.position.z + d.z); m.updateMatrixWorld(); m.projectionMatrix.copy(c.projectionMatrix);
    this.mirMat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.005).applyMatrix4(m.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), pm = m.projectionMatrix, q = new THREE.Vector4((Math.sign(cp.x) + pm.elements[8]) / pm.elements[0], (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5], -1, (1 + pm.elements[10]) / pm.elements[14]); cp.multiplyScalar(2 / cp.dot(q)); pm.elements[2] = cp.x; pm.elements[6] = cp.y; pm.elements[10] = cp.z + 1; pm.elements[14] = cp.w; m.projectionMatrixInverse.copy(pm).invert();
    const R = this.renderer, sh = R.shadowMap.autoUpdate, tm = R.toneMapping; this.floor.visible = false; R.shadowMap.autoUpdate = false; R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(this.mirRT); R.clear(); R.render(this.scene, m); R.setRenderTarget(null); R.toneMapping = tm; R.shadowMap.autoUpdate = sh; this.floor.visible = true;
  }
  render(t, focus) {
    this.sun.position.set(focus.x + 9, 19, focus.z + 8); this.sun.target.position.copy(focus); this.flushPaint(); this.renderer.info.reset(); this.floorU.uMirOn.value = this.mirrorOn ? 1 : 0; if (this.town) this.town.draw(t, focus); else if (this.mirrorOn) this.mirror(); this.fin.uniforms.uT.value = t % 10; this.composer.render();
  }
}
