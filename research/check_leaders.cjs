"use strict";
// Local export only. Compare the whole board and the actual CSV, including unscored rows.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const fs=require("node:fs/promises");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
(async()=>{
  const browser=await launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto(base+"#market");
    await page.waitForSelector("#list .line");
    const cached=()=>page.evaluate(()=>lastRows.filter(r=>r.expand).length);
    const board=()=>page.evaluate(()=>lastRows.map(row=>{
      const r=row.expand?.()??row;
      if(row.org!==r.org||row.score!==r.score)throw Error("Expanded score changed");
      return [profileKey(row.player),row.org,row.score,r.size,r.columns?.map(c=>c.key),
        r.average,r.counts,r.gaps,r.ids?[...r.ids]:[]];
    }));
    const csv=async()=>{
      const file=page.waitForEvent("download");
      await page.locator("#download").click();
      const download=await file;
      const bytes=await fs.readFile(await download.path());
      await download.delete();
      return bytes;
    };
    const count=await cached();
    assert(count>0);
    await page.locator("#list .line").nth(2).click();
    await page.waitForSelector("#detailTabs button:nth-child(2)");
    const original=await csv(),expected=await board();
    await page.selectOption("#marketRegion","domestic");
    const combined=await board();
    assert(combined.length>expected.length);
    const highlights=await page.evaluate(()=>{
      let count=0;
      for(const row of lastRows){
        if(!row.expand)continue;
        const expected=WideFit.breakdown(row.expand()).highlights.map(s=>
          [s.key,Number(s.score.toFixed(1)),s.indices.length]);
        const leader=marketLeaders.get(row.player);
        if(JSON.stringify(leader.preview||[])!==JSON.stringify(expected))
          throw Error("Wrong market highlight for "+profileKey(row.player));
        if(expected.length)count++;
      }
      return count;
    });
    assert(highlights>0);
    console.log(highlights,"market highlights matched interactive evidence");
    await page.evaluate(()=>{marketLeaders.clear();render()});
    assert.equal(await cached(),0);
    assert(JSON.stringify(await board())===JSON.stringify(combined),"Mixed-market leader mismatch");
    await page.selectOption("#marketRegion","mlb");
    assert.deepEqual(await board(),expected);
    assert((await csv()).equals(original),"Different CSV contents");
    await page.reload();
    await page.waitForSelector("#list .line");
    assert.equal(await cached(),count);
    await page.selectOption("#target","111");
    await page.waitForSelector(".work:not([aria-busy]) #list .line");
    assert.equal(await cached(),count);
    assert(await page.evaluate(()=>lastRows.some(r=>r.score!=null)&&lastRows.every(r=>r.org===111)));
    await page.selectOption("#marketRegion","domestic");
    await page.waitForSelector(".work:not([aria-busy]) #list .line");
    assert(await cached()>count);
    const teamCSV=await csv();
    assert(await page.evaluate(()=>!snapshot.peerAssets));
    await page.evaluate(()=>{clubFits=new Map();render()});
    assert.equal(await cached(),0);
    assert((await csv()).equals(teamCSV),"Different team CSV contents");
    await page.selectOption("#target","");
    await page.selectOption("#marketRegion","mlb");
    assert.equal(await cached(),count);
    for(const [id,value] of [["scope","mlb"],["basis","acquisitions"]]){
      await page.evaluate(([id,v])=>{
        $(id).value=v;$(id).dispatchEvent(new Event("change",{bubbles:true}));
      },[id,value]);
      assert.equal(await cached(),0);
      await page.evaluate(([id,v])=>{
        $(id).value=v;$(id).dispatchEvent(new Event("change",{bubbles:true}));
      },[id,id==="scope"?"all":"system"]);
      assert.equal(await cached(),count);
    }
    await page.evaluate(()=>{adjustments={overall:3};render()});
    assert.equal(await cached(),0);
    assert.deepEqual(errors,[]);
    console.log(count,"leaders, full board and CSV parity, team, scope, acquisitions and weights passed");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
