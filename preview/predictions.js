"use strict";
// Load one release's model inputs atomically. No player gets a partial forecast.
let modelRequest=null;
function loadModels(){
  if(!snapshot.models)return Promise.resolve();
  if(!modelRequest){
    modelRequest=Promise.all(["landing","exchange","strategy","forecast"].map(key=>readAsset(snapshot.models[key])))
      .then(([landing,exchange,strategy,packed])=>{
        const {studies={},...strategyData}=strategy;
        for(const key of ["operations","destinations"]){
          if(snapshot.lab?.[key]?.deferred&&!studies[key])throw Error("Missing model study");
        }
        const forecasts=unpackRows(packed);
        if(!forecasts.every(([i,data])=>snapshot.players[i]&&data.teams.length===29))throw Error("Invalid forecast");
        for(const [i,data] of forecasts)snapshot.players[i].forecast=data;
        if(snapshot.lab)Object.assign(snapshot.lab,studies);
        Object.assign(snapshot,{landing,exchange,strategy:strategyData});
        delete snapshot.models;
        delete snapshot.forecastKeys;
      }).finally(()=>modelRequest=null);
  }
  return modelRequest;
}

let pendingNavigation;
function canForecast(p){
  return p&&Boolean(p.forecast||snapshot.forecastKeys?.[profileKey(p)]);
}
function withModels(resume,back){
  const dialog=element("dialog",null,"studyLoader");
  pendingNavigation=dialog;
  const status=element("p","Loading prediction data…");
  status.setAttribute("role","status");
  dialog.setAttribute("aria-label","Prediction data");
  dialog.append(status);
  document.body.append(dialog);
  dialog.showModal();
  const cancel=()=>{dialog.remove();(back||routeFromHashFallback)();};
  function routeFromHashFallback(){
    if(location.hash==="#"+view||!document.body.dataset.section)navigate("market",false,true);
    else navigate(view);
  }
  dialog.oncancel=cancel;
  function run(){
    status.textContent="Loading prediction data…";
    dialog.replaceChildren(status);
    loadModels().then(()=>{
      if(dialog.isConnected){dialog.remove();resume();}
    },()=>{
      if(!dialog.isConnected)return;
      status.textContent="Prediction data couldn’t load. No partial results were used.";
      dialog.append(button("Retry",run),button("Back",cancel));
    });
  }
  run();
}


const historicReturn=106/615;
let modelChosen=false,forecastPick=null,forecastJump=false,forecastReady=false;

