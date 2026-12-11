"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const path = require("node:path");
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview/model.js"),"utf8")+";this.model=FitModel",context);
const model = context.model;
const member = (id,org,ranks) => ({id,org,role:"Starter",ranks,values:ranks});
const pool = [member(1,111,[20,40]),member(2,111,[40,60]),member(3,111,[60,80])];
const groups = model.buildGroups(pool,"Starter","season");
const outsider = member(9,158,[40,40]);
assert.equal(model.compare(outsider,111,groups,"season",-1).score,90);
assert.equal(model.compare(outsider,111,groups,"season",[.75,.25]).score,95);
assert.equal(model.compare(outsider,111,groups,"season",[0,0]),null);
assert.equal(model.compare(outsider,111,groups,"season",[1]),null);
// A recently acquired player must be excluded even after leaving that org.
assert.equal(model.compare(member(1,158,[20,40]),111,groups,"season",-1),null);
// An outsider currently rostered there must not be subtracted from an acquisition pool.
assert.equal(model.compare(member(9,111,[40,40]),111,groups,"season",-1).size,3);
const duplicates=model.buildGroups([...pool,pool[0]],"Starter","season");
assert.equal(duplicates.get(111).size,3);
console.log("Passed weighted fit, missing weights, acquisition self-exclusion and deduplication checks");

vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview/scouting.js"),"utf8")+";this.scout=Scout",context);
const scout=context.scout;
assert.equal(scout.total({projection:{aav:3000000,years:3}}),9000000);
assert.equal(scout.total({projection:{aav:3000000}}),null);
assert(scout.order(null,-2,false)>0);
assert(scout.order(0,null,true)<0);
assert.deepEqual([...scout.metricWeights([{key:"bat",weight:3,count:2},{key:"power",weight:1,count:1}],{"bat:0":2})],[2,1,1]);
const dates=scout.dates(["2026-09-27","2026-12-10","2026-12-11"],"2026-12-10");
assert.equal(dates[0],"2026-09-27");
assert.equal(dates.at(-1),"2026-12-10");
assert.equal(new Set(dates).size,dates.length);
console.log("Passed projection, sorting, metric weights and historical cutoff checks");

const nearest=model.buildGroups([...pool,member(4,111,[100,100]),outsider], "Starter","season",true);
const match=model.compare(outsider,111,nearest,"season",-1);
assert.deepEqual(Array.from(match.neighbors,q=>q.id),[1,2,3]);
assert.equal(match.score,100-100/6);
assert.equal(match.gaps[0],40/3);
assert.equal(model.compare(pool[0],111,nearest,"season",-1).neighbors.some(q=>q.id===1),false);
assert.equal(model.compare(outsider,111,nearest,"season",[1,0]).neighbors[0].id,2);

vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview/finder.js"),"utf8")+";this.rule=evaluateRule",context);
for(const op of ["min","max","equal","near"])assert.equal(context.rule(70,op,70),true);
for(const op of ["above","below"])assert.equal(context.rule(70,op,70),false);
assert.equal(context.rule(null,"near",20),false);
assert.equal(context.rule(79,"max",80),true);
assert.equal(context.rule(79,"min",80),false);
