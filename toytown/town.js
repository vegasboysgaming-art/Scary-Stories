// Toy town. frame(t) draws one finished picture. Shots are pinned to spoken words through timeline.json.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const W=1080,H=1920,q=new URLSearchParams(location.search),K=+(q.get('scale')||1);
const tl=await (await fetch('/work/timeline.json')).json();
await document.fonts.load('80px Cap');
const out=document.getElementById('out');out.width=W*K;out.height=H*K;const g=out.getContext('2d');
const R=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.setSize(W*K,H*K,false);R.shadowMap.enabled=true;R.toneMapping=THREE.ACESFilmicToneMapping;
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(55,W/H,.05,400);
const mats={};const M=(c,e=0)=>mats[c+'_'+e]??=new THREE.MeshPhongMaterial({color:c,emissive:c,emissiveIntensity:e,shininess:25,specular:0x222222});
const add=(p,geo,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const box=(p,w,h,d,m,x,y,z,r=0)=>add(p,r?new RoundedBoxGeometry(w,h,d,3,r):new THREE.BoxGeometry(w,h,d),m,x,y,z);
const ball=(p,r,m,x,y,z)=>add(p,new THREE.SphereGeometry(r,24,16),m,x,y,z);
const cyl=(p,a,b,h,m,x,y,z)=>add(p,new THREE.CylinderGeometry(a,b,h,20),m,x,y,z);
const G=(p,x=0,y=0,z=0,ry=0)=>{const o=new THREE.Group();o.position.set(x,y,z);o.rotation.y=ry;p.add(o);return o};
const halo=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),r=x.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,255,.8)');r.addColorStop(.3,'rgba(255,255,255,.25)');r.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=r;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)})();
const glow=(p,s,c,x,y,z)=>{const o=new THREE.Sprite(new THREE.SpriteMaterial({map:halo,color:c,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));o.scale.set(s,s,1);o.position.set(x,y,z);p.add(o);return o};
let seed=5;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;

// ---------- lights ----------
const hemi=new THREE.HemisphereLight(0x8fa8ff,0x2a3a30,1.1);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xbfd0ff,1.6);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0006;sun.shadow.normalBias=.04;
Object.assign(sun.shadow.camera,{left:-28,right:28,top:28,bottom:-28,near:1,far:120});scene.add(sun,sun.target);
// ---------- town ----------
const town=G(scene);
const grass=M(0x3f8f45),white=M(0xf3efe6),dark=M(0x20222a),wood=M(0x8a5a34);
box(town,160,.2,240,grass,0,-.1,0);box(town,9,.06,240,M(0x4a4c57),0,.02,0);
for(const s of[-1,1])box(town,2.2,.16,240,M(0xb9b6ae),s*5.6,.06,0);
for(let z=-114;z<118;z+=6)box(town,.35,.02,2.8,M(0xffd23c,.25),0,.065,z);
const winMat=()=>new THREE.MeshPhongMaterial({color:0xffdf90,emissive:0xffb84a,emissiveIntensity:.9});const wins=[];
function doorPlain(p,c,x,y,z,s=1){const d=G(p,x,y,z);d.scale.setScalar(s);box(d,1.9,3.3,.16,white,0,1.65,0);box(d,1.55,3.05,.2,M(c),0,1.55,.05,.04);
  for(const[a,b,h]of[[-.36,2.3,.95],[.36,2.3,.95],[-.36,1,.95],[.36,1,.95]])box(d,.5,h,.06,M(new THREE.Color(c).multiplyScalar(.72).getHex()),a,b,.16,.02);
  ball(d,.1,M(0xffcc44,.2),.6,1.5,.24);return d}
function house(x,z,wall,door,flip){const h=G(town,x,0,z,flip?-Math.PI/2:Math.PI/2);
  box(h,11,7.4,9,M(wall),0,3.7,0);box(h,11.3,.35,9.3,white,0,.17,0);box(h,11.25,.25,9.25,white,0,3.85,0);
  const s=new THREE.Shape([[-5.4,0],[5.4,0],[0,3.6]].map(a=>new THREE.Vector2(...a)));const roof=add(h,new THREE.ExtrudeGeometry(s,{depth:12.4,bevelEnabled:false}),M(0x4a3f66),-6.2,7.35,0);roof.rotation.y=Math.PI/2;
  box(h,1,2.6,1,M(0xa5523f),3.4,10,-1.5);
  for(const[wx,wy]of[[-3.6,5.6],[0,5.6],[3.6,5.6],[3.4,2.1],[-3.4,2.1]]){const m=winMat();wins.push([m,rnd()]);box(h,2,1.9,.14,white,wx,wy,4.5);box(h,1.65,1.55,.18,m,wx,wy,4.53);box(h,.1,1.6,.22,white,wx,wy,4.55);box(h,1.7,.1,.22,white,wx,wy,4.55);box(h,2.3,.16,.5,white,wx,wy-1,4.65)}
  doorPlain(h,door,0,.1,4.55);box(h,2.4,.18,1.6,M(0xc9c4ba),0,.09,5.4);box(h,1.6,.04,4.2,M(0xc9c4ba),0,.03,7.6);return h}
