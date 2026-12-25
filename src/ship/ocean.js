// The sea: open-ocean waves to the horizon, the live patch around the ship, foam, and the view from below.
//
//   const O = new Ocean(renderer, scene, { quality: 'low'|'phone'|'high', wind: 8 });
//   await O.build(progress);                        // builds O.sky too: O.sun, O.env, O.hazeChunk, O.hazeUniforms
//   composer.insertPass(O.pass, 1);  O.attach(composer)   // the sea is its own pass, straight after the RenderPass. It needs the
//                                                   // composer targets' depth textures; attach() adds them if missing.
//   each frame:  O.setHull(fn) if the hull moved, then  O.update(camera, t, dt, focus)   focus {x,z} = ship; keeps the patch there
//
//   O.height(x, z, t)            surface height including the ship's own waves and splashes
//   O.sample(x, z, t, out)       out = { h, nx,ny,nz, vx,vy,vz }           O.calm(x, z, t)   ambient waves only (use this for buoyancy:
//                                a hull must not be lifted by the hollow it presses into the patch itself)
//   O.disturb(x, z, radius, volume, vx, vz)   O.foam(x, z, r, amount)   O.swirl(x, z, r, spin)
//   O.place(x, z, heading)       start of a run: clears the patch and the foam
//   O.setHull(fn)                fn(put): call put(x, z, draught) about once per 0.8 m over the wetted waterplane
//   O.setVoid(mesh | mesh[])     closed, consistently wound meshes of the hull's inside (any attitude, may deform every frame, may be
//                                several pieces). Sea water is never drawn inside them. See voidMesh() for a ready-made one.
//   O.solid(fn)                  fn(x, z) => true where the iceberg cuts the waterline: it reflects the patch's waves
//   O.dry = true                 the camera is in a dry room below the waterline: no underwater look, although the lens is under the sea's level
//   O.addWet(object3D)           draw something after the water, depth-tested against it (spray, fluid, fog, glass)
//   O.snapshot() / O.restore(a, b, f)         the patch only: the open sea is a pure function of time
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Waves, N, NC, makeFFT } from './waves.js';
import { Patch } from './patch.js';
import { SeaSky, Baker, GLHASH, PANO, hazeChunk, hazeUniforms, SUN, SUNCOL, SUNPOW } from './sky-sea.js';

const QUAL = { low: { q: .4, G: 16, R: 128, det: .5, nx: 192, nz: 120, cell: 1.05, foam: 384, ssr: 10 }, phone: { q: .65, G: 16, R: 128, det: 1, nx: 192, nz: 120, cell: 1.05, foam: 512, ssr: 9 }, high: { q: 1, G: 32, R: 256, det: 1, nx: 320, nz: 192, cell: .8, foam: 1024, ssr: 28 } };
const FS = 'out vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const LIN = /* glsl */`uniform vec2 uNF; float lin(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }`;
// spline grid -> filterable maps
const EXPA = /* glsl */`precision highp float; in vec2 u; out vec4 o; uniform sampler2D tC; uniform int uL; void main(){ vec2 g=u*${N}., f=fract(g); ivec2 c=ivec2(floor(g)); vec2 f2=f*f,f3=f2*f; vec4 a=vec4(1.-3.*f.x+3.*f2.x-f3.x,4.-6.*f2.x+3.*f3.x,1.+3.*f.x+3.*f2.x-3.*f3.x,f3.x)/6., b=vec4(1.-3.*f.y+3.*f2.y-f3.y,4.-6.*f2.y+3.*f3.y,1.+3.*f.y+3.*f2.y-3.*f3.y,f3.y)/6.;
  o=vec4(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++) o+=a[x]*b[y]*texelFetch(tC,ivec2((c.x+x-1)&${N - 1},((c.y+y-1)&${N - 1})+uL*${N}),0); }`;
// slopes, crest pinching, and foam that is born where the surface folds and dies slowly
const EXPB = /* glsl */`precision highp float; precision highp sampler2DArray; in vec2 u; out vec4 o; uniform sampler2DArray tA, tP; uniform int uL; uniform float uS, uDt, uPx; uniform vec2 uTh; void main(){ float l=float(uL); vec4 a=texture(tA,vec3(u+vec2(uPx,0.),l)), b=texture(tA,vec3(u-vec2(uPx,0.),l)), c=texture(tA,vec3(u+vec2(0.,uPx),l)), d=texture(tA,vec3(u-vec2(0.,uPx),l)); float k=uS/(2.*uPx); vec4 X=(a-b)*k, Y=(c-d)*k;
  float J=(1.+X.x)*(1.+Y.z)-X.z*Y.x; float p=texture(tP,vec3(u,l)).w; float n=smoothstep(uTh.x,uTh.y,J); p=max(p*exp(-uDt*(.20+.12*l)),0.); p=min(1.,max(p,p+n*uDt*5.)); o=vec4(X.y/max(1.+X.x,.35),Y.y/max(1.+Y.z,.35),J,p); }`;
// foam and slopes of the live patch, four times finer than its waves
const FOAM = /* glsl */`precision highp float; in vec2 u; out vec4 o; uniform sampler2D tW, tP, tN; uniform vec2 uCell, uShift; uniform float uDt, uT;
vec4 bs(vec2 p){ vec2 s=vec2(textureSize(tW,0)), q=p*s-.5, f=fract(q); q-=f; vec2 f2=f*f,f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., c=(1.+3.*f+3.*f2-3.*f3)/6., d=f3/6., g=a+b, h=c+d; vec4 e=(vec4(q,q)+vec4(-.5,-.5,1.5,1.5)+vec4(b/g,d/h))/vec4(s,s); return (texture(tW,e.xy)*g.x+texture(tW,e.zy)*h.x)*g.y+(texture(tW,e.xw)*g.x+texture(tW,e.zw)*h.x)*h.y; }
void main(){ vec4 w=bs(u); vec2 v=w.yz*uCell*uDt; vec2 e=.5/vec2(textureSize(tW,0)); vec4 a=bs(u+vec2(e.x,0.)),b=bs(u-vec2(e.x,0.)),c=bs(u+vec2(0.,e.y)),d=bs(u-vec2(0.,e.y)); vec2 s=vec2(a.x-b.x,c.x-d.x)*uCell*vec2(textureSize(tW,0));
  vec2 p=u-v+uShift; float n=texture(tN,u*7.+uT*.01).b; float f=(any(lessThan(p,vec2(.002)))||any(greaterThan(p,vec2(.998))))?0.:texture(tP,p).z; f*=exp(-uDt*mix(.10,.42,smoothstep(.25,1.1,f))); f=max(0.,f-uDt*.010); f+=w.w*(.55+.9*n)*min(1.,uDt*14.)*.42; vec2 z=min(u,1.-u); f*=smoothstep(0.,.05,min(z.x,z.y)); o=vec4(s,min(f,1.6),w.x); }`;

