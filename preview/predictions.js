"use strict";

const historicReturn=106/615;
let forecastPick=null,forecastJump=false,forecastReady=false;

function forecastRanks(p,include){
  const f=p.forecast;
  const model=$("forecastModel").value, winter=f[model==="signals"?"winter":model];
  const extra=model==="signals"?ClubStudy.effects(p,f.teams.map(r=>r[0])):null;
  const rows=f.teams.map(([org,need,money,record,moves,payroll,wins,adds,same,usage],i)=>{
    let style=0,room=0,depth=0;
    if(model==="scout"&&snapshot.strategy?.scout[p.id]){
      [need,money,record,moves,style,room,depth]=snapshot.strategy.scout[p.id][i];
    }
    if(winter)[need,money,record,moves,style]=winter[i];
    if(extra)style=extra[i];
    return {
    org,need,money,record,moves,style,room,depth,payroll,wins,adds,same,usage,
    weight:Math.exp((need+money+record+moves+style+room+depth)/10000)
  };});
  const total=rows.reduce((s,t)=>s+t.weight,0);
  const reserve=include&&p.free?historicReturn:0;
  for(const row of rows)row.share=(1-reserve)*row.weight/total;
  if(reserve)rows.push({org:f.previous,share:reserve,returning:true});
  return rows.sort((a,b)=>b.share-a.share||a.org-b.org);
}

function openForecast(){
  const type=$("forecastType"),query=$("forecastQuery"),position=$("forecastPosition"),team=$("forecastTeam");
  if(!forecastReady){
    const positions=new Set(players.filter(p=>p.forecast).map(p=>p.forecast.position));
    options(position,[["","All positions"],...[...positions].sort().map(pos=>[pos,pos])],"");
    options(team,[["","All clubs"],...entries],"");
    for(const control of [type,position,team,$("forecastModel"),$("candidateSort"),$("forecastReturn")])control.onchange=()=>{
      if(control===type){query.value="";position.value="";}
      showForecast();
    };
    query.oninput=()=>showForecast();
    forecastReady=true;
  }
  if(forecastJump||(!forecastPick&&carry?.forecast)){
    if(!forecastJump)forecastPick=carry;
    type.value=forecastPick.free?"free":"trade";
    position.value=team.value=query.value="";
    forecastJump=false;
  }
  showForecast();
}
const shareLabel=value=>(value*100).toFixed(1)+"%";

function showForecast(){
  const free=$("forecastType").value==="free",include=free&&$("forecastReturn").checked;
  const club=Number($("forecastTeam").value),position=$("forecastPosition").value;
  const q=playerQueryText($("forecastQuery").value);
  $("returnChoice").hidden=!free;
  $("candidateChoice").hidden=free||!club;
  const candidates=!free&&club&&$("candidateSort").value==="candidate";
  const rows=[];
  for(const p of players){
    if(!p.forecast||!!p.free!==free||position&&position!==p.forecast.position||q&&!clean(p.name).includes(q))continue;
    const ranked=forecastRanks(p,include);
    const best=club?ranked.find(r=>r.org===club):ranked[0];
    if(best)rows.push({p,best,ranked});
  }
  const relevance=r=>r.best.share*(candidates?(r.p.forecast.risk??1):1);
  rows.sort((a,b)=>relevance(b)-relevance(a)||
    (b.ranked.find(t=>!t.returning)?.share||0)-(a.ranked.find(t=>!t.returning)?.share||0)||a.p.name.localeCompare(b.p.name));
  $("forecastContext").textContent=candidates?"Experimental · Ranked by trade tendency × destination share. Select a player to see the destination breakdown.":(free?(include?"Return option on · 106 of 615 re-signed (17.2%). ":"Former club excluded. "):
    "Where could a player go if traded? Select a destination to find potential trade candidates. ")+
    "Single-club MLB seasons with 100+ PA or BF. Shares compare destinations for one player.";
  const list=$("forecastList"),detail=$("forecastDetail");
  list.replaceChildren();detail.replaceChildren();
  const heading=$("forecastListTitle");
  heading.replaceChildren(element("strong",rows.length+(free?" free agents":" scenarios")),element("small",candidates?"Candidate rank":club?"Share for "+orgs[club]:"Leading destination"));
  if(!rows.length){
    forecastPick=null;
    list.append(element("p","No eligible players match these filters.","empty"),button("Clear prediction filters",()=>{
      $("forecastQuery").value=$("forecastPosition").value=$("forecastTeam").value="";showForecast();
    }));
    detail.append(element("p","Choose a player to see projected destinations."));
    return;
  }
  const selected=rows.find(row=>row.p===forecastPick)||rows[0];
  forecastPick=selected.p;
  function select(row,clicked){
    if(clicked){forecastPick=carry=row.p;}
    list.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed","false");
    row.control.setAttribute("aria-pressed","true");
    forecastDetail(row.p,row.ranked,row.best);
    if(clicked&&matchMedia("(max-width:850px)").matches)detail.scrollIntoView({block:"start"});
  }
  for(const [index,row] of rows.entries()){
    const {p,best}=row;
    const line=button("",()=>select(row,true),"forecastLine");
    const names=element("span");
    const dest=element("small");
    dest.append(p.forecast.position+" · "+(candidates?orgs[p.forecast.previous]:orgs[best.org]));
    names.append(p.name,dest);
    row.control=line;
    row.control.setAttribute("aria-label","Predictions for "+p.name+" · "+shareLabel(best.share));
    row.control.setAttribute("aria-pressed","false");
    line.append(names,element("strong",(candidates?"#"+(index+1):shareLabel(best.share))+"  ›"));list.append(line);
  }
  select(selected,false);
  list.scrollTop=Math.max(0,selected.control.offsetTop-list.clientHeight/2);
}

