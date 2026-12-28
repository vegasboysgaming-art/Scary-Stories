"""python make.py story.json out.mp4   (add --stills PREFIX for two pictures per scene, --audio to stop after the sound)
Narration: narrate.py with the locked voice.json. Pictures: scenes.js. Run with ~/.scary/qvenv/bin/python."""
import sys,os,json,re,subprocess,tempfile,difflib,shutil
import numpy as np,soundfile as sf,librosa
here=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,here); from narrate import best,norm,V
SR,FPS=24000,24; st=json.load(open(sys.argv[1])); tmp=tempfile.mkdtemp(); pos=.12; seg=[]; caps=[]; spans=[]; hits=[]; cues=[]
def times(text,ws,end):
    """start time of every scripted word, taken from the transcript where the words agree"""
    W=text.split(); a=[norm(w) for w in W]; b=[norm(w[0]) for w in ws]; t=[None]*len(W)
    for i,j,n in difflib.SequenceMatcher(None,a,b,autojunk=False).get_matching_blocks():
        for k in range(n): t[i+k]=ws[j+k][1]
    pts=[(-1,0.)]+[(i,x) for i,x in enumerate(t) if x is not None]+[(len(W),end)]
    out=[float(np.interp(i,*zip(*pts))) if t[i] is None else t[i] for i in range(len(W))]
    return W,np.maximum.accumulate(out).tolist()
