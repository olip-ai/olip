// Compiled against the package extracted from the release-candidate tarball.
import {checkPreview,consentDigest} from '@olip-ai/sdk';
import fixture from '../../protocol/examples/08-handoff-preview.json';

const $=id=>document.getElementById(id);
const original=fixture.example;
const text=(id,t)=>{$(id).textContent=t};
const icon=(id,name)=>$(id).setAttribute('href','#'+name);
let changed=false, report, lang='JavaScript', revision=0, copyTimer;
function mark(id,ok,label) {
  const target=$(id);
  target.className=ok?'good':'bad';
  target.innerHTML=ok?'<svg aria-hidden="true"><use href="#check"/></svg>':'';
  target.append(label);
}
function setLanguage(next){
  lang=next;
  const py=lang==='Python',ts=lang==='TypeScript';
  const edit=changed?'preview.recipient.professional_id = "prf_test_chen";\n':'';
  const snippet=py?
`import json
from importlib.resources import files
from olip_sdk import check_preview

raw = files("olip_sdk").joinpath("preview.json").read_bytes()
preview = json.loads(raw)
${changed?'preview["recipient"]["professional_id"] = "prf_test_chen"\n':''}print(check_preview(json.dumps(preview)))`:
`import { readFileSync } from 'node:fs';
import { checkPreview${ts?', type Result':''} } from '@olip-ai/sdk';

const raw = readFileSync('node_modules/@olip-ai/sdk/examples/preview.json', 'utf8');
const preview = JSON.parse(raw);
${edit}const checks${ts?': Result[]':''} = await checkPreview(JSON.stringify(preview));
console.log(checks);`;
  const name=py?'example.py':ts?'example.mts':'example.mjs';
  for(const btn of $('languages').children)btn.setAttribute('aria-pressed',String(btn.textContent===lang));
  text('filename', name);
  text('how',py?'Use a Python 3.10+ virtual environment. This installs the local wheel and resolves its dependencies.':
    'Run this beside the local archive with Node.js 20+.'+(ts?' Install TypeScript and the Node type declarations in the project.':' Save this example in the project folder.'));
  text('install',py?'python -m pip install ./olip_sdk-0.1.0rc1-py3-none-any.whl':'npm install --offline --ignore-scripts ./olip-ai-sdk-0.1.0-rc.1.tgz');
  text('command',py?'Run python example.py.':ts?'Compile with tsc --strict --module NodeNext --target ES2022 example.mts, then run node example.mjs.':'Run node example.mjs.');
  clearTimeout(copyTimer);
  $('copyBtn').querySelector('span').textContent='Copy code';
  const pane=$('example');pane.replaceChildren();
  for(const part of snippet.split(/('[^']*'|"[^"]*"|\b(?:import|from|type|const|await|print)\b)/g)){
    if(!part)continue;
    const el=document.createElement('span');el.textContent=part;
    if(/^['"]/.test(part))el.className='literal';
    if(/^(import|from|type|const|await|print)$/.test(part))el.className='kw';
    pane.append(el);
  }
}
async function run(next){
  const task=++revision;
  const data=JSON.parse(JSON.stringify(original));
  if(next)data.recipient.professional_id='prf_test_chen';
  const raw=JSON.stringify(data);
  $('report').disabled=true;
  $('detail').open=false;
  try {
    const checks=await checkPreview(raw);
    const digest=await consentDigest(raw);
    if(task!==revision)return;
    const pass=checks[1]?.code==='DIGEST_MATCH';
    if(!pass && checks[1]?.code!=='DIGEST_MISMATCH')throw Error('unavailable');
    $('detail').hidden=false;
    changed=next;
    report={toolVersion:'0.1.0-rc.1',fixture:next?'08-recipient-change':'08-handoff-preview',checks};
    document.body.dataset.state=pass?'original':'changed';
    text('initials',next?'MC':'DA');
    text('recipient',next?'Mina Chen':'Dana Alvarez');
    text('recipientId',data.recipient.professional_id);
    text('who',next?'Changed recipient':'Original recipient');
    text('status',pass?'Digest matches':'Digest mismatch');
    text('reason',pass?'The preview matches its stored digest.':'The recipient changed. The original digest no longer matches.');
    mark('shape',checks[0].outcome==='pass','Valid');
    mark('digest',pass,pass?'Match':'Mismatch');
    icon('signal',pass?'check':'alert');icon('bridgeIcon',pass?'shield':'alert');
    text('detailsLabel',pass?'View digest comparison':'View failed check');
    text('explain',pass?'The SDK recomputed the digest from the fictional handoff. Both values agree.':'Only the recipient ID changed in this example. The JSON structure is still valid. In a real workflow, stop and ask the person to review the new recipient.');
    text('stored',original.consent_digest);text('computed',digest);
    $('change').querySelector('span').textContent=next?'Restore recipient':'Change recipient';
    $('report').disabled=false;
    setLanguage(lang);
  } catch {
    if(task!==revision)return;
    report=null;
    document.body.dataset.state='error';
    text('status','Check unavailable');text('reason','Open this file in a browser with Web Crypto support.');
    for (const id of ['shape','digest']){$(id).className='';text(id,'Unavailable')}
    icon('signal','alert');icon('bridgeIcon','alert');
    $('detail').hidden=true;
  }
}
$('change').onclick=()=>run(!changed);
$('rerun').onclick=async()=>{
  const b=$('rerun');b.disabled=true;
  await run(changed);
  if(report){b.lastChild.textContent='Checked';setTimeout(()=>{b.lastChild.textContent='Run again';b.disabled=false},800)}
  else b.disabled=false;
};
$('resetBtn').onclick=()=>{setLanguage('JavaScript');run(false)};
for (const button of $('languages').children)button.onclick=()=>setLanguage(button.textContent);
$('report').onclick=()=>{
  if(!report)return;
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}));
  link.download='olip-checks.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
$('copyBtn').onclick=async()=>{
  const label=$('copyBtn').querySelector('span');
  try{await navigator.clipboard.writeText($('example').textContent);label.textContent='Copied'}
  catch{const selection=getSelection();selection.selectAllChildren($('example'));label.textContent='Copy selection'}
  clearTimeout(copyTimer);copyTimer=setTimeout(()=>label.textContent='Copy code',1900);
};
setLanguage(lang);
run(false);
