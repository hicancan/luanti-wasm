// Keep the scored observer and replay byte-for-byte untouched: copy them to a disposable harness.
import {mkdtemp,readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const here=f=>new URL(f,import.meta.url),tmp=await mkdtemp(join(tmpdir(),'world-program-replay-'));
const [tag]=process.argv.slice(2);assert(['P-stock-1','P-stock-2'].includes(tag));
try {
  for(const f of ['replay.mjs','protocol.json','matched-protocol.json']) await copyFile(here(f),join(tmp,f));
  const original=await readFile(here('gl-observer.js'),'utf8'),needle='vertices,daylight]);';
  assert.equal(original.split(needle).length,2);
  await writeFile(join(tmp,'gl-observer.js'),(await readFile(here('program-observer.js'),'utf8'))+'\n'+original.replace(needle,'vertices,daylight,globalThis.__worldPerfProgramRows]);'));
  const child=spawn(process.execPath,[join(tmp,'replay.mjs'),tag],{env:{...process.env,MATCHED:'1'},stdio:'inherit'});
  process.exitCode=await new Promise((ok,fail)=>{child.on('error',fail);child.on('exit',code=>ok(code??1));});
} finally {await rm(tmp,{recursive:true,force:true});}
