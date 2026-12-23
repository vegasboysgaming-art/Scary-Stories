// Original blocky avatars: rig, outfits, hair, drawn faces, and poses.
import {THREE,m,rbox,canvas,tex,envMap,clamp,lerp,hash,ss,rng,noise,Batch} from './core.js';
const lathe=(pts,a=0,l=Math.PI*2,n=40)=>new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(...p)),n,a,l);
function headPts(r,b,t,f){const p=[[.001,b]];for(let i=0;i<=6;i++){const a=-Math.PI/2+i/6*Math.PI/2;p.push([r-f+Math.cos(a)*f,b+f+Math.sin(a)*f])}for(let i=0;i<=6;i++){const a=i/6*Math.PI/2;p.push([r-f+Math.cos(a)*f,t-f+Math.sin(a)*f])}p.push([.001,t]);return p}
// ---- faces: every expression is a set of numbers, so they can blend ----
const F0={eo:1,eh:0,by:0,ba:0,bs:0,mc:.5,mw:1,mo:0,sk:0,bl:0,ps:1,lx:0,ly:0,sw:0,te:0};
export const FACES={
 neutral:{mc:.25},happy:{mc:1,mw:1.15,by:.25,bl:.35},grin:{mc:1,mw:1.3,mo:.35,te:1,by:.3,bl:.3},smug:{mc:.7,sk:1,eo:.58,ba:.25,bs:1,by:-.05},
 nervous:{mc:-.25,mw:.75,ba:-.7,by:.3,sw:1,ps:.85},shocked:{mc:-.2,mw:.8,mo:1,eo:1.35,by:.95,ps:.5},angry:{mc:-.8,ba:1.1,by:-.3,eo:.8,te:1,ps:.8},
 laugh:{eh:1,mc:1,mw:1.35,mo:.95,te:1,by:.5,bl:.6},annoyed:{mc:-.35,eo:.52,ba:.35,by:-.2},deadpan:{mc:0,mw:.8,eo:.55,by:.05},
 suspicious:{mc:-.2,sk:-.5,eo:.55,ba:.4,bs:.8},embarrassed:{mc:-.6,mw:.7,ba:-.8,by:.15,bl:1.5,sw:1,ps:.8,eo:.9},smile:{mc:.75,mw:1.05,by:.15},wow:{mc:.7,mo:.45,eo:1.15,by:.6,ps:1.1},worried:{mc:-.35,ba:-.6,by:.25},curious:{mc:.05,mw:.7,by:.45,bs:.7}};
