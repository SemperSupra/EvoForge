import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/experiences/alife/index.html',import.meta.url),'utf8');
const begin=html.indexOf('const worldControlModel=(()=>{');
const end=html.indexOf('\nlet worldControls=',begin);
if(begin<0||end<begin)throw Error('world control extraction');
const model=new Function('structuredClone',html.slice(begin,end)+'\nreturn worldControlModel;')(structuredClone);
const env={arenaRadius:9.5,lavaRadius:1.1,pillarCount:0,pillarRadius:.9,arenaFamily:0,tick:100,paused:false,roster:[{slot:12,birthTick:4}]};
describe('shared Arena world control model',()=>{
 it('keeps existing ecology as the default and appends the exact uniform ABI',()=>{
  const c=model.create(),f=new Float32Array(188),u=new Uint32Array(f.buffer);f.fill(123,0,144);
  model.pack(c,env,f,u);
  expect(Array.from(f.slice(0,144))).toEqual(Array(144).fill(123));
  expect(Array.from(u.slice(172,176))).toEqual([1,0,0,0]);
  expect(Array.from(f.slice(176,180))).toEqual([1,0,0,1]);
  expect(model.effective(c,env).spawns.every((s:{active:boolean})=>!s.active)).toBe(true);
 });
 it('toggles and relocates each anchor, rejects an invalid footprint atomically',()=>{
  const c=model.create(),a=model.apply(c,{spawn:{species:0,enabled:true,x:5,z:0,spread:.35}},env);
  expect(a.spawns[0].enabled).toBe(true);expect(c.spawns[0].enabled).toBe(false);
  expect(a.spawns.slice(1)).toEqual(c.spawns.slice(1));
  expect(()=>model.apply(a,{spawn:{species:0,x:0,z:0}},env)).toThrow(/footprint/);
  expect(()=>model.apply(a,{expectedRevision:0,spawn:{species:0,enabled:false}},env)).toThrow(/Stale/);
  const disabled=model.apply(a,{spawn:{species:0,enabled:false}},env);
  expect(model.effective(disabled,env).spawns[0].active).toBe(false);
  expect(model.effective(a,{...env,arenaRadius:6.5}).spawns[0].active).toBe(false);
 });
 it('supports all, species and individual scopes; separates attraction and heating',()=>{
  let c=model.apply(model.create(),{laser:{scope:'individual',slot:12,birthTick:4,x:3,z:0,strength:.8,power:1,armed:false}},env);
  const f=new Float32Array(188),u=new Uint32Array(f.buffer);
  model.pack(c,env,f,u);expect(Array.from(u.slice(172,176))).toEqual([3,12,4,1]);expect(f[171]).toBe(0);
  expect(()=>model.apply(c,{laser:{birthTick:5}},env)).toThrow(/incarnation/);
  expect(()=>model.apply(c,{laser:{armed:true}},{...env,paused:true})).toThrow(/Resume/);
  c=model.apply(c,{laser:{armed:true}},env);expect(model.effective(c,env).laser.heating).toBe(1);
  expect(model.effective(c,{...env,paused:true}).laser.heating).toBe(0);
  c=model.apply(c,{laser:{scope:'species',species:2,armed:false}},env);
  model.pack(c,env,f,u);expect(Array.from(u.slice(172,176))).toEqual([2,2,4,1]);
  c=model.apply(c,{laser:{scope:'all'}},env);model.pack(c,env,f,u);expect(u[172]).toBe(1);
  c=model.apply(c,{laser:{scope:'off'}},env);model.pack(c,env,f,u);expect(u[172]).toBe(0);expect(f[171]).toBe(0);
 });
 it('makes daylight deterministic, freezes it and reanchors on period edits',()=>{
  let c=model.apply(model.create(),{cycle:{enabled:true,phase:.5,periodTicks:120}},env);
  expect(model.light(c.cycle,100).irradiance).toBeCloseTo(1);
  expect(model.light(c.cycle,160).irradiance).toBeCloseTo(0);
  expect(model.light(c.cycle,160).light).toBeLessThan(.25);
  const d=model.light(c.cycle,130);
  c=model.apply(c,{cycle:{periodTicks:240}},{...env,tick:130});expect(model.light(c.cycle,130).phase).toBeCloseTo(d.phase);
  c=model.apply(c,{cycle:{frozen:true}},{...env,tick:130});expect(model.light(c.cycle,999).phase).toBeCloseTo(d.phase);
 });
});
describe('R122 environmental forcing contract',()=>{
 it('preserves default fields, bounds and times weather and eruption independently',()=>{
  const c=model.create(),f=new Float32Array(188),u=new Uint32Array(f.buffer);
  f[25]=1.1;f[28]=.2;f[32]=22;model.pack(c,env,f,u);
  expect(Array.from(f.slice(180))).toEqual(Array(8).fill(0));
  expect(f[25]).toBeCloseTo(1.1);expect(f[28]).toBeCloseTo(.2);expect(f[32]).toBe(22);
  const next=model.apply(c,{environment:{edge:'open',toxicity:1,weather:{kind:'flood',strength:.8,heading:90,durationTicks:240},eruption:{strength:.6,durationTicks:600}}},env);
  expect(model.effective(next,{...env,tick:160}).environment).toMatchObject({edge:'open',kind:'flood',toxicity:1});
  const e=model.effective(next,{...env,tick:160}).environment;
  expect(e.water).toBeCloseTo(1.04);expect(e.windX).toBeCloseTo(0);expect(e.windZ).toBeCloseTo(.36);expect(e.eruption).toBeCloseTo(.6);
  f[25]=1.1;f[28]=.2;f[32]=22;model.pack(next,{...env,tick:160},f,u);
  expect(f[180]).toBe(1);expect(f[181]).toBeCloseTo(.6);expect(f[183]).toBe(1);
  expect(f[28]).toBeCloseTo(1.24);expect(f[32]).toBeCloseTo(20.4);expect(f[25]).toBeCloseTo(2.28);
  expect(model.effective(next,{...env,tick:340}).environment.kind).toBe('clear');
  expect(model.effective(next,{...env,tick:700}).environment.eruption).toBe(0);
  expect(c.environment.edge).toBe('closed');
  expect(()=>model.apply(next,{environment:{toxicity:2}},env)).toThrow(/toxicity/);
  expect(()=>model.apply(next,{environment:{weather:{kind:'invalid'}}},env)).toThrow(/weather/);
 });
});
