// Renderer, materials, geometry batching and the film-look post process.
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
export {THREE};
export const W=1080,H=1920;
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), lerp=(a,b,k)=>a+(b-a)*k, ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
export const eOut=x=>1-Math.pow(1-clamp(x),3), eBack=x=>{x=clamp(x);const c=1.9;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
export const mix3=(a,b,k)=>a.map((v,i)=>lerp(v,b[i],k));
export const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
export function rng(s){return ()=>(s=(s*16807)%2147483647)/2147483647}
export const noise=t=>{const i=Math.floor(t),f=t-i,u=f*f*(3-2*f);return lerp(hash(i),hash(i+1),u)*2-1};

export const gl=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
gl.setSize(W,H,false); gl.shadowMap.enabled=true; gl.shadowMap.type=THREE.PCFShadowMap; gl.toneMapping=THREE.NoToneMapping; gl.outputColorSpace=THREE.LinearSRGBColorSpace;
export const envMap=new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(),.04).texture;

// ---------- procedural textures ----------
export function canvas(w,h,f){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c}
export function tex(c,rep=true){const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;if(rep)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t}
const speck=(g,w,h,n,cols,smin,smax,r)=>{for(let i=0;i<n;i++){g.fillStyle=cols[Math.floor(r()*cols.length)];const s=lerp(smin,smax,r());g.fillRect(r()*w,r()*h,s,s)}};
const T={
 grass:(g,w,h)=>{const r=rng(3);g.fillStyle='#5fae3c';g.fillRect(0,0,w,h);for(let i=0;i<9000;i++){g.strokeStyle=['#4f9a31','#6fc048','#58a636','#7fcb55','#468b2c'][Math.floor(r()*5)];g.globalAlpha=.7;g.lineWidth=2;const x=r()*w,y=r()*h;g.beginPath();g.moveTo(x,y);g.lineTo(x+(r()-.5)*7,y-5-r()*8);g.stroke()}},
 asphalt:(g,w,h)=>{const r=rng(5);g.fillStyle='#50535b';g.fillRect(0,0,w,h);speck(g,w,h,9000,['#474a52','#5a5d66','#4c4f57','#666973'],1,3,r)},
 concrete:(g,w,h)=>{const r=rng(7);g.fillStyle='#c4c2bb';g.fillRect(0,0,w,h);speck(g,w,h,7000,['#bab8b0','#cdcbc4','#b3b1aa'],1,4,r);g.strokeStyle='#8f8d86';g.lineWidth=5;g.strokeRect(0,0,w,h)},
 brick:(g,w,h)=>{const r=rng(9);g.fillStyle='#cfc4b6';g.fillRect(0,0,w,h);const n=8,m=4;for(let y=0;y<n;y++)for(let x=-1;x<m;x++){g.fillStyle=`hsl(${8+r()*8},${42+r()*12}%,${42+r()*12}%)`;g.fillRect((x+(y%2)/2)*w/m+3,y*h/n+3,w/m-6,h/n-6)}speck(g,w,h,2500,['#0001','#fff1'],2,4,r)},
 siding:(g,w,h)=>{g.fillStyle='#fff';g.fillRect(0,0,w,h);for(let y=0;y<8;y++){const G=g.createLinearGradient(0,y*h/8,0,(y+1)*h/8);G.addColorStop(0,'#9a9a9a');G.addColorStop(.14,'#fff');G.addColorStop(1,'#e6e6e6');g.fillStyle=G;g.fillRect(0,y*h/8,w,h/8)}},
 shingle:(g,w,h)=>{const r=rng(13);g.fillStyle='#777';g.fillRect(0,0,w,h);for(let y=0;y<8;y++)for(let x=-1;x<6;x++){const v=190+r()*60;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect((x+(y%2)/2)*w/6+2,y*h/8+4,w/6-4,h/8-4)}},
 plaster:(g,w,h)=>{const r=rng(15);g.fillStyle='#f4f4f4';g.fillRect(0,0,w,h);speck(g,w,h,6000,['#ebebeb','#fcfcfc','#efefef'],2,6,r)},
 tile:(g,w,h)=>{const r=rng(17);for(let y=0;y<2;y++)for(let x=0;x<2;x++){g.fillStyle=(x+y)%2?'#c9d3da':'#8fb0c6';g.fillRect(x*w/2,y*h/2,w/2,h/2)}speck(g,w,h,2500,['#fff3','#0001'],2,5,r);g.strokeStyle='#8fa4b0';g.lineWidth=4;g.strokeRect(0,0,w/2,h/2);g.strokeRect(w/2,h/2,w/2,h/2);g.strokeRect(0,0,w,h)},
 wood:(g,w,h)=>{const r=rng(19);for(let i=0;i<4;i++){g.fillStyle=`hsl(${27+r()*6},45%,${46+r()*9}%)`;g.fillRect(0,i*h/4,w,h/4);g.strokeStyle='#5a351a55';for(let j=0;j<14;j++){const y=i*h/4+r()*h/4;g.lineWidth=1+r()*2;g.beginPath();g.moveTo(0,y);g.bezierCurveTo(w/3,y+r()*8-4,w*2/3,y+r()*8-4,w,y);g.stroke()}g.fillStyle='#4a2b16';g.fillRect(0,i*h/4,w,3);g.fillRect(r()*w,i*h/4,3,h/4)}},
 card:(g,w,h)=>{const r=rng(23);g.fillStyle='#c69a62';g.fillRect(0,0,w,h);speck(g,w,h,3000,['#bd9059','#cfa570'],2,6,r)},
 fabric:(g,w,h)=>{g.fillStyle='#f2f2f2';g.fillRect(0,0,w,h);for(let i=0;i<w;i+=4){g.fillStyle=i%8?'#e4e4e4':'#fff';g.fillRect(i,0,2,h);g.fillStyle='#0000000c';g.fillRect(0,i,w,2)}},
};
const tc={}; const T_=n=>tc[n]??=tex(canvas(512,512,T[n]));
const mc={};
/** m('#color') or m('#tint','brick',unitsPerTile) */
export function m(color,t,s=6,o={}){const k=[color,t,s,JSON.stringify(o)].join();if(mc[k])return mc[k];
  const M=new THREE.MeshStandardMaterial({color,roughness:.62,metalness:0,envMap,envMapIntensity:.35,...(t?{map:T_(t),bumpMap:T_(t),bumpScale:t==='grass'?1.5:2}:{}),...o});M.userData.s=s;M.userData.t=!!t;return mc[k]=M}
