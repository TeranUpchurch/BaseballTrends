"use strict";
// Local Chrome benchmark. Each comparison starts with fresh market state.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
async function trial(browser,ids,indexed){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  try{
    await page.goto(base+"#market");
    await page.waitForSelector("body.ready #list .line");
    await page.selectOption("#marketRegion","domestic");
    await page.evaluate(()=>loadPeers());
    if(!indexed)await page.evaluate(()=>{delete snapshot.clubFitAsset;delete snapshot.minorFitAsset});
    const session=await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate",{rate:4});
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions",{offline:false,latency:100,
      downloadThroughput:10000000/8,uploadThroughput:2000000/8});
    const result=[];
    for(const id of ids){
      const row=await page.evaluate(async id=>{
        const target=$("target");
        target.value=String(id);
        const start=performance.now();
        target.dispatchEvent(new Event("change",{bubbles:true}));
        while(document.querySelector(".work[aria-busy]")&&performance.now()-start<10000)
          await new Promise(requestAnimationFrame);
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const ms=Math.round(performance.now()-start);
        return {ms,indexed:lastRows.some(r=>r.expand&&r.player.level!=="MLB"),rows:lastRows.map(r=>[r.org,r.player.id,r.score])};
      },id);
      assert.equal(row.indexed,indexed);
      assert(row.rows.length>0&&row.rows.every(r=>r[0]===id));
      result.push(row);
    }
    return result;
  }finally{await page.close()}
}
function median(values){
  const a=values.slice().sort((a,b)=>a-b);
  return (a[2]+a[3])/2;
}
(async()=>{
  const browser=await launch();
  const pairs=[];
  try{
    const clubs=[111,158,119,136,112,147];
    for(let i=0;i<clubs.length;i++){
      const ids=[clubs[i],clubs[(i+1)%clubs.length]],pair={};
      for(const indexed of i%2?[true,false]:[false,true]){
        pair[indexed?"fast":"slow"]=await trial(browser,ids,indexed);
      }
      for(const k of [0,1])assert.deepEqual(pair.fast[k].rows,pair.slow[k].rows);
      pairs.push(pair);
      console.log(ids,pair.slow.map(x=>x.ms),pair.fast.map(x=>x.ms));
    }
    for(const k of [0,1]){
      const direct=pairs.map(p=>p.slow[k].ms),index=pairs.map(p=>p.fast[k].ms);
      const saved=direct.map((ms,i)=>ms-index[i]);
      console.log(k?"second":"first",{direct:median(direct),indexed:median(index),
        pairedSaving:median(saved),faster:saved.filter(x=>x>0).length});
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
