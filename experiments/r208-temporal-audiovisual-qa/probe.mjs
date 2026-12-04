// Read-only diagnostic of exact published beta; observation, not entertainment acceptance.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const kind=process.argv[2],lane=process.argv[3],native=lane==='metal',root=process.cwd(),out=resolve('r208-evidence');
const hash=b=>createHash('sha256').update(b).digest('hex');
const rows=[],errors=[];await mkdir(out,{recursive:true});
process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const source='d7921292749802f470f2c4452b3c24690e3ed08b',artifact=15586726591;
const receipt={source,artifact,kind,lane,physicalDevice:false,rows,errors,status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const worlds=['coastal/aquatic/lean','tropical/balanced/rich','cold/land/rich','temperate/balanced/rich','desert/land/rich'];
const read=page=>page.evaluate(()=>{
 const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls(),k=s.knobs.state,c=s.visual.submittedCamera,canvas=document.getElementById('canvas'),b=canvas.getBoundingClientRect();
 const project=pos=>{if(!c||!pos)return null;const sy=Math.sin(c.yaw),cy=Math.cos(c.yaw),sp=Math.sin(c.pitch),cp=Math.cos(c.pitch),right=[sy,0,-cy],up=[-cy*sp,cp,-sy*sp],forward=[-cy*cp,-sp,-sy*cp],f=Math.tan(Math.PI/8)/Math.max(.25,Math.min(1,c.aspect)),d=pos.map((v,i)=>v-c.eye[i]),dot=q=>q.reduce((n,x,i)=>n+x*d[i],0),z=dot(forward);if(z<=0)return null;return [b.left+(1+dot(right)/z/f/c.aspect)*b.width/2,b.top+(1-dot(up)/z/f)*b.height/2];};
 return {tick:s.tick,phase:s.phase,sampleTick:s.telemetry.tick,telemetry:s.telemetry,roster:w.roster.map(x=>({slot:x.slot,birthTick:x.birthTick,species:x.species,generation:x.generation,energy:x.energy,position:x.position,screenHead:project(x.position),guildSampleTick:x.guildSampleTick})),scene:a.getSceneRecipe(),profile:a.getPresentationProfile().id,mode:s.mode,camera:c,canvas:{cssWidth:b.width,cssHeight:b.height,width:canvas.width,height:canvas.height},backend:a.getCapabilities(),knobs:{family:k.arenaFamily,seed:k.seed,hz:k.targetHz,renderDpr:k.renderDpr,director:k.autoDirector,surprises:k.autoSurprises,audio:k.audioEnabled,cues:k.audioCueCount,lastCue:k.audioLastCue,floraRegrow:k.floraRegrow,waterLevel:k.waterLevel,ambientTemp:k.ambientTemp},cycle:w.effective.cycle,graphicsText:document.getElementById('graphics-status')?.textContent};
});
const sample=async page=>{await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});const s=await read(page);assert.equal(s.phase,'running');return s;};
const shot=async(page,row,label)=>{const b=await page.screenshot({path:out+'/'+row.id+'-'+label+'.png'});row.screens[label]={file:row.id+'-'+label+'.png',sha256:hash(b),tick:(await read(page)).tick};};
const id=x=>x.slot+':'+x.birthTick;
const dist=(a,b)=>a&&b?Math.hypot(...a.map((v,i)=>v-b[i])):null;
function summarize(samples){
 const tracks=new Map(),events={appeared:0,disappeared:0},intervals=[];
 for(let i=0;i<samples.length;i++){
  const s=samples[i],a=i?samples[i-1]:null;if(a&&a.sampleTick===s.sampleTick)continue;
  const prior=new Map((a?.roster??[]).map(r=>[id(r),r])),now=new Map(s.roster.map(r=>[id(r),r]));
  if(a){events.appeared+=[...now.keys()].filter(k=>!prior.has(k)).length;events.disappeared+=[...prior.keys()].filter(k=>!now.has(k)).length;}
  for(const [k,r] of now){let t=tracks.get(k);if(!t){t={identity:k,species:r.species,firstTick:s.sampleTick,lastTick:s.sampleTick,firstPosition:r.position,lastPosition:r.position,worldPath:0,screenPath:0,worldIntervals:0,screenIntervals:0,maxScreenStep:0};tracks.set(k,t);}
   if(prior.has(k)&&a){const prev=prior.get(k),d=dist(prev.position,r.position),px=dist(prev.screenHead,r.screenHead);if(d!==null){t.worldPath+=d;t.worldIntervals++;}if(px!==null){t.screenPath+=px;t.screenIntervals++;t.maxScreenStep=Math.max(t.maxScreenStep,px);}intervals.push({identity:k,species:r.species,ticks:s.sampleTick-a.sampleTick,world:d,cssPixels:px});}
   t.lastTick=s.sampleTick;t.lastPosition=r.position;
  }
 }
 return {tracks:[...tracks.values()].map(t=>({...t,netWorld:dist(t.firstPosition,t.lastPosition)})),events,intervals,scope:'sampled head displacement by slot+birthTick; appearances/disappearances are observed roster transitions, not complete event causation'};
}
let browser;
const ctxFor=async(video=false)=>browser.newContext({viewport:kind==='motion'?{width:390,height:844}:{width:1440,height:900},hasTouch:kind==='motion',deviceScaleFactor:1,serviceWorkers:'block',...(video?{recordVideo:{dir:out+'/video',size:{width:390,height:844}}}:{})});
function listen(page,row){page.on('pageerror',e=>row.errors.push(e.message));page.on('response',r=>{if(r.status()>=400)row.httpErrors.push({path:new URL(r.url()).pathname,status:r.status()});});}
const rowFor=id=>({id,status:'NOT_RUN',screens:{},errors:[],httpErrors:[]});
async function startCurated(page,mode='play',backend=native?'webgpu':'webgl2'){
 await page.goto(server.base+'experiences/alife/index.html?sceneLab=1&profile=studio&mode='+mode+'&backend='+backend+'&lang=en&seed=42');await page.locator('#mobile-start').waitFor({state:'visible'});
 await page.locator('#mobile-check-graphics').click();await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);
 const g=await page.evaluate(()=>window.__ARENA_RPC__.getCapabilities());
 if(!await page.locator('#mobile-start-button').isEnabled())return {admitted:false,graphics:g,diagnostics:await page.evaluate(()=>window.__ARENA_RPC__.getDiagnostics())};
 await page.locator('#mobile-start-button').click();return {admitted:true,state:await sample(page)};
}
async function motion(){
 for(const world of worlds){
  const row={...rowFor(world.split('/')[0]),world,samples:[]};let ctx,page,video;
  try{
   ctx=await ctxFor(true);page=await ctx.newPage();video=page.video();listen(page,row);
   await page.goto(server.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+(native?'webgpu':'webgl2')+'&lang=en&starter='+world);
   await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#scene-starter').selectOption(world);await page.locator('#mobile-start-button').click();
   const s=await sample(page);assert.equal(s.profile,'observe-lite');assert.equal(s.scene.starter,world);assert.equal(s.backend.activeBackend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(s.knobs.seed,42);
   row.samples.push(s);await shot(page,row,'start');
   const start=performance.now();
   while(performance.now()-start<30000){
    await page.waitForTimeout(1000);const x=await read(page);assert.equal(x.phase,'running');row.samples.push(x);await save();
   }
   await shot(page,row,'end');row.elapsedMs=performance.now()-start;
   assert.ok(row.samples.at(-1).sampleTick>row.samples[0].sampleTick);
   row.motion=summarize(row.samples);
   assert.ok(row.motion.tracks.length&&row.motion.intervals.length);
   assert.deepEqual(row.errors,[]);assert.deepEqual(row.httpErrors,[]);row.status='PASS_MEASUREMENT_NOT_ACTIVITY_ACCEPTANCE';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+row.id+'-failure.png'}).catch(()=>{});}
  finally{await ctx?.close();if(video){try{const file=out+'/'+row.id+'.webm';await video.saveAs(file);row.video={file:row.id+'.webm',sha256:hash(await readFile(file))};}catch(e){row.videoError=String(e);}}rows.push(row);await save();}
 }
 assert.equal(rows.filter(r=>r.status==='PASS_MEASUREMENT_NOT_ACTIVITY_ACCEPTANCE'&&r.video).length,5);
}
async function graphicsAndFamilies(){
 for(const requested of ['auto','webgpu','webgl2']){
  const row={...rowFor('backend-'+requested),requested};let ctx,page;
  try{ctx=await ctxFor();page=await ctx.newPage();listen(page,row);row.result=await startCurated(page,'play',requested);
   if(row.result.admitted){const a=row.result.state.backend.activeBackend;assert.ok(a==='webgpu'||a==='cpu-wasm-webgl2');if(requested==='webgpu')assert.equal(a,'webgpu');if(requested==='webgl2')assert.equal(a,'cpu-wasm-webgl2');if(native&&requested==='auto')assert.equal(a,'webgpu');await shot(page,row,'running');}
   else{assert.equal(requested,'webgpu','auto or explicit compatibility unable to start');assert.equal(row.result.graphics.activeBackend,null);if(native)throw Error('Native Metal strict GPU not admitted');const bytes=await page.screenshot({path:out+'/'+row.id+'-not-admitted.png'});row.screens['not-admitted']={file:row.id+'-not-admitted.png',sha256:hash(bytes)};}
   row.status='PASS_MEASUREMENT';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+row.id+'-failure.png'}).catch(()=>{});}
  finally{await ctx?.close();rows.push(row);await save();}
 }
 const row={...rowFor('seven-arena-families'),families:[]};let ctx,page;
 try{
  ctx=await ctxFor();page=await ctx.newPage();listen(page,row);const result=await startCurated(page);assert.ok(result.admitted);row.initial=result.state;
  if(!await page.locator('#hud-right').isVisible())await page.locator('#panel-world').click();
  const section=page.locator('#world-families');if(!await section.evaluate(e=>e.open))await section.locator(':scope > summary').click();
  for(let f=0;f<7;f++){
   await page.locator('#fam-'+f).click();await page.waitForFunction(x=>window.__ARENA_RPC__.getState().knobs.state.arenaFamily===x,f);
   // Reset after changing geometry to avoid carrying creatures into a changed boundary.
   await page.evaluate(()=>window.__ARENA_RPC__.resetEcosystem());
   await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='running'&&window.__ARENA_RPC__.getState().telemetry.tick>=30,null,{timeout:120000});
   const s=await read(page);assert.equal(s.knobs.family,f);assert.equal(s.phase,'running');row.families.push({family:f,state:s});
   await shot(page,row,'family-'+f);
  }
  assert.equal(row.families.length,7);assert.deepEqual(row.errors,[]);assert.deepEqual(row.httpErrors,[]);row.status='PASS_MEASUREMENT';
 }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+row.id+'-failure.png'}).catch(()=>{});}
 finally{await ctx?.close();rows.push(row);await save();}
 assert.equal(rows.filter(x=>x.status==='PASS_MEASUREMENT').length,4);
}
async function audio(){
 const row={...rowFor('studio-audio'),segments:[]};let ctx,page;
 try{
  ctx=await ctxFor();page=await ctx.newPage();listen(page,row);
  // Tap the real post-compressor signal in the actual page; inaudible parallel
  // measurement path. No replacement oscillators or forced audio activation.
  await page.addInitScript(()=>{window.__r208pcm=[];window.__r208Audio=null;const proto=(window.AudioContext||window.webkitAudioContext)?.prototype;if(!proto)return;const orig=proto.createDynamicsCompressor;proto.createDynamicsCompressor=function(...args){const n=orig.apply(this,args);const processor=this.createScriptProcessor(4096,1,1),sink=this.createGain();sink.gain.value=0;n.connect(processor);processor.connect(sink);sink.connect(this.destination);processor.onaudioprocess=e=>{if(window.__r208pcm.length<700)window.__r208pcm.push(Array.from(e.inputBuffer.getChannelData(0)));};window.__r208Audio={ctx:this,processor,sink};return n;};});
  const result=await startCurated(page);assert.ok(result.admitted);row.initial=result.state;
  if(!await page.locator('#hud-left').isVisible())await page.locator('#panel-life').click();
  const panel=page.locator('#life-director');if(!await panel.evaluate(e=>e.open))await panel.locator(':scope > summary').click();
  assert.equal((await read(page)).knobs.audio,false);
  await page.locator('#btn-audio').click();
  await page.waitForFunction(()=>window.__r208Audio?.ctx.state==='running'&&window.__ARENA_RPC__.getState().knobs.state.audioCueCount>0,null,{timeout:60000});
  row.sampleRate=await page.evaluate(()=>window.__r208Audio.ctx.sampleRate);
  const mark=async()=>page.evaluate(()=>({blocks:window.__r208pcm.length,context:window.__r208Audio.ctx.state,state:window.__ARENA_RPC__.getState().knobs.state,tick:window.__ARENA_RPC__.getState().tick}));
  async function segment(name,ms){const a=await mark();await page.waitForTimeout(ms);const b=await mark();row.segments.push({name,from:a.blocks,to:b.blocks,cuesBefore:a.state.audioCueCount,cuesAfter:b.state.audioCueCount,tickBefore:a.tick,tickAfter:b.tick,enabled:b.state.audioEnabled,context:b.context});}
  await segment('normal',8000);await page.locator('#audio-level').selectOption('0.10');await segment('quiet',5000);
  await page.locator('#btn-pause').click();await page.waitForTimeout(1000);await segment('paused',2500);
  await page.locator('#btn-pause').click();await segment('resumed',5000);
  await page.locator('#btn-audio').click();await page.waitForTimeout(1000);await segment('muted',2500);
  const pcm=await page.evaluate(()=>window.__r208pcm.flat());assert.ok(pcm.length>row.sampleRate*10);
  const wave=Buffer.alloc(44+pcm.length*2);wave.write('RIFF',0);wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(row.sampleRate,24);wave.writeUInt32LE(row.sampleRate*2,28);wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(pcm.length*2,40);
  pcm.forEach((v,i)=>wave.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(v*32767))),44+i*2));await writeFile(out+'/studio-audio-tap.wav',wave);row.audio={file:'studio-audio-tap.wav',sha256:hash(wave),samples:pcm.length,scope:'actual compressor output, not microphone/speaker or physical-device acoustics'};
  for(const s of row.segments){const v=pcm.slice(s.from*4096,s.to*4096);s.samples=v.length;s.peak=v.reduce((m,x)=>Math.max(m,Math.abs(x)),0);s.rms=Math.sqrt(v.reduce((n,x)=>n+x*x,0)/Math.max(v.length,1));s.clipping=v.filter(x=>Math.abs(x)>=.999).length;}
  await shot(page,row,'muted');
  assert.ok(row.segments.find(x=>x.name==='normal').peak>0,'no actual signal observed');
  assert.ok(row.segments.find(x=>x.name==='paused').cuesBefore===row.segments.find(x=>x.name==='paused').cuesAfter);
  assert.ok(row.segments.find(x=>x.name==='muted').cuesBefore===row.segments.find(x=>x.name==='muted').cuesAfter);
  assert.deepEqual(row.errors,[]);row.status='PASS_SIGNAL_MEASUREMENT_NOT_LISTENING_ACCEPTANCE';
 }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/audio-failure.png'}).catch(()=>{});}
 finally{await ctx?.close();rows.push(row);await save();}
 assert.equal(row.status,'PASS_SIGNAL_MEASUREMENT_NOT_LISTENING_ACCEPTANCE');
}
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 receipt.browserVersion=browser.version();await ({motion,graphics:graphicsAndFamilies,audio}[kind])();receipt.status='PASS_DIAGNOSTIC_EXECUTION';
}finally{await browser?.close();await server.close();await save();}
