"use strict";
// Use the browser's exact scores and tie ordering, without loading a DOM.
const fs=require("node:fs");
global.snapshot=JSON.parse(fs.readFileSync(0,"utf8"));
global.ClubStudy=require("../preview/strategy.js");
const forecastRanks=require("../preview/predictions.js");
const output={};
for(const p of snapshot.players){
  const models={};
  for(const model of snapshot.methods){
    if(p.free&&["control","package"].includes(model))continue;
    const variants=p.free?[false,true]:[false];
    for(const boost of variants){
      const ranked=forecastRanks(p,boost,model).filter(r=>p.free||!r.original);
      const total=ranked.reduce((sum,r)=>sum+r.share,0);
      models[model+(boost?"+":"")]=ranked.map(r=>[r.org,r.share/total]);
    }
  }
  output[p.id]={origin:p.forecast.previous,trade:!p.free,risk:p.forecast.risk,models};
}
process.stdout.write(JSON.stringify(output));
