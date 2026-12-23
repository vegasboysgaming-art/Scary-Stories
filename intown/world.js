// Original blocky 3D town: characters, sets and props. Nothing here is a Roblox asset.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export const rnd=s=>{let a=s*7919+13;return()=>{a=(a*16807)%2147483647;return a/2147483647}};
const mats={};
export const M=(c,o={})=>{const k=c+JSON.stringify(o);return mats[k]??=new T.MeshLambertMaterial({color:c,...o})};
const geo={};
export function box(p,w,h,d,c,x=0,y=0,z=0,r=0,o){const k=[w,h,d,r].join();const g=geo[k]??=r?new RoundedBoxGeometry(w,h,d,3,r):new T.BoxGeometry(w,h,d);
  const m=new T.Mesh(g,c.isMaterial?c:M(c,o));m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;p.add(m);return m}
export function cyl(p,r1,r2,h,c,x=0,y=0,z=0,n=20,o){const m=new T.Mesh(new T.CylinderGeometry(r1,r2,h,n),c.isMaterial?c:M(c,o));m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;p.add(m);return m}
export function ball(p,r,c,x=0,y=0,z=0,o){const m=new T.Mesh(new T.SphereGeometry(r,20,14),c.isMaterial?c:M(c,o));m.position.set(x,y,z);m.castShadow=true;p.add(m);return m}
export function tex(w,h,f,rep){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;if(rep){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...rep)}return t}
export const grp=(p,x=0,y=0,z=0,ry=0)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;p.add(g);return g};
export function sign(p,w,h,lines,bg,fg,x,y,z,ry=0,glow){const t=tex(1024,Math.round(1024*h/w),(c,W,H)=>{c.fillStyle=bg;c.fillRect(0,0,W,H);c.strokeStyle=fg;c.lineWidth=18;c.strokeRect(22,22,W-44,H-44);c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';
  let s=H/(lines.length+.6)*.86;c.font=`800 ${s}px Montserrat`;const mw=Math.max(...lines.map(l=>c.measureText(l).width));if(mw>W*.86){s*=W*.86/mw;c.font=`800 ${s}px Montserrat`}
  lines.forEach((l,i)=>c.fillText(l,W/2,H/2+(i-(lines.length-1)/2)*s*1.12))});
  const m=new T.Mesh(new T.PlaneGeometry(w,h),glow?new T.MeshBasicMaterial({map:t}):new T.MeshLambertMaterial({map:t}));m.position.set(x,y,z);m.rotation.y=ry;m.receiveShadow=true;p.add(m);return m}

// ---------- faces ----------
const faces={};
function face(e,o){const k=e+JSON.stringify(o);return faces[k]??=tex(512,512,(c)=>{
  c.lineCap='round';c.lineJoin='round';c.strokeStyle=c.fillStyle='#17120f';
  const eye=(x,y,rx,ry,px=0,py=0)=>{c.fillStyle='#fff';c.beginPath();c.ellipse(x,y,rx,ry,0,0,7);c.fill();c.lineWidth=9;c.stroke();c.fillStyle='#17120f';c.beginPath();c.ellipse(x+px,y+py,rx*.52,ry*.58,0,0,7);c.fill();c.fillStyle='#fff';c.beginPath();c.arc(x+px-rx*.18,y+py-ry*.25,rx*.2,0,7);c.fill();c.fillStyle='#17120f'};
  const line=(w,...p)=>{c.lineWidth=w;c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.stroke()};
  const arc=(x,y,r,a,b,w=14)=>{c.lineWidth=w;c.beginPath();c.arc(x,y,r,a,b);c.stroke()};
  const L=160,R=352;
  const mouth=(w,h,y=345,teeth=1)=>{c.fillStyle='#5b1620';c.beginPath();c.moveTo(256-w,y);c.quadraticCurveTo(256,y+14,256+w,y);c.quadraticCurveTo(256+w*.8,y+h,256,y+h);c.quadraticCurveTo(256-w*.8,y+h,256-w,y);c.fill();c.lineWidth=9;c.stroke();c.save();c.clip();if(teeth){c.fillStyle='#fff';c.fillRect(256-w,y-4,2*w,h*.28)}c.fillStyle='#e8606e';c.beginPath();c.ellipse(256,y+h,w*.6,h*.35,0,0,7);c.fill();c.restore();c.fillStyle='#17120f'};
  const brow=(l,r)=>{line(17,L-48,150+l,L+42,150+r);line(17,R+48,150+l,R-42,150+r)};
  if(e=='happy'){eye(L,232,38,50);eye(R,232,38,50);brow(0,-14);mouth(82,82)}
  if(e=='smile'){eye(L,232,36,48);eye(R,232,36,48);brow(4,-4);arc(256,310,70,.35,2.8)}
  if(e=='talk'){eye(L,232,37,49);eye(R,232,37,49);brow(-4,-10);mouth(48,58)}
  if(e=='shock'){eye(L,225,55,68,0,0);eye(R,225,55,68,0,0);line(17,L-40,120,L+36,106);line(17,R+40,120,R-36,106);c.fillStyle='#5b1620';c.beginPath();c.ellipse(256,392,46,66,0,0,7);c.fill();c.lineWidth=9;c.stroke()}
  if(e=='joy'){arc(L,250,42,3.4,6.02,17);arc(R,250,42,3.4,6.02,17);brow(-14,-24);mouth(98,108,325);c.fillStyle='#ff7f8f66';for(const x of[92,420]){c.beginPath();c.ellipse(x,310,38,24,0,0,7);c.fill()}}
  if(e=='scared'){eye(L,232,46,56,0,8);eye(R,232,46,56,0,8);line(17,L-48,158,L+40,122);line(17,R+48,158,R-40,122);c.lineWidth=14;c.beginPath();c.moveTo(180,380);for(let i=0;i<7;i++)c.lineTo(192+i*22,i%2?368:392);c.stroke();c.fillStyle='#7cc8ff';c.beginPath();c.ellipse(440,170,14,26,0,0,7);c.fill()}
  if(e=='angry'){eye(L,240,38,40,6,4);eye(R,240,38,40,-6,4);line(24,L-54,150,L+50,198);line(24,R+54,150,R-50,198);if(o.stache)mouth(52,56,362);else arc(256,412,60,3.6,5.8,16)}
  if(e=='cry'){line(17,L-36,215,L+30,240,L-36,262);line(17,R+36,215,R-30,240,R+36,262);line(17,L-46,170,L+40,140);line(17,R+46,170,R-40,140);c.fillStyle='#69bdf7';c.fillRect(L-22,265,34,170);c.fillRect(R-12,265,34,170);c.fillStyle='#17120f';mouth(70,74,360)}
  if(e=='smug'){line(17,L-42,232,L+42,232);line(17,R-42,232,R+42,232);c.beginPath();c.arc(L+6,234,26,0,3.14);c.fill();c.beginPath();c.arc(R+6,234,26,0,3.14);c.fill();line(17,L-46,176,L+44,190);line(17,R+46,140,R-44,160);c.lineWidth=15;c.beginPath();c.moveTo(200,365);c.quadraticCurveTo(290,400,335,335);c.stroke()}
  if(e=='glow'){c.fillStyle='#fff';c.shadowColor='#fff';c.shadowBlur=40;o={};for(let i=0;i<3;i++){c.beginPath();c.ellipse(L,240,34,15,.2,0,7);c.ellipse(R,240,34,15,-.2,0,7);c.fill()}}
  if(o.stache){c.fillStyle=o.stache;c.beginPath();c.moveTo(256,318);c.bezierCurveTo(200,280,130,320,96,372);c.bezierCurveTo(150,378,220,384,256,345);c.bezierCurveTo(292,384,362,378,416,372);c.bezierCurveTo(382,320,312,280,256,318);c.fill()}
})}

