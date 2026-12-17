"use strict";
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
(async()=>{
  const base=process.env.BT_TEST_BASE||"http://127.0.0.1:53325/";
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const p=await browser.newPage({javaScriptEnabled:false});
    const urls=(await (await p.request.get(base+"sitemap.xml")).text()).match(/(?<=<loc>)[^<]+/g);
    assert.equal(urls.length,new Set(urls).size);
    assert.equal(urls.filter(u=>u.includes("/team-")).length,30);
    let bytes=0;
    for(const [i,url] of urls.slice(1).entries()){
      await p.setViewportSize({width:[320,390,768,1366][i%4],height:780});
      await p.emulateMedia({colorScheme:i%2?"light":"dark"});
      const path=new URL(url).pathname.slice(1);
      const res=await p.goto(base+path+".html");
      assert.equal(res.status(),200);
      bytes+=(await res.body()).length;
      assert.equal(await p.locator("link[rel=canonical]").getAttribute("href"),url);
      assert.equal(await p.locator("h1").count(),1);
      assert.equal(await p.locator("script").count(),0);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),url);
      await p.keyboard.press("Tab");
      assert.equal(await p.locator(":focus").getAttribute("href"),"/#market");
      const links=await p.locator("a").evaluateAll(items=>items.map(a=>a.getAttribute("href")));
      for(const href of links){
        assert(href.startsWith("/#")||urls.includes(new URL(href,url).href),href);
      }
    }
    console.log(urls.length-1,"script-free pages passed, HTML bytes",bytes);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
