"use strict";
// No user data, acceptance labels or actual return information enters search.
const fs=require("node:fs");
const {matched,scoreDeal,pairedCounts}=require("./replay_board.cjs");
const Office=require("../preview/office.js");
const assert=require("node:assert/strict");
function evaluate({players,packages,year,events,multi}){
  const lookup=new Map(players.map(p=>[p.id,p]));
  const estimate=p=>({value:p.value,low:p.value,high:p.value});
  const counts={events,multi,packages:packages.length,attempts:0,noTarget:0,missingReturn:0,
    represented:0,suggested:0,any:0,exact:0,nearest:0,uniform:0,overlap:0,withinRange:0,...pairedCounts()};
  for(const [,a,b,left,right] of packages){
    const pairs=[];
    for(const [buyer,seller,target,actual] of [[a,b,right,left],[b,a,left,right]]){
      counts.attempts++;
      if(target.some(pid=>lookup.get(pid)?.org!==seller)){counts.noTarget++;continue}
      const pool=players.filter(p=>p.org===buyer);
      const locked=target.map(pid=>lookup.get(pid));
      const result=Office.proposals([buyer,seller],[[],locked],pool,estimate,{},{});
      if(actual.some(pid=>lookup.get(pid)?.org!==buyer)){counts.missingReturn++;continue}
      counts.represented++;
      const pair=matched(result,actual);
      if(pair)pairs.push(pair);
      if(!result.options.length)continue;
      counts.suggested++;
      const paid=Office.sum(actual.map(pid=>lookup.get(pid).value));
      const targetValue=Office.sum(locked.map(p=>p.value));
      counts.withinRange+=Number(Math.abs(paid-targetValue)<=Math.max(2,.15*(paid+targetValue)));
      const hits=new Set();
      for(const option of result.options){
        const ids=option.players.map(p=>p.id);
        assert(ids.length<=3&&ids.length===new Set(ids).size);
        assert(option.players.every(p=>p.org===buyer&&!target.includes(p.id)));
        ids.forEach(pid=>hits.add(pid));
      }
      const value=Office.sum(locked.map(p=>p.value));
      const nearest=pool.slice().sort((x,y)=>Math.abs(value-x.value)-Math.abs(value-y.value)||x.id-y.id)
        .slice(0,hits.size);
      counts.nearest+=Number(nearest.some(p=>actual.includes(p.id)));
      counts.any+=Number(actual.some(pid=>hits.has(pid)));
      counts.exact+=Number(result.options.some(o=>o.players.length===actual.length&&o.players.every(p=>actual.includes(p.id))));
      counts.overlap+=Math.max(...result.options.map(o=>{
        const common=o.players.filter(p=>actual.includes(p.id)).length;
        return common/(actual.length+o.players.length-common);
      }));
      let miss=1;
      for(let i=0;i<hits.size;i++)miss*=Math.max(0,pool.length-actual.length-i)/(pool.length-i);
      counts.uniform+=1-miss;
    }
    scoreDeal(counts,pairs);
  }
  console.log(year,JSON.stringify(counts));
  return counts;
}
const cases=JSON.parse(fs.readFileSync(0,"utf8"));
for(const field of ["players","expanded"]){
  const years=cases.map(x=>evaluate({...x,players:x[field]}));
  const sum=Object.fromEntries(Object.keys(years[0]).map(k=>[k,Office.sum(years.map(y=>y[k]))]));
  console.log(field,"total",JSON.stringify(sum));
}