function forecastRanks(p,include,model=$("forecastModel").value){
  const f=p.forecast,extension=snapshot.landing?.players[p.id];
  const original=extension?.[0];
  const winter=f[model==="signals"?"winter":model];
  const teams=original?[...f.teams,original]:f.teams;
  const extra=model==="signals"?ClubStudy.effects(p,teams.map(r=>r[0])):null;
  const combined=model==="combined"&&extension?new Map(extension[1].map(r=>[r[0],r.slice(1)])):null;
  const trade=snapshot.exchange?.deals[p.id];
  const offset=p.free?0:model==="package"?6:model==="glove"?12:0;
  const exchange=trade&&["control","package","glove"].includes(model)?new Map(extension[1].map(([id,...data],j)=>[id,[trade[1][j].slice(offset),data.slice(7)]])):null;
  const rows=teams.map(([org,need,money,record,moves,payroll,wins,adds,same,usage],i)=>{
    const home=org===f.previous;
    let style=0,room=0,depth=0,defense=0;
    if(exchange){
      const [effects,context]=exchange.get(org);
      if(p.free)[need,money,record,moves,style,room,depth,defense]=effects;
      else [need,record,money,moves,style,defense]=effects;
      [payroll,wins,adds,same,usage]=context;
    }else if(combined){
      [need,money,record,moves,style,room,depth,payroll,wins,adds,same,usage]=combined.get(org);
    }else if(model==="scout"&&snapshot.strategy?.scout[p.id]){
      [need,money,record,moves,style,room,depth]=home?original.slice(20):snapshot.strategy.scout[p.id][i];
    }else if(winter){
      [need,money,record,moves,style]=home?original.slice(model==="committee"?15:10):winter[i];
    }
    if(extra)style=extra[i];
    return {org,need,money,record,moves,style,room,depth,defense,payroll,wins,adds,same,usage,
      original:home,returning:Boolean(home&&include&&p.free),
      weight:Math.exp((need+money+record+moves+style+room+depth+defense)/10000)};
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

const forecastHistoryRequests=new Map();
const forecastDate=value=>String(value).replace(/(....)(..)(..)/,"$1-$2-$3");
function forecastVersionLabel(v,boost=false){
  return v?Math.floor(v/10000)+" v"+(Math.floor(v/100)%100)+(boost?" + bonus "+v%100:""):"Unversioned";
}
function forecastVersion(row,boost=false){
  const day=forecastDate(row[0]),market=row.length===3?(boost?1:0):2;
  const epoch=snapshot.prospective?.[7]?.[0].findLast(([start])=>start<=day);
  return epoch?.[1][market][market===2?1:0]||0;
}
async function readForecastHistory(p){
  const paths=snapshot.historyAssets,path=paths[p.id%paths.length];
  if(!forecastHistoryRequests.has(path)){
    forecastHistoryRequests.set(path,readAsset(path).catch(error=>{
      forecastHistoryRequests.delete(path);
      throw error;
    }));
  }
  return (await forecastHistoryRequests.get(path))[p.id];
}
function forecastHistoryPanel(p,since){
  const panel=element("section",null,"forecastHistory");
  panel.setAttribute("aria-live","polite");
  const paths=snapshot.historyAssets;
  const empty=()=>panel.replaceChildren(element("p","No archived predictions for this player yet. History starts when the player qualifies for a signing or trade forecast."));
  if(!paths?.length||p.international){empty();return panel;}
  async function load(){
    panel.replaceChildren(element("p","Loading saved predictions…"));
    try{
      const rows=await readForecastHistory(p);
      if(!rows?.length){empty();return;}
      show(rows);
    }catch{
      panel.replaceChildren(element("p","Prediction history unavailable."),button("Retry",load));
    }
  }
  function show(rows){
    const day=forecastDate;
    const pct=value=>(value/100).toFixed(2)+"%";
    const boost=element("input"),toggle=element("label"),body=element("div");
    boost.type="checkbox";
    toggle.append(boost,"Return advantage for signings");
    panel.replaceChildren(element("h3","Prediction history"));
    if(rows.some(r=>r.length===3))panel.append(toggle);
    panel.append(body);
    const line=r=>boost.checked&&r[2]?r[2]:r[1];
    function draw(){
      const latest=rows[0],prior=since?rows.find(r=>day(r[0])===since):rows[1],top=line(latest);
      const version=r=>forecastVersion(r,boost.checked);
      const caption=r=>(r.length===3?"Free agent · Combined":"Trade · Control & payroll")+" · "+
        forecastVersionLabel(version(r),r.length===3&&boost.checked);
      body.replaceChildren(element("p",day(latest[0])+" · "+caption(latest)));
      for(const [club,share] of top){
        const row=element("div",null,"historyPick"),rail=element("span"),fill=element("i");
        fill.style.width=100*share/Math.max(1,top[0][1])+"%";
        rail.append(fill);
        row.append(teamLink(club),rail,element("strong",pct(share)));
        body.append(row);
      }
      if(!prior){
        body.append(element("p","First saved forecast. Changes will appear after another eligible day."));
        return;
      }
      const before=line(prior);
      const delta=top[0][1]-before[0][1];
      const update=latest.length!==prior.length?"Market changed from "+caption(prior)+".":
        version(latest)!==version(prior)?
          (version(latest)&&version(prior)?"Forecast version changed.":"One forecast has no recorded model version."):
        top[0][0]!==before[0][0]?"First pick changed from "+orgs[before[0][0]]+" to "+orgs[top[0][0]]+".":
        "Same first pick · "+(delta?((delta>0?"+":"")+(delta/100).toFixed(2)+" percentage points"):"unchanged share");
      body.append(element("p",update+" Compared with "+day(prior[0])+"."));
      const changes=element("input"),filter=element("label"),list=element("div");
      changes.type="checkbox";filter.append(changes,"Only changes to the top three");
      body.append(filter,list);
      function timeline(){
        list.replaceChildren();
        const visible=rows.filter((r,i)=>{
          const prev=rows[i+1];
          return !changes.checked||!prev||r.length!==prev.length||line(r).some(([club],j)=>club!==line(prev)[j][0]);
        });
        let offset=0;
        function more(){
          const group=visible.slice(offset,offset+14);
          for(const r of group){
            const card=element("div",null,"historyDay");
            card.append(element("small",day(r[0])+" · "+caption(r)));
            for(const [club,share] of line(r)){
              const team=element("span",clubCodes[club][0]);
              team.title=orgs[club];
              team.append(element("strong",pct(share)));card.append(team);
            }
            list.append(card);
          }
          offset+=group.length;
          if(offset<visible.length){
            const next=button("Earlier forecasts",()=>{next.remove();more();});
            list.append(next);
          }
        }
        more();
      }
      changes.onchange=timeline;timeline();
    }
    boost.onchange=draw;draw();
  }
  load();
  return panel;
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
    if(snapshot.exchange){
      const part=index===3||index===2?2:index;
      if(!free){
        const test=element("table");
        test.createTHead().innerHTML="<tr><th>Trade model</th><th>Top 5</th><th>Top 10</th><th>Avg rank</th></tr>";
        const body=test.createTBody();
        for(const [i,label] of [[0,"Position need"],[1,"Buyer & seller"],[10,"Control + need"],[12,"Control + payroll"],[18,"+ defense"],[3,"Return assets"],[6,"Full package"],[7,"Package + defense"]]){
          const [,five,ten,avg]=snapshot.exchange.tables[i][part];
          const row=body.insertRow();
          row.append(element("th",label));
          for(const v of [shareLabel(five),shareLabel(ten),avg.toFixed(1)])row.insertCell().textContent=v;
        }
        board.append(element("h3","Trade destinations only"),element("p","29 potential partners · excludes the current club. Control + payroll led the non-defense models on earlier top-five results. First-place results are weak. Treat these as shortlists."),test);
      }else if(index!==2){
        const [base,defense]=snapshot.exchange.signs.map(m=>m[part][1]);
        board.append(element("p","Combined top five · "+shareLabel(base)+" without defensive preferences, "+shareLabel(defense)+" with them. Defense remains outside the default forecast."));
      }
    }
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
        if(snapshot.landing&&!modelChosen)$("forecastModel").value=type.value==="trade"&&snapshot.exchange?"control":"combined";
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
  const menu=$("forecastModel");
  for(const k of ["control","package"])menu.querySelector('[value="'+k+'"]').hidden=free||!snapshot.exchange;
  if(free&&["control","package"].includes(menu.value)){menu.value="combined";modelChosen=false;}
  if(!free&&!modelChosen&&snapshot.exchange)menu.value="control";
  const club=Number($("forecastTeam").value),position=$("forecastPosition").value;
  const q=playerQueryText($("forecastQuery").value);
  $("returnChoice").hidden=!free;
  $("candidateChoice").hidden=free||!club;
  const candidates=!free&&club&&$("candidateSort").value==="candidate";
  const rows=[];
  for(const p of players){
    if(!p.forecast||!!p.free!==free||position&&position!==p.forecast.position||q&&!searchableName(p).includes(q))continue;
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
    if(!p.free&&["control","package","glove"].includes(model)){
      const [years,salary,wins]=snapshot.exchange.deals[p.id][0];
      const broad=model==="package";
      parts.length=0;
      if(row.original){
        explanation.append(element("p","Neutral benchmark. The club cannot trade with itself."));
        return;
      }
      parts.push(["Position need × control",row.need,row.usage+" "+(p.role==="Hitter"?"PA":"BF")+" at "+f.position+" on November 1"],
        ["Competitive window",row.record,row.wins+" wins at destination · "+wins+" at source. Prior record is a proxy for buying and selling."],
        ["Contract fit",row.money,(years==null?"Unknown control":years+" estimated years of control")+" · "+(salary==null?"Unknown salary":"$"+salary.toFixed(2)+"M guaranteed next year or prior base")+" · $"+row.payroll+"M prior payroll"]);
      if(broad)parts.push(["Potential return",row.moves,"Prospects by rank and level plus MLB depth at the selling club’s thinner positions"],
                          ["Style & activity",row.style,"Season similarity and qualifying acquisitions"]);
      explanation.append(element("p",broad?"Experimental · Includes prospect and surplus depth estimates. No actual return package is used.":"Estimated control uses service time and guaranteed years. Payroll room uses known commitments. Options and partial seasons can change the estimate."));
      explanation.append(FanDesk.returnsFor(p,row.org));
    }
    if(model==="combined"||model==="glove"&&p.free){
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
    if(model==="glove"){
      parts.push(["Defense",row.defense,p.tracking?.defense?"Primary-position fielding, incumbent defense and acquisition trends":"No direct fielding signal"]);
      explanation.append(element("p","Experimental refit. Coefficients for non-fielding factors also change. The historical evidence is mixed."));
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

if(typeof module!=="undefined")module.exports=forecastRanks;
