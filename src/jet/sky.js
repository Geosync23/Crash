// Sky: analytic golden-hour gradient, a once-baked raymarched cloud panorama, aerial haze, and low drifting wisps.
import * as THREE from 'three';
import { LOOK } from './maps.js';
import { townUniforms } from './town-shade.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const ELEV = 16.5 * Math.PI / 180, AZ = 57 * Math.PI / 180;              // sun: ahead and to the right (+z) of the +x flight path
export const SUN = V3(Math.cos(ELEV) * Math.cos(AZ), Math.sin(ELEV), Math.cos(ELEV) * Math.sin(AZ));

export const GLHASH = /* glsl */`
uint uh(uint n){ n=n*747796405u+2891336453u; n=((n>>((n>>28u)+4u))^n)*277803737u; return (n>>22u)^n; }
float h21(ivec2 p){ return float(uh(uint(p.x)^uh(uint(p.y)))>>8u)/16777216.; }
vec2 h22(ivec2 p){ uint a=uh(uint(p.x)^uh(uint(p.y))); return vec2(a&65535u,a>>16u)/65535.; }
vec3 h33(ivec3 p){ uint a=uh(uint(p.x)^uh(uint(p.y)^uh(uint(p.z)))); uint b=uh(a); return vec3(a&65535u,a>>16u,b&65535u)/65535.; }
`;

// Clear-sky radiance; the haze takes its colour from the same function so terrain dissolves into the horizon exactly.
const SKYFN = /* glsl */`
uniform vec3 uPal[7];
vec3 skyGrad(vec3 d){
  float y=max(d.y,0.), mu=dot(d,uSun); vec2 h=d.xz/max(length(d.xz),1e-4), s=normalize(uSun.xz);
  float az=.5+.5*dot(h,s)*(1.-smoothstep(.6,1.,y));
  vec3 zen=mix(uPal[0],uPal[1],az), mid=mix(uPal[2],uPal[3],az*az), hor=mix(uPal[4],uPal[5],az*az*(.35+.65*az));
  vec3 c=mix(hor,mid,1.-exp(-y*7.)); c=mix(c,zen,1.-exp(-y*2.1));
  float m=max(mu,0.); m*=m; float m4=m*m, m16=m4*m4*m4*m4;
  return c+uPal[6]*(.10*m4+.30*m16);
}`;

export const hazeUniforms = { ...townUniforms, uPal: { value: LOOK.valley.pal.map(p => V3(...p)) }, uSun: { value: SUN.clone() }, uHaze: { value: new THREE.Vector4(1 / 7000, 1 / 750, 6000, 7900) } };   // density, inverse scale height, fade-out start/end
// change the light: SUN and the shared uniforms are updated in place, so every material follows
export function setLook(L) { SUN.set(...L.sun).normalize(); hazeUniforms.uSun.value.copy(SUN); hazeUniforms.uHaze.value.set(...L.haze); L.pal.forEach((p, i) => hazeUniforms.uPal.value[i].set(...p)); }
export const hazeChunk = /* glsl */`
uniform vec3 uSun; uniform vec4 uHaze;
${SKYFN}
vec3 haze(vec3 col, vec3 wp){
  vec3 v=wp-cameraPosition; float d=length(v); vec3 r=v/max(d,1e-3);
  float k=v.y*uHaze.y, a=abs(k)<1e-3?1.:(1.-exp(-k))/k;
  float f=1.-exp(-d*uHaze.x*a*exp(-max(cameraPosition.y,0.)*uHaze.y)); f=max(f,smoothstep(uHaze.z,uHaze.w,d));
  vec3 hz=skyGrad(normalize(vec3(r.x,max(r.y,0.)*.6+.015,r.z)));
  return mix(col,mix(hz*vec3(.84,.90,1.0),hz,f*f),f);
}`;