const VS = /* glsl */`precision highp sampler2DArray;
in vec3 inst; in vec2 cen; uniform sampler2DArray tA; uniform sampler2D tW; uniform vec3 uL, uFade; uniform vec4 uR01; uniform vec2 uR2; uniform vec4 uPc, uPa; uniform float uG; out vec3 vW; out vec2 vX; out float vH;
uniform vec4 uRw, uRa; float ridge(vec2 p){ if(uRa.x<=0.) return 0.; float d=clamp((dot(p,uRw.xy)-uRw.z)/uRw.w,-20.,20.), l=dot(p-uRa.yz,vec2(uRw.y,-uRw.x))/190., e=1./cosh(d); return uRa.x*(e*e-.35*exp(-(d-1.9)*(d-1.9)*.9))*exp(-l*l); }
vec3 disp(vec2 p,float d){ vec3 r=vec3(0.); vec4 a; vec2 q; vec3 w=1.-smoothstep(uFade*.55,uFade,vec3(d));
  q=vec2(dot(p,uR01.xy),dot(p,vec2(-uR01.y,uR01.x))); a=textureLod(tA,vec3(q/uL.x,0.),0.); r+=vec3(a.x*uR01.x-a.z*uR01.y,a.y,a.x*uR01.y+a.z*uR01.x)*w.x;
  if(w.y>0.){ q=vec2(dot(p,uR01.zw),dot(p,vec2(-uR01.w,uR01.z))); a=textureLod(tA,vec3(q/uL.y,1.),0.); r+=vec3(a.x*uR01.z-a.z*uR01.w,a.y,a.x*uR01.w+a.z*uR01.z)*w.y; }
  if(w.z>0.){ q=vec2(dot(p,uR2),dot(p,vec2(-uR2.y,uR2.x))); a=textureLod(tA,vec3(q/uL.z,2.),0.); r+=vec3(a.x*uR2.x-a.z*uR2.y,a.y,a.x*uR2.y+a.z*uR2.x)*w.z; } return r; }
vec2 puv(vec2 p){ p-=uPc.xy; return vec2(dot(p,uPa.xy),dot(p,vec2(-uPa.y,uPa.x)))*uPa.zw+.5; }
void main(){ vec2 g=position.xy*uG, w=inst.xy+position.xy*inst.z; vec2 e=abs(w-cen); float m=smoothstep(.885,.985,max(e.x,e.y)/(inst.z*4.)); vec2 o=fract(g*.5)*2.; w-=o*m*inst.z/uG; float d=length(vec3(w.x,0.,w.y)-cameraPosition);
  vX=w; vec3 D=disp(w,d); vec3 P=vec3(w.x,0.,w.y)+D; vec2 q=puv(P.xz); vH=D.y; if(all(greaterThan(q,vec2(.004)))&&all(lessThan(q,vec2(.996)))){ vec2 z=min(q,1.-q); P.y+=textureLod(tW,q,0.).x*smoothstep(0.,.08,min(z.x,z.y)); } P.y+=ridge(P.xz); P.y-=d*d/12742000.*.6; vW=P; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`;
