import bpy,sys,numpy as np,math,time
W=int(sys.argv[1]); SPP=int(sys.argv[2]); OUT=sys.argv[3]
R=np.random.default_rng(12)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def mat(name,col,rough=.8,emit=0,noise=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough
    if emit: b.inputs['Emission Color'].default_value=(*col,1); b.inputs['Emission Strength'].default_value=emit
    if noise:
        n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=noise[0]; n.inputs['Detail'].default_value=6
        g=nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(g.outputs['Position'],n.inputs['Vector'])
        u=nt.nodes.new('ShaderNodeBump'); u.inputs['Distance'].default_value=noise[1]; u.inputs['Strength'].default_value=.8
        nt.links.new(n.outputs[0],u.inputs['Height']); nt.links.new(u.outputs[0],b.inputs['Normal'])
    return m
SNOW=mat('snow',(.80,.80,.82),.7,noise=(14,.03)); BARK=mat('bark',(.045,.035,.03),.9); LEAF=mat('leaf',(.018,.032,.016),.5)
WALL=mat('wall',(.62,.65,.66)); RED=mat('red',(.45,.03,.035),.5); DARK=mat('dark',(.02,.02,.022),.7); WOOD=mat('wood',(.06,.045,.035),.9)
COOL=mat('cool',(.75,.92,1),.5,7); WARM=mat('warm',(1,.72,.42),.5,60); AMB=mat('amb',(1,.42,.03),.5,2.6); GRN=mat('grn',(.05,1,.55),.5,14); STEEL=mat('steel',(.14,.14,.15),.5)
def mesh(name,v,f,m,smooth=False,link=True):
    v=np.asarray(v,'f4'); f=np.asarray(f,'i4'); k=f.shape[1]; me=bpy.data.meshes.new(name)
    me.vertices.add(len(v)); me.vertices.foreach_set('co',v.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index',f.ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(len(f),dtype='i4')*k)
    me.update(calc_edges=True); me.polygons.foreach_set('use_smooth',np.full(len(f),smooth)); me.materials.append(m)
    o=bpy.data.objects.new(name,me)
    if link: sc.collection.objects.link(o)
    return o
def inst(o,loc,s=1,rz=0,sz=None):
    q=bpy.data.objects.new(o.name,o.data); q.location=loc; q.scale=(s,s,sz or s); q.rotation_euler=(0,0,rz); sc.collection.objects.link(q)
def tubes(a,b,ra,rb,n=5):
    a=np.asarray(a,float);b=np.asarray(b,float); d=b-a; d/=np.linalg.norm(d,axis=1)[:,None]+1e-9
    h=np.where(np.abs(d[:,2:])<.9,[[0,0,1.]],[[1.,0,0]]); u=np.cross(d,h); u/=np.linalg.norm(u,axis=1)[:,None]; w=np.cross(d,u)
    t=np.arange(n)*2*np.pi/n; c=np.cos(t)[None,:,None]*u[:,None]+np.sin(t)[None,:,None]*w[:,None]
    v=np.concatenate([a[:,None]+c*np.reshape(ra,(-1,1,1)),b[:,None]+c*np.reshape(rb,(-1,1,1))],1); M=len(a)
    i=np.arange(n); j=(i+1)%n; f=np.stack([i,j,j+n,i+n],1)[None]+np.arange(M)[:,None,None]*2*n
    return v.reshape(-1,3),f.reshape(-1,4)
def box(name,c,s,m,rz=0):
    v=np.array([[x,y,z] for x in(-.5,.5) for y in(-.5,.5) for z in(-.5,.5)])*s; ca,sa=math.cos(rz),math.sin(rz)
    v=np.stack([v[:,0]*ca-v[:,1]*sa,v[:,0]*sa+v[:,1]*ca,v[:,2]],1)+c
    return mesh(name,v,[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]],m)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2); ic=bpy.context.object; IV=np.array([v.co[:] for v in ic.data.vertices]); IF=np.array([p.vertices[:] for p in ic.data.polygons]); bpy.data.objects.remove(ic)