const FS = 'out vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
// Runs full-screen shader passes, optionally sliced into scissored tiles paced by GPU fences so nothing hangs a phone.
export class Baker {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.scene.add(this.tri); this.ch = new MessageChannel(); this.fences = []; this.last = performance.now();
  }
  yield() { return new Promise(r => { this.ch.port1.onmessage = r; this.ch.port2.postMessage(0); }).then(() => { this.last = performance.now(); }); }
  async breathe(ms = 12) { if (performance.now() - this.last > ms) await this.yield(); }
  async pace(depth = 1) {                                               // wait until at most `depth` submissions are outstanding
    const gl = this.r.getContext(), f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (gl.isContextLost()) throw new Error('WebGL context lost while building the world'); if (f) this.fences.push(f); await this.yield();
    const t0 = performance.now();
    while (this.fences.length > depth) {
      const s = gl.clientWaitSync(this.fences[0], 0, 0);
      if (s === gl.TIMEOUT_EXPIRED && performance.now() - t0 < 4000) { await new Promise(r => setTimeout(r, 1)); continue; }
      gl.deleteSync(this.fences.shift());
    }
  }
  mat(frag, uniforms = {}, o = {}) { return new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: 'in vec2 vU;\n' + frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o }); }
  draw(rt, scene = this.scene, cam = this.cam, layer = 0, clear = false) {
    const R = this.r, a = R.autoClear, t = R.getRenderTarget(), s = R.shadowMap.autoUpdate; R.autoClear = clear; R.shadowMap.autoUpdate = false; R.setRenderTarget(rt, layer); R.render(scene, cam); R.setRenderTarget(t); R.autoClear = a; R.shadowMap.autoUpdate = s;
  }
  pass(rt, mat, layer = 0) { this.tri.material = mat; this.draw(rt, this.scene, this.cam, layer); }
  async tiles(rt, mat, size, prog, layer = 0) {                                    // tile height adapts to the measured GPU speed
    const W = rt.width, H = rt.height; let y = 0, x = 0; rt.scissorTest = true; let sz = size, h = sz;
    while (y < H) {
      const t = performance.now(); rt.scissor.set(x, y, Math.min(sz, W - x), Math.min(h, H - y)); this.pass(rt, mat, layer); await this.pace(0); const ms = performance.now() - t;
      x += sz; if (x >= W) { x = 0; y += h; if (ms < 9 && sz < W) sz = Math.min(W, sz * 2); else if (ms > 40 && sz > 128) sz >>= 1; h = Math.min(sz, 512); }
      prog && prog(Math.min(1, (y + h * x / W) / H));
    }
    rt.scissorTest = false;
  }
}

const NOISE3 = /* glsl */`
uniform float uZ; uniform int uN;
${GLHASH}
int md(int a,int p){ a%=p; return a<0?a+p:a; }
ivec3 mv(ivec3 a,int p){ return ivec3(md(a.x,p),md(a.y,p),md(a.z,p)); }
float wor(vec3 u,int p){ vec3 q=u*float(p); ivec3 c=ivec3(floor(q)); vec3 f=fract(q); float m=1.; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec3 o=ivec3(x,y,z); vec3 r=vec3(o)+h33(mv(c+o,p)+p*31)-f; m=min(m,dot(r,r)); } return 1.-sqrt(m); }
float gr(ivec3 c,vec3 f,int p){ return dot(h33(mv(c,p)+p*17)*2.-1.,f); }
float per(vec3 u,int p){ vec3 q=u*float(p); ivec3 c=ivec3(floor(q)); vec3 f=fract(q), w=f*f*f*(f*(f*6.-15.)+10.); const ivec2 e=ivec2(0,1);
  return mix(mix(mix(gr(c,f,p),gr(c+e.yxx,f-vec3(1,0,0),p),w.x),mix(gr(c+e.xyx,f-vec3(0,1,0),p),gr(c+e.yyx,f-vec3(1,1,0),p),w.x),w.y),
             mix(mix(gr(c+e.xxy,f-vec3(0,0,1),p),gr(c+e.yxy,f-vec3(1,0,1),p),w.x),mix(gr(c+e.xyy,f-vec3(0,1,1),p),gr(c+e.yyy,f-vec3(1),p),w.x),w.y),w.z); }
void main(){ vec3 u=vec3(vU,(uZ+.5)/float(uN));
  float p=per(u,4)*.55+per(u,8)*.28+per(u,16)*.14+per(u,32)*.07; float w4=wor(u,4),w8=wor(u,8),w16=wor(u,16),w32=wor(u,30);
  float wf=w4*.625+w8*.25+w16*.125; float pn=clamp(p*1.1+.5,0.,1.);
  gl_FragColor=vec4(clamp(mix(wf*.55,1.,pn)*1.05-.1,0.,1.),wf,w8*.6+w16*.28+w32*.12,pn); }`;

