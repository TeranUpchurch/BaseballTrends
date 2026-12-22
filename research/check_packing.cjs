"use strict";
// Compare the local public export against the matching private fixture. No network.
const fs=require("node:fs"),vm=require("node:vm");
const root=(process.argv[2]||"data/qa/compact")+"/";
const read=path=>fs.readFileSync(path,"utf8");
const original=JSON.parse(process.argv[3]==="-"?read(0):read("preview/current.js").split(/^[^=]*=/)[1].trim().replace(/;$/,""));
const ctx=vm.createContext({window:{},atob});
vm.runInContext(read("preview/data.js"),ctx);
for(const [,name] of read(root+"index.html").matchAll(/src="(data-\d+-[a-f0-9]+\.js)"/g)){
  vm.runInContext(read(root+name),ctx);
}
const actual=ctx.window.currentFit;
if(actual.depthAsset){
  const wars=original.players.flatMap((p,i)=>p.level==="MLB"&&!p.free&&p.discoverable!==false&&Number.isFinite(p.fg?.WAR)?[[i,p.fg.WAR]]:[]);
  require("node:assert/strict").deepEqual(JSON.parse(read(root+actual.depthAsset)),wars);
  console.log("Verified dashboard WAR for",wars.length,"MLB profiles");
}
if(actual.peerAssets){
  const assets=Object.entries(actual.peerAssets).flatMap(([role,paths])=>paths.map(path=>[role,path]));
  ctx.applyPeerMetrics(actual.players,assets.map(([,path])=>JSON.parse(read(root+path))),assets.map(([role])=>role));
  delete actual.peerAssets;
  delete actual.hitterFG;
}
if(actual.models){
  const rows=ctx.unpackRows(JSON.parse(read(root+actual.models.forecast)));
  for(const [index,forecast] of rows)actual.players[index].forecast=forecast;
  for(const k of ["landing","exchange","strategy"])actual[k]=JSON.parse(read(root+actual.models[k]));
  if(actual.strategy.studies){
    Object.assign(actual.lab,actual.strategy.studies);
    delete actual.strategy.studies;
  }
  delete actual.models;
}
for(const [key,table] of Object.entries(actual.lab||{})){
  if(table.asset)actual.lab[key]=JSON.parse(read(root+table.asset));
  if(key==="minorParks"&&table.assets){
    const batters=Object.assign({},...table.assets.map(path=>JSON.parse(read(root+path)).batters));
    actual.lab[key]={batters};
  }
}
if(actual.lab?.parks?.position){
  actual.lab.position=actual.lab.parks.position;
  delete actual.lab.parks.position;
}
if(actual.historyAssets){
  actual.forecastHistory=Object.assign({},...actual.historyAssets.map(path=>JSON.parse(read(root+path))));
}
if(actual.minorAssets){
  actual.minorLines=Object.assign({},...actual.minorAssets.map(path=>JSON.parse(read(root+path))));
}
// Report the first differing field without expanding a multi-megabyte object
// in an assertion diff. JSON records are compared across VM contexts.
function compare(result,expected,path){
  if(Object.is(result,expected))return;
  if(!result||!expected||typeof expected!=="object"||typeof result!=="object"||
     Array.isArray(expected)!==Array.isArray(result))throw Error("Value mismatch at "+path);
  for(const key of Object.keys(expected))compare(result[key],expected[key],path+"."+key);
  for(const key of Object.keys(result))if(!Object.hasOwn(expected,key))throw Error("Unexpected field at "+path+"."+key);
}
for(const key of Object.keys(original))compare(actual[key],original[key],key);
console.log("Full export round trip passed",actual.players.length,"players,",actual.internationalPlayers.length,"international,",actual.transactions.length,"transactions.");

// Exercise the complete interactive calculation on the reassembled roster.
// Cover each player's own club and a rotating alternative, and all clubs for
// the first player in each league/level and role.
if(actual.radarAsset){
  const assert=require("node:assert/strict");
  const [clubs,rows]=JSON.parse(read(root+actual.radarAsset));
  const players=[...actual.players,...actual.internationalPlayers];
  assert.equal(rows.length,players.length);
  assert.deepEqual(clubs,Object.keys(actual.orgs).map(Number));
  for(const p of players)p.org=p.members.at(-1);
  Object.assign(ctx,{snapshot:actual,players,orgs:actual.orgs});
  for(const name of ["model","metrics","wide"])vm.runInContext(read("preview/"+name+".js"),ctx);
  const wide=vm.runInContext("WideFit",ctx),indexes=new Map(),seen=new Set();
  let checked=0;
  for(const [i,p] of players.entries()){
    if(p.discoverable===false||p.free&&!p.international){
      assert.equal(rows[i],null);
      continue;
    }
    if(!indexes.has(p.role))indexes.set(p.role,wide.index(actual.players.filter(q=>q.role===p.role)));
    const pool=wide.forPlayer(indexes.get(p.role),p,"complete",false);
    const key=[p.sourceLeague,p.level,p.role].join("/");
    const own=clubs.indexOf(p.org),other=i%clubs.length;
    const targets=seen.has(key)?[own,other===own?(other+1)%clubs.length:other]:clubs.keys();
    seen.add(key);
    for(const j of targets){
      if(j<0)continue;
      const score=wide.match(p,clubs[j],pool,{})?.score;
      const saved=rows[i]?.[j];
      assert.equal(saved==null?null:(saved/10).toFixed(1),score?.toFixed(1)??null,"Radar "+i+"/"+clubs[j]);
      checked++;
    }
  }
  console.log("Matched",checked,"radar scores across",seen.size,"role and level combinations");
}
