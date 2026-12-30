// Smooth organic shapes: signed-distance blobs, blended together and turned into meshes.
import * as T from 'three';
export const ell=(c,r)=>(x,y,z)=>{x-=c[0];y-=c[1];z-=c[2];const a=x/r[0],b=y/r[1],d=z/r[2],k0=Math.hypot(a,b,d),k1=Math.hypot(a/r[0],b/r[1],d/r[2]);return k1<1e-6?-Math.min(...r):k0*(k0-1)/k1};
export const cap=(a,b,ra,rb=ra)=>{const bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2],L=bx*bx+by*by+bz*bz;return(x,y,z)=>{x-=a[0];y-=a[1];z-=a[2];const h=Math.min(1,Math.max(0,(x*bx+y*by+z*bz)/L));return Math.hypot(x-bx*h,y-by*h,z-bz*h)-ra-(rb-ra)*h}};
// blend([shape,softness],...)
export const blend=(...L)=>(x,y,z)=>{let d=L[0][0](x,y,z);for(let i=1;i<L.length;i++){const e=L[i][0](x,y,z),k=L[i][1]||.001,h=Math.max(k-Math.abs(d-e),0)/k;d=Math.min(d,e)-h*h*k/4}return d};
export const grad=(f,x,y,z,e=.006)=>{const v=new T.Vector3(f(x+e,y,z)-f(x-e,y,z),f(x,y+e,z)-f(x,y-e,z),f(x,y,z+e)-f(x,y,z-e));return v.normalize()};
export function geo(f,lo,hi,s){ // surface nets
 const n=[0,1,2].map(i=>Math.ceil((hi[i]-lo[i])/s)+1),[nx,ny,nz]=n,V=new Float32Array(nx*ny*nz),id=(i,j,k)=>i+nx*(j+ny*k);
 for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)V[id(i,j,k)]=f(lo[0]+i*s,lo[1]+j*s,lo[2]+k*s);
 const at=new Int32Array(V.length).fill(-1),P=[],N=[],I=[];
 for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){let c=0,x=0,y=0,z=0;const g=(a,b,d)=>V[id(i+a,j+b,k+d)];
  const ed=(a,b)=>{const p=g(...a),q=g(...b);if(p<0!==q<0){const t=p/(p-q);x+=a[0]+(b[0]-a[0])*t;y+=a[1]+(b[1]-a[1])*t;z+=a[2]+(b[2]-a[2])*t;c++}};
  for(const u of[0,1])for(const v of[0,1]){ed([0,u,v],[1,u,v]);ed([u,0,v],[u,1,v]);ed([u,v,0],[u,v,1])}
  if(c){let X=lo[0]+(i+x/c)*s,Y=lo[1]+(j+y/c)*s,Z=lo[2]+(k+z/c)*s;const m=grad(f,X,Y,Z),d=f(X,Y,Z);X-=m.x*d;Y-=m.y*d;Z-=m.z*d;at[id(i,j,k)]=P.length/3;P.push(X,Y,Z);N.push(m.x,m.y,m.z)}}
 const quad=(a,b,c,d,flip)=>{if(a<0||b<0||c<0||d<0)return;flip?I.push(a,c,b,a,d,c):I.push(a,b,c,a,c,d)};
 for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const p=V[id(i,j,k)]<0;
  if(p!==V[id(i+1,j,k)]<0)quad(at[id(i,j-1,k-1)],at[id(i,j,k-1)],at[id(i,j,k)],at[id(i,j-1,k)],!p);
  if(p!==V[id(i,j+1,k)]<0)quad(at[id(i-1,j,k-1)],at[id(i-1,j,k)],at[id(i,j,k)],at[id(i,j,k-1)],!p);
  if(p!==V[id(i,j,k+1)]<0)quad(at[id(i-1,j-1,k)],at[id(i,j-1,k)],at[id(i,j,k)],at[id(i-1,j,k)],!p)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setIndex(I);return g}
// Soft toy-like material. spots: [center, radii, colour, softness, wobble] painted straight on the surface.
export function paint(base,spots=[],o={}){const m=new T.MeshPhysicalMaterial({color:base,roughness:.58,sheen:.5,sheenRoughness:.45,sheenColor:new T.Color(base).lerp(new T.Color('#fff'),.5),envMapIntensity:.38,...o}),n=spots.length;
 m.onBeforeCompile=s=>{s.uniforms.sC={value:spots.map(p=>new T.Vector4(...p[0],p[3]??.03))};s.uniforms.sR={value:spots.map(p=>new T.Vector4(...p[1],p[4]||0))};s.uniforms.sK={value:spots.map(p=>new T.Color(p[2]))};
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>','#include <begin_vertex>\nvO=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vO;${n?`uniform vec4 sC[${n}];uniform vec4 sR[${n}];uniform vec3 sK[${n}];`:''}`)
   .replace('#include <color_fragment>',`#include <color_fragment>\n${n?`for(int i=0;i<${n};i++){float w=sR[i].w*(sin(vO.x*7.+float(i))*cos(vO.y*8.+1.3*float(i))+.5*sin(vO.z*11.+vO.y*5.));float d=length((vO-sC[i].xyz)/sR[i].xyz)+w;diffuseColor.rgb=mix(diffuseColor.rgb,sK[i],1.-smoothstep(1.-sC[i].w,1.+sC[i].w,d));}`:''}`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\nfloat fr=pow(1.-saturate(dot(normalize(vNormal),normalize(vViewPosition))),2.5);totalEmissiveRadiance+=diffuseColor.rgb*(fr*.28+.03);`)};
 m.customProgramCacheKey=()=>'paint'+n;return m}
export const blob=(f,lo,hi,mat,s=.035)=>{const m=new T.Mesh(geo(f,lo,hi,s),typeof mat==='string'?paint(mat):mat);m.castShadow=m.receiveShadow=true;return m};
