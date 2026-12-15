"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const Daily=require("../preview/daily.js");

const date="2026-12-14",club=136;
const prior={date:"2026-12-13",ids:[],recent:[],scope:{players:[2],teams:[club]}};
const signing={id:15,playerId:1,toOrg:club,date,type:"Signed as Free Agent"};
const watched={...signing,id:16,playerId:2,toOrg:111,date:"2026-12-10"};
const other={...signing,id:17,playerId:3,toOrg:111};
const fit={player:{id:4,marketEvent:[date,"Released"]},score:85};
const incoming={deal:{a:{p:{id:5}}},rank:2,previous:7,rising:true};
test("watched moves lead, duplicates collapse, and late reports retain their dates",()=>{
  const request={date,club,prior,watched:new Set([2]),events:[other,signing,watched,watched,{...watched,id:90,type:"Assigned"}],
    fits:[fit,{player:{id:1},score:90}],trades:[incoming,{...incoming,rising:false}]};
  const rows=Daily.highlights(request);
  assert.deepEqual(rows.map(r=>r.id),[2,1,3,4,5]);
  assert.equal(rows[0].date,watched.date);
  assert(rows[0].saved&&rows[0].late);
  assert.equal(rows[0].verb,"signed");
  const [listing]=Daily.highlights({date,prior,events:[],fits:[{player:{id:12,marketEvent:["2026-11-01","Released"]},score:77}]});
  assert.equal(listing.verified,false);
  assert(rows[3].verified);
  assert.deepEqual(rows,Daily.highlights({...request,events:request.events.slice().reverse()}));
});

test("show only supported changes with separate coverage and free agency labels",()=>{
  const request={date,club,events:[],needs:[{pos:"SP",delta:-8},{pos:"RF",delta:null},{pos:"SS",delta:0}],
    fits:[fit,{player:{id:6},score:80},{player:{id:7},score:null},
          {player:{id:8,marketEvent:["2026-12-15","Released"]},score:95}]};
  const rows=Daily.highlights(request);
  assert.deepEqual(rows.map(r=>r.id),["SP",4,6]);
  assert.equal(rows[2].verified,false);
  assert.equal(rows[2].date,date);
  assert.deepEqual(Daily.highlights({events:[],date}),[]);
});

test("neutral league order is stable and never includes future events",()=>{
  const events=[other,signing,{...signing,id:18,playerId:12,date:"2026-12-15"}];
  assert.deepEqual(Daily.highlights({events,date}).map(t=>t.id),[1,3]);
  const published="2026-12-14T15:00:00Z";
  assert(!Daily.stale(published,Date.parse("2026-12-15T18:00:00Z")));
  assert(Daily.stale(published,Date.parse("2026-12-16T15:00:00Z")));
});