const FRAG = /* glsl */`precision highp sampler2DArray;
in vec3 vW; in vec2 vX; in float vH; uniform sampler2DArray tB; uniform sampler2D tRip, tF, tScene, tDepth, tSky, tVoid; uniform vec3 uL, uSunC, uBlk; uniform vec4 uR01; uniform vec2 uR2; uniform vec4 uPc, uPa; uniform vec2 uRes, uWd; uniform float uT, uMss, uUnder, uVoid, uNear; uniform mat4 uVP; ${LIN}
uniform vec4 uRw, uRa; float ridge(vec2 p){ if(uRa.x<=0.) return 0.; float d=clamp((dot(p,uRw.xy)-uRw.z)/uRw.w,-20.,20.), l=dot(p-uRa.yz,vec2(uRw.y,-uRw.x))/190., e=1./cosh(d); return uRa.x*(e*e-.35*exp(-(d-1.9)*(d-1.9)*.9))*exp(-l*l); }
${hazeChunk}${GLHASH}${PANO}
vec2 puv(vec2 p){ p-=uPc.xy; return vec2(dot(p,uPa.xy),dot(p,vec2(-uPa.y,uPa.x)))*uPa.zw+.5; }
vec3 skyL(vec3 d,float l){ return textureLod(tSky,dir2uv(d),l).rgb; }
vec2 rot(vec2 v,vec2 r){ return vec2(v.x*r.x-v.y*r.y,v.x*r.y+v.y*r.x); }
const vec3 ABS=vec3(.36,.082,.055), SCA=vec3(.0055,.020,.023);
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; vec3 V=cameraPosition-vW; float D=length(V); V/=D; vec2 X=vX; float zw=1./gl_FragCoord.w;
  if(uVoid>.5){ vec4 h=texture(tVoid,uv); float a=1./max(h.r,1e-6), b=h.g; if(b>0.&&zw<b+.02&&(h.r<=0.||zw>a-.02)) discard; }
  float px=D*uNear; // metres across one pixel
  vec4 b0=texture(tB,vec3(vec2(dot(X,uR01.xy),dot(X,vec2(-uR01.y,uR01.x)))/uL.x,0.)), b1=texture(tB,vec3(vec2(dot(X,uR01.zw),dot(X,vec2(-uR01.w,uR01.z)))/uL.y,1.)), b2=texture(tB,vec3(vec2(dot(X,uR2),dot(X,vec2(-uR2.y,uR2.x)))/uL.z,2.));
  // gusts: broad slicks and cat's-paws that also break up any repetition
  float g=texture(tRip,X/1730.+uWd*uT*.0011).a*.6+texture(tRip,X.yx/613.-uWd*uT*.0016).a*.4; float gu=mix(.45,1.35,smoothstep(.30,.70,g));
  vec2 S=rot(b0.xy,uR01.xy)+rot(b1.xy,uR01.zw)*mix(1.,gu,.4)+rot(b2.xy,uR2)*gu;
  // ripples: four drifting layers at their own wave speeds
  vec2 w=uWd, y=vec2(-w.y,w.x); vec2 p=vW.xz; float r1=smoothstep(.55,.06,px), r2=smoothstep(.10,.015,px); vec2 R=vec2(0.); if(r1>0.){ vec2 a=normalize(w+y*.45), c=normalize(w-y*.55); vec2 m=texture(tRip,vec2(dot(p,a),dot(p,vec2(-a.y,a.x)))/7.3-vec2(uT*.115,0.)).rg*2.-1., n=texture(tRip,vec2(dot(p,c),dot(p,vec2(-c.y,c.x)))/5.1-vec2(uT*.150,0.)+.37).rg*2.-1.; R+=(rot(m,a)+rot(n,c))*.30*r1; if(r2>0.){ m=texture(tRip,vec2(dot(p,w),dot(p,y))/1.63-vec2(uT*.31,0.)).rg*2.-1.; n=texture(tRip,vec2(dot(p,y),dot(p,-w))/1.17-vec2(uT*.08,uT*.36)).rg*2.-1.; R+=(rot(m,w)+rot(n,y))*.26*r2; } }
  R*=gu; float pf=0., tur=0.; vec2 q=puv(p); if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))){ vec4 f=texture(tF,q); vec2 z=min(q,1.-q); float e=smoothstep(0.,.08,min(z.x,z.y)); vec2 ps=clamp(f.xy,-1.2,1.2); S+=rot(ps,uPa.xy)*e; pf=f.z*e; tur=min(1.,length(ps)*1.2+pf); }
  if(uRa.x>0.){ float k0=ridge(p); S+=vec2(ridge(p+vec2(.5,0.))-k0,ridge(p+vec2(0.,.5))-k0)*2.; }
  float s2=uMss*gu*gu*(1.-.80*r1*(.55+.45*r2))+.0007; // facets too small to see widen the highlight instead
  bool top=gl_FrontFacing; vec3 N=normalize(vec3(-S.x-R.x,1.,-S.y-R.y)); vec3 Ng=normalize(vec3(-S.x,1.,-S.y));
  float dv=dot(N,V); if(top&&dv<.02){ N=normalize(N+V*(.02-dv)); } 
  if(!top){ // seen from below: a bright window straight up, a mirror of the deep around it
    vec3 I=-V, n=-N; float ci=max(dot(V,n),0.); vec3 t=refract(I,n,1.333); float F=1.; vec3 c=vec3(0.); if(dot(t,t)>.5){ float ct=dot(t,-n); float a=(1.333*ci-ct)/(1.333*ci+ct), b=(ci-1.333*ct)/(ci+1.333*ct); F=clamp(.5*(a*a+b*b),0.,1.); vec2 k=clamp(uv+N.xz*.06,.001,.999); float od=lin(texture(tDepth,k).r); c=skyL(vec3(t.x,max(t.y,.02),t.z),1.5)*1.7; if(od>zw&&od<900.) c=texture(tScene,k).rgb; c+=uSunC*pow(max(dot(t,uSun),0.),220.)*6.; }
    vec3 dp=vec3(.010,.050,.064)*(1.+1.6*length(S+R)); vec3 col=mix(c,dp,F); float fo=smoothstep(.35,.9,pf+b1.w*.5); col=mix(col,vec3(.05,.10,.12),fo*.75); gl_FragColor=vec4(col,1.); return; }
  dv=max(dot(N,V),.001); float rough=sqrt(s2); float F=.02+.98*pow(1.-dv,5.*exp(-2.69*rough))/(1.+22.7*pow(rough,1.5));
  vec3 L=reflect(-V,N); float up=L.y; L.y=abs(L.y)+rough*.35; L=normalize(L); float lod=clamp(log2(rough*52.)+.0,0.,6.); vec3 rf=skyL(L,lod);
  #if SSR > 0
  if(D<700.){ vec3 O=vW+Ng*.05, Q=normalize(vec3(L.x,max(up,.02)+.015,L.z)); float st=max(.35,D*.028), t=st*(.4+.9*h21(ivec2(gl_FragCoord.xy))), pt=0.; float hit=0.; vec2 hu=vec2(0.); for(int i=0;i<SSR;i++){ vec4 c=uVP*vec4(O+Q*t,1.); if(c.w<uNF.x) break; vec2 k=c.xy/c.w*.5+.5; if(any(lessThan(k,vec2(0.)))||any(greaterThan(k,vec2(1.)))) break; float sd=lin(texture(tDepth,k).r); if(c.w>sd&&c.w<sd+max(3.,(t-pt)*2.6)){ float a=pt,b=t; for(int j=0;j<4;j++){ float m=.5*(a+b); c=uVP*vec4(O+Q*m,1.); k=c.xy/c.w*.5+.5; if(c.w>lin(texture(tDepth,k).r)) b=m; else a=m; } hu=k; hit=1.; break; } pt=t; t+=st; st*=SSRG; }
    if(hit>0.){ vec2 e=min(hu,1.-hu); hit=smoothstep(0.,.06,min(e.x,e.y)); vec3 h=texture(tScene,hu).rgb; rf=mix(rf,min(h,vec3(8.)),hit*smoothstep(700.,450.,D)); } }
  #endif
  // what lies beneath
  float d0=lin(texture(tDepth,uv).r); float th=max(d0-zw,0.); vec2 off=(N.xz*.75-Ng.xz*.25)*min(1.,th*.35)*.16/(1.+zw*.05)*mix(1.,.35,smoothstep(.01,.08,px)); off=(mat3(viewMatrix)*vec3(off.x,0.,off.y)).xy; vec2 ru=clamp(uv+off,.002,.998); float d1=lin(texture(tDepth,ru).r); if(d1<zw+.02){ ru=uv; d1=d0; } float ray=max(d1-zw,0.)*D/zw; vec3 bed=texture(tScene,ru).rgb; 
  vec3 Lw=vec3(.050,.066,.115)+uSunC*.030; vec3 deep=Lw*vec3(.050,.29,.38)*(.95+.5*clamp(vH,-1.,1.)); vec3 tr=exp(-ABS*ray*1.05); float dn=ray*max(V.y,.04)+.0; vec3 body=d1>5000.?deep:bed*tr*exp(-ABS*dn*.9-dn*.055)*.92+deep*(1.-tr);
  // light passing through the thin tops of the waves
  float cr=clamp(vH*.55+.30,0.,1.6), tw=pow(max(dot(-V,normalize(vec3(uSun.x,0.,uSun.z))),0.),3.); float thn=clamp(length(S)*2.4,0.,1.)*cr; body+=vec3(.006,.060,.052)*thn*(.16+1.5*tw)*(1.-F); body+=vec3(.012,.060,.062)*tur*.30;
  vec3 col=mix(body,rf,F);
  // sun on the water: the lobe of the unresolved facets, plus single facets that flash
  vec3 H=normalize(V+uSun); float hn=max(dot(H,N),.02), t2=(1.-hn*hn)/(hn*hn), sg=s2*.72+.0003; float spec=exp(-t2/sg)/(3.14159*sg*hn*hn*hn*hn); float Fh=.02+.98*pow(1.-max(dot(H,V),0.),5.); float vis=1./(4.*max(dv,.09)*max(dot(N,uSun),.09)); col+=uSunC*min(spec*Fh*vis*max(dot(N,uSun)+.05,0.)*.30,26.);
  #if SPARK > 0
  { vec2 c=vW.xz*mix(9.,3.,smoothstep(8.,60.,D)); ivec2 i=ivec2(floor(c)); vec2 r=h22(i), f=fract(c)-.5; float ph=fract(r.x*13.+uT*(.6+r.y)); vec3 n=normalize(N+vec3(r.x-.5,0.,r.y-.5)*.55); float k=smoothstep(.985,.9995,dot(n,H))*smoothstep(.5,0.,length(f))*smoothstep(0.,.1,ph)*smoothstep(.3,.1,ph)*smoothstep(140.,20.,D); col+=uSunC*k*7.; }
  #endif
  // foam: old foam is lace, fresh foam is solid
  float cap=smoothstep(.10,.80,b1.w*smoothstep(-.6,.7,vH)*gu+b2.w*.30*smoothstep(-.1,.9,vH)*gu)*.75; float cov=clamp(cap*.9+pf,0.,1.4); if(cov>.012){ vec4 fa=texture(tRip,p/6.1+S*.12+uWd*uT*.006), fb=texture(tRip,p.yx/1.9-S*.05); float web=fa.b*.68+fb.b*.32; float m=smoothstep(.74-cov*.78,.74-cov*.78+.36,web); m*=min(1.,cov*3.5); m=mix(m,min(1.,cov*.55),smoothstep(.25,1.4,px)); float rl=(fa.b-.35)*.9+(fb.b-.4)*.7; vec3 nf=normalize(N+vec3((fa.rg-.5)*1.1,0.).xzy+vec3((fb.rg-.5)*.9,0.).xzy); vec3 fc=(vec3(.105,.135,.215)*(.55+.45*nf.y)*(.72+.75*rl)+uSunC*(.045+.34*max(dot(nf,uSun),0.))*(.6+.6*rl)); col=mix(col,fc,clamp(m,0.,.96)); }
  col=mix(mix(texture(tScene,uv).rgb,col,.35),col,smoothstep(0.,.10,th+px*.3)); // the edge where water meets a solid
  col=haze(clamp(col,0.,40.),vW); gl_FragColor=vec4(col,1.); }`;

