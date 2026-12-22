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
  // SVG dropdown arrows and image-backed controls need an independent
  // color check. Keep these measurements separate from axe's findings.
  await p.addInitScript(()=>{
      const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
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
      window.qaContrast=(fg,...layers)=>{
        const a=luminance([fg]),b=luminance(layers);
        return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      };
  });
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
   for(const v of [...views,"market/metrics","market/metrics-empty"]){
    const section=v.split("/")[0];
    const part=["strategy","needs","control","home","deadline","roster"].includes(v)?"/111":v==="player"?"/592450%2FHitter":"";
    if(v!=="market/metrics-empty")await p.goto(base+"#"+section+part);
    await p.waitForFunction(v=>document.body.dataset.section===v&&!document.querySelector('#fanDesk .officeNote[role=status]'),section);
    if(v==="market"){
      const filters=p.locator(".filters");
      if(!await filters.evaluate(el=>el.open))await filters.locator("summary").click();
    }
    if(v==="compare"){
      await p.evaluate(()=>{
        const players=snapshot.players.filter(p=>p.discoverable!==false).sort((a,b)=>b.name.length-a.name.length);
        pickSlot(0,players[0]);
        pickSlot(1,players[1]);
      });
      for(const size of width===390?[320,390]:[768,1080,1366]){
        await p.setViewportSize({width:size,height:880});
        const links=p.locator(".slotValue .routeLink");
        if(await links.count()!==2)throw Error("Missing comparison links");
        for(const link of await links.all()){
          await link.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
          const active=await link.evaluate(el=>{
            const r=el.getBoundingClientRect();
            return r.height>=24&&r.left>=0&&r.right<=innerWidth&&
              getComputedStyle(el).textDecorationLine.includes("underline")&&
              el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
          });
          if(!active)throw Error("Comparison link inaccessible at "+size);
        }
      }
      await p.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
    }
    if(v.startsWith("market/")){
      if(v==="market/metrics"){
        await p.selectOption("#rolePick","Reliever");
        await p.locator("#list .line").first().click();
        const metrics=p.locator("#detailTabs button").filter({hasText:/^All metrics$/});
        await metrics.focus();
        await p.keyboard.press("Enter");
        await p.locator(".metricTable").waitFor();
        await p.locator('.metricExplorer [aria-busy="true"]').waitFor({state:"detached"});
        if(await p.locator(".metricTable tbody tr").count()<1)throw Error("No accessible report rows");
      }else{
        await p.locator(".metricTools input").fill("zzz-no-stat");
        await p.locator(".metricExplorer").getByText(/No matching stats/).waitFor();
      }
    }
    const {issues,passed,review}=await p.evaluate(async()=>{
      const {violations,passes,incomplete}=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]},resultTypes:["violations","incomplete"]});
      return {passed:passes.length,review:incomplete.map(r=>({id:r.id,count:r.nodes.length,examples:r.nodes.slice(0,5).map(n=>[n.target.join(" "),n.failureSummary])})),issues:violations.map(({id,impact,nodes})=>({id,impact,count:nodes.length,
        examples:nodes.slice(0,4).map(n=>[n.target.join(" "),n.failureSummary])}))};
    });
    if(!passed)throw Error("No applicable rules for "+v);
    const contrast=await p.evaluate(()=>{
      const ratios=[];
      for(const menu of document.querySelectorAll("select:enabled")){
        if(!menu.getClientRects().length)continue;
        const css=getComputedStyle(menu);
        if(!css.backgroundImage.includes("data:image/svg+xml"))continue;
        // The icon is at the right, outside the padded text area.
        ratios.push(qaContrast(css.color,css.backgroundColor));
      }
      const jump=document.getElementById("quickResults");
      if(jump?.getClientRects().length){
        const css=getComputedStyle(jump);
        if(css.fontSize==="0px")ratios.push(qaContrast(css.color,"white",css.backgroundColor));
      }
      return {controls:ratios.length,minimum:ratios.length?Math.min(...ratios):null};
    });
    if(contrast.minimum!=null&&contrast.minimum<4.5)throw Error("Low control contrast "+v+" "+contrast.minimum);
    results.push({width,v,issues,passed,review,contrast});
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
      const original=hero.style.getPropertyValue("--team");
      hero.append(probe);
      probe.style.backgroundColor="var(--team-end)";
      const fg=getComputedStyle(el).color;
      const worst=Object.values(clubCodes).map(([code,color])=>{
        hero.style.setProperty("--team",color);
        const layers=[getComputedStyle(probe).backgroundColor,getComputedStyle(hero,"::after").color];
        const button=qaContrast(fg,...layers,getComputedStyle(el).backgroundColor);
        const copy=[...hero.querySelectorAll("h2,p,summary")].map(n=>qaContrast(getComputedStyle(n).color,...layers));
        return {code,ratio:Math.min(button,...copy)};
      }).sort((a,b)=>a.ratio-b.ratio)[0];
      hero.style.setProperty("--team",original);
      probe.remove();
      return worst;
    });
    console.log("Team header and shortcut",hover?"hover":"default",worst.code,worst.ratio.toFixed(2));
    if(worst.ratio<4.5)throw Error("Low team shortcut contrast");
  }
  if(errors.length)throw Error(errors.join("\n"));
  if(results.some(row=>row.issues.length))process.exitCode=1;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});