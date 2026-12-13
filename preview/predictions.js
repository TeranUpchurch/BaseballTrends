"use strict";

const historicReturn=106/615;
let modelChosen=false,forecastPick=null,forecastJump=false,forecastReady=false;

function forecastRanks(p,include,model=$("forecastModel").value){
  const f=p.forecast,extension=snapshot.landing?.players[p.id];
  const original=extension?.[0];
  const winter=f[model==="signals"?"winter":model];
  const teams=original?[...f.teams,original]:f.teams;
  const extra=model==="signals"?ClubStudy.effects(p,teams.map(r=>r[0])):null;
  const combined=model==="combined"&&extension?new Map(extension[1].map(r=>[r[0],r.slice(1)])):null;
  const rows=teams.map(([org,need,money,record,moves,payroll,wins,adds,same,usage],i)=>{
    const home=org===f.previous;
    let style=0,room=0,depth=0;
    if(combined){
      [need,money,record,moves,style,room,depth,payroll,wins,adds,same,usage]=combined.get(org);
    }else if(model==="scout"&&snapshot.strategy?.scout[p.id]){
      [need,money,record,moves,style,room,depth]=home?original.slice(20):snapshot.strategy.scout[p.id][i];
    }else if(winter){
      [need,money,record,moves,style]=home?original.slice(model==="committee"?15:10):winter[i];
    }
    if(extra)style=extra[i];
    return {org,need,money,record,moves,style,room,depth,payroll,wins,adds,same,usage,
      original:home,returning:Boolean(home&&include&&p.free),
      weight:Math.exp((need+money+record+moves+style+room+depth)/10000)};
  });
  const total=rows.reduce((s,t)=>s+t.weight,0);
  const multiplier=29*historicReturn/(1-historicReturn);
  const adjusted=rows.reduce((s,t)=>s+t.weight*(t.returning?multiplier:1),0);
  for(const row of rows){
    row.baseline=row.weight/total;
    row.share=row.weight*(row.returning?multiplier:1)/adjusted;
  }
  return rows.sort((a,b)=>b.share-a.share||a.org-b.org);
}

function replayPanel(free){
  const tables=snapshot.landing.tables[free?0:1];
  const panel=element("details",null,"replay");
  const period=element("select");
  period.setAttribute("aria-label","Replay sample");
  options(period,[["1","Latest winter · 2025–26"],["3","All four winters · 2022–26"],["2","Changed teams · 2022–26"],["0","Model selection · 2022–25"]],"1");
  const board=element("div");
  function draw(){
    const index=Number(period.value);
    const names=["Season fit",free?"Winter":"Position need",...(free?["Combined","With return boost"]:["Combined"])];
    const table=element("table");
    const head=table.createTHead().insertRow();
    for(const title of ["Model","First","Top 5","Top 10","Avg rank"])head.append(element("th",title));
    const body=table.createTBody();
    names.forEach((label,i)=>{
      const [,one,five,ten,rank]=tables[!free&&i===2?3:i][index];
      const tr=body.insertRow();
      tr.append(element("th",label));
      for(const value of [one,five,ten])tr.insertCell().textContent=shareLabel(value);
      tr.insertCell().textContent=rank.toFixed(1);
    });
    board.replaceChildren(element("p",tables[0][index][0]+(free?" signings":" trades")+" · actual destination among 30 clubs. Ties receive fractional credit."),table);
  }
  period.onchange=draw;draw();
  panel.append(element("summary","How often did the model find the right team?"),period,board,
    element("p","November 1 roster baseline · November–February moves. Each winter uses earlier winters for training. "+(free?"The boost uses only the return rate known from earlier winters.":"Position need beat the combined model on selection-period log loss. Treat trade projections as exploratory.")));
  return panel;
}

