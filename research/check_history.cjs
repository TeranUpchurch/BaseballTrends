"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("../data/qa/node_modules/playwright-core");
const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53325/";
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const p=await browser.newPage();
    const errors=[],requests=[];
    p.setDefaultTimeout(12000);
    p.on("request",r=>{if(r.url().includes("data-history-"))requests.push(r.url());});
    p.on("pageerror",e=>errors.push(e.message));
    await p.goto(url+"#predictions");
    await p.waitForSelector(".forecastRank");
    const profiles=await p.evaluate(()=>[true,false].map(free=>{
      const q=players.find(p=>p.forecast&&p.free===free);
      return [encodeURIComponent(profileKey(q)),q.id,q.name];
    }));
    assert.equal(requests.length,0);
    for(const [key,id,name] of profiles){
      await p.goto(url+"#player/"+key);
      const tab=p.locator("#detailTabs button").filter({hasText:"Prediction history"});
      await tab.click();
      await p.waitForSelector(".historyPick");
      assert.equal(await p.locator(".historyPick").count(),3);
      console.log(name,await p.locator(".forecastHistory").innerText());
      for(const width of [360,1280]){
        await p.setViewportSize({width,height:800});
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      if(key===profiles[0][0]){
        await p.getByLabel("Return advantage for signings").check();
        // Simulate a second day only inside this tab, never in the ledger.
        await p.evaluate(async pid=>{
          const paths=snapshot.historyAssets;
          const data=await forecastHistoryRequests.get(paths[pid%paths.length]);
          const row=structuredClone(data[pid][0]);
          row[0]=20261212;
          row[2].reverse();
          data[pid].push(row);
        },id);
        await p.getByLabel("Return advantage for signings").uncheck();
        await p.getByLabel("Return advantage for signings").check();
        assert(await p.locator(".historyDay").count()>=2);
        await p.getByLabel("Only changes to the top three").check();
        await p.setViewportSize({width:360,height:810});
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      await p.locator("#detailTabs button").filter({hasText:"Stats"}).click();
    }
    assert(requests.length<=2);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})();
