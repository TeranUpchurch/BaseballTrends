"use strict";
// Exercise the rendered site with emulated touch, including short landscape screens.
const launch=require("./qa_browser.cjs");
const path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict");
(async()=>{
  const browser=await launch();
  try{
    const base=process.env.BT_TEST_BASE||"http://127.0.0.1:53328/";
    const output=path.resolve(__dirname,"../data/qa/layouts",browser.browserType().name());
    fs.mkdirSync(output,{recursive:true});
    const page=await browser.newPage({hasTouch:true,reducedMotion:"reduce",viewport:{width:320,height:568}});
    page.setDefaultTimeout(18000);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("response",r=>{if(r.status()>=400)errors.push([r.url(),r.status()])});
    let captures=0;
    const record=async name=>{
      captures++;
      await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:path.join(output,name+".png"),animations:"disabled"});
      const bad=await page.evaluate(()=>{
        const issues=[];
        if(document.documentElement.scrollWidth>innerWidth+1)issues.push("document overflow");
        for(const el of document.querySelectorAll("header button,header input,#mobileView,.startClub,.leagueBrief select,.briefTabs button,.leagueStories .briefStory,dialog[open] input")){
          const r=el.getBoundingClientRect();
          if(!r.width||!r.height||r.bottom<0||r.top>innerHeight)continue;
          if(r.left< -1||r.right>innerWidth+1)issues.push((el.id||el.className)+" outside viewport");
          if(el.tagName==="BUTTON"&&el.scrollWidth>el.clientWidth+2)issues.push(el.textContent.slice(0,35)+" clipped");
        }
        return issues;
      });
      if(bad.length)errors.push([name,...bad]);
    };
    for(const [width,height,colorScheme] of [[320,568,"dark"],[844,390,"light"],[768,1024,"dark"],[1440,900,"light"]]){
      await page.setViewportSize({width,height});
      await page.emulateMedia({colorScheme});
      await page.goto(base+"#home/136");
      await page.waitForSelector(".startClub");
      await page.locator(".startClub").tap();
      await page.evaluate(()=>scrollTo(0,0));
      await record("team-"+width);
      assert(await page.locator("#title").evaluate(el=>el.clientHeight<parseFloat(getComputedStyle(el).lineHeight)*1.5),"Wrapped dashboard heading at "+width);
      await page.goto(base+"#home/league");
      await page.waitForSelector(".leagueBrief");
      await page.locator(".leagueBrief [data-tab=fits]").tap();
      await page.waitForSelector(".leagueStories .briefStory");
      await page.evaluate(()=>scrollTo(0,0));
      await record("league-"+width);
      const search=page.locator("#search");
      await search.tap();await search.fill("Max Muncy");
      await page.waitForSelector("#suggest button");
      await record("search-"+width);
      const target=page.locator("#suggest button").filter({hasText:"Athletics"});
      await target.tap();
      await page.waitForURL("**/#player/691777%2FHitter");
      await record("profile-"+width);
      await page.goto(base+"#finder");
      await page.locator("#addRule").tap();
      await page.waitForSelector("dialog[open]");
      await record("finder-"+width);
      await page.locator("dialog[open] .pickerClose").tap();
      await page.waitForSelector("dialog[open]",{state:"hidden"});
      console.log(width,height,colorScheme,"touch checks");
    }
    assert.deepEqual(errors,[]);
    console.log(captures,"layout captures passed",browser.browserType().name());
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
