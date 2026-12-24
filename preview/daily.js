"use strict";

// Two dated observations per club. Revisiting or changing a filter within one
// published day never erases the comparison with the last day the fan visited.
const DailyBoard=(()=>{
  function read(raw){
    try{
      const data=JSON.parse(raw);
      const valid=d=>typeof d?.date==="string"&&Number.isFinite(Date.parse(d.date))&&
        daysBefore(d.date,0)===d.date&&Array.isArray(d.ids)&&
        (!d.recent||Array.isArray(d.recent))&&
        (!d.scope||Array.isArray(d.scope.teams)&&Array.isArray(d.scope.players))&&
        Array.isArray(d.top)&&d.top.every(r=>Array.isArray(r)&&typeof r[0]==="string"&&Number.isFinite(r[1]));
      const prior=valid(data?.prior)?data.prior:null;
      if(valid(data?.current))return {current:data.current,prior};
      if(prior)return {current:prior,prior:null};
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
  const marketEntry=type=>type==="Declared Free Agency"||type==="Released";
  function signals(prior,current,available,cutoff){
    const saved=prior?.signals;
    const old=Array.isArray(saved?.free)&&Array.isArray(saved.trades)&&saved.needs?saved:null;
    const previous=new Set(old?.free||[]);
    const fresh=[...new Map(available.map(p=>[p.id,p])).values()].filter(p=>{
      const [date,type]=p.marketEvent||[];
      if(date>current.date)return false;
      // A player can sign and become available again between visits. An
      // unchanged ID alone cannot distinguish that from a continuing listing.
      if(previous.has(p.id))return marketEntry(type)&&date>prior.date&&date<=current.date;
      return !!old||date&&date>=cutoff&&date<=current.date;
    });
    const trades=current.signals.trades.map((key,i)=>{
      const j=old?.trades.indexOf(key)??-1;
      return {rank:i+1,previous:j+1,rising:!!old&&(j<0||j>i)};
    });
    const needs=Object.entries(current.signals.needs).map(([pos,now])=>{
      const comparable=g=>Number.isFinite(g?.score)&&Number.isFinite(g.war);
      const last=old?.needs[pos];
      const then=comparable(last)&&comparable(now)?last:null;
      return {pos,now,then,delta:then?now.score-then.score:null};
    }).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||b.now.score-a.now.score);
    return {fresh,trades,needs,since:old?prior.date:null};
  }
  // Compare dates on the unfiltered pool. One story per person, even for multi-step moves.
  const actions=new Map([
    ["Signed as Free Agent","signed"],["Trade","was traded"],["Claimed Off Waivers","was claimed"],
    ["Declared Free Agency","declared free agency"],["Released","was released"],["Retired","retired"],
    ["Designated for Assignment","was designated for assignment"],["Rule 5 Draft Minors","was selected in Rule 5"],
    ["Contract Purchased","had his contract selected"],["Outrighted","was outrighted"],
    ["Optioned","was optioned"],["Recalled","was recalled"],["Returned","returned"]
  ]);
  function highlights({events,watched=new Set(),club,date,prior,needs=[],fits=[],trades=[]}){
    const candidates=[];
    for(const move of select(events,date,prior?"new":"7",prior)){
      const saved=watched.has(move.playerId);
      const verb=actions.get(move.type)||(saved&&move.type==="Assigned"?"was assigned":null);
      if(!verb||!move.playerId)continue;
      const local=club===move.toOrg||club===move.fromOrg;
      candidates.push({kind:"move",priority:saved?0:local?1:2,id:move.playerId,
        date:move.date,move,verb,saved,assignment:move.type==="Assigned",late:!!prior&&move.date<prior.date});
    }
    for(const change of needs){
      if(change.delta)candidates.push({kind:"need",priority:1,id:change.pos,date,change});
    }
    for(const {player,score} of fits){
      if(!Number.isFinite(score))continue;
      const [stamp,type]=player.marketEvent||[];
      if(stamp>date)continue;
      const verified=stamp&&(!prior||stamp>=prior.date)&&marketEntry(type);
      candidates.push({kind:"fit",priority:3,id:player.id,date:verified?stamp:date,
        player,score,verb:verified?actions.get(type):"appeared on the available list",verified:!!verified});
    }
    for(const {deal,rank,previous,rising} of trades){
      if(rising)candidates.push({kind:"trade",priority:4,id:deal.a.p.id,date,deal,rank,previous});
    }
    const seen=new Set();
    return candidates.sort((a,b)=>a.priority-b.priority||b.date.localeCompare(a.date)||
      Number(!!a.assignment)-Number(!!b.assignment)||(b.score??0)-(a.score??0)||(a.rank??0)-(b.rank??0)||
      Math.abs(b.change?.delta??0)-Math.abs(a.change?.delta??0)||
      String(a.id).localeCompare(String(b.id))||(b.move?.id??0)-(a.move?.id??0))
      .filter(row=>{
        if(seen.has(row.id))return false;
        seen.add(row.id);
        return true;
      });
  }
  function stale(completedAt,now=Date.now()){
    return now-Date.parse(completedAt)>36*3600000;
  }
  return {update,changes,select,group,signals,capture,highlights,stale,daysBefore};
})();
if(typeof module!=="undefined")module.exports=DailyBoard;
