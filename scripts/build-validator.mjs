// Generate from frozen release files only. No remote schema resolution or runtime code generation.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import webpack from 'webpack';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import standalone from 'ajv/dist/standalone/index.js';
import {_} from 'ajv';

const root = fileURLToPath(new URL('../', import.meta.url));
const sdk = path.join(root, 'sdk/validator');
const out = path.join(sdk, 'dist');
const download = path.join(root, 'static/sdk');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const sha = data => createHash('sha256').update(data).digest('hex');
execFileSync(process.execPath, ['tools/verify-freeze.mjs'], {cwd: root, stdio:'inherit'});
const release = JSON.parse(read('releases/1.0.0/index.json'));
const ajv = new Ajv({allErrors:true, strict:false, ownProperties:true, code:{
  source:true, formats:_`require("ajv-formats/dist/formats").fullFormats`
}});
addFormats(ajv);
const map = {}, schemas = [];
for (const file of release.artifacts) {
  const hit = /^schemas(-0\.2)?\/([a-z0-9-]+)\.json$/.exec(file.path);
  if (!hit) continue;
  const wire = hit[1] ? '0.2' : '0.1', name = hit[2];
  const raw = read('protocol/'+file.path), schema = JSON.parse(raw);
  if (sha(raw)!==file.sha256 || schema.$id !== `https://olip.ai/spec/${wire}/schemas/${name}.json`) {
    throw Error('Release mismatch in ' + file.path);
  }
  ajv.addSchema(schema);
  if (name === 'common') continue; // Definitions only, never a payload.
  map['v'+schemas.length] = schema.$id;
  schemas.push({id:wire+'/'+name, wire, name, sha256:file.sha256, url:schema.$id});
}
if (schemas.length !== 20) throw Error('Unexpected OLIP 1.0 schema inventory');
fs.writeFileSync(path.join(sdk,'generated.cjs'),standalone(ajv,map) +
  '\nexports.catalog = '+JSON.stringify(schemas)+';\n');
fs.rmSync(out,{force:true,recursive:true});
fs.mkdirSync(download,{recursive:true});
const stats = await new Promise((resolve,reject)=>webpack({
  mode:'production', context:sdk, entry:'./index.mjs', target:['web','es2020'],
  experiments:{outputModule:true}, devtool:false, performance:false,
  output:{path:out, filename:'olip-validator.mjs', library:{type:'module'}},
},(err,stats)=>err ? reject(err) : resolve(stats)));
if (stats.hasErrors()) throw Error(stats.toString({all:false,errors:true}));
const copy = (from,to) => fs.copyFileSync(path.join(root,from),path.join(out,to));
for (const f of ['cli.mjs','olip-validator.d.mts','README.md']) copy('sdk/validator/'+f,f);
for (const f of ['Apache-2.0','CC-BY-4.0','CC0-1.0']) copy('LICENSES/'+f+'.txt',f+'.txt');
copy('NOTICE','NOTICE');
const req = createRequire(import.meta.url);
for (const name of ['ajv','ajv-formats','fast-deep-equal']) {
  fs.copyFileSync(req.resolve(name+'/LICENSE'),path.join(out,name+'-LICENSE.txt'));
}
const sample = JSON.parse(read('protocol/examples/07-casebrief.json')).example;
fs.writeFileSync(path.join(out,'casebrief.json'),JSON.stringify(sample,null,2)+'\n');
const entries = fs.readdirSync(out).sort();
for (const f of entries) fs.utimesSync(path.join(out,f),new Date('2026-12-18T00:00:00Z'),new Date('2026-12-18T00:00:00Z'));
const archive = 'olip-validator-1.0.0.zip', dest = path.join(download,archive);
fs.rmSync(dest,{force:true});
execFileSync('zip',['-q','-X',dest,...entries],{cwd:out,env:{...process.env,TZ:'UTC'}});
fs.writeFileSync(dest+'.sha256',sha(fs.readFileSync(dest))+'  '+archive+'\n');
console.log('Built shared validator for '+schemas.length+' payload schemas.');
