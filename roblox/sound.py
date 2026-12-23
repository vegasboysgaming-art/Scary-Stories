"""Final sound: dialogue + synthesized effects and ambience, no music -> build/sound.wav (48 kHz stereo)."""
import json,os,glob,numpy as np,soundfile as sf
R=os.path.dirname(os.path.abspath(__file__));SR=48000;TL=json.load(open(R+'/build/timeline.json'));B=TL['beats'];LN={l['id']:l for l in TL['lines']};N=int(TL['duration']*SR)
st=lambda i:LN[i]['start'];wd=lambda i,k:LN[i]['words'][k][0];rng=np.random.default_rng(11);fx=np.zeros((N,2));vo=np.zeros((N,2));am=np.zeros((N,2))
T=lambda d:np.arange(int(d*SR))/SR
def add(bus,t,x,g=1,pan=0):
    i=int(t*SR);j=max(0,-i);i=max(0,i);n=min(len(x)-j,N-i)
    if n<=0:return
    x=x[j:j+n]*g;a=(pan+1)*np.pi/4;bus[i:i+n,0]+=x*np.cos(a)*1.414;bus[i:i+n,1]+=x*np.sin(a)*1.414
def band(x,lo,hi,s=.25):
    F=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/SR)+1e-9;F*=1/(1+np.exp(-np.log2(f/lo)/s))/(1+np.exp(np.log2(f/hi)/s));return np.fft.irfft(F,len(x))
nz=lambda d:rng.normal(size=int(d*SR));nrm=lambda x:x/np.abs(x).max()
def rev(x,d=.8,w=.3,lp=4000):
    n=int(d*SR);ir=band(rng.normal(size=n),150,lp)*np.exp(-np.arange(n)/n*6);ir/=np.sqrt((ir**2).sum());L=len(x)+n;return np.pad(x,(0,n))+w*np.fft.irfft(np.fft.rfft(x,L)*np.fft.rfft(ir,L),L)
def env(n,a=.01,r=.05): e=np.ones(n);a=int(a*SR);r=int(r*SR);e[:a]=np.linspace(0,1,a);e[-r:]*=np.linspace(1,0,r);return e
sweep=lambda f:np.sin(2*np.pi*np.cumsum(f)/SR)
# --- one-shots ---
def whoosh(d=.5,lo=300,hi=3000): t=T(d);x=nz(d);p=np.sin(np.pi*(t/d)**.7)**2;return nrm((band(x,lo,hi)*(t/d)+band(x,lo/2,hi/3)*(1-t/d))*p)
def pop(f=500): t=T(.13);return sweep(f*(1+1.4*np.exp(-t*45)))*np.exp(-t*34)
def thud(f=60,d=.5): t=T(d);return nrm(sweep(f*(1+2.2*np.exp(-t*30)))*np.exp(-t*8)+.35*band(nz(d),60,900)*np.exp(-t*40))
def step(hard=1): t=T(.12);return nrm(band(nz(.12),90,1600 if hard else 600)*np.exp(-t*60)+.8*np.sin(2*np.pi*82*t)*np.exp(-t*45))
def slam(): t=T(.7);x=band(nz(.7),120,5000)*np.exp(-t*28);[x.__iadd__(.25*np.sin(2*np.pi*f*t+f)*np.exp(-t*(9+f/300))) for f in (211,347,523,811,1290)];return rev(nrm(x),1.1,.35)
def door(d=.7):
    t=T(d);cr=band(np.sign(np.sin(2*np.pi*np.cumsum(38+30*t/d+6*np.sin(t*21))/SR)),500,2400)*np.sin(np.pi*t/d)*.35;k=np.zeros(int((d+.2)*SR));k[:len(t)]+=cr;c=step();k[:len(c)]+=c*.9;return nrm(k)
