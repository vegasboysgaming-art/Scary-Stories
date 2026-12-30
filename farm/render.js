// node render.js timing.json out.mp4 lo hi    or: timing.json prefix --stills t1,t2,... [w h]
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),{spawn}=require('child_process'),{chromium}=require('playwright');
const root=path.dirname(__dirname),three=path.join(os.homedir(),'.scary/node/node_modules/three');
(async()=>{const[,,dj,out,a,b,w,h]=process.argv,D=JSON.parse(fs.readFileSync(dj));if(w){D.w=+w;D.h=+h}
const srv=http.createServer((q,s)=>{const u=q.url.split('?')[0],f=u.startsWith('/three/')?path.join(three,u.slice(7)):path.join(root,u);fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':u.endsWith('js')?'text/javascript':u.endsWith('woff2')?'font/woff2':'text/html'});s.end(d)})}).listen(0,'127.0.0.1');await new Promise(r=>srv.on('listening',r));
const br=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),pg=await br.newPage();let bad=0;pg.on('pageerror',e=>{console.error('page:',e.message,e.stack);bad=1});pg.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))console.error(m.text())});
pg.setDefaultTimeout(180000);await pg.goto(`http://127.0.0.1:${srv.address().port}/farm/index.html`);await pg.waitForFunction('window.ready',null,{timeout:60000});await pg.evaluate(d=>load(d),D);
if(a==='--stills'){for(const t of b.split(',')){const s=Date.now();fs.writeFileSync(`${out}${t}.jpg`,Buffer.from(await pg.evaluate(t=>shot(t),+t),'base64'));if(process.env.V)console.log(t,Date.now()-s,'ms')}}
else{const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-r',String(D.fps),'-i','-','-c:v','libx264','-threads','1','-preset','fast','-crf','16','-pix_fmt','yuv420p',out],{stdio:['pipe','inherit','inherit']});
 for(let n=+a;n<+b;n++){const j=Buffer.from(await pg.evaluate(t=>shot(t),n/D.fps),'base64');if(!ff.stdin.write(j))await new Promise(r=>ff.stdin.once('drain',r))}ff.stdin.end();if(await new Promise(r=>ff.on('close',r)))bad=1}
await br.close();srv.close();process.exit(bad)})().catch(e=>{console.error(e);process.exit(1)});
