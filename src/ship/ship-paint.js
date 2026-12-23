// Paint: every plank, plate seam, rivet, window and scratch is worked out in the shader from where on the ship a point is, so it
// stays sharp however close the camera gets. Only lettering comes from a small canvas.
import * as THREE from 'three';
export const TEAL = '#123f46', RED = '#d92a20', PINK = '#f7c3cd', WHITE = '#e9ebe8';
export function letters(size = 2048) { // R: ink, G: second ink
  const c = document.createElement('canvas'); c.width = size; c.height = size / 2; const g = c.getContext('2d'), k = size / 2048; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.textAlign = 'center'; g.textBaseline = 'middle'; const f = (w, s) => `${w} ${s}px Archivo,"Arial Narrow",Arial,sans-serif`; g.fillStyle = '#f00';
  const fit = (t, x, y, w, h, wt = 900) => { g.save(); g.font = f(wt, 100); const m = g.measureText(t).width; g.translate(x, y); g.scale(w / m, h / 72); g.fillText(t, 0, 6); g.restore(); };
  fit('TOTAL LOSS', 512, 128, 960, 150); fit('TOTAL LOSS', 1536, 92, 860, 110); fit('PORT OF CLAIMS', 1536, 196, 560, 52, 700); // bow; stern and home port
  for (let i = 0; i < 9; i++) { g.font = f(800, 46); g.fillText(String(60 - i * 5), 60, 300 + i * 78); } // draught marks in decimetres
  g.save(); g.translate(360, 560); g.beginPath(); g.arc(0, 0, 150, 0, 7); g.fillStyle = '#0f0'; g.fill(); g.fillStyle = '#ff0'; fit('TL', 0, 4, 190, 150); g.restore(); fit('LIFEBOATS: 2. OPINIONS: 61.', 1200, 330, 900, 50, 700); fit('NO REFUNDS', 1000, 480, 600, 80); fit('MUSTER STATION A', 1000, 600, 700, 60, 700); fit('CREW ONLY', 1600, 480, 420, 60, 700);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
const lin = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
export const NOISE = `float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float h1(float n){return fract(sin(n*91.345)*47453.5453);}`;
// WIN: windows shared by the plating, the glass and the shadows. x: distance to the edge of the pane (< 0 inside), y: its number
export const WIN = `
float rbox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 panes(float u,float y,float lo,float hi,float pitch,float w,float y0,float y1,float r){if(u<lo||u>hi||y<y0-.3||y>y1+.3)return vec2(9.,0.);float n=max(1.,floor((hi-lo)/pitch)),p=(hi-lo)/n,k=floor((u-lo)/p);return vec2(rbox(vec2(u-lo-(k+.5)*p,y-(y0+y1)*.5),vec2(w*.5,(y1-y0)*.5),r),k+1.);}
vec2 win(vec3 p,vec3 n,int kd){
 if(kd==1){ bool sd=abs(n.z)>.6; float u=sd?p.x:p.z;
  if(p.y<11.){ if(sd)return panes(u,p.y,-20.3,15.3,2.05,1.62,9.12,10.46,.12); if(n.x>0.)return panes(u,p.y,-5.2,5.2,1.75,1.4,9.3,10.46,.12); return panes(u,p.y,-3.6,3.6,1.2,1.04,8.62,10.6,.05); }
  if(p.y<13.5){ if(sd)return panes(u,p.y,-13.1,12.2,1.7,1.12,11.95,13.02,.14); if(n.x>0.)return panes(u,p.y,-3.9,3.9,1.56,1.2,11.95,13.02,.14); return panes(u,p.y,-2.2,2.2,1.1,.96,11.12,13.1,.05); }
  if(abs(p.z)>4.7)return vec2(9.,0.); if(sd)return panes(u,p.y,7.85,13.2,1.07,.95,14.52,15.72,.06); return panes(u,p.y,-4.3,4.3,1.075,.96,14.5,15.74,.06); }
 return vec2(9.,0.); }
vec2 port(vec3 p){ // round ports in the hull
 float a=9.,id=0.,k; if(p.x>-31.&&p.x<22.&&p.x*0.==0.){k=floor((p.x+31.)/1.9);if(h1(k+3.)>.12){a=length(vec2(p.x+31.-(k+.5)*1.9,p.y-7.25))-.2;id=k+100.;}} if(p.y<6.&&((p.x>-25.4&&p.x<-19.6)||(p.x>-1.&&p.x<5.6)||(p.x>15.&&p.x<20.))){k=floor((p.x+31.)/1.9);a=length(vec2(p.x+31.-(k+.5)*1.9,p.y-5.36))-.15;id=k+200.;} return vec2(a,id); }`;
export const PAINT = `
uniform vec4 uLit; uniform sampler2D tL; uniform float uTm;
float circuit(float y){return y<5.9?uLit.x:y<8.45?uLit.y:y<11.?uLit.z:uLit.w;}
float aa(float d,float w){return 1.-smoothstep(0.,w,d);}
float ln(float x,float p,float w,float f){float d=abs(fract(x/p-.5)-.5)*p;return (1.-smoothstep(w,w+f,d))*clamp(w*3./f,0.,1.);}
// colour, roughness, metal, light of its own, relief
struct Mat{vec3 c;float r,m;vec3 e;float h;float lit;};
vec4 lett(vec2 u){return texture2D(tL,u);}
Mat hullOut(vec3 p,vec3 n,float px){ Mat M; float s=n.z>0.?1.:-1.,nn=n3(p*vec3(.9,.5,.9)),fine=n3(p*7.);
 vec3 c=${lin('#1a5b64')}; float y=p.y; c*=.86+.22*nn; M.r=.42+.2*fine;M.m=.05;M.h=0.;M.e=vec3(0.);M.lit=0.;
 float anti=smoothstep(.02+px,-.02-px,y-4.42); vec3 af=${lin('#7e2219')}*(.55+.6*n3(p*vec3(.5,2.,.5)))*mix(.7,1.,fine); af=mix(af,vec3(.045,.05,.03),smoothstep(.55,.8,n3(p*vec3(.7,1.3,.7)+4.))*.6); c=mix(c,af,anti);
 float boot=smoothstep(-px,px,y-4.42)*smoothstep(px,-px,y-4.86); c=mix(c,${lin(RED)}*.95,boot);
 float pk=smoothstep(-px,px,y-4.9)*smoothstep(px,-px,y-4.98); c=mix(c,${lin(PINK)},pk);
 // rust from scuppers and seams, streaked downwards
 float sc=n3(vec3(p.x*3.1,1.,s)),st=smoothstep(.76,.95,n3(vec3(p.x*2.3,y*.18,s*3.)))*smoothstep(8.6,6.,y)*smoothstep(3.8,5.2,y); c=mix(c,vec3(.19,.07,.025),st*.55*(.4+.6*fine)); M.r=mix(M.r,.85,st*.6);
 // plating: strakes, butts, rivets, and the slight dishing between frames
 float f=max(px*1.2,.006); float sy=min(min(abs(y-2.35),abs(y-3.5)),min(min(abs(y-5.9),abs(y-7.15)),min(abs(y-1.2),abs(y-8.15)))); float seam=(1.-smoothstep(.012,.012+f,sy))*clamp(.036/f,0.,1.); float bt=ln(p.x+floor(y/1.2)*1.7,5.1,.010,f); float e=max(seam,bt); c*=1.-.42*e; M.h-=e*.6;
 float rv=0.; if(px<.03){vec2 q=vec2(fract(p.x/.115)-.5,0.)*.115; float dy=min(abs(sy-.05),abs(sy-.11)); rv=1.-smoothstep(.012,.02+px,length(vec2(q.x,dy))); float bx=(fract((p.x+floor(y/1.2)*1.7)/5.1-.5)-.5)*5.1; float qy=(fract(y/.115)-.5)*.115; rv=max(rv,1.-smoothstep(.012,.02+px,length(vec2(abs(abs(bx)-.055),qy)))); rv*=smoothstep(.03,.012,px); } M.h+=rv*.7; c*=1.+.16*rv;
 M.h+=.9*sin(p.x*10.47)*sin(y*5.)*.10; 
 vec2 pt=port(p); if(pt.x<.075&&abs(n.z)>.3){ float rg=smoothstep(.075,.06,pt.x); c=mix(c,vec3(.42,.36,.26),rg); M.m=mix(M.m,.8,rg);M.r=mix(M.r,.35,rg);M.h+=rg*.8; if(pt.x<0.){float on=step(.42,h1(pt.y+s*7.))*(p.y<6.?uLit.x:uLit.y); vec3 V=normalize(vW-cameraPosition); vec2 c0=vec2(p.x+31.-(floor((p.x+31.)/1.9)+.5)*1.9,p.y-(p.y<6.?5.36:7.25)),q=c0+V.xy*vec2(1.,1.)*min(1.6,.9/max(.25,abs(V.z)));
  // a glimpse of the cabin behind: panelled back wall, a lamp, sometimes a curtain or somebody's coat
  vec3 g=mix(vec3(.30,.13,.05),vec3(.80,.52,.27),smoothstep(-.32,-.28,q.y)); g*=.75+.25*step(.5,fract(q.x*2.2+h1(pt.y))); g*=1.-.55*smoothstep(.30,.27,abs(q.x-.5+h1(pt.y+5.)))*step(q.y,.35)*step(-.9,q.y); g+=vec3(1.,.72,.38)*1.1*smoothstep(.17,.03,length((q-vec2(h1(pt.y+2.)*.9-.45,.12))*vec2(1.,1.3))); g*=1.-.8*step(.62,h1(pt.y+9.))*smoothstep(-.02,.02,abs(c0.x)-.07-.03*sin(c0.x*90.)); c=vec3(.012,.02,.024); M.r=.06;M.m=0.; M.e=g*on*.62*smoothstep(0.,-.03,pt.x);M.h=0.; } }
 // name, home port, draught marks
 if(p.x>17.8&&p.x<28.8&&y>7.35&&y<8.95&&abs(n.z)>.2){vec2 u=vec2((p.x-17.9)/10.8,(y-7.42)/1.5);if(s>0.)u.x=u.x;else u.x=1.-u.x; if(u.y>0.&&u.y<1.&&u.x>0.&&u.x<1.){float a=lett(vec2(u.x*.5,.75+u.y*.25)).r;c=mix(c,${lin(WHITE)},a);}}
 if(p.x<-32.8&&n.x<-.5){vec2 u=vec2(p.z/8.2+.5,(y-5.7)/2.3); if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){float a=lett(vec2(.5+u.x*.5,.75+u.y*.25)).r;c=mix(c,${lin(WHITE)},a);}}
 float dx=p.x-(29.2-(4.5-min(y,4.5))*.35-(p.x>0.?1.2:60.3)); if(abs(dx)<.26&&y>1.6&&y<6.2){vec2 u=vec2((s>0.?dx:-dx)/.52+.5,(y-1.75)/4.4);if(u.y>0.&&u.y<1.){float a=lett(vec2(.008+u.x*.043,.02+u.y*.70)).r;c=mix(c,${lin(WHITE)},a*.9);}}
 M.c=c; return M; }
Mat house(vec3 p,vec3 n,float px){ Mat M; float nn=n3(p*.8),fine=n3(p*9.);bool sd=abs(n.z)>.6;float u=sd?p.x:p.z; vec3 c=${lin(WHITE)}*(.86+.14*nn); M.r=.34+.18*fine;M.m=0.;M.e=vec3(0.);M.h=0.;M.lit=0.;
 float f=max(px,.006); float b=max(ln(u,2.05,.006,f),ln(p.y-8.4,1.3,.006,f)); c*=1.-.22*b;M.h-=b*.4; float drip=smoothstep(.8,.97,n3(vec3(u*4.,p.y*.35,2.)))*.35; c=mix(c,vec3(.42,.25,.13),drip*(.3+.7*fine)*.6);
 if(p.y<8.95&&p.y>8.4&&sd&&p.x<16.5)c=mix(c,${lin(RED)}*.9,smoothstep(-px,px,p.y-8.62)*smoothstep(px,-px,p.y-8.78));
 vec2 w=win(p,n,1); float rg=smoothstep(.09,.07,w.x)*step(0.,w.x); c=mix(c,vec3(.10,.12,.125),rg); M.r=mix(M.r,.3,rg); M.m=mix(M.m,.6,rg); M.h+=rg*.6;
 if(sd&&p.y>11.05&&p.y<13.2){float d=abs(abs(fract((p.x+13.)/6.8)-.5)*6.8-3.1);float dr=step(d,.42)*step(p.y,13.);} 
 if(abs(p.z)>4.7&&p.y>13.5){float t=smoothstep(-px,px,p.y-13.85)*smoothstep(px,-px,p.y-14.0);c=mix(c,${lin(RED)},t);}
 if(!sd&&n.x<0.&&p.y>11.&&p.y<13.5&&abs(p.z)>2.4){vec2 q=vec2((p.z>0.?p.z-2.45:p.z+4.15)/1.65,(p.y-12.)/.3);if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)c=mix(c,${lin(RED)}*.6,lett(vec2(.34+(1.-q.x)*.35,.42-.5*.0+(-.04+q.y*.06))).r);}
 M.c=c;return M; }
Mat teak(vec3 p,float px){ Mat M; float k=floor(p.z/.125),z=fract(p.z/.125),len=4.2,ox=h1(k)*len,b=floor((p.x+ox)/len),r=h1(k*7.+b*13.); vec3 c=mix(vec3(.30,.185,.10),vec3(.44,.30,.18),r); c*=.72+.5*n3(vec3(p.x*1.3,p.z*34.,r*9.)); c=mix(c,vec3(.33,.30,.26),.35*n3(p*.7)); float f=max(px/.125,.02),g=1.-smoothstep(.03,.03+f,min(z,1.-z)); g*=clamp(.09/f,0.,1.);float bt=ln(p.x+ox,len,.005,max(px,.004)); g=max(g,bt); c*=1.-.8*g; M.c=c;M.r=.62+.2*r;M.m=0.;M.h=-g*.6;M.e=vec3(0.);M.lit=0.;return M; }
Mat carpet(vec3 p,float px){ Mat M; vec2 q=p.xz*1.55; vec2 i=floor(q),f=fract(q)-.5; float d=abs(f.x)+abs(f.y); vec3 a=vec3(.16,.022,.026),b=vec3(.30,.05,.045),g=vec3(.42,.27,.10); float w=max(px*1.6,.015); vec3 c=mix(a,b,smoothstep(.5+w,.5-w,d)); c=mix(c,g,(1.-smoothstep(.02,.02+w,abs(d-.32)))*.8*clamp(.05/w,0.,1.)); c*=.75+.4*n3(p*40.); M.c=c;M.r=.95;M.m=0.;M.h=0.;M.e=vec3(0.);M.lit=1.;return M; }
Mat parquet(vec3 p,float px){ Mat M; vec2 q=p.xz*1.7;float a=mod(floor(q.x)+floor(q.y),2.);vec2 f=fract(q);float t=a<.5?f.x:f.y,s=floor(t*5.); float r=h1(s+floor(q.x)*3.1+floor(q.y)*7.7); vec3 c=mix(vec3(.20,.095,.045),vec3(.34,.17,.075),r); float w=max(px*1.7*5.,.05); float e=1.-smoothstep(.02,.02+w,min(fract(t*5.),1.-fract(t*5.))); c*=1.-.5*e*clamp(.1/w,0.,1.); M.c=c;M.r=.28;M.m=0.;M.h=-e*.2;M.e=vec3(0.);M.lit=1.;return M; }
Mat ceiling(vec3 p,float px){ Mat M; float f=max(px,.006),g=max(ln(p.x,1.2,.008,f),ln(p.z,1.2,.008,f)); M.c=vec3(.70,.66,.58)*(1.-.3*g); M.r=.7;M.m=0.;M.h=-g*.3; vec2 q=(fract(p.xz/2.4)-.5)*2.4; float d=length(q); M.e=vec3(1.,.74,.42)*3.4*smoothstep(.13+px,.10,d)*circuit(p.y-.3); M.lit=1.;return M; }
Mat steel(vec3 p,vec3 n,vec3 base,float px){ Mat M; float nn=n3(p*1.1),fine=n3(p*8.); vec3 c=base*(.78+.35*nn); float u=abs(n.x)>.6?p.z:p.x; float f=max(px,.006); float st=ln(u,.62,.03,f),bm=ln(p.y,1.15,.02,f)*step(abs(n.y),.5); float e=max(st,bm); c*=1.-.30*e; M.h=e*1.2; float ru=smoothstep(.62,.85,n3(p*vec3(1.7,.8,1.7)+9.))*(.4+.6*fine); c=mix(c,vec3(.23,.10,.045),ru*.55); M.c=c;M.r=.6;M.m=.15;M.e=vec3(0.);M.lit=1.;return M; }
Mat cabinWall(vec3 p,vec3 n,float px){ Mat M; float u=abs(n.x)>.6?p.z:p.x,base=p.y<5.9?3.5:p.y<8.4?5.9:p.y<11.?8.4:p.y<13.5?11.:13.5,h=p.y-base; vec3 lo=vec3(.26,.125,.06),hi=vec3(.72,.66,.54); float f=max(px,.005); hi*=1.-.10*step(.5,fract(u*4.)); lo*=.7+.5*n3(vec3(u*2.,p.y*30.,1.)); float pn=max(ln(u,.62,.012,f),0.); lo*=1.-.45*pn; vec3 c=mix(lo,hi,smoothstep(.95,.95+f,h)); c=mix(c,vec3(.40,.22,.10),(1.-smoothstep(.03,.03+f,abs(h-.95)))); M.r=mix(.3,.8,step(.95,h)); M.c=c;M.m=0.;M.h=-pn*.4*step(h,.95);M.e=vec3(0.); vec2 q=vec2((fract(u/2.4)-.5)*2.4,h-1.65); float d=length(q*vec2(1.,.8)); M.e=vec3(1.,.62,.28)*2.6*smoothstep(.075,.05,d)*circuit(p.y); M.lit=1.+.9*exp(-d*2.2);return M; }
`;