const cols=[0xffd36b,0x8fd3c8,0xf29a8e,0xb7a4e8,0x9cc9f0,0xf6b26b],dc=[0x3b6fb5,0xb5473b,0x2f8a63,0xd98a2b];const hs=[];
for(let i=0;i<7;i++)for(const s of[-1,1])hs.push(house(s*16.5,(i-3)*16,cols[(i*2+(s>0?3:0))%6],dc[(i+(s>0))%4],s>0));
const fw=white;for(const s of[-1,1])for(let i=0;i<7;i++){const c=(i-3)*16;for(let k=-7;k<=7;k++)if(Math.abs(k)>1){box(town,.12,1.1,.42,fw,s*7.4,.6,c+k*.95)}for(const e of[-1,1])box(town,.08,.14,5.4,fw,s*7.4,.75,c+e*4.4)}
for(let i=0;i<8;i++)for(const s of[-1,1]){const x=s*(9.5+rnd()*1.5),z=(i-3.5)*16,k=.85+rnd()*.4;cyl(town,.25,.35,2.6*k,wood,x,1.3*k,z);const l=M([0x2f7a42,0x3a8c4a,0x276b3b][i%3]);ball(town,1.6*k,l,x,3.6*k,z);ball(town,1.2*k,l,x+.8,4.6*k,z+.5);ball(town,1.1*k,l,x-.9,4.3*k,z-.4)}
const lampBits=[];for(let i=-3;i<4;i++)for(const s of[-1,1]){const x=s*5.2,z=i*16+(s>0?8:0);cyl(town,.09,.13,5.4,dark,x,2.7,z);box(town,1.5,.12,.16,dark,x-s*.6,5.4,z);box(town,.7,.16,.4,M(0xfff0c0,1.4),x-s*1.1,5.28,z);lampBits.push(glow(town,4,0xffc870,x-s*1.1,5.2,z))}
const pl=[-16,0,16].map(z=>{const p=new THREE.PointLight(0xffc070,45,20,1.8);p.position.set(z%32?-3.6:3.6,5,z);scene.add(p);return p});
for(let i=0;i<60;i++){const a=i/60*6.28;ball(town,4+rnd()*3,M(0x1f5238),Math.cos(a)*76,2,Math.sin(a)*112)}
const sky=G(scene),moon=ball(sky,7,new THREE.MeshBasicMaterial({color:0xfff6d8,fog:false}),-22,62,-150);moon.castShadow=false;glow(sky,48,0xbccaff,-22,62,-150);
{const p=[];for(let i=0;i<500;i++){const a=rnd()*6.28,e=.08+rnd()*1.3;p.push(Math.cos(a)*Math.cos(e)*190,Math.sin(e)*190,Math.sin(a)*Math.cos(e)*190)}const b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.Float32BufferAttribute(p,3));sky.add(new THREE.Points(b,new THREE.PointsMaterial({color:0xffffff,size:1.1,fog:false})))}
// clock post
const tex=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t};
const clock=G(town,0,0,-40);cyl(clock,.22,.35,6,dark,0,3,0);{const f=cyl(clock,1.9,1.9,.5,M(0xb5473b),0,7.2,0);f.rotation.x=Math.PI/2;const w=cyl(clock,1.65,1.65,.54,M(0xfffbe8,.75),0,7.2,0);w.rotation.x=Math.PI/2;for(let i=0;i<12;i++){const a=i*Math.PI/6;const b=box(clock,.1,i%3?.2:.36,.06,dark,Math.sin(a)*1.38,7.2+Math.cos(a)*1.38,.3);b.rotation.z=-a}}
const hand=(l,w,a)=>{const p=G(clock,0,7.2,.33);box(p,w,l,.06,dark,0,l/2-.1,0);p.rotation.z=-a;return p};hand(.95,.15,Math.PI/3);const minute=hand(1.35,.1,0);
box(clock,3,1.05,.35,dark,0,4.5,.1);{const s=add(clock,new THREE.PlaneGeometry(2.8,.9),new THREE.MeshBasicMaterial({map:tex(560,180,x=>{x.fillStyle='#12060a';x.fillRect(0,0,560,180);x.fillStyle='#ff4b3e';x.font='130px Cap';x.textAlign='center';x.fillText('2:00 AM',280,136)})}),0,4.5,.29);s.castShadow=false}