// ---------- characters ----------
const all=[];
export function person(scene,o){
  const g=grp(scene),hip=grp(g,0,2,0),skin=o.skin??'#f2c79b',R=.13;
  box(hip,2,2,1.02,o.shirt,0,1,0,R);
  if(o.jacket){box(hip,.72,2.02,1.12,o.jacket,-.68,1,.01,R);box(hip,.72,2.02,1.12,o.jacket,.68,1,.01,R);box(hip,2.04,2.02,.5,o.jacket,0,1,-.32,R)}
  if(o.tie){box(hip,.24,1.2,.06,o.tie,0,1.25,.55)}
  if(o.sash){const s=box(hip,.42,2.5,1.16,o.sash,0,1,.02);s.rotation.z=.72;s.scale.y=.92;ball(hip,.2,'#ffd54a',.62,.5,.62)}
  if(o.badge){box(hip,.34,.34,.06,'#ffd23c',.5,1.45,.55).rotation.z=.78;box(hip,2.05,.28,1.08,'#15181f',0,.16,0,.05);box(hip,.4,.3,.1,'#d9b13b',0,.16,.53)}
  if(o.stripe){box(hip,2.03,.34,1.05,o.stripe,0,1.05,0,.05)}
  if(o.pocket){box(hip,1.2,.55,.1,o.pocket,0,.5,.52,.05);for(const x of[-.25,.25])box(hip,.06,.6,.06,'#dddddd',x,1.55,.55)}
  if(o.pack)box(hip,1.5,1.6,.6,o.pack,0,1.05,-.78,.2);
  const limb=(p,x,y,c,c2)=>{const a=grp(p,x,y,0);box(a,.98,1.42,1,c,0,-.6,0,R);box(a,.94,.62,.96,c2,0,-1.62,0,R);return a};
  const armL=limb(hip,-1.5,1.9,o.sleeve??o.jacket??o.shirt,o.hand??skin),armR=limb(hip,1.5,1.9,o.sleeve??o.jacket??o.shirt,o.hand??skin);
  const legL=limb(hip,-.5,.06,o.pants,o.shoes??'#222222'),legR=limb(hip,.5,.06,o.pants,o.shoes??'#222222');
  const head=grp(hip,0,2,0);const hw=o.head??1;head.scale.setScalar(hw);
  const skull=box(head,1.36,1.3,1.26,skin,0,.66,0,.32);
  const fm=new T.MeshLambertMaterial({transparent:true,map:face('smile',{stache:o.stache}),polygonOffset:true,polygonOffsetFactor:-2});
  const f=new T.Mesh(new T.PlaneGeometry(1.24,1.24),fm);f.position.set(0,.64,.645);head.add(f);
  if(o.hood){fm.color.set('#ffffff')}
  const hc=o.hair;
  if(o.style=='spiky'){box(head,1.5,.5,1.42,hc,0,1.3,-.06,.16);box(head,1.48,.95,.5,hc,0,.98,-.55,.16);const r=rnd(4);for(let i=0;i<15;i++){const m=new T.Mesh(new T.ConeGeometry(.27,.75,5),M(hc));m.position.set(-.62+(i%5)*.31,1.5-(i>9?.12:0),.52-Math.floor(i/5)*.5);m.rotation.set(.5-Math.floor(i/5)*.55+(r()-.5)*.3,r()*3,((i%5)-2)*-.28);m.castShadow=true;head.add(m)}
    for(let i=0;i<4;i++){const m=new T.Mesh(new T.ConeGeometry(.2,.5,5),M(hc));m.position.set(-.5+i*.33,1.14,.66);m.rotation.x=2.9;head.add(m)}}
  if(o.style=='short'){box(head,1.48,.42,1.4,hc,0,1.3,-.03,.16);box(head,1.46,.85,.45,hc,0,.98,-.54,.14)}
  if(o.style=='long'){box(head,1.5,.45,1.42,hc,0,1.3,-.03,.18);box(head,1.6,2,.5,hc,0,.45,-.55,.2);box(head,.24,1.5,.9,hc,-.72,.65,-.2,.1);box(head,.24,1.5,.9,hc,.72,.65,-.2,.1)}
  const hat=grp(head,0,1.32,0);
  if(o.hat=='top'){cyl(hat,1.12,1.12,.12,'#17171d',0,.05,0,28);cyl(hat,.76,.68,1.15,'#17171d',0,.66,0,28);cyl(hat,.72,.71,.24,'#c9262c',0,.28,0,28)}
  if(o.hat=='police'){cyl(hat,.95,.76,.42,'#1c2c5c',0,.24,0,24);cyl(hat,.78,.78,.2,'#0e1322',0,0,0,24);box(hat,1.1,.08,.5,'#0a0c14',0,-.04,.75,.03);box(hat,.28,.28,.08,'#ffd23c',0,.2,.84).rotation.z=.78}
  if(o.hat=='cap'){box(hat,1.46,.4,1.4,o.hatc,0,.05,0,.16);box(hat,1.2,.1,.7,o.hatc,0,-.08,.95,.04)}
  const hood=grp(head,0,0,0);
  if(o.hood){const c=o.shirt;box(hood,1.72,.4,1.7,c,0,1.42,-.1,.18);box(hood,.3,1.6,1.66,c,-.78,.72,-.1,.14);box(hood,.3,1.6,1.66,c,.78,.72,-.1,.14);box(hood,1.7,1.7,.36,c,0,.7,-.76,.16);box(hood,1.6,.26,.4,c,0,-.02,.55,.12)}
  const shades=grp(head,0,.72,.7);box(shades,.56,.36,.08,'#0b0b10',-.33,0,0,.04);box(shades,.56,.36,.08,'#0b0b10',.33,0,0,.04);box(shades,1.4,.1,.08,'#0b0b10',0,.12,0);for(const x of[-.42,.24]){const q=box(shades,.07,.26,.02,'#8fa6c0',x,.02,.05);q.rotation.z=-.5}
  const A={g,hip,head,armL,armR,legL,legR,hat,hood,shades,scale:o.scale??1,set face(e){fm.map=face(e,{stache:o.stache})},handL:grp(armL,0,-1.9,0),handR:grp(armR,0,-1.9,0),
    skin(c){skull.material=M(c??skin)},faceDark(v){fm.color.setScalar(v)},
    reset(){g.visible=false;g.position.set(0,0,0);g.rotation.set(0,0,0);g.scale.setScalar(this.scale);hip.position.set(0,2,0);for(const q of[hip,armL,armR,legL,legR,head])q.rotation.set(0,0,0);hat.visible=true;hat.position.set(0,1.32,0);hat.rotation.set(0,0,0);hood.visible=true;hood.rotation.set(0,0,0);hood.position.set(0,0,0);shades.visible=false;shades.position.set(0,.72,.7);this.face='smile'},
    at(x,y,z,ry=0){g.visible=true;g.position.set(x,y,z);g.rotation.y=ry;return this},
    walk(t,s=1,a=.75){const p=Math.sin(t*9*s);legL.rotation.x=p*a;legR.rotation.x=-p*a;armL.rotation.x=-p*a*.9;armR.rotation.x=p*a*.9;hip.position.y=2+Math.abs(Math.cos(t*9*s))*.14*a;hip.rotation.z=p*.04;head.rotation.y=-p*.05;return this},
    idle(t,k=0){hip.position.y=2;hip.scale.y=1;armL.rotation.z=-.08-Math.sin(t*2.4+k)*.03;armR.rotation.z=.08+Math.sin(t*2.4+k)*.03;head.rotation.z=Math.sin(t*1.7+k)*.045;head.rotation.y=Math.sin(t*1.1+k*2)*.1;return this},
    sit(){legL.rotation.x=legR.rotation.x=-1.5;return this},
    hands(v,t=0){armL.rotation.set(0,0,-2.75*v+Math.sin(t*17)*.09);armR.rotation.set(0,0,2.75*v-Math.sin(t*17+1)*.09);return this},
    dance(t){const p=Math.sin(t*10);hip.position.y=2+Math.abs(p)*.7;armL.rotation.z=-2.4-p*.4;armR.rotation.z=2.4-p*.4;legL.rotation.z=-Math.abs(p)*.35;legR.rotation.z=Math.abs(p)*.35;hip.rotation.y=p*.35;head.rotation.z=p*.18;return this}};
  g.scale.setScalar(A.scale);g.visible=false;all.push(A);return A}
