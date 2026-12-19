"use strict";
// Optional browser regression suite. Run after refreshing the 2026 preview.
const launch=require("./qa_browser.cjs");
const assert=require("node:assert/strict");
const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":process.env.BT_TEST_BASE||"http://127.0.0.1:53324/";
(async()=>{
 const browser=await launch();
 try{
  const p=await browser.newPage({viewport:{width:1366,height:900}});
  const errors=[];
  p.on("pageerror",error=>{errors.push(error.message);console.error(error.message)});
  p.setDefaultTimeout(18000);
  const go=async path=>{
    await p.goto(url+"#"+path);
    await p.waitForFunction(v=>document.body.dataset.section===v&&!document.querySelector('#fanDesk .officeNote[role=status]')&&document.body.classList.contains("ready"),path.split("/")[0]);
  };
  const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),p.url());
  const choose=(id,value)=>p.selectOption("#"+id,value);
  const results=async()=>assert(await p.locator("#list .line").count()>0,p.url()+" expected results");
  await go("market");
  let total=0;
  const checkSorts=async()=>{
    const options=await p.locator("#sort option").evaluateAll(opts=>opts.map(o=>o.value));
    for(const key of options){
      await choose("sort",key);
      const ok=await p.evaluate(key=>{
        const [,value,,ascending]=sorts[key];
        if(!lastRows.length||!$("list").querySelector(".line"))return false;
        return lastRows.every((r,i)=>{
          if(!value)return key==="name"?(!i||lastRows[i-1].player.name.localeCompare(r.player.name)<=0):true;
          const v=value(r.player);
          if(v!=null&&["ops","homers","steals"].includes(key)&&r.player.role!=="Hitter")return false;
          if(!i||v==null)return true;
          const before=value(lastRows[i-1].player);
          return before!=null&&(ascending?before<=v:before>=v);
        });
      },key);
      assert(ok,p.url()+" "+key);total++;
    }
  };
  await checkSorts();await choose("sort","fit");
  for(const size of ["5","10","25","30","100","all"]){
    await choose("pageSize",size);
    assert(await p.evaluate(size=>$("list").querySelectorAll(".line").length===Math.min(lastRows.length,size==="all"?Infinity:+size),size));
    if(await p.locator("#next").isVisible()){
      await p.click("#next");await p.click("#prev");
    }
  }
  await choose("pageSize","10");
  for(const region of ["milb","international","all","domestic","mlb"]){
    await choose("marketRegion",region);await results();
  }
  for(const id of await p.locator("#target option").evaluateAll(opts=>opts.map(o=>o.value))){
    await choose("target",id);
    await p.waitForSelector(".work:not([aria-busy]) #list .line");
    await results();
    if(id)assert(await p.evaluate(id=>lastRows.every(r=>r.org===Number(id)),id));
  }
  await p.fill("#filter","NoSuchPlayer999");
  await p.getByText("Clear search",{exact:true}).click();await results();
  await p.click(".filters summary");
  await choose("throws","L");
  await p.locator("#appliedFilters button").first().click();
  assert.equal(await p.inputValue("#throws"),"");
  await p.click(".filters summary");
  await go("international");
  for(const league of ["KBO","NPB","KBO"]){
    await choose("internationalLeague",league);await results();
    for(const id of await p.locator("#internationalClub option").evaluateAll(opts=>opts.map(o=>o.value))){
      await choose("internationalClub",id);await results();
      assert(await p.evaluate(([l,c])=>lastRows.every(r=>r.player.level===l&&(!c||r.player.internationalTeam===c)),[league,id]));
    }
  }
  await choose("internationalLeague","");await choose("internationalClub","");await checkSorts();
  await go("roster/111");await checkSorts();
  await go("system");await choose("source","158");await choose("target","111");await checkSorts();
  await go("target");await choose("target","111");await checkSorts();
  await choose("pool","free");await results();
  await go("finder");
  await p.click("#barrelSearch");
  await p.locator("#queryOutput th button").first().click();
  assert.equal(await p.inputValue("#queryOrder"),"+0");
  await p.locator("#queryOutput th button").first().click();
  assert.equal(await p.inputValue("#queryOrder"),"-0");
  await p.setViewportSize({width:360,height:780});
  await p.selectOption(".resultOrder select","+1");
  assert.equal(await p.inputValue("#queryOrder"),"+1");
  await fit();
  await p.setViewportSize({width:1366,height:900});
  await go("predictions");
  await p.fill("#forecastQuery","NoSuchPlayer999");
  await p.getByText("Clear prediction filters",{exact:true}).click();
  assert(await p.locator(".forecastLine").count()>0);
  for(const [term,dest] of [["pitcher projections","transform"],["spray chart","parks"],["BOS needs","needs"],["Boston scouting grades","strategy"]]){
    await p.fill("#search",term);await p.press("#search","Enter");
    assert.equal(await p.evaluate(()=>document.body.dataset.section),dest,term);
  }
  await p.waitForSelector(".studyGrid");
  assert.match(await p.innerText("#fanDesk"),/Pre-draft/);
  await p.locator('[aria-controls="navPlayers"]').focus();
  await p.keyboard.press("ArrowUp");assert(await p.locator("#navPlayers a:last-child").evaluate(e=>e===document.activeElement));
  await p.keyboard.press("Escape");
  await p.setViewportSize({width:360,height:800});
  await p.getByText("Team tools",{exact:true}).click();
  assert(await p.locator("#clubActions").isVisible());
  await go("transform/694973");
  await p.locator(".labRank").nth(3).click();
  await p.locator(".backRanking").click();
  assert(await p.locator(".labRank").nth(3).evaluate(e=>e===document.activeElement));
  const views=await p.evaluate(()=>Object.keys(labels));
  for(const width of [320,390,768,1024,1440]){
    await p.setViewportSize({width,height:820});
    for(const v of views){
      await go(v+(["strategy","needs","control","home","deadline","roster"].includes(v)?"/111":""));
      await fit();
    }
  }
  assert.deepEqual(errors,[]);
  console.log(total+" sort combinations, 30 destinations, international clubs, search, recovery and "+views.length+" pages at five widths passed");
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
