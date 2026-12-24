"""python make.py rubber.json out.mp4   (add --stills PREFIX for previews)
Narration, timing, original sound design and rendering for one What If video."""
import sys,os,json,re,subprocess,tempfile
import numpy as np
from kokoro_onnx import Kokoro
from faster_whisper import WhisperModel
here=os.path.dirname(os.path.abspath(__file__)); H=os.path.expanduser('~/.scary'); SR=24000; FPS=30; RES=(810,1440)
st=json.load(open(sys.argv[1])); tmp=tempfile.mkdtemp(); K=Kokoro(H+'/models/model.onnx',H+'/models/voices.bin'); WH=WhisperModel(H+'/whisper',device='cpu',compute_type='int8')
clean=lambda w:re.sub(r'[^a-z0-9]','',w.lower())
pos=0; shots=[]; caps=[]; segs=[]
for i,s in enumerate(st['shots']):
    x,_=K.create(s['text'],voice=st['voice'],speed=st['speed'],lang='en-gb'); nz=np.where(np.abs(x)>.01)[0]; x=x[max(0,nz[0]-400):nz[-1]+1500]
    lead=.12; d=len(x)/SR; W=s['text'].split()
    got=[w for q in WH.transcribe(np.interp(np.arange(0,len(x),1.5),np.arange(len(x)),x).astype('float32'),word_timestamps=True)[0] for w in q.words]
    # word times: anchor on words the recogniser agrees with, interpolate the rest by length
    c=np.cumsum([0]+[len(w)+2 for w in W]); anc=[(0,0.)]; j=0
    for a,w in enumerate(W):
        for b in range(j,min(len(got),j+4)):
            if clean(got[b].word)==clean(w):
                if a and got[b].start>anc[-1][1]: anc.append((c[a],got[b].start))
                j=b+1; break
    anc.append((c[-1],d)); wt=np.interp(c,[a[0] for a in anc],[a[1] for a in anc])
    print(f"{i} {d:.1f}s anchors {len(anc)-1}/{len(W)} heard: {' '.join(g.word.strip() for g in got)}")
    q={**s,'start':pos if i else 0,'dur':lead+d+s.get('after',.28)}; q['end']=q['start']+q['dur']
    f=lambda key: lead+wt[[clean(w) for w in W].index(clean(key))]
    if 'cue' in s: q['cueT']=float(f(s['cue']))
    if 'at' in s: q['cueT']=s['at']
    if 'back' in s: q['backT']=float(f(s['back']))
    cur=0
    for a,w in enumerate(W):
        if a-cur==2 or re.search(r'[.,!?]$',w) or a==len(W)-1: caps.append([q['start']+lead+wt[cur],q['start']+lead+wt[a+1],' '.join(W[cur:a+1]).rstrip('.,')]); cur=a+1
    segs.append((q['start']+lead,x)); shots.append(q); pos=q['end']
total=pos; n=int(total*SR); t=np.arange(n)/SR; rng=np.random.default_rng(1)
v=np.zeros(n+SR); talk=np.zeros(n)
for p,x in segs: a=int(p*SR); v[a:a+len(x)]+=x/np.sqrt((x[np.abs(x)>.02]**2).mean())*.14; talk[a:a+len(x)]=1
v=v[:n]; w=np.hanning(SR//3); talk=np.convolve(talk,w/w.sum(),'same')
# ---- sound design, all synthesised here ----
fx=np.zeros(n+SR*4)
def put(at,y,g=1): a=int(max(0,at)*SR); y=y[:len(fx)-a]; fx[a:a+len(y)]+=y*g
def band(x,lo,hi): F=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); return np.fft.irfft(F/(1+(lo/np.maximum(f,1))**4)/(1+(f/hi)**4),len(x))
def noise(d,lo,hi): y=band(rng.normal(size=int(d*SR)),lo,hi); return y/np.abs(y).max()
def env(d,a,r): u=np.arange(int(d*SR))/SR; return np.minimum(1,u/a)*np.exp(-np.maximum(0,u-a)*r)
def boom(d=1.6,f=70): u=np.arange(int(d*SR))/SR; return np.sin(2*np.pi*(32*u+(f-32)*(1-np.exp(-u*9))/9))*np.exp(-u*3.2)+noise(d,60,900)*np.exp(-u*14)*.5
def vanish(at): # air sucked in, then a hollow thump
    u=np.arange(int(.45*SR))/SR; put(at-.45,noise(.45,500,6000)*(u/.45)**3,.28); put(at,boom(1.8,95),.6)
