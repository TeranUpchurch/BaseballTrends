"use strict";
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");

(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:920}});
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
    page.setDefaultTimeout(13000);
    const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53324/";
    await page.goto(url+"#player");
    await page.waitForFunction(()=>typeof pickPlayer==="function");
    const pick=async(kind)=>{
      const stats=await page.evaluate(kind=>{
        const p=players.find(q=>q.discoverable!==false&&q.ranks&&(
          kind==="international"?q.international:
          kind==="farm"?q.level==="AA":q.name===kind));
        pickPlayer(p);
        return [preset,lastRows.length,lastRows.every(r=>!r.ids.has(p.id)&&r.counts.every(n=>n>=3)&&r.score>=0&&r.score<=100)];
      },kind);
      assert.equal(stats[0],"complete");assert(stats[1]>0&&stats[2],kind);
    };
    await pick("Logan Gilbert");
    await page.selectOption("#profileChoice","arsenal");
    await page.locator(".fitShortcut button").click();
    assert.equal(await page.inputValue("#profileChoice"),"complete");
    assert.equal(await page.locator(".fitShortcut button").getAttribute("aria-pressed"),"true");
    await page.selectOption("#fitGraph select","vertical");
    await page.locator(".plotTeam").nth(2).click();
    assert.equal(await page.evaluate(()=>chosen),2);
    await page.selectOption("#fitGraph select","scatter");
    await page.reload();
    await page.waitForSelector(".dots .plotTeam");
    assert.equal(await page.inputValue("#profileChoice"),"complete");
    for(const preset of ["arsenal","overall","motion","complete"]){
      await page.selectOption("#profileChoice",preset);
      if(preset==="complete")await page.locator(".fitSlices summary").first().click();
      await page.waitForSelector(".fitSlices table");
    }
    for(const label of ["Similar","Trends","All metrics"]){
      await page.locator("#detailTabs").getByText(label,{exact:true}).click();
      await page.waitForSelector(({Similar:".contributors button",Trends:".historyChart svg","All metrics":".metricExplorer table"})[label]);
    }
    await page.evaluate(()=>{$("basis").value="neighbors";controls();render();});
    assert(await page.evaluate(()=>lastRows.length>0&&lastRows.every(r=>r.neighbors.length===3)));
    await page.evaluate(()=>{$("basis").value="system";controls();render();});
    await page.setViewportSize({width:360,height:810});
    await page.click('[data-theme="dark"]');
    for(const kind of ["Aaron Judge","farm","international"]){
      await pick(kind);
      await page.locator(".plotTeam").first().click();
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),kind);
    }
    await page.selectOption("#fitGraph select","horizontal");
    assert(!(await page.isVisible(".graphViewport")));
    await page.goto(url+"#predictions");
    await page.waitForSelector(".forecastRank");
    for(const k of ["base","committee","winter"]){
      await page.selectOption("#forecastModel",k);
      assert(await page.evaluate(()=>Math.abs(forecastRanks(forecastPick,false).reduce((s,r)=>s+r.share,0)-1)<1e-7));
    }
    await page.selectOption("#forecastType","trade");
    await page.selectOption("#forecastTeam","120");
    assert.match(await page.innerText("#forecastListTitle"),/Candidate rank/);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.getByText(/^Build trade with /).first().click();
    await page.waitForSelector(".fanGrid .officeBreak");
    assert.deepEqual(errors,[]);
    console.log("Player metrics, charts, mobile, winter forecasts and trade handoff passed.");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
