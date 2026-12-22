"use strict";
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
(async()=>{
 const browser=await launch();
 try{
  const p=await browser.newPage({viewport:{width:360,height:780}});
  const errors=[];
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  const base=process.env.BT_TEST_BASE;
  assert.equal(new URL(base).hostname,"127.0.0.1");
  const raw=JSON.stringify({
    teams:[136,null,"136","missing"],
    lists:[null,{name:"Targets",keys:[null,"592450/Hitter","592450/Hitter"]}],
    deal:{teams:["136",null],players:[[],null]}
  });
  await p.addInitScript(value=>{
    if(!localStorage.getItem("bt.fans.v1"))localStorage.setItem("bt.fans.v1",value);
  },raw);
  await p.goto(base+"#home");
  await p.waitForSelector(".fanHero",{timeout:12000});
  assert.equal(await p.getByLabel("Dashboard team",{exact:true}).inputValue(),"136");
  // Simulate broken local visit data, without damaging independent settings.
  await p.evaluate(()=>{
    const key="bt.daily.v1.136",visit=JSON.parse(localStorage.getItem(key));
    visit.current.date="2026-00-01";
    localStorage.setItem(key,JSON.stringify(visit));
  });
  await p.reload();
  await p.waitForSelector(".dailyBrief");
  assert(await p.evaluate(()=>JSON.parse(localStorage.getItem("bt.daily.v1.136")).current.date===snapshot.dates.at(-1)));
  await p.evaluate(()=>{
    const key="bt.daily.v1.136",visit=JSON.parse(localStorage.getItem(key));
    visit.current.date=DailyBoard.daysBefore(visit.current.date,1);
    for(const need of Object.values(visit.current.signals.needs))need.war="missing";
    localStorage.setItem(key,JSON.stringify(visit));
  });
  await p.reload();
  await p.click('.briefTabs [data-tab="needs"]');
  await p.waitForSelector(".dailyBrief .briefLine");
  assert(!/NaN|undefined|Need up|Need down/.test(await p.innerText(".dailyBrief")));
  await p.goto(base+"#watch");
  await p.getByLabel("Watchlist",{exact:true}).selectOption("0");
  assert.match(await p.innerText("#fanDesk"),/Aaron Judge/);
  await p.goto(base+"#trade");
  await p.getByText("Saved trade unavailable",{exact:false}).waitFor();
  assert.equal(await p.evaluate(()=>localStorage.getItem("bt.fans.v1")),raw);
  await p.goto(base+"#home/league");
  await p.waitForSelector(".leagueBrief");
  await p.goto(base+"#home/136");
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error("quota")};});
  await p.getByRole("button",{name:"Following ✓",exact:true}).click();
  await p.getByText("Changes may only last this session.",{exact:false}).first().waitFor();
  assert.equal(await p.evaluate(()=>localStorage.getItem("bt.fans.v1")),raw);
  assert.deepEqual(errors,[]);
  console.log("Recovered valid preferences, retained unreadable trade, reported blocked writes");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});