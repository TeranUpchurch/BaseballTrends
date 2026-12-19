"use strict";
// Use actual touch events, including the return from a report, on a loopback export.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");

async function trial(browser,width,height,motion){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:motion});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",r=>{if(r.status()>=400)errors.push(String(r.status())+" "+r.url())});
  try{
    await page.goto(base+"#market");
    await page.waitForSelector("body.ready #list .line");
    for(const role of ["Hitter","Starter","Reliever"]){
      const {index,name}=await page.evaluate(role=>{
        const index=lastRows.findIndex(r=>r.score!=null&&r.player.role===role);
        return {index,name:lastRows[index].player.name};
      },role);
      const line=page.locator("#list .line").nth(index);
      await line.tap();
      await page.waitForFunction(name=>document.getElementById("name").textContent===name&&
        document.querySelector("#detailTabs button"),name);
      await page.waitForFunction(()=>{
        const back=document.getElementById("backToList"),r=back.getBoundingClientRect();
        return r.top>=0&&r.bottom<innerHeight&&back.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      },null,{timeout:5000});
      const tabs=page.locator("#detailTabs");
      for(const label of ["Stats","Bio & pay","Fit"]){
        const button=tabs.getByRole("button",{name:label,exact:true});
        await button.tap();
        assert.equal(await button.getAttribute("aria-pressed"),"true");
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      }
      await page.locator("#backToList").tap();
      await page.waitForFunction(index=>{
        const row=document.querySelector('#list .line[data-index="'+index+'"]');
        const r=row.getBoundingClientRect();
        return row===document.activeElement&&row.getAttribute("aria-pressed")==="true"&&
          row.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      },index,{timeout:5000});
    }
    assert.deepEqual(errors,[]);
    console.log(width,height,motion,"three touch reports, tab switches and focus returns passed");
  }catch(e){
    console.error(width,height,motion,errors,await page.evaluate(()=>({
      y:scrollY,focus:document.activeElement.id,back:document.getElementById("backToList").getBoundingClientRect().top,
      row:document.querySelector('#list [aria-pressed="true"]')?.getBoundingClientRect().top
    })));
    throw e;
  }finally{await page.close()}
}
(async()=>{
  const browser=await launch();
  try{
    for(const motion of ["reduce","no-preference"])
      for(const [w,h] of [[320,568],[390,844],[430,932],[768,1024],[844,390]])await trial(browser,w,h,motion);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
