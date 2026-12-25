import sys; sys.argv=['x','cap_jet','/tmp/x.wav','raw']
src=open('mix.py').read().split("log=json.load(open(D")[0]; exec(src)
from PIL import Image,ImageDraw,ImageFont; import subprocess,os
F=ImageFont.truetype(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)[0],38); f2=ImageFont.truetype(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)[0],21); r=lambda x,p: np.interp(np.arange(int(len(x)/p))*p,np.arange(len(x)),x).astype(np.float32); lowp=lambda x,f: sosfilt(butter(3,f,'low',fs=SR,output='sos'),x)
def seq(items,gap=.12,dur=4.2):
    y=np.zeros(int(dur*SR)); t=0.
    for x in items:
        i=int(t*SR); 
        if i>=len(y)-2000: break
        e=min(len(y),i+len(x)); y[i:e]+=x[:e-i]; t+=len(x)/SR*.75+gap
    k=int(.15*SR); y[-k:]*=np.linspace(1,0,k); return y/np.abs(y).max()*.8
Q=lambda k,n,lo,hi:[r(B[k][rng.integers(len(B[k]))],float(rng.uniform(lo,hi)))*float(rng.uniform(.5,1)) for _ in range(n)]
P=[('1  Rivets','small metal hits and tin',seq(Q('rivet',26,.7,1.3),.02)),('2  Tearing metal','cans being opened, slowed to half',seq(Q('tear',9,.38,.6),.05)),('3  Groaning hull','creaking doors, slowed to a quarter',seq(Q('creak',5,.2,.33),.0,5.5)),('4  Panels and heavy hits','metal plates',seq(Q('plate',5,.5,.9)+Q('heavy',6,.4,.8),.12)),('5  Glass','real breakages',seq(Q('glass',5,.9,1.1),.1)),('6  Explosion','fireworks at three speeds, thunder underneath',None),('7  Engine and wind','an airliner overhead, a gale',None),('8  Fire','a camp fire',norm(load('src/esc/4-182369-A-12.wav'))[:int(4.2*SR)]*.7)]
y=np.zeros(int(5*SR)); 
for p,g in ((.8,.7),(.42,1),(.26,.8)): 
    x=r(B['boom'][3],p)*g; e=min(len(y),len(x)); y[:e]+=x[:e]
x=r(B['thunder'][1],.6); e=min(len(y),len(x)); y[:e]+=x[:e]+2.2*lowp(x[:e],75); P[5]=(*P[5][:2],y/np.abs(y).max()*.9); a,b=norm(load('src/esc/5-215445-A-47.wav')),norm(load('src/esc/1-29532-A-16.wav')); n=int(4.5*SR); P[6]=(*P[6][:2],(a[:n]*.6+b[:n]*.35))
os.makedirs('pal',exist_ok=True); L=[]
for i,(h,t,y) in enumerate(P):
    im=Image.new('RGB',(960,540),(24,20,20)); d=ImageDraw.Draw(im); d.text((70,210),h,font=F,fill='white'); d.text((70,275),t,font=f2,fill=(200,195,190)); im.save(f'pal/{i}.png'); sf.write(f'pal/{i}.wav',np.r_[np.zeros(int(.5*SR)),y,np.zeros(int(.3*SR))],SR); subprocess.run(['ffmpeg','-y','-loglevel','error','-loop','1','-i',f'pal/{i}.png','-i',f'pal/{i}.wav','-shortest','-r','24','-c:v','libx264','-tune','stillimage','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-ac','2','-ar','48000',f'pal/{i}.mp4']); L.append(f"file '{i}.mp4'")
open('pal/l.txt','w').write('\n'.join(L)); subprocess.run('cd pal && ffmpeg -y -loglevel error -f concat -safe 0 -i l.txt -c copy ../ingredients.mp4',shell=True)