export const glow=(c,i=1)=>m(c,null,1,{emissive:c,emissiveIntensity:i});
export const glass=()=>m('#5d8fb5',null,1,{roughness:.08,metalness:.35,envMapIntensity:1.3});
export const picture=(c,o={})=>{const M=new THREE.MeshStandardMaterial({map:tex(c,false),roughness:.6,envMap,envMapIntensity:.3,...o});M.userData.keep=true;return M};

// ---------- batching: everything static is merged per material ----------
const gc={}; export const rbox=(w,h,d,r=.12,seg=3)=>gc['r'+[w,h,d,r,seg]]??=new RoundedBoxGeometry(w,h,d,seg,Math.min(r,w/2.01,h/2.01,d/2.01));
export class Batch{
  constructor(){this.g=new THREE.Group();this.b=new Map();this.st=[new THREE.Matrix4()]}
  push(x=0,y=0,z=0,ry=0,rx=0,rz=0,s=1){const M=new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),new THREE.Vector3(s,s,s));this.st.push(this.st.at(-1).clone().multiply(M));return this}
  pop(){this.st.pop();return this}
  geo(g,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0){g=g.index?g.toNonIndexed():g.clone();for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);
    this.push(x,y,z,ry,rx,rz);g.applyMatrix4(this.st.at(-1));this.pop();
    if(mat.userData.t){const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,s=mat.userData.s;for(let i=0;i<p.count;i++){const a=Math.abs(n.getX(i)),b=Math.abs(n.getY(i)),c=Math.abs(n.getZ(i));let U,V;if(b>.75&&b>=a&&b>=c){U=p.getX(i);V=p.getZ(i)}else if(a>c){U=p.getZ(i);V=p.getY(i)}else{U=p.getX(i);V=p.getY(i)}u.setXY(i,U/s,V/s)}}
    if(!this.b.has(mat))this.b.set(mat,[]);this.b.get(mat).push(g);return this}
  box(w,h,d,x,y,z,mat,ry=0,rx=0,rz=0){return this.geo(new THREE.BoxGeometry(w,h,d),mat,x,y,z,rx,ry,rz)}
  r(w,h,d,x,y,z,mat,rad=.12,ry=0,rx=0,rz=0){return this.geo(rbox(w,h,d,rad,2),mat,x,y,z,rx,ry,rz)}
  cyl(r1,r2,h,x,y,z,mat,n=20,rx=0,rz=0){return this.geo(new THREE.CylinderGeometry(r1,r2,h,n),mat,x,y,z,rx,0,rz)}
  ball(r,x,y,z,mat,d=2){return this.geo(new THREE.IcosahedronGeometry(r,d),mat,x,y,z)}
  pic(w,h,x,y,z,c,ry=0,o){return this.geo(new THREE.PlaneGeometry(w,h),picture(c,o),x,y,z,0,ry,0)}
  done(shadow=true){for(const [mat,l] of this.b){const q=new THREE.Mesh(mergeGeometries(l),mat);q.castShadow=shadow&&!mat.userData.noCast&&!mat.emissiveIntensity<1;q.castShadow=shadow&&!mat.userData.noCast;q.receiveShadow=true;this.g.add(q)}this.b.clear();return this.g}
}
export function label(txt,{w=1024,h=256,bg='#fff',fg='#222',font='900 150px Montserrat',border}={}){return canvas(w,h,g=>{if(bg){g.fillStyle=bg;g.fillRect(0,0,w,h)}if(border){g.strokeStyle=border;g.lineWidth=18;g.strokeRect(9,9,w-18,h-18)}g.fillStyle=fg;g.font=font;g.textAlign='center';g.textBaseline='middle';const L=txt.split('\n');L.forEach((l,i)=>g.fillText(l,w/2,h/2+(i-(L.length-1)/2)*parseInt(font.match(/(\d+)px/)[1])*1.05,w-50))})}