const face=n=>({...F0,...FACES[n]});
/** fx(t,[[0,'smile'],[1.2,'shocked']]) : blends between named faces */
export function fx(t,l){let f=face(l[0][1]);for(let i=1;i<l.length;i++){const k=ss(l[i][0]-.08,l[i][0]+.12,t);if(k>0){const g=face(l[i][1]);for(const q in f)f[q]=lerp(f[q],g[q],k)}}return f}
function drawFace(g,f,c){const W=512,H=360;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);g.setTransform(1.1,0,0,1.1,-W*.05,-6);g.lineCap='round';g.lineJoin='round';
  if(f.bl>.02)for(const s of[-1,1]){const x=W/2+s*150,G=g.createRadialGradient(x,215,4,x,215,46);G.addColorStop(0,`rgba(255,70,80,${Math.min(.75,f.bl*.5)})`);G.addColorStop(1,'rgba(255,70,80,0)');g.fillStyle=G;g.fillRect(x-50,165,100,100)}
  for(const s of[-1,1]){const x=W/2+s*82,y=148;
    if(f.eh>.5){g.strokeStyle='#20161a';g.lineWidth=13;g.beginPath();g.moveTo(x-33,y+12);g.quadraticCurveTo(x,y-38,x+33,y+12);g.stroke()}
    else{const eh=Math.max(3,46*f.eo),ew=34;
      if(eh<7){g.strokeStyle='#20161a';g.lineWidth=11;g.beginPath();g.moveTo(x-33,y+6);g.quadraticCurveTo(x,y+20,x+33,y+6);g.stroke()}
      else{g.save();g.beginPath();g.ellipse(x,y,ew,eh,0,0,7);g.fillStyle='#fff';g.fill();g.clip();
        const ix=x+f.lx*15,iy=y+f.ly*14+4,ps=f.ps;g.fillStyle=c.eye;g.beginPath();g.ellipse(ix,iy,24*ps,32*ps,0,0,7);g.fill();const G=g.createLinearGradient(0,iy-32,0,iy+32);G.addColorStop(0,'#000c');G.addColorStop(1,'#0000');g.fillStyle=G;g.beginPath();g.ellipse(ix,iy,24*ps,32*ps,0,0,7);g.fill();
        g.fillStyle='#120c10';g.beginPath();g.ellipse(ix,iy,12*ps,17*ps,0,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.ellipse(ix-8*ps,iy-14*ps,8*ps,10*ps,0,0,7);g.fill();g.beginPath();g.ellipse(ix+9*ps,iy+12*ps,4*ps,5*ps,0,0,7);g.fill();
        g.fillStyle='#0002';g.fillRect(x-40,y-eh-2,80,11);g.restore();
        g.strokeStyle='#20161a';g.lineWidth=11;g.beginPath();g.ellipse(x,y,ew,eh,0,Math.PI*1.04,Math.PI*1.96);g.stroke();
        if(c.lash){g.lineWidth=8;g.beginPath();g.moveTo(x+s*31,y-eh*.45);g.lineTo(x+s*48,y-eh*.45-15);g.moveTo(x+s*24,y-eh*.75);g.lineTo(x+s*36,y-eh*.75-18);g.stroke()}
        g.lineWidth=4;g.strokeStyle='#20161a99';g.beginPath();g.ellipse(x,y,ew,eh,0,.2,Math.PI-.2);g.stroke()}}
    const by=y-68-f.by*24-(s>0?f.bs*17:0),t=f.ba*15*s*-1;g.strokeStyle=c.brow;g.lineWidth=c.lash?11:17;g.beginPath();g.moveTo(x-34,by+(s<0?-1:1)*0-t+4);g.quadraticCurveTo(x,by-9,x+34,by+t+4);g.stroke()}
  // mouth
  const x=W/2+f.sk*20,y=262,w=52*f.mw,c1=f.mc*24,o=f.mo*52;const L=[x-w,y-c1*.55+(f.sk>0?f.sk*9:0)],R=[x+w,y-c1*.55-(f.sk>0?f.sk*13:0)];
  if(f.mo<.06){g.strokeStyle='#3b1a1c';g.lineWidth=11;g.beginPath();g.moveTo(...L);g.quadraticCurveTo(x,y+c1,...R);g.stroke()}
  else{g.beginPath();g.moveTo(...L);g.quadraticCurveTo(x,y+c1*.55-o*.42,...R);g.bezierCurveTo(x+w*.8,y+o*1.1+c1*.7,x-w*.8,y+o*1.1+c1*.7,...L);g.closePath();g.fillStyle='#5a1520';g.fill();g.save();g.clip();
    g.fillStyle='#ee6b78';g.beginPath();g.ellipse(x,y+o*1.05+c1*.5+6,w*.6,o*.5+6,0,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(...L);g.quadraticCurveTo(x,y+c1*.55-o*.42,...R);const d=Math.min(17,4+o*.3);g.lineTo(R[0],R[1]+d);g.quadraticCurveTo(x,y+c1*.55-o*.42+d,L[0],L[1]+d);g.fill();g.restore();g.strokeStyle='#3b1a1c';g.lineWidth=8;g.stroke();
    g.beginPath();g.moveTo(...L);g.quadraticCurveTo(x,y+c1*.55-o*.42,...R);g.bezierCurveTo(x+w*.8,y+o*1.1+c1*.7,x-w*.8,y+o*1.1+c1*.7,...L);g.stroke()}
  if(f.sw>.4){g.fillStyle='#9fdcff';g.strokeStyle='#4aa5d8';g.lineWidth=4;const X=W/2+178,Y=112;g.beginPath();g.moveTo(X,Y-34);g.quadraticCurveTo(X+24,Y+8,X,Y+18);g.quadraticCurveTo(X-24,Y+8,X,Y-34);g.fill();g.stroke()}
}
// ---- hair ----
function hair(kind,col){const b=new Batch(),M=m(col,null,1,{roughness:.55,flatShading:kind!=='curly'}),S=m(col,null,1,{roughness:.55,side:THREE.DoubleSide}),r=rng(77);
  const top=(y=.3,R=.7)=>{const p=headPts(R,-.6,.76,.26).filter(q=>q[1]>=y);p.unshift([R*.96,y]);b.geo(lathe(p),S)}, back=(y0=-.45,R=.7,a=2.0)=>b.geo(lathe([[R-.05,y0],[R,y0+.05],[R,.4]],a,Math.PI*2-2*a,30),S);
  const spike=(az,el,len,wd,tilt=.5)=>{const g=new THREE.ConeGeometry(wd,len,6);g.scale(1,1,.6);g.translate(0,len*.36,0);const d=new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(d.x*1.1,d.y+tilt,d.z*1.1).normalize());g.applyQuaternion(q);g.translate(d.x*.56,.22+d.y*.42,d.z*.56);b.geo(g,M)};
  if(kind==='spiky'){top(.36);back(-.25,.7,1.6);for(let i=0;i<9;i++){const a=i/9*6.283+.35;if(Math.cos(a)>.55)continue;spike(a,.2,.56,.3,.75+r()*.3)}for(let i=0;i<8;i++)spike(i/8*6.283,.8,.7,.27,.35);spike(0,1.5,.55,.3);
    for(let i=0;i<5;i++){const x=(i-2)*.24,g=new THREE.ConeGeometry(.19,.42,6);g.scale(1,1,.55);b.geo(g,M,x,.43-(i%2)*.04,Math.sqrt(.53-x*x)-.01,Math.PI-.12,0,(i-2)*.12+.22)}}
  if(kind==='long'||kind==='pony'){top(.3,.71);back(kind==='long'?-1.35:-.3,.72,1.75);if(kind==='long')for(let i=0;i<9;i++){const a=1.75+i/8*(6.283-3.5);b.geo(new THREE.CapsuleGeometry(.17,1.15,4,8),S,Math.sin(a)*.68,-.75,Math.cos(a)*.68,0,0,Math.sin(a)*.1)}
    else{b.ball(.24,0,.45,-.75,m('#ffcf3f'));for(let i=0;i<4;i++)b.ball(.3-i*.045,0,.3-i*.36,-.98-Math.sin(i)*.12,S,3)}
    for(let i=0;i<7;i++){const x=(i-3)*.18,g=new THREE.CapsuleGeometry(.12,.28,4,8);b.geo(g,S,x,.44-Math.abs(i-2)*.012,Math.sqrt(.5-x*x)+.0,-.15,0,(i-2)*-.13)}for(const s of[-1,1])b.geo(new THREE.CapsuleGeometry(.1,.75,4,8),S,s*.64,-.05,.3)}
  if(kind==='curly'){for(let i=0;i<95;i++){const y=1-i/95*1.12,a=i*2.4,q=Math.sqrt(Math.max(0,1-y*y));if(y<.35&&Math.cos(a)>.35)continue;b.ball(.17+r()*.05,Math.sin(a)*q*.67,.2+y*.52,Math.cos(a)*q*.66,S,2)}}
  if(kind==='slick'){top(.4,.69);back(-.15,.68,1.35);for(let row=0;row<2;row++)for(let i=0;i<5-row;i++){const x=(i-(4-row)/2)*.27,g=new THREE.ConeGeometry(.24,1.05,7);g.translate(0,.32,0);b.geo(g,M,x,.62+row*.12,.5-row*.4,-1.02+row*.12,0,-x*.35)}}
  if(kind==='bob'){top(.3,.72);back(-.5,.75,1.3);for(let i=0;i<8;i++){const x=(i-3.5)*.16;b.geo(new THREE.CapsuleGeometry(.11,.2,4,8),S,x,.43,Math.sqrt(.5-x*x)+.01,-.1)}}
  if(kind==='cap'){back(-.2,.68);const C=m('#e8e8ee'),D=m('#2c3e8f');const p=headPts(.74,-.6,.84,.34).filter(q=>q[1]>=.28);p.unshift([.74,.28]);b.geo(lathe(p),D);b.ball(.07,0,.85,0,C);b.geo(new THREE.CylinderGeometry(.62,.62,.07,24,1,false,-Math.PI/2,Math.PI),D,0,.32,.52,.08)}
  const g=b.done();return g}
