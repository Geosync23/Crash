// Still and slow water for the countries of lands.js: lagoon, river, cold sea. One flat sheet with the ripples in its shading, so it
// costs next to nothing; the bed shows through it. Speaks the same language as sea.js:
//   level(x, z)  disturb(x, z, r, vol, vx, vz)  foam(x, z, r, a)  float(p, v, w, a, dt, buoy)  calm()  water.contact(shell)  O.addWet(mesh)
// def.water: { murk: how fast the bed is lost, per metre, col: colour of the depth, sky: how much sky it mirrors, wave: roughness, foam: white water at the shore }
import * as THREE from 'three';
import { hazeChunk, PANO } from './sky.js';
import { Water } from './water.js';
const { sin, cos, exp, min, max, hypot, abs } = Math, NR = 8, NF = 14;
const VS = 'out vec3 vW; void main(){ vec3 p=vec3(position.x*8200.,0.,position.y*8200.); p.xz+=cameraPosition.xz; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }';
const FS = common => /* glsl */`
#define TX(s,u) texture(s,u)
in vec3 vW; uniform vec2 uOrg; uniform sampler2D uPano; uniform vec4 uW, uWc, uRing[${NR}], uFoam[${NF}]; uniform float uLive; ${common}${hazeChunk}${PANO}
void main(){ lay(vW.xz); vec2 p=vW.xz-uOrg; vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; float fp=max(length(dFdx(p)),length(dFdy(p))), dep=-height(p); vec4 g=ground(p); if(dep<-.6) discard;
  vec4 n2=texture(uNoise,p*(97./4096.)+uTime*vec2(.004,.002)), n3=texture(uNoise,p*(13./4096.)); float gust=.55+.9*n3.g, near=smoothstep(0.,2.2,dep); vec2 s=vec2(0.); float k=.23, a=.052, an=.6; vec2 q=p+(n2.rg-.5)*2.6+(n3.rg-.5)*34.; s+=(n3.ba-.5)*.10*uW.z*smoothstep(.3,3.,fp);
  for(int i=0;i<6;i++){ vec2 d=vec2(cos(an),sin(an)); float w=k*4096./6.2831853; vec2 kv=floor(d*w+.5)*6.2831853/4096.; s+=d*a*cos(dot(q,kv)+uTime*sqrt(9.8*k)*.8)*(1.-smoothstep(.25,.9,fp*k)); k*=1.83; a*=.86; an+=2.23; }
  s*=uW.z*gust*mix(.35,1.,near); s+=(n2.ba-.5)*.10*uW.z*(1.-smoothstep(.5,3.,fp)); float foam=0.;
  if(uLive>.5&&dist<500.){ for(int i=0;i<${NR};i++){ vec4 r=uRing[i]; float t=uTime-r.z; if(r.w<=0.||t<0.||t>9.) continue; vec2 e=vW.xz-r.xy; float l=length(e)+.01, c=l-1.5-t*3.2, m=exp(-c*c*.35)*exp(-t*.45)*r.w; s+=e/l*sin(c*3.)*m*.35; foam+=m*.25*smoothstep(1.6,0.,t); }
    for(int i=0;i<${NF};i++){ vec4 f=uFoam[i]; if(f.w<=0.) continue; float t=uTime-f.w; if(t<0.||t>26.) continue; float l=length(vW.xz-f.xy)/(f.z*(1.+t*.06)); foam+=smoothstep(1.,.25,l+(n2.g-.5)*.9)*exp(-t*.13)*1.1; } }
  vec3 N=normalize(vec3(-s.x,1.,-s.y)); float F=.02+.98*pow(1.-max(dot(-V,N),0.),5.); F*=1.-.35*smoothstep(400.,3000.,dist)*uW.z*.5; vec3 R=reflect(V,N); R.y=abs(R.y)+.01+.07*uW.z*smoothstep(.2,2.5,fp); R=normalize(R);
  vec3 sk=skyGrad(R); vec4 pa=textureLod(uPano,dir2uv(R),0.)*.4+textureLod(uPano,dir2uv(normalize(R+vec3(.07,.05,-.04))),0.)*.3+textureLod(uPano,dir2uv(normalize(R+vec3(-.06,.09,.06))),0.)*.3; sk=mix(sk,sk*(1.-pa.a)+pa.rgb*pa.rgb*4.,mix(.62,.42,smoothstep(.1,2.,fp))); float sh=g.z*cloudSh(p); sk=mix(sk,uWc.a*vec3(.055,.075,.030)*(uSunC*.35*sh+uSkyC),uWc.a*smoothstep(.42,.06,R.y)*smoothstep(1500.,300.,dist)); sk*=uW.y;
  float mk=1.-exp(-max(dep,0.)*uW.x*(1.6-.6*max(-V.y,0.))); vec3 sc=uWc.rgb*(uSunC*(.30+.35*max(uSun.y,0.))*sh+uSkyC*.9);
  // white water: thin lines that come and go along the edge, more where the wall is steep
  if(uW.w>0.&&dist<2600.){ float wall=0.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?float(i*2-1):0.,i<2?0.:float(i*2-5))*7.; wall=max(wall,smoothstep(1.5,9.,height(p+o))); } float sw=.5+.5*sin(uTime*.55+n3.g*9.+p.x*.011+p.y*.013); float edge=smoothstep(.75+.5*sw,.0,dep+(n2.g-.5)*.8), band=smoothstep(.22,.0,abs(dep-.55-1.1*sw+(n2.r-.5)*.7)); foam+=(edge*.85+band*.55*(1.-near*.3)+wall*(.35+.65*sw))*uW.w*smoothstep(.34,.60,n2.g*.6+n2.r*.45+edge*.22)*(1.-smoothstep(1200.,2600.,dist)); if(uW.z>1.) foam+=smoothstep(.70,.80,n3.g*.45+texture(uNoise,p*(41./4096.)-uTime*.0012).g*.62)*smoothstep(2.,6.,dep)*.5*smoothstep(.45,.75,n2.r+n2.g*.3); }
  foam=clamp(foam,0.,1.); vec3 H=normalize(uSun-V); float sp=pow(max(dot(N,H),0.),mix(900.,140.,smoothstep(.02,2.,fp)))*sh; vec3 fo=vec3(.86,.89,.90)*(uSunC*.55*sh+uSkyC*.8); float al=1.-(1.-F)*(1.-mk); vec3 c=(F*sk+(1.-F)*mk*sc)/max(al,1e-3); c+=uSunC*sp*1.7/max(al,.25); c=mix(c,fo,foam); al=mix(al,1.,foam); al*=smoothstep(-.02,.12,dep); al=mix(al,1.,smoothstep(1500.,3500.,dist));
  gl_FragColor=vec4(haze(c,vW),al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Lake {
  constructor(w, common) { this.w = w; this.common = common; const D = this.D = w.def.water, A = D.wave * .055; this.live = 0; this.nr = this.nf = 0; const waves = { t: 0, set(t) { this.t = t; }, height(x, z) { const t = this.t; return A * (sin(x * .23 + z * .12 + t * 1.3) + .6 * sin(z * .41 - x * .17 + t * 1.9) + .4 * sin(x * .7 + z * .5 + t * 2.6)); } }; this.O = { waves, addWet: m => { if (m) w.scene.add(m); } }; this.water = new Water(this, w); }
  async build() {
    const D = this.D, v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)); this.ring = v4(NR); this.spume = v4(NF); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS(this.common), defines: { MAP: this.w.def.n }, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.w.U, uPano: this.w.sky.U.uPano, uW: { value: new THREE.Vector4(D.murk, D.sky, D.wave, D.foam) }, uWc: { value: new THREE.Vector4(...D.col, D.bank || 0) }, uRing: { value: this.ring }, uFoam: { value: this.spume }, uLive: { value: 0 } } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; this.w.group.add(this.mesh);
  }
  level(x, z) { return this.O.waves.height(x, z); }
  now() { return this.w.U.uTime.value; }
  disturb(x, z, r, vol) { const t = this.now(), q = this.ring[this.nr]; if (t - (this.tr ?? -9) < .12 && t >= this.tr) return; this.tr = t; this.nr = (this.nr + 1) % NR; q.set(x, z, t, min(1.6, abs(vol) + r * .15)); this.live = 1; }
  foam(x, z, r, a) { const t = this.now(); this.live = 1; for (const q of this.spume) if (q.w > 0 && hypot(q.x - x, q.y - z) < q.z * .7 && t - q.w < 3 && t >= q.w) { q.z = min(16, q.z + r * .012); return; } if (a < .1) return; const q = this.spume[this.nf]; this.nf = (this.nf + 1) % NF; q.set(x, z, 1.2 + r * 1.3, max(t, .001)); }
  start() { }
  calm() { this.live = 0; for (const q of [...this.ring || [], ...this.spume || []]) q.set(0, 0, 0, 0); }
  float(p, v, w, a, dt, buoy) {
    const h = this.level(p[a], p[a + 2]) - p[a + 1]; if (h < 0) return false; const s = min(1, h * 3 + .1), sp = hypot(v[a], v[a + 1], v[a + 2]), k = exp(-dt * s * (1.6 + sp * .5)); if (sp > 9 && h < sp * dt * 2 && this.live) this.foam(p[a], p[a + 2], .8, min(1, sp * .04)); v[a] *= k; v[a + 2] *= k; v[a + 1] = v[a + 1] * k + 9.81 * buoy * s * dt; const q = exp(-dt * 2.5 * s); w[a] *= q; w[a + 1] *= q; w[a + 2] *= q; return true;
  }
  update(cam, t) { this.O.waves.t = t; this.mesh.material.uniforms.uLive.value = this.live; }
  dispose() { if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); } }
}
