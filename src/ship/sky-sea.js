// Sky, light and air for the northern sea: ten minutes after the sun has touched the horizon. An ember strip under a torn
// deck of cloud, violet above it, the first stars and a faint aurora on the dark side.
//
//   const sky = new SeaSky(renderer, scene, baker, q);  await sky.build(progress)
//   sky.update(camera, t)           animates aurora and fog, refreshes the reflection map now and then
//   sky.sun  DirectionalLight       sky.env  PMREM texture for standard materials (also set as scene.environment)
//   sky.map  mip-mapped sky in "hemi-octahedral" layout for the water: textureLod(uSkyMap, dir2uv(dir), lod)
//   hazeChunk, hazeUniforms         same names and same signature, haze(col, worldPos), as jet/sky.js: pass this module
//                                   wherever the aircraft code takes its `haze` or `H` argument
import * as THREE from 'three';
import { Baker, GLHASH } from '../jet/sky.js';
export { Baker, GLHASH };
const ELEV = 3.4 * Math.PI / 180, AZ = 38 * Math.PI / 180;
export const SUN = new THREE.Vector3(Math.cos(ELEV) * Math.cos(AZ), Math.sin(ELEV), Math.cos(ELEV) * Math.sin(AZ));
export const SUNCOL = new THREE.Color(1, .43, .17), SUNPOW = 5.2;

export const SKYFN = /* glsl */`
vec3 skyGrad(vec3 d){
  float y=max(d.y,0.), mu=dot(d,uSun); vec2 h=d.xz/max(length(d.xz),1e-4), s=normalize(uSun.xz);
  float c=.5+.5*dot(h,s), g=c*c; g=g*g*(.35+.65*g); float a=1.-c;
  vec3 zen=vec3(.010,.027,.088), up=mix(vec3(.026,.058,.165),vec3(.062,.115,.215),c), mid=mix(vec3(.088,.094,.215),vec3(.40,.150,.125),g), hor=mix(vec3(.075,.105,.195),vec3(1.30,.33,.070),g);
  vec3 r=mix(hor,mid,1.-exp(-y*17.)); r=mix(r,up,1.-exp(-y*5.2)); r=mix(r,zen,1.-exp(-y*1.75));
  float q=(y-.135)/.075; r+=vec3(.135,.046,.070)*a*a*exp(-q*q);
  float m=max(mu,0.); m*=m; m*=m; float m8=m*m, m32=m8*m8*m8*m8;
  return r+vec3(1.,.36,.10)*(.12*m8+.60*m32)*exp(-y*3.);
}`;
export const hazeUniforms = { uSun: { value: SUN.clone() }, uHaze: { value: new THREE.Vector4(1 / 5200, 1 / 190, 6200, 7900) } };
export const hazeChunk = /* glsl */`
uniform vec3 uSun; uniform vec4 uHaze;
${SKYFN}
vec3 haze(vec3 col, vec3 wp){
  vec3 v=wp-cameraPosition; float d=length(v); vec3 r=v/max(d,1e-3);
  float k=v.y*uHaze.y, a=abs(k)<1e-3?1.:(1.-exp(-k))/k;
  float f=1.-exp(-d*uHaze.x*a*exp(-max(cameraPosition.y,0.)*uHaze.y)); f=max(f,smoothstep(uHaze.z,uHaze.w,d));
  return mix(col,skyGrad(normalize(vec3(r.x,max(r.y,0.)*.7+.012,r.z))),f);
}`;
// square layout of the upper hemisphere: horizon on the border, most texels near the horizon, no seam, no pole
export const PANO = /* glsl */`
const float E0=-.05;
vec2 dir2uv(vec3 d){ float e=(asin(clamp(d.y,-1.,1.))-E0)/(1.5707963-E0); e=clamp(e,0.,1.); float r=1.-(e<=0.?0.:e*(1.7-.7*e)); vec2 q=d.xz/max(abs(d.x)+abs(d.z),1e-5)*r; return vec2(q.x+q.y,q.x-q.y)*.5+.5; }
vec3 uv2dir(vec2 u){ u=u*2.-1.; vec2 q=vec2(u.x+u.y,u.x-u.y)*.5; float r=abs(q.x)+abs(q.y); float k=1.-min(r,1.); float e=(1.7-sqrt(max(2.89-2.8*k,0.)))/1.4; float a=E0+e*(1.5707963-E0); vec2 h=normalize(q+vec2(1e-6,0.)); return vec3(h.x*cos(a),sin(a),h.y*cos(a)); }`;

