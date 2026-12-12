const {test}=require("node:test");
const assert=require("node:assert/strict");
const model=require("../preview/office.js");
const hitter={id:1,org:110,role:"Hitter",level:"MLB",performanceYear:2026,bio:{age:25,position:"SS"},fg:{WAR:2.5},sample:450};
const terms={1:{stages:[0,0],fixed:2,pv:18000000}};
const settings={season:2026};
test("contract dollars, missing inputs and control",()=>{
  const base=model.asset(hitter,terms,settings);
  assert.equal(base.cost,18);
  assert.equal(base.years,2);
  assert.equal(model.asset(hitter,{},settings),null);
  assert.equal(model.asset({...hitter,performanceYear:2025},terms,settings),null);
  assert(model.asset(hitter,terms,{season:2026,price:11}).value>base.value);
  assert(model.asset(hitter,{1:{...terms[1],pv:90000000}},settings).value<0);
});
test("prospect tiers require correct team and respect risk",()=>{
  const kid={...hitter,level:"AA",prospect:[110,3]};
  const hit=model.asset(kid,{},settings);
  assert(hit.value>model.asset({...kid,org:111},{},settings).value);
  assert(hit.value>model.asset({...kid,role:"Starter"},{},settings).value);
  assert.equal(model.asset(kid,terms,settings),null);
});
test("same position across teams, unknown coverage, symmetric balance",()=>{
  const d=model.depth([hitter],[110,111],2026);
  assert(d[110].SS.score<d[111].SS.score);
  assert(d[111].SS.thin);
  assert.equal(d[110].OF.rank,d[111].OF.rank);
  assert.equal(model.gap(-5,1),model.gap(1,-5));
  assert.equal(model.gap(2,2),0);
});
