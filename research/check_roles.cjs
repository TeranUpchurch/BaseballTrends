"use strict";
// Local only. Compare independent contexts so percentile and similarity caches cannot mask missing inputs.
const assert=require("node:assert/strict");
const launch=require("./qa_browser.cjs");
const base=process.env.BT_TEST_BASE;
assert.equal(new URL(base).hostname,"127.0.0.1");

async function sample(browser,role,full){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  try{
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(()=>{window.requestIdleCallback=undefined});
    await page.goto(base+"#market");
    await page.waitForSelector("body.ready #list .line");
    await page.selectOption("#marketRegion","domestic");
    const index=await page.evaluate(async({role,full})=>{
      // Exercise role packs directly. check_reports covers winner files.
      for(const leader of marketLeaders.values())delete leader.path;
      if(full){
        // Independent oracle. Reconstruct ordinary records from the same file
        // so a column-index error cannot appear on both sides of this replay.
        hitterTable=()=>null;
        await loadPeers();
      }
      return lastRows.findIndex(r=>r.score!=null&&r.player.role===role);
    },{role,full});
    assert(index>=0&&index<30,role+" not on first page");
    await page.locator("#list .line").nth(index).click();
    await page.waitForSelector("#detailTabs button");
    const tabs=await page.evaluate(()=>[...$("detailTabs").children].map(t=>t.textContent));
    const content=[];
    for(const tab of ["Fit","Stats","All metrics","Similar","Trends","Bio & pay"]){
      if(!tabs.includes(tab))continue;
      content.push(await page.evaluate(tab=>{
        [...$("detailTabs").children].find(t=>t.textContent===tab).click();
        return $("detail").textContent;
      },tab));
    }
    assert(content.length>=4);
    const result=await page.evaluate(async({role,full})=>{
      if(full?!!snapshot.peerAssets:(!snapshot.peerAssets||peerPaths(role,true).length))throw Error("Unexpected load state");
      const rows=lastRows.filter(r=>r.player.role===role);
      // Exercise every sparse report before fetching any rich measurements.
      const rich=r=>Number(Boolean(Object.keys(r.player.fg||{}).length));
      rows.sort((a,b)=>rich(a)-rich(b));
      const digest=async value=>{
        const bytes=new TextEncoder().encode(JSON.stringify(value));
        return [...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].join(".");
      };
      const records=[];
      for(const row of rows){
        if(rich(row)&&snapshot.peerAssets?.[role])await loadPeers(role);
        const p=row.player;
        const fit=row.expand?.()??row;
        const metrics=metricKeys(p).map(key=>[key,statValue(p,key),metricRank(p,key)]);
        const similar=WideFit.similar(p,"complete",{}).map(r=>[profileKey(r.q),r.n,r.score]);
        const details=[profileKey(p),row.org,row.score,fit.score,fit.columns,fit.average,fit.counts,
          fit.gaps,fit.size,fit.ids?[...fit.ids]:[],metrics,similar];
        records.push(await digest(details));
      }
      return {rows:rows.length,digest:await digest(records)};
    },{role,full});
    assert.deepEqual(errors,[]);
    return {result,tabs,content};
  }finally{await page.close()}
}
(async()=>{
  const browser=await launch();
  try{
    for(const role of ["Hitter","Starter","Reliever"]){
      const first=await sample(browser,role,false);
      const second=await sample(browser,role,true);
      assert.deepEqual(first.result,second.result,role+" comparison data mismatch");
      assert.deepEqual(first.tabs,second.tabs);
      assert(JSON.stringify(first.content)===JSON.stringify(second.content),role+" report mismatch");
      console.log(role,first.result.rows,"reports and similarity rankings match full data,",first.content.length,"sample tabs");
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
