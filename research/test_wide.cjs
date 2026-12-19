"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const context=vm.createContext({
  profileKey:p=>String(p.id),
  metricKeys:p=>Object.keys(p.ranks),
  metricRank:(p,k)=>p.ranks[k]??null,
  rankReader:k=>p=>p.ranks[k]??null,
  statValue:(p,k)=>p.ranks[k]
});
vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview/wide.js"),"utf8")+";this.wide=WideFit",context);
const wide=context.wide;
const player=(id,a,b,c)=>({id,org:111,role:"Starter",ranks:{"stats:era":a,"track:FF:0":b,"track:arm:0":c}});
const p=player(1,0,100,90);
const peers=[p,player(2,50,null,90),player(3,40,90,90),player(4,60,100,90),player(4,60,100,90)];
const match=(key="complete",weights={})=>wide.match(p,111,wide.build(peers,p,key,false),weights);
const result=match();
assert.equal(result.score,75);
assert.equal(result.columns.length,2);
assert.equal(result.count,3);
assert.equal(result.size,3);
assert(!result.ids.has(1));
assert.equal(match("motion").score,100);
assert.equal(match("arsenal"),null);
assert.equal(match("complete",{motion:4}).score,90);
peers.push(player(5,50,80,90));
assert.equal(match("arsenal").score,90);
const near=wide.match(p,111,wide.build(peers,p,"complete",true),{});
assert.equal(near.neighbors.length,3);
assert(near.counts.every(n=>n===3));
console.log("Sparse player fits, zeroes, coverage, self-exclusion, category weights and neighbors passed.");

const shared=wide.index(peers);
const indexed=wide.forPlayer(shared,p,"complete",false);
assert.equal(wide.best(indexed,p,{},null),111);
assert.equal(wide.match(p,111,indexed,{}).score,match().score);
assert.equal(wide.match(p,111,wide.forPlayer(shared,p,"complete",true),{}).score,
  wide.match(p,111,wide.build(peers,p,"complete",true),{}).score);

// Indexed totals must only count measured peers, including after exclusion.
const sparse=[player(5,10,null,null),player(6,20,null,null),player(7,30,null,null),
  player(8,null,70,null),player(9,null,60,null)];
for(const subject of [p,sparse[0]])for(const nearest of [false,true]){
  const fast=wide.forPlayer(wide.index(sparse),subject,"complete",nearest);
  const full=wide.build(sparse,subject,"complete",nearest);
  assert.deepEqual(wide.match(subject,111,fast,{}),wide.match(subject,111,full,{}));
}
const sparseResult=wide.match(p,111,wide.forPlayer(wide.index(sparse),p,"complete",false),{});
assert.deepEqual([...sparseResult.ids],[5,6,7]);
assert.equal(sparseResult.average[0],20);

const breakdown=gaps=>wide.breakdown({
  gaps,columns:gaps.map((_,i)=>({category:["overall","arsenal","motion"][Math.floor(i/3)]}))
}).highlights;
assert.equal(breakdown([1,1,1,2,2]).length,0);
assert.equal(breakdown([1,1,1,1.01,1,1]).length,0);
const best=breakdown([10,20,30,4,5,6,60,60,60]);
assert.equal(best[0].key,"arsenal");
assert.equal(best[0].score,95);
assert.equal(best[1].key,"motion");
assert.equal(best[1].score,40);
const alternate=player(1,100,null,null);
assert.equal(wide.match(alternate,111,wide.build(sparse,alternate,"complete",false),{}).score,20);
