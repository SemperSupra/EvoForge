import assert from 'node:assert/strict';import {chromium,webkit} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r246-evidence'),H=b=>createHash('sha256').update(b).digest('hex'),rows=[];
await mkdir(out,{recursive:true});assert.equal(H(await readFile('paired/r197/dist/experiences/alife/index.html')),'d3e3b9847e176ce2cdafd1a0d389902cec7e6ec9c9c937d4a8e6ea373a0fd37a');
process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const design={world:'tropical/balanced/rich',viewport:{width:390,height:844},lang:'en',warmup:90,span:720,sampleInterval:30,minTickRate:9.6,minRelativeTickRate:.85,boundaryTolerance:.04,scope:'hosted browser cadence, not physical FPS; separate matched runs, no cross-backend ecology identity claim'};
const receipt={source:process.env.GITHUB_SHA,lane,physicalDevice:false,design,rows,status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const browser=await (lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='webkit'?{headless:true}:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const read=p=>p.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls(),v=a.getNightView();return {tick:s.tick,sampleTick:s.telemetry.tick,phase:s.phase,cycle:w.effective.cycle,view:v,backend:a.getCapabilities().activeBackend,scene:a.getSceneRecipe(),roster:w.roster.map(r=>({slot:r.slot,birthTick:r.birthTick,energy:r.energy})),focus:a.getCreatureFocus(),filter:getComputedStyle(document.getElementById('canvas')).filter,wall:performance.now(),frames:window.__r246frames??0};});
try{
 for(const mode of (lane==='metal'?['auto','off','energy']:['off','auto','energy'])){
  const row={mode,status:'NOT_RUN',samples:[],screens:{},errors:[]};let ctx,page;
  try{
   ctx=await browser.newContext({viewport:design.viewport,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(String(e)));page.setDefaultTimeout(25000);
   await page.addInitScript(()=>{window.__r246frames=0;function frame(){window.__r246frames++;requestAnimationFrame(frame);}requestAnimationFrame(frame);});
   await page.goto(server.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+(native?'webgpu':'webgl2')+'&lang=en&starter='+design.world);
   await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#scene-starter').selectOption(design.world);await page.locator('#mobile-start-button').click();
   await page.waitForFunction(t=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=t;},design.warmup,{timeout:180000});
   await page.evaluate(mode=>window.__ARENA_RPC__.setNightView({mode,autoPalette:'green'}),mode);
   const start=await read(page);assert.equal(start.phase,'running');assert.equal(start.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(start.scene.starter,design.world);row.start=start;
   let t=start.sampleTick;
   const shot=async label=>{const file=mode+'-'+label+'.png',bytes=await page.screenshot({path:out+'/'+file});row.screens[label]={file,sha256:H(bytes)};};
   while(t<start.sampleTick+design.span){
    await page.waitForFunction(target=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.tick>=target;},t+design.sampleInterval,{timeout:30000,polling:50});
    const s=await read(page);assert.equal(s.phase,'running');assert.ok(s.sampleTick>t);assert.equal(s.view.requested,mode);assert.equal(s.backend,start.backend);assert.equal(s.scene.seed,start.scene.seed);
    if(mode==='off'){assert.equal(s.view.effective,'off');assert.equal(s.filter,'none');}
    if(mode==='energy'){assert.equal(s.view.effective,'energy');assert.ok(s.filter.includes('grayscale'));assert.ok(s.view.energy.shown<=128);for(const p of s.view.energy.points){const r=s.roster.find(r=>r.slot===p.slot&&r.birthTick===p.birthTick);assert.ok(r);assert.equal(r.energy,p.energy);}}
    if(mode==='auto'){const phase=s.cycle.phase;assert.ok(Number.isFinite(phase));if(Math.min(Math.abs(phase-.23),Math.abs(phase-.77))>design.boundaryTolerance)assert.equal(s.view.effective,s.cycle.enabled&&(phase<.23||phase>=.77)?'green':'off');assert.equal(s.view.effective==='off',s.filter==='none');if(!row.screens[s.view.effective])await shot(s.view.effective);}
    row.samples.push(s);t=s.sampleTick;await save();
   }
   const end=await read(page);row.tickRate=(end.sampleTick-start.sampleTick)/((end.wall-start.wall)/1000);row.rafRate=(end.frames-start.frames)/((end.wall-start.wall)/1000);row.transitions=row.samples.filter((s,i)=>i&&s.view.effective!==row.samples[i-1].view.effective).map(s=>({tick:s.tick,phase:s.cycle.phase,effective:s.view.effective}));
   assert.ok(row.tickRate>=design.minTickRate,JSON.stringify({mode,tickRate:row.tickRate}));if(mode==='auto'){assert.ok(row.transitions.length>=2);assert.ok(row.screens.green&&row.screens.off);}
   await page.locator('#lite-pause').click();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');const frozen=await read(page);await page.waitForTimeout(1000);const after=await read(page);assert.equal(after.tick,frozen.tick);assert.deepEqual(after.roster,frozen.roster);await shot('paused');assert.deepEqual(row.errors,[]);row.status='PASS_MEASUREMENT_ONLY';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+mode+'-failure.png'}).catch(()=>{});}finally{await ctx?.close();rows.push(row);await save();}
 }
 const off=rows.find(r=>r.mode==='off');for(const r of rows.filter(r=>r.mode!=='off'))r.relativeTickRate=r.tickRate/off.tickRate;
 receipt.status=rows.length===3&&rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')&&rows.filter(r=>r.mode!=='off').every(r=>r.relativeTickRate>=design.minRelativeTickRate)?'PASS_DIAGNOSTIC':'FAIL';
 console.log(JSON.stringify({lane,status:receipt.status,rows:rows.map(r=>({mode:r.mode,status:r.status,error:r.error,tickRate:r.tickRate,relative:r.relativeTickRate,transitions:r.transitions}))},null,2));assert.equal(receipt.status,'PASS_DIAGNOSTIC');
}finally{await browser.close();await server.close();await save();}
