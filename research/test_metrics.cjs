"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const test=require("node:test");

function fixture(){
  const players=[];
  for(const role of ["Hitter","Starter","Reliever"]){
    for(const level of ["MLB","AAA","DSL"]){
      for(const year of [2025,2026]){
        for(const value of [0,2,2,4,null]){
          players.push({role,level,performanceYear:year,ranks:[],value:value==null?null:value+year-2026});
        }
      }
    }
  }
  players.push({role:"Hitter",level:"MLB",ranks:[],value:7});
  players.push({role:"Hitter",level:"MLB",value:999});
  const scope=vm.createContext({players,snapshot:{season:2026},statReader:()=>p=>p.value,
    FitModel:{profile:(p,name)=>p.tracking?.[name]}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview/metrics.js"),"utf8"),scope);
  return scope;
}

test("Indexed ranks equal direct counts across roles, levels, seasons and roster copies",()=>{
  const {players,rankReader,metricRank}=fixture();
  for(const key of ["stats:test","bio:height"]){
    const read=rankReader(key);
    assert.equal(read,rankReader(key));
    for(const p of players){
      const peers=players.filter(q=>q.ranks&&q.role===p.role&&q.level===p.level&&
        (key.startsWith("bio:")||(q.performanceYear||2026)===(p.performanceYear||2026))&&Number.isFinite(q.value));
      const count=peers.reduce((n,q)=>n+(q.value<p.value?2:q.value===p.value?1:0),0);
      const expected=p.ranks&&Number.isFinite(p.value)?50*count/peers.length:null;
      assert.equal(read({...p,org:111}),expected);
      assert.equal(metricRank(p,key),expected);
    }
  }
});

test("Source ranks, missing columns and tracked zeroes retain their meaning",()=>{
  const {players,metricRank}=fixture();
  const p={...players[0],customRanks:{"stats:test":0},tracking:{FF:{ranks:[0,47]}}};
  assert.equal(metricRank(p,"stats:test"),0);
  assert.equal(metricRank(p,"stats:missing"),null);
  assert.equal(metricRank(p,"track:FF:0"),0);
  assert.equal(metricRank(p,"track:FF:1"),47);
  assert.equal(metricRank(p,"track:FF:2"),null);
  assert.equal(metricRank({...p,level:"Unmeasured"},"bio:height"),null);
});