const COPY = /* glsl */`precision highp float; in vec2 u; out vec4 o; uniform sampler2D tScene, tDepth; void main(){ o=texture(tScene,u); gl_FragDepth=texture(tDepth,u).r; }`;
// everything seen through water when the lens is under: fog, shafts of light, drifting specks, and the bright line where the surface crosses the glass
const UNDER = /* glsl */`precision highp float; precision highp sampler2DArray; in vec2 u; out vec4 o; uniform sampler2D tScene, tDepth, tW, tRip; uniform sampler2DArray tA; uniform vec3 uC, uF, uA, uB, uL, uSunC, uSun; uniform vec4 uR01, uPc, uPa; uniform vec2 uR2; uniform float uT, uNr; ${LIN}
uniform vec4 uRw, uRa; float ridge(vec2 p){ if(uRa.x<=0.) return 0.; float d=clamp((dot(p,uRw.xy)-uRw.z)/uRw.w,-20.,20.), l=dot(p-uRa.yz,vec2(uRw.y,-uRw.x))/190., e=1./cosh(d); return uRa.x*(e*e-.35*exp(-(d-1.9)*(d-1.9)*.9))*exp(-l*l); }
float surf(vec2 p){ float h=0.; vec2 P=p; for(int i=0;i<2;i++){ vec3 r=vec3(0.); vec4 a; vec2 q=vec2(dot(P,uR01.xy),dot(P,vec2(-uR01.y,uR01.x))); a=textureLod(tA,vec3(q/uL.x,0.),0.); r+=vec3(a.x*uR01.x-a.z*uR01.y,a.y,a.x*uR01.y+a.z*uR01.x); q=vec2(dot(P,uR01.zw),dot(P,vec2(-uR01.w,uR01.z))); a=textureLod(tA,vec3(q/uL.y,1.),0.); r+=vec3(a.x*uR01.z-a.z*uR01.w,a.y,a.x*uR01.w+a.z*uR01.z); q=vec2(dot(P,uR2),dot(P,vec2(-uR2.y,uR2.x))); a=textureLod(tA,vec3(q/uL.z,2.),0.); r+=vec3(a.x*uR2.x-a.z*uR2.y,a.y,a.x*uR2.y+a.z*uR2.x); h=r.y; P=p-r.xz; }
  vec2 q=p-uPc.xy; q=vec2(dot(q,uPa.xy),dot(q,vec2(-uPa.y,uPa.x)))*uPa.zw+.5; if(all(greaterThan(q,vec2(.01)))&&all(lessThan(q,vec2(.99)))) h+=textureLod(tW,q,0.).x; return h+ridge(p); }
void main(){ vec2 q=u*2.-1.; vec3 r=uF+uA*q.x+uB*q.y; vec3 p=uC+r*uNr; float s=surf(p.xz)-p.y; float px=fwidth(s)+1e-6; vec2 v=u; float men=smoothstep(26.,0.,abs(s)/px); if(men>0.&&abs(s)<.4) v.y+=men*men*sign(s)*.018; vec3 c=texture(tScene,v).rgb; float un=smoothstep(-1.,1.,s/px);
  if(un>0.){ float L=length(r); vec3 d=r/L; float z=lin(texture(tDepth,v).r)*L; float D=min(z,400.); vec3 ab=vec3(.240,.045,.034); vec3 tr=exp(-ab*D); float dep=max(s,0.); vec3 am=exp(-vec3(.20,.035,.022)*dep); float mu=dot(d,uSun);
    vec3 fog=(vec3(.008,.050,.074)*(.75+1.1*max(d.y+.25,0.)*max(d.y+.25,0.)+.25*d.y)+vec3(.05,.085,.055)*pow(max(mu,0.),4.)*1.6)*am;
    // shafts: march a little way, reading the surface slope pattern above each point along the refracted sun
    vec3 ls=normalize(vec3(uSun.x*.75,.68,uSun.z*.75)); float sh=0.; float jt=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); for(int i=0;i<10;i++){ float t=(float(i)+jt)*min(D,46.)/10.; vec3 w=p+d*t; float up=max(surf0-w.y,0.); vec2 e=w.xz+ls.xz/ls.y*up; float a=texture(tRip,e/31.+uT*vec2(.006,.004)).a, b=texture(tRip,e/13.-uT*vec2(.009,.005)).a; float q0=a*.55+b*.45; sh+=smoothstep(.52,.70,q0)*exp(-up*.045-t*.03); } fog+=vec3(.045,.135,.125)*sh*.16*min(D,46.)/46.*(.35+1.9*pow(max(mu*.5+.5,0.),5.))*smoothstep(-.6,.3,d.y);
    c=c*tr+fog*(1.-exp(-vec3(.060,.042,.036)*D)); vec3 w=p+d*3.; vec2 k=q*vec2(9.,6.)+vec2(uT*.05,uT*.03)+uC.xz*.4; float sp=texture(tRip,k*.21).g*texture(tRip,k*.37+.3).r; c+=vec3(.05,.09,.09)*smoothstep(.62,.80,sp)*.25; c=c; }
  vec3 b=texture(tScene,v).rgb; o=vec4(mix(b,c,un),1.); if(abs(s)/px<30.){ float l=exp(-pow(abs(s)/px/2.2,2.)), k=exp(-pow((s/px+7.)/6.,2.)); o.rgb=o.rgb*(1.-.55*k)+vec3(.30,.36,.42)*l*.55; } }`;

