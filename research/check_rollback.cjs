"use strict";
// Only serve files from the two reviewed, disposable export directories.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const {chromium}=require("../data/qa/node_modules/playwright-core");
const root=process.argv[2];
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml"};
const builds={};
for(const key of ["previous","candidate"]){
  const dir=path.join(root,key);
  builds[key]=new Map(fs.readdirSync(dir).map(name=>[name,path.join(dir,name)]));
}
let live=builds.previous;
const server=http.createServer((req,res)=>{
  const name=new URL(req.url,"http://localhost").pathname.slice(1)||"index.html";
  if(!live.has(name)){res.writeHead(404);res.end();return}
  const headers={"Content-Type":types[path.extname(name)]||"text/plain",
    "Cache-Control":name.startsWith("data-")?"public,max-age=31536000,immutable":"no-store"};
  res.writeHead(200,headers);
  fs.createReadStream(live.get(name)).pipe(res);
});
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    const url="http://127.0.0.1:"+server.address().port+"/";
    const page=await browser.newPage();
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    const session=await page.context().newCDPSession(page);
    await session.send("Network.enable");
    let received=0;
    session.on("Network.loadingFinished",e=>received+=e.encodedDataLength);
    for(const key of ["previous","candidate","previous"]){
      live=builds[key];
      const marker=JSON.parse(fs.readFileSync(live.get("refresh.json")));
      received=0;
      const start=Date.now();
      if(page.url()==="about:blank")await page.goto(url+"#market");
      else await page.reload();
      await page.waitForSelector("#list .line");
      const elapsed=Date.now()-start;
      const data=await page.evaluate(()=>[snapshot.refresh.asOf,snapshot.dates.at(-1),Object.keys(orgs).length]);
      assert.deepEqual(data,[marker.asOf,marker.asOf,30]);
      console.log(key,marker.asOf,received,"wire bytes",elapsed,"ms to results");
      for(const name of ["current.js",".env","data/fit.sqlite3","data/shadow.sqlite3","data/prospective.sqlite3","research/run_daily.py",".git/config"]){
        assert.equal((await page.request.head(url+name)).status(),404);
      }
      await page.fill("#search","Aaron Judge");
      await page.locator("#suggest button").filter({hasText:"Aaron Judge"}).first().click();
      await page.waitForSelector("#detailTabs button");
      assert.equal(await page.locator("#name").innerText(),"Aaron Judge");
      await page.goBack();
      await page.waitForSelector("#list .line");
    }
    assert.deepEqual(errors,[]);
    console.log("Cold, replacement and rollback snapshots passed in one browser context.");
  }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