// ---------- post: ambient occlusion, depth of field, bloom, filmic grade ----------
const HF=THREE.HalfFloatType, rt=(w,h,o={})=>new THREE.WebGLRenderTarget(w,h,{type:HF,...o});
const main=rt(W,H,{samples:4,depthTexture:new THREE.DepthTexture(W,H)}), ao=rt(W/2,H/2), dof=rt(W/2,H/2), b1=rt(W/4,H/4),b2=rt(W/4,H/4),b3=rt(W/12|0,H/12|0),b4=rt(W/12|0,H/12|0);
const qs=new THREE.Scene(),qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1),quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));qs.add(quad);
const V='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const COM=`varying vec2 v;uniform sampler2D c,d,a,e,b,l;uniform vec2 px,dir;uniform float near,far,focus,ap,P,asp,bloom,warm,sat,fade,dark;
float Z(vec2 p){float z=texture2D(d,p).x;return near*far/(far-z*(far-near));}
float coc(float z){return clamp(abs(z-focus)/z*ap,0.,1.);}
float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}`;
const U={};for(const k of ['c','d','a','e','b','l'])U[k]={value:null};for(const k of ['near','far','focus','ap','P','asp','bloom','warm','sat','fade','dark'])U[k]={value:0};U.px={value:new THREE.Vector2()};U.dir={value:new THREE.Vector2()};
const S=f=>new THREE.ShaderMaterial({uniforms:U,vertexShader:V,fragmentShader:COM+f,depthTest:false,depthWrite:false});
const sAO=S(`void main(){float z=Z(v);if(z>far*.9){gl_FragColor=vec4(1.);return;}
 vec3 p=vec3((v*2.-1.)*vec2(asp,1.)*P*z,-z);vec3 n=normalize(cross(dFdx(p),dFdy(p)));float o=0.,R=.9;float a0=rnd(gl_FragCoord.xy)*6.283;
 for(int i=0;i<12;i++){float fi=float(i);float an=a0+fi*2.4,r=sqrt((fi+.5)/12.)*R/(P*z);r=min(r,.12);vec2 q=v+vec2(cos(an)/asp,sin(an))*r*.5;float zz=Z(q);vec3 s=vec3((q*2.-1.)*vec2(asp,1.)*P*zz,-zz)-p;float L=length(s);o+=max(0.,dot(s,n)/(L+.001)-.12)*smoothstep(R*1.6,0.,L);}
 gl_FragColor=vec4(clamp(1.-o/12.*2.3,0.,1.));}`);
const sDOF=S(`void main(){vec3 s=texture2D(c,v).rgb;float w=1.;float z=Z(v),k=coc(z);float a0=rnd(gl_FragCoord.xy)*.6;for(int i=1;i<22;i++){float fi=float(i),an=fi*2.4+a0,r=sqrt(fi/22.);vec2 q=v+vec2(cos(an),sin(an))*r*px*11.;float zz=Z(q),kk=coc(zz);float ww=zz>z-.4?max(kk*step(r,kk+.15),.0):smoothstep(r-.1,r+.1,kk);vec3 t=min(texture2D(c,q).rgb,vec3(1.6));s+=t*ww;w+=ww;}gl_FragColor=vec4(s/w,1.);}`);
const sBr=S(`void main(){vec3 t=min(texture2D(c,v).rgb,vec3(6.));float m=max(t.r,max(t.g,t.b));gl_FragColor=vec4(t*smoothstep(1.25,2.4,m),1.);}`);
const sBl=S(`void main(){vec3 s=vec3(0.);float w=0.;for(int i=-6;i<=6;i++){float g=exp(-float(i*i)/14.);s+=texture2D(e,v+dir*float(i)).rgb*g;w+=g;}gl_FragColor=vec4(s/w,1.);}`);
const sF=S(`vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){float z=Z(v);float k=coc(z);vec3 s=texture2D(c,v).rgb;float o=0.;for(int y=0;y<3;y++)for(int x=0;x<3;x++)o+=texture2D(a,v+(vec2(float(x),float(y))-1.)*px*2.).r;o/=9.;
 s*=mix(vec3(.24,.2,.32),vec3(1.),o);s=mix(s,texture2D(e,v).rgb*mix(vec3(.24,.2,.32),vec3(1.),o),smoothstep(.06,.3,k));
 s+=(texture2D(b,v).rgb*.5+texture2D(l,v).rgb*.6)*bloom;s*=vec3(1.+warm*.12,1.+warm*.015,1.-warm*.14);s*=.82*(1.-dark);s=aces(s);
 s=pow(s,vec3(1./2.2));float g=dot(s,vec3(.3,.59,.11));s=mix(vec3(g),s,sat);s=mix(s,s*s*(3.-2.*s),.18);vec2 q=v-.5;s*=1.-dot(q,q)*.5;gl_FragColor=vec4(s*(1.-fade),1.);}`);
const pass=(mat,t)=>{quad.material=mat;gl.setRenderTarget(t);gl.render(qs,qc)};
export function draw(scene,cam,o){
  gl.setRenderTarget(main);gl.clear();gl.render(scene,cam);
  U.near.value=cam.near;U.far.value=cam.far;U.P.value=Math.tan(cam.fov*Math.PI/360);U.asp.value=W/H;U.px.value.set(1/W,1/H);
  U.focus.value=o.focus;U.ap.value=o.ap;U.bloom.value=o.bloom??.5;U.warm.value=o.warm??0;U.sat.value=o.sat??1.12;U.fade.value=o.fade??0;U.dark.value=o.dark??0;
  U.c.value=main.texture;U.d.value=main.depthTexture;U.a.value=U.e.value=U.b.value=U.l.value=null;
  pass(sAO,ao);pass(sDOF,dof);pass(sBr,b1);
  U.e.value=b1.texture;U.dir.value.set(4/W,0);pass(sBl,b2);U.e.value=b2.texture;U.dir.value.set(0,4/H);pass(sBl,b1);
  U.e.value=b1.texture;U.dir.value.set(12/W,0);pass(sBl,b3);U.e.value=b3.texture;U.dir.value.set(0,12/H);pass(sBl,b4);
  U.a.value=ao.texture;U.e.value=dof.texture;U.b.value=b1.texture;U.l.value=b4.texture;pass(sF,null);
}
