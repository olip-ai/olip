// Stage only the SDK page. --release checks public registries, no writes outside packages/out.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
if(!process.argv[2]) throw Error('Supply the existing Pages snapshot directory');
const pages=path.resolve(process.argv[2]);
process.chdir(root);
const out='packages/out', stage=out+'/site', version='0.1.0-rc.1';
const hash=(b,encoding='hex')=>createHash('sha256').update(b).digest(encoding);
const read=f=>fs.readFileSync(f,'utf8');
function pinned(f,sha) {
  const data=fs.readFileSync(f);
  if(hash(data)!==sha) throw Error('Unexpected bytes in '+f);
  return data;
}
function once(s,key,value) {
  if(s.split(key).length!==2) throw Error('Missing or ambiguous template marker '+key.slice(0,35));
  return s.replace(key,()=>value);
}
const release=process.argv[3]==='--release';
if(process.argv.length!==(release?4:3))throw Error('Expected snapshot path and optional --release');
fs.rmSync(stage,{recursive:true,force:true});
const artifacts=read('packages/release/SHA256SUMS.txt').trim().split('\n').map(row=>{
  const [sha256,name]=row.split('  ');
  if(!/^[a-zA-Z0-9._-]+$/.test(name)||!name.startsWith('olip')&&!name.startsWith('OLIP-'))throw Error('Invalid file');
  const data=pinned(path.join(out,name),sha256);
  return {name,sha256,bytes:data.length,data};
});
const sums=artifacts.map(f=>f.sha256+'  '+f.name+'\n').join('');
const web='/sdk/'+version+'/';
const offline=artifacts[3].data.toString('utf8');
const script=offline.match(/<script>([\s\S]*?)<\/script>/)[1];
const inline=b=>'data:application/octet-stream;base64,'+Buffer.from(b).toString('base64');
function page(preview) {
  const files=artifacts.map(({data,...file})=>({...file,url:preview?inline(data):web+file.name}));
  const extra=read('packages/site/downloads.js').replace('__REVIEW__',String(preview||!release)).replace('__FILES__',()=>JSON.stringify(files))
    .replace('__SUMS__',()=>JSON.stringify(preview?inline(sums):web+'SHA256SUMS.txt'));
  const code=script+';\n'+extra;
  let s=once(offline,script,code);
  s=once(s,hash(script,'base64'),hash(code,'base64'));
  s=once(s,'</style>',read('packages/site/downloads.css')+'</style>');
  const base=preview?'https://olip.ai':'';
  s=once(s,'</head>',`<link rel="canonical" href="https://olip.ai/sdk/">
<meta name="description" content="Try a fictional OLIP 1.0 handoff locally. Download and verify JavaScript, TypeScript and Python release candidates.">
<link rel="icon" href="data:,"></head>`);
  s=once(s,'<div class="identity">','<a class="identity" href="'+base+'/">');
  s=once(s,'SDK Playground</span></div>','SDK Playground</span></a>');
  s=once(s,'<span class="release">v0.1.0-rc.1</span>',`<a class="tool-link" href="${base}/validator/">Validator</a>
  <a class="get" href="#downloads"><svg aria-hidden="true"><use href="#down"/></svg>Get SDK</a>`);
  s=once(s,'<section class="lab">','<section class="lab" id="downloads" tabindex="-1">');
  s=once(s,'Run it locally','Install the SDK');
  s=once(s,'<p id="how"></p>',read('packages/site/downloads.html'));
  s=once(s,'<code id="install"></code>','');
  return once(s,'<p id="command"></p>',`<p id="command"></p>
  <div class="quicklinks">
    <a id="offline" class="tool-link"><svg aria-hidden="true"><use href="#down"/></svg>Save offline demo</a>
    <a href="${base}/validator/" class="tool-link">Open validator ↗</a>
    <span class="version">20 payload schemas · Wire versions 0.1 and 0.2</span>
  </div>`);
}
const target=rel=>path.join(pages,rel);
pinned(target('sdk/index.html'),'465112457a57ae15e7bb97facd29c122572d001fcd1d5696e09cdd4fdf41f9f6');
for(const f of artifacts)pinned(target(web.slice(1)+f.name),f.sha256);
pinned(target(web.slice(1)+'SHA256SUMS.txt'),hash(sums));
if(release) {
  const check=spawnSync('python3',['packages/release/verify_public.py'],{stdio:'inherit'});
  if(check.status!==0)process.exit(1);
}
const dest=stage+'/sdk';
fs.mkdirSync(dest,{recursive:true});
fs.writeFileSync(dest+'/index.html',page(false));
fs.writeFileSync(out+'/OLIP-Sprint-05-Preview.html',page(true));
console.log(release?'Registry bytes verified. Staged one page.':'Review only. Registry commands are disabled.');
