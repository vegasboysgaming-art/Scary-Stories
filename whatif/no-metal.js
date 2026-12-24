const cv=document.getElementById('k'),c=cv.getContext('2d');
/* ---------- the city: opening, the metal coming back, and the last shot ---------- */
const TW=(()=>{const r=R(21),a=[];for(let l=0;l<3;l++){let x=-40;while(x<W+40){const w=70+r()*80+l*22,h=[330,470,360][l]*(.55+r()*.75);a.push({l,x,w,h,s:r()*1e4|0,cr:r()<.3});x+=w+[4,16,34][l]+r()*18}}return a})();
const BY=1010; // skyline base (waterline)
const windows=(c,b,col,lit,pow)=>{const r=R(b.s),n=Math.floor(b.w/17),m=Math.floor(b.h/24);for(let j=1;j<m;j++)for(let i=0;i<n;i++){const v=r();const on=v<lit&&pow>r();c.fillStyle=on?(v<lit*.7?'#ffd48a':'#ffeccb'):col;c.fillRect(b.x+8+i*17,BY-b.h+j*24,9,13)}};
function plane(c,x,y,s,g){c.save();c.translate(x,y);c.scale(s,s);
  const body=()=>{c.beginPath();c.moveTo(-300,-6);c.quadraticCurveTo(-250,-34,-120,-38);c.lineTo(230,-38);c.quadraticCurveTo(312,-32,330,0);c.quadraticCurveTo(300,30,220,34);c.lineTo(-120,30);c.quadraticCurveTo(-240,18,-300,-6);c.closePath()};
  const tail=()=>{c.beginPath();c.moveTo(-296,-10);c.lineTo(-338,-126);c.lineTo(-292,-126);c.lineTo(-205,-32);c.closePath()};
  const wing=()=>{c.beginPath();c.moveTo(60,8);c.lineTo(-96,118);c.lineTo(-142,118);c.lineTo(-52,8);c.closePath()};
  const eng=()=>{c.beginPath();c.roundRect(-40,48,84,34,15);c.closePath()};
  if(g){for(const f of[body,tail,wing,eng]){f();c.lineWidth=2.6/s*Math.min(1,s+.25);c.setLineDash([13/s*.8,8/s*.8]);c.stroke()}}
  else{c.fillStyle='#8b98ab';eng();c.fill();c.fillStyle='#2f5f9e';tail();c.fill();body();c.fillStyle=lin(c,0,-38,0,34,[0,'#fdfdfc'],[.55,'#dfe4ea'],[1,'#8f9caf']);c.fill();c.fillStyle='#2f5f9e';c.fillRect(-255,3,560,5);
    c.fillStyle='#2b3850';for(let i=-190;i<240;i+=19)c.fillRect(i,-19,9,13);c.beginPath();c.moveTo(276,-24);c.lineTo(300,-16);c.lineTo(306,-7);c.lineTo(274,-8);c.fill();
    wing();c.fillStyle=lin(c,60,8,-140,118,[0,'#c4ccd7'],[1,'#77849a']);c.fill()}
  c.restore()}
