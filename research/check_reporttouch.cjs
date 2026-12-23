"use strict";
// Use actual touch events, including the return from a report, on a loopback export.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");

async function trial(browser,width,height,motion,combined=false){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:motion});
  const errors=[];
  let intended;
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",r=>{if(r.status()>=400)errors.push(String(r.status())+" "+r.url())});
  try{
    const route=combined==="targets"?"target":"market";
    await page.goto(base+"#"+route);
    await page.waitForSelector('body.ready[data-section="'+route+'"]');
    if(combined==="targets"){
      await page.selectOption("#pool","external");
      await page.selectOption("#target","111");
      await page.locator("#levelTabs").getByRole("button",{name:"All levels",exact:true}).tap();
      await page.waitForFunction(()=>lastRows.length>1000);
    }else if(combined)await page.selectOption("#marketRegion","domestic");
    if(motion==="reduce"||combined){
      await page.selectOption("#pageSize","all");
      await page.waitForSelector("#list.continuous .line");
    }
    for(const role of ["Hitter","Starter","Reliever"]){
      const {index,name}=await page.evaluate(role=>{
        const matches=r=>r.score!=null&&r.player.role===role;
        const index=$("list").classList.contains("virtualRows")?
          lastRows.findIndex((row,i)=>i>lastRows.length/2&&matches(row)):
          $("pageSize").value==="all"?lastRows.findLastIndex(matches):lastRows.findIndex(matches);
        return {index,name:lastRows[index].player.name};
      },role);
      const line=page.locator("#list .line").nth(index);
      intended={role,index,name};
      // Center the requested row below the sticky nav before a real tap.
      await line.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      await page.waitForFunction(index=>{
        const line=document.querySelector('#list .line[data-index="'+index+'"]');
        const r=line.getBoundingClientRect();
        return line.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      },index,{timeout:5000});
      await line.tap();
      await page.waitForFunction(name=>document.getElementById("name").textContent===name&&
        document.querySelector("#detailTabs button"),name,{timeout:8000});
      await page.waitForFunction(()=>{
        const back=document.getElementById("backToList"),r=back.getBoundingClientRect();
        return r.top>=0&&r.bottom<innerHeight&&back.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      },null,{timeout:5000});
      const tabs=page.locator("#detailTabs");
      for(const label of ["Stats","Bio & pay","Fit"]){
        const button=tabs.getByRole("button",{name:label,exact:true});
        intended.tab=label;
        await button.tap();
        await page.waitForFunction(label=>[...$("detailTabs").children].some(button=>
          button.textContent===label&&button.getAttribute("aria-pressed")==="true"),label,{timeout:3000});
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
    console.log(width,height,motion,combined==="targets"?"targets":combined?"combined":"MLB","three touch reports, tab switches and focus returns passed");
  }catch(e){
    console.error(width,height,motion,errors,intended,await page.evaluate(()=>({
      tabTop:$("detailTabs").getBoundingClientRect().top,active:$("detailTabs").querySelector('[aria-pressed=true]')?.textContent,
      hit:document.elementFromPoint(innerWidth/2,$("backToList").getBoundingClientRect().top+20)?.outerHTML.slice(0,96),
      header:document.querySelector("header").getBoundingClientRect().bottom,
      view,pool:$("pool").value,levels:$("levelTabs").textContent,actual:$("name").textContent,chosen,rows:$("list").children.length,role:lastRows[chosen]?.player.role,
      y:scrollY,focus:document.activeElement.id,back:document.getElementById("backToList").getBoundingClientRect().top,
      row:document.querySelector('#list [aria-pressed="true"]')?.getBoundingClientRect().top
    })));
    throw e;
  }finally{await page.close()}
}
// Text-only enlargement stresses the report independently of viewport zoom.
async function enlargedText(browser){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:"reduce"});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  try{
    await page.goto(base+"#market");
    await page.locator("body.ready #list .line").first().tap();
    await page.locator(".fitOverview").waitFor();
    for(const width of [320,390,768,850,851,1280]){
      await page.setViewportSize({width,height:844});
      for(const percent of [100,125,150,200]){
        await page.evaluate(percent=>{
          document.documentElement.style.fontSize=16*percent/100+"px";
          const check=selector=>{
            const bad=[...document.querySelectorAll(selector)].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2);
            if(bad.length)throw Error("Overflow at "+innerWidth+"px "+percent+"%: "+bad.map(el=>
              el.id||el.className||el.textContent.slice(0,20)).join(", "));
          };
          check("#inspect,#detail,.quickStats,.quickStats>div,.fitOverview,.basisScores>div,.fitBrief button,.measureSwitch,.measureSwitch button,.fitSlices summary,#detailTabs button");
          for(const open of [true,false]){
            $("clubDates").open=open;
            if(open)check("#allDates button");
            if(document.documentElement.scrollWidth>innerWidth+1)
              throw Error("Page overflow at "+innerWidth+"px "+percent+"%, dates open="+open);
          }
        },percent);
      }
    }
    assert.deepEqual(errors,[]);
    console.log("Report and leadership dates fit six widths at four text scales");
  }finally{await page.close()}
}
(async()=>{
  const browser=await launch();
  try{
    await enlargedText(browser);
    await trial(browser,390,844,"reduce","targets");
    for(const [w,h] of [[320,568],[390,844],[844,390]])await trial(browser,w,h,"no-preference",true);
    for(const motion of ["reduce","no-preference"])
      for(const [w,h] of [[320,568],[390,844],[430,932],[768,1024],[844,390]])await trial(browser,w,h,motion);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