export const resetPeople=()=>all.forEach(a=>a.reset());

// ---------- props ----------
export function briefcase(p){const g=grp(p);box(g,2.3,.34,1.6,'#6b3a1c',0,.17,0,.08);const lid=grp(g,0,.34,-.8);box(lid,2.3,.3,1.6,'#7a4422',0,.15,.8,.08);for(const x of[-.7,.7])box(lid,.24,.26,.1,'#ffd45a',x,.02,1.62);box(lid,.8,.12,.3,'#4a2611',0,.05,1.75,.04);
  const cash=grp(g,0,.2,0);for(let i=0;i<4;i++)for(let j=0;j<2;j++){box(cash,.46,.34,.62,'#5fbf62',-.76+i*.505,.17,-.34+j*.68,.02);box(cash,.47,.35,.16,'#f5f0d8',-.76+i*.505,.175,-.34+j*.68)}
  return{g,lid,cash,set(x,y,z,ry=0,open=0){g.visible=true;g.position.set(x,y,z);g.rotation.set(0,ry,0);lid.rotation.x=-open*1.9;cash.visible=open>.01;return this}}}
const bill=()=>tex(256,120,(c,w,h)=>{c.fillStyle='#6cc26a';c.fillRect(0,0,w,h);c.strokeStyle='#2f7a38';c.lineWidth=10;c.strokeRect(9,9,w-18,h-18);c.fillStyle='#d9f2cf';c.beginPath();c.ellipse(w/2,h/2,38,42,0,0,7);c.fill();c.fillStyle='#2f7a38';c.font='800 62px Montserrat';c.textAlign='center';c.textBaseline='middle';c.fillText('$',w/2,h/2+3)});
export class Money{constructor(s,n=260){this.n=n;this.m=new T.InstancedMesh(new T.PlaneGeometry(.95,.45),new T.MeshLambertMaterial({map:bill(),side:T.DoubleSide,emissive:'#1c3a1c'}),n);this.m.frustumCulled=false;this.m.castShadow=true;s.add(this.m);const r=rnd(9);this.r=Array.from({length:n},()=>[r(),r(),r(),r(),r()]);this.o=new T.Object3D()}
  off(){this.m.visible=false}
  rain(t,cx,cy,cz,w=16,h=16,n=this.n){this.m.visible=true;this.m.count=n;this.r.slice(0,n).forEach((r,i)=>{const y=h-((r[1]*h+t*(3+r[3]*3))%h);this.o.position.set(cx+(r[0]-.5)*w+Math.sin(t*2+r[4]*9)*.5,cy+y,cz+(r[2]-.5)*w);this.o.rotation.set(t*3*(r[3]-.3)+r[0]*6,r[1]*6+t,r[2]*6+t*2*r[4]);this.o.scale.setScalar(1);this.o.updateMatrix();this.m.setMatrixAt(i,this.o.matrix)});this.m.instanceMatrix.needsUpdate=true}
  burst(t,cx,cy,cz,pw=1,n=90){this.m.visible=true;this.m.count=n;this.r.slice(0,n).forEach((r,i)=>{const a=r[0]*6.28,v=(2+r[1]*5)*pw,u=(7+r[2]*8)*pw;this.o.position.set(cx+Math.cos(a)*v*t,Math.max(.1,cy+u*t-7*t*t),cz+Math.sin(a)*v*t);this.o.rotation.set(t*6*r[3]+r[1]*6,t*5*r[4],r[2]*6);this.o.scale.setScalar(Math.min(1,t*8));this.o.updateMatrix();this.m.setMatrixAt(i,this.o.matrix)});this.m.instanceMatrix.needsUpdate=true}}