const DK=1290; // bridge deck
const cab=x=>{const u=x<250?(250-x)/420:x>830?(x-830)/420:Math.abs(x-540)/290;return x<250||x>830?lerp(870,DK-20,clamp(u)):lerp(DK-60,870,u*u)};
function bridgePath(c){for(const X of[250,830]){c.rect(X-26,840,13,DK+150-840);c.rect(X+13,840,13,DK+150-840);for(const y of[870,980,1090,1200])c.rect(X-26,y,52,12)}c.rect(-60,DK,1200,20)}
function bridgeLines(c){c.beginPath();for(let x=-60;x<=W+60;x+=10)x==-60?c.moveTo(x,cab(x)):c.lineTo(x,cab(x));c.stroke();c.beginPath();for(let x=-50;x<W+60;x+=29){c.moveTo(x,cab(x));c.lineTo(x,DK)}c.stroke()}
const CARS=(()=>{const r=R(4),a=[];for(let i=0;i<13;i++)a.push({x:i*92+r()*30,c:['#c94f3b','#dfe3e6','#3e6fa8','#e0a93c','#39424f','#7f9a6a'][r()*6|0],v:36+r()*6});return a})();
const carX=(k,t)=>((k.x+k.v*t)%1240)-80;
function carPath(c,x,y,z){c.beginPath();c.moveTo(x-30*z,y);c.lineTo(x-30*z,y-10*z);c.lineTo(x-19*z,y-12*z);c.lineTo(x-11*z,y-23*z);c.lineTo(x+9*z,y-23*z);c.lineTo(x+19*z,y-12*z);c.lineTo(x+31*z,y-9*z);c.lineTo(x+31*z,y);c.closePath()}
function city(t,o={}){ // o: vanish, back, ruins, night
  const v=o.vanish??null,b=o.back??null,gone=v!=null&&t>v&&!(b!=null&&t>b); let pow=v==null?1:clamp(1-(t-v)*9);if(b!=null&&t>b){const q=t-b;pow=q<1.5?(Math.sin(q*31)+Math.sin(q*17)>.25?.8:.08):1}if(o.ruins)pow*=.35;
  const n=o.night??0;
  sky(c,[0,n?'#0d1230':'#1b2350'],[.22,n?'#2a2450':'#5a3a6c'],[.4,n?'#6b3450':'#d9684f'],[.53,n?'#b5523c':'#ffb65c'],[1,'#ffb65c']);
  halo(c,700,BY-60,620,n?'rgba(255,120,60,.32)':'rgba(255,190,100,.6)');c.fillStyle=n?'#ff9a5e':'#fff0c4';c.beginPath();c.arc(700,BY-60+n*40,64,0,TAU);c.fill();
  const r=R(3);for(let i=0;i<13;i++){const y=280+r()*470,x=r()*1300-100+t*5;c.save();c.translate(x,y);c.scale(2.6,.42);smoke(c,0,0,70+r()*70,i%2?'#ffb08a':'#b56a80',.55);c.restore()}
  const col=['#8d4a5c','#54365a','#2c2547'],win=['#a0586a','#6b4569','#3a315a'];
  for(const k of TW){const x=k.x,y=BY-k.h;
    if(o.ruins){const skel=()=>{c.strokeStyle=['#9c5464','#4c3154','#1c1734'][k.l];c.lineWidth=3+k.l;c.beginPath();for(let q=0;q<=3;q++){c.moveTo(x+q*k.w/3,BY);c.lineTo(x+q*k.w/3,y)}for(let z=y;z<BY;z+=38){c.moveTo(x,z);c.lineTo(x+k.w,z)}c.stroke();c.lineWidth=1.5;c.beginPath();for(let z=y,i=0;z<BY-38;z+=38,i++){c.moveTo(x+(i%2?0:k.w),z);c.lineTo(x+(i%2?k.w:0),z+38)}c.stroke()};
      const p=b==null?1:ramp(t,b+k.x/W*.25,b+.5+k.x/W*.25);if(p>0){c.save();c.globalAlpha=p;skel();c.restore()}
      if(p<1){c.save();c.globalAlpha=.4*(1-p);c.strokeStyle=AMBER;c.setLineDash([8,6]);c.lineWidth=1.6;c.strokeRect(x,y,k.w,k.h);c.restore()}}
    else{c.fillStyle=lin(c,x,0,x+k.w,0,[0,col[k.l]],[1,n?col[k.l]:['#c26b62','#82506a','#43345c'][k.l]]);c.fillRect(x,y,k.w,k.h);if(k.cr)c.fillRect(x+k.w*.25,y-28,k.w*.5,28);windows(c,k,win[k.l],.33,pow)}}
  if(o.ruins){const q=R(8);for(let i=0;i<46;i++){const x=q()*1180-50,y=BY-q()*95+20,z=70+q()*130;smoke(c,x+Math.sin(t*.3+i)*20,y,z,i%3?'#7a4a5a':'#c98068',.8,i+t*.05)}
    c.fillStyle='#2a2140';c.beginPath();c.moveTo(-20,BY+4);for(let x=-20;x<=W+20;x+=24)c.lineTo(x,BY-16-q()*52);c.lineTo(W+20,BY+4);c.fill()}
  // water
  c.fillStyle=lin(c,0,BY,0,H,[0,n?'#8a4348':'#e08a5a'],[.25,n?'#4a2c4c':'#8a4c68'],[1,'#141633']);c.fillRect(0,BY,W,H-BY);
  c.save();c.globalCompositeOperation='lighter';const w=R(31);for(let i=0;i<230;i++){const d=w()**1.7,y=BY+6+d*900,z=(14+w()*60)*(1+d*2),sp=w();const x=(i%2?700+(w()-.5)*(160+d*520):w()*W)+Math.sin(t*(.6+sp)+i)*(8+18*d);c.globalAlpha=(i%2?.34:.12)*(.6+.4*Math.sin(t*2+i*3))*(1-d*.5);c.fillStyle='#ffc07a';c.fillRect(x-z/2,y,z,2+d*4)}c.restore();
  // plane
  const px=o.px??(180+t*62),py=o.py??(470-t*4);metal(c,t,v,[px-120,py-50,px+120,py+45],k=>plane(k,px,py,.36,0),k=>{plane(k,px,py,.36,1)},{back:b});
  if(o.noBridge)return;
  // bridge + cars
  const solid=k=>{k.fillStyle='#b8412f';k.beginPath();bridgePath(k);k.fill();k.fillStyle='rgba(30,8,30,.35)';for(const X of[250,830]){k.fillRect(X-15,840,3,DK+150-840);k.fillRect(X+23,840,3,DK+150-840)}k.strokeStyle='#d8573c';k.lineWidth=6;k.save();bridgeLinesMain(k);k.restore();k.fillStyle='#5b2430';k.fillRect(-60,DK+13,1200,7);
     for(const a of CARS){const x=carX(a,Math.min(t,v??t));carPath(k,x,DK-3,1);k.fillStyle=a.c;k.fill();k.fillStyle='#22304a';k.fillRect(x-9,DK-22,8,8);k.fillRect(x+2,DK-22,8,8);k.fillStyle='#14121c';for(const q of[-17,17]){k.beginPath();k.arc(x+q,DK-3,6,0,TAU);k.fill()}k.fillStyle='#fff2b8';k.fillRect(x+27,DK-11,5,4)}};
  metal(c,t,v,[-20,840,W+20,DK+100],solid,k=>{k.beginPath();bridgePath(k);k.stroke();k.lineWidth=1.8;bridgeLines(k);for(const a of CARS){carPath(k,carX(a,v),DK-3,1);k.stroke()}},{back:b});
  for(const X of[250,830]){c.fillStyle='#4a3a55';c.fillRect(X-58,DK+130,116,46);c.fillStyle='#6b5570';c.fillRect(X-58,DK+130,116,8)}
  if(gone&&!o.ruins){const q=t-v;for(let i=0;i<CARS.length;i++){const a=CARS[i],x=carX(a,v)+a.v*q,y=DK-14+230*q*q*.55;const hit=BY+390+i%4*18;if(y<hit)person(c,x,y,21,{th:[.1+Math.sin(q*5+i)*.4,.3],sh:[1.4,1.1],ar:[-.6+Math.sin(q*9+i)*.7,-1],fo:[-1.2,-1.6],lean:-1.6+q*.25*(i%2?1:-1)},CAST[i%6]);else{const s=q-Math.sqrt((hit-DK+14)/126.5);c.strokeStyle='#ffe3bd';c.lineWidth=3;c.globalAlpha=clamp(1-s);c.beginPath();c.ellipse(x,hit,14+s*60,4+s*14,0,0,TAU);c.stroke();c.beginPath();for(const d of[-1,0,1]){c.moveTo(x+d*8,hit);c.lineTo(x+d*(10+s*20),hit-34*Math.sin(clamp(s*2)*Math.PI))}c.stroke();c.globalAlpha=1}}}
}
function bridgeLinesMain(k){k.beginPath();for(let x=-60;x<=W+60;x+=10)x==-60?k.moveTo(x,cab(x)):k.lineTo(x,cab(x));k.stroke();k.lineWidth=2;k.beginPath();for(let x=-50;x<W+60;x+=29){k.moveTo(x,cab(x));k.lineTo(x,DK)}k.stroke()}

function hook(t,s){const v=s.c.vanish,z=1.02+t*.02+.05*out(ramp(t,v,v+.6));c.save();c.translate(540,1000);c.scale(z,z);c.translate(-540,-1000);if(t>v)shake(c,t,7*Math.exp(-(t-v)*3));city(t,{vanish:v});c.restore();flash(c,t,v,.7)}

