"use strict";
const fs=require("node:fs");
const Office=require("../preview/office.js");

function restore({rows,season}){
  return rows.map(([id,org,role,level,age,position,performanceYear,WAR,sample,prospect,base])=>({
    id,org,role,level,bio:{age,position},performanceYear,fg:{WAR},sample,prospect,
    salary:[{year:season+1,base}],activeRoster:true,discoverable:true,free:false
  }));
}

// Compare the same number of unique names in the order shown to the user.
// Both directions are correlated. Count a deal once in the paired comparison.
function matched(offer,actual){
  const options=offer.options.flatMap(o=>o.players.map(p=>p.id));
  const nearest=(offer.nearest||[]).map(x=>x.p.id);
  const packages=[...new Set(options)],simple=[...new Set(nearest)];
  const n=Math.min(packages.length,simple.length);
  if(!n)return null;
  const hit=list=>Number(list.slice(0,n).some(id=>actual.includes(id)));
  return {n,packages:hit(packages),nearest:hit(simple)};
}

function pairedCounts(){
  return {pairedDirections:0,namesPerMethod:0,packageHits:0,nearestHits:0,
    pairedDeals:0,packageWins:0,nearestWins:0,ties:0};
}
function scoreDeal(result,pairs){
  if(!pairs.length)return;
  let delta=0;
  for(const pair of pairs){
    result.pairedDirections++;
    result.namesPerMethod+=pair.n;
    result.packageHits+=pair.packages;
    result.nearestHits+=pair.nearest;
    delta+=pair.packages-pair.nearest;
  }
  result.pairedDeals++;
  result[delta>0?"packageWins":delta<0?"nearestWins":"ties"]++;
}

function evaluate(board){
  const players=restore(board),{terms,season,clubs}=board;
  const need=Office.depth(players,clubs,season);
  const byId=new Map(),multiple=new Set();
  for(const p of players){
    if(byId.has(p.id))multiple.add(p.id);
    byId.set(p.id,p);
  }
  const estimate=p=>Office.asset(p,terms,{season});
  const result={deals:board.deals.length,directions:0,missing:0,restricted:0,unpriced:0,
    eligible:0,generated:0,overlap:0,exact:0,nearest:0,
    ...pairedCounts()};
  for(const [,a,b,left,right] of board.deals){
    const pairs=[];
    for(const [buyer,seller,target,actual] of [[a,b,right,left],[b,a,left,right]]){
      result.directions++;
      const ids=target.concat(actual);
      if(new Set(ids).size!==ids.length||ids.some(id=>multiple.has(id))||
         target.some(id=>byId.get(id)?.org!==seller)||actual.some(id=>byId.get(id)?.org!==buyer)){
        result.missing++;continue;
      }
      if(ids.some(id=>terms[id]?.restriction)){result.restricted++;continue}
      if(ids.some(id=>!estimate(byId.get(id)))){result.unpriced++;continue}
      result.eligible++;
      const offer=Office.proposals([buyer,seller],[[],target.map(id=>byId.get(id))],
        players,estimate,terms,need);
      if(offer.nearest?.some(x=>actual.includes(x.p.id)))result.nearest++;
      const pair=matched(offer,actual);
      if(pair)pairs.push(pair);
      if(!offer.options.length)continue;
      result.generated++;
      if(offer.options.some(o=>o.players.some(p=>actual.includes(p.id))))result.overlap++;
      if(offer.options.some(o=>o.players.length===actual.length&&o.players.every(p=>actual.includes(p.id))))result.exact++;
    }
    scoreDeal(result,pairs);
  }
  return result;
}
module.exports={evaluate,restore,matched,scoreDeal,pairedCounts};
if(require.main===module)process.stdout.write(JSON.stringify(evaluate(JSON.parse(fs.readFileSync(0,"utf8")))));
