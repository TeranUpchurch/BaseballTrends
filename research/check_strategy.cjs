"use strict";
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  const p=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];
  p.on("pageerror",e=>{errors.push(e.message);console.log(e.message)});
  p.setDefaultTimeout(12000);
  const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53324/";
  await p.goto(url+"#strategy/111");
  const extension=p.locator(".studyTrait").filter({hasText:"Fastball extension"});
  await extension.waitFor();
  assert.match(await extension.innerText(),/n=19/);
  await extension.click();
  assert(await p.locator(".studyClubs .fanRow").count()>10);
  await p.selectOption('[aria-label="Choose organization"]',"110");
  assert.match(await p.locator(".studyTrait").filter({hasText:"Arm angle"}).innerText(),/n=11/);
  await p.selectOption('[aria-label="Players"]',"bat");
  await p.selectOption('[aria-label="Acquired via"]',"1");
  await p.selectOption('[aria-label="Sample"]',"3");
  assert.equal(await p.locator(".studyTrait").count(),7);
  await p.setViewportSize({width:360,height:800});
  await p.click('[data-theme="dark"]');
  for(const text of ["Draft","Depth & pay","Trade watch","Acquisitions"]){
   await p.locator(".studyTabs").getByText(text,{exact:true}).click();
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),text);
   if(text==="Draft")assert.equal(await p.locator(".studyTrait").count(),2);
   if(text==="Depth & pay")assert.match(await p.innerText("#fanDesk"),/WAR/);
   if(text==="Trade watch"){
    await p.selectOption('[aria-label="Show"]',"league");
    assert.equal(await p.locator(".studyWhy").count(),15);
    await p.getByText("Show more",{exact:true}).click();
    assert.equal(await p.locator(".studyWhy").count(),30);
    await p.selectOption('[aria-label="Pool"]',"players");
    await p.locator(".studyWhy summary").first().click();
    assert(await p.locator(".studyWhy small").first().isVisible());
    await p.fill('[aria-label="Filter trade watch"]',"Nobody123");
    assert.equal(await p.locator(".studyWhy").count(),0);
   }
  }
  await p.goto(url+"#predictions");
  await p.selectOption("#forecastModel","scout");
  assert.match(await p.innerText(".forecastWhy"),/Returning depth/);
  await p.selectOption("#forecastModel","signals");
  for(const t of ["free","trade"]){
   await p.selectOption("#forecastType",t);
   assert.match(await p.innerText(".forecastWhy"),/Acquisition tendencies/);
   assert(await p.evaluate(()=>Math.abs(forecastRanks(forecastPick,false).reduce((s,r)=>s+r.share,0)-1)<1e-7));
  }
  await p.getByText("Open trade watch",{exact:true}).click();
  await p.waitForSelector(".studyWhy");
  assert.deepEqual(errors,[]);
  console.log("Team tendencies, draft, watch filters, payroll, mobile and prediction overlay passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
