"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const daily=require("../preview/daily.js");
test("Daily comparisons stay stable through reloads and skipped days",()=>{
  const then="2026-12-01",now="2026-12-04";
  const today=[{date:now,id:4}],last=[{date:then,id:1}];
  const older=daily.update(null,then,last,[["h",90],["j",87],["l",83]]);
  const latest=daily.update(JSON.stringify(older),now,today,[["j",92],["k",90],["l",82]]);
  const repeat=daily.update(JSON.stringify(latest),now,today,latest.current.top);
  assert.deepEqual(latest,repeat);
  assert.deepEqual([...daily.changes(repeat)],[["j","↑ 1 from #2"],["k","New to top five"],["l","-1.0 fit"]]);
  const moves=[...today,...last,{id:3,date:then},{id:5,date:"2026-11-27"}];
  assert.deepEqual(daily.select(moves,now,"new",repeat.prior).map(t=>t.id),[4,3]);
  assert.equal(daily.select(moves,now,"7").length,3);
  assert.equal(daily.select(moves,now,"30").length,4);
  assert.equal(daily.update(JSON.stringify(latest),then,[],[]),null);
  assert.equal(daily.changes(daily.update("{",now,[],[])).size,0);
});

test("Multiple same-day moves stay together without hiding their details",()=>{
  const items=[{playerId:42,date:"2026-12-09"},{playerId:42,date:"2026-12-09"},{playerId:42,date:"2026-12-08"}];
  assert.deepEqual(daily.group(items).map(g=>g.length),[2,1]);
});