// ---------- the Knock Knocks ----------
function monster(c,trim){const m=G(scene),b=G(m,0,1.7,0),C=M(c),D=M(new THREE.Color(c).multiplyScalar(.6).getHex()),T=M(trim);
  box(b,3.5,6.1,.5,T,0,3.05,-.06,.08);box(b,3,5.7,.62,C,0,2.95,0,.08);
  for(const s of[-1,1]){box(b,1.15,1.5,.1,D,s*.7,1.05,.31,.04);box(b,1.15,.7,.1,D,s*.7,5.2,.31,.04)}
  const eyes=[-1,1].map(s=>{const e=G(b,s*.7,3.95,.3);ball(e,.56,M(0xffffff,.35),0,0,0).scale.z=.55;const p=G(e);ball(p,.24,dark,0,0,.26).scale.z=.4;ball(p,.07,M(0xffffff,1),.08,.09,.37);
    const lid=add(e,new THREE.SphereGeometry(.61,24,12,0,Math.PI*2,0,Math.PI/2),D,0,0,0);lid.scale.z=.62;const br=box(b,.95,.17,.18,dark,s*.7,4.72,.4,.05);br.rotation.z=s*.28;return{e,p,lid,br,s}});
  const knob=ball(b,.27,M(0xffcc44,.25),1.12,2.95,.55);cyl(b,.1,.1,.3,M(0xffcc44),1.12,2.95,.38).rotation.x=Math.PI/2;
  const mouth=G(b,-.12,2.55,.32);box(mouth,1.7,1,.08,M(0x2a0710),0,0,0,.03);const top=G(mouth,0,.5,.05),bot=G(mouth,0,-.5,.05);
  for(let i=0;i<5;i++)for(const[p,s]of[[top,-1],[bot,1]]){const k=add(p,new THREE.ConeGeometry(.17,.34,4),white,-.66+i*.33,s*.17,0);if(s<0)k.rotation.x=Math.PI}
  const arms=[-1,1].map(s=>{const a=G(b,s*1.75,3.1,0);const u=cyl(a,.14,.14,1.9,D,0,-.95,0);ball(a,.42,T,0,-2,0);return a});
  const legs=[-1,1].map(s=>{const l=G(m,s*.75,1.8,0);cyl(l,.19,.19,1.6,D,0,-.8,0);box(l,.75,.5,1.25,T,0,-1.52,.25,.16);return l});
  return{m,b,eyes,mouth,arms,legs,knob}}
const mons=[monster(0xe2453a,0xffd36b),monster(0x7a45d6,0x5be0c0),monster(0x1fa79a,0xff8a3c)];
function pose(o,{x=0,y=0,z=0,ry=0,walk=null,open=1,mouth=0,look=0,lean=0,squash=0,legs=true,arm=0,s=1}){
  o.m.visible=true;o.m.position.set(x,y,z);o.m.rotation.set(0,ry,0);o.m.scale.setScalar(s);const w=walk??0,a=walk===null?0:1;
  o.b.position.y=(legs?1.7:0)+a*Math.abs(Math.sin(w))*.28;o.b.rotation.set(lean,0,a*Math.sin(w)*.09);o.b.scale.set(1+squash*.12,1-squash*.14,1);
  o.legs.forEach((l,i)=>{l.visible=legs;l.rotation.x=a*Math.sin(w+(i?Math.PI:0))*.75});
  o.arms.forEach((r,i)=>{r.visible=legs;r.rotation.set(a*-Math.sin(w+(i?Math.PI:0))*.7-(i?arm:0),0,(i?1:-1)*.18)});
  o.eyes.forEach(e=>{e.lid.rotation.x=open>.98?-1.1:.75*(1-open)+(-.6)*open;e.lid.scale.y=1;e.e.scale.y=Math.max(.12,open);e.p.position.x=look*.2;e.br.position.y=4.55+.22*open});
  o.mouth.scale.y=.12+mouth*1.1;o.mouth.visible=mouth>=0}
// ---------- people ----------
function kid(shirt,hair,skin,long){const p=G(scene),S=M(skin),h=G(p,0,2.05,0);
  for(const s of[-1,1])box(p,.34,.75,.36,M(0x46508f),s*.2,.4,0,.08);box(p,.95,.95,.55,M(shirt),0,1.2,0,.14);
  box(h,1.25,1.12,1.1,S,0,.3,0,.36);box(h,1.36,.55,1.2,M(hair),0,.78,-.05,.24);box(h,1.34,.95,.4,M(hair),0,.4,-.46,.18);
  if(long)for(const s of[-1,1]){ball(h,.3,M(hair),s*.78,.3,-.15);ball(h,.24,M(hair),s*.86,-.08,-.15);ball(h,.1,M(0xff6f91),s*.7,.52,-.12)}
  const eyes=[-1,1].map(s=>{const e=G(h,s*.28,.3,.53);ball(e,.17,M(0xffffff,.2),0,0,0).scale.z=.45;ball(e,.085,dark,0,0,.065).scale.z=.4;return e});
  const mo=box(h,.24,.1,.06,M(0x7a2836),0,-.03,.56,.02);const br=[-1,1].map(s=>{const b=box(h,.26,.06,.06,M(hair),s*.28,.56,.55,.02);b.rotation.z=-s*.25;return b});
  const arms=[-1,1].map(s=>{const a=G(p,s*.58,1.55,0);box(a,.27,.85,.3,M(shirt),0,-.35,0,.1);ball(a,.16,S,0,-.85,0);return a});return{p,h,eyes,mo,arms,br}}
