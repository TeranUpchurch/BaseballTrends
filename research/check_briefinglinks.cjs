"use strict";
// Direct team startup defers player data. Exercise each deep link on a
// fresh visit so an earlier panel cannot hide a missing dependency.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");

(async()=>{
  const browser=await launch(),errors=[];
  async function start(tab){
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
    p.setDefaultTimeout(60000);
    p.on("pageerror",e=>errors.push(e.message));
    await p.goto(base+"#home/136");
    await p.waitForSelector("body.ready .dailyBrief");
    assert(await p.evaluate(()=>!!dashboardWars&&!!snapshot.peerAssets),"Expected deferred dashboard");
    if(tab)await p.click('.briefTabs [data-tab="'+tab+'"]');
    return p;
  }
  async function back(p,key){
    const link=p.locator(".briefBack");
    await link.waitFor();
    assert.equal(await link.count(),1);
    await link.click();
    await p.waitForFunction(key=>view==="home"&&document.activeElement.dataset.briefKey===key,key);
    assert.deepEqual(errors,[]);
  }
  try{
    const needs=await start("needs");
    const need=needs.locator('[data-brief-key^="need/"]').first();
    const key=await need.getAttribute("data-brief-key");
    await needs.route("**/data-peers-*.json",r=>r.abort(),{times:1});
    await need.click();
    await needs.waitForSelector("#peerStatus button");
    assert.equal(await needs.evaluate(()=>view),"home");
    await needs.click("#peerStatus button");
    await needs.waitForSelector(".needDetail .needObservation");
    assert.equal(await needs.locator(".needObservation").count(),1);
    await back(needs,key);
    await needs.close();
    console.log("Needs, failed load, retry and return passed");

    const trade=await start("trades");
    const idea=trade.locator('[data-brief-key^="trade/"]').first();
    const tradeKey=await idea.getAttribute("data-brief-key");
    await idea.click();
    await trade.waitForSelector('body[data-section="strategy"] .briefBack');
    assert.match(await trade.locator(".briefBack").locator("..").innerText(),/Trade watch/);
    await back(trade,tradeKey);
    await trade.close();
    console.log("Cold trade idea and return passed");

    for(const fail of [false,true]){
      const rapid=await start("needs");
      let release;
      const gate=new Promise(resolve=>{release=resolve});
      await rapid.route("**/data-peers-*.json",async r=>{
        await gate;
        if(fail)await r.abort();else await r.continue();
      },{times:1});
      try{
        const [request]=await Promise.all([rapid.waitForRequest("**/data-peers-*.json"),
          rapid.locator('[data-brief-key^="need/"]').first().click()]);
        await rapid.click('.briefTabs [data-tab="free"]');
        assert(await rapid.isHidden("#peerStatus"),"Previous tab still shows a loading status");
        const done=rapid.waitForEvent(fail?"requestfailed":"requestfinished",r=>r===request);
        release();
        await done;
        if(fail)await rapid.waitForFunction(path=>!peerBlocks.has(path),new URL(request.url()).pathname.slice(1));
        else await rapid.waitForFunction(()=>!snapshot.peerAssets);
        assert(await rapid.isHidden("#peerStatus"),"Previous tab resurfaced a retry");
        assert(await rapid.evaluate(()=>view==="home"&&!history.state?.brief));
      }finally{release();await rapid.close()}
    }
    assert.deepEqual(errors,[]);
    console.log("Superseded dashboard action ignored");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
