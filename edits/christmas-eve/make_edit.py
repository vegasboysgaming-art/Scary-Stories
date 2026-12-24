"""Fast-cut cozy photo edit. Usage: python make_edit.py out.mp4 ["line one\\nline two"]   needs numpy, pillow, ffmpeg"""
import sys,os,glob,wave,subprocess,tempfile
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
D=os.path.dirname(os.path.abspath(__file__)); W,H,FPS,SR=1080,1920,30,48000
HOLD,LOOPS=8,4                       # 8 frames a photo = a cut every 0.27s
TEXT=(sys.argv[2] if len(sys.argv)>2 else "it’s officially\\nChristmas Eve btw").replace('\\n','\n')
ROT={'01':90}                        # photo is stored sideways
FOCUS={'01':(.5,.45),'02':(.62,.5),'03':(.5,.75),'04':(1,.5),'05':(.22,.5),'06':(.45,.5),'08':(.75,.5),'09':(.5,.35),'10':(0,.5),'11':(.42,.5),'12':(.38,.5),'13':(.2,.5),'14':(.4,.5)}
GAIN={'02':.72,'04':.78,'14':.75,'13':.8,'11':1.35,'03':.9,'08':.85}
def photo(p):
    k=os.path.basename(p)[:2]; im=Image.open(p).convert('RGB')
    if k in ROT: im=im.rotate(ROT[k],expand=True)
    w,h=im.size; m=min(w,h); fx,fy=FOCUS.get(k,(.5,.5)); x,y=int((w-m)*fx),int((h-m)*fy)
    im=im.crop((x,y,x+m,y+m)).resize((W,W),Image.LANCZOS)
    a=np.asarray(im).astype('f4')/255*GAIN.get(k,1)
    glow=np.asarray(im.filter(ImageFilter.GaussianBlur(22))).astype('f4')/255*GAIN.get(k,1)
    a=1-(1-np.clip(a,0,1))*(1-.16*np.clip(glow,0,1))           # soft bloom round the lights
    a=np.clip(a,0,1)**1.12*np.array([1.05,.97,.80])+np.array([.018,.010,.006])   # warm grade, lifted blacks
    a+=np.random.default_rng(int(k)).normal(0,.012,(W,W,1))
    out=Image.new('RGB',(W,H)); out.paste(Image.fromarray((np.clip(a,0,1)*255).astype('uint8')),(0,(H-W)//2)); return out
def caption(im):
    f=ImageFont.truetype(D+'/TikTokSans.ttf',50); v=[{'Weight':600}.get(a['name'].decode() if isinstance(a['name'],bytes) else a['name'],a['default']) for a in f.get_variation_axes()]; f.set_variation_by_axes(v)
    kw=dict(font=f,anchor='mm',align='center',spacing=4)
    sh=Image.new('L',(W,H)); ImageDraw.Draw(sh).multiline_text((W//2+1,H//2+3),TEXT,fill=190,**kw); im.paste((0,0,0),(0,0),sh.filter(ImageFilter.GaussianBlur(4)))
    ImageDraw.Draw(im).multiline_text((W//2,H//2),TEXT,fill=(255,250,150),stroke_width=1,stroke_fill=(60,50,10),**kw); return im
def sound(n):
    """Original music: slow bells over a warm drone. Notes wrap past the end so the video loops cleanly."""
    mix=np.zeros((n,2)); bar=n/SR/4; hz=lambda m:440*2**((m-69)/12)
    def add(at,x,pan):
        i=(int(at*SR)+np.arange(len(x)))%n; np.add.at(mix[:,0],i,x*np.cos(pan*np.pi/2)); np.add.at(mix[:,1],i,x*np.sin(pan*np.pi/2))
    for b,ch in enumerate([(41,53,60,64,69),(38,50,57,60,65),(46,53,58,62,69),(36,48,55,62,64)]):     # Fmaj7 Dm7 Bbmaj7 Cadd9
        t=np.arange(int((bar+2.4)*SR))/SR; env=np.clip(t/1.6,0,1)*np.clip((bar+2.4-t)/2.4,0,1)
        for j,m in enumerate(ch):
            for det,pan in((-.05,.25),(.05,.75)):
                f=hz(m+det); add(b*bar,sum(np.sin(2*np.pi*f*q*t+j+q)/q**2.2 for q in(1,2,3,4))*env*(.05 if j else .075)*(1+.12*np.sin(2*np.pi*.4*t+j)),pan)
    tune=[(0,81),(.375,84),(.75,79),(1,77),(1.5,76),(1.75,81),(2,82),(2.375,81),(2.75,77),(3,79),(3.5,76),(3.75,72)]
    for at,m in tune:
        t=np.arange(int(4.5*SR))/SR; f=hz(m)
        x=sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t*d) for r,a,d in((1,1,1.1),(2,.45,1.7),(3.01,.16,3.2),(5.4,.07,7)))*np.clip(t/.004,0,1)*.13
        pan=.5+.25*np.sin(m); add(at*bar,x,pan)
        for e in(1,2,3): add(at*bar+.4*e,x*.34**e,1-pan if e%2 else pan)
    spec=np.fft.rfft(mix,axis=0); r=np.random.default_rng(5); k=np.arange(int(2.6*SR))/SR                  # circular reverb
    for c in(0,1):
        ir=r.normal(size=len(k))*np.exp(-k*2.6); ir=np.convolve(ir,np.ones(10)/10,'same'); ir/=np.sqrt((ir**2).sum()); mix[:,c]+=.42*np.fft.irfft(spec[:,c]*np.fft.rfft(ir,n),n)
    cr=np.zeros(n); cr[r.integers(0,n,150)]=r.uniform(-1,1,150); cr=np.convolve(cr,np.hanning(14),'same')                 # faint record crackle
    mix+=cr[:,None]*.012; return mix/np.abs(mix).max()*.89
pics=sorted(glob.glob(D+'/photos/*.jpg')); fr=[caption(photo(p)).tobytes() for p in pics]; N=len(pics)*HOLD*LOOPS
tmp=tempfile.mkdtemp(); w=wave.open(tmp+'/a.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((sound(N*SR//FPS)*32767).astype('<i2').tobytes()); w.close()
ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i',tmp+'/a.wav','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p',
  '-vf','scale=out_color_matrix=bt709','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-af','volume=-1dB','-c:a','aac','-b:a','192k','-movflags','+faststart',sys.argv[1]],stdin=subprocess.PIPE)
for i in range(N): ff.stdin.write(fr[i//HOLD%len(fr)])
ff.stdin.close(); assert ff.wait()==0
