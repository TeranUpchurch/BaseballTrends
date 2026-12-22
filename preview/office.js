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
    const war=p.fg?.WAR??settings.wars?.get(p);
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
  // The seller pays this share of guaranteed base pay. Transfer it exactly once.
  function retained(asset,term,percent){
    if(!asset||!percent)return asset;
    if(!Number.isFinite(percent)||percent<0||percent>100||!term?.fixed||
       !(term.pv>0)||!Number.isFinite(asset.cost)||asset.cost<term.pv/1e6)return null;
    const cash=term.pv/1e6*percent/100;
    return {...asset,retained:cash,cost:asset.cost-cash,value:asset.value+cash,
      low:asset.low+cash,high:asset.high+cash,label:asset.label+" · "+percent+"% retained"};
  }

  // Add to the lighter side. Existing picks are locked, even when a player has two roles.
  function proposals(teams,locked,pool,estimate,terms,needs){
    const fail=reason=>({reason,options:[]});
    if(teams.length!==2||!teams.every(Boolean)||Number(teams[0])===Number(teams[1]))
      return fail("Choose two different teams.");
    if(!locked.flat().length)return fail("Add a player to build around.");
    const excluded=new Set(),values=[0,0];
    const valid=(p,i)=>p?.org===Number(teams[i])&&!p.free&&p.discoverable!==false&&p.activeRoster!==false&&
      !p.international&&!["retired","restricted","other_contract"].includes(p.marketStatus);
    for(const i of [0,1])for(const p of locked[i]){
      if(!valid(p,i)||excluded.has(p.id))return fail("Check ownership and remove any duplicate players.");
      if(terms[p.id]?.restriction)return fail("A selected contract has trade restrictions to verify. Use the manual simulator.");
      const a=estimate(p);
      if(!Number.isFinite(a?.value))return fail("Enter the missing player values before building a return.");
      values[i]+=a.value;excluded.add(p.id);
    }
    const side=values[0]<values[1]?0:1,recipient=1-side;
    const target=values[recipient]-values[side];
    if(!locked[recipient].length)return fail("This target has negative value. Try retaining salary or adding another player.");
    if(target<.1)return fail("These estimates are already within $0.1M.");
    const candidates=[];
    for(const p of pool){
      if(!valid(p,side)||excluded.has(p.id)||terms[p.id]?.restriction)continue;
      const a=estimate(p);
      if(!(a?.value>0)||!Number.isFinite(a.value)||a.value>=target*2)continue;
      excluded.add(p.id);
      const need=needs[teams[recipient]]?.[position(p)];
      const priority=need&&!need.thin&&need.rank<=10;
      candidates.push({p,a,priority,major:p.level==="MLB"});
    }
    const shortlist=[];
    for(const major of [true,false]){
      const distance=x=>Math.min(...[1,.6,.3].map(f=>Math.abs(x.a.value-target*f)))/target-(x.priority ? .04 : 0);
      shortlist.push(...candidates.filter(x=>x.major===major)
        .sort((x,y)=>distance(x)-distance(y)||x.p.id-y.p.id).slice(0,18));
    }
    const best=new Map();
    let tested=0;
    function visit(picks,start,total){
      if(picks.length){
        tested++;
        const gap=Math.abs(target-total);
        if(gap<=Math.min(target*.65,Math.max(1,target*.3))){
          const majors=picks.filter(x=>x.major).length;
          const style=majors===0?"Prospects":majors===picks.length?"MLB help":"Mixed";
          const priorities=[...new Set(picks.filter(x=>x.priority).map(x=>position(x.p)))];
          const penalty=gap/(target+1)+.018*(picks.length-1)-.035*priorities.length;
          if(!best.has(style)||penalty<best.get(style).penalty){
            best.set(style,{style,penalty,players:picks.map(x=>x.p),priorities,total,gap,
              low:sum(picks.map(x=>x.a.low)),high:sum(picks.map(x=>x.a.high))});
          }
        }
      }
      if(picks.length===3)return;
      for(let i=start;i<shortlist.length;i++){
        const x=shortlist[i];
        if(total+x.a.value<=target*1.65)visit([...picks,x],i+1,total+x.a.value);
      }
    }
    visit([],0,0);
    const nearest=candidates.sort((a,b)=>Math.abs(a.a.value-target)-Math.abs(b.a.value-target)||a.p.id-b.p.id)
      .slice(0,6).map(x=>({p:x.p,gap:Math.abs(x.a.value-target)}));
    if(!nearest.length)return fail("No eligible addition narrows the value gap. Adjust the players or estimates.");
    return {side,recipient,target,tested,nearest,options:[...best.values()].sort((a,b)=>a.penalty-b.penalty)};
  }

  function depth(players,teams,season,wars){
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
      const war=p.fg?.WAR??wars?.get(p);
      if(Number.isFinite(war)){g.known++;g.war+=war;}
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
  return {asset,retained,proposals,depth,positions,position,optionNames,audit,gap,sum};
})();
if(typeof module!=="undefined")module.exports=Office;