// Panorama layout: hemi-octahedral square, elevation warped so the horizon gets the most texels. No seam, no pole.
export const PANO = /* glsl */`
const float E0=-.07;
vec2 dir2uv(vec3 d){ float e=(asin(clamp(d.y,-1.,1.))-E0)/(1.5707963-E0); e=clamp(e,0.,1.); float r=1.-(e<=0.?0.:e*(1.7-.7*e));
  vec2 q=d.xz/max(abs(d.x)+abs(d.z),1e-5)*r; return vec2(q.x+q.y,q.x-q.y)*.5+.5; }
vec3 uv2dir(vec2 u){ u=u*2.-1.; vec2 q=vec2(u.x+u.y,u.x-u.y)*.5; float r=abs(q.x)+abs(q.y); float k=1.-min(r,1.); float e=(1.7-sqrt(max(2.89-2.8*k,0.)))/1.4; float a=E0+e*(1.5707963-E0);
  vec2 h=normalize(q+vec2(1e-6,0.)); return vec3(h.x*cos(a),sin(a),h.y*cos(a)); }`;

const CLOUDBAKE = /* glsl */`
precision highp sampler3D;
uniform sampler3D uN3; uniform vec3 uSun, uCl[5]; uniform vec2 uOff; uniform float uSteps, uClear;
${GLHASH}${PANO}
const float R=6371000., B=1050., T=3500.;
float shell(vec3 d,float h){ float b=(R+150.)*d.y, c=(R+150.)*(R+150.)-(R+h)*(R+h); return -b+sqrt(max(b*b-c,0.)); }
float rm(float v,float a,float b){ return clamp((v-a)/(b-a),0.,1.); }
// x: coverage, y: tower height 0..1
vec2 weather(vec2 p){ vec2 q=p+uOff; float a=texture(uN3,vec3(q/25000.,.13)).a, b=texture(uN3,vec3(q.yx/11000.,.61)).a, c=texture(uN3,vec3(q/47000.,.37)).a;
  float m=a*.62+b*.38; float o=length(p); float cov=rm(m+(c-.5)*.35-.13*(1.-smoothstep(1500.,7500.,o)),.50+uClear,.71+uClear); cov=cov<.16?0.:cov; return vec2(cov,clamp(pow(cov,.8)*1.05+(c-.5)*.9,.14,1.)); }
float raw=0.;
float dens(vec3 p,float lod){ raw=0.;
  float alt=length(vec3(p.x,p.y+R,p.z))-R, h=(alt-B)/(T-B); if(h<0.||h>1.) return 0.;
  vec2 w=weather(p.xz); if(w.x<=0.) return 0.; float top=w.y; float hh=h/top; if(hh>1.) return 0.;
  float prof=smoothstep(0.,.035/top,h)*pow(1.-hh*hh,.7); 
  vec3 q=p+vec3(1.,0.,.35)*h*500.;
  float n=texture(uN3,q/3900.).r*.62+texture(uN3,q.zxy/1450.+.3).g*.38;
  float d=rm(n,1.-w.x*prof*1.32-.02,1.)*1.0; if(d<=0.) return 0.; raw=d;
  if(lod<1.){ float e=texture(uN3,q/520.+.17).b*.62+texture(uN3,q/149.).b*.38; e=mix(1.-e,e,clamp(hh*5.,0.,1.)); d=rm(d,(1.-e)*mix(.42,.30,hh)*(1.-d*.8),1.); }
  return clamp(d*3.2,0.,1.)*mix(.55,1.,clamp(hh*2.5,0.,1.)); }
float hg(float c,float g){ float k=1.+g*g-2.*g*c; return (1.-g*g)/(k*sqrt(k)); }
void main(){
  vec3 d=uv2dir(vU); vec3 col=vec3(0.); float Tr=1.; 
  float mu=dot(d,uSun); float jit=h21(ivec2(gl_FragCoord.xy));
  if(d.y>-.012){
    float t0=shell(d,B), t1=shell(d,T); t1=min(t1,t0+32000.); float lim=95000.; float zw=0., zs=0.;
    if(t0<lim){ float dt0=30.; float t=t0; float sig=.030; int emp=0; bool fine=false; float lo=t0; float cs=dt0*2.2;
      for(int i=0;i<260;i++){ if(t>t1||Tr<.012) break; vec3 p=d*t+vec3(0.,150.,0.); float lod=t>45000.?1.:0.;
        if(!fine){ float dc=dens(p,1.); if(dc>0.){ float a=max(t-cs,lo),b=t; for(int j=0;j<5;j++){ float m=.5*(a+b); if(dens(d*m+vec3(0.,150.,0.),1.)>0.) b=m; else a=m; } t=a; fine=true; emp=0; dt0=10.+t*.0012; } else { cs=70.+t*.011; t+=cs; } continue; }
        float x=dens(p,lod), rw=raw;
        if(x>0.){ emp=0; float alt=length(vec3(p.x,p.y+R,p.z))-R, h=(alt-B)/(T-B);
          float od=0., ls=45.; vec3 lp=p; for(int j=0;j<6;j++){ lp+=uSun*ls; od+=dens(lp,j<2?lod:1.)*ls; ls*=1.75; }
          od*=sig; float s=0.; float a=1.,b=1.,c=1.; for(int o=0;o<4;o++){ s+=a*exp(-od*b)*mix(hg(mu,.72*c),hg(mu,-.22*c),.62); a*=.50; b*=.32; c*=.5; }
          float ex=x*sig*dt0; float powd=1.-.8*exp(-x*sig*170.); powd=mix(powd,1.,.35+.65*max(mu,0.));
          float up=clamp(h/.75,0.,1.);
          vec3 amb=mix(uCl[1],uCl[2],up)*(.5+.5*exp(-x*2.));
          amb+=uCl[3]*(1.-up)*.7;
          vec3 L=uCl[0]*s*powd+amb*.72;
          float tr=exp(-ex); float g=Tr*(1.-tr); col+=L*g; zw+=g; zs+=g*t; Tr*=tr; }
        else if(rw>0.) emp=0; else if(++emp>3) { fine=false; lo=t; }
        t+=dt0; dt0=min(dt0*1.22,(34.+t*.005)*uSteps); } }
    // fade distant cloud into the sky behind it
    float z=zw>0.?zs/zw:0.; float hz=exp(-z/30000.)*smoothstep(-.012,.02,d.y); col*=hz; Tr=1.-(1.-Tr)*hz;
    // cirrus: warped, stretched filaments at 9 km
    float tc=shell(d,9000.); if(tc<160000.){ vec2 c=(d.xz*tc+uOff*3.)/1000.; mat2 M=mat2(.86,-.5,.5,.86); c=M*c; vec2 wq=vec2(texture(uN3,vec3(c/95.,.2)).a,texture(uN3,vec3(c/95.,.7)).a)-.5; c+=wq*26.;
      float f=0.,am=.5; vec2 s=vec2(c.x/150.,c.y/34.); for(int i=0;i<5;i++){ f+=am*texture(uN3,vec3(s,.31+float(i)*.17)).a; s=s*vec2(2.1,1.9)+wq*.25; am*=.5; }
      float cv=texture(uN3,vec3(c/210.,.5)).a; float ci=rm(f+(cv-.5)*.75,.47,.86); ci=ci*ci*.62*exp(-tc/70000.);
      vec3 cc=uCl[4]*(.70+.25*hg(mu,.5)); col+=Tr*ci*cc; Tr*=1.-ci; }
  }
  vec4 o=vec4(sqrt(clamp(col/4.,0.,1.)),1.-Tr); gl_FragColor=o+(vec4(jit,fract(jit*7.13),fract(jit*13.7),fract(jit*29.3))-.5)/255.; }`;

