// Apache-2.0. The downloaded module and the website use this same generated registry.
import compiled from './generated.cjs';
export const release = '1.0.0';
export const schemas = Object.freeze(compiled.catalog.map(s=>Object.freeze(s)));
export const maxBytes = 256 * 1024;
const limit = 25;
const registry = new Map(schemas.map((s,i)=>[s.id,compiled['v'+i]]));
const fail = (code,message) => ({code,path:'',message});
const encoder = new TextEncoder();

// Check nesting and repeated keys before the parser discards earlier occurrences.
// The JSON grammar is still checked by JSON.parse. Never forward raw parser errors.
function parse(source) {
  if (typeof source !== 'string') return {issue:fail('INPUT_TYPE','Provide a JSON string.')};
  if (source.length>maxBytes || encoder.encode(source).length>maxBytes)
    return {issue:fail('INPUT_SIZE','Use a JSON document of 256 KiB or less.')};
  const stack = [];
  try {
    for (let i=0;i<source.length;i++) {
      const c=source[i];
      if (c==='{' || c==='[') {
        if (stack.length>=64) return {issue:fail('INPUT_DEPTH','Reduce nesting to 64 levels or fewer.')};
        stack.push(c==='{' ? new Set() : null);
      } else if (c==='}' || c===']') stack.pop();
      else if (c==='"') {
        const start=i;
        while (++i<source.length && source[i]!=='"') if (source[i]==='\\') i++;
        let next=i+1;
        while (next<source.length && /\s/.test(source[next])) next++;
        const keys=stack[stack.length-1];
        if (source[next]===':' && keys) {
          const key=JSON.parse(source.slice(start,i+1));
          if (keys.has(key)) return {issue:fail('DUPLICATE_KEY','Remove the duplicate property in this object.')};
          keys.add(key);
        }
      }
    }
    const value=JSON.parse(source,(_k,v)=>{
      if (typeof v==='number' && (!Number.isFinite(v) || (Number.isInteger(v) && !Number.isSafeInteger(v))))
        throw new RangeError();
      return v;
    });
    return {value};
  } catch (e) {
    if (e instanceof RangeError) return {issue:fail('NUMBER_RANGE','Use finite numbers and safe integers.')};
    const pos=/position (\d+)/.exec(e.message);
    const prefix=pos ? source.slice(0,Number(pos[1])) : '';
    const line=pos ? prefix.split('\n').length : null;
    return {issue:{...fail('INVALID_JSON','Check quotation marks, commas and brackets.'),...(line?{line}:{})}};
  }
}
const pointer = key => key.replace(/~/g,'~0').replace(/\//g,'~1');
function explain({instancePath,keyword,params,message}) {
  const missing=keyword==='required' ? params.missingProperty : null;
  // State names are supplied by the caller. Do not echo them in shareable reports.
  if (instancePath.startsWith('/states/')) instancePath='/states/*';
  const path=instancePath+(missing ? '/'+pointer(missing) : '');
  let hint=message || 'Check the schema for this field.';
  if (missing) hint='Add this required field.';
  if (keyword==='additionalProperties') hint='Remove unrecognized properties from this object.';
  if (keyword==='const') hint='Use '+JSON.stringify(params.allowedValue)+'.';
  if (keyword==='enum') hint='Choose one of '+params.allowedValues.join(', ')+'.';
  if (keyword==='format') hint='Use a valid '+params.format+' value.';
  if (keyword==='type') hint='Expected '+params.type+'.';
  if (keyword==='pattern') hint='Use the pattern defined for this field in the schema.';
  return {code:'SCHEMA_'+keyword.replace(/[A-Z]/g,m=>'_'+m).toUpperCase(),path,message:hint};
}
export function validateJson(id,source) {
  const validate=registry.get(id);
  const report=(stage,issues,total=issues.length)=>({release,schema:validate?id:null,valid:stage==='valid',stage,
    issues,total,truncated:total>limit});
  if (!validate) return report('input',[fail('UNKNOWN_SCHEMA','Select an OLIP 0.1 or 0.2 payload schema.')]);
  const {value,issue}=parse(source);
  if (issue) return report('input',[issue]);
  const valid=validate(value);
  if (valid) return report('valid',[]);
  const errors=validate.errors;
  validate.errors=null;
  return report('schema',errors.slice(0,limit).map(explain),errors.length);
}

function canonical(value) {
  if (Array.isArray(value)) return '['+value.map(canonical).join(',')+']';
  if (value && typeof value==='object') return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  if (typeof value==='number' && !Number.isSafeInteger(value)) throw new RangeError();
  return JSON.stringify(value);
}

// Separate opt-in operation. The canonical string contains shared values; never put it in a report.
export async function checkConsentDigest(source) {
  const result=validateJson('0.1/handoff-preview',source);
  if (!result.valid) return {status:'invalid',result};
  const p=JSON.parse(source);
  const shared_fields=p.shared_fields.map(({path,value})=>({path,value})).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  let text;
  try {
    text=canonical({olip_version:p.olip_version,recipient_id:p.recipient.professional_id,
      casebrief_id:p.casebrief_id,casebrief_revision:p.casebrief_revision,purpose:p.purpose,
      mode:p.mode,shared_fields,notice_version:p.notice_version});
  } catch {return {status:'noncanonical'};}
  if (!globalThis.crypto?.subtle) return {status:'unavailable'};
  let hash;
  try { hash=await globalThis.crypto.subtle.digest('SHA-256',encoder.encode(text)); }
  catch {return {status:'unavailable'};}
  const digest='sha256:'+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
  return {status:digest===p.consent_digest?'match':'mismatch',digest,canonical:text};
}
