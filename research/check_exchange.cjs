"use strict";
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const page=await browser.newPage({viewport:{width:375,height:844}});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
    const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53324/";
    const go=async route=>{
      await page.goto(url+"#"+route);
      await page.waitForFunction(v=>document.body.classList.contains("ready")&&document.body.dataset.section===v,route.split("/")[0]);
    };
    await go("market");
    const choose=(id,v)=>page.selectOption("#"+id,v);
    assert.equal(await page.inputValue("#profileChoice"),"complete");
    assert.equal(await page.locator('#profileChoice option[value="combined"]').count(),0);
    assert(await page.evaluate(()=>lastRows.filter(r=>r.score!=null).slice(0,10).every(r=>{
      const top=allTeams(r.player)[0];
      return r.org===top.org&&Math.abs(r.score-top.score)<1e-7;
    })));
    await choose("target","111");
    assert(await page.evaluate(()=>lastRows.every((r,i)=>r.org===111&&!r.destination&&
      (r.score==null||(!i||r.score<=lastRows[i-1].score)&&r.columns.length>0))));
    await choose("rolePick","Pitchers");
    assert.equal(await page.inputValue("#rolePick"),"Pitchers");
    await page.click("#rankOptions");
    await page.click('#marketNeeds [aria-label="All roles"]');
    await page.click('#marketNeeds [aria-label="All pitchers"]');
    await page.click("#rankOptions");
    assert(await page.evaluate(()=>new Set(lastRows.map(r=>r.player.role)).size===2&&lastRows.every(r=>r.player.role!=="Hitter")));
    for(const key of ["groundSearch","slotSearch","highSlotSearch","rangeSearch","gloveSearch"]){
      await choose("marketSkill",key);
      assert(await page.evaluate(()=>lastRows.length&&lastRows.every(r=>hasSkill(r.player,activeSkill()))),key);
    }
    await page.locator("#list .line").first().click();
    await page.locator("#detailTabs button",{hasText:"Stats"}).first().click();
    await page.waitForSelector(".fieldCard");
    await go("strategy/158");
    await page.getByRole("button",{name:"Defense",exact:true}).click();
    assert(await page.locator(".studyClubs .fanRow").count()>10);
    await go("predictions");
    await choose("forecastModel","glove");
    assert.match(await page.innerText(".forecastWhy"),/Defense/);
    await choose("forecastType","trade");
    for(const key of ["glove","control","package"]){
      await choose("forecastModel",key);
      assert.match(await page.innerText(".forecastWhy"),/Contract fit/);
    }
    await page.locator(".replay summary").click();
    assert.match(await page.innerText(".replay"),/Control \+ payroll/);
    await page.locator(".returnIdeas summary").click();
    await page.locator(".returnIdeas button").first().waitFor();
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:850});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.locator(".returnIdeas button").first().click();
    await page.waitForFunction(()=>document.body.dataset.section==="trade");
    assert.notEqual(await page.inputValue('[aria-label="Team 1"]'),await page.inputValue('[aria-label="Team 2"]'));
    assert.deepEqual(errors,[]);
    console.log("Independent all-metric market, pitcher roles, glove data, five skill filters, trade models, replay and swaps passed.");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
