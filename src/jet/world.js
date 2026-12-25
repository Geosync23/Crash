// World: periodic 4096 m farmland valley with wooded hills and mountains, trees, grass, farms, ground damage paint, sun and sky.
import * as THREE from 'three';
import { Sky, Baker, SUN, GLHASH, hazeChunk, hazeUniforms, setLook } from './sky.js';

import { Soil, NX, NZ, CELL as DC, TC, TX, TZ } from './soil.js';
import { Airport, PAV } from './airport.js';
import { MAPS, LOOK, DEF, erode } from './maps.js';
import { Sea } from './sea.js';
import { Lake } from './lake.js';
import { LANDGL, SKIN } from './lands-shade.js';
import { PLANTS, plantGeo, timberOf } from './flora.js';
import { Grow } from './grow.js';
import { City, houseParts } from './city.js';
import { TOWN, townUniforms } from './town-shade.js';
import { room } from './arena.js';
import { SURFACES, DIGS, Solids } from './surface.js';
import { Barns } from './barn.js';
export const TILE = 4096;
import { Wood, timber, strips, inStrip } from './wood.js';
const T = TILE, GN = 1024, CELL = 4, H2 = T / 2, TREEW = 512, PAGE = 64;
const PL = 640, PW = 160;                                                  // ground paint region, metres
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const wrap = d => d - T * Math.round(d / T);
const RNG = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Periodic gradient noise (period P lattice cells, P <= 256), about -0.7..0.7
const PERM = new Uint8Array(1024), GX = new Float32Array(256), GZ = new Float32Array(256);
{ const r = RNG(91), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0;[p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 1024; i++) PERM[i] = p[i & 255]; for (let i = 0; i < 256; i++) { const a = i / 256 * 6.2831853; GX[i] = Math.cos(a); GZ[i] = Math.sin(a); } }
function pn(x, z, P, s) {
  const fx = Math.floor(x), fz = Math.floor(z), u = x - fx, v = z - fz; let a = fx % P, c = fz % P; if (a < 0) a += P; if (c < 0) c += P; const b = a + 1 === P ? 0 : a + 1, d = c + 1 === P ? 0 : c + 1;
  const A = PERM[a + s & 255], B = PERM[b + s & 255], q = PERM[A + c], r = PERM[B + c], t = PERM[A + d], w = PERM[B + d], k = u * u * u * (u * (u * 6 - 15) + 10), l = v * v * v * (v * (v * 6 - 15) + 10);
  const m = GX[q] * u + GZ[q] * v, n = GX[r] * (u - 1) + GZ[r] * v, o = GX[t] * u + GZ[t] * (v - 1), p = GX[w] * (u - 1) + GZ[w] * (v - 1); const e = m + (n - m) * k, f = o + (p - o) * k; return e + (f - e) * l;
}

export { pn as noise };
let MAPN = 0, WILD = false, OWN = null, FLORA = null; /* WILD: maps with their own land instead of the farm valley's; OWN: shader text a map from another module brings along (DEF[id].glsl) */
const own = s => OWN ? s.replace('/*@land*/', OWN.land || '').replace('/*@farm*/', OWN.farm || '').replace('/*@tint*/', OWN.tint || '').replace('/*@cut*/', OWN.cut || '').replace('/*@decl*/', OWN.decl || '') : s, SM = o => new THREE.ShaderMaterial({ ...o, vertexShader: own(o.vertexShader), fragmentShader: own(o.fragmentShader), defines: { ...o.defines, MAP: MAPN, ...OWN?.defines } }); /* every ground, tree and prop shader knows which map it is on */

// ---------- shared GLSL ----------
const COMMON = /* glsl */`
precision highp usampler2D;
precision highp sampler2DArray;
uniform sampler2D uWarp, uTab, uNoise; uniform sampler2DArray uHeight, uGround, uTreeSh; uniform usampler2D uMap; uniform float uLy, uTiles;
// The land repeats every 4096 m, but an airfield, a town or an island is there only once: layer 0 is the tile round the
// origin, layer 1 every other tile. Call lay() with a true world position before asking for heights.
#ifndef SHZ
#define SHZ 1024.
#endif
float LAY=0.; void lay(vec2 w){ LAY=any(greaterThanEqual(w,vec2(2048.)))||any(lessThan(w,vec2(-2048.)))?uTiles:0.; } uniform vec2 uCloudD; uniform vec3 uSunC, uSkyC, uBnc; uniform float uTime;
${GLHASH}
float hgt(ivec2 c){ return texelFetch(uHeight,ivec3(c&1023,int(LAY)),0).r; }
float height(vec2 p){ vec2 q=p*.25, f=floor(q); ivec2 c=ivec2(f); f=q-f; float a=hgt(c), d=hgt(c+1); return f.x>f.y? a+f.x*(hgt(c+ivec2(1,0))-a)+f.y*(d-hgt(c+ivec2(1,0))) : a+f.y*(hgt(c+ivec2(0,1))-a)+f.x*(d-hgt(c+ivec2(0,1))); }
vec4 ground(vec2 p){ return TX(uGround,vec3(p/4096.+.5/1024.,LAY)); }              // normal.xz, hill shadow, forest density
${TOWN}
float cloudSh(vec2 p){ vec2 q=p+uCloudD; float n=TX(uNoise,q/2048.).g*.62+TX(uNoise,q.yx/1024.+.37).g*.38; return mix(.40,1.,smoothstep(.36,.49,n)); }
float treeSh(vec2 p){ float z=p.y-4096.*floor(p.y/4096.+.5); return abs(z)>SHZ-4.?1.:TX(uTreeSh,vec3(p.x/4096.,(z+SHZ)/(2.*SHZ),LAY)).r; }
`;
// Vector land-use map: every 4 m texel names its field, the nearest boundary line and the field across it, so edges stay crisp at any zoom.
const LAND = /* glsl */`
struct Land{ vec3 col; float grass; float bare; float dry; float hard; float snow;
#if MAP > 3 && MAP != 20
 float wet;
#endif
};
uniform sampler2D uPav; uniform vec4 uAir;
// airfield: metres to the edge of (pavement, concrete, runway, mown grass), negative inside
vec4 pave(vec2 p){ if(uAir.w<.5||LAY>.5) return vec4(16.); vec2 q=p-uAir.xy; q-=4096.*floor(q/4096.+.5); q=(q-vec2(-1088.,-544.))/vec2(2176.,800.); if(any(lessThan(q,vec2(.002)))||any(greaterThan(q,vec2(.998)))) return vec4(16.); return (textureLod(uPav,q,0.)-.5)*32.; }
void airfield(inout Land o,vec2 p,float fw,vec4 n1,vec4 n2,vec4 n3){ vec4 v=pave(p); if(v.a>8.) return; vec2 q=p-uAir.xy; float w=clamp(fw,.06,7.), tu=1.-smoothstep(-3.,3.,v.a+(n2.g-.5)*7.); float st=smoothstep(-.12,.12,sin(q.y*.2618)); vec3 g=vec3(.125,.150,.046)*mix(.86,1.12,st)*(.72+.56*n3.g)*(.85+.3*n2.g); 
#if MAP == 1
 g=vec3(.76,.81,.89)*mix(.95,1.03,st)*(.92+.12*n2.g); o.snow=mix(o.snow,1.,tu);
#endif
 o.col=mix(o.col,g,tu); o.grass=mix(o.grass,MAP==1?0.:.13,tu); o.bare*=1.-tu; o.dry*=1.-tu;
  float e=clamp(.5-v.r/w,0.,1.); if(e<=0.) return; o.snow*=1.-e; float rw=clamp(.5-v.b/w,0.,1.), cc=clamp(.5-v.g/w,0.,1.); vec3 a=mix(vec3(.108,.108,.108),vec3(.082,.086,.092),rw)*(.86+.28*n3.g)*(.92+.16*n2.g); vec2 s=q/mix(60.,7.5,cc); vec2 j=abs(fract(s)-.5)*mix(60.,7.5,cc); float jl=mix(30.,3.75,cc); vec2 js=clamp((j-(jl-.05))/w+.5,0.,1.)*min(1.,.1/w); vec2 id=floor(s); float pt=h21(ivec2(id)+ivec2(900)); vec3 c=vec3(.335,.325,.300)*(.90+.16*pt)*(.74+.52*n3.g*.6+.52*n2.g*.4); a=mix(a*(.96+.08*pt),c,cc); a*=1.-max(js.x,js.y)*.6; float oil=smoothstep(.66,.80,n2.g*.6+n3.r*.5)*cc; a*=1.-.45*oil; a=mix(a,a*.8+vec3(.03,.026,.016),smoothstep(-1.6,-.1,v.r)*.8);
#if MAP == 1
 a=mix(a,vec3(.70,.75,.83),max(smoothstep(-2.6,-.2,v.r+(n2.g-.5)*2.5),smoothstep(.60,.80,n3.g*.6+n2.g*.45)*.5)*.8);
#endif

  o.col=mix(o.col,a,e); o.grass*=1.-e; o.bare*=1.-e; o.dry*=1.-e; o.hard=e; }
float lineAA(float x,float w,float fw){ return clamp((w-abs(x))/max(fw,1e-3)+.5,0.,1.)*min(1.,2.*w/max(fw,1e-3)); }
float rowsAA(float x,float duty,float fw){ float f=abs(fract(x)-.5); return mix(clamp((duty*.5-f)/max(fw,.02)+.5,0.,1.),duty,smoothstep(.25,.6,fw)); }
#if MAP == 3
// downtown: carriageway, kerb, pavement slabs, yards, and mown lawns round the houses
void town(inout Land o,vec2 p,float fw,vec4 n1,vec4 n2,vec4 n3){ if(LAY>.5) return; vec2 q=p-uTown.xy; q-=4096.*floor(q/4096.+.5); vec2 f=abs(q)-vec2(470.,285.); float ed=1.-smoothstep(0.,32.,max(f.x,f.y)+(n3.g-.5)*30.); if(ed<=0.) return; vec4 m=textureLod(uTownM,q/vec2(1024.,640.)+.5,0.); float R=(m.r-.5)*16., S=(m.g-.5)*16., w=clamp(fw,.05,3.); bool core=abs(q.x)<239.&&abs(q.y)<151.;
  vec3 g=vec3(.105,.145,.045)*(.70+.6*n3.g)*(.85+.3*n2.g); o.col=mix(o.col,g,ed*(core?1.:.85)); o.grass=mix(o.grass,core?.07:.12,ed); o.bare*=1.-ed; o.dry*=1.-ed;
  float pv=core?clamp(.5-S/w,0.,1.):0., rd=clamp(.5-R/w,0.,1.); if(pv>0.){ float yard=smoothstep(5.2,5.9,R); vec2 s=q/vec2(1.2,.8), j=abs(fract(s)-.5); s.x+=floor(s.y)*.5; j.x=abs(fract(s.x)-.5); float jl=max(smoothstep(.5-.02-w,.5,j.x),smoothstep(.5-.03-w,.5,j.y))*clamp(.10/w,0.,1.); vec3 c=vec3(.300,.285,.262)*(.86+.22*h21(ivec2(floor(s))+ivec2(4000))*smoothstep(1.2,.2,w))*(.78+.44*n3.g)*(1.-.35*jl); c=mix(c,vec3(.150,.146,.140)*(.75+.5*n3.g)*(.85+.3*n2.g),yard); 
    vec2 sq=q-vec2(57.5,-7.5); if(all(lessThan(abs(sq),vec2(42.,32.)))){ float r=length(sq), rg=floor(r/2.2), an=atan(sq.y,sq.x)*(6.+rg*3.)/6.2831853+rg*.5; vec2 f=abs(fract(vec2(r/2.2,an))-.5); float jn=max(smoothstep(.5-.03-w*.45,.5,f.x),smoothstep(.5-.03-w*.45,.5,f.y))*clamp(.12/w,0.,1.); vec3 pa=mix(vec3(.335,.315,.285),vec3(.230,.150,.120),step(.5,fract(rg*.5))*.8)*(.84+.30*h21(ivec2(int(rg)*97,int(floor(an))+500))*smoothstep(2.4,.3,w))*(.78+.44*n3.g); c=pa*(1.-.35*jn); yard=0.; }
    c*=1.-.35*smoothstep(.70,.78,n2.g)*(1.-yard); o.col=mix(o.col,c,pv); o.grass*=1.-pv; o.hard=pv; }
  if(rd>0.){ vec3 a=vec3(.074,.074,.077)*(.80+.40*n3.g)*(.86+.28*n2.g); a=mix(a,vec3(.045,.045,.047),smoothstep(.64,.70,n3.g*.7+n2.g*.3)*.6); a*=mix(.7,1.,smoothstep(-.1,-1.2,R)); if(core) a=mix(a,vec3(.36,.35,.33),clamp((R+.24)/w+.5,0.,1.)*min(1.,.24/w)); o.col=mix(o.col,a,rd); o.grass*=1.-rd; o.hard=max(o.hard,rd); } }
#endif
#if MAP == 1
// high mountains in winter: snow wherever it can lie, rock where it cannot
Land land(vec2 p,float y,float ny,float forest,vec2 gx,vec2 gy,vec4 n1,vec4 n2,vec4 n3){ float fp=max(length(gx),length(gy)), bl=n3.g*.6+TX(uNoise,vec2(-p.y,p.x)*(61./4096.)).g*.4; Land o; o.grass=0.; o.bare=0.; o.dry=0.; o.hard=0.;
  float rk=smoothstep(.83,.71,ny+(n2.g-.5)*.18+(bl-.5)*.34); vec3 sn=vec3(.74,.79,.87)*(.90+.16*n3.g)*(.96+.08*n2.g); sn=mix(sn,vec3(.70,.78,.90),smoothstep(.45,.75,bl)*.35); vec3 ro=mix(vec3(.150,.145,.145),vec3(.285,.255,.225),smoothstep(.3,.7,bl+(n2.g-.5)*.3)); ro*=.80+.40*smoothstep(.35,.65,fract(y*.021+bl*1.3+n2.g*.15)); ro=mix(ro,sn,smoothstep(.50,.92,n2.g*.55+n3.r*.55)*.45);
  o.col=mix(sn,ro,rk); o.snow=1.-rk; o.col=mix(o.col,vec3(.30,.34,.38),smoothstep(.2,.7,forest)*.55*(1.-rk)); airfield(o,p,fp,n1,n2,n3); return o; }
#elif MAP == 2
// coral island: sand, scrub, jungle on the old volcano, reef under the water
Land land(vec2 p,float y,float ny,float forest,vec2 gx,vec2 gy,vec4 n1,vec4 n2,vec4 n3){ float fp=max(length(gx),length(gy)), bl=n3.g*.6+TX(uNoise,vec2(-p.y,p.x)*(61./4096.)).g*.4; Land o; o.bare=0.; o.dry=0.; o.hard=0.; o.snow=0.;
  vec3 sand=vec3(.60,.50,.345)*(.90+.18*n3.g)*(.92+.16*n2.r); sand*=mix(.58,1.,smoothstep(.1,1.1,y+(n3.g-.5)*.7)); sand=mix(sand,vec3(.34,.28,.19),smoothstep(.62,.72,n2.g)*smoothstep(1.,1.5,y)*smoothstep(2.1,1.6,y)*.7); vec3 sc=mix(vec3(.105,.150,.036),vec3(.205,.205,.070),smoothstep(.38,.66,bl)); sc*=.75+.5*n2.g; float g=smoothstep(2.3,3.3,y+(n2.g-.5)*2.2+(bl-.5)*2.); o.col=mix(sand,sc,g); o.grass=.42*g*g;
  float up=smoothstep(12.,40.,y+(bl-.5)*20.); o.col=mix(o.col,vec3(.075,.112,.028)*(.7+.6*n2.g),up); float rk=smoothstep(.74,.60,ny+(n2.g-.5)*.15+(bl-.5)*.25); o.col=mix(o.col,vec3(.135,.105,.085)*(.7+.6*bl),rk*up); o.grass*=1.-rk*up; o.col=mix(o.col,vec3(.040,.062,.018)*(.6+.8*n2.g),smoothstep(.15,.6,forest)*.85*g); o.grass*=1.-.7*smoothstep(.2,.6,forest);
  if(y<0.){ float co=smoothstep(.50,.62,bl*.6+n2.g*.42)*smoothstep(-1.2,-2.6,y)*smoothstep(-22.,-10.,y); o.col=mix(sand*vec3(1.18,1.2,1.2),vec3(.13,.135,.085)*(.5+n2.r),co*.85); o.grass=0.; } airfield(o,p,fp,n1,n2,n3); return o; }
#elif MAP == 20
/*@land*/
#elif MAP > 3 && MAP != 20
${LANDGL}
#else
Land land(vec2 p,float y,float ny,float forest,vec2 gx,vec2 gy,vec4 n1,vec4 n2,vec4 n3){
  float bl=n3.g*.6+TX(uNoise,vec2(-p.y,p.x)*(61./4096.)).g*.4;
  vec2 q=p+TX(uWarp,p/4096.+.5/128.).xy, cf=floor(q*.25); ivec2 c=ivec2(cf)&1023; uvec4 m=texelFetch(uMap,c,0);
  vec2 cc=(vec2(c)+.5)*4.; if(c.y>=512) cc.y-=4096.; vec2 lq=cc+(q*.25-cf-.5)*4.;
  int li=int(m.z); vec4 L=texelFetch(uTab,ivec2(li&1023,2+(li>>10)),0); float d=dot(lq,L.xy)-L.z, dc=dot(cc,L.xy)-L.z; int id=int(d*dc>=0.?m.x:m.y);
  vec4 A=texelFetch(uTab,ivec2(id,0),0), B=texelFetch(uTab,ivec2(id,1),0); float ty=A.w, fp=max(length(gx),length(gy)), dw=max(abs(dot(gx,L.xy)),abs(dot(gy,L.xy)));
  vec2 rn=B.xy; float r=dot(lq,rn), rw=max(abs(dot(gx,rn)),abs(dot(gy,rn))); d=abs(d)+(n2.r-.5)*.7;
  Land o; o.grass=B.z; o.bare=0.; o.dry=0.; o.hard=0.; o.snow=0.; vec3 k=A.rgb*(1.+(bl-.5)*.9+(n2.g-.5)*.16);
  vec3 soil=vec3(.225,.150,.092)*(.75+.5*n2.r);
  if(ty<1.5){ k=mix(k,k*vec3(1.45,1.22,.75),smoothstep(.46,.68,bl+(n2.g-.5)*.18)); }
  else if(ty<2.5){ float tr=lineAA(abs(mod(r,24.)-12.)-.95,.28,rw); k=mix(k,soil*1.1,tr*.7); k*=1.+.10*(rowsAA(r/.18,.5,rw/.18)-.5); o.dry=1.; o.grass*=1.-tr; }
  else if(ty<3.5){ float s=rowsAA(r/9.,.5,rw/9.); k*=mix(.84,1.12,s); k=mix(k,soil*1.3,.30*rowsAA(r/.30,.45,rw/.30)); o.dry=1.; }
  else if(ty<4.5){ k*=mix(.80,1.14,rowsAA(r/.85+n2.r*.25,.5,rw/.85)); o.bare=1.; }
  else if(ty<5.5){ float s=rowsAA(r/.75+n2.r*.12,.58,rw/.75); k=mix(soil,k,s*.92+.08); o.bare=1.-s; o.grass*=step(.4,s); }
  vec3 verge=vec3(.150,.165,.060)*(.7+.6*n2.g); float lt=L.w, w=max(dw,.25);
  float ew=lt>2.5?5.2:lt>1.5?2.6:lt>.5?2.1:1.1; float e=1.-smoothstep(ew-w*.5,ew+w*.5+.3,d); k=mix(k,verge,e); o.grass=mix(o.grass,.42,e); o.bare*=1.-e; o.dry*=1.-e;
  if(lt>2.5){ float a=1.-smoothstep(2.5-w*.5,2.5+w*.5,d); k=mix(k,vec3(.20,.19,.175)*(.88+.24*n2.r),a); o.grass*=1.-a; o.bare=max(o.bare,a); }
  else if(lt>1.5){ float a=lineAA(d-.85,.34,w); k=mix(k,vec3(.34,.27,.18)*(.8+.4*n2.r),a); o.grass*=1.-a; o.bare=max(o.bare,a); }
  else if(lt>.5){ float a=1.-smoothstep(.6,1.9,d); k=mix(k,vec3(.050,.055,.022),a*.8); }
  // hills: rough pasture, then heather and rock
  float up=smoothstep(26.,62.,y+(n3.g-.5)*46.); vec3 hill=mix(vec3(.150,.165,.058),vec3(.27,.215,.105),smoothstep(.36,.62,bl)); hill=mix(hill,vec3(.20,.15,.10),smoothstep(210.,330.,y+(n3.r-.5)*60.));
  k=mix(k,hill,up); o.grass=mix(o.grass,.35,up); o.bare*=1.-up; o.dry*=1.-up;
  float rk=smoothstep(.76,.60,ny+(n2.g-.5)*.10+(bl-.5)*.34)+smoothstep(300.,460.,y+(bl-.5)*190.)*.6; k=mix(k,vec3(.29,.25,.215)*(.86+.28*bl),clamp(rk,0.,1.)*up); o.grass*=1.-clamp(rk,0.,1.)*up;
  k=mix(k,vec3(.052,.066,.022)*(.65+.7*n2.g),smoothstep(.15,.55,forest)*.92); o.grass*=1.-.75*smoothstep(.2,.6,forest); o.col=k; airfield(o,p,fp,n1,n2,n3);
/*@farm*/
#if MAP == 3
  town(o,p,fp,n1,n2,n3);
#endif
  return o; }
#endif
`;
const PAINT = /* glsl */`
uniform sampler2D uPaintT, uDig, uDigM; uniform vec4 uPc;
vec2 digW(vec2 l){ return vec2(uPc.z*l.x-uPc.w*l.y,uPc.w*l.x+uPc.z*l.y); }
vec2 paintUV(vec2 p){ vec2 r=p-uPc.xy; r-=4096.*floor(r/4096.+.5); return vec2(dot(r,uPc.zw)/${PL}.,dot(r,vec2(-uPc.w,uPc.z))/${PW}.)+.5; }
bool inPaint(vec2 u){ return all(greaterThan(u,vec2(.001)))&&all(lessThan(u,vec2(.999))); }
`;
const SHADOWF = /* glsl */`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
float dynSh(){ 
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  DirectionalLightShadow s=directionalLightShadows[0]; return getShadow(directionalShadowMap[0],s.shadowMapSize,s.shadowIntensity,s.shadowBias,s.shadowRadius,vDirectionalShadowCoord[0]);
#else
  return 1.;
#endif
}
vec3 lamps(vec3 wp,vec3 N){ vec3 c=vec3(0.);
#if NUM_POINT_LIGHTS > 0
  vec3 vp=(viewMatrix*vec4(wp,1.)).xyz, vn=mat3(viewMatrix)*N;
  for(int i=0;i<NUM_POINT_LIGHTS;i++){ vec3 l=pointLights[i].position-vp; float d=length(l); c+=pointLights[i].color*getDistanceAttenuation(d,pointLights[i].distance,pointLights[i].decay)*max(dot(l/d,vn)*.8+.2,0.)*.3183; }
#endif
  return c; }
`;
const SHADOWV = 'vec4 worldPosition=vec4(vW,1.);\n#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0\n vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*worldPosition;\n#endif\n';
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const TERRV = /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
#include <common>
#include <shadowmap_pars_vertex>
in vec4 inst; uniform vec2 uMorph[6]; out vec3 vW; ${COMMON}
void main(){ vec2 g=position.xz, w=inst.xy+g*inst.z; lay(w); ivec2 b=ivec2(floor(w*.25+.5)); int s=int(inst.z*.25+.5); float h=hgt(b);
  vec2 mr=uMorph[int(inst.w+.5)]; float k=clamp((distance(w,cameraPosition.xz)-mr.x)*mr.y,0.,1.); ivec2 o=ivec2(g+.5)&1;
  if(k>0.&&(o.x|o.y)!=0) h=mix(h,.5*(hgt(b-o*s)+hgt(b+o*s)),k);
  vW=vec3(w.x,h,w.y); ${SHADOWV} gl_Position=projectionMatrix*viewMatrix*worldPosition; }`;

// Churned ground: 10 m tiles over the touched part of the strip, tessellated by distance, with a skirt against the plain terrain
const DIGV = /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
#include <common>
#include <shadowmap_pars_vertex>
in vec2 tile; out vec3 vW; ${COMMON}${PAINT}
void main(){ vec2 g=(tile+position.xz+(step(.5,position.xz)-step(position.xz,vec2(.5)))*step(vec2(.499),abs(position.xz-.5))*position.y*.03)/vec2(${TX}.,${TZ}.); vec2 l=(g-.5)*vec2(${PL}.,${PW}.), w=uPc.xy+digW(l); lay(w); vec2 d=textureLod(uDig,g,0.).rg; float n=textureLod(uNoise,w*(610./4096.),2.).g-.5, m=textureLod(uNoise,w.yx*(1640./4096.),2.).r-.5;
  float near=1.-smoothstep(25.,60.,distance(w,cameraPosition.xz)); vW=vec3(w.x,height(w)+d.r+(n*.16+m*.07)*smoothstep(.3,.8,d.g)*near-position.y*.3,w.y); ${SHADOWV} gl_Position=projectionMatrix*viewMatrix*worldPosition; }`;