export const SKYFRAG = /* glsl */`
in vec3 vD; uniform sampler2D uPano; uniform float uEnv, uDisc; uniform vec3 uSun; uniform vec3 uGroundCol, uDisc3, uCore;
${GLHASH}${PANO}${SKYFN}
void main(){ vec3 d=normalize(vD); vec3 c=skyGrad(vec3(d.x,max(d.y,.015),d.z)); vec4 k=textureLod(uPano,dir2uv(d),0.); float a=k.a; vec3 kc=k.rgb*k.rgb*4.;
  float mu=max(dot(d,uSun),0.); float tr=1.-a;
  c+=uDisc3*(.55*pow(mu,120.)+1.6*pow(mu,1400.))*uDisc; c+=uCore*48.*smoothstep(.999945,.999972,mu)*uDisc*tr*tr;
  c=c*tr+kc; if(uEnv>.5) c=mix(c,uGroundCol,smoothstep(.02,-.10,d.y)*(d.y<-.02?1.:.85));
  else c+=(h21(ivec2(gl_FragCoord.xy))-.5)*.004;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// One 2x2 atlas of small raymarched puffs: rg = lit from right/up, b = thickness, a = alpha.
const PUFFBAKE = /* glsl */`
precision highp sampler3D; uniform sampler3D uN3;
float D(vec3 p,float s){ vec3 q=p*vec3(1.,1.75,1.); float r=length(q); float n=texture(uN3,p*.23+s).r*.55+texture(uN3,p*.55+s*1.7).g*.45, e=texture(uN3,p*1.5+s).b;
  float d=(1.-r*1.12)*.80+(n-.64)*2.1-(1.-e)*.55; return clamp(d*1.3,0.,1.)*smoothstep(1.,.72,max(abs(p.x),abs(p.y)*1.3)); }
