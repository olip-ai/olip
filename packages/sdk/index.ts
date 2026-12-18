// SPDX-License-Identifier: Apache-2.0
import {validateJson, checkConsentDigest, maxBytes} from './olip-validator.mjs';
import {required} from './catalog.js';
export type {Payloads} from './catalog.js';
export type SchemaKey = keyof typeof required;
export type Input = Uint8Array | string;
export type Result = {
  protocolRelease: '1.0.0';
  check: 'structure' | 'preview_digest';
  outcome: 'pass' | 'fail' | 'unsupported' | 'indeterminate';
  code: string;
  pointer: string;
  transmitted: false;
};

const preview = '0.1/handoff-preview';
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true});
function result(code:string, outcome:Result['outcome']='fail', pointer='', check:Result['check']='structure'):Result {
  return {protocolRelease:'1.0.0', check, outcome, code, pointer, transmitted:false};
}

// Preserve numeric token spelling for the stricter digest profile. The frozen
// validator handles syntax, duplicate object keys and schema checks.
function inspect(kind:SchemaKey, input:Input, digest:boolean) {
  if (typeof kind!=='string' || !Object.hasOwn(required, kind)) return {error:result('UNKNOWN_SCHEMA','unsupported')};
  let source:string;
  if (typeof input === 'string') {
    if (input.length>maxBytes || encoder.encode(input).length>maxBytes) return {error:result('INPUT_SIZE')};
    source=input;
  } else if (input instanceof Uint8Array) {
    if (input.byteLength>maxBytes) return {error:result('INPUT_SIZE')};
    try { source=decoder.decode(input); } catch { return {error:result('INVALID_UTF8')}; }
  } else return {error:result('INPUT_TYPE')};
  let depth=0, fractional=false;
  for (let i=0;i<source.length;i++) {
    const c=source[i];
    if (c==='"') {
      while (++i<source.length && source[i]!=='"') if (source[i]==='\\') i++;
    } else if (c==='{' || c==='[') {
      if (++depth>48) return {error:result('INPUT_DEPTH')};
    } else if (c==='}' || c===']') depth--;
    else if (c==='.' || c==='e' || c==='E') {
      if (i && /[0-9]/.test(source[i-1])) fractional=true;
    }
  }
  const original=validateJson(kind,source);
  if (original.stage==='input') return {error:result(original.issues[0].code)};
  const value=JSON.parse(source);
  if (hasLoneSurrogate(value)) return {error:result('INVALID_UNICODE')};
  if (digest && fractional) return {error:result('DECIMAL_TOKEN')};
  if (!original.valid) {
    const missing=value && typeof value==='object' && !Array.isArray(value)
      ? required[kind].find(k=>!Object.hasOwn(value,k)) : undefined;
    return {error:result('SCHEMA_INVALID','fail',missing?'/'+missing:'')};
  }
  if (digest) {
    const paths=new Set<string>();
    for (const {path} of value.shared_fields) {
      if (paths.has(path)) return {error:result('DUPLICATE_PATH','fail','/shared_fields','preview_digest')};
      paths.add(path);
    }
  }
  return {source};
}
function hasLoneSurrogate(x:unknown):boolean {
  if (typeof x==='string') return /[\uD800-\uDFFF]/u.test(x);
  return !!x && typeof x==='object' && Object.entries(x).some(([k,v])=>hasLoneSurrogate(k)||hasLoneSurrogate(v));
}
const valid=()=>result('SCHEMA_VALID','pass');
export function validate(kind:SchemaKey, input:Input):Result[] {
  return [inspect(kind,input,false).error ?? valid()];
}
async function compare(input:Input) {
  const data=inspect(preview,input,true);
  if (data.error) return {reports:data.error.check==='structure'?[data.error]:[valid(),data.error]};
  const checked=await checkConsentDigest(data.source);
  if (checked.status==='match' || checked.status==='mismatch') {
    const ok=checked.status==='match';
    return {digest:checked.digest, reports:[valid(),result(ok?'DIGEST_MATCH':'DIGEST_MISMATCH',
      ok?'pass':'fail','/consent_digest','preview_digest')]};
  }
  return {reports:[valid(),result('DIGEST_UNAVAILABLE','indeterminate','','preview_digest')]};
}
export async function checkPreview(input:Input):Promise<Result[]> {
  return (await compare(input)).reports;
}
export async function consentDigest(input:Input):Promise<string> {
  const answer=await compare(input);
  if (!answer.digest) throw new Error(answer.reports.at(-1)!.code);
  return answer.digest;
}
