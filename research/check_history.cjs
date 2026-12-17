"use strict";
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":process.env.BT_TEST_BASE||"http://127.0.0.1:53325/";
(async()=>{
  const browser=await launch();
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
      const days=await p.evaluate(async id=>(await readForecastHistory({id})).map(row=>[row[0],forecastVersion(row)]),id);
      const text=await p.locator(".forecastHistory").innerText();
      assert(days.every(([stamp],i)=>!i||stamp<days[i-1][0]));
      if(days.length>1&&days[0][1]&&!days[1][1]){
        assert.match(text,/no recorded model version/);
        assert.doesNotMatch(text,/Forecast version changed/);
      }
      console.log(name,days.length,"archived days");
      for(const width of [360,1280]){
        await p.setViewportSize({width,height:800});
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      if(key===profiles[0][0]){
        await p.getByLabel("Return advantage for signings").check();
        if(days.length>1){
          assert(await p.locator(".historyDay").count()>=2);
          await p.getByLabel("Only changes to the top three").check();
          assert(await p.locator(".historyDay").count()>=1);
        }else{
          assert.match(text,/First saved forecast/);
        }
        await p.setViewportSize({width:360,height:810});
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      await p.locator("#detailTabs button").filter({hasText:"Stats"}).click();
    }
    assert(requests.length<=2);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})();
