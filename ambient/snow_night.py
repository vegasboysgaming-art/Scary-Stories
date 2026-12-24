"""snow_night.py LIGHTMAP.npy OUT.mp4 [seconds]   Handheld tilt from the sky down to the road, falling snow, wind only (no music).
snow_night.py LIGHTMAP.npy OUT.png --sheet      Quick look at six frames."""
import sys, os, math, subprocess, tempfile, wave, multiprocessing as mp
import numpy as np, cv2
from scipy.ndimage import gaussian_filter1d, map_coordinates
from scipy.signal import butter, sosfilt
cv2.setNumThreads(1)   # before any forking: OpenCV's thread pool deadlocks in forked workers
W,H,FPS=1080,1920,30; FOV=67; F=H/2/math.tan(math.radians(FOV/2)); LON=40; LAT=(-46,62)
A=np.load(sys.argv[1]); SHEET='--sheet' in sys.argv; T=float(sys.argv[3]) if len(sys.argv)>3 and not SHEET else 12
N=int(T*FPS); R=np.random.default_rng(21)
# the sky: faint cloud, a little lighter toward the horizon. Trees are darker than it, so they stay in front
up=88; A=np.pad(A,((int((up-LAT[1])*A.shape[0]/(LAT[1]-LAT[0])),0),(0,0)),mode='edge'); LAT=(LAT[0],up)   # open sky above the render
hh,ww=A.shape; lat=np.linspace(LAT[1],LAT[0],hh)[:,None]; c=cv2.resize(R.normal(size=(14,9)).astype('f4'),(ww,hh),interpolation=cv2.INTER_CUBIC)
sky=(np.abs(A-.02)<.0008)&(lat>-1); A=np.where(sky,.0125*(1.0+.09*c*np.clip((58-lat)/20,0,1)+.3*np.exp(-np.maximum(lat,0)/22)),A).astype('f4')

def shake(n,sig,amp,seed):
    x=gaussian_filter1d(np.random.default_rng(seed).normal(size=n+400),sig)[200:200+n]; return x/x.std()*amp
def ease(x): x=np.clip(x,0,1); return x*x*x*(x*(6*x-15)+10)
t=np.arange(N+2)/FPS
pitch=50-49.5*ease((t-.2)/5.8)+1.2*np.exp(-((t-6.1)/.8)**2)*-1+shake(N+2,22,.5,1)+shake(N+2,5,.07,2)
yaw=1.5*np.cos(t*.45)+shake(N+2,26,.6,3)+shake(N+2,5,.07,4); roll=shake(N+2,30,.6,5)
px,py=np.meshgrid((np.arange(W)-W/2+.5)/F,(H/2-.5-np.arange(H))/F)

def basis(i):
    p,y,r=(math.radians(v[i]) for v in(pitch,yaw,roll))
    f=np.array([math.sin(y)*math.cos(p),math.cos(y)*math.cos(p),math.sin(p)]); s=np.array([math.cos(y),-math.sin(y),0]); u=np.cross(s,f)
    return f,s*math.cos(r)+u*math.sin(r),u*math.cos(r)-s*math.sin(r)
def view(i):
    f,s,u=basis(i); d=[f[k]+px*s[k]+py*u[k] for k in range(3)]
    lo=np.degrees(np.arctan2(d[0],d[1])); la=np.degrees(np.arctan2(d[2],np.hypot(d[0],d[1])))
    return cv2.remap(A,((lo+LON)/(2*LON)*ww-.5).astype('f4'),((LAT[1]-la)/(LAT[1]-LAT[0])*hh-.5).astype('f4'),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT_101)

# snow: flakes in a box around the camera that wraps round, so it never runs out
M=7500; lo=np.array([-7,.35,-4.]); size=np.array([14,13.65,13.]); P0=R.random((M,3))*size; rad=R.lognormal(math.log(.0056),.42,M).clip(.002,.014)
vel=np.stack([R.normal(.42,.16,M),R.normal(-.18,.14,M),-R.uniform(.75,1.45,M)],1); ph=R.uniform(0,6.28,(M,3)); wob=R.uniform(.6,1.9,(M,3)); shp=R.uniform(.55,1.25,(M,7)); spin=R.uniform(-3,3,M); sq=R.uniform(.5,1,M)
def flakes(tt):
    gust=.25*math.sin(tt*.7)+.12*math.sin(tt*1.9+1)
    return (P0+vel*tt+[gust*1.2,0,0]+.09*np.sin(wob*tt*2+ph))%size+lo