def blobs(c,s):  # s: Mx3 radii
    M=len(c); jit=1+R.normal(0,.05,(M,len(IV),1)); v=c[:,None]+IV[None]*s[:,None]*jit
    return v.reshape(-1,3),(IF[None]+np.arange(M)[:,None,None]*len(IV)).reshape(-1,3)
def noise1(x,seed,scale):
    g=np.random.default_rng(seed).normal(size=4096); return np.interp((x/scale)%4000,np.arange(4096),np.convolve(g,[.25,.5,.25],'same'))
def noise2(x,y,seed,scale):
    g=np.random.default_rng(seed).random((256,256)); a=x/scale+500; b=y/scale+500; i=np.floor(a).astype(int); j=np.floor(b).astype(int); u=a-i; w=b-j; u=u*u*(3-2*u); w=w*w*(3-2*w); G=lambda p,q:g[p%256,q%256]
    return (G(i,j)*(1-u)+G(i+1,j)*u)*(1-w)+(G(i,j+1)*(1-u)+G(i+1,j+1)*u)*w-.5
# ---- ground, road, ruts
def ground():
    xs=np.arange(-110,110,.11); ys=np.concatenate([np.arange(-1,21,.045),np.arange(21,90,.35)]); X,Y=np.meshgrid(xs,ys,indexing='ij')
    road=1/(1+np.exp(-(Y-8.2)/.18))*1/(1+np.exp((Y-19.6)/.18))
    h=noise2(X,Y,1,3.1)*.22+noise2(X,Y,2,.8)*.05; dirt=np.zeros_like(X)
    for i,y0 in enumerate([9.7,10.0,11.4,11.75,13.2,14.9,15.2,16.6,16.95,18.1]):
        c=y0+noise1(xs,20+i,14)[:,None]*.32+noise1(xs,50+i,3)[:,None]*.05; wd=.24+.09*noise1(xs,80+i,5)[:,None].clip(-1,1.5)
        k=np.exp(-((Y-c)/wd)**4)*(.55+.45*((i*7)%3)/2); dirt=np.maximum(dirt,k); 
        h=h*(1-.0*k)+np.exp(-((np.abs(Y-c)-.42)/.12)**2)*.035
    h=h*(1-road*.8)-.16*road-.05*dirt*road+noise2(X,Y,5,.22)*.035*road; h[:,ys>21]+=0
    dirt=dirt*road*(.35+1.1*(noise2(X/5,Y,6,.30)+.5))+road*(.12+.5*(noise2(X/5,Y,9,.45)+.5)*(noise2(X/9,Y,19,1.6)+.5))
    nx,ny=X.shape; idx=np.arange(nx*ny).reshape(nx,ny); f=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).reshape(-1,4)
    m=mat('ground',(.8,.8,.82),.65,noise=(9,.018)); nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    at=nt.nodes.new('ShaderNodeVertexColor'); at.layer_name='c'; nt.links.new(at.outputs[0],b.inputs['Base Color'])
    o=mesh('ground',np.stack([X,Y,h],-1).reshape(-1,3),f,m,True); d=dirt.clip(0,1).reshape(-1,1)
    c=np.array([.78,.78,.80])*(1-d)+np.array([.085,.072,.062])*d; a=o.data.color_attributes.new('c','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.concatenate([c,np.ones_like(d)],1).astype('f4').ravel())
ground()
# ---- trees
def tree(seed,H,levels=8,spread=.62,trop=.10,rad=.17,snow=1.,minr=.006):
    g=np.random.default_rng(seed); P=np.zeros((1,3)); D=np.array([[0,0,1.]]); L=H*.21; r=np.array([rad]); A=[];B=[];RA=[];RB=[]
    for lv in range(levels):
        segs=[]; p=P; d=D; M=len(P); ln=L*g.uniform(.75,1.25,(M,1))/3
        for q in range(3):
            d=d+g.normal(0,.13 if lv else .04,(M,3))+[0,0,trop*.4]; d/=np.linalg.norm(d,axis=1)[:,None]; e=p+d*ln
            r2=np.maximum(r*.9,minr); A.append(p);B.append(e);RA.append(r);RB.append(r2); p=e; r=r2; segs.append((p,d,r))
        nP=[];nD=[];nr=[]
        for (p,d,rr),dr,sp in((segs[2],.72,.55),(segs[2],.66,1.),(segs[1],.6,1.25),(segs[0] if lv>1 else segs[2],.55,1.2)):
            keep=g.random(M)<(.93 if lv<4 else .72); v=g.normal(size=(M,3)); v-=(v*d).sum(1)[:,None]*d; v/=np.linalg.norm(v,axis=1)[:,None]
            nd=d+v*spread*sp*g.uniform(.7,1.3,(M,1))+[0,0,trop]; nd/=np.linalg.norm(nd,axis=1)[:,None]; nP.append(p[keep]);nD.append(nd[keep]);nr.append(np.maximum(rr*dr,minr)[keep])
        P,D,r=map(np.concatenate,(nP,nD,nr)); L*=.78
        if len(P)>26000: s=g.choice(len(P),26000,False); P,D,r=P[s],D[s],r[s]
    A,B,RA,RB=map(np.concatenate,(A,B,RA,RB)); ho=1-np.abs((B-A)[:,2])/np.linalg.norm(B-A,axis=1); k=(ho>.08)&(g.random(len(A))<.9)
    w=mesh('w',*tubes(A,B,RA,RB,4),BARK,link=False); t=(np.minimum(RA,.05)*.55+.011*snow)*(.6+.9*ho)*g.uniform(.6,1.4,len(A)); off=np.zeros_like(A); off[:,2]=RA*.75+t*.55
    s=mesh('s',*tubes((A+off)[k],(B+off)[k],t[k],t[k],5),SNOW,True,link=False); print('tree',len(A)); return w,s
big=[tree(s,11,8,.62,.12,.2,1.9,.009) for s in(1,2,3)]; near=tree(9,8,8,.6,.05,.13,1.0,.004); bare=tree(14,4.6,7,.8,.03,.04,.22,.0028)
def put(t,x,y,s=1,rz=0,z=0,sz=None):
    for o in t: inst(o,(x,y,z),s,rz,sz)
for i,(x,y,s) in enumerate([(9,28,1.0),(21,29,.85),(24.5,31,.8),(33,28.5,1.0),(44,33,1.1),(-9.5,25.5,.85),(-15.5,24.5,.95),(-21,26,.8),(-3,28,.8),(-31,27,.95),(-39,29,1.0),(-50,26,1.1),(-60,32,1.2),(60,30,1.2),(75,34,1.3),(-27,34,1.1),(-8,46,1.2),(-20,48,1.3),(4,52,1.2),(26,52,1.3),(50,50,1.3),(-45,46,1.3)]): put(big[i%3],x,y,s*1.3,i*1.7,-1.6)
put(near,10.6,6.6,1.0,.6); put(bare,-3.9,1.2,1.1,2.0,-.1); put(bare,-4.9,2.1,1.2,4.1,-.1)
# ---- foreground bushes
def bush(cx,cy,rx,ry,rz,n,cz=.75):
    d=R.normal(size=(n,3)); d/=np.linalg.norm(d,axis=1)[:,None]; d=d[d[:,2]>-.35]; bump=1+.13*np.sin(d[:,0]*7+cx*9)+.13*np.sin(d[:,1]*8+cy*5)+.08*np.sin(d[:,2]*9)
    p=d*np.array([rx,ry,rz])*(bump*R.uniform(.82,1.04,len(d)))[:,None]+[cx,cy,cz]; M=len(p); K=9
    a=(d[:,None]+R.normal(0,.75,(M,K,3))); a/=np.linalg.norm(a,axis=2)[...,None]; b=np.cross(a,R.normal(size=(M,K,3))); b/=np.linalg.norm(b,axis=2)[...,None]
    l=R.uniform(.045,.085,(M,K,1)); o=p[:,None]+R.normal(0,.03,(M,K,3)); v=np.stack([o,o+a*l*.5+b*l*.27,o+a*l,o+a*l*.5-b*l*.27],2).reshape(-1,3)
    mesh('leaf',v,np.arange(len(v)).reshape(-1,4),LEAF); k=(d[:,2]>.0)&(R.random(M)<.42*(.35+d[:,2])); q=p[k]; s=R.uniform(.026,.062,(len(q),1))*[1.15,1.15,.72]
    mesh('cap',*blobs(q+[0,0,.03],s),SNOW,True); mesh('core',*blobs(np.array([[cx,cy,cz]]),np.array([[rx*.8,ry*.8,rz*.8]])),DARK,True)
for az,dist,r,h in[(2,3.7,.55,.75),(12,3.4,.7,.98),(24,3.5,.78,1.12),(37,3.3,.72,1.0),(50,3.6,.8,1.1),(63,3.4,.75,1.05),(76,3.6,.8,1.1),(30,2.5,.6,.65),(48,2.4,.6,.6),(14,2.5,.5,.5),(65,2.5,.6,.6)]:
    a=math.radians(az); bush(dist*math.sin(a),dist*math.cos(a),r,r,h,5200)
for i,x in enumerate(np.r_[-24:-4:4.4]):  # distant round shrubs
    bush(x+R.normal(0,.6),22.6+R.normal(0,.4),.85,.85,.8,3500,.5)
# ---- storage buildings, fence
def light(kind,loc,col,e,size=.4,rot=None):
    l=bpy.data.lights.new('l',kind); l.color=col; l.energy=e
    if kind=='AREA': l.size=size
    else: l.shadow_soft_size=size
    o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=rot or (0,0,0); sc.collection.objects.link(o)
def unit(x0,x1,y,h=3.1,doors=True):
    box('b',((x0+x1)/2,y+4,h/2),(x1-x0,8,h),WALL); box('r',((x0+x1)/2,y+3.9,h+.17),(x1-x0+.5,8.7,.34),SNOW); box('e',((x0+x1)/2,y-.3,h-.05),(x1-x0+.4,.5,.12),DARK)
    x=x0+1.6; i=0
    while x<x1-1.4:
        if doors and i%5!=4:
            box('d',(x,y-.03,1.2),(2.3,.06,2.4),RED)
            for z in np.arange(.25,2.4,.24): box('rib',(x,y-.07,z),(2.3,.03,.025),DARK)
        if i%3==1: box('lm',(x+1.4,y-.25,h-.35),(.32,.2,.16),COOL); light('AREA',(x+1.4,y-.5,h-.4),(.78,.92,1),60,.5,(math.radians(35),0,0))
        x+=3.0; i+=1
unit(-2,6,35,3.3,False); unit(8,31,34); unit(34,66,37,3.4)
light('AREA',(1.5,34,3),(.78,.92,1),28,.5,(math.radians(35),0,0)); box('lm',(1.5,34.8,3),(.4,.2,.18),COOL)
for x in np.arange(-2,70,2.5): box('fp',(x,24.5,.8),(.07,.07,1.6),DARK)
box('fence',(34,24.5,.75),(72,.03,1.35),DARK); box('fs',(34,24.5,1.48),(72,.13,.11),SNOW)
# ---- utility poles + wires
px=[-85,-52,-20,14,47,82]
for x in px:
    v,f=tubes([[x,22,-.3]],[[x+.1,22,9.6]],.17,.12,10); mesh('pole',v,f,WOOD,True); box('x',(x,22,8.9),(.12,2.5,.13),WOOD); box('xs',(x,22,9.0),(.13,2.5,.07),SNOW)
A=[];B=[];th=[]
for x0,x1 in zip(px,px[1:]):
    for dy,z,sag,t in((-1.1,9.1,.7,.013),(0,9.75,.6,.013),(1.1,9.1,.75,.013),(0,7.2,.8,.022),(0.05,6.7,.9,.03),(-.05,6.2,.8,.024)):
        s=np.linspace(0,1,25); q=np.stack([x0+(x1-x0)*s,np.full(25,22+dy),z-sag*4*s*(1-s)],1); A.append(q[:-1]);B.append(q[1:]); th+= [t]*24
A=np.concatenate(A);B=np.concatenate(B);th=np.array(th); mesh('wire',*tubes(A,B,th,th,5),DARK); mesh('ws',*tubes(A+[0,0,.03],B+[0,0,.03],th*.9,th*.9,5),SNOW)
# ---- sign, street light, traffic signal, near post, porch eave
box('sg',(41,26.5,4.6),(2.6,.3,1.3),AMB); box('sg2',(41,26.6,4.6),(2.8,.3,1.5),DARK); box('sgp',(41,26.6,2),(.2,.2,4),DARK); box('sgs',(41,26.5,5.4),(2.8,.4,.14),SNOW)
for x,y in((-31,20.8),(-68,20.8)):
    mesh('lp',*tubes([[x,y,0],[x,y,8.3]],[[x,y,8.3],[x,y-2.4,8.8]],.09,.06,8),STEEL); box('lh',(x,y-2.6,8.8),(.35,.8,.16),STEEL); box('ll',(x,y-2.6,8.69),(.26,.6,.05),WARM); light('POINT',(x,y-2.6,8.4),(1,.73,.45),5200,.2)
mesh('ma',*tubes([[-44,20.6,0],[-44,20.6,6.2]],[[-44,20.6,6.4],[-44,11.5,6.6]],.12,.08,8),STEEL); box('mas',(-44,16,6.62),(.14,9,.08),SNOW)
for y in(12.4,15.6): box('sig',(-43.8,y,6.0),(.32,.36,1.05),DARK); box('g',(-43.62,y,5.67),(.03,.22,.22),GRN)
a=math.radians(-41); X,Y=3.3*math.sin(a),3.3*math.cos(a)
mesh('np',*tubes([[X,Y,-.3]],[[X,Y,2.42]],.032,.032,8),DARK); box('ns',(X,Y+.03,2.18),(.30,.015,.42),STEEL,.35); box('ncap',(X,Y+.03,2.41),(.31,.05,.05),SNOW,.35); box('ns2',(X-.05,Y+.03,1.72),(.2,.015,.3),STEEL,.35)
box('eave',(4.05,1.55,5.0),(1.6,3.0,.16),WOOD,-.35)
# ---- world, camera, render
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=(1,.93,.87,1); bg.inputs[1].default_value=.22
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); co.location=(0,0,2.6); co.rotation_euler=(math.pi/2,0,0); sc.collection.objects.link(co); sc.camera=co
sc.render.use_border=True; sc.render.border_min_x=.05; sc.render.border_max_x=.87; sc.render.border_min_y=0; sc.render.border_max_y=1; sc.render.engine='CYCLES'; c.type='PANO'; T=c if hasattr(c,'panorama_type') else c.cycles
T.panorama_type='EQUIRECTANGULAR'; T.longitude_min=-math.pi/2;T.longitude_max=math.pi/2;T.latitude_min=-math.pi/4;T.latitude_max=math.pi/4
cy=sc.cycles; cy.device='CPU'; cy.samples=SPP; cy.use_denoising=True; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.03; cy.max_bounces=4; cy.diffuse_bounces=2; cy.sample_clamp_indirect=3
sc.render.resolution_x=W; sc.render.resolution_y=W//2; sc.render.resolution_percentage=100; sc.view_layers[0].use_pass_z=True
im=sc.render.image_settings
if hasattr(im,'media_type'): im.media_type='MULTI_LAYER_IMAGE'
im.file_format='OPEN_EXR_MULTILAYER'; im.color_depth='16' ; sc.render.filepath=OUT
t=time.time(); bpy.ops.render.render(write_still=True); print('render',time.time()-t)
m=bpy.data.materials.new('dep'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); cd=nt.nodes.new('ShaderNodeCameraData'); e=nt.nodes.new('ShaderNodeEmission'); o=nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(cd.outputs['View Distance'],e.inputs['Strength']); nt.links.new(e.outputs[0],o.inputs['Surface']); sc.view_layers[0].material_override=m; bg.inputs[1].default_value=0
cy.samples=1; cy.use_denoising=False; cy.use_adaptive_sampling=False; cy.max_bounces=0; cy.pixel_filter_type='BOX'; sc.render.filepath=OUT.replace('.exr','_z.exr'); bpy.ops.render.render(write_still=True)
