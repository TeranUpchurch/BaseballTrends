"use strict";
// Dated December development export. No profile or preference data leaves the isolated browser.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
(async()=>{
  const browser=await launch();
  try{
    const base=process.env.BT_TEST_BASE||"http://127.0.0.1:53328/";
    const p=await browser.newPage({viewport:{width:1280,height:850},reducedMotion:"reduce"});
    p.setDefaultTimeout(12000);
    const errors=[];
    p.on("pageerror",error=>errors.push(error.message));
    p.on("response",response=>{if(response.status()>=400)errors.push(response.status()+" "+response.url())});
    const board=()=>p.evaluate(()=>({
      hash:location.hash,date:dateIndex,club:$("source").value,query:$("filter").value,
      page,size:$("pageSize").value,sort:$("sort").value,level:$("level").value,
      selected:profileKey(lastRows[chosen].player),
      tab:$("detailTabs").querySelector('[aria-pressed=true]')?.textContent
    }));
    await p.goto(base+"#roster/112");
    await p.waitForSelector("#list .line");
    await p.selectOption("#rosterDate","0");
    await p.fill("#filter","suzu");
    await p.locator("#list .line").filter({hasText:"Seiya Suzuki"}).click();
    const roster=await board();
    assert.equal(roster.selected,"673548/Hitter");
    assert.equal(roster.date,0);
    assert(!JSON.stringify(await p.evaluate(()=>history.state)).includes("suzu"));
    await p.locator("#name a").click();
    await p.waitForURL("**/#player/673548%2FHitter");
    assert.equal(await p.evaluate(()=>active.org),112);
    await p.locator("#detailTabs").getByRole("button",{name:"Stats",exact:true}).click();
    const player=await board();
    await p.locator(".profileContext .compareAction").click();
    await p.fill("#pickB","max muncy");
    const matches=p.locator("#slotB .pickResults button");
    assert.equal(await matches.count(),2);
    await matches.filter({hasText:"Athletics"}).click();
    await p.waitForSelector("#pairBoard .duelCards");
    const comparison=()=>p.evaluate(()=>[dateIndex,pair.map(p=>[p.id,p.org]),$("pairClub").value]);
    for(const width of [320,390,768,1081,1440]){
      await p.setViewportSize({width,height:820});
      assert(await p.isVisible("#rosterDate"));
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
        [...document.querySelectorAll("#pairPicker,.slotValue")].every(e=>e.scrollWidth<=e.clientWidth+1)),String(width));
    }
    const before=await comparison();
    assert.deepEqual(before.slice(0,2),[0,[[673548,112],[691777,133]]]);
    await p.goBack();assert.deepEqual(await board(),player);
    await p.goBack();assert.deepEqual(await board(),roster);
    await p.goForward();assert.deepEqual(await board(),player);
    await p.goForward();assert.deepEqual(await comparison(),before);
    await p.fill("#search","jose ramirez");
    await p.locator("#suggest button").filter({hasText:"Guardians"}).click();
    assert.equal(await p.evaluate(()=>active.id),608070);
    assert(await p.evaluate(()=>dateIndex===latestDate));
    await p.fill("#playerQuery","Seiya Suzuki");
    await p.locator("#playerResults button").filter({hasText:"Padres"}).click();
    assert.equal(await p.evaluate(()=>active.org),135);
    await p.goBack();
    assert.equal(await p.evaluate(()=>active.id),608070);
    await p.goBack();assert.deepEqual(await comparison(),before);
    await p.selectOption("#rosterDate",await p.evaluate(()=>String(latestDate)));
    assert.match(await p.innerText("#slotA"),/Padres/);
    await p.goBack();assert.deepEqual(await board(),player);
    await p.goBack();assert.deepEqual(await board(),roster);
    await p.goto(base+"#player/592450");
    await p.waitForSelector(".clubSignals");
    const findPlayer=async name=>{
      await p.fill("#playerQuery",name);
      await p.locator("#playerResults button").filter({hasText:name}).first().click();
      await p.waitForFunction(name=>active.name===name,name);
    };
    const selectedClub=()=>p.evaluate(()=>lastRows[chosen].org);
    await p.selectOption("#profileChoice","season");
    await p.locator("#list .line").nth(2).click();
    const selected=await selectedClub();
    await p.locator("#detailTabs").getByRole("button",{name:"Stats",exact:true}).click();
    await findPlayer("Cal Raleigh");
    assert.equal(await selectedClub(),selected);
    assert.equal(await p.inputValue("#profileChoice"),"season");
    await p.selectOption("#profileChoice","complete");
    assert.equal(await selectedClub(),selected);
    await p.selectOption("#profileChoice","season");
    assert.equal(await selectedClub(),selected);
    assert.equal((await board()).tab,"Stats");
    await p.getByRole("button",{name:"Follow #1",exact:true}).click();
    assert.equal(await p.evaluate(()=>chosen),0);
    await findPlayer("Paul Skenes");
    assert.equal(await p.inputValue("#profileChoice"),"complete");
    assert.equal(await p.evaluate(()=>chosen),0);
    await p.goBack();
    await p.goBack();
    assert.equal(await selectedClub(),selected);
    assert.equal((await board()).tab,"Stats");
    assert.deepEqual(errors,[]);
    console.log("Historical roster, duplicate names, accent folding, current club and comparison history passed.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
