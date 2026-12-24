"use strict";
// Axe flags rows below the fold as obscured. Assess them in visible batches.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
async function auditRows({panel,selector,head}){
  const list=document.querySelector(panel),rows=[...list.querySelectorAll(selector)];
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  list.scrollIntoView({block:"center",behavior:"instant"});
  await frame();
  const bounds=list.getBoundingClientRect(),header=document.querySelector("header").getBoundingClientRect();
  const inset=head?list.querySelector(head).getBoundingClientRect().height:0;
  const top=Math.max(header.bottom,bounds.top+inset),bottom=Math.min(innerHeight,bounds.bottom);
  const problems=[];
  let start=0,passed=0;
  while(start<rows.length){
    list.scrollTop+=rows[start].getBoundingClientRect().top-top-2;
    await frame();
    const batch=[];
    for(const row of rows.slice(start)){
      const r=row.getBoundingClientRect();
      if(r.top<top-1||r.bottom>bottom+1)break;
      if(!row.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))throw Error("Covered row "+row.innerText);
      batch.push(row);
    }
    if(!batch.length)throw Error("No visible rows at "+start+" "+[top,bottom,rows[start].getBoundingClientRect().top]);
    const report=await axe.run({include:batch},{runOnly:["color-contrast"],resultTypes:["passes","incomplete","violations"]});
    passed+=report.passes.flatMap(rule=>rule.nodes).length;
    for(const rule of [...report.incomplete,...report.violations]){
      for(const n of rule.nodes)problems.push([n.target.join(" "),n.failureSummary]);
    }
    start+=batch.length;
  }
  return {start,passed,count:problems.length,examples:problems.slice(0,2)};
}

(async()=>{
  const browser=await launch();
  try{
    const p=await browser.newPage({reducedMotion:"reduce"});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.addInitScript({path:require.resolve("../data/qa/access/node_modules/axe-core/axe.min.js")});
    for(const [width,colorScheme] of [[1366,"light"],[390,"dark"]]){
      await p.setViewportSize({width,height:880});
      await p.emulateMedia({colorScheme});
      for(const route of ["transform/694973","mechanics","growth/592450","parks/592450"]){
        await p.goto(base+"#"+route);
        await p.waitForFunction(view=>document.body.dataset.section===view&&document.querySelector(".labRank"),route.split("/")[0]);
        const result=await p.evaluate(auditRows,{panel:".labList",selector:".labRank"});
        console.log(width,route,result);
        const expected=route==="mechanics"?await p.locator(".labList").evaluate(el=>Number(el.previousElementSibling.textContent.match(/(\d+) clubs/)[1])):30;
        assert.equal(result.start,expected);
        assert(result.passed>=expected*3);
        assert.equal(result.count,0);
      }
    }
    // On desktop the table has its own scrollport and sticky column labels.
    await p.setViewportSize({width:1366,height:880});
    await p.goto(base+"#market");
    await p.selectOption("#rolePick","Reliever");
    await p.locator("#list .line").first().click();
    await p.locator("#detailTabs button").filter({hasText:/^All metrics$/}).click();
    await p.locator(".metricTable").waitFor();
    await p.locator('.metricExplorer [aria-busy="true"]').waitFor({state:"detached"});
    const expected=await p.locator(".metricTable tbody tr").count();
    assert(expected>0);
    for(const colorScheme of ["light","dark"]){
      await p.emulateMedia({colorScheme});
      const result=await p.evaluate(auditRows,{panel:"#inspect",selector:".metricTable tbody tr",head:".metricTable thead"});
      console.log("All metrics",colorScheme,result);
      assert.equal(result.start,expected);
      assert(result.passed>=expected*4);
      assert.equal(result.count,0);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