function wheels(g,xs,zs,r=.72){const w=[];for(const x of xs)for(const z of zs){const q=grp(g,x,r,z);const c=cyl(q,r,r,.55,'#16161a');c.rotation.z=Math.PI/2;const h=cyl(q,r*.55,r*.55,.6,'#c9ced6',0,0,0,6);h.rotation.z=Math.PI/2;w.push(q)}return w}
const glass=M('#20303f',{emissive:'#0d1a26'});
export function sportscar(p,c='#ffc21a'){const g=grp(p);box(g,4.2,.75,8.6,c,0,.95,0,.22);const hood=box(g,3.9,.5,3,c,0,1.32,2.6,.18);hood.rotation.x=.13;const cab=box(g,3.4,1,3.6,glass,0,1.85,-.5,.36);const ws=box(g,3.2,.1,2.2,glass,0,1.78,1.5);ws.rotation.x=.5;box(g,3.1,.2,2.1,c,0,2.38,-.7,.08);box(g,4.1,.55,2.6,c,0,1.5,-3,.2);
  box(g,4.3,.16,.9,'#15151a',0,2.5,-3.95,.04);for(const x of[-1.4,1.4])box(g,.18,.7,.4,'#15151a',x,2.1,-3.9);box(g,3.6,.35,.2,'#15151a',0,.8,4.28);for(const x of[-1.55,1.55]){const l=box(g,.9,.16,.15,new T.MeshBasicMaterial({color:'#fdfbe6'}),x,1.25,4.18);l.rotation.z=x>0?.25:-.25;box(g,.9,.2,.1,new T.MeshBasicMaterial({color:'#ff3322'}),x,1.4,-4.3)}for(const x of[-2.1,2.1])box(g,.12,.4,1.5,'#15151a',x,1.3,-1.8);const w=wheels(g,[-1.95,1.95],[-2.7,2.7],.82);return{g,w,at(x,y,z,ry=0,roll=0){g.visible=true;g.position.set(x,y,z);g.rotation.set(0,ry,0);w.forEach(q=>q.rotation.x=roll);return this}}}
