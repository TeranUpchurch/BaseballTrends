"use strict";
// Check the fast and complete paths on the same dated loopback export.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");

(async()=>{
  const browser=await launch();
  const errors=[];
  async function open(mode,key){
    const options={viewport:{width:390,height:844}};
    const page=mode==="indexed"&&!key?await (await browser.newContext(options)).newPage():await browser.newPage(options);
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(60000);
    await page.addInitScript(({mode,key})=>{
      localStorage.setItem("bt.startClub","136");
      if(mode==="full"){
        // Emulate an older export without the optional WAR index.
        let data;
        Object.defineProperty(window,"currentFit",{
          get:()=>data,set:snapshot=>{delete snapshot.depthAsset;data=snapshot}
        });
      }
      if(key)localStorage.setItem("bt.shortlist.v1",JSON.stringify([key].flat()));
    },{mode,key});
    if(mode==="legacy")await page.addInitScript(()=>{
      let data;
      Object.defineProperty(window,"currentFit",{get:()=>data,set:snapshot=>{delete snapshot.radarAsset;data=snapshot}});
    });
    if(mode==="badRadar")await page.route("**/data-radar-*.json",r=>r.fulfill({body:"[]",contentType:"application/json"}));
    if(mode==="broken"||mode==="partial"){
      const path=mode==="broken"?"**/data-depth-*.json":"**/data-clubfits-*.json";
      await page.route(path,route=>route.fulfill({body:"[]",contentType:"application/json"}),{times:1});
    }
    await page.goto(base);
    await page.waitForSelector("body.ready .dailyGrid");
    await page.locator(".radarStatus").waitFor({state:"detached"});
    const state=await page.evaluate(()=>({
      indexed:!!dashboardWars,radar:!!dashboardRadar,
      radarFiles:performance.getEntriesByType("resource").filter(r=>r.name.includes("/data-radar-")).length,
      peers:performance.getEntriesByType("resource").filter(r=>r.name.includes("/data-peers-")).length,
      size:performance.getEntriesByType("resource").filter(r=>/data-(peers|clubfits|depth|radar)-/.test(r.name))
        .reduce((sum,r)=>sum+r.encodedBodySize,0)
    }));
    console.log(mode,state);
    const indexed=["indexed","watch","all"].includes(mode);
    assert.equal(state.indexed,indexed||mode==="badRadar");
    assert.equal(state.peers===0,indexed);
    assert.equal(state.radar,mode==="watch"||mode==="all");
    assert.equal(state.radarFiles,Number(state.radar||mode==="badRadar"));
    if(mode==="legacy")assert(!await page.evaluate(()=>performance.getEntriesByType("resource")
      .some(r=>/data-(depth|clubfits)-/.test(r.name))));
    return page;
  }
  async function inspect(page,id){
    return page.evaluate(async id=>{
      const pick=(name,value)=>{
        const el=document.querySelector('[aria-label="'+name+'"]');
        el.value=value;el.dispatchEvent(new Event("change"));
      };
      pick("Dashboard team",id);
      const key="bt.daily.v1."+id;
      const visit=JSON.parse(localStorage.getItem(key));
      // Synthesize a previous visit with no listings to exercise every
      // newly available player and every swap and positional signal.
      visit.current.date=DailyBoard.daysBefore(visit.current.date,1);
      visit.current.signals.free=[];
      localStorage.setItem(key,JSON.stringify(visit));
      pick("Dashboard team",id);
      const parts={history:localStorage.getItem(key)};
      if(JSON.parse(parts.history).prior?.signals?.free.length!==0)throw Error("Previous visit missing");
      for(const button of document.querySelectorAll(".briefTabs button")){
        button.click();
        for(let i=0;i<100&&document.querySelector(".briefMore");i++)document.querySelector(".briefMore").click();
        parts[button.dataset.tab]=document.querySelector(".dailyBrief").innerHTML;
      }
      for(const role of ["","Hitter","Starter","Reliever","Pitchers"]){
        pick("Target role",role);
        parts["role/"+role]=document.querySelector('[aria-label="Target role"]').closest(".fanCard").innerHTML;
      }
      for(const key in parts){
        const bytes=new TextEncoder().encode(parts[key]);
        parts[key]=[...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].join("-");
      }
      return parts;
    },id);
  }
  try{
    const full=await open("full"),quick=await open("indexed");
    const ids=await full.evaluate(()=>Object.keys(orgs));
    assert.equal(ids.length,30);
    for(const id of ids){
      const reference=await inspect(full,id),actual=await inspect(quick,id);
      assert(Object.keys(reference).length>=10);
      for(const key of Object.keys(reference))assert.equal(actual[key],reference[key],id+" "+key);
    }
    console.log("30 clubs matched saved visits, briefings and five role filters");
    const watch=await full.evaluate(()=>["Starter","Reliever","Hitter"].map(role=>
      profileKey(snapshot.players.find(p=>p.discoverable!==false&&p.org&&!p.free&&p.level==="MLB"&&p.role===role))));
    const free=await full.evaluate(()=>profileKey(marketLeaders.keys().next().value));
    const longList=await require("./qa_radar.cjs")(full);
    await full.close();
    const all=await open("all",watch);
    assert.equal(await all.locator(".dailyGrid .fanCard").filter({hasText:"On your radar"}).locator(".fanRow").count(),3);
    const initial=all.viewportSize();
    for(const width of [320,390,768]){
      await all.setViewportSize({width,height:844});
      await all.evaluate(()=>{
        const desk=document.querySelector("#fanDesk");
        for(const percent of [100,150,200]){
          document.documentElement.style.fontSize=16*percent/100+"px";
          for(const open of [true,false]){
            desk.querySelector(".teamTools").open=open;
            desk.querySelector(".dailyPrefs").open=open;
            const clipped=[desk,...desk.querySelectorAll(".fanCard,.fanRow,button,.fanScore")]
              .find(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2);
            if(clipped||document.documentElement.scrollWidth>innerWidth+1)
              throw Error("Dashboard overflow "+innerWidth+"px "+percent+"% "+(clipped?.textContent.slice(0,40)||"page"));
          }
        }
        document.documentElement.style.removeProperty("font-size");
      });
    }
    await all.setViewportSize(initial);
    console.log("Three-role dashboard and expanded tools fit through 200% text");
    const legacy=await open("legacy",watch);
    const radarHTML=p=>p.locator(".dailyGrid .fanCard").filter({hasText:"On your radar"}).innerHTML();
    for(const id of ids){
      for(const p of [all,legacy])await p.getByLabel("Dashboard team",{exact:true}).selectOption(id);
      assert.equal(await radarHTML(all),await radarHTML(legacy),"Radar mismatch "+id);
    }
    const broken=await open("badRadar",watch);
    await legacy.getByLabel("Dashboard team",{exact:true}).selectOption("136");
    assert.equal(await radarHTML(broken),await radarHTML(legacy));
    await broken.close();
    await legacy.close();
    await all.close();
    const reduced=await open("watch",longList);
    const complete=await open("full",longList);
    const signature=p=>p.evaluate(()=>[document.querySelector(".dailyGrid").innerHTML,
      localStorage.getItem("bt.daily.v1.136")]);
    assert.deepEqual(await signature(reduced),await signature(complete));
    const missing=await reduced.evaluate(()=>Object.keys(snapshot.peerAssets).sort());
    assert.deepEqual(missing,["Hitter","Reliever","Starter"]);
    await reduced.getByRole("button",{name:"Open watchlists",exact:true}).click();
    await reduced.waitForFunction(()=>view==="watch");
    assert.equal(await reduced.evaluate(()=>Object.keys(snapshot.peerAssets).length),3);
    assert.equal(await reduced.locator('button[aria-label^="Remove "]').filter({hasText:"Remove"}).count(),8);
    await reduced.reload();
    await reduced.waitForSelector("body.ready #fanDesk .fanRow");
    assert(await reduced.evaluate(()=>view==="watch"&&Object.keys(snapshot.peerAssets).length===3&&
      !performance.getEntriesByType("resource").some(r=>/data-(radar|depth|clubfits|peers)-/.test(r.name))));
    const profile=reduced.locator('#fanDesk a[href*="player/"]').first();
    const name=await profile.innerText();
    await profile.click();
    await reduced.waitForFunction(name=>view==="player"&&active.name===name&&
      !snapshot.peerAssets[active.role]&&Object.keys(snapshot.peerAssets).length===2,name);
    await reduced.goBack();
    await reduced.waitForFunction(()=>view==="watch");
    await reduced.getByRole("button",{name:"Rank shortlist",exact:true}).click();
    await reduced.waitForFunction(()=>view==="shortlist"&&!snapshot.peerAssets);
    await reduced.close();
    // Save a previously unloaded role via another window of the same origin.
    const other=await quick.context().newPage();
    await other.goto(base+"teams.html");
    await other.evaluate(key=>localStorage.setItem("bt.shortlist.v1",JSON.stringify([key])),watch[0]);
    await quick.waitForFunction(key=>saved.has(key),watch[0]);
    await other.close();
    await quick.getByLabel("Dashboard team",{exact:true}).selectOption("136");
    await quick.waitForFunction(()=>!!dashboardRadar);
    assert.equal(await quick.evaluate(()=>Object.keys(snapshot.peerAssets).length),3);
    await quick.locator(".dailyGrid .fanCard").filter({hasText:"On your radar"}).locator(".fanRow").waitFor();
    const starter=await open("full",watch[0]);
    assert.equal(await radarHTML(quick),await radarHTML(starter));
    const edited=await open("indexed");
    await edited.getByRole("button",{name:"Open watchlists",exact:true}).click();
    const player=await edited.evaluate(key=>players.find(p=>profileKey(p)===key).name,watch[0]);
    await edited.locator("#fanDesk input[type=search]").fill(player);
    await edited.locator(".fanHits button").filter({hasText:"SP"}).first().click();
    await edited.waitForFunction(key=>saved.has(key),watch[0]);
    await edited.goBack();
    await edited.waitForFunction(()=>view==="home"&&!!dashboardRadar);
    assert.equal(await radarHTML(edited),await radarHTML(starter));
    assert.equal(await edited.evaluate(()=>Object.keys(snapshot.peerAssets).length),3);
    // A direct reload discards both team indexes and cached card data.
    await edited.getByRole("button",{name:"Open watchlists",exact:true}).click();
    await edited.reload();
    await edited.waitForSelector("body.ready #fanDesk .fanRow");
    await edited.goBack();
    await edited.waitForFunction(()=>view==="home"&&!!dashboardRadar);
    assert.equal(await radarHTML(edited),await radarHTML(starter));
    assert.equal(await edited.evaluate(()=>Object.keys(snapshot.peerAssets).length),3);
    await edited.context().close();
    console.log("Watchlist edit, return and reload without peer downloads passed");
    await starter.close();
    await complete.close();
    console.log("Eight saved players, six visible scores and full watchlist passed");
    await quick.getByLabel("Dashboard team",{exact:true}).selectOption("");
    await quick.waitForSelector(".leagueStories");
    await quick.waitForFunction(()=>!snapshot.peerAssets);
    await quick.context().close();
    for(const mode of ["broken","partial"]){
      const page=await open(mode);
      assert(await page.locator(".dailyGrid .fanScore").count()>0);
      await page.close();
    }
    for(const key of [...watch,free]){
      const page=await open(key===free?"indexed":"watch",key);
      if(key!==free){
        const roles=await page.evaluate(()=>Object.keys(snapshot.peerAssets||{}));
        assert.equal(roles.length,3);
      }
      const name=await page.evaluate(key=>players.find(p=>profileKey(p)===key).name,key);
      const radar=page.locator(".dailyGrid .fanCard").filter({hasText:"On your radar"});
      assert((await radar.innerText()).includes(name));
      const reference=await open("full",key);
      const expected=reference.locator(".dailyGrid .fanCard").filter({hasText:"On your radar"});
      assert.equal(await radar.innerHTML(),await expected.innerHTML());
      await reference.close();
      await page.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
