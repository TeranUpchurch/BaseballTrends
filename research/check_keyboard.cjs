"use strict";
// Browser-only QA. The local checkout needs the preview fixture and optional Playwright driver.
const assert=require("node:assert/strict");
const {chromium}=require("../data/qa/node_modules/playwright-core");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:360},reducedMotion:"reduce"});
  p.setDefaultTimeout(90000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  p.on("response",r=>{if(r.status()>=400)errors.push(r.url())});
  p.on("requestfailed",r=>errors.push(r.url()+" "+r.failure().errorText));
  await p.goto("http://127.0.0.1:53324/#market");
  await p.waitForSelector("body.ready");
  const nav=p.locator(".navGroup>button");
  for(const trigger of await nav.all()){
   await trigger.focus();
   await p.keyboard.press("ArrowUp");
   assert(await p.evaluate(()=>{
    const a=document.activeElement,r=a.getBoundingClientRect();
    return a.matches(".navGroup a:last-child")&&r.bottom<=innerHeight&&a.contains(document.elementFromPoint(r.x+16,r.y+r.height/2));
   }),await trigger.innerText());
   await p.keyboard.press("Escape");
   assert.equal(await trigger.getAttribute("aria-expanded"),"false");
   assert(await trigger.evaluate(e=>e===document.activeElement));
  }
  for(const link of await p.locator(".navGroup a").all()){
   const trigger=link.locator("../..").locator("button");
   const hash=await link.getAttribute("href");
   await trigger.click();
   await link.click();
   assert.equal(await p.evaluate(()=>document.body.dataset.section),hash.slice(1).split("/")[0]);
  }
  await p.setViewportSize({width:390,height:844});
  for(const v of await p.locator("#mobileView option").evaluateAll(options=>options.map(o=>o.value))){
   await p.selectOption("#mobileView",v);
   assert.equal(await p.evaluate(()=>document.body.dataset.section),["trades","signings"].includes(v)?"transactions":v);
  }
  const routes=await p.evaluate(()=>Object.keys(labels));
  for(const width of [1440,320]){
   await p.setViewportSize({width,height:width===320?568:800});
   for(const route of routes){
    const path=route+(["home","strategy","roster","deadline","control","needs"].includes(route)?"/111":"");
    await p.evaluate(path=>location.hash=path,path);
    await p.waitForFunction(route=>document.body.dataset.section===route,route);
    await p.locator(".skip").focus();
    await p.keyboard.press("Enter");
    const focus=await p.evaluate(()=>document.activeElement.closest("main")&&document.activeElement.getClientRects().length);
    if(!focus)errors.push(width+" skip "+route);
   }
   await p.keyboard.press("Tab");
   await p.fill("#search","NoSuchPlayer999");
   assert.match(await p.innerText("#suggest"),/No match/);
   await p.press("#search","Escape");
   assert(await p.locator("#suggest").isHidden());
   await p.fill("#search","BOS");
   await p.press("#search","ArrowDown");
   assert(await p.evaluate(()=>document.activeElement.matches("#suggest button")));
   await p.keyboard.press("Escape");
   assert(await p.locator("#suggest").isHidden());
  }
  await p.evaluate(()=>location.hash="market");
  await p.waitForSelector("#list .line");
  if(!await p.locator(".filters").evaluate(e=>e.open))await p.click(".filters summary");
  const count=await p.locator("#list .line").count();
  for(const id of ["maxAge","minSample","maxSalary","maxAav"]){
   const field=p.locator("#"+id);
   if(!await field.isVisible())continue;
   await field.fill("-1");await field.press("Tab");
   assert(await p.isVisible("#"+id+"Error"),id);
   assert.equal(await p.locator("#list .line").count(),count);
   await field.fill("");await field.press("Tab");
   assert(await p.isHidden("#"+id+"Error"),id);
  }
  await p.evaluate(()=>location.hash="finder");
  await p.click("#addRule");
  for(const [width,height] of [[320,568],[844,390],[1440,360],[768,1024],[1366,800]]){
   await p.setViewportSize({width,height});
   assert(await p.evaluate(()=>{
    const dialog=document.querySelector("dialog[open]"),r=dialog.getBoundingClientRect();
    return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&
     [...dialog.querySelectorAll(".pickerClose,input,.pickerOption:first-child")].every(e=>{
      const q=e.getBoundingClientRect();
      return e.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2));
     });
   }),"Picker at "+width);
  }
  await p.fill("dialog input","NoSuchMetric999");
  assert.equal(await p.locator(".pickerOption").count(),0);
  await p.getByText("Clear search",{exact:true}).click();
  assert(await p.locator(".pickerOption").count()>0);
  await p.keyboard.press("Escape");
  await p.waitForSelector("dialog[open]",{state:"hidden"});
  console.log("Checked navigation, focus and search",routes.length,errors);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
