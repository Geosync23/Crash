"""One small file with every recording the live engine uses: [u32 length of index][index as JSON][mp3, mp3, ...]. python3 pack.py out.bin"""
import sys,json,struct,subprocess,numpy as np,soundfile as sf,io; from concurrent.futures import ThreadPoolExecutor
from snd import B,SR,load,norm,trim,hp,glob
OUT=sys.argv[1]; J=[]
def best(L,n,lo,hi):
    """varied, not too long, clear attack"""
    L=[x for x in L if len(x)>lo*SR]; L.sort(key=lambda x:-float(np.sqrt((x[:int(.25*SR)]**2).mean()))); return [cut(x,hi) for x in L[:n]]
def cut(x,s):
    x=x[:int(s*SR)].copy(); f=min(len(x)//3,int(.5*SR)); x[-f:]*=np.linspace(1,0,f)**1.5; return norm(x)
for k,n,lo,hi in (('crash',5,.3,2.6),('pane',4,.3,1.8),('body',16,.12,1.2),('blast',6,.5,3.2),('rumble',3,3,8),('debris',5,1,3),('earth',12,.12,1),('tear',14,.12,1),('glass',10,.12,1.2),('creak',8,.3,1.8),('rivet',12,.03,.4),('plate',10,.05,.8),('heavy',8,.05,1),('soft',6,.05,.6),('horn',9,.25,1.4),('skids',2,.2,1.2),('splash',5,.5,2.6),('launch',1,1,2.4)):
    for x in best(B[k],n,lo,hi): J.append((k,x,0))
def loop(k,x,s):
    x=norm(x)[:int(s*SR)]; f=min(int(.6*SR),len(x)//4); y=x[:-f].copy(); y[:f]=y[:f]*np.sqrt(np.linspace(0,1,f))+x[-f:]*np.sqrt(np.linspace(1,0,f)); m=int(.12*SR); J.append((k,norm(np.r_[y[-m:],y,y[:m]]),len(y)/SR))
esc=lambda n:hp(load(f'src/esc/{n}.wav'),90)
for k,x,s in (('road',B['road'][0],9),('truck',B['truck'][0],8),('car',B['car'][0],7),('roll',B['roll'][0],8),('scree0',B['scree'][0],7),('scree1',B['scree'][1],6),('grind0',B['grind'][0],7),('grind1',B['grind'][1],3.8),('grind2',B['grind'][2],6),('wire',B['wire'][0],6),('skid',B['skid'][0],6),('alarm',B['alarm'][0],4.4),('fire',load('src/esc/4-182369-A-12.wav'),5),('burn',load(glob.glob('src/lib/sounds/redeclipse*/fire_loop.ogg')[0]),6),('eng0',esc('5-215445-A-47'),5),('eng1',esc('5-215449-A-47'),5),('wind0',esc('3-117504-A-16'),5),('wind1',esc('1-29532-A-16'),5),('rotor',esc('1-172649-B-40'),5),('rotorin',esc('5-177957-E-40'),5),('cabin',B['cabin'][0],7),('siren0',esc('2-70936-A-42'),5),('siren1',esc('2-70939-A-42'),5)): loop(k,x,s)
J.append(('trainhorn',cut(B['trainhorn'][0],3.4),0))
def enc(q):
    b=io.BytesIO(); sf.write(b,q[1]*.9,SR,format='WAV'); return subprocess.run(['ffmpeg','-loglevel','error','-f','wav','-i','-','-c:a','libmp3lame','-b:a','72k','-ac','1','-f','mp3','-'],input=b.getvalue(),capture_output=True).stdout
with ThreadPoolExecutor(4) as p: D=list(p.map(enc,J))
I=[]; o=0
for (k,x,l),d in zip(J,D): I.append([k,o,len(d),round(l,4)]); o+=len(d)
h=json.dumps(I,separators=(',',':')).encode(); open(OUT,'wb').write(struct.pack('<I',len(h))+h+b''.join(D)); print(len(J),'clips',round(sum(len(q[1]) for q in J)/SR),'s',round((o+len(h))/1e6,2),'MB')
