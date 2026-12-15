"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("../data/qa/node_modules/playwright-core");
const root=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53325/";
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const p=await browser.newPage();
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.goto(root+"#predictions/accuracy");
    await p.waitForSelector("#dailyArchive");
    console.log(await p.innerText("#archiveSummary"));
    assert(await p.evaluate(()=>snapshot.prospective[1]===snapshot.refresh.asOf));
    await p.click("#archiveConsensus summary");
    assert(await p.locator(".consensusLine").count()>0);
    const total=await p.locator(".consensusLine").count();
    await p.check("#archiveConsensus input");
    assert(await p.locator(".consensusLine").count()<=total);
    await p.uncheck("#archiveConsensus input");
    // Exercise the scored display without touching the source or the archive.
    await p.evaluate(()=>{
      const epochs=["2026-10-01","2026-11-01"].map((day,i)=>[day,snapshot.prospective[5].map((m,j)=>
        m[0][1].map(()=>20260100+i*100+(j===1?1:0)))]);
      snapshot.prospective[7]=[epochs,epochs.flatMap((_,i)=>snapshot.prospective[5].map((m,j)=>
        [j,i,"2026-11",2,m[0][1].map(()=>[.25,.5,.75,7.25])]))];
      for(const market of snapshot.prospective[5])for(const sample of market){
        sample[0]=4;
        sample[2]=sample[2].map(()=>[4,.25,null,[[0],[4,.075,.25],[0],[0]]]);
        sample[1]=sample[1].map(()=>[.25,.5,.75,7.25]);
      }
    });
    for(const width of [360,1280]){
      await p.setViewportSize({width,height:780});
      for(const trade of ["0","1"]){
        await p.selectOption("#outcome",trade);
        await p.locator("#archiveVersions").evaluate(el=>el.open=true);
        await p.selectOption("#archiveVersions select","base");
        assert.equal(await p.locator("#archiveVersions tbody tr").count(),2);
        assert.match(await p.innerText("#archiveVersions"),/2026 v2/);
        assert.equal(await p.isVisible("#archiveReturn"),trade==="0");
        if(trade==="0")await p.check("#archiveReturn");
        await p.locator("#archiveCalibration").evaluate(panel=>panel.open=true);
        await p.selectOption("#calibrationModel","base");
        assert.match(await p.innerText("#calibrationResults"),/7\.5%/);
        assert.match(await p.innerText("#calibrationResults"),/25\.0 percentage points/);
        for(const period of ["0","1","2"]){
          await p.selectOption("#archiveWindow",period);
          for(const measure of ["0","1","2","3"]){
            await p.selectOption("#measure",measure);
            assert.equal(await p.locator("#archiveBoard tbody tr").count(),trade==="1"?9:7);
            assert.equal(await p.locator("#archiveBoard td").first().innerText(),["25.0%","50.0%","75.0%","7.25"][+measure]);
            assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          }
        }
      }
    }
    assert.deepEqual(errors,[]);
    console.log("Daily signing and trade accuracy passed on desktop and mobile");
  }finally{await browser.close();}
})();
