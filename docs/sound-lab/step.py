import soundfile as sf,sys,numpy as np
for f in sys.argv[1:]:
    x,r=sf.read(f); x=x.mean(1); n=int(.1*r); e=20*np.log10([np.sqrt(np.mean(x[i:i+n]**2))+1e-6 for i in range(0,len(x)-n,n)]); print(f,' '.join(str(int(round(-v))) for v in e))
