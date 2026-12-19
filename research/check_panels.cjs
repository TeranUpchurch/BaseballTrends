"use strict";
// Disposable loopback builds only. Replay the previous explorer against exactly
// the same rows so a daily roster change cannot masquerade as a panel change.
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
const revision=process.env.BT_PANEL_REFERENCE;
if(revision)assert.match(revision,/^[a-f0-9]{7,40}$/);
const old=revision&&Object.fromEntries(["explorer","wide","metrics"].map(name=>[
  name,execFileSync("git",["show",revision+":preview/"+name+".js"])
]));
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)].toFixed(2);

async function replay(browser,source){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  try{
    let replaced=0;
    page.on("pageerror",e=>errors.push(e.message));
    if(source)await page.route(/\/(explorer|wide|metrics)\.js(\?.*)?$/,route=>{
      replaced++;
      return route.fulfill({body:source[new URL(route.request().url()).pathname.slice(1,-3)],contentType:"application/javascript"});
    });
    await page.goto(base+"#market");
    await page.waitForSelector("body.ready #list .line");
    assert.equal(replaced,source?3:0);
    await page.selectOption("#marketRegion","domestic");
    await page.selectOption("#pageSize","all");
    await page.evaluate(()=>loadPeers());
    const count=await page.locator("#list .line").count();
    assert(count>0);
    const records=[];
    for(let start=0;start<count;start+=20){
      const batch=await page.evaluate(async start=>{
        const rows=[...$("list").querySelectorAll(".line")].slice(start,start+20);
        const results=[];
        const tab=label=>[...$("detailTabs").children].find(t=>t.textContent===label);
        for(const el of rows){
          const t=performance.now();
          el.click();
          const fit=performance.now()-t;
          const row=lastRows[+el.dataset.index];
          if(chosen!==+el.dataset.index||$("name").textContent!==row.player.name||
             tab("Fit")?.getAttribute("aria-pressed")!=="true")throw Error("Wrong report");
          const parts=[$("detail").innerHTML];
          for(const slice of $("detail").querySelectorAll(".fitSlices details")){
            slice.open=true;
            slice.dispatchEvent(new Event("toggle"));
            if(!slice.querySelector("tbody tr"))throw Error("Empty metric section");
          }
          parts.push($("detail").innerHTML);
          const time=performance.now();
          tab("Stats").click();
          const stats=performance.now()-time;
          parts.push($("detail").innerHTML);
          const statsNode=$("detail").lastElementChild.firstElementChild;
          tab("Bio & pay").click();
          parts.push($("detail").innerHTML);
          tab("Stats").click();
          if(!statsNode||statsNode!==$("detail").lastElementChild.firstElementChild)
            throw Error("Rebuilt a previously opened panel");
          tab("Fit").click();
          const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(parts)));
          results.push({id:profileKey(row.player),fit,stats,digest:Array.from(new Uint8Array(digest)).join("-")});
        }
        return results;
      },start);
      records.push(...batch);
    }
    assert.equal(records.length,count);
    assert.deepEqual(errors,[]);
    console.log(source?"reference":"current",count,"reports, synchronous median ms, Fit",
      median(records.map(r=>r.fit)),"Stats",median(records.map(r=>r.stats)));
    return records.map(({id,digest})=>[id,digest]);
  }finally{await page.close()}
}
(async()=>{
  const browser=await launch();
  try{
    const current=await replay(browser);
    if(old){
      const prior=await replay(browser,old);
      assert.equal(prior.length,current.length);
      current.forEach((row,i)=>assert.deepEqual(row,prior[i],"Report changed at "+i));
      console.log("All Fit, Stats and Bio & pay panels matched",revision);
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
