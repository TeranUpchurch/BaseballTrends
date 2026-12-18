"use strict";
const launch=require("./qa_browser.cjs");
const assert=require("node:assert/strict");
(async()=>{
  const live=process.argv.includes("--live");
  const base=live?"https://baseballtrends.pages.dev/":process.env.BT_TEST_BASE||"http://127.0.0.1:53325/";
  const browser=await launch();
  try{
    const landing=await browser.newPage({javaScriptEnabled:false});
    await landing.goto(base);
    assert(!await landing.isVisible("#loading"));
    const fallback=landing.locator("#startupDirectory");
    assert(await fallback.isVisible());
    assert.equal(await fallback.getAttribute("href"),"/teams");
    await landing.close();
    const p=await browser.newPage({javaScriptEnabled:false});
    const urls=(await (await p.request.get(base+"sitemap.xml")).text()).match(/(?<=<loc>)[^<]+/g);
    assert.equal(urls[0],"https://baseballtrends.pages.dev/");
    assert(urls.every(u=>u.startsWith(urls[0])));
    assert.equal(urls.length,new Set(urls).size);
    assert.equal(urls.filter(u=>u.includes("/team-")).length,30);
    let bytes=0;
    for(const [i,url] of urls.slice(1).entries()){
      await p.setViewportSize({width:[320,390,768,1366][i%4],height:780});
      await p.emulateMedia({colorScheme:i%2?"light":"dark"});
      const path=new URL(url).pathname.slice(1);
      const target=live?url:base+path+".html";
      const res=await p.goto(target);
      assert.equal(res.status(),200,url);
      assert.equal(p.url(),target);
      assert(await p.locator("link[rel=stylesheet]").evaluate(e=>!!e.sheet),url);
      assert.equal(await p.locator("meta[property='og:url']").getAttribute("content"),url);
      bytes+=(await res.body()).length;
      assert.equal(await p.locator("link[rel=canonical]").getAttribute("href"),url);
      assert.equal(await p.locator("h1").count(),1);
      assert.equal(await p.locator("script").count(),0);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),url);
      const links=await p.locator("a").evaluateAll(items=>items.map(a=>a.getAttribute("href")));
      assert.deepEqual(links.slice(0,2),["/#market","/teams"]);
      for(const href of links.slice(0,3)){
        await p.keyboard.press("Tab");
        assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute("href")),href,url);
      }
      for(const href of links){
        assert(href.startsWith("/#")||urls.includes(new URL(href,url).href),href);
      }
    }
    console.log(urls.length-1,"script-free pages passed, HTML bytes",bytes);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
