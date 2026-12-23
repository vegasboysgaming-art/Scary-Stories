// node render.mjs still OUTDIR t1 t2 ...   |  node render.mjs seg OUT.mp4 firstFrame lastFrame  (30 fps)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import {spawn} from 'child_process';
const {chromium}=createRequire('/')('playwright');const R=path.dirname(new URL(import.meta.url).pathname);
const srv=http.createServer((q,s)=>{const f=path.join(R,path.normalize(decodeURIComponent(q.url.split('?')[0])));fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2'}[path.extname(f)]||'application/octet-stream'});s.end(d)})});
await new Promise(r=>srv.listen(0,r));
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage();
p.on('console',m=>{if(['error','warning'].includes(m.type()))m.text().includes('ReadPixels')||console.log('page:',m.text().slice(0,900))});p.on('pageerror',e=>console.log('ERR',e.stack));
await p.goto(`http://localhost:${srv.address().port}/index.html`);await p.waitForFunction('window.ready',{timeout:300000});
const[mode,out,...a]=process.argv.slice(2);
if(mode==='still'){fs.mkdirSync(out,{recursive:true});const ts=a[0]==='shots'?(await p.evaluate(F=>{const s=[...shots,duration];return s.slice(0,-1).flatMap((t,i)=>F.map(f=>t+(s[i+1]-t)*f))},(a[1]||'.6').split(',').map(Number))):a.map(Number);const[sk,sn]=(process.env.SHARD||'0/1').split('/').map(Number);let i=-1;for(const t of ts){i++;if(i%sn!==sk)continue;const t0=Date.now();const d=await p.evaluate(t=>{frame(t);return jpg(.9)},t);fs.writeFileSync(`${out}/${String(i).padStart(3,'0')}_${t.toFixed(2)}.jpg`,Buffer.from(d,'base64'));console.log(t.toFixed(2),Date.now()-t0,'ms')}}
else{const[f0,f1]=a.map(Number);const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','veryfast','-crf','13','-pix_fmt','yuv420p','-color_range','tv','-vf','scale=out_range=tv:out_color_matrix=bt709','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',out+'.part.mp4'],{stdio:['pipe','inherit','inherit']});
 for(let f=f0;f<f1;f++){const d=await p.evaluate(t=>{frame(t);return jpg(.95)},f/30);if(!ff.stdin.write(Buffer.from(d,'base64')))await new Promise(r=>ff.stdin.once('drain',r));if(f%60===0)console.log(f)}
 ff.stdin.end();await new Promise((r,j)=>ff.on('close',c=>c?j(c):r()));fs.renameSync(out+'.part.mp4',out);console.log('done',out)}
await b.close();srv.close();
