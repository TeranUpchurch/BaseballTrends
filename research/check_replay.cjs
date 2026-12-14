"use strict";
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  const page=await browser.newPage();
  const errors=[];
  page.on("pageerror",e=>{console.error(e.message);errors.push(e.message)});
  page.setDefaultTimeout(20000);
  const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53324/";
  await page.goto(url+"#market");await page.waitForSelector("body.ready");
  const choose=(id,v)=>page.selectOption("#"+id,v);
  const fit=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  await choose("profileChoice","season");
  const change=async m=>page.locator(".measureSwitch button").nth(m).click();
  const old=await page.innerText(".percentiles");
  await change(1);
  assert.match(await page.innerText(".percentiles"),/Percentile [0-9]/);
  assert(await page.evaluate(()=>{
    const r=lastRows[chosen],p=r.player;
    const ids=getGroups(p).get(r.org).ids;
    const peers=snapshot.players.filter(q=>q.id!==p.id&&q.role===p.role&&ids.has(q.id));
    const avg=peers.reduce((s,q)=>s+q.values[1],0)/peers.length;
    const cells=document.querySelector(".percentiles tbody").rows[2].cells;
    return cells[1].textContent===rawFmt(r.data.values[1],"%")&&cells[2].textContent===rawFmt(avg,"%")&&
      cells[3].textContent===(Math.abs(avg-r.data.values[1])*100).toFixed(1)+" pp";
  }));
  await change(0);assert.equal(await page.innerText(".percentiles"),old);
  await choose("profileChoice","complete");
  await page.locator(".fitSlices summary").first().click();
  await change(1);
  assert(await page.locator(".fitSlices details[open] .percentiles").count());
  await choose("profileChoice","season");
  for(const width of [320,390,768,1024,1280,1440]){
    await page.setViewportSize({width,height:850});
    if(width<=1080&&await page.getAttribute("#rankOptions","aria-expanded")==="false")await page.click("#rankOptions");
    const offsets=[];
    for(const mode of ["system","acquisitions","neighbors"]){
      await choose("basis",mode);
      if(mode==="acquisitions")for(const v of ["30","90","365","tenure","180"])await choose("window",v);
      offsets.push(await page.evaluate(()=>[$("viewMatches").offsetTop,$("settings").offsetHeight]));
      assert(await fit(),width+" "+mode);
    }
    assert.deepEqual(offsets[0],offsets[1]);assert.deepEqual(offsets[0],offsets[2]);
  }
  await page.click("#clubDates summary");
  assert.equal(await page.locator("#allDates button").count(),30);
  await page.goto(url+"#predictions/replay");
  await page.waitForSelector("#tradeReplay table");
  const controls=page.locator(".tradeReplayTools select");
  for(const width of [320,390,768,1280]){
    await page.setViewportSize({width,height:830});
    for(const mode of ["winter","summer"]){
      await controls.nth(0).selectOption(mode);
      if(mode==="winter")assert.match(await page.innerText("body"),/Control \+ Room \+ Depth \+ Return/);
      if(mode==="summer")for(const v of ["summer","archive"])await controls.nth(2).selectOption(v);
      for(const v of await controls.nth(1).locator("option").evaluateAll(ops=>ops.map(o=>o.value))){
        await controls.nth(1).selectOption(v);
        assert(await page.locator(".replayRows details").count()>0);
        assert(await fit());
      }
      await page.locator(".replayRows summary").first().click();
      assert(await fit());
    }
  }
  await page.goBack();await page.waitForSelector("#profileChoice");
  assert.deepEqual(errors,[]);
  console.log("Raw player, club and gap verified, stable settings at six widths, 30 dates and season replays passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
