"""Builds a snowy night road in Blender (pip install bpy) and renders it as a light map of everything the camera can see.
snow_scene.py OUT.npy [pixels per degree] [samples]"""
import sys, os, math, tempfile
import numpy as np, bpy
from scipy.ndimage import gaussian_filter
LON=40; LAT=(-46,62)   # degrees covered by the render
out=sys.argv[1]; ppd=float(sys.argv[2]) if len(sys.argv)>2 else 26; spp=int(sys.argv[3]) if len(sys.argv)>3 else 96
R=np.random.default_rng(12)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; col=sc.collection

def mat(name,val,bump=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links
    b=next(q for q in n if q.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=(val,val,val,1); b.inputs['Roughness'].default_value=.9
    if bump:
        g=n.new('ShaderNodeNewGeometry'); prev=None
        for scale,dist in ((1.6,.10),(6,.035),(28,.008)):
            t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale; t.inputs['Detail'].default_value=5
            u=n.new('ShaderNodeBump'); u.inputs['Distance'].default_value=dist; u.inputs['Strength'].default_value=bump
            l.new(g.outputs['Position'],t.inputs['Vector']); l.new(t.outputs[0],u.inputs['Height'])
            if prev: l.new(prev.outputs[0],u.inputs['Normal'])
            prev=u
        l.new(prev.outputs[0],b.inputs['Normal'])
    return m
def mesh(name,v,f,m):
    me=bpy.data.meshes.new(name); me.from_pydata(np.asarray(v).tolist(),[],np.asarray(f).tolist()); me.materials.append(m); return me
def place(me,x,y,z,s=1,rot=0):
    o=bpy.data.objects.new(me.name,me); o.location=(x,y,z); o.scale=(s,s,s); o.rotation_euler=(0,0,rot); col.objects.link(o); return o
def norm(a): return a/np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-9)
def tubes(a,b,ra,rb):
    """three-sided tapered twigs from points a to points b"""
    d=norm(b-a); h=np.where(np.abs(d[:,2:])<.9,[[0,0,1.]],[[1.,0,0]]); p=norm(np.cross(d,h)); q=np.cross(d,p); vs=[]
    for c,r in((a,ra),(b,rb)):
        for k in range(3): t=k*2*math.pi/3; vs.append(c+(p*math.cos(t)+q*math.sin(t))*np.reshape(r,(-1,1)))
    n=len(a); v=np.concatenate(vs); i=np.arange(n)
    f=np.concatenate([np.stack([i+k*n,i+(k+1)%3*n,i+(k+1)%3*n+3*n,i+k*n+3*n],1) for k in range(3)]); return v,f

snow=mat('snow',.8,.8); frost=mat('frost',.72); dark=mat('needles',.035); bark=mat('bark',.05)

# ground: a flat road, bumpy banks, and a low crest that hides the far light
def ground(x,y):
    crest=.62*np.exp(-((y-19)/7)**2)-.5/(1+np.exp(-(y-25)/1.5))
    e=np.clip((np.abs(x-.02*y)-3.6)/1.8,0,1); e=e*e*(3-2*e)
    return crest+e*(.4+.12*np.sin(y*.9+x)+.1*np.sin(y*2.3-x*1.7))
xs=np.sign(np.linspace(-1,1,420))*np.abs(np.linspace(-1,1,420))**1.7*45; ys=np.concatenate([np.linspace(-4,14,420),np.geomspace(14.05,130,330)])
X,Y=np.meshgrid(xs,ys); Z=ground(X,Y)+gaussian_filter(R.normal(size=X.shape),7)*.35*(1+2*(np.abs(X)>4))
n,m=Y.shape; i=np.arange(n*m).reshape(n,m)
g=mesh('ground',np.stack([X,Y,Z],-1).reshape(-1,3),np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4),snow)
g.shade_smooth(); place(g,0,0,0)

def shrub(stems,levels,size,spread,kids,droop=.12):
    az=R.uniform(0,2*math.pi,stems); el=np.abs(R.normal(0,spread,stems))
    d=np.stack([np.sin(el)*np.cos(az),np.sin(el)*np.sin(az),np.cos(el)],1); p=R.normal(0,.16*size,(stems,3)); p[:,2]=-.1
    L=R.uniform(.35,.6,stems)*size; r=np.full(stems,.014*size); A=[];B=[];Ra=[];Rb=[]
    for lv in range(levels):
        P=[p]; dd=d
        for s in range(4):   # each stem is a slightly crooked line of four pieces
            dd=norm(dd+R.normal(0,.065,dd.shape)-np.array([0,0,droop*lv*.25])); a=P[-1]; b=a+dd*(L/4)[:,None]; A.append(a);B.append(b);Ra.append(r*(1-s*.13));Rb.append(r*(1-(s+1)*.13)); P.append(b)
        P=np.stack(P); k=np.repeat(np.arange(len(p)),kids); u=R.integers(1,5,len(k)); p=P[u,k]
        d=norm(dd[k]+R.normal(0,.42,(len(k),3))+[0,0,.1]); L=L[k]*R.uniform(.45,.8,len(k)); r=np.maximum(r[k]*.55,.0028*size)
    return tubes(np.concatenate(A),np.concatenate(B),np.concatenate(Ra),np.concatenate(Rb))
