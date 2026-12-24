"use strict";
// Mobile click latency from cold navigation and distinct same-role selections.
// Only runs on local exports. Both versions use the same snapshot and controls.
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
assert.equal(process.env.BT_TEST_BROWSER,"chrome");
const revision=process.env.BT_PANEL_REFERENCE;
if(revision)assert.match(revision,/^[a-f0-9]{7,40}$/);
const ranksOnly=process.env.BT_RANK_ONLY==="1";
const compareData=process.env.BT_COMPARE_DATA==="1";
const rates=process.env.BT_RATE_REFERENCE==="1";
const old=!rates&&revision&&Object.fromEntries([...(compareData?["data.js"]:[]),"explorer.js","wide.js","metrics.js","explorer.css","ballpark.css"].map(name=>[
  name,execFileSync("git",["show",revision+":preview/"+name])
]));
const plain=process.env.BT_PLAIN_HITTERS==="1";
const reports=process.env.BT_REPORT_PAIR==="1";
const warm=process.env.BT_WARM_PAIR==="1";
if(reports)assert(!plain&&!old&&!rates);
const opening=process.env.BT_OPENING_PAIR==="1";
const settled=opening&&process.env.BT_READY_BOARD==="1";
if(opening)assert(!plain&&!old&&!rates&&!reports);
const paired=plain||old||rates||reports||opening;
const rounds=Number(process.env.BT_SWITCH_ROUNDS||3);
assert(Number.isInteger(rounds)&&rounds>0&&rounds<=100);
const slow=process.env.BT_SLOW==="1";
const readMs=Number(process.env.BT_READ_MS||0);
assert(Number.isInteger(readMs)&&readMs>=0&&readMs<=5000);
// First-page tests need two different players. The current default MLB
// list has only one ranked starter, so that role uses the expanded test.
const firstPage=process.env.BT_FIRST_PAGE==="1";
const hitterFirst=process.env.BT_HITTER_FIRST||"";
assert(["","rich","light"].includes(hitterFirst));
const matrix=plain||process.env.BT_HITTER_MATRIX==="1";
const pitchers=process.env.BT_PITCHER_PAIR==="1";
if(pitchers)assert(reports&&firstPage&&!matrix&&!hitterFirst);
const focus=process.env.BT_OPENING_ROLE;
if(focus)assert(opening&&["Hitter","Starter","Reliever"].includes(focus));
const roles=focus?[focus]:opening?["Hitter","Starter","Reliever"]:pitchers?["Starter","Reliever"]:matrix||hitterFirst?["Hitter"]:firstPage?["Hitter","Reliever"]:["Hitter","Starter","Reliever"];
const quantile=(numbers,q)=>{
  const sorted=numbers.slice().sort((a,b)=>a-b);
  const offset=(sorted.length-1)*q,low=Math.floor(offset),high=Math.ceil(offset);
  return Math.round(sorted[low]+(sorted[high]-sorted[low])*(offset-low));
};