// ---- body ----
export const ACTORS={};const actors=ACTORS;
export function actor(name,o){
  const root=new THREE.Group(),hip=new THREE.Group(),torso=new THREE.Group(),neck=new THREE.Group();root.add(hip);hip.add(torso);torso.add(neck);
  const sk=m(o.skin,null,1,{roughness:.55}),sh=m(o.shirt,'fabric',.5,{roughness:.8}),pt=m(o.pants,'fabric',.4,{roughness:.85}),tr=m(o.trim||'#ffffff',null,1),so=m(o.shoe||'#f3f3f3'),sl=m('#ffffff');
  const add=(p,f)=>{const b=new Batch();f(b);p.add(b.done())};
  hip.position.y=2;
  add(torso,b=>{b.r(2,2,1,0,1,0,sh,.13);
    if(o.top==='hoodie'){b.geo(new THREE.TorusGeometry(.5,.2,10,24),sh,0,2.0,-.08,Math.PI/2-.25);b.r(1.15,.55,.1,0,.42,.5,sh,.05);b.r(1.25,.07,.13,0,.72,.5,tr,.03);for(const s of[-1,1]){b.cyl(.035,.035,.55,s*.25,1.55,.53,sl);b.ball(.055,s*.25,1.27,.53,sl)}b.r(2.05,.16,1.05,0,.08,0,tr,.06);if(o.logo)b.pic(.95,.5,0,1.15,.507,o.logo,0,{transparent:true})}
    if(o.top==='varsity'){b.r(.62,1.96,.08,0,1,.49,m('#17171d'),.03);for(const s of[-1,1])b.r(.07,1.95,.12,s*.33,1,.5,tr,.03);b.r(2.05,.2,1.05,0,.1,0,tr,.06);b.geo(new THREE.TorusGeometry(.52,.12,8,24),tr,0,2,0,Math.PI/2);const G=m('#dda41c',null,1,{metalness:.75,roughness:.4,envMapIntensity:.7});for(let i=0;i<15;i++){const a=(i/14-.5)*2.5;b.ball(.055,Math.sin(a)*.42,1.95-Math.cos(a)*.52,.56,G,1)}b.geo(new THREE.CylinderGeometry(.17,.17,.06,20),G,0,1.3,.59,Math.PI/2);b.pic(.42,.42,.66,1.4,.507,o.logo,0,{transparent:true});for(const y of[.5,.85,1.2,1.55])b.ball(.045,.43,y,.52,sl,1)}
    if(o.top==='sweater'){for(const y of[.75,1.0])b.r(2.03,.14,1.03,0,y,0,tr,.05);b.geo(new THREE.TorusGeometry(.45,.12,8,24),sh,0,2,0,Math.PI/2);b.r(2.04,.16,1.04,0,.08,0,sh,.06);if(o.logo)b.pic(.7,.6,0,1.45,.507,o.logo,0,{transparent:true})}
    if(o.top==='cardigan'){b.r(.8,1.97,.06,0,1,.49,tr,.03);for(const s of[-1,1])b.r(.09,1.95,.12,s*.43,1,.5,sh,.03);for(const y of[.4,.75,1.1])b.ball(.05,.5,y,.56,sl,1)}
    if(o.top==='tee'){b.r(2.02,.35,1.02,0,1.15,0,tr,.05);b.geo(new THREE.TorusGeometry(.42,.07,8,24),tr,0,2,0,Math.PI/2)}
    if(o.pack){const q=m(o.pack,'fabric',.5);b.r(1.5,1.65,.6,0,1.05,-.82,q,.2);b.r(1.1,.7,.25,0,.75,-1.18,q,.1);b.r(1.12,.05,.27,0,1.02,-1.18,sl,.02);for(const s of[-1,1]){b.r(.22,1.5,.1,s*.68,1.25,.5,q,.04);b.r(.22,.1,1.1,s*.68,2.0,0,q,.04)}}
    b.cyl(.3,.32,.18,0,2.06,0,sk)});
  neck.position.set(0,2.08,0);const hd=new THREE.Group();hd.position.y=.6;neck.add(hd);
  add(hd,b=>{b.geo(lathe(headPts(.645,-.6,.65,.2)),sk);if(o.glasses){for(const s of[-1,1])b.geo(new THREE.TorusGeometry(.2,.03,8,24),m('#222'),s*.24,.08,.66);b.box(.1,.04,.04,0,.08,.68,m('#222'))}if(o.shades){for(const s of[-1,1])b.r(.46,.27,.08,s*.27,.5,.79,m('#0b0b10',null,1,{roughness:.05,metalness:.6,envMapIntensity:1.5}),.05,0,-.35);b.r(1.0,.07,.09,0,.62,.77,m('#ffc928',null,1,{metalness:.9,roughness:.2}),.02,0,-.5)}if(o.earring)for(const s of[-1,1])b.ball(.06,s*.66,-.25,.1,m('#ffc928',null,1,{metalness:.9,roughness:.2}))});
  hd.add(hair(o.hair,o.hairc));
  const fc=canvas(512,360,()=>{}),ft=tex(fc,false),fg=fc.getContext('2d');const fm=new THREE.Mesh(lathe([[.65,-.5],[.65,.5]],-1.1,2.2,32),new THREE.MeshStandardMaterial({map:ft,emissive:'#ffffff',emissiveMap:ft,emissiveIntensity:.32,transparent:true,roughness:.6,polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false}));fm.receiveShadow=true;hd.add(fm);
  const limb=(x,y,p,isArm)=>{const s=new THREE.Group(),e=new THREE.Group();s.position.set(x,y,0);s.rotation.order='ZXY';p.add(s);s.add(e);
    if(isArm){const sm=o.sleeve?m(o.sleeve,'fabric',.5,{roughness:.8}):sh;add(s,b=>b.r(.98,1.25,.98,0,-.4,0,sm,.16));e.position.y=-.85;add(e,b=>{if(o.short){b.r(.9,1.15,.9,0,-.5,0,sk,.16)}else{b.r(.96,.85,.96,0,-.3,0,sm,.14);b.r(1.0,.16,1.0,0,-.7,0,tr,.06);b.r(.86,.42,.86,0,-.92,0,sk,.14)}})}
    else{add(s,b=>b.r(.96,1.2,.96,0,-.45,0,pt,.12));e.position.y=-1;add(e,b=>{b.r(.95,.85,.95,0,-.3,0,pt,.1);b.r(.98,.32,1.18,0,-.8,.08,so,.12);b.r(1.0,.1,1.22,0,-.95,.08,sl,.04)})}
    return{s,e}};
  const aL=limb(1.5,1.62,torso,1),aR=limb(-1.5,1.62,torso,1),lL=limb(.5,0,hip,0),lR=limb(-.5,0,hip,0);
  root.traverse(q=>{if(q.isMesh&&q!==fm){q.castShadow=true;q.receiveShadow=true}});
  const A={name,root,hip,torso,neck,hd,aL,aR,lL,lR,o,last:'',seed:Object.keys(actors).length*7.3+1,hand:new THREE.Group()};aR.e.add(A.hand);A.hand.position.set(0,-1.1,.2);
  A.face=f=>{const k=JSON.stringify(f,(a,v)=>typeof v==='number'?Math.round(v*50)/50:v);if(k===A.last)return;A.last=k;drawFace(fg,f,{eye:o.eye||'#6b3d1e',brow:o.brow||o.hairc,lash:o.lash});ft.needsUpdate=true};
  return actors[name]=A}
