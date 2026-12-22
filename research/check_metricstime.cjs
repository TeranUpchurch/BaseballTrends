"use strict";
// Compare report code and CSS against the same local roster and browser.
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const launch=require("./qa_browser.cjs"),base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
assert.equal(process.env.BT_TEST_BROWSER,"chrome");
const revision=process.env.BT_PANEL_REFERENCE;
if(revision)assert.match(revision,/^[a-f0-9]{7,40}$/);
const old=revision&&Object.fromEntries(["metrics.js","explorer.css"].map(file=>
  [file,execFileSync("git",["show",revision+":preview/"+file])]));
(async()=>{
  const browser=await launch(),samples={},expected=new Map(),errors=[];
  try{
    for(const reference of old?[true,false,false,true]:[false]){
      let routed=0;
      const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
      page.on("pageerror",e=>errors.push(e.message));
      if(old)await page.route(/\/(metrics\.js|explorer\.css)(\?.*)?$/,route=>{
        routed++;
        const file=new URL(route.request().url()).pathname.split("/").pop();
        return reference?route.fulfill({body:old[file],contentType:file.endsWith("css")?"text/css":"application/javascript"}):route.continue();
      });
      await page.goto(base+"#market");
      await page.waitForSelector("body.ready #list .line");
      if(old)assert.equal(routed,2,"Expected both stylesheet and metric script");
      await page.selectOption("#pageSize","all");
      const cdp=await page.context().newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
      const runs=await page.evaluate(async()=>{
        const frame=()=>new Promise(done=>requestAnimationFrame(done));
        const out=[];
        for(const role of ["Starter","Reliever","Hitter"]){
          const rows=lastRows.map((row,i)=>({i,row})).filter(({row})=>row.player.role===role&&reportPath(row))
            .sort((a,b)=>metricKeys(b.row.player).length-metricKeys(a.row.player).length);
          for(const {i,row} of rows.slice(0,3)){
            chosen=i;await showDetail();
            const tab=name=>[...$("detailTabs").children].find(b=>b.textContent===name).click();
            tab("Fit");
            $("detailTabs").scrollIntoView({block:"start",behavior:"instant"});
            const root=$("detail"),steps=[],trace=[];
            const measure=async(name,action)=>{
              await frame();
              const start=performance.now();
              action();
              const sync=performance.now()-start;
              let last=start,longest=0;
              const tick=async()=>{
                await frame();
                const now=performance.now();
                longest=Math.max(longest,now-last);
                last=now;
              };
              const busy=()=>root.querySelector('.metricExplorer [aria-busy="true"]');
              // The last batch can land in frame two. Observe busy before
              // yielding so we also include the layout that follows that batch.
              const staged=!!busy();
              await tick();await tick();
              const first=performance.now()-start;
              while(busy()&&performance.now()-start<10000)await tick();
              if(busy())throw Error("Metric rendering stalled");
              if(staged)await tick();
              steps.push([name,sync,first,performance.now()-start,longest]);
              const panel=root.querySelector(".metricExplorer");
              if(panel.scrollWidth>panel.clientWidth+1)throw Error("Metric overflow "+name);
              trace.push(panel.innerHTML);
            };
            await measure("open",()=>tab("All metrics"));
            const table=()=>root.querySelector(".metricTable");
            const initial=table().innerHTML;
            const input=root.querySelector(".metricTools input");
            const [club,order]=root.querySelectorAll(".metricTools select");
            const change=(node,value,event="change")=>{
              node.value=value;node.dispatchEvent(new Event(event,{bubbles:true}));
            };
            for(const text of ["s","sp","spin","zzz-no-stat",""]){
              await measure(text?"type":"clear",()=>change(input,text,"input"));
              if(text.startsWith("zzz")&&table())throw Error("Expected empty state");
            }
            for(const value of ["near","far","high","alpha","original"])
              await measure("order",()=>change(order,value));
            if(table().innerHTML!==initial)throw Error("Sort or search lost data");
            for(const button of [...root.querySelectorAll(".metricExplorer .measureSwitch button")].reverse())
              await measure("format",()=>button.click());
            if(table().innerHTML!==initial)throw Error("Format lost data");
            const target=club.value;
            change(club,"");
            if(table().querySelector("td small").textContent!=="n=0")throw Error("Stale club");
            change(club,target);
            if(table().innerHTML!==initial)throw Error("Wrong restored club");
            const bytes=new TextEncoder().encode(JSON.stringify(trace));
            const hash=[...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].join("-");
            out.push({i,role,steps,hash,count:table().rows.length-1});
            tab("Fit");
          }
        }
        return out;
      });
      assert.equal(runs.length,9);
      await page.getByRole("button",{name:"All metrics",exact:true}).and(page.locator("#detailTabs button")).click();
      const {nodes}=await cdp.send("Accessibility.getFullAXTree");
      const tables=nodes.filter(n=>n.role.value==="table");
      const rows=nodes.filter(n=>n.role.value==="row");
      assert(tables.length&&rows.length>=runs.at(-1).count+1,"Missing accessible metric rows");
      console.log("Accessible rows",rows.length);
      for(const {i,role,steps,hash,count} of runs){
        if(expected.has(i))assert.equal(hash,expected.get(i),role+" changed output");
        else expected.set(i,hash);
        for(const [name,sync,elapsed,complete,longest] of steps){
          const key=(reference?"base":"new")+" "+name;
          (samples[key]??=[]).push([sync,elapsed,complete,longest]);
        }
      }
      console.log(reference?"base":"new",runs.map(r=>r.count).join(","));
      await page.close();
    }
    assert.deepEqual(errors,[]);
    for(const [name,values] of Object.entries(samples)){
      const q=(column,p)=>Math.round(values.map(v=>v[column]).sort((a,b)=>a-b)[Math.floor((values.length-1)*p)]);
      console.log(name,values.length,"sync median",q(0,.5),"two frames median/p90",q(1,.5),q(1,.9),"complete median/p90",q(2,.5),q(2,.9),"longest frame p90",q(3,.9));
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
