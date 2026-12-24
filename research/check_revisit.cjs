"use strict";
// Compare one favorite with three alternatives from distinct verified files.
// Count application-level reads separately from HTTP cache behavior.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
(async()=>{
  const browser=await launch();
  try{
    for(const role of ["Reliever","Starter","Hitter"]){
      const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:"reduce"});
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.goto(base+"#market");
      await page.waitForSelector("body.ready #list .line");
      await page.selectOption("#rolePick",role);
      await page.selectOption("#pageSize","all");
      const result=await page.evaluate(async role=>{
        // Measure reads even if the HTTP layer serves an immutable response.
        const read=readAsset,files=new Map(),indices=[];
        for(const [i,row] of lastRows.entries()){
          const path=reportPath(row);
          if(row.player.role===role&&path&&!files.has(path)){
            files.set(path,files.size);
            indices.push(i);
          }
          if(indices.length===4)break;
        }
        if(indices.length!==4)throw Error("Expected four distinct report files");
        reportRequests.clear();
        const reads=[];
        readAsset=(path,...args)=>{
          reads.push(files.get(path));
          return read(path,...args);
        };
        const times=[];
        let first;
        try{
          for(const pick of [0,1,2,0,3,0]){
            chosen=indices[pick];
            const row=lastRows[chosen],start=performance.now();
            await showDetail();
            times.push(Math.round(performance.now()-start));
            if(reportRequests.size>3||!snapshot.peerAssets?.[role]||
               $("name").textContent!==row.player.name||
               $("scoreDial").firstChild.textContent!==row.score.toFixed(1)||
               !$("detailTabs").childElementCount)throw Error("Wrong report or cache overflow");
            first??=reportRequests.get(reportPath(row)).get(row.player);
          }
          const row=lastRows[indices[0]];
          const reused=first===reportRequests.get(reportPath(row)).get(row.player);
          const initial=reads.splice(0);
          // A queued request gets tapped before it resolves. Eviction must
          // preserve that same promise until the next selection supersedes it.
          reportRequests.clear();
          let release;
          const held=new Promise(done=>{release=done});
          const path=reportPath(row),tracked=readAsset;
          readAsset=async (file,...args)=>{
            if(file===path)await held;
            return tracked(file,...args);
          };
          const idle=requestReports(path);
          for(const pick of [1,2]){
            chosen=indices[pick];
            await showDetail();
          }
          chosen=indices[0];
          const pending=showDetail();
          chosen=indices[3];
          await showDetail();
          if(reportRequests.size>3||!reportRequests.has(path))throw Error("Dropped selected request");
          release();
          await Promise.all([pending,idle]);
          if($("name").textContent!==lastRows[indices[3]].player.name)throw Error("Stale response won");
          chosen=indices[0];
          await showDetail();
          if($("name").textContent!==row.player.name)throw Error("Missing return");
          return {reads:initial,times,reused,delayed:reads};
        }finally{readAsset=read}
      },role);
      console.log(role,JSON.stringify(result));
      assert.deepEqual(result.reads,[0,1,2,3]);
      assert(result.reused);
      assert.deepEqual(result.delayed,[1,2,3,0]);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
