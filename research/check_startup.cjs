"use strict";
// Exercise the anonymous static release without changing any remote data.
const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({channel:"chrome"});
 try{
   const p=await b.newPage();
   let block=true;
   await p.route(/\/data-00[2-9]-[0-9a-f]+\.js$/,r=>{
     if(!block)return r.continue();
     block=false;
     return r.abort();
   });
   await p.goto("https://baseballtrends.pages.dev/#market");
   await p.waitForSelector("#loading button",{timeout:10000});
   assert(!block);
   assert(!(await p.locator("#workspace").isVisible()));
   await p.click("#loading button");
   await p.waitForSelector("#list .line");
   console.log("Blocked a data file, prevented partial results, retried successfully");
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
