import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {makeValidator} from '../protocol/conformance/schema-validator.mjs';
import {consentDigest} from '../protocol/reference/lib/olip-core.mjs';
import {schemas,validateJson,checkConsentDigest,maxBytes} from '../sdk/validator/dist/olip-validator.mjs';

const read = name => JSON.parse(readFileSync(new URL('../protocol/'+name,import.meta.url),'utf8'));
const sample = name => read('examples/'+name+'.json').example;
const preview = sample('08-handoff-preview');
const json = JSON.stringify;

test('all 18 declared examples and four components agree with the independent reference runner',async()=>{
  const reference = await makeValidator();
  const covered = new Set();
  function verify(id,value) {
    assert.equal(reference(id,value).ok,true,id);
    const result = validateJson(id,json(value));
    assert.equal(result.valid,true,id+json(result.issues));
    assert.equal(result.schema,id);
    const [wire,name] = id.split('/');
    const schema = read((wire==='0.2'?'schemas-0.2/':'schemas/')+name+'.json');
    const bad = {...value};
    delete bad[schema.required[0]];
    assert.equal(reference(id,bad).ok,false,id);
    assert.equal(validateJson(id,json(bad)).valid,false,id);
    covered.add(id);
  }
  let count=0;
  for(const dir of ['examples','examples-0.2']) {
    for(const file of readdirSync(new URL('../protocol/'+dir+'/',import.meta.url)).filter(f=>f.endsWith('.json'))) {
      const {schema,example}=read(dir+'/'+file);
      if(!schema)continue;
      verify(schema.includes('/')?schema:'0.1/'+schema,example);
      count++;
    }
  }
  assert.equal(count,18);
  verify('0.1/professional-identity',sample('04-identity-verified').professional);
  verify('0.1/intake-policy',sample('06-intake-policy').intake_policy);
  verify('0.1/policy-gate',preview.policy_gate);
  verify('0.2/key-binding',read('examples-0.2/21-key-bindings.json').example.bindings[0]);
  assert.equal(covered.size,20);
  assert.deepEqual(covered,new Set(schemas.map(s=>s.id)));
});

test('strict JSON, byte and depth limits, no schema guessing or prototype lookup',()=>{
  for(const id of ['0.1/common','__proto__','constructor','casebrief','5.0/casebrief'])
    assert.equal(validateJson(id,'{}').issues[0].code,'UNKNOWN_SCHEMA');
  for(const [value,code] of [
    [null,'INPUT_TYPE'], ['{"bad":','INVALID_JSON'], ['{"x":1,"\\u0078":2}','DUPLICATE_KEY'],
    [' '.repeat(maxBytes+1),'INPUT_SIZE'], ['é'.repeat(maxBytes/2+1),'INPUT_SIZE'],
    ['['.repeat(65)+']'.repeat(65),'INPUT_DEPTH'], ['9007199254740992','NUMBER_RANGE'], ['1e888','NUMBER_RANGE'],
  ]) assert.equal(validateJson('0.1/casebrief',value).issues[0].code,code);
  assert.equal(validateJson('0.1/casebrief','['.repeat(64)+']'.repeat(64)).stage,'schema');
  assert.equal(validateJson('0.1/casebrief','{}'+' '.repeat(maxBytes-2)).stage,'schema');
});

test('wire version, format and required fields have actionable paths',()=>{
  const obj=sample('07-casebrief');
  delete obj.revision;
  obj.created_at='yesterday';
  obj.olip_version='0.2';
  const report=validateJson('0.1/casebrief',json(obj));
  for(const path of ['/revision','/created_at','/olip_version'])assert.ok(report.issues.some(i=>i.path===path));
  assert.ok(!json(report).includes('yesterday'));
});

test('reports omit payload values and user-defined state names, with bounded issue lists',()=>{
  const marker='sensitiveExampleOnly';
  const obj=sample('14-status-machine');
  for(let i=0;i<40;i++)obj.states[marker+i]=marker;
  const report=validateJson('0.1/status-machine',json(obj));
  assert.equal(report.issues.length,25);
  assert.equal(report.total,40);
  assert.equal(report.truncated,true);
  assert.equal(report.issues[0].path,'/states/*');
  for (const r of [report,validateJson('0.1/casebrief','{'+marker),validateJson('0.1/casebrief',json({[marker]:marker}))])
    assert.ok(!json(r).includes(marker));
});

test('consent digest matches reference, detects edits and rejects malformed previews',async()=>{
  const p=structuredClone(preview);
  p.shared_fields.reverse();
  const first=await checkConsentDigest(json(p));
  assert.equal(first.status,'match');
  assert.equal(first.digest,consentDigest({...p,recipient_id:p.recipient.professional_id}));
  p.shared_fields[0].value='changed';
  assert.equal(validateJson('0.1/handoff-preview',json(p)).valid,true);
  assert.equal((await checkConsentDigest(json(p))).status,'mismatch');
  p.shared_fields[0].value=0.5;
  assert.equal((await checkConsentDigest(json(p))).status,'noncanonical');
  assert.equal((await checkConsentDigest('{}')).status,'invalid');
});

test('offline CLI lists schemas, reads files and stdin, returns distinct exit codes',()=>{
  const run=(args,input='')=>spawnSync(process.execPath,['cli.mjs',...args],{
    cwd:new URL('../sdk/validator/dist/',import.meta.url),input,encoding:'utf8'});
  assert.equal(run(['--list']).stdout.trim().split('\n').length,20);
  assert.equal(run(['0.1/casebrief','casebrief.json']).status,0);
  assert.equal(run(['0.1/casebrief','-'],json(sample('07-casebrief'))).status,0);
  assert.equal(run(['0.1/casebrief','-'],'{').status,1);
  assert.equal(run(['0.1/casebrief','-'],Buffer.from([255])).status,2);
  assert.equal(run(['0.1/casebrief','missing.json']).status,2);
  assert.equal(run(['unknown','-']).status,2);
});