/* ---------- second one: the plane ---------- */
function planeS(t,s){const v=s.c.vanish,q=Math.max(0,t-v),sl=q<1.7?q*.12:.2+(q-1.7),fall=sl>0?sl*sl*60+sl*20:0; // held for a beat, then dropping
  sky(c,[0,'#1c58a8'],[.45,'#6aaee0'],[.8,'#d8ecf2'],[1,'#f7e7cf']);halo(c,150,600,460,'rgba(255,244,214,.6)');c.fillStyle='#fffdf2';c.beginPath();c.arc(150,600,50,0,TAU);c.fill();
  // far cloud deck rises towards us
  const r=R(12);for(let i=0;i<60;i++){const d=i/60,y=1500+d*520-fall*.10*(.5+d)+r()*60,z=110+d*200;smoke(c,((r()*1500-t*(20+d*60))%1500+1500)%1500-200,y,z,i%4?'#ffffff':'#c9dcec',.95,i)}
  c.save();if(q>0)shake(c,t,3*Math.exp(-q*2)+Math.min(5,sl*1.2));
  const py=930+Math.sin(t*1.6)*6;
  // the ghost of the aircraft stays level while everyone else leaves it
  const gy=py-Math.min(fall*.55,2000);
  c.save();if(q>.45){c.translate(0,gy-py)}metal(c,t,v,[-40,py-240,1120,py+260],k=>plane(k,540,py,1.62,0),k=>plane(k,540,py,1.62,1));c.restore();
  if(t>v+.02){const g=R(6);for(let i=0;i<13;i++){const lag=g(),row=i,x0=126+row*66,a=g()*6;const f=out(ramp(sl,.2,3)),dy=(Math.sin(i*2.4)*230+(i%3-1)*170)*f,dx=(x0-540)*.12*f+Math.sin(sl*1.3+i)*26*f;const fl=clamp((sl-.2)*1.4),k=t*7+i*1.7,big=lerp(62,88+(i%3)*22,f);
      const x=x0+dx,y=lerp(py-4,1000,f*.6)+dy-(sl>0?Math.sin(t*2+i)*8*f:0);const rot=(Math.sin(t*(.7+lag*.5)+i*1.9)*.75+(i%2?.35:-.35))*f;
      c.save();c.translate(x,y);c.rotate(rot);person(c,0,0,big,{th:[.05-fl*(.35+.3*Math.sin(k*.6)),.1+fl*.5*Math.sin(k*.5+2)],sh:[lerp(1.5,.8+.5*Math.sin(k*.7),fl),lerp(1.5,1.2+.5*Math.cos(k*.6),fl)],ar:[lerp(.8,-1.1+.6*Math.sin(k),fl),lerp(.8,-1.9+.6*Math.cos(k*.9),fl)],fo:[lerp(.1,-1.3+.6*Math.sin(k+1),fl),lerp(.1,-2+.5*Math.cos(k),fl)]},CAST[i%6]);c.restore()}
    // loose things: cups, books, pillows, bags
    for(let i=0;i<15;i++){const f=out(ramp(sl,0,2.6)),x=120+g()*840+(g()-.5)*300*f,y=py+20+(g()-.5)*1050*f-20*sl,z=16+g()*16;c.save();c.translate(x,y);c.rotate(t*(g()-.5)*5+i);c.fillStyle=['#f4efe4','#b8433a','#e9e4f0','#3c6b5a','#8a6242'][i%5];if(i%5==0){c.beginPath();c.moveTo(-z*.4,-z*.6);c.lineTo(z*.4,-z*.6);c.lineTo(z*.28,z*.6);c.lineTo(-z*.28,z*.6);c.fill()}else{c.beginPath();c.roundRect(-z*.8,-z*.55,z*1.6,z*1.1,i%5==2?10:3);c.fill();c.fillStyle='rgba(0,0,0,.18)';c.fillRect(-z*.8,z*.25,z*1.6,z*.2)}c.restore()}
    // wind
    if(sl>.3){c.save();c.globalCompositeOperation='lighter';c.strokeStyle='#fff';c.lineWidth=3;for(let i=0;i<34;i++){const x=g()*W,sp=1500+g()*1500,y=H+200-((g()*2400+sl*sp)%2400);c.globalAlpha=.10+.22*g()*clamp(sl);c.beginPath();c.moveTo(x,y);c.lineTo(x,y+140+g()*160);c.stroke()}
      c.restore();for(let i=0;i<5;i++){const y=2300-((i*560+sl*900)%2900);smoke(c,(i*397)%1000+40,y,330,'#ffffff',.5*clamp(sl),i)}}}
  c.restore();flash(c,t,v,.6);
  const m=ramp(t,s.c.fall,s.c.fall+1.8);if(t>s.c.fall-.1){const a=ramp(t,s.c.fall-.1,s.c.fall+.2);c.save();c.globalAlpha=a;c.font='800 150px BC';c.textAlign='right';c.fillStyle='#fff';c.shadowColor='rgba(10,30,70,.65)';c.shadowBlur=26;c.fillText(Math.round(122*out(m))+' m',1000,560);c.font='600 52px BC';c.fillText('fallen',1000,615);c.restore()}
}

/* ---------- second two: the road ---------- */
const LN=[{y:1010,z:1.05,v:330},{y:1175,z:1.5,v:460},{y:1390,z:2.1,v:640}];
function carBig(c,x,y,z,col,g,kind){c.save();c.translate(x,y);c.scale(z,z);const van=kind;
  const b=()=>{c.beginPath();if(van){c.moveTo(-150,-28);c.lineTo(-150,-150);c.quadraticCurveTo(-148,-164,-130,-164);c.lineTo(52,-164);c.quadraticCurveTo(76,-160,104,-104);c.lineTo(146,-88);c.lineTo(152,-28)}else{c.moveTo(-150,-30);c.lineTo(-152,-82);c.quadraticCurveTo(-120,-94,-104,-96);c.quadraticCurveTo(-70,-142,-40,-144);c.lineTo(24,-144);c.quadraticCurveTo(50,-140,82,-96);c.quadraticCurveTo(142,-88,152,-70);c.lineTo(154,-30)}c.closePath()};
  if(g){c.lineWidth=2.4/z*1.2;c.setLineDash([12/z,8/z]);b();c.stroke();c.beginPath();c.moveTo(-10,-140);c.lineTo(-10,-40);c.stroke()}
  else{b();c.fillStyle=lin(c,0,-160,0,-28,[0,'#fff0d8'],[.18,col],[.8,col],[1,'#16121c']);c.fill();c.fillStyle='#263248';c.beginPath();if(van){c.roundRect(-10,-150,56,46,5);c.roundRect(-136,-150,112,46,5)}else{c.moveTo(-88,-98);c.lineTo(-42,-134);c.lineTo(-16,-134);c.lineTo(-16,-98);c.closePath();c.moveTo(-4,-98);c.lineTo(-4,-134);c.lineTo(22,-134);c.lineTo(62,-98);c.closePath()}c.fill();c.fillStyle='#fff3c0';c.fillRect(142,-76,10,14);c.fillStyle='#ff4a3a';c.fillRect(-152,-76,8,16)}
  c.restore()}