// tileable 3D noise: r billows (worley-perlin), g fine worley, b/a perlin at two scales
const NOISE = /* glsl */`
uniform float uZ; uniform int uN; ${GLHASH}
int md(int a,int p){ a%=p; return a<0?a+p:a; } ivec3 mv(ivec3 a,int p){ return ivec3(md(a.x,p),md(a.y,p),md(a.z,p)); }
float wor(vec3 u,int p){ vec3 q=u*float(p); ivec3 c=ivec3(floor(q)); vec3 f=fract(q); float m=1.; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec3 o=ivec3(x,y,z); vec3 r=vec3(o)+h33(mv(c+o,p)+p*31)-f; m=min(m,dot(r,r)); } return 1.-sqrt(m); }
float gr(ivec3 c,vec3 f,int p,int s){ return dot(h33(mv(c,p)+p*17+s)*2.-1.,f); }
float per(vec3 u,int p,int s){ vec3 q=u*float(p); ivec3 c=ivec3(floor(q)); vec3 f=fract(q), w=f*f*f*(f*(f*6.-15.)+10.); const ivec2 e=ivec2(0,1);
  return mix(mix(mix(gr(c,f,p,s),gr(c+e.yxx,f-vec3(1,0,0),p,s),w.x),mix(gr(c+e.xyx,f-vec3(0,1,0),p,s),gr(c+e.yyx,f-vec3(1,1,0),p,s),w.x),w.y),mix(mix(gr(c+e.xxy,f-vec3(0,0,1),p,s),gr(c+e.yxy,f-vec3(1,0,1),p,s),w.x),mix(gr(c+e.xyy,f-vec3(0,1,1),p,s),gr(c+e.yyy,f-vec3(1),p,s),w.x),w.y),w.z); }
void main(){ vec3 u=vec3(vU,(uZ+.5)/float(uN)); float p=per(u,4,0)*.55+per(u,8,0)*.28+per(u,16,0)*.17, q=per(u,3,90)*.6+per(u,6,90)*.3+per(u,12,90)*.15; float w4=wor(u,5),w8=wor(u,10),w16=wor(u,20); float pn=clamp(p*1.15+.5,0.,1.);
  gl_FragColor=vec4(clamp(mix((w4*.6+w8*.28+w16*.12)*.55,1.,pn)*1.05-.1,0.,1.),w8*.62+w16*.38,clamp(q*1.2+.5,0.,1.),pn); }`;

