// R139 minimal, deterministic, capability-scoped Observe-interaction policy.
// Standalone admission reference; NOT wired to production UI/RPC or WASM.
// Refuse all historical Play controls; never create a blanket Play exception.
const bounds=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
export const LIMITS=Object.freeze({
  radius:9.5,
  boltRadius:.65,
  cooldownTicks:120,      // 10 sim seconds at 12 Hz
  tokenRegenTicks:180,    // 1 additional charge / 15 sim seconds
  maxTokens:2,
  maxEventsStored:32,
  heat:.25,
  impulse:.16,
  durationTicks:9,
});
export function createAdmission({mode='observe',radius=LIMITS.radius}={}){
 if(mode!=='observe'||!bounds(radius,4,20))throw Error('R139 applies only to observe');
 return Object.freeze({mode,revision:0,tick:0,radius,tokens:LIMITS.maxTokens,lastBoltTick:-Infinity,regenTick:0,events:[]});
}
export function advanceAdmission(state,nextTick){
 if(!Number.isSafeInteger(nextTick)||nextTick<state.tick||nextTick-state.tick>300)throw new RangeError('bounded monotonic tick');
 let tokens=state.tokens,regenTick=state.regenTick;
 while(nextTick-regenTick>=LIMITS.tokenRegenTicks){
  regenTick+=LIMITS.tokenRegenTicks;
  tokens=Math.min(LIMITS.maxTokens,tokens+1);
 }
 return Object.freeze({...state,tick:nextTick,regenTick,tokens});
}
export function requestObserveEvent(state,command){
 if(state?.mode!=='observe'||!command||typeof command!=='object')throw TypeError('Observe authority');
 const keys=Object.keys(command);
 if(keys.some(k=>!['kind','x','z','expectedRevision','tick'].includes(k)))throw TypeError('Unknown command data');
 if(command.kind!=='lightning')throw Error('Only bounded lightning supported; no access to Play controls');
 if(command.expectedRevision!==state.revision)throw Error('Stale command revision');
 if(command.tick!==state.tick)throw Error('Command tick mismatch');
 if(!bounds(command.x,-state.radius,state.radius)||!bounds(command.z,-state.radius,state.radius))throw RangeError('Invalid target');
 if(Math.hypot(command.x,command.z)+LIMITS.boltRadius>state.radius-.25)throw RangeError('Bolt footprint outside world');
 if(state.tokens<1)throw Error('Interaction budget exhausted');
 if(state.tick-state.lastBoltTick<LIMITS.cooldownTicks)throw Error('Lightning cooling down');
 const event=Object.freeze({
  id:state.revision+1,
  type:'watcher-lightning',
  tick:state.tick,
  x:command.x,z:command.z,
  radius:LIMITS.boltRadius,heat:LIMITS.heat,impulse:LIMITS.impulse,
  durationTicks:LIMITS.durationTicks,
  ledger:Object.freeze({energySource:'external-watcher-event',sourceQuantity:'abstract-heat-impulse',heat:LIMITS.heat,impulse:LIMITS.impulse})
 });
 const next=Object.freeze({
  ...state,
  revision:state.revision+1,
  tokens:state.tokens-1,
  lastBoltTick:state.tick,
  events:Object.freeze([...state.events,event].slice(-LIMITS.maxEventsStored))
 });
 return {state:next,event};
}
