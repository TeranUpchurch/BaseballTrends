"use strict";
// Loopback only. Measure what a sorted board, random switches and a deeper
// comparison actually cost. Never store the roster or the test inputs.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs"),base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
const measureHeap=process.env.BT_TEST_BROWSER==="chrome";
(async()=>{
  const browser=await launch();
  let cacheContext;
  try{
    // Use independent pages so a lazy comparison download cannot mask a
    // missing raw filter field. Check all winners and one target club.
    async function skillBoards(full){
      const board=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
      try{
        const files=[],errors=[];
        board.on("request",r=>{if(r.url().includes("/data-peers-"))files.push(r.url())});
        board.on("pageerror",e=>errors.push(e.message));
        await board.goto(base+"#market");
        await board.waitForSelector("body.ready #list .line");
        if(full)await board.evaluate(async()=>{await loadPeers();marketLeaders.clear();render()});
        const result={};
        const skills=await board.locator("#marketSkill option").evaluateAll(opts=>opts.map(o=>o.value).filter(Boolean));
        assert(skills.includes("barrelSearch"));
        for(const target of ["","136"]){
          await board.selectOption("#target",target);
          await board.waitForSelector(".work:not([aria-busy])");
          for(const key of skills){
            await board.selectOption("#marketSkill",key);
            await board.waitForSelector(".work:not([aria-busy])");
            result[target+"/"+key]=await board.evaluate(key=>{
              if(activeSkill()?.[0]!==key)throw Error("Inactive skill "+key);
              return lastRows.map(r=>[profileKey(r.player),r.org,r.score]);
            },key);
          }
        }
        assert(result["/barrelSearch"].length);
        if(!full)assert.deepEqual(files,[]);
        else assert(files.length);
        assert.deepEqual(errors,[]);
        return result;
      }finally{await board.close()}
    }
    const skills=await skillBoards(false);
    assert.deepEqual(skills,await skillBoards(true));
    console.log(Object.keys(skills).length,"skill boards matched without comparison downloads");
    const options={viewport:{width:390,height:844},reducedMotion:"reduce"};
    // Playwright's private WebKit contexts bypass the HTTP cache entirely.
    // Use a new disposable profile only for the HTTP cache assertions.
    if(process.env.BT_TEST_BROWSER==="webkit")cacheContext=await launch.cachedWebKit(options);
    const page=cacheContext?await cacheContext.newPage():await browser.newPage(options);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    // Count responses served by the local HTTP server. Cached reads can
    // report a positive transferSize in WebKit, but replay the same headers.
    await page.addInitScript(()=>{
      const original=window.fetch;
      window.qaTransfers=new Map();
      window.fetch=async(...args)=>{
        const response=await original(...args);
        if(/\/data-(report|peers)-/.test(response.url)){
          const id=response.headers.get("X-QA-Transfer");
          if(!id)throw Error("Missing loopback transfer ID");
          window.qaTransfers.set(id,{url:response.url,bytes:Number(response.headers.get("Content-Length"))});
        }
        return response;
      };
    });
    await page.goto(base+"#market");
    await page.waitForSelector("body.ready #list .line");
    const cdp=measureHeap?await page.context().newCDPSession(page):null;
    const sample=async()=>{
      await cdp.send("HeapProfiler.collectGarbage");
      const {usedSize,backingStorageSize=0}=await cdp.send("Runtime.getHeapUsage");
      return usedSize+backingStorageSize;
    };
    // Capture each ordered board once with the export, then with full evidence.
    const boards=async()=>page.evaluate(()=>{
      const result={};
      const change=(key,value)=>{
        $(key).value=value;
        $(key).dispatchEvent(new Event("change",{bubbles:true}));
      };
      const record=()=>lastRows.map(r=>[profileKey(r.player),r.org,r.score]);
      for(const option of [...$("sort").options]){
        change("sort",option.value);
        if(!lastRows.length)throw Error("Empty "+option.value);
        result[option.value]=record();
      }
      change("sort","name");
      // A player's name is a deterministic filter even if the roster changes.
      $("filter").value=players.find(p=>p.free&&p.level==="MLB"&&p.discoverable!==false).name;
      $("filter").dispatchEvent(new Event("input",{bubbles:true}));
      result.filtered=record();
      if(!result.filtered.length||result.filtered.length>=result.name.length)throw Error("Filter did not narrow the board");
      $("filter").value="";
      $("filter").dispatchEvent(new Event("input",{bubbles:true}));
      change("sort","fit");
      return result;
    });
    const baseline=await boards();
    const transfers=()=>page.evaluate(()=>{
      const resources=[...window.qaTransfers.values()];
      const total=prefix=>resources.filter(r=>r.url.includes("/data-"+prefix+"-"))
        .reduce((sum,r)=>sum+r.bytes,0);
      return {reports:total("report"),peers:total("peers")};
    });
    assert.deepEqual(await transfers(),{reports:0,peers:0});
    const order=await page.evaluate(()=>{
      $("pageSize").value="all";
      $("pageSize").dispatchEvent(new Event("change",{bubbles:true}));
      let seed=231;
      const rows=lastRows.map((r,i)=>reportPath(r)?{i,role:r.player.role,path:reportPath(r)}:null).filter(Boolean);
      for(let j=rows.length-1;j>0;j--){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const k=seed%(j+1);
        [rows[k],rows[j]]=[rows[j],rows[k]];
      }
      return rows;
    });
    const roles=["Starter","Reliever","Hitter"];
    const heap=cdp?[await sample()]:[];
    const expectedFiles=[...new Set(order.map(row=>new URL(row.path,base).href))].sort();
    assert(expectedFiles.length>0,"No market reports exercised");
    for(let round=0;round<3;round++){
      const indices=order.map(r=>r.i);
      if(round===1)indices.reverse();
      await page.evaluate(async indices=>{
        for(const i of indices){
          chosen=i;
          await showDetail();
          const row=lastRows[i];
          const selected=$("list").querySelectorAll('[aria-pressed="true"]');
          if(selected.length!==1||Number(selected[0].dataset.index)!==i)throw Error("Incorrect selected row "+i);
          if(!snapshot.peerAssets?.[row.player.role]||reportRequests.size>3||
             !$("detailTabs").childElementCount||$("name").textContent!==row.player.name||
             $("scoreDial").firstChild.textContent!==row.score.toFixed(1))throw Error("Incorrect shuffled selection "+i);
        }
      },indices);
      if(cdp)heap.push(await sample());
      // Cached reads are allowed. A second network transfer, even of a single
      // earlier batch after the in-memory cache evicts it, is a regression.
      const downloaded=await page.evaluate(()=>[...window.qaTransfers.values()]
        .filter(r=>r.url.includes("/data-report-")).map(r=>r.url).sort());
      assert.deepEqual(downloaded,expectedFiles,"Expected one transfer per report file through pass "+(round+1));
      console.log("Shuffled",round+1,order.length,"selections",downloaded.length,"files",await transfers());
    }
    if(cdp)console.log("Collected JS heap and backing storage bytes",heap);
    assert.equal((await transfers()).peers,0);
    for(const role of roles){
      const row=order.find(r=>r.role===role);
      assert(row,role);
      await page.evaluate(async i=>{chosen=i;await showDetail()},row.i);
      const prior=await transfers();
      await page.locator("#detailTabs button").filter({hasText:"All metrics"}).click();
      await page.waitForSelector(".metricExplorer");
      assert.deepEqual(await transfers(),prior);
      const other=await page.evaluate(()=>entries.find(([id])=>+id!==lastRows[chosen].org)[0]);
      await page.locator(".metricTools select").first().selectOption(String(other));
      await page.waitForFunction(role=>!snapshot.peerAssets?.[role]&&$("peerStatus").hidden,role);
      const delta=(await transfers()).peers-prior.peers;
      assert(delta>0);
      console.log(role,"advanced bytes",delta);
      await page.locator("#detailTabs button").filter({hasText:/^Fit$/}).click();
    }
    await page.evaluate(()=>{marketLeaders.clear();render()});
    assert.deepEqual(await boards(),baseline);
    assert.deepEqual(errors,[]);
    console.log(Object.keys(baseline).length,"sorted and filtered boards matched full scoring");
  }finally{await cacheContext?.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
