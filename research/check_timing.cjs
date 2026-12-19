"use strict";
// Local diagnostic. Fresh, isolated browser contexts, no tracking code in the site.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const {createHash}=require("node:crypto");
const base=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":process.env.BT_TEST_BASE;
assert(base,"Use --live or run via qa_site.py");
const profile=process.env.BT_LOCAL_PROFILE==="1";
const constrained=process.argv.includes("--constrained")||profile;
if(constrained){
  if(profile)assert.equal(new URL(base).hostname,"127.0.0.1");
  else assert(process.argv.includes("--live")&&!process.env.BT_RANK_REFERENCE,"Use --live for compressed data");
  console.log("Chrome simulation: 390x844, 4x CPU, 10 Mbps down, 2 Mbps up, 100 ms latency");
}
function median(values){
  const ordered=values.slice().sort((a,b)=>a-b);
  const half=ordered.length/2;
  return (ordered[Math.ceil(half)-1]+ordered[Math.floor(half)])/2;
}
async function trial(browser,url=base,rate=1){
  const viewport=constrained?{width:390,height:844}:{width:1366,height:850};
  const page=await browser.newPage({viewport});
  try{
    if(rate>1||constrained){
      const session=await page.context().newCDPSession(page);
      await session.send("Emulation.setCPUThrottlingRate",{rate:constrained?4:rate});
      if(constrained){
        page.setDefaultTimeout(60000);
        await session.send("Network.enable");
        await session.send("Network.emulateNetworkConditions",{
          offline:false,latency:100,downloadThroughput:10000000/8,uploadThroughput:2000000/8
        });
      }
    }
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
      if(mode==="fresh")await page.goto(url+"#market");
      else await page.reload();
      await page.waitForFunction(()=>performance.getEntriesByName("market-ready").length);
      const sample=await page.evaluate(()=>{
        const urls=performance.getEntriesByType("resource").map(r=>new URL(r.name).pathname);
        for(const name of ["metrics.js","wide.js"]){
          if(!urls.includes(new URL(name,location.href).pathname))throw Error("Unexpected script path for "+name);
        }
        const resources=performance.getEntriesByType("resource").filter(r=>{
          const url=new URL(r.name);
          return url.origin===location.origin&&/^\/(?:reference\/)?data-.*\.js$/.test(url.pathname);
        });
        const total=key=>resources.reduce((n,r)=>n+r[key],0);
        const lastData=Math.round(Math.max(...resources.map(r=>r.responseEnd)));
        return {lastData,ms:Math.round(performance.getEntriesByName("market-ready")[0].startTime),
          scripts:resources.length,encoded:total("encodedBodySize"),transfer:total("transferSize"),
          decoded:total("decodedBodySize"),date:snapshot.dates.at(-1)};
      });
      // Local HTTP 304 responses can report zero body bytes on reload.
      assert(sample.scripts>0&&(mode==="reload"||sample.decoded>0));
      assert.deepEqual(errors,[]);
      // Compare full precision, including ordered rows, coverage, and per-metric gaps.
      // Compute outside the measured window and print only a digest.
      if(await page.evaluate(()=>Boolean(snapshot.peerAssets))){
        assert.equal(await page.evaluate(()=>performance.getEntriesByType("resource")
          .filter(r=>r.name.includes("data-peers-")).length),0);
        const cost=await page.evaluate(async()=>{
          const start=performance.now();
          await loadPeers();
          const files=performance.getEntriesByType("resource").filter(r=>r.name.includes("data-peers-"));
          return {ms:Math.round(performance.now()-start),bytes:files.reduce((s,r)=>s+r.encodedBodySize,0)};
        });
        console.log("Peer loading after list",cost);
      }
      const rows=await page.evaluate(()=>JSON.stringify(lastRows.map(r=>{
        if(!r.expand)return r;
        const detail=r.expand();
        if(detail?.score!==r.score||detail.org!==r.org)throw Error("Inconsistent expanded leader");
        return detail;
      }).map(r=>[
        profileKey(r.player),r.org,r.score,r.columns?.map(c=>c.key),r.average,r.gaps,r.counts
      ])));
      assert.notEqual(rows,"[]");
      sample.digest=createHash("sha256").update(rows).digest("hex").slice(0,20);
      sample.leaders=await page.evaluate(()=>lastRows.filter(r=>r.expand).length);
      if(profile)sample.phases=await page.evaluate(()=>{
        const mark=name=>performance.getEntriesByName(name)[0].startTime;
        const gap=(end,start)=>Math.round(mark(end)-mark(start));
        return {unpack:Math.round(window.unpackTime),setup:gap("route","loaded"),
          controls:gap("score","route"),scoring:gap("ranked","score"),
          render:gap("ready","ranked"),layout:gap("market-ready","ready")};
      });
      results.push(sample);
      console.log(mode,JSON.stringify(sample));
    }
    return results;
  }finally{await page.close()}
}
(async()=>{
  const browser=await launch();
  try{
    const reference=process.env.BT_RANK_REFERENCE;
    if(reference){
      assert.equal(new URL(reference).hostname,"127.0.0.1");
      assert.equal(new URL(reference).origin,new URL(base).origin);
      const rate=Number(process.env.BT_CPU_RATE||1);
      assert([1,4].includes(rate));
      const pairs=[];
      for(let i=0;i<6;i++){
        const pair={};
        for(const url of i%2?[base,reference]:[reference,base]){
          const label=url===base?"candidate":"baseline";
          console.log(label,"pair",i+1);
          pair[label]=await trial(browser,url,rate);
        }
        pairs.push(pair);
      }
      const loads=pairs.flatMap(pair=>[...pair.baseline,...pair.candidate]);
      for(const pair of pairs){
        assert(pair.baseline.every(r=>r.leaders===0),"Baseline unexpectedly used cached scores");
        if(process.env.BT_COMPARE_LEADERS==="1"){
          assert(pair.candidate.every(r=>r.leaders>0),"No eligible cached scores");
        }
      }
      assert.equal(new Set(loads.map(r=>[r.date,r.scripts,r.digest].join("/"))).size,1,"Different rankings");
      assert.equal(new Set(pairs.flatMap(pair=>[pair.baseline[0].decoded,pair.candidate[0].decoded])).size,1);
      for(const [i,mode] of ["fresh","reload"].entries()){
        const before=pairs.map(p=>p.baseline[i].ms),after=pairs.map(p=>p.candidate[i].ms);
        const savings=before.map((ms,j)=>ms-after[j]);
        console.log(mode,{rate:profile?4:rate,before:median(before),after:median(after),
          pairedSavings:median(savings),faster:savings.filter(ms=>ms>0).length});
      }
      return;
    }
    const runs=[];
    for(let i=0;i<3;i++)runs.push(await trial(browser));
    assert.equal(new Set(runs.flat().map(r=>[r.date,r.scripts,r.digest].join("/"))).size,1,"Inconsistent payload");
    assert.equal(new Set(runs.map(([fresh])=>fresh.decoded)).size,1,"Different fresh body sizes");
    for(const [i,label] of ["fresh","reload"].entries()){
      const stat=key=>median(runs.map(run=>run[i][key]));
      console.log(label,"medians",stat("ms"),"ms",stat("lastData"),"ms to last data response",stat("encoded"),"encoded bytes",stat("transfer"),"transfer bytes");
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
