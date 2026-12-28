"""In This Town episodes: python make_town.py stories/NNN-town-slug.json videos/NNN-town-slug.mp4
Voices come from series/, the 3D block characters from blocks/. Add --stills PREFIX for one picture per scene."""
import sys,os,json,re,subprocess,tempfile,shutil
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')  # threaded BLAS makes the mixing step take minutes
import numpy as np, soundfile as sf
here=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,here+'/series')
from dialogue import say,music
SR,FPS=24000,24
st=json.load(open(sys.argv[1])); tmp=tempfile.mkdtemp(); pos=.25; seg=[]; cues=[]; caps=[]; spans=[]; knocks=[]
for s in st['scenes']:
    t0=pos if spans else 0
    for l in s['lines']:
        x=say(None,l.get('who',st.get('teller','narrator')),l.get('emotion','neutral'),l['text'],tmp); pos+=l.get('pause',0); d=len(x)/SR-.25
        seg.append((pos,x)); cues.append({'start':pos,'end':pos+d,'emotion':l.get('emotion','neutral'),'who':l.get('who','narrator')})
        ch=[];cur=[]
        for w in l['text'].split():
            cur.append(w)
            if len(cur)==3 or re.search(r'[.,!?]$',w): ch.append(' '.join(cur)); cur=[]
        if cur: ch.append(' '.join(cur))
        tot=sum(len(c)+3 for c in ch); t=pos
        for c in ch: e=t+d*(len(c)+3)/tot; caps.append((t,e,c)); t=e
        pos+=d+.28
    for j in range(s.get('knock',0)): knocks.append((pos+.1+j*.27,s.get('deep',False)))
    if s.get('knock'): pos+=.45+.27*s['knock']
    pos+=.12; spans.append({'start':t0,'end':pos,'scene':s})
total=pos+1.1; spans[-1]['end']=total; n=int(total*SR); v=np.zeros(n+SR); talk=np.zeros(n)
for p,x in seg: i=int(p*SR); v[i:i+len(x)]+=x; talk[max(0,i-SR//5):i+len(x)]=1
v=v[:n]; N=int(total*FPS); h=SR//FPS; env=np.array([np.sqrt((v[i*h:(i+1)*h]**2).mean()) for i in range(N)]); env=np.clip((env/np.percentile(env[env>.01],90)-.12)*1.1,0,1)
w=np.hanning(SR//2); talk=np.convolve(talk,w/w.sum(),'same'); mix=v*.9+music(n,.26,st.get('music_key',0))*(1-.7*talk)*np.minimum(1,np.arange(n)[::-1]/SR)
for p,deep in knocks:  # a knock on shell (or, deep, on the sky)
    u=np.arange(int(.5*SR))/SR; f=95 if deep else 620; y=(np.sin(2*np.pi*f*u)+.5*np.sin(2*np.pi*f*1.58*u))*np.exp(-u*(11 if deep else 55))*np.minimum(1,u*900)+np.random.default_rng(4).normal(size=len(u))*np.exp(-u*190)*.35
    i=int(p*SR); y=y[:max(0,n-i)]; mix[i:i+len(y)]+=y*(.5 if deep else .3)
mix*=.92/np.abs(mix).max(); sf.write(tmp+'/a.wav',mix,SR)
json.dump({'w':720,'h':1280,'fps':FPS,'spans':spans,'cues':cues,'caps':caps,'mouth':[round(float(q),2) for q in env]},open(tmp+'/d.json','w'))
node=['node',here+'/blocks/render.js',tmp+'/d.json']
if '--stills' in sys.argv: subprocess.run(node+[sys.argv[-1],'--stills',','.join(str(int((q['start']*.25+q['end']*.75)*FPS)) for q in spans)],check=True); sys.exit()
W=4; cut=[N*q//W for q in range(W+1)]; ps=[subprocess.Popen(node+[f'{tmp}/{q}.mp4',str(cut[q]),str(cut[q+1])]) for q in range(W)]
assert all([p.wait()==0 for p in ps]),'render failed'
open(tmp+'/l.txt','w').write(''.join(f"file '{q}.mp4'\n" for q in range(W)))
subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-i',tmp+'/l.txt','-i',tmp+'/a.wav','-map','0:v','-map','1:a','-c:v','copy','-af','loudnorm=I=-15:TP=-1.5,aresample=48000','-c:a','aac','-b:a','160k','-shortest','-movflags','+faststart',sys.argv[2]],check=True)
shutil.rmtree(tmp); print(f'{sys.argv[2]}: {total:.1f}s')
