"use strict";
// Evaluate both paths on identical exports. Dispatch row clicks without scrolling
// the report into view before measurement, which would start an automatic fetch.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const live=process.argv.includes("--live");
const smoke=live||process.env.BT_REPORT_SMOKE==="1";
const base=live?"https://baseballtrends.pages.dev/":process.env.BT_TEST_BASE;
if(!live)assert.equal(new URL(base).hostname,"127.0.0.1");
const median=items=>{
  const values=items.slice().sort((a,b)=>a-b),half=values.length/2;
  return (values[Math.floor(half)]+values[Math.ceil(half)-1])/2;
};
async function trial(browser,role,full){
  assert(!live||!full,"Scorer overrides are local only");
  const page=await browser.newPage({viewport:{width:390,height:844}});
  try{
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base+"#market");
    await page.waitForSelector("body.ready #list .line");
    await page.selectOption("#pageSize","all");
    const cdp=await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:100,
      downloadThroughput:10000000/8,uploadThroughput:2000000/8});
    const result=await page.evaluate(async({role,full})=>{
      const files=()=>performance.getEntriesByType("resource").filter(f=>/\/data-(peers|report)-/.test(f.name));
      if(files().length)throw Error("Early metric download");
      const expected=full?Object.values(snapshot.peerAssets).flat():snapshot.peerAssets[role];
      const items=[...$("list").querySelectorAll(".line")].filter(el=>lastRows[el.dataset.index].player.role===role);
      if(items.length<2)throw Error("Need two "+role+" rows");
      let preview;
      const show=async el=>{
        const start=performance.now();
        el.click();
        const row=lastRows[+el.dataset.index];
        const cards=[...$("detail").querySelectorAll(".fitPreview")].map(card=>card.textContent);
        if(preview===undefined){
          if(cards.length!==(marketLeaders.get(row.player)?.preview?.length||0))
            throw Error("Missing or unexpected first-frame highlights");
          await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
          if($("name").textContent!==row.player.name||!$("detail").querySelector(".quickStats")||
             row.score!=null&&$("scoreDial").firstChild.textContent!==row.score.toFixed(1))
            throw Error("First frames did not show the correct summary");
          preview=Math.round(performance.now()-start);
        }
        while(!$("detailTabs").childElementCount&&performance.now()-start<15000)
          await new Promise(requestAnimationFrame);
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const ms=Math.round(performance.now()-start);
        if(!$("detailTabs").childElementCount||chosen!==+el.dataset.index||
            $("name").textContent!==lastRows[chosen].player.name)throw Error("Wrong selection");
        if(cards.length){
          const fullCards=[...$("detail").querySelectorAll(".fitBrief button")].map(card=>card.textContent);
          if(!cards.every((text,i)=>fullCards[i]?.startsWith(text)))throw Error("Preview changed on arrival");
        }
        return ms;
      };
      if(full){
        for(const leader of marketLeaders.values())delete leader.path;
        const original=withPeers;
        withPeers=resume=>original(resume);
      }
      const first=await show(items[0]),second=await show(items[1]);
      const requests=files();
      const allowed=new Set(expected);
      const regular=items.slice(0,2).map(el=>lastRows[el.dataset.index]).filter(row=>{
        const path=!full&&typeof reportPath==="function"&&reportPath(row);
        if(path)allowed.add(path);
        return !path||!requests.some(r=>r.name.endsWith("/"+path));
      });
      const required=expected.filter(path=>full||regular.length&&(!snapshot.hitterFG?.includes(path)||
        regular.some(row=>Object.keys(row.player.fg||{}).length)));
      const paths=requests.map(r=>r.name.split("/").pop());
      if(new Set(paths).size!==paths.length||paths.some(path=>!allowed.has(path))||!required.every(path=>paths.includes(path)))
        throw Error("Unexpected peer downloads");
      return {preview,first,second,bytes:requests.reduce((n,r)=>n+r.encodedBodySize,0),count:requests.length};
    },{role,full});
    assert.deepEqual(errors,[]);
    assert(result.bytes>0);
    return result;
  }finally{await page.close()}
}
(async()=>{
  const browser=await launch();
  try{
    for(const role of ["Hitter","Starter","Reliever"]){
      const pairs=[];
      for(let i=0;i<(smoke?3:6);i++){
        const pair={};
        for(const full of smoke?[false]:i%2?[true,false]:[false,true])pair[full?"all":"role"]=await trial(browser,role,full);
        pairs.push(pair);
        console.log(role,i+1,pair.all?.first??"-",pair.role.preview,pair.role.first,pair.role.second);
      }
      const summary=key=>Object.fromEntries(["preview","first","second","bytes","count"].map(k=>[k,median(pairs.map(p=>p[key][k]))]));
      if(smoke){
        console.log("MEDIAN",role,JSON.stringify(summary("role")));
        continue;
      }
      console.log("MEDIAN",role,JSON.stringify({all:summary("all"),role:summary("role"),
        pairedMs:median(pairs.map(p=>p.all.first-p.role.first)),faster:pairs.filter(p=>p.role.first<p.all.first).length}));
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
