"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const {test} = require("node:test");
const context=vm.createContext({URLSearchParams});
for(const file of ["scouting","finder"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview/"+file+".js"),"utf8"),context);
}
const {parseSearch,searchFragment,atPosition,hasSkill}=context;
const allowed=(field,value)=>({queryRole:["Hitter","Pitchers"],queryClub:["","free","110"],queryLevel:["MLB","milb"]})[field].includes(value);

test("filters distinguish pitching roles, position players and multi-position outfielders",()=>{
  const utility={role:"Hitter",bio:{position:"SS"},positions:{P:1,RF:4}};
  assert(atPosition(utility,"IF")&&atPosition(utility,"OF"));
  assert(!atPosition(utility,"P"));
  assert(atPosition({role:"Reliever",bio:{position:"P"}},"P"));
});

test("public stat search links preserve thresholds, plus signs, club and sort",()=>{
  const items=[{key:"fg:wRC+",target:120.5,scale:"raw",op:"min"},
               {key:"track:quality:1",target:75,scale:"pct",op:"near"}];
  const link=searchFragment("Hitter","MLB","110","+1",items);
  const restored=parseSearch(link,allowed);
  assert.equal(restored.sort,"+1");
  assert.equal(restored.club,"110");
  assert.equal(restored.rows[0][0],"fg:wRC+");
  assert.equal(restored.rows[0][1],120.5);
  assert.equal(restored.rows[1][3],"pct");
  for(const invalid of [link.replace("75","101"),link.replace("110","777"),link.replace("min","bad"),
    link.replace("120.5","Infinity"),link.replace("120.5",""),link.replace("%2B1","%2B9"),link.repeat(50)]){
    assert.equal(parseSearch(invalid,allowed),null);
  }
});

test("named shortcuts and market filters use the same inclusive cutoffs",()=>{
  const data=parseSearch("barrel-free",allowed);
  const tests=data.rows.map(([key,target])=>({key,target,op:"min",scale:"raw"}));
  assert.equal(searchFragment(data.role,data.level,data.club,data.sort,tests),"barrel-free");
  const skill=vm.runInContext("skillSearches[0]",context);
  context.statValue=(p,k)=>p[k];
  context.metricUnit=()=>"%";
  const hitter={role:"Hitter","track:quality:2":.10,"track:quality:1":.45};
  assert(hasSkill(hitter,skill));
  assert(!hasSkill({...hitter,"track:quality:1":.449},skill));
  assert(!hasSkill({...hitter,"track:quality:2":null},skill));
  assert(!hasSkill({...hitter,role:"Starter"},skill));
});

test("leader links preserve sample floors and do not exclude negative contributions",()=>{
  const leaders=vm.runInContext("statLeaders",context);
  assert.equal(new Set(leaders.map(item=>item.slug)).size,16);
  assert.equal(parseSearch("frv",allowed).rows[0][0],"track:defense:0");
  for(const leader of leaders){
    const q=parseSearch(leader.slug,allowed);
    const tests=q.rows.map(([key,target,op="min"])=>({key,target,op,scale:"raw"}));
    assert.equal(searchFragment(q.role,q.level,q.club,q.sort,tests),leader.slug);
    assert.equal(parseSearch(leader.slug+"-free",allowed).club,"free");
  }
  assert.equal(parseSearch("era",allowed).rows[1][0],"stats:battersFaced");
  assert.equal(parseSearch("ops",allowed).rows[1][0],"stats:plateAppearances");
  assert.equal(parseSearch("era",allowed).sort,"+0");
  assert.equal(parseSearch("war",allowed).rows.length,1);
  assert(context.evaluateRule(-1.2,"measured",0));
  assert(!context.evaluateRule(null,"measured",0));
});
