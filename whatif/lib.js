// Shared drawing helpers. Every scene is a pure function of time, so frames can be rendered in any order.
const W=1080,H=1920,TAU=Math.PI*2;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,p)=>a+(b-a)*p,ramp=(t,a,b)=>clamp((t-a)/(b-a));
const ease=p=>p*p*(3-2*p),out=p=>1-(1-p)**3;
const R=seed=>()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const AMBER='#ffb347';
const mk=(w=W,h=H)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function lin(c,x0,y0,x1,y1,...s){const g=c.createLinearGradient(x0,y0,x1,y1);s.forEach(([o,k])=>g.addColorStop(o,k));return g}
function rad(c,x,y,r0,r1,...s){const g=c.createRadialGradient(x,y,r0,x,y,r1);s.forEach(([o,k])=>g.addColorStop(o,k));return g}
function sky(c,...s){c.fillStyle=lin(c,0,0,0,H,...s);c.fillRect(-200,-200,W+400,H+400)}
function halo(c,x,y,r,col,a=1){c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=a;c.fillStyle=rad(c,x,y,0,r,[0,col],[1,'rgba(0,0,0,0)']);c.fillRect(x-r,y-r,2*r,2*r);c.restore()}
function shake(c,t,a){c.translate(Math.sin(t*47)*a+Math.sin(t*31+1)*a*.6,Math.sin(t*53+2)*a+Math.cos(t*29)*a*.6)}
function limb(c,pts,w,col){c.strokeStyle=col;c.lineWidth=w;c.lineCap=c.lineJoin='round';c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()}
const pol=(x,y,a,l)=>[x+Math.cos(a)*l,y+Math.sin(a)*l];

// A person in profile facing right. s = head-to-hip scale. Angles: th thigh, sh shin, ar upper arm, fo forearm (0 = forwards, PI/2 = down).
function person(c,x,y,s,p,o){
  const {th=[0,.08],sh=[1.5,1.45],ar=[.7,.55],fo=[.1,0],lean=-1.62}=p; const {skin='#d9a07a',top='#c4553f',leg='#2d3a52',hair='#2a1c16',long=false}=o;
  const hip=[x,y],neck=pol(x,y,lean,s*.62),shade='rgba(0,0,20,.28)';
  const leg1=(i,d)=>{const k=pol(...hip,th[i],s*.5),f=pol(...k,sh[i],s*.48);limb(c,[hip,k,f],s*.17,leg);limb(c,[f,pol(...f,sh[i]-1.45,s*.13)],s*.13,'#1c1a1f');if(d){limb(c,[hip,k,f],s*.17,shade)}};
  const arm1=(i,d)=>{const a=pol(...neck,lean+Math.PI,s*.09),e=pol(...a,ar[i],s*.32),h=pol(...e,fo[i],s*.3);limb(c,[a,e,h],s*.115,top);limb(c,[pol(...e,fo[i],s*.2),h],s*.1,skin);if(d)limb(c,[a,e,h],s*.115,shade)};
  arm1(1,1);leg1(1,1);
  limb(c,[hip,pol(...neck,lean+Math.PI,s*.1)],s*.28,top);leg1(0,0);
  limb(c,[neck,pol(...neck,lean,s*.12)],s*.11,skin);
  const h=pol(...neck,lean+.12,s*.27);
  if(long){c.fillStyle=hair;c.beginPath();c.ellipse(h[0]-s*.09,h[1]+s*.1,s*.13,s*.24,.15,0,TAU);c.fill()}
  c.fillStyle=skin;c.beginPath();c.ellipse(h[0],h[1],s*.155,s*.18,0,0,TAU);c.fill();c.beginPath();c.arc(h[0]+s*.155,h[1]+s*.03,s*.035,0,TAU);c.fill();
  c.fillStyle=hair;c.beginPath();c.ellipse(h[0]-s*.035,h[1]-s*.05,s*.165,s*.17,0,Math.PI*.72,Math.PI*1.93);c.fill();
  arm1(0,0);
}
const CAST=[{skin:'#e0ac86',top:'#d1573c',leg:'#2c3b57',hair:'#3a2418'},{skin:'#8a5a3c',top:'#e8b23f',leg:'#3b3440',hair:'#17100e'},{skin:'#f0c8a4',top:'#3f8f88',leg:'#4a4238',hair:'#8a4a22',long:true},
 {skin:'#c08a60',top:'#e9e2d0',leg:'#28405c',hair:'#1d1614',long:true},{skin:'#6f4630',top:'#7a5bb0',leg:'#2a2c38',hair:'#120d0c'},{skin:'#ecbb95',top:'#4a78b8',leg:'#57483a',hair:'#b9b2a6'}];

