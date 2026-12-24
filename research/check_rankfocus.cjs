"use strict";
// A focused row must remain reachable inside its own scroll container and
// below the sticky header. Let the browser finish its native focus scroll.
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
  for(const route of ["transform/694973","growth/592450","parks/592450"]){
   await page.goto(base+"#"+route);
   const rows=page.locator(".labRank");
   await page.waitForFunction(view=>document.body.dataset.section===view&&document.querySelectorAll(".labRank").length===30,route.split("/")[0]);
   for(const [width,height] of [[320,568],[844,390],[1366,768],[390,844]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>document.activeElement.blur());
    await rows.first().focus();
    const missed=[];
    for(let step=0;step<59;step++){
     const i=step<30?step:58-step;
     if(step)await page.keyboard.press(step<30?"Tab":"Shift+Tab");
     const info=await rows.nth(i).evaluate(async el=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      const top=document.elementFromPoint(x,y);
      if(el===document.activeElement&&el.contains(top)&&el.scrollWidth<=el.clientWidth+1)return null;
      return [el===document.activeElement,Math.round(y),top?.tagName,top?.closest("header")?"header":top?.className,el.scrollWidth-el.clientWidth];
     });
     if(info)missed.push([i,info]);
    }
    assert.deepEqual(missed,[],route+" "+width+"px missed "+JSON.stringify(missed.slice(0,2)));
    console.log(route,width,"all 30 rankings visible in both directions");
   }
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