export function sedan(p,kind){const pol=kind=='police',limo=kind=='limo',g=grp(p),L=limo?12:8,b=pol?'#f4f6fa':'#121217';box(g,4,1.15,L,b,0,1.15,0,.25);box(g,3.5,1.15,L*.52,glass,0,2.2,-.3,.3);box(g,3.3,.2,L*.44,b,0,2.78,-.3,.08);
  if(pol){for(const x of[-2.01,2.01])box(g,.06,1.02,3.1,'#1b2f6b',x,1.15,0);box(g,4.02,.5,2,'#1b2f6b',0,1.5,2.95,.1);sign(g,2.6,.6,['POLICE'],'#1b2f6b','#ffffff',2.06,1.2,0,Math.PI/2);sign(g,2.6,.6,['POLICE'],'#1b2f6b','#ffffff',-2.06,1.2,0,-Math.PI/2)}
  for(const x of[-1.4,1.4]){box(g,.8,.36,.12,new T.MeshBasicMaterial({color:'#fffbe0'}),x,1.3,L/2);box(g,.8,.3,.12,new T.MeshBasicMaterial({color:'#e22a22'}),x,1.3,-L/2)}box(g,1.6,.4,.12,'#8d939e',0,1.05,L/2);
  if(limo){for(const x of[-1.7,1.7]){cyl(g,.03,.03,1.1,'#dddddd',x,2.2,L/2-.5);box(g,.02,.4,.7,'#d3222a',x,2.5,L/2-.9)}}
  const w=wheels(g,[-1.8,1.8],[-L/2+1.7,L/2-1.7]);let r,bl,gr,gb;if(pol){r=new T.MeshBasicMaterial({color:'#ff2020'});bl=new T.MeshBasicMaterial({color:'#2050ff'});box(g,1.3,.38,.6,r,-.75,3.05,-.3,.08);box(g,1.3,.38,.6,bl,.75,3.05,-.3,.08);gr=halo(g,'#ff2020',7,-.8,3.2,-.3);gb=halo(g,'#2a5cff',7,.8,3.2,-.3)}
  return{g,at(x,y,z,ry=0,roll=0){g.visible=true;g.position.set(x,y,z);g.rotation.set(0,ry,0);w.forEach(q=>q.rotation.x=roll);return this},flash(t){const a=Math.sin(t*20)>0;r.color.set(a?'#ff4040':'#4a0808');bl.color.set(a?'#0a1448':'#4a7cff');gr.material.opacity=a?.85:0;gb.material.opacity=a?0:.95;return this}}}