function tyre(c,x,y,z,a){c.save();c.translate(x,y);c.scale(z,z);c.rotate(a);c.strokeStyle='#17151d';c.lineWidth=13;c.beginPath();c.arc(0,0,21,0,TAU);c.stroke();c.strokeStyle='#3b3745';c.lineWidth=2;for(let i=0;i<8;i++){c.beginPath();c.moveTo(...pol(0,0,i*TAU/8,23));c.lineTo(...pol(0,0,i*TAU/8,27));c.stroke()}c.restore()}
function road(t,s){const v=s.c.vanish,q=Math.max(0,t-v);sky(c,[0,'#3c2a5e'],[.24,'#b5476a'],[.42,'#ff8a5a'],[.5,'#ffd08a'],[1,'#ffd08a']);halo(c,820,880,560,'rgba(255,220,150,.65)');c.fillStyle='#fff4d6';c.beginPath();c.arc(820,850,74,0,TAU);c.fill();
  c.save();shake(c,t,1.4+7*Math.exp(-q*3)*(q>0));
  const cam=t*560;
  for(const[a,y,h,k,sp]of[[1,800,70,'#c25a66',.05],[2,850,60,'#8a3f5e',.12]]){c.fillStyle=k;c.beginPath();c.moveTo(-50,980);for(let x=-50;x<=W+50;x+=20){const X=x+cam*sp;c.lineTo(x,y+Math.sin(X*.006*a+a)*h+Math.sin(X*.017)*h*.3)}c.lineTo(W+50,980);c.fill()}
  c.fillStyle='#5a2f4e';c.fillRect(-50,900,W+100,60);const r=R(6);for(let i=0;i<22;i++){const x=((i*110+r()*60-cam*.5)%2420+2420)%2420-200,h=60+r()*90;c.fillStyle='#48264a';c.beginPath();c.moveTo(x-32,925);c.lineTo(x,925-h);c.lineTo(x+32,925);c.fill()}
  c.fillStyle=lin(c,0,930,0,1500,[0,'#6b4a5e'],[1,'#2d2538']);c.fillRect(-50,930,W+100,700);
  c.fillStyle='#ffe7bd';for(const[y,h]of[[938,5],[1460,16]]){c.globalAlpha=.8;c.fillRect(-50,y,W+100,h)}for(const[y,h,l,g]of[[1050,7,110,190],[1220,11,170,280]]){for(let x=-(cam*(y>1100?1.25:.9)%(l+g));x<W+50;x+=l+g)c.fillRect(x,y,l,h)}c.globalAlpha=1;
  c.fillStyle=lin(c,0,1476,0,H,[0,'#54344c'],[1,'#1b1428']);c.fillRect(-50,1476,W+100,500);for(let i=0;i<40;i++){const x=((r()*1600-cam*1.8)%1600+1600)%1600-200,y=1520+r()*360;c.fillStyle='rgba(255,180,130,.10)';c.fillRect(x,y,120+r()*140,4+r()*6)}
  const SET=[[0,150,'#3e6fa8',0],[0,640,'#dfe3e6',1],[1,360,'#e0a93c',0],[1,930,'#c94f3b',0],[2,250,'#c94f3b',1],[2,850,'#3f8f88',0]];
  SET.forEach(([l,x0,col,kind],i)=>{const{y,z}=LN[l],x=x0+Math.sin(t*.9+i*2)*22*z,sx=x-20*z*0,drop=Math.min(1,q*q*7),b=q>0?Math.abs(Math.sin(q*7+i))*Math.exp(-q*.9):0;
    c.fillStyle='rgba(20,8,30,.42)';c.beginPath();c.ellipse(x,y+2,(q>0?70:160)*z,11*z,0,0,TAU);c.fill();
    if(q>0){ // driver: sitting on nothing, then on the road
      const py=lerp(y-66*z,y-13*z,drop)-b*16*z,w=Math.sin(t*22+i)*.05,pan=ramp(q,.5,1.2);
      if(drop>=1){for(let k=0;k<9;k++){const a=(t*2.2+k/9+i*.13)%1;smoke(c,x-20*z-a*250*z,y-4*z-a*34*z,(16+a*44)*z,'#e8b9a0',.55*(1-a),k)}}
      person(c,x+4*z,py,62*z,{th:[-.12+w,-.02-w],sh:[lerp(.7,.18,drop)+w,lerp(.9,.3,drop)],ar:[lerp(.35,-.5+.5*Math.sin(t*9+i),pan),lerp(.3,-1.2+.4*Math.sin(t*8+i*2),pan)],fo:[lerp(-.35,-1+.6*Math.sin(t*10+i),pan),lerp(-.3,-1.7,pan)],lean:-1.78+w-.12*drop},CAST[(i*5+1)%6])}
    const wh=q>0;metal(c,t,v,[x-150*z,y-150*z,x+150*z,y-10*z],k=>carBig(k,x,y,z,col,0,kind),k=>carBig(k,x,y,z,col,1,kind),{ghostA:.8,dur:.3});
    for(const o of[-92,92]){const sp=(o<0?-1:1)*(.6+i*.13),bx=x+o*z+q*q*sp*46*z,by=y-24*z-(wh?Math.abs(Math.sin(q*(5+i*.4)+(o>0)))*30*z*Math.exp(-q*.5)*Math.min(1,q*4):0);tyre(c,bx,by,z,t*18);if(!wh){c.fillStyle='#b9bec9';c.beginPath();c.arc(bx,by,12*z,0,TAU);c.fill();c.fillStyle='#6b7180';for(let k=0;k<5;k++){c.beginPath();c.arc(...pol(bx,by,t*18+k*TAU/5,7*z),2.4*z,0,TAU);c.fill()}}}
  });
  c.globalCompositeOperation='lighter';c.fillStyle='#ffd9a8';const g=R(2);for(let i=0;i<26;i++){const x=W+300-((g()*1900+t*(1900+g()*1200))%1900);c.globalAlpha=.10+.12*g();c.fillRect(x,960+g()*620,160+g()*220,2+g()*3)}
  c.restore();flash(c,t,v,.5)}

/* ---------- second three: the skyscraper ---------- */
const FL=30,FH=32;
function tower(t,s){const v=s.c.vanish,f0=s.c.fall-.1,q=Math.max(0,t-f0),G=1510;sky(c,[0,'#33485e'],[.45,'#8aa0a4'],[.8,'#e6cfa6'],[1,'#d9b98c']);halo(c,240,900,700,'rgba(255,226,170,.5)');
  c.save();shake(c,t,q>0?Math.min(13,q*9)*Math.max(.35,1-q*.18):0);const z=1.0+.05*ramp(t,0,s.d);c.translate(540,1200);c.scale(z,z);c.translate(-540,-1200);
  const bt=(X,w,n,fh,col,win,delay,det)=>{const Q=Math.max(0,q-delay),tp=G-n*fh;
    for(let i=0;i<n;i++){const y0=G-(i+1)*fh,stack=G-(i+1)*fh*.13,y=Math.min(stack,y0+300*Q*Q*(.75+.25*i/n)),r=R(i*31+X),sq=y>=stack-1,h=sq?fh*.3:fh,jx=Q>0?(r()-.5)*Math.min(1,Q)*(det?90:40):0,ro=Q>0?(r()-.5)*Math.min(1,Q)*.09:0;
      c.save();c.translate(X+jx,y);c.rotate(ro);if(!sq){c.fillStyle=win;c.fillRect(-w/2+4,8,w-8,h-8);if(det){for(let k=0;k<11;k++){const u=r();c.fillStyle=t<v&&u<.35?'#ffdf9c':u<.6?'#5c7d92':'#7f9fae';if(Q>0&&u>.5)continue;c.fillRect(-w/2+9+k*(w-18)/11,11,(w-18)/11-5,h-14)}if(Q<=0||i%2)person(c,-w/2+40+r()*(w-90),h-15,12,{th:[1.5,1.6],sh:[1.6,1.6],ar:[Q>0?-1:1.3,Q>0?-1.8:1.7],fo:[Q>0?-1.4:1.2,Q>0?-1.7:1.5]},CAST[i%6])}}
      c.fillStyle=col;c.fillRect(-w/2-5,0,w+10,det?9:6);if(det){c.fillStyle='rgba(255,240,210,.5)';c.fillRect(-w/2-5,0,w+10,2)}c.restore()}
    return tp};
  bt(115,190,19,36,'#8f9b9c','#647a86',.55,0);bt(965,200,23,36,'#8a9698','#5e7480',.35,0);bt(300,130,14,34,'#9aa5a4','#73878f',.8,0);
  bt(560,400,FL,FH,'#d6d0c2','#4a6577',0,1);
  // the steel inside: seen as an x-ray the moment it goes
  const X0=360,X1=760,Y0=G-FL*FH,xr=ramp(t,v-1.6,v-.7);
  const fr=k=>{k.beginPath();for(let i=0;i<=4;i++){const x=lerp(X0,X1,i/4);k.moveTo(x,G);k.lineTo(x,Y0)}for(let i=0;i<=FL;i+=2){k.moveTo(X0,G-i*FH);k.lineTo(X1,G-i*FH)}for(let i=0;i<FL;i+=4){k.moveTo(lerp(X0,X1,.25),G-i*FH);k.lineTo(lerp(X0,X1,.75),G-Math.min(FL,i+4)*FH);k.moveTo(lerp(X0,X1,.75),G-i*FH);k.lineTo(lerp(X0,X1,.25),G-Math.min(FL,i+4)*FH)}k.stroke()};
  c.save();metal(c,t,v,[X0,Y0,X1,G],k=>{k.save();k.globalAlpha=xr;k.strokeStyle='#eaf6ff';k.lineWidth=7;k.shadowColor='#9fdcff';k.shadowBlur=18;fr(k);k.restore()},k=>{k.lineWidth=3.4;fr(k)},{ghostA:.95});c.restore();
  // crane
  const cr=k=>{k.beginPath();k.moveTo(600,Y0);k.lineTo(600,Y0-120);k.lineTo(360,Y0-105);k.moveTo(600,Y0-120);k.lineTo(690,Y0-108);k.moveTo(600,Y0-150);k.lineTo(400,Y0-107);k.moveTo(600,Y0-150);k.lineTo(690,Y0-108);k.moveTo(600,Y0-150);k.lineTo(600,Y0-120);k.moveTo(420,Y0-105);k.lineTo(420,Y0-40);k.stroke()};
  metal(c,t,v,[360,Y0-150,700,Y0],k=>{k.strokeStyle='#d98a2b';k.lineWidth=7;cr(k)},cr);
  // ground, glass, dust
  c.fillStyle='#4b4340';c.fillRect(-100,G,W+200,600);c.fillStyle='#5e544e';c.fillRect(-100,G,W+200,12);
  if(q>0){const r=R(44);c.save();c.globalCompositeOperation='lighter';for(let i=0;i<220;i++){const sd=r()<.5?-1:1,y0=Y0+r()*(G-Y0),d=r()*.7,Q=q-d,sx=60+r()*330,x=560+sd*200+sd*sx*Q,y=y0-40*Q+330*Q*Q;const u=r();if(Q<0||y>G)continue;c.globalAlpha=.35+.65*Math.abs(Math.sin(t*9+i));c.fillStyle='#d8f2ff';c.beginPath();c.moveTo(x,y);c.lineTo(x+7+u*9,y+4);c.lineTo(x+3,y+12+u*8);c.fill()}c.restore();
    for(let i=0;i<130;i++){const d=r()*1.1,Q=q-.35-d,a=r(),sd=r()-.5,cs=r();if(Q<0){r();continue}const g=out(clamp(Q/3)),x=560+sd*500+sd*1500*g,y=G-10-a*620*g*(1-Math.abs(sd)*.9),z=70+g*330*(.5+a*.6);smoke(c,x,y,z,cs<.35?'#b9a58c':cs<.7?'#8f8071':'#d8c4a2',clamp(Q*2.4)*.9,i+Q*.2)}
    const fog=clamp((q-1.4)/1.6);c.fillStyle=`rgba(176,154,126,${fog*.55})`;c.fillRect(-100,-100,W+200,H+200)}
  c.restore();flash(c,t,v,.45)}

