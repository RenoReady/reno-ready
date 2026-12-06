// node render.js stills 1,5,9   → still-*.jpg      node render.js video → frames piped to ffmpeg → silent.mp4
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path');
const dir=__dirname, FPS=30, DUR=26;
(async()=>{const b=await chromium.launch({args:['--allow-file-access-from-files']}); const p=await b.newPage({viewport:{width:720,height:1560}});
p.on('pageerror',e=>console.error('PAGE ERROR',e.message));
await p.goto('file://'+path.join(dir,'index.html')+'?render=1'); await p.waitForFunction('window.__ready===true');
const mode=process.argv[2];
if(mode==='stills'){ for(const t of process.argv[3].split(',')){ await p.evaluate(t=>window.seek(+t),t); await p.screenshot({path:`${dir}/still-${t}.jpg`,type:'jpeg',quality:85}); } }
else { const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',String(FPS),'-c:v','mjpeg','-i','-','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p',`${dir}/silent.mp4`],{stdio:['pipe','inherit','inherit']});
  for(let i=0;i<FPS*DUR;i++){ await p.evaluate(t=>window.seek(t),i/FPS); const buf=await p.screenshot({type:'jpeg',quality:95}); if(!ff.stdin.write(buf)) await new Promise(r=>ff.stdin.once('drain',r)); if(i%150===0) console.log('frame',i); }
  ff.stdin.end(); await new Promise(r=>ff.on('close',r)); }
await b.close();})();
