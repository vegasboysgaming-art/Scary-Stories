// node render.js workdir out.mp4            full render
// node render.js workdir sheet.png 1.2,5,9  contact sheet of those times
const{chromium}=require('playwright'),{spawn,spawnSync}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const[dir,out,times]=process.argv.slice(2),FPS=30,T=JSON.parse(fs.readFileSync(dir+'/timeline.json'));
async function page(){const b=await chromium.launch({args:['--allow-file-access-from-files']}),p=await b.newPage();p.on('pageerror',e=>{console.error(e);process.exit(1)});await p.goto('file://'+path.join(__dirname,'no-metal.html'));await p.evaluate(j=>setup(j),T);
  return{b,shot:async i=>Buffer.from((await p.evaluate(([i,f])=>{frame(i,f);return document.getElementById('k').toDataURL('image/jpeg',.94)},[i,FPS])).split(',')[1],'base64')}}
const run=(a)=>{const r=spawnSync('ffmpeg',['-y','-loglevel','error',...a],{stdio:'inherit'});if(r.status)process.exit(1)};
(async()=>{
  const n=os.cpus().length;
  if(times){const l=times.split(',').map(Number),d=fs.mkdtempSync(dir+'/s');await Promise.all([...Array(Math.min(n,l.length))].map(async(_,k)=>{const g=await page();for(let q=k;q<l.length;q+=n)fs.writeFileSync(`${d}/${String(q).padStart(3,'0')}.jpg`,await g.shot(Math.round(l[q]*FPS)));await g.b.close()}));
    const cols=Math.min(6,l.length);run(['-i',d+'/%03d.jpg','-vf',`scale=${l.length<4?540:330}:-1,tile=${cols}x${Math.ceil(l.length/cols)}`,'-frames:v','1',out]);return}
  const N=Math.floor(T.total*FPS);
  await Promise.all([...Array(n)].map(async(_,k)=>{const g=await page(),a=Math.floor(N*k/n),b=Math.floor(N*(k+1)/n);
    const f=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-r',String(FPS),'-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-threads','1','-preset','veryfast','-crf','24','-maxrate','4500k','-bufsize','9M','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',`${dir}/${k}.mp4`],{stdio:['pipe','inherit','inherit']});
    for(let i=a;i<b;i++)if(!f.stdin.write(await g.shot(i)))await new Promise(r=>f.stdin.once('drain',r));
    f.stdin.end();const code=await new Promise(r=>f.on('close',r));if(code)process.exit(1);await g.b.close()}));
  fs.writeFileSync(dir+'/l.txt',[...Array(n).keys()].map(k=>`file '${k}.mp4'\n`).join(''));
  run(['-f','concat','-i',dir+'/l.txt','-i',dir+'/a.wav','-map','0:v','-map','1:a','-c:v','copy','-af','loudnorm=I=-14:TP=-1.5,aresample=48000','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',out]);console.log(out,N,'frames')})();
