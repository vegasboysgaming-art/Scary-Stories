// The Silly Farm Parade: choreography, cameras, lip-sync, titles. shot(t) draws any moment from scratch, so renders can run in parallel.
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {actor,NAMES} from './cast.js';
import {farm} from './world.js';
const {sin,cos,PI,abs,max,min,floor}=Math,cl=(x,a=0,b=1)=>min(b,max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)},win=(a,b,x,f=.35)=>ss(a,a+f,x)*(1-ss(b-f,b,x)),back=x=>{x=cl(x);const c=1.9;return 1+(c+1)*(x-1)**3+c*(x-1)**2},hop=u=>u>0&&u<1?4*u*(1-u):0;
const BEAT=60/126,V0=5.89,VL=16*BEAT; // verse starts
const CUTS=[0,V0-.1,V0+VL-.1,V0+2*VL-.1,V0+3*VL-.1,V0+4*VL-.1];
let D,r,W,C,F,A={},out,g2;
// ---------- lip-sync ----------
const DICT={come:'CAM',on:'AA',gather:'CACA',around:'AUAU',the:'CA',silliest:'CICE',parade:'MACEI',is:'IC',coming:'CAMI',to:'UU',town:'CAUC',moo:'MUUU',here:'CEA',comes:'CAM',benny:'MEEE',wiggling:'UICI',his:'CI',tail:'CEI',like:'CAIC',"there's":'CE',no:'CO',tomorrow:'CUMAO',left:'CEF',foot:'FUC',right:'UAI',spin:'CIC',cow:'CAU',in:'IC',oink:'OOIC',penny:'MEEE',doing:'CUI',a:'A',dance:'CAAC',"that's":'CAC',super:'CUMA',funny:'FAEE',wiggle:'UICO',your:'OO',nose:'COOC',shake:'CEIC',feet:'FEEC',pig:'MIC',has:'CAC',beat:'MEEC',quack:'UAAC',daisy:'CEIEE',waddling:'UACI',"she's":'CE',going:'COI',crazy:'CEIEE',flap:'FAAM',wings:'UIC',and:'AC',turn:'CUC',dancing:'CAACI',duck:'CAAC',best:'MEC',ribbit:'UIMI',freddy:'FECEE',jumps:'CAAM',high:'CAAI',charlie:'CAACE',horse:'COOC',goes:'COC',trotting:'CACI',by:'MAAI',everybody:'EFIMACE',cheer:'CEEE',farm:'FAAM',finally:'FAICE',neigh:'CEEI',clap:'CAAM',hands:'CAAC',stomp:'CAAM',silly:'CICE'};
const VIS={A:[1,.6,0],E:[.5,1,0],I:[.42,.85,0],O:[.8,.2,.75],U:[.42,0,1],M:[0,.45,0],C:[.24,.6,0],F:[.1,.7,0]};
const words=()=>D.lines.flat();
function vis1(t,ok){for(const[w,a,b]of words())if(t>=a&&t<b){if(ok&&!ok(w,t))break;const s=DICT[w.toLowerCase().replace(/[^a-z']/g,'')]||'CA',u=(t-a)/(b-a);let v=VIS[s[min(s.length-1,floor(u*s.length))]];const last=/[,!]/.test(w)&&u>.86;return last?[.05,.6,0]:v}return[0,.6,0]}
const lips=(t,ok)=>{const o=[0,0,0];let n=0;for(let k=-3;k<=3;k++){const w=4-abs(k),v=vis1(t+.02+k*.018,ok);n+=w;for(let i=0;i<3;i++)o[i]+=v[i]*w}return o.map(v=>v/n)};
const wt=(w,n=0)=>words().filter(q=>q[0].toLowerCase().replace(/[^a-z']/g,'')===w)[n][1];
// ---------- poses ----------
const P0=()=>({x:0,y:0,z:0,yaw:0,roll:0,pitch:0,sq:1,bx:0,by:0,bz:0,broll:0,byaw:0,bpitch:0,hy:0,hr:0,hp:0,aL:[.34,-.5,.18],aR:[.34,-.5,.18],fL:[0,0,0,0],fR:[0,0,0,0],gx:0,gy:0,cross:0,lidL:0,lidR:0,cheek:.12,brow:.3,sadbrow:0,ear:0,tail:0,tailUp:.25,mo:0,mw:.6,mr:0,sm:1,snx:0,sny:0,bell:0});
const mix=(p,q,w)=>{if(w<=0)return p;for(const k in q)p[k]=Array.isArray(q[k])?q[k].map((v,i)=>lerp(p[k][i]??0,v,w)):lerp(p[k],q[k],w);return p};
// basic groove, b = beats
function groove(b,ph=0,amt=1){const p=P0(),s=sin(PI*b+ph),d=(.5+.5*cos(2*PI*b))*amt;p.by=-.09*d+.02;p.sq=1-.05*d+.03*(1-d);p.broll=.13*s*amt;p.bx=.1*s*amt;p.hr=-.17*sin(PI*b+ph+.5)*amt;p.hp=.1*d-.03;p.aL=[.42,-.18+.3*s*amt,.32];p.aR=[.42,-.18-.3*s*amt,.32];const l=max(0,-s)*.2*amt,r2=max(0,s)*.2*amt;p.fL=[0,l,l*.4,l*1.2];p.fR=[0,r2,r2*.4,r2*1.2];p.ear=.22*sin(2*PI*b-1.1)*amt;p.tail=.5*sin(PI*b+ph-.6)*amt;p.bell=.5*sin(PI*b+ph-.8)*amt;p.gy=.05;return p}
const blink=(p,t,k=0)=>{const u=(t*.37+k*.31)%1,c=u<.045?sin(u/.045*PI):0;p.lidL=max(p.lidL,c);p.lidR=max(p.lidR,c)};
const sing=(p,t,ok)=>{const v=lips(t,ok);p.mo=v[0];p.mw=v[1];p.mr=v[2];p.cheek=max(p.cheek,.12+.12*v[0]);return v[0]};
const armsUp=(b,s=1)=>({aL:[.38+.12*sin(PI*b),.62*s,.12],aR:[.38-.12*sin(PI*b),.62*s,.12]});
const wave=b=>({aR:[.42+.16*sin(2*PI*b),.6,.15]});
const jump=(p,u,h)=>{ // u 0..1 in the air, with squash before and after
 const c=win(-.35,.02,u,.16)+win(.98,1.4,u,.18),k=hop(u);p.y+=h*k;p.sq*=1-.2*cl(c)+.1*(u>0&&u<1?sin(u*PI):0);p.by-=.1*cl(c);if(k){p.fL[1]+=.02;p.fR[1]+=.02;p.fL[0]+=.1*k;p.fR[0]-=.1*k}return k};
const run=(p,b,s=1)=>{const a=b*2*PI;p.fL=[0,max(0,sin(a))*.24*s,cos(a)*.3*s,-cos(a)*.5];p.fR=[0,max(0,-sin(a))*.24*s,-cos(a)*.3*s,cos(a)*.5];p.by=.03+.05*abs(sin(a));p.bpitch=.14*s;p.aL=[.34,-.2+.15*cos(a),-.35*cos(a)];p.aR=[.34,-.2-.15*cos(a),.35*cos(a)];p.broll=.07*sin(a);p.tail=.5*sin(a)};
const spinE=u=>{u=cl(u);return u*u*(3-2*u)};
const cam=(x,y,z,tx,ty,tz,roll=0,fov=38)=>{C.position.set(x,y,z);C.fov=fov;C.up.set(sin(roll),cos(roll),0);C.lookAt(tx,ty,tz);C.setViewOffset(1080,1920,0,YO,1080,1920);C.updateProjectionMatrix()};
const put=(n,p)=>{A[n].visible=true;A[n].pose(p)};
const doors=o=>F.doors.forEach((d,i)=>d.rotation.y=(i?1:-1)*o);
// finale / intro formation: [x,z]
const FORM={benny:[-.74,-.95],charlie:[.76,-.95],penny:[-1.42,1.0],daisy:[0,1.3],freddy:[1.42,1.0]};
// ---------- scenes ----------
let YO=95;const S=[
t=>{ // 1. barn doors burst open
 const op=.62,u=t-op,shake=t<op?ss(0,.12,t)*(1-0)*sin(t*62)*.035:0;doors(t<op?max(0,shake+.02*ss(0,.4,t)):lerp(0,2.05,back(u/.55))+.08*sin(u*9)*Math.exp(-3*u));F.barn.scale.set(1+abs(shake)*.35,1-shake*.25,1);
 F.burst(u,[0,2.7,-6.2],0,150,5.5,3,3);F.puff(u,[-1.4,0,-6.3],0,9,1.6);F.puff(u,[1.4,0,-6.3],9,9,1.6);
 // peeking spots just inside the door, then a hop out to the yard
 const PEEK={benny:[-.78,-7.5,.1,0,.62],charlie:[.8,-7.6,-.1,.06,.5],penny:[-1.25,-5.8,.08,.3,0],daisy:[0,-5.6,0,.2,0],freddy:[1.25,-5.8,-.08,.36,0]};
 let i=0;for(const n of['benny','charlie','penny','daisy','freddy']){const[x0,z0,ro,dl,yy]=PEEK[n],[x1,z1]=FORM[n],go=2.35+min(dl,.2)*2.2,k=cl((t-go)/1.15),b=(t-V0)/BEAT,g=groove(b,0,1),p=P0();
  const pk=back((u-.05-dl)/.38);p.x=x0*lerp(.35,1,pk);p.z=lerp(-7.9,z0,pk);p.y=yy-(1-pk)*.4;p.roll=ro*pk;p.brow=1;p.cheek=0;p.sm=1;p.aL=p.aR=[.4,.1,.35];
  const look=win(1.35,2.25,t,.18),lk={benny:.6,charlie:-.6,penny:.5,daisy:.55*sin((t-1.35)*7),freddy:-.5}[n];p.hy=lk*look;p.gx=lk*.6*look;p.cheek+=.3*win(1.8,2.6,t,.2);p.by=.03*sin(t*13+i);
  if(k>0){mix(p,g,ss(.75,1,k));p.x=lerp(x0,x1,ss(0,1,k));p.z=lerp(z0,z1,k);p.roll=ro*(1-ss(0,.3,k));if(k<1){const q=(k*3)%1;run(p,k*3,.9);p.y=yy*(1-k)*(k<.33)+.55*hop(q);p.sq=1+.12*sin(q*PI)-.06;mix(p,{aL:[.5,.35,.1],aR:[.5,.35,.1]},.8)}else{const s=max(0,t-go-1.15);p.sq*=1-.16*Math.exp(-7*s)*cos(s*18)}
   if(t>4.3)mix(p,armsUp(b,.8+.2*sin(PI*b)),ss(4.3,4.6,t)*1);if(k>=1&&z1<0){const q=(b/2+(n==='benny'?0:.5));p.y+=.85*hop((((q%1)+1)%1)/.8)}}
  if(t>.62+.3+dl)sing(p,t);blink(p,t,i);put(n,p);A[n].visible=t>op+dl+.03;F.puff(t-go-1.15,[x1,0,z1],18+4*i,4,1);i++}
 const a=ss(0,1.15,t),z=lerp(17.5,4.1,a),o=ss(2.3,3.75,t);cam(lerp(0,.5*sin(t*.8),o),lerp(lerp(3.1,1.9,a),2.6,o),lerp(z-.25*(t-1.15)*(t>1.15),13.6,o),0,lerp(lerp(3.1,1.62,a),1.95,o),lerp(-7,0,o),0,38)},
t=>{ // 2. Benny
 const b=(t-V0)/BEAT,e=ss(-.25,1,b),p=groove(b);doors(2.05);
 p.x=lerp(3.3,0,1-(1-cl((b+.25)/1.3))**2);if(b<1.05){const w=1-ss(.7,1.05,b);const q=P0();run(q,(b+.25)*1.4);mix(p,{fL:q.fL,fR:q.fR,by:q.by,bpitch:.12,yaw:-.75,hy:.55},w)}F.puff((b-.85)*BEAT,[.35,0,.2],0,8);
 // moo moo moo: lean in on each one
 const m=max(...[0,1,2].map(i=>{const u=t-wt('moo',i);return u>0&&u<.34?sin(u/.34*PI):0}));p.hp-=.24*m;p.bz+=.12*m;p.brow+=.7*m;p.sq*=1+.05*m;mix(p,{aL:[.3,.12,.42],aR:[.3,.12,.42]},win(.6,2.7,b));mix(p,wave(b),win(2.7,4.1,b));
 // tail wiggle, looking back over the shoulder
 const w=win(4,8,b,.7);p.yaw+=2.35*w;p.hy-=1.25*w;p.gx-=.35*w;mix(p,{tail:sin(2*PI*b),tailUp:.42,bx:.2*sin(2*PI*b),broll:.24*sin(2*PI*b),aL:[.3,-.28,.12],aR:[.3,-.28,.12],by:-.06},w);
 // left foot, right foot
 const lf=win(7.85,9.0,b,.35),rf=win(9.0,10.15,b,.35);mix(p,{fL:[.42,.36,.16,.7],broll:.24,bx:-.16,hr:-.12,aL:[.6,.1,.1],aR:[.5,.45,.1],by:0},lf);mix(p,{fR:[-.42,.36,.16,.7],broll:-.24,bx:.16,hr:.12,aR:[.6,.1,.1],aL:[.5,.45,.1],by:0},rf);
 // funny spin
 const s=(b-10.15)/2;if(s>0){p.yaw+=spinE(s)*4*PI;const q=win(10.15,12.2,b,.4);mix(p,{aL:[.72,.12,0],aR:[.72,.12,0],fL:[0,.32,.1,.4],by:.05+.05*sin(b*9)},q);p.y+=.18*sin(cl(s)*PI);p.sq*=1+.07*q}
 mix(p,{aL:[.3,.05,.4],aR:[.3,.05,.4]},win(12.2,14.1,b));mix(p,armsUp(b),ss(14,14.5,b));jump(p,(b-14.35)/.95,.55);p.lidR=max(p.lidR,win(12.6,13.4,b,.2));
 sing(p,t);blink(p,t,1);put('benny',p);const z=lerp(8.7,7.3,ss(0,4,b))+.7*win(9.5,12.6,b,.8);cam(.45*sin(b*.2),1.95,z,p.x*.15,1.62,0,.02*sin(PI*b/2))},
t=>{ // 3. Penny
 const b=(t-V0-VL)/BEAT,p=groove(b);doors(2.05);const sl=1-(1-cl((b+.25)/1.5))**3;p.x=lerp(-3.4,0,sl);const w=1-ss(1,1.5,b);mix(p,{roll:.3,fL:[.35,.02,.1,.4],fR:[.12,0,0,0],aL:[.65,.25,.1],aR:[.6,.55,0],by:-.1,yaw:.45,hy:-.3},w);for(let i=0;i<4;i++)F.puff(t-(V0+VL+(-.1+i*.33)*BEAT),[lerp(-2.6,0,1-(1-i/4)**2),0,.15],i*6,6,.8);
 const m=max(...[0,1,2].map(i=>{const u=t-wt('oink',i);return u>0&&u<.28?sin(u/.28*PI):0}));p.hp-=.2*m;p.sny+=.05*m;p.brow+=.6*m;p.y+=.12*m;mix(p,{aL:[.28,.15,.4],aR:[.28,.15,.4]},win(1.2,2.8,b)*.8);
 // too many spins...
 const s=cl((b-3.9)/3.9),sp=win(3.9,7.9,b,.5);p.yaw+=(s*s*(1.6-.6*s))*12*PI;mix(p,{aL:[.72,.2,0],aR:[.72,.2,0],fL:[-.1,.05,0,0],fR:[.1,.05,0,0],broll:.12*sin(b*7)},sp);p.y+=.07*abs(sin(b*PI*2))*sp;p.x+=.35*sin((b-3.9)*2.2)*sp;
 // ...dizzy!
 const dz=win(7.7,11.9,b,.4),wob=sin(b*2.6);mix(p,{broll:.24*wob,bx:.26*wob,hr:-.34*sin(b*2.6-.9),hp:.1*cos(b*2.6),fL:[.14,.05*max(0,wob),0,0],fR:[-.14,.05*max(0,-wob),0,0],aL:[.55,-.05+.25*sin(b*2.6+1),.2],aR:[.55,-.05-.25*sin(b*2.6+1),.2],brow:.9,sadbrow:.6,cheek:0,sm:.35},dz);p.x+=.22*sin(b*2.6-.4)*dz;p.gx=lerp(p.gx,.42*cos(b*5),dz);p.gy=lerp(p.gy,.42*sin(b*5),dz);p.cross=.12*dz;p.lidL+=.22*dz;p.lidR+=.05*dz;
 if(dz>0)for(let i=0;i<6;i++){const a=b*1.9+i*PI/3;F.put(F.stars,i,p.x-p.hr*1.1+.95*cos(a),2.72+.1*sin(a*2),p.z+.15+.6*sin(a),0,-a,.4*sin(a),1.15*dz)}
 // wiggle nose, shake feet
 const nw=win(7.95,10.1,b,.25);p.snx+=.075*sin(b*4*PI)*nw;p.sny+=.045*sin(b*8*PI)*nw;const sh=win(10.1,12.2,b,.3);mix(p,{fL:[.12+.12*sin(b*6*PI),.14+.12*max(0,sin(b*2*PI)),.15,.5],fR:[-.12+.12*sin(b*6*PI),.14+.12*max(0,-sin(b*2*PI)),.15,.5],by:.05,aL:[.6,.2,.1],aR:[.6,.2,.1]},sh);
 mix(p,{aL:[.45,.5+.1*sin(b*2*PI),.15],aR:[.32,-.2,.2],broll:.2*sin(PI*b)},win(12,14.2,b));
 // sits down with a plop
 const pl=ss(14.75,15.1,b);p.y+=.35*hop((b-14.2)/.85);mix(p,{by:-.36,fL:[.16,.1,.5,.9],fR:[-.16,.1,.5,.9],aL:[.42,-.4,.15],aR:[.42,.55,.2],sq:1-.14*Math.exp(-(b-15)*4)*cos((b-15)*9),hr:.18,cheek:.3,broll:0},pl);F.puff((b-15)*BEAT,[p.x,0,.1],30,9,1.1);
 sing(p,t);blink(p,t,2);put('penny',p);const z=lerp(8,7.2,ss(0,3,b)),c=win(7.9,10.2,b,.6);cam(-.3*sin(b*.25),lerp(1.8,2.0,c),lerp(z,5.7,c),p.x*lerp(.2,.5,c),lerp(1.5,1.72,c),0,.045*sin(b*2.6)*dz)},
t=>{ // 4. Daisy
 const b=(t-V0-2*VL)/BEAT,p=groove(b);doors(2.05);const a=b*PI; // waddle
 const wd=(k)=>{mix(p,{broll:.3*sin(a*2),bx:.1*sin(a*2),fL:[0,.2*max(0,-sin(a*2)),.12*cos(a*2),.3],fR:[0,.2*max(0,sin(a*2)),-.12*cos(a*2),.3],hr:-.25*sin(a*2),aL:[.5,-.22,-.12],aR:[.5,-.22,-.12],by:-.02},k)};
 const e=cl((b+.25)/2.6),en=1-ss(2,2.5,b);p.x=lerp(2.0,0,e*(2-e));p.yaw=-.85*en;p.hy=.55*en;wd(en);
 const q=max(...[0,1,2].map(i=>{const u=t-wt('quack',i);return u>0&&u<.24?sin(u/.24*PI):0}));p.hp-=.26*q;p.bz+=.1*q;p.brow+=.7*q;mix(p,{aL:[.5,.3,.05],aR:[.5,.3,.05]},q*.9);
 const c=win(3.8,8.1,b,.6),u=cl((b-3.8)/4.2),th=u*2*PI;wd(c);p.x+=1.05*sin(th)*c;p.z+=(-.75+.75*cos(th))*c;if(b>3.8&&b<8.1){p.yaw+=(1.35*cos(th)*ss(3.8,4.4,b))*c;p.hy+=-.4*cos(th)*c;p.gx=.3*sin(b*4)*c}
 // flap!
 const f=win(7.9,10.1,b,.3),fl=sin(b*PI*5);mix(p,{aL:[.62,.12+.52*fl,0],aR:[.62,.12+.52*fl,0],fL:[.05,-.04,-.05,-.5],fR:[-.05,-.04,-.05,-.5],brow:1,broll:.08*sin(b*3)},f);p.y+=.62*f+.07*fl*f;
 const s=cl((b-10)/2),tr=win(10,12.2,b,.35);p.yaw+=spinE(s)*2*PI;mix(p,{aL:[.68,.18,0],aR:[.68,.18,0]},tr);
 // funny bottom-shake dance
 const d=ss(12,12.5,b);mix(p,{aL:[.5,.1+.42*sin(b*2*PI),.1],aR:[.5,.1-.42*sin(b*2*PI),.1],bx:.22*sin(b*2*PI),broll:.26*sin(b*2*PI),hr:-.2*sin(b*2*PI-.5)},d*(1-ss(14.6,14.9,b)));mix(p,{aL:[.45,.6,.1],aR:[.45,.6,.1],brow:1},ss(14.6,15,b));jump(p,(b-14.75)/.9,.5);
 for(let i=0;i<46;i++){const R=F.rnd,sp=.42+.3*R(i),y=5.2-((t*sp+R(i+.5)*5.6)%5.6),k=ss(-.2,1,b);F.put(F.feath,i,(R(i+.2)-.5)*5.2+.35*sin(t*1.5+i*2),y,-3+R(i+.8)*2.7,.8*sin(t*1.7+i),t*.8+i,1.2+.7*sin(t*1.3+i*1.7),k*(.6+.35*R(i+.6)))}
 sing(p,t);blink(p,t,3);put('daisy',p);cam(.35*sin(b*.22),1.6,lerp(7.6,6.7,ss(0,3,b))+.5*f,p.x*.25,1.36+.12*f,0,-.02*sin(PI*b/2))},
t=>{ // 5. Freddy and Charlie
 const b=(t-V0-3*VL)/BEAT,by=1;doors(2.05);F.bale.visible=true;F.bale.position.set(-.92,0,-.1);F.bale.rotation.y=.12;
 const p=groove(b,PI);p.x=-.92;p.y=by;const e=(b+.25)/1.15;if(e<1){p.x=lerp(-3,-.92,cl(e));p.y=lerp(0,by,ss(0,.6,e))+.55*hop(cl(e));p.yaw=.7*(1-ss(.7,1,e))}else p.yaw=.12;
 // three big jumps, each higher
 let air=0;[[2.0,.55],[3.05,.8],[4.1,1.05]].forEach(([a,h],i)=>{const u=(b-a)/(i==2?1.15:.85),k=jump(p,u,h);air=max(air,k);F.puff((b-a-(i==2?1.15:.85))*BEAT,[-.92,1,.1],i*5,5,.7)});
 mix(p,{aL:[.5,.55,.05],aR:[.5,.55,.05],brow:1,fL:[.3,.1,-.05,-.4],fR:[-.3,.1,-.05,-.4]},cl(air*1.4));const lands=1-.13*Math.exp(-max(0,b-.9)*4)*(b>.9);p.sq*=lands;
 mix(p,armsUp(b),win(8,10,b)+0);mix(p,{aL:[.45,.2+.35*sin(2*PI*b),.2],aR:[.45,.2-.35*sin(2*PI*b),.2]},win(10,12,b));p.hy=.4*win(5.2,7.8,b);p.gx=.5*win(4.9,7.8,b);
 const c=groove(b);const w=cl((b-4.3)/3.1),tr=1-ss(7.2,7.7,b);c.x=lerp(3.6,.95,w*(2-w));c.z=.15;if(tr>0){const q=P0();run(q,b,1.25);mix(c,{fL:q.fL,fR:q.fR,by:q.by,bpitch:.05,yaw:-.7,hy:.3,tail:q.tail,aL:[.25,.02+.12*sin(b*2*PI),.42],aR:[.25,.02-.12*sin(b*2*PI),.42]},tr);c.y=.14*abs(sin(b*2*PI))*tr}else c.yaw=-.12;
 const hb=1-tr;c.hp+=.24*cos(2*PI*b)*hb;c.hr+=.12*sin(PI*b)*hb;c.brow+=.4; // head to the beat
 mix(c,armsUp(b),win(8,10,b));mix(c,{aL:[.45,.2-.35*sin(2*PI*b),.2],aR:[.45,.2+.35*sin(2*PI*b),.2]},win(10,12,b));
 for(const q of[p,c]){mix(q,{aL:[.42,.6,.1],aR:[.42,.6,.1],brow:1},ss(14,14.5,b))}mix(p,wave(b),win(12,14,b));mix(c,{aL:[.42-.16*sin(2*PI*b),.6,.15]},win(12,14,b));jump(p,(b-14.75)/.9,.55);jump(c,(b-14.75)/.9,.5);
 sing(p,t,(w,t)=>b<5.1||b>7.9);sing(c,t,()=>b>5.1);if(b<7.9&&b>5)c.mo=max(c.mo,.02);blink(p,t,4);blink(c,t,5);put('freddy',p);if(b>4.2)put('charlie',c);F.burst((b-15.2)*BEAT,[0,3.4,-.6],0,120,4,2.6,40);
 const o=ss(4,6.5,b),hi=win(3.9,5.5,b,.6);cam(lerp(-.75,0,o),lerp(2.35,2.3,o)+.25*hi,lerp(9.6,10.1,o),lerp(-.75,.02,o),lerp(2.15,1.85,o)+.45*hi,0,.015*sin(PI*b/2))},
t=>{ // 6. finale
 const b=(t-V0-4*VL)/BEAT;doors(2.05);const J=14.95; // everyone in the air on the last beat (15.97 = end of verse)
 F.bale.visible=true;F.bale.position.set(0,0,-.95);F.bale.scale.set(1.75,.78,1);F.rainbow.visible=true;F.rain.uniforms.k.value=ss(-.3,3.6,b);
 F.balloons.forEach((q,i)=>{q.visible=true;const s=F.rnd(i+2),x=(i%2?1:-1)*(1.7+1.7*F.rnd(i)),y=-2.5+(t-36.2)*(.95+.5*s)-F.rnd(i+7)*2.6;q.position.set(x+.2*sin(t+i),y,-2.3-2.5*F.rnd(i+4));q.rotation.z=.1*sin(t*1.4+i)});
 F.burst((b+.1)*BEAT,[-2,.8,-.5],0,60,7,1.7,0);F.burst((b+.1)*BEAT,[2,.8,-.5],60,60,7,1.7,90);F.burst((b-7.9)*BEAT,[0,4.4,-.8],120,70,3,3,200);F.burst((b-15)*BEAT,[0,3.6,-.5],190,70,4.5,3.2,300);
 const SOLO={benny:'moo',penny:'oink',daisy:'quack',charlie:'neigh'};let i=0;
 for(const n of['benny','charlie','penny','daisy','freddy']){const[x,z]=FORM[n],p=groove(b);p.x=z<0?x*1.28:x;p.z=z;p.y=z<0?.78:0;p.yaw=-x*.06;
  if(SOLO[n]){const a=wt(SOLO[n],n==='benny'?3:n==='penny'?3:n==='daisy'?3:0),u=(t-a)/.46,k=jump(p,u,.5);mix(p,{aL:[.45,.55,.1],aR:[.45,.55,.1],brow:1},cl(k*1.5))}
  mix(p,{aL:[.42,.5+.15*sin(PI*b),.12],aR:[.42,.5-.15*sin(PI*b),.12],bx:.18*sin(PI*b),broll:.18*sin(PI*b)},win(4,6.1,b));if(b>5.9&&b<8.1){p.yaw+=spinE((b-6)/1.9)*2*PI;mix(p,{aL:[.65,.15,0],aR:[.65,.15,0]},win(5.9,8.1,b))}
  const cp=win(8,10.1,b,.25),k=.5+.5*cos(2*PI*(b*1));mix(p,{aL:[lerp(.34,-.32,k),.12,.44],aR:[lerp(.34,-.32,k),.12,.44],hr:.12*sin(PI*b)},cp);
  const st=win(10.05,12.1,b,.25),f=b%1,l=floor(b)%2;const up=.42*sin(min(1,f/.75)*PI);mix(p,{fL:l?[0,0,0,0]:[.05,up,.15,.2],fR:l?[-.05,up,.15,.2]:[0,0,0,0],aL:[.5,-.1,.25],aR:[.5,-.1,.25],broll:(l?1:-1)*.12*sin(f*PI),by:-.02},st);
  mix(p,{aL:[.45,.2+.38*sin(PI*b),.2],aR:[.45,.2-.38*sin(PI*b),.2],bx:.2*sin(PI*b)},win(12,14.1,b));mix(p,{aL:[.42,-.25,-.15],aR:[.42,-.25,-.15]},win(14,14.7,b,.2));
  const u=(b-14.6)/1.45;jump(p,u,z<0?1.15:1.0);mix(p,{aL:[.42,.62,.1],aR:[.42,.62,.1],brow:1,cheek:.3,mo:.9},ss(14.6,14.95,b));
  sing(p,t,(w)=>{w=w.toLowerCase().replace(/[^a-z]/g,'');return!(b<3.9)||w===SOLO[n]||w==='and'&&n==='freddy'});if(b>14.6){p.mo=max(p.mo,.75*win(14.6,17.4,b,.3));p.mr*=.3}if(b>16.1)mix(p,wave(b),ss(16.1,16.5,b));if(b<14)blink(p,t,i);p.sm=1;put(n,p);F.puff((b-16.05)*BEAT,[x,z<0?.78:0,z+.3],i*6,6,1);i++}
 cam(.5*sin(b*.25),lerp(2.7,2.5,ss(12,15,b)),lerp(14,13.4,ss(0,3,b))+1.0*ss(13,14.6,b),0,2.12+.5*ss(13,14.6,b),0,0)}];
// ---------- drawing ----------
const TURN=[0,.12,.85,-.8,.42,0];
function scene(t){let i=0;while(i<5&&t>=CUTS[i+1])i++;F.set.rotation.y=TURN[i];YO=[95,165,165,165,140,95][i];for(const n of NAMES)A[n].visible=false;F.clear();F.bale.visible=F.rainbow.visible=false;F.bale.scale.set(1,1,1);F.bale.rotation.y=0;F.balloons.forEach(q=>q.visible=false);F.barn.scale.set(1,1,1);F.clouds.forEach((c,k)=>c.position.x=c.x0+.25*t*(k%2?1:-1));S[i](t);
 const near=C.position.z<9&&i===0&&t<2.8?-6:0;F.sun.position.set(6.5,12,near+6.5);F.sun.target.position.set(0,1,near);r.render(W,C)}
function text(s,x,y,size,fill,edge,rot=0,sc=1){g2.save();g2.translate(x,y);g2.rotate(rot);g2.scale(sc,sc);g2.font=`800 ${size}px Baloo`;g2.textAlign='center';g2.textBaseline='middle';g2.lineJoin='round';g2.fillStyle=g2.strokeStyle='rgba(40,20,70,.35)';g2.lineWidth=size*.3;g2.strokeText(s,0,size*.12);g2.strokeStyle=edge;g2.lineWidth=size*.28;g2.strokeText(s,0,size*.05);g2.strokeStyle='#fff';g2.lineWidth=size*.13;g2.strokeText(s,0,0);const q=g2.createLinearGradient(0,-size*.4,0,size*.4);q.addColorStop(0,fill[0]);q.addColorStop(1,fill[1]);g2.fillStyle=q;g2.fillText(s,0,0);g2.restore()}
const HUES=[['#ff7a8a','#f0243f'],['#ffb84a','#f57a00'],['#ffe45a','#f7b500'],['#8fe85a','#2fae3a'],['#6fd0ff','#1f7fe8'],['#d09aff','#8a3fe0'],['#ff9ad0','#ee3f96']];
function bouncy(s,cx,y,size,t0,t,k0=0){g2.font=`800 ${size}px Baloo`;const ws=[...s].map(c=>g2.measureText(c).width*1.05),tot=ws.reduce((a,b)=>a+b,0);let x=cx-tot/2,k=k0;[...s].forEach((c,i)=>{const u=(t-t0-i*.028)/.42;if(u>0&&c!==' '){text(c,x+ws[i]/2,y+7*sin(t*6.6+i*.7),size,HUES[k%7],'#5a2aa0',.05*sin(t*5+i),back(u))}if(c!==' ')k++;x+=ws[i]})}
function captions(t){const L=D.lines,i=L.findIndex((l,k)=>t<(L[k+1]?.[0][1]??l.at(-1)[2]+.4)-.1);if(i<0||t<L[i][0][1]-.12)return;const l=L[i],full=l.map(w=>w[0]),size=78,maxW=930;g2.font=`800 ${size}px Baloo`;const sp=22,wd=full.map(w=>g2.measureText(w).width);let rows=[[]],x=0;const tot=wd.reduce((a,b)=>a+b+sp,0),lim=tot>maxW?max(tot/2+60,Math.max(...wd)):maxW;full.forEach((w,k)=>{if(x+wd[k]>lim&&rows.length<2){rows.push([]);x=0}rows.at(-1).push(k);x+=wd[k]+sp});
 rows.forEach((row,j)=>{const w=row.reduce((a,k)=>a+wd[k]+sp,-sp);let x=D.w/2-w/2;const y=1455+j*94-(rows.length-1)*20;for(const k of row){const on=t>=l[k][1]-.03,u=t-l[k][1]+.03,act=on&&t<l[k][2],pop=on?.16*Math.exp(-u*7)*(u<.06?u/.06:1):0;g2.save();g2.translate(x+wd[k]/2,y-60*pop);g2.scale(1+pop,1+pop);g2.font=`800 ${size}px Baloo`;g2.textAlign='center';g2.textBaseline='middle';g2.lineJoin='round';g2.strokeStyle='rgba(30,14,60,.3)';g2.lineWidth=24;g2.strokeText(full[k],0,7);g2.strokeStyle='#3b1f7a';g2.lineWidth=20;g2.strokeText(full[k],0,0);g2.fillStyle=act?'#ffe03a':on?'#fff3b8':'#ffffff';g2.fillText(full[k],0,0);g2.restore();x+=wd[k]+sp}})}
function overlay(t){const f=t<CUTS[1]?1-ss(5.5,5.78,t):0;if(t<CUTS[1]&&t>2.5){g2.save();g2.globalAlpha=f;bouncy('THE SILLY',540,265,150,2.55,t,0);bouncy('FARM PARADE!',540,430,142,2.95,t,8);g2.restore()}
 if(t>41.75){bouncy('SEE YOU',540,235,160,41.8,t,0);bouncy('NEXT TIME!',500,398,140,42.1,t,6);const u=back((t-42.6)/.45);if(u>0){g2.save();g2.translate(965,392);g2.rotate(.14*sin(t*6.6));g2.scale(max(.001,u),max(.001,u));g2.font='130px "Noto Color Emoji"';g2.textAlign='center';g2.textBaseline='middle';g2.fillText('🐮',0,0);g2.restore()}}
 captions(t)}
const copy=()=>g2.drawImage(r.domElement,0,0,D.w,D.h);
window.load=async d=>{D=d;await document.fonts.load('800 80px Baloo');r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(d.rw||d.w,d.rh||d.h);r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.toneMapping=T.NeutralToneMapping;r.toneMappingExposure=.92;W=new T.Scene();W.environment=new T.PMREMGenerator(r).fromScene(new RoomEnvironment(),.04).texture;W.environmentIntensity=.42;W.fog=new T.Fog('#c4ecff',45,120);C=new T.PerspectiveCamera(38,d.w/d.h,.1,400);F=farm(W);for(const n of NAMES)W.add(A[n]=actor(n));out=document.createElement('canvas');out.width=d.w;out.height=d.h;g2=out.getContext('2d')};
window.shot=t=>{scene(t);g2.imageSmoothingQuality='high';copy();
 // quick bright flash-wipe between verses
 overlay(t);const w=(t-(D.dur-.62))/.55;if(w>0){scene(0);const R=1180*ss(0,1,w);g2.save();g2.beginPath();g2.arc(540,880,R,0,7);g2.clip();copy();g2.restore();if(w<1){g2.lineWidth=34;g2.strokeStyle='#ffd93a';g2.beginPath();g2.arc(540,880,R,0,7);g2.stroke();g2.lineWidth=12;g2.strokeStyle='#fff';g2.beginPath();g2.arc(540,880,R+20,0,7);g2.stroke()}}
 return out.toDataURL('image/jpeg',.96).split(',')[1]};
window.lineup=async()=>{};window.ready=true;
