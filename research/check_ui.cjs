// Optional local smoke test. Run with the development preview on port 53324.
const assert = require("node:assert/strict");
const {chromium} = require("../data/qa/node_modules/playwright-core");
(async () => {
  const browser = await chromium.launch({channel:"chrome", headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1395,height:960}, colorScheme:"dark", reducedMotion:"reduce"});
    const errors = [];
    page.on("pageerror",e=>{errors.push(e.message); console.error(e.message);});
    page.setDefaultTimeout(6000);
    const activity = process.argv.includes("--activity");
    const events = [];
    page.on("response",res=>{
      if(res.url().includes("/activity/"))events.push([res.url().split("/").pop(),res.status()]);
    });
    await page.goto(activity?"http://127.0.0.1:53325/":"http://127.0.0.1:53324/");
    await page.waitForSelector("body.ready");
    const palette = ()=>page.locator("html").getAttribute("data-palette");
    assert.equal(await palette(),"dark");
    await page.emulateMedia({colorScheme:"light"});
    await page.waitForSelector('html[data-palette=light]');
    await page.click('[data-theme="dark"]');
    await page.reload();
    assert.equal(await palette(),"dark");
    await page.click('[data-theme="system"]');
    assert.equal(await palette(),"light");
    assert.equal(await page.inputValue("#target"),"");
    assert.equal(await page.inputValue("#source"),"");
    assert.equal(await page.inputValue("#marketMode"),"best");
    assert.equal(await page.locator(".percentileRail").count(),3);
    assert.equal(await page.locator(".basisScores strong").count(),2);
    assert.equal(await page.innerText(".basisScores .inUse strong"),await page.locator(".line .number").first().innerText());
    const download=page.waitForEvent("download");
    await page.click("#download");
    const file=await download;
    const csv=require("node:fs").readFileSync(await file.path(),"utf8");
    assert(csv.startsWith('\uFEFF"Order","Player"'));
    assert(csv.split("\r\n").length>11);
    await file.delete();
    await page.click("#savePlayer");
    const first=await page.innerText("#name");
    await page.locator(".line").first().focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.click("#savePlayer");
    assert.equal(await page.innerText("#savedCount"),"2");
    await page.click('[data-view="shortlist"]');
    await page.reload();
    await page.waitForSelector(".line");
    assert.equal(await page.locator(".line").count(),2);
    assert((await page.innerText("#list")).includes(first));
    await page.selectOption("#target",{index:2});
    assert.match(await page.innerText("#boardTitle"),/^Shortlist for /);
    await page.selectOption("#basis","acquisitions");
    const count=await page.locator(".basisScores .inUse").count();
    if(count)assert.match(await page.innerText(".basisScores .inUse"),/days/);
    await page.selectOption("#basis","system");
    await page.selectOption("#target","");
    await page.click("#savePlayer");
    await page.click("#savePlayer");
    assert(await page.isVisible("#prompt"));
    assert.equal(await page.innerText("#savedCount"),"0");
    await page.click('[data-view="international"]');
    assert.equal(await page.innerText("#boardTitle"),"Best international fits");
    await page.click('[data-view="market"]');
    await page.selectOption("#marketMode","target");
    assert(await page.isVisible("#prompt"));
    await page.selectOption("#marketMode","best");
    await page.click('[data-view="system"]');
    assert(await page.isVisible("#prompt"));
    await page.selectOption("#source",{index:1});
    await page.selectOption("#target",{index:1});
    assert.match(await page.innerText("#prompt"),/different/);
    await page.selectOption("#target",{index:2});
    const source=await page.inputValue("#source");
    await page.click("#swapClubs");
    assert.equal(await page.inputValue("#target"),source);
    await page.click("#swapClubs");
    await page.click("#viewMatches");
    await page.selectOption("#pageSize","30");
    await page.click("#viewMatches");
    const scroll = id=>page.locator(id).evaluate(el=>[el.scrollTop,el.scrollHeight-el.clientHeight]);
    for (const id of ["#list","#inspect"]) {
      const other = id==="#list"?"#inspect":"#list";
      const before = await scroll(other);
      await page.locator(id).hover();
      await page.mouse.wheel(0,3000);
      await page.waitForFunction(sel=>document.querySelector(sel).scrollTop>0,id);
      assert.deepEqual(await scroll(other),before);
    }
    await page.locator("#list button").last().click();
    assert.equal((await scroll("#inspect"))[0],0);
    await page.click("#next");
    assert.equal((await scroll("#list"))[0],0);
    await page.click('[data-view="player"]');
    await page.click("#findPlayer");
    await page.keyboard.type("Ohtani");
    await page.waitForSelector("#suggest button");
    await page.keyboard.press("Enter");
    assert.match(await page.innerText("#boardTitle"),/Ohtani/);
    await page.click('[data-theme="dark"]');
    for(const width of [390,320]){
      await page.setViewportSize({width,height:792});
      for(const section of ["international","transactions","player","roster","target","system","market"]){
        await page.selectOption("#mobileView",section);
        assert(await page.isVisible(".work"),section);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),section+" overflows at "+width);
        assert.equal((await scroll("#list"))[1],0);
        assert(await page.locator("#inspect").evaluate(el=>el.scrollWidth<=el.clientWidth),section+" clips profile at "+width);
      }
    }
    await page.locator("#list button").first().click();
    await page.click("#backToList");
    assert.equal(await page.locator("#list button").first().evaluate(el=>el===document.activeElement),true);
    if(activity){
      await page.locator("footer summary").click();
      await page.check("#optOut");
      await page.waitForLoadState("networkidle");
      assert(events.some(([name])=>name==="profile"));
      assert(events.every(([name,status])=>status===204 && !name.includes("?")));
      const count=events.length;
      await page.reload({waitUntil:"networkidle"});
      assert.equal(events.length,count);
    }
    assert.deepEqual(errors,[]);
    console.log("Desktop, mobile, appearance, navigation and scrolling checks passed.");
  } finally {await browser.close();}
})().catch(e=>{console.error(e); process.exitCode=1;});
