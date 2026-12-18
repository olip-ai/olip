import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import webpack from 'webpack';

const base=path.resolve('packages/out'), dir=path.join(base,'demo');
fs.mkdirSync(dir,{recursive:true});
const file=path.join(base,'olip-ai-sdk-0.1.0-rc.1.tgz');
execFileSync('tar',['xzf',file,'-C',dir]);
const stats=await new Promise((res,rej)=>webpack({
  mode:'production',target:'web',entry:'./packages/demo/demo.mjs',devtool:false,performance:false,
  resolve:{alias:{'@olip-ai/sdk$':path.join(dir,'package/index.js')}},
  output:{path:dir,filename:'bundle.js'}
},(e,s)=>e?rej(e):res(s)));
if(stats.hasErrors())throw Error(stats.toString({all:false,errors:true}));
const load=f=>fs.readFileSync(f,'utf8');
const font=fs.readFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2').toString('base64');
const style=load('packages/demo/style.css').replace('__FONT__',()=>font);
const code=load(path.join(dir,'bundle.js')).replace(/<\/script/gi,'<\\/script');
const sha=createHash('sha256').update(code).digest('base64');
const notices=['NOTICE','LICENSE','LICENSES/CC-BY-4.0.txt','LICENSES/CC0-1.0.txt',
  ...['@fontsource-variable/inter','ajv','ajv-formats','fast-deep-equal'].map(n=>'node_modules/'+n+'/LICENSE')].map(load).join('\n').replaceAll('--','- -');
const html=load('packages/demo/index.html').replace('__CSS__',()=>style).replace('__HASH__',()=>sha)
  .replace('__JS__',()=>code).replace('__LICENSES__',()=>notices);
fs.writeFileSync(path.join(base,'OLIP-SDK-Playground.html'),html);
