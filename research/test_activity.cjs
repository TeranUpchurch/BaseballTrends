"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const {DatabaseSync} = require("node:sqlite");

(async()=>{
  const worker = (await import("./activity/worker.mjs")).default;
  const db = new DatabaseSync(":memory:");
  db.exec(fs.readFileSync(__dirname+"/activity/0000_daily_activity.sql","utf8"));
  const env = {DB:db,ASSETS:{fetch:()=>new Response("homepage")}};
  const origin = "https://example.test";
  function post(path,extra={},body) {
    const headers = {Origin:origin,"Sec-Fetch-Site":"same-origin",...extra};
    return worker.fetch(new Request(origin+"/activity/"+path,{method:"POST",headers,body}),env);
  }
  assert.equal(await (await worker.fetch(new Request(origin),env)).text(),"homepage");
  assert.equal((await worker.fetch(new Request(origin+"/activity/load"),env)).status,404);
  assert.equal((await post("load?query=x")).status,404);
  assert.equal((await post("other")).status,404);
  assert.equal((await post("load",{Origin:"https://other.test"})).status,403);
  assert.equal((await post("load",{},"ignored")).status,400);
  await post("load",{"Sec-GPC":"1"});
  await post("load",{DNT:"1"});
  assert.equal(db.prepare("SELECT count(*) AS n FROM daily_activity").get().n,0);
  for (const key of ["load","market","player","roster","system","target","international","transactions","profile","profile"]) {
    assert.equal((await post(key)).status,204);
  }
  const rows = db.prepare("SELECT * FROM daily_activity").all();
  assert.equal(rows.length,1);
  assert.match(rows[0].day_utc,/^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(Object.values(rows[0]).slice(1),[1,1,1,1,1,1,1,1,2]);
  db.close();
  assert.equal((await post("load")).status,503);
  console.log("Activity tests passed.");
})().catch(e=>{console.error(e);process.exitCode=1;});
