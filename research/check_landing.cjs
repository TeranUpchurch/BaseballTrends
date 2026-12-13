"use strict";
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");

(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53324/";
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(url+"#market");
    await page.waitForSelector("#profileChoice");
    await page.evaluate(()=>loadModels());
    const count=await page.evaluate(()=>{
      const pool=players.filter(p=>p.forecast);
      for(const p of pool){
        for(const model of ["combined","glove","base","winter","committee","signals","scout",...(p.free?[]:["control","package"])]){
          const rows=forecastRanks(p,false,model),raised=forecastRanks(p,true,model);
          const home=rows.find(r=>r.original);
          if(!home||home.org!==p.forecast.previous||new Set(rows.map(r=>r.org)).size!==30||
            ![rows,raised].every(v=>v.length===30&&v.every(r=>r.share>0)&&Math.abs(v.reduce((s,r)=>s+r.share,0)-1)<1e-8)||
            (raised.find(r=>r.original).share>home.share)!==!!p.free)throw Error(p.name+" "+model);
        }
      }
      return pool.length;
    });
    assert(count>100);
    assert.equal(await page.inputValue("#profileChoice"),"complete");
    assert(await page.evaluate(()=>lastRows[0].score>=lastRows[1].score&&!lastRows[0].destination));
    const id=await page.evaluate(()=>{const p=lastRows.find(r=>r.player.forecast).player;pickPlayer(p);return p.id;});
    await page.selectOption("#profileChoice","combined");
    await page.check("#rankBoost");
    assert(await page.evaluate(()=>lastRows[0].destination.share>=lastRows[1].destination.share));
    for(const width of [320,390,768,1080,1400]){
      await page.setViewportSize({width,height:850});
      assert(await page.isVisible("#profileChoice"));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    for(const style of ["scatter","vertical","horizontal"])await page.selectOption("#fitGraph select",style);
    const ranks=await page.evaluate(()=>lastRows.map(r=>[r.org,r.destination.share]));
    assert.equal(ranks.length,30);
    await page.locator("#detail button").filter({hasText:/^Explain /}).first().click();
    await page.waitForSelector(".forecastRank");
    assert.equal(await page.evaluate(()=>forecastPick.id),id);
    assert(await page.isChecked("#forecastReturn"));
    assert.deepEqual(await page.evaluate(()=>forecastRanks(forecastPick,true).map(r=>[r.org,r.share])),ranks);
    await page.locator(".forecastHero button").last().click();
    assert.match(await page.innerText(".forecastWhy"),/Return advantage/);
    await page.locator(".replay summary").click();
    await page.selectOption(".replay select","2");
    assert.match(await page.innerText(".replay"),/460 signings/);
    await page.selectOption("#forecastType","trade");
    assert(await page.evaluate(()=>forecastRanks(forecastPick,false).length===30));
    assert.deepEqual(errors,[]);
    console.log(count+" players × applicable models, return weighting, board order, charts, replay and handoff passed.");
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
