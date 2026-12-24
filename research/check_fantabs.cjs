"use strict";
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");

(async()=>{
  const browser=await launch();
  try{
    const errors=[];
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
    const home=await context.newPage(),watch=await context.newPage();
    for(const page of [home,watch]){
      page.on("pageerror",e=>errors.push(e.message));
      page.setDefaultTimeout(12000);
    }
    await home.goto(base+"#home/136");
    await home.waitForSelector("body.ready .dailyBrief");
    await watch.goto(base+"#watch");
    const name=watch.getByPlaceholder("New list name");
    await name.fill("Targets");
    await name.press("Enter");
    await watch.locator("#watchSearch").fill("Ohtani");
    await watch.locator(".fanHits button").first().click();
    await name.fill("Next list");
    await watch.locator("#watchSearch").fill("Judge");
    await home.getByText("+ Follow team",{exact:true}).click();
    const read=()=>home.evaluate(()=>JSON.parse(localStorage.getItem("bt.fans.v1")));
    const snapshot=await read();
    assert.deepEqual(snapshot.teams,["136"]);
    assert.equal(snapshot.lists.length,1,"following a team overwrote another tab's watchlist");
    assert.equal(snapshot.lists[0].keys.length,1);
    assert.equal(await name.inputValue(),"Next list");
    assert.equal(await watch.locator("#watchSearch").inputValue(),"Judge");
    await watch.locator(".fanHits button").first().click();
    assert.deepEqual((await read()).teams,["136"]);
    assert.equal((await read()).lists[0].keys.length,2);
    const radar=home.locator(".dailyGrid .fanCard").filter({hasText:"On your radar"});
    await radar.getByText(/Judge/).first().waitFor();
    await home.locator(".teamTools summary").click();
    await watch.selectOption("[aria-label=Watchlist]","-1");
    await watch.locator("#watchSearch").fill("Trout");
    await watch.locator(".fanHits button").first().click();
    await radar.getByText(/Trout/).first().waitFor();
    assert.equal(await home.locator(".teamTools").evaluate(el=>el.open),true);
    await watch.locator(".fanRow button[aria-label^=Remove]").first().click();
    await radar.getByText(/Trout/).first().waitFor({state:"detached"});
    await watch.goto(base+"#trade");
    await watch.selectOption('[aria-label="Team 1"]',"136");
    await watch.selectOption('[aria-label="Team 2"]',"111");
    for(const i of [0,1])await watch.locator(".fanGrid .fanCard").nth(i).getByText("+ Add").first().click();
    await home.goto(base+"#trade");
    await home.selectOption('[aria-label="Team 1"]',"147");
    await watch.getByText("Save trade",{exact:true}).click();
    await home.getByText(/Load saved trade/).waitFor();
    assert.equal(await home.inputValue('[aria-label="Team 1"]'),"147");
    await home.getByText("Forget trade",{exact:true}).click();
    await watch.getByText("Save trade",{exact:true}).waitFor();
    assert.equal(await watch.locator(".fanStats").count(),2);
    assert.equal((await read()).deal,undefined);
    assert.deepEqual((await read()).teams,["136"]);
    assert.equal((await read()).lists[0].keys.length,2);

    // Write in the same document to model a delayed storage notification.
    await watch.goto(base+"#watch");
    await watch.selectOption("[aria-label=Watchlist]","-1");
    await watch.locator("#watchSearch").fill("Judge");
    const prior=await watch.evaluate(()=>{
      const k=profileKey(players.find(p=>p.name.includes("Trout")&&p.discoverable!==false));
      localStorage.setItem(savedKey,JSON.stringify([k]));
      return k;
    });
    await watch.locator(".fanHits button").first().click();
    const keys=await watch.evaluate(()=>[...saved]);
    assert.equal(keys.length,2);
    assert(keys.includes(prior));
    await watch.evaluate(()=>{
      const f=JSON.parse(localStorage.getItem("bt.fans.v1"));
      f.teams.push("147");
      localStorage.setItem("bt.fans.v1",JSON.stringify(f));
    });
    await name.fill("Second");
    await name.press("Enter");
    assert.deepEqual((await read()).teams,["136","147"]);
    assert.equal((await read()).lists.length,2);
    await watch.evaluate(()=>{
      const f=JSON.parse(localStorage.getItem("bt.fans.v1"));
      f.lists.push({name:"Other tab",keys:[]});
      localStorage.setItem("bt.fans.v1",JSON.stringify(f));
    });
    await name.fill("Conflict");
    await name.press("Enter");
    await watch.getByText(/Another tab changed/).waitFor();
    assert.deepEqual((await read()).lists.map(l=>l.name),["Targets","Second","Other tab"]);
    assert.equal(await name.inputValue(),"Conflict");
    await name.press("Enter");
    assert.deepEqual((await read()).lists.map(l=>l.name),["Targets","Second","Other tab","Conflict"]);
    assert.deepEqual(errors,[]);
    console.log("Cross-tab watchlist and club edits passed");
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
