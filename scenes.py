"""Artwork. Each scene takes its story-scene dict and returns a 1080x1920 image. Preview all: python scenes.py sheet.png"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H=1080,1920
F="/usr/share/fonts/truetype/"

def gradient(top,bot):
    t=np.linspace(0,1,H)[:,None,None]
    return Image.fromarray(np.broadcast_to(np.array(top)*(1-t)+np.array(bot)*t,(H,W,3)).astype('uint8').copy())
def glow(img,box,col,r=45):
    l=Image.new('RGB',img.size); ImageDraw.Draw(l).rectangle(box,fill=col)
    return Image.fromarray(np.clip(np.asarray(img).astype(int)+np.asarray(l.filter(ImageFilter.GaussianBlur(r))),0,255).astype('uint8'))
def tree(d,x,y,l,a,w,r,c):
    if l<14: return
    x2,y2=x+l*np.cos(a),y+l*np.sin(a); d.line([x,y,x2,y2],fill=c,width=max(1,int(w)))
    for s in(-1,1): tree(d,x2,y2,l*r.uniform(.62,.8),a+s*r.uniform(.2,.55),w*.65,r,c)
def person(d,cx,base,h,c):
    d.ellipse([cx-h*.1,base-h,cx+h*.1,base-h*.74],fill=c)
    d.rounded_rectangle([cx-h*.19,base-h*.72,cx+h*.19,base+4],radius=int(h*.1),fill=c)

def house(s):
    day=s.get('day'); r=np.random.default_rng(3)
    img=gradient((92,100,108),(150,152,148)) if day else gradient((5,8,18),(30,38,56))
    d=ImageDraw.Draw(img); dark=(38,42,44) if day else (7,9,14)
    for x in(70,1010,190): tree(d,x,1390,250,-np.pi/2+r.uniform(-.1,.1),24,r,dark)
    body=(74,74,72) if day else (17,19,27)
    d.polygon([(170,690),(540,440),(910,690)],fill=dark); d.rectangle([220,690,860,1380],fill=body)
    for y in range(710,1380,22): d.line([220,y,860,y],fill=dark,width=1)
    d.rectangle([0,1375,W,H],fill=(58,62,54) if day else (8,10,12))
    d.polygon([(480,1380),(600,1380),(860,H),(220,H)],fill=(92,90,86) if day else (20,22,27))
    d.rectangle([485,1190,595,1380],fill=dark)
    # 11 windows: 4 upstairs, 4 middle, 2 beside the door, 1 attic; the 12th is upstairs centre
    c=[(x,y) for y in(850,1050) for x in(290,410,670,790)]+[(330,1260),(750,1260),(540,590)]
    for x,y in c:
        b=[x-34,y-50,x+34,y+50]
        if y==590: b=[x-28,y-34,x+28,y+34]
        d.rectangle(b,fill=(112,122,128) if day else (52,62,84),outline=dark,width=5)
        d.line([x,b[1],x,b[3]],fill=dark,width=4); d.line([b[0],y,b[2],y],fill=dark,width=4)
    if s.get('windows',11)==12:
        b=[498,790,582,910]; img=glow(img,b,(190,120,30)); d=ImageDraw.Draw(img)
        d.rectangle(b,fill=(240,180,80),outline=dark,width=5)
        if s.get('figure'):
            person(d,540,908,98,(8,6,5)); d.line([552,850,570,884],fill=(8,6,5),width=6)
        else: d.line([540,790,540,910],fill=dark,width=4)
    return img
def note(s):
    img=gradient((30,20,14),(12,8,6)); d=ImageDraw.Draw(img)
    for x in range(0,W,180): d.line([x,0,x,H],fill=(8,5,4),width=7)
    p=Image.new('RGBA',(800,620),(214,202,170,255)); q=ImageDraw.Draw(p); f=ImageFont.truetype(F+"liberation/LiberationSerif-Italic.ttf",68)
    for i,t in enumerate(s['text'].split('|')): q.text((400,240+i*120),t,font=f,fill=(48,20,16),anchor='mm')
    p=p.rotate(-4,expand=True,resample=Image.BICUBIC); img.paste(p,((W-p.width)//2,560),p)
    d.rectangle([460,540,620,610],fill=(150,142,112)); return img
def car(s):
    img=gradient((92,100,108),(140,142,138)); d=ImageDraw.Draw(img); k=(20,22,26)
    r=np.random.default_rng(5)
    for x in(120,960): tree(d,x,1060,240,-np.pi/2,22,r,(44,48,50))
    d.rectangle([0,1150,W,H],fill=(78,78,74))
    d.polygon([(150,960),(290,740),(790,740),(930,960)],fill=k); d.rounded_rectangle([30,940,1050,1220],50,fill=k)
    fig=s.get('figure'); win=[(330,775),(750,775),(840,945),(240,945)]
    d.polygon(win,fill=(3,3,4) if fig else (62,70,76))
    if fig:
        d.ellipse([470,790,610,960],fill=(30,30,32)); d.rectangle([240,945,840,975],fill=k)
        for x in(512,568): d.ellipse([x-6,866,x+6,878],fill=(235,235,220))
    d.line([540,945,540,1200],fill=(8,8,10),width=4)
    for x in(240,840): d.ellipse([x-105,1110,x+105,1320],fill=(6,6,7)); d.ellipse([x-45,1170,x+45,1260],fill=(60,62,64))
    return img

def eyes(d,x,y,g=16,r=5,c=(235,235,215)):
    for q in(-g,g): d.ellipse([x+q-r,y-r,x+q+r,y+r],fill=c)
def forest(s):
    img=gradient((16,24,32),(54,66,72)); r=np.random.default_rng(s.get('seed',2))
    for n in range(4):
        c=tuple(int(v*(1-n*.27)) for v in(44,54,60)); d=ImageDraw.Draw(img); base=1230+n*90
        for x in r.permutation(np.linspace(-20,W+20,9-n)):
            if n==3 and 330<x<750: continue
            w=int(14+n*16); d.polygon([(x-w,base+60),(x+w,base+60),(x+w*.5,0),(x-w*.5,0)],fill=c)
            for _ in range(5):
                y=r.integers(80,900); g=r.choice([-1,1]); tree(d,x,y,90+n*30,-np.pi/2+g*r.uniform(.6,1.1),7+n*3,r,c)
        d.rectangle([0,base+40,W,H],fill=c)
        if n==2 and s.get('figure'): person(d,540,1345,330,(5,6,8)); eyes(d,540,1052,12,4)
    ImageDraw.Draw(img).polygon([(500,1330),(580,1330),(860,H),(220,H)],fill=(34,38,38)); return img
def hallway(s):
    img=Image.new('RGB',(W,H),(30,26,28)); d=ImageDraw.Draw(img); L,T,R,B=380,690,700,1230
    d.polygon([(0,0),(W,0),(R,T),(L,T)],fill=(20,18,20)); d.polygon([(0,H),(W,H),(R,B),(L,B)],fill=(38,26,22))
    d.polygon([(0,0),(L,T),(L,B),(0,H)],fill=(46,38,40)); d.polygon([(W,0),(R,T),(R,B),(W,H)],fill=(40,33,36))
    d.rectangle([L,T,R,B],fill=(34,29,32))
    for q in(-1,1):
        for a,b in((.12,.4),(.58,.78)):
            f=lambda t,v:(540+q*(540-(540-160)*t),(T*t if v==0 else H-(H-B)*t))
            (x1,y1),(x2,y2)=f(a,0),f(b,0); z1,z2=f(a,1)[1],f(b,1)[1]
            d.polygon([(x1,y1+(z1-y1)*.27),(x2,y2+(z2-y2)*.27),(x2,z2),(x1,z1)],fill=(18,14,15),outline=(62,50,50))
    door=[455,820,625,1230]
    if s.get('open') or s.get('figure'):
        img=glow(img,door,(90,60,26)); d=ImageDraw.Draw(img); d.rectangle(door,fill=(190,140,72),outline=(12,9,9),width=8)
        d.polygon([(455,1230),(625,1230),(800,H),(280,H)],fill=(84,58,36))
        if s.get('figure'): person(d,540,1228,350,(6,5,6)); d.polygon([(505,1230),(575,1230),(630,1700),(450,1700)],fill=(24,17,14))
    else: d.rectangle(door,fill=(20,15,15),outline=(64,52,50),width=8); d.ellipse([594,1020,612,1038],fill=(150,122,70))
    return img
def bedroom(s):
    img=gradient((22,24,38),(14,14,22)); d=ImageDraw.Draw(img)
    d.rectangle([0,1290,W,H],fill=(20,16,18)); d.rectangle([90,420,430,880],fill=(74,92,124),outline=(10,10,16),width=16)
    d.line([260,420,260,880],fill=(10,10,16),width=10); d.line([90,650,430,650],fill=(10,10,16),width=10)
    d.ellipse([310,470,380,540],fill=(196,204,212)); d.rectangle([640,470,1000,1290],fill=(12,10,14),outline=(40,34,40),width=8)
    if s.get('figure'): d.rectangle([800,480,860,1285],fill=(2,2,3)); eyes(d,830,760,13,6)
    else: d.line([820,470,820,1290],fill=(40,34,40),width=6)
    d.rounded_rectangle([60,1120,120,1520],16,fill=(34,24,22)); d.rounded_rectangle([90,1290,900,1480],40,fill=(52,56,78))
    d.rounded_rectangle([110,1220,340,1330],40,fill=(98,100,116)); d.rectangle([90,1470,900,1560],fill=(30,22,20))
    d.rectangle([110,1560,880,1620],fill=(2,2,3))
    if s.get('under'): eyes(d,560,1590,24,8)
    return img
def phone(s):
    img=gradient((10,12,18),(4,4,8)); img=glow(img,[260,430,820,1380],(24,42,62),90); d=ImageDraw.Draw(img)
    d.rounded_rectangle([230,390,850,1420],70,fill=(8,8,10),outline=(50,54,62),width=6); d.rounded_rectangle([256,416,824,1394],50,fill=(22,28,38))
    f=lambda z:ImageFont.truetype(F+"dejavu/DejaVuSans.ttf",z)
    d.text((540,500),s.get('sender','Unknown'),font=f(42),fill=(210,216,224),anchor='mm'); d.line([256,550,824,550],fill=(52,60,72),width=3)
    y=600
    for m in s.get('messages',['Are you awake?']):
        me=m.startswith('>'); L=['']
        for w in m.lstrip('>').split():
            if d.textlength(L[-1]+' '+w,font=f(38))>370: L.append(w)
            else: L[-1]=(L[-1]+' '+w).strip()
        w=max(d.textlength(t,font=f(38)) for t in L)+50; h=len(L)*50+36; x=800-w if me else 280
        d.rounded_rectangle([x,y,x+w,y+h],28,fill=(38,88,150) if me else (58,64,76))
        for q,t in enumerate(L): d.text((x+25,y+18+q*50),t,font=f(38),fill=(238,240,244))
        y+=h+26
    return img
def stairs(s):
    img=gradient((26,24,24),(8,7,8)); d=ImageDraw.Draw(img); up=s.get('up'); n=11
    if s.get('lit') or s.get('figure'): img=glow(img,[430,560,650,900],(70,52,26)); d=ImageDraw.Draw(img)
    d.rectangle([420,540,660,900],fill=(150,112,62) if s.get('lit') or s.get('figure') else (3,3,4),outline=(14,11,11),width=10)
    if s.get('figure'): person(d,540,900,300,(5,4,5))
    for q in range(n):
        t=q/(n-1); y=900+(t**1.5)*900; hw=130+t*400; h=18+t*85; v=int(24+t*34)
        d.rectangle([540-hw,y,540+hw,y+h],fill=(v,int(v*.8),int(v*.7))); d.rectangle([540-hw,y+h*.62,540+hw,y+h+45],fill=(v//3,v//4,v//4))
    for q in(-1,1):
        d.line([540+q*135,790,540+q*600,1560],fill=(52,38,32),width=20)
        for t in np.linspace(0,1,9): x=540+q*(135+t*400); y=790+t*663; d.line([x,y,x,y+100+t*230],fill=(44,32,28),width=int(6+t*9))
    return img
def road(s):
    img=gradient((6,9,18),(26,32,44)); d=ImageDraw.Draw(img); r=np.random.default_rng(4); d.rectangle([0,1000,W,H],fill=(10,12,12))
    for x in np.linspace(0,W,24):
        h=r.integers(120,330)*(1+abs(x-540)/500); d.polygon([(x-45,1005),(x+45,1005),(x,1005-h)],fill=(7,9,12))
    d.polygon([(520,1000),(560,1000),(1180,H),(-100,H)],fill=(36,38,42))
    for a,b in((.05,.1),(.17,.27),(.38,.55),(.72,1)):
        d.polygon([(540-1-a*14,1000+a*920),(540+1+a*14,1000+a*920),(540+1+b*14,1000+b*920),(540-1-b*14,1000+b*920)],fill=(168,146,70))
    b=Image.new('L',(W,H)); ImageDraw.Draw(b).polygon([(230,H),(850,H),(660,1010),(420,1010)],fill=70)
    img = Image.composite(Image.new('RGB',(W,H),(214,206,164)),img,b.filter(ImageFilter.GaussianBlur(50)))
    d=ImageDraw.Draw(img)
    if s.get('figure'): person(d,540,1190,240,(3,3,4)); eyes(d,540,980,9,3)
    return img
def lake(s):
    img=gradient((12,18,34),(62,76,94)); d=ImageDraw.Draw(img); d.ellipse([650,330,830,510],fill=(208,212,206)); r=np.random.default_rng(9)
    d.rectangle([0,1000,W,H],fill=(24,34,48))
    for x in range(-20,W+40,44): h=r.integers(60,190); d.polygon([(x-34,1004),(x+34,1004),(x,1004-h)],fill=(10,14,18))
    for _ in range(90):
        y=r.integers(1015,1500); w=r.integers(20,110); x=740+r.normal(0,20+(y-1000)*.25); d.line([x-w/2,y,x+w/2,y],fill=(92,106,120),width=3)
    if s.get('figure'):
        d.ellipse([380,1130,450,1215],fill=(4,5,7)); d.rounded_rectangle([345,1200,485,1262],24,fill=(4,5,7))
        for q in(0,1,2): d.arc([300-q*50,1235-q*10,530+q*50,1290+q*12],0,360,fill=(84,98,112),width=3)
    d.polygon([(440,1420),(640,1420),(860,H),(220,H)],fill=(46,38,34))
    for t in np.linspace(0,1,10): y=1420+t**1.4*500; hw=100+(y-1420)*.44; d.line([540-hw,y,540+hw,y],fill=(18,15,14),width=int(4+t*8))
    return img
def graveyard(s):
    img=gradient((18,20,30),(66,68,76)); d=ImageDraw.Draw(img); r=np.random.default_rng(6)
    tree(d,880,1160,300,-np.pi/2-.1,38,r,(12,13,16)); d.rectangle([0,1150,W,H],fill=(24,28,26))
    if s.get('figure'): person(d,330,1180,300,(6,7,9))
    for y,z,xs in((1190,.55,(110,470,640,980)),(1340,.85,(230,560,900)),(1570,1.35,(90,960))):
        for x in xs:
            v=int(48+z*22); w,h=80*z,210*z; d.rounded_rectangle([x-w,y-h,x+w,y+50],radius=int(w*.9),fill=(v,v+2,v+4)); d.rectangle([x-w-6,y,x+w+6,y+56],fill=(24,28,26))
            d.line([x,y-h*.75,x,y-h*.35],fill=(26,28,30),width=int(8*z)); d.line([x-w*.3,y-h*.62,x+w*.3,y-h*.62],fill=(26,28,30),width=int(8*z))
    if s.get('open'): d.polygon([(400,1520),(680,1520),(760,1760),(320,1760)],fill=(3,3,3))
    return img
def kitchen(s):
    img=gradient((34,38,38),(20,22,22)); d=ImageDraw.Draw(img)
    for y in range(900,1160,52):
        for x in range(0,W,104): d.rectangle([x+(y//52%2)*52,y,x+100+(y//52%2)*52,y+48],outline=(48,54,52),width=2)
    w=[320,430,760,830]; d.rectangle(w,fill=(18,26,40),outline=(70,68,62),width=18)
    if s.get('figure'): d.ellipse([455,530,625,750],fill=(80,84,86)); eyes(d,540,630,38,14,(4,4,4)); d.pieslice([430,720,650,960],180,360,fill=(8,9,12)); d.rectangle([320,824,760,850],fill=(70,68,62))
    d.line([540,430,540,830],fill=(70,68,62),width=10); d.rectangle([0,1160,W,1200],fill=(88,82,74)); d.rectangle([0,1200,W,1620],fill=(44,46,44))
    for x in(30,300,570,840): d.rectangle([x,1235,x+225,1590],outline=(26,28,26),width=8); d.ellipse([x+185,1390,x+203,1408],fill=(130,120,96))
    d.rectangle([0,1620,W,H],fill=(26,22,20)); d.arc([500,1010,620,1150],180,360,fill=(130,134,136),width=16); d.line([508,1080,508,1160],fill=(130,134,136),width=16)
    d.rectangle([810,980,1000,1160],fill=(56,52,48))
    for x in(840,875,910,945): d.rectangle([x,920,x+18,985],fill=(14,12,12))
    return img
def basement(s):
    img=gradient((26,24,22),(12,11,10)); d=ImageDraw.Draw(img)
    for y in range(0,1300,60):
        for x in range(-60,W,150): d.rectangle([x+(y//60%2)*75,y,x+146+(y//60%2)*75,y+56],outline=(38,34,30),width=3)
    d.rectangle([0,1300,W,H],fill=(18,16,15)); d.rectangle([110,760,360,1300],fill=(3,3,3),outline=(46,34,26),width=16)
    if s.get('figure'): eyes(d,235,930,18,7)
    d.rounded_rectangle([760,820,990,1310],40,fill=(44,42,40)); d.ellipse([830,1050,920,1140],fill=(110,44,16))
    d.line([875,0,875,820],fill=(44,42,40),width=50); d.line([540,0,540,470],fill=(6,6,6),width=6)
    img=glow(img,[490,440,590,580],(170,130,60),110); d=ImageDraw.Draw(img); d.ellipse([505,460,575,550],fill=(255,226,150)); return img
def tv(s):
    img=gradient((14,14,20),(8,8,11)); img=glow(img,[230,680,850,1130],(46,60,74),120); d=ImageDraw.Draw(img)
    d.rectangle([0,1420,W,H],fill=(18,15,16)); d.rectangle([150,1240,930,1450],fill=(34,24,20)); d.rounded_rectangle([190,630,890,1240],34,fill=(28,24,24))
    n=np.random.default_rng(1).integers(50,170,(120,156)).astype('uint8'); n=Image.fromarray(n).resize((624,480),0).convert('RGB'); img.paste(n,(228,680))
    if s.get('figure'): person(d,540,1158,380,(14,16,20)); d.rectangle([228,1160,852,1190],fill=(28,24,24))
    if s.get('label'): d.rectangle([600,1085,838,1150],fill=(10,12,14)); d.text((719,1117),s['label'],font=ImageFont.truetype(F+'dejavu/DejaVuSansMono-Bold.ttf',42),fill=(230,240,230),anchor='mm')
    for q in(-1,1): d.line([540,630,540+q*170,410],fill=(70,70,72),width=7)
    return img
def village(s):
    """A snowy town on a hill. lit = how many windows glow (0 to 40)."""
    img=gradient((8,12,26),(44,54,78)); d=ImageDraw.Draw(img); r=np.random.default_rng(12)
    d.ellipse([140,250,270,380],fill=(200,206,210)); win=[]
    d.polygon([(0,900),(330,760),(700,850),(W,720),(W,H),(0,H)],fill=(52,62,84))
    for y,z,n in((900,.7,6),(1060,1,5),(1270,1.4,4)):
        for q in range(n):
            x=(q+.5)*W/n+r.integers(-20,20); w,h=62*z,96*z; c=int(16+z*6)
            d.rectangle([x-w,y-h,x+w,y],fill=(c,c+2,c+8)); d.polygon([(x-w*1.2,y-h),(x,y-h*1.75),(x+w*1.2,y-h)],fill=(150,160,180)); d.rectangle([x+w*.45,y-h*1.75,x+w*.7,y-h*1.3],fill=(c,c+2,c+8))
            d.rectangle([x-w*.16,y-h*.45,x+w*.16,y],fill=(8,9,14)); win+=[(x+g*w*.55,y-h*.62,z) for g in(-1,1)]
        d.rectangle([0,y,W,y+30],fill=(74,84,106))
        d.rectangle([0,y+30,W,H],fill=(int(52+z*14),int(62+z*14),int(84+z*14)))
    order=np.random.default_rng(1).permutation(len(win)); lit=set(order[:s.get('lit',0)].tolist()); g=Image.new('RGB',(W,H)); q=ImageDraw.Draw(g)
    for i in lit: x,y,z=win[i]; q.rectangle([x-20*z,y-22*z,x+20*z,y+22*z],fill=(255,170,60))
    img=Image.fromarray(np.clip(np.asarray(img).astype(int)+np.asarray(g.filter(ImageFilter.GaussianBlur(30))),0,255).astype('uint8')); d=ImageDraw.Draw(img)
    for i,(x,y,z) in enumerate(win): d.rectangle([x-13*z,y-16*z,x+13*z,y+16*z],fill=(255,206,110) if i in lit else (30,36,52))
    return img
ART={'village':village,'house':house,'note':note,'car':car,'forest':forest,'hallway':hallway,'bedroom':bedroom,'phone':phone,'stairs':stairs,'road':road,
     'lake':lake,'graveyard':graveyard,'kitchen':kitchen,'basement':basement,'tv':tv}
# mood = colour grade for a whole story, or one scene
MOODS={'natural':(1,1,1),'blood':(1.35,.78,.74),'sickly':(.95,1.2,.74),'frozen':(.8,1.02,1.32),'sepia':(1.25,1.02,.74),'violet':(1.12,.82,1.28)}
def tint(img,mood):
    a=np.asarray(img).astype('f4')
    if mood!='natural': a=(a*.55+a.mean(2,keepdims=True)*.45)*np.array(MOODS[mood],'f4')
    return Image.fromarray(np.clip(a,0,255).astype('uint8'))
if __name__=='__main__':
    T=[(k,{'figure':f}) for k in ART if k not in('house','note','car','phone') for f in(False,True)]+[('phone',{}),('house',{'windows':12})]
    ms=list(MOODS); sh=Image.new('RGB',(8*216,3*384))
    for i,(k,o) in enumerate(T[:24]): sh.paste(tint(ART[k](o),ms[(i//2)%len(ms)] if '--moods' in sys.argv else 'natural').resize((216,384)),(i%8*216,i//8*384))
    sh.save(sys.argv[1])