const girl=kid(0xffb0c8,0x5a2f1c,0xe9b48c,true),man=kid(0x4d9b6a,0x2b2220,0xc98e64,false);
// ---------- bedroom ----------
const room=G(scene,300,0,0);box(room,11,.2,11,M(0xb98352),0,-.1,0);for(let i=-5;i<6;i++)box(room,.03,.02,11,M(0x8a5a34),i,.01,0);
const wl=M(0x6f8fcb);box(room,11,12,.2,wl,0,6,-5.5);for(const s of[-1,1])box(room,.2,12,11,wl,s*5.5,6,0);for(const[w,x,z,r]of[[11,0,-5.36,0],[11,-5.36,0,1],[11,5.36,0,1]])box(room,r?.1:w,.35,r?w:.1,white,x,.18,z);
box(room,5,.05,4,M(0xff8fa8),0,.03,-.6,.02);const d1=doorPlain(room,0xf0e2c0,-2.6,0,-5.38,1.32);
{const b=G(room,-4,0,-.9);box(b,2.5,.7,4.6,wood,0,.45,0,.06);box(b,2.3,.5,4.4,white,0,.95,0,.14);box(b,2.4,.4,2.9,M(0xffc94d),0,1.12,.7,.14);box(b,1.6,.35,.9,white,0,1.3,-1.6,.14);box(b,2.5,2.1,.25,wood,0,1.05,-2.35,.08)}
{const n=G(room,4.5,0,-.6);box(n,1.5,1.5,1.5,wood,0,.75,0,.06);cyl(n,.25,.35,.5,M(0x5be0c0),0,1.75,0);cyl(n,.35,.65,.75,M(0xffe2a0,1),0,2.3,0);glow(n,3.4,0xffb860,0,2.3,0)}
box(room,1.5,1.2,.1,M(0xffd23c),.05,4.7,-5.36,.02);box(room,1.2,.9,.12,M(0x47b0e8),.05,4.7,-5.34,.02);
const rl=new THREE.PointLight(0xffc890,38,18,1.5);rl.position.set(303.6,3.4,1);rl.castShadow=true;rl.shadow.mapSize.set(1024,1024);rl.shadow.bias=-.004;scene.add(rl);

