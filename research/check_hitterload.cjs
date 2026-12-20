"use strict";
// Force an unavailable FanGraphs pack. A report without those measurements
// must still be complete. Later requests must retry and preserve selection.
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
    await page.addInitScript(()=>{window.requestIdleCallback=undefined});
    await page.goto(base+"#market");
    await page.waitForSelector("body.ready #list .line");
    await page.selectOption("#marketRegion","domestic");
    await page.selectOption("#pageSize","all");
    const {extras,light,rich}=await page.evaluate(()=>{
      const find=fields=>lastRows.findIndex(r=>r.score!=null&&r.player.role==="Hitter"&&
        Boolean(Object.keys(r.player.fg||{}).length)===fields);
      return {extras:snapshot.hitterFG,light:find(false),rich:find(true)};
    });
    assert(extras.length&&light>=0&&rich>=0,"Need both hitter profiles");
    let release,requests=0;
    const gate=new Promise(done=>{release=done});
    await page.route(/data-peers-.*json$/,route=>{
      if(!extras.includes(route.request().url().split("/").pop()))return route.continue();
      if(++requests===1)return route.fulfill({status:503,body:"unavailable"});
      return gate.then(()=>route.continue());
    });
    const select=i=>page.evaluate(i=>$("list").children[i].click(),i);
    const ready=i=>page.waitForFunction(i=>chosen===i&&$("name").textContent===lastRows[i].player.name&&
      $("peerStatus").hidden&&$("detailTabs").childElementCount>0,i);
    await select(light);
    await ready(light);
    assert.equal(requests,0);
    const content=()=>page.evaluate(()=>[...$("detailTabs").querySelectorAll("button:not(.compareAction)")].map(tab=>{
      tab.click();
      return [tab.textContent,$("detail").textContent];
    }));
    const before=await content();
    assert(before.length>=4);
    await select(rich);
    await page.waitForSelector("#peerStatus button");
    assert.equal(await page.locator("#detailTabs button").count(),0);
    await page.click("#peerStatus button");
    await select(light);
    await ready(light);
    release();
    await page.waitForFunction(()=>!snapshot.peerAssets?.Hitter);
    await ready(light);
    await select(rich);
    await ready(rich);
    await select(light);
    await ready(light);
    assert.deepEqual(await content(),before);
    assert.equal(requests,extras.length+1);
    const expected=await page.evaluate(()=>profileKey(lastRows[chosen].player));
    await page.click("#detailTabs .compareAction");
    await page.waitForSelector("#pickB");
    assert(await page.evaluate(id=>view==="compare"&&profileKey(pair[0])===id&&
      document.activeElement===$("pickB"),expected));
    assert.deepEqual(errors,[]);
    console.log("Hitter tabs unchanged after delayed comparisons, retry and rapid switching");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
