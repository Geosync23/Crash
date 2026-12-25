import json,os,shutil,numpy as np,soundfile as sf; from scipy.signal import butter,sosfilt,resample_poly
info=json.load(open('fsd/FSD50K.metadata/eval_clips_info_FSD50K.json')); SR=48000
P=dict(crash=['136629','78484','78483','83507','208656'],body=['78484','83507','185838','185842','322859','219303','403539','209801','254981','232895','322862'],blast=['414515','21410','167242','117616','195181','249298','347647'],rumble=['397952','347855','347854','347853','434155'],debris=['208656','164747','368258','78484','144184'],pane=['155620','112213','336425','343756'],earth=['164747','344153','369981','344438','97605'],tear=['78484','125550','209411','144184','348326','368258'],glass=['209996','141563','427788','404923','407431','343756'],creak=['235620','232897','395626','368094'],rivet=['78484','136629','164747','83507','254982','364682'],plate=['254982','254981','322859','322862','403546','383828','235615','185842'],heavy=['433591','433585','383835','208695','361823','83507','35115','62628','78484','345066'],soft=['344153','369988','433587','208695','345066','54085'])
CUT=dict(crash=4,blast=4.5,rumble=11,debris=4,pane=2.6); HP=dict(blast=26,rumble=24,crash=38,earth=32); shutil.rmtree('pick',ignore_errors=True); cred={}
for fam,L in P.items():
    os.makedirs(f'pick/{fam}')
    for k in L:
        assert 'zero' in info[k]['license'],k
        f=f'fsd/wav/{k}.wav'
        if not os.path.exists(f): print('missing',k); continue
        x,r=sf.read(f,always_2d=True); x=x.mean(1); x=resample_poly(x,SR//100,r//100) if r!=SR else x; x=sosfilt(butter(3,HP.get(fam,60),'high',fs=SR,output='sos'),x)
        if fam in CUT:
            n=480; e=np.array([np.sqrt(np.mean(x[i:i+n]**2)) for i in range(0,len(x)-n,n)]); w=int(CUT[fam]*100*(.5 if fam=='rumble' else .35)); s=np.convolve(e**2,np.ones(w),'valid') if len(e)>w else np.array([1]); i=int(np.argmax(s)); j=i+int(np.argmax(e[i:i+w])); 
            if fam!='debris':
                while j>0 and e[j]>e[i:i+w].max()*.12 and j>i-40: j-=1
            else: j=i
            x=x[max(0,j*n):int(j*n+CUT[fam]*SR)].copy(); q=min(len(x)//4,int(.8*SR)); x[-q:]*=np.linspace(1,0,q)**1.4
        sf.write(f'pick/{fam}/{k}.wav',x/np.abs(x).max()*.9,SR); cred[k]=dict(title=info[k]['title'],by=info[k]['uploader'],licence='CC0',src=f'freesound.org/s/{k}, by way of FSD50K')
json.dump(cred,open('credits.json','w'),indent=1); print({f:len(os.listdir('pick/'+f)) for f in P})
# ---- the road and the rails
Q=dict(skid=['178889'],skids=['233558','233557'],horn=['399828','235363','87275'],alarm=['54086'],road=['84909'],truck=['333917'],car=['432654'],roll=['396982'],scree=['95067','382586'],trainhorn=['91559'],wire=['395626'],splash=['316744','378262','364701','269271','148317'],cabin=['325844'],launch=['249298'],grind=['164747','368258','348326'])
for fam,L in Q.items():
    os.makedirs(f'pick/{fam}',exist_ok=True)
    for k in L:
        assert 'zero' in info[k]['license'],k; x,r=sf.read(f'fsd/wav/{k}.wav',always_2d=True); x=x.mean(1); x=resample_poly(x,SR//100,r//100) if r!=SR else x; x=sosfilt(butter(3,70 if fam in('road','truck','roll','car') else 140,'high',fs=SR,output='sos'),x)
        n=2400; e=np.array([np.sqrt(np.mean(x[i:i+n]**2)) for i in range(0,len(x)-n,n)]); on=np.where(e>e.max()*.10)[0]; x=x[on[0]*n:(on[-1]+1)*n]; sf.write(f'pick/{fam}/{k}.wav',x/np.abs(x).max()*.9,SR); cred[k]=dict(title=info[k]['title'],by=info[k]['uploader'],licence='CC0',src=f'freesound.org/s/{k}, by way of FSD50K')
esc={os.path.basename(f):(t,u) for c,f,t,u in json.load(open('src/esc_pick.json')) if c=='car_horn'}
for f,(t,u) in esc.items():
    x,r=sf.read('src/esc/'+f,always_2d=True); x=x.mean(1); x=resample_poly(x,SR//100,r//100); n=2400; e=np.array([np.sqrt(np.mean(x[i:i+n]**2)) for i in range(0,len(x)-n,n)]); on=np.where(e>e.max()*.12)[0]; x=x[on[0]*n:(on[-1]+1)*n]
    if len(x)>.25*SR and np.mean(np.abs(x)>.99)<.02: sf.write(f'pick/horn/esc-{f}',x/np.abs(x).max()*.9,SR); cred['esc-'+f]=dict(title=t,licence='CC0',src=u)
json.dump(cred,open('credits.json','w'),indent=1); print(len(cred),'credited')