// ---------- shots ----------
const ease=u=>u*u*(3-2*u),mix=(a,b,u)=>a+(b-a)*u,clamp=(u,a=0,b=1)=>Math.min(b,Math.max(a,u));
const look=(p,a,fov=55)=>{cam.position.set(...p);cam.up.set(0,1,0);cam.fov=fov;cam.updateProjectionMatrix();cam.lookAt(...a)};
const v3=(a,b,u)=>a.map((x,i)=>mix(x,b[i],u));
const kn=(t,a=0,b=6)=>{let v=0;for(const k of tl.knocks.slice(a,b))if(t>=k&&t<k+.3)v=Math.max(v,Math.exp(-(t-k)*11));return v};
const word=(l,w)=>tl.lines[l].words[w].t;
const trio=(f)=>{foc=[0,2];mons.forEach((o,i)=>pose(o,f(i)))};
const HX=-16.5+4.62; // front wall of the houses on the left, which face +x
const S=tl.shots!='part1'?[]:[
 [0,0,(u)=>{look(v3([-3,30,54],[3,17,30],ease(u)),[0,1,-6])}],
 [0,3,(u)=>{look(v3([1.8,1.3,34],[-.6,1.8,24],u),[0,5.4,-20],62)}],
 [0,6,(u,t,s)=>{look(v3([1.6,3.6,-28.6],[.5,4.6,-30.4],ease(u)),[0,4.5,-40],52);minute.rotation.z=-(clamp(s*2.4)-1)*.5}],
 [0,10,(u,t,s)=>{const o=clamp((t-word(0,13))*6);trio(i=>({x:(i-1)*4.1,z:i==1?1.6:0,open:clamp(o*1.4-Math.abs(i-1)*.3),mouth:o*.45,squash:Math.sin(o*3.14)*.7,look:0}));look(v3([0,3.4,20],[0,3.7,15.8],ease(u)),[0,4.6,0],60)}],
 [1,0,(u,t)=>{const k=kn(t);trio(i=>({x:(i-1)*3.9,z:i==1?1.4:0,y:k*.9,open:1,mouth:.35+k,squash:-k*.8,look:0,arm:1.2+k}));look([k*.18,1.1-k*.1,mix(10.6,9.4,u)],[0,5.2+k*.4,0],64)}],
 [2,0,(u,t)=>{trio(i=>({x:(i-1)*3.7,z:mix(-4,3,u)+(i==1?1.6:0),walk:t*9+i,mouth:.4,look:0}));look([1.6,1.5,13.5],[0,4.6,0],62)}],
 [2,3,(u,t)=>{trio(i=>({x:(i-1)*3.6,z:mix(-2,2,u)-i*.8,walk:t*9+i}));look([-1.4,.55,mix(6.6,8.2,u)],[0,1.1,0],52)}],
 [2,5,(u,t)=>{trio(i=>({x:9.6,z:mix(-8,3,u)-i*4.6+5,ry:0,walk:t*9+i*1.3,mouth:.35,look:-.6}));look([-3.2,3,mix(-1,7.5,u)],[9.6,3.6,mix(-6,3,u)],64)}],
 [3,0,(u)=>{look(v3([-3,7,30],[-2,10,24],u),[-6,4,0],58)},'day'],
 [3,2,(u)=>{extra(0,-1);look(v3([2,4,9],[-1,4.2,5],ease(u)),[HX,3.4,1.2],56)},'day'],
 [3,6,(u)=>{extra(0,-1);const p=1-Math.exp(-u*7);look(v3([-2.5,3.6,5.6],[-5.2,3.3,4.6],p),[HX,2.9,3.4],50)},'day'],
 [4,0,(u,t,s)=>{extra(0,-1);man.p.visible=true;man.p.position.set(HX+3.2,0,3.4);man.p.rotation.y=Math.PI/2+Math.sin(s*3)*.12;man.p.scale.setScalar(1.15);man.h.rotation.set(0,Math.sin(s*5)*.35,.1);man.arms[0].rotation.set(0,0,-.9-Math.abs(Math.sin(s*5))*.15);man.arms[1].rotation.set(0,0,.9+Math.abs(Math.sin(s*5))*.15);man.mo.scale.set(1,.6,1);look(v3([-3.8,2.4,3.7],[-4.4,2.6,3.7],u),[HX,2.75,3.4],56)},'day'],
 [4,4,(u)=>{extra(0,-1);look(v3([HX+2.8,3,1.2],[HX+1.9,2.9,1.5],ease(u)),[HX,2.75,2.45],48)},'day'],
 [4,7,(u,t,s)=>{const o=clamp((s-.22)*7);extra(o*.75,-1,mix(-1,1,clamp((s-.45)*5)));look(v3([HX+3.3,3.5,3.4],[HX+2.7,3.6,3.4],u),[HX,3.6,3.4],50)},'day'],
 [5,0,(u)=>{look(v3([1,3.4,8],[-3,5,3.4],ease(u)),[HX,5.2,0],52)}],
 [5,2,(u,t,s)=>{gp(0,1);door2(0,-1);look(v3([300.6,4.1,8.4],[300.2,3.6,6.8],ease(u)),[300,2.5,-3],58)},'room'],
 [5,5,(u,t,s)=>{gp(Math.sin(s*3)*.4,1,true);door2(0,-1);look(v3([301,2.4,3.4],[300.7,2.5,3],u),[300.05,2.45,-.4],48)},'room'],
 [6,0,(u)=>{door2(0,-1);const p=1-Math.exp(-u*8);look(v3([297.6,2.6,1.5],[297.4,2.5,-.7],p),[297.4,2.35,-5.4],50)},'room'],
 [6,1,(u)=>{door2(0,-1);const p=1-Math.exp(-u*8);look(v3([302.2,2.9,2.8],[302.4,2.9,.9],p),[302.6,2.95,-5.4],52)},'room'],
 [6,2,(u,t,s)=>{gp(0,1.25+.1*Math.sin(s*30),false,true);door2(0,-1);const e=ease(u);look([300,2.5,mix(2.9,1.75,e)],[300,2.5,-.4],mix(42,74,e))},'room'],
 [7,0,(u)=>{door2(0,-1);const e=ease(u);look(v3([302.4,2.6,3.6],[302.6,3.2,-.4],e),[302.6,3.2,-5.4],54);dim=mix(1,.4,e)},'room'],
 [8,0,(u,t)=>{const k=kn(t,3),n=tl.knocks.slice(3).filter(x=>t>=x).length,l=clamp((t-tl.knocks[5]-.35)/.5);dim=.45+k*.5+l*.5;
   door2(n?1:0,n?.3+k*.9+l*.4:-1,0,k*.35+ease(l)*2.6);look([302.6+k*.16*Math.sin(t*90),3.1+k*.12*Math.cos(t*70),mix(.6,.1,l)],[302.6,3.2,-5.4],mix(58,70,l))},'room'],
];
let dim=1,foc=null;
function extra(open,mouth,lk=0){foc=[HX+2,2.4];pose(mons[0],{x:HX+.24,z:3.4,ry:Math.PI/2,open,mouth,look:lk,legs:false,s:.86})}
function door2(open,mouth,lk=0,dz=0){pose(mons[1],{x:302.6,z:-5.2+dz,open,mouth,look:lk,legs:false,s:.92})}
function gp(turn,wide,point,scared){const o=girl;o.p.visible=true;o.p.position.set(300,0,-.4);o.p.scale.setScalar(1.1);o.h.rotation.set(0,turn,0);o.eyes.forEach(e=>e.scale.setScalar(wide));o.arms[0].rotation.set(scared?-2.3:0,0,scared?.35:-.12);o.arms[1].rotation.set(point?-1.5:scared?-2.3:0,point?turn:0,scared?-.35:.12);o.mo.scale.set(scared?1.1:1,scared?2.6:.6,1);o.br.forEach((b,i)=>b.position.y=scared?.66:.56)}

