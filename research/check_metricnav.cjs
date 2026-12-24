"use strict";
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");
(async()=>{
  const browser=await launch();
  try{
    for(const width of [320,1366]){
      const p=await browser.newPage({viewport:{width,height:width===320?568:880},hasTouch:true});
      p.setDefaultTimeout(15000);
      const errors=[];
      p.on("pageerror",e=>errors.push(e.message));
      await p.goto(base+"#market");
      await p.waitForSelector("body.ready");
      await p.selectOption("#rolePick","Reliever");
      await p.locator("#list .line").first().click();
      await p.locator("#detailTabs button").filter({hasText:/^All metrics$/}).click();
      const table=p.locator(".metricTable");
      const ready=async()=>{
        await table.waitFor();
        await p.locator('.metricExplorer [aria-busy="true"]').waitFor({state:"detached"});
      };
      await ready();
      const input=p.locator(".metricTools input"),menus=p.locator(".metricTools select");
      const checkFocus=async()=>assert(await input.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return el===document.activeElement&&el===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      }),"stat search hidden or unfocused");
      const club=await menus.first().inputValue();
      assert(club);
      const name=await menus.first().locator("option:checked").innerText();
      assert((await table.getAttribute("aria-label")).includes(name));
      await menus.last().selectOption("alpha");
      await p.locator(".metricExplorer .measureSwitch button").last().click();
      const rows=await table.locator("tbody tr").count();
      assert(rows>24);
      const back=p.getByRole("button",{name:"Back to stat filters"});
      if(width===320)await back.tap();else await back.press("Enter");
      await checkFocus();
      const group=p.locator(".metricTools .pickStat");
      await group.click();
      await p.click('.pickerOption[data-key="FanGraphs"]');
      await ready();
      assert((await table.locator("tbody tr").count())<rows);
      await input.fill("zzz-no-stat");
      assert(!await back.count());
      await p.getByRole("button",{name:"Clear stat filters"}).click();
      await ready();
      await checkFocus();
      assert.equal(await table.locator("tbody tr").count(),rows);
      assert.match(await group.getAttribute("aria-label"),/All metrics/);
      assert.equal(await menus.first().inputValue(),club);
      assert.equal(await menus.last().inputValue(),"alpha");
      assert.match(await table.getAttribute("aria-label"),/raw stats/);
      assert.deepEqual(errors,[]);
      console.log(width,rows,"rows, stat search return and recovery passed");
      await p.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
