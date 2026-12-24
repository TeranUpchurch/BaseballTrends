"use strict";
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
(async()=>{
  const browser=await launch();
  try{
    const errors=[];
    for(const [width,height] of [[430,932],[320,568],[844,390],[390,844],[768,1024]]){
      const page=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:"no-preference"});
      page.on("pageerror",err=>errors.push(err.message));
      page.setDefaultTimeout(6000);
      await page.goto(base+"#market");
      await page.waitForSelector("body.ready #list .line");
      const line=page.locator("#list .line").first();
      const back=page.locator("#backToList");
      const visible=el=>{
        const r=el.getBoundingClientRect();
        return r.top>=Math.max(0,document.querySelector("header").getBoundingClientRect().bottom)-1&&
          r.bottom<=innerHeight+1&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      };
      const expected=await page.evaluate(()=>lastRows[0].player.name);
      await page.locator("#quickResults").tap();
      // Capture the first tappable frame. A locator tap would wait for
      // stability and miss the interaction with an unfinished smooth scroll.
      const point=await page.evaluate(async()=>{
        const row=document.querySelector("#list .line");
        for(let i=0;i<90;i++){
          await new Promise(requestAnimationFrame);
          const r=row.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
          if(r.bottom<innerHeight&&row.contains(document.elementFromPoint(x,y)))return [x,y];
        }
        throw Error("First result never reached the viewport");
      });
      assert(await page.locator("#boardTitle").evaluate(visible),width+" board heading");
      await page.touchscreen.tap(...point);
      await page.waitForSelector("#detailTabs button");
      // The first frame can be correct before residual scrolling takes over.
      await page.evaluate(async()=>{
        const start=performance.now();
        while(performance.now()-start<650)await new Promise(requestAnimationFrame);
      });
      assert.equal(await page.locator("#name").innerText(),expected);
      assert(await back.evaluate(visible),width+" return button obscured");
      assert(await page.locator("#name").evaluate(visible),width+" player heading obscured");
      await back.tap();
      await page.waitForFunction(()=>document.activeElement.matches("#list .line"));
      assert(await line.evaluate(visible),width+" row obscured after return");
      assert(await line.evaluate(el=>document.activeElement===el&&el.getAttribute("aria-pressed")==="true"));
      console.log(width,height,"first-frame tap and return passed");
      await page.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