def bell(d=2.1): t=T(d);h=(np.sin(2*np.pi*22*t)>-.2).astype(float);h=np.convolve(h,np.ones(90)/90,'same');return rev(nrm(sum(a*np.sin(2*np.pi*f*t) for f,a in((1180,1),(1893,.7),(2741,.5),(3920,.3)))*h*env(len(t),.004,.25)),1.4,.4)
def ding(f=1568,d=1.2): t=T(d);return nrm(sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-t*(4+k*2)) for k,a in((1,1),(2.76,.4),(5.4,.2))))
def boing(): t=T(.55);return sweep(170+150*np.exp(-t*3)*np.sin(2*np.pi*17*t)+90*t)*np.exp(-t*6)
def scratch(): t=T(.38);f=900+2400*np.abs(np.sin(2*np.pi*3.6*t+.4));return nrm((band(nz(.38),500,5000)*.8+.6*np.sign(sweep(f))*.4)*env(len(t),.004,.05)*(.4+.6*np.abs(np.sin(2*np.pi*3.6*t))))
def crickets(d): t=T(d);return np.sin(2*np.pi*4300*t)*np.clip(np.sin(2*np.pi*28*t),0,1)*(np.sin(2*np.pi*1.6*t)>.1)*env(len(t),.08,.15)
def shatter(): x=np.zeros(int(.9*SR));[x.__setitem__(slice(i,i+len(q)),x[i:i+len(q)]+q*a) for i,q,a in ((int(rng.random()**2*.4*SR),(lambda t,f:np.sin(2*np.pi*f*t)*np.exp(-t*38))(T(.2),rng.uniform(1900,6800)),rng.uniform(.2,1)) for _ in range(34))];h=band(nz(.15),900,9000)*np.exp(-T(.15)*35);x[:len(h)]+=h*.9;return rev(nrm(x),.4,.15)
def rooster():
    o=[]
    for f0,f1,d in((520,760,.16),(700,820,.14),(720,930,.2),(900,560,.75)):t=T(d);f=np.linspace(f0,f1,len(t))*(1+.018*np.sin(2*np.pi*30*t));o+=[sum(sweep(f*k)/k**.8 for k in range(1,8))*env(len(t),.03,.06),np.zeros(int(.045*SR))]
    return rev(band(nrm(np.concatenate(o)),350,4500),1.2,.35)
def chirp(): 
    o=[];f=rng.uniform(2700,4600)
    for _ in range(rng.integers(2,6)):d=rng.uniform(.05,.11);t=T(d);o+=[sweep(f+rng.uniform(-700,900)*np.sin(np.pi*t/d)+250*np.sin(2*np.pi*42*t))*np.sin(np.pi*t/d)**2,np.zeros(int(rng.uniform(.03,.09)*SR))]
    return np.concatenate(o)
def slurp(): t=T(.4);return nrm(band(nz(.4),900,3800)*(1+.8*np.sin(2*np.pi*31*t))*np.sin(np.pi*t/.4)**2)
def flutter(d=1.6): t=T(d);return nrm(band(nz(d),1200,6500)*np.clip(np.sin(2*np.pi*15*t+3*np.sin(t*4)),0,1)**2*env(len(t),.05,.4))
def riser(d): t=T(d);return nrm(band(nz(d),70,700)*(t/d)**2+.6*sweep(42+22*(t/d)**2)*(t/d)**1.5)
def drive(d):
    t=T(d);r=np.interp(t,[0,3.2,5.0,6.2,d],[52,60,44,27,25]);x=sum(sweep(r*k)*a for k,a in((1,1),(2,.8),(3,.45),(4.5,.35),(6,.2)));x=x*(1+.3*np.sin(np.cumsum(2*np.pi*r/2/SR)))+band(nz(d),60,500)*.5;return nrm(x)*np.interp(t,[0,3.3,4.6,6.3,d-.6,d],[.12,.55,1,.6,.4,0])
def load(p):
    x,s=sf.read(p);return np.interp(np.arange(0,len(x),s/SR),np.arange(len(x)),x)
# --- dialogue ---
PAN=dict(narrator=0,jayden=0,blake=-.08,mia=.1,tyler=.08,mom=.1)
for l in TL['lines']:
    x=load(f"{R}/build/lines/{l['id']}.wav");x=band(x,75,11000);x=x/np.sqrt((x[np.abs(x)>.03]**2).mean())*.15*(1.12 if l['id'] in('b3','b4','b5') else 1)
    if l['id'][0]!='n' and 29<l['start']<82: x=rev(x,.55,.13,3500)
    add(vo,l['start'],x,1,PAN[l['who']])
# --- ambience ---
town=[(0,B['stare']+.12),(B['stare']+.95,B['room']),(B['school'],B['hall']),(B['morning'],N/SR)]
for a,b in town:
    t=a+.1
    while t<b-.5: add(am,t,chirp(),rng.uniform(.015,.05),rng.uniform(-.8,.8));t+=rng.uniform(.25,1.3)
    x=band(nz(b-a),120,900);add(am,a,x/np.std(x)*.0045*env(len(x),.2,.25))
