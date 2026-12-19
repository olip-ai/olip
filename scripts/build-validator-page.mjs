// Stage only the validator and SDK. Never replace the newer hosted site with the historical docs build.
import './build-validator.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import webpack from 'webpack';

const root=fileURLToPath(new URL('../',import.meta.url));
const dist=path.join(root,'sdk/validator/dist');
const stage=path.join(dist,'staged');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const archive='olip-validator-1.0.0.zip';
const font=fs.readFileSync(path.join(root,'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).toString('base64');
const style=`@font-face{font-family:'Inter Variable';font-weight:100 900;src:url(data:font/woff2;base64,${font}) format('woff2')}
body{margin:0}h1,h2,p,dl,dd,pre{margin:0}svg{display:block}
${read('src/components/Validator/style.css')}`;
const stats=await new Promise((resolve,reject)=>webpack({
  mode:'production',target:'web',context:root,entry:'./src/components/Validator/standalone.js',
  module:{rules:[{test:/\.js$/,include:path.join(root,'src/components/Validator'),use:{
    loader:'babel-loader',options:{configFile:false,babelrc:false,presets:['@babel/preset-react']}
  }}]},
  devtool:false,performance:false,output:{path:dist,filename:'page.js'}
},(err,stats)=>err?reject(err):resolve(stats)));
if(stats.hasErrors())throw Error(stats.toString({all:false,errors:true}));
const js=fs.readFileSync(path.join(dist,'page.js'),'utf8').replace(/<\/script/gi,'<\\/script');
const jsHash=createHash('sha256').update(js).digest('base64');
const notices=['NOTICE','LICENSE','LICENSES/CC-BY-4.0.txt','LICENSES/CC0-1.0.txt',
  ...['react','react-dom','scheduler','@fontsource-variable/inter','ajv','ajv-formats','fast-deep-equal'].map(n=>'node_modules/'+n+'/LICENSE'),
  'sdk/validator/dist/page.js.LICENSE.txt'].map(f=>read(f)).join('\n').replaceAll('--','- -');
function html(download, playground = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${jsHash}'; style-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>Payload validator | OLIP</title>
<meta name="description" content="Check fictional OLIP 1.0 handoff JSON, compare consent digests and download the offline SDK.">
<link rel="canonical" href="https://olip.ai/validator/">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%2300776a'/%3E%3Cpath d='M7 16l6 6L25 9' fill='none' stroke='white' stroke-width='3'/%3E%3C/svg%3E">
<style>${style}</style></head>
<body><div id="root" data-playground="${playground}" data-download="${download}"><noscript>Enable JavaScript for local validation or <a href="${download}" download="${archive}">download the offline SDK</a>.</noscript></div>
<script>${js}</script>
<!--${notices}--></body></html>\n`;
}
for(const name of ['validator','sdk'])fs.mkdirSync(path.join(stage,name),{recursive:true});
for(const name of [archive,archive+'.sha256'])fs.copyFileSync(path.join(root,'static/sdk',name),path.join(stage,'sdk',name));
fs.writeFileSync(path.join(stage,'validator/index.html'),html('/sdk/'+archive, process.argv.includes('--with-sdk') ? '/sdk/' : ''));
const zip=fs.readFileSync(path.join(stage,'sdk',archive)).toString('base64');
fs.writeFileSync(path.join(dist,'OLIP-Validator-Preview.html'),html('data:application/zip;base64,'+zip));
console.log('Prepared the isolated page, SDK, checksum and offline preview. No deployment performed.');