/* ---------- second four: blood ---------- */
const VES=(()=>{const r=R(15),a=[],hx=560,hy=1010;const go=(x,y,ang,len,w,tx,d)=>{const pts=[[x,y]];let A=ang;const n=9;for(let i=0;i<n;i++){A+=(r()-.5)*.32+(tx-A)*.12;x+=Math.cos(A)*len/n;y+=Math.sin(A)*len/n;pts.push([x,y])}a.push({pts,w,d});if(w>2.2){const k=w>7?3:2;for(let i=0;i<k;i++){const m=pts[3+Math.floor(r()*6)];go(m[0],m[1],A+(i%2?1:-1)*(.35+r()*.6),len*(.5+r()*.2),w*.55,A+(i%2?1:-1)*.4,d+1)}}};
  const P=Math.PI;go(hx,hy-20,-P/2-.05,270,15,-P/2,0);go(hx-24,hy-250,-P/2-.1,250,9,-P/2,1);go(hx-60,hy-260,-P/2+.05,220,8,-P/2-.1,1);go(hx-10,hy-190,P-.05,260,11,P-.25,0);go(hx+4,hy-190,.02,190,11,.25,0);go(300,820,P/2+.2,560,10,P/2+.06,0);go(772,820,P/2-.2,560,10,P/2-.06,0);go(hx-10,hy+40,P/2+.12,560,15,P/2+.02,0);go(hx-40,hy+260,P/2+.5,330,8,P/2+.1,1);go(hx+10,hy+260,P/2-.5,330,8,P/2,1);go(hx-60,hy-60,P-.5,190,7,P+.1,1);go(hx+40,hy-40,.4,170,7,-.2,1);return a})();
