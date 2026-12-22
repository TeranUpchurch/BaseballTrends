"use strict";
// Publish scores and aggregate evidence only. Inputs are reviewed JSON,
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
const recentByRole=new Map(),seasonByRole=new Map();
const model=vm.runInContext("FitModel",scope);
const moves=snapshot.dates?.length&&vm.runInContext("TransactionModel",scope)
  .create(snapshot).acquisitionFilter(snapshot.dates.at(-1),"180",true);
function report(index,leader,matches){
  const {player:p,org,columns,ids}=leader;
  if(!recentByRole.has(p.role)){
    const pool=snapshot.players.filter(q=>q.role===p.role);
    recentByRole.set(p.role,wide.index(pool,q=>moves(q).map(m=>m.org)));
    seasonByRole.set(p.role,model.buildGroups(pool,p.role,"season"));
  }
  const recent=wide.match(p,org,wide.forPlayer(recentByRole.get(p.role),p,"complete",false),{});
  const members=players.filter(q=>q.role===p.role&&q.id!==p.id&&ids.has(q.id))
    .sort((a,b)=>a.name.localeCompare(b.name));
  const metrics=columns.map(({key,rank,category},i)=>{
    // Resolve each reader once, preserving the browser's contributor order.
    const percentile=scope.rankReader(key),read=scope.statReader(key);
    let sum=0,n=0,lo=Infinity,hi=-Infinity;
    for(const q of members){
      if(!Number.isFinite(percentile(q)))continue;
      const value=read(q);
      if(!Number.isFinite(value))continue;
      sum+=value;n++;lo=Math.min(lo,value);hi=Math.max(hi,value);
    }
    if(!n)throw Error("Missing report evidence");
    return [key,category,rank,leader.average[i],leader.counts[i],sum/n,lo,hi];
  });
  const seasonIds=seasonByRole.get(p.role).get(org)?.ids;
  const peers=snapshot.players.filter(q=>q.role===p.role&&q.id!==p.id&&seasonIds?.has(q.id));
  const fit=new Map(metrics.map(m=>[m[0],m]));
  const differences=[];
  for(const key of scope.metricKeys(p)){
    const m=fit.get(key),{rank,mean,n,rawCount,stats}=scope.metricEvidence(p,key,peers);
    if(!m||m[2]!==rank||m[3]!==mean||m[4]!==n||n!==rawCount||stats.club===null){
      differences.push([key,rank,mean,n,stats.club,rawCount]);
    }else if(m[5]!==stats.club){
      // Different contributor orders can change the last bits of a mean.
      // Preserve those bits without repeating the whole comparison.
      const delta=stats.club-m[5];
      if(m[5]+delta===stats.club)m.push(delta);
      else differences.push([key,rank,mean,n,stats.club,rawCount]);
    }
  }
  return {index,org,score:leader.score,count:leader.count,ids:[...ids],metrics,differences,
    recent:recent&&{score:recent.score,size:recent.size},
    scores:matches.filter(Boolean).map(m=>[m.org,m.score])};
}
function system(p){
  if(!byRole.has(p.role))byRole.set(p.role,wide.index(snapshot.players.filter(q=>q.role===p.role)));
  return wide.forPlayer(byRole.get(p.role),p,"complete",false);
}
for(const [index,p] of snapshot.players.entries()){
  if(!p.free||p.discoverable===false||p.international)continue;
  const groups=system(p);
  const club=wide.best(groups,p,{},null);
  if(!club)continue;
  // Match the detail view's exact arithmetic, including self-exclusion.
  const matches=clubs.map(org=>wide.match(p,org,groups,{}));
  const leader=matches[clubs.indexOf(club)];
  if(!leader)continue;
  const preview=wide.breakdown(leader).highlights.map(slice=>
    [slice.key,Number(slice.score.toFixed(1)),slice.indices.length]);
  if(moves&&["Hitter","Starter","Reliever"].includes(p.role)&&p.level==="MLB"&&p.ranks)
    reports.push(report(index,leader,matches));
  rows.push([index,club,matches.map(row=>row?.score??null),preview]);
}
// On your radar displays tenths only. Preserve the exact toFixed rounding
// and self-exclusion of the interactive report, including the current club.
const radar=snapshot.includeRadar&&players.map(p=>{
  if(p.discoverable===false||p.free&&!p.international||!["Hitter","Starter","Reliever"].includes(p.role))return null;
  const groups=system(p);
  if(!groups.columns.length)return null;
  return clubs.map(org=>{
    const score=wide.match(p,org,groups,{},true);
    return score==null?null:Number(score.toFixed(1).replace(".",""));
  });
});
process.stdout.write(JSON.stringify({clubs,rows,reports,radar}));
