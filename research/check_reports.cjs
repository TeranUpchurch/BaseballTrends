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
        const groups=[...root.querySelectorAll(".fitSlices details,.otherFits")];
        if(!groups.length)throw Error("Missing comparisons");
        for(const g of groups){
          if(!g.open){
            const ready=new Promise(resolve=>g.addEventListener("toggle",resolve,{once:true}));
            g.open=true;
            await ready;
          }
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
          output.push(explorer.querySelector(".metricTable").innerHTML);
        }
        for(const label of ["Stats","Bio & pay"]){
          [...$("detailTabs").children].find(t=>t.textContent===label).click();
          output.push(root.innerHTML);
        }
        const bytes=new TextEncoder().encode(JSON.stringify(output));
        return [...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].join("-");
      },i);
    }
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
    const beforeClear=files.length;
    const menu=page.locator(".metricTools select").first();
    const winner=await menu.inputValue();
    await menu.selectOption("");
    assert.equal(await page.locator(".metricTable tbody tr:first-child td:nth-child(3) small").textContent(),"n=0");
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
    const displayed=await page.locator(".metricTable").innerHTML();
    await menu.selectOption(first);
    await menu.selectOption(other);
    assert.equal(await page.locator(".metricTable").innerHTML(),displayed,"Stale club data");
    assert.equal(await page.evaluate(()=>$("detailTabs").querySelector('[aria-pressed=true]').textContent),"All metrics");
    await page.evaluate(()=>loadPeers());
    for(const [j,i] of indices.entries())assert.equal(await check(i),expected[j],"Mismatch at "+i);
    console.log(indices.length,"reports matched full raw and percentile panels, top ten, stats and bio");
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
      await click(next);
      await page.waitForSelector("#detailTabs button");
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
      peerIntent++;
      callbacks.shift()();
      const stale=reportRequests.has(next);
      warmNextFile(i);
      callbacks.shift()();
      await reportRequests.get(next);
      return {saver,hidden,queued,stale,warmed:reportRequests.has(next)};
    });
    assert.deepEqual(policy,{saver:0,hidden:0,queued:1,stale:false,warmed:true});
    assert.deepEqual(errors,[]);
    console.log("Delayed selection and invalid report fallback passed");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
