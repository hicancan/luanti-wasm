// Usage: STUDEV=/abs/studev DIST=/abs/staged/dist CHROME=/abs/chrome OUT=/abs/rows node replay.mjs LABEL [LAUNCHER]
// Diagnostic temp staging modifies ONLY the worker prelude (same both arms) and,
// for the candidate, the requested launcher. No change to production files, WASM, packs or gameplay.
import assert from 'node:assert/strict';
import { mkdtemp, rm, cp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os'; import { resolve,join } from 'node:path';
import { createHash } from 'node:crypto';
const [label,launcher]=process.argv.slice(2), {STUDEV,DIST,CHROME,OUT}=process.env;
const matched=process.env.MATCHED==='1';
assert(label && STUDEV && DIST && CHROME && OUT);
const path=n=>new URL(n,import.meta.url);
const cfg=JSON.parse(await readFile(path('protocol.json')));
const supplement=matched?JSON.parse(await readFile(path('matched-protocol.json'))):null;
const {chromium,devices}=await import(join(STUDEV,'node_modules/playwright-core/index.mjs'));
const {serveWorld}=await import(join(STUDEV,'scripts/smoke/world-origin.mjs'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const probe=await readFile(path('gl-observer.js'),'utf8');
const tmp=await mkdtemp(join(tmpdir(),'world-frame-probe-'));
let server,browser;const r={label,matched,device:cfg.device,probeSha:hash(probe),when:new Date().toISOString()};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await mkdir(OUT,{recursive:true});
try {
  await cp(DIST,tmp,{recursive:true});
  const p=join(tmp,'world/assets',cfg.engine);
  const manifest=JSON.parse(await readFile(join(tmp,'world/release.json')));
  for(const k of ['engine','world','places','bridge'])assert.equal(cfg[k],manifest[k]);
  for(const [k,file] of [['world','world.pack'],['places','places.json'],['bridge','bridge.pack']])
    assert.equal(hash(await readFile(join(tmp,'world/assets',cfg[k],file))),cfg[k]);
  r.release=manifest; r.wasmSha=hash(await readFile(join(p,'luanti.wasm')));
  if(launcher) await cp(resolve(launcher),join(p,'launcher.js'));
  r.launcherSha=hash(await readFile(join(p,'launcher.js')));
  if(matched){
    // Diagnostic only, same in A and B. Never migrate or modify an existing world.
    const script=await readFile(join(p,'launcher.js'),'utf8');
    await writeFile(join(p,'launcher.js'),script+'\n;{const orig=LuantiLauncher.prototype.launch; LuantiLauncher.prototype.launch=function(...args){this.overrideConf("time_speed","0");return orig.apply(this,args)};}\n');
  }
  const worker=await readFile(join(p,'worker.js'),'utf8');
  await writeFile(join(p,'worker.js'),probe+'\n'+worker);
  server=await serveWorld(tmp,join(STUDEV,'edgeone.json'));
  browser=await chromium.launch({executablePath:CHROME,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  r.browser=browser.version();assert.equal(Number(r.browser.split('.')[0]),cfg.browserMajor);
  const gpu=await browser.newBrowserCDPSession();
  r.renderer=(await gpu.send('SystemInfo.getInfo')).gpu.auxAttributes.glRenderer;
  assert.match(r.renderer,/SwiftShader/i);
  async function memory() {
    const pids=(await gpu.send('SystemInfo.getProcessInfo')).processInfo;
    const stats=await Promise.all(pids.map(async({id,type,cpuTime})=>{
      try {const s=await readFile('/proc/'+id+'/smaps_rollup','utf8');
        return {type,cpuTime,pssKiB:Number(/^Pss:\s+(\d+)/m.exec(s)[1]),rssKiB:Number(/^Rss:\s+(\d+)/m.exec(s)[1])};
      }catch{return {type,cpuTime,unreadable:true};}
    }));
    return {processes:stats,pssKiB:stats.some(x=>x.unreadable)?null:stats.reduce((a,p)=>a+p.pssKiB,0)};
  }
  const context=await browser.newContext({...devices[cfg.device],serviceWorkers:'block',locale:'zh-CN'});
  await context.addInitScript(({probe})=>{
    globalThis.__worldPerfFrames=[]; globalThis.__worldPerfEvents=[]; globalThis.__worldPerfRaf=0;
    const Native=Worker;
    globalThis.Worker=class extends Native { constructor(...a){super(...a);this.addEventListener('message',e=>{
      if(e.data?.worldPerfFrames)globalThis.__worldPerfFrames.push(...e.data.worldPerfFrames);
    });} };
    const raf=requestAnimationFrame;
    window.requestAnimationFrame=function(cb) {
      if(cb.name==='consoleUpdate')return raf.call(window,t=>{++globalThis.__worldPerfRaf;cb(t);});
      return raf.call(window,cb);
    };
    // postMessage is local to the worker that owns the offscreen GL context.
    window.addEventListener('studev:world-state',e=>{
      if(e.detail.type!=='progress')globalThis.__worldPerfEvents.push({...e.detail,at:performance.timeOrigin+performance.now()});
    });
  },{probe});
  await context.addInitScript({content:probe});
  const page=await context.newPage(); const cdp=await context.newCDPSession(page);
  r.pageErrors=[];page.on('pageerror',e=>r.pageErrors.push(String(e)));
  await page.goto(server.origin+'/world/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>__worldPerfEvents.some(e=>e.type==='player-ready'),null,{timeout:120000});
  const frame=page.frames().find(f=>new URL(f.url()).pathname==='/world/runtime/');assert(frame);
  const canvas=frame.locator('#canvas');const box=await canvas.boundingBox();assert(box);
  r.viewport=await page.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]);
  await sleep(supplement?.warmupMs??cfg.warmupMs);
  async function stamp(){return frame.evaluate(()=>({epoch:performance.timeOrigin+performance.now(),consoleRaf:__worldPerfRaf,
    wasmMemory:typeof HEAPU8!=='undefined'?HEAPU8.buffer.byteLength:null}));}
  r.before=await memory(); r.idleStart=await stamp();
  await sleep(supplement?.idleMs??cfg.idleMs);r.idleEnd=await stamp();
  const latest=()=>page.evaluate(()=>__worldPerfEvents.filter(e=>e.type==='position').at(-1));
  r.spawn=(await latest()).position;assert.deepEqual(r.spawn,cfg.expectedSpawn);
  const f=cfg.finger, x=box.x+box.width*f.x, y=box.y+box.height*f.y, dy=Math.min(f.dyMax,box.height*f.dyFraction);
  const touch=(type,d)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:y-d,id:1,radiusX:5,radiusY:5,force:1}]});
  r.input={box,x,y,dy};r.touchStart=await stamp();
  await touch('touchStart',0);
  try{for(let i=1;i<=f.steps;i++){await touch('touchMove',dy*i/f.steps);await sleep(f.stepMs);}
    r.moveStart=await stamp();await sleep(cfg.moveMs);r.moveEnd=await stamp();
  }finally{await touch('touchEnd',0);}
  await sleep(1000);
  r.after=await memory();r.events=await page.evaluate(()=>__worldPerfEvents);
  r.frames=await frame.evaluate(()=>__worldPerfFrames);r.end=(await latest()).position;
  assert(Math.abs(r.end[0]-r.spawn[0])<=0.1 && r.end[2]-r.spawn[2]>=1);
  for(const [k,a,b] of [['idle',r.idleStart,r.idleEnd],['move',r.moveStart,r.moveEnd]]) {
    const rows=r.frames.filter(v=>v[0]>=a.epoch && v[0]<=b.epoch);
    const dt=rows.slice(1).map((v,i)=>v[0]-rows[i][0]).sort((a,b)=>a-b);
    assert(dt.length>=4,'insufficient native flushes: '+dt.length);
    assert(rows.every(v=>v[1]>0),'unexpected zero draw submission');
    const dims=[...new Set(rows.map(v=>v.slice(2,4).join('x')))];assert.equal(dims.length,1);
    const q=frac=>dt[Math.ceil(dt.length*frac)-1];
    r[k]={intervals:dt.length,p50:q(.5),p95:q(.95),min:dt[0],max:dt.at(-1),drawsMean:rows.reduce((s,v)=>s+v[1],0)/rows.length,consoleRaf:b.consoleRaf-a.consoleRaf,dims:dims[0],ms:b.epoch-a.epoch};
  }
  r.ok=true;
} catch(e) { r.error=String(e.stack??e);process.exitCode=1; }
finally { await browser?.close();await server?.close();await rm(tmp,{recursive:true,force:true});await writeFile(join(OUT,label+'.json'),JSON.stringify(r)+'\n');console.log(label,r.idle,r.move,r.end,r.error||'');}
