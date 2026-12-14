"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("../data/qa/node_modules/playwright-core");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  const base=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53325/";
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
    current.signals.free=current.signals.free.filter(id=>id!==p.id);
    current.signals.trades.reverse();
    current.signals.needs.SP.score-=5;
    localStorage.setItem(key,JSON.stringify(data));
    return p.name;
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
  assert((await content.innerText()).includes(expected));
  await page.getByLabel("New free agent level").selectOption("milb");
  assert.match(await content.innerText(),/No new free agents/);
  await page.getByLabel("New free agent level").selectOption("mlb");
  await content.getByText("Browse this market").click();
  assert.equal(await page.inputValue("#target"),"136");
  assert.equal(await page.inputValue("#marketRegion"),"mlb");
  await home();await tab("needs");
  assert.match(await content.innerText(),/Need up 5/);
  await content.getByText("Explore SP",{exact:true}).click();
  assert.match(await page.innerText("#fanDesk"),/SP · Current depth/);
  await home();await tab("trades");
  assert.match(await content.innerText(),/Up from/);
  const name=await content.locator(".briefLine a").first().innerText();
  await content.getByText("Try deal").first().click();
  await page.waitForSelector(".fanStats");
  assert((await page.innerText("#fanDesk")).includes(name));
  assert.equal(await page.locator(".fanStats").count(),2);
  assert.deepEqual(errors,[]);
  console.log("New availability, league filters, trade movers, prefilled swaps, position changes and four widths passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
