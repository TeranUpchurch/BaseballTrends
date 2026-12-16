"use strict";
// Run against a Pages export. Exercise the real source switch and lazy files.
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    const errors=[],requests=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
    page.on("requestfailed",r=>console.error(r.url(),r.failure()));
    page.on("request",r=>{if(r.url().includes("data-minorparks-"))requests.push(r.url());});
    const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53324/";
    page.setDefaultTimeout(45000);
    await page.goto(url+"#parks/592450");
    const source=page.getByLabel("Contact source",{exact:true});
    const label=()=>page.locator(".sprayField").getAttribute("aria-label");
    const sample=async()=>Number((await label()).match(/of (\d+) mapped/)[1]);
    assert.match(await label(),/MLB/);
    assert.equal(requests.length,0);
    const [dual,only,low,eligible]=await page.evaluate(()=>{
      const {parks,minorParks}=window.currentFit.lab;
      const hitters=window.currentFit.players.filter(p=>p.discoverable&&p.role==="Hitter"&&minorParks.batters[p.id]);
      return [hitters.find(p=>parks.batters[p.id]).id,hitters.find(p=>!parks.batters[p.id]).id,
        hitters.find(p=>p.level==="Single-A"&&!parks.batters[p.id])?.id,hitters.length];
    });
    console.log("Discoverable",eligible,dual,only,low);
    async function go(id){
      await page.goto(url+"#parks/"+id);
      await page.waitForFunction(id=>document.querySelector(".sprayField")?.getAttribute("aria-label")
        .includes(window.currentFit.players.find(p=>p.id===id).name),id);
    }
    await go(dual);
    const mlb=await sample();
    await source.selectOption("MiLB");
    assert.match(await label(),/Triple-A|Florida State League/);
    const minor=await sample();
    assert.equal(requests.length,1);
    assert.equal(await page.getByLabel("Contact model",{exact:true}).count(),0);
    await source.selectOption("Both");
    assert.equal(await sample(),mlb+minor);
    assert.equal(requests.length,1);
    await page.setViewportSize({width:360,height:780});
    await page.getByRole("button",{name:"Sort by TB/100"}).click();
    assert.equal(await page.locator(".labRank").count(),30);
    await source.selectOption("MLB");
    assert.equal(await sample(),mlb);
    await go(only);
    assert.equal(await source.inputValue(),"MiLB");
    await page.getByLabel("Direction",{exact:true}).selectOption("1");
    await page.getByRole("button",{name:"Clear filters"}).click();
    if(low)await go(low);
    assert.match(await label(),/Triple-A|Florida State League/);
    await source.selectOption("MLB");
    assert.match(await label(),/MLB/);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log("MLB, MiLB and combined spray checks passed");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
