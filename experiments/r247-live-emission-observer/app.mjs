import {init,step,ledger,SIZE} from '../r244-light-ecology-viability/model.mjs';
const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg',colors=['#6ae5ff','#b8f58a','#f7a9ff'];
const env={harvest:12,plantFood:8,creatureMaintenance:1,plantCap:48,creatureCap:48};
const treatments={matched:{emission:'on',perception:'on'},only:{emission:'on',perception:'off'},off:{emission:'off',perception:'off'},permuted:{emission:'on',perception:'permuted'}};
let w=init(401),treatment='matched',last={tick:0,night:false,events:[],actions:[],births:[]},timer=null;
function svg(tag,attrs={},label){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(label!==undefined)e.textContent=label;return e;}
function render(){const root=$('world'),nodes=[],x=i=>20+i*19.35;
 nodes.push(svg('text',{x:10,y:15,fill:'#c8d7e3','font-size':12},'Emission cells (pre-movement)'));
 for(let i=0;i<SIZE;i++){nodes.push(svg('line',{x1:x(i),x2:x(i),y1:25,y2:262,stroke:'#354553','stroke-width':.5}));if(i%4===0)nodes.push(svg('text',{x:x(i),y:278,fill:'#c8d7e3','font-size':10,'text-anchor':'middle'},i));}
 const counts=new Map();
 for(const ev of last.events){const key=ev.cell+':'+ev.channel,n=counts.get(key)??0;counts.set(key,n+1);
 const y=42+ev.channel*34,r=3+ev.photons*1.1;
 nodes.push(svg('circle',{cx:x(ev.cell),cy:y,r:r+3+n*2,fill:'none',stroke:colors[ev.channel],'stroke-opacity':.6,'data-event-id':ev.id,'data-event-cell':ev.cell,'data-channel':ev.channel,'data-photons':ev.photons,'data-kind':ev.kind}));
 }
 for(let c=0;c<3;c++)nodes.push(svg('text',{x:4,y:46+c*34,fill:colors[c],'font-size':10},c));
 for(const [kind,y] of [['plant',166],['creature',220]]){nodes.push(svg('text',{x:8,y:y-18,fill:'#c8d7e3','font-size':12},kind==='plant'?'Plants (after step)':'Creatures (after step)'));
 for(let cell=0;cell<SIZE;cell++){const a=w.organisms.filter(o=>o.kind===kind&&o.cell===cell);if(!a.length)continue;
 const attrs={fill:kind==='plant'?'#86b78d':'#d7c8a9','data-count':a.length,'data-cell':cell,'data-organism-kind':kind};
 nodes.push(kind==='plant'?svg('rect',{...attrs,x:x(cell)-5,y:y-5,width:10,height:10}):svg('circle',{...attrs,cx:x(cell),cy:y,r:5}));
 nodes.push(svg('text',{x:x(cell),y:y+18,fill:'#f2f7fa','font-size':10,'text-anchor':'middle'},a.length));}}
 root.replaceChildren(...nodes);$('summary').textContent='Tick '+w.tick+' · '+(last.night?'night':'day')+' · '+last.events.length+' emissions · '+last.actions.length+' changed directions';
 $('events').replaceChildren(...last.events.map(ev=>{const tr=document.createElement('tr');for(const v of [ev.kind+' #'+ev.id,ev.cell,ev.channel,ev.photons,ev.cost]){const td=document.createElement('td');td.textContent=v;tr.append(td);}return tr;}));
 const l=ledger(w);$('ledger').textContent='Energy ledger: stored '+l.stored+' · food '+l.food+' · cumulative heat '+l.heat+' · cumulative photons '+l.photons+' · external input '+l.input;
}
function stop(){if(timer!==null)clearInterval(timer);timer=null;$('run').textContent='Run';$('run').setAttribute('aria-pressed','false');}
function advance(){last=step(w,{...treatments[treatment],env});render();}
function reset(config){if(!config||typeof config!=='object'||!Object.hasOwn(treatments,config.treatment)||!Number.isInteger(config.seed)||config.seed<1||config.seed>2147483647||Object.keys(config).sort().join(',')!=='seed,treatment')throw TypeError('Invalid reference reset');stop();w=init(config.seed);treatment=config.treatment;$('treatment').value=treatment;last={tick:0,night:false,events:[],actions:[],births:[]};render();return getState();}
function getState(){return structuredClone({schema:'evoforge.light-observer.v1',treatment,running:timer!==null,state:w,last,scope:'reference, not Arena'});}
window.__LIGHT_REFERENCE__=Object.freeze({getState,reset,step(){if(timer!==null)throw Error('Pause first');advance();return getState();},pause(){stop();return getState();}});
$('reset').onclick=()=>$('treatment').onchange();$('treatment').onchange=()=>reset({seed:401,treatment:$('treatment').value});$('step').onclick=()=>{stop();advance();};$('run').onclick=()=>{if(timer!==null){stop();return;}timer=setInterval(advance,250);$('run').textContent='Pause';$('run').setAttribute('aria-pressed','true');};render();
