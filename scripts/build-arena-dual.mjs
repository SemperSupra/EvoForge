// Explicit dual-backend candidate build. Requires independently qualified compiler.
import {execFileSync} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const out='build/arena-wasm',site='dist/experiences/alife';
const run=(cmd,args,env=process.env)=>execFileSync(cmd,args,{stdio:'inherit',env});
const versions=execFileSync('dpkg-query',['-W','-f','$'+'{Version}\n','emscripten','libglm-dev'],{encoding:'utf8'}).trim().split('\n');
assert.deepEqual(versions,['3.1.6~dfsg-7','0.9.9.8+ds-7'],'Unreviewed WASM toolchain');
const include=process.env.ARENA_GLM_INCLUDE;
assert.ok(include,'Set ARENA_GLM_INCLUDE to isolated directory containing glm headers');
await mkdir(out,{recursive:true});
run('npm',['run','build'],{...process.env,VITE_ARENA_DUAL_BACKEND:'1'});
run('node',['scripts/lower-arena-render.mjs','public/experiences/alife/index.html',site]);
run('node',['scripts/lower-arena-compute.mjs',out,site]);
run('em++',['-I'+resolve(include),out+'/arena.generated.cpp','-std=c++17','-O3','-ffp-contract=off','-fno-fast-math','--no-entry','-sMODULARIZE=1','-sEXPORT_ES6=1','-sENVIRONMENT=worker','-sALLOW_MEMORY_GROWTH=0','-sEXPORTED_FUNCTIONS=["_arena_buffer","_arena_size","_arena_control","_arena_dispatch"]','-o',site+'/compiled.js']);
run('node',['scripts/assemble-arena-dual.mjs']);
run('node',['scripts/verify-dist.mjs','dist','--dual']);
