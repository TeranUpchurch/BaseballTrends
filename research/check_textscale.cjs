"use strict";
// Emulate changes to the root text size on narrow screens. Device-level
// scaling still needs its own check on mobile hardware.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
(async()=>{
  const browser=await launch();
  try{
    const page=await browser.newPage({viewport:{width:320,height:568},reducedMotion:"reduce"});
    const issues=[];
    page.on("pageerror",e=>issues.push(e.message));
    await page.goto(base+"#market");
    await page.waitForSelector("body.ready");
    const routes=await page.evaluate(()=>Object.keys(labels));
    assert(routes.length>=23);
    for(const v of routes){
      const part=["strategy","needs","control","home","deadline","roster"].includes(v)?"/111":
        v==="player"?"/592450%2FHitter":v==="growth"?"/592450":"";
      await page.goto(base+"#"+v+part);
      await page.waitForFunction(view=>document.body.dataset.section===view, v);
      await page.evaluate(()=>{
        const filters=document.querySelector("details.filters");
        if(filters?.getClientRects().length)filters.open=true;
      });
      for(const width of [320,390]){
        await page.setViewportSize({width,height:width===320?568:844});
        const failures=await page.evaluate(async()=>{
          const failures=[];
          for(const scale of [100,125,150,200]){
            document.documentElement.style.setProperty("font-size",scale+"%","important");
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            if(document.documentElement.scrollWidth>innerWidth+1)failures.push([scale,"page",document.documentElement.scrollWidth-innerWidth]);
            for(const el of document.querySelectorAll("main select,main input:not([type=checkbox],[type=radio],[type=range],[type=hidden])")){
              if(!el.clientHeight||el.closest("details:not([open])"))continue;
              const style=getComputedStyle(el);
              const room=el.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
              if(room<parseFloat(style.fontSize)*1.1)failures.push([scale,"clipped input",el.id||el.className,room]);
            }
            for(const el of document.querySelectorAll(".brand,button,.labRank,.line,.needRail")){
              if(!el.getClientRects().length||el.closest("details:not([open])"))continue;
              if(el.matches(".needRail")&&el.clientWidth<10)failures.push([scale,"collapsed need bar"]);
              if(el.scrollWidth>el.clientWidth+3&&getComputedStyle(el).overflowX==="visible"){
                failures.push([scale,el.id||el.className||el.innerText.slice(0,20),el.scrollWidth-el.clientWidth]);
              }
            }
          }
          document.documentElement.style.removeProperty("font-size");
          return failures;
        });
        if(failures.length)issues.push([v,width,failures.slice(0,4)]);
      }
    }
    assert(!issues.length,JSON.stringify(issues));
    console.log(routes.length,"routes at 320 and 390 pixels and four text sizes passed");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
