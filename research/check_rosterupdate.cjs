"use strict";
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");

(async()=>{
  const browser=await launch();
  try{
    const page=await browser.newPage({viewport:{width:320,height:568},reducedMotion:"reduce"});
    page.setDefaultTimeout(20000);
    const errors=[],dialogs=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("dialog",async dialog=>{dialogs.push(dialog.message());await dialog.dismiss();});
    await page.goto(base+"#market");
    await page.waitForSelector("body.ready");
    const timestamp=await page.evaluate(()=>snapshot.refresh.completedAt);
    let marker=timestamp,calls=0;
    await page.route("**/refresh.json",route=>{
      calls++;
      return marker?route.fulfill({json:{completedAt:marker}}):route.abort();
    });
    const probe=()=>page.evaluate(()=>checkForRefresh());
    const update=page.locator("#loadLatest");
    for(const value of [null,"invalid",timestamp]){
      marker=value;
      await probe();
      assert.equal(await update.count(),0);
    }
    marker=new Date(Date.parse(timestamp)+60000).toISOString();
    const before=calls;
    await page.evaluate(()=>Promise.all([checkForRefresh(),checkForRefresh(),checkForRefresh()]));
    assert.equal(calls-before,1);
    assert.equal(await update.count(),1);
    await probe();
    assert.equal(calls-before,1);
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:800});
      const rect=await update.boundingBox();
      assert(rect&&rect.x>=0&&rect.x+rect.width<=width&&rect.height>=40&&rect.height<=50,JSON.stringify(rect));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.goto(base+"#trade");
    await page.selectOption('[aria-label="Team 1"]',"136");
    await page.selectOption('[aria-label="Team 2"]',"111");
    for(const i of [0,1])await page.locator(".fanGrid .fanCard").nth(i).getByText("+ Add").first().click();
    await update.click();
    assert.equal(dialogs.length,1);
    assert.match(dialogs[0],/unsaved trade/i);
    assert.equal(await page.locator(".fanStats").count(),2);
    // A failed write leaves a session-only proposal. It must still warn.
    await page.evaluate(()=>{
      window.originalWrite=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw Error("quota");};
    });
    await page.getByText("Save trade",{exact:true}).click();
    await page.getByText(/Changes may only last this session/).first().waitFor();
    await update.click();
    assert.equal(dialogs.length,2);
    await page.evaluate(()=>{Storage.prototype.setItem=window.originalWrite;});
    await page.getByText("Replace saved trade",{exact:true}).click();
    await Promise.all([page.waitForEvent("load"),update.click()]);
    await page.getByText(/Load saved trade/).click();
    assert.equal(await page.locator(".fanStats").count(),2);
    assert.equal(dialogs.length,2);
    assert.deepEqual(errors,[]);
    console.log("New roster prompt, four widths, draft cancellation and saved proposal reload passed");
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
