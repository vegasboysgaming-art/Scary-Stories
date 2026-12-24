"""audio.py story.json workdir  ->  workdir/a.wav and workdir/timeline.json (scene times, cue times, word times)"""
import sys,os,json,re,tempfile
import numpy as np, soundfile as sf
here=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,here+'/../series')
import dialogue as D
from dialogue import say,music,SR
norm=lambda w: re.sub(r"[^a-z0-9]","",w.lower())
def word_times(x,text):
    """Start/end of each scripted word, taken from the speech checker; falls back to an even spread."""
    ws=text.split(); dur=len(x)/SR; y=np.interp(np.arange(0,len(x),1.5),np.arange(len(x)),x).astype('float32')
    D.heard_ok(np.zeros(SR),'x') if 'w' not in D._X else None
    got=[(norm(w.word),w.start-.25,w.end-.25) for s in D._X['w'].transcribe(np.pad(y,4000),word_timestamps=True,language='en')[0] for w in s.words]
    import difflib; at={}
    for a,b,n in difflib.SequenceMatcher(None,[norm(w) for w in ws],[g[0] for g in got],autojunk=False).get_matching_blocks():
        for q in range(n): at[a+q]=max(0,got[b+q][1])
    known=[(0,0.)]+sorted((i,t) for i,t in at.items() if i)+[(len(ws),dur-.25)]
    pos=np.interp(np.arange(len(ws)+1),[k[0] for k in known],[k[1] for k in known])
    return [(w,float(pos[i]),float(pos[i+1])) for i,w in enumerate(ws)]
def main(p,out):
    st=json.load(open(p)); os.makedirs(out,exist_ok=True); pos=.25; seg=[]; T=[]; tmp=tempfile.mkdtemp()
    for s in st['scenes']:
        a=0 if not T else pos; words=[]
        if T: pos+=.3
        for ln in s['lines']:
            x=say(None,st['teller'],s.get('emotion','neutral'),ln,tmp); seg.append((pos,x))
            words.append([(w,pos+b,pos+e) for w,b,e in word_times(x,ln)]); pos+=len(x)/SR+.12
        pos+=.25 if s['id']!='end' else 3.2
        flat=[w for l in words for w in l]; T.append({'id':s['id'],'start':a,'end':pos,'count':s.get('count'),'words':words,
            'cues':{k:next(w[1] for w in flat if norm(w[0])==norm(v)) for k,v in s['cues'].items()}})
    total=pos; n=int(total*SR); t=np.arange(n)/SR; v=np.zeros(n+SR*2); duck=np.zeros(n); g=np.random.default_rng(7)
    for a,x in seg: i=int(a*SR); v[i:i+len(x)]+=x; duck[max(0,i-SR//5):i+len(x)]=1
    w=np.hanning(SR//2); duck=np.convolve(duck,w/w.sum(),'same'); fx=np.zeros(n+SR*12); S={s['id']:s for s in T}
    def put(at,x,gain): i=max(0,int(at*SR)); x=x[:len(fx)-i]; fx[i:i+len(x)]+=x*gain
    def noise(d,lo,hi):
        N=int(d*SR); X=np.fft.rfft(g.normal(size=N)); f=np.fft.rfftfreq(N,1/SR); X*=(f>lo)*(f<hi)/np.maximum(f,30)**.5; y=np.fft.irfft(X,N); return y/np.abs(y).max()
    u=lambda d: np.arange(int(d*SR))/SR
    def vanish(at):
        z=u(.55); put(at-.5,noise(.55,300,7000)*(z/.55)**3*(z<.52),.30)                 # air sucked in
        z=u(1.4); put(at,np.sin(2*np.pi*(38*z+26*(1-np.exp(-7*z))))*np.exp(-3*z),.55)       # sub drop
        z=u(2.2); put(at,sum(np.sin(2*np.pi*f*z)*np.exp(-d*z) for f,d in((1870,3),(2790,4),(4130,6),(5310,8)))/4,.10)  # metal ring
    def boom(at,gain=.7,d=3.5): z=u(d); put(at,(noise(d,20,260)*.8+np.sin(2*np.pi*(30*z+20*(1-np.exp(-5*z))))*.7)*np.exp(-1.3*z)*np.minimum(1,z*60),gain)
    def swell(a,b,lo,hi,gain): z=u(b-a); put(a,noise(b-a,lo,hi)*np.sin(np.pi*np.clip(z/(b-a),0,1))**.6,gain)
    for k in('hook','plane','road','tower','core'): vanish(S[k]['cues']['vanish'])
    swell(S['plane']['cues']['vanish'],S['plane']['end'],150,1800,.26); swell(S['road']['start'],S['road']['end'],60,900,.22)
    swell(S['tower']['cues']['fall']-.2,S['tower']['end']+.8,25,700,.5); boom(S['tower']['cues']['fall']+.9,.55)
    b=S['body']; q=b['start']+.2
    while q<b['end']-.2:                                                                     # heartbeat slows once the iron is gone
        for o,gg in((0,.6),(.2,.4)): z=u(.25); put(q+o,np.sin(2*np.pi*(48*z+3*(1-np.exp(-30*z))))*np.exp(-16*z),gg)
        q+=.85 if q<b['cues']['drain'] else 1.35
    swell(S['core']['cues']['vanish'],S['core']['end']+.4,18,160,.6)
    c=S['back']['cues']['back']; boom(c,.45,2); z=u(3); put(c,sum(np.sin(2*np.pi*f*z) for f in(60,120,180,240))/4*np.exp(-1.1*z)*((z*9%1)>.35),.12)  # mains hum stutters on
    c=S['shock']['cues']['back']; boom(c,.8); swell(S['shock']['cues']['wave'],total,18,130,.6)
    e=S['end']['start']; q=e+.1
    while q<total-.1: z=u(.05); put(q,np.sin(2*np.pi*1500*z)*np.exp(-90*z),.16); q+=1       # clock, one tick a second
    m=music(n,.26,st['music_key'])*(1-.65*duck); 
    # the music drops out the moment the metal goes, then creeps back
    for k in('hook','core'): a=S[k]['cues']['vanish']; m*=1-np.where((t>a)&(t<a+1.6),1-(np.clip((t-a)/1.6,0,1))**2,0)
    mix=v[:n]*.95+fx[:n]*.5*(1-.35*duck)+m; mix*=np.minimum(1,(total-t)/.25); mix=np.tanh(mix*1.3); mix*=.9/np.abs(mix).max(); sf.write(out+'/a.wav',mix,SR)
    json.dump({'total':total,'scenes':T},open(out+'/timeline.json','w'),indent=1); print(f'{total:.1f}s',[(s['id'],round(s['start'],1)) for s in T])
main(*sys.argv[1:3])
