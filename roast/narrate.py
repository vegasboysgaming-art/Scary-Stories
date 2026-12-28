"""python narrate.py story.json  ->  records every line in the locked voice (voice.json) and caches it in ~/.scary/roast.
Each line gets several takes. A take must be understandable; among those, the one closest to the tone's target pitch with the most movement wins."""
import sys,os,re,json,hashlib,difflib,warnings; warnings.filterwarnings('ignore')
import numpy as np,soundfile as sf,librosa
here=os.path.dirname(os.path.abspath(__file__)); H=os.path.expanduser('~/.scary'); C=H+'/roast'; os.makedirs(C,exist_ok=True)
V=json.load(open(here+'/voice.json')); _m={}
def key(l,seed): return hashlib.sha1(json.dumps([V['model'],V['speaker'],V['temperature'],V['tones'][l['tone']],l['text'],seed]).encode()).hexdigest()[:16]
def record(l,seed):
    p=f'{C}/{key(l,seed)}.wav'
    if not os.path.exists(p):
        import torch
        if 'q' not in _m:
            from qwen_tts import Qwen3TTSModel
            torch.set_num_threads(int(os.environ.get('TH','4'))); _m['q']=Qwen3TTSModel.from_pretrained(H+'/qwen-voice',device_map='cpu',dtype=torch.bfloat16,attn_implementation='sdpa')
        torch.manual_seed(seed); w,sr=_m['q'].generate_custom_voice(text=l['text'],speaker=V['speaker'],language=V['language'],instruct=V['tones'][l['tone']],temperature=V['temperature'],max_new_tokens=240)
        sf.write(p+'.tmp.wav',w[0],sr); os.replace(p+'.tmp.wav',p)
    return p
NUM={'60':'sixty','2':'two','3':'three','240':'two hundred and forty','240000000':'two hundred and forty million','60000000':'sixty million'}
def norm(w): w=re.sub('[^a-z0-9]','',w.lower()); return NUM.get(w,w).replace(' ','')
def judge(p,l):
    j=p+'.json'
    if os.path.exists(j): return json.load(open(j))
    if 'w' not in _m:
        from faster_whisper import WhisperModel
        _m['w']=WhisperModel(H+'/whisper',device='cpu',compute_type='int8',cpu_threads=4)
    x,_=librosa.load(p,sr=16000); ws=[(w.word.strip(),w.start,w.end) for s in _m['w'].transcribe(np.pad(x,(1600,8000)),language='en',word_timestamps=True)[0] for w in s.words]; ws=[(w,max(0,a-.1),b-.1) for w,a,b in ws]
    a=''.join(norm(w) for w in l['text'].split()); b=''.join(norm(w) for w in ' '.join(w[0].replace('$','').replace(',','') for w in ws).split()); q=difflib.SequenceMatcher(None,a,b).ratio()
    f,v,_=librosa.pyin(x,fmin=65,fmax=700,sr=16000,frame_length=1024,hop_length=160); f=f[v&~np.isnan(f)]; f=f if len(f)>5 else np.array([100.]*6)
    r=dict(clarity=round(q,3),hz=round(float(np.median(f))),range=round(float(12*np.log2(np.percentile(f,95)/np.percentile(f,5))),1),sec=round(len(x)/16000,2),heard=' '.join(w[0] for w in ws),words=ws); json.dump(r,open(j,'w')); return r
def score(r,l):
    off=abs(12*np.log2(r['hz']/V['target_hz'][l['tone']])); move=0 if l['tone']=='deadpan' else min(r['range'],18)*.35
    slow=max(0,r['sec']-len(l['text'].split())*.62-.8)
    return move-off*.6-slow*2+(r['clarity']-1)*25
def best(l):
    c=[(s,record(l,s)) for s in l.get('takes',range(1,V['takes']+1))]; c=[(s,p,judge(p,l)) for s,p in c]; ok=[k for k in c if k[2]['clarity']>=V['min_clarity']]
    if not ok: raise SystemExit(f"no clear take, reword: {l['text']} | heard: {[k[2]['heard'] for k in c]}")
    return max(ok,key=lambda k:score(k[2],l))
if __name__=='__main__':
    st=json.load(open(sys.argv[1])); L=[l for s in st['scenes'] for l in s['lines']]; part=sys.argv[2:]
    if part: # record only: part i of n, to run several in parallel
        J=[(l,s) for s in range(1,V['takes']+1) for l in L][int(part[0])::int(part[1])]
        for l,s in J: record(l,s); print('ok',s,l['text'][:40],flush=True)
    else:
        for l in L:
            for s in range(1,V['takes']+1): r=judge(record(l,s),l); print(s,r['clarity'],r['hz'],r['range'],r['sec'],round(score(r,l),1),r['heard'])
            print('  >> take',best(l)[0],l['tone'],'|',l['text'])