// ---- poses.  arm = [forward, out, elbow, twist-in] ----
const P0={aL:[.05,.09,.18,0],aR:[.05,.09,.18,0],lL:[0,.02,0],lR:[0,.02,0],lean:0,roll:0,ty:0,hy:0,hp:0,hr:0,y:0};
export const mixP=(a,b,k)=>{const r={};for(const q in P0){const A=a[q]??P0[q],B=b[q]??P0[q];r[q]=Array.isArray(A)?A.map((v,i)=>lerp(v,B[i],k)):lerp(A,B,k)}return r};
export const P={
 idle:(t,s=0)=>{const b=Math.sin(t*2.1+s);return{...P0,aL:[.05+.03*b,.09+.02*b,.2,0],aR:[.05-.02*b,.09+.02*b,.2,0],y:.015*b,hp:.02*b,hy:.05*noise(t*.7+s*3),roll:.012*Math.sin(t*1.1+s)}},
 walk:(ph,a=1)=>{const s=Math.sin(ph),c=Math.cos(ph);return{...P0,lL:[.62*s*a,.02,Math.max(0,-c)*.95*a+.08],lR:[-.62*s*a,.02,Math.max(0,c)*.95*a+.08],aL:[-.55*s*a,.1,.45,0],aR:[.55*s*a,.1,.45,0],y:Math.abs(c)*.13*a-.06*a,lean:.05*a,ty:-.09*s*a,hy:.07*s*a}},
 crossed:t=>({...P.idle(t),aL:[.82,-.12,1.5,1.42],aR:[.5,-.12,1.55,1.42],lean:-.06}),
 hips:t=>({...P.idle(t),aL:[-.35,.62,1.35,.9],aR:[-.35,.62,1.35,.9],lean:-.04}),
 wave:t=>({...P.idle(t),aR:[.25,2.45+.28*Math.sin(t*11),.45,0],roll:.05,hr:.07}),
 shrug:t=>({...P.idle(t),aL:[.35,.5,1.5,-.65],aR:[.35,.5,1.5,-.65],y:.06,hr:.14}),
 point:t=>({...P.idle(t),aR:[1.45,.05,.08,0],lean:.08}),
 laugh:t=>{const j=Math.sin(t*17);return{...P0,aL:[.6,.05,1.75,.9],aR:[.35+.05*j,.15,1.2,.6],lean:.16+.05*j,hp:-.22+.07*j,y:-.03+.035*j,roll:.04*Math.sin(t*4),hr:.08*Math.sin(t*3)}},
 slap:t=>({...P.laugh(t),aL:[.9+.25*Math.sin(t*9),.2,.7,.3],lean:.28}),
 think:t=>({...P.idle(t),aR:[.75,.0,2.15,.5],aL:[.6,0,1.45,1.0],hr:.1}),
 box:t=>({...P.idle(t),aL:[1.05,-.05,.55,.12],aR:[1.05,-.05,.55,.12],lean:-.06}),
 sit:t=>({...P.idle(t),lL:[1.5,.08,1.5],lR:[1.5,.08,1.5],aL:[.5,.05,1.0,.5],aR:[.5,.05,1.0,.5],y:-.42}),
 whisper:t=>({...P.idle(t),aR:[.95,-.05,1.95,.15],aL:[.2,.1,.4,0],lean:.2,hp:-.05}),
 facepalm:t=>({...P.idle(t),aR:[1.15,-.1,2.1,.35],hp:.22}),
 present:t=>({...P.idle(t),aR:[.55,1.25,.35,-.2],roll:-.04,hr:-.05}),
 stretch:t=>({...P.idle(t),aL:[2.9,.35,.5,0],aR:[2.9,.35,.5,0],lean:-.14,hp:-.2}),
 sip:t=>({...P.idle(t),aR:[.9,-.05,1.85,.3],hp:-.1}),mug:t=>({...P.idle(t),aR:[.35,.05,1.35,.3]}),
 fan:t=>({...P.sit(t),aR:[1.05,.2,1.5+.3*Math.sin(t*10),.3],aL:[.2,.9,1.2,-.2],lean:-.16}),
 shock:t=>({...P0,aL:[.3,.6,1.2,-.4],aR:[.3,.6,1.2,-.4],lean:-.2,y:.03,roll:.012*Math.sin(t*50)}),
 fists:t=>({...P0,aL:[-.25,.28,.5,.2],aR:[-.25,.28,.5,.2],lean:.1,roll:.01*Math.sin(t*45),hp:.03}),
 straps:t=>({...P.idle(t),aL:[.55,-.02,2.1,.35],aR:[.55,-.02,2.1,.35]}),
};
/** small speech gestures on top of any pose, driven by loudness */
export function gesture(p,t,amt,seed){const q=mixP(p,p,0),n=noise(t*1.7+seed*5),n2=noise(t*1.3+seed*9);q.aL[0]+=amt*(.28+.22*n);q.aL[2]+=amt*(.6+.35*n);q.aR[0]+=amt*(.3+.25*n2);q.aR[2]+=amt*(.65+.35*n2);q.aL[3]-=amt*.2;q.hp+=amt*.09*Math.sin(t*6.3+seed);q.hr+=amt*.07*n;q.ty+=amt*.08*n2;return q}
export function setPose(A,p){const L=(l,v,s)=>{l.s.rotation.set(-v[0],-s*(v[3]||0),s*v[1]);l.e.rotation.x=-v[2]};L(A.aL,p.aL,1);L(A.aR,p.aR,-1);
  for(const[l,v,s]of[[A.lL,p.lL,1],[A.lR,p.lR,-1]]){l.s.rotation.set(-v[0],0,s*v[1]);l.e.rotation.x=v[2]}
  A.hip.position.y=2+p.y;A.torso.rotation.set(p.lean,p.ty,p.roll);A.neck.rotation.set(p.hp-p.lean*.6,p.hy-p.ty*.6,p.hr,'YXZ')}
