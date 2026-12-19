"use strict";
// Compare the local public export against the matching private fixture. No network.
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const root="data/qa/compact/",read=path=>fs.readFileSync(path,"utf8");
const original=JSON.parse(read("preview/current.js").split(/^[^=]*=/)[1].trim().replace(/;$/,""));
const ctx=vm.createContext({window:{}});
vm.runInContext(read("preview/data.js"),ctx);
for(const [,name] of read(root+"index.html").matchAll(/src="(data-\d+-[a-f0-9]+\.js)"/g)){
  vm.runInContext(read(root+name),ctx);
}
const actual=ctx.window.currentFit;
if(actual.peerAssets){
  const assets=Object.entries(actual.peerAssets).flatMap(([role,paths])=>paths.map(path=>[role,path]));
  ctx.applyPeerMetrics(actual.players,assets.map(([,path])=>JSON.parse(read(root+path))),assets.map(([role])=>role));
  delete actual.peerAssets;
}
if(actual.models){
  const rows=ctx.unpackRows(JSON.parse(read(root+actual.models.forecast)));
  for(const [index,forecast] of rows)actual.players[index].forecast=forecast;
  for(const k of ["landing","exchange","strategy"])actual[k]=JSON.parse(read(root+actual.models[k]));
  delete actual.models;
}
for(const [key,table] of Object.entries(actual.lab||{})){
  if(table.asset)actual.lab[key]=JSON.parse(read(root+table.asset));
}
if(actual.historyAssets){
  actual.forecastHistory=Object.assign({},...actual.historyAssets.map(path=>JSON.parse(read(root+path))));
}
if(actual.minorAssets){
  actual.minorLines=Object.assign({},...actual.minorAssets.map(path=>JSON.parse(read(root+path))));
}
for(const key of Object.keys(original)){
  const expected=original[key];
  const result=structuredClone(actual[key]);
  if(Array.isArray(expected)){
    assert.equal(expected.length,result.length,key);
    expected.forEach((x,i)=>assert.deepEqual(result[i],x,key+" row "+i));
  }else assert.deepEqual(result,expected,key);
}
console.log("Full export round trip passed",actual.players.length,"players,",actual.internationalPlayers.length,"international,",actual.transactions.length,"transactions.");