function bodyPath(c){c.beginPath();c.moveTo(540,290);c.bezierCurveTo(430,290,408,390,418,470);c.bezierCurveTo(424,540,452,590,474,612);c.lineTo(470,690);c.bezierCurveTo(440,740,290,740,225,800);c.bezierCurveTo(170,860,170,980,150,1130);c.bezierCurveTo(130,1290,110,1420,96,1600);c.lineTo(204,1610);c.bezierCurveTo(232,1440,262,1290,288,1130);c.bezierCurveTo(306,1290,300,1450,296,1960);c.lineTo(784,1960);c.bezierCurveTo(780,1450,774,1290,792,1130);c.bezierCurveTo(818,1290,848,1440,876,1610);c.lineTo(984,1600);c.bezierCurveTo(970,1420,950,1290,930,1130);c.bezierCurveTo(910,980,910,860,855,800);c.bezierCurveTo(790,740,640,740,610,690);c.lineTo(606,612);c.bezierCurveTo(628,590,656,540,662,470);c.bezierCurveTo(672,390,650,290,540,290);c.closePath()}
const mix=(a,b,p)=>`rgb(${a.map((x,i)=>Math.round(lerp(x,b[i],p))).join()})`;
function body(t,s){const D=s.c.drain,dr=ease(ramp(t,D,D+2.2)),bl=ramp(t,s.c.black-.5,s.c.black+1.1),rec=ramp(t,s.d-2.2,s.d-1);c.fillStyle='#07060d';c.fillRect(0,0,W,H);halo(c,540,950,900,mix([80,14,30],[28,36,56],dr));
  const per=t<D?.85:1.35,ph=((t<D?t-.2:t-D)%per+per)%per,beat=Math.exp(-ph*9)+.6*Math.exp(-Math.abs(ph-.2)*18);
  c.save();const z=1+.04*ramp(t,0,s.d)+beat*.004;c.translate(540,1105);c.scale(z,z);c.translate(-540,-960);
  bodyPath(c);c.fillStyle=lin(c,0,280,0,1700,[0,mix([72,24,44],[34,42,60],dr)],[1,mix([32,12,30],[16,20,34],dr)]);c.fill();c.save();bodyPath(c);c.clip();
  c.globalCompositeOperation='lighter';for(const k of VES){c.lineCap='round';for(const[m,a]of[[3.4,.14],[1,.85]]){c.globalAlpha=a*(k.d?.85:1);c.strokeStyle=mix([255,52,52],[74,92,122],dr);c.lineWidth=k.w*m*(1+beat*.18);c.beginPath();k.pts.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.stroke()}
    if(k.w>4){for(let i=0;i<5;i++){const u=((i/5+t*(.5-.3*dr)+k.w*.13)%1)*(k.pts.length-1),j=u|0,p=k.pts[j],n=k.pts[Math.min(j+1,k.pts.length-1)];c.globalAlpha=.95;c.fillStyle=mix([255,206,190],[120,140,170],dr);c.beginPath();c.arc(lerp(p[0],n[0],u-j),lerp(p[1],n[1],u-j),k.w*.32,0,TAU);c.fill()}}}
  c.restore();
  bodyPath(c);c.strokeStyle=mix([255,130,120],[120,150,190],dr);c.globalAlpha=.55;c.lineWidth=3;c.stroke();c.globalAlpha=1;
  // heart
  c.save();c.translate(566,1010);const hs=1+beat*.13;c.scale(hs,hs);c.rotate(.18);halo(c,0,0,210,mix([255,60,50],[50,66,96],dr),.75);c.fillStyle=lin(c,-60,-70,50,90,[0,mix([255,110,96],[116,130,156],dr)],[1,mix([150,14,34],[48,56,80],dr)]);c.beginPath();c.moveTo(-6,96);c.bezierCurveTo(-92,36,-98,-44,-46,-66);c.bezierCurveTo(-18,-76,-2,-58,2,-46);c.bezierCurveTo(18,-76,68,-78,78,-32);c.bezierCurveTo(86,20,40,62,-6,96);c.fill();limb(c,[[-14,-56],[-18,-96]],22,mix([214,54,56],[84,98,126],dr));limb(c,[[22,-56],[34,-90]],18,mix([120,60,120],[74,84,112],dr));c.restore();
  // iron: lifted out of the vessels, gathering into one nail
  const I=s.c.iron,Nn=s.c.nail,r=R(8);const NX=540,NY=760,npos=u=>{const L=300;const k=u<.12?[-L/2-6,(u/.12-.5)*74]:u<.88?[lerp(-L/2,L/2-40,(u-.12)/.76),(r()-.5)*26]:[lerp(L/2-40,L/2+10,(u-.88)/.12),(r()-.5)*26*(1-(u-.88)/.12)];const a=-.5;return[NX+k[0]*Math.cos(a)-k[1]*Math.sin(a),NY+k[0]*Math.sin(a)+k[1]*Math.cos(a)]};
  const leave=ramp(t,D,D+.5);
  c.save();c.globalCompositeOperation='lighter';for(let i=0;i<420;i++){const k=VES[r()*VES.length|0],p=k.pts[r()*k.pts.length|0],b=npos(r()),de=r()*.8,g=ease(ramp(t,Nn-1.7+de,Nn-.5+de*.6)),on=ramp(t,I-.1+de*.4,I+.3+de*.4);let x=lerp(p[0],b[0],g)+Math.sin(g*Math.PI)*(r()-.5)*260,y=lerp(p[1],b[1],g);const e=leave*(60+r()*380),A=r()*TAU;x+=Math.cos(A)*e;y+=Math.sin(A)*e;c.globalAlpha=on*(1-leave)*(.6+.4*Math.sin(t*8+i));c.fillStyle='#ffc978';const z=3+r()*4;c.fillRect(x-z/2,y-z/2,z,z)}c.restore();
  const na=ramp(t,Nn-.35,Nn+.15)*(1-ramp(t,D-.05,D+.25));if(na>0){c.save();c.globalAlpha=na;c.translate(NX,NY);c.rotate(-.5);c.shadowColor='#ffb85c';c.shadowBlur=50;c.fillStyle=lin(c,0,-14,0,14,[0,'#f7f9fc'],[.45,'#aeb8c6'],[1,'#59637a']);c.beginPath();c.moveTo(-150,-13);c.lineTo(112,-13);c.lineTo(165,0);c.lineTo(112,13);c.lineTo(-150,13);c.fill();c.beginPath();c.roundRect(-168,-38,20,76,6);c.fill();c.restore()}
  if(t>D&&t<D+3){c.save();c.globalCompositeOperation='lighter';c.globalAlpha=.8*(1-ramp(t,D+1,D+3));c.strokeStyle=AMBER;c.setLineDash([11,8]);c.lineWidth=2.6;c.translate(NX,NY);c.rotate(-.5);c.beginPath();c.moveTo(-150,-13);c.lineTo(112,-13);c.lineTo(165,0);c.lineTo(112,13);c.lineTo(-150,13);c.closePath();c.roundRect(-168,-38,20,76,6);c.stroke();c.restore()}
  c.restore();
  const k=bl*(1-rec*.75);if(k>0){const o=lerp(1500,430,ease(k))+Math.sin(t*2.4)*24;c.fillStyle=rad(c,560,1125,o*.35,o,[0,'rgba(0,0,0,0)'],[.75,`rgba(0,0,0,${.9*k})`],[1,`rgba(0,0,0,${k})`]);c.fillRect(0,0,W,H)}
  flash(c,t,D,.25)}

/* ---------- second five, and what follows: the core ---------- */
const EX=540,EY=950,ER=490,CR=ER*.546;
const MAN=(()=>{const k=mk(1100,1100),g=k.getContext('2d'),r=R(17);g.translate(550,550);g.beginPath();g.arc(0,0,ER,0,TAU);g.clip();g.fillStyle=rad(g,0,0,CR*.9,ER,[0,'#ff9a3c'],[.12,'#e2602a'],[.5,'#a1301f'],[.86,'#5c1a1c'],[1,'#2c1218']);g.fillRect(-550,-550,1100,1100);
  for(let i=0;i<900;i++){const a=r()*TAU,d=lerp(CR,ER*.95,r()),z=12+r()*34;g.save();g.rotate(a);g.translate(d,0);g.scale(1,.55+r()*.5);g.globalAlpha=.10+r()*.13;g.fillStyle=rad(g,0,0,0,z,[0,r()<.5?'#ff8a3a':'#3a0c16'],[1,'rgba(0,0,0,0)']);g.fillRect(-z,-z,2*z,2*z);g.restore()}
  for(let i=0;i<9;i++){const a=i/9*TAU+.2;g.save();g.rotate(a);g.globalCompositeOperation='lighter';g.globalAlpha=.3;g.fillStyle=lin(g,CR,0,ER*.92,0,[0,'#ff9b3e'],[1,'rgba(255,90,30,0)']);g.beginPath();g.moveTo(CR*.95,-34);g.bezierCurveTo(CR*1.3,-10,ER*.7,-20,ER*.88,-46);g.lineTo(ER*.9,46);g.bezierCurveTo(ER*.7,16,CR*1.3,12,CR*.95,34);g.fill();g.restore()}return k})();
