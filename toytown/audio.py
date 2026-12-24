"""audio.py story.json outdir  ->  outdir/a.wav and outdir/timeline.json (word times that drive the shots and captions)"""
import sys,os,json,re,subprocess,tempfile
import numpy as np, soundfile as sf
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'../series'))
from dialogue import say
SR=24000; st=json.load(open(sys.argv[1])); out=sys.argv[2]; tmp=tempfile.mkdtemp(); rng=np.random.default_rng(4)
from faster_whisper import WhisperModel
W=WhisperModel(os.path.expanduser('~/.scary/whisper'),device='cpu',compute_type='int8')
pos=.12; seg=[]; tl=[]; knocks=[]
for l in st['lines']:
    x=say(None,l['who'],l.get('emotion','neutral'),l['text'],tmp); sf.write(tmp+'/i.wav',x,SR)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',tmp+'/i.wav','-af',f"rubberband=tempo={st.get('speed',1)}:formant=preserved",tmp+'/o.wav'],check=True)
    x=sf.read(tmp+'/o.wav')[0]; d=len(x)/SR-.28; pos+=l.get('pause',0); ws=l['text'].split()
    y=np.interp(np.arange(0,len(x),1.5),np.arange(len(x)),x).astype('float32')
    got=[w for q in W.transcribe(y,word_timestamps=True)[0] for w in q.words]
    if len(got)==len(ws): t=[min(w.start,d) for w in got]; t[0]=0
    else:  # share the time out by length, with a breath after punctuation
        c=np.cumsum([0]+[len(w)+2+4*bool(re.search(r'[.,!?]$',w)) for w in ws]); t=list(c[:-1]/c[-1]*d)
    print(f'{pos:.2f}',l['text'],'(measured)' if len(got)==len(ws) else '(estimated)')
    tl.append({**{q:l[q] for q in('cap','hi') if q in l},'text':l['text'],'start':pos,'end':pos+d,'words':[{'w':w,'t':round(pos+float(a),3)} for w,a in zip(ws,t)]})
    if l.get('knock'): knocks+=[w['t'] for w in tl[-1]['words']]
    seg.append((int(pos*SR),x)); pos+=d+.1
total=pos+st.get('outro',.75); n=int(total*SR); v=np.zeros(n+SR); talk=np.zeros(n)
for s,x in seg: v[s:s+len(x)]+=x; talk[s:s+len(x)-5000]=1
v=v[:n]; fx=np.zeros(n+SR*3); mu=np.zeros(n+SR*3)
def put(b,t,x,g):
    i=int(t*SR)
    if i<len(b): x=x[:len(b)-i]; b[i:i+len(x)]+=x*g
def knock(big):  # knuckles on wood
    u=np.arange(int(.35*SR))/SR; return sum(a*np.sin(2*np.pi*f*u)*np.exp(-k*u) for f,a,k in((95,1.1,16),(185,.9,26),(410,.5,45),(890,.25,80)))*big+rng.normal(size=len(u))*np.exp(-160*u)*.35
for i,k in enumerate(knocks): put(fx,k,knock(1.5 if i>=3 else 1),.3)
# original sneaky tune: plucked bass, music box and a soft tick
def pluck(f,d,k): u=np.arange(int(d*SR))/SR; return (np.sin(2*np.pi*f*u)+.4*np.sin(4*np.pi*f*u)+.15*np.sin(6*np.pi*f*u))*np.exp(-k*u)*np.minimum(1,u*200)
hz=lambda m:440*2**((m-69)/12); b=60/138/2; stop=tl[st.get('drone_line',-2)]['start']
bass=[45,0,52,0,45,0,51,0,43,0,50,0,41,0,40,44]; tune=[69,0,72,71,0,0,68,0,69,0,76,75,0,72,0,0]
for i in range(int(stop/b)):
    if bass[i%16]: put(mu,i*b,pluck(hz(bass[i%16]),.5,7),.16)
    if (i//16)%2 and tune[i%16]: put(mu,i*b,pluck(hz(tune[i%16]),.6,6),.05)
    if i%2: u=np.arange(1200)/SR; put(mu,i*b,rng.normal(size=1200)*np.exp(-220*u),.035)
u=np.arange(int((total-stop)*SR))/SR; put(mu,stop,sum(np.sin(2*np.pi*f*u) for f in(55,58.3,82.4))*np.minimum(1,u/1.5),.06)  # the tune stops; a low drone creeps in
u=np.arange(int(1.2*SR))/SR; put(fx,tl[st['sting_line']]['start'] if 'sting_line' in st else knocks[3],sum(np.sin(2*np.pi*f*u) for f in(466,493,523))*np.exp(-3*u),.05)
def creak():
    u=np.arange(int(.9*SR))/SR; f=210+90*np.sin(5*u)+140*u; p=2*np.pi*np.cumsum(f)/SR; return np.sign(np.sin(p))*np.maximum(0,np.sin(2*np.pi*(17+14*u)*u))**6*np.sin(np.pi*u/.9)*.5
def slam(): u=np.arange(int(.7*SR))/SR; return 2.2*np.sin(2*np.pi*(62-20*u)*u)*np.exp(-7*u)+np.convolve(rng.normal(size=len(u)),np.ones(8)/8,'same')*np.exp(-22*u)*2.5
def tap(): x=knock(.8); return np.convolve(x,np.ones(14)/14,'same')*1.2  # a knock heard through the door
events=[]
for kind,li,w,off in st.get('fx',[]):
    q=(tl[li]['end'] if w=='end' else tl[li]['words'][w]['t'])+off; events.append({'kind':kind,'t':round(q,3)}); put(fx,q,{'creak':creak,'slam':slam,'tap':tap,'knock':lambda:knock(1.3)}[kind](),.3)
json.dump({'shots':st.get('shots','part1'),'badge':st.get('badge'),'events':events,'total':total,'lines':tl,'knocks':knocks},open(out+'/timeline.json','w'),indent=1)
w=np.hanning(SR//4); duck=np.convolve(talk,w/w.sum(),'same'); mix=v*.9+fx[:n]+mu[:n]*(1-.45*duck); mix*=np.minimum(1,(total-np.arange(n)/SR)/.12); sf.write(out+'/a.wav',mix*.92/np.abs(mix).max(),SR); print(f'total {total:.1f}s')
