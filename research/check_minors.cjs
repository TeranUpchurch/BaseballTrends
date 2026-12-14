"use strict";
// Browser test of the actual hashed public export, including on-demand history.
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53325/";
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const p=await browser.newPage();
    const errors=[],requests=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("request",r=>{if(r.url().includes("data-minors-"))requests.push(r.url());});
    p.setDefaultTimeout(15000);
    await p.goto(url+"#roster/111");
    await p.waitForSelector("#list .line");
    for(const [width,league] of [[1280,"DSL"],[360,"FCL"]]){
      await p.setViewportSize({width,height:820});
      await p.locator("#levelTabs").getByRole("button",{name:league,exact:true}).click();
      assert(await p.evaluate(l=>lastRows.length>0&&lastRows.every(r=>r.player.rookieLeague===l),league));
      await p.locator("#list .line").first().click();
      if(width===1280)assert.equal(requests.length,0);
      await p.locator("summary").filter({hasText:"Minor league seasons"}).first().click();
      const body=p.locator(".minorLines").first();
      await body.locator("h3").first().waitFor();
      assert((await body.innerText()).includes(league));
      await body.locator("summary").filter({hasText:"All recorded stats"}).first().click();
      await body.locator("summary").filter({hasText:/[0-9] G$/}).first().click();
      assert((await body.innerText()).includes("Assists"));
      assert(await body.locator("details[open] dt").count()>15);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    assert(requests.length>=1&&requests.length<=2);
    assert.deepEqual(errors,[]);
    console.log("Rookie league filters, lazy history and mobile layout passed");
  }finally{await browser.close();}
})();
