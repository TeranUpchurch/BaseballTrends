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
