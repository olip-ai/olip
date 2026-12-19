// Build a narrow overlay on the reviewed Pages snapshot. No network or publishing.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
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
const artifacts=[
  ['olip-ai-sdk-0.1.0-rc.1.tgz','97e72b0840e0f4eabc8a300f54ac37dd386d7072f7dbe6e18e193d101a43312b'],
  ['olip_sdk-0.1.0rc1-py3-none-any.whl','e1d9786c68b8f64e4d33544de3f8d4cd1a501fb2597c45a336a926cc346967fc'],
  ['olip_sdk-0.1.0rc1.tar.gz','8ce11f2a74acc4dd56ec2243b3f9a79c2488b2887214f58b6440c53b2cf17862'],
  ['OLIP-SDK-Playground.html','37ce33ef81b8a1e927c2a87b1f892f06989d1216f6d700f09f3fbac7f39482f3']
].map(([name,sha256])=>{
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
  const extra=read('packages/site/downloads.js').replace('__FILES__',()=>JSON.stringify(files))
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
  s=once(s,'Run it locally','Download &amp; install');
  s=once(s,'<p id="how">',read('packages/site/downloads.html')+'<p id="how">');
  return once(s,'<p id="command"></p>',`<p id="command"></p>
  <div class="quicklinks">
    <a id="offline" class="tool-link"><svg aria-hidden="true"><use href="#down"/></svg>Save offline demo</a>
    <a href="${base}/validator/" class="tool-link">Open validator ↗</a>
    <span class="version">20 payload schemas · Wire versions 0.1 and 0.2</span>
  </div>`);
}
const target=rel=>path.join(pages,rel);
const prev=pinned(target('llms.txt'),'a5cc17e2dd0c24ee80245e89a4e4e6edc51d1e03ba7510623279c44ffb79e729');
const map=pinned(target('sitemap.xml'),'ddb2fc924ff6ebba818e94e98cdc7fea86f9ce39d0155ca63e35176dd0c70885');
pinned(target('validator/index.html'),'50fb63a8f09beab9f8eda59f6a03b3cde8a3984635245cabee6bd7be42e4a247');
const legacy='sdk/olip-validator-1.0.0.zip';
pinned(target(legacy),'2fc3cd2566889019777b8e1bb980d401e294be9f2f474f4c734a62f9317ba511');
if(['sdk/index.html','sdk/'+version].some(f=>fs.existsSync(target(f)))) throw Error('Refusing an existing SDK path');
execFileSync(process.execPath,['scripts/build-validator-page.mjs','--with-sdk'],{stdio:'inherit'});
const validator='sdk/validator/dist/staged/';
for (const key of [legacy,legacy+'.sha256']) {
  if(!fs.readFileSync(validator+key).equals(fs.readFileSync(target(key)))) throw Error('Validator archive drift');
}
const files=new Map([
  ['sdk/index.html',page(false)],
  ['validator/index.html',read(validator+'validator/index.html')],
  ['sitemap.xml',once(map.toString(),'</urlset>','<url><loc>https://olip.ai/sdk/</loc></url></urlset>')],
  ['llms.txt',once(prev.toString(),'## Start here\n',`## Start here
- [SDK Playground](https://olip.ai/sdk/) runs a fictional OLIP 1.0 handoff locally. JavaScript, TypeScript and Python packages are release candidates for wire versions 0.1 and 0.2.
- [SDK checksums](https://olip.ai${web}SHA256SUMS.txt) cover the package archives and offline demo.
- [Payload validator](https://olip.ai/validator/) checks OLIP 1.0 payload structure and preview digests locally.
`)],
  [web.slice(1)+'SHA256SUMS.txt',sums],
  ...artifacts.map(f=>[web.slice(1)+f.name,f.data])
]);
const review=page(true);
fs.rmSync(stage,{recursive:true,force:true});
for(const [file,bytes] of files) {
  const dest=path.join(stage,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,bytes);
}
fs.writeFileSync(out+'/OLIP-Sprint-04-Preview.html',review);
console.log('Staged '+files.size+' files locally in '+stage);