// clouds: a broken deck at 900 m lit from below its own edge, long streaks above it
const CLOUDS = /* glsl */`
precision highp sampler3D; uniform sampler3D uN3; uniform vec3 uSun; uniform float uSteps; ${GLHASH}${PANO}${SKYFN}
const float R=6371000., B=900., T=2100.;
float shell(vec3 d,float h){ float b=R*d.y, c=R*R-(R+h)*(R+h); return -b+sqrt(max(b*b-c,0.)); }
float rm(float v,float a,float b){ return clamp((v-a)/(b-a),0.,1.); }
float dens(vec3 p,bool fine){ float alt=length(vec3(p.x,p.y+R,p.z))-R, h=(alt-B)/(T-B); if(h<0.||h>1.) return 0.; vec2 s=normalize(uSun.xz); vec2 q=vec2(dot(p.xz,s),dot(p.xz,vec2(-s.y,s.x)));
  float l=length(q); float m=texture(uN3,vec3(q.x/17000.,q.y/34000.,.21)).b*.6+texture(uN3,vec3(q.x/8000.,q.y/12500.,.63)).a*.4; m+=(texture(uN3,vec3(q/70000.,.4)).b-.5)*.5;
  float open=.055*smoothstep(4000.,0.,l); float cov=rm(m-open,.47,.70); if(cov<=0.) return 0.; float top=mix(.25,1.,cov), hh=h/top; if(hh>1.) return 0.; float prof=smoothstep(0.,.10,h)*sqrt(1.-hh);
  float n=texture(uN3,p/2900.+.1).r*.66+texture(uN3,p.zxy/1050.+.3).g*.34; float d=rm(n,1.-cov*prof*1.25,1.); if(fine&&d>0.){ float e=texture(uN3,p/380.).g; d=rm(d,(1.-e)*.42*(1.-d),1.); } return min(d*2.6,1.); }
void main(){ vec3 d=uv2dir(vU); vec3 col=vec3(0.); float Tr=1.; float mu=dot(d,uSun), jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  if(d.y>-.004){ float t0=shell(d,B), t1=min(shell(d,T),t0+26000.); float st=(t1-t0)/uSteps, t=t0+st*(.25+.5*jit), zw=0., zs=0.; float ph=.42+1.5*pow(max(mu,0.),4.)+2.6*pow(max(mu,0.),50.);
    if(t0<90000.) for(int i=0;i<int(uSteps);i++){ vec3 p=d*t; float x=dens(p,t<16000.); if(x>0.){ float alt=length(vec3(p.x,p.y+R,p.z))-R, h=(alt-B)/(T-B); float od=0., ls=90.; vec3 lp=p; for(int j=0;j<5;j++){ lp+=normalize(vec3(uSun.x,-.050,uSun.z))*ls; od+=dens(lp,false)*ls; ls*=1.9; }
        float s=exp(-od*.0072)+.40*exp(-od*.0016); float dT=min(st,900.); float a=1.-exp(-x*dT*.0085); vec3 warm=mix(vec3(1.25,.36,.115),vec3(1.15,.50,.27),h); float side=.30+.70*pow(.5+.5*mu,1.5);
        vec3 L=warm*s*ph*side*1.15+mix(vec3(.040,.042,.082),vec3(.060,.082,.165),h)*(.75+.5*(1.-x)); col+=Tr*a*L; zw+=Tr*a; zs+=Tr*a*t; Tr*=1.-a; if(Tr<.015) break; } t+=st; }
    float z=zw>0.?zs/zw:0., hz=exp(-z/42000.)*smoothstep(-.004,.03,d.y); col*=hz; Tr=1.-(1.-Tr)*hz;
    float tc=shell(d,8500.); if(tc<170000.){ vec2 s=normalize(uSun.xz); vec2 c=vec2(dot(d.xz,s),dot(d.xz,vec2(-s.y,s.x)))*tc/1000.; vec2 w=vec2(texture(uN3,vec3(c/110.,.2)).b,texture(uN3,vec3(c/110.,.7)).b)-.5; c+=w*30.; float f=0.,am=.5; vec2 k=vec2(c.x/40.,c.y/190.); for(int i=0;i<5;i++){ f+=am*texture(uN3,vec3(k,.3+float(i)*.17)).a; k=k*vec2(2.05,1.9)+w*.3; am*=.5; }
      float ci=rm(f+(texture(uN3,vec3(c/260.,.5)).b-.5)*.7,.46,.88); ci=ci*ci*.55*exp(-tc/95000.); vec3 cc=mix(vec3(.115,.085,.155),vec3(1.25,.40,.20),pow(.5+.5*mu,4.)); col+=Tr*ci*cc; Tr*=1.-ci; } }
  vec4 o=vec4(sqrt(clamp(col/4.,0.,1.)),1.-Tr); gl_FragColor=o+(vec4(jit,fract(jit*7.13),fract(jit*13.7),fract(jit*29.3))-.5)/255.; }`;