for _ in range(4): add(am,B['room']+rng.uniform(.3,9),chirp(),.012,rng.uniform(-.6,.6))
bank=[load(p) for p in sorted(glob.glob(R+'/build/lines/*.wav'))]
def crowd(d,n,lp):
    o=np.zeros((int(d*SR)+SR*3,2))
    for _ in range(n):
        t=rng.uniform(-1,0)
        while t<d:
            x=bank[rng.integers(len(bank))];k=int(rng.uniform(.5,1.0)*SR);i=rng.integers(0,max(1,len(x)-k));x=x[i:i+k];r=rng.uniform(.8,1.3);x=np.interp(np.arange(0,len(x)-1,r),np.arange(len(x)),x);x=x*env(len(x),.05,.08);p=rng.uniform(-.9,.9);q=max(0,int(t*SR));o[q:q+len(x),0]+=x*(1-p)*.5;o[q:q+len(x),1]+=x*(1+p)*.5;t+=len(x)/SR+rng.uniform(0,.5)
    o=np.stack([rev(band(o[:,c],180,lp),1.3,.9,2600)[:int(d*SR)] for c in(0,1)],1);return o/np.sqrt((o**2).mean())
def bed(a,b,n,lp,g):
    x=crowd(b-a,n,lp);i=int(a*SR);x*=env(len(x),.25,.25)[:,None];am[i:i+len(x)]+=(x*g)[:N-i]
i0=wd('n2',8);bed(i0,B['stare']+.14,7,3200,.022);bed(B['school'],B['hall'],7,1500,.012);bed(B['hall'],B['hall']+2.6,12,1700,.03);bed(B['hall']+2.4,B['cafe'],7,1300,.010);bed(B['cafe'],B['sneak'],16,2200,.021);bed(B['sneak'],B['morning']-.3,5,700,.006)
x=band(nz(B['morning']-B['sneak']),50,260);add(am,B['sneak'],x/np.std(x)*.012*env(len(x),.3,.5))
for _ in range(9): t=B['cafe']+rng.uniform(.2,13);add(am,t,rev(ding(rng.uniform(2300,4200),.18),.6,.4),.012,rng.uniform(-.8,.8))
# --- effects, placed on the picture ---
def steps(a,b,v,g=.10,k=1.55,pan=0,hard=1):
    d=np.pi/(v*k);t=a+d*.5
    while t<b: add(fx,t,step(hard),g*rng.uniform(.75,1.1),pan+rng.uniform(-.1,.1));t+=d
