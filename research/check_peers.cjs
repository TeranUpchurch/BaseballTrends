"use strict";
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
(async()=>{
  const browser=await launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    let requests=0,fail=true,bad;
    await page.route(/data-peers-.*json$/,route=>{
      requests++;
      bad??=route.request().url();
      if(fail&&route.request().url()===bad)return route.fulfill({status:200,body:"[]"});
      return route.continue();
    });
    const ready=".work:not([aria-busy]) #list .line";
    await page.goto(base+"#market");
    await page.waitForSelector(ready);
    const count=await page.evaluate(()=>snapshot.peerAssets.length);
    assert(count>0);
    await page.selectOption("#marketRegion","domestic");
    await page.selectOption("#target","111");
    await page.waitForSelector(ready);
    assert.equal(requests,0);
    await page.locator("#list .line").nth(1).click();
    await page.waitForSelector("#peerStatus button",{timeout:5000}).catch(async error=>{
      console.error(requests,errors,await page.evaluate(()=>[peerIntent,chosen,location.hash,
        $("peerStatus").textContent,$("peerStatus").hidden,!!snapshot.peerAssets,$("detail").childElementCount]));
      throw error;
    });
    assert(await page.evaluate(()=>snapshot.players.every(p=>p.free||(!p.fg&&!p.tracking))));
    fail=false;
    await page.click("#peerStatus button");
    await page.locator("#list .line").nth(3).click();
    await page.waitForFunction(()=>chosen===3&&!snapshot.peerAssets&&
      $("name").textContent===lastRows[3].player.name);
    await page.waitForSelector("#detailTabs button");
    assert.equal(requests,count+1);
    assert(await page.evaluate(()=>!snapshot.peerAssets&&snapshot.players.some(p=>!p.free&&p.fg)));
    if(!await page.isVisible("#basis"))await page.click("#rankOptions");
    await page.selectOption("#basis","acquisitions");
    await page.waitForSelector(ready);
    assert(await page.evaluate(()=>lastRows.length>0&&!lastRows.some(r=>r.expand)));
    assert.equal(requests,count+1);
    assert.deepEqual(errors,[]);
    console.log("Deferred peer packs, atomic rollback, retry and custom scoring passed");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
