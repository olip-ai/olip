import React, {useEffect, useRef, useState} from 'react';
import {schemas, validateJson, checkConsentDigest, maxBytes} from '../../../sdk/validator/dist/olip-validator.mjs';

const icons = {
  check:'M5 12l4 4L19 6', close:'M6 6l12 12M6 18L18 6',
  code:'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  braces:'M9 3H7a2 2 0 0 0-2 2v4l-2 3 2 3v4a2 2 0 0 0 2 2h2M15 3h2a2 2 0 0 1 2 2v4l2 3-2 3v4a2 2 0 0 1-2 2h-2',
  file:'M6 2h8l5 5v15H5V2h1M14 2v6h5M8 12h8M8 16h6',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  up:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5', down:'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
  arrow:'M5 19 19 5M6 5h13v13', chevron:'M6 9l6 6 6-6',
  play:'M7 4l13 8-13 8z', hash:'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17',
  align:'M3 5h18M8 10h12M8 15h9M3 20h15',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6L12 2zM8 12l3 3 5-6',
  copy:'M8 8h13v13H8zM4 16H3V3h13v1',
  reset:'M4 10a8 8 0 1 1 2 8M4 4v6h6',
  warn:'M12 8v5m0 3v.1M12 2a10 10 0 1 0 .01 0',
};
function Icon({name,size=17}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>;
}

const examples={};
for (const ctx of [require.context('../../../protocol/examples',false,/\.json$/),require.context('../../../protocol/examples-0.2',false,/\.json$/)]) {
  for (const key of ctx.keys()) {
    const {schema,example}=ctx(key);
    if (schema) examples[key.slice(2)]={schema:schema.includes('/')?schema:'0.1/'+schema,example};
  }
}
// Four component schemas appear only inside the frozen examples.
for (const [schema,example] of [
  ['0.1/intake-policy',examples['06-intake-policy.json'].example.intake_policy],
  ['0.1/professional-identity',examples['04-identity-verified.json'].example.professional],
  ['0.1/policy-gate',examples['08-handoff-preview.json'].example.policy_gate],
  ['0.2/key-binding',examples['21-key-bindings.json'].example.bindings[0]],
]) examples['part/'+schema]={schema,example};
const validSample = {
  olip_version:'0.1',id:'cbr_example_001',revision:1,fictional:true,
  created_at:'2026-11-06T20:08:23Z',updated_at:'2026-11-06T20:08:23Z',
  content_trust:'untrusted_user_supplied',summary:'A fictional rental deposit dispute.'
};
const defaultId='0.1/casebrief', previewId='0.1/handoff-preview';
const demo='casebrief-sample', broken='casebrief-invalid', preview='08-handoff-preview.json';
examples[demo]={schema:defaultId,example:validSample};
examples[broken]={schema:defaultId,example:{...validSample,revision:0,created_at:'yesterday'}};
const pretty=x=>JSON.stringify(x,null,2);
const sampleText=name=>pretty(examples[name].example);
const title=name=>name==='casebrief'?'CaseBrief':name.replace(/-/g,' ').replace(/^./,c=>c.toUpperCase());
const exampleLabel=name=>name==='06-intake-policy.json'?'Intake policy response':name===demo?'CaseBrief · valid':name===broken?'CaseBrief · two errors':title(name.slice(3,-5));
const sdkUrl='/sdk/olip-validator-1.0.0.zip';
const snippet=`import { validateJson } from './olip-validator.mjs';
import { readFileSync } from 'node:fs';

const json = readFileSync('casebrief.json', 'utf8');
const report = validateJson('0.1/casebrief', json);
console.log(report.valid, report.issues);`;

function Select({id,label,value,onChange,children}) {
  return <label className="ov-field" htmlFor={id}>{label}<span><select id={id} value={value} onChange={e=>onChange(e.target.value)}>{children}</select><Icon name="chevron" size={15}/></span></label>;
}

