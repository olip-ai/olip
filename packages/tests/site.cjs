// Run after npm run stage:sdk. Test the overlay and the standalone review copy.
const fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {pathToFileURL}=require('node:url'), assert=require('node:assert/strict');
const {createHash}=require('node:crypto'), {chromium}=require('playwright');
const root=path.resolve('packages/out/site'), pages=path.resolve(process.argv[2]);
const dest=path.resolve(process.argv[3]||'packages/out/site-evidence');
fs.mkdirSync(dest,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=f=>fs.readFileSync(path.join(pages,f));
const headers=Object.fromEntries([...fs.readFileSync('static/.htaccess','utf8').matchAll(/Header always set ([\w-]+) "([^"]+)"/g)].map(m=>[m[1],m[2]]));
const served=[];
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost').pathname;
  served.push(url);
  const rel=url.replace(/^\//,'').replace(/\/$/,'/index.html');
  const file=[root,pages].map(x=>path.join(x,rel||'index.html')).find(f=>fs.existsSync(f)&&fs.statSync(f).isFile());
  if(!file){res.writeHead(404);res.end();return}
  res.writeHead(200,{...headers,'Content-Type':file.endsWith('.html')?'text/html':file.endsWith('.txt')?'text/plain':'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
const version='sdk/0.1.0-rc.1/';
const manifest=bytes(version+'SHA256SUMS.txt');
const artifacts=new Map(manifest.toString().trim().split('\n').map(row=>row.split('  ').reverse()));
assert.equal(artifacts.size,4);
for(const [name,hash] of artifacts)assert.equal(sha(bytes(version+name)),hash);
assert.equal(bytes('sitemap.xml').toString().split('<loc>https://olip.ai/sdk/</loc>').length,2);
assert.ok(bytes('llms.txt').includes('https://olip.ai/'+version+'SHA256SUMS.txt'));
const local=pathToFileURL(path.resolve('packages/out/OLIP-Sprint-05-Preview.html')).href;
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch();
  try{
    for(const mode of ['web','local']){
      const p=await browser.newPage({acceptDownloads:true,permissions:['clipboard-read','clipboard-write']});
      const issues=[],requests=[];
      p.setDefaultTimeout(6000);
      p.on('pageerror',e=>issues.push(e.message));
      p.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,120))});
      p.on('websocket',()=>issues.push('socket'));
      p.on('request',r=>{if(!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))requests.push(r.url())});
      const at=s=>p.locator(s);
      const see=text=>p.getByText(text,{exact:true}).waitFor();
      const shot=async name=>{
        await p.evaluate(()=>document.fonts.ready);
        await p.screenshot({path:path.join(dest,'OLIP-Sprint-05-'+name+'.png'),fullPage:true});
      };
      const web=mode==='web', url=web?base+'/sdk/':local;
      if(!web)await p.context().setOffline(true);
      await p.goto(url);await see('Digest matches');
      assert.deepEqual(requests,[url]);requests.length=0;served.length=0;
      for(const width of [320,360,390,412,560,768,820,860,1024,1280,1440]){
        await p.setViewportSize({width,height:width<500?844:940});
        await p.evaluate(()=>document.fonts.ready);
        const fit=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
        await fit();
        if(web&&[390,1440].includes(width))await shot(width===390?'Mobile':'Desktop');
        await at('#change').focus();await p.keyboard.press('Enter');await see('Digest mismatch');
        assert.equal(await at('#shape').innerText(),'Valid');
        await at('#detail summary').click();
        await at('#languages button').last().click();await see('PyPI');
        await see('python -m pip install olip-sdk==0.1.0rc1');
        assert(await at('#copyInstall').isDisabled());
        await at('#archiveMode').click();await see('Download .whl');
        await at('#hashes summary').click();await fit();
        if(web&&[390,1440].includes(width))await shot(width===390?'Mobile-Python':'Desktop-Python');
        await at('#hashes summary').click();
        await at('#resetBtn').click();await see('Digest matches');await see('npm');
      }
      await at('header a.get').click();
      assert.equal(new URL(p.url()).hash,'#downloads');
      assert.deepEqual(served,[]);
      const download=async locator=>{
        const [file]=await Promise.all([p.waitForEvent('download'),locator.click()]);
        const name=file.suggestedFilename(), b=fs.readFileSync(await file.path());
        if(name==='SHA256SUMS.txt')assert.deepEqual(b,manifest);
        else assert.equal(sha(b),artifacts.get(name));
        if(web)fs.writeFileSync(path.join(dest,name),b);
        return name;
      };
      for(const [i,ext] of ['tgz','tgz','whl'].entries()){
        await at('#languages button').nth(i).click();
        await at('#registryMode').click();
        assert.equal(await at('#installLine').textContent(),i===2?'python -m pip install olip-sdk==0.1.0rc1':'npm install @olip-ai/sdk@0.1.0-rc.1');
        assert(await at('#planned').isVisible());
        assert(await at('#copyInstall').isDisabled());
        assert(await at('#kit').isHidden());
        await at('#archiveMode').click();
        await at('#copyInstall').click();
        await see('Copied');
        assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),await at('#installLine').textContent());
        const name=await download(at('#archive'));
        assert.ok(name.endsWith('.'+ext));
        assert.ok((await at('#installLine').innerText()).includes(name));
        assert.equal(await at('#filename').innerText(),['example.mjs','example.mts','example.py'][i]);
      }
      assert.equal(await download(at('#offline')),'OLIP-SDK-Playground.html');
      await at('#hashes summary').click();
      for(const link of await at('#inventory a').all())await download(link);
      assert.equal(await download(at('#sums')),'SHA256SUMS.txt');
      if(web){
        assert.equal(served.length,9);
        assert(served.every(u=>u.startsWith('/'+version)));
        assert(requests.every(u=>u.startsWith(base+'/'+version)));
      }else {assert.deepEqual(requests,[]);assert.deepEqual(served,[])}
      served.length=0;
      requests.length=0;
      const verify=async (b,expected)=>{
        const [chooser]=await Promise.all([p.waitForEvent('filechooser'),at('#verify').click()]);
        await chooser.setFiles({name:'renamed.file',mimeType:'application/octet-stream',buffer:b});
        await p.waitForFunction(t=>document.querySelector('#verdict').textContent.startsWith(t),expected);
      };
      for(const name of artifacts.keys()){
        const b=bytes(version+name);
        await verify(b,'File matches '+name);
        b[b.length-1]^=1;await verify(b,'No match.');
      }
      await verify(Buffer.alloc(0),'No match.');
      await at('#resetBtn').click();assert.equal(await at('#verdict').textContent(),'');
      assert.deepEqual(served,[]);assert.deepEqual(requests,[]);assert.deepEqual(issues,[]);
      assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,'']);
      console.log('PASS',mode,'11 widths, all language downloads, hashes, altered files, no background requests or storage');
      await p.close();
    }
    // Exercise the post-publication control in memory. Never write an unlocked page.
    const enabled=await browser.newPage({permissions:['clipboard-read','clipboard-write']});
    const source=fs.readFileSync(path.join(root,'sdk/index.html'),'utf8');
    const script=source.match(/<script>([\s\S]*?)<\/script>/)[1];
    const live=script.replace('const review = true;', 'const review = false;');
    assert.notEqual(script,live);
    const digest=s=>createHash('sha256').update(s).digest('base64');
    const html=source.replace(script,()=>live).replace(digest(script),digest(live));
    await enabled.route(base+'/sdk/',route=>route.fulfill({contentType:'text/html',body:html}));
    await enabled.goto(base+'/sdk/');
    await enabled.getByText('Digest matches',{exact:true}).waitFor({timeout:6000});
    for(const [i,lang] of ['JavaScript','TypeScript','Python'].entries()){
      await enabled.getByText(lang,{exact:true}).click();
      assert(await enabled.locator('#planned').isHidden());
      await enabled.locator('#copyInstall').click({timeout:3000});
      await enabled.getByText('Copied',{exact:true}).waitFor({timeout:3000});
      assert.equal(await enabled.evaluate(()=>navigator.clipboard.readText()),
        i===2?'python -m pip install olip-sdk==0.1.0rc1':'npm install @olip-ai/sdk@0.1.0-rc.1');
    }
    await enabled.close();
    console.log('PASS three registry copy commands in an in-memory post-publication fixture');
    const v=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await v.goto(base+'/validator/#sdk');await v.locator('#sdk[aria-current="page"]').waitFor({timeout:6000});
    assert(await v.getByText('Get the JavaScript, TypeScript and Python SDKs').isVisible());
    const [zip]=await Promise.all([v.waitForEvent('download'),v.locator('.ov-download').tap()]);
    assert.equal(sha(fs.readFileSync(await zip.path())),'2fc3cd2566889019777b8e1bb980d401e294be9f2f474f4c734a62f9317ba511');
    await v.getByText('Get the JavaScript, TypeScript and Python SDKs').tap();
    await v.getByText('Digest matches',{exact:true}).waitFor();
    await v.locator('header .get').tap();await v.getByText('Python',{exact:true}).tap();
    await v.locator('#archiveMode').tap();
    assert(await v.getByText('Download .whl').isVisible());
    await v.getByText('Open validator',{exact:false}).tap();
    await v.locator('#schemaSel').waitFor();
    console.log('PASS touch navigation, validator round trip and original ZIP');
    const a=await browser.newPage({bypassCSP:true});
    await a.goto(base+'/sdk/');
    await a.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
    for(const width of [390,1440]){
      await a.setViewportSize({width,height:900});
      for(const state of ['initial','changed']){
        if(state==='changed'){
          await a.locator('#change').click();await a.locator('#archiveMode').click();await a.locator('#hashes summary').click();
          await a.locator('#languages button').last().click();
        }
        const violations=await a.evaluate(async()=> (await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']})).violations.map(f=>[f.id,f.nodes[0].target,f.nodes[0].failureSummary]));
        assert.deepEqual(violations,[]);
      }
      await a.locator('#hashes summary').click();await a.locator('#resetBtn').click();
    }
    console.log('PASS 4 axe scans, 390 and 1440 px');
  } finally {await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,1250));process.exitCode=1}).finally(()=>server.close());