void main(){ vec2 t=vU*2.; vec2 c=floor(t); vec2 p=fract(t)*2.-1.; float s=c.x*.31+c.y*.57+.11; float T=1.,R=0.,U=0.,F=0.; const float ds=2./30.;
  for(int i=0;i<30;i++){ vec3 q=vec3(p,1.-(float(i)+.5)*ds); float x=D(q,s); if(x>0.){ float a=0.,b=0.; for(int j=1;j<=4;j++){ float l=float(j)*.12; a+=D(q+vec3(l,0,0),s); b+=D(q+vec3(0,l,0),s); }
    float e=1.-exp(-x*ds*3.6); R+=T*e*exp(-a*.42); U+=T*e*exp(-b*.42); T*=1.-e; } }
  float A=1.-T; gl_FragColor=vec4(A>0.?R/A:.5,A>0.?U/A:.5,T,A); }`;

export class Sky {
  constructor(renderer, scene, baker, q, tile, size, look = LOOK.valley) { this.look = look; this.size = size; this.r = renderer; this.scene = scene; this.b = baker; this.q = q; this.T = tile; this.drift = new THREE.Vector2(); this.off = new THREE.Vector2(...look.off); }
  async build(prog) {
    const b = this.b, q = this.q, n = q >= .5 ? 128 : 64;
    const n3 = this.n3 = new THREE.WebGL3DRenderTarget(n, n, n, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); const tx = n3.texture; tx.wrapS = tx.wrapT = tx.wrapR = THREE.RepeatWrapping;
    const nm = b.mat(NOISE3, { uZ: { value: 0 }, uN: { value: n } }); for (let z = 0; z < n; z++) { nm.uniforms.uZ.value = z; b.pass(n3, nm, z); if (z % 8 === 7) await b.pace(1); } nm.dispose(); prog(.08);
    this.puff = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const pm = b.mat(PUFFBAKE, { uN3: { value: tx } }); b.pass(this.puff, pm); pm.dispose(); await b.pace(0); prog(.1);
    const S = this.size = Math.min(this.size || 1e9, this.r.capabilities.maxTextureSize, q >= .9 ? 2560 : q >= .6 ? 2048 : q >= .3 ? 1280 : 768);
    this.pano = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false, generateMipmaps: false }); const cm = b.mat(CLOUDBAKE, { uN3: { value: tx }, uSun: hazeUniforms.uSun, uOff: { value: this.off }, uSteps: { value: q >= .9 ? 1 : 1.35 }, uClear: { value: this.look.clear }, uCl: { value: this.look.cloud.map(c => V3(...c)) } });
    await b.tiles(this.pano, cm, 256, f => prog(.1 + f * .85)); cm.dispose(); n3.dispose();
    // sky triangle drawn at the far plane after the opaque world
    const g = b.tri.geometry, u = this.U = { uPal: hazeUniforms.uPal, uPano: { value: this.pano.texture }, uEnv: { value: 0 }, uDisc: { value: 1 }, uSun: hazeUniforms.uSun, uGroundCol: { value: V3(...this.look.under) }, uDisc3: { value: V3(...this.look.disc) }, uCore: { value: V3(...this.look.core) } };
    const vs = 'out vec3 vD; void main(){ vec4 v=inverse(projectionMatrix)*vec4(position.xy,1.,1.); vD=(vec4(v.xyz/v.w,0.)*viewMatrix).xyz; gl_Position=vec4(position.xy,1.,1.); }';
    const mk = env => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: SKYFRAG, uniforms: { ...u, uEnv: { value: env }, uDisc: { value: 1 - env } }, depthWrite: false, depthFunc: THREE.LessEqualDepth });
    this.mesh = new THREE.Mesh(g, mk(0)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 50; this.scene.add(this.mesh);
    const es = new THREE.Scene(), em = new THREE.Mesh(g, mk(1)); em.frustumCulled = false; es.add(em); const pg = new THREE.PMREMGenerator(this.r); this.envRT = pg.fromScene(es, 0, .1, 10); pg.dispose(); em.material.dispose(); this.env = this.envRT.texture; await b.pace(0);
    this.wisps(); prog(1);
  }
  // Low cloud puffs, periodic in the tile, wrapped around the camera in the vertex shader.
  wisps() {
    const T = this.T, A = [], B = []; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < this.look.low[1]; i++) { const x = r() * T, z = r() * T - T / 2, y = this.look.low[0] + r() * 150 + (Math.abs(z) > 700 ? 40 + r() * 90 : 0), w = 60 + r() * 70, n = 3 + (r() * 5 | 0); for (let k = 0; k < n; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * w * 1.25; A.push(x + Math.cos(a) * d * 1.5, y + (r() - .35) * w * .28, z + Math.sin(a) * d, w * (.45 + r() * .75)); B.push(r() * 4 | 0, .45 + r() * .5, r() < .5 ? 1 : -1, r()); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...hazeUniforms, uT: { value: this.puff.texture }, uDrift: { value: this.drift }, uWs: { value: V3(...this.look.wisp) } },
      vertexShader: /* glsl */`in vec4 a,b; uniform vec2 uDrift; out vec2 vP; flat out vec4 vB; out vec3 vW; out float vF; flat out vec3 vR; flat out vec3 vUp;
        void main(){ vec3 c=a.xyz; c.xz=cameraPosition.xz+mod(c.xz+uDrift-cameraPosition.xz+${T / 2}.,${T}.)-${T / 2}.; vec3 v=c-cameraPosition; float d=length(v); v/=d;
          vF=b.y*smoothstep(a.w*.55,a.w*2.2,d)*smoothstep(1900.,1300.,length(c.xz-cameraPosition.xz)); 
          vec3 r=normalize(cross(v,vec3(0,1,0))+vec3(1e-4,0,0)), u=cross(r,v); vR=r; vUp=u; vP=position.xy; vB=b; vec2 q=position.xy; vW=c+(r*q.x*b.z+u*q.y*.8)*a.w; gl_Position=vF<.004?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      fragmentShader: /* glsl */`in vec2 vP; flat in vec4 vB; in vec3 vW; in float vF; flat in vec3 vR; flat in vec3 vUp; uniform sampler2D uT; uniform vec3 uWs; ${hazeChunk}
        void main(){ vec2 o=vec2(mod(vB.x,2.),floor(vB.x*.5)); vec2 q=clamp(vP*.5+.5,.006,.994); vec4 t=texture(uT,(o+q)*.5); float a=t.a*t.a*(1.7-.7*t.a)*vF; if(a<.004) discard;
          vec3 V=normalize(vW-cameraPosition); float mu=dot(V,uSun); float sr=dot(uSun,vR)*vB.z, su=dot(uSun,vUp);
          float R=mix(1.-t.r*.75,t.r,sr*.5+.5), U=mix(1.-t.g*.75,t.g,su*.5+.5); float lit=mix(U,R,abs(sr)/(abs(sr)+abs(su)+.2)); float f=max(-mu,0.);
          float thin=t.b; vec3 c=uWs*(lit*lit*1.25*(.8+.45*f)+(.35+2.2*pow(max(mu,0.),6.))*thin*.75)+mix(vec3(.30,.31,.36),vec3(.40,.50,.70),t.g)*.62;
          c=haze(c,vW); gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor=vec4(gl_FragColor.rgb*a,a); }` });
    this.low = new THREE.Mesh(g, m); this.low.frustumCulled = false; this.low.renderOrder = 60; this.scene.add(this.low);
  }
  dispose() { for (const m of [this.mesh, this.low]) if (m) { m.removeFromParent(); if (m !== this.mesh) m.geometry.dispose(); /* the full-screen triangle is the Baker's */ m.material.dispose(); } this.pano?.dispose(); this.puff?.dispose(); this.envRT?.dispose(); }
}
