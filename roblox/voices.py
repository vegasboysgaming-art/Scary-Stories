"""Speaks every line of an episode with the permanent series cast -> build/lines/*.wav, build/timeline.json (line, beat and word times)."""
import sys,os,json,tempfile,subprocess,re
R=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,R+'/../series')
import numpy as np, soundfile as sf, dialogue as D
from kokoro_onnx import Kokoro
SR=24000; tmp=tempfile.mkdtemp(); M=os.path.expanduser('~/.scary/models'); _k=[]
def K():
    if not _k: _k.append(Kokoro(M+'/model.onnx',M+'/voices.bin'))
    return _k[0]
INTRO={'blake':"Oh, please. My dad owns like half this street. You can look at the car, just don't touch it, okay?",
       'mom':"Sweetheart, can you grab that last box for me? I think this place is going to be really good for us."}
for w,t in INTRO.items():                       # one-time reference clips for the two new cast members
    p=f'{R}/../series/refs/{w}.flac'
    if not os.path.exists(p): sf.write(p,D.base_say(K(),w,'neutral',t,tmp),SR)
ep=json.load(open(R+'/'+sys.argv[1]+'.json')); os.makedirs(R+'/build/lines',exist_ok=True)
def align(x,text):
    """Word times from the speech checker, mapped onto the script's own words."""
    y=np.interp(np.arange(0,len(x),1.5),np.arange(len(x)),x).astype('float32'); W=[]
    for s in D._X['w'].transcribe(y,word_timestamps=True)[0]: W+=[(w.start,w.end,w.word) for w in s.words]
    T=text.split(); n=lambda s:re.sub('[^a-z0-9]','',s.lower())
    if len(W)!=len(T):                          # different split (e.g. "24" / "twenty four"): share the time by letters
        import difflib
        a=[n(t) for t in T]; b=[n(w[2]) for w in W]; out=[None]*len(T)
        for i,j,k in difflib.SequenceMatcher(None,a,b).get_matching_blocks():
            for q in range(k): out[i+q]=[W[j+q][0],W[j+q][1]]
        for i in range(len(T)):
            if out[i] is None:
                j=i
                while j<len(T) and out[j] is None: j+=1
                s=out[i-1][1] if i else 0; e=out[j][0] if j<len(T) else len(x)/SR-.1; out[i]=[s,s+(max(e,s+.1)-s)/(j-i)]
        return out
    return [[w[0],w[1]] for w in W]
D.heard_ok(np.zeros(SR),'x'); t=.0; L=[]; B={}
for e in ep['events']:
    if 'beat' in e: B[e['beat']]=round(t,3); t+=e['dur']; continue
    x=D.say(None,e['voice'],e['emotion'],e.get('say',e['text']),tmp); d=len(x)/SR-.28  # room tail rings on
    t+=e['pause']; sf.write(f"{R}/build/lines/{e['id']}.wav",x/max(1,np.abs(x).max()),SR)
    h=int(SR/30); env=[float(np.sqrt((x[i*h:(i+1)*h]**2).mean())) for i in range(int(d*30)+1)]; m=np.percentile(env,92)
    L.append(dict(id=e['id'],who=e['who'],emotion=e['emotion'],text=e['text'],start=round(t,3),end=round(t+d,3),words=[[round(t+a,3),round(t+b,3)] for a,b in align(x,e['text'])],env=[round(min(1,v/m),2) for v in env]))
    print(e['id'],round(t,2),round(d,2),D.heard_ok(x,e.get('say',e['text'])),flush=True); t+=d
json.dump(dict(title=ep['title'],episode=ep['episode'],name=ep['name'],duration=round(t,3),lines=L,beats=B),open(R+'/build/timeline.json','w')); print('total',t)
