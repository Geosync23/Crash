"""Sound for a captured crash, mixed offline from recordings: python3 mix.py cap_dir out.wav [flavor: film|raw]
Everything heard is a recording (see bank()); nothing is generated. What plays, when and how loud comes from the physics log."""
import numpy as np, json, sys, glob, os
from scipy.signal import resample_poly, butter, sosfilt, fftconvolve
import soundfile as sf
import scipy.ndimage as nd
SR=48000; rng=np.random.default_rng(4); D=sys.argv[1]; OUT=sys.argv[2]; FLAVOR=sys.argv[3] if len(sys.argv)>3 else 'film'; FPS=24
K=glob.glob('src/lib/sounds/**/kenney_impactsounds/Audio',recursive=True)[0]; C=glob.glob('src/lib/sounds/**/100-CC0-SFX',recursive=True)[0]
def load(f):
    x,r=sf.read(f,always_2d=True); x=x.mean(1); 
    if r!=SR: x=resample_poly(x,SR//100,r//100)
    return x.astype(np.float32)
def trim(x,db=-45):
    n=240; e=np.array([np.abs(x[i:i+n]).max() for i in range(0,len(x),n)]); on=np.where(e>e.max()*10**(db/20))[0]; return x[on[0]*n:(on[-1]+1)*n] if len(on) else x
def norm(x): return x/(np.abs(x).max()+1e-9)
def frag(x,lo=.12,hi=1.6):
    """cut a recording at its attacks"""
    n=480; e=np.array([np.sqrt(np.mean(x[i:i+n]**2)) for i in range(0,len(x)-n,n)])+1e-7; d=20*np.log10(e); cut=[i for i in range(3,len(d)) if d[i]-d[max(0,i-3):i].min()>11 and d[i]>d.max()-32]; L=[]; last=-99
    for i in cut:
        if i-last<10: continue
        last=i; j=next((c for c in cut if c-i>=max(12,lo*100)),len(d)); s=x[max(0,(i-1)*n):min(len(x),int(min(j,i+hi*100)*n))].copy()
        if len(s)<lo*SR*.6: continue
        f=min(len(s)//3,2400); s[-f:]*=np.linspace(1,0,f)**1.5; L.append(norm(s))
    return L or [norm(trim(x))]
esc=lambda *n:[load(f'src/esc/{k}.wav') for k in n]; cat=json.load(open('src/esc_pick.json')); of=lambda c:[load('src/esc/'+f) for k,f,_,_ in cat if k==c]
ken=lambda k:[norm(trim(load(f))) for f in sorted(glob.glob(f'{K}/{k}_*.ogg'))]; cc=lambda *k:[norm(trim(load(f))) for q in k for f in sorted(glob.glob(f'{C}/{q}_*.ogg'))]
B=dict(rivet=ken('impactMetal_light')+ken('impactTin_medium')+cc('tools')+[q for x in of('can_opening') for q in frag(x,.05,.3)], tear=[q for x in of('can_opening') for q in frag(x,.2,1.4)], plate=ken('impactPlate_medium')+ken('impactPlate_light')+ken('impactMetal_medium')+cc('metal'), heavy=ken('impactPlate_heavy')+ken('impactMetal_heavy')+cc('slam'), earth=ken('impactMining')+ken('impactSoft_heavy')+ken('impactPunch_heavy'), soft=ken('impactSoft_medium')+ken('impactPlank_medium')+ken('impactWood_medium'), glass=[q for x in of('glass_breaking') for q in frag(x,.2,1.8)], creak=[q for x in of('door_wood_creaks') for q in frag(x,.5,2.5)], boom=[norm(trim(x)) for x in of('fireworks')], thunder=[norm(x) for x in esc('4-161519-A-19','3-144891-B-19')])
print({k:len(v) for k,v in B.items()})
log=json.load(open(D+'/log.json')); FR=log['fr']; T0=FR[0]['t']; DUR=len(FR)/FPS+2.2; N=int(DUR*SR); L=np.zeros(N,np.float32); R=L.copy(); LOW=L.copy(); BL=L.copy(); BR=L.copy(); GL=L.copy(); GR=L.copy(); BUS=['det']; vt=lambda t:float(np.interp(t,[f['t'] for f in FR],[i/FPS for i in range(len(FR))]))
def rate(x,p): 
    n=int(len(x)/p); return np.interp(np.arange(n)*p,np.arange(len(x)),x).astype(np.float32)
def lp(x,f,o=2): return sosfilt(butter(o,min(f,SR*.45),'low',fs=SR,output='sos'),x).astype(np.float32)
def hp(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x).astype(np.float32)
def play(x,t,g,p=1,pan=0,dist=20,low=0,a=.002,travel=True):
    if g<.0015: return
    y=rate(x,p); n=int(a*SR); y[:n]*=np.linspace(0,1,n); 
    if dist>40: y=lp(y,max(1400,16000*(40/dist)**.6),1)
    big=BUS[0]=='big'; g=g*min(1.3,(22/max(9,dist))**(.32 if big else .7)); i=int((t+min(.28,dist/343))*SR); 
    if i>=N: return
    e=min(N,i+len(y)); y=y[:e-i]*g; l,r=np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4); A,Z=(GL,GR) if big else (L,R); A[i:e]+=y*l*1.2; Z[i:e]+=y*r*1.2
    if low: LOW[i:e]+=y*low
pick=lambda k:B[k][rng.integers(len(B[k]))]; u=lambda a,b:float(rng.uniform(a,b))
def far(f,p=None): q=p or f['pos']; return float(np.linalg.norm(np.array(q)-np.array(f['cam'])))
def loop(x,n,p,seed=0):
    """an endless bed out of a short recording, joined by long crossfades, following a pitch curve"""
    f=int(.5*SR); y=x.copy(); body=y[:-f]; body[:f]=body[:f]*np.sqrt(np.linspace(0,1,f))+y[-f:]*np.sqrt(np.linspace(1,0,f)); ph=(np.cumsum(p)+seed*7919)%len(body); return np.interp(ph,np.arange(len(body)),body).astype(np.float32)
def curve(v,sm=.12): 
    c=np.interp(np.arange(N)/SR,np.arange(len(v))/FPS,v); k=int(sm*SR); return nd.uniform_filter1d(c,k).astype(np.float32) if k>1 else c
hit=next((e[0] for e in log['ev'] if e[1]=='claim' and 0),None); first=next((i for i,f in enumerate(FR) if (f['first'] or -1)>=0),len(FR)); fail=next((i for i in range(1,len(FR)) if FR[i]['pop']-FR[i-1]['pop']>15),60); print('fail at',fail/FPS,'ground at',first/FPS)
dist=np.array([far(f) for f in FR]); near=np.minimum(1,(30/np.maximum(26,dist))**.5); spd=np.array([f['spd'] for f in FR]); live=np.array([1. if i<first else max(0,1-(i-first)/(FPS*.7)) for i in range(len(FR))]); dop=1+np.clip(-np.gradient(dist)*FPS/343,-.35,.45)*.8; dop=np.convolve(np.pad(dop,6,'edge'),np.ones(13)/13,'valid')
cutj=np.r_[0,np.abs(np.diff(dist))>14]; 
# engines, wind
eng=esc('5-215445-A-47','5-215449-A-47'); sag=np.array([1 if i<fail else 1-.18*min(1,(i-fail)/(FPS*2.5)) for i in range(len(FR))])
for k,x in enumerate(eng): BL+=(y:=hp(loop(hp(norm(x),90),N,curve(dop*sag*(1.12 if k else .86)),k),70)*curve(near*live*(.20 if k else .24)))*(1.1 if k else .8); BR+=y*(.8 if k else 1.1)
w1,w2=esc('3-117504-A-16','1-29532-A-16'); rough=np.array([0 if i<fail else min(1,(i-fail)/10) for i in range(len(FR))]); y=loop(hp(norm(w1),110),N,curve(.8+spd/160))*curve(np.minimum(1.5,spd/85)**1.2*near*live*(.16+.2*rough)); z=loop(hp(norm(w2),180),N,curve(.55+spd/200))*curve(np.minimum(1.5,spd/85)**1.4*near*live*(.02+.13*rough)); BL+=y+z*.9; BR+=np.roll(y,900)+np.roll(z,1300)*.9
# what the physics did, picture by picture
for i in range(1,len(FR)):
    f,q=FR[i],FR[i-1]; t=i/FPS; d=dist[i]; pop=f['pop']-q['pop']; tear=f['tear']-q['tear']; pl=max(0,f['plastic']-q['plastic'])
    for _ in range(min(9,int(np.ceil(pop**.62)))): play(pick('rivet'),t+u(0,1/FPS),u(.05,.16)*min(1.6,.7+pop/60),u(.55,1.25),u(-.7,.7),d)
    for _ in range(min(5,int(np.ceil(tear**.55)))): play(pick('tear'),t+u(0,1/FPS),u(.12,.3),u(.34,.75),u(-.7,.7),d,.25)
    if tear>4 or pop>40: play(pick('plate'),t+u(0,.04),u(.2,.42),u(.45,.85),u(-.5,.5),d,.4)
    if pl and rng.random()<min(.55,(pl/4e5)**.4): play(pick('creak'),t+u(0,.04),u(.10,.24)*min(1.5,.5+pl/6e5),u(.2,.42),u(-.5,.5),d,.5,.03)
    H=sorted(f['hits'],key=lambda h:-h[0]*h[1]**.4)[:6]
    for v,m,x,y_,z_,ty in H: dd=far(f,[x,y_,z_]); k='heavy' if m>60 else 'plate' if rng.random()<.5 else 'soft'; play(pick(k),t+u(0,1/FPS),min(.5,.02*v*(m/12)**.25),u(.6,1.2)*(12/max(6,m))**.08,u(-.8,.8),dd,.2)
# the moments: many recordings on top of each other, a few of them slowed down far for the low end
def slab(t,d,size,dirt=0,glass=0):
    s=size; BUS[0]='big'
    for k in range(int(5*s)): play(pick('heavy'),t+abs(rng.normal(0,.05)),u(.4,.8)*s,u(.4,.8),u(-.6,.6),d,.8)
    for k in range(int(7*s)): play(pick('plate'),t+abs(rng.normal(0,.12)),u(.25,.5)*s,u(.4,.9),u(-.8,.8),d,.3)
    for k in range(int(4*s)): play(pick('tear'),t+abs(rng.normal(0,.2)),u(.3,.5)*s,u(.28,.5),u(-.7,.7),d,.3)
    for k in range(int(6*dirt)): play(pick('earth'),t+abs(rng.normal(0,.09)),u(.4,.8)*dirt,u(.35,.7),u(-.6,.6),d,1)
    for k in range(int(5*glass)): play(pick('glass'),t+abs(rng.normal(.03,.12)),u(.25,.5)*glass,u(.8,1.15),u(-.8,.8),d)
    play(B['thunder'][0],t,.55*s,.62,0,d,1.3,.004); play(pick('boom'),t,.7*s,u(.36,.5),0,d,1.2); BUS[0]='det'
if fail<len(FR): slab(fail/FPS,dist[fail],.62)
if first<len(FR):
    v=max(spd[max(0,first-12):first+1]); slab(first/FPS,dist[first],1.7*min(1.3,v/75),1.4,1.2)
for e in log['ev']:
    if e[1]=='blast': 
        d=far(min(FR,key=lambda f:abs(f['t']-e[0])),e[2:5]); s=min(1.2,e[6]/14); t=vt(e[0]); late=max(0,t-first/FPS); s*=1 if late<.15 else .5*np.exp(-late*.12); BUS[0]='big'
        for p,g in ((.8,.7),(.42,1),(.26,.8)): play(pick('boom'),t+u(0,.02),g*s,p*u(.92,1.08),u(-.3,.3),d,1.3)
        play(B['thunder'][1],t+.03,.8*s,.6,0,d,1.2,.004); BUS[0]='det'
        for k in range(8): play(pick('plate'),t+u(.3,1.8),u(.08,.2),u(.7,1.3),u(-.9,.9),d)
    elif e[1]=='claim' and any(k in e[2].lower() for k in ('engine','wing','tail','cockpit','door','gear')): slab(vt(e[0]),far(min(FR,key=lambda f:abs(f['t']-e[0]))),.3,0,.8 if 'ockpit' in e[2] else 0)
# fire afterwards
fi=np.array([min(1,f['fires']/5) for f in FR]); fi=np.convolve(np.pad(fi,12,'edge'),np.ones(25)/25,'valid'); fx=load(glob.glob('src/lib/sounds/redeclipse*/fire_loop.ogg')[0]); fy=esc('4-182369-A-12')[0]; y=loop(norm(fx),N,curve(fi*0+.9))*curve(fi*near*.35)+loop(norm(fy),N,curve(fi*0+1))*curve(fi*near*.22); BL+=y; BR+=np.roll(y,1100)
# the balance: beds under details under moments, and everything makes room when something big happens
def env(x,a=.4): k=int(a*SR); return np.sqrt(np.maximum(nd.uniform_filter1d(x.astype(np.float64)**2,k),0)+1e-12)
def level(l,r,to,q): e=env((l+r)*.5); g=to/np.percentile(e,q); return l*g,r*g
BL,BR=level(BL,BR,.050,80); L,R=level(L,R,.10,98); GL,GR=level(GL,GR,.34,99.8); e=env((GL+GR)*.5,.06); k=int(.35*SR); e=np.array([1]) if 0 else np.maximum(e,fftconvolve(e,np.exp(-np.linspace(0,4,k))/(k*.245))[:N]); duck=1/(1+(e/.09)**1.3); BL*=duck; BR*=duck; d2=.45+.55*duck; L*=d2; R*=d2; fade=np.interp(np.arange(N)/SR,[0,first/FPS+.9,first/FPS+4,DUR],[1,1,.42,.28]) if first<len(FR) else 1; L*=fade; R*=fade; gt=np.interp(np.arange(N)/SR,[0,first/FPS+.25,first/FPS+1.6,DUR],[1,1,.62,.5]) if first<len(FR) else 1; GL*=gt; GR*=gt; L+=BL+GL; R+=BR+GR
# open air: a dark answer from the hills, made from the tail of the thunder recording
ir=norm(lp(esc('4-161519-A-19')[0][int(1.2*SR):int(3.4*SR)],1800))*np.exp(-np.linspace(0,6,int(2.2*SR))); ir/=np.sqrt((ir**2).sum()); W=fftconvolve((L+R)*.5,ir)[:N]; pre=int(.09*SR); W=np.r_[np.zeros(pre),W[:-pre]]; L+=W*.16; R+=np.roll(W,370)*.16
film=FLAVOR=='film'; lo=lp(LOW,80,4); lo*=(.42 if film else .02)/np.percentile(env(lo,.1),99.7); L+=lo; R+=lo; L=hp(L,26); R=hp(R,26); M=np.stack([L,R],1)
# a limiter, not a clipper: quick to act, slow to let go
p=np.abs(M).max(1); h=int(.004*SR); from_=np.array(p); 
import scipy.ndimage as nd; p=nd.maximum_filter1d(p,2*h+1); g=np.minimum(1,.62/np.maximum(p,1e-6)); g=-nd.maximum_filter1d(-g,h) if 0 else g; G=np.empty_like(g); c=1.; rel=1-np.exp(-1/(.18*SR))
for i,v in enumerate(g): c=v if v<c else c+(v-c)*rel; G[i]=c
G=np.convolve(G,np.ones(h)/h,'same'); M=np.tanh(M*G[:,None]*1.5)/np.tanh(1.5*.75); f=int(.5*SR); M[-f:]*=np.linspace(1,0,f)[:,None]; M*=.93/np.abs(M).max(); sf.write(OUT,M,SR); print('rms dB',round(float(20*np.log10(np.sqrt((M**2).mean()))),1))
