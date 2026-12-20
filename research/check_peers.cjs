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
    const trace=[];
    let requests=0,fail=true,bad,hold=false,release,failFirst;
    const failure=new Promise(resolve=>{failFirst=resolve});
    const gate=new Promise(resolve=>{release=resolve});
    await page.route(/data-peers-.*json$/,route=>{
      trace.push([route.request().url().split("/").pop(),fail,hold]);
      requests++;
      bad??=route.request().url();
      if(fail&&route.request().url()===bad)return failure.then(()=>route.fulfill({status:200,body:"[]"}));
      if(hold)return gate.then(()=>route.continue());
      return route.continue();
    });
    const ready=".work:not([aria-busy]) #list .line";
    await page.goto(base+"#market");
    await page.waitForSelector(ready);
    const manifest=await page.evaluate(()=>snapshot.peerAssets);
    const count=Object.values(manifest).flat().length;
    assert(count>0);
    await page.selectOption("#marketRegion","domestic");
    await page.selectOption("#target","111");
    await page.waitForSelector(ready);
    assert.equal(requests,0);
    const [first,second,next,role]=await page.evaluate(()=>{
      const role=lastRows[0].player.role;
      return [0,lastRows.findIndex(row=>row.player.role!==role&&row.score!=null),
        lastRows.findIndex((row,i)=>i>0&&row.player.role===role&&row.score!=null),role];
    });
    assert(second>0&&next>0&&Math.max(second,next)<30);
    const row=i=>page.locator("#list .line").nth(i);
    trace.push("first");
    // WebKit may expose the report while scrolling the row into view. Keep
    // the corrupt response in flight until both selection paths have run.
    await row(first).click();
    await page.evaluate(()=>{showDetail()});
    failFirst();
    assert(await page.evaluate(()=>{
      const selected=lastRows[chosen],leader=marketLeaders.get(selected.player);
      return selected.org===leader.org||!document.querySelector(".fitPreview");
    }),"Displayed another club's highlights");
    await page.waitForSelector("#peerStatus button",{timeout:5000}).catch(async error=>{
      console.error(requests,errors,await page.evaluate(()=>[peerIntent,chosen,location.hash,
        $("peerStatus").textContent,$("peerStatus").hidden,!!snapshot.peerAssets,$("detail").childElementCount]));
      throw error;
    });
    assert(await page.evaluate(()=>snapshot.players.every(p=>p.free||(!p.fg&&!p.tracking))));
    trace.push("retry");
    fail=false;
    await page.click("#peerStatus button");
    await page.waitForSelector("#detailTabs button");
    await page.evaluate(role=>loadPeers(role),role);
    assert.equal(requests,manifest[role].length+1,JSON.stringify(trace));
    assert(await page.evaluate(role=>snapshot.peerAssets&&!snapshot.peerAssets[role]&&
      snapshot.players.every(p=>p.free||p.role===role||(!p.fg&&!p.tracking)),role));
    hold=true;
    await row(second).click();
    await page.waitForSelector("#peerStatus");
    assert.equal(await page.locator("#detailTabs button").count(),0);
    assert(await page.evaluate(i=>{
      const r=lastRows[i];
      return $("name").textContent===r.player.name&&$("scoreDial").firstChild.textContent===r.score.toFixed(1)&&
        $("detail").textContent.includes(orgs[r.org])&&$("detail").querySelector(".quickStats strong")&&
        !$("savePlayer").hidden;
    },second));
    await row(next).click();
    hold=false;
    release();
    await page.waitForFunction(()=>$("peerStatus").hidden&&$("detailTabs").childElementCount>0);
    assert(await page.evaluate(i=>chosen===i&&$("name").textContent===lastRows[i].player.name&&
      $("peerStatus").hidden&&$("detailTabs").childElementCount>0,next));
    if(!await page.isVisible("#basis"))await page.click("#rankOptions");
    await page.selectOption("#basis","acquisitions");
    await page.waitForSelector(ready);
    assert(await page.evaluate(()=>lastRows.length>0&&!lastRows.some(r=>r.expand)));
    assert.equal(requests,count+1);
    assert(await page.evaluate(()=>!snapshot.peerAssets));
    assert.deepEqual(errors,[]);
    console.log("Deferred peer packs, atomic rollback, retry and custom scoring passed");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
