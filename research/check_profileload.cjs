"use strict";
// An independent full-page reference checks the market-to-profile handoff and cold links.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
(async()=>{
  const browser=await launch();
  try{
    const errors=[];
    async function open(hash,width=390){
      const p=await browser.newPage({viewport:{width,height:844},reducedMotion:"reduce"});
      p.on("pageerror",e=>errors.push(e.message));
      await p.goto(base+hash);
      await p.waitForSelector("body.ready #list .line");
      return p;
    }
    const files=p=>p.evaluate(()=>performance.getEntriesByType("resource")
      .map(r=>new URL(r.name).pathname.slice(1)).filter(name=>name.startsWith("data-peers-")).sort());
    const read=p=>p.evaluate(()=>({
      player:profileKey(active),role:active.role,
      rows:lastRows.map(r=>[r.org,r.score,r.size,r.gaps,r.average,r.counts,r.columns?.map(c=>c.key)]),
      detail:$("detail").textContent
    }));
    const p=await open("#market");
    const manifest=await p.evaluate(()=>snapshot.peerAssets);
    assert.deepEqual(await files(p),[]);
    const wide=await open("#market",1366);
    for(const role of ["Hitter","Starter","Reliever"]){
      const key=await wide.evaluate(role=>profileKey(players.find(p=>p.role===role&&p.org&&p.fg&&p.ranks&&
        p.discoverable!==false&&p.level==="MLB")),role);
      const hash="#player/"+encodeURIComponent(key);
      await wide.goto(base+hash);
      await wide.waitForFunction(key=>view==="player"&&profileKey(active)===key,key);
      const expected=await read(wide);
      const phone=await open(hash);
      assert.deepEqual(await files(phone),manifest[role].slice().sort());
      const actual=await read(phone);
      assert.equal(actual.player,key);
      assert.equal(JSON.stringify(actual.rows)===JSON.stringify(expected.rows),true,role+" scores");
      assert.equal(actual.detail===expected.detail,true,role+" detail");
      await phone.close();
    }
    await p.locator("#list .line").nth(1).click();
    await p.waitForSelector("#name a");
    const chosen=await p.evaluate(()=>({role:lastRows[chosen].player.role,key:profileKey(lastRows[chosen].player)}));
    await p.click("#name a");
    await p.waitForFunction(key=>view==="player"&&profileKey(active)===key,chosen.key);
    assert.deepEqual(await files(p),manifest[chosen.role].slice().sort());
    await p.goBack();
    await p.waitForFunction(()=>view==="market");
    await p.selectOption("#mobileView","transactions");
    await p.waitForFunction(()=>view==="transactions"&&lastRows.length>0);
    assert.deepEqual(await files(p),Object.values(manifest).flat().sort());
    assert.deepEqual(errors,[]);
    console.log("Three role-specific deep links, market profile, Back and transaction handoff passed");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
