import json,csv,re,os,sys,numpy as np; from concurrent.futures import ProcessPoolExecutor; from survey import stat
info=json.load(open('fsd/FSD50K.metadata/eval_clips_info_FSD50K.json')); g={r['fname']:set(r['labels'].split(',')) for r in csv.DictReader(open('fsd/FSD50K.ground_truth/eval.csv'))}
def one(k):
    try: s=stat(f'fsd/wav/{k}.wav')
    except Exception: return None
    return s and dict(s,k=k,t=info[k]['title'],d=info[k]['description'].replace('\n',' ')[:110],u=info[k]['uploader'],l=sorted(g.get(k,[])))
if __name__=='__main__':
    K=[f[:-4] for f in os.listdir('fsd/wav')]
    with ProcessPoolExecutor(4) as p: R=[r for r in p.map(one,K,chunksize=20) if r]
    json.dump(R,open('fsd/stats.json','w'),default=float); print(len(R))
    bad=re.compile(r'synth|electronic|drum|loop|music|8.?bit|laser|retro|sfxr|guitar|voice|mouth|fart|generated|compilation|bird|toilet|cat\b|dog\b|cough|keyboard|zipper',re.I)
    def show(n,lab,f,key,m=16):
        L=[r for r in R if (set(r['l'])&set(lab)) and f(r) and not bad.search(r['t']+' '+r['d'])]; L.sort(key=key); print('\n==',n,len(L)); 
        for r in L[:m]: print(r['k'],'|',r['t'][:38],'|',r['used'],'s mid',r['mid'],'lo',r['low'],'on',r['onsets'],'clip',r['clip'],'|',r['d'][:80])
    show('explosion',['Explosion','Boom'],lambda r:r['used']>1,lambda r:r['mid'],26)
    show('thunder',['Thunder'],lambda r:r['used']>3 and r['peak']>.3,lambda r:r['mid'],10)
    show('slam/thump',['Slam','Thump_and_thud'],lambda r:r['mid']<500 and r['peak']>.4,lambda r:-r['rms'],20)
    show('crush/shatter',['Crushing','Shatter','Crack'],lambda r:r['used']>.6,lambda r:-r['used'],26)
    show('squeak/screech',['Squeak','Screech'],lambda r:r['used']>1.2,lambda r:r['mid'],18)
    show('metal tools',['Hammer','Tools','Mechanisms','Dishes_and_pots_and_pans'],lambda r:re.search('metal|steel|iron|sheet|scrap|pipe',(r['t']+r['d']).lower()),lambda r:r['mid'],22)
    L=[r for r in R if re.search(r'crash|metal|scrap|steel|iron|dumpster|container|barrel|sheet|debris|rubble|collaps|wreck',(r['t']+' '+r['d']).lower()) and not bad.search(r['t']+r['d'])]; print('\n== words',len(L)); 
    for r in sorted(L,key=lambda r:r['mid'])[:60]: print(r['k'],'|',r['t'][:36],'|',r['used'],r['mid'],r['onsets'],r['clip'],'|',r['d'][:70])
