// node render.js workdir out.mp4        full render from workdir/a.wav + timeline.json
// node render.js workdir sheet.jpg --sheet   one small picture from the middle of every shot
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),{spawn,spawnSync}=require('child_process');
const {chromium}=require('playwright');const [work,out,flag]=process.argv.slice(2),FPS=30,sheet=flag=='--sheet';
const types={'.js':'text/javascript','.html':'text/html','.json':'application/json','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;const base=u.startsWith('/work/')?work:__dirname;const f=path.join(base,path.normalize(u.replace(/^\/work/,'')));
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0,'127.0.0.1');
(async()=>{
  await new Promise(r=>srv.listening?r():srv.once('listening',r));
  const open=async()=>{const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),p=await b.newPage();
    p.on('pageerror',e=>{console.error('PAGE',e.message);process.exit(1)});p.on('console',m=>m.type()=='error'&&console.error(m.text()));
    await p.goto(`http://127.0.0.1:${srv.address().port}/town.html?scale=${sheet?.3334:1}`);await p.waitForFunction(()=>window.ready,null,{timeout:60000});return{b,p}};
  const jpg=async(p,t)=>Buffer.from((await p.evaluate(t=>window.frame(t),t)).split(',')[1],'base64');
  if(sheet){const{b,p}=await open();const{s,T}=await p.evaluate(()=>({s:window.starts,T:window.total}));const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-i','-','-vf',`scale=270:-2,tile=8x${Math.ceil(s.length/8)}`,'-frames:v','1',out],{stdio:['pipe',1,2]});
    for(let i=0;i<s.length;i++)ff.stdin.write(await jpg(p,s[i]+((s[i+1]??T)-s[i])*.7));ff.stdin.end();await new Promise(r=>ff.on('close',r));await b.close();srv.close();return}
  const n=Math.max(1,Math.min(4,os.cpus().length)),T=JSON.parse(fs.readFileSync(work+'/timeline.json')).total,N=Math.round(T*FPS);
  await Promise.all([...Array(n).keys()].map(async w=>{const{b,p}=await open(),lo=Math.floor(N*w/n),hi=Math.floor(N*(w+1)/n);
    const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',''+FPS,'-c:v','mjpeg','-i','-','-c:v','libx264','-threads','1','-preset','veryfast','-crf','19','-pix_fmt','yuv420p',`${work}/part${w}.mp4`],{stdio:['pipe',1,2]});
    for(let i=lo;i<hi;i++)if(!ff.stdin.write(await jpg(p,i/FPS)))await new Promise(r=>ff.stdin.once('drain',r));
    ff.stdin.end();const c=await new Promise(r=>ff.on('close',r));if(c)process.exit(1);await b.close()}));
  fs.writeFileSync(work+'/l.txt',[...Array(n).keys()].map(w=>`file 'part${w}.mp4'\n`).join(''));
  const r=spawnSync('ffmpeg',['-y','-loglevel','error','-f','concat','-i',work+'/l.txt','-i',work+'/a.wav','-map','0:v','-map','1:a','-c:v','copy','-af','loudnorm=I=-15:TP=-1.5,aresample=48000','-c:a','aac','-b:a','160k','-shortest','-movflags','+faststart',out],{stdio:'inherit'});
  srv.close();console.log(out,T.toFixed(1)+'s');process.exit(r.status)})();
