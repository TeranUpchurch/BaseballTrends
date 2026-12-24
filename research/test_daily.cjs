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
test("Distinguish new availability from rank changes and handle first visits",()=>{
  const now={date:"2026-12-13",signals:{free:[4,5,6],trades:["B","C","A"],needs:{SP:{score:77,war:0},C:{score:22,war:1}}}};
  const prior={date:"2026-12-09",signals:{free:[4,7],trades:["A","B"],needs:{SP:{score:72,war:1},C:{score:45,war:0}}}};
  const pool=[{id:4,marketEvent:["2026-12-09"]},{id:5},{id:6,marketEvent:["2026-12-12"]}];
  const result=daily.signals(prior,now,pool,"2026-11-14");
  assert.deepEqual(result.fresh.map(p=>p.id),[5,6]);
  assert.deepEqual(result.trades.map(t=>t.rising),[true,true,false]);
  assert.deepEqual(result.needs.map(n=>n.delta),[-23,5]);
  for(const old of [null,{}, {signals:{}}]){
    const first=daily.signals(old,now,pool,"2026-11-14");
    assert.equal(first.since,null);
    assert.deepEqual(first.fresh.map(p=>p.id),[4,6]);
    assert(!first.trades.some(t=>t.rising));
  }
  for(const war of ["7",undefined,null]){
    const damaged=structuredClone(prior);
    damaged.signals.needs.SP.war=war;
    const result=daily.signals(damaged,now,pool,"2026-11-14");
    assert.deepEqual(result.needs.map(n=>n.delta),[-23,null]);
  }
  const unchanged=daily.signals(now,now,pool,"2026-11-14");
  assert.equal(unchanged.fresh.length,0);
  assert(!unchanged.trades.some(t=>t.rising));
  assert(!unchanged.needs.some(n=>n.delta));
});

test("a later verified market entry can return a previously available player",()=>{
  const prior={date:"2026-12-09",ids:[],signals:{free:[1,2,3,4,5,6,7],trades:[],needs:{}}};
  const today={date:"2026-12-13",signals:{...prior.signals}};
  const players=[
    {id:1,marketEvent:["2026-12-12","Released"]},
    {id:2,marketEvent:["2026-12-13","Declared Free Agency"]},
    {id:3,marketEvent:["2026-12-09","Released"]},
    {id:4,marketEvent:["2026-12-08","Declared Free Agency"]},
    {id:5,marketEvent:["2026-12-11","Outrighted"]},
    {id:6,marketEvent:["2026-12-15","Released"]},
    {id:7}
  ];
  const result=daily.signals(prior,today,[...players,players[0]],"2026-11-14");
  assert.deepEqual(result.fresh.map(p=>p.id),[1,2]);
  const stories=daily.highlights({date:today.date,prior,events:[],fits:result.fresh.map(player=>({player,score:80}))});
  assert.deepEqual(stories.map(s=>s.verb),["declared free agency","was released"]);
  assert.equal(daily.signals(today,today,players,"2026-11-14").fresh.length,0);
});

test("invalid saved days cannot block a briefing or hide a good earlier visit",()=>{
  const prior={date:"2024-02-29",ids:[],top:[]};
  for(const date of ["2026-00-01","2026-02-29","2026-12-32",["2026-02-28"]]){
    const current={...prior,date};
    const next=daily.update(JSON.stringify({prior,current}),"2026-12-03",[],[]);
    assert.deepEqual(next.prior,prior);
    assert.equal(daily.update(JSON.stringify({prior,current}),"2024-01-01",[],[]),null);
    assert.equal(daily.update(JSON.stringify({current}),"2026-12-03",[],[]).prior,null);
  }
});

test("a malformed prior event list or scope cannot break a new briefing",()=>{
  const today={date:"2026-12-02",ids:[],top:[]};
  for(const bad of [{recent:{}},{scope:{teams:42,players:[]}}]){
    const current={...today,...bad};
    const next=daily.update(JSON.stringify({current}),"2026-12-03",[],[]);
    assert.equal(next.prior,null);
    assert.equal(next.current.date,"2026-12-03");
  }
});
