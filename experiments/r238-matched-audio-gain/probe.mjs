// R238 actual product voices, simultaneous pre-master/master/post-compressor measurement; no test synthesis.
import assert from 'node:assert/strict';import {chromium,webkit} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r238-evidence'),H=b=>createHash('sha256').update(b).digest('hex');await mkdir(out,{recursive:true});process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,lane,physicalDevice:false,scope:'matched actual voice sum and master PCM plus post-compressor PCM and truthful cue receipts; no listening or human acceptance',segments:[],errors:[],status:'NOT_RUN',design:{seed:42,world:'cold/land/rich',clipThreshold:.999,maxSilenceRms:.0001,minActiveRms:.0001,gainTolerance:.01,minReferenceRms:.001,minMatchedBlocks:2,settleMs:500,levels:[.10,.20,.32]}};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const browser=await (lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='webkit'?{headless:true}:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let ctx,page;
try{
 ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(25000);page.on('pageerror',e=>receipt.errors.push(String(e)));
 await page.addInitScript(()=>{
  window.__r229={blocks:[],ref:[],masterBlocks:[],timing:[],cues:[],audio:null,voiceConnections:0};
  const proto=(window.AudioContext||window.webkitAudioContext)?.prototype;if(!proto)return;
  const orig=proto.createDynamicsCompressor,connect=AudioNode.prototype.connect;
  // Original audible graph is preserved. Three synchronized, inaudible observation channels.
  AudioNode.prototype.connect=function(destination,...args){
   const result=connect.call(this,destination,...args);const r=window.__r229,a=r.audio;
   if(a&&destination===a.limiter&&this instanceof GainNode&&!a.master){a.master=this;connect.call(this,a.merge,0,1);}
   else if(a?.master&&destination===a.master&&this instanceof GainNode){connect.call(this,a.reference);r.voiceConnections++;}
   return result;
  };
  proto.createDynamicsCompressor=function(...args){
   const limiter=orig.apply(this,args),reference=this.createGain(),merge=this.createChannelMerger(3),processor=this.createScriptProcessor(4096,3,1),sink=this.createGain();
   reference.gain.value=1;merge.channelInterpretation='discrete';processor.channelInterpretation='discrete';sink.gain.value=0;
   connect.call(reference,merge,0,0);connect.call(limiter,merge,0,2);connect.call(merge,processor);connect.call(processor,sink);connect.call(sink,this.destination);
   processor.onaudioprocess=e=>{const r=window.__r229;if(r.blocks.length<1000){r.ref.push(Array.from(e.inputBuffer.getChannelData(0)));r.masterBlocks.push(Array.from(e.inputBuffer.getChannelData(1)));r.blocks.push(Array.from(e.inputBuffer.getChannelData(2)));r.timing.push({playbackTime:e.playbackTime,contextTime:this.currentTime,wallMs:performance.now()});}};
   window.__r229.audio={ctx:this,limiter,reference,merge,processor,sink,master:null};return limiter;
  };
 });
 await page.goto(server.base+'experiences/alife/index.html?sceneLab=1&profile=studio&mode=play&backend='+(native?'webgpu':'webgl2')+'&lang=en&seed=42');
 await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#mobile-check-graphics').click();await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled&&!document.getElementById('scene-lab').disabled);
 await page.locator('#scene-starter').selectOption('cold/land/rich');await page.locator('#scene-seed').fill('42');await page.locator('#mobile-start-button').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
 const read=()=>page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),k=s.knobs.state,r=window.__r229;return {phase:s.phase,tick:s.tick,sampleTick:s.telemetry.tick,scene:a.getSceneRecipe(),backend:a.getCapabilities().activeBackend,enabled:k.audioEnabled,count:k.audioCueCount,last:k.audioLastEvidence,context:r.audio?.ctx.state??null,blocks:r.blocks.length,level:Number(document.getElementById('audio-level').value),graphAdmitted:!!r.audio?.master,voiceConnections:r.voiceConnections};});
 const start=await read();assert.equal(start.phase,'running');assert.equal(start.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(start.enabled,false);assert.equal(start.context,null);assert.equal(start.count,0);
 await page.evaluate(()=>{const r=window.__r229,el=document.getElementById('audio-status');let count=0;new MutationObserver(()=>{const s=window.__ARENA_RPC__.getState(),e=s.knobs.state.audioLastEvidence;if(e&&e.count>count){count=e.count;r.cues.push({e,visible:el.textContent,wallMs:performance.now(),contextTime:r.audio?.ctx.currentTime??null,sampleTick:s.telemetry.tick});}}).observe(el,{childList:true,subtree:true,characterData:true});});
 if(!await page.locator('#hud-left').isVisible())await page.locator('#panel-life').click();const panel=page.locator('#life-director');if(!await panel.evaluate(e=>e.open))await panel.locator(':scope > summary').click();
 await page.waitForTimeout(1000);assert.equal((await read()).context,null);
 await page.locator('#btn-audio').click();await page.waitForFunction(()=>window.__r229.audio?.ctx.state==='running'&&window.__ARENA_RPC__.getState().knobs.state.audioCueCount>0,null,{timeout:60000});
 receipt.sampleRate=await page.evaluate(()=>window.__r229.audio.ctx.sampleRate);
 async function seg(name,ms){const a=await read();await page.waitForTimeout(ms);const b=await read();receipt.segments.push({name,from:a.blocks,to:b.blocks,start:a,end:b});await save();}
 assert.equal((await read()).graphAdmitted,true);await page.waitForTimeout(500);await seg('normal',8000);await page.locator('#audio-level').selectOption('0.10');await page.waitForTimeout(500);await seg('quiet',8000);await page.locator('#audio-level').selectOption('0.32');await page.waitForTimeout(500);await seg('higher',8000);
 await page.locator('#btn-pause').click();await page.waitForTimeout(1000);await seg('paused',2500);
 await page.locator('#btn-pause').click();await seg('resumed',5000);
 await page.locator('#btn-audio').click();await page.waitForTimeout(1000);await seg('muted',2500);
 const result=await page.evaluate(()=>({pcm:window.__r229.blocks.flat(),reference:window.__r229.ref.flat(),master:window.__r229.masterBlocks.flat(),timing:window.__r229.timing,cues:window.__r229.cues}));
 const {pcm,reference,master,timing,cues}=result;assert.equal(reference.length,pcm.length);assert.equal(master.length,pcm.length);assert.ok(pcm.length>receipt.sampleRate*10);assert.equal(pcm.length,timing.length*4096);
 assert.ok(cues.length>0);const final=await read();assert.equal(cues.length,final.count);assert.equal(final.enabled,false);
 const meanings={activity:'activity',birth:'population increase',loss:'population decrease',bond:'bond count increase',bloom:'flora energy increase'};
 for(let i=0;i<cues.length;i++){const c=cues[i],e=c.e;assert.equal(e.schema,'evoforge.telemetry-cue.v1');assert.equal(e.count,i+1);assert.equal(e.meaning,meanings[e.legacyKind]);assert.ok(c.visible.includes(e.meaning));assert.equal(e.sample.tick,c.sampleTick);assert.ok(Math.abs(c.contextTime-e.audioTime)<.25);
  let kind='activity',delta=0,sp=e.sample.tick%6;if(e.previous){for(let j=0;j<6;j++){const d=e.sample.populations[j]-e.previous.populations[j];if(Math.abs(d)>Math.abs(delta)){sp=j;delta=d;}}if(delta>0)kind='birth';else if(delta<0)kind='loss';else if(e.sample.bonds>e.previous.bonds)kind='bond';else if(e.sample.energy>e.previous.energy*1.08)kind='bloom';}
  if(kind==='activity'&&!e.sample.populations[sp])sp=e.sample.populations.findIndex(n=>n>0);
  assert.equal(e.legacyKind,kind);assert.equal(e.delta,delta);assert.equal(e.species,sp);
 }
 receipt.cues=cues;receipt.timing=timing;receipt.graph={matchedActualVoiceConnections:final.voiceConnections,admitted:final.graphAdmitted};assert.ok(final.graphAdmitted&&final.voiceConnections>=cues.length);
 const wave=Buffer.alloc(44+pcm.length*2);wave.write('RIFF',0);wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(receipt.sampleRate,24);wave.writeUInt32LE(receipt.sampleRate*2,28);wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(pcm.length*2,40);
 pcm.forEach((v,i)=>{assert.ok(Number.isFinite(v));wave.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(v*32767))),44+i*2);});await writeFile(out+'/actual-postmix.wav',wave);receipt.audio={file:'actual-postmix.wav',sha256:H(wave),samples:pcm.length};
 const matched=Buffer.alloc(44+reference.length*4);matched.write('RIFF',0);matched.writeUInt32LE(matched.length-8,4);matched.write('WAVEfmt ',8);matched.writeUInt32LE(16,16);matched.writeUInt16LE(1,20);matched.writeUInt16LE(2,22);matched.writeUInt32LE(receipt.sampleRate,24);matched.writeUInt32LE(receipt.sampleRate*4,28);matched.writeUInt16LE(4,32);matched.writeUInt16LE(16,34);matched.write('data',36);matched.writeUInt32LE(reference.length*4,40);for(let i=0;i<reference.length;i++){for(const [ch,value] of [[0,reference[i]],[1,master[i]]]){assert.ok(Number.isFinite(value));matched.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(value*32767))),44+i*4+ch*2);}}await writeFile(out+'/actual-matched-voice-master.wav',matched);receipt.matchedAudio={file:'actual-matched-voice-master.wav',sha256:H(matched),samplesPerChannel:reference.length,channels:['actual pre-master voice sum','actual master output']};
 for(const s of receipt.segments){const v=pcm.slice(s.from*4096,s.to*4096);assert.ok(v.length>0);s.samples=v.length;s.peak=v.reduce((m,x)=>Math.max(m,Math.abs(x)),0);s.rms=Math.sqrt(v.reduce((n,x)=>n+x*x,0)/v.length);s.clipping=v.filter(x=>Math.abs(x)>=receipt.design.clipThreshold).length;s.cues=s.end.count-s.start.count;assert.equal(s.clipping,0);if(['muted','paused'].includes(s.name)){assert.equal(s.cues,0);assert.ok(s.rms<=receipt.design.maxSilenceRms);if(s.name==='paused')assert.equal(s.start.tick,s.end.tick);}else if(['normal','quiet','higher'].includes(s.name)){assert.ok(s.rms>=receipt.design.minActiveRms&&s.cues>0);const expected={normal:.20,quiet:.10,higher:.32}[s.name];assert.equal(s.start.level,expected);assert.equal(s.end.level,expected);s.matchedBlocks=[];for(let b=s.from;b<s.to;b++){let rr=0,rm=0,mm=0;for(let j=b*4096;j<(b+1)*4096;j++){const r=reference[j],m=master[j];rr+=r*r;rm+=r*m;mm+=m*m;}const rms=Math.sqrt(rr/4096);if(rms<receipt.design.minReferenceRms)continue;const gain=rm/rr,residual=Math.sqrt(Math.max(0,mm-2*gain*rm+gain*gain*rr)/rr);s.matchedBlocks.push({block:b,referenceRms:rms,gain,residual});}await save();assert.ok(s.matchedBlocks.length>=receipt.design.minMatchedBlocks,'insufficient actual matched signal');assert.ok(s.matchedBlocks.every(b=>Math.abs(b.gain-expected)<=receipt.design.gainTolerance&&b.residual<=.01),JSON.stringify({name:s.name,expected,blocks:s.matchedBlocks}));}}
 const f='audio-muted.png',bytes=await page.screenshot({path:out+'/'+f});receipt.screen={file:f,sha256:H(bytes)};
 assert.deepEqual(receipt.errors,[]);receipt.status='PASS_MATCHED_GAIN_SIGNAL_AND_CUE_DIAGNOSTIC';console.log(JSON.stringify({lane,cueKinds:cues.reduce((a,c)=>(a[c.e.meaning]=(a[c.e.meaning]||0)+1,a),{}),segments:receipt.segments.map(s=>({name:s.name,rms:s.rms,peak:s.peak,clipping:s.clipping,cues:s.cues})),samples:pcm.length},null,2));
}catch(e){receipt.error=String(e);receipt.status='FAIL';await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx?.close();await browser.close();await server.close();await save();}
