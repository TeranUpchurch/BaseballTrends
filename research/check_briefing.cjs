"use strict";
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
(async()=>{
 const browser=await launch();
 try{
  const base=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":process.env.BT_TEST_BASE||"http://127.0.0.1:53325/";
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const home=async()=>{await page.goto(base+"#home/136");await page.waitForSelector(".briefTabs")};
  const tab=k=>page.click('.briefTabs [data-tab="'+k+'"]');
  const content=page.locator(".briefContent");
  await home();
  await tab("trades");
  assert.match(await content.innerText(),/Current trade ideas/);
  const expected=await page.evaluate(()=>{
    const key="bt.daily.v1.136",data=JSON.parse(localStorage.getItem(key)),current=data.current;
    current.date=new Date(Date.parse(current.date)-86400000).toISOString().slice(0,10);
    const p=players.find(p=>p.free&&!p.international&&p.level==="MLB"&&p.ranks);
    const minor=players.find(q=>q.free&&!q.international&&FitModel.inLevel(q,"milb")&&q.ranks);
    current.signals.free=current.signals.free.filter(id=>id!==p.id&&id!==minor.id);
    current.signals.trades.reverse();
    current.signals.needs.SP.score-=5;
    localStorage.setItem(key,JSON.stringify(data));
    return {mlb:p.name,milb:minor.name};
  });
  await page.reload();await page.waitForSelector(".briefTabs");
  for(const width of [320,390,768,1280]){
    await page.setViewportSize({width,height:800});
    for(const k of ["free","needs","trades","moves"]){
      await tab(k);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+" "+k);
    }
  }
  await tab("free");
  assert((await content.innerText()).includes(expected.mlb));
  if(!process.argv.includes("--live")){
    // Recreate a release between visits using only the disposable browser.
    const entry=await page.evaluate(()=>{
      const prior=JSON.parse(localStorage.getItem("bt.daily.v1.136")).prior;
      const p=players.find(p=>p.free&&!p.international&&p.discoverable!==false&&p.level==="MLB"&&
        p.ranks&&prior.signals.free.includes(p.id));
      const stamp=snapshot.dates[latestDate];
      p.marketEvent=[stamp,"Released"];
      FanDesk.draw();
      return {name:p.name,stamp};
    });
    await tab("free");
    const returned=content.locator(".briefLine").filter({hasText:entry.name});
    assert.equal(await returned.count(),1);
    assert((await returned.innerText()).includes("Released · "+entry.stamp));
    await page.reload();
    await page.waitForSelector(".briefTabs");
    await tab("free");
  }
  await page.setViewportSize({width:390,height:844});
  for(const level of ["milb","mlb"]){
    const selector=page.getByLabel("New free agent level");
    await selector.selectOption(level);
    const score=content.locator(".briefLine").filter({hasText:expected[level]}).locator(".fanScore");
    await score.evaluate(b=>{b.click();b.click()});
    assert.deepEqual(await page.evaluate(()=>[lastRows[chosen].player.name,$("marketRegion").value,
      $("target").value,role===lastRows[chosen].player.role]),[expected[level],level,"136",true]);
    await page.locator(".briefBack").click();
    await page.waitForSelector(".fanScore:focus");
    assert.equal(await selector.inputValue(),level);
  }
  await page.getByLabel("New free agent level").selectOption("mlb");
  await content.getByText("Browse this market").click();
  assert.equal(await page.inputValue("#target"),"136");
  assert.equal(await page.inputValue("#marketRegion"),"mlb");
  await home();await tab("needs");
  assert.match(await content.innerText(),/Need up 5/);
  await content.getByText("Explore SP",{exact:true}).click();
  await page.waitForSelector(".needDetail .briefBack");
  assert.equal(await page.locator(".needObservation").count(),2);
  assert.match(await page.innerText("#fanDesk"),/SP · Current depth/);
  await home();await tab("trades");
  assert.match(await content.innerText(),/Up from/);
  const name=await content.locator(".briefLine a").first().innerText();
  await page.route(/data-strategy-.*\.json$/,r=>r.abort(),{times:1});
  await content.getByText("Trade watch").first().click();
  await page.locator(".studyLoader").getByText("Retry").click();
  await page.waitForSelector(".briefBack");
  assert.equal(await page.getByLabel("Filter trade watch").inputValue(),name);
  await page.getByText("Try deal",{exact:true}).first().click();
  await page.waitForSelector(".fanStats");
  assert((await page.innerText("#fanDesk")).includes(name));
  assert.equal(await page.locator(".fanStats").count(),2);
  assert.deepEqual(errors,[]);
  console.log("New availability, league filters, trade movers, prefilled swaps, position changes and four widths passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
