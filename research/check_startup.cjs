"use strict";
// Exercise the anonymous static release without changing any remote data.
const launch=require("./qa_browser.cjs");
const assert=require("node:assert/strict");
(async()=>{
 const b=await launch();
 const base=process.env.BT_TEST_BASE||"https://baseballtrends.pages.dev/";
 try{
   let p=await b.newPage({viewport:{width:320,height:720},colorScheme:"dark"});
   if(process.env.BT_TEST_BASE){
     let release;
     const pending=new Promise(resolve=>{release=resolve});
     await p.route(/\/data-002-[0-9a-f]+\.js$/,async route=>{
       await pending;
       await route.continue();
     },{times:1});
     try{
       await p.goto(base+"#parks/592450",{waitUntil:"commit"});
       await p.waitForFunction(()=>document.getElementById("startupProgress")?.value===2,null,{timeout:12000});
       assert.equal(await p.innerText("#title"),"Ballpark fit");
       assert(await p.isVisible("#startupProgress"));
       assert(await p.isVisible("#startupDirectory"));
       assert.equal(await p.getAttribute("#startupDirectory","href"),"/teams");
       assert(!await p.isVisible("#workspace"));
       assert(!await p.isVisible("#search"));
       assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     }finally{release()}
     await p.waitForSelector(".sprayField");
     assert(!await p.isVisible("#startupDirectory"));
     assert(!await p.isVisible("#loading"));
     await p.setViewportSize({width:1280,height:850});
     assert(await p.isVisible("#search"));
   }
   // A fresh context cannot reuse a script from the successful stall test.
   await p.close();
   p=await b.newPage();
   // Block a specific file until Retry, including browser-level request retries.
   let blocked=0,offline=true;
   await p.route(/\/data-002-[0-9a-f]+\.js$/,route=>{
     if(!offline)return route.continue();
     blocked++;
     return route.abort();
   });
   await p.goto(base+"#market");
   assert(blocked>0,"The failure injection never reached the network");
   assert(await p.isVisible("#loading button"),JSON.stringify({blocked,ready:await p.isVisible("#workspace"),
     status:await p.innerText("#loading")}));
   assert.equal(await p.getAttribute("#loading","role"),"alert");
   if(process.env.BT_TEST_BASE)assert(await p.isVisible("#startupDirectory"));
   assert(!(await p.locator("#workspace").isVisible()));
   offline=false;
   await p.click("#loading button");
   await p.waitForSelector("#list .line");
   console.log("Blocked a data file, prevented partial results, retried successfully");
   await p.close();
   p=await b.newPage({viewport:{width:390,height:844}});
   const errors=[];
   p.on("pageerror",e=>errors.push(e.message));
   for(const trigger of ["scroll","focus","choose","resize"]){
     await p.goto(base+"#market");
     await p.waitForSelector("body.ready #list .line");
     assert(await p.evaluate(()=>{
       const first=lastRows[chosen];
       const offlinePreview=!reportPath(first)||(
         $("detail").querySelector(".quickStats")&&$("name").textContent===first.player.name&&
         $("scoreDial").firstChild.textContent===first.score.toFixed(1));
       return !!pendingReport&&!!offlinePreview&&!$("detailTabs").childElementCount&&
         !performance.getEntriesByType("resource").some(e=>/data-(report|peers)-/.test(e.name));
     }));
     const index=trigger==="choose"?2:0;
     const expected=await p.evaluate(i=>lastRows[i].player.name,index);
     if(trigger==="scroll")await p.locator("#inspect").scrollIntoViewIfNeeded();
     if(trigger==="focus")await p.focus("#inspect");
     if(trigger==="choose")await p.locator("#list .line").nth(index).click();
     if(trigger==="resize")await p.setViewportSize({width:1280,height:850});
     await p.waitForFunction(()=>!pendingReport&&$("detailTabs").childElementCount>0);
     assert.equal(await p.textContent("#name"),expected);
     await p.goto("about:blank");
   }
   assert.deepEqual(errors,[]);
   console.log("Mobile market report opens on scroll, focus, player selection and resize");
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
