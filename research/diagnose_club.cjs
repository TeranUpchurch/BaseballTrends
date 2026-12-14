"use strict";
// Run against an enriched preview, using the exact browser contribution rows.
const fs=require("node:fs");
global.snapshot=JSON.parse(fs.readFileSync("preview/current.js","utf8").split(/^[^=]*=/)[1].trim().replace(/;$/,""));
global.ClubStudy=require("../preview/strategy.js");
const ranks=require("../preview/predictions.js");
const models=["combined","winter","committee","base","scout","signals","glove"];
const people=snapshot.players.filter(p=>p.free&&p.forecast);
const rows=people.map(p=>models.map(k=>ranks(p,false,k)));
const club=Number(process.argv[2]||108);
const count=fn=>rows.filter(group=>group.filter(fn).length>=4).length;
const top=r=>r[0].org===club&&r[0].share>r[1].share;
console.log(snapshot.refresh.asOf,club,people.length,"majority",count(top));
for(const [j,key] of models.entries()){
  const sample=rows.map(group=>group[j]);
  const margin=sample.filter(top).map(r=>100*(r[0].share-r[1].share)).sort((a,b)=>a-b);
  const total=sample.reduce((t,r)=>t+r.find(a=>a.org===club).share,0);
  console.log(key,margin.length,"sum",total.toFixed(2),"median lead pp",margin[Math.floor(margin.length/2)]?.toFixed(3));
}
const byPosition={};
rows.forEach((group,i)=>{
  const pos=people[i].forecast.position;
  const values=byPosition[pos]??=[0,0];
  values[0]+=Number(group.filter(top).length>=4);
  values[1]++;
});
console.log(byPosition);
for(const field of ["need","record","moves","money","room","depth","style","defense"]){
  const wins=count(r=>{
    const score=t=>Math.log(t.weight)-t[field]/10000;
    const value=score(r.find(t=>t.org===club));
    return r.every(t=>t.org===club||score(t)<value-1e-9);
  });
  console.log("without",field,wins);
}
