"""The mixing desk the demos share. Everything heard is a recording from pick/ (credits.json). See mix2.py for how it came about."""
import numpy as np, json, glob, os, soundfile as sf, scipy.ndimage as nd
from scipy.signal import resample_poly, butter, sosfilt, fftconvolve
SR=48000; rng=np.random.default_rng(11); u=lambda a,b:float(rng.uniform(a,b))
def load(f):
    x,r=sf.read(f,always_2d=True); x=x.mean(1); x=resample_poly(x,SR//100,r//100) if r!=SR else x; return x.astype(np.float32)
norm=lambda x:x/(np.abs(x).max()+1e-9)
def trim(x,db=-45):
    n=240; e=np.array([np.abs(x[i:i+n]).max() for i in range(0,len(x),n)]); on=np.where(e>e.max()*10**(db/20))[0]; return x[on[0]*n:(on[-1]+1)*n]
def frag(x,lo=.12,hi=1.6):
    n=480; e=np.array([np.sqrt(np.mean(x[i:i+n]**2)) for i in range(0,len(x)-n,n)])+1e-7; d=20*np.log10(e); cut=[i for i in range(3,len(d)) if d[i]-d[max(0,i-3):i].min()>11 and d[i]>d.max()-32]; L=[]; last=-99
    for i in cut:
        if i-last<10: continue
        last=i; j=next((c for c in cut if c-i>=max(12,lo*100)),len(d)); s=x[max(0,(i-1)*n):min(len(x),int(min(j,i+hi*100)*n))].copy()
        if len(s)<lo*SR*.6: continue
        f=min(len(s)//3,2400); s[-f:]*=np.linspace(1,0,f)**1.5; L.append(norm(s))
    return L or [norm(trim(x))]
WHOLE=('crash','blast','rumble','debris','pane','skid','skids','horn','alarm','road','truck','car','roll','scree','trainhorn','wire','grind','splash','cabin','launch'); B={}
for d in sorted(glob.glob('pick/*')):
    k=os.path.basename(d); F=[load(f) for f in sorted(glob.glob(d+'/*.wav'))]; B[k]=[norm(trim(x)) for x in F] if k in WHOLE else [q for x in F for q in frag(x,.1,2.2)]
def ring(x):
    """how much a sound rings like a bell: share of its energy above 350 Hz that sits in a few narrow tones, after the first strike"""
    y=x[int(.02*SR):int(.5*SR)]; 
    if len(y)<2400: y=x
    S=np.abs(np.fft.rfft(y*np.hanning(len(y)),max(len(y),24000)))**2; f=np.fft.rfftfreq(max(len(y),24000),1/SR); S=S*(f>350); T=S.sum()+1e-12; got=0
    for _ in range(4): i=int(np.argmax(S)); w=(f>f[i]*.985)&(f<f[i]*1.015); got+=S[w].sum(); S[w]=0
    return got/T
for k in ('rivet','plate','heavy','soft','body','tear'): n=len(B[k]); B[k]=[x for x in B[k] if ring(x)<.4]; print(k,n,'->',len(B[k]))
pick=lambda k:B[k][rng.integers(len(B[k]))]
lp=lambda x,f,o=2:sosfilt(butter(o,min(f,SR*.45),'low',fs=SR,output='sos'),x).astype(np.float32); hp=lambda x,f,o=2:sosfilt(butter(o,f,'high',fs=SR,output='sos'),x).astype(np.float32)
def rate(x,p): n=int(len(x)/p); return np.interp(np.arange(n)*p,np.arange(len(x)),x).astype(np.float32)
def env(x,a=.4): return np.sqrt(np.maximum(nd.uniform_filter1d(x.astype(np.float64)**2,int(a*SR)),0)+1e-12)
class Mix:
    def __init__(s,dur,fps=24): s.fps=fps; s.deep=.2; s.N=int(dur*SR); s.b={k:[np.zeros(s.N,np.float32),np.zeros(s.N,np.float32)] for k in('bed','det','big')}; s.low=np.zeros(s.N,np.float32)
    def play(s,x,t,g,p=1,pan=0,d=20,low=0,a=.002,bus='det'):
        if g<.0015: return
        y=rate(x,p); n=max(1,int(a*SR)); y[:n]*=np.linspace(0,1,n); 
        if d>45: y=lp(y,max(1500,16000*(45/d)**.6),1)
        g*=min(1.3,(22/max(9,d))**(.4 if bus=='big' else .7)); i=int((t+min(.28,d/343))*SR); 
        if i>=s.N or i<0: return
        e=min(s.N,i+len(y)); y=y[:e-i]*g; l,r=np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4); s.b[bus][0][i:e]+=y*l*1.2; s.b[bus][1][i:e]+=y*r*1.2
        if low: s.low[i:e]+=y*low
    def curve(s,v,sm=.12): return nd.uniform_filter1d(np.interp(np.arange(s.N)/SR,np.arange(len(v))/s.fps,v),max(1,int(sm*SR))).astype(np.float32)
    def loop(s,x,gain,pitch,seed=0,wide=1100):
        x=norm(x); f=min(int(.5*SR),len(x)//3); body=x[:-f].copy(); body[:f]=body[:f]*np.sqrt(np.linspace(0,1,f))+x[-f:]*np.sqrt(np.linspace(1,0,f)); ph=(np.cumsum(s.curve(pitch,.2)*np.ones(s.N))+seed*31*SR/7)%len(body); y=np.interp(ph,np.arange(len(body)),body).astype(np.float32)*s.curve(gain); s.b['bed'][0]+=y; s.b['bed'][1]+=np.roll(y,wide)
    def smash(s,t,d,k=1.,earth=0,glass=.6,fire=0,dry=1.):
        """a full-bodied crash of size k: a crack, a second or two of folding metal, a tail"""
        P=lambda x,tt,g,p=1,pan=0,low=0,a=.002:s.play(x,tt,g*k,p,pan,d,low,a,'big'); deep=min(1,.55+.25*k); n=int(3+9*min(1.6,k))
        for i in range(1+int(k>.5)+int(k>1)): P(pick('crash'),t+u(0,.012),u(.8,1),u(.85,1.15)/deep**.3,(-.7,.7,0)[i],.2,.0005)
        if glass: P(pick('pane'),t+u(.01,.08),.5*glass,u(.8,1.1),u(-.6,.6))
        for i in range(n): P(pick('body'),t+.012+i*.055*u(.6,1.4)*(1/dry)**.0,u(.7,1)*np.exp(-i*.12*dry),u(.5,.85)*deep**.4,(-1)**i*u(.2,.9),.45)
        for i in range(int(3*k/dry)): P(pick('crash'),t+.06+i*.24*u(.7,1.3),u(.5,.75)*np.exp(-i*.25),u(.5,.75),(-1)**i*u(.2,.8),.6,.008)
        for i in range(int(8*earth)): P(pick('earth'),t+i*.08*u(.5,1.5),u(.6,.95)*np.exp(-i*.12),u(.4,.75),u(-.6,.6),1)
        P(pick('blast'),t,.45+.3*fire,u(.45,.65),0,.8); 
        if k>.8*dry or fire: P(pick('rumble'),t+.05,.5+.4*fire,u(.55,.8),u(-.5,.5),.8,.02)
        for i in range(int(5*k)): P(pick('debris'),t+.3+i*.33*u(.7,1.3),u(.16,.36)*np.exp(-i*.16),u(.7,1.1),(-1)**i*u(.3,1),0,.01)
    def out(s,name,tt,want=(-9,-6,-6,-7,-8.5,-10.5,-11,-15),lv=(.05,.10,.34),fades=None,dip=True,span=1.6):
        EDGE=[20,60,120,250,500,1000,2000,5000,12000]; N=s.N; t=np.arange(N)/SR; GL,GR=s.b['big']; m=((GL+GR)*.5)[int(tt*SR):int((tt+span)*SR)]; S=np.abs(np.fft.rfft(m*np.hanning(len(m))))**2; f=np.fft.rfftfreq(len(m),1/SR); T=S.sum(); have=[10*np.log10(S[(f>=p)&(f<q)].sum()/T+1e-9) for p,q in zip(EDGE,EDGE[1:])]; g=np.clip(np.array(want)-have,-10,10); c=np.sqrt(np.array(EDGE[:-1])*np.array(EDGE[1:])); n=8192; h=np.roll(np.fft.irfft(10**(np.interp(np.log(np.maximum(np.fft.rfftfreq(n,1/SR),15)),np.log(c),g)/20)),n//2)*np.hanning(n); w=lambda x:fftconvolve(x,h)[n//2:n//2+N]; GL,GR=w(GL),w(GR); print('tone',np.round(g,1))
        def fat(x): y=lp(x,420); pk=np.percentile(np.abs(x),99.8); y=np.tanh(y/(np.percentile(np.abs(y),99.8)+1e-9)*2.6); return x+hp(lp(y,1500),110)*.16*pk
        GL,GR=fat(GL),fat(GR)
        def level(l,r,to,q,a=.4): k=to/max(1e-6,np.percentile(env((l+r)*.5,a),q)); return l*k,r*k
        BL,BR=level(*s.b['bed'],lv[0],80); L,R=level(*s.b['det'],lv[1],98); GL,GR=level(GL,GR,lv[2],99.8)
        if fades is not None: q=np.interp(t,*fades); GL,GR=GL*q,GR*q; s.low*=q.astype(np.float32)
        e=env((GL+GR)*.5,.06); k=int(.35*SR); e=np.maximum(e,fftconvolve(e,np.exp(-np.linspace(0,4,k))/(k*.245))[:N])
        if dip: q=np.interp(t,[0,tt-.34,tt-.1,tt-.005,tt+.05,N/SR],[1,1,.3,.25,1,1]); BL,BR,L,R=(x*q for x in(BL,BR,L,R))
        duck=1/(1+(e/.09)**1.3); d2=.5+.5*duck; L=L*d2+BL*(.35+.65*duck)+GL; R=R*d2+BR*(.35+.65*duck)+GR
        if os.environ.get('DBG'):
            q=lambda x:' '.join(str(int(round(-20*np.log10(np.sqrt(np.mean(x[i:i+SR//2]**2))+1e-6)))) for i in range(0,N-SR//2,SR//2)); print('bed',q(BL)); print('det',q(L-BL*(.35+.65*duck)-GL)); print('big',q(GL)); print('sum',q(L)); print('low',q(s.low*.24/np.percentile(env(lp(s.low,80,4),.1),99.7)))
        ir=B['rumble'][1][int(1.2*SR):int(3.4*SR)]; ir=norm(lp(ir,1900))*np.exp(-np.linspace(0,6,len(ir))); ir/=np.sqrt((ir**2).sum()); W=fftconvolve((L+R)*.5,ir)[:N]; W=np.r_[np.zeros(int(.08*SR)),W][:N]; L+=W*.15; R+=np.roll(W,370)*.15
        lo=lp(s.low,80,4); lo*=s.deep/np.percentile(env(lo,.1),99.7); M=np.stack([hp(L+lo,26),hp(R+lo,26)],1); p=np.abs(M).max(1); H=int(.004*SR); p=nd.maximum_filter1d(p,2*H+1); g=np.minimum(1,.62/np.maximum(p,1e-6)); G=np.empty_like(g); c=1.; rel=1-np.exp(-1/(.18*SR))
        for i,v in enumerate(g): c=v if v<c else c+(v-c)*rel; G[i]=c
        G=np.convolve(G,np.ones(H)/H,'same'); M=np.tanh(M*G[:,None]*1.5)/np.tanh(1.1); f=int(.6*SR); M[-f:]*=np.linspace(1,0,f)[:,None]; M*=.93/np.abs(M).max(); sf.write(name,M,SR)
