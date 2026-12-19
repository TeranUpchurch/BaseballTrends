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
    let release,started,requests=0;
    const gate=new Promise(r=>{release=r}),seen=new Promise(r=>{started=r});
    const page=await open(async route=>{
      requests++;started();
      await gate;
      await route.continue();
    });
    await page.goto(base+"#market");
    await page.waitForSelector(ready);
    assert.equal(requests,0);
    await page.selectOption("#target","111");
    await Promise.race([seen,page.waitForSelector(".work[aria-busy]",{timeout:5000})]);
    await page.selectOption("#target","158");
    assert(!await page.isVisible("#download"));
    assert(!await page.isVisible("#inspect"));
    release();
    await verify(page,158,true);
    const clubs=await page.evaluate(()=>Object.keys(orgs).map(Number));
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
    assert.equal(requests,1);
    console.log(comparisons,"rows across 30 clubs matched exactly, one request");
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
        await p.waitForFunction(()=>clubFits!==undefined);
        assert(await p.evaluate(()=>!$("target").value&&lastRows.some(r=>r.org!==111)&&location.hash==="#market"));
      }else{
        await verify(p,111,false);
        await p.selectOption("#target","119");
        await verify(p,119,false);
      }
      assert.equal(count,1,kind);
      await p.close();
    }
    assert.deepEqual(errors,[]);
    console.log("Rapid switches, clearing a selection, offline, corrupt and delayed assets passed");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
