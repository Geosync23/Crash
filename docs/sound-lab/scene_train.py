from snd import *
log=json.load(open('cap_train/log.json')); FR=log['fr'][:24*15]; n=len(FR); M=Mix(n/24+.4); T0=FR[0]['t']; c=np.array([[q['p'] for q in f['cars']] for f in FR]); cam=np.array([f['cam'] for f in FR]); D=np.linalg.norm(c-cam[:,None],axis=2); dn=D.min(1); v=np.array([f['v'] for f in FR]); sp=np.array([[q['v'] for q in f['cars']] for f in FR]); off=np.array([[q['off']/2 for q in f['cars']] for f in FR]); near=np.minimum(1,(24/np.maximum(14,dn))**.55); hit=next(i for i,f in enumerate(FR) if f['first'] and f['first']>=0 and f['t']>=f['first']); print('derails at',hit/24)
v0=v[:24].mean(); on=((1-off)*sp).mean(1)/v0; drag=(off*sp).sum(1)/v0/5; w=np.minimum(1,(30/np.maximum(16,D))**.6)
M.loop(B['roll'][0],near*on*.55,.55+.5*v/v0); M.loop(B['roll'][0],near*on*.22,(.55+.5*v/v0)*.62,3)      # wheels on rails, and again an octave lower
sc=np.zeros(n); sc[hit-26:hit]=np.linspace(0,.5,26); sc[hit:]=.7*np.clip(drag[hit:]*3,0,1); M.loop(B['scree'][0],near*sc*.5,.8+.3*v/v0); M.loop(B['scree'][1],near*sc*.4,.7+.35*v/v0,2)   # flanges, brakes
M.play(B['trainhorn'][0][:int(3.2*SR)]*np.r_[np.ones(int(2.7*SR)),np.linspace(1,0,int(.5*SR))],hit/24-2.4,.5,1,-.2,float(dn[hit-50]),0,.05)      # the driver has seen it
g=np.clip(drag*2.2,0,1); M.loop(B['grind'][0],near*g*.6,.45+.5*v/v0,1); M.loop(B['grind'][1],near*g*.5,.4+.5*v/v0,2); M.loop(B['grind'][2],near*g*.45,.35+.4*v/v0,4)     # carriages on ballast: stones, scraping
M.loop(B['wire'][0],near*np.clip(np.gradient(g)*20+g*.25,0,.5),.5+.4*v/v0,5)                                                                                               # singing rails
k5=np.array([(f['shake']) for f in FR]); was=[0]*5; gl=0
for i in range(1,n):
    t=i/24; f,q=FR[i],FR[i-1]
    for j,(a,b) in enumerate(zip(f['cars'],q['cars'])):
        d=float(D[i,j]); pop=a['pop']-b['pop']; tear=a['tear']-b['tear']; pl=max(0,a['pl']-b['pl']); pan=(j-2)*.3+u(-.3,.3)
        for _ in range(min(6,int(np.ceil(pop**.6))) if pop>0 else 0): M.play(pick('rivet'),t+u(0,.04),u(.07,.2),u(.5,1.1),pan,d)
        for _ in range(min(5,int(np.ceil(tear**.6))) if tear>0 else 0): M.play(pick('tear'),t+u(0,.04),u(.15,.35),u(.35,.75),pan,d,.2)
        if pl and rng.random()<min(.5,(pl/3e5)**.4): M.play(pick('creak'),t+u(0,.04),u(.12,.28),u(.2,.42),pan,d,.4,.03)
        if a['off']>was[j]: M.smash(t,d,.55 if was[j] else .75,.6,.2); was[j]=a['off']                                           # another bogie leaves the rails
        elif a['dv']>.75 and rng.random()<.35: M.play(pick('body'),t,u(.3,.55),u(.4,.65),pan,d,.6,bus='big'); M.play(pick('heavy'),t,u(.3,.5),u(.4,.7),pan,d,.6,bus='big')
        if off[i,j]>0 and sp[i,j]>3 and rng.random()<.10*sp[i,j]/v0*2: M.play(pick('earth'),t,u(.2,.45),u(.4,.75),pan,d,.6)                 # sleepers under a floor
    if f['glass']>gl:
        for _ in range(min(3,f['glass']-gl)): M.play(pick('glass'),t+u(0,.04),u(.2,.4),u(.85,1.15),u(-.8,.8),float(dn[i]))
        gl=f['glass']
M.smash(hit/24,min(26,float(dn[hit])),1.15,1,.7)                                                                                       # the front car goes over
stop=next(i for i in range(hit,n) if v[i]<1.5); 
for s in range(9): M.play(pick(('creak','creak','debris','rivet')[s%4]),stop/24+.5+s*.38+u(0,.3),u(.1,.22),u(.25,.5),u(-.7,.7),12,.2,.02)       # it settles
M.out('train.wav',hit/24+.02,lv=(.07,.10,.36),fades=([0,hit/24+.9,hit/24+2.2,hit/24+4.6,n/24],[1,1,.5,.42,.3])); open('/tmp/tt_train','w').write(str(hit/24))