def clang(d=1.2): u=np.arange(int(d*SR))/SR; return sum(np.sin(2*np.pi*f*u+f)*np.exp(-u*k) for f,k in((311,5),(523,7),(847,9),(1330,12),(2210,16)))/5*np.minimum(1,u*400)
def scrape(d): u=np.arange(int(d*SR))/SR; y=noise(d,1400,6500)*(.6+.4*np.sin(2*np.pi*23*u+3*np.sin(u*9)))+noise(d,180,500)*.8; f=np.minimum(1,u*12)*np.minimum(1,(d-u)*8); return y*f
for s in shots:
    c=s.get('cueT',0); S=s['start']; A=s['art']; R=s['dur']-c
    if A in('hook','highway','slam','plane','engine','tower','shoes'): vanish(S+c)
    if A=='hook': put(S+c+.13,scrape(s['backT']-c-.1),.09); put(S+c+.13,clang(),.25); put(S+s['backT'],boom(.6,160),.3)
    if A=='highway': put(S+c+.13,scrape(R),.09); put(S+c+.13,clang(),.35)
    if A=='slam': put(S+c+.13,scrape(R),.13); put(S+c+.13,clang(),.5); put(S+c+.2,clang(.9),.3)
    if A=='pileup':
        put(S,scrape(s['dur']),.06)
        for h in(.7,1.3,1.9,2.5,3.1): h*=s['dur']/4.2; put(S+h,boom(.9,120),.45); put(S+h,clang(.8),.3); put(S+h,noise(.5,900,7000)*env(.5,.002,12),.3)
    if A=='plane': put(S,noise(s['dur'],120,1300)*np.minimum(1,np.arange(int(s['dur']*SR))/SR*4),.10); put(S+c+.75,scrape(R-.75),.15); put(S+c+.75,boom(1.5,80),.8); put(S+c+.75,clang(),.4)
    if A=='engine': put(S+c,noise(R,2500,9000)*env(R,.05,.25),.09); put(S+s['dur']*.62,boom(1.8,60),.55); put(S+s['dur']*.62,noise(s['dur']*.38,80,700)*env(s['dur']*.38,.2,.1),.16)
    if A=='tower': put(S+c+.42,boom(3,60),1.1); put(S+c+.42,noise(2.2,60,1500)*env(2.2,.01,2),.4)
    if A=='shoes': put(S+c+.25,boom(.5,150),.5); put(S+c+.25,noise(.12,300,2500)*env(.12,.002,40),.4)
    if A=='back': u=np.arange(int(1.2*SR))/SR; put(S+c-.5,noise(.5,400,7000)*(np.arange(int(.5*SR))/SR/.5)**2,.2); put(S+c,boom(1.4,150),.7); [put(S+c+1+h+.7,boom(.3,170),.14) for h in np.linspace(0,1.5,14)]
    if s.get('sec') and not s.get('hold'):
        for q in np.arange(c+.5,s['dur'],.5): put(S+q,np.sin(2*np.pi*1900*np.arange(700)/SR)*np.exp(-np.arange(700)/90),.07)
fx=fx[:n]
# music: low pulse, minor pad, thinning out at the end
mu=np.zeros(n); beat=60/96
for b in range(int(total/beat)+1):
    a=int(b*beat*SR); L=min(int(.5*SR),n-a)
    if L<=0: break
    u=np.arange(L)/SR; root=[55,55,43.65,49][(b//8)%4]; mu[a:a+L]+=np.sin(2*np.pi*root*u+.6*np.sin(2*np.pi*root*2*u))*np.exp(-u*6)*np.minimum(1,u*200)*.5
    f=[220,261.6,329.6,440,329.6,261.6][b%6]*(1 if (b//8)%4<2 else .8909 if (b//8)%4==3 else .7937); mu[a:a+L]+=np.sin(2*np.pi*f*2*u)*np.exp(-u*9)*.06
for q,(f1,f2,f3) in enumerate([(110,130.8,164.8),(110,130.8,164.8),(87.3,130.8,174.6),(98,123.5,146.8)]*4):
    a=int(q*8*beat*SR); L=min(int(9*beat*SR),n-a)
    if L<=0: break
    u=np.arange(L)/SR; e=np.sin(np.pi*np.arange(L)/L)**.7; mu[a:a+L]+=sum(np.sin(2*np.pi*f*d*u) for f in(f1,f2,f3) for d in(.996,1.004))*e*.04
out=v*.95+fx*(1-.45*talk)*.8+mu*.34*(1-.5*talk); out*=np.minimum(1,np.arange(n)[::-1]/(SR*.9)); out*=.9/np.abs(out).max()
import soundfile as sf; sf.write(tmp+'/a.wav',out,SR)
json.dump({'w':RES[0],'h':RES[1],'fps':FPS,'shots':shots,'caps':caps},open(tmp+'/d.json','w'))
node=['node',here+'/render.js',tmp+'/d.json']; N=int(total*FPS); print(f'{total:.1f}s, {N} frames, data {tmp}/d.json',flush=True)
if '--stills' in sys.argv:
    fr=[int((s['start']+s['dur']*k)*FPS) for s in shots for k in(.06,.6,.93)]; ps=[subprocess.Popen(node+[f'{sys.argv[-1]}{q}-','--stills',','.join(map(str,fr[q*8:q*8+8]))]) for q in range(4)]; sys.exit(max(p.wait() for p in ps))
P=4; cut=[N*q//P for q in range(P+1)]; ps=[subprocess.Popen(node+[f'{tmp}/{q}.mp4',str(cut[q]),str(cut[q+1])]) for q in range(P)]
assert all([p.wait()==0 for p in ps]),'render failed'
open(tmp+'/l.txt','w').write(''.join(f"file '{q}.mp4'\n" for q in range(P)))
subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-i',tmp+'/l.txt','-i',tmp+'/a.wav','-map','0:v','-map','1:a','-c:v','copy','-af','loudnorm=I=-15:TP=-1.5,aresample=48000','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',sys.argv[2]],check=True); print('done',sys.argv[2])
