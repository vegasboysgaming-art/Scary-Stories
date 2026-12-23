"""mix.py -> build/mix.wav. Original music and sound effects, ducked under the narration."""
import json,os,subprocess,numpy as np,soundfile as sf
B=os.path.dirname(os.path.abspath(__file__))+'/build'; SR=48000; T=json.load(open(B+'/timeline.json')); N=int(T['total']*SR); G=np.random.default_rng(4)
L={l['id']:l for l in T['lines']}
at=lambda i,w=None: L[i]['start'] if w is None else next(t for x,t in L[i]['words'] if x.lower().replace("'",'').startswith(w))
mus,fx=np.zeros(N),np.zeros(N)
def put(b,t,x,g=1):
    i=int(t*SR)
    if 0<=i<N: x=x[:N-i]; b[i:i+len(x)]+=x*g
tt=lambda d: np.arange(int(d*SR))/SR
hz=lambda m: 440*2**((m-69)/12)
def pluck(m,d=.35): t=tt(d); f=hz(m); return sum(np.sin(2*np.pi*f*k*t)*np.exp(-(7+5*k)*t)/k for k in(1,2,3,4))*np.minimum(1,t*400)*.5
def bell(m,d=.6): t=tt(d); f=hz(m); return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*f*4*t)*np.exp(-12*t))*np.exp(-7*t)*np.minimum(1,t*500)*.4
def bass(m,d=.28): t=tt(d); f=hz(m); return np.tanh(2*np.sin(2*np.pi*f*t))*np.exp(-5*t)*np.minimum(1,t*200)*np.minimum(1,(d-t)*60)*.5
def kick(): t=tt(.22); return np.sin(2*np.pi*(48*t+9*(1-np.exp(-28*t))))*np.exp(-15*t)
def filt(x,lo,hi): X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X*=1/(1+(lo/np.maximum(f,1))**4)/(1+(f/hi)**4); return np.fft.irfft(X,len(x))
def noise(d,lo,hi): return filt(G.normal(size=int(d*SR)),lo,hi)
clap=lambda: noise(.13,900,5000)*np.exp(-30*tt(.13))*.9
hat=lambda: noise(.05,6000,14000)*np.exp(-80*tt(.05))*.5
def strings(n,d): t=tt(d); return sum(sum(np.sin(2*np.pi*hz(m)*k*t*(1+.002*s))/k for k in range(1,7)) for m in n for s in(-1,1))*np.minimum(1,t*6)*np.minimum(1,(d-t)*8)*.05
# three sections: playful, siege, playful again
a,b=at('cops','police')-.05,at('him')
def happy(t0,t1,up=0):
    q=60/126; ch=[(60,64,67),(57,60,64),(65,69,72),(67,71,74)]; mel=[76,None,79,76,84,None,79,None,81,79,None,76,77,None,74,None]; k=0; t=t0
    while t<t1-.05:
        c=ch[(k//8)%4]; s=k%8
        if s%2==0: put(mus,t,kick(),.55 if s%4==0 else 0); put(mus,t,bass(c[0]-24+up+(7 if s==6 else 0)),.5)
        else:
            for m in c: put(mus,t,pluck(m+up),.2)
        if s in(2,6): put(mus,t,clap(),.22)
        put(mus,t,hat(),.12); m=mel[(k*1)%16]
        if m and (k//16)%2==0: put(mus,t,bell(m+up),.2)
        t+=q/2; k+=1
def tense(t0,t1):
    q=60/140; t=t0; k=0; ch=[(50,53,57),(46,50,53),(43,46,50),(45,49,52)]
    while t<t1-.05:
        c=ch[(k//16)%4]
        if k%16==0: put(mus,t,strings([c[0],c[1]+12,c[2]+12],min(q*4,t1-t)),.8)
        put(mus,t,bass(c[0]-12 if k%4 else c[0]-24,.16),.42)
        if k%4==0: put(mus,t,kick(),.7)
        if k%8==4: put(mus,t,clap(),.25)
        t+=q/4; k+=1
happy(0,a); tense(a,at('mine')-.02); happy(at('him','yeah'),T['total']-1.75,2)
put(mus,at('mine','thats'),strings([38,50,53,56],1.6),1.5); put(mus,at('him'),strings([53,57,60,64],at('him','yeah')-at('him')),.9)
for j,(m,g) in enumerate([(74,0),(78,.12),(81,.24),(86,.36),(90,.62)]): put(mus,T['total']-1.75+g,bell(m,1.2),.45)   # closing button
put(mus,T['total']-1.13,sum(pluck(m,1) for m in(50,62,66,69)),.4)
i=int(at('guy2')*SR); j=int(at('find')*SR); w=np.ones(N); w[i:j]=.25; mus*=np.convolve(w,np.ones(4800)/4800,'same')
put(mus,at('guy2'),strings([38,45,50,53],at('find')-at('guy2')),1.3)
# effects
def whoosh(d=.4): t=tt(d); return noise(d,300,3500)*np.sin(np.pi*t/d)**2*.6
def ding(): return bell(88,.7)+np.pad(bell(93,.7),(int(.07*SR),0))[:int(.7*SR)]
def boom(): t=tt(.9); return np.sin(2*np.pi*(38*t+6*(1-np.exp(-14*t))))*np.exp(-4.5*t)+noise(.9,60,900)*np.exp(-14*t)*.4
def pop(): t=tt(.09); return np.sin(2*np.pi*(500*t+3500*t*t))*np.exp(-30*t)
def siren(d): t=tt(d); p=2*np.pi*np.cumsum(850+300*np.sin(2*np.pi*1.6*t))/SR; return np.tanh(1.5*np.sin(p))*np.minimum(1,t*8)*np.minimum(1,(d-t)*3)*.3
def engine(d): t=tt(d); p=2*np.pi*np.cumsum(90+130*(t%(d/2))/d*2)/SR; return np.tanh(3*np.sin(p)+np.sin(2.01*p))*np.minimum(1,t*10)*np.minimum(1,(d-t)*6)*.3
def shimmer(): x=np.zeros(int(1.4*SR)); [x.__setitem__(slice(int(k*.055*SR),None),x[int(k*.055*SR):]+np.pad(bell(76+[0,4,7,12,16,19,24][k],.7),(0,len(x)))[:len(x)-int(k*.055*SR)]) for k in range(7)]; return x
def scratch(): t=tt(.32); return filt(np.sin(2*np.pi*(1800*t-2600*t*t))*G.normal(size=len(t)),400,5000)*np.sin(np.pi*t/.32)*2
for t,x,g in [(0,siren(1.7),.2),(at('hook','actually')-.1,whoosh(),.5),(at('hook','illegal'),boom(),.5),(at('hook2'),ding(),.4),(at('guy2')-.1,boom(),.5),(at('find')-.15,whoosh(),.4),(at('find','found'),pop(),.6),(at('open','opened')+.25,shimmer(),.4),(at('open','million')-.1,boom(),.4),(at('open','million'),ding(),.45),
 (at('shop')+.62,boom(),.6),(at('shop','lambo')-.2,whoosh(),.4),(at('shop','lambo'),engine(1.3),.35),(at('shop','basically'),pop(),.6),(at('shop','basically')+.25,pop(),.6),(at('shop','basically')+.5,pop(),.6),(at('shop','everything'),ding(),.4),(at('cops')+.35,scratch(),.45),(at('cops','police')-.05,siren(2.6),.28),(at('law')-.15,whoosh(),.4),(at('law','one'),boom(),.8),
 (at('explain')-.1,siren(1.8),.1),(at('explain','but'),engine(.8),.2),(at('explain','walked'),boom(),.5),(at('mine','thats'),boom(),.9),(at('him')-.15,whoosh(),.5),(at('him','yeah'),pop(),.6),(at('him','yeah')+.42,ding(),.35),(at('budget')-.15,whoosh(),.4),(at('job','offered')-.05,shimmer(),.45),(at('job','mayor'),ding(),.35),(at('end')-.15,whoosh(),.4),(at('end','bigger')+.85,pop(),.5),(at('end','bigger')+1.25,ding(),.4)]: put(fx,t,x,g)
v,_=sf.read(B+'/voice.wav'); v=np.interp(np.arange(N)/SR,np.arange(len(v))/24000,v)
env=np.zeros(N)
for l in T['lines']: env[max(0,int((l['start']-.08)*SR)):int((l['end']+.05)*SR)]=1
k=np.hanning(int(.16*SR)); env=np.convolve(env,k/k.sum(),'same')
r=lambda x: np.sqrt((x**2).mean()); vr=r(v[np.abs(v)>.02])
bed=mus/r(mus)*vr*.30*(1-.45*env)+fx*.26*(1-.35*env); bed*=np.minimum(1,(T['total']-np.arange(N)/SR)/.25)
sp=env>.9; print('voice over music+fx while speaking: %.1f dB'%(20*np.log10(r(v[sp])/r(bed[sp]))))
sf.write(B+'/pre.wav',v+bed,SR); subprocess.run(['ffmpeg','-y','-loglevel','error','-i',B+'/pre.wav','-af','loudnorm=I=-14:TP=-1.5:LRA=9','-ar',str(SR),'-ac','2',B+'/mix.wav'],check=True)
