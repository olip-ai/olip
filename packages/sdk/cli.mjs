#!/usr/bin/env node
import {validate,checkPreview} from './index.js';
const args=process.argv.slice(2);
const failure=code=>[{protocolRelease:'1.0.0',check:'structure',outcome:'indeterminate',code,pointer:'',transmitted:false}];
async function run(){
  if(args.length!==1)return failure('USAGE');
  const chunks=[];
  let size=0;
  for await(const bytes of process.stdin){
    size+=bytes.length;
    if(size>262144)return validate('0.1/casebrief',new Uint8Array(262145));
    chunks.push(bytes);
  }
  const input=Buffer.concat(chunks);
  return args[0]==='preview'?checkPreview(input):validate(args[0],input);
}
const reports=await run().catch(()=>failure('CHECK_UNAVAILABLE'));
console.log(JSON.stringify(reports));
process.exitCode=reports.some(r=>['unsupported','indeterminate'].includes(r.outcome))?2:reports.some(r=>r.outcome==='fail')?1:0;
