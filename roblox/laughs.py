"""Laughs built from 'ha' syllables in each cast voice; keeps the version the speech checker hears as laughter -> build/laughs/*.wav"""
import os,sys,re,tempfile,itertools
R=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,R+'/../series')
import numpy as np,soundfile as sf,dialogue as D
from kokoro_onnx import Kokoro
SR=24000;M=os.path.expanduser('~/.scary/models');k=Kokoro(M+'/model.onnx',M+'/voices.bin');tmp=tempfile.mkdtemp();os.makedirs(R+'/build/laughs',exist_ok=True)
D.heard_ok(np.zeros(SR),'x')
def hear(x):
    y=np.interp(np.arange(0,len(x),1.5),np.arange(len(x)),x).astype('float32');return ' '.join(q.text for q in D._X['w'].transcribe(np.pad(y,4000),temperature=0,max_new_tokens=30,beam_size=1)[0])
def syll(who,word):
    out=[]
    for emo in('excited','neutral','surprised'):
        x=D.base_say(k,who,emo,word,tmp);n=np.where(np.abs(x)>.012)[0];out.append(x[max(0,n[0]-300):n[-1]+300])
    return out
def build(S,n,rate,br,at):
    r=np.random.default_rng(4);L=np.zeros(int(SR*(n*rate*1.3+1)));t=.05
    for i in range(n):
        x=S[i%3];p=1.13-.022*i+r.uniform(-.03,.03);x=np.interp(np.arange(0,len(x)-1,p),np.arange(len(x)),x);d=int(min(rate*1.25,len(x)/SR)*SR);x=x[:d]*np.interp(np.arange(d),[0,at*.3,at,d*.5,d],[0,.12,1,.8,0]);a=int(t*SR);g=(.7+.3*min(1,i/2))*(1-.6*(i/n)**1.5);L[a:a+d]+=x*g
        h=1900;b=np.convolve(np.diff(r.normal(size=h+13)),np.hanning(12),'same')[:h];j=max(0,a-900);L[j:j+h]+=b/b.std()*np.hanning(h)*br*g;t+=rate*(1+.03*i)*r.uniform(.93,1.07)
    return L[:int((t+.15)*SR)]
for who,n,rate in((('blake',7,.2),('girl',8,.19),('boy',7,.19))):
    best=(-1,)
    if who in sys.argv[1:]: continue
    for word in('Hah!','Ha!','Heh!','Huh!'):
        S=syll(who,word)
        for br,at in itertools.product((.008,.022),(500,1200)):
            L=build(S,n,rate,br,at);g=hear(L);w=D.words(g);q=len([v for v in w if re.fullmatch(r'(ha|hah|heh|he|hee|ho|haha)+',v)])/max(4,len(w))
            if q>best[0]: best=(q,L,word,br,at,g)
        if best[0]>=.95: break
    sf.write(f'{R}/build/laughs/{who}.wav',best[1],SR);print(who,round(best[0],2),best[2:],flush=True)
x,_=sf.read(R+'/build/laughs/boy.wav');y=np.interp(np.arange(0,len(x)-1,.86),np.arange(len(x)),x);sf.write(R+'/build/laughs/funny.wav',y,SR);print('funny',hear(y))  # Tyler's voice has no clean 'ha': a lower take
