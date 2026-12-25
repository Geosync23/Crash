import soundfile as sf,numpy as np,sys
B=[(20,60),(60,120),(120,250),(250,500),(500,1000),(1000,2000),(2000,5000),(5000,12000)]
for n,t in zip(sys.argv[1::2],map(float,sys.argv[2::2])):
    x,r=sf.read(n); m=x.mean(1); k=slice(int(t*r),int((t+.55)*r)); y=m[k]; s=np.abs(np.fft.rfft(y*np.hanning(len(y))))**2; f=np.fft.rfftfreq(len(y),1/r); T=s.sum(); S=(x[k,0]-x[k,1])/2; e=lambda a,z:20*np.log10(np.sqrt((m[int((t+a)*r):int((t+z)*r)]**2).mean())+1e-9); print(n,'bands',[round(float(10*np.log10(s[(f>=p)&(f<q)].sum()/T)),1) for p,q in B],'side',round(float(10*np.log10((S**2).mean()/(y**2).mean())),1),'step',round(float(e(0,.25)-e(-.3,-.03)),1),'decay',[round(float(e(i*.4,i*.4+.4)-e(0,.3)),1) for i in range(8)])
