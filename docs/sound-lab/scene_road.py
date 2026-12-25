from snd import *
log=json.load(open('cap_road/log.json')); FR=log['fr']; n=len(FR); M=Mix(n/24+.4); T0=FR[0]['t']; cam=np.array([f['cam'] for f in FR]); at=lambda t:min(n-1,max(0,int((t-T0)*24)))
# the road itself: how loud each of the nearest vehicles is, cars and trucks apart
A=np.zeros(n); Tq=np.zeros(n); pv=np.zeros(n)
for i,f in enumerate(FR):
    for d,v,m,_ in f['near']: g=min(1,v/24)**1.2*min(1,(9/max(6,d)))**.9; (Tq if m>4500 else A)[i]+=g; pv[i]=max(pv[i],v)
A,Tq=np.minimum(1.6,A),np.minimum(1.4,Tq); M.loop(B['road'][0],.55*A**.8,.7+.35*np.minimum(1,pv/24)); M.loop(B['car'][0],.16*A,.6+.35*np.minimum(1,pv/24),2); M.loop(B['truck'][0],.5*Tq+.05,.75+.35*np.minimum(1,pv/24),1)
sk=np.array([f['sk'] for f in FR]); s=np.clip(sk/2.2,0,1); M.loop(B['skid'][0],.55*s**1.2,.92+.12*np.sin(np.arange(n)/9.),1); M.loop(B['skid'][0],.35*np.clip(s-.35,0,1),1.17+.08*np.sin(np.arange(n)/13.),4)
for i in range(6,n):
    if sk[i]-sk[i-5]>.55 and rng.random()<.4: M.play(pick('skids'),i/24,.3,u(.8,1.15),u(-.7,.7),14,0,.01)
H=[e for e in log['ev'] if e[1]=='hit']; big=max(H,key=lambda e:e[5]); lastbig=-9; hits=[]
for e in sorted(H,key=lambda e:e[0]):
    t=e[0]-T0; d=float(np.linalg.norm(np.array(e[2:5])-cam[at(e[0])])); E=e[5]; k=float(np.clip((E/3e6)**.5,.1,1.9)); pan=u(-.7,.7)
    if k>.4 and t-lastbig>.34: M.smash(t,d,k*(1 if d<70 else .8),0,min(1,k),0,2.4 if k<1.4 else 1.3); lastbig=t; hits.append((t+min(.28,d/343),k))
    else:
        for _ in range(2): M.play(pick('plate'),t+u(0,.03),.55+.9*k,u(.6,1),pan,d,.2)
        M.play(pick('body'),t,.7+k,u(.6,.95),pan,d,.3); M.play(pick('soft'),t,.4*k,u(.6,.9),pan,d,.2)
    for _ in range(int(3+6*k)): M.play(pick('rivet'),t+abs(rng.normal(.12,.2)),u(.05,.14),u(.7,1.3),pan+u(-.3,.3),d)
    for _ in range(int(2.5*k)): M.play(pick('tear'),t+abs(rng.normal(.05,.15)),u(.15,.35)*k,u(.4,.8),pan,d,.2)
for e in log['ev']:
    if e[1]=='glass':
        h=min(H,key=lambda q:abs(q[0]-e[0])); d=float(np.linalg.norm(np.array(h[2:5])-cam[at(e[0])]))
        for _ in range(min(4,e[2])): M.play(pick('glass'),e[0]-T0+u(0,.08),u(.25,.45),u(.9,1.2),u(-.8,.8),d)
# people: horns once it goes wrong, one alarm that will not stop
b0=H[0][0]-T0; t=b0-.7
while t<n/24-1.2: M.play(pick('horn')[:int(u(.5,1.5)*SR)],t,u(.10,.28),u(.86,1.12),u(-.9,.9),u(14,60),0,.012); t+=u(.45,1.5)
tb=big[0]-T0; al=np.zeros(n); al[int((tb+2.2)*24):]=.16; M.loop(B['alarm'][0],al,al*0+1,0)
fi=np.array([min(1,f['fires']) for f in FR]); fy=load('src/esc/4-182369-A-12.wav'); M.loop(fy,fi*.25,fi*0+1)
T=np.arange(0,n/24+.4,.01); q=np.full(len(T),.2)
for t,k in hits: a=T-t; q=np.maximum(q*np.where((a>-.09)&(a<0),.45,1),np.where(a>=-.004,(min(1.25,.45+.42*k))*np.exp(-np.maximum(0,a-.10)/(.16+.16*k)),0))
M.deep=.15; M.out('road.wav',tb,lv=(.055,.085,.30),fades=(T,q),dip=False,span=1.4); open('/tmp/tt_road','w').write(str(tb)); print('biggest at',round(tb,2),'hits',len(H))