class SeaPass extends Pass {
  constructor(o) { super(); this.o = o; this.quad = new FullScreenQuad(); this.needsSwap = true; }
  setSize(w, h) { this.w = w; this.h = h; }
  render(r, write, read) {
    const o = this.o, U = o.U, c = o.cam; if (!c || !o.ready) { this.needsSwap = false; return; } const ac = r.autoClear; r.autoClear = false; const w = read.width, h = read.height; U.uRes.value.set(w, h); U.uNF.value.set(c.near, c.far); U.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); U.uNear.value = 2 * Math.tan(c.fov * Math.PI / 360) / h; U.tScene.value = read.texture; U.tDepth.value = read.depthTexture;
    o.voids(r, w, h); r.setRenderTarget(write); r.clear(true, true, false); this.quad.material = o.copyM; this.quad.render(r); const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.render(o.sea, c); if (o.wet.children.length) { if (o.beforeWet) o.beforeWet(r, write, c); r.setRenderTarget(write); r.render(o.wetScene, c); } r.shadowMap.autoUpdate = sh; this.needsSwap = true;
    if (o.under) { const e = c.matrixWorld.elements, k = Math.tan(c.fov * Math.PI / 360), a = k * c.aspect, V = o.underM.uniforms; V.uC.value.setFromMatrixPosition(c.matrixWorld); V.uA.value.set(e[0] * a, e[1] * a, e[2] * a); V.uB.value.set(e[4] * k, e[5] * k, e[6] * k); V.uF.value.set(-e[8], -e[9], -e[10]); V.uNr.value = c.near; V.tScene.value = write.texture; V.tDepth.value = write.depthTexture; this.quad.material = o.underM; r.setRenderTarget(read); this.quad.render(r); this.needsSwap = false; }
    r.autoClear = ac;
  }
}