def conifer(h,ragged):
    A=[];B=[];W=[]; z=h*.1
    while z<h*.985:
        t=z/h; ln=h*.23*(1-t)**.8*R.uniform(1-ragged,1.1)+.12
        for a in R.uniform(0,2*math.pi)+np.arange(6)*math.pi/3+R.normal(0,.25,6):
            l=ln*R.uniform(1-ragged,1.15); u=np.linspace(0,1,9); ax=np.array([math.cos(a),math.sin(a),0]); sd=np.array([-ax[1],ax[0],0]); up=.25-.75*(1-t)
            c=ax*(u*l)[:,None]+np.array([0,0,1])*(z+l*(up*u+.28*u*u))[:,None]; A.append(c[:-1]);B.append(c[1:]);W.append(np.full(8,.03))
            q=R.uniform(.12,1,46); o=np.stack([np.interp(q,u,c[:,k]) for k in range(3)],1); s=R.choice([-1,1],46)[:,None]
            e=o+(sd*s*R.uniform(.5,1,(46,1))+ax*.55+[0,0,-.22]+R.normal(0,.16,(46,3)))*(l*.34*(1.12-q))[:,None]; A.append(o);B.append(e);W.append(np.full(46,.035))
            j=R.integers(0,46,150); v=R.uniform(.2,1,(150,1)); o2=o[j]*(1-v)+e[j]*v; A.append(o2);B.append(o2+R.normal(0,.075,(150,3))+[0,0,-.03]+ax*.03);W.append(np.full(150,.013))
        z+=h*.021*R.uniform(.8,1.2)
    A.append(np.array([[0,0,0.]]));B.append(np.array([[0,0,h]]));W.append(np.array([h*.014])); w=np.concatenate(W); return tubes(np.concatenate(A),np.concatenate(B),w,w*.3)

pines=[mesh('pine',*conifer(h,r),dark) for h,r in((11,.35),(13,.5),(9,.3),(14,.45))]
def pine(x,y,s): place(pines[R.integers(4)],x,y,float(ground(x,y))-.2,s,R.uniform(0,6.28))
for y in np.arange(5,60,2.1): pine(-8.2-R.uniform(0,2)-y*.03,y,R.uniform(1.15,1.6)); pine(-13-R.uniform(0,3),y,R.uniform(1.3,1.8))      # tall wall on the left
for y in np.arange(13,75,2.4): pine(8.6+R.uniform(0,2.2)-y*.035,y,R.uniform(.6,.98)); pine(14+R.uniform(0,3)-y*.03,y,R.uniform(.8,1.2))   # lower line on the right
for x in np.arange(-14,16,1.7): pine(x+R.normal(0,.5),76+R.uniform(0,8),R.uniform(.6,1.05))
# frosted bushes around the bend, caught by the far light
big=[mesh('bush',*shrub(60,6,2.9,.6,3,.07),frost) for _ in range(2)]; small=[mesh('low bush',*shrub(26,5,1.35,.8,3),frost) for _ in range(3)]
for x,y,s in((2.9,30,1.05),(4.9,32,1.45),(1.9,34,.9),(6.9,31,1.4),(8.6,34,1.6)): place(big[R.integers(2)],x,y,float(ground(x,y))-.1,s,R.uniform(0,6))
for x,y,s in((-2.7,30,1.35),(-3.7,31,1.2),(-4.8,30.5,1.3),(-6.1,31.5,1.1),(-2.0,32,1.0)): place(small[R.integers(3)],x,y,float(ground(x,y))-.1,s,R.uniform(0,6))
# dead brush on the banks beside the camera
weed=[mesh('weeds',*shrub(24,4,.9,.7,3,.3),bark) for _ in range(3)]
for y in np.arange(4,30,.75):
    for q in(-1,1): x=.02*y+q*(4.7+R.uniform(0,1.7)); place(weed[R.integers(3)],x,y,float(ground(x,y))-.05,R.uniform(.7,1.4),R.uniform(0,6))
# an old leaning pole on the left
a=np.array([[-3.1,31,-.6]]); b=np.array([[-3.6,31,3.6]]); place(mesh('pole',*tubes(a,b,[.05],[.035]),frost),0,0,0)

def spot(loc,to,power,angle,blend,size):
    L=bpy.data.lights.new('spot','SPOT'); L.energy=power; L.spot_size=math.radians(angle); L.spot_blend=blend; L.shadow_soft_size=size; o=bpy.data.objects.new('spot',L); o.location=loc
    from mathutils import Vector
    o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); col.objects.link(o)
spot((.8,-3.5,4.6),(.2,1.3,0),1900,68,.5,.35)      # porch light behind the camera
spot((-1.0,23.5,1.7),(3.4,31.5,.9),1500,105,.8,.15)   # hidden lamp past the crest
spot((.2,24,1.9),(-3.8,31,.3),520,75,.8,.15)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.02

cam=bpy.data.cameras.new('cam'); cam.type='PANO'; o=bpy.data.objects.new('cam',cam); o.location=(0,0,1.65); o.rotation_euler=(math.pi/2,0,0); col.objects.link(o); sc.camera=o
sc.render.engine='CYCLES'; c=cam if hasattr(cam,'panorama_type') else cam.cycles; c.panorama_type='EQUIRECTANGULAR'
c.longitude_min,c.longitude_max=-math.radians(LON),math.radians(LON); c.latitude_min,c.latitude_max=map(math.radians,LAT)
sc.cycles.samples=spp; sc.cycles.use_denoising=True; sc.cycles.max_bounces=3; sc.cycles.use_adaptive_sampling=True
sc.render.resolution_x=int(2*LON*ppd); sc.render.resolution_y=int((LAT[1]-LAT[0])*ppd); sc.view_settings.view_transform='Raw'
t=tempfile.mkdtemp()+'/r.exr'; sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_depth='32'; sc.render.filepath=t; bpy.ops.render.render(write_still=True)
im=bpy.data.images.load(t); W,H=im.size; a=np.empty(W*H*4,'f4'); im.pixels.foreach_get(a); np.save(out,a.reshape(H,W,4)[::-1,:,1]); print('saved',W,H)
