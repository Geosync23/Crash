import numpy as np, soundfile as sf, glob, json, os, sys
from scipy.signal import resample_poly
def load(f):
    x,r=sf.read(f,always_2d=True); x=x.mean(1)
    return x,r
def stat(f):
    x,r=load(f); 
    if len(x)<200 or np.abs(x).max()<1e-4: return None
    n=r//50; e=np.array([np.sqrt(np.mean(x[i:i+n]**2)) for i in range(0,len(x)-n+1,n)] or [np.sqrt(np.mean(x**2))])+1e-9; on=e>e.max()*.02
    S=np.abs(np.fft.rfft(x))**2; fr=np.fft.rfftfreq(len(x),1/r); c=np.cumsum(S)/S.sum()
    d=np.diff(20*np.log10(e)); return dict(f=f,sec=round(len(x)/r,2),used=round(on.sum()/50,2),peak=round(float(np.abs(x).max()),2),rms=round(float(20*np.log10(np.sqrt(np.mean(x**2)))),1),steady=round(float(np.std(20*np.log10(e[on]))),1),low=round(float(np.interp(.1,c,fr))),mid=round(float(np.interp(.5,c,fr))),high=round(float(np.interp(.9,c,fr))),onsets=int((d>12).sum()),clip=int((np.abs(x)>.995).sum()))
if __name__=='__main__':
    P={c[1]:c for c in json.load(open('src/esc_pick.json'))}; R=[]
    for f in glob.glob('src/esc/*'):
        s=stat(f); 
        if s: s['cat']=P[os.path.basename(f)][0]; R.append(s)
    for f in glob.glob('src/lib/sounds/**/kenney_impactsounds/Audio/*',recursive=True)+glob.glob('src/lib/sounds/**/100-CC0-SFX/*',recursive=True)+glob.glob('src/lib/sounds/redeclipse*/*')+glob.glob('src/lib/sounds/sound-cc0/*'):
        try: s=stat(f)
        except Exception as e: continue
        if s: s['cat']='lib/'+os.path.basename(f).rsplit('_',1)[0].rsplit('.',1)[0]; R.append(s)
    json.dump(R,open('survey.json','w'))
    for c in sorted({r['cat'] for r in R if not r['cat'].startswith('lib')}):
        print('==',c)
        for r in sorted((r for r in R if r['cat']==c),key=lambda r:r['steady'])[:7]: print('  ',os.path.basename(r['f']),{k:r[k] for k in ['used','rms','steady','low','mid','high','onsets','clip']})
    import collections; print(collections.Counter(r['cat'] for r in R if r['cat'].startswith('lib')))