// ---------- part 2: the door opens ----------
const DZ=-5.2,rt=new THREE.WebGLRenderTarget(560*K,1080*K,{type:THREE.HalfFloatType,samples:4}),rcam=new THREE.PerspectiveCamera(58,2.76/5.3,.05,60);
const portal=G(room,2.6,0,-5.32),pane=add(portal,new THREE.PlaneGeometry(2.76,5.3),new THREE.MeshBasicMaterial({map:rt.texture}),0,2.68,.03);pane.castShadow=pane.receiveShadow=false;
for(const s of[-1,1])box(portal,.22,5.6,.3,M(0x5be0c0),s*1.49,2.8,.05,.04);box(portal,3.2,.24,.3,M(0x5be0c0),0,5.48,.05,.04);
const pLight=new THREE.PointLight(0xffe0b0,0,12,1.6);pLight.position.set(302.6,3.2,-3.9);scene.add(pLight);
const marks=G(room,-2.6,0,-5.38);box(marks,2.5,4.35,.02,M(0x86a4dc),0,2.17,0);portal.visible=marks.visible=false;
const fill=(x,y,z,i)=>{pLight.position.set(x,y,z);pLight.intensity=i};
let twin=null; // what the other side of the door shows
function swing(a,open,mouth,lk=0){portal.visible=true;const h=302.6-1.47;pose(mons[1],{x:h+1.47*Math.cos(a),z:DZ+1.47*Math.sin(a),ry:-a,open,mouth,look:lk,legs:false,s:.92});pLight.intensity=22*clamp(a)}
function her(x,z,ry,o={}){gp(o.turn||0,o.wide||1,false,o.scared);girl.p.position.set(x,0,z);girl.p.rotation.y=ry;if(o.tilt)girl.h.rotation.z=o.tilt;if(o.talk!==undefined)girl.mo.scale.y=.5+o.talk*2.2;if(o.reach)girl.arms[1].rotation.set(-1.75,0,0)}
const talk=(t,l)=>t<tl.lines[l].end?Math.abs(Math.sin(t*17))*(.55+.45*Math.sin(t*7)):0;
const ev=k=>tl.events.filter(e=>e.kind==k).map(e=>e.t);
const other=(o={})=>{twin=()=>her(300.3,-.2,0,{wide:1.15,...o})};
const pair=f=>[mons[0],mons[2]].forEach((o,i)=>pose(o,f(i)));
const eyesBehind=(o)=>pair(i=>({x:300.9+i*3.6,z:4.3,ry:Math.PI,open:o,mouth:-1,s:.8}));
const S2=tl.shots!='part2'?[]:[
 [0,0,(u,t)=>{const k=Math.exp(-Math.max(0,t-ev('knock')[0])*9)*(t>=ev('knock')[0]);dim=.6+k*.5;door2(1,.3+k,0,k*.35);look([302.6+k*.12*Math.sin(t*90),3.1,mix(1.6,.7,u)],[302.6,3.2,-5.4],58)},'room'],
 [0,4,(u)=>{dim=.8;her(302.35,-3.1,Math.PI,{reach:true});door2(.3,.2,-1);look(v3([300.4,3.4,1.9],[300.9,3.3,1.1],ease(u)),[302.6,2.8,-5],54)},'room'],
 [0,7,(u,t,s)=>{const a=ease(clamp(s/.75))*1.9;other();her(302.5,-2.5,Math.PI,{});swing(a,1,.4,.5);look(v3([302.5,3.5,3.4],[302.6,3.2,2.6],u),[302.6,2.9,-5],56)},'room'],
 [1,0,(u)=>{other();her(301.75,-2.4,Math.PI,{});swing(1.95,1,.3);look(v3([303.1,3.6,2.4],[303.5,3.4,.5],ease(u)),[302.7,2.8,-5.4],50)},'room'],
 [1,6,(u)=>{door2(0,-1);const p=1-Math.exp(-u*7);look(v3([299.4,3.6,5],[298.6,3,3.3],p),[296.1,1.4,-1.1],50)},'room'],
 [1,8,(u)=>{const p=1-Math.exp(-u*7);look(v3([302.4,2.9,3.4],[303,2.6,2.1],p),[304.4,1.9,-.6],50)},'room'],
 [2,0,(u)=>{other({wide:1.25,tilt:.12});swing(1.95,1,.3);look(v3([302.6,3.1,-1.6],[302.6,2.95,-3.1],ease(u)),[302.6,2.8,-5.4],54)},'room'],
 [2,4,(u)=>{dim=.5;fill(299.6,3.2,3.4,20);door2(0,-1);her(300.3,-.2,0,{wide:1.3,tilt:mix(0,.32,ease(u))});look(v3([300.3,2.6,3.2],[300.3,2.6,2.75],ease(u)),[300.3,2.55,-.2],44)},'room'],
 [3,0,(u,t)=>{dim=.35;fill(299.8,2.2,3,16);door2(0,-1);her(300.3,-.2,0,{wide:1.3,tilt:.1,talk:talk(t,3)});look([300.3,2.5,mix(3,2.7,u)],[300.3,2.5,-.2],46)},'room'],
 [3,3,(u,t,s)=>{dim=.28;pLight.intensity=16;her(302.6,-2,Math.PI,{wide:1.15});eyesBehind(clamp((s-.35)*6));look(v3([302.6,2.7,-4.9],[302.6,2.9,-5.15],u),[302.6,3.25,-2],64)},'room'],
 [4,0,(u,t,s)=>{dim=.5;pLight.intensity=16;her(302.6,-1.5,Math.PI,{wide:1.2,turn:-ease(clamp(s*2.2-.3))*.85});look([302.6,2.6,mix(-4.9,-4.6,u)],[302.6,2.6,-2],56)},'room'],
 [4,6,(u)=>{d1.visible=false;marks.visible=true;const p=1-Math.exp(-u*6);look(v3([298,3.1,3.6],[297.5,2.7,-.2],p),[297.4,2.4,-5.4],52)},'room'],
 [5,0,(u,t)=>{dim=.7;pair(i=>({x:299.3+i*3.7,z:mix(6.4,3.6,u),ry:Math.PI,walk:t*8+i,open:1,mouth:.3,s:.85}));look([301.1,.6,mix(-2.6,-2.9,u)],[301.1,1.3,4],50)},'room'],
 [5,4,(u,t)=>{dim=mix(.5,1,u);pair(i=>({x:299.2+i*3.8,z:mix(5,2,u),ry:Math.PI,walk:t*8+i,open:1,mouth:.45,s:.85}));look([301.1,1.7,mix(-4.6,-5,u)],[301.1,3.7,3],62)},'room'],
 [6,0,(u,t)=>{const k=kn(t);fill(301.1,3.4,-3,45);pair(i=>({x:299.4+i*3.4,z:1.4,y:k*.7,ry:Math.PI,open:1,mouth:.35+k,squash:-k*.8,arm:1.2+k,s:.85}));look([301.1+k*.15,1.3,mix(-4.6,-4.1,u)],[301.1,4,1.4],62)},'room'],
 [7,0,(u,t)=>{dim=.6;pLight.intensity=18;her(302.6,-2,Math.PI,{wide:1.3+.08*Math.sin(t*30),scared:true,talk:talk(t,7)});const e=ease(u);look([302.6,2.5,mix(-5.2,-4.3,e)],[302.6,2.5,-2],mix(46,72,e))},'room'],
 [8,0,(u,t)=>{dim=.75;other({scared:true});swing(1.75,1,.15+talk(t,8)*.9,0);fill(297.6,3.8,-1.6,34);look(v3([295.6,3.4,-2.2],[296.4,3.4,-2.6],ease(u)),[300.8,3.15,-3.75],54)},'room'],
 [8,'end',(u,t)=>{const sl=ev('slam')[0],a=t<sl?mix(1.95,0,Math.pow(clamp((t-sl+.4)/.4),2)):0,j=ev('tap').reduce((m,x)=>t>=x?Math.max(m,Math.exp(-(t-x)*14)):m,0),q=t>=sl?Math.exp(-(t-sl)*9):0;dim=.85-.35*clamp(t-sl);
   other({scared:true});swing(a,t<sl?1:clamp((t-sl-.35)*5),t<sl?.4:.12+.3*clamp((t-sl-.35)*3));mons[1].m.position.z+=j*.12;if(a<.02)portal.visible=t<sl+.05;look([302.6+q*.14*Math.sin(t*80),3.1+q*.1*Math.cos(t*66),mix(3,1.3,ease(u))],[302.6,3.1,-5.4],54)},'room'],
];
const SHOTS=tl.shots=='part2'?S2:S;
const starts=SHOTS.map(([l,w],i)=>!i?0:w=='end'?tl.lines[l].end+.06:word(l,w));
const skyN=new THREE.Color(0x0b1030),skyD=new THREE.Color(0x8fd4ff);
function setMode(m){const day=m=='day',r=m=='room';town.visible=!r;room.visible=r;sky.visible=!day&&!r;lampBits.forEach(b=>b.visible=!day);
  scene.background=day?skyD:r?new THREE.Color(0x05060c):skyN;scene.fog=r?null:new THREE.Fog(day?0xbfe6ff:0x0f1638,40,day?190:130);
  hemi.color.set(day?0xffffff:r?0x9fb0ff:0xb4b8ff);hemi.intensity=day?2:r?1.0*dim:1.5;sun.color.set(day?0xfff0d0:0xe6e2ff);sun.intensity=day?3:r?0:1.9;
  const f=foc||[0,0],e=foc?13:28;sun.target.position.set(f[0],0,f[1]);sun.position.set(f[0]+(day?34:20),day?40:44,f[1]+(day?22:26));if(sun.shadow.camera.right!=e){Object.assign(sun.shadow.camera,{left:-e,right:e,top:e,bottom:-e});sun.shadow.camera.updateProjectionMatrix()}sun.castShadow=!r;pl.forEach(p=>p.visible=!day&&!r);rl.visible=r;rl.intensity=48*dim;
  wins.forEach(([w,x])=>{w.emissiveIntensity=day?.05:x<.62?.85:0;w.color.set(day?0xbfe3f5:x<.62?0xffdf90:0x33406a)})}