const CRUST=(()=>{const r=R(23),a=[];let on=0,x=0;while(x<TAU){const l=.14+r()*.5;a.push([x,Math.min(TAU,x+l),on]);on=1-on;x+=l}return a})();
function space(t){c.fillStyle='#04050c';c.fillRect(0,0,W,H);const r=R(50);for(let i=0;i<260;i++){c.globalAlpha=.25+.6*r()*(.7+.3*Math.sin(t*2+i));c.fillStyle='#dfe8ff';const z=1+r()*2.6;c.fillRect(r()*W,r()*H,z,z)}c.globalAlpha=1;halo(c,EX,EY,760,'rgba(60,130,255,.34)')}
function globe(t,o){ // o: vanish, back, inward (0..1), ring (0..1)
  const inn=o.inward||0,hole=CR*(1-.2*inn);
  c.save();c.translate(EX,EY);c.drawImage(MAN,-550,-550);
  // crust
  for(const[a,b,l]of CRUST){c.strokeStyle=l?'#5f8a4a':'#2a6fc0';c.lineWidth=l?17:12;c.beginPath();c.arc(0,0,ER+(l?1:-2),a-.004,b+.004);c.stroke();if(l){c.strokeStyle='#8fb46a';c.lineWidth=5;c.beginPath();c.arc(0,0,ER+8,a+.02,b-.02);c.stroke()}}
  c.strokeStyle='rgba(140,200,255,.55)';c.lineWidth=5;c.beginPath();c.arc(0,0,ER+15,0,TAU);c.stroke();
  c.restore();
  // the hole
  if(o.vanish!=null&&t>o.vanish){c.save();c.translate(EX,EY);const r=R(70);c.fillStyle='#010104';c.beginPath();for(let i=0;i<=90;i++){const a=i/90*TAU,j=1+(Math.sin(a*7+1)*.018+Math.sin(a*17)*.014+Math.sin(a*31+2)*.009)*clamp((t-o.vanish)*2)*(1+inn);const p=pol(0,0,a,hole*j);i?c.lineTo(...p):c.moveTo(...p)}c.fill();c.lineWidth=5;c.strokeStyle='#ffb45a';c.shadowColor='#ff7a2a';c.shadowBlur=36;c.stroke();c.shadowBlur=0;
    // rock breaking off the edge and falling in
    if(inn>0)for(let i=0;i<150;i++){const a=r()*TAU,de=r()*.75,p=clamp((inn-de)/(1-de+.001)),z=(8+r()*24)*(1-.3*p),d=hole-4-p*p*CR*.62;if(p<=0)continue;c.save();c.rotate(a);c.translate(d,0);c.rotate(p*4*(r()-.5)+i);c.fillStyle=mix([255,150,60],[110,34,26],p);c.beginPath();for(let k=0;k<6;k++)c.lineTo(...pol(0,0,k*TAU/6,z*(.65+.45*((i*7+k*13)%10)/10)));c.fill();c.restore()}
    // cracks running outwards
    if(inn>0){c.globalCompositeOperation='lighter';c.strokeStyle='#ffc070';const g=R(71);for(let i=0;i<26;i++){let a=g()*TAU,d=hole;c.globalAlpha=.8*inn;c.lineWidth=2+g()*3;c.beginPath();c.moveTo(...pol(0,0,a,d));const n=3+g()*4;for(let k=0;k<n;k++){d+=(12+g()*24)*inn;a+=(g()-.5)*.09;c.lineTo(...pol(0,0,a,d))}c.stroke()}}
    c.restore()}
  const core=k=>{k.save();k.translate(EX,EY);k.fillStyle=rad(k,0,0,0,CR,[0,'#fffdf0'],[.33,'#ffeeb0'],[.36,'#ffc84e'],[.8,'#ff9a2a'],[1,'#e8641c']);k.beginPath();k.arc(0,0,CR,0,TAU);k.fill();k.clip();const r=R(33);for(let i=0;i<46;i++){const a=r()*TAU+t*(.12+.1*r()),d=CR*(.42+r()*.5);k.strokeStyle=r()<.5?'rgba(255,240,170,.28)':'rgba(180,50,10,.22)';k.lineWidth=5+r()*12;k.beginPath();k.arc(0,0,d,a,a+.4+r()*.8);k.stroke()}k.restore()};
  if(o.core!==false)metal(c,t,o.vanish,[EX-CR,EY-CR,EX+CR,EY+CR],core,k=>{k.lineWidth=4;k.beginPath();k.arc(EX,EY,CR,0,TAU);k.stroke();k.beginPath();k.arc(EX,EY,ER*.19,0,TAU);k.stroke()},{back:o.back,ghostA:.9});
  if(o.back!=null&&t>o.back)halo(c,EX,EY,CR*1.9,'rgba(255,220,150,.9)',.5+.5*Math.exp(-(t-o.back)*2));
}
const tag=(x,y,txt,a,al='center',z=58)=>{if(a<=0)return;c.save();c.globalAlpha=a;c.font=`800 ${z}px BC`;c.textAlign=al;c.fillStyle='#fff';c.shadowColor='rgba(0,0,0,.85)';c.shadowBlur=20;c.fillText(txt,x,y);c.restore()};
function coreS(t,s){const v=s.c.vanish,m=s.c.mars,q=t-v,inn=ease(ramp(t,s.c.fall-1.2,s.d+.2))*.95;space(t);c.save();const z=lerp(.86,1.0,ease(ramp(t,0,3)))+.1*ease(ramp(t,v,s.d));c.translate(EX,EY);c.scale(z,z);c.translate(-EX,-EY);if(q>0)shake(c,t,8*Math.exp(-q*2)+inn*8);globe(t,{vanish:v,inward:inn});
  // Mars, held up against the core for size
  const p=out(ramp(t,m-.75,m-.05))*(1-ease(ramp(t,v-.75,v-.25))),mr=CR*3390/3480;if(p>0){const x=lerp(-500,EX,p);c.save();c.globalAlpha=.94;c.fillStyle=rad(c,x-90,EY-90,20,mr*1.5,[0,'#e8895a'],[.6,'#b5502f'],[1,'#5b2018']);c.beginPath();c.arc(x,EY,mr,0,TAU);c.fill();c.clip();const r=R(90);for(let i=0;i<34;i++){c.fillStyle=r()<.6?'rgba(90,30,22,.28)':'rgba(255,190,140,.16)';c.beginPath();c.ellipse(x+(r()-.5)*2*mr,EY+(r()-.5)*2*mr,20+r()*80,10+r()*28,r(),0,TAU);c.fill()}c.fillStyle='#f3e6dc';c.beginPath();c.ellipse(x,EY-mr+8,86,22,0,0,TAU);c.fill();c.restore();tag(x,EY+20,'MARS',p,'center',84)}
  tag(EX,EY+18,'IRON CORE',ramp(t,s.w('iron')-.1,s.w('iron')+.2)*(1-ramp(t,m-.7,m-.4)),'center',76);
  c.restore();flash(c,t,v,.75)}
function backS(t,s){const b=s.c.back,pl=ease(ramp(t,s.c.planes-.25,s.c.planes+.4))*(1-ease(ramp(t,s.c.skel-.3,s.c.skel+.5))),sk=ease(ramp(t,s.c.skel-.3,s.c.skel+.7)),z=1.04+pl*.9+sk*(.42+.05*(t-s.c.skel));const px=360+(t-b)*56,py=470;const fx=lerp(lerp(540,px,pl),430,sk*(1-pl)),fy=lerp(lerp(960,py,pl),790,sk*(1-pl));
  c.save();c.translate(540,lerp(960,860,Math.max(pl,sk)));c.scale(z,z);c.translate(-clamp(fx,540/z,W-540/z),-fy+0);if(t>b)shake(c,t,8*Math.exp(-(t-b)*3));city(t,{vanish:-9,back:b,ruins:1,px,py});c.restore();flash(c,t,b,.7)}
function shockS(t,s){const b=s.c.back,w=s.c.wave,q=t-b;space(t);c.save();const z=1.08-.1*ease(ramp(t,b,w+1));c.translate(EX,EY);c.scale(z,z);c.translate(-EX,-EY);shake(c,t,q>0?10*Math.exp(-q*1.4)+2:7);
  globe(t,{vanish:-9,back:b,inward:t<b+.3?1:Math.max(0,1-(t-b-.3)*1.5)});
  if(q>.15){const p=.10*out(ramp(t,b+.15,w))+.5*ramp(t,w-.2,s.d+.3),r0=CR*.96+(ER-CR)*p;c.save();c.beginPath();c.arc(EX,EY,ER-6,0,TAU);c.clip();c.globalCompositeOperation='lighter';for(let i=0;i<4;i++){const rr=r0-i*17;if(rr<CR*.9)continue;c.globalAlpha=[1,.5,.28,.14][i];c.strokeStyle=i?'#ff9a4a':'#fff4d8';c.lineWidth=[11,14,14,14][i];c.shadowColor='#ffcf7a';c.shadowBlur=i?0:44;c.beginPath();for(let k=0;k<=140;k++){const a=k/140*TAU,n=Math.sin(a*11+t*3)*3+Math.sin(a*23-t*5)*2;k?c.lineTo(...pol(EX,EY,a,rr+n)):c.moveTo(...pol(EX,EY,a,rr+n))}c.stroke()}
      c.shadowBlur=0;c.globalAlpha=.3;c.fillStyle=rad(c,EX,EY,CR*.9,r0,[0,'rgba(255,120,40,.2)'],[1,'rgba(255,210,140,.95)']);c.beginPath();c.arc(EX,EY,r0,0,TAU);c.arc(EX,EY,CR*.9,0,TAU,true);c.fill();c.restore();
    const a=ramp(t,w,w+.4);if(a>0){const y=EY-ER-46+Math.sin(t*5)*7;c.save();c.globalAlpha=a;c.fillStyle='#fff';c.beginPath();c.moveTo(EX,y+30);c.lineTo(EX-20,y);c.lineTo(EX+20,y);c.fill();c.restore();tag(EX,y-18,'YOU',a,'center',70)}}
  c.restore();flash(c,t,b,.9,3)}
