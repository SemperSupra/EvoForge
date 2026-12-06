// R229 actual product audio, not synthesized test audio.
import assert from 'node:assert/strict';import {chromium,webkit} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r232-evidence'),H=b=>createHash('sha256').update(b).digest('hex');await mkdir(out,{recursive:true});process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,lane,physicalDevice:false,scope:'real post-compressor PCM and telemetry cue receipts; no listening or human acceptance',segments:[],errors:[],status:'NOT_RUN',design:{seed:42,world:'cold/land/rich',clipThreshold:.999,maxSilenceRms:.0001,minActiveRms:.0001}};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const browser=await (lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='webkit'?{headless:true}:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let ctx,page;
try{
 ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(25000);page.on('pageerror',e=>receipt.errors.push(String(e)));
 await page.addInitScript(()=>{window.__r229={blocks:[],timing:[],cues:[],audio:null};const proto=(window.AudioContext||window.webkitAudioContext)?.prototype;if(!proto)return;const orig=proto.createDynamicsCompressor;
  proto.createDynamicsCompressor=function(...args){const n=orig.apply(this,args),processor=this.createScriptProcessor(4096,1,1),sink=this.createGain();sink.gain.value=0;n.connect(processor);processor.connect(sink);sink.connect(this.destination);processor.onaudioprocess=e=>{const r=window.__r229;if(r.blocks.length<1000){r.blocks.push(Array.from(e.inputBuffer.getChannelData(0)));r.timing.push({playbackTime:e.playbackTime,contextTime:this.currentTime,wallMs:performance.now()});}};window.__r229.audio={ctx:this,processor,sink};return n;};
 });
 await page.goto(server.base+'experiences/alife/index.html?sceneLab=1&profile=studio&mode=play&backend='+(native?'webgpu':'webgl2')+'&lang=en&seed=42');
 await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#mobile-check-graphics').click();await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled&&!document.getElementById('scene-lab').disabled);
 await page.locator('#scene-starter').selectOption('cold/land/rich');await page.locator('#scene-seed').fill('42');await page.locator('#mobile-start-button').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
 const read=()=>page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),k=s.knobs.state,r=window.__r229;return {phase:s.phase,tick:s.tick,sampleTick:s.telemetry.tick,scene:a.getSceneRecipe(),backend:a.getCapabilities().activeBackend,enabled:k.audioEnabled,count:k.audioCueCount,last:k.audioLastEvidence,context:r.audio?.ctx.state??null,blocks:r.blocks.length};});
 const start=await read();assert.equal(start.phase,'running');assert.equal(start.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(start.enabled,false);assert.equal(start.context,null);assert.equal(start.count,0);
 await page.evaluate(()=>{const r=window.__r229,el=document.getElementById('audio-status');let count=0;new MutationObserver(()=>{const s=window.__ARENA_RPC__.getState(),e=s.knobs.state.audioLastEvidence;if(e&&e.count>count){count=e.count;r.cues.push({e,visible:el.textContent,wallMs:performance.now(),contextTime:r.audio?.ctx.currentTime??null,sampleTick:s.telemetry.tick});}}).observe(el,{childList:true,subtree:true,characterData:true});});
 if(!await page.locator('#hud-left').isVisible())await page.locator('#panel-life').click();const panel=page.locator('#life-director');if(!await panel.evaluate(e=>e.open))await panel.locator(':scope > summary').click();
 await page.waitForTimeout(1000);assert.equal((await read()).context,null);
 await page.locator('#btn-audio').click();await page.waitForFunction(()=>window.__r229.audio?.ctx.state==='running'&&window.__ARENA_RPC__.getState().knobs.state.audioCueCount>0,null,{timeout:60000});
 receipt.sampleRate=await page.evaluate(()=>window.__r229.audio.ctx.sampleRate);
 async function seg(name,ms){const a=await read();await page.waitForTimeout(ms);const b=await read();receipt.segments.push({name,from:a.blocks,to:b.blocks,start:a,end:b});await save();}
 await seg('normal',8000);await page.locator('#audio-level').selectOption('0.10');await seg('quiet',5000);
 await page.locator('#btn-pause').click();await page.waitForTimeout(1000);await seg('paused',2500);
 await page.locator('#btn-pause').click();await seg('resumed',5000);
 await page.locator('#btn-audio').click();await page.waitForTimeout(1000);await seg('muted',2500);
 const result=await page.evaluate(()=>({pcm:window.__r229.blocks.flat(),timing:window.__r229.timing,cues:window.__r229.cues}));
 const {pcm,timing,cues}=result;assert.ok(pcm.length>receipt.sampleRate*10);assert.equal(pcm.length,timing.length*4096);
 assert.ok(cues.length>0);const final=await read();assert.equal(cues.length,final.count);assert.equal(final.enabled,false);
 const meanings={activity:'activity',birth:'population increase',loss:'population decrease',bond:'bond count increase',bloom:'flora energy increase'};
 for(let i=0;i<cues.length;i++){const c=cues[i],e=c.e;assert.equal(e.schema,'evoforge.telemetry-cue.v1');assert.equal(e.count,i+1);assert.equal(e.meaning,meanings[e.legacyKind]);assert.ok(c.visible.includes(e.meaning));assert.equal(e.sample.tick,c.sampleTick);assert.ok(Math.abs(c.contextTime-e.audioTime)<.25);
  let kind='activity',delta=0,sp=e.sample.tick%6;if(e.previous){for(let j=0;j<6;j++){const d=e.sample.populations[j]-e.previous.populations[j];if(Math.abs(d)>Math.abs(delta)){sp=j;delta=d;}}if(delta>0)kind='birth';else if(delta<0)kind='loss';else if(e.sample.bonds>e.previous.bonds)kind='bond';else if(e.sample.energy>e.previous.energy*1.08)kind='bloom';}
  if(kind==='activity'&&!e.sample.populations[sp])sp=e.sample.populations.findIndex(n=>n>0);
  assert.equal(e.legacyKind,kind);assert.equal(e.delta,delta);assert.equal(e.species,sp);
 }
 receipt.cues=cues;receipt.timing=timing;
 const wave=Buffer.alloc(44+pcm.length*2);wave.write('RIFF',0);wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(receipt.sampleRate,24);wave.writeUInt32LE(receipt.sampleRate*2,28);wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(pcm.length*2,40);
 pcm.forEach((v,i)=>{assert.ok(Number.isFinite(v));wave.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(v*32767))),44+i*2);});await writeFile(out+'/actual-postmix.wav',wave);receipt.audio={file:'actual-postmix.wav',sha256:H(wave),samples:pcm.length};
 for(const s of receipt.segments){const v=pcm.slice(s.from*4096,s.to*4096);assert.ok(v.length>0);s.samples=v.length;s.peak=v.reduce((m,x)=>Math.max(m,Math.abs(x)),0);s.rms=Math.sqrt(v.reduce((n,x)=>n+x*x,0)/v.length);s.clipping=v.filter(x=>Math.abs(x)>=receipt.design.clipThreshold).length;s.cues=s.end.count-s.start.count;assert.equal(s.clipping,0);if(['muted','paused'].includes(s.name)){assert.equal(s.cues,0);assert.ok(s.rms<=receipt.design.maxSilenceRms);if(s.name==='paused')assert.equal(s.start.tick,s.end.tick);}else if(s.name==='normal'){assert.ok(s.rms>=receipt.design.minActiveRms&&s.cues>0);}}
 const f='audio-muted.png',bytes=await page.screenshot({path:out+'/'+f});receipt.screen={file:f,sha256:H(bytes)};
 assert.deepEqual(receipt.errors,[]);receipt.status='PASS_SIGNAL_AND_CUE_DIAGNOSTIC';console.log(JSON.stringify({lane,cueKinds:cues.reduce((a,c)=>(a[c.e.meaning]=(a[c.e.meaning]||0)+1,a),{}),segments:receipt.segments.map(s=>({name:s.name,rms:s.rms,peak:s.peak,clipping:s.clipping,cues:s.cues})),samples:pcm.length},null,2));
}catch(e){receipt.error=String(e);receipt.status='FAIL';await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx?.close();await browser.close();await server.close();await save();}
