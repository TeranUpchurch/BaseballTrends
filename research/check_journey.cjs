"use strict";
const launch=require("./qa_browser.cjs");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await launch();
 const base=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":process.env.BT_TEST_BASE||"http://127.0.0.1:53325/";
 try{
  const p=await browser.newPage();
  p.setDefaultTimeout(60000);
  const errors=[],requests=[];
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  p.on("request",r=>{if(/data-(parks|transform)-/.test(r.url()))requests.push(r.url())});
  p.on("requestfailed",r=>{if(!r.url().includes("data-parks-"))console.error(r.url(),r.failure())});
  await p.goto(base+"#market");
  await p.waitForSelector("#list .line");
  const ids=await p.evaluate(()=>Object.keys(orgs));
  for(const [i,id] of ids.entries()){
    const width=[390,1280,320,768,1081,1440][i%6];
    await p.setViewportSize({width,height:844});
    await p.goto(base+"#home/"+id);
    const role=["","Pitchers","Hitter","Starter","Reliever"][i%5];
    await p.waitForFunction(id=>document.querySelector('[aria-label="Dashboard team"]')?.value===id,id);
    await p.selectOption('[aria-label="Target role"]',role);
    const top=await p.locator(".fanCard").filter({hasText:"Available MLB fits"}).locator(".fanScore").allTextContents();
    assert(top.length>0);
    const ranking=p.getByText("See full ranking →");
    await ranking.scrollIntoViewIfNeeded();
    const y=await p.evaluate(()=>scrollY);
    await ranking.click();
    await p.waitForFunction(id=>view==="market"&&$("target").value===id&&$("list").querySelector(".line")&&
      !$("list").closest('[aria-busy="true"]')&&lastRows.some(r=>r.score!=null&&Number(r.org)===Number(id)),id);
    const board=await p.evaluate(()=>[role,preset,$("target").value,lastRows.slice(0,5).filter(r=>r.score!=null).map(r=>r.score.toFixed(1))]);
    assert.deepEqual(board,[role||"All roles","complete",id,top]);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(i<6){
      await p.locator("#list .line").first().click();
      const summary=p.locator(".fitBrief button");
      for(const n of [0,1]){
        const selected=await summary.nth(n).locator("strong").innerText();
        await summary.nth(n).click();
        assert((await p.evaluate(()=>document.activeElement.textContent)).includes(selected));
        await p.waitForSelector(".fitSlices details[open] table");
      }
      const tab=name=>p.locator("#detailTabs").getByRole("button",{name,exact:true}).click();
      await p.locator(".measureSwitch button").last().click();
      await tab("All metrics");
      assert.equal(await p.locator(".measureSwitch button").last().getAttribute("aria-pressed"),"true");
      assert.match(await p.locator(".metricTable tbody th").first().innerText(),/Percentile/);
      assert(await p.evaluate(()=>$("inspect").scrollWidth<=$("inspect").clientWidth));
      await p.locator(".measureSwitch button").first().click();
      await tab("Fit");
      assert.equal(await p.locator(".measureSwitch button").first().getAttribute("aria-pressed"),"true");
      assert(await p.evaluate(()=>$("inspect").scrollWidth<=$("inspect").clientWidth));
    }
    await p.locator(".briefBack").click();
    await p.waitForSelector('[data-brief-key="ranking"]:focus');
    assert.equal(await p.getByLabel("Dashboard team").inputValue(),id);
    assert.equal(await p.getByLabel("Target role").inputValue(),role);
    assert(Math.abs(await p.evaluate(()=>scrollY)-y)<3);
  }
  assert.equal(requests.length,0);
  let blocked=true;
  await p.route(/data-parks-.*\.json$/,r=>{
    if(!blocked)return r.continue();
    blocked=false;return r.abort();
  });

  await p.goto(base+"#parks/592450");
  await p.getByText("Retry",{exact:true}).click();
  await p.waitForSelector("[aria-label='Rank parks by']");
  await p.goto(base+"#transform/694973");
  await p.waitForSelector(".labRank");
  assert.equal(await p.locator(".labRank").count(),30);
  await p.goto(base+"#parks/592450");
  await p.waitForSelector("[aria-label='Rank parks by']");
  assert.equal(requests.length,3);
  assert.deepEqual(errors,[]);
  console.log("30 team handoffs, 5 roles, 6 widths, category links, cold load, failure recovery and study reuse passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
