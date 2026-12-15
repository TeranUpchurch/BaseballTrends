"use strict";
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  const base=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53325/";
  try{
    const p=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[],models=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("request",r=>{if(/data-(strategy|forecast|exchange|landing)-/.test(r.url()))models.push(r.url())});
    await p.goto(base+"#home/136");
    await p.waitForSelector(".dailyBrief");
    const pick=(name,v)=>p.getByLabel(name,{exact:true}).selectOption(v);
    await p.getByText("+ Follow team",{exact:true}).click();
    await p.locator(".dailyGrid .fanRow button").first().click();
    await p.click('.briefTabs [data-tab="moves"]');
    await pick("Briefing feed","tracked");
    await pick("Briefing window","30");
    await pick("Briefing feed","all");
    await p.locator(".dailyEvent summary").first().click();
    assert(await p.locator(".dailyEvent[open] p").count());
    for(const width of [320,390,768,1080,1440]){
      await p.setViewportSize({width,height:844});
      if(!(await p.locator(".teamTools").evaluate(e=>e.open)))await p.click(".teamTools summary");
      for(const label of ["Top fits","Saved","Briefing"]){
        await p.locator(".dailyShortcuts").getByText(label,{exact:true}).click();
        assert(await p.evaluate(()=>document.activeElement.classList.contains("fanCard")));
      }
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await p.locator(".teamTools button").filter({hasText:"Dashboard settings"}).click();
    await p.getByText("Open SEA on startup").click();
    await p.evaluate(()=>{
      const k="bt.daily.v1.136",data=JSON.parse(localStorage.getItem(k));
      data.current.date=new Date(Date.parse(data.current.date)-86400000).toISOString().slice(0,10);
      data.current.top.reverse();
      localStorage.setItem(k,JSON.stringify(data));
    });
    await p.goto(base+"#market");
    await p.waitForSelector("#list .line");
    await p.goto(base+"?daily");
    await p.waitForSelector(".dailyChange");
    assert.equal(new URL(p.url()).hash,"#home/136");
    assert.equal(await p.getByLabel("Briefing window").inputValue(),"new");
    const before=await p.locator(".dailyChange").allTextContents();
    await p.reload();await p.waitForSelector(".dailyChange");
    assert.deepEqual(await p.locator(".dailyChange").allTextContents(),before);
    await p.click(".dailyPrefs summary");
    await p.getByText("Reset this club’s history").click();
    assert.equal(await p.locator(".dailyChange").count(),0);
    assert.equal(models.length,0);
    let block=true;
    await p.route(/data-forecast-.*\.json$/,r=>{
      if(!block)return r.continue();
      block=false;return r.abort();
    });
    await p.goto(base+"?daily#predictions");
    await p.locator(".studyLoader").getByText("Retry").waitFor();
    assert(await p.evaluate(()=>!snapshot.landing&&!snapshot.players.some(p=>p.forecast)));
    await p.locator(".studyLoader").getByText("Retry").click();
    await p.waitForSelector(".forecastRank");
    assert(await p.evaluate(()=>snapshot.landing&&snapshot.exchange&&snapshot.players.some(p=>p.forecast)));
    assert.deepEqual(errors,[]);
    console.log("Daily history, pinned launch, mobile, cold dashboard and atomic forecast retry passed.");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
