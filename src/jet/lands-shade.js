// Ground colours of the six countries in lands.js, one land() each, put into the ground shaders of world.js when MAP > 3.
// Land.wet: 0 dry, up to 1 where the ground is a mirror (paddies, puddles, wet sand).
import { RIVERS, riverGL } from './lands.js';
export const LANDGL = /* glsl */`
#if MAP == 6 || MAP == 7 || MAP == 9
#define PLOTS
#endif
#if MAP == 8
#define ROADALL
#endif
// metres to the edge of the nearest road, yard or airstrip, negative on it (last channel of the land-use map)
float roadD(vec2 p){ 
#ifndef ROADALL
  if(LAY>.5) return 60.;
#endif
  vec2 q=p*.25-.5, f=floor(q); ivec2 c=ivec2(f); f=q-f; vec4 a=vec4(texelFetch(uMap,c&1023,0).w,texelFetch(uMap,(c+ivec2(1,0))&1023,0).w,texelFetch(uMap,(c+ivec2(0,1))&1023,0).w,texelFetch(uMap,(c+1)&1023,0).w)*.001-16.; return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y); }
struct Plot{ vec3 col; float ty,r,s,rw,d,dw,lt,h; int id; };
#ifdef PLOTS
Plot plot(vec2 p,vec2 gx,vec2 gy,float jit){ Plot o; vec2 q=p+TX(uWarp,p/4096.+.5/128.).xy, cf=floor(q*.25); ivec2 c=ivec2(cf)&1023; uvec4 m=texelFetch(uMap,c,0); vec2 cc=(vec2(c)+.5)*4.; if(c.y>=512) cc.y-=4096.; vec2 lq=cc+(q*.25-cf-.5)*4.;
  int li=int(m.z); vec4 L=texelFetch(uTab,ivec2(li&1023,2+(li>>10)),0); float d=dot(lq,L.xy)-L.z, dc=dot(cc,L.xy)-L.z; int id=int(d*dc>=0.?m.x:m.y); vec4 A=texelFetch(uTab,ivec2(id,0),0), B=texelFetch(uTab,ivec2(id,1),0); o.id=id; o.col=A.rgb; o.ty=A.w; o.h=B.z; o.r=dot(lq,B.xy); o.s=dot(lq,vec2(-B.y,B.x)); o.rw=max(abs(dot(gx,B.xy)),abs(dot(gy,B.xy))); o.dw=max(max(abs(dot(gx,L.xy)),abs(dot(gy,L.xy))),.25); o.d=abs(d)+jit; o.lt=L.w; return o; }
#endif
void lane(inout Land o,float d,float w,vec3 c,float hard){ float a=clamp(.5-d/max(w,.15),0.,1.); o.col=mix(o.col,c,a); o.grass*=1.-a; o.dry*=1.-a; o.bare=max(o.bare,a); o.wet*=1.-a; o.hard=max(o.hard,a*hard); }
#define HEAD float fp=max(length(gx),length(gy)), bl=n3.g*.6+TX(uNoise,vec2(-p.y,p.x)*(61./4096.)).g*.4; Land o; o.grass=0.; o.bare=0.; o.dry=0.; o.hard=0.; o.snow=0.; o.wet=0.;
#if MAP == 4
${riverGL('rMain', RIVERS.jungle)}
// jungle: litter and ferns under the trees, red banks, pale sand
Land land(vec2 p,float y,float ny,float forest,vec2 gx,vec2 gy,vec4 n1,vec4 n2,vec4 n3){ HEAD
  vec3 fl=mix(vec3(.060,.052,.026),vec3(.052,.080,.022),smoothstep(.35,.62,bl))*(.6+.8*n2.g), op=mix(vec3(.075,.108,.026),vec3(.120,.125,.040),smoothstep(.36,.66,bl))*(.75+.5*n2.g); float f=smoothstep(.10,.55,forest); o.col=mix(op,fl,f); o.grass=mix(.62,.10+.25*step(.55,bl),f);
  // far away the wood is its canopy: crowns light and dark
  float far=smoothstep(1.2,4.,fp)*f; o.col=mix(o.col,mix(vec3(.022,.040,.012),vec3(.052,.080,.021),smoothstep(.3,.7,n3.r*.5+n2.g*.5)),far);
  float rk=smoothstep(.64,.46,ny+(n2.g-.5)*.18+(bl-.5)*.3); vec3 ro=mix(vec3(.17,.15,.125),vec3(.105,.070,.050),smoothstep(.35,.65,fract(y*.031+bl*.8))); o.col=mix(o.col,ro*(.75+.5*n2.g),rk); o.grass*=1.-rk;
  float bk=smoothstep(4.2,2.6,y+(n2.g-.5)*1.6); vec3 clay=vec3(.235,.130,.068)*(.75+.5*n2.g), sand=vec3(.37,.295,.19)*(.86+.28*n3.g)*mix(.62,1.,smoothstep(.15,.9,y)); vec3 ed=mix(clay,sand,smoothstep(.965,.99,ny)); o.col=mix(o.col,ed,bk); o.grass*=1.-bk; o.bare=bk; o.wet=.35*smoothstep(.5,.1,y)*step(0.,y);
  lane(o,roadD(p)+(n2.g-.5)*1.6,fp,vec3(.27,.165,.088)*(.8+.4*n2.r),0.); return o; }
#elif MAP == 5
// palm islands: white sand, scrub, a green heart; coral and sea grass in the lagoon
Land land(vec2 p,float y,float ny,float forest,vec2 gx,vec2 gy,vec4 n1,vec4 n2,vec4 n3){ HEAD
  vec3 sand=vec3(.40,.342,.245)*(.90+.18*n3.g)*(.92+.16*n2.r); sand*=mix(.62,1.,smoothstep(.05,.9,y+(n3.g-.5)*.5)); vec3 sc=mix(vec3(.105,.150,.036),vec3(.225,.215,.085),smoothstep(.38,.66,bl))*(.75+.5*n2.g); float g=smoothstep(1.7,2.7,y+(n2.g-.5)*2.+(bl-.5)*1.6); o.col=mix(sand,sc,g); o.grass=.42*g*g; o.wet=.5*smoothstep(.45,.05,y)*step(0.,y);
  float up=smoothstep(9.,30.,y+(bl-.5)*16.); o.col=mix(o.col,vec3(.075,.115,.028)*(.7+.6*n2.g),up*g); float rk=smoothstep(.76,.60,ny+(n2.g-.5)*.15+(bl-.5)*.25); o.col=mix(o.col,vec3(.155,.125,.100)*(.7+.6*bl),rk*smoothstep(4.,12.,y)); o.grass*=1.-rk*up; o.col=mix(o.col,vec3(.042,.066,.019)*(.6+.8*n2.g),smoothstep(.15,.6,forest)*.82*g); o.grass*=1.-.6*smoothstep(.2,.6,forest);
  float rd=roadD(p); if(y>0.) { float st=clamp(.5-rd/max(fp,.3),0.,1.); o.col=mix(o.col,mix(vec3(.150,.165,.052),vec3(.42,.36,.25),smoothstep(.62,.80,bl*.6+n2.g*.45))*(.85+.3*n3.g),st*.9); o.grass*=1.-.75*st; }
  if(y<0.){ float co=smoothstep(.50,.62,bl*.6+n2.g*.42)*smoothstep(-.35,-1.2,y)*smoothstep(-24.,-8.,y), sg=smoothstep(.52,.60,n3.g*.5+TX(uNoise,p*(11./4096.)).g*.5)*smoothstep(-1.2,-2.2,y); o.col=mix(sand*1.25,vec3(.13,.125,.075)*(.5+n2.r),co*.8); o.col=mix(o.col,vec3(.060,.105,.052)*(.7+.6*n2.g),sg*.75); o.grass=0.; } return o; }
#elif MAP == 6
// rice terraces: level treads hold the crop and the water, the steps between them are grass. Which paddy is flooded, green or gold is its own affair
Land land(vec2 p,float y,float ny,float forest,vec2 gx,vec2 gy,vec4 n1,vec4 n2,vec4 n3){ HEAD Plot P=plot(p,gx,gy,(n2.r-.5)*.5); float dy=max(abs(y)*0.+.02,fp*.02);
  vec3 wild=mix(vec3(.095,.130,.036),vec3(.170,.165,.058),smoothstep(.36,.64,bl))*(.75+.5*n2.g); o.col=wild; o.grass=.45;
  float q=y/2.5, fr=abs(fract(q+.5)-.5)*2.5, tread=(1.-smoothstep(.10,.10+dy*6.,fr))*smoothstep(.90,.97,ny); float pad=P.ty>6.5?1.:0.;
  // each parcel is cut again into paddies: strips along it and bunds across
  float w=17.+13.*fract(P.h*7.3), v=q>1.6?.5:P.r/w, k=floor(v), l=38.+30.*h21(ivec2(int(k)+500,P.id)), u=P.s/l+h21(ivec2(int(k)+90,P.id)), j=floor(u); ivec2 cell=ivec2(int(k)*131+int(j)*17+int(floor(q+.5))*733+4000,P.id); float hs=mix(h21(cell),h21(ivec2(P.id,41)),.55), h3=h21(cell+77); hs=smoothstep(.12,.88,hs);
  float bd=min(min((.5-abs(fract(v)-.5))*w,(.5-abs(fract(u)-.5))*l),P.d-.3), bw=max(fp,.12), bund=1.-smoothstep(.55-bw*.5,.75+bw*.5,bd);
  vec3 young=mix(vec3(.105,.190,.030),vec3(.165,.235,.048),h3), gold=mix(vec3(.290,.225,.068),vec3(.215,.215,.060),h3), mud=vec3(.095,.082,.062); float row=rowsAA(P.r/.42+n2.r*.15,.55,P.rw/.42); vec3 c; float gr, wt; if(hs<.33){ c=mix(mud,young,.16*row); gr=.10*step(.8,h3); wt=1.; } else if(hs<.82){ c=mix(mud,young,.45+.5*row); gr=.42+.2*h3; wt=.30; } else if(hs<.94){ c=gold*(.82+.3*row); gr=.55; wt=0.; } else { c=mud*1.5*(.8+.4*n2.r); gr=0.; wt=.15; }
  c*=(.86+.28*n2.g)*(1.+(bl-.5)*.5); vec3 bank=mix(vec3(.080,.115,.028),vec3(.140,.140,.044),n3.g)*(.8+.4*n2.g); vec3 f=mix(c,bank,bund); float t=pad*tread; o.col=mix(o.col,mix(bank,f,tread),pad); o.grass=mix(o.grass,mix(.30,mix(gr,.16,bund),tread),pad); o.wet=t*wt*(1.-bund); o.dry=t*step(.82,hs)*step(hs,.94);
  if(P.lt>1.5){ float a=1.-smoothstep(1.3-P.dw*.5,1.5+P.dw*.5,P.d); o.col=mix(o.col,vec3(.30,.225,.145)*(.8+.4*n2.r),a); o.grass*=1.-a; o.wet*=1.-a; }
  float rk=smoothstep(.72,.52,ny+(n2.g-.5)*.16+(bl-.5)*.34); vec3 ro=mix(vec3(.30,.285,.255),vec3(.165,.160,.140),smoothstep(.35,.7,bl*.6+n2.g*.4))*(.72+.5*smoothstep(.3,.7,TX(uNoise,vec2(p.x+p.y,y*.35)/47.).g)); ro=mix(ro,vec3(.075,.095,.032)*(.6+.8*n2.g),smoothstep(.44,.60,TX(uNoise,vec2(p.x-p.y,y*.6)/61.).g*.6+bl*.4)*.85); rk*=smoothstep(5.,12.,y)*(1.-pad*tread); o.col=mix(o.col,ro,rk); o.grass*=1.-rk; o.wet*=1.-rk;
  float fo=smoothstep(.15,.55,forest); o.col=mix(o.col,vec3(.048,.070,.022)*(.6+.8*n2.g),fo*.85*(1.-rk*.7)); o.grass*=1.-.6*fo; o.wet*=1.-fo;
  float bk=smoothstep(2.1,1.3,y); o.col=mix(o.col,mix(vec3(.30,.255,.18),vec3(.17,.135,.09),n2.g),bk); o.grass*=1.-bk; o.wet=mix(o.wet,.3*smoothstep(.5,.1,y)*step(0.,y),bk); lane(o,roadD(p)+(n2.g-.5)*.8,fp,vec3(.34,.275,.195)*(.8+.4*n2.r),.3); return o; }
#elif MAP == 7
// dry hills: vines in rows, olives on grey earth, stubble, white roads
Land land(vec2 p,float y,float ny,float forest,vec2 gx,vec2 gy,vec4 n1,vec4 n2,vec4 n3){ HEAD Plot P=plot(p,gx,gy,(n2.r-.5)*.7);
  vec3 dryg=mix(vec3(.165,.160,.058),vec3(.31,.255,.115),smoothstep(.34,.62,bl))*(.8+.4*n2.g), soil=P.col*0.+mix(vec3(.300,.215,.130),vec3(.215,.140,.085),n3.g)*(.75+.5*n2.r); vec3 k=P.col*(1.+(bl-.5)*.7+(n2.g-.5)*.18); o.grass=P.h;
  if(P.ty<.5){ k=dryg; }
  else if(P.ty<2.5){ k=mix(k,k*vec3(1.35,1.18,.8),smoothstep(.46,.68,bl)); }
  else if(P.ty<3.5){ float s=rowsAA(P.r/7.,.5,P.rw/7.); k*=mix(.86,1.12,s); k=mix(k,soil*1.25,.25*rowsAA(P.r/.30,.45,P.rw/.30)); o.dry=1.; }
  else if(P.ty<4.5){ k=soil*mix(.80,1.14,rowsAA(P.r/.85+n2.r*.25,.5,P.rw/.85)); o.bare=1.; o.grass=0.; }
  else if(P.ty<5.5){ float s=rowsAA(P.r/2.6,.36,P.rw/2.6); vec3 leaf=mix(vec3(.085,.125,.030),vec3(.165,.175,.045),n2.g*.7+h21(ivec2(P.id,3))*.4); k=mix(soil*mix(1.,.8,h21(ivec2(P.id,9))),leaf,s*.95); o.bare=1.-s; o.grass=.85*step(.5,s)*step(.4,s); }
  else { vec2 g=vec2(P.r,P.s)/9.5; float dt=length(fract(g)-.5); k=mix(mix(soil,dryg,smoothstep(.42,.6,bl)),vec3(.09,.10,.05),(1.-smoothstep(.20,.42,dt))*smoothstep(1.5,4.,fp)*.8); o.grass=.16; }
  float lt=P.lt, w=P.dw, ew=lt>2.5?3.6:lt>1.5?2.4:lt>.5?1.7:.9, e=1.-smoothstep(ew-w*.5,ew+w*.5+.3,P.d); k=mix(k,dryg,e); o.grass=mix(o.grass,.36,e); o.bare*=1.-e; o.dry*=1.-e;
  if(lt>1.5){ float hw=lt>2.5?2.3:1.35, a=1.-smoothstep(hw-w*.5,hw+w*.5,P.d); k=mix(k,vec3(.50,.435,.335)*(.84+.32*n2.r),a); o.grass*=1.-a; o.bare=max(o.bare,a); } else if(lt>.5){ float a=1.-smoothstep(.3,1.1,P.d); k=mix(k,mix(vec3(.33,.29,.215),dryg*.6,step(.62,n3.g)),a*.8); }
  float up=smoothstep(120.,190.,y+(n3.g-.5)*70.); k=mix(k,mix(dryg,vec3(.24,.205,.135),smoothstep(.4,.7,bl)),up); float rk=smoothstep(.84,.70,ny+(n2.g-.5)*.12+(bl-.5)*.3); k=mix(k,vec3(.42,.37,.29)*(.75+.5*bl),rk*(.35+.65*up)); o.grass*=1.-rk;
  float fo=smoothstep(.15,.55,forest); k=mix(k,vec3(.070,.080,.030)*(.65+.7*n2.g),fo*.85); o.grass*=1.-.6*fo; o.col=k; float rd=roadD(p); float yd=1.-smoothstep(0.,5.,rd+(n3.g-.5)*7.); o.col=mix(o.col,mix(vec3(.235,.200,.145),vec3(.150,.150,.062),smoothstep(.50,.66,n3.g*.5+bl*.5))*(.8+.4*n2.g),yd*.9); o.grass*=1.-yd*.8; o.hard=yd*.6; lane(o,rd,fp,vec3(.34,.305,.245)*(.80+.4*n2.r)*(.9+.2*step(.5,fract(p.x*.7+floor(p.y*1.4)*.5))),.45); return o; }
#elif MAP == 8
${riverGL('rDry', RIVERS.dry)}
// red plains: iron earth, straw, pale clay where water once stood
Land land(vec2 p,float y,float ny,float forest,vec2 gx,vec2 gy,vec4 n1,vec4 n2,vec4 n3){ HEAD
  float big=TX(uNoise,p*(5./4096.)).g, mid=TX(uNoise,p.yx*(13./4096.)+.3).g; vec3 red=mix(vec3(.355,.125,.050),vec3(.44,.180,.075),bl)*(.84+.32*n2.g); red=mix(red,vec3(.30,.092,.040),smoothstep(.50,.70,mid)*.6);
  float straw=smoothstep(.47,.62,big*.45+n3.g*.35+bl*.25)*.85; o.col=mix(red,mix(vec3(.40,.290,.115),vec3(.300,.235,.095),n2.g),straw*(.55+.45*smoothstep(.35,.6,n2.g))); o.grass=mix(.05,.34,straw)*smoothstep(.35,.55,n2.r*.5+n2.g*.5); o.dry=1.; o.bare=1.-straw;
  float pan=smoothstep(.70,.76,mid*.6+big*.45)*smoothstep(.97,.995,ny); vec2 cr=abs(fract(p*.55+n2.ba)-.5); o.col=mix(o.col,vec3(.52,.40,.28)*(.88+.2*n3.g)*(1.-.18*smoothstep(.44,.49,max(cr.x,cr.y))*smoothstep(.4,.1,fp)),pan); o.grass*=1.-pan;
  float d=abs(rDry(p.x,p.y))+(n2.g-.5)*9., bed=1.-smoothstep(13.,20.,d); vec2 fl=vec2(rDry(p.x,p.y)*.09,p.x*.012); o.col=mix(o.col,mix(vec3(.55,.40,.255),vec3(.40,.235,.130),smoothstep(.22,.80,TX(uNoise,fl).g))*(.86+.25*n2.r),bed); o.grass*=1.-bed; float gal=smoothstep(60.,24.,d)*(1.-bed); o.col=mix(o.col,vec3(.200,.185,.075)*(.75+.5*n2.g),gal*.6); o.grass=mix(o.grass,.40,gal*.8);
  float rk=smoothstep(.90,.74,ny+(n2.g-.5)*.10+(bl-.5)*.20)*smoothstep(16.,24.,y); float st=TX(uNoise,vec2(p.x*.0007+p.y*.0006,y*.021)).g; vec3 ro=mix(vec3(.38,.135,.060),vec3(.52,.235,.115),smoothstep(.36,.62,st))*(.74+.5*bl); ro=mix(ro,vec3(.125,.058,.040),smoothstep(.56,.72,TX(uNoise,vec2(p.x-p.y,y*.12)/83.).g)*.55); o.col=mix(o.col,ro,rk); o.grass*=1.-rk; o.bare*=1.-rk;
  float rd=roadD(p); vec3 dust=vec3(.50,.235,.110)*(.86+.28*n2.r); lane(o,rd+(n2.g-.5)*.9,fp,dust,.12); float rut=smoothstep(.8,.3,abs(abs(rd+2.2)-.9)); o.col*=1.-.16*rut*step(rd,0.)*smoothstep(.5,.1,fp); return o; }
#elif MAP == 9
// cold coast: heather and bent on peat, green inbye fields behind walls, grey rock at the edge of the sea
Land land(vec2 p,float y,float ny,float forest,vec2 gx,vec2 gy,vec4 n1,vec4 n2,vec4 n3){ HEAD Plot P=plot(p,gx,gy,(n2.r-.5)*.5); float mid=TX(uNoise,p*(13./4096.)).g;
  vec3 bent=mix(vec3(.170,.160,.070),vec3(.255,.215,.105),bl), hea=mix(vec3(.105,.068,.058),vec3(.150,.085,.082),n2.g), moss=vec3(.105,.125,.038); vec3 k=mix(bent,hea,smoothstep(.46,.60,mid*.5+n3.g*.35+bl*.2)); k=mix(k,moss,smoothstep(.60,.72,n3.r*.4+mid*.5+n2.g*.15)); k*=.78+.44*n2.g; o.grass=.36; float pool=smoothstep(.735,.75,mid*.55+n3.g*.45)*smoothstep(.985,.997,ny)*smoothstep(12.,20.,y); k=mix(k,vec3(.030,.026,.020),pool); o.wet=pool; o.grass*=1.-pool;
  if(P.ty>.5&&P.ty<3.5){ vec3 g=P.col*(1.+(bl-.5)*.6+(n2.g-.5)*.2); g=mix(g,vec3(.20,.19,.085),smoothstep(.56,.72,bl)*.6); if(P.ty>2.5) g*=1.+.08*(rowsAA(P.r/6.,.5,P.rw/6.)-.5); k=g; o.grass=P.h; o.wet=0.; }
  if(P.lt>1.5){ float a=1.-smoothstep(1.4-P.dw*.5,1.6+P.dw*.5,P.d); k=mix(k,vec3(.25,.225,.185)*(.8+.4*n2.r),a); o.grass*=1.-a; o.bare=max(o.bare,a); } else if(P.lt>.5&&P.ty>.5&&P.ty<3.5){ float a=1.-smoothstep(.45,.6+P.dw,P.d); k=mix(k,vec3(.20,.195,.18)*(.7+.6*n2.r),a*.8); o.grass*=1.-a; }
  float rk=smoothstep(.83,.68,ny+(n2.g-.5)*.12+(bl-.5)*.28); vec3 ro=mix(vec3(.070,.067,.064),vec3(.150,.142,.128),smoothstep(.36,.62,TX(uNoise,vec2(p.x*.002+p.y*.0017+bl*.05,y*.045)).g))*(.55+.9*TX(uNoise,vec2((p.x+p.y)*.021,y*.006)).g)*(.75+.5*bl); ro=mix(ro,vec3(.052,.055,.050),smoothstep(5.,1.,y+(n2.g-.5)*2.)); k=mix(k,ro,rk); o.grass*=1.-rk; o.wet*=1.-rk; float sc=smoothstep(130.,210.,y+(bl-.5)*90.); k=mix(k,vec3(.19,.18,.165)*(.7+.6*n2.g),sc*.55);
  float be=smoothstep(2.8,1.6,y+(n2.g-.5)*1.4)*(1.-rk); vec3 sh=mix(vec3(.33,.295,.235),vec3(.19,.185,.175),smoothstep(.4,.6,n3.g))*(.7+.6*n1.r)*mix(.5,1.,smoothstep(.1,1.1,y)); k=mix(k,sh,be); o.grass*=1.-be; o.wet=max(o.wet*(1.-be),.45*smoothstep(.7,.1,y)*step(0.,y)); float fo=smoothstep(.15,.55,forest); k=mix(k,vec3(.060,.050,.030)*(.7+.6*n2.g),fo*.9); o.grass*=1.-.8*fo; o.col=k; float rd=roadD(p), yd=1.-smoothstep(0.,4.,rd+(n3.g-.5)*6.); o.col=mix(o.col,mix(vec3(.19,.18,.155),vec3(.12,.145,.05),n2.g*.8),yd*.75); o.grass*=1.-.8*yd; o.hard=yd*.4; lane(o,rd+(n2.g-.5)*.5,fp,vec3(.215,.205,.185)*(.8+.4*n2.r),.45); return o; }
#endif
`;
// what walls and roofs are made of, by the lie of the face: courses of tiles or sheets on a slope, stones or boards upright. P: place on the building as it stood
export const SKIN = /* glsl */`
#if MAP > 3
vec3 skin(vec3 c,vec3 N,vec3 P,float fw){ float f=1.-smoothstep(.05,.22,fw); if(f<=0.||max(c.r,max(c.g,c.b))<.045) return c;
  if(N.y>.25){ vec2 d=normalize(N.xz+1e-4), t=vec2(-d.y,d.x); float s=dot(P.xz,d)/max(N.y,.3), x=dot(P.xz,t); 
#if MAP == 8 || MAP == 5
    float r=.5+.5*cos(x*26.); return c*mix(1.,.80+.28*r-.25*step(.965,fract(s/2.4)),f); }
#elif MAP == 4
    float r=fract(s/.42+.12*sin(x*7.)); return c*mix(1.,.72+.42*r,f); }
#elif MAP == 9
    vec2 q=vec2(x/.30,s/.26); q.x+=floor(q.y)*.5; float e=max(smoothstep(.40,.5,abs(fract(q.x)-.5)),smoothstep(.36,.5,abs(fract(q.y)-.5))); return c*mix(1.,(.80+.40*h21(ivec2(floor(q))+3000))*(1.-.35*e),f); }
#else
    float r=.5+.5*cos(x*24.), q=fract(s/.36); return c*mix(1.,(.66+.42*r)*(.80+.30*q)*(.88+.24*h21(ivec2(floor(x*3.82),floor(s/.36))+3000)),f); }
#endif
  float x=dot(P.xz,vec2(-N.z,N.x));
#if MAP == 7 || MAP == 9
#if MAP == 9
  if(c.r>.3) return c;
#endif
  vec2 q=vec2(x/.52,P.y/.27); q.x+=.5*floor(q.y)+.3*h21(ivec2(int(floor(q.y)),7)+900); ivec2 i=ivec2(floor(q))+4000; float e=max(smoothstep(.42,.5,abs(fract(q.x)-.5)),smoothstep(.38,.5,abs(fract(q.y)-.5))); return c*mix(1.,(.78+.44*h21(i))*(1.-.30*e),f);
#elif MAP == 6
  return c;
#else
  float b=fract(P.y/.21); return c*mix(1.,(.90+.2*h21(ivec2(int(floor(P.y/.21)),5)+700))*(1.-.35*smoothstep(.86,1.,b)),f);
#endif
}
#endif
`;
