"use strict";
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const base=process.env.BT_TEST_BASE||"http://127.0.0.1:53325/";
    const source=await browser.newPage({viewport:{width:390,height:820}});
    const fresh=await browser.newPage({viewport:{width:320,height:780},colorScheme:"dark"});
    const errors=[];
    for(const p of [source,fresh]){
      p.setDefaultTimeout(15000);
      p.on("pageerror",e=>errors.push(e.message));
    }
    await source.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:undefined}));
    await source.goto(base+"?private=do-not-copy#compare");
    for(const [slot,name] of [["A","Aaron Judge"],["B","Juan Soto"]]){
      await source.locator("#pick"+slot).fill(name);
      await source.locator("#slot"+slot+" .pickResults button").first().click();
    }
    await source.selectOption("#pairClub","111");
    await source.evaluate(()=>localStorage.setItem("private","watchlist-secret"));
    const fields=p=>p.evaluate(()=>({
      players:pair.map(profileKey),club:$("pairClub").value,scope:$("scope").value,
      basis:$("basis").value,window:$("window").value,preset,day:snapshot.dates[dateIndex],
      results:[...document.querySelectorAll(".duelCards article>strong")].map(n=>n.textContent),
      profile:metricGroups(role),weights:adjustments
    }));
    async function roundtrip(){
      await source.getByText("Copy comparison link",{exact:true}).click();
      const url=await source.getByLabel("Comparison link",{exact:true}).inputValue();
      assert(!url.includes("watchlist-secret")&&!url.includes("do-not-copy")&&!url.includes("Judge"));
      await fresh.goto(url);
      await fresh.waitForSelector(".duelCards");
      assert.deepEqual(await fields(fresh),await fields(source));
      assert(await fresh.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      return url;
    }
    const url=await roundtrip();
    await source.locator("#rankOptions").click();
    await source.selectOption("#basis","acquisitions");
    await source.evaluate(()=>{
      selectedGroups=[{key:"season",weight:3},{key:"decisions",weight:2}];
      setPreset("blend");
      adjustments={"season:0":5,"decisions:0":8};controls();render();
    });
    await roundtrip();
    await source.evaluate(()=>{custom="bio:height";setPreset("custom")});
    await roundtrip();
    const file=source.waitForEvent("download");
    await source.getByText("Download card",{exact:true}).click();
    const svg=await fs.readFile(await (await file).path(),"utf8");
    assert(!svg.includes("watchlist-secret")&&!svg.includes("do-not-copy"));
    const card=await source.evaluate(text=>{
      const doc=new DOMParser().parseFromString(text,"image/svg+xml");
      return [doc.querySelector("title")?.textContent,doc.querySelector("a")?.getAttribute("href"),
        doc.querySelectorAll("script,parsererror").length];
    },svg);
    assert.match(card[0],/Aaron Judge.*Juan Soto/);
    assert.match(card[1],/#compare\/v1\?/);
    assert.equal(card[2],0);
    for(const bad of [url.replace(/day=[^&]+/,"day=1900-01-01"),url.replace("592450","999999999"),
      url.replace("profile=season","profile=constructor"),url+"&w=season%3A0~99"]){
      await fresh.goto(bad);
      await fresh.locator("#pairBoard [role=alert]").waitFor();
      assert(fresh.url().endsWith("#compare"));
    }
    assert.deepEqual(errors,[]);
    console.log("Comparison round trips, settings, SVG, malformed links, narrow view and privacy passed.");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