const AURORA = /* glsl */`
uniform sampler2D uAur; uniform float uT, uAu;
// curtains hung along drifting bands, stretched into rays, brightest at the lower hem
vec3 aurora(vec3 d){ vec2 s=normalize(uSun.xz); float back=smoothstep(.35,-.55,dot(d.xz,s)/max(length(d.xz),1e-3)); if(uAu*back<=0.||d.y<.03) return vec3(0.); vec3 c=vec3(0.);
  for(int i=0;i<16;i++){ float h=1.+float(i)*.075; vec2 p=d.xz/(d.y+.09)*h; vec2 q=p*.052; vec4 a=texture(uAur,q+vec2(uT*.0011,uT*.0004)); vec2 w=(a.xy-.5)*.42; float b=texture(uAur,q*.55+w+vec2(-uT*.0007,uT*.0005)).z; float r=1.-abs(b*2.-1.); r=smoothstep(.90,1.,r); r*=smoothstep(.42,.62,a.w); float ray=.18+1.1*smoothstep(.35,.75,texture(uAur,p*.42+w*2.+uT*.002).x); float f=float(i)/15.;
    c+=r*ray*mix(vec3(.05,.62,.30),vec3(.26,.10,.50),smoothstep(.15,.95,f))*exp(-f*2.3)*smoothstep(0.,.08,f+.03); }
  return c*.15*back*uAu*smoothstep(.03,.24,d.y)*smoothstep(1.,.5,d.y); }`;