stop=LN['n1']['end']-.9
add(fx,0,whoosh(.7,200,1800),.16);add(fx,.2,thud(70),.3);add(fx,.42,thud(55),.42);add(fx,.8,pop(520),.22);add(fx,1.1,pop(680),.22)
add(fx,0,drive(8.2),.12);t=T(.55);add(fx,stop-.55,band(sweep(2300-500*t/.55)+.4*sweep(3150-600*t/.55),1000,5000)*env(len(t),.12,.2),.022);t=T(.5);add(fx,stop+.15,nrm(band(nz(.5),1800,9000)*np.exp(-t*7)),.05)
add(fx,st('n2')+.24,pop(600),.2);add(fx,st('n2')-.12,whoosh(.35),.1);steps(wd('n2',3),wd('n2',8),4.2,.06)
s=B['stare'];add(fx,s+.1,scratch(),.17);add(am,s+.45,crickets(1.2),.035,.3)
add(fx,B['room']-.25,whoosh(.55),.13);steps(st('m1')-.4,st('m1')+.35,4.6,.07,pan=.4);add(fx,wd('j2',2),whoosh(.4,200,1500),.05)
w=B['wrong']+.1;add(fx,w,whoosh(.25,400,4000),.12);add(fx,w+.3,rev(thud(48,.8),1.2,.4),.5)
add(fx,B['school']-.25,whoosh(.55),.13);add(fx,B['school']+.35,bell(),.075);steps(B['school'],B['hall'],4.6,.05);t=T(3);x=sum(np.sin(2*np.pi*27*k*t)/k for k in(1,2,3,4));add(am,B['school'],nrm(x)*env(len(t),.3,.4),.02,.5)
h=B['hall'];add(fx,h-.1,door(.5),.12);steps(h,h+3.3,4.3,.10);[add(fx,h+q,slam(),g,p) for q,g,p in((.8,.07,-.6),(1.7,.05,.7))];steps(h+3.35,h+4.1,6,.13,pan=.3)
t=T(1.2);add(fx,B['scan']+.1,sweep(300+900*t/1.2)*env(len(t),.1,.2)*.5+whoosh(1.2,300,1600)*.5,.05);add(fx,B['scan']+1.33,ding(1300,.4),.05)
steps(B['miaenter'],B['miaenter']+1.4,5,.06,pan=-.3);steps(B['miaenter']+.2,B['miaenter']+1.2,6,.05,pan=.4)
add(fx,B['cafe']-.25,whoosh(.55),.13);steps(B['cafe'],B['cafe']+1.2,4.4,.05,pan=.3);add(fx,B['cafe']+1.45,step(0),.12)
c=wd('i2',4)-.05+.35;add(fx,c,ding(2093,1.1),.05);add(fx,c+.09,ding(2637,1.1),.04)
q=B['money'];add(fx,q,flutter(1.8),.07);add(fx,q+.12,slam()[:9000]*np.linspace(1,0,9000),.05);add(fx,q+.22,ding(2349,1.2),.07);add(fx,q+.3,ding(3136,1.2),.05)
s=B['sneak'];add(fx,s-.25,whoosh(.55),.12);steps(s+.2,s+2.6,3.4,.05,2.2,.3,0);add(fx,s+2.7+.66,slam(),.3);add(fx,s+2.7+.72,boing(),.10);add(fx,s+2.7+.92,step(),.14)
add(fx,B['look']+.1,whoosh(.25),.03);add(fx,B['look']+.6,whoosh(.25),.03);add(fx,st('t2')-.2,riser(LN['t2']['end']-st('t2')+.25),.12);add(fx,B['tomorrow']+.02,rev(thud(40,1.2),1.6,.5),.42);steps(B['tomorrow'],B['tomorrow']+1.6,4.4,.07,1.8,-.4);add(fx,B['tomorrow']+1.5,whoosh(.8,150,1200),.12)
m=B['morning'];add(fx,m+.45,rooster(),.075,-.4);add(fx,m+.3,whoosh(.4),.05)
o=B['blakeout'];add(fx,o,door(),.16);steps(o+.3,o+2.4,3.4,.09);add(fx,o+1.7+1.5,slurp(),.07);add(fx,o+3.55+.15,whoosh(.2),.04);add(fx,st('b3')-.25,whoosh(.45,250,3500),.2);add(fx,st('b3')+.03,thud(50),.32)
z=wd('b3',1)-.12;add(fx,z,whoosh(.25,400,4000),.12);add(fx,z+.56,shatter(),.17,.2)
d=B['door'];add(fx,d+.3,door(),.18);steps(d+.6,d+2.0,4,.12);steps(d+2.0,d+3.2,5.5,.06,pan=.3,hard=0)
add(fx,st('b4')-.1,thud(55),.3);add(am,B['shrug']+.05,crickets(1.15),.035,-.2);add(fx,st('j10')-.1,whoosh(.3),.05)
l2=B['laugh2'];steps(l2,l2+1,7,.07,pan=.3);add(fx,l2+2.15,whoosh(.25),.05);add(fx,l2+2.5,boing(),.06)
b=B['burn'];t=T(.09);add(fx,b+1.42,nrm(band(nz(.09),500,5000)*np.exp(-t*50)),.2,-.2)
steps(B['walk'],st('n4')+3.1,3.7,.055);steps(B['walk']+.13,st('n4')+3.1,3.7,.035,pan=.3);steps(B['end']-.35,B['end']+4,3.7,.03,pan=.2);add(fx,B['end']-.35+1.3,rev(thud(55,.8),1.2,.4),.42)
for who,t0,g,p in(('blake',B['laugh1']-.02,.13,.25),('funny',B['laugh1']+.12,.12,-.3),('girl',B['friends']+.05,.08,.2),('funny',l2+.75,.13,-.3),('girl',l2+.9,.11,.3),('boy',b+.05,.10,.3)):
    p_=f'{R}/build/laughs/{who}.wav'
    if os.path.exists(p_): x=load(p_);k=np.where(np.abs(x)>.02)[0];x=x[k[0]:k[-1]];add(fx,t0,x/np.sqrt((x[np.abs(x)>.02]**2).mean())*env(len(x),.01,.15),g,p)
# effects and ambience step back a little under speech
sp=np.zeros(N)
for l in TL['lines']: sp[int((l['start']-.08)*SR):int((l['end']+.1)*SR)]=1
sp=np.convolve(sp,np.hanning(9600)/np.hanning(9600).sum(),'same')[:,None]
mx=vo+fx*(1-.35*sp)+am*(1-.45*sp);mx*=np.minimum(1,np.arange(N)[::-1]/SR/.8)[:,None]
sf.write(R+'/build/sound.wav',np.tanh(mx*1.1)*.9,SR,subtype='PCM_24');print('sound',N/SR,'peak',np.abs(mx).max())
