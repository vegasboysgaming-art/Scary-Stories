"""narrate.py -> build/voice.wav, build/timeline.json. Synthetic kid voice (kid_voice.flac is computer-made, not a real child)."""
import sys,os,json,re,subprocess,difflib,multiprocessing as mp
H=os.path.dirname(os.path.abspath(__file__)); B=H+'/build'; os.makedirs(B,exist_ok=True); sys.path.insert(0,H+'/../series')
L=json.load(open(H+'/lines.json')); LIFT=1.5; TEMPO=.98; SR=24000
norm=lambda w: re.sub(r"[^a-z0-9]","",w.lower())
def work(ix):
    import onnxruntime as ort; O=ort.SessionOptions
    def so():
        o=O(); o.intra_op_num_threads=1; return o
    ort.SessionOptions=so
    import numpy as np, soundfile as sf
    from expressive import Expressive
    from faster_whisper import WhisperModel
    E=Expressive(); W=WhisperModel(os.path.expanduser('~/.scary/whisper'),device='cpu',compute_type='int8',cpu_threads=1); ref=sf.read(H+'/kid_voice.flac')[0]; out=[]
    for i in ix:
        k,text,ex,gap=L[i]; best=None; key=f'{text}|{ex}|{LIFT}|{TEMPO}'; jf=f'{B}/{k}.json'
        if os.path.exists(jf) and json.load(open(jf))[0]==key: out.append((i,*json.load(open(jf))[1])); continue
        for e,p in((ex,1.2),(ex*.85,1.25),(.5,1.3)):
            try: x=E.say(('kid',ref),text,e,p)
            except RuntimeError: continue
            nz=np.where(abs(x)>.012)[0]; x=x[max(0,nz[0]-700):nz[-1]+2400]; x[-400:]*=np.linspace(1,0,400)
            f=f'{B}/{k}'; sf.write(f+'_r.wav',x,SR)
            subprocess.run(['ffmpeg','-y','-loglevel','error','-i',f+'_r.wav','-af',f'rubberband=pitch={2**(LIFT/12)}:tempo={TEMPO}:pitchq=quality:formant=shifted,highpass=f=100,acompressor=threshold=-20dB:ratio=2.2:attack=6:release=120,equalizer=f=3500:t=q:w=1:g=1.5','-ar',str(SR),f+'.wav'],check=True)
            y=sf.read(f+'.wav')[0]; z=np.interp(np.arange(0,len(y),1.5),np.arange(len(y)),y).astype('float32')
            w=[q for s in W.transcribe(z,word_timestamps=True)[0] for q in s.words]; q=difflib.SequenceMatcher(None,norm(text),''.join(norm(a.word) for a in w)).ratio()
            if not w or norm(w[-1].word)[-4:]!=norm(text.split()[-1])[-4:] and not w[-1].word.strip(' .').endswith('000'): q-=.15
            if not best or q>best[0]: best=(q,y,w)
            if q>.93: break
        q,y,w=best; y=y/np.sqrt((y[abs(y)>.02]**2).mean())*.13; sf.write(f'{B}/{k}.wav',y,SR); d=len(y)/SR
        # script words take the timings of the matching heard words; gaps are interpolated
        T=text.split(); st=[None]*len(T)
        for a,b,n in difflib.SequenceMatcher(None,[norm(t) for t in T],[norm(a.word) for a in w],autojunk=False).get_matching_blocks():
            for j in range(n): st[a+j]=float(w[b+j].start)
        st[0]=0. ; known=[j for j in range(len(T)) if st[j] is not None]
        st=[float(np.interp(j,known+[len(T)],[st[a] for a in known]+[d])) for j in range(len(T))]
        r=(d,q,' '.join(a.word.strip() for a in w),st); json.dump([key,r],open(jf,'w')); out.append((i,*r))
    return out
if __name__=='__main__':
    import numpy as np, soundfile as sf
    o=sorted(range(len(L)),key=lambda i:-len(L[i][1])); P=[o[j::4] for j in range(4)]
    with mp.get_context('spawn').Pool(4) as p: R=sorted(r for q in p.map(work,P) for r in q)
    pos=.12; tl=[]; v=[np.zeros(int(pos*SR))]
    for (i,d,q,got,st) in R:
        k,text,_,gap=L[i]; y=sf.read(f'{B}/{k}.wav')[0]; tl.append(dict(id=k,start=pos,end=pos+d,words=[[t,pos+s] for t,s in zip(text.split(),st)])); print(f'{k:8} {pos:6.2f} {d:5.2f}s match {q:.2f} | {got}')
        g=np.zeros(int(gap*SR)); v+=[y,g]; pos+=(len(y)+len(g))/SR
    sf.write(B+'/voice.wav',np.concatenate(v),SR); json.dump(dict(total=pos,lines=tl),open(B+'/timeline.json','w'),indent=1); print('total',round(pos,2))