let ht;export function halo(p,c,s,x,y,z){ht??=tex(128,128,(q)=>{const g=q.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.25,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)');q.fillStyle=g;q.fillRect(0,0,128,128)});const m=new T.Sprite(new T.SpriteMaterial({map:ht,color:c,blending:T.AdditiveBlending,depthWrite:false,transparent:true}));m.scale.setScalar(s);m.position.set(x,y,z);p.add(m);return m}

// ---------- sets ----------
const brick=(a,b,rx,ry)=>tex(256,256,(c)=>{c.fillStyle=b;c.fillRect(0,0,256,256);const r=rnd(5);for(let y=0;y<8;y++)for(let x=-1;x<5;x++){c.fillStyle=a;c.fillRect(x*64+(y%2)*32+2,y*32+2,60,28);c.fillStyle=`rgba(0,0,0,${r()*.13})`;c.fillRect(x*64+(y%2)*32+2,y*32+2,60,28)}},[rx,ry]);
function win(g,x,y,z,ry=0,w=1.9,h=2.3,lit){const q=grp(g,x,y,z,ry);box(q,w+.4,h+.4,.2,'#ffffff');box(q,w,h,.26,lit?new T.MeshBasicMaterial({color:'#ffdf8a'}):M('#7cc4ee',{emissive:'#1c4a66'}));box(q,.13,h,.32,'#ffffff');box(q,w,.13,.32,'#ffffff');box(q,w+.7,.2,.6,'#ffffff',0,-h/2-.25,.15)}
export function tree(g,x,z,s=1,k=0){const q=grp(g,x,0,z,k);q.scale.setScalar(s);cyl(q,.4,.55,3.4,'#7a4e2c',0,1.7,0,8);const c=['#4cae46','#5cc052','#3f9c44'];box(q,4,2.6,4,c[k%3|0],0,4.3,0,.6);box(q,3,2,3,c[(k+1)%3|0],.4,6,.2,.5);box(q,1.7,1.3,1.7,c[(k+2)%3|0],0,7.3,0,.4)}
function house(g,x,z,ry,c,rc,k){const q=grp(g,x,0,z,ry),h=k%2?10:8;box(q,11,h,9,c,0,h/2,0);const s=new T.Shape();s.moveTo(-6.3,0);s.lineTo(0,4.4);s.lineTo(6.3,0);const r=new T.Mesh(new T.ExtrudeGeometry(s,{depth:10,bevelEnabled:false}),M(rc));r.position.set(0,h,-5);r.castShadow=true;q.add(r);
  box(q,2.3,4.2,.3,'#8a4b2a',0,2.1,4.5,.06);ball(q,.14,'#ffd45a',.75,2.1,4.75);box(q,3.4,.4,2,'#cfc7ba',0,.2,5.2);box(q,3.6,.3,1.8,rc,0,4.8,5.2);
  win(q,-3.6,3,4.55);win(q,3.6,3,4.55);win(q,-3.2,h-1.8,4.55);win(q,3.2,h-1.8,4.55);win(q,0,h+1.4,5,0,1.2,1.2);box(q,1.3,3.4,1.3,'#a9583f',3.4,h+3,-1.5)}
function hills(g){for(let i=0;i<16;i++){const a=i/16*6.28,r=150+20*Math.sin(i*5);const m=ball(g,34+12*Math.sin(i*3),i%2?'#6fbf5c':'#5fae58',Math.cos(a)*r,-14,Math.sin(a)*r);m.castShadow=false}}
export function lamp(g,x,z,ry){const q=grp(g,x,0,z,ry);cyl(q,.13,.2,7,'#2c3038',0,3.5,0,10);box(q,.2,.2,1.8,'#2c3038',0,7,.8);box(q,.7,.3,.9,'#fff6cf',0,6.85,1.6)}
const roadT=()=>tex(256,256,(c)=>{c.fillStyle='#5a5d66';c.fillRect(0,0,256,256);const r=rnd(8);for(let i=0;i<900;i++){c.fillStyle=r()>.5?'#64676f':'#51545c';c.fillRect(r()*256,r()*256,4,4)}},[3,40]);
const grassT=()=>tex(256,256,(c)=>{c.fillStyle='#6cc257';c.fillRect(0,0,256,256);const r=rnd(2);for(let i=0;i<1400;i++){c.fillStyle=r()>.5?'#76cf60':'#61b44f';c.fillRect(r()*256,r()*256,5,5)}},[50,50]);
function ground(g){const m=new T.Mesh(new T.PlaneGeometry(420,420),new T.MeshLambertMaterial({map:grassT()}));m.rotation.x=-Math.PI/2;m.position.y=-.06;m.receiveShadow=true;g.add(m)}
export function street(s){const g=grp(s);ground(g);hills(g);const r=box(g,14,.1,240,new T.MeshLambertMaterial({map:roadT()}),0,-.03,0);r.castShadow=false;for(let z=-116;z<118;z+=7)box(g,.35,.04,3.4,'#ffe27a',0,.04,z);
  for(const x of[-10,10]){const w=box(g,6,.4,240,new T.MeshLambertMaterial({map:tex(128,128,c=>{c.fillStyle='#cfcac0';c.fillRect(0,0,128,128);c.strokeStyle='#b0aa9f';c.lineWidth=4;c.strokeRect(0,0,128,128)},[1,40])}),x,.1,0);w.castShadow=false}
  const C=['#f28f79','#7fc4e8','#ffd980','#a6dba0','#d7a8e6','#f7b98a','#f5efe2'],Q=['#b6473c','#3c5f8f','#7a4b35','#4c7a55'];
  for(let i=0;i<14;i++){const z=-78+i*13;house(g,-21,z,Math.PI/2,C[i%7],Q[i%4],i);house(g,21,z+5,-Math.PI/2,C[(i+3)%7],Q[(i+2)%4],i+1)}
  for(let i=0;i<13;i++){tree(g,-14.2,-71+i*13,.62,i);tree(g,14.2,-66+i*13,.62,i+1);if(i%2){lamp(g,-7.7,-70+i*13,Math.PI/2);lamp(g,7.7,-64+i*13,-Math.PI/2)}}
  const t=grp(g,-9.6,.3,0);cyl(t,.95,.8,2.5,'#5d6b73',0,1.25,0,18);for(const y of[.6,1.25,1.9])cyl(t,1,1,.12,'#48545b',0,y,0,18);cyl(t,1.1,1.1,.25,'#39434a',0,2.6,0,18);cyl(t,.25,.25,.2,'#39434a',0,2.8,0,10);
  return g}
function column(g,x,y,z,h){cyl(g,.55,.65,h,'#ffffff',x,y+h/2,z,16);box(g,1.7,.4,1.7,'#ece6d8',x,y+h,z);box(g,1.7,.4,1.7,'#ece6d8',x,y+.2,z)}
export function mansion(s){const g=grp(s);ground(g);hills(g);const b=grp(g,0,0,-16);box(b,34,14,12,'#fff3dc',0,7,0);box(b,12,17,14,'#fffaf0',0,8.5,1);for(const x of[-14,14]){box(b,10,17,15,'#fff3dc',x,8.5,1);const r=new T.Mesh(new T.ConeGeometry(9.4,6,4),M('#3e5f9e'));r.position.set(x,20,1);r.rotation.y=.785;r.castShadow=true;b.add(r)}box(b,36,.9,14,'#e8b93f',0,14.2,.6);
  const sh=new T.Shape();sh.moveTo(-8,0);sh.lineTo(0,5);sh.lineTo(8,0);const ro=new T.Mesh(new T.ExtrudeGeometry(sh,{depth:7,bevelEnabled:false}),M('#3e5f9e'));ro.position.set(0,17,4.5);b.add(ro);ro.castShadow=true;const tr=new T.Mesh(new T.CircleGeometry(1.5,24),M('#ffcf3f',{emissive:'#5a3f00'}));tr.position.set(0,18.7,11.55);b.add(tr);
  for(const x of[-6,-3,3,6])column(b,x,.8,10,15.6);box(b,15,.8,8,'#e9e1d0',0,.4,9);box(b,17,.4,10,'#d9d0bd',0,.2,9.6);box(b,4.4,7,.4,'#8a3f22',0,4.3,8.1,.08);box(b,.12,7,.5,'#5d2712',0,4.3,8.15);for(const x of[-.4,.4])ball(b,.2,'#ffcf3f',x,4,8.5);win(b,0,11.5,8.1,0,3.2,3.2,1);
  for(const x of[-14,14])for(const y of[4,9,14])for(const d of[-2.5,2.5])win(b,x+d,y,8.6,0,1.9,2.6,1);for(const x of[-8,8])for(const y of[4.5,10])win(b,x,y,6.1,0,1.8,2.8,1);
  const d=box(g,12,.08,60,'#d9c7a0',0,0,22);d.castShadow=false;const rd=box(g,240,.09,14,new T.MeshLambertMaterial({map:roadT()}),0,0,34);rd.castShadow=false;
  for(const x of[-12,12]){for(let z=0;z<24;z+=4)box(g,2,1.8,3.4,'#3f9447',x,.9,z,.4)}for(const x of[-20,20])for(const z of[4,16])tree(g,x,z,1,z/4);
  return g}
export function townhall(s){const g=grp(s);ground(g);hills(g);const b=grp(g,0,0,-20);const m=new T.MeshLambertMaterial({map:brick('#d8705a','#f0d6c4',6,3)});box(b,30,13,12,m,0,6.5+1.6,0);box(b,32,1,14,'#fff8ea',0,14.8,0);box(b,18,1.6,8,'#e6dfd0',0,.8,8);for(let i=0;i<4;i++)box(b,18,.4,1.3,'#d9d2c2',0,1.4-i*.4,12.4+i*1.2);for(const x of[-7,-3.5,3.5,7])column(b,x,1.6,10,10);box(b,18,2.6,3,'#fff8ea',0,13,9.6);sign(b,14,1.9,['TOWN HALL'],'#fff8ea','#24324f',0,13,11.15);
  const s2=new T.Shape();s2.moveTo(-9.6,0);s2.lineTo(0,4);s2.lineTo(9.6,0);const r=new T.Mesh(new T.ExtrudeGeometry(s2,{depth:4,bevelEnabled:false}),M('#fff8ea'));r.position.set(0,14.3,7.4);r.castShadow=true;b.add(r);box(b,5,8,5,'#fff8ea',0,20,0);cyl(b,1.7,1.7,.2,'#ffffff',0,20.6,2.55,28).rotation.x=Math.PI/2;box(b,.2,1.3,.1,'#222222',0,21.1,2.72);box(b,1,.2,.1,'#222222',.4,20.6,2.72);const c=new T.Mesh(new T.ConeGeometry(4,5,4),M('#3f8f78'));c.position.set(0,26.4,0);c.rotation.y=.785;b.add(c);
  box(b,4,6.6,.3,'#6a3a22',0,4.9,6.1);for(const x of[-11.5,11.5])for(const y of[5.4,10.6])win(b,x,y,6.1,0,2.3,3);const p=box(g,18,.08,50,'#dcd3c0',0,0,16);p.castShadow=false;for(const x of[-15,15])for(const z of[-6,6,18])tree(g,x,z,.95,z+6);
  const pod=grp(g,0,0,-3.4);box(pod,3,2.6,1.5,'#7a4727',0,1.3,0,.08);const em=new T.Mesh(new T.CircleGeometry(.8,24),M('#ffcf3f'));em.position.set(0,1.4,.77);pod.add(em);for(const x of[-.3,.3])cyl(pod,.05,.05,.8,'#222222',x,2.9,.2,8);
  g.userData.pod=pod;return g}
export function office(s){const g=grp(s);const f=box(g,34,.2,30,new T.MeshLambertMaterial({map:tex(256,256,c=>{for(let i=0;i<8;i++){c.fillStyle=i%2?'#9a6236':'#a86d3e';c.fillRect(i*32,0,32,256)}},[4,3])}),0,-.1,0);
  box(g,34,18,.6,'#3f7a6a',0,9,-10);box(g,.6,18,30,'#48877a',-15,9,0);box(g,.6,18,30,'#48877a',15,9,0);box(g,34,3.4,.8,'#6d4023',0,1.7,-9.8);box(g,34,.4,1,'#e8bf55',0,3.5,-9.7);
  const w=grp(g,0,9,-9.6);box(w,11.4,9.4,.3,'#f8f1e0');const v=new T.Mesh(new T.PlaneGeometry(10.4,8.4),new T.MeshBasicMaterial({map:tex(512,414,(c,W,H)=>{const q=c.createLinearGradient(0,0,0,H);q.addColorStop(0,'#4fb3f5');q.addColorStop(1,'#d4f1ff');c.fillStyle=q;c.fillRect(0,0,W,H);c.fillStyle='#fff';for(const[x,y,s]of[[90,80,30],[380,60,36],[300,130,20]])for(const d of[-1,0,1]){c.beginPath();c.arc(x+d*s,y,s*(d?.7:1),0,7);c.fill()}c.fillStyle='#6cc257';c.beginPath();c.ellipse(256,440,420,140,0,0,7);c.fill();const C=['#f28f79','#ffd980','#7fc4e8','#d7a8e6','#f5efe2'];for(let i=0;i<7;i++){const x=20+i*72,y=300-(i%3)*12;c.fillStyle=C[i%5];c.fillRect(x,y,52,60);c.fillStyle='#a8463c';c.beginPath();c.moveTo(x-8,y);c.lineTo(x+26,y-34);c.lineTo(x+60,y);c.fill();c.fillStyle='#fff';c.fillRect(x+8,y+14,14,16);c.fillRect(x+30,y+14,14,16)}})}));v.position.z=.17;w.add(v);box(w,.3,8.4,.3,'#f8f1e0',0,0,.1);box(w,10.4,.3,.3,'#f8f1e0',0,0,.1);for(const x of[-6.4,6.4])box(w,2.6,11.4,.7,'#b3242c',x,-.2,.3,.25);box(w,16,1.2,.9,'#8f1a22',0,5.6,.3,.2);
  const d=grp(g,0,0,-1);box(d,10,.5,4.4,'#7a4423',0,3.4,0,.12);box(d,9.2,3.2,.4,'#8e5230',0,1.65,1.7);for(const x of[-3.9,3.9])box(d,1.8,3.2,3.8,'#6a3a1c',x,1.6,0);sign(d,4.8,1.3,['MAYOR'],'#d9a932','#2a1a08',0,2,1.93);const deskItems=grp(d);cyl(deskItems,.35,.35,.1,'#d9a932',3.6,3.7,.8);cyl(deskItems,.05,.05,1.6,'#d9a932',3.6,4.5,.8,8);box(deskItems,1.1,.7,.05,'#c8242c',4.15,5,.8);
  const ch=grp(g,0,0,-5);box(ch,4,.7,3.4,'#a11f2a',0,2.4,0,.25);box(ch,4,6,.8,'#a11f2a',0,5.2,-1.6,.3);box(ch,4.4,.5,1,'#e8bf55',0,8.3,-1.6,.15);for(const x of[-2.1,2.1]){box(ch,.6,1.7,3,'#e8bf55',x,3.2,0,.15);ball(ch,.4,'#e8bf55',x,8.7,-1.6)}cyl(ch,.4,.5,2,'#333333',0,1.1,0);cyl(ch,1.7,1.8,.3,'#333333',0,.2,0);
  for(const x of[-11.5,11.5]){cyl(g,.08,.08,10,'#e8bf55',x,5,-7.4,8);const q=box(g,1.6,4.6,.5,x<0?'#2c5fb0':'#c8242c',x+.7,7.2,-7.4,.2);q.rotation.z=.08}
  const saf=grp(g,8.5,0,-7);box(saf,5,5.4,3.6,'#5a6470',0,2.7,0,.15);box(saf,4.2,4.6,.2,'#1a1d22',0,2.7,1.78);const door=grp(saf,-2.1,2.7,1.9);box(door,4.2,4.6,.4,'#76828f',2.1,0,0,.1);cyl(door,.8,.8,.3,'#d9a932',2.1,0,.3,8).rotation.x=Math.PI/2;door.rotation.y=-2;const web=new T.Mesh(new T.PlaneGeometry(3.6,3.6),new T.MeshBasicMaterial({transparent:true,map:tex(256,256,c=>{c.strokeStyle='#cfd6dd';c.lineWidth=3;for(let i=0;i<9;i++){const a=i/8*1.57;c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a)*240,Math.sin(a)*240);c.stroke()}for(let r=50;r<240;r+=45){c.beginPath();for(let i=0;i<9;i++){const a=i/8*1.57;c.lineTo(Math.cos(a)*r,Math.sin(a)*r)}c.stroke()}})}));web.position.set(0,2.9,1.9);saf.add(web);sign(saf,3.6,.8,['TOWN BUDGET'],'#d9a932','#2a1a08',0,5.9,1.6);
  g.userData={chair:ch,safe:saf,items:deskItems};return g}
