"use strict";
// Throttled cold team entry. Browser contexts are disposable and all assets
// come from one loopback snapshot. Do not combine with other timing suites.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
assert.equal(process.env.BT_TEST_BROWSER,"chrome");
const rounds=Number(process.env.BT_SWITCH_ROUNDS||2);
assert(Number.isInteger(rounds)&&rounds>=1&&rounds<=10);

async function visit(browser,keys,slow,reference){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  try{
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(90000);
    await page.addInitScript(({keys,reference})=>{
      localStorage.setItem("bt.startClub","136");
      localStorage.setItem("bt.shortlist.v1",JSON.stringify(keys));
      if(reference){
        // Same engine and scoring code, without the optional index.
        let data;
        Object.defineProperty(window,"currentFit",{
          get:()=>data,set:snapshot=>{delete snapshot.depthAsset;data=snapshot}
        });
      }
      const observer=new MutationObserver(()=>{
        if(!document.querySelector("body.ready .dailyGrid .fanScore"))return;
        observer.disconnect();
        requestAnimationFrame(()=>requestAnimationFrame(()=>{window.dashboardReady=performance.now()}));
      });
      observer.observe(document,{subtree:true,childList:true});
    },{keys,reference});
    const cdp=await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:slow?180:100,
      downloadThroughput:(slow?2:10)*125000,uploadThroughput:250000});
    await cdp.send("Emulation.setCPUThrottlingRate",{rate:slow?6:4});
    await page.goto(base,{waitUntil:"commit"});
    await page.waitForFunction(()=>window.dashboardReady);
    const result=await page.evaluate(()=>{
      const resources=performance.getEntriesByType("resource").filter(r=>r.responseEnd<=window.dashboardReady);
      const files=resources.filter(r=>/data-(peers|clubfits|depth)-/.test(r.name));
      const bytes=list=>list.reduce((sum,r)=>sum+r.encodedBodySize,0);
      return {ms:Math.round(window.dashboardReady),total:bytes(resources),comparisons:bytes(files),
        indexed:!!dashboardWars,peers:files.filter(r=>r.name.includes("data-peers-")).length,
        latest:Math.round(Math.max(...files.map(f=>f.responseEnd))),
        board:document.querySelector(".dailyGrid").innerHTML,history:localStorage.getItem("bt.daily.v1.136")};
    });
    assert.deepEqual(errors,[]);
    assert(result.history&&result.comparisons>0);
    return result;
  }finally{await page.close()}
}
(async()=>{
  const browser=await launch();
  try{
    const seed=await browser.newPage({viewport:{width:390,height:844}});
    await seed.goto(base+"#market");
    await seed.waitForSelector("body.ready #list .line");
    const longList=process.env.BT_RADAR==="1";
    const keys=longList?await require("./qa_radar.cjs")(seed):await seed.evaluate(()=>["Starter","Reliever","Hitter"].map(role=>
      profileKey(snapshot.players.find(p=>p.discoverable!==false&&p.org&&!p.free&&p.level==="MLB"&&p.role===role))));
    await seed.close();
    for(const slow of [true,false])for(const n of longList?[8]:[0,2,3]){
      let signature;
      for(let i=0;i<rounds;i++)for(const ref of i%2?[false,true]:[true,false]){
        const {board,history,...metrics}=await visit(browser,keys.slice(0,n),slow,ref);
        if(longList)assert.equal(metrics.indexed,!ref,"Unexpected radar scoring path");
        if(!signature)signature=[board,history];
        assert.deepEqual([board,history],signature,"Dashboard or saved observation changed");
        console.log(slow?2:10,n,ref?"full":"candidate",JSON.stringify(metrics));
      }
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
