import sys,numpy as np,cv2,OpenEXR,subprocess,multiprocessing as mp,os
EXR,OUT=sys.argv[1:3]; STILLS=[float(x) for x in sys.argv[3:]]
W,H,FPS,DUR=1080,1920,30,15.0; N=int(FPS*DUR); FOC=(H/2)/np.tan(np.radians(37)); cv2.setNumThreads(1)
ch=OpenEXR.File(EXR,separate_channels=True).channels(); g=lambda s:next(v.pixels for k,v in ch.items() if k.endswith(s)).astype('f4')
rgb=np.stack([g('Combined.R'),g('Combined.G'),g('Combined.B')],-1); z=next(v.pixels for k,v in OpenEXR.File(EXR.replace('.exr','_z.exr'),separate_channels=True).channels().items() if k.endswith('Combined.R')).astype('f4'); z[z<.05]=1e5
h,w=z.shape; ppd=w/np.pi
lon=np.linspace(-np.pi/2,np.pi/2,w)[None]; lat=np.linspace(np.pi/4,-np.pi/4,h)[:,None]
# sky: grey-beige, warmer and darker towards the left (town glow)
m=np.clip((lon+1.0)/1.3,0,1); m=m*m*(3-2*m); sky=(np.array([.150,.120,.098])*(1-m[...,None])+np.array([.215,.198,.180])*m[...,None])*(1-.28*np.clip(lat/.8,0,1))[...,None]*np.ones((h,1,1)); sky=sky.astype('f4')
br=np.clip(rgb,0,12)*(rgb.max(-1,keepdims=True)>.9); glow=0
def blur(a,s):
    k=max(1,int(s*ppd/6)); q=cv2.resize(a,(w//k,h//k),interpolation=cv2.INTER_AREA); return cv2.resize(cv2.GaussianBlur(q,(0,0),s*ppd/k),(w,h),interpolation=cv2.INTER_CUBIC)
for s,a in((.006,.22),(.025,.30),(.09,.55),(.25,.5)): glow=glow+blur(br,s)*a
f=np.exp(-np.minimum(z,1e4)/105)[...,None]; f[z>1e4]=0
pan=np.minimum(rgb,6)*f+sky*(1-f)+glow
z=np.minimum(z,1e4)
lum=blur(pan,.03)
def sm(x): x=np.clip(x,0,1); return x*x*x*(x*(6*x-15)+10)
def hand(t,s,a): r=np.random.default_rng(s); return a*sum(r.uniform(.5,1)*np.sin(2*np.pi*fr*t+r.uniform(0,6.3))*k for fr,k in((.17,1),(.41,.55),(.93,.25),(2.1,.09),(4.3,.03)))
def cam(t):
    y=33+4.5*sm(t/5.5)-81*sm((t-5.0)/8.6)+hand(t,1,.55); p=.8-1.1*sm((t-6)/5)+hand(t,2,.5); r=-1.2+1.6*sm((t-5)/8)+hand(t,3,.45); y,p,r=np.radians([y,p,r])
    fw=np.array([np.sin(y)*np.cos(p),np.cos(y)*np.cos(p),np.sin(p)]); rt=np.array([np.cos(y),-np.sin(y),0]); up=np.cross(rt,fw)
    return np.stack([rt*np.cos(r)+up*np.sin(r),up*np.cos(r)-rt*np.sin(r),fw])
gx,gy=np.meshgrid((np.arange(W)-W/2+.5)/FOC,(H/2-np.arange(H)-.5)/FOC); ray=np.stack([gx,gy,np.ones_like(gx)],-1).astype('f4')
def maps(t):
    d=ray@cam(t).astype('f4'); lo=np.arctan2(d[...,0],d[...,1]); la=np.arctan2(d[...,2],np.hypot(d[...,0],d[...,1]))
    return ((lo/np.pi+.5)*w-.5).astype('f4'),((.5-la/(np.pi/2))*h-.5).astype('f4')
# snow: particles in wrapped boxes around the camera; (count, half-size m, flake radius m)
G=np.random.default_rng(4); LAY=[(42000,24,.026),(15000,9,.0125),(3000,3.2,.0075)]
P=[(G.uniform(-1,1,(n,3))*b,G.uniform(.75,1.3,n),G.uniform(0,6.3,(n,2)),np.exp(G.normal(-.22,.42,n)).clip(.35,2.4)) for n,b,_ in LAY]
def pos(q,b,t):
    p,s,ph,_=q; gust=1+.35*np.sin(t*.7); x=p+np.stack([(-1.5*t-.5*np.sin(t*.7))*s+.18*np.sin(1.7*t+ph[:,0]),-.35*t*s+.18*np.cos(1.4*t+ph[:,1]),-1.55*t*s],1); return (x+b)%(2*b)-b
def proj(x,C): c=x@C.T; return c[:,0]/c[:,2]*FOC+W/2,H/2-c[:,1]/c[:,2]*FOC,c[:,2]
def frame(i,t=None):
    t=i/FPS if t is None else t; acc=0; S=8 if 5.8<t<13 else 3; sh=.6/FPS
    for k in range(S): a,b=maps(t+(k/(S-1)-.5)*sh); acc=acc+cv2.remap(pan,a,b,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    im=acc/S; mx,my=maps(t); dep=cv2.remap(z,mx,my,cv2.INTER_NEAREST,borderMode=cv2.BORDER_REPLICATE); loc=cv2.remap(lum,mx,my,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    base=np.array([.075,.071,.067],'f4'); C0,C1=cam(t-sh/2),cam(t+sh/2)
    layers=[np.zeros((H,W),'f4') for _ in range(4)]; sig=[1.15,2.8,7,17]
    for (n,b,rad),q in zip(LAY,P):
        # wrap only on the midpoint so a flake never streaks across the box
        xm=pos(q,b,t); vel=np.stack([-1.5*q[1],-.35*q[1],-1.55*q[1]],1)*sh/2
        x0,y0,z0=proj(xm-vel,C0); x1,y1,z1=proj(xm+vel,C1); ok=(z0>.28)&(z1>.28)&(x0>-90)&(x0<W+90)&(y0>-90)&(y0<H+90)
        for j in np.flatnonzero(ok):
            X,Y=int(np.clip(x0[j],0,W-1)),int(np.clip(y0[j],0,H-1)); d=np.linalg.norm(xm[j])
            if dep[Y,X]<d: continue
            r=rad*q[3][j]*FOC/z0[j]; coc=7.5*max(0,1/z0[j]-.14)     # small phone lens: only very close flakes go soft
            L=0 if coc<1.6 else 1 if coc<5 else 2 if coc<13 else 3; wd=max(1,int(round(2*r))); ln=np.hypot(x1[j]-x0[j],y1[j]-y0[j])
            al=min(1,(2*r)/wd)*min(1,(wd+1.5)/(ln+wd))*(1 if d<9 else np.exp(-(d-9)/22)); al=[.62,.68,.62,.5][L]*al
            v=float(max(al,layers[L][Y,X])); cv2.line(layers[L],(int(x0[j]*16),int(y0[j]*16)),(int(x1[j]*16),int(y1[j]*16)),v,wd,cv2.LINE_AA,4)
    for L,s in zip(layers,sig):
        k=max(1,int(s/2)); q=cv2.resize(L,(W//k,H//k),interpolation=cv2.INTER_AREA) if k>1 else L; q=cv2.GaussianBlur(q,(0,0),s/k); a=(cv2.resize(q,(W,H),interpolation=cv2.INTER_LINEAR) if k>1 else q)[...,None]
        col=base+loc*np.array([.30]) ; im=im*(1-a)+np.maximum(col,loc*.55*(loc.max(-1,keepdims=True)>.3))*a
    # phone look: exposure, soft highlight shoulder, slight contrast, sensor noise
    x=im*1.85; x=np.where(x<.5,x,.5+.5*(1-np.exp(-(x-.5)/.5))); y=np.clip(x,0,1)**(1/2.2); y=y+.42*(y-.52)*(1-np.abs(2*y-1)); y=y-.02
    y=y+.35*(y-cv2.GaussianBlur(y,(0,0),1.6)); r=np.random.default_rng(i); nz=cv2.GaussianBlur(r.normal(0,1,(H,W,3)).astype('f4'),(0,0),.8); y=y+nz*.013*(1.2-y)
    return (np.clip(y,0,1)*255+.5).astype('uint8')
def audio(p):
    import wave; sr=48000; n=int(sr*DUR); r=np.random.default_rng(8); T=np.arange(n)/sr; o=[]
    fr=np.fft.rfftfreq(n,1/sr); sh=np.random.default_rng(2)
    def band(lo,hi,seed): q=np.random.default_rng(seed); X=np.fft.rfft(q.normal(size=n)); X*=1/(1+(lo/np.maximum(fr,1))**4)/(1+(fr/hi)**3)/np.maximum(fr,30)**.5; x=np.fft.irfft(X,n); return x/x.std()
    env=lambda s: np.clip(.6+.4*hand(T,s,.8),.12,1.6)
    for c in(0,1): o.append(.55*band(90,420,10+c)*env(5)+.22*band(350,1100,20+c)*env(6)**2+.035*band(2500,9000,30+c))
    x=np.stack(o,1); x*=np.minimum(1,np.minimum(T/.4,(DUR-T)/.5))[:,None]; x*=.055/x.std(); x=np.tanh(x)
    with wave.open(p,'wb') as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(sr); f.writeframes((x*32767).astype('<i2').tobytes())
def part(a,b,p):
    ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-threads','1','-preset','fast','-crf','19','-pix_fmt','yuv420p',p],stdin=subprocess.PIPE)
    for i in range(a,b): ff.stdin.write(frame(i).tobytes())
    ff.stdin.close(); assert ff.wait()==0
if STILLS:
    with mp.get_context('fork').Pool(4) as p: im=p.starmap(frame,[(int(t*FPS),) for t in STILLS],chunksize=1)
    cv2.imwrite(OUT,cv2.resize(np.concatenate(im,1)[...,::-1],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
else:
    d=OUT+'.parts'; os.makedirs(d,exist_ok=True); K=4; cut=[N*k//K for k in range(K+1)]
    ps=[mp.get_context('fork').Process(target=part,args=(cut[k],cut[k+1],f'{d}/{k}.mp4')) for k in range(K)]; [p.start() for p in ps]; [p.join() for p in ps]; assert all(p.exitcode==0 for p in ps)
    audio(d+'/a.wav'); open(d+'/l.txt','w').write(''.join(f"file '{k}.mp4'\n" for k in range(K)))
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-i',d+'/l.txt','-i',d+'/a.wav','-c:v','copy','-c:a','aac','-b:a','160k','-shortest','-movflags','+faststart',OUT],check=True)
