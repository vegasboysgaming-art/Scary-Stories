"""Usage: make_video.py story.json out.mp4 --models DIR   (DIR holds model.onnx, voices.bin)"""
import argparse, json, subprocess, tempfile, os, re, shutil, multiprocessing as mp
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H,FPS,SR=1080,1920,24,24000
F="/usr/share/fonts/truetype/"
rng=np.random.default_rng(7)

from scenes import ART, LIVE, MOODS, tint
import sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'series'))
from dialogue import say, music

def main():
    a=argparse.ArgumentParser(); a.add_argument('story'); a.add_argument('out'); a.add_argument('--models',required=True); a=a.parse_args()
    st=json.load(open(a.story)); from kokoro_onnx import Kokoro
    k=Kokoro(a.models+'/model.onnx',a.models+'/voices.bin')
    audio=[np.zeros(int(.5*SR))]; pos=.5; caps=[]; spans=[]; stings=[]
    vt=tempfile.mkdtemp(); talk=[]
    for s in st['scenes']:
        t0=0 if not spans else pos
        if s.get('sting'): stings.append(pos)
        for ln in s['lines']:
            # a line is plain text (the story's teller) or {"who","emotion","text","pause"}
            if isinstance(ln,str): ln={'text':ln}
            x=say(k,ln.get('who',st.get('teller','narrator')),ln.get('emotion',s.get('emotion','neutral')),ln['text'],vt)
            if ln.get('pause'): audio.append(np.zeros(int(ln['pause']*SR))); pos+=ln['pause']
            ln=ln['text']; dur=len(x)/SR; talk.append((pos,pos+dur))
            ws=ln.split(); ch=[]; cur=[]
            for w in ws:
                cur.append(w)
                if len(cur)==4 or re.search(r'[.,!?]$',w): ch.append(' '.join(cur)); cur=[]
            if cur: ch.append(' '.join(cur))
            tot=sum(len(c)+4 for c in ch); t=pos
            for c in ch: e=t+dur*(len(c)+4)/tot; caps.append((t,e,c)); t=e
            gap=.55; audio+=[x,np.zeros(int(gap*SR))]; pos+=len(x)/SR+gap
        audio.append(np.zeros(int(.35*SR))); pos+=.35; spans.append((t0,pos,s))
    audio.append(np.zeros(2*SR)); v=np.concatenate(audio); total=len(v)/SR; spans[-1]=(spans[-1][0],total,spans[-1][2])
    n=len(v); t=np.arange(n)/SR
    bed=sum(np.sin(2*np.pi*f*t+p)*(.6+.4*np.sin(2*np.pi*g*t)) for f,p,g in((55,0,.07),(58.3,1,.05),(82.4,2,.09),(110.7,3,.03)))*.022
    noise=np.convolve(rng.normal(size=n),np.ones(6)/6,'same')
    for x,y,s in spans:
        if s.get('rain'): i,j=int(x*SR),int(y*SR); bed[i:j]+=noise[i:j]*.035
    for x,y,s in spans:
        if s.get('tick'):  # one clock tick a second, in step with the hands (or the digits, which land on zero at the cut)
            q=x if s['art']=='clocks' or 'start' in s else y-int(y-x)
            while q<y-.05:
                i=int(q*SR); u=np.arange(min(int(.09*SR),n-i))/SR; bed[i:i+len(u)]+=(np.sin(2*np.pi*2100*u)*np.exp(-90*u)+.8*np.sin(2*np.pi*760*u)*np.exp(-55*u))*.11; q+=1
    for q in stings:
        m=(t>=q)&(t<q+3); u=t[m]-q
        bed[m]+=sum(np.sin(2*np.pi*f*u) for f in(466,493,523,87))*np.exp(-1.6*u)*np.minimum(1,u*30)*.05
    duck=np.zeros(n)
    for a0,b0 in talk: duck[max(0,int((a0-.2)*SR)):int((b0+.25)*SR)]=1
    w=np.hanning(SR//2); duck=np.convolve(duck,w/w.sum(),'same')
    bed=bed+music(n,.24,st.get('music_key',-5))*(1-.7*duck)
    mix=v*.85+bed*np.minimum(1,(total-t)/2); mix*=.92/np.abs(mix).max()
    tmp=tempfile.mkdtemp(); sf.write(tmp+'/a.wav',mix,SR)
    yy,xx=np.mgrid[0:H,0:W]; vig=(1-.55*np.clip(((xx/W-.5)**2+(yy/H-.5)**2)*2,0,1)).astype('f4')[...,None]
    fog=Image.fromarray((rng.random((14,20))*255).astype('uint8')).resize((W*2,H),Image.BICUBIC)
    fog=np.asarray(fog).astype('f4')/255*np.linspace(0,1,H)[:,None]**2*46
    grain=[rng.normal(0,1.6,(H,W,1)).astype('f4') for _ in range(5)]
    font=ImageFont.truetype(F+"dejavu/DejaVuSerif-Bold.ttf",66); pics=[tint(ART[s['art']](s),s.get('mood',st.get('mood','natural'))) for _,_,s in spans]
    def part(lo,hi,path):
        ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
          '-c:v','libx264','-threads','1','-preset','veryfast','-crf','23','-maxrate','8M','-bufsize','16M','-pix_fmt','yuv420p',path],stdin=subprocess.PIPE)
        for i in range(lo,hi):
            tt=i/FPS; j=next(q for q,(x,y,_) in enumerate(spans) if tt<y or q==len(spans)-1); x0,x1,s=spans[j]
            p=(tt-x0)/(x1-x0); z0,z1=s.get('zoom',[1.02,1.14]); z=z0+(z1-z0)*p; fx,fy=s.get('focus',[.5,.5])
            w,h=W/z,H/z; l=min(max(fx*W-w/2,0),W-w); u=min(max(fy*H-h/2,0),H-h)
            pic=pics[j]
            if s['art'] in LIVE: pic=pic.copy(); LIVE[s['art']](ImageDraw.Draw(pic),s,tt-x0,x1-tt)
            im=pic.resize((W,H),Image.BILINEAR,box=(l,u,l+w,u+h))
            if s.get('rain'):
                d=ImageDraw.Draw(im); r=np.random.default_rng(i)
                for X,Y,L in zip(r.integers(0,W,110),r.integers(-50,H,110),r.integers(30,80,110)): d.line([X,Y,X-L//6,Y+L],fill=(82,94,116),width=2)
            if s.get('snow'):
                d=ImageDraw.Draw(im); r=np.random.default_rng(11)
                for X,Y,R,V in zip(r.integers(0,W,150),r.integers(0,H,150),r.integers(2,7,150),r.integers(90,260,150)):
                    a0=(X+25*np.sin(tt+X))%W; b0=(Y+V*tt)%H; d.ellipse([a0-R,b0-R,a0+R,b0+R],fill=(176,184,196))
            o=int(tt*22)%W; f=np.asarray(im).astype('f4')+fog[:,o:o+W,None]*s.get('fog',1)
            fade=min(1,(tt-x0)/.35,(x1-tt)/.25 if j<len(spans)-1 else (total-tt)/1.2)
            flick=1-.05*(np.sin(tt*13)*np.sin(tt*7.3)>.5)
            im=Image.fromarray(np.clip(np.multiply(np.add(np.multiply(f,vig,out=f),grain[i%5],out=f),max(0,fade)*flick,out=f),0,255,out=f).astype('uint8'))
            c=next((c for c in caps if c[0]<=tt<c[1]),None)
            if c:
                d=ImageDraw.Draw(im); L=['']
                for wd in c[2].split():
                    if d.textlength(L[-1]+' '+wd,font=font)>900: L.append(wd)
                    else: L[-1]=(L[-1]+' '+wd).strip()
                d.multiline_text((W//2,1480),'\n'.join(L),font=font,fill=(245,240,230),stroke_width=6,stroke_fill=(0,0,0),anchor='mm',align='center',spacing=14)
            ff.stdin.write(im.tobytes())
        ff.stdin.close(); assert ff.wait()==0
    # render slices in parallel (one process per core), then join them and add the audio
    n=max(1,os.cpu_count() or 1); N=int(total*FPS); cut=[N*q//n for q in range(n+1)]; ctx=mp.get_context('fork')
    ps=[ctx.Process(target=part,args=(cut[q],cut[q+1],f'{tmp}/{q}.mp4')) for q in range(n)]
    [x.start() for x in ps]; [x.join() for x in ps]; assert all(x.exitcode==0 for x in ps),'render failed'
    open(tmp+'/l.txt','w').write(''.join(f"file '{q}.mp4'\n" for q in range(n)))
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-i',tmp+'/l.txt','-i',tmp+'/a.wav','-map','0:v','-map','1:a','-c:v','copy',
      '-af','loudnorm=I=-15:TP=-1.5,aresample=48000','-c:a','aac','-b:a','160k','-shortest','-movflags','+faststart',a.out],check=True)
    shutil.rmtree(tmp); print(f'{a.out}: {total:.1f}s')
main()
