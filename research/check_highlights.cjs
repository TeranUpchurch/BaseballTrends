"use strict";
// Optional browser replay using a disposable profile and the split export.
const launch=require("./qa_browser.cjs");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await launch();
 try{
  const base=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":process.env.BT_TEST_BASE||"http://127.0.0.1:53325/";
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
  const league=p.locator(".leagueStories .briefStory"),feed=p.getByLabel("League feed",{exact:true});
  const level=p.locator(".leagueBrief [aria-label='Player level']");
  assert((await league.count())<=3);
  assert.equal(await level.inputValue(),"mlb");
  await p.locator(".leagueBrief [data-tab=fits]").click();
  await feed.selectOption("saved");
  await p.getByText(/Save a player or add one/).waitFor();
  await feed.selectOption("followed");
  await p.getByText(/Choose a team below/).waitFor();
  await feed.selectOption("all");
  await level.selectOption("milb");
  await league.first().waitFor();
  assert.doesNotMatch(await league.first().innerText(),/Best fit · MLB/);
  await level.selectOption("mlb");
  await league.first().waitFor();
  for(const width of [320,390,768,1081,1440]){
    await p.setViewportSize({width,height:844});
    assert(await p.locator(".leagueBrief").evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth));
  }
  await p.setViewportSize({width:390,height:844});
  await p.locator(".leagueBrief .briefMore").first().click();
  const card=league.nth(3),key=await card.getAttribute("data-brief-key"),text=await card.innerText();
  await card.press("Enter");
  await p.waitForSelector(".briefBack");
  const result=await p.evaluate(()=>{
    const r=lastRows[chosen];
    return [profileKey(r.player),clubCodes[r.org][0],r.score.toFixed(1),r.columns.length,preset];
  });
  assert.equal(key,"fit/"+result[0]);
  assert(text.includes("→ "+result[1])&&text.includes(result[2]+" fit · "+result[3]+" shared metrics"));
  assert(result[3]>=10&&result[4]==="complete");
  await p.locator(".briefBack").click();
  await p.waitForSelector(".leagueStories .briefStory:focus");
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.briefKey),key);
  await p.locator(".leagueBrief [data-tab=moves]").click();
  await team.selectOption("136");
  await p.waitForSelector(".briefTabs");
  assert.equal(await p.locator(".briefTabs [aria-pressed=true]").getAttribute("data-tab"),"highlights");
  assert.match(await summary.innerText(),/next update/);
  await p.getByText("+ Follow team",{exact:true}).click();
  await team.selectOption("");
  await feed.selectOption("followed");
  await p.locator(".leagueBrief [data-tab=fits]").click();
  await league.first().waitFor();
  assert((await league.allInnerTexts()).every(s=>s.includes("→ SEA")));
  await p.locator(".leagueBrief [data-tab=moves]").click();
  await feed.selectOption("all");
  await p.waitForLoadState("networkidle");
  await p.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
  await p.reload();
  await p.waitForSelector(".leagueBrief");
  await team.selectOption("136");
  await p.evaluate(()=>{
   const k="bt.daily.v1.136",visit=JSON.parse(localStorage.getItem(k));
   // Simulate an unchanged feed. Moving this observation back a day also
   // moves the 30-day window back, so restore its oldest day's event IDs.
   const prior=DailyBoard.daysBefore(visit.current.date,1);
   const {teams,players:watched}=visit.current.scope;
   const known=snapshot.transactions.filter(t=>teams.includes(t.fromOrg)||teams.includes(t.toOrg)||watched.includes(t.playerId));
   const recent=DailyBoard.select(known,prior,"30").map(t=>t.id);
   visit.current.recent=[...new Set([...visit.current.recent,...recent])];
   visit.current.date=prior;
   localStorage.setItem(k,JSON.stringify(visit));
  });
  await p.waitForLoadState("networkidle");
  await p.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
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
  await p.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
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
  const detail=await p.locator(".needDetail").innerText();
  assert(detail.includes(expected.old)&&detail.includes(expected.date));
  await p.goBack();
  await p.waitForSelector('.briefStory:focus');
  await p.waitForSelector(".briefTabs");
  // A subsequent assignment can supersede the signing in the saved feed.
  const moveId=Number((await stories.first().getAttribute("data-brief-key")).split("/")[1]);
  await stories.first().click();
  await p.waitForSelector('body[data-section="transactions"]');
  assert.deepEqual(await p.evaluate(()=>{const t=lastRows[chosen].transaction;return [t.id,t.playerId]}),[moveId,expected.id]);
  await p.locator(".briefBack").click();
  await p.waitForSelector(".briefStory:focus");
  // Replay two nonconsecutive visits, including an unrelated signing and a model switch.
  const replay=await p.evaluate(()=>{
    const k="bt.daily.v1.136",memo=JSON.parse(localStorage.getItem(k)),v=memo.current;
    const old=DailyBoard.daysBefore(v.date,24);
    const signing=snapshot.transactions.find(t=>t.type==="Signed as Free Agent"&&t.date>old&&
      t.toOrg&&t.toOrg!==136&&t.fromOrg!==136&&!players.some(p=>p.id===t.playerId&&p.free));
    const saved=players.filter(p=>p.discoverable!==false&&p.free&&canForecast(p)).slice(0,2);
    const fans=JSON.parse(localStorage.getItem("bt.fans.v1"));
    fans.lists=[{name:"Replay",keys:saved.map(profileKey)}];
    localStorage.setItem("bt.fans.v1",JSON.stringify(fans));
    v.scope.players=saved.map(p=>p.id);
    v.top=[[signing.playerId+"/Hitter",80]];
    v.recent=[];v.ids=[];v.date=old;
    localStorage.setItem(k,JSON.stringify({current:v}));
    return {old,move:signing.id,ids:v.scope.players};
  });
  await p.reload();await p.waitForSelector(".briefTabs");
  while(await more.count())await more.click();
  await p.locator('[data-brief-key="move/'+replay.move+'"]').click();
  await p.waitForSelector('body[data-section="transactions"] .briefBack');
  assert.equal(await p.evaluate(()=>lastRows[chosen].transaction.id),replay.move);
  await p.goBack();await p.waitForSelector(".briefStory:focus");
  // A previous transaction opened the whole comparison pool. Start the
  // forecast action from a fresh dashboard with only its saved players.
  await p.reload();
  await p.waitForSelector("body.ready .briefTabs");
  await p.evaluate(({old,ids})=>{
    const date=snapshot.dates[latestDate],assets={};
    // These synthetic histories predate the real publisher archive. Give both
    // dates one synthetic model epoch so only the second player's market changes.
    snapshot.prospective[7]=[[[old,[[20260100],[20260100],[0,20260100]]]],[]];
    const row=(day,id)=>[Number(day.replaceAll("-","")),[[id,800],[109,700],[110,500]],[[109,900]]];
    ids.forEach((id,i)=>{
      const path=snapshot.historyAssets[id%snapshot.historyAssets.length];
      const rows=[row(date,136),row(DailyBoard.daysBefore(date,1),136),row(old,108)];
      if(i)rows[2].pop();
      (assets[path]??={})[id]=rows;
      forecastHistoryRequests.set(path,Promise.resolve(assets[path]));
    });
  },replay);
  await p.getByText("Check prediction changes").click();
  const movers=p.locator(".forecastChanges .briefStory");
  assert.equal(await movers.count(),1);
  assert.match(await p.innerText(".forecastChanges"),/Market or model version differs/);
  await movers.first().click();
  await p.waitForSelector('body[data-section="player"] .briefBack');
  assert.equal(await p.evaluate(()=>active.id),replay.ids[0]);
  assert((await p.innerText(".forecastHistory")).includes("Compared with "+replay.old));
  await p.locator(".briefBack").click();
  await p.waitForSelector(".forecastChanges .briefStory:focus");
  assert.deepEqual(errors,[]);
  console.log("Neutral entry, saved priority, duplicate handling, needs and exact move actions passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