def snow(i,img):
    """draw each flake as an irregular lump, smeared by the shutter and softened when it is very close"""
    tt=i/FPS; SUB=12; pts=[]
    for q in range(SUB):
        e=q/(SUB-1)*.62; f0,s0,u0=basis(i); f1,s1,u1=basis(i+1); f,s,u=(a*(1-e)+b*e for a,b in((f0,f1),(s0,s1),(u0,u1)))
        d=flakes(tt+e/FPS)-[0,0,1.65]; z=d@f; pts.append((W/2+F*(d@s)/np.maximum(z,.05),H/2-F*(d@u)/np.maximum(z,.05),z,d))
    z=pts[0][2]; jump=np.hypot(pts[-1][0]-pts[0][0],pts[-1][1]-pts[0][1])
    ok=(z>.3)&(jump<400)&(pts[0][0]>-90)&(pts[0][0]<W+90)&(pts[0][1]>-90)&(pts[0][1]<H+90)&(pts[0][3][:,2]>-1.6)
    soft=np.zeros((H,W),'f4'); sharp=np.zeros((H,W),'f4')
    for k in np.where(ok)[0]:
        r=rad[k]*F/z[k]; near=z[k]<1.1; blur=5.5*max(0,1/z[k]-.75) if near else 0
        g=.62/(1+(z[k]/3.6)**2)*min(1,(z[k]-.3)/.25)                       # lit from beside the camera
        if r<.75: g*=(r/.75)**2; r=.75
        g*=(r/(r+blur))**1.1; a=spin[k]*tt+np.arange(7)*2*math.pi/7; ca,sa=np.cos(a)*r*shp[k],np.sin(a)*r*shp[k]*sq[k]; lay=soft if near else sharp
        x=np.array([p[0][k] for p in pts]); y=np.array([p[1][k] for p in pts]); m=int(r*1.4+3); x0=int(max(0,x.min()-m)); x1=int(min(W,x.max()+m+1)); y0=int(max(0,y.min()-m)); y1=int(min(H,y.max()+m+1))
        if x1<=x0 or y1<=y0: continue
        acc=np.zeros((y1-y0,x1-x0),'f4')
        for q in range(SUB):
            tile=np.zeros(acc.shape,'u1'); cv2.fillPoly(tile,[(np.stack([x[q]-x0+ca,y[q]-y0+sa],1)*16).round().astype('i4')],255,cv2.LINE_AA,4); acc+=tile
        lay[y0:y1,x0:x1]=np.maximum(lay[y0:y1,x0:x1],acc*(g/255/SUB))
    return np.maximum(img,cv2.GaussianBlur(sharp,(0,0),.7))+cv2.GaussianBlur(soft,(0,0),4.2)*1.15

# colour: near-black shadows, saturated blue highlights
K=np.array([0,.09,.20,.38,.58,.80,1.0]); C=np.array([[9,8,12],[16,19,32],[14,31,68],[9,52,132],[6,78,195],[14,104,236],[92,168,255]],'f4')
def grade(L,i):
    L=np.clip(L*1.42,0,None); L=L+.10*cv2.resize(cv2.GaussianBlur(cv2.resize(L,(W//8,H//8),interpolation=cv2.INTER_AREA),(0,0),5),(W,H))
    v=np.clip(1-np.exp(-1.55*L),0,1)**(1/1.75)*1.06*VIG; g=np.random.default_rng(i); n=cv2.GaussianBlur(g.normal(size=(H,W)).astype('f4'),(0,0),.8)
    v=np.clip(v+n*.011,0,1); return np.stack([np.interp(v,K,C[:,k]) for k in range(3)],-1)
VIG=(1-.30*np.clip((px**2+py**2)/(px**2+py**2).max(),0,1)**1.2).astype('f4')
def frame(i):
    im=grade(snow(i,view(i)),i)*min(1,(i+1)/10); im+=np.random.default_rng(9).random((H,W,1))-.5; return np.clip(im+.5,0,255).astype('u1')

def wind(n,sr=48000):
    """soft winter wind from filtered noise: no notes, no melody"""
    g=np.random.default_rng(8); ch=[]
    env=lambda s,lo_: (lambda x: lo_+(1-lo_)*(x-x.min())/(x.max()-x.min()))(np.interp(np.arange(n),np.linspace(0,n,400),gaussian_filter1d(g.normal(size=400),s)))
    e1,e2=env(16,.35),env(9,.05); com=g.normal(size=n)
    for _ in range(2):
        z=.6*com+.8*g.normal(size=n); band=lambda a,b: (lambda q:q/q.std())(sosfilt(butter(2,[a,b],'band',fs=sr,output='sos'),z))
        ch.append(band(45,260)*e1*.55+band(260,900)*e2*.30+band(2500,9000)*(.35+.65*e2)*.028)
    x=np.stack(ch,1); x*=.42/np.abs(x).max(); t=np.arange(n)/sr; return x*np.minimum(1,np.minimum(t/.8,(n/sr-t)/1.2))[:,None]

def part(a,b,path):
    f=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-threads','1','-preset','medium','-crf','17','-vf','scale=out_color_matrix=bt709','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',path],stdin=subprocess.PIPE)
    for i in range(a,b): f.stdin.write(frame(i).tobytes())
    f.stdin.close(); assert f.wait()==0
if __name__=='__main__':
    out=sys.argv[2]; ctx=mp.get_context('fork'); q=os.cpu_count() or 1
    if SHEET:
        with ctx.Pool(q) as p: fr=p.map(frame,[int(x*FPS) for x in(.6,2.4,3.2,4.2,6.5,11)])
        cv2.imwrite(out,np.hstack([cv2.resize(x,(540,960),interpolation=cv2.INTER_AREA) for x in fr])[:,:,::-1]); sys.exit()
    d=tempfile.mkdtemp(); cut=[N*k//q for k in range(q+1)]; ps=[ctx.Process(target=part,args=(cut[k],cut[k+1],f'{d}/{k}.mp4')) for k in range(q)]
    [p.start() for p in ps]; [p.join() for p in ps]; assert all(p.exitcode==0 for p in ps)
    open(d+'/l.txt','w').write(''.join(f"file '{k}.mp4'\n" for k in range(q))); s=wind(int(T*48000))
    with wave.open(d+'/a.wav','wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(48000); w.writeframes((s*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-i',d+'/l.txt','-i',d+'/a.wav','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',out],check=True); print(out,N,'frames')
