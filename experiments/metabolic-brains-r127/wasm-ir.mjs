// Restricted pure expression IR -> actual WebAssembly. No guest imports,
// memory, tables, recursion, loops, branches or arbitrary byte mutation.
import assert from 'node:assert/strict';
const ops={add:0x6a,sub:0x6b,mul:0x6c,xor:0x73,and:0x71,or:0x72};
function uleb(v){assert.ok(Number.isSafeInteger(v)&&v>=0);const out=[];do{const b=v&127;v=Math.floor(v/128);out.push(b|(v?128:0));}while(v);return out;}
function sleb(v){v|=0;const out=[];for(;;){const b=v&127;v>>=7;const done=(v===0&&(b&64)===0)||(v===-1&&(b&64)!==0);out.push(b|(done?0:128));if(done)return out;}}
const section=(id,payload)=>[id,...uleb(payload.length),...payload];
export function validate(t,depth=0){if(!t||depth>5)throw Error('Invalid or overbudget IR');if(t.input!==undefined){if(!Number.isInteger(t.input)||t.input<0||t.input>2)throw Error('Input');return 1;}if(t.const!==undefined){if(!Number.isInteger(t.const)||t.const< -32||t.const>32)throw Error('Constant');return 1;}if(!Object.hasOwn(ops,t.op))throw Error('Opcode');return 1+validate(t.a,depth+1)+validate(t.b,depth+1);}
function emit(t){if(t.input!==undefined)return[0x20,t.input];if(t.const!==undefined)return[0x41,...sleb(t.const)];return[...emit(t.a),...emit(t.b),ops[t.op]];}
export function compile(t){const cost=validate(t);if(cost>63)throw Error('Instruction budget');const body=[0,...emit(t),0x0b],module=new Uint8Array([0,97,115,109,1,0,0,0,...section(1,[1,0x60,3,0x7f,0x7f,0x7f,1,0x7f]),...section(3,[1,0]),...section(7,[1,4,109,111,118,101,0,0]),...section(10,[1,...uleb(body.length),...body])]);assert.ok(WebAssembly.validate(module));return {bytes:module,cost,call:new WebAssembly.Instance(new WebAssembly.Module(module),{}).exports.move};}
export function evaluate(t,x){if(t.input!==undefined)return x[t.input]|0;if(t.const!==undefined)return t.const|0;const a=evaluate(t.a,x),b=evaluate(t.b,x);switch(t.op){case'add':return(a+b)|0;case'sub':return(a-b)|0;case'mul':return Math.imul(a,b);case'xor':return a^b;case'and':return a&b;case'or':return a|b;}}
export function randomTree(next,depth=0){if(depth>=4||next(3)===0)return next(2)?{input:next(3)}:{const:next(65)-32};return {op:Object.keys(ops)[next(6)],a:randomTree(next,depth+1),b:randomTree(next,depth+1)};}
export function mutate(tree,next,depth=0){if(depth===4||next(3)===0)return randomTree(next,depth);if(tree.op){return next(2)?{...tree,a:mutate(tree.a,next,depth+1)}:{...tree,b:mutate(tree.b,next,depth+1)};}return randomTree(next,depth);}
