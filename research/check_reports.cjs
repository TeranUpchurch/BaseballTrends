"use strict";
// Render each exported winner through the real UI, then independently score
// with the full roster. No exports or player data leave loopback.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs"),base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
(async()=>{
  const browser=await launch();
  try{
    const errors=[],files=[];
    let page;
    async function start(){
      page=await browser.newPage({viewport:{width:390,height:844}});
      page.setDefaultTimeout(60000);
      page.on("pageerror",e=>errors.push(e.message));
      page.on("request",r=>{if(/data-(report|peers)-/.test(r.url()))files.push(r.url())});
      await page.goto(base+"#market");
      await page.waitForSelector("body.ready #list .line");
      await page.selectOption("#pageSize","all");
      return page.evaluate(()=>lastRows.map((row,i)=>reportPath(row)?i:-1).filter(i=>i>=0));
    }
    const indices=await start();
    const distinct=await page.evaluate(indices=>[...new Map(indices.map(i=>[reportPath(lastRows[i]),i])).values()],indices);
    assert(distinct.length>=3);
    assert(distinct.length<indices.length,"No adjacent reports shared a file");
    async function check(i){
      return page.evaluate(async i=>{
        chosen=i;
        await showDetail();
        const root=$("detail");
        if(!$("detailTabs").childElementCount)throw Error("Missing report");
        [...$("detailTabs").children].find(t=>t.textContent==="Fit").click();
        const list=root.querySelector(".contributors");
        if(!list||list.childElementCount)throw Error("Expected a deferred comparison list");
        const groups=[...root.querySelectorAll(".fitSlices details,.otherFits"),list.closest("details")];
        if(!groups.length)throw Error("Missing comparisons");
        for(const g of groups){
          if(!g.open){
            const ready=new Promise(resolve=>g.addEventListener("toggle",resolve,{once:true}));
            g.open=true;
            await ready;
          }
        }
        if(!list.querySelector("button"))throw Error("Empty comparison list");
        const more=[...list.children].find(el=>el.textContent.startsWith("Show all "));
        if(more){
          const total=Number(more.textContent.split(" ").pop());
          const first=list.firstElementChild;
          more.click();
          if(list.firstElementChild!==first||document.activeElement!==list.children[10])
            throw Error("Lost list or focus after Show all");
          if(list.querySelectorAll("button").length!==total)throw Error("Truncated comparison list");
        }
        const output=[];
        for(const b of root.querySelectorAll(".measureSwitch button")){
          b.click();
          output.push(root.innerHTML);
        }
        [...$("detailTabs").children].find(t=>t.textContent==="All metrics").click();
        const explorer=root.querySelector(".metricExplorer");
        // Compare every numeric cell before formatting as well as the rendered UI.
        const row=lastRows[i],p=row.player;
        if(snapshot.peerAssets?.[p.role]){
          const reports=reportRequests.get(reportPath(row));
          const data=reportEvidence(reports.get(p));
          output.push(JSON.stringify(metricKeys(p).map(k=>data.get(k))));
        }else{
          const peers=metricPeers(p,row,row.org);
          output.push(JSON.stringify(metricKeys(p).map(k=>metricEvidence(p,k,peers))));
        }
        if(!explorer)throw Error("Missing instant metrics");
        for(const b of explorer.querySelectorAll(".measureSwitch button")){
          b.click();
          const deadline=performance.now()+10000;
          while(explorer.querySelector('[aria-busy="true"]')){
            if(performance.now()>deadline)throw Error("Metric rows stalled");
            await new Promise(done=>requestAnimationFrame(done));
          }
          const table=explorer.querySelector(".metricTable");
          if(table.rows.length!==metricKeys(p).length+1)throw Error("Incomplete metric table");
          output.push(table.innerHTML);
        }
        for(const label of ["Stats","Bio & pay"]){
          [...$("detailTabs").children].find(t=>t.textContent===label).click();
          output.push(root.innerHTML);
        }
        const bytes=new TextEncoder().encode(JSON.stringify(output));
        return [...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].join("-");
      },i);
    }
    // Select a second player from the same verified file. The first one
    // should already be hot while the rest still have their original data.
    await page.evaluate(async indices=>{
      const pair=indices.find(i=>indices.some(j=>i!==j&&reportPath(lastRows[i])===reportPath(lastRows[j])));
      const first=lastRows[pair],path=reportPath(first);
      chosen=pair;
      const loading=showDetail();
      const link=$("name").querySelector("a");
      link.focus({preventScroll:true});
      await loading;
      if(!link.isConnected||document.activeElement!==link)throw Error("Lost preview link focus");
      const group=reportRequests.get(path),report=group.get(first.player);
      if(!report.columns||[...group.values()].filter(r=>r.columns).length!==1)
        throw Error("Decoded unselected reports");
      chosen=indices.find(i=>i!==pair&&reportPath(lastRows[i])===path);
      showDetail();
      if(!group.get(lastRows[chosen].player).columns||!$("peerStatus").hidden)
        throw Error("Neighbor required a second load");
      chosen=pair;
      showDetail();
      if(group.get(first.player)!==report)throw Error("Rebuilt a decoded report");
    },indices);
    const expected=[];
    for(const i of indices)expected.push(await check(i));
    // Revisiting a hot file should not replace the panel with a loading state.
    assert(await page.evaluate(i=>{
      chosen=i;
      showDetail();
      return $("peerStatus").hidden&&$("detailTabs").childElementCount>0;
    },indices.at(-1)));
    assert.equal(new Set(files).size,distinct.length);
    const counts=await page.evaluate(rows=>{
      const counts={},roles=new Map();
      for(const i of rows){
        const row=lastRows[i],role=row.player.role,path=reportPath(row);
        if(roles.has(path)&&roles.get(path)!==role)throw Error("Mixed roles in a report file");
        roles.set(path,role);
        counts[role]=(counts[role]||0)+1;
      }
      return counts;
    },indices);
    console.log("Verified role boundaries",counts);
    assert(files.every(f=>f.includes("data-report-")));
    // Losing advanced evidence must leave the exact Fit panel usable.
    await page.route("**/data-peers-*.json",route=>route.fulfill({status:503,body:"busy"}),{times:1});
    const tab=name=>page.locator("#detailTabs button").filter({hasText:name}).click();
    await tab("Trends");
    await page.waitForSelector("#peerStatus button");
    await tab(/^Fit$/);
    assert(await page.locator("#peerStatus").isHidden());
    await tab("All metrics");
    assert(await page.evaluate(()=>!!snapshot.peerAssets?.[lastRows[chosen].player.role]));
    const complete=()=>page.locator('.metricExplorer [aria-busy="true"]').waitFor({state:"detached"});
    const beforeClear=files.length;
    const menu=page.locator(".metricTools select").first();
    const winner=await menu.inputValue();
    await menu.selectOption("");
    await complete();
    const clearedCounts=await page.locator(".metricTable tbody td:nth-child(3) small").allTextContents();
    assert(clearedCounts.length&&clearedCounts.every(label=>label==="n=0"),"Residual club samples after clearing");
    await menu.selectOption(winner);
    assert.equal(files.length,beforeClear);
    const [first,second,other]=await page.evaluate(()=>entries.filter(([id])=>+id!==lastRows[chosen].org)
      .slice(0,3).map(([id])=>String(id)));
    // Keep the original label while loading, switch away from the tab,
    // then make two competing choices before the response arrives.
    let unlock;
    const delayed=new Promise(resolve=>unlock=resolve);
    await page.route("**/data-peers-*.json",async route=>{
      await delayed;
      await route.continue();
    },{times:1});
    try{
      await Promise.all([page.waitForRequest("**/data-peers-*.json",{timeout:10000}),menu.selectOption(first)]);
      assert.equal(await menu.inputValue(),winner);
      await tab(/^Fit$/);
      assert(await page.locator("#peerStatus").isHidden());
      await tab("All metrics");
      await menu.selectOption(second);
      await menu.selectOption(other);
      assert.equal(await menu.inputValue(),winner);
    }finally{unlock()}
    await page.waitForFunction(()=>!snapshot.peerAssets?.[lastRows[chosen].player.role]&&$("peerStatus").hidden);
    assert.equal(await menu.inputValue(),other);
    await complete();
    const displayed=await page.locator(".metricTable").innerHTML();
    await menu.selectOption(first);
    await menu.selectOption(other);
    assert.equal(await page.locator(".metricTable").innerHTML(),displayed,"Stale club data");
    assert.equal(await page.evaluate(()=>$("detailTabs").querySelector('[aria-pressed=true]').textContent),"All metrics");
    await page.evaluate(()=>loadPeers());
    for(const [j,i] of indices.entries())assert.equal(await check(i),expected[j],"Mismatch at "+i);
    console.log(indices.length,"reports matched full raw and percentile panels, top ten, stats and bio");
    // Stress the longest winning club label for each role, including the
    // final mobile width and the first two-column width.
    const longest=await page.evaluate(indices=>["Hitter","Starter","Reliever"].map(role=>
      indices.filter(i=>lastRows[i].player.role===role)
        .sort((a,b)=>orgs[lastRows[b].org].length-orgs[lastRows[a].org].length)[0]),indices);
    for(const width of [320,390,768,850,851,1280]){
      await page.setViewportSize({width,height:844});
      await page.emulateMedia({colorScheme:width===390?"dark":"light"});
      for(const i of longest)await page.evaluate(async i=>{
        chosen=i;
        await showDetail();
        [...$("detailTabs").children].find(t=>t.textContent==="Fit").click();
        const root=$("detail"),title=root.querySelector(".fitOverview h3"),more=root.querySelector(".otherFits summary");
        const label=el=>el.textContent.slice(0,30)+" at "+innerWidth;
        if(!title||!more||title.getBoundingClientRect().right>more.getBoundingClientRect().left+1)
          throw Error("Fit heading collision at "+innerWidth);
        const blocks=root.querySelectorAll(".fitOverview,.basisScores>div,.fitBrief button,.fitSlices summary,.seeMetrics");
        if(!blocks.length)throw Error("No report controls");
        const bounds=$("inspect").getBoundingClientRect();
        for(const el of [...blocks,more,title]){
          const rect=el.getBoundingClientRect();
          if(rect.width<=0||rect.left<bounds.left-1||rect.right>bounds.right+1||el.scrollWidth>el.clientWidth+1)
            throw Error("Clipped report "+label(el));
        }
        const scores=root.querySelector(".basisScores strong"),caption=root.querySelector(".basisScores small");
        if(parseFloat(getComputedStyle(scores).fontSize)<=parseFloat(getComputedStyle(caption).fontSize))
          throw Error("Fit score lost emphasis");
      },i);
    }
    console.log("Fit controls and club labels passed at six widths");
    // WebKit can restore the old scroll position on reload and load the first
    // report before interception. Use a fresh context and only cold paths.
    await page.close();
    assert.deepEqual(await start(),indices);
    const [slow,next,broken]=await page.evaluate(rows=>rows.filter(i=>
      !reportRequests.has(reportPath(lastRows[i]))),distinct);
    assert(Number.isInteger(broken),"Need three cold report batches");
    const path=await page.evaluate(i=>reportPath(lastRows[i]),slow);
    const url=new URL(path,base).href;
    let release;
    const hold=new Promise(resolve=>release=resolve);
    await page.route(url,async route=>{
      await hold;
      await route.continue();
    },{times:1});
    const click=i=>page.evaluate(i=>{$("list").children[i].click()},i);
    try{
      await Promise.all([page.waitForRequest(url,{timeout:5000}),click(slow)]);
      // Slow requests must still give feedback. A new tap owns the status.
      await page.waitForSelector("#peerStatus",{timeout:1600});
      await click(next);
      await page.waitForSelector("#detailTabs button");
      assert(await page.locator("#peerStatus").isHidden());
    }finally{release()}
    await page.evaluate(()=>Promise.all(reportRequests.values()));
    assert(await page.evaluate(i=>chosen===i&&$("name").textContent===lastRows[i].player.name,next));
    await page.route("**/data-report-*.json",route=>route.fulfill({body:"{}"}),{times:1});
    assert.equal(await check(broken),expected[indices.indexOf(broken)]);
    assert(await page.evaluate(()=>!snapshot.peerAssets?.[lastRows[chosen].player.role]));
    await page.close();
    await start();
    await page.selectOption("#rolePick","Reliever");
    await page.selectOption("#pageSize","all");
    // A timed-out idle request shared by a foreground tap must retry once.
    const retry=await page.evaluate(async()=>{
      const index=lastRows.findIndex(r=>reportPath(r)&&!reportRequests.has(reportPath(r)));
      if(index<0)throw Error("No cold reliever report");
      const row=lastRows[index],path=reportPath(row),read=readAsset;
      let attempts=0;
      try{
        readAsset=(file,...args)=>{
          if(file===path&&++attempts===1)return Promise.reject(new DOMException("Late","TimeoutError"));
          return read(file,...args);
        };
        const idle=requestReports(path).catch(()=>{});
        chosen=index;
        await Promise.all([idle,showDetail()]);
        return [attempts,!!snapshot.peerAssets?.Reliever,reportRequests.get(path)?.has(row.player),
          $("name").textContent===row.player.name,$("peerStatus").hidden];
      }finally{readAsset=read}
    });
    assert.deepEqual(retry,[2,true,true,true,true]);
    await page.close();
    await start();
    await page.selectOption("#rolePick","Reliever");
    await page.selectOption("#pageSize","all");
    const policy=await page.evaluate(async()=>{
      const i=lastRows.findIndex((r,j)=>j>0&&lastRows[j+1]&&reportPath(r)&&
        reportPath(r)===reportPath(lastRows[j-1])&&reportPath(lastRows[j+1])&&
        reportPath(r)!==reportPath(lastRows[j+1]));
      if(i<1)throw Error("No report boundary");
      chosen=i;
      await showDetail();
      const callbacks=[],connection={saveData:true};
      Object.defineProperty(navigator,"connection",{value:connection,configurable:true});
      window.requestIdleCallback=cb=>callbacks.push(cb);
      warmNextFile(i);
      const saver=callbacks.length;
      connection.saveData=false;
      Object.defineProperty(document,"hidden",{value:true,configurable:true});
      warmNextFile(i);
      const hidden=callbacks.length;
      delete document.hidden;
      warmNextFile(i);
      const queued=callbacks.length;
      const next=reportPath(lastRows[i+1]);
      connection.saveData=true;
      callbacks.shift()();
      if(reportRequests.has(next))throw Error("Ignored late Data Saver");
      connection.saveData=false;
      warmNextFile(i);
      peerIntent++;
      callbacks.shift()();
      const stale=reportRequests.has(next);
      warmNextFile(i);
      callbacks.shift()();
      await reportRequests.get(next);
      return {saver,hidden,queued,stale,warmed:reportRequests.has(next)};
    });
    assert.deepEqual(policy,{saver:0,hidden:0,queued:1,stale:false,warmed:true});
    await page.close();
    await start();
    const count=await page.evaluate(async()=>{
      const options=lastRows.map((row,i)=>({i,n:reportPath(row)?metricKeys(row.player).length:0}));
      const largest=options.sort((a,b)=>b.n-a.n)[0];
      chosen=largest.i;
      await showDetail();
      [...$("detailTabs").children].find(t=>t.textContent==="All metrics").click();
      return largest.n;
    });
    const table=page.locator(".metricTable");
    assert(count>100);
    await complete();
    const initial=await table.innerHTML();
    // Interrupt a refill before its next frame, change tabs and return.
    // Every row must be restored even when the detached panel stopped work.
    await page.evaluate(async()=>{
      const tab=label=>[...$("detailTabs").children].find(b=>b.textContent===label).click();
      const input=document.querySelector(".metricTools input");
      const type=value=>{input.value=value;input.dispatchEvent(new Event("input"))};
      type("zzz-no-stat");type("");
      if(!document.querySelector('.metricExplorer [aria-busy="true"]'))throw Error("Expected staged refill");
      tab("Fit");
      for(let i=0;i<4;i++)await new Promise(done=>requestAnimationFrame(done));
      tab("All metrics");
    });
    await complete();
    assert.equal(await table.innerHTML(),initial,"Interrupted refill did not resume");
    const order=page.locator(".metricTools select").last();
    const input=page.locator(".metricTools input");
    await order.selectOption("alpha");
    assert.notEqual(await table.innerHTML(),initial);
    await input.fill(await table.locator("tbody th").first().evaluate(th=>th.firstChild.textContent.slice(0,2)));
    await complete();
    const filtered=await table.innerHTML();
    const units=page.locator(".metricExplorer .measureSwitch button");
    await units.last().click();
    await input.clear();
    await complete();
    assert.equal(await table.locator("tbody th small").evaluateAll(notes=>notes.every(n=>n.textContent.startsWith("Percentile "))),true);
    await units.first().click();
    await input.fill(await table.locator("tbody th").first().evaluate(th=>th.firstChild.textContent.slice(0,2)));
    await complete();
    assert.equal(await table.innerHTML(),filtered);
    await order.selectOption("far");
    await order.selectOption("alpha");
    await complete();
    assert.equal(await table.innerHTML(),filtered);
    await input.fill("zzz-no-stat");
    assert.equal(await table.count(),0);
    await input.clear();
    await order.selectOption("original");
    await complete();
    assert.equal(await table.innerHTML(),initial);
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:844});
      assert.equal(await table.getByRole("row").count(),count+1);
      await table.evaluate(async table=>{
        const frame=()=>new Promise(done=>requestAnimationFrame(done));
        const header=table.rows[0],rows=table.rows;
        for(const i of [1,24,25,Math.floor(rows.length/2),rows.length-1,1]){
          const row=rows[i];
          row.scrollIntoView({block:"center",behavior:"instant"});
          await frame();await frame();
          const rect=row.getBoundingClientRect();
          if(rect.bottom<=0||rect.top>=innerHeight||rect.left< -1||rect.right>innerWidth+1)
            throw Error("Unreachable metric "+i+" at "+innerWidth);
          for(const cell of row.cells){
            const col=header.cells[cell.cellIndex];
            if(Math.abs(cell.getBoundingClientRect().left-col.getBoundingClientRect().left)>1)
              throw Error("Misaligned metric "+i+" at "+innerWidth);
          }
        }
      });
    }
    console.log(count,"metrics reachable and aligned across four widths");
    await page.close();
    const fresh=await start();
    await page.evaluate(async indices=>{
      chosen=indices.find(i=>indices.some(j=>i!==j&&reportPath(lastRows[i])===reportPath(lastRows[j])));
      await showDetail();
      const first=lastRows[chosen],path=reportPath(first),batch=reportRequests.get(path);
      const [neighbor,entry]=[...batch].find(([,r])=>r.metrics);
      const index=lastRows.findIndex(r=>r.player===neighbor);
      if(index<0)throw Error("Missing neighbor");
      entry.metrics=[];
      chosen=index;
      await showDetail();
      // Light hitters intentionally leave the supplemental FanGraphs file deferred.
      if(batch.has(neighbor)||!batch.has(first.player)||peerPaths(neighbor.role,!hasFanGraphs(neighbor)).length||
         !$("peerStatus").hidden||$("name").textContent!==neighbor.name||!$("detailTabs").childElementCount||
         $("scoreDial").firstChild.textContent!==lastRows[index].score.toFixed(1))
        throw Error("Corrupt neighbor did not recover");
    },fresh);
    assert.deepEqual(errors,[]);
    console.log("Delayed selection and invalid report fallback passed");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
