"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const context=vm.createContext({});
for(const file of ["model.js","transactions.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview",file),"utf8"),context);
vm.runInContext("this.model=TransactionModel",context);
const p=(id,org,rank,date="2026-11-01")=>({id,org,role:"Hitter",level:"MLB",members:[org],values:[rank],ranks:[rank],acquisitions:[{org,date}]});
const players=[p(1,111,20),p(2,111,40),p(3,111,60),p(4,158,90),p(5,158,90),p(6,158,90),p(7,111,100,"2026-12-01"),p(8,111,100,"2026-12-02")];
const snapshot={players,orgs:{111:"Boston",158:"Milwaukee"},transactionCoverage:{baselineDate:"2026-09-27",performanceThrough:"2026-09-27"},transactionBaseline:{1:111,2:111,3:111,4:158,5:158,6:158},membershipEvents:[["2026-12-01",1,7,111],["2026-12-02",2,8,111],["2026-12-05",3,1,null]]};
const model=context.model.create(snapshot), incoming=p(9,null,40),event={date:"2026-12-01",arrival:true,toOrg:111};
let result=model.assess(incoming,event,"season",-1,90,"all");
assert.equal(result.system.score,100);
assert.equal(result.system.rank,1);
assert.equal(result.system.size,3);
assert.equal(result.acquisitions.score,100);
assert.equal(result.acquisitions.size,3);
assert.equal(model.groups(incoming,"2026-12-02","season","system",90,"all").get(111).size,4);
assert.equal(model.groups(incoming,"2026-12-06","season","system",90,"all").get(111).size,4);
assert.equal(model.assess(players[0],event,"season",-1,90,"all").system,undefined);
assert.match(model.assess(incoming,{...event,date:"2026-09-27"},"season",-1,90,"all").reason,/Pre-move/);
assert.match(model.assess(incoming,{...event,arrival:false},"season",-1,90,"all").reason,/does not add/);
// Changes after the evaluation date cannot change the earlier comparison.
snapshot.membershipEvents.push(["2026-12-20",4,10,111]);
model.clear();
assert.equal(model.assess(incoming,event,"season",-1,90,"all").system.score,100);
// International performance uses whole-org comparisons, even in level mode.
assert.equal(model.assess({...incoming,level:"NPB"},event,"season",-1,90,"level").system.score,100);
console.log("Passed pre-move membership, same-day exclusion, acquisition cutoff, self-exclusion and source-league comparison checks");

const signing=model.assess(incoming,{...event,type:"Signed as Free Agent"},"season",-1,90,"mlb","neighbors");
assert.equal(signing.systemBest[0].org,event.toOrg);
assert.equal(signing.neighbors.rank,1);
assert.deepEqual(Array.from(signing.neighbors.neighbors,n=>n.id).sort(),[1,2,3]);
assert.equal(model.assess(incoming,event,"season",-1,90,"milb").system,undefined);

// The current front office date is inclusive. A transaction under review is not.
snapshot.leadership={111:{start:"2026-11-01"},158:{start:"2026-11-02"}};
players[3].tenureMoves=[{org:111,date:"2026-10-31"}];
const group=model.groups(incoming,"2026-12-01","season","acquisitions","tenure","all");
assert.deepEqual([...group.get(111).ids],[1,2,3]);
assert(!group.has(158));
const archived={tenureMoves:[{org:111,date:"2026-11-01"}]};
assert.equal(model.acquisitionFilter("2026-11-01","tenure",true)(archived).length,1);
assert.equal(model.acquisitionFilter("2026-11-01","tenure")(archived).length,0);
assert.equal(model.acquisitionFilter("2026-11-02",30)(archived).length,0);
