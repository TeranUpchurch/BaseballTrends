"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const launch=require("./qa_browser.cjs");

(async()=>{
 const browser=await launch(),errors=[];
 try{
  async function clean(url,width){
   const p=await browser.newPage({viewport:{width,height:850},reducedMotion:"reduce"});
   p.on("pageerror",e=>errors.push(e.message));
   p.setDefaultTimeout(18000);
   await p.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:undefined}));
   await p.goto(url);
   await p.waitForSelector("body.ready");
   return p;
  }
  const source=await clean(process.env.BT_TEST_BASE+"#compare",1366);
  await source.evaluate(()=>localStorage.setItem("bt.private","PRIVATE_TEST_MARKER"));
  for(const [slot,name] of [["A","Seiya Suzuki"],["B","Aaron Judge"]]){
   await source.fill("#pick"+slot,name);
   await source.locator("#slot"+slot+" .pickResults button").first().click();
  }
  await source.selectOption("#rosterDate","0");
  await source.selectOption("#pairClub","112");
  await source.selectOption("#profileChoice","season");
  const weight=source.locator("#metricWeights input").first();
  if(!await weight.isVisible())await source.click("#advancedButton");
  await weight.fill("7");
  await weight.press("Tab");
  const state=p=>p.evaluate(()=>({names:pair.map(profileKey),roster:$("rosterDate").value,club:$("pairClub").value,
    weights:adjustments,profile:preset,scores:[...document.querySelectorAll(".duelCards strong")].map(x=>x.innerText)}));
  const expected=await state(source);
  assert.equal(expected.weights["season:0"],7);
  assert.equal(expected.scores.length,2);
  await source.getByRole("button",{name:"Copy comparison link"}).click();
  const url=await source.getByLabel("Comparison link",{exact:true}).inputValue();
  assert(!url.includes("PRIVATE_TEST_MARKER"));
  assert.equal(new URL(url).search,"");
  const download=source.waitForEvent("download");
  await source.getByRole("button",{name:"Download card"}).click();
  const svg=await fs.readFile(await (await download).path(),"utf8");
  assert(!svg.includes("PRIVATE_TEST_MARKER"));
  assert(svg.includes(url.replaceAll("&","&amp;")));
  const recipient=await clean(url,320);
  await recipient.waitForSelector("#pairBoard .duelCards");
  assert.deepEqual(await state(recipient),expected);
  assert.equal(recipient.url(),url);
  assert(await recipient.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await recipient.selectOption("#pairClub","111");
  assert(recipient.url().endsWith("#compare"),"Edited comparison still advertises old URL");
  await recipient.getByRole("button",{name:"Copy comparison link"}).click();
  const edited=await recipient.getByLabel("Comparison link",{exact:true}).inputValue();
  assert(edited.includes("club=111"));
  await source.click("#mix");
  const mix=source.locator("#blendRows input");
  assert(await mix.count()>=2);
  await mix.first().fill("4");
  await mix.first().press("Tab");
  await source.getByRole("button",{name:"Copy comparison link"}).click();
  const mixed=await source.getByLabel("Comparison link",{exact:true}).inputValue();
  await recipient.goto(mixed);
  await recipient.waitForFunction(()=>preset==="blend");
  assert.deepEqual(await state(recipient),await state(source));
  assert.equal(await recipient.evaluate(()=>selectedGroups[0].weight),4);
  assert.equal(recipient.url(),mixed);
  const custom=new URL(url),options=new URLSearchParams(custom.hash.split("?")[1]);
  options.set("profile","custom");
  options.delete("w");
  options.set("stat","bio:height");
  custom.hash="compare/v1?"+options;
  await recipient.goto(custom.href);
  await recipient.waitForFunction(()=>preset==="custom"&&custom==="bio:height");
  assert.equal(recipient.url(),custom.href);
  assert.equal(await recipient.locator(".duelCards strong").count(),2);
  await recipient.getByRole("button",{name:"Change Aaron Judge"}).click();
  assert(recipient.url().endsWith("#compare"));
  for(const [key,value] of [["day","1900-01-01"],["w","season:0~99"],["a","999999999/Hitter"]]){
    const bad=new URL(url),query=new URLSearchParams(bad.hash.split("?")[1]);
    query.set(key,value);
    bad.hash="compare/v1?"+query;
    await recipient.goto(bad.href);
    await recipient.waitForURL("**/#compare");
    await recipient.waitForSelector("#pairBoard [role=alert]");
    assert.equal(await recipient.locator(".duelCards").count(),0);
  }
  assert.deepEqual(errors,[]);
  console.log("Weighted comparison, SVG, clean recipient and unavailable date passed");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});