export class Ocean {
  constructor(renderer, scene, o = {}) { this.r = renderer; this.scene = scene; this.o = o; const Q = this.Q = { ...QUAL[o.quality] || QUAL.high, ...o.tune }; this.q = Q.q; this.waves = new Waves({ wind: o.wind ?? 7.5, dir: o.dir ?? 2.5, swell: o.swell ?? .6, chop: o.chop ?? 1.05, seed: o.seed ?? 3 }); this.patch = new Patch({ nx: Q.nx, nz: Q.nz, cell: Q.cell }); this.sea = new THREE.Scene(); this.wetScene = new THREE.Scene(); this.wet = new THREE.Group(); this.wetScene.add(this.wet); this.voidS = new THREE.Scene(); this.hazeChunk = hazeChunk; this.hazeUniforms = hazeUniforms; this.sunDir = SUN; this.pass = new SeaPass(this); this.time = 0; this.under = false; this.clearFoam = true; this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.bx = new THREE.Box3(); }
  async build(prog = () => { }) {
    const b = this.b = new Baker(this.r), Q = this.Q; this.sky = this.o.sky || new SeaSky(this.r, this.scene, b, this.q, this.o); await this.sky.build(f => prog(f * .8, 'Waiting for the light')); this.sun = this.sky.sun; this.env = this.sky.env; this.fogColor = this.sky.fogColor; this.ripples(); await b.pace(0); prog(.9, 'Raising the sea');
    const R = Q.R, opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }; this.A = new THREE.WebGLArrayRenderTarget(R, R, NC, opt); this.B = [0, 1].map(() => new THREE.WebGLArrayRenderTarget(R, R, NC, { ...opt, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: this.q > .5 ? 8 : 4 }));
    this.spl = new Float32Array(N * N * NC * 4); this.tC = new THREE.DataTexture(this.spl, N, N * NC, THREE.RGBAFormat, THREE.FloatType); this.half = new Uint16Array(Q.nx * Q.nz * 4); const D = this.tW = new THREE.DataTexture(this.half, Q.nx, Q.nz, THREE.RGBAFormat, THREE.HalfFloatType); D.minFilter = D.magFilter = THREE.LinearFilter; D.needsUpdate = true;
    const fw = Q.foam, fh = Math.round(Q.foam * Q.nz / Q.nx); this.F = [0, 1].map(() => new THREE.WebGLRenderTarget(fw, fh, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter }));
    const M = (f, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false }), v = x => ({ value: x }), W = this.waves, r = W.rot;
    this.mA = M(EXPA, { tC: v(this.tC), uL: v(0) }); this.mB = M(EXPB, { tA: v(this.A.texture), tP: v(null), uL: v(0), uS: v(1), uDt: v(0), uPx: v(1 / R), uTh: v(new THREE.Vector2()) }); this.mF = M(FOAM, { tW: v(D), tP: v(null), tN: v(this.rip), uCell: v(new THREE.Vector2(1 / (Q.nx * Q.cell), 1 / (Q.nz * Q.cell))), uShift: v(new THREE.Vector2()), uDt: v(0), uT: v(0) });
    const U = this.U = { ...hazeUniforms, uRw: v(new THREE.Vector4(1, 0, 0, 1)), uRa: v(new THREE.Vector4()), tA: v(this.A.texture), tB: v(this.B[0].texture), tW: v(D), tF: v(this.F[0].texture), tRip: v(this.rip), tSky: v(this.sky.map), tScene: v(null), tDepth: v(null), tVoid: v(null), uVoid: v(0), uL: v(new THREE.Vector3(...W.L)), uFade: v(new THREE.Vector3(5200, 900, 170)), uR01: v(new THREE.Vector4(...r[0], ...r[1])), uR2: v(new THREE.Vector2(...r[2])), uPc: v(new THREE.Vector4()), uPa: v(new THREE.Vector4(1, 0, 1 / (Q.nx * Q.cell), 1 / (Q.nz * Q.cell))), uG: v(Q.G), uSunC: v(new THREE.Vector3(SUNCOL.r, SUNCOL.g, SUNCOL.b).multiplyScalar(SUNPOW)), uBlk: v(new THREE.Vector3()), uRes: v(new THREE.Vector2()), uNF: v(new THREE.Vector2()), uWd: v(new THREE.Vector2(Math.cos(W.dir), Math.sin(W.dir))), uT: v(0), uMss: v(.0065 + .0021 * W.wind), uUnder: v(0), uNear: v(.001), uVP: v(new THREE.Matrix4()) };
    // where the sea folds: thresholds taken from this sea's own statistics so that whitecap cover follows the wind
    W.set(50); const cover = Math.min(.07, .022 * (W.wind / 8) ** 2.6); this.fold = W.L.map((L, c) => { if (!c) return [-9, -10]; const T = W.tex[c], J = new Float32Array(N * N), k = N / L / 2, M = N - 1; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = (j * N + (i + 1 & M)) * 4, b = (j * N + (i - 1 & M)) * 4, d = ((j + 1 & M) * N + i) * 4, e = ((j - 1 & M) * N + i) * 4; J[j * N + i] = (1 + (T[a] - T[b]) * k) * (1 + (T[d + 2] - T[e + 2]) * k) - (T[a + 2] - T[b + 2]) * k * (T[d] - T[e]) * k; } J.sort(); return [J[N * N * cover * (c === 1 ? 2 : 1.2) | 0], J[N * N * cover * .25 | 0]]; });
    const G = Q.G, P = [], I = []; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) P.push(i / G, j / G, 0); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, d = a + G + 1; (i + j) % 2 ? I.push(a, d, a + 1, a + 1, d, d + 1) : I.push(a, d, d + 1, a, d + 1, a + 1); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); this.inst = new THREE.InstancedBufferAttribute(new Float32Array(400 * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('inst', this.inst); this.cen = new THREE.InstancedBufferAttribute(new Float32Array(400 * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('cen', this.cen);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FRAG, uniforms: U, defines: { SSR: Q.ssr, SSRG: Q.ssr > 20 ? '1.16' : '1.42', SPARK: this.q > .5 ? 1 : 0 }, side: THREE.DoubleSide, toneMapped: false })); this.mesh.frustumCulled = false; this.sea.add(this.mesh);
    this.copyM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS, fragmentShader: COPY, uniforms: { tScene: U.tScene, tDepth: U.tDepth }, depthFunc: THREE.AlwaysDepth, toneMapped: false }); this.underM = M(UNDER.replace('surf0', '(p.y+s)'), { ...hazeUniforms, tScene: v(null), tDepth: v(null), tW: U.tW, tRip: U.tRip, uRw: U.uRw, uRa: U.uRa, tA: U.tA, uC: v(new THREE.Vector3()), uF: v(new THREE.Vector3()), uA: v(new THREE.Vector3()), uB: v(new THREE.Vector3()), uL: U.uL, uSunC: U.uSunC, uR01: U.uR01, uR2: U.uR2, uPc: U.uPc, uPa: U.uPa, uT: U.uT, uNr: v(.25), uNF: U.uNF });
    // hull void: nearest front face in red, farthest back face in green, both by MAX blending
    this.voidRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.voidM = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float uFlip; void main(){ float z=1./gl_FragCoord.w; gl_FragColor=gl_FrontFacing!=(uFlip>.5)?vec4(1./z,0.,0.,1.):vec4(0.,z,0.,1.); }', uniforms: { uFlip: { value: 0 } } }); this.voidF = this.voidM.clone(); this.voidF.uniforms.uFlip.value = 1;
    this.banks = this.sky.fog(this.wet); if (this.o.fog === false) this.banks.visible = false; this.advance(0); this.ready = true; prog(1, 'At sea');
  }
  // rg: slope of small ripples, b: foam lace, a: broad noise. All tileable, built once on the CPU.
  ripples() {
    const n = 512, F = makeFFT(n), re = new Float32Array(n * n), im = new Float32Array(n * n), rnd = (s => () => (s = Math.imul(s, 48271) % 2147483647, (s < 0 ? s += 2147483647 : s) / 2147483647))(77), ga = () => Math.sqrt(-2 * Math.log(1 - rnd() * .9999)) * Math.cos(6.2832 * rnd());
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i < n / 2 ? i : i - n, b = j < n / 2 ? j : j - n, k = Math.hypot(a, b), o = j * n + i; if (k < 3 || k > 110) continue; const c = a / k, e = (Math.max(0, c) ** 2 + .10) * Math.exp(-((3.5 / k) ** 4)) / k ** 1.75; const x = ga() * e, y = ga() * e; re[o] = -(a * y) - b * x; im[o] = a * x - b * y; } // sx + i sz of a real part built from one-sided waves
    F(re, im); let m = 0; for (let o = 0; o < n * n; o++) m += re[o] ** 2 + im[o] ** 2; m = 1 / Math.sqrt(m / (2 * n * n)) * .30; const A = new Uint8Array(n * n * 4), cl = x => x < 0 ? 0 : x > 255 ? 255 : x;
    // lace: distance to the edges of two layers of cells, warped by the ripples
    const cells = (P, s) => { const X = new Float32Array(P * P * 2); let k = s; for (let i = 0; i < X.length; i++) X[i] = (k = k * 16807 % 2147483647) / 2147483647; return (u, v) => { u *= P; v *= P; const i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const c = ((j + y) % P + P) % P * P + ((i + x) % P + P) % P, d = (i + x + X[c * 2] - u) ** 2 + (j + y + X[c * 2 + 1] - v) ** 2; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.sqrt(b) - Math.sqrt(a); }; }, c1 = cells(13, 5), c2 = cells(34, 9), c3 = cells(90, 21);
    const val = (P, s) => { const X = new Float32Array(P * P); let k = s; for (let i = 0; i < X.length; i++) X[i] = (k = k * 16807 % 2147483647) / 2147483647; return (u, v) => { u *= P; v *= P; const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, p = f * f * (3 - 2 * f), q = g * g * (3 - 2 * g), a = (i % P + P) % P, b = (a + 1) % P, c = (j % P + P) % P * P, d = ((j + 1) % P + P) % P * P; return (X[c + a] * (1 - p) + X[c + b] * p) * (1 - q) + (X[d + a] * (1 - p) + X[d + b] * p) * q; }; }, v1 = val(5, 3), v2 = val(11, 4), v3 = val(23, 8), v4 = val(60, 12);
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) { const x = re[o] * m, y = im[o] * m, u = i / n, v = j / n, wx = u + x * .012, wy = v + y * .012, br = v1(u, v) * .45 + v2(u, v) * .28 + v3(u, v) * .17 + v4(u, v) * .1; const e = Math.max(0, 1 - c1(wx, wy) * 2.4) * .50 + Math.max(0, 1 - c2(wx, wy) * 2.2) * .38 + Math.max(0, 1 - c3(wx, wy) * 1.9) * .22; A[o * 4] = cl(128 + x * 127); A[o * 4 + 1] = cl(128 + y * 127); A[o * 4 + 2] = cl((e * .85 + (br - .5) * .55 + .08) * 255); A[o * 4 + 3] = cl(((br - .5) * 1.5 + .5) * 255); }
    const t = this.rip = new THREE.DataTexture(A, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = this.q > .5 ? 8 : 4; t.needsUpdate = true;
  }
  attach(comp) { for (const t of [comp.renderTarget1, comp.renderTarget2]) if (!t.depthTexture) { t.dispose(); t.depthTexture = new THREE.DepthTexture(t.width, t.height, THREE.UnsignedIntType); } }
  addWet(o) { this.wet.add(o); }
  place(x, z, heading = 0) { this.old = false; this.patch.place(x, z, heading); this.clearFoam = true; this.lastI = null; }
  setHull(fn) { this.patch.setHull(fn); } solid(fn) { this.patch.solid(fn); }
  disturb(x, z, r, vol, vx, vz) { this.patch.disturb(x, z, r, vol, vx, vz); } foam(x, z, r, a) { this.patch.foam(x, z, r, a); } swirl(x, z, r, s) { this.patch.swirl(x, z, r, s); }
  setVoid(m) { this.voidS.clear(); for (const x of [].concat(m || [])) { const P = x.geometry.attributes.position.array, I = x.geometry.index?.array, n = I ? I.length : P.length / 3; let V = 0; for (let i = 0; i < n; i += 3) { const [a, b, c] = [0, 1, 2].map(k => (I ? I[i + k] : i + k) * 3); V += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); } x.material = x.userData.own || (V < 0 ? this.voidF : this.voidM); /* own: a material that writes 1/near and far by itself */ x.frustumCulled = false; this.voidS.add(x); } }
  voids(r, w, h) { const on = this.voidS.children.some(c => c.visible); this.U.uVoid.value = on ? 1 : 0; if (!on) return; const k = this.q > .7 ? 1 : .5, W = Math.ceil(w * k), H = Math.ceil(h * k); if (this.voidRT.width !== W || this.voidRT.height !== H) this.voidRT.setSize(W, H); r.getClearColor(this.cc ||= new THREE.Color()); const a = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(this.voidRT); r.clear(true, false, false); r.render(this.voidS, this.cam); r.setClearColor(this.cc, a); this.U.tVoid.value = this.voidRT.texture; }
  // physics can run ahead of drawing: call set(t) (or any query with t) as often as needed
  set(t) { this.waves.set(t); }
  calm(x, z, t) { if (t !== undefined) this.waves.set(t); return this.waves.height(x, z); }
  height(x, z, t) { return this.calm(x, z, t) + this.patch.height(x, z); }
  sample(x, z, t, out, y) { if (t !== undefined) this.waves.set(t); out = this.waves.sample(x, z, out, y); const p = this.patch, h = p.height(x, z), d = .5, a = p.height(x + d, z) - p.height(x - d, z), b = p.height(x, z + d) - p.height(x, z - d), sx = -out.nx / out.ny + a, sz = -out.nz / out.ny + b, l = 1 / Math.hypot(sx, sz, 1); out.h += h; out.nx = -sx * l; out.ny = l; out.nz = -sz * l; const f = p.flow(x, z, this.fl ||= {}); out.vx += f.vx; out.vz += f.vz; return out; }
  // Advance the live water. update() calls this; call it yourself (with draw: false) when stepping physics without drawing.
  /* on small devices the wake is moved on every second picture, by twice as much */
  advance(dt, focus) { this.fdt = (this.fdt || 0) + dt; if (this.q < 1 && dt > 0 && dt < .04) { this.owed = (this.owed || 0) + dt; this.odd = !this.odd; if (this.odd) return; dt = this.owed; this.owed = 0; } if (dt > 0) { const W = this.waves; this.patch.step(Math.min(dt, .1), focus?.x, focus?.z, (x, z) => W.height(x, z)); this.old = false; } }
  update(cam, t, dt = 0, focus) {
    const P = this.patch, U = this.U, b = this.b, W = this.waves; this.cam = cam; this.time = t; if (this.half2 && this.sun.shadow.intensity > 0) { const h = this.sun.shadow; h.autoUpdate = false; this.sk = !this.sk; if (this.sk) h.needsUpdate = true; } W.set(t); { const r = W.roll; if (r) { this.U.uRw.value.set(r.nx, r.nz, r.c, r.w); this.U.uRa.value.set(r.a, r.x, r.z, 0); } else this.U.uRa.value.x = 0; } if (!this.replaying) this.advance(dt, focus); cam.updateMatrixWorld(); U.uT.value = t; const fd = Math.min(this.replaying ? dt : this.fdt, .1); this.fdt = 0;
    for (let c = 0; c < NC; c++) this.spl.set(W.tex[c], c * N * N * 4); this.tC.needsUpdate = true; const B0 = this.B[0], B1 = this.B[1]; this.B.reverse(); for (let c = 0; c < NC; c++) { this.mA.uniforms.uL.value = c; b.pass(this.A, this.mA, c); }
    for (let c = 0; c < NC; c++) { const u = this.mB.uniforms; u.uL.value = c; u.uS.value = 1 / W.L[c]; u.tP.value = B0.texture; u.uDt.value = this.clearFoam ? 1e3 : fd; u.uTh.value.set(...this.fold[c]); B1.texture.generateMipmaps = c === NC - 1; b.pass(B1, this.mB, c); } U.tB.value = B1.texture;
    if (!this.old || this.replaying) { this.old = true; const D = P.data, H = this.half, toH = THREE.DataUtils.toHalfFloat, T = this.h16 ||= (() => { const a = new Uint16Array(65536); for (let i = 0; i < 65536; i++) a[i] = toH((i - 32768) / 3276.8); return a; })(); for (let i = 0; i < H.length; i++) { const v = D[i] * 3276.8 + 32768.5; H[i] = T[v < 0 ? 0 : v > 65535 ? 65535 : v | 0]; } this.tW.needsUpdate = true; }
    const cx = P.wx((P.nx - 1) / 2, (P.nz - 1) / 2), cz = P.wz((P.nx - 1) / 2, (P.nz - 1) / 2); U.uPc.value.set(cx, cz, 0, 0); U.uPa.value.x = P.ax; U.uPa.value.y = P.az; const u = this.mF.uniforms, L = this.lastI; u.uShift.value.set(L ? (P.ix - L[0]) / P.nx : 9, L ? (P.iz - L[1]) / P.nz : 9); this.lastI = [P.ix, P.iz]; u.uDt.value = fd; u.uT.value = t; if (fd > 0 || this.clearFoam) { this.F.reverse(); u.tP.value = this.F[1].texture; b.pass(this.F[0], this.mF); } U.tF.value = this.F[0].texture; this.clearFoam = false;
    const c = cam.position, s = this.height(c.x, c.z); this.lens = this.dry ? 9 : c.y - s; this.under = this.lens < .9; this.sky.update(cam, t, focus, this.o.shadow || 48); this.tiles(cam);
  }
  // nested square rings of tiles, each ring twice as coarse; every ring's rim lands exactly on the next ring's grid, so there are no cracks
  tiles(cam) {
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const A = this.inst.array, E = this.cen.array, c = cam.position, B = this.bx; let n = 0, px = 0, pz = 0, first = true; const l0 = Math.max(this.q > .9 ? 0 : 1, Math.min(6, Math.floor(Math.log2(Math.max(1, Math.abs(c.y)) / 14))));
    for (let l = l0; l < 9; l++) { const S = 8 * 2 ** l, D = S * 2, cx = Math.round(c.x / D) * D, cz = Math.round(c.z / D) * D; for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) { const x = cx + i * S, z = cz + j * S; if (!first && x >= px - D && x < px + D && z >= pz - D && z < pz + D) continue; B.min.set(x - 4, -9, z - 4); B.max.set(x + S + 4, 7, z + S + 4); if (!this.fr.intersectsBox(B) || n >= 400) continue; A[n * 3] = x; A[n * 3 + 1] = z; A[n * 3 + 2] = S; E[n * 2] = cx; E[n * 2 + 1] = cz; n++; } px = cx; pz = cz; first = false; }
    for (const [a, k] of [[this.inst, 3], [this.cen, 2]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; } this.mesh.geometry.instanceCount = this.nTiles = n;
  }
  snapshot() { return this.patch.snapshot(); } restore(a, b, f) { this.patch.restore(a, b, f); }
  // for a device that is struggling: shorter reflections, no glitter, shadows on every second picture
  /* graphics settings: how far the water looks for something to mirror. 0 only the sky, 1 as light(), 2 as built, 3 the finest */
  shine(n, chosen) { const D = this.mesh.material.defines; if (chosen && this.lit) { this.lit = this.half2 = false; D.SPARK = this.q > .5 ? 1 : 0; D.SSR = -1; } const Q = this.Q, [s, g] = n < 1 ? [0, '1.7'] : n < 2 ? [6, '1.7'] : n < 3 ? [Q.ssr, Q.ssr > 20 ? '1.16' : '1.42'] : [28, '1.16']; if (this.lit && n >= 2 || D.SSR === s && D.SSRG === g) return; D.SSR = s; D.SSRG = g; this.mesh.material.needsUpdate = true; }
  light() { if (this.lit) return; this.lit = true; const m = this.mesh.material; m.defines.SSR = 6; m.defines.SSRG = '1.7'; m.defines.SPARK = 0; m.needsUpdate = true; this.half2 = true; }
  dispose() { this.sky.dispose(); for (const t of [this.A, ...this.B, ...this.F, this.voidRT, this.tC, this.tW, this.rip]) t.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
// Closed mesh of a hull's inside from its cross-sections: rings[i] = [[x,y,z], ...] running port gunwale -> keel -> starboard gunwale.
// Call .refresh(rings) each frame with the deformed positions. The deck closes it from gunwale to gunwale.
export function voidMesh(rings) {
  const m = rings[0].length, n = rings.length, P = new Float32Array(n * m * 3), I = []; for (let i = 0; i + 1 < n; i++) for (let j = 0; j < m; j++) { const k = (j + 1) % m, a = i * m + j, b = i * m + k, c = a + m, d = b + m; I.push(a, c, b, b, c, d); } for (let j = 1; j + 1 < m; j++) { I.push(0, j, j + 1); const o = (n - 1) * m; I.push(o, o + j + 1, o + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(I); const M = new THREE.Mesh(g); M.refresh = R => { let o = 0; for (const r of R) for (const p of r) { P[o++] = p[0]; P[o++] = p[1]; P[o++] = p[2]; } g.attributes.position.needsUpdate = true; }; M.refresh(rings); return M;
}
