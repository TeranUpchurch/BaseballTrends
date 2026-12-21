"use strict";
// Publish only positional references and exact scores. Inputs are reviewed JSON,
// never script source. Run the same model and metric readers as the browser.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const snapshot=JSON.parse(fs.readFileSync(0,"utf8"));
const players=snapshot.players.concat(snapshot.internationalPlayers);
for(const p of players)p.org=p.members.at(-1);
const scope=vm.createContext({snapshot,players,orgs:snapshot.orgs});
for(const file of ["model.js","metrics.js","wide.js","transactions.js"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview",file),"utf8"),scope,{filename:file});
}
const wide=vm.runInContext("WideFit",scope);
const clubs=Object.keys(snapshot.orgs).map(Number),rows=[],byRole=new Map();
// A default Fit panel needs aggregates, never a copy of every peer record.
const reports=[];
let acquired;
function report(index,leader,matches){
  const {player:p,org,columns,ids}=leader;
  if(!acquired){
    const moves=vm.runInContext("TransactionModel",scope).create(snapshot)
      .acquisitionFilter(snapshot.dates.at(-1),"180",true);
    acquired=wide.index(snapshot.players.filter(q=>q.role==="Hitter"),q=>moves(q).map(m=>m.org));
  }
  const recent=wide.match(p,org,wide.forPlayer(acquired,p,"complete",false),{});
  const members=players.filter(q=>q.role===p.role&&q.id!==p.id&&ids.has(q.id))
    .sort((a,b)=>a.name.localeCompare(b.name));
  const metrics=columns.map(({key,rank,category},i)=>{
    const raw=members.filter(q=>Number.isFinite(scope.metricRank(q,key)))
      .map(q=>scope.statValue(q,key)).filter(Number.isFinite);
    const mean=raw.reduce((a,b)=>a+b,0)/raw.length;
    if(!Number.isFinite(mean))throw Error("Missing report evidence");
    return [key,category,rank,leader.average[i],leader.counts[i],mean,Math.min(...raw),Math.max(...raw)];
  });
  return {index,org,score:leader.score,count:leader.count,ids:[...ids],metrics,
    recent:recent&&{score:recent.score,size:recent.size},
    scores:matches.filter(Boolean).map(m=>[m.org,m.score])};
}
for(const [index,p] of snapshot.players.entries()){
  if(!p.free||p.discoverable===false||p.international)continue;
  if(!byRole.has(p.role)){
    byRole.set(p.role,wide.index(snapshot.players.filter(q=>q.role===p.role)));
  }
  const groups=wide.forPlayer(byRole.get(p.role),p,"complete",false);
  const club=wide.best(groups,p,{},null);
  if(!club)continue;
  // Match the detail view's exact arithmetic, including self-exclusion.
  const matches=clubs.map(org=>wide.match(p,org,groups,{}));
  const leader=matches[clubs.indexOf(club)];
  if(!leader)continue;
  const preview=wide.breakdown(leader).highlights.map(slice=>
    [slice.key,Number(slice.score.toFixed(1)),slice.indices.length]);
  if(snapshot.dates?.length&&p.role==="Hitter"&&p.level==="MLB"&&p.ranks)
    reports.push(report(index,leader,matches));
  rows.push([index,club,matches.map(row=>row?.score??null),preview]);
}
process.stdout.write(JSON.stringify({clubs,rows,reports}));
