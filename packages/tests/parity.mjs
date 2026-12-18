import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import vectors from './vectors.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const project=path.resolve(process.argv[2]), js=path.join(project,'js'), ts=path.join(project,'ts');
const run=(file,args,cwd,input,status=0)=>{
  const child=spawnSync(file,args,{cwd,input,encoding:'utf8',maxBuffer:5000000});
  if(child.status!==status) throw Error(child.stdout.slice(0,400)+child.stderr.slice(-550));
  return child.stdout;
};
for(const [dest,file] of [[js,'consumer.mjs'],[ts,'consumer.mts']])
  fs.copyFileSync('packages/tests/'+file,path.join(dest,file));
run('tsc',['--strict','--target','ES2022','--module','NodeNext','consumer.mts'],ts);
const python=path.join(project,'py/bin/python');
const py=JSON.parse(run(python,['-I',path.resolve('packages/tests/consumer.py')],project,JSON.stringify(vectors)));
const answers={Python:py};
const deny=()=>{throw Error('Unexpected network request')};
const saved=globalThis.fetch;
globalThis.fetch=deny;
try{
  for(const [name,folder] of [['JavaScript',js],['TypeScript',ts]]){
    const {evaluate}=await import(pathToFileURL(path.join(folder,'consumer.mjs')));
    answers[name]=await evaluate(vectors);
  }
}finally{globalThis.fetch=saved}
const assets=new Map([['/','<!doctype html><meta charset=utf-8><script type=module src="/consumer.mjs"></script>'],
  ['/consumer.mjs',fs.readFileSync(path.join(js,'consumer.mjs'),'utf8').replace('@olip-ai/sdk','./index.js')+'\nwindow.runChecks=evaluate;']]);
for(const f of ['index.js','catalog.js','olip-validator.mjs'])assets.set('/'+f,fs.readFileSync(path.join(js,'node_modules/@olip-ai/sdk',f)));
const srv=http.createServer((req,res)=>{
  res.writeHead(assets.has(req.url)?200:404,{'Content-Type':req.url==='/'?'text/html':'text/javascript',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'none'"});
  res.end(assets.get(req.url));
});
await new Promise(done=>srv.listen(0,'127.0.0.1',done));
const browser=await chromium.launch();
try{
  const p=await browser.newPage();
  await p.goto('http://127.0.0.1:'+srv.address().port+'/');
  const requests=[],errors=[];
  p.on('request',r=>requests.push(r.resourceType()));
  p.on('console',m=>errors.push(m.type()));
  p.on('pageerror',e=>errors.push(e.message));
  await p.context().setOffline(true);
  answers.Chromium=await p.evaluate(v=>window.runChecks(v),vectors);
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  assert.equal(await p.evaluate(()=>localStorage.length+sessionStorage.length+document.cookie.length),0);
}finally{await browser.close();srv.close()}
let failures=0;
for(const [i,v] of vectors.entries()){
  for(const [runtime,all] of Object.entries(answers)){
    const item=all[i];
    try{
      assert.equal(item.rows.at(-1).code,v.expected);
      assert.equal(item.digest,v.hash??null);
      assert.ok(item.rows.every(r=>r.transmitted===false));
      assert.doesNotMatch(JSON.stringify(item.rows),/local_secret_marker|sha256:|https?:/);
      assert.deepEqual(item,answers.JavaScript[i]);
    }catch(e){console.error(runtime,v.name,e.message.slice(0,220));failures++}
  }
}
assert.equal(failures,0);
console.log('PASS',vectors.length,'cases per environment',Object.keys(answers).join(', '),'including',vectors.filter(v=>v.hash).length,'reference hashes');
for(const [bin,args] of [['node',[path.join(js,'node_modules/@olip-ai/sdk/cli.mjs')]], [python,['-I','-m','olip_sdk']]]){
  for(const [key,status] of [['published preview',0],['recipient',1],['malformed',1],['unsupported __proto__',2],['invalid encoding',1],['too large',1]]){
    const i=vectors.findIndex(v=>v.name===key);const v=vectors[i];
    const row=JSON.parse(run(bin,[...args,v.kind],project,Buffer.from(v.encoded,'base64'),status));
    assert.deepEqual(row,answers.JavaScript[i].rows);
  }
}
console.log('PASS 12 CLI checks including exit codes 0/1/2');
fs.writeFileSync(path.join(project,'parity.json'),JSON.stringify({runtimes:Object.keys(answers),checks:vectors.map((v,i)=>({test:v.name,code:v.expected,parity:true,referenceDigestChecked:!!v.hash,checks:py[i].rows}))},null,2));
