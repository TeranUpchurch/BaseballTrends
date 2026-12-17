"use strict";
// Optional Chrome test using the December 2026 development fixture.
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const p=await browser.newPage();
    p.setDefaultTimeout(12000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("response",r=>{if(r.status()>=400)errors.push(r.url())});
    const url=process.env.BT_TEST_BASE||"http://127.0.0.1:53328/";
    await p.goto(url+"#roster/111");
    await p.locator("#levelTabs button").first().click();
    await p.locator(".filters summary").click();
    const total=await p.evaluate(()=>lastRows.length);
    let sum=0;
    const keys={};
    for(const type of ["line","ranked","empty"]){
      await p.selectOption("#seasonStatus",type);
      const subset=await p.evaluate(type=>{
        const expected=p=>p.ranks?.length?"ranked":Object.keys(p.stats||{}).length?"line":"empty";
        const q=lastRows.find(r=>!WideFit.profile(r.player).length)?.player;
        return {count:lastRows.length,correct:lastRows.every(r=>expected(r.player)===type),key:q&&profileKey(q)};
      },type);
      assert(subset.count>0&&subset.correct);
      sum+=subset.count;keys[type]=subset.key;
    }
    assert.equal(sum,total);
    await p.locator("#appliedFilters button").first().click();
    assert.equal(await p.evaluate(()=>lastRows.length),total);
    for(const type of ["line","empty"]){
      const key=keys[type];
      assert(key);
      await p.goto(url+"#player/"+encodeURIComponent(key));
      await p.waitForFunction(key=>typeof active!=="undefined"&&active&&profileKey(active)===key,key);
      assert.equal(await p.locator("#detailTabs [aria-pressed=true]").innerText(),type==="line"?"Stats":"Bio & pay");
      assert.match(await p.locator("#list").innerText(),type==="line"?/recorded/:/No season line/);
      assert(!await p.locator("#list .recoverList").count());
      for(const width of [320,390,768,1081,1440]){
        await p.setViewportSize({width,height:820});
        await p.emulateMedia({colorScheme:width%3?"dark":"light"});
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
          [...document.querySelectorAll(".coverageNote,.profileContext")].every(e=>e.scrollWidth<=e.clientWidth+1)));
      }
    }
    assert.deepEqual(errors,[]);
    console.log("All roster profiles accounted for, no-score explanations, tab defaults and five widths passed");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