const SKYF = /* glsl */`
in vec3 vD; uniform sampler2D uPano; uniform float uEnv, uStar; uniform vec3 uSun; uniform vec3 uDeep; ${GLHASH}${PANO}${SKYFN}${AURORA}
float star(vec3 d,float N,float th,float px){ vec3 a=abs(d); int x=a.x>a.y?(a.x>a.z?0:2):(a.y>a.z?1:2); vec2 f=(x==0?d.yz:x==1?d.xz:d.xy)/a[x]*N; ivec2 c=ivec2(floor(f)), o=c+ivec2(911+x*517,77+(d[x]<0.?3000:0)); float k=h21(o+ivec2(5,313)); if(k<th) return 0.; vec2 g=(vec2(c)+.2+.6*h22(o))/N; float sg=sign(d[x]); vec3 q=normalize(x==0?vec3(sg,g):x==1?vec3(g.x,sg,g.y):vec3(g,sg))-d; float b=(k-th)/(1.-th); return exp(-dot(q,q)/(px*px))*(.05+.95*b*b*b*b*b); }
void main(){ vec3 d=normalize(vD); vec3 sk=skyGrad(vec3(d.x,max(d.y,.008),d.z)); vec4 k=textureLod(uPano,dir2uv(d),0.); float tr=1.-k.a; vec3 c=sk+aurora(d);
  float mu=max(dot(d,uSun),0.); 
  if(uStar>0.){ float dark=smoothstep(.34,.05,dot(sk,vec3(.3,.5,.2)))*smoothstep(.03,.22,d.y); if(dark>0.){ float px=length(fwidth(d))*.42; c+=dark*(star(d,34.,.80,px*1.25)*vec3(1.,.95,.86)*2.2+star(d.zxy,80.,.80,px)*.7*vec3(.75,.86,1.))*(1.+.35*sin(uT*2.+d.x*700.)); } float w=fwidth(mu)+1e-7; c+=vec3(1.,.50,.18)*26.*smoothstep(.999962-w,.999962+w,mu); }
  c+=vec3(1.,.44,.14)*(.9*pow(mu,900.)); c=c*tr+k.rgb*k.rgb*4.*vec3(.60,.50,.50); if(uEnv>.5) c=mix(c,uDeep,smoothstep(.03,-.08,d.y)); else c+=(h21(ivec2(gl_FragCoord.xy))-.5)*.0025;
  gl_FragColor=vec4(c,1.);
  #ifdef FINAL
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #endif
}`;
// long low fog banks: instanced soft slabs of stacked noise, thinned near the lens and near the sea
const FOGV = /* glsl */`in vec4 a,b; uniform vec2 uWind; uniform float uT; out vec2 vP; out vec3 vW; flat out vec4 vB; out float vF;
void main(){ vec3 c=a.xyz; c.xz=cameraPosition.xz+mod(c.xz+uWind*uT-cameraPosition.xz+4000.,8000.)-4000.; vec3 v=c-cameraPosition; float d=length(v.xz); vec2 h=v.xz/max(d,1.); vec3 r=vec3(-h.y,0.,h.x); vP=position.xy; vB=b; vW=c+r*position.x*a.w; vW.y=c.y+(position.y*.5+.5)*b.x; vF=b.y*smoothstep(a.w*.25,a.w*.9,d)*smoothstep(4000.,3000.,d); gl_Position=vF<.004?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const FOGF = /* glsl */`precision highp sampler3D; in vec2 vP; in vec3 vW; flat in vec4 vB; in float vF; uniform sampler3D uN3; uniform float uT; ${hazeChunk}
void main(){ vec3 q=vec3(vP.x*vB.z,vP.y*vB.z*.16,vB.w+uT*.004); float n=texture(uN3,q*.5).b*.55+texture(uN3,q*1.7+vec3(uT*.003,0.,0.)).a*.45; float y=vP.y*.5+.5, e=1.-abs(vP.x); float a=smoothstep(.30,.72,n+.30*(1.-y)-.12)*smoothstep(0.,.45,e)*smoothstep(0.,.10,y)*pow(1.-y,.8)*vF; if(a<.003) discard;
  vec3 V=normalize(vW-cameraPosition); float mu=max(dot(V,uSun),0.); vec3 c=skyGrad(normalize(vec3(V.x,.045,V.z)))*.85+vec3(.075,.090,.140)*(.6+.8*n)+vec3(1.,.36,.12)*(pow(mu,5.)*.30*(.4+n)+pow(mu,40.)*.4); c=haze(c,vW); gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*a,a); }`;

export class SeaSky {
  constructor(renderer, scene, baker, q = 1, o = {}) { this.r = renderer; this.scene = scene; this.b = baker; this.q = q; this.o = { aurora: .8, ...o }; this.sunDir = SUN; const s = this.sun = new THREE.DirectionalLight(SUNCOL, SUNPOW); s.position.copy(SUN).multiplyScalar(180); s.castShadow = true; const m = q < .7 ? 1024 : 2048; s.shadow.mapSize.set(m, m); s.shadow.bias = -.0006; s.shadow.normalBias = .04; const c = s.shadow.camera; c.near = 1; c.far = 420; c.left = c.bottom = -50; c.right = c.top = 50; scene.add(s, s.target); this.k = 0; this.hazeChunk = hazeChunk; this.hazeUniforms = hazeUniforms; this.fogColor = new THREE.Color(.16, .15, .22); }
  async build(prog = () => { }) {
    const b = this.b, q = this.q, n = q >= .5 ? 96 : 64; const n3 = this.n3 = new THREE.WebGL3DRenderTarget(n, n, n, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), tx = n3.texture; tx.wrapS = tx.wrapT = tx.wrapR = THREE.RepeatWrapping;
    const nm = b.mat(NOISE, { uZ: { value: 0 }, uN: { value: n } }); for (let z = 0; z < n; z++) { nm.uniforms.uZ.value = z; b.pass(n3, nm, z); if (z % 8 === 7) { await b.pace(1); prog(.2 * z / n); } } nm.dispose();
    // one 2D slice of the same noise for the aurora
    this.aur = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); const am = b.mat('precision highp sampler3D; uniform sampler3D uN3; void main(){ gl_FragColor=vec4(texture(uN3,vec3(vU,.15)).b,texture(uN3,vec3(vU,.5)).b,texture(uN3,vec3(vU,.8)).b,texture(uN3,vec3(vU*3.,.35)).a); }', { uN3: { value: tx } }); b.pass(this.aur, am); am.dispose(); await b.pace(0);
    const S = this.o.skySize || (q >= .9 ? 2048 : q >= .6 ? 1280 : 768); this.pano = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false }); const cm = b.mat(CLOUDS, { uN3: { value: tx }, uSun: hazeUniforms.uSun, uSteps: { value: q >= .9 ? 110 : 64 } }); await b.tiles(this.pano, cm, 256, f => prog(.2 + f * .65)); cm.dispose();
    const g = b.tri.geometry, U = this.U = { uPano: { value: this.pano.texture }, uSun: hazeUniforms.uSun, uAur: { value: this.aur.texture }, uT: { value: 0 }, uAu: { value: this.o.aurora }, uDeep: { value: new THREE.Color(.018, .040, .058) } }; const vs = 'out vec3 vD; void main(){ vec4 v=inverse(projectionMatrix)*vec4(position.xy,1.,1.); vD=(vec4(v.xyz/v.w,0.)*viewMatrix).xyz; gl_Position=vec4(position.xy,1.,1.); }';
    const mk = (env, star, fin) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: SKYF, uniforms: { ...U, uEnv: { value: env }, uStar: { value: star } }, defines: fin ? { FINAL: 1 } : {}, depthWrite: false, depthFunc: THREE.LessEqualDepth });
    this.mesh = new THREE.Mesh(g, mk(0, 1, true)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 50; this.scene.add(this.mesh);
    const M = q >= .9 ? 1024 : 512; this.mapRT = new THREE.WebGLRenderTarget(M, M, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.map = this.mapRT.texture; this.mapSize = M;
    this.mapMat = new THREE.ShaderMaterial({ vertexShader: 'out vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: SKYF.replace('in vec3 vD;', 'in vec2 vU;').replace('void main(){ vec3 d=normalize(vD);', 'void main(){ vec3 d=normalize(uv2dir(vU));'), uniforms: { ...U, uEnv: { value: 0 }, uStar: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false }); b.pass(this.mapRT, this.mapMat); await b.pace(0);
    const es = new THREE.Scene(), em = new THREE.Mesh(g, mk(1, 0, true)); em.frustumCulled = false; es.add(em); const pg = new THREE.PMREMGenerator(this.r); this.envRT = pg.fromScene(es, 0, .1, 10); pg.dispose(); em.material.dispose(); this.env = this.envRT.texture; this.scene.environment = this.env; await b.pace(0); prog(1);
  }
  // fog banks go into the pass that draws the sea, after the water
  fog(into) {
    const A = [], B = []; let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647; const n = this.q >= .9 ? 34 : 16; for (let i = 0; i < n; i++) { const w = 320 + r() * 760; A.push(r() * 8000, -2, r() * 8000, w); B.push(26 + r() * 80, .5 + r() * .5, 1.2 + r() * 1.8, r() * 9); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = n;
    this.banks = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: FOGV, fragmentShader: FOGF, side: THREE.DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...hazeUniforms, uN3: { value: this.n3.texture }, uT: this.U.uT, uWind: { value: new THREE.Vector2(2.4, 1.1) } } })); this.banks.frustumCulled = false; this.banks.renderOrder = 60; into.add(this.banks); return this.banks;
  }
  // focus: where the shadows should be sharp; half: half-width of the shadowed area in metres
  update(cam, t, focus, half = 48) { this.U.uT.value = t; if (this.U.uAu.value > 0 && this.k++ % (this.q >= .9 ? 6 : 20) === 0) this.b.pass(this.mapRT, this.mapMat); if (focus) { const s = this.sun, c = s.shadow.camera; if (c.right !== half) { c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); } const tx = half * 2 / s.shadow.mapSize.x * 4; s.target.position.set(Math.round(focus.x / tx) * tx, Math.round(focus.y / tx) * tx, Math.round(focus.z / tx) * tx); s.position.copy(s.target.position).addScaledVector(SUN, 200); } }
  dispose() { for (const m of [this.mesh, this.banks]) if (m) { m.parent?.remove(m); m.geometry.dispose(); m.material.dispose(); } this.scene.remove(this.sun, this.sun.target); for (const r of [this.n3, this.aur, this.pano, this.mapRT, this.envRT]) r?.dispose(); this.mapMat?.dispose(); }
}