// ---------- captions ----------
const HI={'knock':'#ffd23c','knocks':'#ffd23c','two':'#ff5b4d','morning':'#ff5b4d','giant':'#ff8a3c','legs':'#6ee76a','extra':'#ff8a3c','door':'#5fd0ff','nobody':'#ff5b4d','ever':'#ff5b4d','girl':'#ff9cc0','room':'#5fd0ff','same':'#ff8a3c','behind':'#ff5b4d','gone':'#ff5b4d','dark':'#b48cff','turn':'#ff5b4d'};
const chunks=[];tl.lines.forEach((l,li)=>{let c=[];l.words.forEach((w,i)=>{c.push(w);if(c.length==3||/[.,!?]$/.test(w.w)||i==l.words.length-1){chunks.push({ws:c,t:c[0].t,li});c=[]}})});
chunks.forEach((c,i)=>c.end=Math.min(chunks[i+1]?.t??tl.total,tl.lines[c.li].end+.12));
function caption(t){const c=chunks.find(c=>t>=c.t&&t<c.end);if(!c)return;const pop=1+.22*Math.exp(-(t-c.t)*16)-.12*Math.exp(-(t-c.t)*40);
  g.save();g.scale(K,K);g.translate(W/2,tl.lines[c.li].cap||1290);g.scale(pop,pop);g.font='112px Cap';g.lineJoin='round';g.textBaseline='middle';const sp=30;let L=[[]],x=0;
  for(const w of c.ws){const s=w.w.toUpperCase(),n=g.measureText(s).width;if(x&&x+sp+n>880){L.push([]);x=0}L.at(-1).push([s,n]);x+=n+sp}
  L.forEach((r,i)=>{let X=-(r.reduce((a,b)=>a+b[1]+sp,-sp))/2,Y=(i-(L.length-1)/2)*122;for(const[s,n]of r){g.strokeStyle='#000';g.lineWidth=26;g.strokeText(s,X,Y+5);X+=n+sp}
    X=-(r.reduce((a,b)=>a+b[1]+sp,-sp))/2;for(const[s,n]of r){const k=s.toLowerCase().replace(/[^a-z]/g,'');g.fillStyle=(tl.lines[c.li].hi?.[k]||HI[k])||'#fff';g.fillText(s,X,Y);X+=n+sp}});g.restore()}
