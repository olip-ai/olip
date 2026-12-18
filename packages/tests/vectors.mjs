import fs from 'node:fs';
import {consentDigest} from '../../protocol/reference/lib/olip-core.mjs';

const read = f => JSON.parse(fs.readFileSync('protocol/'+f,'utf8'));
const vectors=[];
function add(name,kind,payload,expected='SCHEMA_VALID',hash) {
  const bytes=Buffer.isBuffer(payload)?payload:Buffer.from(typeof payload==='string'?payload:JSON.stringify(payload));
  vectors.push({name,kind,encoded:bytes.toString('base64'),expected,hash});
}
const fixtures={};
for(const folder of ['examples','examples-0.2']) {
  for(const file of fs.readdirSync('protocol/'+folder).filter(x=>x.endsWith('.json')).sort()) {
    const {schema,example}=read(folder+'/'+file);
    if(!schema) continue;
    const kind=schema.includes('/')?schema:'0.1/'+schema;
    fixtures[kind]=example;
    add(file,kind,example);
  }
}
const brief='0.1/casebrief', preview='0.1/handoff-preview', obj=fixtures[brief], p=fixtures[preview];
const parts={
  '0.1/intake-policy':fixtures['0.1/intake-policy-response'].intake_policy,
  '0.1/professional-identity':read('examples/04-identity-verified.json').example.professional,
  '0.1/policy-gate':p.policy_gate,
  '0.2/key-binding':fixtures['0.2/key-bindings'].bindings[0]
};
for(const [key,value] of Object.entries(parts)){fixtures[key]=value;add('component '+key,key,value)}
if(Object.keys(fixtures).length!==20) throw Error('Missing schema');
for(const [key,value] of Object.entries(fixtures)) {
  const [wire,name]=key.split('/');
  const {required}=read((wire==='0.1'?'schemas/':'schemas-0.2/')+name+'.json');
  const bad=structuredClone(value);
  delete bad[required[0]];
  add('missing '+key,key,bad,'SCHEMA_INVALID');
}
for(const [value,expected] of [['2024-02-29T12:00:00-08:00',true],['2026-02-29T12:00:00Z',false],['2026-12-01T12:00:00',false],['2026-12-01T12:00:00+25:00',false]]){
  add('timestamp '+value,brief,{...obj,created_at:value},expected?'SCHEMA_VALID':'SCHEMA_INVALID');
}
for(const email of ['broken','x@localhost','a+b@example.test','a..b@example.test']){
  add('email '+email,brief,{...obj,client:{...obj.client,email}},email==='a+b@example.test'?'SCHEMA_VALID':'SCHEMA_INVALID');
}
for(const [url,valid] of [['https://registry.example.test/a%20b',true],['https://invalid url',false],['relative',false],['urn:test:example',true]]){
  const key='0.1/professional-identity',item=structuredClone(parts[key]);
  item.licenses[0].verification.source.url=url;
  add('URI '+url,key,item,valid?'SCHEMA_VALID':'SCHEMA_INVALID');
}
for(const [label,value,code] of [
  ['repeated key','{"key":1,"k\\u0065y":2}','DUPLICATE_KEY'],
  ['duplicate nested','{"a":[{"x":"a","x":"b"}]}','DUPLICATE_KEY'],
  ['surrogate','{"x":"\\ud800"}','INVALID_UNICODE'],
  ['invalid encoding',Buffer.from([255]),'INVALID_UTF8'],
  ['malformed','{"local_secret_marker":','INVALID_JSON'],
  ['unsafe integer','9007199254740992','NUMBER_RANGE'],
  ['too large','é'.repeat(131073),'INPUT_SIZE'],
  ['size boundary','{}'+' '.repeat(262142),'SCHEMA_INVALID'],
  ['too deep','['.repeat(49)+']'.repeat(49),'INPUT_DEPTH'],
  ['depth boundary','['.repeat(48)+']'.repeat(48),'SCHEMA_INVALID'],
  ['non-finite','1e500','NUMBER_RANGE'],['NaN','NaN','INVALID_JSON'],
  ['bad id',{...obj,id:'abc\n'},'SCHEMA_INVALID'],
  ['invalid extension',{...obj,extensions:{local_secret_marker:'local_secret_marker'}},'SCHEMA_INVALID'],
  ['invalid client',{...obj,client:{email:'local_secret_marker'}},'SCHEMA_INVALID']
])add(label,brief,value,code);
for (const id of ['0.1/common','__proto__','5.0/casebrief','0.2/keys'])add('unsupported '+id,id,{},'UNKNOWN_SCHEMA');
const original='sha256:fd62d67c0020cd8a7a212d933db6827f3d66afc1377ba4ef590bbc35f0fefeb4';
add('published preview','preview',p,'DIGEST_MATCH',original);
function altered(name,mutate,expect='DIGEST_MISMATCH') {
  const v=structuredClone(p);mutate(v);
  const hash=consentDigest({...v,recipient_id:v.recipient.professional_id});
  add(name,'preview',v,expect,hash);
}
altered('reordered fields',v=>v.shared_fields.reverse(),'DIGEST_MATCH');
altered('recipient',v=>v.recipient.professional_id='prf_test_chen');
altered('casebrief',v=>v.casebrief_id='cbr_test_002');
altered('revision',v=>v.casebrief_revision++);
altered('purpose',v=>v.purpose='request_consultation');
altered('mode',v=>v.mode='direct_firm_intake');
altered('notice version',v=>v.notice_version+='-changed');
altered('field path',v=>v.shared_fields[0].path='different');
altered('field value',v=>v.shared_fields[0].value='local_secret_marker');
altered('metadata only',v=>v.shared_fields[0].label='Changed label','DIGEST_MATCH');
altered('nested unicode and numbers',v=>v.shared_fields[0].value={'10':'x','2':'y','𐀀':null,'\ue000':['é','e\u0301','\n"\\',-9007199254740991,9007199254740991,true,false,{}]});
altered('recomputed digest',v=>{v.recipient.professional_id='prf_test_other';v.consent_digest=consentDigest({...v,recipient_id:v.recipient.professional_id})},'DIGEST_MATCH');
add('invalid wire version','preview',{...p,olip_version:'0.2'},'SCHEMA_INVALID');
add('duplicate paths','preview',{...p,shared_fields:[...p.shared_fields,p.shared_fields[0]]},'DUPLICATE_PATH');
for(const n of ['1.0','1e0','0.1']){
  add('fraction '+n,'preview',JSON.stringify(p).replace(JSON.stringify(p.shared_fields[0].value),n),'DECIMAL_TOKEN');
}
export default vectors;