async function trial(role,reference,slow,hitterFirst){
  const browser=await launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    page.setDefaultTimeout(90000);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    let script=0;
    if(old&&compareData)await page.route(/\/data\.js(\?.*)?$/,route=>{
      script++;
      return reference?route.fulfill({body:old["data.js"],contentType:"application/javascript"}):route.continue();
    });
    if(old)await page.route(/\/((explorer|wide|metrics)\.js|(explorer|ballpark)\.css)(\?.*)?$/,route=>{
      script++;
      const file=new URL(route.request().url()).pathname.slice(1);
      const contentType=file.endsWith(".css")?"text/css":"application/javascript";
      return reference&&(!ranksOnly||file==="metrics.js")?route.fulfill({body:old[file],contentType}):route.continue();
    });
    const cdp=await page.context().newCDPSession(page);
    async function throttle(){
      await cdp.send("Emulation.setCPUThrottlingRate",{rate:slow?6:4});
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:slow?180:100,
        downloadThroughput:(slow?2000000:10000000)/8,uploadThroughput:2000000/8});
    }
    if(!settled)await throttle();
    await page.goto(base+((plain||rates||opening)&&reference?"plain/":"")+"#market");
    await page.waitForSelector("body.ready #list .line");
    if(old)assert.equal(script,compareData?6:5);
    if(pitchers||opening)await page.selectOption("#rolePick",role);
    // Isolate a cold report on an already usable board from page startup.
    if(settled){
      await throttle();
      await page.waitForTimeout(500);
    }
    if(warm&&reference)await page.evaluate(()=>{warmNextFile=()=>{}});
    else if(reports&&reference)await page.evaluate(()=>{for(const leader of marketLeaders.values())delete leader.path});
    // Local diagnostic only. Nested spans overlap, so never add their totals.
    if(process.env.BT_TRACE_REPORT==="1")await page.evaluate(()=>{
      const spans=window.reportSpans=[];
      function measure(name,fn){
        return function(...args){
          const start=performance.now();
          const result=fn.apply(this,args);
          const done=()=>spans.push({name,start,end:performance.now()});
          if(result instanceof Promise)result.then(done,done);
          else done();
          return result;
        };
      }
      crypto.subtle.digest=measure("hash",crypto.subtle.digest);
      JSON.parse=measure("parse",JSON.parse);
      if(typeof decodeReport==="function")decodeReport=measure("report",decodeReport);
      applyPeerMetrics=measure("apply",applyPeerMetrics);
      unpackOffsets=measure("decode",unpackOffsets);
      // Measure only the synchronous render, excluding the pending fetch.
      const show=showDetail;
      showDetail=(...args)=>{
        const start=performance.now(),result=show(...args);
        if(!(result instanceof Promise))spans.push({name:"detail",start,end:performance.now()});
        return result;
      };
      Float64Array.prototype.sort=measure("sort",Float64Array.prototype.sort);
      if(typeof distribution==="function")distribution=measure("scan",distribution);
      getGroups=measure("groups",getGroups);
      comparisonHeader=measure("header",comparisonHeader);
      for(const row of lastRows)if(row.expand)row.expand=measure("expand",row.expand);
    });
    const result=await page.evaluate(async ({role,reference,firstPage,readMs,hitterFirst,opening})=>{
      const frame=()=>new Promise(done=>requestAnimationFrame(done));
      const peers=()=>performance.getEntriesByType("resource").filter(f=>/\/data-(peers|report)-/.test(f.name));
      if(peers().length)throw Error("Unexpected prefetch");
      const expected=snapshot.peerAssets[role];
      const allowed=new Set(expected);
      let needsBase=false;
      if($("pageSize").value!=="10")throw Error("Default page size changed");
      const rich=p=>Object.keys(p.fg||{}).length>0;
      const first=lastRows.findIndex(r=>r.score!=null&&r.player.role===role&&
        (!hitterFirst||rich(r.player)===(hitterFirst==="rich")));
      if(first<0||!$("list").children[first])throw Error("No rated "+role+" on first page");
      const records=[];
      let firstTap;
      async function measure(line){
        const index=Number(line.dataset.index),row=lastRows[index];
        if(readMs&&records.length)await new Promise(done=>setTimeout(done,readMs));
        const path=typeof reportPath==="function"&&reportPath(row);
        if(path)allowed.add(path);
        else needsBase=true;
        const intent=performance.now();
        // Put the selected row under the user's finger before measuring.
        line.scrollIntoView({block:"center",behavior:"instant"});
        await frame();await frame();
        const start=performance.now();
        const batch=path&&typeof reportRequests!=="undefined"&&reportRequests.get(path);
        const state=!path?"role":batch instanceof Map?
          (batch.get(row.player)?.player===row.player?"decoded":"downloaded"):batch?"pending":"requested";
        firstTap??=start;
        line.click();
        const sync=performance.now()-start;
        await frame();
        await frame();
        const frames=performance.now()-start;
        const inView=()=>{
          const name=$("name"),bounds=name.getBoundingClientRect();
          return bounds.top>=0&&bounds.bottom<=innerHeight&&name.contains(
            document.elementFromPoint(bounds.left+bounds.width/2,bounds.top+bounds.height/2));
        };
        while(!inView()&&performance.now()-start<1800)await frame();
        const missed=!inView();
        if(missed&&!reference){
          const r=$("name").getBoundingClientRect();
          const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          throw Error("Name obscured or outside viewport "+JSON.stringify({index,r,scrollY,
            hit:hit?.tagName,id:hit?.id,css:hit?.className,inspect:$("inspect").getBoundingClientRect().top}));
        }
        const visible=performance.now()-start;
        if(chosen!==index||$("name").textContent!==row.player.name||
           !$("detail").querySelector(".quickStats")||$("scoreDial").firstChild.textContent!==row.score.toFixed(1))
          throw Error("Incorrect player or score");
        while(!$("detailTabs").childElementCount&&performance.now()-start<30000)await frame();
        if(!$("detailTabs").childElementCount)throw Error("Report timed out");
        if(path&&snapshot.peerAssets?.[role]&&!peers().some(r=>r.name.endsWith("/"+path))&&
           (rich(row.player)||peerPaths(role,true).length))throw Error("Missing report evidence");
        if(!path&&rich(row.player)&&snapshot.peerAssets?.[role])throw Error("Missing peer data for detailed report");
        const bytes=records.length?0:peers().reduce((sum,r)=>sum+r.encodedBodySize,0);
        const end=performance.now();
        // Count only response time still outstanding at the tap. Network and
        // rendering overlap, so the remainder is elapsed time, not CPU usage.
        const responseEnd=Math.max(start,...peers().filter(r=>(path&&r.name.endsWith("/"+path))||(role==="Hitter"?snapshot.hitterFG:expected)?.some(
          file=>r.name.endsWith("/"+file))).map(r=>r.responseEnd));
        const spans={};
        if(window.reportSpans&&path&&responseEnd>start){
          // Time awaiting a callback or a frame is elapsed time, not decoder CPU.
          const hash=window.reportSpans.find(s=>s.name==="hash"&&s.start>=start);
          const render=window.reportSpans.find(s=>s.name==="detail"&&s.start>=start);
          if(hash)spans.beforeHash=Math.max(0,hash.start-responseEnd);
          if(render)spans.afterRender=Math.max(0,end-render.end);
        }
        for(const span of window.reportSpans||[]){
          if(span.end<=responseEnd||span.start>=end)continue;
          const duration=Math.min(end,span.end)-Math.max(responseEnd,span.start);
          spans[span.name]=(spans[span.name]||0)+duration;
        }
        records.push({state,id:profileKey(row.player),rich:rich(row.player),bytes,sync,frames,missed,visible,spans,
          remainingDownload:responseEnd-start,afterDownload:end-responseEnd,
          journey:end-intent,ready:end-start,elapsed:end-firstTap});
      }
      await measure($("list").querySelector('[data-index="'+first+'"]'));
      // Include all rows only after measuring the initial tap on the default list.
      if(!firstPage){
        $("pageSize").value="all";
        $("pageSize").dispatchEvent(new Event("change",{bubbles:true}));
        await frame();await frame();
      }
      const others=[...$("list").querySelectorAll(".line")].filter(el=>{
        const row=lastRows[el.dataset.index];
        return +el.dataset.index!==first&&row.score!=null&&row.player.role===role;
      }).slice(0,10);
      if(others.length<(firstPage?1:3))throw Error("Too few "+role+" rows");
      for(const el of others)await measure(el);
      const files=peers().map(e=>e.name.split("/").pop());
      if(!expected.every(f=>files.includes(f)||(!needsBase||snapshot.hitterFG?.includes(f))&&
        snapshot.peerAssets?.[role]?.includes(f)))throw Error("Missing role");
      if(opening&&!needsBase&&files.some(f=>f.startsWith("data-peers-")))
        throw Error("Unexpected full-role fallback "+JSON.stringify({role,reference,files,
          timing:peers().map(r=>[r.duration,r.encodedBodySize]),ready:records.map(r=>r.ready)}));
      if(new Set(files).size!==files.length)throw Error("Duplicate comparison download");
      records[0].extra=files.filter(f=>!allowed.has(f)).length;
      records[0].transfer=peers().reduce((sum,r)=>sum+r.encodedBodySize,0);
      if(!reference&&records[0].extra)throw Error("Unrelated role loaded "+JSON.stringify({role,first,expected,files}));
      return records;
    },{role,reference,firstPage,readMs,hitterFirst,opening});
    assert.deepEqual(errors,[]);
    return result;
  }finally{await browser.close()}
}
async function compare(slow,hitterFirst){
  const results=[];
  for(let i=0;i<rounds;i++){
    for(let j=0;j<roles.length;j++){
      const role=roles[(i+j)%roles.length];
      let ids;
      // Alternate the order of each role's pair on successive rounds.
      for(const reference of !paired?[false]:(i+roles.indexOf(role))%2?[true,false]:[false,true]){
        const records=await trial(role,reference,slow,hitterFirst);
        const keys=records.map(r=>r.id);
        if(ids)assert.deepEqual(keys,ids);
        ids=keys;
        const [first,...rest]=records;
        results.push({role,reference,first,rest});
        console.log("run",i+1,role,reference?"base":"new",Math.round(first.visible),
          Math.round(first.ready),quantile(rest.map(r=>r.visible),.5));
      }
    }
  }
  for(const role of roles)for(const ref of paired?[true,false]:[false]){
    const subset=results.filter(r=>r.role===role&&r.reference===ref);
    const detailed=subset.map(r=>[r.first,...r.rest].find(x=>x.rich)).filter(Boolean);
    const traces=opening?subset.map(r=>r.first):detailed;
    if(process.env.BT_TRACE_REPORT==="1")for(const row of traces){
      console.log("Post-response spans",role,ref?"base":"new",JSON.stringify({total:row.afterDownload,...row.spans},(_,v)=>
        typeof v==="number"?Math.round(v):v));
    }
    const repeats=subset.flatMap(r=>r.rest);
    const byState={};
    for(const state of new Set(repeats.map(r=>r.state))){
      const samples=repeats.filter(r=>r.state===state);
      const median=key=>quantile(samples.map(r=>r[key]),.5);
      byState[state]={n:samples.length,visible:median("visible"),ready:median("ready"),
        download:median("remainingDownload"),afterDownload:median("afterDownload")};
    }
    console.log("Repeat medians",role,ref?"base":"new",JSON.stringify(byState));
    const summary={samples:repeats.length,extra:subset.reduce((n,r)=>n+r.first.extra,0),misses:subset.flatMap(r=>[r.first,...r.rest]).filter(r=>r.missed).length};
    for(const [key,values] of Object.entries({
      throughRich:detailed.map(x=>x.elapsed),
      remainingDownload:(role==="Hitter"?detailed:subset.map(r=>r.first)).map(x=>x.remainingDownload),
      afterDownload:(role==="Hitter"?detailed:subset.map(r=>r.first)).map(x=>x.afterDownload),
      sequence:subset.map(r=>r.rest.at(-1).elapsed),
      dense:subset.flatMap(r=>r.rest.filter(x=>x.rich).slice(0,1).map(x=>x.ready)),
      worstRepeat:subset.map(r=>Math.max(...r.rest.map(x=>x.ready))),
      transfer:subset.map(r=>r.first.transfer),bytes:subset.map(r=>r.first.bytes),repeatReady:subset.flatMap(r=>r.rest.map(x=>x.ready)),
      fullyLoaded:subset.flatMap(r=>r.rest.filter(x=>x.remainingDownload===0).map(x=>x.ready)),
      firstSync:subset.map(r=>r.first.sync),
      frames:subset.map(r=>r.first.frames),preview:subset.map(r=>r.first.visible),complete:subset.map(r=>r.first.ready),
      journey:subset.map(r=>r.first.journey),repeat:subset.flatMap(r=>r.rest.map(x=>x.visible)),sync:subset.flatMap(r=>r.rest.map(x=>x.sync))
    }))if(values.length)summary[key]=[.5,.9].map(q=>quantile(values,q));
    console.log("P50/P90",role,ref?"base":"new",JSON.stringify(summary));
  }
}
(async()=>{
  if(opening){
    assert(firstPage);
    for(const constrained of [true,false]){
      if(focus&&constrained!==slow)continue;
      console.log(settled?"Ready board":"Cold page",constrained?"2 Mbps":"10 Mbps");
      await compare(constrained,"");
    }
    return;
  }
  if(!matrix||hitterFirst)return compare(slow,hitterFirst);
  for(const constrained of [true,false])for(const first of ["light","rich"]){
    console.log("Hitter sequence",constrained?"2 Mbps":"10 Mbps",first);
    await compare(constrained,first);
  }
})().catch(e=>{console.error(e);process.exitCode=1});