function openForecast(){
  const type=$("forecastType"),query=$("forecastQuery"),position=$("forecastPosition"),team=$("forecastTeam");
  if(!forecastReady){
    if(!snapshot.landing)$("forecastModel").querySelector('[value="combined"]')?.remove();
    const positions=new Set(players.filter(p=>p.forecast).map(p=>p.forecast.position));
    options(position,[["","All positions"],...[...positions].sort().map(pos=>[pos,pos])],"");
    options(team,[["","All clubs"],...entries],"");
    for(const control of [type,position,team,$("forecastModel"),$("candidateSort"),$("forecastReturn")])control.onchange=()=>{
      if(control===type){
        query.value="";position.value="";
        if(snapshot.landing&&!modelChosen)$("forecastModel").value=type.value==="trade"?"winter":"combined";
      }
      if(control===$("forecastModel"))modelChosen=true;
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
    const best=club?ranked.find(r=>r.org===club&&(free||!r.original)):ranked.find(r=>free||!r.original);
    if(best)rows.push({p,best,ranked});
  }
  const relevance=r=>r.best.share*(candidates?(r.p.forecast.risk??1):1);
  rows.sort((a,b)=>relevance(b)-relevance(a)||
    (b.ranked.find(t=>!t.returning)?.share||0)-(a.ranked.find(t=>!t.returning)?.share||0)||a.p.name.localeCompare(b.p.name));
  $("forecastContext").textContent=candidates?"Experimental · Ranked by trade tendency × destination share. Select a player to see the destination breakdown.":(free?(include?"Return boost on · 106 of 615 re-signed. ":"All 30 clubs · no return boost. "):
    "Current club shown as a stay benchmark. Only other teams are trade destinations. ")+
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
  const home=ranked.find(r=>r.original);
  if(home){
    const rank=ranked.indexOf(home);
    const jump=button((p.free?"Previous":"Current")+" club · "+orgs[home.org]+" · #"+(rank+1)+" · "+shareLabel(home.share),()=>{
      if(rank>=10)more.open=true;
      home.control.click();home.control.focus();
    },"seeMetrics");
    heading.append(jump);
  }
  if(snapshot.landing)detail.append(replayPanel(p.free));
  const more=element("details",null,"forecastMore");
  more.append(element("summary","Other destinations ("+(ranked.length-10)+")"));
  function explain(row,index){
    detail.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed","false");
    row.control.setAttribute("aria-pressed","true");
    explanation.replaceChildren(linkedText("h3","#"+(index+1)+" · "+orgs[row.org],row.org));
    if(PlayerLab.supports(p,"parks"))explanation.append(button("See contact at this park",()=>PlayerLab.open(p,"parks",row.org),"seeMetrics"));
    if(row.original)explanation.append(element("p",row.returning?
      "Return advantage · "+shareLabel(row.baseline)+" → "+shareLabel(row.share)+" after weighting by the historical 17.2% return rate.":
      p.free?"Previous club · no return boost.":"Current club · stay benchmark only."));
    const parts=[
      ["Position need",row.need,row.usage+" "+(p.role==="Hitter"?"PA":"BF")+" among remaining "+f.position+" peers"],
      [f.price?"Payroll × salary":"Payroll",row.money,"$"+row.payroll+"M estimated payroll"],
      ["Team record",row.record,row.wins+" regular-season wins"],
      ["Recent moves",row.moves,row.adds+" qualifying additions · "+row.same+" at position"]
    ];
    const model=$("forecastModel").value, winter=f[model];
    const scout=model==="scout"&&snapshot.strategy?.scout[p.id];
    if(model==="combined"){
      parts[0][0]="Position depth & performance";
      parts[0][2]+=" on November 1";
      parts[3][2]+=" before November 1";
      parts.push(["Style & tendencies",row.style,"Peer similarity, prior acquisitions and draft preferences"],
                 ["Payroll room",row.room,"Prior payroll less known guarantees"],
                 ["Returning depth",row.depth,"Contract and service-adjusted workload"]);
    }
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
  if($("forecastModel").value==="combined")detail.append(element("p","25 signals · November 1 roster baseline with available salary projections. Original club included without counting the player in its peer group."));
  if($("forecastModel").value==="scout")detail.append(element("p",snapshot.strategy?.scout[p.id]?
    "Experimental · November 1 roster and contract estimates, prior winters’ acquisitions and available salary projections. See the separate replay below.":"Season inputs missing. Showing the destination model."));
  if($("forecastModel").value==="signals")detail.append(element("p","Experimental overlay on winter rankings. The accuracy dashboard tracks the underlying winter model separately."));
  if(!p.free)detail.append(button("Open trade watch",()=>{ClubStudy.open("watch");FanDesk.goClub("strategy",f.previous);},"seeMetrics"));
  if(!p.free){
    detail.append(button("Explore "+clubCodes[best.org][0]+" needs",()=>FanDesk.goClub("needs",best.org),"seeMetrics"),
      button("Build trade with "+clubCodes[best.org][0],()=>FanDesk.target(p,best.org),"seeMetrics"));
  }
}
