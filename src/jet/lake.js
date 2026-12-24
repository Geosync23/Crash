// Water for the countries of lands.js: lagoon, river, cold sea. The bed shows through it. Real waves near the camera (swell.js) on
// rings of tiles that follow it, each twice as coarse as the one inside and joined to it without a gap; further out the waves are
// only in the shading. Tiles over dry land are left out, so a river costs little. What it can be asked: see basin.js.
// def.water: { murk: how fast the bed is lost, per metre, col: colour of the depth, sky: how much sky it mirrors, wave: roughness, foam: white water at the shore }
import * as THREE from 'three';
import { hazeChunk, PANO } from './sky.js';
import { Basin } from './basin.js';
import { Swell, SWELL } from './swell.js';
const RING = 4, LEVELS = 10, CAP = 420;
const VS = (common, sw) => /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
in vec3 inst; in vec2 cen; uniform vec2 uOrg; uniform float uG; uniform sampler2D tW; uniform vec4 uPc, uPa; out vec3 vW; out float vH; ${common}${sw}
void main(){ vec2 g=position.xy*uG, w=inst.xy+position.xy*inst.z, e=abs(w-cen); float m=smoothstep(.885,.985,max(e.x,e.y)/(inst.z*4.)); vec2 o=fract(g*.5)*2.; w-=o*m*inst.z/uG; lay(w); vec2 p=w-uOrg; float d=length(vec3(w.x,0.,w.y)-cameraPosition), h=0.;
  if(d<${'1400.'}){ float dep=-height(p); if(dep>0.){ h=swell(p,uTime,d)*shoreK(dep); if(uPc.w>0.){ vec2 q=w-uPc.xy; q=vec2(dot(q,uPa.xy),dot(q,vec2(-uPa.y,uPa.x)))*uPa.zw+.5; vec2 z=min(q,1.-q); float k=min(z.x,z.y); if(k>0.) h+=max(textureLod(tW,q,0.).x*smoothstep(0.,.08,k),-.7*dep)*min(1.,dep/.8); } } }
  vW=vec3(w.x,h,w.y); vH=h; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const FS = (common, sw) => /* glsl */`
#define TX(s,u) texture(s,u)
in vec3 vW; in float vH; uniform vec2 uOrg; uniform sampler2D tW; uniform vec4 uPc, uPa; uniform sampler2D uPano; uniform vec4 uW, uWc; ${common}${hazeChunk}${PANO}${sw}
void main(){ lay(vW.xz); vec2 p=vW.xz-uOrg; vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; float fp=max(length(dFdx(p)),length(dFdy(p))), still=-height(p), dep=still+vH; vec4 g=ground(p); if(dep<-.6) discard;
  vec4 n2=texture(uNoise,p*(97./4096.)+uTime*vec2(.004,.002)), n3=texture(uNoise,p*(13./4096.)); float gust=.55+.9*n3.g, near=smoothstep(0.,2.2,still); vec2 s=vec2(0.); float k=1.41, a=.033, an=7.29; vec2 q=p+(n2.rg-.5)*2.6+(n3.rg-.5)*34.; s+=(n3.ba-.5)*.10*uW.z*smoothstep(.3,3.,fp);
  for(int i=0;i<4;i++){ vec2 d=vec2(cos(an),sin(an)); float w=k*4096./6.2831853; vec2 kv=floor(d*w+.5)*6.2831853/4096.; s+=d*a*cos(dot(q,kv)+uTime*sqrt(9.8*k)*.8)*(1.-smoothstep(.25,.9,fp*k)); k*=1.83; a*=.86; an+=2.23; }
  s*=uW.z*gust*mix(.35,1.,near); s+=(n2.ba-.5)*.10*uW.z*(1.-smoothstep(.5,3.,fp)); float foam=0.; s+=swellS(p,uTime,fp)*shoreK(still);
  if(uPc.w>0.){ vec2 q=vW.xz-uPc.xy; q=vec2(dot(q,uPa.xy),dot(q,vec2(-uPa.y,uPa.x)))*uPa.zw+.5; vec2 z=min(q,1.-q); float e=min(z.x,z.y); if(e>0.){ e=smoothstep(0.,.08,e)*min(1.,max(still,0.)/.8); vec2 n=1./vec2(textureSize(tW,0)), h=n*.75; vec4 r=textureLod(tW,q+vec2(h.x,0.),0.), l=textureLod(tW,q-vec2(h.x,0.),0.), u=textureLod(tW,q+vec2(0.,h.y),0.), d=textureLod(tW,q-vec2(0.,h.y),0.); vec2 t=vec2(r.x-l.x,u.x-d.x)*uPa.zw/(2.*h); s+=(t.x*uPa.xy+t.y*vec2(-uPa.y,uPa.x))*e; float f=(r.w+l.w+u.w+d.w)*.25*e; vec4 n5=texture(uNoise,p*(173./4096.)); float web=1.-abs(n2.r-n5.g)*2.2; vec4 n6=texture(uNoise,p*(409./4096.)+n2.rg*.15); foam+=smoothstep(.95-f*.72,1.22-f*.62,web*.62+n5.r*.28+n6.g*.22)*min(1.,f*3.)*(.72+.28*n6.r); } }
  vec3 N=normalize(vec3(-s.x,1.,-s.y)); float F=.02+.98*pow(1.-max(dot(-V,N),0.),5.); F*=1.-.35*smoothstep(400.,3000.,dist)*uW.z*.5; vec3 R=reflect(V,N); R.y=abs(R.y)+.01+.07*uW.z*smoothstep(.2,2.5,fp); R=normalize(R);
  vec3 sk=skyGrad(R); vec4 pa=textureLod(uPano,dir2uv(R),0.)*.4+textureLod(uPano,dir2uv(normalize(R+vec3(.07,.05,-.04))),0.)*.3+textureLod(uPano,dir2uv(normalize(R+vec3(-.06,.09,.06))),0.)*.3; sk=mix(sk,sk*(1.-pa.a)+pa.rgb*pa.rgb*4.,mix(.62,.42,smoothstep(.1,2.,fp))); float sh=g.z*cloudSh(p); sk=mix(sk,uWc.a*vec3(.055,.075,.030)*(uSunC*.35*sh+uSkyC),uWc.a*smoothstep(.42,.06,R.y)*smoothstep(1500.,300.,dist)); sk*=uW.y;
  float mk=1.-exp(-max(dep,0.)*uW.x*(1.6-.6*max(-V.y,0.))); vec3 sc=uWc.rgb*(uSunC*(.30+.35*max(uSun.y,0.))*sh+uSkyC*.9);
  // white water: thin lines that come and go along the edge, more where the wall is steep
  if(uW.w>0.&&dist<2600.){ float wall=0.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?float(i*2-1):0.,i<2?0.:float(i*2-5))*7.; wall=max(wall,smoothstep(1.5,9.,height(p+o))); } float sw=.5+.5*sin(uTime*.55+n3.g*9.+p.x*.011+p.y*.013); float edge=smoothstep(.75+.5*sw,.0,dep+(n2.g-.5)*.8), band=smoothstep(.22,.0,abs(dep-.55-1.1*sw+(n2.r-.5)*.7)); foam+=(edge*.85+band*.55*(1.-near*.3)+wall*(.35+.65*sw))*uW.w*smoothstep(.34,.60,n2.g*.6+n2.r*.45+edge*.22)*(1.-smoothstep(1200.,2600.,dist)); if(uW.z>1.) foam+=smoothstep(.70,.80,n3.g*.45+texture(uNoise,p*(41./4096.)-uTime*.0012).g*.62)*smoothstep(2.,6.,dep)*.5*smoothstep(.45,.75,n2.r+n2.g*.3); }
  foam=clamp(foam,0.,1.); vec3 H=normalize(uSun-V); float sp=pow(max(dot(N,H),0.),mix(900.,140.,smoothstep(.02,2.,fp)))*sh; vec3 fo=vec3(.86,.89,.90)*(uSunC*.55*sh+uSkyC*.8); float al=1.-(1.-F)*(1.-mk); vec3 c=(F*sk+(1.-F)*mk*sc)/max(al,1e-3); c+=sc*clamp(vH*1.3,0.,.7)*(1.-F); c+=uSunC*sp*1.7/max(al,.25); c=mix(c,fo,foam); al=mix(al,1.,foam); al*=smoothstep(-.02,.12,dep); if(al<.004) discard; al=mix(al,1.,smoothstep(1500.,3500.,dist));
  gl_FragColor=vec4(haze(c,vW),al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Lake extends Basin {
  constructor(w, common) { super(w); this.common = common; const s = this.swell = new Swell(SWELL[w.map] || SWELL.terraces); this.O = { waves: s, addWet: m => { if (m) w.scene.add(m); } }; const a = s.o.dir, k = .05 + s.o.a * .1; this.wind = [Math.cos(a) * k, Math.sin(a) * k]; this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.bx = new THREE.Box3(); }
  async build() {
    const D = this.D = this.w.def.water, w = this.w, G = this.G = w.q >= .9 ? 12 : 8, P = [], I = []; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) P.push(i / G, j / G, 0); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, d = a + G + 1; (i + j) % 2 ? I.push(a, d, a + 1, a + 1, d, d + 1) : I.push(a, d, d + 1, a, d + 1, a + 1); }
    const g = new THREE.InstancedBufferGeometry(), at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); this.inst = at('inst', 3); this.cen = at('cen', 2); g.instanceCount = 0; this.damp();
    this.tW = this.ripTexture(); const sw = this.swell.glsl(G * .9), v = x => ({ value: x }); this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS(this.common, sw), fragmentShader: FS(this.common, sw), defines: { MAP: w.def.n }, transparent: true, depthWrite: true, side: THREE.DoubleSide, uniforms: { ...w.U, uPano: w.sky.U.uPano, uW: v(new THREE.Vector4(D.murk, D.sky, D.wave, D.foam)), uWc: v(new THREE.Vector4(...D.col, D.bank || 0)), tW: v(this.tW), uPc: v(new THREE.Vector4()), uPa: v(new THREE.Vector4(1, 0, 1, 1)), uG: v(G) } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; w.group.add(this.mesh);
  }
  // which squares of 64, 128, ... 2048 m have any water in them, for the home tile and for all others
  damp() { const w = this.w; this.wetAt = [w.H, w.HA].map(H => { const a = new Uint8Array(4096); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) for (let v = 0; v <= 16 && !a[j * 64 + i]; v++) for (let u = 0; u <= 16; u++) if (H[((j * 16 + v) & 1023) * 1024 + ((i * 16 + u) & 1023)] < 0) { a[j * 64 + i] = 1; break; } const L = [a]; for (let n = 32; n > 1; n >>= 1) { const p = L[L.length - 1], q = new Uint8Array(n * n), m = n * 2; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) q[j * n + i] = p[j * 2 * m + i * 2] | p[j * 2 * m + i * 2 + 1] | p[(j * 2 + 1) * m + i * 2] | p[(j * 2 + 1) * m + i * 2 + 1]; L.push(q); } return L; }); }
  damped(x, z, S) { if (S > 2048) return true; const L = this.wetAt[this.w.two && !this.w.home(x, z) ? 1 : 0], l = S <= 64 ? 0 : Math.log2(S / 64), n = 64 >> l, c = 64 << l; return L[l][(Math.floor(z / c) & n - 1) * n + (Math.floor(x / c) & n - 1)] > 0; }
  // ---- what basin.js asks
  settime(t) { if (this.swell.t !== t) { this.swell.t = t; this.stamp++; } }
  ambient(x, z) { const d = -this.w.base(x, z); return d > 0 ? this.swell.height(x, z) * this.swell.shore(d) : 0; }
  slopes(x, z, out) { const d = -this.w.base(x, z); if (d <= 0) { out.h = out.sx = out.sz = 0; return; } const k = this.swell.shore(d); this.swell.slope(x, z, out); out.h *= k; out.sx *= k; out.sz *= k; }
  ripple(x, z) { const h = this.rip.height(x, z); if (!h) return 0; const d = -this.w.base(x, z); return d > 0 ? Math.max(h, -.7 * d) * Math.min(1, d / .8) : 0; }
  update(cam, t) { const r = this.rip, U = this.mesh.material.uniforms; if (r.live) r.run(t); this.settime(t); this.stamp++; if (r.fresh) { if (r.busy) { r.upload(this.half); this.tW.needsUpdate = true; r.centre(U.uPc.value, U.uPa.value); } U.uPc.value.w = r.busy ? 1 : 0; r.fresh = false; } this.tiles(cam); }
  // the ring scheme of ../ship/ocean.js, with smaller tiles and without the dry ones
  tiles(cam) {
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const A = this.inst.array, E = this.cen.array, c = cam.position, B = this.bx, H = this.swell.o.a * 1.5 + 1; let n = 0, px = 0, pz = 0, first = true; const l0 = Math.min(6, Math.max(0, Math.floor(Math.log2(Math.max(1, Math.abs(c.y)) / 5))));
    for (let l = l0; l < LEVELS; l++) { const S = RING * 2 ** l, D = S * 2, cx = Math.round(c.x / D) * D, cz = Math.round(c.z / D) * D; for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) { const x = cx + i * S, z = cz + j * S; if (!first && x >= px - D && x < px + D && z >= pz - D && z < pz + D || n >= CAP || !this.damped(x, z, S)) continue; B.min.set(x - 1, -H, z - 1); B.max.set(x + S + 1, H, z + S + 1); if (!this.fr.intersectsBox(B)) continue; A[n * 3] = x; A[n * 3 + 1] = z; A[n * 3 + 2] = S; E[n * 2] = cx; E[n * 2 + 1] = cz; n++; } px = cx; pz = cz; first = false; }
    for (const [a, k] of [[this.inst, 3], [this.cen, 2]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; } this.mesh.visible = n > 0; this.mesh.geometry.instanceCount = this.nTiles = n;
  }
  dispose() { if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tW.dispose(); } }
}