for s in st['scenes']:
    t0=pos-.1 if spans else 0
    for n,l in enumerate(s['lines']):
        k,p,r=best(l); x,sr=sf.read(p); assert sr==SR; e=np.abs(x)>.015*np.abs(x).max()+.002; nz=np.where(e)[0]; w=240; en=np.sqrt((x[:len(x)//w*w].reshape(-1,w)**2).mean(1)); lo=max(0,int(np.argmax(en>.12*en.max()))*w-1200); hi=min(len(x),nz[-1]+2400,int((r['words'][-1][2]+.4)*SR)); x=x[lo:hi].copy()
        up=V['shift_semitones'].get(l['tone'],0); Q=V['tempo'] if l['tone']!='deadpan' else 1 # tighter pace; the squeaky impression is the narrator pitched up
        if up or Q!=1:
            sf.write(tmp+'/i.wav',x,SR); subprocess.run(['ffmpeg','-y','-loglevel','error','-i',tmp+'/i.wav','-af',f'rubberband=tempo={Q}:pitch={2**(up/12):.5f}:pitchq=quality:formant=preserved','-ar',str(SR),tmp+'/o.wav'],check=True); x=sf.read(tmp+'/o.wav')[0]
        x[-600:]*=np.linspace(1,0,600); x[:240]*=np.linspace(0,1,240); loud=np.sqrt((x[np.abs(x)>.02]**2).mean()); x*=.15/loud*{'deadpan':.72,'jerry':1.0}.get(l['tone'],1)
        pos+=l.get('pause',0 if n==0 else .2); d=len(x)/SR; seg.append((pos,x)); cues.append(dict(start=pos,end=pos+d)); print(f"{pos:5.1f}s take {k} clarity {r['clarity']} {r['hz']}Hz range {r['range']} | {l['text']}",flush=True)
        W,T=times(l['text'],[(w,max(0,a-lo/SR)/Q,(b-lo/SR)/Q) for w,a,b in r['words']],d); cur=[]
        for i,(w,t) in enumerate(zip(W,T)):
            if w.strip('.,!?').isupper() and len(w.strip('.,!?'))>2: hits.append(pos+t)
            cur.append([w.upper(),pos+t])
            if re.search(r'[.,!?]$',w) or (len(cur)>=4 and (i<len(W)-2 or W[-1].strip('.,!?').isupper())) or i==len(W)-1: caps.append(dict(s=cur[0][1],e=pos+(T[i+1] if i+1<len(W) else d+.12),w=cur)); cur=[]
        pos+=d+.13
    spans.append(dict(start=t0,end=pos,scene=s))
total=pos+1.5; spans[-1]['end']=total
for a,b in zip(spans,spans[1:]): a['end']=b['start']
n=int(total*SR); v=np.zeros(n+SR*4); fx=np.zeros(n+SR*4); g=np.random.default_rng(4)
for p,x in seg: i=int(p*SR); v[i:i+len(x)]+=x
def add(t,x,k=1): i=int(max(0,t)*SR); fx[i:i+len(x)]+=x*k
def filt(x,lo,hi): F=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); F[(f<lo)|(f>hi)]=0; return np.fft.irfft(F,len(x))
def whoosh(d=.4): t=np.linspace(0,1,int(d*SR)); return filt(g.normal(size=len(t)),500,3200)*np.sin(np.pi*t)**2*.16
def thump(): t=np.arange(int(.3*SR))/SR; return np.sin(2*np.pi*(55*t+22*(1-np.exp(-t*22))/22*4))*np.exp(-t*15)*.3
def horn(f,d): t=np.arange(int(d*SR))/SR; w=f*(1-.05*np.clip((t-d*.4)/d,0,1)); ph=2*np.pi*np.cumsum(w*(1+.012*np.sin(2*np.pi*5.5*t)))/SR; return sum(np.sin(ph*h)/h**1.1 for h in range(1,9))*np.minimum(1,t*30)*np.minimum(1,(d-t)*9)*.055
def pop(): t=np.arange(int(.12*SR))/SR; return np.sin(2*np.pi*(500*t+2600*t*t))*np.exp(-t*30)*.12
def at(s,k): return s['start']+(s['end']-s['start'])*k
crowd=filt(g.normal(size=n),250,1500)*.03*(1+.35*np.sin(np.arange(n)/SR*1.7)); lvl=np.zeros(n)
for s in spans:
    a=s['scene']['art']; i,j=int(s['start']*SR),int(s['end']*SR); lvl[i:j]={'hot':1.5,'drop':.8,'pick':1,'pick2':1.1,'money':.35}.get(a,.1)
    if spans.index(s): add(s['start']-.12,whoosh(.28),.55)
    if a=='drop': add(at(s,.6),whoosh())
    if a=='pick': add(at(s,.27),thump())
    if a=='pick2':
        add(at(s,.22),whoosh(.6)); add(at(s,.42),thump(),1.2)
        for q in range(4): add(at(s,.68)+q*.14,pop())
    if a=='baby': add(at(s,.56),whoosh()); add(at(s,.72),thump(),.7)
w=np.hanning(SR//3); lvl=np.convolve(lvl,w/w.sum(),'same'); end=seg[-1][0]+len(seg[-1][1])/SR
for q,(f,d) in enumerate([(311,.25),(294,.25),(277,.25),(262,.85)]): add(end+.1+q*.25,horn(f,d),.8)
mix=(v+fx)[:n]+crowd*lvl; mix*=np.minimum(1,np.arange(n)[::-1]/SR/.25); mix=np.tanh(mix*1.5)/1.5; mix*=.92/np.abs(mix).max(); sf.write(tmp+'/a.wav',mix,SR)
N=int(total*FPS); h=SR//FPS; env=np.array([np.sqrt((v[i*h:(i+1)*h]**2).mean()) for i in range(N)]); env=np.clip((env/np.percentile(env[env>.01],90)-.12)*1.1,0,1)
json.dump(dict(w=1080,h=1920,fps=FPS,spans=spans,cues=cues,caps=caps,hits=hits,card=st['card'],mouth=[round(float(q),2) for q in env]),open(tmp+'/d.json','w'))
os.environ['PAGE']='roast'; node=['node',here+'/../blocks/render.js',tmp+'/d.json']; print(f'{total:.1f}s',tmp)
if '--audio' in sys.argv: shutil.copy(tmp+'/a.wav',sys.argv[2]); sf.write(sys.argv[2][:-4]+'.voice.wav',v[:n],SR); sys.exit()
if '--stills' in sys.argv: subprocess.run(node+[sys.argv[-1],'--stills',','.join(str(int(at(q,k)*FPS)) for q in spans for k in(.35,.85))],check=True); sys.exit()
P=4; cut=[N*q//P for q in range(P+1)]; ps=[subprocess.Popen(node+[f'{tmp}/{q}.mp4',str(cut[q]),str(cut[q+1])]) for q in range(P)]; assert all([p.wait()==0 for p in ps]),'render failed'
open(tmp+'/l.txt','w').write(''.join(f"file '{q}.mp4'\n" for q in range(P)))
subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-i',tmp+'/l.txt','-i',tmp+'/a.wav','-map','0:v','-map','1:a','-c:v','copy','-af','loudnorm=I=-14:TP=-1.5,aresample=48000','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',sys.argv[2]],check=True); shutil.rmtree(tmp)