function Editor({source,onChange,id}) {
  const gutter=useRef(null), highlight=useRef(null), input=useRef(null);
  const lines=source.split('\n').length;
  const rich=source.length<18000 && lines<500;
  useEffect(()=>{
    if (input.current) {
      gutter.current.style.transform='translateY(-'+input.current.scrollTop+'px)';
      highlight.current.style.transform='translate('+-input.current.scrollLeft+'px,'+-input.current.scrollTop+'px)';
    }
  },[source]);
  const sync=e=>{
    gutter.current.style.transform='translateY(-'+e.target.scrollTop+'px)';
    highlight.current.style.transform='translate('+-e.target.scrollLeft+'px,'+-e.target.scrollTop+'px)';
  };
  return <div className="ov-editor">
    <div className="ov-gutter" aria-hidden="true"><div ref={gutter}>{rich?Array.from({length:lines},(_,i)=>i+1).join('\n'):'{}'}</div></div>
    <div className="ov-code">
      <div aria-hidden="true" className="ov-syntax" ref={highlight}>{rich && source.split(/("(?:[^"\\]|\\.)*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?)/g).map((x,i,a)=>{
        if (i%2===0) return x;
        const type=x[0]==='"'?(/^\s*:/.test(a[i+1])?'key':'str'):'lit';
        return <span key={i} className={'ov-'+type}>{x}</span>;
      })}</div>
      <textarea ref={input} id={id} aria-label={id==='payload'?'JSON payload':'Handoff preview JSON'}
        spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" wrap="off"
        placeholder="Paste fictional JSON here" className={rich?'ov-rich':''} value={source}
        onScroll={sync} onChange={e=>onChange(e.target.value)}/>
    </div>
  </div>;
}

