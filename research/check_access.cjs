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
      const {violations,passes,incomplete}=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]},resultTypes:["violations","incomplete"]});
      return {passed:passes.length,review:incomplete.map(r=>({id:r.id,count:r.nodes.length,examples:r.nodes.slice(0,5).map(n=>[n.target.join(" "),n.failureSummary])})),issues:violations.map(({id,impact,nodes})=>({id,impact,count:nodes.length,
        examples:nodes.slice(0,4).map(n=>[n.target.join(" "),n.failureSummary])}))};
    });
    if(!passed)throw Error("No applicable rules for "+v);
    results.push({width,v,issues,passed,review});
    console.log(width,v,issues.map(x=>x.id+" "+x.count).join(", ")||"pass");
    fs.writeFileSync(path.resolve(__dirname,"../data/qa/access/report.json"),JSON.stringify(results,null,2));
   }
  }
  // A gradient cannot be assessed by axe alone. Measure the bright endpoint
  // under the desktop watermark, including the normal and hovered buttons.
  await p.setViewportSize({width:1366,height:880});
  await p.goto(base+"#home/136");
  const shortcut=p.locator(".dailyShortcuts button").first();
  await shortcut.waitFor();
  await p.mouse.move(0,0);
  for(const hover of [false,true]){
    if(hover)await shortcut.hover();
    const worst=await shortcut.evaluate(el=>{
      const hero=el.closest(".fanHero"),probe=document.createElement("span");
      const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
      const original=hero.style.getPropertyValue("--team");
      hero.append(probe);
      probe.style.backgroundColor="var(--team-end)";
      const luminance=colors=>{
        ctx.clearRect(0,0,1,1);
        for(const color of colors){ctx.fillStyle=color;ctx.fillRect(0,0,1,1);}
        const rgb=ctx.getImageData(0,0,1,1).data;
        if(rgb[3]!==255)throw Error("Missing opaque background");
        return [.2126,.7152,.0722].reduce((sum,w,i)=>{
          const x=rgb[i]/255;
          return sum+w*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
        },0);
      };
      const fg=luminance([getComputedStyle(el).color]);
      const worst=Object.values(clubCodes).map(([code,color])=>{
        hero.style.setProperty("--team",color);
        const bg=luminance([getComputedStyle(probe).backgroundColor,
          getComputedStyle(hero,"::after").color,getComputedStyle(el).backgroundColor]);
        return {code,ratio:(fg+.05)/(bg+.05)};
      }).sort((a,b)=>a.ratio-b.ratio)[0];
      hero.style.setProperty("--team",original);
      probe.remove();
      return worst;
    });
    console.log("Team shortcut",hover?"hover":"default",worst.code,worst.ratio.toFixed(2));
    if(worst.ratio<4.5)throw Error("Low team shortcut contrast");
  }
  if(errors.length)throw Error(errors.join("\n"));
  if(results.some(row=>row.issues.length))process.exitCode=1;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});