function forecastDetail(p,ranked,best){
  const detail=$("forecastDetail"),f=p.forecast;
  detail.replaceChildren();
  const heading=element("div",null,"forecastHero");
  heading.append(linkedText("h2",p.name,p),element("p",[f.position,p.free?"Free agent":"Trade scenario",
    p.free?(f.price?"Projected AAV · $"+Number(f.price.toFixed(2))+"M":"No projected salary"):"Current club · "+orgs[f.previous]].join(" · ")));
  const meta=element("div",null,"forecastMeta");
  meta.append(element("strong","Destination"),element("small","Model share"));
  const explanation=element("section",null,"forecastWhy"),chart=element("div",null,"forecastChart");
  const back=button("↑ Back to players",()=>{
    const selected=$("forecastList").querySelector('[aria-pressed="true"]');
    selected?.focus({preventScroll:true});selected?.scrollIntoView({block:"center"});
  },"forecastBack");
  detail.append(back,heading,meta,chart,explanation);
  const more=element("details",null,"forecastMore");
  more.append(element("summary","Other destinations ("+(ranked.length-10)+")"));
  function explain(row,index){
    detail.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed","false");
    row.control.setAttribute("aria-pressed","true");
    explanation.replaceChildren(linkedText("h3","#"+(index+1)+" · "+orgs[row.org],row.org));
    if(PlayerLab.supports(p,"parks"))explanation.append(button("See contact at this park",()=>PlayerLab.open(p,"parks",row.org),"seeMetrics"));
    if(row.returning){
      explanation.append(element("p","The optional return setting gives the former club the observed five-winter return share. The other 29 clubs split the remaining 82.8%."));
      return;
    }
    const parts=[
      ["Position need",row.need,row.usage+" "+(p.role==="Hitter"?"PA":"BF")+" among remaining "+f.position+" peers"],
      [f.price?"Payroll × salary":"Payroll",row.money,"$"+row.payroll+"M estimated payroll"],
      ["Team record",row.record,row.wins+" regular-season wins"],
      ["Recent moves",row.moves,row.adds+" qualifying additions · "+row.same+" at position"]
    ];
    const model=$("forecastModel").value, winter=f[model];
    const scout=model==="scout"&&snapshot.strategy?.scout[p.id];
    if(scout){
      parts[0][2]="Incumbent workload at the start of November";
      parts[3][2]="Additions before November 1";
    }
    if((["winter","signals"].includes(model)||scout)&&!p.free)parts.splice(1);
    if(scout)parts.push(["Payroll room",row.room,"Prior payroll less observed next-year guarantees"],
                         ["Returning depth",row.depth,"Workload adjusted by service and contract status"]);
    if(model==="signals"||scout){
      const match=ClubStudy.signal(p,row.org);
      parts.push(["Acquisition tendencies",row.style,match?
        match.matched.slice(0,3).map(m=>m.name+(m.push>=0?" ↑":" ↓")).join(" · "):"Limited overlap · no direct signal"]);
      explanation.append(button("Explore team tendencies",()=>{ClubStudy.open("moves");FanDesk.goClub("strategy",row.org);},"seeMetrics"));
    }
    if(model==="committee"){
      parts[0][0]="Depth, workload & performance";
      parts.push(["Season fit",row.style,"Walks, strikeouts and power against the receiving club"]);
    }
    if((winter||model==="signals"||scout)&&p.free){
      parts[1][0]="Payroll × player profile";
      parts[2][0]="Team record × player profile";
    }
    for(const [label,v,text] of parts){
      const item=element("div",null,"forecastFactor");
      const caption=element("div",label);caption.append(element("small",text));
      item.append(caption,element("strong",Math.abs(v)<50?"Neutral":v>0?"Raises rank":"Lowers rank"));
      explanation.append(item);
    }
    explanation.append(element("small","Effects are relative to the other clubs. Shares are model weights, not calibrated odds."));
  }
  ranked.forEach((row,i)=>{
    const item=element("div",null,"forecastRank");
    const control=button("",()=>{
      explain(row,i);
      item.after(explanation);
    });
    const bar=element("span",null,"track"),fill=element("i");
    fill.style.width=100*row.share/ranked[0].share+"%";
    bar.append(fill);control.append(bar,element("strong",shareLabel(row.share)));
    control.setAttribute("aria-label","Explain "+orgs[row.org]+" · "+shareLabel(row.share));
    control.setAttribute("aria-pressed","false");
    row.control=control;
    item.append(element("small",String(i+1)),teamLink(row.org),control);
    (i<10?chart:more).append(item);
  });
  chart.append(more);
  more.open=ranked.indexOf(best)>=10;
  explain(best,ranked.indexOf(best));
  const methods=button("Compare model accuracy",()=>{
    openScores(true,true);$("showScores").focus();
  },"seeMetrics");
  detail.append(methods);
  if($("forecastModel").value==="scout")detail.append(element("p",snapshot.strategy?.scout[p.id]?
    "Experimental · November 1 roster and contract estimates, prior winters’ acquisitions and available salary projections. See the separate replay below.":"Season inputs missing. Showing the destination model."));
  if($("forecastModel").value==="signals")detail.append(element("p","Experimental overlay on winter rankings. The accuracy dashboard tracks the underlying winter model separately."));
  if(!p.free)detail.append(button("Open trade watch",()=>{ClubStudy.open("watch");FanDesk.goClub("strategy",f.previous);},"seeMetrics"));
  if(!p.free){
    detail.append(button("Explore "+clubCodes[best.org][0]+" needs",()=>FanDesk.goClub("needs",best.org),"seeMetrics"),
      button("Build trade with "+clubCodes[best.org][0],()=>FanDesk.target(p,best.org),"seeMetrics"));
  }
}
