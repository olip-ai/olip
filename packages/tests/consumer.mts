import {validate,checkPreview,consentDigest, type Payloads, type Result, type SchemaKey} from '@olip-ai/sdk';

type Vector = {encoded:string,kind:SchemaKey|'preview'};
export async function evaluate(vectors:Vector[]){
  const answers=[];
  for(const {encoded,kind} of vectors){
    const input=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
    const rows:Result[]=kind==='preview'?await checkPreview(input):validate(kind,input);
    let digest:string|null=null;
    if(kind==='preview'){
      try { digest=await consentDigest(input); }
      catch(e) { if(!(e instanceof Error) || e.message!==rows.at(-1)?.code)throw e; }
    }
    answers.push({rows,digest});
  }
  return answers;
}
if(false){
  const field:Payloads['0.1/casebrief']['revision']=1;
  // @ts-expect-error frozen revision requires a number
  const invalid:typeof field='1';
  // @ts-expect-error the shared definitions file is not a payload
  validate('0.1/common','{}');
}
