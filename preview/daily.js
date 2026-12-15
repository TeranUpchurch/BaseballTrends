"use strict";

// Two dated observations per club. Revisiting or changing a filter within one
// published day never erases the comparison with the last day the fan visited.
const DailyBoard=(()=>{
  function read(raw){
    try{
      const data=JSON.parse(raw);
      const valid=d=>d&&/^\d{4}-\d{2}-\d{2}$/.test(d.date)&&Array.isArray(d.ids)&&
        Array.isArray(d.top)&&d.top.every(r=>Array.isArray(r)&&typeof r[0]==="string"&&Number.isFinite(r[1]));
      if(valid(data?.current))return {current:data.current,prior:valid(data.prior)?data.prior:null};
    }catch{}
    return {};
  }
  // Bump when the canonical populations, rankings or depth formula change.
  const definition="mlb-all-metrics-5/domestic-free/season-swaps-10/mlb-need-55-45/v1";
  function capture(available,trades,depth){
    return {
      free:[...new Set(available.map(p=>p.id))],trades,
      needs:Object.fromEntries(Object.values(depth).map(g=>[g.pos,{
        score:Math.round(g.score),rank:g.rank,count:g.players.length,sample:g.sample,
        war:g.known?Number(g.war.toFixed(1)):null,thin:g.thin
      }]))
    };
  }
  const daysBefore=(date,n)=>new Date(Date.parse(date)-n*86400000).toISOString().slice(0,10);
  function update(raw,date,moves,top,signals,context){
    const old=read(raw);
    const meta=context?{season:context.season,club:context.club,definition,completedAt:context.completedAt}:{};
    if(old.current?.date>date||old.current?.date===date&&
        Date.parse(old.current.completedAt)>Date.parse(meta.completedAt))return null;
    const compatible=d=>d&&d.definition===meta.definition&&d.season===meta.season&&d.club===meta.club;
    const base=old.current?.date===date?old.prior:old.current;
    const prior=compatible(old.current)&&compatible(base)&&base.date<date?base:null;
    const current={date,...meta,ids:[...new Set(moves.filter(t=>t.date===date).map(t=>t.id))],top,signals};
    // Keep a short event index so a newly reported, backdated move is visible.
    // Only compare older events for teams or players already in the saved scope.
    if(context){
      current.scope={teams:context.teams||[context.club],players:context.players||[]};
      current.recent=select(moves,date,"30").map(t=>t.id);
    }
    return {prior,current};
  }
  function changes(history){
    const result=new Map();
    if(!history?.prior)return result;
    const before=history.prior.top;
    history.current.top.forEach(([key,score],i)=>{
      const j=before.findIndex(([k])=>key===k);
      const delta=j<0?0:Math.round((score-before[j][1])*10)/10;
      if(j<0)result.set(key,"New to top five");
      else if(j!==i)result.set(key,(j>i?"↑ ":"↓ ")+Math.abs(j-i)+" from #"+(j+1));
      else if(Math.abs(delta)>=0.1)result.set(key,(delta>0?"+":"")+delta.toFixed(1)+" fit");
    });
    return result;
  }
  function select(items,date,period,prior){
    const since=period==="new"&&prior;
    const first=since?prior.date:daysBefore(date,(Number(period)||7)-1);
    const seen=new Set(since?(prior.recent||prior.ids):[]);
    const scope=since&&prior.scope;
    const lateFrom=scope&&Array.isArray(prior.recent)?daysBefore(prior.date,29):first;
    return items.filter(t=>{
      if(t.date>date||t.date<lateFrom||seen.has(t.id))return false;
      if(t.date<first&&!scope?.teams?.includes(t.fromOrg)&&!scope?.teams?.includes(t.toOrg)&&
         !scope?.players?.includes(t.playerId))return false;
      seen.add(t.id);
      return true;
    });
  }
  function group(items){
    const groups=new Map();
    for(const t of items){
      const key=t.date+"/"+(t.playerId||"event-"+t.id);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(t);
    }
    return [...groups.values()];
  }
  function signals(prior,current,available,cutoff){
    const saved=prior?.signals;
    const old=Array.isArray(saved?.free)&&Array.isArray(saved.trades)&&saved.needs?saved:null;
    const previous=new Set(old?.free||[]);
    const fresh=[...new Map(available.map(p=>[p.id,p])).values()].filter(p=>{
      const date=p.marketEvent?.[0];
      if(previous.has(p.id)||date>current.date)return false;
      return !!old||date&&date>=cutoff&&date<=current.date;
    });
    const trades=current.signals.trades.map((key,i)=>{
      const j=old?.trades.indexOf(key)??-1;
      return {rank:i+1,previous:j+1,rising:!!old&&(j<0||j>i)};
    });
    const needs=Object.entries(current.signals.needs).map(([pos,now])=>{
      const comparable=g=>Number.isFinite(g?.score)&&g.war!==null;
      const last=old?.needs[pos];
      const then=comparable(last)&&comparable(now)?last:null;
      return {pos,now,then,delta:then?now.score-then.score:null};
    }).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||b.now.score-a.now.score);
    return {fresh,trades,needs,since:old?prior.date:null};
  }
  return {update,changes,select,group,signals,capture};
})();
if(typeof module!=="undefined")module.exports=DailyBoard;
