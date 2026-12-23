"use strict";
// Throttled cold team entry. Browser contexts are disposable and all assets
// come from one loopback snapshot. Do not combine with other timing suites.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
assert.equal(process.env.BT_TEST_BROWSER,"chrome");
const priorDashboard=process.env.BT_RADAR_REFERENCE==="1";
const revision=process.env.BT_PANEL_REFERENCE;
if(revision)assert(!priorDashboard&&/^[a-f0-9]{7,40}$/.test(revision));
const scripts=revision&&["fans.js","explorer.js"].map(name=>({
  name,previous:require("node:child_process").execFileSync("git",["show",revision+":preview/"+name]),
  current:require("node:fs").readFileSync("preview/"+name)
}));
const rounds=Number(process.env.BT_SWITCH_ROUNDS||2);
assert(Number.isInteger(rounds)&&rounds>=1&&rounds<=10);

async function visit(browser,keys,slow,reference){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  try{
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(90000);
    if(scripts)for(const {name,previous,current} of scripts){
      await page.route("**/"+name+"*",route=>route.fulfill({
        body:reference?previous:current,contentType:"application/javascript"
      }));
    }
    await page.addInitScript(({keys,reference,priorDashboard})=>{
      localStorage.setItem("bt.startClub","136");
      localStorage.setItem("bt.shortlist.v1",JSON.stringify(keys));
      if(reference){
        // Disable only the new score file, or all dashboard indexes for the full control.
        let data;
        Object.defineProperty(window,"currentFit",{
          get:()=>data,set:snapshot=>{
            if(priorDashboard)delete snapshot.radarAsset;
            else delete snapshot.depthAsset;
            data=snapshot;
          }
        });
      }
      const observer=new MutationObserver(()=>{
        if(!document.querySelector("body.ready .dailyGrid .fanScore"))return;
        if(!window.started){
          window.started=true;
          requestAnimationFrame(()=>requestAnimationFrame(()=>{window.dashboardReady=performance.now()}));
        }
        if(document.querySelector(".radarStatus"))return;
        observer.disconnect();
        requestAnimationFrame(()=>requestAnimationFrame(()=>{window.scoresReady=performance.now()}));
      });
      observer.observe(document,{subtree:true,childList:true});
    },{keys,reference:reference&&!scripts,priorDashboard});
    const cdp=await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:slow?180:100,
      downloadThroughput:(slow?2:10)*125000,uploadThroughput:250000});
    await cdp.send("Emulation.setCPUThrottlingRate",{rate:slow?6:4});
    await page.goto(base,{waitUntil:"commit"});
    await page.waitForFunction(()=>window.scoresReady&&window.dashboardReady,null,{timeout:90000});
    const result=await page.evaluate(()=>{
      const resources=performance.getEntriesByType("resource").filter(r=>r.responseEnd<=window.scoresReady);
      const files=resources.filter(r=>/data-(peers|clubfits|depth|radar)-/.test(r.name));
      const bytes=list=>list.reduce((sum,r)=>sum+r.encodedBodySize,0);
      return {ms:Math.round(window.dashboardReady),complete:Math.round(window.scoresReady),total:bytes(resources),comparisons:bytes(files),
        indexed:!!dashboardWars,radar:!!dashboardRadar,peers:files.filter(r=>r.name.includes("data-peers-")).length,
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
    const cases=longList?[8]:process.env.BT_ALL_ROLES==="1"?[3]:priorDashboard?[0,1,2,3,8]:[0,2,3];
    const extended=cases.includes(8)?await require("./qa_radar.cjs")(seed):null;
    const keys=await seed.evaluate(()=>["Starter","Reliever","Hitter"].map(role=>
      profileKey(snapshot.players.find(p=>p.discoverable!==false&&p.org&&!p.free&&p.level==="MLB"&&p.role===role))));
    await seed.close();
    for(const slow of [true,false])for(const n of cases){
      let signature;
      for(let i=0;i<rounds;i++)for(const ref of i%2?[false,true]:[true,false]){
        const {board,history,...metrics}=await visit(browser,n===8?extended:keys.slice(0,n),slow,ref);
        const current=!ref||!!scripts;
        assert.equal(metrics.indexed,current||priorDashboard&&n!==3,"Unexpected dashboard scoring path");
        assert.equal(metrics.radar,current&&n>0);
        if(current)assert.equal(metrics.peers,0);
        if(!signature)signature=[board,history];
        assert.deepEqual([board,history],signature,"Dashboard or saved observation changed");
        console.log(slow?2:10,n,ref?(scripts||priorDashboard?"previous":"full"):"candidate",JSON.stringify(metrics));
      }
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
