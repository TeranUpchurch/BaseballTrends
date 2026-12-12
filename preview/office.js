"use strict";
// Monetary inputs and outputs in millions. This model never mutates the roster.
const Office=(()=>{
  const positions=["C","1B","2B","3B","SS","OF","DH","SP","RP"];
  const position=p=>p.role==="Starter"?"SP":p.role==="Reliever"?"RP":
    ["LF","RF","CF"].includes(p.bio?.position)?"OF":p.bio?.position;
  const weight={AAA:1,AA:.85,"High-A":.65,"Single-A":.52,Rookie:.38};
  const optionNames=["","Club option","Player option","Mutual option","Vesting option","Opt-out","After opt-out"];
  const sum=xs=>xs.reduce((a,b)=>a+b,0);
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function asset(p,terms={},settings={}){
    const t=terms[p.id],age=p.bio?.age,price=settings.price??9;
    const option=optionNames[t?.option]||"";
    if(p.level!=="MLB"){
      if(t?.fixed)return null;
      if(!weight[p.level]||!Number.isFinite(age)||!["Hitter","Starter","Reliever"].includes(p.role))return null;
      const rank=p.prospect?.[0]===p.org?p.prospect[1]:null;
      const tier=!rank?1:rank<=3?24:rank<=10?11:rank<=20?5:3;
      const upside=tier*weight[p.level]*clamp(1+(23-age)*.09,.35,1.4)*(p.role==="Hitter"?1:.8);
      const value=upside*(settings.prospects??1);
      return {value,low:value*.3,high:value*1.8,rank,minor:true,years:null,option,
        label:rank?"Organization #"+rank:"Unranked estimate"};
    }
    const war=p.fg?.WAR;
    if(!Number.isFinite(war)||p.performanceYear!==settings.season||!Number.isFinite(age))return null;
    const years=t?.stages.length;
    if(!years)return null;
    const next=p.salary?.find(r=>r.year===settings.season+1)?.base;
    const start= Math.max(0,war*.78+.22*(p.role==="Reliever"?.45:1.3));
    let cost=t.pv/1e6,production=0,range=0;
    t.stages.forEach((code,i)=>{
      const discount=1/1.08**i;
      const wins=Math.max(0,start+Math.min(i+1,Math.max(0,26-age))*.1-Math.max(0,age+i+1-Math.max(age,29))*.24);
      production+=wins*price*discount;
      range+=(.65+Math.abs(wins)*.28+i*.10)*price*discount;
      if(code!==0){
        const arb=code===-1?.8:Math.max(1.1,wins*price*([0,.3,.5,.7,.8,.5][code]));
        cost+=(i===0&&next?next/1e6:arb)*discount;
      }
    });
    const value=production-cost;
    return {value,low:value-range,high:value+range,years,option,cost,production,
      label:t.fixed===years?"Fixed base pay":"Includes estimated pay"};
  }
  function depth(players,teams,season){
    const table={};
    for(const id of teams)table[id]=Object.fromEntries(positions.map(pos=>[pos,{pos,players:[],farm:[],war:0,known:0,sample:0}]));
    for(const p of players){
      const g=table[p.org]?.[position(p)];
      if(!g||p.free||p.discoverable===false)continue;
      if(p.level==="AAA"||p.level==="AA")g.farm.push(p);
      if(p.level!=="MLB")continue;
      g.players.push(p);
      if(p.performanceYear!==season)continue;
      g.sample+=p.sample||0;
      if(Number.isFinite(p.fg?.WAR)){g.known++;g.war+=p.fg.WAR;}
    }
    for(const pos of positions){
      const cells=teams.map(id=>table[id][pos]);
      const percentile=(g,key)=>100*(cells.filter(c=>c[key]<g[key]).length+.5*cells.filter(c=>c[key]===g[key]).length)/cells.length;
      for(const g of cells){
        g.cover=percentile(g,"sample");g.output=percentile(g,"war");
        g.score=100-(.55*g.cover+.45*(g.known?g.output:50));
        g.thin=!g.known||g.known<g.players.length*.5;
      }
      for(const g of cells)g.rank=1+cells.filter(c=>c.score>g.score).length;
    }
    return table;
  }
  function gap(a,b){return Math.abs(a-b)/(5+Math.abs(a)+Math.abs(b));}
  function audit(deals,players,terms,season,knobs={}){
    const lookup=new Map();
    for(const p of players){
      const old=lookup.get(p.id);
      if(!old||p.sample>old.sample)lookup.set(p.id,p);
    }
    const rows=[];
    for(const [date,a,b,left,right] of deals){
      const sides=[left,right].map(ids=>ids.map(id=>lookup.get(id)));
      const packs=sides.map(side=>side.map(p=>p?asset(p,terms,{...knobs,season}):null));
      if(packs.flat().some(v=>!v))continue;
      const [x,y]=packs.map(side=>sum(side.map(v=>v.value)));
      rows.push({date,a,b,sides,x,y,gap:gap(x,y)});
    }
    const tests=[];
    for(const r of rows){
      const rivals=rows.filter(q=>q!==r&&q.sides[1].length===r.sides[1].length&&
        !q.sides[1].some(p=>r.sides.flat().some(o=>o.id===p.id)));
      if(rivals.length)tests.push(sum(rivals.map(q=>gap(r.x,q.y)>r.gap?1:gap(r.x,q.y)===r.gap?.5:0))/rivals.length);
    }

    return {rows,n:tests.length,rate:tests.length?sum(tests)/tests.length:null};
  }
  return {asset,depth,positions,position,optionNames,audit,gap,sum};
})();
if(typeof module!=="undefined")module.exports=Office;