export function pile(s,h=4,n=170){const g=grp(s);const r=rnd(6);const cone=new T.Mesh(new T.ConeGeometry(h*1.7,h,22),M('#57b45b'));cone.position.y=h/2;cone.receiveShadow=true;g.add(cone);const m=new T.InstancedMesh(new RoundedBoxGeometry(1.25,.42,.66,1,.04),new T.MeshLambertMaterial({color:'#6cc96c'}),n),b=new T.InstancedMesh(new T.BoxGeometry(.3,.45,.69),M('#f7f1d5'),n),o=new T.Object3D();for(let i=0;i<n;i++){const y=r()**1.35*h,a=r()*6.28,R=(1-y/h)*h*1.7+.1;o.position.set(Math.cos(a)*R,y+.12,Math.sin(a)*R);o.rotation.set((r()-.5)*.9,r()*6,(r()-.5)*.9);o.updateMatrix();m.setMatrixAt(i,o.matrix);b.setMatrixAt(i,o.matrix)}m.castShadow=m.receiveShadow=true;g.add(m,b);return g}
export function toys(s){const g=grp(s);// "basically everything": rocket, giant teddy, robot dinosaur, trampoline of gold
  const r=grp(g,-7,0,-6);cyl(r,1.6,1.6,8,'#f5f7fb',0,6,0,24);const n=new T.Mesh(new T.ConeGeometry(1.6,3.2,24),M('#e23b35'));n.position.y=11.6;n.castShadow=true;r.add(n);cyl(r,1.63,1.63,.7,'#e23b35',0,4,0,24);const w=cyl(r,.7,.7,.2,'#5fc0f0',0,8,1.55,20);w.rotation.x=1.57;for(let i=0;i<4;i++){const f=grp(r,0,0,0,i*1.57+.78);box(f,.3,3.4,2,'#e23b35',0,2.2,1.9,.1)}
  const t=grp(g,7,0,-5);const B='#b87a45';ball(t,2.8,B,0,2.8,0);ball(t,2.1,B,0,6.7,.2);for(const x of[-1.6,1.6]){ball(t,.8,B,x,8.3,0);ball(t,1.1,B,x*1.6,3.9,.8);ball(t,1.2,B,x*1.1,.9,1.9);ball(t,.22,'#111111',x*.45,7.2,2.1)}ball(t,.9,'#e9c79a',0,6.2,1.7);ball(t,.28,'#111111',0,6.6,2.5);box(t,1.8,.8,.4,'#e23b35',0,4.9,2.1,.2);
  const d=grp(g,0,0,-12);const G='#59b85a';box(d,5,6,6,G,0,6,0,.8);box(d,3.4,3.6,5.6,G,0,11,2.4,.6);box(d,3,.4,3,'#ffffff',0,9.6,4,.1);for(const x of[-1.72,1.72]){box(d,.1,.9,.9,'#ffffff',x,12,3.4);box(d,.14,.45,.45,'#111111',x,12,3.7);box(d,1.6,4,2.4,G,x,2,0,.4);box(d,.7,.7,2,G,x*1.1,7,3.6,.2)}for(let i=0;i<4;i++)box(d,.5,1.2,1.2,'#f0a23a',0,13.2-i*1.8,-.4-i*1).rotation.x=.78;
  return g}
