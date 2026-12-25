/* Shaders of the railway: the track itself, bent along the line on the graphics chip, and everything built beside it.

   uLine holds four texels per metre of line (and of every branch, one after the other):
     0  x, y, z of the middle between the rail heads, heading
     1  cant (angle), darkness 0..1 (inside tunnels), bed (metres the ballast has sunk; 9: no ballast here, open deck), wire (metres it hangs lower; 9: none)
     2  left rail: moved to the right by, up by;  right rail: moved to the right by, up by  (up below -50: this piece is missing)
     3  sleepers: thrown aside, 0..1; paint of the bed 0..1 burnt; grade; spare */
export const LINE = /* glsl */`
uniform highp sampler2D uLine;
vec4 lt(int i,int k){ int o=i*4+k; return texelFetch(uLine,ivec2(o&1023,o>>10),0); }
struct Ln{ vec3 p,t,r,u; vec4 b,c,d; };
Ln line(float s,vec3 seg){ float q=clamp(s,0.,seg.y-1.001); int i=int(q), a=i+int(seg.x+.5); float f=q-float(i); vec4 A=lt(a,0),B=lt(a+1,0); Ln L; L.b=mix(lt(a,1),lt(a+1,1),f); L.c=mix(lt(a,2),lt(a+1,2),f); L.d=mix(lt(a,3),lt(a+1,3),f);
  float dh=B.w-A.w, h=A.w+dh*f; L.p=mix(A.xyz,B.xyz,f); float c=cos(h),e=sin(h); L.p.xz+=vec2(e,-c)*f*(1.-f)*.5*dh*seg.z; float g=L.d.z, m=inversesqrt(1.+g*g); L.t=vec3(c,g,e)*m; vec3 n=vec3(-c*g,1.,-e*g)*m, l=vec3(-e,0.,c); float cw=cos(L.b.x),sw=sin(L.b.x); L.r=l*cw-n*sw; L.u=n*cw+l*sw; return L; }
`;
/* template: position = (along, up, side), aM = (kind, wear, x inside the piece); inst = (s0, scale, 0, 0), seg = (first texel row, samples, metres per sample) */
export const TRACKV = G => /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
#include <common>
#include <shadowmap_pars_vertex>
in vec3 aM; in vec4 inst; in vec3 seg; out vec3 vW,vN,vL; flat out float vK,vS; out vec2 vD; flat out vec3 vSeg; ${G.COMMON}${LINE}
void main(){ float s=(inst.x+position.x*inst.y)/seg.z; Ln L=line(s,seg); float up=position.y, sd=position.z; vK=aM.x; vS=inst.y; vec3 n=normal; float drop=0.;
  if(aM.x<.5){ float open=step(5.,L.b.z); up-=min(L.b.z,.45)*smoothstep(-1.4,-.2,up)*(1.-open); if(open>.5){
#ifdef PAINTED
    up=-.19; sd=clamp(sd,-1.66,1.66); if(L.d.x>1.5) drop=1.;
#else
    up=-.5; sd=0.;
#endif
  } vK=-open; }
  else if(aM.x<1.5||aM.x>4.5){ float id=floor((inst.x/inst.y+aM.z)/.6+.5); float open=step(5.,L.b.z); if(L.d.x>1.5&&h21(ivec2(int(id),21))<L.d.x-1.) drop=1.; float th=min(L.d.x,1.)*step(.12,h21(ivec2(int(id),77))); if(th>.02){ float a=(h21(ivec2(int(id),5))-.5)*2.4*th; float du=position.x-aM.z; vec2 q=vec2(du*cos(a)-sd*sin(a),du*sin(a)+sd*cos(a)); sd=q.y+(h21(ivec2(int(id),9))-.5)*3.*th; L=line((inst.x+(aM.z+q.x)*inst.y)/seg.z,seg); up+=(h21(ivec2(int(id),13))-.35)*.3*th; } if(aM.x<1.5&&open>.5) sd*=1.32; }
  else { /* a missing length is cut out dot by dot below; here its neighbours are only kept from being dragged along */ float q=clamp(s,0.,seg.y-1.001); int i=int(q)+int(seg.x+.5); vec4 a=lt(i,2), b=lt(i+1,2); vec2 A=sd<0.?a.xy:a.zw, B=sd<0.?b.xy:b.zw; if(A.y<-50.) A=B; if(B.y<-50.) B=A; if(A.y<-50.) A=B=vec2(0.); vec2 m=mix(A,B,fract(q)); sd+=m.x; up+=m.y; }
  vW=L.p+L.r*sd+L.u*up; vN=L.r*n.z+L.u*n.y+L.t*n.x; vL=vec3(inst.x+position.x*inst.y,up,sd); vD=vec2(L.b.y,L.d.y); vSeg=seg; lay(vW.xz); ${G.SHADOWV} gl_Position=projectionMatrix*viewMatrix*worldPosition; if(drop>.5) gl_Position=vec4(2.,2.,2.,1.); }`;
/* daylight that reaches into a tunnel, and the lamps along its wall (one every uLamp metres) */
const LIGHT = /* glsl */`
vec3 lit(vec3 N,vec3 wp,float dark,float s,float sun){ float day=1.-dark; vec3 L=uSunC*max(dot(N,uSun),0.)*sun*day*1.12+(uSkyC*(.6+.4*N.y)+uBnc*max(.6-N.y,0.))*day*day; if(dark>.01){ float q=(fract(s/uLamp)-.5)*uLamp, d2=q*q+7.; L+=uLampC*dark*(9.5/d2+.05)*(.55+.45*max(-N.y*.2+.6,0.)); } return L; }`;
export const TRACKF = (G, timber) => /* glsl */`
#define TX(s,u) texture(s,u)
in vec3 vW,vN,vL; flat in float vK; in vec2 vD; uniform float uLamp; flat in float vS; flat in vec3 vSeg; uniform highp sampler2D uLine; bool gone(float sd){ int o=(int(clamp(vL.x/vSeg.z+.5,0.,vSeg.y-1.))+int(vSeg.x+.5))*4+2; vec4 c=texelFetch(uLine,ivec2(o&1023,o>>10),0); return (sd<0.?c.y:c.w)<-50.; } uniform vec3 uLampC; ${G.SHADOWF}${G.COMMON}${G.haze}${LIGHT}
void main(){ vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; vec3 N=normalize(vN); if(dot(N,V)>0.) N=-N; int k=int(max(vK,0.)+.5); if(k>1&&k<5&&gone(vL.z)) discard; vec2 q=vec2(vL.x,vL.z); vec3 c; float spec=0., rough=1.; float far=smoothstep(30.,160.,dist);
  vec4 n1=texture(uNoise,q*.42), n2=texture(uNoise,q*.093), n3=texture(uNoise,q*.012);
  if(k==0){ /* broken stone: each one a little different, oily between the rails, rust beside them */
    float st=n1.r; if(abs(vL.z)>1.6) N=normalize(mix(N,vec3(0.,1.,0.),.55)); c=mix(vec3(.170,.158,.144),vec3(.390,.362,.325),smoothstep(.1,.8,st*.62+n2.r*.45))*(.78+.44*n2.g); c*=mix(vec3(1.),vec3(1.10,.94,.80),n3.g*.8); float ax=abs(vL.z); c=mix(c,c*vec3(.62,.52,.44),(1.-smoothstep(.50,.98,ax))*.62); c=mix(c,vec3(.230,.120,.066)*(.5+st),smoothstep(.22,.03,abs(ax-.75))*.34);
    vec2 d=(n1.ba-.5)*2.1+(n2.ba-.5)*1.1; d*=1.-far*.7; N=normalize(N+(cross(N,vec3(0.,0.,1.))*d.x+vec3(0.,0.,1.)*d.y)); c*=mix(.52+.80*st,1.,far*.7);
#ifdef PAINTED
    float fx=vL.x/(.6*vS), fw=fwidth(fx), sw=1.-smoothstep(.215-fw*.5,.215+fw*.5,abs(fract(fx)-.5)); sw=mix(sw,.42,smoothstep(.25,.8,fw)); if(vK<-.5){ if(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)>sw) discard; sw=1.; } float in1=step(ax,vK<-.5?2.:1.27)*step(vL.y,-.18); vec3 sc=${timber ? 'vec3(.090,.068,.050)' : 'vec3(.365,.350,.325)'}*(.8+.4*n2.r); c=mix(c,sc,sw*in1); 
    float rw=max(fwidth(vL.z),.001); float rl=clamp((.045-abs(ax-.75))/rw+.5,0.,1.)*min(1.,.09/rw)*(gone(vL.z)?0.:1.); c=mix(c,vec3(.50,.52,.55),rl*PAINTED); 
#endif
  } else if(k==1){ c=${timber ? 'mix(vec3(.060,.045,.034),vec3(.165,.128,.096),n2.r)*(.6+.8*texture(uNoise,vec2(vL.x*2.2,vL.z*.16)).r)' : 'vec3(.390,.372,.345)*(.72+.42*n1.g)*(.80+.34*n2.g)'}; c=mix(c,c*vec3(.60,.46,.36),smoothstep(.42,.05,abs(abs(vL.z)-.75))*.6); }
  else if(k==2){ c=mix(vec3(.165,.085,.048),vec3(.270,.150,.085),texture(uNoise,vec2(vL.x*.5,vL.y*3.)).g)*(.8+.4*n2.r); }
  else if(k==3){ float w=smoothstep(.034,.022,abs(abs(vL.z)-.7525+.0)); c=mix(vec3(.20,.12,.08),vec3(.34,.35,.37),w); spec=w; }
  else { c=vec3(.105,.085,.070)*(.7+.6*n2.r); }
  c=mix(c,vec3(.016),vD.y*smoothstep(.2,.7,n2.g+vD.y*.4)); LAY=0.; float sun=min(treeSh(vW.xz),dynSh())*cloudSh(vW.xz)*mix(ground(vW.xz).z,1.,step(.5,float(k))*.0);
  vec3 L=lit(N,vW,vD.x,vL.x,sun); vec3 o=c*L; if(spec>0.){ vec3 R=reflect(V,vec3(0.,1.,0.)+(n2.bga-.5)*vec3(.06,0.,.06)); float F=.55+.45*pow(1.-max(-V.y,0.),4.); o=mix(o,skyGrad(normalize(vec3(R.x,abs(R.y)+.02,R.z)))*.85*(1.-vD.x)+uLampC*vD.x*.05,spec*F*.85); float g=max(dot(R,uSun),0.); o+=uSunC*sun*pow(g,60.)*1.6*spec*(1.-vD.x); } o+=c*lamps(vW,N); gl_FragColor=vec4(haze(o,vW),1.);${G.OUT}}`;
/* wires, a line of light width whatever the distance: position = (along 0..1 of the chunk, end, side of the ribbon), aW = (which wire) */
export const WIREV = G => /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
in vec3 aW; in vec4 inst; in vec3 seg; uniform float uPx,uSpan; out vec3 vW; out float vA; ${G.COMMON}${LINE}
vec3 at(float s,float w){ Ln L=line(s/seg.z,seg); float a=s/uSpan, f=fract(a), m=mod(floor(a),2.)*2.-1., st=mix(m,-m,f)*.22; float up=w<.5?5.35+.06*(4.*f*(1.-f)-1.):w<1.5?6.75-1.02*(4.*f*(1.-f)):0.; float drop=L.b.w; if(drop>8.) return vec3(1e9); float low=smoothstep(3.,7.,drop); return L.p+L.r*(st+low*(.9*sin(s*.31+w*2.)+.5*sin(s*.83)+(w-.5)*.7))+vec3(0.,max(up-drop,-.17+.03*w),0.); }
void main(){ gl_Position=vec4(2.,2.,2.,1.); float s=inst.x+position.x*inst.y; vec3 p,d; float w=aW.x; if(w<1.5){ p=at(s,w); d=normalize(at(s+.8,w)-at(s-.8,w)); } else { vec3 a=at(aW.y*inst.y+inst.x,0.), b=at(aW.y*inst.y+inst.x,1.); p=mix(a,b,position.x); d=vec3(0.,1.,0.); }
  if(p.x>1e8) return; vec3 V=p-cameraPosition; float l=length(V); if(l>900.) return; vec3 r=normalize(cross(d,V)); float px=uPx*l, th=w>1.5?.004:.0075; vA=min(1.,th*2./px)*(1.-smoothstep(500.,900.,l)); vW=p+r*position.z*max(th,px*.5); lay(vW.xz); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
export const WIREF = G => /* glsl */`
#define TX(s,u) texture(s,u)
in vec3 vW; in float vA; ${G.COMMON}${G.haze}
void main(){ gl_FragColor=vec4(haze(vec3(.055,.050,.045)*(uSunC*.4+uSkyC),vW),vA);${G.OUT}}`;

/* ---------- masonry, timber, steel: see kit.js ---------- */
export const PARTSV = G => /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
#include <common>
#include <shadowmap_pars_vertex>
in vec4 col; in vec3 uvp; uniform highp sampler2D uParts; out vec3 vW,vN,vC; out vec2 vU; flat out float vM,vP; ${G.COMMON}
vec3 rot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void main(){ int o=int(uvp.z+.5)*2; vec4 a=texelFetch(uParts,ivec2(o&255,o>>8),0), q=texelFetch(uParts,ivec2(o+1&255,o+1>>8),0); vW=a.xyz+rot(q,position); vN=rot(q,normal); vC=col.rgb*col.rgb; vM=floor(col.a*255./16.); vU=uvp.xy; vP=uvp.z; lay(vW.xz); ${G.SHADOWV} gl_Position=a.w<.5?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*worldPosition; }`;
export const PARTSF = G => /* glsl */`
#define TX(s,u) texture(s,u)
in vec3 vW,vN,vC; in vec2 vU; flat in float vM,vP; uniform float uLamp; uniform vec3 uLampC; uniform float uLit[8]; ${G.SHADOWF}${G.COMMON}${G.haze}${LIGHT}
void main(){ vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; int m=int(vM+.5); vec3 c=vC; float id=h21(ivec2(int(vP+.5),3)); LAY=0.; vec2 q=vU; vec4 n1=texture(uNoise,q*.31+id), n2=texture(uNoise,q*.07+id*3.); float gl=0.;
  if(m==0){ c*=(.70+.50*n1.g)*(.80+.40*n2.g); vec2 b=vec2(q.x/1.1,q.y/.46); b.x+=floor(b.y)*.5; vec2 f=abs(fract(b)-.5); float e=max(smoothstep(.5-.035,.5,f.x),smoothstep(.5-.07,.5,f.y))*(1.-smoothstep(25.,90.,dist)); c*=(1.-.45*e)*(.86+.28*h21(ivec2(floor(b))+ivec2(300))); N=normalize(N+(n1.bga-.5)*.35); c*=mix(1.,.62,smoothstep(.55,.8,n2.r*.7+n2.g*.4)*.6); }
  else if(m==1){ float g=texture(uNoise,vec2(q.x*.045+id*7.,q.y*1.3+id)).r, g2=texture(uNoise,vec2(q.x*.02,q.y*.5+id)).g; c*=(.55+.85*g)*(.75+.5*g2)*(.75+.5*id); }
  else if(m==2){ c*=.86+.28*n2.g; vec3 ru=vec3(.215,.105,.055)*(.6+.8*n1.r); c=mix(c,ru,smoothstep(.60,.80,n2.r*.55+n1.g*.5)*.55); vec2 f=abs(fract(q/.32)-.5); float rv=smoothstep(.13,.09,length(f-vec2(0.)))*step(q.y,.18)*(1.-smoothstep(14.,40.,dist)); c*=1.+.35*rv; gl=.14; }
  else if(m==4){ gl=.5; c*=.8+.4*n2.g; } else if(m==5){ c*=.86+.16*n2.g+.16*n1.r; }
  if(m==3){ int k=int(vC.r*7.9+.01); float on=uLit[k]; vec3 lc=k<2||k==5?vec3(1.,.04,.015):k==2||k==6?vec3(1.,.42,.03):k==3||k==7?vec3(.05,1.,.32):vec3(1.,.72,.40); vec3 o=mix(vec3(.05)*(uSkyC+uSunC*.1),lc*(k==4?4.5:2.4),on); gl_FragColor=vec4(haze(o,vW),1.);${G.OUT} return; }
  float dark=m==6?vC.g:0.; if(m==6) c=vec3(.300,.280,.250)*vC.r*(.55+.6*n1.g)*(.75+.5*n2.g)*mix(1.,.45,smoothstep(.5,.75,n2.r*.6+n1.r*.4)); float sun=min(treeSh(vW.xz)+smoothstep(1.,5.,vW.y-height(vW.xz)),dynSh()); sun=min(sun,1.)*cloudSh(vW.xz)*ground(vW.xz).z; vec3 L=lit(N,vW,dark,vU.x,sun); vec3 o=c*L; if(gl>0.){ vec3 R=reflect(V,N); float F=.04+.96*pow(1.-max(dot(-V,N),0.),5.); o+=skyGrad(normalize(vec3(R.x,abs(R.y)+.02,R.z)))*F*gl*(1.-dark); vec3 H=normalize(uSun-V); o+=uSunC*sun*pow(max(dot(N,H),0.),40.)*gl*(1.-dark)*.5; } o+=c*lamps(vW,N); gl_FragColor=vec4(haze(o,vW),1.);${G.OUT}}`;