window.total=tl.total;window.starts=starts;
window.frame=t=>{let i=starts.findLastIndex(s=>t>=s-1e-6);i=Math.max(0,i);const a=starts[i],b=starts[i+1]??tl.total;mons.forEach(o=>o.m.visible=false);girl.p.visible=man.p.visible=false;dim=1;foc=null;minute.rotation.z=0;
  portal.visible=marks.visible=false;d1.visible=true;fill(302.6,3.2,-3.9,0);twin=null;girl.p.rotation.y=0;
  const run=()=>{dim=1;SHOTS[i][2]((t-a)/(b-a),t,t-a);setMode(SHOTS[i][3])};run();
  if(portal.visible&&twin){mons.forEach(o=>o.m.visible=false);const f=twin;portal.visible=false;pLight.intensity=0;f();door2(0,-1);rcam.position.set(300.4,3,5.4);rcam.lookAt(300.4,2.5,-1);R.setRenderTarget(rt);R.render(scene,rcam);R.setRenderTarget(null);mons.forEach(o=>o.m.visible=false);girl.p.visible=false;girl.p.rotation.y=0;run()}
  R.render(scene,cam);g.drawImage(R.domElement,0,0);
  const v=g.createRadialGradient(W*K/2,H*K/2,H*K*.3,W*K/2,H*K/2,H*K*.62);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,10,.5)');g.fillStyle=v;g.fillRect(0,0,W*K,H*K);
  caption(t);if(tl.badge&&t<2.2){g.save();g.scale(K,K);g.font='84px Cap';g.textAlign='center';g.textBaseline='middle';g.globalAlpha=clamp((2.2-t)*4);g.fillStyle='#ffd23c';g.beginPath();g.roundRect(W/2-190,250,380,124,34);g.fill();g.fillStyle='#17131f';g.fillText(tl.badge,W/2,317);g.restore()}
  if(t>tl.total-.1){g.fillStyle='#000';g.fillRect(0,0,W*K,H*K)}return out.toDataURL('image/jpeg',.93)};
window.ready=true;