function endS(t,s){c.save();const z=1.10+.012*t;c.translate(540,900);c.scale(z,z);c.translate(-540,-900);shake(c,t,ramp(t,1.5,s.d)*2.2);city(t,{vanish:-9,back:-3,ruins:1,night:.6,noBridge:1,px:-900});
  // bank, railing, one person
  c.fillStyle='#0e0c1c';c.beginPath();c.moveTo(-40,1500);c.quadraticCurveTo(540,1440,1120,1490);c.lineTo(1120,2050);c.lineTo(-40,2050);c.fill();c.strokeStyle='rgba(255,170,110,.35)';c.lineWidth=4;c.beginPath();c.moveTo(-40,1500);c.quadraticCurveTo(540,1440,1120,1490);c.stroke();
  const o='#0b0916';const x=540,y=1262;c.fillStyle=o;c.beginPath();c.arc(x,y-92,34,0,TAU);c.fill();c.beginPath();c.roundRect(x-15,y-66,30,30,8);c.fill();c.beginPath();c.roundRect(x-52,y-46,104,142,[34,34,16,16]);c.fill();limb(c,[[x-46,y-16],[x-58,y+52],[x-52,y+104]],24,o);limb(c,[[x+46,y-16],[x+58,y+52],[x+52,y+104]],24,o);limb(c,[[x-22,y+90],[x-24,y+214]],36,o);limb(c,[[x+22,y+90],[x+24,y+214]],36,o);
  c.save();c.strokeStyle='rgba(255,176,116,.75)';c.lineWidth=4;c.beginPath();c.arc(x,y-92,34,-1.3,.6);c.stroke();c.beginPath();c.moveTo(x+30,y-45);c.quadraticCurveTo(x+58,y-40,x+61,y+4);c.lineTo(x+70,y+52);c.stroke();c.restore();
  c.restore();const f=ramp(t,s.d-.45,s.d-.05);c.fillStyle=`rgba(0,0,0,${f})`;c.fillRect(0,0,W,H)}

/* ---------- overlays ---------- */
function digits(str,x,y,size,col){c.font=`800 ${size}px BC`;c.textAlign='center';c.fillStyle=col;const w=size*.47,sw=size*.24;let tot=0;for(const k of str)tot+=/\d/.test(k)?w:sw;let X=x-tot/2;for(const k of str){const q=/\d/.test(k)?w:sw;c.fillText(k,X+q/2,y);X+=q}}
function clock(str,label,a,pulse=0){c.save();c.globalAlpha=a;c.fillStyle=lin(c,0,0,0,460,[0,'rgba(4,4,14,.62)'],[1,'rgba(4,4,14,0)']);c.fillRect(0,0,W,460);c.shadowColor='rgba(0,0,0,.6)';c.shadowBlur=24;digits(str,W/2,310,190*(1+pulse*.08),pulse>.02?'#ffd9a0':'#fff');c.font='600 46px BC';c.textAlign='center';c.fillStyle='#ffcf94';c.fillText(label,W/2,368);c.restore()}
function captions(s,t){for(const l of s.words){const ch=[];let k=[];for(const w of l){k.push(w);if(k.length>=4||/[.,?!]$/.test(w[0])){ch.push(k);k=[]}}if(k.length)ch.push(k);if(ch.length>1&&ch.at(-1).length==1&&!/[.,?!]$/.test(ch.at(-2).at(-1)[0]))ch.at(-2).push(...ch.pop());
  for(let i=0;i<ch.length;i++){const a=ch[i][0][1],b=i+1<ch.length?ch[i+1][0][1]:ch[i].at(-1)[2]+.35;if(t<a-.05||t>=b-.05)continue;c.save();c.font='800 96px BC';c.textAlign='left';c.lineJoin='round';
    const sp=c.measureText(' ').width,rows=[[]];let w=0;for(const q of ch[i]){const m=c.measureText(q[0]).width;if(w+m>860&&rows.at(-1).length){rows.push([]);w=0}rows.at(-1).push([q,m]);w+=m+sp}
    const pop=.94+.06*out(ramp(t,a-.05,a+.1));c.translate(W/2,1560);c.scale(pop,pop);rows.forEach((row,j)=>{let x=-(row.reduce((p,q)=>p+q[1],0)+sp*(row.length-1))/2;const y=(j-(rows.length-1)/2)*102;for(const[q,m]of row){c.strokeStyle='rgba(6,5,16,.92)';c.lineWidth=20;c.strokeText(q[0],x,y);c.fillStyle=t>=q[1]-.04?'#fff':'rgba(255,255,255,.62)';c.fillText(q[0],x,y);x+=m+sp}});c.restore();return}}}
const DRAW={hook,plane:planeS,road,tower,body,core:coreS,back:backS,shock:shockS,end:endS};
let T;window.setup=async j=>{T=j;await Promise.all([document.fonts.load('800 50px BC'),document.fonts.load('600 50px BC')]);for(const s of T.scenes){s.d=s.end-s.start;s.c=Object.fromEntries(Object.entries(s.cues).map(([k,v])=>[k,v-s.start]));const f=s.words.flat();s.w=n=>f.find(w=>w[0].toLowerCase().replace(/[^a-z]/g,'')==n)[1]-s.start}};
window.frame=(i,fps)=>{const g=i/fps,s=T.scenes.find(s=>g<s.end)||T.scenes.at(-1),t=g-s.start;c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';c.clearRect(0,0,W,H);DRAW[s.id](t,s);grade(c,cv,i,s.id=='end'?.22:.3,s.id=='plane'?.32:.5);
  if(s.count){const v0=s.c.drain??s.c.vanish,v=lerp(s.count[0],s.count[1],ramp(t,v0,s.d));clock(v.toFixed(2),'SECONDS WITHOUT METAL',t<v0?.6:1,t<v0?0:Math.exp(-(t-v0)*4))}
  else if(s.id=='hook'&&t>s.c.vanish)clock('0.00','SECONDS WITHOUT METAL',ramp(t,s.c.vanish,s.c.vanish+.2),Math.exp(-(t-s.c.vanish)*3));
  else if(s.id=='back')clock('5.00','SECONDS WITHOUT METAL',1-ramp(t,s.c.back+.5,s.c.back+1),t>s.c.back?Math.exp(-(t-s.c.back)*3):0);
  else if(s.id=='end'){const n=240-Math.floor(Math.max(0,t-.1));clock(`${n/60|0}:${String(n%60).padStart(2,'0')}`,'UNTIL IT REACHES YOU',ramp(t,.05,.25),Math.exp(-((t-.1)%1)*6)*.5)}
  captions(s,g);if(i>0&&s.id!='hook'&&t<.1){c.fillStyle=`rgba(0,0,0,${.55*(1-t/.1)})`;c.fillRect(0,0,W,H)}};
