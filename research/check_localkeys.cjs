"use strict";
const launch=require("./qa_browser.cjs");
const assert=require("node:assert/strict");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
(async()=>{
  const browser=await launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    const focused=el=>el.evaluate(e=>e===document.activeElement);
    for(const route of ["watch","trade","transform/694973","growth/592450","parks/592450"]){
      await page.goto(base+"#"+route);
      await page.waitForFunction(section=>document.body.dataset.section===section,route.split("/")[0]);
      if(route==="trade"){
        await page.getByLabel("Team 1",{exact:true}).selectOption("111");
        await page.getByLabel("Team 2",{exact:true}).selectOption("136");
      }
      const input=page.locator("#fanDesk input[type=search]").last();
      const buttons=page.locator(".fanHits button");
      const feedback=page.locator(".searchFeedback[role=status]").last();
      await input.fill("zzz-no-match");
      assert((await feedback.textContent()).length>0);
      await input.press("ArrowDown");
      assert(await focused(input));
      await input.fill("a");
      await buttons.nth(1).waitFor();
      assert.equal(parseInt(await feedback.textContent()),await buttons.count());
      await input.press("ArrowUp");
      assert(await focused(buttons.last()));
      await page.keyboard.press("Home");
      assert(await focused(buttons.first()));
      await page.keyboard.press("End");
      assert(await focused(buttons.last()));
      await page.keyboard.press("Escape");
      assert(await focused(input));
      assert.equal(await input.inputValue(),"");
      assert.equal(await buttons.count(),0);
      assert.equal(await feedback.textContent(),"");
      await input.fill("a");
      await input.press("ArrowDown");
      assert(await focused(buttons.first()));
      await page.keyboard.press("ArrowDown");
      assert(await focused(buttons.nth(1)));
      const name=(await buttons.nth(1).textContent()).split(" · ")[0];
      await page.keyboard.press("Enter");
      if(route==="watch"||route==="trade"){
        assert(await focused(input),"Search focus lost on "+route);
        await page.locator("#fanDesk .fanRow").filter({hasText:name}).first().waitFor();
      }else{
        await page.locator(".labPlayer").filter({hasText:name}).waitFor();
      }
      console.log(route,"empty, keyboard result selection and Escape passed");
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
