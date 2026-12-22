"use strict";
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
const asset=/\/data-clubfits-[a-f0-9]{12}\.json$/;
const ready=".work:not([aria-busy]) #list .line";
(async()=>{
  const browser=await launch(),errors=[];
  async function open(intercept){
    const page=await browser.newPage({viewport:{width:390,height:844}});
    page.on("pageerror",e=>errors.push(e.message));
    if(intercept)await page.route(asset,intercept);
    return page;
  }
  async function verify(page,club,indexed){
    await page.waitForSelector(ready);
    const check=await page.evaluate(club=>{
      const rows=lastRows;
      return [Number($("target").value)===club,rows.length>0,
        rows.every(r=>r.org===club),rows.some(r=>r.expand!=null),
        rows.every((r,i)=>!i||(rows[i-1].score??-1)>=(r.score??-1)),
        document.documentElement.scrollWidth<=innerWidth];
    },club);
    assert.deepEqual(check,[true,true,true,indexed,true,true],String(club));
  }
  try{
    let requests=0;
    const page=await open();
    page.on("request",request=>{if(asset.test(request.url()))requests++});
    await page.goto(base+"#market");
    await page.waitForSelector(ready);
    await page.selectOption("#marketRegion","domestic");
    assert.equal(requests,0);
    // Both changes run before any response callback. Do not hold real
    // requests across Playwright round trips and race the 850 ms timeout.
    const pending=await page.evaluate(()=>{
      for(const club of ["111","158"]){
        $("target").value=club;
        $("target").dispatchEvent(new Event("change",{bubbles:true}));
        if(!document.querySelector('.work[aria-busy="true"]'))throw Error("Missing pending board");
      }
      return ["download","inspect"].every(id=>{
        const el=$(id);
        return !el.getClientRects().length||getComputedStyle(el).visibility==="hidden";
      });
    });
    assert(pending,"Stale controls visible during club change");
    await verify(page,158,true);
    const clubs=await page.evaluate(()=>Object.keys(orgs).map(Number));
    await page.evaluate(async clubs=>{
      if(!snapshot.peerAssets)throw Error("Unexpected full load on mobile market");
      const signature=rows=>JSON.stringify(rows.map(r=>[profileKey(r.player),r.org,r.score??null]));
      const early=new Map();
      for(const id of clubs){
        $("target").value=String(id);
        early.set(id,signature(buildRows()));
      }
      await loadPeers();
      for(const id of clubs){
        $("target").value=String(id);
        if(signature(buildRows())!==early.get(id))throw Error("Board changed after peer load for "+id);
      }
      $("target").value="158";
    },clubs);
    assert.equal(clubs.length,30);
    let comparisons=0;
    for(const id of clubs){
      await page.selectOption("#target",String(id));
      await verify(page,id,true);
      comparisons+=await page.evaluate(()=>{
        const fast=lastRows;
        const saved=clubFits;
        let slow;
        try{clubFits=null;slow=buildRows()}finally{clubFits=saved}
        if(fast.length!==slow.length)throw Error("Different player count");
        for(const [i,r] of fast.entries()){
          const direct=slow[i];
          if(r.org!==direct.org||r.player!==direct.player||r.score!==direct.score)
            throw Error("Score or order mismatch at "+i);
          const detail=r.expand?.()??r;
          for(const key of ["counts","average","gaps","size","columns"]){
            if(JSON.stringify(detail[key])!==JSON.stringify(direct[key]))throw Error("Different "+key);
          }
        }
        return fast.length;
      });
    }
    await page.selectOption("#marketRegion","milb");
    await verify(page,clubs.at(-1),true);
    assert(await page.evaluate(()=>lastRows.every(r=>r.player.level!=="MLB")));
    assert.equal(requests,2);
    console.log(comparisons,"rows across 30 clubs matched exactly, two market files");
    await page.close();

    for(const kind of ["offline","corrupt","timeout","leave"]){
      let count=0;
      const p=await open(async route=>{
        count++;
        if(kind==="offline")return route.abort();
        if(kind==="corrupt")return route.fulfill({status:200,body:"[]"});
        await new Promise(resolve=>setTimeout(resolve,kind==="leave"?350:1100));
        await route.continue().catch(()=>{});
      });
      await p.goto(base+"#market/111");
      if(kind==="leave"){
        await p.selectOption("#target","");
        await p.waitForSelector(ready);
        await p.waitForFunction(()=>finishedMarkets.size===1);
        assert(await p.evaluate(()=>!$("target").value&&lastRows.some(r=>r.org!==111)&&location.hash==="#market"));
      }else{
        await verify(p,111,false);
        await p.selectOption("#target","119");
        await verify(p,119,false);
      }
      assert.equal(count,1,kind);
      await p.close();
    }
    // MiLB failure must not discard the MLB index or block later market changes.
    const partial=await open(async route=>{
      const minor=await route.request().frame().page().evaluate(()=>snapshot.minorFitAsset);
      if(route.request().url().endsWith(minor))return route.abort();
      return route.continue();
    });
    await partial.goto(base+"#market");
    await partial.waitForSelector(ready);
    await partial.selectOption("#marketRegion","milb");
    await partial.selectOption("#target","111");
    await verify(partial,111,false);
    assert.equal(await partial.evaluate(()=>finishedMarkets.size),1);
    await partial.selectOption("#marketRegion","domestic");
    await verify(partial,111,true);
    assert(await partial.evaluate(()=>lastRows.some(r=>r.expand)&&
      lastRows.every(r=>!r.expand||r.player.level==="MLB")));
    await partial.close();
    assert.deepEqual(errors,[]);
    console.log("Rapid switches, clearing a selection, offline, corrupt and delayed assets passed");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
