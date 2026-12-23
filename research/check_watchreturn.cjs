"use strict";
// Warm dashboard: a first save must not make the whole briefing depend on the network.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");

(async()=>{
  const browser=await launch();
  const errors=[];
  async function firstSave(width,reference){
    const page=await browser.newPage({viewport:{width,height:844},hasTouch:true,reducedMotion:"reduce"});
    page.on("pageerror",e=>errors.push(e.message));
    if(reference)await page.route(/\/(fans|explorer)\.js(\?.*)?$/,route=>{
      const file=new URL(route.request().url()).pathname.split("/").pop();
      return route.fulfill({body:reference[file],contentType:"application/javascript"});
    });
    await page.goto(base+"#home/136");
    await page.waitForSelector("body.ready .dailyBrief");
    const player=await page.evaluate(()=>{
      if(!dashboardWars||dashboardRadar)throw Error("Expected an empty indexed dashboard");
      const p=players.find(p=>p.discoverable!==false&&p.org&&!p.free&&p.level==="MLB"&&p.role==="Starter");
      return {name:p.name,key:profileKey(p)};
    });
    await page.getByRole("button",{name:"Open watchlists",exact:true}).tap();
    await page.locator("#fanDesk input[type=search]").fill(player.name);
    await page.locator(".fanHits button").filter({hasText:"SP"}).first().tap();
    await page.waitForFunction(key=>saved.has(key),player.key);
    return {page,player};
  }
  try{
    if(process.env.BT_RETURN_TIMING==="1"){
      assert.equal(process.env.BT_TEST_BROWSER,"chrome");
      const old=Object.fromEntries(["fans.js","explorer.js"].map(file=>[file,
        require("node:child_process").execFileSync("git",["show","8284594:preview/"+file])]));
      let expected;
      for(const slow of [true,false])for(const ref of [true,false,false,true]){
        const {page,player}=await firstSave(390,ref?old:null);
        await page.unrouteAll({behavior:"wait"});
        const cdp=await page.context().newCDPSession(page);
        await cdp.send("Network.enable");
        await cdp.send("Network.setCacheDisabled",{cacheDisabled:true});
        await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:slow?180:100,
          downloadThroughput:(slow?2:10)*125000,uploadThroughput:250000});
        await cdp.send("Emulation.setCPUThrottlingRate",{rate:slow?6:4});
        await page.evaluate(name=>{
          window.addEventListener("popstate",()=>{
            const start=performance.now();
            function observe(){
              const card=[...document.querySelectorAll(".dailyGrid .fanCard")].find(el=>el.querySelector("a")?.textContent===name);
              const elapsed=Math.round(performance.now()-start);
              if(card&&document.querySelector(".dailyBrief"))window.firstCard??=elapsed;
              const score=card?.querySelector(".fanScore")?.textContent;
              if(score)window.done={card:window.firstCard,fit:elapsed,score};
              else requestAnimationFrame(observe);
            }
            requestAnimationFrame(()=>requestAnimationFrame(observe));
          },{capture:true,once:true});
        },player.name);
        await page.goBack();
        await page.waitForFunction(()=>window.done);
        const result=await page.evaluate(()=>window.done);
        assert(result.card>0&&result.fit>=result.card);
        expected??=result.score;
        assert.equal(result.score,expected);
        assert.equal(await page.evaluate(()=>Object.keys(snapshot.peerAssets).length),3);
        console.log(slow?2:10,ref?"previous":"candidate",JSON.stringify(result));
        await page.close();
      }
      assert.deepEqual(errors,[]);
      return;
    }
    for(const mode of ["retry","leave","fallback","cold"]){
      const {page,player}=await firstSave(mode==="retry"?320:390);
      const requests=[];
      let offline=true,release;
      const gate=new Promise(resolve=>{release=resolve});
      // Routing disables the browser HTTP cache. Hold the response until
      // the selected player and the rest of the dashboard can be inspected.
      await page.route(/\/data-(radar|peers)-/,async route=>{
        const radar=route.request().url().includes("/data-radar-");
        requests.push(radar?"radar":"peers");
        await gate;
        if(offline&&(mode!=="fallback"||radar))await route.abort("internetdisconnected");
        else await route.continue();
      });
      const card=page.locator(".dailyGrid .fanCard").filter({hasText:"On your radar"});
      const person=card.getByRole("link",{name:player.name,exact:true});
      let visit;
      try{
        const open=mode==="cold"?()=>page.goto(base+"?cold#home/136",{waitUntil:"commit"}):()=>page.goBack();
        await Promise.all([page.waitForRequest("**/data-radar-*.json"),open()]);
        if(mode==="cold")await person.waitFor({timeout:10000});
        assert(await person.isVisible(),"Dashboard missing during first-save download");
        assert(await page.isVisible(".dailyBrief"));
        assert(!await page.isVisible("#fanDesk input[type=search]"));
        assert.equal(await card.locator(".fanScore").count(),0);
        assert.deepEqual(requests,["radar"]);
        visit=await page.evaluate(()=>localStorage.getItem("bt.daily.v1.136"));
        assert(visit);
        if(mode==="leave")await card.getByRole("button",{name:"Open watchlists"}).tap();
        else await person.focus();
      }finally{release()}
      if(mode==="leave"){
        await page.waitForFunction(()=>view==="watch"&&!pendingRadar);
        assert(await page.isHidden("#peerStatus"));
        assert.deepEqual(requests,["radar"]);
      }else{
        if(mode==="retry"||mode==="cold"){
          const retry=card.getByRole("button",{name:"Retry"});
          await retry.waitFor();
          assert(await person.isVisible());
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          offline=false;
          await retry.tap();
        }
        await card.locator(".fanScore").waitFor();
        assert.match(await card.locator(".fanScore").innerText(),/^\d+\.\d$/);
        assert.equal(await page.evaluate(()=>Object.keys(snapshot.peerAssets).length),mode==="fallback"?2:3);
        assert(await person.evaluate(el=>el===document.activeElement),"Lost player focus");
        assert.equal(await card.getByRole("button",{name:"Retry"}).count(),0);
        assert.equal(await page.evaluate(()=>localStorage.getItem("bt.daily.v1.136")),visit);
      }
      assert(await page.evaluate(key=>JSON.parse(localStorage.getItem(savedKey)).includes(key),player.key));
      console.log(mode,requests.join(","));
      await page.close();
    }
    // If one role stalls, show the other score and retry only the missing role.
    {
      const {page,player}=await firstSave(320);
      const reliever=await page.evaluate(()=>{
        const p=players.find(p=>p.discoverable!==false&&p.org&&!p.free&&p.level==="MLB"&&p.role==="Reliever");
        saved.add(profileKey(p));
        localStorage.setItem(savedKey,JSON.stringify([...saved]));
        return {name:p.name,paths:snapshot.peerAssets.Reliever.map(path=>new URL(path,location.href).pathname)};
      });
      let release,offline=true;
      const held=new Promise(resolve=>{release=resolve});
      const roles=[];
      await page.route(/\/data-(radar|peers)-/,async route=>{
        const path=new URL(route.request().url()).pathname;
        if(path.includes("data-radar-"))return route.abort("internetdisconnected");
        const rp=reliever.paths.includes(path);
        roles.push(rp?"RP":"SP");
        if(rp&&offline){await held;return route.abort("internetdisconnected")}
        await route.continue();
      });
      const card=page.locator(".dailyGrid .fanCard").filter({hasText:"On your radar"});
      const scores=card.locator(".fanScore");
      let first;
      try{
        await page.goBack();
        await scores.first().waitFor({timeout:8000});
        assert.deepEqual(roles.slice().sort(),["RP","SP"]);
        first=await scores.innerText();
        assert(await card.getByRole("link",{name:player.name,exact:true}).isVisible());
      }finally{release()}
      const retry=card.getByRole("button",{name:"Retry"});
      await retry.waitFor();
      offline=false;
      await retry.focus();
      await page.keyboard.press("Enter");
      await scores.nth(1).waitFor();
      assert((await scores.allTextContents()).includes(first));
      assert.deepEqual(roles.sort(),["RP","RP","SP"]);
      assert(await card.getByRole("link",{name:reliever.name,exact:true}).evaluate(el=>el===document.activeElement));
      assert.equal(await card.locator(".radarStatus").count(),0);
      await page.close();
      console.log("Partial role recovery passed");
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
