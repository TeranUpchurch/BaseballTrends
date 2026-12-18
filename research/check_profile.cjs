"use strict";
// Browser integration against a local generated snapshot. No publisher writes.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
(async()=>{
  const browser=await launch();
  const base=(process.env.BT_TEST_BASE||"http://127.0.0.1:53325/")+"#player/";
  try{
    const errors=[];
    async function session(){
      const page=await browser.newPage();
      page.setDefaultTimeout(20000);
      page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
      page.on("requestfailed",r=>console.error("Failed",new URL(r.url()).pathname,r.failure()?.errorText));
      page.on("response",r=>{if(r.status()>=400)errors.push(r.url())});
      return page;
    }
    const p=await session();
    await p.goto(base+"592450");
    await p.waitForSelector(".clubSignals");
    assert.match(p.url(),/592450%2FHitter$/);
    for(const width of [320,390,768,1081,1440]){
      await p.setViewportSize({width,height:850});
      await p.emulateMedia({colorScheme:width%3?"light":"dark"});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
        [...document.querySelectorAll("#inspect,.clubSignals,.clubSignals button,.profileContext")]
          .every(e=>e.scrollWidth<=e.clientWidth+1)),"overflow at "+width);
    }
    await p.setViewportSize({width:390,height:855});
    await p.locator("#list .line").nth(1).click();
    const back=p.locator("#backToList");
    await back.click({trial:true});
    const header=await p.locator("header").first().boundingBox();
    assert((await back.boundingBox()).y>=header.y+header.height,"Back hidden by header");
    const target=await p.evaluate(()=>String(lastRows[chosen].org));
    await p.locator(".profileContext .compareAction").press("Enter");
    await p.waitForURL("**/#compare");
    assert.equal(await p.locator("#pairClub").inputValue(),target);
    assert.equal(await p.evaluate(()=>document.activeElement.id),"pickB");
    await p.goBack();
    await p.setViewportSize({width:1440,height:850});
    await p.locator(".profileContext button:not(.compareAction):not(.jump)").click();
    assert.equal(await p.locator("#detailTabs [aria-pressed=true]").innerText(),"Bio & pay");
    await p.getByRole("button",{name:"Fit",exact:true}).first().click();
    const other=await p.evaluate(()=>lastRows.findIndex((r,i)=>i>0&&r.org!==active.org));
    await p.locator("#list .line").nth(other).click();
    const club=await p.evaluate(()=>orgs[lastRows[chosen].org]);
    await p.locator(".clubSignals button").first().click();
    assert.equal(await p.locator("#detailTabs [aria-pressed=true]").innerText(),"All metrics");
    await p.locator("#detailTabs button").first().click();
    const load=p.getByText("Load share",{exact:true});
    if(await load.count())await load.click();
    const share=p.locator(".clubSignals button").filter({hasText:"model share"});
    const value=await share.locator("strong").innerText();
    await share.click();
    assert.equal(await p.locator(".forecastRank [aria-pressed=true]").getAttribute("aria-label"),
      "Explain "+club+" · "+value);
    await p.goBack();
    await p.waitForSelector(".clubSignals");
    assert.equal(await p.evaluate(()=>orgs[lastRows[chosen].org]),club);
    const growth=p.locator(".clubSignals button").filter({hasText:"development"});
    const edge=await growth.locator("strong").innerText();
    await growth.click();
    assert.match(p.url(),/#growth\/592450$/);
    assert((await p.locator("body").innerText()).includes(edge));
    await p.goto(base+"660271");
    await p.locator("#browseStart").getByRole("button",{name:"Starter",exact:true}).click();
    assert.match(p.url(),/660271%2FStarter$/);
    await p.goto(base+"999999999");
    await p.getByText("This player is unavailable",{exact:false}).waitFor();
    const fallback=await p.evaluate(()=>encodeURIComponent(profileKey(players.find(q=>q.discoverable!==false&&q.fallbackReason))));
    await p.goto(base+fallback);
    await p.locator(".profileContext").filter({hasText:"Using "}).waitFor();
    const teams=await p.evaluate(()=>Object.keys(orgs));
    assert.equal(teams.length,30);
    // Tour every club in one tab. Measure actual writes, including after reload.
    let writes=0;
    await p.exposeFunction("recordHistoryWrite",()=>{writes++});
    await p.addInitScript(()=>{
      for(const method of ["pushState","replaceState"]){
        const write=history[method];
        history[method]=function(...args){
          const result=write.apply(this,args);
          void window.recordHistoryWrite();
          return result;
        };
      }
    });
    await p.reload();
    await p.waitForSelector(".profileContext");
    for(const [i,id] of teams.entries()){
      const start=Date.now(),before=writes;
      await p.setViewportSize({width:[320,390,768,1081,1440][i%5],height:850});
      await p.goto(base.replace("#player/","#roster/")+id);
      await p.waitForFunction(id=>document.querySelector("#clubHub").dataset.club?.startsWith(id+"/"),id);
      const hub=p.locator("#clubHub");
      if(!await hub.locator(".clubTools").evaluate(e=>e.open))await hub.locator(".clubTools summary").click();
      assert(await hub.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Club panel overflow "+id);
      await hub.getByRole("button",{name:"Player development",exact:true}).click();
      await p.waitForURL("**/#growth/club-"+id);
      const detail=p.locator(".studyGrid .fanCard").last();
      const clubName=await p.evaluate(id=>orgs[id],id);
      assert((await detail.innerText()).includes(clubName));
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Development overflow "+id);
      await p.selectOption('.labControls [aria-label="Player type"]',"0");
      assert((await detail.innerText()).includes(clubName));
      if(i===0){
        await p.selectOption('.labControls [aria-label="Skill"]',"6");
        await p.selectOption('.labControls [aria-label="Starting percentile"]',"2");
        // Check the club and range actually rendered. Unrelated requests can stay open.
        assert.equal(await p.inputValue('.labControls [aria-label="Starting percentile"]'),"2");
        assert((await detail.innerText()).includes(clubName));
        await p.reload();
        await p.waitForSelector(".labControls");
        assert.equal(await p.inputValue('.labControls [aria-label="Skill"]'),"6");
        assert.equal(await p.inputValue('.labControls [aria-label="Starting percentile"]'),"2");
        assert((await detail.innerText()).includes(clubName));
        if(await detail.getByText("Too few matched transitions").count()){
          await detail.getByRole("button",{name:"All levels and players"}).click();
          assert((await detail.innerText()).includes(clubName));
        }
      }
      await p.goBack();
      await p.waitForURL("**/#roster/"+id);
      await p.waitForSelector("[data-club-development]:focus");
      if(i===0){
        await p.goForward();
        await p.waitForSelector(".labControls");
        await p.goBack();
        await p.waitForSelector("[data-club-development]:focus");
      }
      const need=await hub.locator(".clubBrief strong").first().innerText();
      await hub.locator(".clubBrief button").first().click();
      assert(p.url().endsWith("#needs/"+id));
      assert((await p.locator(".needDetail").innerText()).startsWith(need.split(" · ")[0]+" ·"));
      await p.goBack();
      await hub.getByRole("button",{name:"Free-agent fits",exact:true}).click();
      assert.equal(await p.locator("#target").inputValue(),id);
      assert(p.url().endsWith("#market/"+id));
      await p.goBack();
      if(i===0){
        for(const [label,tab] of [["Acquisitions","Acquisitions"],["Draft history","Draft"],["Depth & payroll","Depth & pay"]]){
          const tools=hub.locator(".clubTools");
          if(!await tools.evaluate(d=>d.open))await tools.locator("summary").click();
          await tools.getByRole("button",{name:label,exact:true}).click();
          await p.waitForURL("**/#strategy/"+id);
          assert.equal(await p.locator(".studyTabs [aria-pressed=true]").innerText(),tab);
          await p.goBack();
        }
      }
      const count=writes-before;
      assert(count>0&&count<=(i===0?12:5),id+": "+count+" history writes");
      if(process.env.BT_TEST_BROWSER==="webkit"){
        await new Promise(resolve=>setTimeout(resolve,Math.max(0,start+count*380-Date.now())));
      }
    }
    console.log("History writes including setup:",writes);
    assert.deepEqual(errors,[]);
    console.log("Five widths, profile actions, destination and development parity, history, two-way and fallback profiles, 30 club needs, development and free-agent links passed.");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