const TERRF = /* glsl */`
#define TX(s,u) texture(s,u)
in vec3 vW; uniform highp sampler2DArray uMacro; uniform vec2 uOrg; uniform vec3 uDirt, uAbs; /*@decl*/ ${SHADOWF}${COMMON}${LAND}${PAINT}${hazeChunk}
void main(){
  /*@cut*/lay(vW.xz); vec2 p=vW.xz-uOrg, gx=dFdx(p), gy=dFdy(p); float fp=max(length(gx),length(gy)); vec3 V=vW-cameraPosition; float dist=length(V); V/=dist;
  vec4 g=ground(p), n1=texture(uNoise,p*(1640./4096.)), n2=texture(uNoise,p*(180./4096.)), n3=texture(uNoise,p*(23./4096.)), mc=texture(uMacro,vec3(p/4096.,LAY));
  vec3 N=vec3(g.x,sqrt(max(1.-g.x*g.x-g.y*g.y,.01)),g.y); float fr=smoothstep(.12,.5,g.w), up=smoothstep(40.,120.,vW.y);
  vec3 col=mc.rgb; float grass=.4, bare=0., dry=0., hard=0., snow=MAP==1?1.:0., wt=0.;
#if MAP > 3 && MAP != 20
  wt=mc.a;
#endif
  if(fp<2.6){ Land l=land(p,vW.y,N.y,g.w,gx,gy,n1,n2,n3); float f=smoothstep(1.,2.6,fp); col=mix(l.col,mc.rgb,f); grass=mix(l.grass,.4,f); bare=l.bare*(1.-f); dry=l.dry*(1.-f); hard=l.hard; snow=l.snow;
#if MAP > 3 && MAP != 20
    wt=mix(l.wet,mc.a,f);
#endif
  }
  float near=1.-smoothstep(.02,.30,fp); float gz=smoothstep(.02,.3,grass);
  col*=mix(1.,mix(.55+.9*n1.r,.42+1.16*n1.r,gz),.85*(1.-hard*.85)*(1.-snow*.86)); col*=mix(.86+.28*n2.r,1.,max(hard*.7,snow*.7));
  if(up>0.){ vec4 s=texture(uNoise,vec2(p.x-p.y,vW.y*.55)/190.), s2=texture(uNoise,vec2(p.x+p.y,vW.y*.45)/61.); float rk=up*smoothstep(.9,.72,N.y); col*=mix(1.,(.82+.36*s.g)*(.70+.55*s2.r),rk); N=normalize(N+vec3(s2.b-.5,0.,s2.a-.5)*rk*1.3+vec3(s.b-.5,0.,s.a-.5)*rk*2.); }
  vec2 dn=(n1.ba-.5)*mix(.9,1.3,gz)+(n2.ba-.5)*.55+(n3.ba-.5)*(.2+up*.5+fr*.4)+(n2.ba-.5)*fr*(MAP==9?.4:1.3); dn*=1.-max(.93*hard,.45*snow);
  float wet=0.; float sc=0.;
  // wreck damage: torn turf furrows and scorch
  float cave=1., ssh=1.; vec2 pu=paintUV(p); if(inPaint(pu)){ vec4 a=textureLod(uPaintT,pu,0.); a.r=a.b=0.; float dh=0.;
#ifdef FINE
    vec2 dg=textureLod(uDig,pu,0.).rg; a.r=dg.g; dh=dg.r;
#else
    vec2 tc=pu*vec2(${TX}.,${TZ}.); ivec2 lim=ivec2(${TX - 1},${TZ - 1}); // overlap the undug margin so no gap shows at the join
    #define MK(a,b) texelFetch(uDigM,clamp(ivec2(floor(tc+vec2(a,b))),ivec2(0),lim),0).r
    if(min(min(MK(.08,.08),MK(-.08,.08)),min(MK(.08,-.08),MK(-.08,-.08)))>.5) discard;
#endif
    if(a.r+a.g>.004){ float hi=(n2.r-.5)*.5+(n1.r-.5)*.55+(n1.g-.5)*.2; float dirt=smoothstep(.20,.32,a.r+hi*.75*step(.02,a.r)); vec2 sl=vec2(0.);
#ifdef FINE
      vec2 e=vec2(1./${NX}.,1./${NZ}.);
      #define DG(o) textureLod(uDig,pu+(o)*e,0.).r
      float xa=DG(vec2(-1.,0.)), xb=DG(vec2(1.,0.)), ya=DG(vec2(0.,-1.)), yb=DG(vec2(0.,1.)); sl=digW(vec2(xb-xa,yb-ya)*${(1 / (2 * DC)).toFixed(1)});
      float av=(DG(vec2(3.,2.))+DG(vec2(-3.,-2.))+DG(vec2(-2.,3.))+DG(vec2(2.,-3.)))*.25; cave=.38+.62*exp(-max(av-dh,0.)*2.6);
      vec2 su=normalize(vec2(dot(uSun.xz,uPc.zw),dot(uSun.xz,vec2(-uPc.w,uPc.z))))*${(1 / DC).toFixed(1)}; float rise=uSun.y/length(uSun.xz), oc=0.; for(int i=0;i<6;i++){ float t=.22+.13*float(i*i)+.12*float(i); oc=max(oc,DG(su*t)-dh-t*rise); } ssh=1.-smoothstep(.0,.07,oc);
#endif
      vec3 so=uDirt*(.45+1.1*n1.r)*(.7+.6*n2.g); so*=mix(vec3(1.),vec3(.62,.60,.60),smoothstep(.0,-.35,dh)); so=mix(so,vec3(.23,.145,.075)*(.5+1.*n1.r),smoothstep(-.45,-.95,dh)*.7); so*=1.+smoothstep(.03,.3,dh)*.35;
      so=mix(so,vec3(.70,.76,.86)*(.72+.42*n1.r)*mix(1.,.74,smoothstep(.0,-.7,dh)),snow*smoothstep(-1.55,-1.15,dh+(n2.g-.5)*.5)); so=mix(so,vec3(.20,.195,.185)*(.4+1.1*n1.r),hard*smoothstep(.06,-.02,dh)); dirt*=1.-.5*hard; col=mix(col,so,dirt); dn=mix(dn,(n1.ba-.5)*1.9+(n2.ba-.5)*1.2,dirt)+sl; grass*=1.-dirt; dry*=1.-dirt; wt*=1.-dirt;
      sc=smoothstep(.10,.75,a.g+((n2.g-.5)*.8+(n3.r-.5)*.5+hi*.45)*step(.01,a.g)); col=mix(col,vec3(.014,.012,.011)*(.6+.8*n1.r),sc*.94); grass*=1.-sc; } }
  N=normalize(N+vec3(-dn.x,0.,-dn.y)*mix(1.,.8,gz));
  float cl=cloudSh(p), sh=min(min(treeSh(p),dynSh()),ssh); float ndl=dot(N,uSun), soft=clamp(grass*2.5,0.,1.)*(1.-fr);
  float df=mix(max(ndl,0.),clamp(ndl*.62+.24,0.,1.),soft); float k=max(dot(V,uSun),0.); k*=k;   // turf is translucent: it wraps and glows against the light
  float sun=sh*g.z*cl; float ao=mix(1.,.55+.6*n1.r,near*.8)*mix(1.,.62,fr)*cave;
  vec3 L=uSunC*sun*(df+soft*k*k*.55*(.4+n1.r))+(uSkyC*(.55+.45*N.y)+uBnc*.5)*ao*mix(.86,1.,cl)*mix(.78,1.,sh);
  
#if MAP == 3
  L=uSunC*sun*townSh(vW+vec3(0.,.3,0.))*(df+soft*k*k*.55*(.4+n1.r))+(uSkyC*(.55+.45*N.y)+uBnc*.5)*ao*mix(.86,1.,cl)*mix(.78,1.,sh);
#endif
  vec3 c=col*L;
#if MAP == 3
  { float lp=townLamp(vW.xz); c+=col*vec3(1.,.60,.28)*lp*1.7; if(hard>.01){ float wt=hard*(.10+.80*smoothstep(.50,.66,n3.g*.62+n2.g*.38)); vec3 R=reflect(V,normalize(vec3(-(n2.b-.5)*.10*(1.-wt),1.,-(n2.a-.5)*.10*(1.-wt)))); float F=.03+.97*pow(1.-max(-V.y,0.),5.); c=mix(c,skyGrad(vec3(R.x,max(R.y,.02),R.z))*(.30+.70*townSh(vW+vec3(0.,.3,0.)+R*30.)),F*wt*.62); c+=vec3(1.,.55,.24)*lp*wt*F*.9; } }
#endif
#if MAP > 3 && MAP != 20
  if(vW.y<0.) c*=exp(vW.y*uAbs);
  if(wt>.004){ vec3 Rw=reflect(V,normalize(vec3((n1.b-.5)*.05+(n2.b-.5)*.03,1.,(n1.a-.5)*.05+(n2.a-.5)*.03)*vec3(smoothstep(4.,.1,fp),1.,smoothstep(4.,.1,fp)))); Rw.y=max(Rw.y,.02); float Fw=.05+.95*pow(1.-max(-V.y,0.),4.); c=mix(c,skyGrad(Rw)*(.30+.70*cl)+uSunC*sun*pow(max(dot(Rw,uSun),0.),220.)*.9,min(Fw*wt,1.)); }
#endif
  c+= c+=snow*(1.-sc)*uSunC*sun*vec3(.030,.034,.040)*smoothstep(.93,1.,n1.r+n2.b*.12)*6.*near; c+=uSunC*sun*k*k*k*.035*(1.-sc)*(1.-soft*.5)*n1.r; c+=col*lamps(vW,N);
  gl_FragColor=vec4(haze(c,vW),1.);${OUT}}`;

const MACROF = /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
${COMMON}${LAND}
void main(){ LAY=uLy; vec2 p=vU*4096.; vec4 g=ground(p); float e=2.; vec4 n1=vec4(.5), n2=textureLod(uNoise,p*(180./4096.),3.), n3=textureLod(uNoise,p*(23./4096.),1.);
  Land l=land(p,height(p),sqrt(max(1.-g.x*g.x-g.y*g.y,.01)),g.w,vec2(2.,0.),vec2(0.,2.),n1,n2,n3); gl_FragColor=vec4(l.col,1.);
#if MAP > 3 && MAP != 20
  gl_FragColor.a=l.wet;
#endif
}`;

// Tileable detail: r blade/soil relief, g soft blotches, ba relief slope
const NOISEF = /* glsl */`
${GLHASH}
ivec2 md(ivec2 a,int p){ return ((a%p)+p)%p; }
float vn(vec2 u,int p,int s){ vec2 q=u*float(p), f=fract(q); ivec2 c=ivec2(floor(q)); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h21(md(c,p)+s),h21(md(c+ivec2(1,0),p)+s),f.x),mix(h21(md(c+ivec2(0,1),p)+s),h21(md(c+1,p)+s),f.x),f.y); }
float fb(vec2 u,int p,int s){ float a=.5,r=0.; for(int i=0;i<6;i++){ r+=a*vn(u,p,s+i*7); p*=2; a*=.5; } return r/.984; }
float blades(vec2 u,int p,int s){ vec2 q=u*float(p); ivec2 c=ivec2(floor(q)); q=fract(q); float m=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 o=ivec2(x,y), k=md(c+o,p)+s; vec2 j=h22(k); float a=j.x*6.283+j.y*3., w=h21(k+91); vec2 d=vec2(cos(a),sin(a)), r=q-vec2(o)-h22(k+37); float t=clamp(dot(r,d),-.55,.55); float e=length(r-d*t); m=max(m,smoothstep(.17,.03,e)*(.35+.65*w)*(.6+.4*(t/.55))); } return m; }
float H(vec2 u){ u=fract(u); float b=max(max(blades(u,34,0),blades(u,46,211)*.92),blades(u,61,503)*.8); return b*.62+fb(u,24,900)*.38; }
void main(){ float e=1./512.; float h=H(vU); vec2 s=vec2(H(vU+vec2(e,0.))-h,H(vU+vec2(0.,e))-h); gl_FragColor=vec4(clamp(h*1.25-.02,0.,1.),smoothstep(.12,.88,fb(vU,5,40)),clamp(s*1.6+.5,0.,1.)); }`;

const MARKV = /* glsl */`
in vec4 a,b; uniform vec4 uPc; out vec2 vP; flat out vec4 vA; flat out vec3 vB; out vec2 vQ;
void main(){ vec2 r=a.xy-uPc.xy; r-=4096.*floor(r/4096.+.5); vec2 X=uPc.zw, Z=vec2(-X.y,X.x); vec2 c=vec2(dot(r,X),dot(r,Z)), d=vec2(dot(a.zw,X),dot(a.zw,Z)); float R=b.x*1.7+.35, l=length(d); vec2 u=l>1e-3?d/l:vec2(1.,0.), n=vec2(-u.y,u.x);
  vec2 q=position.xy; vec2 p=c-d*.5+u*q.x*(l*.5+R)+n*q.y*R; vP=p-c; vQ=p; vA=vec4(d,l,b.w); vB=b.xyz; gl_Position=vec4(p/vec2(${PL / 2}.,${PW / 2}.),0.,1.); }`;
const MARKF = /* glsl */`
in vec2 vP; in vec2 vQ; flat in vec4 vA; flat in vec3 vB; uniform sampler2D uNoise;
void main(){ vec2 d=vA.xy; float t=clamp(dot(vP,-d)/max(dot(d,d),1e-6),0.,1.); vec2 e=vP+d*t; float s=length(e)/vB.x; vec2 u=vA.z>1e-3?d/vA.z:vec2(1.,0.);
  vec4 n=texture(uNoise,vQ*.11), m=texture(uNoise,vec2(dot(vQ,u)*.03,dot(vQ,vec2(-u.y,u.x))*.45)); m=mix(n.brga,m,smoothstep(.02,.3,vA.z/vB.x)); float w=(n.r-.5)*.75+(m.g-.5)*.8+(n.g-.5)*.9; s+=w*.62;
  float cut=smoothstep(1.05,.2,s); float rim=smoothstep(.72,1.,s)*smoothstep(1.62,1.05,s);
  gl_FragColor=vec4(cut*vB.z*(.8+.4*m.r),vB.y*smoothstep(1.55,.25,s),rim*vB.z*step(.12,vB.z),0.); }`;

// ---------- foliage ----------
const FOLIAGE = /* glsl */`
vec3 leafLight(vec3 col,vec3 N,float ao,vec3 V,float sun,float dens,float hy,float trunk){
  float shade=mix(1.,smoothstep(.25,.95,hy),dens*.85); float s=sun*shade; float d=dot(N,uSun), w=mix(clamp(d*.72+.28,0.,1.),max(d,0.),trunk); float k=max(dot(V,uSun),0.); k*=k;
  return col*(uSunC*s*(w*w*.55+w*.75)*(.35+.65*ao)+uSunC*vec3(.98,.95,.42)*s*k*k*(1.-trunk)*(.2+.8*ao)*.62*(1.-.6*max(d,0.))+(uSkyC*(.62+.38*N.y)+uBnc*max(.3-N.y*.5,0.))*mix(.30,1.,ao)*mix(1.,.45+.55*hy,dens)); }
