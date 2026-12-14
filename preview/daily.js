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
  function update(raw,date,moves,top,signals){
    const old=read(raw);
    if(old.current?.date>date)return null;
    const prior=old.current?.date===date?old.prior:old.current;
    return {prior,current:{date,ids:moves.map(t=>t.id),top,signals}};
  }
  function changes(history){
    const result=new Map();
    if(!history?.prior)return result;
    const before=history.prior.top;
    history.current.top.forEach(([key,score],i)=>{
      const j=before.findIndex(([k])=>key===k);
      const delta=j<0?0:score-before[j][1];
      if(j<0)result.set(key,"New to top five");
      else if(j!==i)result.set(key,(j>i?"↑ ":"↓ ")+Math.abs(j-i)+" from #"+(j+1));
      else if(Math.abs(delta)>=0.1)result.set(key,(delta>0?"+":"")+delta.toFixed(1)+" fit");
    });
    return result;
  }
  function select(items,date,period,prior){
    if(period==="new"&&prior){
      const seen=new Set(prior.ids);
      return items.filter(t=>t.date>=prior.date&&!seen.has(t.id));
    }
    const days=Number(period)||7;
    const first=new Date(Date.parse(date)-(days-1)*86400000).toISOString().slice(0,10);
    return items.filter(t=>t.date>=first&&t.date<=date);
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
    const fresh=available.filter(p=>{
      const date=p.marketEvent?.[0];
      if(previous.has(p.id))return false;
      return !!old||date&&date>=cutoff&&date<=current.date;
    });
    const trades=current.signals.trades.map((key,i)=>{
      const j=old?.trades.indexOf(key)??-1;
      return {rank:i+1,previous:j+1,rising:!!old&&(j<0||j>i)};
    });
    const needs=Object.entries(current.signals.needs).map(([pos,now])=>{
      const then=old?.needs[pos];
      return {pos,now,then,delta:then?now.score-then.score:0};
    }).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||b.now.score-a.now.score);
    return {fresh,trades,needs,since:old?prior.date:null};
  }
  return {update,changes,select,group,signals};
})();
if(typeof module!=="undefined")module.exports=DailyBoard;
