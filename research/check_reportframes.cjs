"use strict";
// Cold report after the mobile board settles. Only local exports are eligible.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs"),base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
assert.equal(process.env.BT_TEST_BROWSER,"chrome");
const position=Number(process.env.BT_ROW||0);
assert(Number.isInteger(position)&&position>=0&&position<10);
const revision=process.env.BT_PANEL_REFERENCE;
if(revision)assert.match(revision,/^[a-f0-9]{7,40}$/);
// No script substitution or role filter in this mode. Include startup
// throttling on both sides, and vary only the pause before selection.
const pausePair=process.env.BT_PAUSE_PAIR==="1";
if(pausePair)assert(!revision&&!position&&process.env.BT_OPENING_PAIR!=="1");
const stylePair=process.env.BT_STYLE_PAIR==="1";
if(stylePair)assert(revision&&process.env.BT_OPENING_PAIR!=="1");
const file=stylePair?"ballpark.css":"explorer.js";
const previous=revision&&require("node:child_process").execFileSync("git",["show",revision+":preview/"+file]);
const candidate=require("node:fs").readFileSync(require("node:path").join(__dirname,"../preview",file));
async function sample(browser,role,slow,reference){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const errors=[],events=[];
  page.on("pageerror",e=>errors.push(e.message));
  const cdp=await page.context().newCDPSession(page);
  try{
    let routed=0;
    if(previous)await page.route(url=>url.pathname==="/"+file,route=>{
      routed++;
      return route.fulfill({body:reference?previous:candidate,contentType:stylePair?"text/css":"application/javascript"});
    });
    const control=reference&&process.env.BT_OPENING_PAIR==="1";
    async function throttle(){
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:slow?180:100,
        downloadThroughput:(slow?2:10)*125000,uploadThroughput:250000});
      await cdp.send("Emulation.setCPUThrottlingRate",{rate:slow?6:4});
    }
    if(pausePair)await throttle();
    await page.goto(base+(control?"plain/":"")+"#market");
    if(previous){
      assert.equal(routed,1);
      // Do not route timed requests through Playwright's interception layer.
      await page.unrouteAll({behavior:"wait"});
    }
    await page.waitForSelector("body.ready #list .line");
    if(pausePair){
      const startup=await page.evaluate(()=>performance.getEntriesByType("resource")
        .filter(e=>/\/data-[^/]+\.js$/.test(e.name))
        .reduce((a,e)=>[a[0]+e.encodedBodySize,a[1]+e.decodedBodySize],[0,0]));
      assert(startup[0]>0&&startup[0]<startup[1],"Expected compressed startup data");
      if(!reference)await page.waitForTimeout(1000);
    }else{
      await page.selectOption("#rolePick",role);
      await throttle();
      await page.waitForTimeout(500);
    }
    cdp.on("Tracing.dataCollected",e=>events.push(...e.value));
    await cdp.send("Tracing.start",{categories:"devtools.timeline,blink.user_timing,v8,disabled-by-default-v8.gc"});
    const record=await page.evaluate(async ({position,role,pausePair})=>{
      let decoded=0,cpu=0;
      const decode=decodeReport;
      decodeReport=(...args)=>{
        const t=performance.now();
        const result=decode(...args);
        cpu+=performance.now()-t;
        decoded++;
        return result;
      };
      const frame=()=>new Promise(done=>requestAnimationFrame(done));
      const lines=$("list").children;
      const line=pausePair?[...lines].find(el=>lastRows[el.dataset.index]?.player.role===role):lines[position];
      const row=lastRows[+line.dataset.index];
      const path=reportPath(row);
      if(!path||$("detailTabs").childElementCount)throw Error("Expected a cold indexed report");
      line.scrollIntoView({block:"center",behavior:"instant"});
      await frame();await frame();
      const start=performance.mark("reportTap").startTime;
      const ms=()=>Math.round(performance.now()-start);
      let dom;
      const observer=new MutationObserver(()=>{
        if($("detailTabs").childElementCount){
          performance.mark("reportTabs");
          dom=ms();
          observer.disconnect();
        }
      });
      observer.observe($("detailTabs"),{childList:true});
      line.click();
      const sync=ms(),frames=[];
      let visible;
      do{
        await frame();
        frames.push(ms());
        if(visible==null){
          const name=$("name"),rect=name.getBoundingClientRect();
          if(rect.top>=0&&rect.bottom<=innerHeight&&
            name.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))visible=ms();
        }
        if(ms()>5000)throw Error("Unreachable report");
      }while(dom==null||visible==null||frames.length<2);
      const ready=ms();
      await frame();
      const next=ms();
      performance.mark("reportEnd");
      observer.disconnect();
      const files=performance.getEntriesByType("resource").filter(e=>/data-(report|peers)-/.test(e.name));
      if(files.length!==1||!files[0].name.endsWith(path)||$("name").textContent!==row.player.name||
         $("scoreDial").firstChild.textContent!==row.score.toFixed(1))throw Error("Incorrect cold report "+JSON.stringify({
           position,role:row.player.role,expected:path,files:files.map(e=>e.name.split("/").pop()),
           nameMatches:$("name").textContent===row.player.name,expectedScore:row.score.toFixed(1),
           actualScore:$("scoreDial").firstChild.textContent,chosen,dom,visible,ready
         }));
      return {decoded,cpu:Math.round(cpu),sync,download:Math.round(files[0].responseEnd-start),dom,visible,ready,next,frames:frames.slice(0,3)};
    },{position,role,pausePair});
    const done=new Promise(resolve=>cdp.once("Tracing.tracingComplete",resolve));
    await cdp.send("Tracing.end");await done;
    const mark=name=>events.find(e=>e.name===name);
    const {ts,tid,pid}=mark("reportTap"),end=mark("reportEnd").ts;
    const main=events.filter(e=>e.pid===pid&&e.tid===tid&&e.ts>=ts&&e.ts<end);
    const paint=main.find(e=>e.name==="Paint"&&e.ts>=mark("reportTabs").ts);
    // Chrome's main-thread paint event is a proxy, not display scanout.
    if(paint)record.paint=Math.round((paint.ts-ts)/1000);
    record.layout=Math.round(main.filter(e=>e.name==="Layout"&&e.dur).reduce((n,e)=>n+e.dur,0)/1000);
    record.afterResponse=record.dom-record.download;
    record.afterTabs=record.next-record.dom;
    const spans=main.filter(e=>e.dur>5000)
      .sort((a,b)=>b.dur-a.dur).slice(0,4).map(e=>[e.name,Math.round((e.ts-ts)/1000),Math.round(e.dur/1000)]);
    assert.deepEqual(errors,[]);
    if(!reference||pausePair||stylePair)assert.equal(record.decoded,1);
    if(pausePair||stylePair){
      const firstPaint=main.find(e=>e.name==="Paint");
      record.firstPaint=firstPaint?Math.round((firstPaint.ts-ts)/1000):null;
      record.gc=Math.round(Math.max(0,...main.filter(e=>/GC/.test(e.name)&&e.dur).map(e=>e.dur))/1000);
    }
    console.log(position,role,slow?2:10,reference?"base":"new",JSON.stringify(record),JSON.stringify(spans));
    return record;
  }finally{await page.close()}
}
(async()=>{
  const browser=await launch();
  try{
    if(pausePair)console.log("Default board: base immediate, new waits 1000 ms");
    const rounds=Number(process.env.BT_SWITCH_ROUNDS||1);
    assert(Number.isInteger(rounds)&&rounds>0&&rounds<=20);
    const results={};
    for(const slow of pausePair?[process.env.BT_SLOW==="1"]:[false,true])for(let i=0;i<rounds;i++){
      for(const [j,role] of ["Reliever","Starter","Hitter"].entries()){
        if(pausePair&&role!==(process.env.BT_OPENING_ROLE||"Reliever"))continue;
        const order=!previous&&!pausePair?[false]:(i+j)%2?[false,true]:[true,false];
        for(const reference of order){
          const key=(slow?"2":"10")+" Mbps "+(reference?"base":"new");
          (results[key]??=[]).push(await sample(browser,role,slow,reference));
        }
      }
    }
    assert(Object.keys(results).length,"No matching role");
    for(const [label,runs] of Object.entries(results)){
      const median={};
      for(const key of ["cpu","sync","download","visible","dom","afterResponse","ready","next","afterTabs","layout","paint"]){
        const values=runs.map(r=>r[key]).filter(Number.isFinite).sort((a,b)=>a-b);
        if(values.length!==runs.length)continue;
        const mid=values.length>>1;
        median[key]=(values[mid]+values[(values.length-1)>>1])/2;
      }
      const p90=key=>runs.map(r=>r[key]).sort((a,b)=>a-b)[Math.ceil(.9*runs.length)-1];
      console.log("Median ms",position,label,runs.length,JSON.stringify(median),
        "P90 visible / response / next",p90("visible"),p90("download"),p90("next"));
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