// Metal is drawn through metal(): solid, then swept away with sparks, then left as a dashed amber ghost. back=1 reverses it.
const L1=mk(),l1=L1.getContext('2d');
function metal(c,t,at,box,solid,ghost,{back=null,ghostA=.75,dur=.42}={}){
  const [x0,y0,x1,y1]=box; let p=at==null?0:ramp(t,at,at+dur); if(back!=null&&t>back) p=1-ramp(t,back,back+dur);
  if(p<1){
    if(p<=0) solid(c);
    else{l1.setTransform(1,0,0,1,0,0);l1.globalCompositeOperation='source-over';l1.clearRect(0,0,W,H);l1.setTransform(c.getTransform());solid(l1);l1.globalCompositeOperation='destination-out';
      const e=lerp(x0-80,x1+80,p);l1.fillStyle=lin(l1,e-70,0,e+70,0,[0,'#000'],[1,'rgba(0,0,0,0)']);l1.fillRect(x0-400,y0-400,e+70-x0+400,y1-y0+800);
      l1.globalCompositeOperation='source-over';c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(L1,0,0);c.restore();
      halo(c,e,(y0+y1)/2,Math.max(160,(y1-y0)*.6),'rgba(255,190,90,.35)')}
  }
  if(p>0&&ghost){c.save();c.globalCompositeOperation='lighter';const since=back!=null&&t>back?0:t-at;c.globalAlpha=ghostA*p*(1+1.2*Math.exp(-since*3));c.strokeStyle=AMBER;c.lineWidth=2.6;c.lineCap='butt';c.setLineDash([13,8]);ghost(c);c.restore()}
  if(at!=null){const q=back!=null&&t>back?t-back:t-at;if(q>0&&q<1.6){const r=R(77);c.save();c.globalCompositeOperation='lighter';
    for(let i=0;i<150;i++){const u=r(),v=r(),d=r(),b=q-u*dur;const life=.5+d*.8;const a=r()*TAU,sp=40+r()*170;if(b<0||b>life)continue;
      c.globalAlpha=(1-b/life)*.95;c.fillStyle=i%3?'#ffc56b':'#fff1cf';const x=lerp(x0,x1,u)+Math.cos(a)*sp*b,y=lerp(y0,y1,v)+Math.sin(a)*sp*b-50*b,z=1.5+d*3.5;c.fillRect(x,y,z,z)}c.restore()}}
}
const flash=(c,t,at,a=.55,d=5)=>{if(t>=at){const k=a*Math.exp(-(t-at)*d);if(k>.004){c.save();c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='lighter';c.globalAlpha=k;c.fillStyle='#fff0d2';c.fillRect(0,0,W,H);c.restore()}}};

// soft puffs, used for clouds and dust
const PUFF={};
function puff(col){if(PUFF[col])return PUFF[col];const k=mk(256,256),c=k.getContext('2d'),r=R(5);for(let i=0;i<46;i++){const a=r()*TAU,d=Math.sqrt(r())*66,z=26+r()*36,x=128+Math.cos(a)*d,y=128+Math.sin(a)*d;c.fillStyle=rad(c,x,y,0,z,[0,col+'55'],[1,col+'00']);c.fillRect(x-z,y-z,2*z,2*z)}return PUFF[col]=k}
function smoke(c,x,y,r,col,a=1,rot=0){c.save();c.globalAlpha*=a;c.translate(x,y);c.rotate(rot);c.drawImage(puff(col),-r,-r,2*r,2*r);c.restore()}

// final grade: bloom, vignette, grain
const SM=mk(270,480),sm=SM.getContext('2d',{willReadFrequently:false}),GR=mk(512,512);
{const g=GR.getContext('2d'),d=g.createImageData(512,512),r=R(9);for(let i=0;i<d.data.length;i+=4){const v=r()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255}g.putImageData(d,0,0)}
function grade(c,cv,fr,bloom=.3,vig=.5){c.setTransform(1,0,0,1,0,0);sm.globalCompositeOperation='copy';sm.filter='blur(9px) brightness(.85) contrast(1.35)';sm.drawImage(cv,0,0,270,480);sm.filter='none';
  c.save();c.globalCompositeOperation='screen';c.globalAlpha=bloom;c.imageSmoothingQuality='high';c.drawImage(SM,0,0,W,H);c.restore();
  c.fillStyle=rad(c,W/2,H/2,H*.28,H*.66,[0,'rgba(0,0,0,0)'],[1,`rgba(4,3,12,${vig})`]);c.fillRect(0,0,W,H);
  const r=R(fr*13+1);c.save();c.globalCompositeOperation='overlay';c.globalAlpha=.07;const ox=r()*512|0,oy=r()*512|0;for(let x=-ox;x<W;x+=512)for(let y=-oy;y<H;y+=512)c.drawImage(GR,x,y);c.restore()}
