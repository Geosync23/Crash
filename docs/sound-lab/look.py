import soundfile as sf,numpy as np,sys,matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as p
F=sys.argv[2:]; f,a=p.subplots(len(F)*2,1,figsize=(13,4.4*len(F)),gridspec_kw={'height_ratios':[1,2]*len(F)})
for i,n in enumerate(F):
    x,r=sf.read(n); m=x.mean(1); a[2*i].plot(np.arange(len(m))/r,m,lw=.3); a[2*i].set_xlim(0,len(m)/r); a[2*i].set_title(n); a[2*i+1].specgram(m,NFFT=4096,Fs=r,noverlap=3072,vmin=-130,vmax=-30); a[2*i+1].set_yscale('symlog',linthresh=100); a[2*i+1].set_ylim(20,18000)
    e=[20*np.log10(np.sqrt((m[int(t*r):int((t+.5)*r)]**2).mean())+1e-6) for t in np.arange(0,len(m)/r-.5,.5)]; print(n,[round(v) for v in e])
p.tight_layout(); p.savefig(sys.argv[1],dpi=70)
