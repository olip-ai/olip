import {validate,checkPreview,consentDigest} from '@olip-ai/sdk';
export async function evaluate(vectors){
  const out=[];
  for(const {kind,encoded} of vectors){
    const data=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const rows=kind==='preview'?await checkPreview(data):validate(kind,data);
    let digest=null;
    if(kind==='preview') {
      try {digest=await consentDigest(data)}
      catch(e){if(e.message!==rows.at(-1).code)throw e}
    }
    out.push({rows,digest});
  }
  return out;
}
