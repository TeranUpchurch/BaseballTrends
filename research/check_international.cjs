"use strict";
// December 2026 development fixture, including reviewed NPB identities.
const assert=require("node:assert/strict");
const {chromium}=require("../data/qa/node_modules/playwright-core");
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const p=await browser.newPage();
    p.setDefaultTimeout(6500);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("response",r=>{if(r.status()>=400)errors.push(r.url())});
    const url=process.env.BT_TEST_BASE||"http://127.0.0.1:53327/";
    await p.goto(url+"#international");
    await p.waitForSelector("#list .line");
    await p.fill("#search","Yoshitomo Tsutsugoh");
    await p.locator("#suggest button").filter({hasText:"Yoshi Tsutsugo"}).click();
    const action=p.locator(".leagueMatch button");
    await action.waitFor();
    await p.getByRole("button",{name:"Bio & pay",exact:true}).click();
    assert.match(await p.getByText("Official NPB record").getAttribute("href"),/41945131.html$/);
    await p.getByRole("button",{name:"Fit",exact:true}).first().click();
    const selector=p.getByLabel("Comparison league",{exact:true});
    assert.equal(await selector.inputValue(),"MLB");
    await selector.selectOption("KBO");
    assert.match(await p.locator(".leagueMatch").innerText(),/profiles searched/);
    for(const width of [320,390,768,1081,1440]){
      await p.setViewportSize({width,height:850});
      assert(await p.locator(".leagueMatch").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    }
    await action.press("Enter");
    await p.waitForSelector(".leagueContext");
    assert.deepEqual(await p.evaluate(()=>pair.map(q=>q.level)),["NPB","KBO"]);
    assert(await p.evaluate(()=>pair.every(q=>q.performanceYear===2026&&q.role==="Hitter")));
    const name=await p.evaluate(()=>players.find(q=>q.free&&q.level==="KBO").nativeName);
    assert(name);
    await p.fill("#search",name);
    await p.locator("#suggest button").first().click();
    await p.getByRole("button",{name:"Bio & pay",exact:true}).click();
    assert.match(await p.getByText("Official KBO free-agent approval").getAttribute("href"),/bdSe=12243/);
    assert.match(await p.getByText("No signing found").getAttribute("href"),/kbo-dashboard/);
    await p.fill("#search","Tsutsugo Yoshi");
    await p.locator("#suggest button").filter({hasText:"Yoshi Tsutsugo"}).click();
    await p.getByRole("button",{name:"Fit",exact:true}).first().click();
    await action.press("Enter");
    await p.waitForSelector(".leagueContext");
    assert.equal(await p.locator(".leagueMeter").count(),6);
    assert.deepEqual(await p.evaluate(()=>pair.map(q=>q.level)),["NPB","MLB"]);
    assert(await p.evaluate(()=>pair.every(q=>q.performanceYear===2026&&q.role==="Hitter")));
    for(const width of [320,390,768,1081,1440]){
      await p.setViewportSize({width,height:850});
      await p.emulateMedia({colorScheme:width%3?"light":"dark"});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
        [...document.querySelectorAll(".leagueContext,.duelPanel,.duelCards article")]
          .every(e=>e.scrollWidth<=e.clientWidth+1)));
    }
    await p.goto(url+"#player/592858%2FReliever");
    await p.waitForSelector(".leagueMatch");
    assert(await p.evaluate(()=>active.id===592858&&active.performanceYear===2025&&active.sample===161));
    await p.locator(".leagueMatch button").click();
    await p.waitForSelector(".leagueContext");
    assert(await p.evaluate(()=>pair.every(q=>q.performanceYear===2025&&q.role==="Reliever")));
    assert.deepEqual(errors,[]);
    console.log("Alias search, KBO approval and signing evidence, league switch, keyboard comparison, five widths and prior-year pitching passed");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
