const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require('playwright');
const out=path.resolve(process.argv[2]),url=pathToFileURL(path.resolve('packages/out/OLIP-SDK-Playground.html')).href;
const axe=fs.readFileSync(path.resolve('node_modules/axe-core/axe.min.js'),'utf8');
(async()=>{
const browser=await chromium.launch();
try{
 const page=await browser.newPage({acceptDownloads:true});
 page.setDefaultTimeout(4500);
 const events=[],issues=[];
 page.on('request',req=>{if(req.url()!==url&& !req.url().startsWith('data:'))events.push(req.resourceType())});
 page.on('pageerror',e=>issues.push(e.message.slice(0,125)));
 page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,180))});
 page.on('websocket',()=>events.push('socket'));
 await page.context().setOffline(true);
 await page.goto(url);
 const visible=async label=>page.getByText(label,{exact:true}).waitFor();
 const button=name=>page.getByRole('button',{name,exact:true});
 const snap=async name=>{
   await page.evaluate(()=>{scrollTo(0,0);return document.fonts.ready});
   await page.screenshot({path:path.join(out,'OLIP-Sprint-03-'+name+'.png'),fullPage:true});
 };
 await visible('Digest matches');
 const sizes=[320,360,390,412,768,820,860,1024,1280,1440];
 for(const width of sizes){
  await page.setViewportSize({width,height:width<500?844:960});
  await page.evaluate(()=>document.fonts.ready);
  const check=async()=>{
    const w=await page.evaluate(()=>document.documentElement.scrollWidth);
    assert.equal(w,width);
  };
  await check();
  const tag=width===390?'Mobile':width===1440?'Desktop':'';
  if(tag)await snap(tag);
  if(width===1440) await saveCode('original');
  await button('Change recipient').focus();await page.keyboard.press('Enter');
  await visible('Digest mismatch');
  assert.equal(await page.locator('#shape').innerText(),'Valid');
  await check();
  await page.getByText('View failed check',{exact:true}).click();
  assert.notEqual(await page.locator('#stored').textContent(),await page.locator('#computed').textContent());
  await check();
  if(tag)await snap(tag+'-Mismatch');
  if(width===1440){
    const d=page.waitForEvent('download');
    await button('Report').click();
    const raw=fs.readFileSync(await (await d).path(),'utf8');
    assert.doesNotMatch(raw,/chen|alvarez|sha256:|recipient_id|professional_id|example\.test/i);
    assert.equal(JSON.parse(raw).checks[1].code,'DIGEST_MISMATCH');
    fs.writeFileSync(path.join(out,'olip-checks.json'),raw);
    await saveCode('changed');
  }
  await button('Restore recipient').click();await visible('Digest matches');
  await button('Reset demo').click();await visible('Digest matches');
 }
 async function saveCode(stage){
  for(const lang of ['JavaScript','TypeScript','Python']){
    await button(lang).click();
    fs.writeFileSync(path.join(out,stage+'-'+await page.locator('#filename').innerText()),await page.locator('#example').textContent()+'\n');
  }
 }
 await button('Run again').click();await visible('Checked');
 assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,'']);
 await page.goto('about:blank');
 assert.deepEqual(events,[]);assert.deepEqual(issues,[]);
 console.log('PASS offline, keyboard, reset, report, zero network/storage and widths',sizes.join(', '));
 const a=await browser.newPage({bypassCSP:true});
 await a.goto(url);await a.getByText('Digest matches',{exact:true}).waitFor();await a.addScriptTag({content:axe});
 for(const width of [390,1440]) {
  await a.setViewportSize({width,height:900});
  for(const state of ['original','changed']){
   if(state==='changed'){
    await a.locator('#change').click();
    await a.getByText('Digest mismatch',{exact:true}).waitFor();
    await a.locator('summary').click();
   }
   const result=await a.evaluate(async()=> (await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']})).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]));
   console.log('axe',width,state,JSON.stringify(result));if(result.length)process.exitCode=1;
  }
  await a.locator('#resetBtn').click();
 }
 const val=await browser.newPage();
 await val.goto(pathToFileURL(path.resolve('sdk/validator/dist/OLIP-Validator-Preview.html')).href);
 await val.locator('#exampleSel').waitFor();
 const labels=await val.locator('#exampleSel option').allTextContents();
 assert.equal(labels.length,new Set(labels).size);
 for(const [label,id] of [['Intake policy response','0.1/intake-policy-response'],['Intake policy only','0.1/intake-policy']]){
  await val.selectOption('#exampleSel',{label});assert.equal(await val.locator('#schemaSel').inputValue(),id);
  await val.getByText('Schema valid',{exact:true}).waitFor();
 }
 console.log('PASS unique validator labels');
}finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,650));process.exitCode=1});
