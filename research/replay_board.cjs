"use strict";
const fs=require("node:fs");
const Office=require("../preview/office.js");

function restore({rows,season}){
  return rows.map(([id,org,role,level,age,position,performanceYear,WAR,sample,prospect,base])=>({
    id,org,role,level,bio:{age,position},performanceYear,fg:{WAR},sample,prospect,
    salary:[{year:season+1,base}],activeRoster:true,discoverable:true,free:false
  }));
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
    eligible:0,generated:0,overlap:0,exact:0,nearest:0};
  for(const [,a,b,left,right] of board.deals){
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
      if(!offer.options.length)continue;
      result.generated++;
      if(offer.options.some(o=>o.players.some(p=>actual.includes(p.id))))result.overlap++;
      if(offer.options.some(o=>o.players.length===actual.length&&o.players.every(p=>actual.includes(p.id))))result.exact++;
    }
  }
  return result;
}
module.exports={evaluate,restore};
if(require.main===module)process.stdout.write(JSON.stringify(evaluate(JSON.parse(fs.readFileSync(0,"utf8")))));
