"use strict";
const FitModel = (() => {
  function profile(player, preset) {
    return preset === "season" ? (player.ranks ? player : null) : player.tracking?.[preset];
  }
  function buildGroups(players, role, preset, nearest=false) {
    const groups = new Map();
    for (const player of players) {
      const data = profile(player, preset);
      if (player.role !== role || !player.org || !data) continue;
      if (!groups.has(player.org)) groups.set(player.org, {size: 0, sums: data.ranks.map(() => 0), ids: new Set(), peers: nearest ? [] : null});
      const group = groups.get(player.org);
      if (group.ids.has(player.id)) continue;
      group.ids.add(player.id);
      group.size++;
      if(nearest)group.peers.push({id:player.id,ranks:data.ranks});
      data.ranks.forEach((rank, i) => { group.sums[i] += rank; });
    }
    return groups;
  }
  function compare(player, org, groups, preset, emphasis) {
    const group = groups.get(org);
    const data = profile(player, preset);
    if (!data || !group) return null;
    const self = group.ids ? group.ids.has(player.id) : player.org === org;
    const size = group.size - Number(self);
    if (size < 3) return null;
    const average = group.sums.map((sum, i) => (sum - (self ? data.ranks[i] : 0)) / size);
    const gaps = average.map((rank, i) => Math.abs(rank - data.ranks[i]));
    const weights = Array.isArray(emphasis) ? emphasis : gaps.map((_,i) => i === emphasis ? 3 : 1);
    if (weights.length !== gaps.length || weights.some(w => !Number.isFinite(w) || w < 0)) return null;
    const total = weights.reduce((sum,w) => sum+w,0);
    if (!total) return null;
    if(group.peers){
      // Mean distance to the three nearest profiles. Opposite extremes cannot cancel.
      const closest=[];
      for(const peer of group.peers){
        if(peer.id===player.id)continue;
        let distance=0;
        for(let i=0;i<weights.length;i++)distance+=weights[i]*Math.abs(peer.ranks[i]-data.ranks[i]);
        if(closest.length===3&&distance>closest[2].distance)continue;
        closest.push({...peer,distance});
        closest.sort((a,b)=>a.distance-b.distance||a.id-b.id);
        if(closest.length>3)closest.pop();
      }
      const mean=fn=>closest.reduce((sum,peer)=>sum+fn(peer),0)/3;
      return {player,org,data,size:3,score:100-mean(q=>q.distance)/total,
        average:data.ranks.map((_,i)=>mean(q=>q.ranks[i])),
        gaps:data.ranks.map((v,i)=>mean(q=>Math.abs(q.ranks[i]-v))),
        neighbors:closest.map(q=>({id:q.id,score:100-q.distance/total}))};
    }
    const loss = gaps.reduce((sum,gap,i) => sum+gap*weights[i],0);
    return {player, org, average, gaps, size, data, score: 100-loss/total};
  }
  function inLevel(p,level){
    if(!level||level==="*"||level==="domestic"||level==="all")return true;
    if(level==="milb"||level==="MiLB")return ["AAA","AA","High-A","Single-A","Rookie"].includes(p.level);
    if(["DSL","ACL","FCL"].includes(level))return p.rookieLeague===level;
    return p.level===(level==="mlb"?"MLB":level);
  }
  return {profile, buildGroups, compare,inLevel};
})();

// Parse a stat key once. League distributions and club cells repeatedly read
// the same field across thousands of profiles.
const statReaders=new Map();
function statReader(key){
  if(statReaders.has(key))return statReaders.get(key);
  const [kind,name,index]=key.split(":");
  let read;
  if(kind==="track")read=p=>FitModel.profile(p,name)?.values[index]??null;
  else if(key==="bio:birth")read=p=>p.bio.age;
  else if(key==="bio:weight")read=p=>p.bio.weight;
  else if(key==="bio:height")read=p=>{
    const match=/^(\d+)'\s*(\d+)/.exec(p.bio.height||"");
    return match?12*Number(match[1])+Number(match[2]):null;
  };
  else read=p=>{
    const value=kind==="fg"?(typeof hitterValue==="function"?hitterValue(p,name):p.fg?.[name]):p.stats?.[name];
    if(value==null||value===""||!Number.isFinite(Number(value)))return null;
    if(name==="inningsPitched"){
      const [innings,outs]=String(value).split(".");
      return Number(innings)+Number(outs||0)/3;
    }
    return Number(value);
  };
  statReaders.set(key,read);
  return read;
}
function statValue(p,key){return statReader(key)(p);}
