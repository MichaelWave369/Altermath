// Optional local smoke test: provide Playwright and Chromium; no dependency changes.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {readFile,writeFile,mkdtemp,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {join,resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const dir=await mkdtemp(join(tmpdir(),'logos-r09-'));
 const b=await chromium.launch({headless:true,...(process.env.PHI_LOGOS_CHROMIUM?{executablePath:process.env.PHI_LOGOS_CHROMIUM}:{})});
 try{
 const file=resolve(__dirname,'../site/public/phi-logos-lab.html');
 for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
  const p=await b.newPage({viewport});const errors=[],remote=[];
  p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(!r.url().startsWith('file:'))remote.push(r.url())});
  await p.goto(pathToFileURL(file).href);await p.locator('#lab').waitFor({state:'visible'});
  const value=async(id,v)=>assert.equal(await p.locator(id).textContent(),v);
  await value('#integrity','R08 fixture SHA-256 matches');await value('#metricMean','67/9');
  assert.equal(await p.locator('.cell').count(),81);
  await p.locator('#next').click();await value('#metricMean','202/27');await value('#selectedMask','1001');await value('#selectedAddress','Pocket 8/5 · raster index 71');
  assert.equal(await p.locator('.cell.changed').count(),1);
  await p.locator('#zoom').click();assert.equal(await p.locator('.cell').count(),9);
  await p.locator('#root').click();assert.equal(await p.locator('.cell').count(),81);
  await p.locator('[data-frame="2"]').click();await value('#metricMean','203/27');await value('#selectedMask','0110');
  await p.locator('[data-frame="3"]').click();await value('#metricMean','202/27');await value('#selectedMask','0110');
  await p.locator('[data-ordinal="1"]').click();await value('#metricFrame','0/3');await value('#memoryTitle','Record 1 · frame 0');
  await p.locator('[data-ordinal="4"]').click();await value('#metricFrame','3/3');
  await p.locator('[data-index="0"]').click();await value('#selectedAddress','Pocket 0/0 · raster index 0');await value('#selectedMask','0110');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  if(process.env.PHI_LOGOS_SCREENSHOTS)await p.screenshot({path:join(process.env.PHI_LOGOS_SCREENSHOTS,'logos-r09-'+viewport.width+'.png'),fullPage:true});
  await p.close();
  console.log('PASS offline replay, navigation, evidence, lineage and layout '+viewport.width);
 }
 const bad=join(dir,'tampered.html');await writeFile(bad,(await readFile(file,'utf8')).replace(/const pin='[a-f0-9]{64}'/,"const pin='"+'0'.repeat(64)+"'"));
 const p=await b.newPage();await p.goto(pathToFileURL(bad).href);
 await p.waitForFunction(()=>document.getElementById('integrity').textContent.startsWith('HELD'));
 assert.ok(await p.locator('#lab').isHidden());console.log('PASS mismatched fixture fails closed');
 }finally{await b.close();await rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
