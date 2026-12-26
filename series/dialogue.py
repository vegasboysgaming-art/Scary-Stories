"""dialogue.py scenes/NAME.json  ->  audio/NAME.wav, NAME.mp4 (preview cards), NAME.timeline.json (cue times for mouth movement)
Voices come only from voices.json, so a character always sounds the same. Lines: {"who","emotion","text","pause"}."""
import sys,os,re,json,subprocess,tempfile,hashlib,difflib
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
from PIL import Image,ImageDraw,ImageFont
SR=24000; here=os.path.dirname(os.path.abspath(__file__)); V=json.load(open(here+'/voices.json'))
def base_say(k,who,emo,text,tmp):
    """Plain engine. Only used to make each character's reference clip (refs/*.flac)."""
    c=V['characters'][who]; e=V['emotions'][emo]; z=V['emotion_scale'][who]
    style=sum(w*k.get_voice_style(n) for n,w in c['voice'].items())  # a fixed blend of voices is the character's identity
    x,_=k.create(text,voice=style.astype('float32'),speed=c['speed']*(1+(e['speed']-1)*z),lang='en-us')
    nz=np.where(np.abs(x)>.01)[0]; x=x[max(0,nz[0]-500):nz[-1]+2000]
    sf.write(tmp+'/i.wav',x,SR); r=2**((c['pitch']+e['pitch']*z)/12)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',tmp+'/i.wav','-af',f'rubberband=pitch={r:.6f}:pitchq=quality:formant=preserved,highpass=f=70,equalizer=f=220:t=q:w=1:g=1.5,equalizer=f=6500:t=q:w=1.2:g=-3,acompressor=threshold=-20dB:ratio=2:attack=8:release=120',tmp+'/o.wav'],check=True)
    y,_=sf.read(tmp+'/o.wav'); loud=np.sqrt((y[np.abs(y)>.02]**2).mean()); return y/loud*.13*(1+(e['gain']-1)*z)
_X={}
_N={str(i):w for i,w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split())}|{'30':'thirty','40':'forty','50':'fifty','60':'sixty','70':'seventy','80':'eighty','90':'ninety','100':'hundred'}
def words(t): return [_N.get(w,w) for w in re.sub(r"[^a-z0-9 ]","",t.lower().replace("-"," ")).split()]
def heard_ok(x,text):
    """Transcribe the line and compare it with the script."""
    if 'w' not in _X:
        from faster_whisper import WhisperModel
        _X['w']=WhisperModel(os.path.expanduser('~/.scary/whisper'),device='cpu',compute_type='int8')
    y=np.interp(np.arange(0,len(x),1.5),np.arange(len(x)),x).astype('float32'); got=' '.join(q.text for q in _X['w'].transcribe(np.pad(y,4000))[0])
    return difflib.SequenceMatcher(None,''.join(words(text)),''.join(words(got))).ratio(),got.strip()
