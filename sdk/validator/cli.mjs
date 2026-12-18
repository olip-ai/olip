#!/usr/bin/env node
import {createReadStream} from 'node:fs';
import {validateJson,schemas,maxBytes} from './olip-validator.mjs';

const [schema,file,...rest]=process.argv.slice(2);
if (schema==='--list' && !file) console.log(schemas.map(x=>x.id).join('\n'));
else if (!schemas.some(s=>s.id===schema) || !file || rest.length) {
  console.error('Usage: node cli.mjs --list | <schema> <file or ->');
  process.exitCode=2;
} else {
  try {
    const stream=file==='-' ? process.stdin : createReadStream(file);
    const chunks=[];
    let bytes=0;
    for await (const chunk of stream) {
      bytes+=chunk.length;
      if (bytes>maxBytes) break;
      chunks.push(chunk);
    }
    const source=bytes>maxBytes ? ' '.repeat(maxBytes+1) : new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
    const result=validateJson(schema,source);
    console.log(JSON.stringify(result,null,2));
    process.exitCode=result.valid ? 0 : 1;
  } catch {
    console.error('Unable to read UTF-8 JSON input.');
    process.exitCode=2;
  }
}
