const {test}=require("node:test");
const assert=require("node:assert/strict");
const Daily=require("../preview/daily.js");
const Office=require("../preview/office.js");

const first="2026-12-13",next="2026-12-16";
const season=2026,club=111;
const arm=(id,org,sample,war)=>({id,org,role:"Starter",level:"MLB",performanceYear:season,sample,fg:{WAR:war}});
const ace=arm(1,club,200,1),other=arm(2,136,400,2);
const signing={...arm(3,club,350,2),salary:null};
const prospect={...arm(4,136,0,null),level:"AAA"};
const fallback={...arm(5,club,500,4),performanceYear:2025};
const before=[ace,other,prospect,fallback];
const after=[ace,other,signing,{...prospect,org:club},fallback];
const signed={id:11,date:next,playerId:3,type:"Signed as Free Agent",toOrg:club};
const trade={id:12,date:next,playerId:4,type:"Trade",fromOrg:136,toOrg:club};
const free={id:6,level:"MLB",marketEvent:[next,"Declared Free Agency"]};
const context={season,club,completedAt:next+"T15:00:00Z"};
function observe(raw,date,players,available,meta){
  const depth=Office.depth(players,[club,136],season)[meta.club];
  const signals=Daily.capture(available,["4/Starter"],depth);
  return Daily.update(raw,date,[signed,trade,signed],[],signals,meta);
}

test("watched signing is counted once, with distinct trades and no future moves",()=>{
  const watched=new Set([3]);
  const events=[signed,trade,signed,{...signed,id:13,date:"2026-12-17"}];
  const rows=Daily.select(events,next,"new",{date:first,ids:[]});
  assert.deepEqual(rows.map(m=>m.id),[11,12]);
  assert.equal(rows.filter(t=>watched.has(t.playerId)).length,1);
  assert.deepEqual(Daily.select(events,next,"7").map(t=>t.id),[11,12]);
});

test("a two-club signing changes current MLB need without counting the prospect or fallback workload",()=>{
  const start=observe(null,first,before,[signing],{...context,completedAt:first+"T12:00:00Z"});
  const latest=observe(JSON.stringify(start),next,after,[free,free],context);
  const {fresh,needs}=Daily.signals(latest.prior,latest.current,[free,free],first);
  assert.deepEqual(fresh.map(p=>p.id),[6]);
  assert.deepEqual(latest.current.ids,[11,12]);
  const sp=needs.find(n=>n.pos==="SP");
  assert.equal(sp.then.sample,200);
  assert.equal(sp.now.sample,550);
  assert.equal(sp.now.war,3);
  assert.equal(sp.delta,-50);
  const raw=JSON.stringify(latest);
  assert.deepEqual(observe(raw,next,after,[free],context),latest);
  const correction={...context,completedAt:next+"T17:00:00Z"};
  const revised=observe(raw,next,before,[],correction);
  assert.deepEqual(revised.prior,start.current);
  assert.equal(observe(JSON.stringify(revised),next,after,[free],context),null);
  for(const change of [{club:136},{season:2027}]){
    assert.equal(observe(raw,next,after,[free],{...context,...change}).prior,null);
  }
  const incompatible=structuredClone(latest);
  incompatible.current.definition="obsolete";
  assert.equal(observe(JSON.stringify(incompatible),"2026-12-17",after,[free],context).prior,null);
});

test("missing WAR is not a zero or a comparable need and score rounding is decimal",()=>{
  const prior={date:first,signals:{free:[],trades:[],needs:{SP:{score:40,war:null}}}};
  const current={date:next,signals:{free:[],trades:[],needs:{SP:{score:20,war:0}}}};
  assert.equal(Daily.signals(prior,current,[],first).needs[0].delta,null);
  assert.equal(Daily.changes({prior:{top:[["x",90]]},current:{top:[["x",90.1]]}}).get("x"),"+0.1 fit");
});

test("late reports require prior coverage, and changing followed clubs cannot create backdated moves",()=>{
  const old={...signed,date:"2026-12-10",id:1};
  const late={...old,id:2};
  const additional={...old,id:3,toOrg:136};
  const saved={...additional,id:4,playerId:5};
  const tooOld={...late,id:5,date:"2026-10-01"};
  const visit=Daily.update(null,first,[old],[],null,{...context,players:[5]}).current;
  const items=[old,late,late,additional,saved,tooOld,trade];
  assert.deepEqual(Daily.select(items,next,"new",visit).map(t=>t.id),[2,4,12]);
  const second=Daily.update(null,next,items,[],null,{...context,players:[5]}).current;
  assert.deepEqual(Daily.select(items,"2026-12-17","new",second),[]);
});

test("same-day role changes cannot manufacture a baseline from unversioned browser history",()=>{
  const legacy=JSON.stringify({current:{date:first,ids:[],top:[]}});
  const start=observe(legacy,next,after,[free],context);
  assert.equal(start.prior,null);
  assert.equal(Daily.changes(start).size,0);
  const other=observe(null,next,after,[free],{...context,club:136});
  assert.equal(other.current.signals.needs.SP.sample,400);
  assert.equal(start.current.signals.needs.SP.sample,550);
});
