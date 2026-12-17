"use strict";
// Read-only accessibility audit on an isolated local export. Never ship axe or page contents.
const fs=require("node:fs"),path=require("node:path");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
if(!base||new URL(base).hostname!=="127.0.0.1")throw Error("Run via research/qa_site.py");
(async()=>{
 const browser=await launch();
 try{
  const p=await browser.newPage({reducedMotion:"reduce"});
  const errors=[],results=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.addInitScript({path:require.resolve("../data/qa/access/node_modules/axe-core/axe.min.js")});
  await p.goto(base+"#market");
  await p.waitForSelector("body.ready");
  // Fail closed if the driver silently stops inspecting controls.
  const detects=await p.evaluate(async()=>{
    const probe=document.createElement("button");
    document.body.append(probe);
    const report=await axe.run(probe,{runOnly:["button-name"]});
    probe.remove();
    return report.violations.some(x=>x.id==="button-name");
  });
  if(!detects)throw Error("Accessibility probe was not detected");
  const views=await p.evaluate(()=>Object.keys(labels));
  for(const [width,scheme] of [[1366,"light"],[390,"dark"]]){
   await p.setViewportSize({width,height:880});
   await p.emulateMedia({colorScheme:scheme});
   for(const v of views){
    const part=["strategy","needs","control","home","deadline","roster"].includes(v)?"/111":v==="player"?"/592450%2FHitter":"";
    await p.goto(base+"#"+v+part);
    await p.waitForFunction(v=>document.body.dataset.section===v&&!document.querySelector('#fanDesk .officeNote[role=status]'),v);
    if(v==="market"){
      const filters=p.locator(".filters");
      if(!await filters.evaluate(el=>el.open))await filters.locator("summary").click();
    }
    const {issues,passed,review}=await p.evaluate(async()=>{
      const {violations,passes,incomplete}=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]},resultTypes:["violations"]});
      return {passed:passes.length,review:incomplete.map(r=>r.id),issues:violations.map(({id,impact,nodes})=>({id,impact,count:nodes.length,
        examples:nodes.slice(0,4).map(n=>[n.target.join(" "),n.failureSummary])}))};
    });
    if(!passed)throw Error("No applicable rules for "+v);
    results.push({width,v,issues,passed,review});
    console.log(width,v,issues.map(x=>x.id+" "+x.count).join(", ")||"pass");
    fs.writeFileSync(path.resolve(__dirname,"../data/qa/access/report.json"),JSON.stringify(results,null,2));
   }
  }
  if(errors.length)throw Error(errors.join("\n"));
  if(results.some(row=>row.issues.length))process.exitCode=1;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});