def say(k,who,emo,text,tmp):
    """Expressive speech in the character's permanent voice, checked against the script and cached."""
    c=V['characters'][who]; z=V['emotion_scale'][who]; g=1+(V['emotions'][emo]['gain']-1)*z; ex=.5+(V['emotions'][emo]['exaggeration']-.5)*z
    ref=f'{here}/refs/{who}.flac'; h=hashlib.sha1(open(ref,'rb').read()+f'{text}|{ex:.3f}|v1'.encode()).hexdigest()
    cd=os.path.expanduser('~/.scary/cache'); os.makedirs(cd,exist_ok=True); cf=f'{cd}/{h}.npy'
    if os.path.exists(cf): x=np.load(cf)
    else:
        from expressive import Expressive
        if 'e' not in _X: _X['e']=Expressive()
        best=(0,None,'')
        for e2,pen in ((ex,1.2),(ex*.85,1.25),(.5,1.3),(.4,1.15)):
            try: x=_X['e'].say((who,sf.read(ref)[0]),text,e2,pen)
            except RuntimeError: continue
            q,got=heard_ok(x,text); a,b=words(text),words(got)
            if not b or a[0]!=b[0] or a[-1]!=b[-1]: q-=.12  # stray sound before or after the line
            if q>best[0]: best=(q,x,got)
            if q>=.9: break
        q,x,got=best
        if q<.75: raise RuntimeError(f'line failed the listening check ({q:.2f}): {text!r} heard {got!r}')
        if q<.9: print(f'CHECK {q:.2f}: {text!r} heard {got!r}',flush=True)
        nz=np.where(np.abs(x)>.012)[0]; x=x[max(0,nz[0]-700):nz[-1]+2400].astype('float64'); f=min(480,len(x)//4); x[:f]*=np.linspace(0,1,f); x[-f:]*=np.linspace(1,0,f); np.save(cf,x)
    return room(x/np.sqrt((x[np.abs(x)>.02]**2).mean())*.13*g)
def room(y):
    """A small, quiet room, so the voice does not sound like it is floating in a vacuum."""
    g=np.random.default_rng(5); n=int(.28*SR); ir=g.normal(size=n)*np.exp(-np.arange(n)/SR*22); ir[:int(.006*SR)]=0
    ir=np.convolve(ir,np.ones(5)/5,'same'); ir/=np.sqrt((ir**2).sum()); N=len(y)+n
    return np.pad(y,(0,n))+np.fft.irfft(np.fft.rfft(y,N)*np.fft.rfft(ir,N),N)*.13
def music(n,energy,key=0):
    """Original slow ambient piece (written for this project) with a long reverb tail."""
    rng=np.random.default_rng(3); m=np.zeros(n+SR*8); t=np.arange(SR*8)/SR
    for b,ch in enumerate([(57,60,64,71),(53,57,60,67),(48,55,64,67),(52,55,59,66)]*(n//(SR*16)+2)):
        s=b*SR*4
        if s>=n: break
        for q in ch: f=440*2**((q+key-69)/12); m[s:s+len(t)]+=sum(np.sin(2*np.pi*f*d*t) for d in(.997,1.003))*np.sin(np.pi*t/8)**2*.05
        for j,q in enumerate((ch[3]+12,ch[1]+12,ch[2]+12)):
            f=440*2**((q+key-69)/12); a=s+int(j*SR*1.33); L=min(SR*3,len(m)-a); u=np.arange(L)/SR; m[a:a+L]+=np.sin(2*np.pi*f*u)*np.exp(-1.8*u)*np.minimum(1,u*60)*.09
    ir=rng.normal(size=SR*3)*np.exp(-np.arange(SR*3)/SR*1.7); ir=np.convolve(ir,np.ones(8)/8,'same'); ir/=np.sqrt((ir**2).sum())
    N=len(m)+len(ir); m=(m*.6+np.fft.irfft(np.fft.rfft(m,N)*np.fft.rfft(ir,N),N)[:len(m)]*.5)[:n]
    return m/np.abs(m).max()*energy
def main(p):
    sc=json.load(open(p)); name=os.path.splitext(os.path.basename(p))[0]; tmp=tempfile.mkdtemp(); out=here+'/audio/'+name
    M=os.path.expanduser('~/.scary/models'); k=Kokoro(M+'/model.onnx',M+'/voices.bin'); pos=sc.get('intro',1.5); tl=[]; seg=[]
    for l in sc['lines']:
        y=say(k,l['who'],l.get('emotion','neutral'),l['text'],tmp); pos+=l.get('pause',.35)
        seg.append((int(pos*SR),y)); tl.append({**l,'start':round(pos,3),'end':round(pos+len(y)/SR,3)}); pos+=len(y)/SR
    n=int((pos+sc.get('outro',2.5))*SR); v=np.zeros(n)
    for s,y in seg: v[s:s+len(y)]+=y
    if sc.get('music',True):
        talk=np.zeros(n)
        for s,y in seg: talk[max(0,s-SR//5):s+len(y)+SR//4]=1
        w=np.hanning(SR//2); talk=np.convolve(talk,w/w.sum(),'same'); v=v+music(n,.30)*(1-.72*talk)*np.minimum(1,np.arange(n)[::-1]/SR/2)
    v*=.89/max(.89,np.abs(v).max()); sf.write(out+'.wav',v,SR); json.dump(tl,open(out+'.timeline.json','w'),indent=1)
    F='/usr/share/fonts/truetype/dejavu/DejaVuSans'; C={'boy':(90,170,255),'girl':(255,140,190),'funny':(255,200,70),'mysterious':(150,130,230),'villain':(210,70,70),'narrator':(190,190,190),'sister':(110,210,180)}
    def card(l,i):
        im=Image.new('RGB',(1280,720),(16,16,24)); d=ImageDraw.Draw(im)
        if l:
            d.rectangle([0,0,18,720],fill=C[l['who']]); d.text((90,170),V['characters'][l['who']]['label'],font=ImageFont.truetype(F+'-Bold.ttf',62),fill=C[l['who']])
            d.text((92,255),l.get('emotion','neutral'),font=ImageFont.truetype(F+'.ttf',34),fill=(160,162,176)); f=ImageFont.truetype(F+'.ttf',46); L=['']
            for w in l['text'].split():
                if d.textlength(L[-1]+' '+w,font=f)>1080: L.append(w)
                else: L[-1]=(L[-1]+' '+w).strip()
            d.multiline_text((90,345),'\n'.join(L),font=f,fill=(240,240,245),spacing=16)
        else: d.text((640,360),sc['title'],font=ImageFont.truetype(F+'-Bold.ttf',58),fill=(240,240,245),anchor='mm')
        im.save(f'{tmp}/{i}.png'); return f"file '{tmp}/{i}.png'\n"
    s=card(None,0)+f"duration {tl[0]['start']}\n"
    for i,l in enumerate(tl): s+=card(l,i+1)+f"duration {(tl[i+1]['start'] if i+1<len(tl) else n/SR)-l['start']:.3f}\n"
    open(tmp+'/l.txt','w').write(s+f"file '{tmp}/{len(tl)}.png'\n")
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i',tmp+'/l.txt','-i',out+'.wav','-vf','fps=24,tpad=stop_mode=clone:stop_duration=10','-c:v','libx264','-preset','veryfast','-tune','stillimage','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-ar','48000','-t',str(n/SR),'-movflags','+faststart',out+'.mp4'],check=True)
    print(name,f'{n/SR:.1f}s, {len(tl)} lines')
if __name__=='__main__': main(sys.argv[1])
