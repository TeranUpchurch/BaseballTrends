"use strict";
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
(async()=>{
  const browser=await launch();
  try{
    for(const width of [390,1280]){
      const page=await browser.newPage({viewport:{width,height:844},reducedMotion:"reduce"});
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      const focused=async (locator,step)=>assert(await locator.evaluate(el=>el===document.activeElement),step);
      await page.goto(base+"#home/136");
      await page.waitForSelector("body.ready .dailyBrief");
      const tools=page.locator(".teamTools");
      await tools.locator("summary").press("Enter");
      await page.getByText("+ Follow team",{exact:true}).press("Enter");
      await focused(page.getByRole("button",{name:/^Following/}),"follow club");
      assert(await tools.evaluate(el=>el.open));
      const target=page.locator('.dailyGrid .fanRow button[aria-label^="Save "]').first();
      const label=await target.getAttribute("aria-label");
      await target.press("Enter");
      const remove=page.getByRole("button",{name:"Unsave "+label.slice(5),exact:true}).last();
      await focused(remove,"save target");
      await page.keyboard.press("Space");
      await focused(target,"unsave target");
      await page.goto(base+"#watch");
      const name=page.getByPlaceholder("New list name");
      await name.fill("Targets");
      await name.press("Enter");
      const search=page.locator("#watchSearch");
      await focused(search,"start adding players");
      await search.fill("Judge");
      await page.locator(".fanHits button").first().press("Enter");
      await focused(search,"add player");
      await page.locator(".fanRow button[aria-label^=Remove]").first().press("Enter");
      await focused(search,"remove final player");
      page.once("dialog",d=>d.accept());
      await page.getByText("Delete list",{exact:true}).press("Enter");
      await focused(page.getByLabel("Watchlist",{exact:true}),"return to shortlist");
      if(width===390){
        await page.setViewportSize({width:320,height:568});
        await page.emulateMedia({reducedMotion:"no-preference"});
        for(const route of ["home/136","watch","market"]){
          await page.goto(base+"#"+route);
          await page.waitForFunction(v=>document.body.dataset.section===v,route.split("/")[0]);
          await page.locator(".brand").first().focus();
          for(let i=0;i<80;i++){
            await page.keyboard.press(i<40?"Tab":"Shift+Tab");
            const hidden=await page.evaluate(async()=>{
              const deadline=performance.now()+350;
              while(true){
                await new Promise(requestAnimationFrame);
                const el=document.activeElement,r=el.getBoundingClientRect();
                if(el===document.body)return;
                const top=document.querySelector("header").getBoundingClientRect().bottom;
                if(r.height>innerHeight-top-12&&r.top<innerHeight-44&&r.bottom>top+44)return;
                const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
                if(el.contains(hit))return;
                if(performance.now()>deadline)return [el.id||el.getAttribute("aria-label")||el.innerText.slice(0,30),r.y,hit?.tagName];
              }
            });
            assert(!hidden,JSON.stringify({route,i,hidden}));
          }
        }
      }
      assert.deepEqual(errors,[]);
      console.log(width,"keyboard follow, save, unsave, create, add, remove and delete passed");
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
