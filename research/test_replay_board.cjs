"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {matched,pairedCounts,scoreDeal}=require("./replay_board.cjs");
const offer=(groups,ids)=>({
  options:groups.map(row=>({players:row.map(id=>({id}))})),
  nearest:ids.map(id=>({p:{id}}))
});
test("matched offer comparison counts unique names and truncates both directions",()=>{
  assert.deepEqual(matched(offer([[1,2],[2,3]],[4,5,6,7]),[3,7]),{n:3,packages:1,nearest:0});
  assert.deepEqual(matched(offer([[1,2],[2,3]],[4,5]),[3,5]),{n:2,packages:0,nearest:1});
  assert.equal(matched(offer([], [1]),[1]),null);
  assert.equal(matched(offer([[1]], []),[1]),null);
});

test("opposite directional wins are one tied transaction",()=>{
  const counts=pairedCounts();
  scoreDeal(counts,[]);
  const packageHit={n:3,packages:1,nearest:0},baselineHit={n:2,packages:0,nearest:1};
  scoreDeal(counts,[packageHit,baselineHit]);
  scoreDeal(counts,[packageHit,packageHit]);
  scoreDeal(counts,[baselineHit]);
  assert.deepEqual(counts,{pairedDirections:5,namesPerMethod:13,packageHits:3,nearestHits:2,
    pairedDeals:3,packageWins:1,nearestWins:1,ties:1});
});
