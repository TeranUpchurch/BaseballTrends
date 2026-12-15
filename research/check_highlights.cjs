"use strict";
// Optional browser replay using a disposable profile and the split export.
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  const base="http://127.0.0.1:53325/";
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
  p.setDefaultTimeout(90000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.status()>=400)errors.push(r.url())});
  p.on("requestfailed",r=>errors.push(r.url()+" "+r.failure()?.errorText));
  const summary=p.locator(".briefContent");
  const stories=summary.locator(".briefStory");
  const team=p.getByLabel("Dashboard team",{exact:true});
  await p.goto(base+"#home");
  await p.waitForSelector(".leagueBrief");
  assert.equal(await team.inputValue(),"");
  assert.equal(await p.locator(".fanClubs button").count(),30);
  assert((await p.locator(".leagueStories .briefStory").count())<=3);
  await team.selectOption("136");
  await p.waitForSelector(".briefTabs");
  assert.equal(await p.locator(".briefTabs [aria-pressed=true]").getAttribute("data-tab"),"highlights");
  assert.match(await summary.innerText(),/next update/);
  await p.getByText("+ Follow team",{exact:true}).click();
  await team.selectOption("");
  await p.waitForLoadState("networkidle");
  await p.reload();
  await p.waitForSelector(".leagueBrief");
  await team.selectOption("136");
  await p.evaluate(()=>{
   const k="bt.daily.v1.136",visit=JSON.parse(localStorage.getItem(k));
   visit.current.date=new Date(Date.parse(visit.current.date)-86400000).toISOString().slice(0,10);
   localStorage.setItem(k,JSON.stringify(visit));
  });
  await p.waitForLoadState("networkidle");
  await p.reload();await p.waitForSelector(".briefTabs");
  assert.match(await summary.innerText(),/No new highlights/);
  const expected=await p.evaluate(()=>{
   const k="bt.daily.v1.136",visit=JSON.parse(localStorage.getItem(k));
   const date=visit.current.date,old=new Date(Date.parse(date)-86400000).toISOString().slice(0,10);
   const byId=new Map(players.filter(p=>p.discoverable!==false&&!p.international&&p.ranks).map(p=>[p.id,p]));
   const move=snapshot.transactions.find(t=>t.type==="Signed as Free Agent"&&byId.has(t.playerId)&&
     Date.parse(date)-Date.parse(t.date)<27*86400000);
   const saved=byId.get(move.playerId);
   const name=saved.name;
   const fans=JSON.parse(localStorage.getItem("bt.fans.v1"));
   fans.lists.push({name:"Test",keys:[profileKey(saved)]});
   localStorage.setItem("bt.fans.v1",JSON.stringify(fans));
   visit.current.date=old;
   visit.current.recent=visit.current.recent.filter(id=>id!==move.id);
   visit.current.scope.players.push(saved.id);
   visit.current.signals.needs.SP.score-=5;
   visit.current.signals.trades.reverse();
   localStorage.setItem(k,JSON.stringify(visit));
   return {name,id:saved.id,date,old};
  });
  await p.waitForLoadState("networkidle");
  await p.reload();await p.waitForSelector(".briefTabs");
  assert.match(await stories.first().innerText(),/Saved player/);
  assert((await stories.first().innerText()).includes(expected.name));
  assert((await p.innerText(".briefDate")).includes(expected.old));
  assert((await stories.count())<=3);
  for(const width of [320,390,768,1080,1440]){
   await p.setViewportSize({width,height:800});
   await p.emulateMedia({colorScheme:width===390?"dark":"light"});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
    [...document.querySelectorAll(".briefStory,.briefTabs button")].every(e=>e.scrollWidth<=e.clientWidth+1)));
  }
  const more=summary.locator(".briefMore");
  if(await more.count())await more.click();
  assert.equal(await stories.filter({hasText:expected.name}).count(),1);
  await stories.filter({hasText:"SP need rose by 5"}).first().click();
  await p.waitForSelector('body[data-section="needs"]');
  await p.goBack();
  await p.waitForSelector(".briefTabs");
  await stories.first().click();
  await p.waitForSelector('body[data-section="player"]');
  assert.deepEqual(errors,[]);
  console.log("Neutral entry, saved priority, duplicate handling, needs and player actions passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
