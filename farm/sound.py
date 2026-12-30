"""sound.py intro.mp3 song.mp3 out.wav  joins the two sung parts on the beat and adds cartoon sound effects under the voice."""
import sys,subprocess,json,os
import numpy as np
SR=44100; DUR=44.9; BEAT=60/126; V0=5.89; VL=16*BEAT; n=int(DUR*SR)
def load(f):
    r=subprocess.run(['ffmpeg','-loglevel','error','-i',f,'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True,check=True).stdout
    return np.frombuffer(r,np.float32).reshape(-1,2).astype(float)
def music(fi,fs):
    a,b=load(fi),load(fs); m=np.zeros((n+SR,2)); s=lambda t:int(round(t*SR))
    e=a[:s(5.80)].copy(); k=s(.10); e[-k:]*=np.linspace(1,0,k)[:,None]; m[:len(e)]+=e*np.sqrt((b[s(.2):s(7)]**2).mean()/(a[s(.2):s(5)]**2).mean())
    x=s(.012); p=b[:s(30.66)+x].copy(); p[-x:]*=np.linspace(1,0,x)[:,None]; q=b[s(30.66+4*BEAT):s(41)].copy(); q[:x]*=np.linspace(0,1,x)[:,None]
    o=s(5.68); m[o:o+len(p)]+=p; o+=s(30.66); m[o:o+len(q)]+=q; return m[:n]
fx=np.zeros((n+4*SR,2)); rng=np.random.default_rng(4)
def T(d): return np.arange(int(d*SR))/SR
def put(t,x,g=1.,pan=0.):
    i=max(0,int(t*SR)); fx[i:i+len(x),0]+=x*g*np.sqrt((1-pan)/2); fx[i:i+len(x),1]+=x*g*np.sqrt((1+pan)/2)
def tone(f,d,dec=5,h=(1,.3,.1)):
    t=T(d); f=np.broadcast_to(f(t) if callable(f) else f,t.shape); p=2*np.pi*np.cumsum(f)/SR
    return sum(a*np.sin(p*(k+1)) for k,a in enumerate(h))*np.exp(-dec*t)*np.minimum(1,t/.004)*np.minimum(1,(d-t)/.02)
def noise(d,lo,hi,env):
    t=T(d); X=np.fft.rfft(rng.standard_normal(len(t))); f=np.fft.rfftfreq(len(t),1/SR); x=np.fft.irfft(X*np.exp(-.5*((np.log(f+1)-np.log(np.sqrt(lo*hi)))/(.5*np.log(hi/lo)))**2),len(t)); return x/np.abs(x).max()*env(t/d)
boing=lambda f=190,d=.42: tone(lambda t:f*(1+1.1*t/d)*(1+.13*np.sin(2*np.pi*17*t)),d,5,(1,.5,.25,.1))
slide=lambda a,b,d: tone(lambda t:a*(b/a)**(t/d),d,1.2,(1,.12))
whoosh=lambda d=.4: noise(d,500,3800,lambda u:np.sin(np.pi*u)**2)
pop=lambda f=420: tone(lambda t:f*(1+2.2*t/.08),.08,18)
thud=lambda : tone(lambda t:120*np.exp(-9*t)+45,.25,14)+.25*noise(.25,150,900,lambda u:np.exp(-14*u))
squeak=lambda f=900: tone(lambda t:f*(1+.35*np.sin(np.pi*t/.1)),.1,8,(1,.2))
clop=lambda f=900: tone(f,.07,55,(1,.5,.4))
bell=lambda f: tone(f,1.1,4.5,(1,.0,.35,.0,.12))
def twinkle(t,k=6,g=.12):
    for i in range(k): put(t+i*.055,bell([1568,1760,2093,2349,2637,3136][i%6]),g,.6*np.sin(i))
B=lambda v,b:V0+v*VL+b*BEAT
# 1: rattle, doors burst, peeks, landing
for i in range(5): put(.1+i*.1,clop(380+40*(i%2)),.35)
put(.6,thud(),.8); put(.6,whoosh(.5),.5)
for i,t in enumerate((.68,.75,.86,.95,1.02)): put(t,pop(360+70*i),.5,(-.5,.5,0,-.6,.6)[i])
put(1.4,squeak(700),.18,-.4); put(1.62,squeak(820),.18,.4); twinkle(2.55)
for i,t in enumerate((2.4,2.75,3.1)): put(t,boing(200+30*i,.3),.25)
put(3.6,thud(),.4); put(3.95,thud(),.3)
# 2: Benny
put(B(0,-.4),whoosh(.35),.5,.5); put(B(0,.8),slide(900,500,.16),.2)
for b in range(4,8): put(B(0,b),whoosh(.22),.28,.6*(-1)**b)
put(B(0,8.3),boing(170,.3),.35,.4); put(B(0,9.4),boing(210,.3),.35,-.4); put(B(0,10.2),slide(420,1500,.85),.2); put(B(0,14.35),boing(180),.4); put(B(0,15.3),thud(),.5)
for b in np.arange(0,16,2): put(B(0,b),bell(2093),.05,.2)
# 3: Penny
put(B(1,-.3),slide(1500,520,.5),.22,-.6); put(B(1,-.2),whoosh(.5),.45,-.5)
for i,b in enumerate((3.9,5,5.8,6.4,6.9,7.3)): put(B(1,b),whoosh(.34-.03*i),.35,.5*(-1)**i)
put(B(1,4),slide(380,1700,1.75),.17); put(B(1,7.75),slide(1500,300,.7),.2)
for i in range(9): put(B(1,8+i*.42),bell([2349,2637,3136][i%3]),.09,.7*np.sin(i*1.5))
for i in range(4): put(B(1,8.1+i*.5),squeak(1000+90*(i%2)),.17)
for i in range(4): put(B(1,10.2+i*.5),clop(500+120*(i%2)),.4,.4*(-1)**i)
put(B(1,14.2),boing(230,.3),.35); put(B(1,14.98),thud(),.8); put(B(1,15.05),squeak(620),.28)
# 4: Daisy
for i,b in enumerate(np.concatenate([np.arange(0,2.5,.5),np.arange(4,8,.5)])): put(B(2,b),squeak(760+120*(i%2)),.16,.4*(-1)**i)
for i in range(10): put(B(2,7.95+i*.2),noise(.09,300,1500,lambda u:np.sin(np.pi*u)),.4,.5*(-1)**i)
put(B(2,10),slide(500,1300,.8),.17); put(B(2,14.75),boing(260),.35); put(B(2,15.65),thud(),.4); twinkle(B(2,-.1),5,.08)
# 5: Freddy and Charlie
put(B(3,-.25),boing(240,.4),.4,-.5); put(B(3,.9),thud(),.4,-.4)
for b,f,e in((2,190,.85),(3.05,230,.85),(4.1,280,1.15)): put(B(3,b),boing(f,.42),.45,-.4); put(B(3,b+e),thud(),.4,-.4)
for i in range(12): put(B(3,4.4+i*.25),clop(820+230*(i%2)),.33,.8-.05*i)
put(B(3,14.75),boing(200),.4); put(B(3,15.25),pop(300),.6); put(B(3,15.65),thud(),.5)
# 6: finale
put(B(4,-.1),pop(300),.7); twinkle(B(4,0),6,.09); 
for b in(8,9): put(B(4,b),noise(.09,900,3500,lambda u:np.exp(-9*u)),.5)
for b in(10.3,11.3): put(B(4,b),thud(),.7)
put(B(4,14.55),slide(400,1500,.4),.22); put(B(4,15),pop(280),.7); put(B(4,16.0),thud(),.7); twinkle(B(4,15),6,.14); put(44.25,whoosh(.55),.5)
for i,f in enumerate((1047,1319,1568,2093)): put(44.0+i*.09,bell(f),.13)
if __name__=='__main__':
    m=music(sys.argv[1],sys.argv[2]); pk=np.abs(fx).max(); f=fx[:n]*.30/max(pk,1); f[-1500:]*=np.linspace(1,0,1500)[:,None]
    x=m/np.abs(m).max()*.86+f; print('music rms %.3f effects rms %.3f'%(m.std(),f.std())); 
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-af','loudnorm=I=-14:TP=-1.2:LRA=9','-ar','48000',sys.argv[3]],input=x.astype(np.float32).tobytes(),check=True)
