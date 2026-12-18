"use strict";
// Local diagnostic. Fresh, isolated browser contexts, no tracking code in the site.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const {createHash}=require("node:crypto");
const base=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":process.env.BT_TEST_BASE;
assert(base,"Use --live or run via qa_site.py");
async function trial(browser){
  const page=await browser.newPage({viewport:{width:1366,height:850}});
  try{
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+new URL(r.url()).pathname)});
    await page.addInitScript(()=>{
      const observer=new MutationObserver(()=>{
        const row=document.querySelector("body.ready #list .line");
        if(!row?.getClientRects().length)return;
        observer.disconnect();
        requestAnimationFrame(()=>requestAnimationFrame(()=>performance.mark("market-ready")));
      });
      observer.observe(document,{subtree:true,attributes:true,childList:true});
    });
    const results=[];
    for(const mode of ["fresh","reload"]){
      if(mode==="fresh")await page.goto(base+"#market");
      else await page.reload();
      await page.waitForFunction(()=>performance.getEntriesByName("market-ready").length);
      const sample=await page.evaluate(()=>{
        const resources=performance.getEntriesByType("resource").filter(r=>{
          const url=new URL(r.name);
          return url.origin===location.origin&&/^\/data-.*\.js$/.test(url.pathname);
        });
        const total=key=>resources.reduce((n,r)=>n+r[key],0);
        return {ms:Math.round(performance.getEntriesByName("market-ready")[0].startTime),
          scripts:resources.length,encoded:total("encodedBodySize"),transfer:total("transferSize"),
          decoded:total("decodedBodySize"),date:snapshot.dates.at(-1)};
      });
      // Local HTTP 304 responses can report zero body bytes on reload.
      assert(sample.scripts>0&&(mode==="reload"||sample.decoded>0));
      assert.deepEqual(errors,[]);
      // Compare full precision, including ordered rows, coverage, and per-metric gaps.
      // Compute outside the measured window and print only a digest.
      const rows=await page.evaluate(()=>JSON.stringify(lastRows.map(r=>[
        profileKey(r.player),r.org,r.score,r.columns?.map(c=>c.key),r.average,r.gaps,r.counts
      ])));
      assert.notEqual(rows,"[]");
      sample.digest=createHash("sha256").update(rows).digest("hex").slice(0,20);
      results.push(sample);
      console.log(mode,JSON.stringify(sample));
    }
    return results;
  }finally{await page.close()}
}
(async()=>{
  const browser=await launch();
  try{
    const runs=[];
    for(let i=0;i<3;i++)runs.push(await trial(browser));
    assert.equal(new Set(runs.flat().map(r=>[r.date,r.scripts,r.digest].join("/"))).size,1,"Inconsistent payload");
    assert.equal(new Set(runs.map(([fresh])=>fresh.decoded)).size,1,"Different fresh body sizes");
    for(const [i,label] of ["fresh","reload"].entries()){
      const median=key=>runs.map(run=>run[i][key]).sort((a,b)=>a-b)[1];
      console.log(label,"medians",median("ms"),"ms",median("encoded"),"encoded bytes",median("transfer"),"transfer bytes");
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