function Sdk({href, playground}) {
  const [notice,setNotice]=useState('');
  return <section className="ov-card ov-sdk">
    <div><div className="ov-kicker">JavaScript &amp; TypeScript</div><h2>Run the same checks offline</h2>
    <p>Download the module, type declarations, command-line tool and fictional CaseBrief. Unzip the folder and run this command with Node.js 20 or newer.</p>
    <code>node cli.mjs 0.1/casebrief casebrief.json</code>
    <p>Run <code>node cli.mjs --list</code> to see all 20 schema IDs. The SDK needs no API key or package installation.</p>
    <a className="ov-primary" href={href} download="olip-validator-1.0.0.zip"><Icon name="down"/>Download SDK</a>
    {playground && <p><a href={playground}>Get the JavaScript, TypeScript and Python SDKs <Icon name="arrow" size={14}/></a></p>}</div>
    <div><div className="ov-row"><strong>JavaScript example</strong><button onClick={async()=>{
      try{await navigator.clipboard.writeText(snippet);setNotice('Copied');}catch{setNotice('Select the text to copy.');}
    }}><Icon name="copy"/>Copy</button></div>
    <pre>{snippet}</pre><small role="status">{notice}</small>
    <p>Reports include the schema ID, release, validity and field-level issues. They omit the JSON payload. A valid schema cannot confirm a signature, consent, delivery or acceptance.</p></div>
  </section>;
}
function downloadReport(report) {
  const url=URL.createObjectURL(new Blob([pretty(report)+'\n'],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url;a.download='olip-validation.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function Results({result,digest,digestMode,schema,onSample,source,feedback}) {
  const invalid=result && !result.valid;
  const state=digest?.status;
  const pass=result?.valid && (!digestMode || state==='match');
  const pending=!result || (digestMode && !invalid && !state);
  const status=pending?'Ready to check':invalid?(result.stage==='input'?'Check the input':'Schema errors'):!digestMode?'Schema valid':
    ({match:'Digest matches',mismatch:'Digest mismatch',unavailable:'Use HTTPS for this check',noncanonical:'Use integer values'})[state];
  const short=pending?'Run a check to see the result.':invalid?
    (result.stage==='input'?'The document could not be checked.':'Not valid against '+schema.name+'.json.') :
    digestMode?(state==='match'?'The shared fields match the supplied digest.':state==='mismatch'?'The supplied digest differs from the computed one.':'The consent digest could not be calculated.') :
    'Valid against '+schema.name+'.json.';
  const count=result?.total || 0;
  return <>
    <div className="ov-row"><h2>Validation result</h2>{result && <button className="ov-report" disabled={digestMode && result.valid && !state} onClick={()=>downloadReport(digestMode?{...result,digestStatus:state}:result)} aria-label="Download report"><Icon name="down" size={16}/>Report</button>}</div>
    <div role="status" aria-live="polite" className={'ov-status '+(pending?'ov-pending':pass?'ov-pass':'ov-fail')}>
      <span className="ov-mark"><Icon name={pending?'braces':pass?'check':'warn'} size={22}/></span>
      <div><strong>{status}</strong><div>{short}</div></div>
    </div>
    {feedback && <p role="alert" className="ov-feedback">{feedback}</p>}
    {invalid ? <div className="ov-errors">
      <strong>{count} {count===1?'issue':'issues'}{result.truncated?' · first 25 shown':''}</strong>
      <ol>{result.issues.map((item,i)=><li key={i}><code>{item.line?'Line '+item.line:item.path||'Document'}</code><div>{item.message}</div></li>)}</ol>
    </div> : <dl className="ov-stats">
      <div><dt>Schema</dt><dd>{title(schema.name)}</dd></div>
      <div><dt>Wire version</dt><dd>OLIP {schema.wire}</dd></div>
      <div><dt>Schema issues</dt><dd>{result?'0':'—'}</dd></div>
    </dl>}
    {digest?.digest && <div className="ov-digest"><strong>Computed digest</strong><code>{digest.digest}</code><details><summary>Canonical JSON</summary><pre>{digest.canonical}</pre></details></div>}
    {!digestMode && source===sampleText(demo) && <button className="ov-test" onClick={()=>onSample(broken)}><Icon name="code"/>Try an invalid example</button>}
    {!digestMode && source===sampleText(broken) && <button className="ov-test" onClick={()=>onSample(demo)}><Icon name="reset"/>Restore valid example</button>}
    <div className="ov-scope"><Icon name="shield" size={19}/><p>{digestMode?'A matching digest does not prove that anyone approved or sent this handoff.':'This checks structure and formats only. It cannot verify consent, signatures, delivery or acceptance.'}</p></div>
  </>;
}

function Workspace({digestMode}) {
  const initial=digestMode?preview:demo;
  const [schemaId,setId]=useState(examples[initial].schema);
  const [sample,setSample]=useState(initial);
  const [source,setSource]=useState(sampleText(initial));
  const [result,setResult]=useState(()=>digestMode?null:validateJson(defaultId,sampleText(demo)));
  const [digest,setDigest]=useState(null),[feedback,setFeedback]=useState('');
  const [busy,setBusy]=useState(false);
  const rev=useRef(0), file=useRef(null), aside=useRef(null);
  const schema=schemas.find(s=>s.id===schemaId);
  useEffect(()=>()=>{rev.current++;},[]);
  const edit=(s,id=schemaId,key='')=>{
    rev.current++; setBusy(false);setId(id);setSource(s);setSample(key);setResult(null);setFeedback('');setDigest(null);
  };
  const choose=key=>{
    if(!key)return;
    const text=sampleText(key),id=examples[key].schema;
    edit(text,id,key);
    if(!digestMode)setResult(validateJson(id,text));
  };
  const run=async()=>{
    const token=++rev.current;
    setFeedback('');setDigest(null);
    const report=validateJson(schemaId,source);
    setResult(report);
    if(digestMode && report.valid){
      setBusy(true);
      try {
        const answer=await checkConsentDigest(source);
        if(token===rev.current)setDigest(answer);
      } catch {if(token===rev.current)setFeedback('Digest unavailable in this browser.');}
      finally {if(token===rev.current)setBusy(false);}
    }
    if(token===rev.current && window.matchMedia('(max-width: 820px)').matches)aside.current?.scrollIntoView({block:'start'});
  };
  const upload=async e=>{
    const f=e.target.files[0];e.target.value='';if(!f)return;
    const token=++rev.current;setBusy(false);setResult(null);setDigest(null);setFeedback('');
    if(f.size>maxBytes){setFeedback('File not loaded. Use a file up to 256 KiB.');return;}
    try{
      const json=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
      if(token===rev.current)edit(json);
    }catch{if(token===rev.current)setFeedback('File not loaded. Choose a UTF-8 JSON file.');}
  };
  const format=()=>{
    const r=validateJson(schemaId,source);
    if(r.stage==='input'){setResult(r);return;}
    const formatted=pretty(JSON.parse(source));
    if(new TextEncoder().encode(formatted).length>maxBytes){
      setFeedback('Formatted JSON would exceed 256 KiB. Kept the original input.');return;
    }
    edit(formatted,schemaId,sample);
  };
  return <section className="ov-card" onKeyDown={e=>{
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&source.trim()&&!busy){e.preventDefault();run();}
  }}>
    <div className="ov-left">
      <div className="ov-row"><h2>{digestMode?'Handoff preview':'JSON payload'}</h2>
      <div className="ov-actions">
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={upload}/>
        <button onClick={()=>file.current.click()}><Icon name="up" size={16}/>Open file</button>
        <button onClick={format} disabled={!source.trim()}><Icon name="align" size={16}/>Format</button>
        <button disabled={!source} onClick={()=>edit('')}>Clear</button>
      </div></div>
      {!digestMode?<div className="ov-fields">
        <Select label="Schema" id="schemaSel" value={schemaId} onChange={id=>edit(source,id)}>
          {['0.1','0.2'].map(v=><optgroup key={v} label={v==='0.1'?'0.1 · Core':'0.2 · Additions'}>{schemas.filter(s=>s.wire===v).map(s=><option key={s.id} value={s.id}>{title(s.name)} · {s.wire}</option>)}</optgroup>)}
        </Select>
        <Select label="Fictional example" id="exampleSel" value={sample} onChange={choose}>
          <option value="" disabled>Load example…</option>
          <optgroup label="Quick checks">{[demo,broken].map(k=><option value={k} key={k}>{exampleLabel(k)}</option>)}</optgroup>
          {['0.1','0.2'].map(v=><optgroup label={'OLIP '+v} key={v}>{Object.keys(examples).filter(k=>k.endsWith('.json')&&examples[k].schema.startsWith(v+'/')).sort().map(k=><option key={k} value={k}>{exampleLabel(k)}</option>)}</optgroup>)}
          <optgroup label="Extracted components">{Object.keys(examples).filter(k=>k.startsWith('part/')).map(k=><option value={k} key={k}>{k==='part/0.1/intake-policy'?'Intake policy only':title(k.split('/')[2])}</option>)}</optgroup>
        </Select>
      </div>:<div className="ov-digest-intro">Compare a preview’s shared fields with its consent digest. <button onClick={()=>choose(preview)}>Load fictional preview</button></div>}
      <Editor source={source} id={digestMode?'preview':'payload'} onChange={s=>edit(s)}/>
      <div className="ov-row ov-bottom">
        <div className="ov-hint">JSON <span>·</span> {source.split('\n').length} {source.includes('\n')?'lines':'line'} <span>·</span> 256 KiB max</div>
        <button className="ov-primary" onClick={run} disabled={!source.trim()||busy}><Icon name={digestMode?'hash':'play'} size={16}/>{digestMode?'Compute digest':'Validate'}</button>
      </div>
    </div>
    <aside className="ov-right" ref={aside} aria-label="Validation result">
      <Results {...{result,digest,digestMode,schema,source,feedback}} onSample={choose}/>
    </aside>
  </section>;
}

export default function Validator({download=sdkUrl, base='', playground}) {
  const [tab,setTab]=useState('validate');
  useEffect(()=>{
    const change=()=>setTab(['#consent-digest','#sdk'].includes(location.hash)?location.hash.slice(1):'validate');
    change();window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change);
  },[]);
  return <div className="ov-app">
    <header><div className="ov-width ov-nav">
      <a className="ov-logo" href={base+'/'}><span><Icon name="braces" size={22}/></span>OLIP</a>
      <span className="ov-brand">Developer tools</span>
      <a className="ov-docs" href={base+'/spec/downloads/#json-schemas'}><Icon name="book"/>Specification<Icon name="arrow" size={13}/></a>
      <a className="ov-download" href={download} download="olip-validator-1.0.0.zip"><Icon name="down" size={16}/>Download SDK</a>
    </div></header>
    <main className="ov-width">
      <div className="ov-hero"><div>
        <div className="ov-kicker"><span/>Open Legal Intake Protocol</div>
        <h1>Payload validator</h1>
        <p>Check OLIP 1.0 handoff data against the published schemas. Use fictional data only.</p>
      </div><div className="ov-art" aria-hidden="true">
        <svg viewBox="0 0 292 112" fill="none">
          <defs><pattern id="ov-dot" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1" fill="#a9c8cd"/></pattern></defs>
          <rect width="292" height="112" fill="url(#ov-dot)" opacity=".58"/>
          <path d="M12 29h62q10 0 10 10v7q0 10 10 10h144M21 85h45q18 0 18-14v-5q0-10 10-10M9 56h79M174 56q18 0 18-16t18-16h37M174 56q18 0 18 16t18 16h57" stroke="#74b6b6" strokeWidth="1.5"/>
          <g fill="#effafa" stroke="#4ca7a1" strokeWidth="2">{[[13,29],[22,85],[10,56],[246,24],[266,88],[84,56]].map(([x,y])=><circle key={x} cx={x} cy={y} r="4"/>)}</g>
          <rect x="109" y="23" width="54" height="66" rx="11" fill="#fff" stroke="#78aab3" strokeWidth="1.5"/>
          <path d="M120 36h23m-23 9h31m-31 9h20m-20 9h29m-29 9h13" stroke="#6897a9" strokeWidth="3" strokeLinecap="round"/>
          <circle cx="234" cy="56" r="26" fill="#d0efe6" stroke="#95d6c9"/><circle cx="234" cy="56" r="19" fill="#087969"/>
          <path d="m225 56 6 6 12-13" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </div></div>
      <div className="ov-switch"><nav aria-label="Validator tools">
        {[['validate','braces','Validate JSON'],['consent-digest','hash','Consent digest'],['sdk','code','SDK']].map(([k,icon,text])=>
          <a id={k} key={k} href={'#'+k} onClick={()=>setTab(k)} aria-current={tab===k?'page':undefined}><Icon name={icon}/>{text}</a>)}
      </nav><div><Icon name="lock" size={15}/>Runs in your browser</div></div>
      <div hidden={tab!=='validate'}><Workspace digestMode={false}/></div>
      <div hidden={tab!=='consent-digest'}><Workspace digestMode={true}/></div>
      <div hidden={tab!=='sdk'}><Sdk href={download} playground={playground}/></div>
      <footer><span><Icon name="lock" size={15}/>Your input stays on this device. Nothing is sent or saved by this tool.</span>
      {playground && <a href={playground}>SDK Playground <Icon name="arrow" size={13}/></a>}
      <a href={base+'/docs/quickstart/'}>Developer guide <Icon name="arrow" size={13}/></a></footer>
    </main>
  </div>;
}