#if MAP > 3 && MAP != 20
uniform vec3 uSpc[4];
#define SPC uSpc
vec3 tint(vec3 c,float h,int sp){
#if MAP == 4
 float w=fract(h*17.31); if(sp!=1) return c*mix(vec3(.62,.76,.72),vec3(1.42,1.20,.80),w)*(w>.965?vec3(1.5,1.05,.55):vec3(1.));
#endif
 return c*mix(vec3(.74,.84,.82),vec3(1.24,1.10,.88),h); }
#else
const vec3 SPC[4]=vec3[4](vec3(.096,.120,.036),vec3(.140,.145,.042),vec3(.048,.082,.036),vec3(.088,.112,.034));
vec3 tint(vec3 c,float h,int sp){ float w=fract(h*17.31); return c*mix(vec3(.70,.82,.8),vec3(1.24,1.08,.88),h)*(sp<2&&w>.94?vec3(1.75,1.15,.7):vec3(1.))/*@tint*/; }
#endif
`;
// Falling tree angle: a pure function of time since the blow, so replays can scrub.
const FALL = /* glsl */`float fallA(float t,float h){ if(t<=0.) return 0.; float Td=.52*sqrt(h)+.15, u=t/Td; const float E=1.50; if(u<1.) return E*(.22*u+.78*u*u*u); float v=u-1.; return E-.085*exp(-3.2*v)*abs(sin(v*6.2)); }`;
const TREEMV = /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
in vec3 aux; in vec4 a,b; out vec3 vW,vN; out vec2 vT; out vec4 vX; flat out vec4 vI; ${COMMON}${FALL}
#ifdef BAKE
uniform vec4 uFr; 
#endif
void main(){ vec3 p=position, n=normal; vT=uv; vX=vec4(aux,p.y);
#ifdef BAKE
  float c=cos(uFr.x), s=sin(uFr.x), ce=cos(uFr.y), se=sin(uFr.y); vec3 f=vec3(c*ce,se,s*ce), r=vec3(s,0.,-c), u=cross(f,r); vec3 q=p-vec3(0.,.5,0.); vW=vec3(dot(q,r),dot(q,u),dot(q,f)); vN=n; vI=vec4(0.); gl_Position=vec4(dot(q,r)/uFr.z,dot(q,u)/uFr.z,-dot(q,f)*.5,1.);
#else
  float h=a.w, c=cos(b.x), s=sin(b.x); p*=h; if(aux.z>.5&&p.y<.02) p.y=-.6;
  p.xz=vec2(p.x*c-p.z*s,p.x*s+p.z*c); n.xz=vec2(n.x*c-n.z*s,n.x*s+n.z*c);
  float an=fallA(uTime-b.w,h); float hg=h*.041667; if(an>0.&&b.y>=3.){ float fl=min(an*3.,1.); p.y*=1.-.74*fl; p.xz*=1.+.22*fl; p.xz+=vec2(cos(b.z),sin(b.z))*h*.35*fl; } else if(an>0.&&aux.z<1.5&&(aux.z<.5||aux.z>1.1)){ vec3 ax=vec3(cos(b.z),0.,sin(b.z)); float ca=cos(an), sa=sin(an); float l=dot(p,ax); vec3 o=p-vec3(0.,hg,0.); float m=dot(o,ax); vec3 pe=o-ax*m-vec3(0.,o.y,0.); p=pe+ax*(m*ca+o.y*sa)+vec3(0.,hg+o.y*ca-m*sa,0.); if(p.y<.12) p.y=.12+(p.y-.12)*.12; float k=dot(n,ax), ny=n.y; n+=ax*(k*ca+ny*sa-k)+vec3(0.,ny*ca-k*sa-ny,0.); }
  float wv=uTime*1.3+a.x*.07+a.z*.05; p.xz+=(sin(wv)+.5*sin(wv*2.3+p.y))*vec2(.012,.007)*max(p.y-1.,0.)*(an>0.?0.:1.); p+=n*aux.y*sin(uTime*4.1+dot(position,vec3(41.,37.,53.)))*.035;
  vec3 o=a.xyz; o.xz=cameraPosition.xz+mod(o.xz-cameraPosition.xz+2048.,4096.)-2048.; vW=o+p; vN=n; lay(o.xz); vec4 g=ground(a.xz); vI=vec4(b.y,g.z*cloudSh(a.xz),g.w,floor(b.y)); vI.x=fract(b.y); vI.y*=townSh(o+vec3(0.,h*.55,0.)); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
#endif
}`;
const TREEMF = /* glsl */`
#define TX(s,u) texture(s,u)
in vec3 vW,vN; in vec2 vT; in vec4 vX; flat in vec4 vI; uniform sampler2D uLeaf; uniform vec4 uFr; ${COMMON}${hazeChunk}${FOLIAGE}
void main(){ vec4 t=texture(uLeaf,vT); bool wood=vX.z>.5; float al=wood?1.:t.r; float fw=fwidth(t.r); vec3 gn=normalize(cross(dFdx(vW),dFdy(vW)));
#ifdef BAKE
  float fc=abs(gn.z);
#else
  float fc=abs(dot(gn,normalize(vW-cameraPosition)));
#endif
  if(!wood){ al*=smoothstep(.04,.32,fc); al=clamp((al-.42)/max(fw,.08)+.5,0.,1.); }
  vec3 N=normalize(vN); int sp=int(uFr.w+.5); vec3 c=wood?(vX.z>1.5?vec3(.42,.30,.17):vec3(.165,.125,.090)*(sp==1?1.7:1.)):SPC[sp]*(.45+1.1*t.g);
#if MAP == 9
  if(sp==3) c=mix(vec3(.105,.100,.090),vec3(.30,.29,.262),vT.y)*(.35+.65*vX.x);
#endif
#ifdef BAKE
  if(al<.5) discard; gl_FragColor=BAKE==0?vec4(sqrt(c*2.),1.):vec4(N*.5+.5,wood?.12:vX.x*.8+.2);
#else
  if(al<.12) discard; vec3 V=normalize(vW-cameraPosition); if(!wood){ c=tint(c,vI.x,sp); } 
#if MAP == 1
 if(!wood) c=mix(c,vec3(.62,.68,.78),smoothstep(.45,1.05,N.y+t.g*.35-.15)*.75);
#endif
  c=leafLight(c,N,vX.x,V,vI.y,vI.z*.9,vX.w,wood?1.:0.); gl_FragColor=vec4(haze(c,vW),al);${OUT}
#endif
}`;
const TREEIV = /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
in vec2 page; uniform sampler2D uTrees, uHid; uniform vec4 uTR; uniform float uRad[4]; out vec2 vT; out vec3 vW; flat out vec4 vI; flat out vec4 vJ; out float vH; ${COMMON}
void main(){ int k=gl_VertexID>>2, v=gl_VertexID&3; gl_Position=vec4(2.,2.,2.,1.); if(float(k)>=page.y) return; int id=int(page.x+.5)+k; ivec2 tc=ivec2(id&${TREEW - 1},id>>9); vec4 t=texelFetch(uTrees,tc,0); float hd=texelFetch(uHid,tc,0).r; if(hd>.7) return;
  float sp=floor(t.w/64.), h=t.w-sp*64.; vec3 o=t.xzy; o.xz=cameraPosition.xz+mod(o.xz-cameraPosition.xz+2048.,4096.)-2048.; lay(o.xz); if(hd>.1&&(hd<.25)==(LAY>.5)) return; vec2 dh=o.xz-cameraPosition.xz; float dd=length(dh); float far=sp>2.5?uTR.z:uTR.y; if(dd<uTR.x||dd>far) return; float g=smoothstep(far,far*.86,dd);
  float hs=h21(ivec2(id,77)), rot=h21(ivec2(id,5))*6.2831853;
#if MAP == 9
  if(sp>2.5){ rot=fract(h)*3.1415927; h=1.; hs=.5; }
#endif
  vec3 c=o+vec3(0.,h*.5*g,0.), f=cameraPosition-c; float L=length(f); f/=L; float az=atan(f.z,f.x), el=asin(clamp(f.y,-1.,1.));
  float ai=floor((az-rot)/.785398+.5), ei=el<.28?0.:el<.78?1.:2.; vec3 r=normalize(vec3(f.z,0.,-f.x)+vec3(1e-5,0.,0.)), u=cross(f,r); vec2 q=vec2(v==1||v==2?1.:-1.,v>1?1.:-1.); float R=uRad[int(sp)]*h*g;
  vW=c+(r*q.x+u*q.y)*R; vT=vec2((mod(ai,8.)+q.x*.5+.5)/8.,(sp*3.+ei+q.y*.5+.5)/12.); float da=az-ai*.785398; vec4 gr=ground(t.xy); vI=vec4(hs,gr.z*cloudSh(t.xy)*townSh(o+vec3(0.,h*.55,0.)),gr.w,sp); vJ=vec4(cos(da),sin(da),0.,0.); vH=clamp((vW.y-o.y)/h,0.,1.); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const TREEIF = /* glsl */`
#define TX(s,u) texture(s,u)
in vec2 vT; in vec3 vW; flat in vec4 vI; flat in vec4 vJ; in float vH; uniform sampler2D uAt0, uAt1; ${COMMON}${hazeChunk}${FOLIAGE}
void main(){ vec4 a=texture(uAt0,vT); float lod=clamp(log2(max(fwidth(vT.x)*1024.,1.)),0.,4.); float cut=mix(.5,.30,lod*.25); float al=clamp((a.a-cut)/max(fwidth(a.a),.12)+.5,0.,1.); if(al<.12) discard;
  vec4 b=texture(uAt1,vT); vec3 N=normalize(b.xyz/max(a.a,.05)*2.-1.+1e-4); N.xz=vec2(N.x*vJ.x-N.z*vJ.y,N.x*vJ.y+N.z*vJ.x); vec3 c=a.rgb/max(a.a,.05); c=c*c*.5; float ao=clamp((b.a/max(a.a,.05)-.2)/.8,0.,1.); int sp=int(vI.w+.5);
  c=tint(c,vI.x,sp);
#if MAP == 1
 c=mix(c,vec3(.60,.66,.76),smoothstep(.40,1.05,N.y+ao*.25-.1)*.66);
#endif
 c=leafLight(c,N,ao,normalize(vW-cameraPosition),vI.y,vI.z*.9,vH,0.); gl_FragColor=vec4(haze(c,vW),al);${OUT}}`;
// Every tree silhouette as seen from the sun, projected once onto the ground shadow map.
const TSHV = /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
uniform sampler2D uTrees,uHid; uniform float uRad[4]; uniform float uBase, uShift; uniform vec3 uSun; out vec2 vT; ${COMMON}
void main(){ int id=int(uBase+.5)+gl_InstanceID; ivec2 tc=ivec2(id&${TREEW - 1},id>>9); vec4 t=texelFetch(uTrees,tc,0); gl_Position=vec4(2.,2.,2.,1.); LAY=uLy; float hd=texelFetch(uHid,tc,0).r; if(hd>.7||(hd>.1&&(hd<.25)==(LAY>.5))) return; float sp=floor(t.w/64.), h=t.w-sp*64.; if(abs(t.y)>SHZ+176.) return;
  float rot=h21(ivec2(id,5))*6.2831853;
#if MAP == 9
  if(sp>2.5){ rot=fract(h)*3.1415927; h=1.; }
#endif
  float az=atan(uSun.z,uSun.x), ai=floor((az-rot)/.785398+.5); vec2 q=vec2(position.x,position.y), aw=-normalize(uSun.xz), pr=vec2(-aw.y,aw.x); float se=uSun.y, te=se/sqrt(1.-se*se); vec4 g=ground(t.xy); float sl=-dot(g.xy,aw); te=max(te+sl,.12); float R=uRad[int(sp)]*h;
  vec2 p=t.xy+aw*(h*.5/te)+aw*q.y*R*(1./te)*.98+pr*q.x*R; p.x+=uShift; vT=vec2((mod(ai,8.)+q.x*-.5+.5)/8.,(sp*3.+q.y*.5+.5)/12.); gl_Position=vec4(p.x/2048.-1.,p.y/SHZ,0.,1.); }`;
const TSHF = 'in vec2 vT; uniform sampler2D uAt0; void main(){ float a=smoothstep(.25,.7,textureLod(uAt0,vT,1.).a); gl_FragColor=vec4(1.-a*.94); }';

const PROPV = /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
in vec3 color; in vec4 a; in vec2 b; out vec3 vW,vN,vC; flat out float vS; ${COMMON}
void main(){ vec3 p=position*b.x, n=normal; float c=cos(a.w), s=sin(a.w); p.xz=vec2(p.x*c-p.z*s,p.x*s+p.z*c); n.xz=vec2(n.x*c-n.z*s,n.x*s+n.z*c); vec3 o=a.xyz;
#ifdef FLAT
  uniform_dummy;
#endif
  if(b.y>0.) o.xz=cameraPosition.xz+mod(o.xz-cameraPosition.xz+2048.,4096.)-2048.; lay(o.xz); if(distance(o.xz,cameraPosition.xz)>abs(b.y)) { gl_Position=vec4(2.,2.,2.,1.); return; } vW=o+p; vN=n; vC=color; vS=ground(a.xz).z*cloudSh(a.xz)*townSh(vW+n*4.); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`.replace(/#ifdef FLAT[\s\S]*?#endif\n/, '');
const PROPF = /* glsl */`
#define TX(s,u) texture(s,u)
in vec3 vW,vN,vC; flat in float vS; ${COMMON}${hazeChunk}${SKIN}
void main(){ vec3 N=normalize(vN); vec2 q=abs(N.y)>.5?vW.xz:vec2(dot(vW.xz,vec2(-N.z,N.x)),vW.y); vec4 n=texture(uNoise,q*vec2(.35,.09)); vec3 c=vC*(.72+.56*n.r)*(.8+.4*texture(uNoise,q*.03).g);
#if MAP == 1
 if(N.y>.3) c=vec3(.78,.83,.91)*(.9+.2*n.g);
#endif
#if MAP > 3 && MAP != 20
 c=skin(vC,N,vW,length(fwidth(vW)))*(.84+.32*texture(uNoise,q*.11).g)*(.9+.2*n.g);
#endif

  c*=uSunC*max(dot(N,uSun),0.)*vS*1.15+uSkyC*(.6+.4*N.y)+uBnc*max(-N.y+.6,0.); gl_FragColor=vec4(haze(c,vW),1.);${OUT}}`;
const PSHV = '\n#ifndef SHZ\n#define SHZ 1024.\n#endif\nin vec4 a; in vec2 b; uniform vec3 uSun; uniform float uShift; void main(){ vec3 p=position*b.x; float c=cos(a.w), s=sin(a.w); p.xz=vec2(p.x*c-p.z*s,p.x*s+p.z*c); vec2 g=a.xz+p.xz-uSun.xz/uSun.y*max(p.y,0.); g.x+=uShift; gl_Position=vec4(g.x/2048.-1.,g.y/SHZ,0.,1.); }';

// the same building once it is broken open (barn.js): places come from the processor, paint and grain stay where they were on the drawing
const BARNV = /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
#include <common>
#include <shadowmap_pars_vertex>
in vec3 color,p0,n0; uniform vec4 uA; out vec3 vW,vN,vC,vP,vM; flat out float vS; ${COMMON}
vec3 trn(vec3 p){ float c=cos(uA.w), s=sin(uA.w); return vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c); }
void main(){ lay(uA.xz); vW=uA.xyz+trn(position); vN=trn(normal); vP=uA.xyz+trn(p0); vM=trn(n0); vC=color; vS=ground(uA.xz).z*cloudSh(uA.xz)*townSh(vP+vM*4.); ${SHADOWV} gl_Position=projectionMatrix*viewMatrix*worldPosition; }`;
const BARNF = /* glsl */`
#define TX(s,u) texture(s,u)
in vec3 vW,vN,vC,vP,vM; flat in float vS; ${SHADOWF}${COMMON}${hazeChunk}${SKIN}
void main(){ vec3 N=normalize(vN), M=normalize(vM); vec2 q=abs(M.y)>.5?vP.xz:vec2(dot(vP.xz,vec2(-M.z,M.x)),vP.y); vec4 n=texture(uNoise,q*vec2(.35,.09)); vec3 c=vC*(.72+.56*n.r)*(.8+.4*texture(uNoise,q*.03).g);
#if MAP == 1
 if(M.y>.3) c=vec3(.78,.83,.91)*(.9+.2*n.g);
#endif
#if MAP > 3 && MAP != 20
 c=skin(vC,M,vP,length(fwidth(vW)))*(.84+.32*texture(uNoise,q*.11).g)*(.9+.2*n.g);
#endif

  c*=uSunC*max(dot(N,uSun),0.)*vS*dynSh()*1.15+uSkyC*(.6+.4*N.y)+uBnc*max(-N.y+.6,0.)+lamps(vW,N); gl_FragColor=vec4(haze(c,vW),1.);${OUT}}`;
const BSHV = '\n#ifndef SHZ\n#define SHZ 1024.\n#endif\nuniform vec4 uA; uniform vec3 uSun; uniform float uShift; void main(){ vec3 p=position; float c=cos(uA.w), s=sin(uA.w); p.xz=vec2(p.x*c-p.z*s,p.x*s+p.z*c); vec2 g=uA.xz+p.xz-uSun.xz/uSun.y*max(p.y,0.); g.x+=uShift; gl_Position=vec4(g.x/2048.-1.,g.y/SHZ,0.,1.); }';

const GRV = /* glsl */`
#define TX(s,u) textureLod(s,u,0.)
#include <common>
#include <shadowmap_pars_vertex>
uniform vec4 uGr; uniform int uN,uW; uniform float uFade; out vec3 vW,vC,vN; out float vA; ${COMMON}${LAND}${PAINT}
void main(){ int i=gl_InstanceID%uW, j=gl_InstanceID/uW; ivec2 c=ivec2(uGr.xy)+ivec2(i,j); ivec2 hc=ivec2((c.x%12800+12800)%12800,(c.y%12800+12800)%12800); vec2 r=h22(hc), r2=h22(hc+51); vec2 o=(vec2(c)+r)*.32; gl_Position=vec4(2.,2.,2.,1.);
  vec2 dv=o-cameraPosition.xz; float dist=length(dv); float ed=1.-smoothstep(.45,1.,length(o-uGr.zw)/(float(uN)*.16)); if(ed<=.0||dist<.35) return; lay(o);
  vec4 g=ground(o), n2=textureLod(uNoise,o*(180./4096.),0.), n3=textureLod(uNoise,o*(23./4096.),0.); float dy=0., y=height(o); vec2 wi=vec2(.12,0.); Land l=land(o,y,.99,g.w,wi,wi.yx,n2,n2,n3);
  float hh=l.grass*(.55+.75*r2.x)*(.7+.6*n2.g); vec2 pu=paintUV(o); if(inPaint(pu)){ vec4 a=textureLod(uPaintT,pu,0.); vec2 dg=textureLod(uDig,pu,0.).rg; y+=dg.r; dy=dg.r; hh*=1.-smoothstep(.12,.3,max(dg.g,a.g*.8)); }
  hh*=ed*uFade*smoothstep(.35,1.6,dist); if(hh<.03) return;
  float bl=aB.x, an=r2.y*6.283+bl*2.1; vec2 d=vec2(cos(an),sin(an)); vec3 V=normalize(vec3(dv.x,0.,dv.y)+1e-4); vec2 sd=normalize(mix(vec2(-V.z,V.x),vec2(-d.y,d.x),.45)); float t=position.y; float w=(.0032+.003*r.x+l.dry*.001)*(1.+dist*.13);
  float lean=(.22+.5*fract(r.y*7.+bl*.37))*(1.-l.dry*.6); float wv=sin(uTime*1.9+o.x*.55+o.y*.35)*.5+sin(uTime*3.3+o.x*1.3)*.2; vec2 bd=d*lean*t*t*hh+vec2(.8,.35)*wv*.13*t*t*hh; vec2 q=o+d*.07*bl;
  vW=vec3(q.x,height(q)+dy-.02,q.y)+vec3(bd.x+sd.x*position.x*w,hh*t*(1.-.18*lean*t),bd.y+sd.y*position.x*w); vC=l.col*mix(vec3(1.),vec3(1.16,1.08,.92),t*t)*(.72+.56*r2.x)*mix(.40,1.18,t); vC=mix(vC,vC*vec3(1.22,1.08,.75),step(.8,r.x)); vC=mix(l.col*.92,vC,min(ed*1.6,1.)); vN=normalize(vec3(d.x*.5,1.1,d.y*.5)); vA=g.z*cloudSh(o)*treeSh(o)*townSh(vW+vec3(0.,.3,0.)); ${SHADOWV} gl_Position=projectionMatrix*viewMatrix*worldPosition; }`.replace('uniform vec4 uGr;', 'in vec2 aB; uniform vec4 uGr;');
const GRF = /* glsl */`
#define TX(s,u) texture(s,u)
in vec3 vW,vC,vN; in float vA; ${SHADOWF}${COMMON}${hazeChunk}
void main(){ vec3 V=normalize(vW-cameraPosition), N=normalize(vN); float k=max(dot(V,uSun),0.); k*=k; float s=vA*dynSh();
  vec3 c=vC*(uSunC*s*(clamp(dot(N,uSun)*.62+.26,0.,1.)+k*k*.62)+uSkyC*.95); c+=vC*lamps(vW,N); gl_FragColor=vec4(haze(c,vW),1.);${OUT}}`;

// ---------- geometry helpers ----------
const quadGeo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const instanced = (g, attrs, n) => { const i = new THREE.InstancedBufferGeometry(); i.index = g.index; for (const k in g.attributes) i.setAttribute(k, g.attributes[k]); for (const k in attrs) i.setAttribute(k, attrs[k]); i.instanceCount = n; return i; };
const iattr = (a, n, dyn) => { const b = new THREE.InstancedBufferAttribute(a, n); if (dyn) b.setUsage(THREE.DynamicDrawUsage); return b; };
const data = (arr, w, h, fmt, type, linear, internal) => { const t = new THREE.DataTexture(arr, w, h, fmt, type); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter; if (internal) t.internalFormat = internal; t.needsUpdate = true; return t; };

const layers = (arr, w, h, n, fmt, type, linear) => { const t = new THREE.DataArrayTexture(arr, w, h, n); t.format = fmt; t.type = type; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true; return t; };

// Unit-height tree: trunk + stump + leaf cards with puffed normals. aux = (ao, flutter, 0 leaf | 1 wood | 2 stump splinter)
const RAD0 = [.68, .58, .56, .95]; let RAD = RAD0;
function treeGeo(sp) { if (FLORA) return plantGeo(FLORA[sp], sp); const palm = MAPN === 2 && sp === 1;
  const r = RNG(400 + sp * 37), P = [], N = [], U = [], A = [], I = []; const v = (x, y, z, nx, ny, nz, u, w, a, b, c) => { P.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l, ny / l, nz / l); U.push(u, w); A.push(a, b, c); return P.length / 3 - 1; };
  const cyl = (y0, y1, r0, r1, x1 = 0, z1 = 0, x0 = 0, z0 = 0, k = 5, id = 1.2) => { const b = P.length / 3; for (let i = 0; i <= k; i++) { const a = i / k * 6.2832, c = Math.cos(a), s = Math.sin(a); v(x0 + c * r0, y0, z0 + s * r0, c, 0, s, 0, 0, .7, 0, id); v(x1 + c * r1, y1, z1 + s * r1, c, 0, s, 0, 0, .6, 0, id); } for (let i = 0; i < k; i++) { const q = b + i * 2; I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } };
  if (palm) { let x = 0, z = 0; for (let i = 0; i < 7; i++) { const a = i / 7, b = (i + 1) / 7, nx = .17 * b * b, y0 = a * .84, y1 = b * .84; cyl(y0, y1, .024 - a * .009, .024 - b * .009, nx, z, x, z, 6, i ? 1.2 : 1); x = nx; } }
  else if (sp !== 3) { const R = sp === 2 ? .018 : .024, k = .5 / 12; cyl(0, k, R * 1.35, R * 1.08, 0, 0, 0, 0, 6, 1); cyl(k, sp === 2 ? .95 : .55, R * 1.08, R * .4, 0, 0, 0, 0, 6); for (let i = 0; i < 5; i++) { const a = i * 1.256 + .4, c = Math.cos(a) * R * .7, s = Math.sin(a) * R * .7, b = P.length / 3; v(c * 1.15, k * .9, s * 1.15, c, .2, s, 0, 0, .8, 0, 2); v(c * .1 - s * .8, k * .9, s * .1 + c * .8, c, .2, s, 0, 0, .8, 0, 2); v(c, k * (1.25 + r() * .4), s, c, .2, s, 0, 0, 1, 0, 2); I.push(b, b + 1, b + 2); } }
  if (sp < 2 && !palm) for (let i = 0; i < 4; i++) { const a = i * 1.7 + r(), d = sp ? .10 : .22; cyl(.30 + i * .05, .58 + r() * .12, .011, .004, Math.cos(a) * d, Math.sin(a) * d, 0, 0, 3); }
  const card = (c, n, t, w, h, tex, cc, ao) => {                       // centre, facing, up tangent
    const n1 = new THREE.Vector3(...n).normalize(), tx = new THREE.Vector3(...t).cross(n1).normalize(), ty = n1.clone().cross(tx), b = P.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const px = c[0] + tx.x * x * w + ty.x * y * h, py = c[1] + tx.y * x * w + ty.y * y * h, pz = c[2] + tx.z * x * w + ty.z * y * h; const dx = px - cc[0], dy = (py - cc[1]) * .9 + .06, dz = pz - cc[2], l = Math.hypot(dx, dy, dz) || 1; v(px, py, pz, dx / l + n1.x * .25, dy / l + n1.y * .25, dz / l + n1.z * .25, (tex + .5 + x * .49) / 2, .5 + y * .49, clamp(ao(px, py, pz)), 1, 0); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  if (palm) for (let i = 0; i < 15; i++) { // fronds: three drooping lengths, each folded along its rib
    const a = i * 2.4 + r() * .4, c = Math.cos(a), s = Math.sin(a), L = .36 + r() * .07; let px = .17, py = .85, pz = 0, el = .75 - i / 15 * 1.35; for (let k = 0; k < 3; k++) { const l = L / 3, ce = Math.cos(el), se = Math.sin(el), qx = px + c * ce * l, qy = py + se * l, qz = pz + s * ce * l, up = [-c * se, ce, -s * se], w = [.075, .085, .05][k], t0 = .97 - k * .31, t1 = t0 - .31;
      for (const m of [1, -1]) { const n = new THREE.Vector3(...up).addScaledVector(new THREE.Vector3(-s, 0, c), m * .55).normalize(), sd = [-s * m * w - up[0] * w * .5, -up[1] * w * .5, c * m * w - up[2] * w * .5], b = P.length / 3, V = (x, y, z, u, t, q) => v(x, y, z, n.x, n.y + .3, n.z, u, t, q, 1, 0), uu = m > 0 ? .985 : .515; V(px, py, pz, .75, t0, .5); V(qx, qy, qz, .75, t1, .8); V(qx + sd[0], qy + sd[1], qz + sd[2], uu, t1, 1); V(px + sd[0], py + sd[1], pz + sd[2], uu, t0, .8); I.push(b, b + 1, b + 2, b, b + 2, b + 3); } px = qx; py = qy; pz = qz; el -= .5; } }
  else if (sp === 2) for (let l = 0; l < 13; l++) { const y = .13 + l * .066, R = (1 - y) * .27 + .018, k = l < 8 ? 6 : 4; for (let i = 0; i < k; i++) { const a = (i + r() * .5 + l * .37) / k * 6.2832, c = Math.cos(a), s = Math.sin(a), rr = R * (.82 + r() * .3); card([c * rr * .5, y - rr * .16, s * rr * .5], [c * .42, 1, s * .42], [c, -.42, s], rr * .52, rr * .60, 1, [0, y - .06, 0], (x, yy, z) => .15 + Math.hypot(x, z) / R * .85); } }
  else {
    const [cy, rx, ry, n, w] = sp === 0 ? [.60, .37, .33, 64, .135] : sp === 1 ? [.57, .20, .40, 52, .105] : [.46, .66, .42, 40, .22], lobes = []; for (let i = 0; i < (sp === 0 ? 7 : 5); i++) { const a = i * 2.4 + r(), e = -.5 + i / 6 * 1.3; const g = .52 + r() * .28; lobes.push([Math.cos(a) * Math.cos(e) * rx * g, cy + Math.sin(e) * ry * (.55 + r() * .25), Math.sin(a) * Math.cos(e) * rx * g]); }
    for (let i = 0; i < n; i++) { const L = lobes[i % lobes.length], u = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - u * u), d = [q * Math.cos(a), u, q * Math.sin(a)], k = .52 * (.55 + r() * .45); const c = [L[0] + d[0] * rx * k, L[1] + d[1] * ry * k, L[2] + d[2] * rx * k], o = [c[0], (c[1] - cy) * rx / ry, c[2]]; card(c, [o[0] / rx + d[0] * .5 + (r() - .5) * .9, o[1] / rx + .25 + (r() - .5) * .9, o[2] / rx + d[2] * .5 + (r() - .5) * .9], [r() - .5, 1, r() - .5], w * (.8 + r() * .5), w * (.8 + r() * .5), 0, [0, cy - .06, 0], (x, y, z) => .12 + .62 * Math.hypot(x / rx, (y - cy) / ry, z / rx) + .30 * (y - cy) / ry); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aux', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I); return g;
}
function leafTexture() {                                                 // r mask, g shade
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), r = RNG(5); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 256);
  const leaf = (px, py, a, l, w, s) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = `rgb(255,${s | 0},0)`; x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(0, -w * 1.6, l, 0); x.quadraticCurveTo(0, w * 1.6, -l, 0); x.fill(); x.restore(); };
  for (let i = 0; i < 900; i++) { const a = r() * 6.28, d = Math.pow(r(), .56) * 104 * (1 + .16 * Math.sin(a * 5 + 1) + .08 * Math.sin(a * 11)), k = i / 900; leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r() * 6.28, 5 + r() * 4, 3 + r() * 2, 50 + 190 * k * (.6 + .4 * r())); }
  for (let k = 0; k < 2; k++) for (let i = 0; i < 26; i++) { const y = 8 + i * 9.4, w = (i / 26 * 112 + 8) * (.8 + r() * .3); for (const s of [-1, 1]) { const n = 5 + w / 7 | 0; for (let j = 0; j < n; j++) { const t = j / n; leaf(384 + s * t * w, y + t * w * .30, Math.PI / 2 + s * (.55 + r() * .5) * (r() < .5 ? 1 : -1), 9 + r() * 4, 2.2, 60 + 180 * (k * .5 + t * .4) * (.6 + r() * .4)); } } }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
// Box / gable roof builder with flat normals and vertex colours
function mesher() {
  const P = [], N = [], C = []; const tri = (a, b, c, k) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(...k); } };
  const m = { count: () => P.length / 3, quad(a, b, c, d, k) { tri(a, b, c, k); tri(a, c, d, k); }, tri,
    house(x, z, L, W, H, R, wall, roof, dark, o = .5, ends) { const X0 = x - L / 2, X1 = x + L / 2, Z0 = z - W / 2, Z1 = z + W / 2, b = -1.5, y = H - o * R / (W / 2);
      m.quad([X0, b, Z1], [X1, b, Z1], [X1, H, Z1], [X0, H, Z1], wall); m.quad([X1, b, Z0], [X0, b, Z0], [X0, H, Z0], [X1, H, Z0], wall); m.quad([X1, b, Z1], [X1, b, Z0], [X1, H, Z0], [X1, H, Z1], wall); m.quad([X0, b, Z0], [X0, b, Z1], [X0, H, Z1], [X0, H, Z0], wall); tri([X1, H, Z1], [X1, H, Z0], [X1, H + R, z], wall); tri([X0, H, Z0], [X0, H, Z1], [X0, H + R, z], wall);
      m.quad([X0 - o, y, Z1 + o], [X1 + o, y, Z1 + o], [X1 + o, H + R + .1, z], [X0 - o, H + R + .1, z], roof); m.quad([X1 + o, y, Z0 - o], [X0 - o, y, Z0 - o], [X0 - o, H + R + .1, z], [X1 + o, H + R + .1, z], roof);
      if (dark) { const e = .04; for (const [u, w, h0, h1, k = [.03, .03, .035]] of dark) { m.quad([x + u, h0, Z1 + e], [x + u + w, h0, Z1 + e], [x + u + w, h1, Z1 + e], [x + u, h1, Z1 + e], k); m.quad([x + u + w, h0, Z0 - e], [x + u, h0, Z0 - e], [x + u, h1, Z0 - e], [x + u + w, h1, Z0 - e], k); } for (const [u, w, h0, h1, k = [.03, .03, .035]] of ends || []) { m.quad([X1 + e, h0, z + u + w], [X1 + e, h0, z + u], [X1 + e, h1, z + u], [X1 + e, h1, z + u + w], k); m.quad([X0 - e, h0, z + u], [X0 - e, h0, z + u + w], [X0 - e, h1, z + u + w], [X0 - e, h1, z + u], k); } } },
    cyl(x, y0, y1, z, r, k, c, dome) { for (let i = 0; i < k; i++) { const a = i / k * 6.2832, b = (i + 1) / k * 6.2832, p = [x + Math.cos(b) * r, z + Math.sin(b) * r], q = [x + Math.cos(a) * r, z + Math.sin(a) * r]; m.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], c); tri([p[0], y1, p[1]], [q[0], y1, q[1]], [x, y1 + dome, z], c); } },
    geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; } }; return m;
}
// a farmstead: what the mesher draws and what barn.js breaks
const FARM = [
  { id: 'barn', name: 'Barn', price: 185000, make: ['house', 0, 0, 30, 14, 5.5, 4.2, [.19, .085, .055], [.20, .205, .21], [[-4, 5, 0, 4.4], [6, 1.6, 2, 3.4], [-11, 1.6, 2, 3.4]]], roof: 'sheet' },
  { id: 'house', name: 'Farmhouse', price: 420000, mat: 'brick', roof: 'timber', make: ['house', 4, 24, 13, 8, 5.2, 3.2, [.46, .40, .32], [.24, .105, .065], [[-5, 1.1, 1, 2.3], [-1, 1.1, 1, 2.3], [3.6, 1.1, 1, 2.3], [-5, 1.1, 3.4, 4.6], [-1, 1.1, 3.4, 4.6], [3.6, 1.1, 3.4, 4.6], [1.2, 1.1, 0, 2.2]]] },
  { id: 'chimney', name: 'Chimney', price: 9000, mat: 'brick', make: ['house', 4, 24, 1, 1, 9.2, .2, [.32, .16, .10], [.2, .1, .08]] },
  { id: 'shed', name: 'Cowshed', price: 96000, make: ['house', -24, 14, 9, 22, 3.6, 2.2, [.22, .17, .12], [.27, .16, .11], [[-3, 6, 0, 2.8]]] },
  { id: 'silo1', name: 'Silo', price: 64000, mat: 'steel', make: ['cyl', 20, -1, 11, -3, 2.6, 10, [.27, .28, .28], 1.7] }, { id: 'silo2', name: 'Smaller silo', price: 52000, mat: 'steel', make: ['cyl', 20, -1, 9, 3.6, 2.4, 10, [.25, .26, .26], 1.6] }];
const drawn = parts => { const m = mesher(); for (const p of parts) m[p.make[0]](...p.make.slice(1)); return m.geo(); };
function sheepGeo() { const m = mesher(), W = [.50, .47, .40], K = [.045, .042, .04]; const blob = (x, y, z, l, h, w, c) => { const k = 5; for (let j = 0; j < 2; j++) for (let i = 0; i < k; i++) { const at = (a, b) => { const u = a / k * 6.2832, v = (b - 1) * .95; return [x + Math.sin(v) * l, y + Math.cos(v) * Math.sin(u) * h, z + Math.cos(v) * Math.cos(u) * w]; }; m.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), c); } }; blob(0, .62, 0, .55, .34, .30, W); blob(.58, .74, 0, .20, .15, .12, K); for (const a of [.3, -.3]) for (const b of [.13, -.13]) m.tri([a - .05, .45, b], [a + .05, .45, b], [a, 0, b], K); return m.geo(); }
function baleGeo() { const m = mesher(), k = 12, r = .75, w = .62, c = [.46, .34, .15], d = [.36, .25, .11]; for (let i = 0; i < k; i++) { const a = i / k * 6.2832, b = (i + 1) / k * 6.2832, A = [Math.cos(a) * r, Math.sin(a) * r + r - .04], B = [Math.cos(b) * r, Math.sin(b) * r + r - .04]; m.quad([A[0], A[1], w], [A[0], A[1], -w], [B[0], B[1], -w], [B[0], B[1], w], c); m.tri([0, r - .04, w], [A[0], A[1], w], [B[0], B[1], w], d); m.tri([0, r - .04, -w], [B[0], B[1], -w], [A[0], A[1], -w], d); } return m.geo(); }

export class World {
  static MAPS = MAPS;
  constructor(renderer, scene, opts = {}) {
    this.r = renderer; this.scene = scene; this.opts = opts; this.q = { phone: .65, low: .4, high: 1 }[opts.quality] ?? (+opts.quality || 1); /* what the physics meets does not go by the graphics settings */ this.solid = { phone: .65, low: .4, high: 1 }[opts.solid] ?? this.q; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; scene.add(this.group);
    this.sunDir = SUN.clone(); this.shadowSize = 16; this.shadowK = this.treeK = this.grassK = 1; /* graphics settings: reach of the shadows, of the woods and of the grass */ this.maxHeight = 0; this.hazeChunk = hazeChunk; this.hazeUniforms = hazeUniforms; this.fogColor = new THREE.Color(.60, .50, .42);
    const s = this.sun = new THREE.DirectionalLight(0xffffff, 6.4); s.castShadow = true; const m = this.q < .7 ? 1024 : 2048; s.shadow.mapSize.set(m, m); s.shadow.bias = -.0006; s.shadow.normalBias = .03; s.shadow.camera.near = 1; s.shadow.camera.far = 260; scene.add(s, s.target);
    this.HB = room(Float32Array, GN * GN * 2); this.lids = room(Float32Array, 8192); this.H = this.HB.subarray(0, GN * GN); this.comp = opts.comp; this.overlay = opts.overlay || []; this.choose(opts.map || 'valley'); this.soil = new Soil((x, z) => this.base(x, z)); this.soil.lock = (x, z) => !DIGS[this.kind(x, z)]; this.trees = { near: (x, z, r) => this._near(x, z, r), tree: i => this.trunks[i], fell: (i, dx, dz, t) => this._fell(i, dx, dz, t), unfell: () => this._unfell(), count: 0 }; this.wood = new Wood(this);
    this.trunks = []; this.res = []; this.hits = []; this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.box = new THREE.Box3(); this.felled = new Map(); this.marks = []; this.clearReq = true; this.fwd = new THREE.Vector3(); this.drift = new THREE.Vector2(); this.tmp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  }

  // Exactly the triangles the GPU draws at full detail (cells split along the 00-11 diagonal).
  base(x, z) { return this.at(this.two && (x >= 2048 || x < -2048 || z >= 2048 || z < -2048) ? this.HA : this.H, x, z); }
  // Is this point certainly clear of the land? Highest ground of each 64 m square, so that whatever is far up costs nothing and
  // whatever meets a mountain higher up than the aircraft still finds it there.
  over(x, y, z) { return y > this.lid[(this.two && !this.home(x, z) ? 4096 : 0) + ((z >> 6 & 63) << 6) + (x >> 6 & 63)]; }
  /* for the compiled ground probe (fast.js); easy: anything below 40 m is a field, unless it is in the one tile with an airfield or town */
  get field() { if (this.heightN !== World.prototype.heightN || this.over !== World.prototype.over) return null; /* the railway has a ground of its own */ return { H: this.H, HA: this.HA, lid: this.lid, soil: this.soil, two: this.two, easy: !this.def.kind && !this.land && MAPN !== 2 && !WILD }; }
  // is this spot in the one tile that has the airfield, town or island?
  home(x, z) { return x >= -2048 && x < 2048 && z >= -2048 && z < 2048; }
  at(H, x, z) {
    x *= .25; z *= .25; const fx = Math.floor(x), fz = Math.floor(z), u = x - fx, v = z - fz, a = fx & 1023, b = (fz & 1023) << 10, c = fx + 1 & 1023, d = (fz + 1 & 1023) << 10, h = H[b + a], k = H[d + c];
    if (u > v) { const m = H[b + c]; return h + u * (m - h) + v * (k - m); } const m = H[d + a]; return h + v * (m - h) + u * (k - m);
  }
  // what the ground is made of there: a number for the physics, a description for everyone else
  kind(x, z) {
    if (this.def.kind) return this.def.kind(this, x, z);
    if (this.land) { if (this.def.water && this.base(x, z) < 0) return 4; const a = this.base(x + 3, z) - this.base(x - 3, z), b = this.base(x, z + 3) - this.base(x, z - 3); return a * a + b * b > 26 ? 2 : 0; } if (this.two && this.home(x, z) && (this.air && this.air.sd(x, z) < 0 || this.town && this.town.paved(x, z) < 0)) return 1; if (MAPN === 2) return this.base(x, z) < 0 ? 4 : 0;
    if (!WILD && this.base(x, z) < 40) return 0; /* fields; higher up, bare rock where it is too steep for grass */
    const e = 3, a = this.base(x + e, z) - this.base(x - e, z), b = this.base(x, z + e) - this.base(x, z - e), s = a * a + b * b; return WILD ? s > 22 ? 2 : 3 : s > 34 ? 2 : 0;
  }
  surface(x, z) { return SURFACES[this.kind(x, z)]; }
  height(x, z) { const h = this.base(x, z) + (this.soil.live ? this.soil.at(x, z) : 0); if (this.sea && h < 3) { const w = this.sea.level(x, z); return w > h ? w : h; } return h; } /* what you would land on: water counts */
  heightN(x, z, N, o = 0) {
    const H = this.two && (x >= 2048 || x < -2048 || z >= 2048 || z < -2048) ? this.HA : this.H; x *= .25; z *= .25; const fx = Math.floor(x), fz = Math.floor(z), u = x - fx, v = z - fz, a = fx & 1023, b = (fz & 1023) << 10, c = fx + 1 & 1023, d = (fz + 1 & 1023) << 10, h = H[b + a], k = H[d + c]; let gx = 0, gz = 0;
    if (u > v) { const m = H[b + c]; gx = m - h; gz = k - m; } else { const m = H[d + a]; gz = m - h; gx = k - m; }
    const S = this.soil, dg = S.live ? S.at(x * 4, z * 4) : 0, nx = -gx * .25 - (dg || S.live ? S.gx : 0), nz = -gz * .25 - (S.live ? S.gz : 0), l = 1 / Math.sqrt(nx * nx + nz * nz + 1); N[o] = nx * l; N[o + 1] = l; N[o + 2] = nz * l; return h + u * gx + v * gz + dg;
  }

  choose(id) { const M = this.def = DEF[id], L = this.look = LOOK[id]; this.map = id; MAPN = M.n; WILD = MAPN > 0 && MAPN !== 3; this.land = MAPN > 3 && MAPN !== 20 ? M : null; FLORA = M.flora || null; RAD = FLORA ? FLORA.map(k => PLANTS[k].rad) : RAD0; this.crown = FLORA ? FLORA.map(k => PLANTS[k].crown) : null; this.treeTop = M.treeTop || !!M.wild; OWN = M.glsl || null; this.town = M.town ? M.town() : null; setLook(L); this.sunDir.copy(SUN); this.sun.color.setRGB(...L.sunC); this.sun.intensity = L.power; this.fogColor.setRGB(...L.fog); this.air = M.air ? M.air() : null; this.lay = M.lay ? M.lay() : null; this.runways = this.air ? this.air.runways : []; this.solids = new Solids();
    this.two = !!(this.air || this.town || this.lay || this.land); this.VB = M.fill ? new Float32Array(GN * GN * 2) : this.HB; /* VB: heights as drawn, where they differ from what things land on */ this.HA = this.two ? this.HB.subarray(GN * GN) : this.H; this.span = this.two ? 4 * T : T / 2; /* main.js moves the world one tile back when an aircraft has flown this far east: never where the one airfield could be seen to jump */ }
  // Swap the whole landscape. Frees the old one first, then builds the new one; progress(f, text) as in build().
  async setMap(id, progress = () => { }) {
    if (id === this.map && this.sky) return; if (!DEF[id]) throw new Error('No such map: ' + id); this.busy = true; this.soil.off(); this._digFlush(); this.free(); this.choose(id); await this.build(progress); this.busy = false; this.onMap?.(id);
  }
  async build(progress = () => { }) {
    const b = this.b = this.b || new Baker(this.r), P = progress, tm = this.timing = {}; let t0 = performance.now(); const lap = k => { const t = performance.now(); tm[k] = Math.round(t - t0); t0 = t; };
    const say = (k, L) => this.def.say?.[k] ?? L[MAPN]; const said = this.def.texts; P(0, say(0, said ? said[0] : ['Raising the hills', 'Raising the Alps', 'Filling the ocean', 'Zoning the suburbs'])); await this._heights(b, P); lap('heights');
    this.tx = {}; if (!WILD || this.land?.fields) { P(.08, 'Parcelling the fields'); await this._fields(b); } if (this.land) this.grown.roads(data); lap('fields');
    P(.14, said ? said[1] : say(1, ['Planting trees', 'Planting snow', 'Planting palms', 'Planting trees'])); await this._plant(b); lap('plant');
    this._uniforms(); await this._bakeGround(b); lap('ground'); P(.22, 'Growing leaves');
    await this._buildTrees(b); lap('trees'); this._buildProps(); if (this.city) await this.city.load(); await this._bakeShadows(b); lap('shadows'); P(.32, say(2, said ? said[2] : ['Mowing the meadow', 'Grooming the pistes', 'Raking the beach', 'Sweeping the streets']));
    this._buildTerrain(); this._buildDig(); this._buildGrass(); this._buildPaint(); await b.pace(0); lap('terrain');
    this.sky = new Sky(this.r, this.scene, b, this.q, T, this.opts.skySize, this.look); await this.sky.build(f => P(.35 + f * (this.def.sea ? .5 : .65), 'Gathering clouds')); this.env = this.sky.env; this.scene.environment = this.env; lap('sky');
    if (this.def.sea) { this.sea = new Sea(this); await this.sea.build(f => P(.85 + f * .15, 'Adding water')); lap('sea'); } if (this.def.after) { await this.def.after(this, { SM, COMMON, PAINT, SHADOWF, SHADOWV, haze: hazeChunk, OUT }, f => P(.9 + f * .1, say(3, []))); lap('own'); } if (this.land?.water) { this.sea = new Lake(this, COMMON); await this.sea.build(); } P(1, 'Ready');
  }

  async _heights(b, P) {
    const H = this.HA, k = 1 / GN, D = this.def; let mx = -1e9;
    if (D.fill) { await D.fill(this, b, f => P(f * .1, D.say?.[0])); for (let i = 0; i < GN * GN; i += 7) if (this.VB[i] > mx) mx = this.VB[i]; } else for (let j = 0; j < GN; j++) {
      const z = j < 512 ? j * CELL : j * CELL - T, v = j * k;
      if (WILD) { for (let i = 0; i < GN; i++) H[j * GN + i] = D.height(i * k, v, i * CELL < 2048 ? i * CELL : i * CELL - T, z, pn, null); await b.breathe(); continue; }
      for (let i = 0; i < GN; i++) {
        const u = i * k, e = Math.abs(z) + 150 * pn(u * 5, v * 5, 5, 11) + 60 * pn(u * 13, v * 13, 13, 5); let h = 8 * pn(u * 6, v * 6, 6, 1) + 2.3 * pn(u * 13, v * 13, 13, 2) + .4 * pn(u * 31, v * 31, 31, 3);
        const a = ss(330, 1150, e);
        if (a > 0) {
          const n = pn(u * 9, v * 9, 9, 21) + .5 * pn(u * 18, v * 18, 18, 22) + .25 * pn(u * 37, v * 37, 37, 23); h += a * (62 + 95 * n);
          const m = ss(820, 2000, e + 260 * pn(u * 7, v * 7, 7, 41)); if (m > 0) { let A = 1, f = 5, w = 1, s = 0; const du = u + .035 * pn(u * 6, v * 6, 6, 61), dv = v + .035 * pn(u * 6, v * 6, 6, 77); for (let o = 0; o < 7; o++) { let r = 1 - Math.abs(pn(du * f, dv * f, f, 50 + o)) * 1.75; r = Math.pow(Math.max(r, 0), 1.45) * w; s += r * A; w = clamp(r * 1.55); A *= .46; f = f * 2 + (o & 1); if (f > 250) break; } h += m * (s * 345 - 150) * (.7 + .3 * m); }
        }
        H[j * GN + i] = h; if (Math.abs(z) < 400 && h > mx) mx = h;
      }
      await b.breathe();
    }
    if (WILD && D.erode && !D.fill) await erode(H, GN, CELL, D.erode * (this.solid < .7 ? .6 : 1), RNG(33), () => b.breathe(), f => P(.02 + f * .07, 'Eroding, briefly'));
    // the home tile: the same land with room made for whatever stands there, back to normal at its edges
    if (this.two && !D.fill) { const O = this.H, { air, town } = this; for (let j = 0; j < GN; j++) { const z = j < 512 ? j * CELL : j * CELL - T; for (let i = 0; i < GN; i++) { const x = i < 512 ? i * CELL : i * CELL - T, o = j * GN + i, h0 = H[o], E = 1 - ss(1840, 2030, Math.max(Math.abs(x), Math.abs(z))); let h = h0; if (E > 0 && !D.same) { if (D.sea || this.land) h = D.height(i * k, j * k, x, z, pn, air || true); else { if (town) h += (town.elev - h) * (1 - ss(0, 95, town.away(x, z))); h = air.flat(x, z, h); } h = h0 + (h - h0) * E; } O[o] = h; if (Math.abs(z) < 400 && h > mx) mx = h; } if (!(j & 31)) await b.breathe(); } }
    if (this.land) this.grown = new Grow(this, pn).settle();
    if (WILD && !D.fill) for (let j = -65; j <= 65; j++) for (let i = 0; i < GN; i++) mx = Math.max(mx, H[(j & 1023) * GN + i]);
    { const L = this.lid = this.lids.subarray(0, this.two ? 8192 : 4096); for (let l = 0; l < L.length / 4096; l++) for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { let m = this.def.sea || this.def.water ? 3 : -1e9; for (let q = -1; q <= 17; q++) for (let p = -1; p <= 17; p++) m = Math.max(m, this.HB[l << 20 | (j * 16 + q & 1023) << 10 | (i * 16 + p & 1023)]); L[l * 4096 + j * 64 + i] = m + 12; } }
    this.maxHeight = Math.max(mx, this.def.sea || this.def.water ? 3 : -1e9);
    // sun horizon sweep: height of the shadow surface, propagated down-sun over the periodic tile
    const dz = SUN.z > 0 ? 1 : -1, sx = SUN.x / Math.abs(SUN.z), drop = CELL * SUN.y / Math.abs(SUN.z);
    this.S = []; for (const H of D.fill ? [this.VB.subarray(0, GN * GN), this.VB.subarray(GN * GN)] : this.two ? [this.H, this.HA] : [this.H]) { const S = new Float32Array(GN * GN).fill(-1e9); this.S.push(S); for (let n = 0; n < GN * 1.5; n++) { const j = (dz > 0 ? 2 * GN - n : n) & 1023, pj = (j + dz) & 1023; for (let i = 0; i < GN; i++) { const x = i + sx, f = Math.floor(x), w = x - f, a = (pj << 10) + (f & 1023), c = (pj << 10) + (f + 1 & 1023); const A = Math.max(H[a], S[a]), B = Math.max(H[c], S[c]); S[(j << 10) + i] = A + (B - A) * w - drop; } await b.breathe(); } }
  }

  // Parcels: recursive slanted cuts of the tile, rasterised to a 4 m index map.
  async _fields(b) {
    const r = RNG(20), lines = [], polys = []; const line = (nx, nz, c, type) => (lines.push({ nx, nz, c, type }), lines.length - 1);
    const e0 = line(1, 0, 0, 1), e1 = line(1, 0, T, 1), e2 = line(0, 1, -H2, 0), e3 = line(0, 1, H2, 0); const st = [{ v: [[0, -H2], [T, -H2], [T, H2], [0, H2]], e: [e2, e1, e3, e0], d: 0 }];
    while (st.length) {
      const p = st.pop(), n = p.v.length; let A = 0, cx = 0, cz = 0; for (let i = 0; i < n; i++) { const a = p.v[i], c = p.v[(i + 1) % n], k = a[0] * c[1] - c[0] * a[1]; A += k; cx += (a[0] + c[0]) * k; cz += (a[1] + c[1]) * k; } cx /= 3 * A; cz /= 3 * A; A = Math.abs(A / 2);
      if (A < (this.land ? this.land.fields.area(cz, r) : Math.abs(cz) < 700 ? 15000 + r() * 34000 : 40000 + r() * 90000)) { polys.push({ ...p, cx, cz, A }); continue; }
      let bl = 0, ax = 1, az = 0; for (let i = 0; i < n; i++) { const a = p.v[i], c = p.v[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l > bl) { bl = l; ax = dx / l; az = dz / l; } }
      let ex0 = 1e9, ex1 = -1e9, ez0 = 1e9, ez1 = -1e9; for (const q of p.v) { const s = q[0] * ax + q[1] * az, t = -q[0] * az + q[1] * ax; ex0 = Math.min(ex0, s); ex1 = Math.max(ex1, s); ez0 = Math.min(ez0, t); ez1 = Math.max(ez1, t); }
      const across = ex1 - ex0 > ez1 - ez0, an = (r() - .5) * (p.d < 2 ? .16 : .42), c = Math.cos(an), s = Math.sin(an); let nx = across ? ax : -az, nz = across ? az : ax;[nx, nz] = [nx * c - nz * s, nx * s + nz * c]; const L = Math.max(ex1 - ex0, ez1 - ez0), of = (r() - .5) * .3 * L;
      const px = cx + nx * of, pz = cz + nz * of, k = nx * px + nz * pz, u = r(), ty = this.land ? this.land.fields.road(p.d, u) : p.d < 4 ? (p.d === 0 || u < .3 ? 3 : u < .7 ? 2 : 1) : u < .52 ? 1 : u < .64 ? 2 : 0, id = line(nx, nz, k, ty), V = [[], []], E = [[], []], X = [];
      for (let i = 0; i < n; i++) { const a = p.v[i], c = p.v[(i + 1) % n], da = nx * a[0] + nz * a[1] - k, dc = nx * c[0] + nz * c[1] - k, s = da >= 0 ? 0 : 1; V[s].push(a); E[s].push(p.e[i]); if ((da >= 0) !== (dc >= 0)) { const t = da / (da - dc), q = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; X.push(q); V[s].push(q); E[s].push(id); V[1 - s].push(q); E[1 - s].push(p.e[i]); } }
      lines[id].seg = X; st.push({ v: V[0], e: E[0], d: p.d + 1 }, { v: V[1], e: E[1], d: p.d + 1 });
    }
    const M = new Uint16Array(GN * GN * 4), tab = new Float32Array(1024 * 4 * 4); this.polys = polys; this.lines = lines;
    const LF = this.land?.fields, COL = LF ? LF.col : [[.135, .170, .048], [.185, .205, .070], [.46, .325, .125], [.40, .30, .145], [.165, .110, .070], [.095, .150, .035], [.40, .34, .05], [.06, .075, .03]], HT = LF ? LF.ht : [.36, .14, .72, .13, 0, .26, .7, .3]; if (LF) { const W = this.W = new Float32Array(128 * 128 * 2); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const o = j * 128 + i; W[o * 2] = 34 * pn(i / 16, j / 16, 8, 71) + 9 * pn(i / 6.4, j / 6.4, 20, 72); W[o * 2 + 1] = 34 * pn(i / 16, j / 16, 8, 81) + 9 * pn(i / 6.4, j / 6.4, 20, 82); } }
    polys.forEach((p, i) => {
      const u = r(), hill = Math.abs(p.cz) > (this.def.open || 520); let t = hill ? (u < .6 ? 0 : u < .85 ? 1 : 3) : u < .26 ? 0 : u < .42 ? 1 : u < .60 ? 2 : u < .78 ? 3 : u < .88 ? 4 : 5; const wood = !hill && Math.abs(p.cz) > 130 && p.A < 30000 && r() < .13; p.wood = wood; p.type = t; if (wood) t = p.type = 0; if (LF) t = p.type = LF.type(p, this.grown.look(p), r);
      let bl = 0, a = 0; for (let k = 0; k < p.v.length; k++) { const q = p.v[k], w = p.v[(k + 1) % p.v.length], l = Math.hypot(w[0] - q[0], w[1] - q[1]); if (l > bl) { bl = l; a = Math.atan2(w[1] - q[1], w[0] - q[0]); } } p.ang = a; const c = COL[t], j = .82 + r() * .36, w = (r() - .5) * .16; tab.set([c[0] * j * (1 + w), c[1] * j, c[2] * j * (1 - w), t], i * 4); tab.set([-Math.sin(a), Math.cos(a), HT[t], r()], (1024 + i) * 4);
    });
    lines.forEach((l, i) => tab.set([l.nx, l.nz, l.c, l.type], (2048 + i) * 4));
    for (let i = 0; i < polys.length; i++) {
      const p = polys[i]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of p.v) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
      const E = [...new Set(p.e)].map(k => { const l = lines[k], s = l.nx * p.cx + l.nz * p.cz - l.c > 0 ? 1 : -1; return [l.nx * s, l.nz * s, l.c * s, k]; }), I0 = Math.max(0, Math.floor(x0 / 4)), I1 = Math.min(1023, Math.floor(x1 / 4)), J0 = Math.max(-512, Math.floor(z0 / 4)), J1 = Math.min(511, Math.floor(z1 / 4));
      for (let j = J0; j <= J1; j++) for (let g = I0; g <= I1; g++) { const x = g * 4 + 2, z = j * 4 + 2; let m = 1e9, w = 0; for (let k = 0; k < E.length; k++) { const e = E[k], d = e[0] * x + e[1] * z - e[2]; if (d < m) { m = d; w = e[3]; if (m < -.01) break; } } if (m >= -.01) { const o = ((j & 1023) << 10 | g) * 4; M[o] = i; M[o + 2] = w; } }
      await b.breathe();
    }
    for (let j = 0; j < GN; j++) { const z = (j < 512 ? j : j - 1024) * 4 + 2; for (let i = 0; i < GN; i++) { const o = (j << 10 | i) * 4, l = lines[M[o + 2]], x = i * 4 + 2, d = l.nx * x + l.nz * z - l.c, s = d > 0 ? 1 : -1; let q = M[o]; for (let k = 2.9; k < 9 && q === M[o]; k += 2.9) { const g = Math.floor((x - l.nx * (d + s * k)) / 4) & 1023, h = Math.floor((z - l.nz * (d + s * k)) / 4) & 1023; q = M[(h << 10 | g) * 4]; } M[o + 1] = q; } if (!(j & 31)) await b.breathe(); }
    this.M = M; const W = this.W = new Float32Array(128 * 128 * 2), hw = new Uint16Array(128 * 128 * 4), hf = THREE.DataUtils.toHalfFloat; for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const o = j * 128 + i; W[o * 2] = 34 * pn(i / 16, j / 16, 8, 71) + 9 * pn(i / 6.4, j / 6.4, 20, 72); W[o * 2 + 1] = 34 * pn(i / 16, j / 16, 8, 81) + 9 * pn(i / 6.4, j / 6.4, 20, 82); hw[o * 4] = hf(W[o * 2]); hw[o * 4 + 1] = hf(W[o * 2 + 1]); }
    this.tx = { map: data(M, GN, GN, THREE.RGBAIntegerFormat, THREE.UnsignedShortType, false, 'RGBA16UI'), tab: data(tab, 1024, 4, THREE.RGBAFormat, THREE.FloatType), warp: data(hw, 128, 128, THREE.RGBAFormat, THREE.HalfFloatType, true) };
  }
  _warp(x, z, o) { const W = this.W; x /= 32; z /= 32; const fx = Math.floor(x), fz = Math.floor(z), u = x - fx, v = z - fz, a = fx & 127, b = (fz & 127) * 128, c = fx + 1 & 127, d = (fz + 1 & 127) * 128; for (let k = 0; k < 2; k++) o[k] = (W[(b + a) * 2 + k] * (1 - u) + W[(b + c) * 2 + k] * u) * (1 - v) + (W[(d + a) * 2 + k] * (1 - u) + W[(d + c) * 2 + k] * u) * v; return o; }
  _unwarp(x, z) { const o = [0, 0]; this._warp(x, z, o); this._warp(x - o[0], z - o[1], o); this._warp(x - o[0], z - o[1], o); return [x - o[0], z - o[1]]; }
  fieldAt(x, z) { const o = this._warp(x, z, [0, 0]); return this.polys[this.M[((Math.floor((z + o[1]) / 4) & 1023) << 10 | Math.floor((x + o[0]) / 4) & 1023) * 4]]; }

  // Forest density on a 16 m grid, then scatter trees, hedges, farms, bales.
  async _plant(b) {
    if (this.land) { const G = this.grown, L = await G.plant(b); this.F = G.F; this.farms = []; this.bales = G.sheep; this.strips = G.strips; this.woods = L.length; await this._pages(L, (x, z) => this.at(this.HA, x, z), b); return; }
    const r = RNG(77), N = 256, F = new Float32Array(N * N), q = this.solid, L = [], HA = this.HA, bA = (x, z) => this.at(HA, x, z), isle = this.two && (this.def.sea || this.def.isle); this.F = [F, F];
    for (let j = 0; j < N; j++) { const z = j < 128 ? j * 16 : j * 16 - T, v = j / N; for (let i = 0; i < N; i++) { const u = i / N, h = bA(i * 16, z), hx = bA(i * 16 + 16, z) - h, hz = bA(i * 16, z + 16) - h, sl = Math.hypot(hx, hz) / 16; if (WILD || this.def.open) { F[j * N + i] = this.def.forest(u, v, i * 16, z, h, sl, pn, null); continue; } const n = pn(u * 11, v * 11, 11, 31) + .5 * pn(u * 27, v * 27, 27, 32) + .3 * pn(u * 63, v * 63, 63, 33); F[j * N + i] = ss(-.12, .10, n + .10) * ss(370, 520, Math.abs(z) + 160 * n) * (1 - ss(230, 350, h + 90 * n)) * (1 - ss(.62, .85, sl)); } }
    const dens = (x, z) => { x /= 16; z /= 16; const a = Math.floor(x), c = Math.floor(z), u = x - a, v = z - c, g = (i, j) => F[(c + j & 255) * N + (a + i & 255)]; return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v; };
    const add = (x, z, sp, h) => { x = ((x % T) + T) % T; z = wrap(z); if (z >= H2) z -= T; L.push([x, z, sp, h]); };
    // woods
    const G = (q >= .7 ? 10.5 : 14) * (this.def.thick || 1), K = Math.round(T / G); for (let j = 0; j < K; j++) { for (let i = 0; i < K; i++) { const x = (i + .15 + r() * .7) * T / K, z = wrap((j + .15 + r() * .7) * T / K), d = dens(x, z); if (r() < d * .95) { const h = bA(x, z); if (WILD) { const sp = this.def.tree(r(), h); add(x, z, sp, MAPN === 1 ? 8 + r() * 14 * (1 - ss(200, 480, h) * .6) : sp ? 7 + r() * 6 : 8 + r() * 7); continue; } const c = clamp((h - 90) / 130 + pn(x / 256, z / 256, 16, 90) * 1.3), sp = r() < c ? 2 : r() < .72 ? 0 : 1; add(x, z, sp, sp === 2 ? 11 + r() * 9 : 9 + r() * 7); } } await b.breathe(); }
    this.woods = L.length;
    // copse parcels
    const polys = WILD ? [] : this.polys, lines = WILD ? [] : this.lines;
    for (const p of polys) if (p.wood) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const v of p.v) { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); z0 = Math.min(z0, v[1]); z1 = Math.max(z1, v[1]); } const E = [...new Set(p.e)].map(k => this.lines[k]); for (let x = x0; x < x1; x += 8.5) for (let z = z0; z < z1; z += 8.5) { const a = x + r() * 7, c = z + r() * 7; let ok = true; for (const l of E) { const s = l.nx * p.cx + l.nz * p.cz - l.c > 0 ? 1 : -1; if ((l.nx * a + l.nz * c - l.c) * s < 4) { ok = false; break; } } if (ok) { const [X, Z] = this._unwarp(a, c); add(X, Z, r() < .78 ? 0 : 1, 9 + r() * 6); const gi = Math.round(X / 16) & 255, gj = Math.round(Z / 16) & 255; F[gj * N + gi] = Math.max(F[gj * N + gi], .8); } } }
    // hedges and hedgerow trees along the parcel boundaries
    for (const l of lines) if (l.seg && l.seg.length === 2) {
      const [a, c] = l.seg, dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len; let gap = 0, side = l.type === 3 ? 6.3 : l.type === 2 ? 3.6 : 0; const hedge = l.type === 1 || r() < .3, tall = r(), tr = r() < .35 ? 14 : 45;
      for (let s = 4; s < len - 4; s += 2.7) { if (gap > 0) { gap--; continue; } if (r() < .018) { gap = 3 + r() * 5 | 0; continue; } const o = side * (side && r() < .5 ? -1 : 1), [x, z] = this._unwarp(a[0] + ux * s - uz * o, a[1] + uz * s + ux * o), az = Math.abs(z); if (az > (this.def.open || 900) || bA(x, z) > 55 || dens(x, z) > .4) continue; if (hedge) add(x + r() * .5, z + r() * .5, 3, 2.1 + tall * 1.2 + r() * .8); const tp = 2.7 / tr * (az < 25 ? .28 : az < 60 ? .6 : 1); if (r() < tp) add(x, z, r() < .7 ? 0 : 1, 8 + r() * 7); }
      await b.breathe();
    }
    // lone field trees; a few near the centreline
    for (let i = 0; i < (WILD ? 0 : 170); i++) { const x = r() * T, z = (r() - .5) * 900; if (Math.abs(z) > 25 || r() < .3) add(x, z, r() < .8 ? 0 : 1, 9 + r() * 6); }
    // farms and bales
    const farms = [], bales = []; for (let n = 0; n < (MAPN === 2 || this.def.farms ? 0 : 400) && farms.length < 13; n++) { const x = r() * T, z = (r() < .5 ? -1 : 1) * (105 + r() * 430); if (bA(x, z) > 22 || dens(x, z) > .05 || farms.some(f => Math.hypot(wrap(f[0] - x), f[2] - z) < 330)) continue; const c = []; for (let k = 0; k < 6; k++) c.push(bA(x + Math.cos(k) * 28, z + Math.sin(k) * 28)); if (Math.max(...c) - Math.min(...c) > 2.6) continue; farms.push([x, Math.min(...c) + .7, z, r() * 6.28]); for (let k = 0; k < 9; k++) { const a = r() * 6.28, d = 36 + r() * 18; add(x + Math.cos(a) * d, z + Math.sin(a) * d, MAPN === 1 ? 2 : r() < .6 ? 0 : 1, 8 + r() * 7); } }
    if (this.def.farms) for (const f of this.def.farms(this)) farms.push(f); for (const p of polys) if (p.type === 3 && Math.abs(p.cz) < (this.def.open || 620) && !p.wood) { const c = Math.cos(p.ang), s = Math.sin(p.ang); for (let k = 0; k < 14; k++) { const u = (r() - .5) * 200, v = Math.round((r() - .5) * 7) * 18; const [x, z] = this._unwarp(p.cx + c * u - s * v, p.cz + s * u + c * v); if (Math.abs(z) < 60 || this.fieldAt(x, z) !== p || dens(x, z) > .1) continue; bales.push([x, bA(x, z), z, p.ang + (r() - .5) * .5]); } }
    // open stretches for emergency landings: what stood there is planted again elsewhere, so the country stays as green as it was
    if (!WILD && !this.def.fill) { const q = RNG(77), Q = this.strips = strips({ r: q, height: bA, dens, taken: (x, z) => farms.some(f => Math.hypot(wrap(f[0] - x), f[2] - z) < 85) }), gone = []; for (let i = L.length; i--;) if (inStrip(Q, L[i][0], L[i][1])) gone.push(...L.splice(i, 1)); for (let i = bales.length; i--;) if (inStrip(Q, bales[i][0], bales[i][2], 3)) bales.splice(i, 1);
      const solo = L.filter(t => t[2] < 2 && Math.abs(t[1]) < 650 && dens(t[0], t[1]) < .1); for (const t of gone) { if (t[2] === 3 || !solo.length) continue; for (let k = 0; k < 12; k++) { const s = solo[q() * solo.length | 0], a = q() * 6.28, d = 6 + q() * 16, x = (s[0] + Math.cos(a) * d + T) % T, z = s[1] + Math.sin(a) * d; if (inStrip(Q, x, z, 6) || Math.abs(z) < 25 || farms.some(f => Math.hypot(wrap(f[0] - x), f[2] - z) < 40)) continue; add(x, z, t[2], t[3]); break; } } } else this.strips = [];
    // What makes room for the airfield or the town is missing only from the home tile. Trees carry a mark: 1 stands only there, 2 only elsewhere
    const { town: tw } = this, air = this.air || this.lay, low = (x, z) => Math.abs(this.at(this.H, x, z) - bA(x, z)) > .1; if (this.two) { for (const A of [farms, bales]) for (let i = A.length; i--;) { const [x, , z] = A[i], e = A === farms ? 90 : 12; if (low(x, z) || air.away(x, z) < e || tw && tw.away(x, z) < e - 4) A.splice(i, 1); }
      if (isle) { const N2 = new Float32Array(N * N); this.F = [N2, F]; const hB = (x, z) => this.at(this.H, x, z); for (const t of L) t[4] = 2; for (let j = 0; j < N; j++) { const z = j < 128 ? j * 16 : j * 16 - T; for (let i = 0; i < N; i++) { const x = i < 128 ? i * 16 : i * 16 - T, h = hB(x, z); N2[j * N + i] = this.def.forest(i / N, j / N, x, z, h, Math.hypot(hB(x + 16, z) - h, hB(x, z + 16) - h) / 16, pn, air); } } for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const x = (i + .15 + r() * .7) * T / K, z = wrap((j + .15 + r() * .7) * T / K); if (r() < N2[(Math.round(z / 16) & 255) * N + (Math.round(x / 16) & 255)] * .95) { const h = hB(x, z), sp = this.def.tree(r(), h), t = sp ? 7 + r() * 6 : 8 + r() * 7; if (air.clearance(x, z) > t) { add(x, z, sp, t); L[L.length - 1][4] = 1; } } } }
      else for (let i = 0, n = L.length; i < n; i++) { const t = L[i], [x, z, sp, h] = t, ok = air.clearance(x, z) > h && !(tw && (tw.away(x, z) < 4 || tw.skyline.some(s => Math.hypot(wrap(s.x - x), wrap(s.z - z)) < 34))); if (!ok) t[4] = 2; else if (low(x, z)) { t[4] = 2; L.push([x, z, sp, h, 1]); } }
      if (tw) for (const [x, z, h, k] of tw.trees) { add(x, z, k, h); L[L.length - 1][4] = 1; } }
    const clear = L.filter(t => t[2] === 2 || !farms.some(f => Math.hypot(wrap(f[0] - t[0]), f[2] - t[1]) < 30)); this.farms = farms; this.bales = bales; await b.breathe(); await this._pages(clear, bA, b);
  }
  async _pages(clear, bA, b) {
    // sort into 128 m cells so visible pages can be drawn from one texture; keep |z| capped by quality
    const cell = t => ((Math.floor(t[1] / 128) & 31) << 5) + (Math.floor(t[0] / 128) & 31); clear.forEach(t => { t[4] |= 0; t[5] = cell(t); }); clear.sort((a, c) => a[5] - c[5]); const n = this.nT = clear.length, rows = Math.ceil(n / TREEW), D = this.D = new Float32Array(TREEW * rows * 4); this.hid = new Uint8Array(TREEW * rows); this.mark0 = new Uint8Array(TREEW * rows); this.cellAt = new Int32Array(1025); this.cellY = new Float32Array(2048).fill(1e9); for (let i = 0; i < 1024; i++) this.cellY[i * 2 + 1] = -1e9;
    for (let i = 0; i < n; i++) { const t = clear[i], y = t[4] === 1 ? this.at(this.VB === this.HB ? this.H : this.VB, t[0], t[1]) : bA(t[0], t[1]), c = t[5]; this.hid[i] = this.mark0[i] = t[4] * 45; D[i * 4] = t[0]; D[i * 4 + 1] = t[1]; D[i * 4 + 2] = y; D[i * 4 + 3] = t[2] * 64 + t[3]; this.cellAt[c + 1]++; this.cellY[c * 2] = Math.min(this.cellY[c * 2], y); this.cellY[c * 2 + 1] = Math.max(this.cellY[c * 2 + 1], y + t[3]); this.trunks.push({ x: t[0], z: t[1], y, h: t[3], down: false, id: i, f: t[4], ...FLORA ? timberOf(FLORA[t[2]], t[3]) : timber(MAPN === 2 && t[2] === 1 ? 2 : t[2], t[3]) }); if (!(i & 4095)) await b.breathe(); }
    for (let i = 0; i < 1024; i++) this.cellAt[i + 1] += this.cellAt[i]; this.trees.count = this.trunks.length;
    const S = this.gs = new Int32Array(65537), O = this.gi = new Int32Array(this.trunks.length), g = t => ((Math.floor(t.z / 16) & 255) << 8) + (Math.floor(t.x / 16) & 255); for (const t of this.trunks) S[g(t) + 1]++; for (let i = 0; i < 65536; i++) S[i + 1] += S[i]; const c = S.slice(); this.trunks.forEach((t, i) => { O[c[g(t)]++] = i; });
    this.tx.trees = data(D, TREEW, rows, THREE.RGBAFormat, THREE.FloatType); this.tx.hid = data(this.hid, TREEW, rows, THREE.RedFormat, THREE.UnsignedByteType);
  }
  // does tree k stand in the copy of the tile that surrounds this spot?
  stands(k, x, z) { const f = this.mark0[k]; if (!f) return true; const X = this.D[k * 4], Z = this.D[k * 4 + 1]; return this.home(X + T * Math.round((x - X) / T), Z + T * Math.round((z - Z) / T)) === (f === 45); }
  _near(x, z, r) { const h = this.hits; h.length = 0; const i0 = Math.floor((x - r) / 16), i1 = Math.floor((x + r) / 16), j0 = Math.floor((z - r) / 16), j1 = Math.floor((z + r) / 16), S = this.gs; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = ((j & 255) << 8) + (i & 255); for (let k = S[c]; k < S[c + 1]; k++) { const t = this.trunks[this.gi[k]]; let dx = t.x - x, dz = t.z - z; dx -= T * Math.round(dx / T); dz -= T * Math.round(dz / T); if (!t.bush && dx * dx + dz * dz <= r * r && (!t.f || this.home(x + dx, z + dz) === (t.f === 1))) h.push(this.gi[k]); } } return h; }
  _fell(i, dx, dz, t) { const q = this.trunks[i]; if (q.down) return; q.down = true; this.felled.set(q.id, [Math.atan2(dz, dx), t, false]); }
  _unfell() { for (const t of this.trunks) { t.down = false; t.W = t.V = 0; } for (const [k, f] of this.felled) if (f[2]) { this.hid[k] = this.mark0[k]; this.shDirty = this.shDirty || []; this.shDirty.push(k); } if (this.shDirty) this.tx.hid.needsUpdate = true; this.felled.clear(); }

  _uniforms() {
    const u = v => ({ value: v }), x = this.tx, n = GN, nl = this.nl = this.two ? 2 : 1, G4 = new Uint16Array(n * n * 4 * nl), hf = THREE.DataUtils.toHalfFloat; x.height = layers(this.VB.subarray(0, n * n * nl), n, n, nl, THREE.RedFormat, THREE.FloatType);
    for (let l = 0; l < nl; l++) { const H = this.VB === this.HB ? l ? this.HA : this.H : this.VB.subarray(l * n * n), S = this.S[l], F = this.F[l], g = G4.subarray(l * n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j << 10 | i, a = H[j << 10 | (i + 1 & 1023)] - H[j << 10 | (i - 1 & 1023)], b = H[(j + 1 & 1023) << 10 | i] - H[(j - 1 & 1023) << 10 | i], l = 1 / Math.hypot(a, b, 8), u = i / 4, v = j / 4, p = u | 0, q = v | 0, s = u - p, t = v - q, f = (F[q * 256 + p] * (1 - s) + F[q * 256 + (p + 1 & 255)] * s) * (1 - t) + (F[(q + 1 & 255) * 256 + p] * (1 - s) + F[(q + 1 & 255) * 256 + (p + 1 & 255)] * s) * t; g[o * 4] = hf(-a * l); g[o * 4 + 1] = hf(-b * l); g[o * 4 + 2] = hf(1 - ss(-3, 5, S[o] - H[o])); g[o * 4 + 3] = hf(f); } }
    x.ground = layers(G4, n, n, nl, THREE.RGBAFormat, THREE.HalfFloatType, true); this.S = this.F = null; const E = this.r.extensions; if (E.has('EXT_color_buffer_float') || E.has('EXT_color_buffer_half_float')) { x.ground.generateMipmaps = true; x.ground.minFilter = THREE.LinearMipmapLinearFilter; } x.ground.anisotropy = 4;
    this.paint = new THREE.WebGLRenderTarget(this.q < .5 ? 1024 : 2048, this.q < .5 ? 256 : 512, { depthBuffer: false });
    this.U = { ...hazeUniforms, uHeight: u(x.height), uGround: u(x.ground), uWarp: u(x.warp), uTab: u(x.tab), uMap: u(x.map), uNoise: u(null), uTreeSh: u(null), uCloudD: u(this.drift), uSunC: u(new THREE.Vector3(...this.look.sunC).multiplyScalar(this.look.land)), uSkyC: u(new THREE.Vector3(...this.look.sky)), uBnc: u(new THREE.Vector3(...this.look.bounce)), uDirt: u(new THREE.Vector3(...this.look.dirt)), uAbs: u(new THREE.Vector3(...this.def.water?.abs || [0, 0, 0])), uSpc: u((this.def.spc || [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]]).map(c => new THREE.Vector3(...c))), uTime: u(0), uMacro: u(null), uPaintT: u(this.paint.texture), uDig: u(this._digTex()), uDigM: u(this.digM), uPc: u(new THREE.Vector4(0, 0, 1, 0)), uTrees: u(x.trees), uHid: u(x.hid), uRad: u(RAD), uAt0: u(null), uAt1: u(null), uLeaf: u(null), uTR: u(new THREE.Vector4(100, 2200, 900, 0)), uOrg: u(new THREE.Vector2()), uLy: u(0), uTiles: u(this.two ? 1 : 0), uPav: u(this.air ? x.pav = this._pavTex() : null), uAir: u(this.air ? new THREE.Vector4(this.air.x, this.air.z, this.air.elev, 1) : new THREE.Vector4(0, 0, 0, 0)), ...this.def.uniforms?.(this) };
  }
  _pavTex() { const t = new THREE.DataTexture(this.air.map, PAV.nx, PAV.nz, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
  async _bakeGround(b) {
    const q = this.q, rt = (w, h, o) => { const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, ...o }); this.res.push(t); return t; };
    const mip = t => { t.texture.generateMipmaps = true; const R = this.r, p = R.getRenderTarget(); R.setRenderTarget(t); R.setRenderTarget(p); const gl = R.getContext(), w = R.properties.get(t.texture).__webglTexture; const tg = t.texture.isDataArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; gl.activeTexture(gl.TEXTURE0); R.state.bindTexture(tg, w); gl.generateMipmap(tg); R.state.unbindTexture(); t.texture.generateMipmaps = false; }; this._mip = mip;
    const n = rt(512, 512, { anisotropy: 4 }); this.res.push(n); const m = b.mat(NOISEF); await b.tiles(n, m, 256); m.dispose(); mip(n); this.U.uNoise.value = n.texture;
    const S = q >= .7 ? 2048 : 1024, M = new THREE.WebGLArrayRenderTarget(S, S, this.nl, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: q > .5 ? 8 : 2, colorSpace: THREE.SRGBColorSpace }), k = b.mat(own(MACROF), this.U, { defines: { MAP: MAPN, ...OWN?.defines } }); this.res.push(M); for (let l = 0; l < this.nl; l++) { this.U.uLy.value = l; b.draw(M, new THREE.Scene(), b.cam, l, true); await b.tiles(M, k, 512, null, l); } this.U.uLy.value = 0; k.dispose(); mip(M); this.U.uMacro.value = M.texture;
  }

  async _buildTrees(b) {
    const U = this.U, leaf = leafTexture(); this.res.push(leaf); U.uLeaf.value = leaf; const FR = this.q >= .6 ? 128 : 96, mk = () => new THREE.WebGLRenderTarget(FR * 8, FR * 12, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 2 }), A = [mk(), mk()]; this.res.push(...A); U.uAt0.value = A[0].texture; U.uAt1.value = A[1].texture;
    this.near3 = []; const cap = this.cap = this.q >= .7 ? [150, 90, 110, 130] : [50, 30, 40, 40], sc = new THREE.Scene(), R = this.r, geo = [0, 1, 2, 3].map(treeGeo), cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); R.setClearColor(0, 0);
    // impostor atlas: 8 azimuths x 3 elevations x 4 species, albedo then normal+ao
    for (let k = 0; k < 2; k++) {
      A[k].texture.generateMipmaps = false; A[k].scissorTest = false; A[k].viewport.set(0, 0, FR * 8, FR * 12); const mt = [0, 1, 2, 3].map(() => SM({ vertexShader: TREEMV, fragmentShader: TREEMF, defines: { BAKE: k }, uniforms: { ...U, uFr: { value: new THREE.Vector4() } }, side: THREE.DoubleSide, toneMapped: false })); const ms = new THREE.Mesh(geo[0], mt[0]); ms.frustumCulled = false; sc.add(ms); b.draw(A[k], new THREE.Scene(), b.cam, 0, true); A[k].scissorTest = true;
      for (let s = 0; s < 4; s++) for (let e = 0; e < 3; e++) for (let a = 0; a < 8; a++) { ms.geometry = geo[s]; ms.material = mt[s]; mt[s].uniforms.uFr.value.set(a * Math.PI / 4, [.07, .52, 1.08][e], RAD[s], s); mt[s].uniformsNeedUpdate = true; A[k].viewport.set(a * FR, (s * 3 + e) * FR, FR, FR); A[k].scissor.copy(A[k].viewport); b.draw(A[k], sc); }
      A[k].scissorTest = false; A[k].viewport.set(0, 0, FR * 8, FR * 12); this._mip(A[k]); sc.remove(ms); mt.forEach(m => m.dispose()); await b.pace(1);
    }
    R.setClearColor(cc, ca); geo.forEach(g => g.dispose());
    for (let s = 0; s < 4; s++) { const a = iattr(new Float32Array(cap[s] * 4), 4, true), c = iattr(new Float32Array(cap[s] * 4), 4, true), m = new THREE.Mesh(instanced(geo[s], { a, b: c }, 0), SM({ vertexShader: TREEMV, fragmentShader: TREEMF, uniforms: { ...U, uFr: { value: new THREE.Vector4(0, 0, 0, s) } }, side: THREE.DoubleSide, alphaToCoverage: true })); m.frustumCulled = false; m.renderOrder = 5; this.near3.push(m); this.group.add(m); }
    const mp = this.maxPages = 2600, I = new Uint16Array(PAGE * 6); for (let i = 0; i < PAGE; i++) I.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(PAGE * 12), 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = this.far3 = new THREE.Mesh(instanced(g, { page: iattr(new Float32Array(mp * 2), 2, true) }, 0), SM({ vertexShader: TREEIV, fragmentShader: TREEIF, uniforms: U, alphaToCoverage: true, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = 10; this.group.add(m); this.dist = [];
  }

  _buildProps() {
    const mk = (geo, L, far) => { const a = new Float32Array(L.length * 4), b = new Float32Array(L.length * 2); L.forEach((p, i) => { a.set(p, i * 4); b.set([1, far], i * 2); }); const g = instanced(geo, { a: iattr(a, 4), b: iattr(b, 2) }, L.length), m = new THREE.Mesh(g, SM({ vertexShader: PROPV, fragmentShader: PROPF, uniforms: this.U, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = 4; this.group.add(m); return m; };
    const plots = home => { const L = this.grown.plots.filter(p => p.home === home), m = mesher(), at = []; for (const p of L) { const n0 = m.count(); for (const q of p.parts) { m[q.make[0]](...q.make.slice(1)); q.art?.(m); } at.push([n0, m.count()]); } if (!L.length) m.tri([0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]); const g = m.geo(), n = m.count(), a = new Float32Array(n * 4), b = new Float32Array(n * 2); L.forEach((p, i) => { for (let k = at[i][0]; k < at[i][1]; k++) { a.set([p.x, p.y, p.z, p.a], k * 4); b.set([1, home ? -6500 : 6500], k * 2); } }); g.setAttribute('a', new THREE.BufferAttribute(a, 4)); const B = new THREE.BufferAttribute(b, 2); g.setAttribute('b', B); const M = new THREE.Mesh(g, SM({ vertexShader: PROPV, fragmentShader: PROPF, uniforms: this.U, side: THREE.DoubleSide })); M.frustumCulled = false; M.renderOrder = 4; M.visible = L.length > 0; this.group.add(M); L.forEach((p, i) => { p.hide = on => { for (let k = at[i][0]; k < at[i][1]; k++) b[k * 2] = on ? 0 : 1; B.addUpdateRange(at[i][0] * 2, (at[i][1] - at[i][0]) * 2); B.needsUpdate = true; }; }); return M; };
    this.props = this.land ? [plots(false), mk(sheepGeo(), this.bales, -1200), plots(true)] : [mk(drawn(FARM), this.farms, 5000), mk(baleGeo(), this.bales, 1100)];
    if (this.town) for (const k of [0, 1, 2]) this.props.push(mk(drawn(houseParts(k)), this.town.houses.filter(h => h.k % 3 === k).map(h => [h.x, this.town.elev, h.z, h.a]), -2600)); /* a negative range: this one place only, not in every tile */
    if (this.air) this.airport = new Airport(this, this.air, { COMMON, PAINT, SHADOWF, SHADOWV, haze: hazeChunk }); const S = this.air ? this.air.solids.filter(q => !q.own).map(q => ({ ...q, home: true })) : []; { const B = this.barns = new Barns(this, { vert: BARNV, frag: BARNF, make: SM }), off = (m, i) => on => { const b = m.geometry.attributes.b; b.array[i * 2] = on ? 0 : 1; b.needsUpdate = true; }; this.farms.forEach(([x, y, z, a], i) => B.add({ id: 'f' + i, x, y, z, a, parts: FARM, hide: off(this.props[0], i) })); if (this.land) this.grown.plots.forEach((p, i) => B.add({ ...p, id: 'p' + i })); if (this.town) for (const k of [0, 1, 2]) this.town.houses.filter(h => h.k % 3 === k).forEach((h, i) => { h.down = false; B.add({ id: 'h' + k + '-' + i, x: h.x, y: this.town.elev, z: h.z, a: h.a, home: true, parts: houseParts(k), hide: off(this.props[2 + k], i), state: st => { const d = st < .35; if (d !== h.down) { h.down = d; this.city?.shade(); } } }); }); if (this.airport) for (const q of this.airport.parts()) B.add(q); this.def.props?.(this, { B, mk, off, drawn, houseParts }); S.push(...B.boxes()); } this.solids = new Solids(S); if (this.town) this.city = new City(this, this.town, { COMMON, PAINT, SHADOWF, SHADOWV, haze: hazeChunk });
  }

  // Static sun shadows of trees and buildings, 1 m texels over |z| < 1024 at full quality.
  async _bakeShadows(b) {
    const W = this.q >= .7 && this.r.capabilities.maxTextureSize >= 4096 ? 4096 : 2048, rt = this.shRT = new THREE.WebGLArrayRenderTarget(W, W / 1024 * (this.SZ = +(OWN?.defines?.SHZ || 1024)) / 2, this.nl, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, wrapS: THREE.RepeatWrapping }); this.res.push(rt);
    const o = { blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }, U = this.shU = { ...this.U, uLy: { value: 0 }, uBase: { value: 0 }, uShift: { value: 0 } }, sc = this.shScene = new THREE.Scene();
    const g = instanced(quadGeo(), {}, 0), t = this.shT = new THREE.Mesh(g, SM({ vertexShader: TSHV, fragmentShader: TSHF, uniforms: U, ...o })), pm = SM({ vertexShader: PSHV, fragmentShader: 'void main(){ gl_FragColor=vec4(.06); }', uniforms: U, ...o }); t.frustumCulled = false; sc.add(t); this.shP = [...this.props, ...this.airport ? [this.airport.caster] : []].map((p, i) => { const m = new THREE.Mesh(p.geometry, pm); m.once = i > 1; m.frustumCulled = false; sc.add(m); return m; });
    const R = this.r, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); R.setClearColor(0xffffff, 1); for (let l = 0; l < this.nl; l++) b.draw(rt, new THREE.Scene(), b.cam, l, true); R.setClearColor(cc, ca);
    const step = 6000; for (let l = 0; l < this.nl; l++) for (let i = 0; i < Math.max(1, this.nT); i += step) { U.uLy.value = l; U.uBase.value = i; g.instanceCount = Math.min(step, this.nT - i); this.shP.forEach(m => { m.visible = !i && !(l && m.once); }); for (const s of [0, T, -T]) { U.uShift.value = s; b.draw(rt, sc, b.cam, l); } await b.pace(1); }
    this._mip(rt); this.U.uTreeSh.value = rt.texture;
  }
  // what stands or stood near a point, as boxes { x, z, hl, hw, c, s, y0, y1 }: farms, houses, hangars, town blocks. What has come down is lower or gone
  footprints(x, z, r = 300) { const L = this.barns ? this.barns.footprints(x, z, r) : [], near = (q, home) => Math.hypot(home ? q.x - x : wrap(q.x - x), home ? q.z - z : wrap(q.z - z)) < r + Math.hypot(q.hl, q.hw); for (const q of this.solids.list) if (!q.barn && near(q, q.home)) L.push(q.home ? q : { ...q, x: x + wrap(q.x - x), z: z + wrap(q.z - z) }); if (this.city) this.city.footprints().forEach((q, i) => { const st = this.city.b[i].standing ?? 1; if (st > .06 && near(q, true)) L.push(st < .97 ? { ...q, y1: q.y0 + (q.y1 - q.y0) * st } : q); }); return L; }
  // a farm has changed its shape: its shadow on the grass is drawn again from what is there now
  reshade(x, z, site) { if (!this.shU) return; const M = this.barnSh ||= []; for (let i = M.length; i--;) if (!site || M[i].site === site) { if (site || M[i].x === x && M[i].z === z) { this.shScene.remove(M[i].m); M[i].m.material.dispose(); M.splice(i, 1); } } if (site) for (const B of site.b) if (B.mesh) { const m = new THREE.Mesh(B.geo, SM({ vertexShader: BSHV, fragmentShader: 'void main(){ gl_FragColor=vec4(.06); }', uniforms: { ...this.shU, uA: { value: new THREE.Vector4(x, site.y, z, site.a) } }, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.frustumCulled = false; this.shScene.add(m); M.push({ m, site, x, z }); } const P = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) P.push([(x + i * 42 + T) % T, wrap(z + j * 42)]); this._reshade([], P); }
  _reshade(ids, spots = []) {                                                       // redraw the shadow map around trees that fell or were restored
    const U = this.shU, D = this.D, rt = this.shRT, k = rt.width / T, R = this.r, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(), e = new THREE.Scene(), done = new Set(); this.shP.forEach(m => { m.visible = true; });
    for (let l = 0; l < this.nl; l++) { U.uLy.value = l; done.clear(); this.shP.forEach(m => { m.visible = !(l && m.once); }); for (const q of this.barnSh || []) q.m.visible = !(l && q.site.home); for (const id of [...ids, ...spots]) { const cx = id.length ? id[0] : D[id * 4] - SUN.x / SUN.y * 7, cz = id.length ? id[1] : D[id * 4 + 1] - SUN.z / SUN.y * 7, key = Math.round(cx / 24) + ',' + Math.round(cz / 24); if (done.has(key)) continue; done.add(key); const r = 44, x0 = clamp(cx - r, 0, T), x1 = clamp(cx + r, 0, T), SZ = this.SZ, z0 = clamp(cz - r, -SZ, SZ), z1 = clamp(cz + r, -SZ, SZ); if (x1 <= x0 || z1 <= z0) continue;
      rt.scissorTest = true; rt.scissor.set(Math.floor(x0 * k), Math.floor((z0 + SZ) * k), Math.ceil((x1 - x0) * k), Math.ceil((z1 - z0) * k)); R.setClearColor(0xffffff, 1); this.b.draw(rt, e, this.b.cam, l, true);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = ((Math.floor(cz / 128) + j & 31) << 5) + (Math.floor(cx / 128) + i & 31), a = this.cellAt[c], n = this.cellAt[c + 1] - a; if (!n) continue; U.uBase.value = a; this.shT.geometry.instanceCount = n; for (const s of [0, T, -T]) { if (s && cx > 200 && cx < T - 200) continue; U.uShift.value = s; this.b.draw(rt, this.shScene, this.b.cam, l); } } } }
    rt.scissorTest = false; R.setClearColor(cc, ca); this._mip(rt);
  }

  _buildTerrain() {
    const n = 16, P = [], I = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(i, 0, j); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + n + 2, a + 1, a, a + n + 1, a + n + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); this.range = [370, 740, 1480, 2960, 5920, 1e9]; const mo = this.range.map(r => new THREE.Vector2(r * .76, 1 / (r * .24)));
    this.U.uMorph = { value: mo };
    const u = Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), this.U), m = this.terr = new THREE.Mesh(instanced(g, { inst: iattr(new Float32Array(1200 * 4), 4, true) }, 0), SM({ vertexShader: TERRV, fragmentShader: TERRF, uniforms: u, lights: true })); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 20; this.group.add(m);
    // per-block height bounds, pyramid of 64, 128 ... 2048 m
    let B = 64; const Y = this.Y = [new Float32Array(B * B * 2)]; for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { let a = 1e9, c = -1e9; for (let q = 0; q <= 16; q += 1) for (let p = 0; p <= 16; p += 1) { for (let l = 0; l < this.nl; l++) { const h = this.VB[l << 20 | (j * 16 + q & 1023) << 10 | (i * 16 + p & 1023)]; if (h < a) a = h; if (h > c) c = h; } } Y[0][(j * B + i) * 2] = a; Y[0][(j * B + i) * 2 + 1] = c; }
    while (B > 2) { const S = Y[Y.length - 1], C = B / 2, N = new Float32Array(C * C * 2); for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { let a = 1e9, c = -1e9; for (let k = 0; k < 4; k++) { const o = ((j * 2 + (k >> 1)) * B + i * 2 + (k & 1)) * 2; a = Math.min(a, S[o]); c = Math.max(c, S[o + 1]); } N[(j * C + i) * 2] = a; N[(j * C + i) * 2 + 1] = c; } Y.push(N); B = C; }
  }
  _digTex() {
    const t = this.digT = new THREE.DataTexture(this.soil.D, NX, NZ, THREE.RGFormat, THREE.FloatType); t.internalFormat = 'RG16F'; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const m = this.digM = new THREE.DataTexture(this.soil.touched, TX, TZ, THREE.RedFormat, THREE.UnsignedByteType); m.minFilter = m.magFilter = THREE.NearestFilter; m.unpackAlignment = 1; m.needsUpdate = true; this.maskBuf = m.image.data = new Uint8Array(TX * TZ); this.r.initTexture(t); return t;
  }
  // only the 10 m blocks that changed go to the GPU
  _digFlush() {
    const S = this.soil, d = S.dirtyT, r = this.r, gl = r.getContext(); let on = false; for (let t = 0; t < d.length; t++) { if (!d[t]) continue; d[t] = 0; if (!on) { on = true; r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D, r.properties.get(this.digT).__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, NX); } const x = t % TX * TC, y = (t / TX | 0) * TC; gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, TC, TC, gl.RG, gl.FLOAT, S.D); }
    if (on) { gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); r.state.unbindTexture(); }
    if (S.maskDirty) { S.maskDirty = false; for (let t = 0; t < d.length; t++) this.maskBuf[t] = S.touched[t] ? 255 : 0; this.digM.needsUpdate = true; }
  }
  _buildDig() { // one grid per level: 80, 40, 20 and 10 cells across a 10 m tile
    const u = this.terr.material.uniforms, mat = SM({ vertexShader: DIGV, fragmentShader: '#define FINE\n' + TERRF, uniforms: u, lights: true }); this.dig = [80, 40, 20, 10].map(n => { const P = [], I = [], W = n + 1; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(i / n, 0, j / n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * W + i; I.push(a, a + W + 1, a + 1, a, a + W, a + W + 1); }
      const rim = []; for (let i = 0; i < n; i++) rim.push(i); for (let j = 0; j < n; j++) rim.push(j * W + n); for (let i = n; i > 0; i--) rim.push(n * W + i); for (let j = n; j > 0; j--) rim.push(j * W); const b = P.length / 3; for (const k of rim) P.push(P[k * 3], 1, P[k * 3 + 2]); for (let k = 0; k < rim.length; k++) { const q = (k + 1) % rim.length; I.push(rim[k], rim[q], b + q, rim[k], b + q, b + k); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const m = new THREE.Mesh(instanced(g, { tile: iattr(new Float32Array(TX * TZ * 2), 2, true) }, 0), mat); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 19; this.group.add(m); return m; });
  }
  _digTiles() {
    const S = this.soil, N = [0, 0, 0, 0], B = this.box, near = this.q >= .7 ? 15 : -1; if (S.live) for (let t = 0; t < TX * TZ; t++) if (S.touched[t]) { const a = (t % TX + .5) * 10 - 320, b = ((t / TX | 0) + .5) * 10 - 80, x = S.x + a * S.c - b * S.s, z = S.z + a * S.s + b * S.c, h = this.base(x, z); B.min.set(x - 7.2, h - 5, z - 7.2); B.max.set(x + 7.2, h + 5, z + 7.2); if (!this.fr.intersectsBox(B)) continue; const d = Math.hypot(x - this.cx, z - this.cz) - 7, l = d < near ? 0 : d < (near > 0 ? 45 : 22) ? 1 : d < (near > 0 ? 110 : 55) ? 2 : 3, A = this.dig[l].geometry.attributes.tile.array; A[N[l] * 2] = t % TX; A[N[l] * 2 + 1] = t / TX | 0; N[l]++; }
    this.dig.forEach((m, l) => { m.visible = N[l] > 0; m.geometry.instanceCount = N[l]; const a = m.geometry.attributes.tile; a.clearUpdateRanges(); a.addUpdateRange(0, N[l] * 2); a.needsUpdate = true; });
  }
  _node(l, i, j) {                                                      // CDLOD quadtree walk
    const s = 64 << l, x = i * s, z = j * s, n = 64 >> l, o = ((j & n - 1) * n + (i & n - 1)) * 2, B = this.box; B.min.set(x, this.Y[l][o] - 1, z); B.max.set(x + s, this.Y[l][o + 1] + 1, z + s); if (!this.fr.intersectsBox(B)) return;
    const dx = Math.max(x - this.cx, 0, this.cx - x - s), dz = Math.max(z - this.cz, 0, this.cz - z - s), d = Math.hypot(dx, dz); if (d > 7900) return;
    if (l > 0 && d < this.range[l - 1]) { l--; i *= 2; j *= 2; this._node(l, i, j); this._node(l, i + 1, j); this._node(l, i, j + 1); this._node(l, i + 1, j + 1); return; }
    if (this.nn < 1200) { const a = this.terr.geometry.attributes.inst.array, k = this.nn++ * 4; a[k] = x; a[k + 1] = z; a[k + 2] = 4 << l; a[k + 3] = l; }
  }

  _buildGrass() {
    const n = this.gN = (this.q >= .7 ? 104 : 72) * (this.opts.grass || 1) | 0, P = [], B = [], I = []; for (let k = 0; k < 3; k++) { const b = P.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [-.75, .55], [.75, .55], [0, 1]]) { P.push(x, y, 0); B.push(k, 0); } I.push(b, b + 1, b + 3, b, b + 3, b + 2, b + 2, b + 3, b + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 2)); g.setIndex(I);
    const u = Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), this.U, { uGr: { value: new THREE.Vector4() }, uN: { value: n }, uW: { value: n }, uFade: { value: 1 } }); const m = this.grass = new THREE.Mesh(instanced(g, {}, n * n), SM({ vertexShader: GRV, fragmentShader: GRF, uniforms: u, lights: true, side: THREE.DoubleSide })); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 6; this.group.add(m);
  }

  /* only the blades that stand in the picture: the part of the square round the camera that the four edges of the view, laid on the ground, enclose */
  _inView(cam, G, u, n) {
    const far = n * .32 + 12, e = cam.matrixWorld.elements, ty = Math.tan(cam.fov * Math.PI / 360) / cam.zoom, tx = ty * cam.aspect, x = cam.position.x, z = cam.position.z, o = u.uGr.value; let x0 = x, x1 = x, z0 = z, z1 = z;
    for (const a of [-tx, tx]) for (const b of [-ty, ty]) { const X = x + (e[0] * a + e[4] * b - e[8]) * far, Z = z + (e[2] * a + e[6] * b - e[10]) * far; x0 = Math.min(x0, X); x1 = Math.max(x1, X); z0 = Math.min(z0, Z); z1 = Math.max(z1, Z); }
    const lim = (v, a) => Math.max(0, Math.min(n, Math.floor(v / .32) - a)), i0 = lim(x0 - .8, o.x), i1 = lim(x1 + 1.1, o.x), j0 = lim(z0 - .8, o.y), j1 = lim(z1 + 1.1, o.y); u.uW.value = Math.max(1, i1 - i0); G.geometry.instanceCount = (i1 - i0) * (j1 - j0); if (!G.geometry.instanceCount) G.visible = false; o.x += i0; o.y += j0;
  }

  _buildPaint() {
    const n = this.mCap = 512, a = iattr(new Float32Array(n * 4), 4, true), c = iattr(new Float32Array(n * 4), 4, true), m = this.mk = new THREE.Mesh(instanced(quadGeo(), { a, b: c }, 0), SM({ vertexShader: MARKV, fragmentShader: MARKF, uniforms: this.U, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.frustumCulled = false; this.mScene = new THREE.Scene(); this.mScene.add(m); this.flushPaint();
  }
  // Stroke ending at (x,z), swept by (dx,dz) since the last one; scorch and dirt 0..1.
  mark(x, z, radius, dx = 0, dz = 0, scorch = 0, dirt = 0) { this.marks.push(x, z, dx, dz, radius, scorch, dirt, 0); }
  paintCentre(x, z, dirX = 1, dirZ = 0) { const l = Math.hypot(dirX, dirZ) || 1; this.U.uPc.value.set(x, z, dirX / l, dirZ / l); this.clearPaint(); this.soil.place(x, z, dirX / l, dirZ / l); }
  clearPaint() { this.marks.length = 0; this.clearReq = true; if (this.sea && !this.busy) this.sea.calm(); }
  flushPaint() {
    if (this.busy) return;
    const M = this.marks; if (this.clearReq) { const R = this.r, c = R.getClearColor(new THREE.Color()), a = R.getClearAlpha(); R.setClearColor(0, 0); this.b.draw(this.paint, this.eScene ||= new THREE.Scene(), this.b.cam, 0, true); R.setClearColor(c, a); this.clearReq = false; }
    if (!M.length) return; const g = this.mk.geometry, A = g.attributes.a, B = g.attributes.b, n = M.length / 8; for (let i = 0; i < n; i += this.mCap) { const k = Math.min(this.mCap, n - i); for (let j = 0; j < k; j++) { const o = (i + j) * 8; for (let e = 0; e < 4; e++) { A.array[j * 4 + e] = M[o + e]; B.array[j * 4 + e] = M[o + 4 + e]; } } A.needsUpdate = B.needsUpdate = true; g.instanceCount = k; this.b.draw(this.paint, this.mScene); } M.length = 0;
  }

  update(cam, focus, t, dt = 0) {
    if (this.busy) return;
    const U = this.U, W = Math.floor; cam.updateMatrixWorld(); const cx = this.cx = cam.position.x, cz = this.cz = cam.position.z, cy = cam.position.y; U.uTime.value = t; U.uOrg.value.set(W(cx / T) * T, W(cz / T) * T); this.drift.x = (this.drift.x + dt * 7) % T; this.drift.y = (this.drift.y + dt * 2.5) % T; if (this.sky) this.sky.drift.set(this.drift.x * .6 % T, this.drift.y * .6 % T);
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    // terrain nodes
    this.nn = 0; const s = 2048, a0 = W((cx - 7900) / s), a1 = W((cx + 7900) / s), b0 = W((cz - 7900) / s), b1 = W((cz + 7900) / s); for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) this._node(5, i, j); const ia = this.terr.geometry.attributes.inst; ia.clearUpdateRanges(); ia.addUpdateRange(0, this.nn * 4); ia.needsUpdate = true; this.terr.geometry.instanceCount = this.nn;
    this._digTiles(); this._digFlush();
    // felled trees leave the impostor set (and the static shadow) only while they are down at the current sim time
    let ch = this.shDirty; this.shDirty = null; for (const [k, f] of this.felled) { const d = t >= f[1]; if (d !== f[2]) { f[2] = d; this.hid[k] = d ? 255 : this.mark0[k]; (ch ||= []).push(k); this.tx.hid.needsUpdate = true; } } if (ch) this._reshade(ch);
    this._trees(cam, cx, cy, cz); this.airport?.update(cam); this.city?.update(cam, t); this._shadow(focus || cam.position);
    // grass only when the camera is low
    const ag = cy - this.height(cx, cz), G = this.grass; G.visible = ag < 11 && MAPN !== 1 && this.grassK > 0; if (G.visible) { const d = cam.getWorldDirection(this.fwd), l = Math.hypot(d.x, d.z) || 1, n = this.gN * this.grassK / 2 << 1, off = n * .16 * .78 * Math.min(1, l * 1.2), gx = cx + d.x / l * off, gz = cz + d.z / l * off, u = G.material.uniforms; u.uN.value = n; u.uGr.value.set(Math.round(gx / .32) - n / 2, Math.round(gz / .32) - n / 2, gx, gz); this._inView(cam, G, u, n); u.uFade.value = 1 - ss(6, 11, ag); }
    if (this.sea) this.sea.update(cam, t, dt, focus); this.own?.update(cam, t, dt, focus);
  }
  _trees(cam, cx, cy, cz) {
    const D = this.D, R = (this.q >= .7 ? 130 : 80) * Math.min(1, this.treeK), far = (this.q >= .7 ? 2300 : 1500) * this.treeK, B = this.box, pg = this.far3.geometry.attributes.page, pa = pg.array, L = this.dist; let n = 0, m = 0;
    const j0 = Math.floor((cz - far) / 128), j1 = Math.floor((cz + far) / 128), i0 = Math.floor((cx - far) / 128), i1 = Math.floor((cx + far) / 128), bins = this.bins ||= [0, 1, 2, 3].map(() => []); for (const b of bins) b.length = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = ((j & 31) << 5) + (i & 31), a = this.cellAt[c], e = this.cellAt[c + 1]; if (a === e) continue; const x = i * 128, z = j * 128, dx = Math.max(x - cx, 0, cx - x - 128), dz = Math.max(z - cz, 0, cz - z - 128), d = Math.hypot(dx, dz); if (d > far) continue;
      B.min.set(x - 6, this.cellY[c * 2], z - 6); B.max.set(x + 134, this.cellY[c * 2 + 1], z + 134); if (!this.fr.intersectsBox(B)) continue;
      for (let k = a; k < e && n < this.maxPages; k += PAGE) { pa[n * 2] = k; pa[n * 2 + 1] = Math.min(PAGE, e - k); n++; }
      if (d < R) for (let k = a; k < e; k++) { if (this.felled.has(k) || this.mark0[k] && !this.stands(k, cx, cz)) continue; const ex = wrap(D[k * 4] - cx), ez = wrap(D[k * 4 + 1] - cz), q = ex * ex + ez * ez; if (q < R * R) bins[D[k * 4 + 3] / 64 | 0].push(q, k); }
    }
    pg.clearUpdateRanges(); pg.addUpdateRange(0, n * 2); pg.needsUpdate = true; this.far3.geometry.instanceCount = n;
    // mesh trees inside a radius that shrinks when crowded
    let r2 = R * R; bins.forEach((b, s) => { const cap = this.cap[s] - (s < 3 ? 24 : 0); if (b.length / 2 > cap) { L.length = 0; for (let i = 0; i < b.length; i += 2) L.push(b[i]); L.sort((p, q) => p - q); r2 = Math.min(r2, L[cap]); } }); this.U.uTR.value.set(Math.sqrt(r2), far, far * .5, 0);
    const N = [0, 0, 0, 0], put = (k, an, t) => { if (this.mark0[k] && !this.stands(k, cx, cz)) return; const w = D[k * 4 + 3], s = w / 64 | 0, i = N[s]; if (i >= this.cap[s]) return; N[s]++; const g = this.near3[s].geometry.attributes, A = g.a.array, C = g.b.array; A[i * 4] = D[k * 4]; A[i * 4 + 1] = D[k * 4 + 2]; A[i * 4 + 2] = D[k * 4 + 1]; A[i * 4 + 3] = w - s * 64; C[i * 4] = hashf(k, 5) * 6.2831853; C[i * 4 + 1] = Math.min(hashf(k, 77), .9999); C[i * 4 + 2] = an; C[i * 4 + 3] = t; if (FLORA && PLANTS[FLORA[s]].bush) { C[i * 4 + 1] += 3; if (FLORA[s] === 'wall') { C[i * 4] = (w - s * 64) % 1 * Math.PI; C[i * 4 + 1] = 3.5; A[i * 4 + 3] = 1; } } };
    const ft = this.U.uTime.value; for (const [k, f] of this.felled) if (f[2]) put(k, f[0], f[1]); else { const ex = wrap(D[k * 4] - cx), ez = wrap(D[k * 4 + 1] - cz); if (ex * ex + ez * ez < r2) put(k, 0, 1e9); }
    for (const b of bins) for (let i = 0; i < b.length; i += 2) if (b[i] < r2) put(b[i + 1], 0, 1e9);
    this.near3.forEach((q, s) => { const g = q.geometry; g.instanceCount = N[s]; q.visible = N[s] > 0; for (const a of [g.attributes.a, g.attributes.b]) { a.clearUpdateRanges(); a.addUpdateRange(0, N[s] * 4); a.needsUpdate = true; } });
  }
  _shadow(f) {                                                          // texel-snapped ortho box around the wreck
    const s = this.sun, c = s.shadow.camera, z = this.shadowSize * this.shadowK, [r, u, p] = this.tmp; if (c.right !== z) { c.left = c.bottom = -z; c.right = c.top = z; c.updateProjectionMatrix(); }
    r.set(0, 1, 0).cross(SUN).normalize(); u.copy(SUN).cross(r); const k = 2 * z / s.shadow.mapSize.x, a = f.dot(r), b = f.dot(u); p.copy(f).addScaledVector(r, Math.round(a / k) * k - a).addScaledVector(u, Math.round(b / k) * k - b); s.target.position.copy(p); s.position.copy(p).addScaledVector(SUN, 130); s.target.updateMatrixWorld(); s.updateMatrixWorld();
  }
  // let go of everything that belongs to the current map; the light, the soil grid and the shared uniforms stay
  free() {
    this.barns?.dispose(); this.barns = null; this.barnSh = null; this.sea?.dispose(); this.sea = null; this.own?.dispose(); this.own = this.lay = null; this.city?.dispose(); this.city = null; this.airport?.dispose(); this.airport = null; const G = new Set(), M = new Set(); this.group.traverse(o => { if (o.isMesh) { G.add(o.geometry); M.add(o.material); } }); this.group.clear(); for (const m of [this.mk, this.shT, ...this.shP || []]) if (m) { G.add(m.geometry); M.add(m.material); } G.forEach(g => g.dispose()); M.forEach(m => m.dispose());
    for (const k in this.tx) this.tx[k].dispose(); this.tx = {}; this.res.forEach(r => r.dispose()); this.res.length = 0; this.paint?.dispose(); this.digT?.dispose(); this.digM?.dispose(); this.sky?.dispose(); this.sky = null; if (this.scene.environment === this.env) this.scene.environment = null; this.env = null;
    this.trunks = []; this.felled.clear(); this.shDirty = null; this.marks.length = 0; this.clearReq = true; this.near3 = []; this.U = this.terr = this.shScene = this.mScene = this.D = this.M = this.W = this.polys = this.lines = this.F = this.S = null; this.farms = []; this.bales = []; this.grown = null; this.trees.count = 0;
  }
  dispose() { this.free(); this.scene.remove(this.group, this.sun, this.sun.target); this.sun.shadow.map?.dispose(); }
}
// CPU twin of h21(ivec2(k, s)) so meshes and impostors agree on rotation and tint
const uh = n => { n = Math.imul(n, 747796405) + 2891336453 >>> 0; n = Math.imul((n >>> ((n >>> 28) + 4)) ^ n, 277803737) >>> 0; return ((n >>> 22) ^ n) >>> 0; };
const hashf = (x, y) => (uh((x ^ uh(y >>> 0)) >>> 0) >>> 8) / 16777216;
