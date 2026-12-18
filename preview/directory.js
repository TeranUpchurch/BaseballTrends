"use strict";

// Copy only an explicitly constructed public URL. Fall back to a selected field.
function shareActions(label,makeURL,success,extra){
  const bar=element("div",null,"pairShare"),status=element("small");
  status.setAttribute("role","status");
  const copy=button("Copy "+label+" link",async()=>{
    const url=makeURL();
    bar.querySelector("input")?.remove();
    try{
      await navigator.clipboard.writeText(url);
      status.textContent=success;
    }catch{
      const input=element("input");
      input.readOnly=true;input.value=url;
      input.setAttribute("aria-label",label[0].toUpperCase()+label.slice(1)+" link");
      status.textContent="Select and copy this link.";
      bar.append(input);input.focus();input.select();
    }
  });
  bar.append(copy);
  if(extra)bar.append(extra);
  bar.append(status);
  return bar;
}

// Current-only signals must never be presented as historical roster facts.
function profileContext(p,openBio){
  const line=element("div",null,"profileContext");
  const current=dateIndex===latestDate;
  const age=p.bio?.age;
  const bits=[];
  if(current&&age!=null)bits.push("Age "+age);
  if(p.sample!=null&&p.role!=="Unknown"&&seasonStatus(p)!=="empty")bits.push(p.sample+(p.role==="Hitter"?" PA":" BF"));
  if(current){
    const salary=p.salary?.find(s=>s.year===snapshot.season);
    if(p.free&&!p.international)bits.push("Availability checked "+snapshot.dates[latestDate]);
    else if(Number.isFinite(salary?.base))bits.push(snapshot.season+" base "+moneyShort(salary.base)+(salary.estimated?" est.":""));
  }else bits.push("Roster "+snapshot.dates[dateIndex]);
  if(bits.length)line.append(button(bits.join(" · ")+" ›",openBio));
  if(p.fallbackReason)line.append(element("small","Using "+(p.performanceYear||"prior season")+" stats. "+p.fallbackReason));
  if(current&&p.injuryHistory)line.append(element("small","Last IL or rehab move · "+p.injuryHistory));
  return line;
}

function clubSignals(p,row,openMetrics){
  const club=Number(row?.org);
  const bar=element("section",null,"clubSignals");
  const code=clubCodes[club]?.[0];
  bar.setAttribute("aria-label",(orgs[club]||"Player")+" outlook");
  function tile(title,value,caption,go){
    const item=button("",go);
    item.append(element("small",title),element("strong",value),element("small",caption));
    return item;
  }
  if(code&&row.score!=null)bar.append(tile(code+" fit",row.score.toFixed(1)+" / 100","Compare stats ›",openMetrics));
  if(canForecast(p)){
    const title=p.free?"Free agency":"If traded";
    function prediction(){
      if(!p.forecast){
        const load=tile(title,"Load share","Predictions ›",()=>withModels(()=>{
          if(!load.isConnected)return;
          const ready=prediction();
          load.replaceWith(ready);ready.focus({preventScroll:true});
        },()=>load.focus({preventScroll:true})));
        return load;
      }
      const model=p.free||!snapshot.exchange?"combined":"control";
      const boost=p.free&&$("forecastReturn").checked;
      const ranked=forecastRanks(p,boost,model);
      const match=ranked.find(r=>r.org===club);
      const show=()=>{
        modelChosen=true;$("forecastModel").value=model;
        forecastPick=p;forecastJump=true;navigate("predictions");
        if(!match)return;
        const detail=$("forecastDetail");
        const at=ranked.indexOf(match);
        detail.querySelector(".forecastMore").open=at>=10;
        const control=detail.querySelectorAll(".forecastRank button")[at];
        control.click();control.focus({preventScroll:true});
        control.scrollIntoView({block:"center"});
      };
      if(!match)return tile(title,"All clubs","Predictions ›",show);
      if(!p.free&&match.original)return tile(code+" stay benchmark",shareLabel(match.share),"Compare clubs ›",show);
      return tile(code+" model share",shareLabel(match.share),p.free?(boost?"Return boost on ›":"Free agency ›"):"Trade model ›",show);
    }
    bar.append(prediction());
  }
  const growth=code&&PlayerLab.developmentEdge(p,club);
  if(growth)bar.append(tile(code+" development",growth.label,"New arrivals ›",growth.open));
  if(!bar.childElementCount)return null;
  const wrap=element("div",null,"playerOutlook");
  wrap.append(bar);
  const notes=[];
  if(canForecast(p))notes.push("Model shares compare destinations"+(p.free?".":", including a stay benchmark."));
  if(growth)notes.push("Development estimates the edge over similar players in percentile points.");
  if(notes.length)wrap.append(element("small",notes.join(" ")));
  return wrap;
}

function playerQueryText(value){
  return clean(value.trim()).replace(/^(aj )?puck$/,"$1puk");
}
function hideSearch(){
  $("suggest").hidden=$("playerResults").hidden=true;
}
function bindLookup(input,panel,teams){
  function openSearch(key){
    navigate("finder",false,true,key);
    if(!$("showFound").disabled)$("showFound").click();
  }
  function update(){
    hideSearch();
    panel.replaceChildren();
    const q=playerQueryText(input.value);
    function add(title,text,go){
      const result=button(title,()=>{
        input.value="";
        hideSearch();
        if(teams)setDate(latestDate);
        go();
      });
      result.append(element("small",text));panel.append(result);
    }
    if(!q){
      if(!teams)return;
      for(const [key,title,text] of [
        ["home","My team","Dashboard and latest moves"],["watch","Watchlists","Track your players"],["trade","Trade simulator","Build a two-team deal"],
        ["finder","Stat search","Find players by metric or percentile"],
        ["roster","Browse teams","Explore rosters, trends and player fits"],
        ["compare","Head-to-head","Compare two players with one club"],
        ["shortlist","My shortlist","Return to saved players"]
      ])add(title,text,()=>navigate(key));
      panel.hidden=false;
      return;
    }
    if(teams){
      const teamQuery=q.replace(/^(free agents? for |free agents? |fa )/,"").replace(/ (free agents?|fa)$/,"");
      const clubs=entries.filter(([id,name])=>clean(name).includes(teamQuery)||clubCodes[id]?.[0].toLowerCase()===teamQuery||(id==="133"&&teamQuery==="oak")||(id==="120"&&["was","wsn","nats"].includes(teamQuery)));
      if(["free agents","free agent","fa"].includes(q))add("Free agent market","Rank available players by team or skill",()=>navigate("market"));
      if(teamQuery!==q&&clubs.length===1)add("Free agents for "+clubs[0][1],"Rank available players by fit",()=>openClubView(clubs[0][0],"market"));
      for(const [id,name] of clubs.slice(0,4)){
        add(name,"Team · Roster, fits & trends",()=>{$("source").value=id;navigate("roster",false,true);});
      }
      if(teamQuery===q&&clubs.length===1){
        const [id,name]=clubs[0];
        add("Free agents for "+name,"Rank available players by fit",()=>openClubView(id,"market"));
      }
    }
    if(teams&&q.length>=2){
      if(["trades","traded players","signings","free agent signings"].includes(q)){
        const trades=q.startsWith("trade");
        add(trades?"Traded players":"Free-agent signings","Transactions · Review destination fits",()=>navigate("transactions",false,false,trades?"trades":"signings"));
      }
      const shortcuts={
        transform:["pitcher projections","pitcher transformation","velocity projections"],
        mechanics:["pitch movement","pitch mix","swing mechanics","pitch changes"],
        growth:["player development","development","improve skills"],
        parks:["spray chart","spray charts","ballpark","park fit"],
        deadline:["deadline","playoff odds"],strategy:["scouting grades","draft","roster pressure","trade watch","payroll"],
        needs:["needs"],partners:["partners"],trade:["simulate trade"],control:["control"],
        market:["market"],player:["player fits"],finder:["stat finder","search stats"],compare:["compare players"],
        home:["dashboard"],roster:["rosters","browse teams"],target:["team targets"],watch:["watchlist"],
        shortlist:["shortlist"],transactions:["transactions"],system:["compare systems"],predictions:["predictions"]
      };
      const phrase=s=>clean(s).replace(/[^a-z0-9]+/g," ").trim();
      const term=phrase(q);
      const pages=Object.keys(labels).map(page=>{
        const aliases=[labels[page][0],...(shortcuts[page]||[])].map(phrase);
        return {page,aliases,exact:aliases.includes(term)};
      });
      const navigateTool=(page,club)=>{
        const tab={draft:"draft","scouting grades":"grades","trade watch":"watch","roster pressure":"pressure",payroll:"depth"};
        if(page==="strategy")ClubStudy.open(Object.keys(tab).map(k=>term.endsWith(k)?tab[k]:null).find(Boolean)||"moves");
        if(!club)return navigate(page);
        if(page==="trade")return FanDesk.start(club);
        if(page==="roster"){$("source").value=club;return navigate(page,false,true);}
        if(page==="target")return openClubView(club,page);
        FanDesk.goClub(page,club);
      };
      for(const {page,aliases,exact} of pages){
        if(exact)add(labels[page][0],labels[page][1],()=>navigateTool(page));
        if(!["strategy","needs","deadline","trade","control","home","roster","target"].includes(page))continue;
        const alias=aliases.find(a=>term.endsWith(" "+a));
        if(!alias)continue;
        const prefix=term.slice(0,-alias.length-1);
        const matches=entries.filter(([id,name])=>phrase(name).includes(prefix)||clubCodes[id][0].toLowerCase()===prefix);
        if(matches.length===1){
          const [id,name]=matches[0];
          add(name+" · "+labels[page][0],labels[page][1],()=>navigateTool(page,id));
        }
      }
      if(term.length>=4&&!pages.some(r=>r.exact)){
        for(const {page} of pages.filter(r=>r.aliases.some(a=>a.startsWith(term))).slice(0,2)){
          add(labels[page][0],labels[page][1],()=>navigateTool(page));
        }
      }
      const query=q.replace(/^(free agents?|fa) /,"").replace(/ leaders?$/,"");
      for(const item of statLeaders){
        if(![clean(item.name),item.slug,...item.aliases.split("|")].includes(query))continue;
        const free=/^(free agents?|fa) /.test(q);
        add(item.name+" leaders",(free?"Free agents":"MLB")+" · "+(item.role==="Hitter"?"Hitters":"Pitchers"),
          ()=>openSearch(item.slug+(free?"-free":"")));
      }
    }
    const matches=players.filter(p=>p.discoverable!==false&&searchableName(p).includes(q))
      .sort((a,b)=>Number(!clean(a.name).startsWith(q))-Number(!clean(b.name).startsWith(q))||Number(!a.ranks)-Number(!b.ranks)||a.name.localeCompare(b.name));
    for(const p of matches.slice(0,8)){
      const club=teams?p.members[latestDate]:p.org;
      add(p.name,[p.free?"Free agent":orgs[club]||p.internationalTeam,p.role,p.level,p.performanceYear].filter(Boolean).join(" · "),()=>pickPlayer(p));
    }
    if(teams&&q.length>=2){
      const phrases={
        barrelSearch:"barrels hard hit hardhit exit velocity slugger",
        speedSearch:"steals stolen bases homers home runs 15 15",
        approachSearch:"walks bb% contact low strikeouts",
        heatSearch:"velocity fastball velo 95 mph strikeouts",
        commandSearch:"low walks control command k% strikeouts",
        powerSearch:"minor league pitchers extension 7 feet 90 mph"
      };
      const isMarket=/^(free agents?|fa) /.test(q);
      const words=q.replace(/^(free agents?|fa) /,"").split(/\s+/);
      for(const [id,title,description] of skillSearches){
        const tags=clean([title,description,phrases[id]].join(" "));
        if(words.every(word=>tags.includes(word))){
          add(title,(isMarket?"Free agents":"Stat search")+" · "+description,()=>
            openSearch(id.replace("Search","")+(isMarket?"-free":"")));
        }
      }
    }
    if(!panel.childElementCount)panel.append(element("p",teams?"No matching player, team or skill. Try “barrels” or “95 mph”.":"No matching player."));
    panel.hidden=false;
  }
  input.oninput=input.onfocus=update;
  input.onclick=()=>{if(panel.hidden)update();};
  input.onkeydown=e=>{
    if(e.key==="Escape"){e.preventDefault();hideSearch();return;}
    if(panel.hidden)return;
    if(e.key==="Enter")panel.querySelector("button")?.click();
    if(e.key==="ArrowDown"){e.preventDefault();panel.querySelector("button")?.focus();}
  };
  panel.onkeydown=e=>{
    const current=document.activeElement;
    if(e.key==="Escape"){input.focus();hideSearch();}
    if(["ArrowDown","ArrowUp"].includes(e.key)){
      e.preventDefault();
      (e.key==="ArrowDown"?current.nextElementSibling:current.previousElementSibling||input)?.focus();
    }
  };
}
function setupDirectory(){
  bindLookup($("search"),$("suggest"),true);
  bindLookup($("playerQuery"),$("playerResults"),false);
  for(const event of ["click","focusin"])document.addEventListener(event,e=>{
    if(!e.target.closest(".global,#localLookup"))hideSearch();
  });
}

function openClubView(id,next,requestedRole="",selection=null){
  $("target").value=String(id);
  $("scope").value="all";$("basis").value="system";
  $("pool").value="external";
  $("includeSigned").checked=false;$("marketRegion").value="mlb";
  if(next==="transactions"){
    tradesOnly=signingsOnly=false;
    $("moveType").value="";$("moveDays").value="90";
  }
  if(next==="market")$("returnFirst").checked=false;
  navigate(next,false,true,"",()=>{
    if(next==="market"){
      role=requestedRole||"All roles";
      $("marketRegion").value=selection?.market||"mlb";
    }
    if(next==="transactions"){
      $("moveScope").value="all";
      $("moveOrg").value=id;
    }
    restoreRow=selection?.key||selection?.move?selection:null;
  });
}

function clubOverview(){
  const hub=$("clubHub"),id=Number($("source").value);
  hub.hidden=view!=="roster"||!id;
  if(hub.hidden)return;
  $("title").textContent=orgs[id];
  $("subtitle").textContent="Organization overview · "+snapshot.dates[dateIndex];
  const key=id+"/"+dateIndex;
  if(hub.dataset.club===key)return;
  hub.dataset.club=key;hub.replaceChildren();
  const nav=element("div",null,"clubActions");
  for(const [next,label] of [["market","Free-agent fits"],["target","Best targets"],["transactions","Transactions"],["system","Compare systems"]]){
    nav.append(button(label,()=>{
      if(next==="system"){$("target").value="";navigate(next,false,true);}
      else openClubView(id,next);
    }));
  }
  const tools=element("details",null,"clubTools");
  const links=element("div",null,"clubActions");
  links.append(button("Team needs",()=>FanDesk.goClub("needs",id)),button("Dashboard",()=>FanDesk.openClub(id)),
    button("Years of control",()=>FanDesk.goClub("control",id)),button("Simulate trade",()=>FanDesk.start(id)));
  for(const [tab,label] of [["depth","Depth & payroll"],["moves","Acquisitions"],["draft","Draft history"]]){
    links.append(button(label,()=>{ClubStudy.open(tab);FanDesk.goClub("strategy",id);}));
  }
  if(snapshot.lab?.development&&dateIndex===latestDate){
    const development=button("Player development",()=>{
      navigate("growth",false,true,"club-"+id);
    });
    development.dataset.clubDevelopment=id;
    links.append(development);
  }
  tools.append(element("summary","Team tools · Needs, development, payroll & more"),links);
  const panel=element("details",null,"clubRanks");
  const heading=element("summary","League ranks & trends");
  const controls=element("div",null,"clubActions");
  let profile="season",choices=[];
  const roleMenu=element("select"),table=element("table"),level=element("select");
  const group=StatPicker.trigger("Team ranking metrics",()=>StatPicker.open("Team ranking metrics",choices,profile,key=>{
    profile=key;draw();
  }));
  level.setAttribute("aria-label","Ranking level");
  options(level,[["all","MLB + MiLB"],["mlb","MLB only"],["milb","MiLB only"]],"all");
  roleMenu.setAttribute("aria-label","Team ranking role");
  group.setAttribute("aria-label","Team ranking metrics");
  options(roleMenu,roles.slice(1).map(r=>[r,r+"s"]),"Hitter");
  const period=$("window").cloneNode(true),caption=element("p");
  period.removeAttribute("id");period.disabled=false;
  period.setAttribute("aria-label","New acquisitions window");
  period.value=$("window").value;
  controls.append(roleMenu,group,level,period);
  function draw(){
    const r=roleMenu.value;
    group.showChoice(groupLabel(profile,r));
    const names=info(profile,r)[1].split("|");
    const cohort=snapshot.players.filter(p=>p.role===r&&FitModel.inLevel(p,level.value)&&FitModel.profile(p,profile));
    const roster=FitModel.buildGroups(cohort,r,profile);
    const start=FitModel.buildGroups(cohort.map(p=>({...p,org:p.members[0]})),r,profile);
    const acquisitions=transactionModel.acquisitionFilter(snapshot.dates[dateIndex],period.value,true);
    const additions=FitModel.buildGroups(cohort.filter(p=>acquisitions(p).some(a=>a.org===id)).map(p=>({...p,org:id})),r,profile);
    caption.textContent="New arrivals · "+windowLabel(id,period.value);
    table.replaceChildren();
    const header=table.createTHead().insertRow();
    for(const text of ["Metric","Rank","Club","Change","New"])header.append(element("th",text));
    const body=table.createTBody();
    names.forEach((name,i)=>{
      const mean=g=>g?.size>=3?g.sums[i]/g.size:null;
      const now=mean(roster.get(id)),prior=mean(start.get(id)),recent=mean(additions.get(id));
      const peers=[...roster.values()].map(mean).filter(Number.isFinite);
      const rank=now==null?"—":"#"+(1+peers.filter(v=>v>now+1e-8).length)+"/"+peers.length;
      const delta=now==null||prior==null?"—":(now>prior?"+":"")+(now-prior).toFixed(1);
      const row=body.insertRow();
      for(const text of [name,rank,now?.toFixed(1)??"—",delta,recent?.toFixed(1)??"—"])row.insertCell().textContent=text;
    });
  }
  function menu(){
    const r=roleMenu.value;
    const keys=new Set(["season"]);
    for(const p of snapshot.players)if(p.role===r&&p.org===id){
      for(const k of Object.keys(p.tracking||{}))if(!["blend","custom"].includes(k))keys.add(k);
    }
    choices=[...keys].map(k=>StatPicker.group(k,r));
    profile="season";
    draw();
  }
  roleMenu.onchange=menu;level.onchange=period.onchange=draw;
  panel.ontoggle=()=>{if(panel.open&&!choices.length)menu();};
  panel.append(heading,controls,caption,table,element("p","Club percentile averages ranked highest first. Change tracks roster differences since "+snapshot.dates[0]+". At least three players required. Higher means more of a stat, including strikeouts."));
  const priorStats=element("details",null,"clubRanks");
  const prior=snapshot.players.filter(p=>p.discoverable&&p.priorLine?.org===id).sort((a,b)=>a.name.localeCompare(b.name));
  const find=element("input"),list=element("div",null,"contributors");
  find.type="search";find.placeholder="Search 2025 players";find.setAttribute("aria-label",find.placeholder);
  function showPrior(limit=6){
    const q=playerQueryText(find.value);
    const filtered=prior.filter(p=>searchableName(p).includes(q));
    list.replaceChildren();
    for(const p of filtered.slice(0,limit)){
      const line=p.priorLine;
      const item=button(p.name,()=>{setDate(latestDate);pickPlayer(p);$("detailTabs").children[1].click();$("inspect").scrollIntoView({block:"start"});});
      const stats=line.stats;
      const summary=stats.battersFaced!=null?[stats.inningsPitched+" IP",stats.era+" ERA"]:[stats.plateAppearances+" PA",stats.ops+" OPS"];
      item.append(element("small",[line.level,...summary].join(" · ")));
      list.append(item);
    }
    if(filtered.length>limit)list.append(button("Show all "+filtered.length,()=>showPrior(filtered.length)));
    if(!filtered.length)list.append(element("p","No matching 2025 lines."));
  }
  find.oninput=()=>showPrior();
  priorStats.ontoggle=()=>{if(priorStats.open)showPrior();};
  priorStats.append(element("summary","2025 stats by club"),element("p","Current players with a known 2025 club. Select a line to open that player’s stats."),find,list);
  if(dateIndex===latestDate)hub.append(FanDesk.clubBrief(id));
  else hub.append(element("small","Roster as of "+snapshot.dates[dateIndex]+". Team tools use the latest snapshot."));
  hub.append(nav,tools,panel,priorStats);
}

function similarPlayers(p){
  const panel=element("div",null,"contributors");
  if(p.level==="MLB"&&!p.sourceLeague&&dateIndex===latestDate){
    const match=internationalMatch(p);
    if(match)panel.append(match);
  }
  if(WideFit.labels[preset]){
    const rows=WideFit.similar(p,preset,adjustments);
    panel.append(element("p",rows.length?"Closest profiles with at least 60% of the best available overlap.":"No comparable profiles."));
    for(const {q,n,score} of rows.slice(0,10)){
      const item=button(q.name,()=>pickPlayer(q));
      item.append(element("small",score.toFixed(1)+" similarity · "+n+" shared stats · "+metadata(q)));
      panel.append(item);
    }
    return panel;
  }
  const data=FitModel.profile(p,preset);
  if(!data){panel.append(element("p","No measurements for this selection."));return panel;}
  const weights=profileWeights(p);
  const scores=players.filter(q=>q.id!==p.id&&q.role===p.role&&q.discoverable!==false&&FitModel.profile(q,preset))
    .map(q=>{
      const ranks=FitModel.profile(q,preset).ranks;
      const w=Array.isArray(weights)?weights:ranks.map(()=>1);
      const loss=ranks.reduce((sum,v,i)=>sum+w[i]*Math.abs(v-data.ranks[i]),0);
      return {q,score:100-loss/w.reduce((a,b)=>a+b,0)};
    }).sort((a,b)=>b.score-a.score);
  panel.append(element("p","Closest "+p.role.toLowerCase()+"s by weighted percentile distance across all levels."));
  for(const {q,score} of scores.slice(0,10)){
    const item=button(q.name,()=>pickPlayer(q));
    item.append(element("small",score.toFixed(1)+" similarity · "+metadata(q)));panel.append(item);
  }
  return panel;
}

function signingRecap(p){
  const deal=signing(p);
  if(!deal)return null;
  const transaction={date:deal.date,toOrg:deal.org,type:deal.type,arrival:true,
    description:p.name+" signed with "+orgs[deal.org]+".",source:"https://www.mlb.com/transactions/"+deal.date.replaceAll("-","/")};
  const audit=transactionModel.assess(p,transaction,preset,profileWeights(p),$("window").value,$("scope").value,$("basis").value);
  const match=audit[$("basis").value];
  const box=element("div");
  renderTransactionDetail({transaction,audit},box);
  return expandable("Before signing · "+orgs[deal.org]+(match?" #"+match.rank+" of "+match.total:" · Unranked"),box);
}

function transactionText(event,player){
  const line=element("p");
  let text=event.description;
  const names=new Map(entries.map(([id,label])=>[label,()=>teamLink(id)]));
  if(player?.name)names.set(player.name,()=>personLink(player));
  while(text){
    const first=[...names.keys()].filter(name=>text.includes(name)).sort((a,b)=>text.indexOf(a)-text.indexOf(b))[0];
    if(!first){line.append(text);break;}
    const at=text.indexOf(first);
    line.append(text.slice(0,at),names.get(first)());text=text.slice(at+first.length);
  }
  return line;
}
function routeLink(label,path,go){
  const link=element("a",label,"routeLink");
  link.href="#"+path;
  link.onclick=e=>{
    e.stopPropagation();
    if(e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
    e.preventDefault();go();
  };
  return link;
}
function personLink(p){
  return routeLink(p.name,"player/"+encodeURIComponent(profileKey(p)),()=>{
    const match=lastRows.find(row=>row.player===p);
    if(match&&view!=="finder"&&view!=="compare")rememberPick(match);
    pickPlayer(p);
  });
}
function teamLink(id){
  return routeLink(orgs[id],"roster/"+id,()=>{
    $("source").value=id;setDate(latestDate);navigate("roster",false,true);
  });
}
function linkedText(tag,text,subject,cls){
  const node=element(tag,null,cls);
  const label=typeof subject==="object"?subject?.name:orgs[subject];
  if(!label||!text.includes(label)){node.textContent=text;return node;}
  const at=text.indexOf(label);
  node.append(text.slice(0,at),typeof subject==="object"?personLink(subject):teamLink(subject),text.slice(at+label.length));
  return node;
}

// Keep selections within the open tab. No searches or profile history are sent.
const views=new Map(),picked=new Map();
let carry=null,restoreRow=null,finderReady=false;
const remembered=["pageSize","filter","source","target","pool","level","prospects","marketRegion","marketSkill","position","throws","bats","seasonStatus","minSample","maxAge","maxSalary","maxAav","sort","scope","basis","window","moveOrg","moveDays","moveType","moveScope","internationalClub","internationalLeague"];
// Back and Forward refer to individual visits. Menu navigation uses the latest view.
const boardVisits=new Map();
function newVisit(){
  return crypto.getRandomValues(new Uint32Array(3)).join("-");
}
function saveBoard(){
  const board={role,preset,combinedMode,custom,selectedGroups:structuredClone(selectedGroups),adjustments:{...adjustments},
    dateIndex,page,values:Object.fromEntries(remembered.map(id=>[id,$(id).value]))};
  views.set(view,board);
  let token=history.state?.boardVisit;
  if(!token){
    token=newVisit();
    history.replaceState({...history.state,boardVisit:token},"");
  }
  // Only direct clicks carry forward. Automatic first rows and default tabs are per player.
  const preferences=restoreRow?.preferences||boardVisits.get(token)?.preferences||{};
  boardVisits.set(token,{board,view,preferences,hash:location.hash,active:view==="player"?active:null,
    pair:view==="compare"?pair.slice():null,club:$("pairClub").value,
    signed:$("includeSigned").checked,returnFirst:$("returnFirst").checked,tradesOnly,signingsOnly});
  if(boardVisits.size>60)boardVisits.delete(boardVisits.keys().next().value);
}
function rememberSelection(row){
  const visit=boardVisits.get(history.state?.boardVisit);
  if(!visit||visit.view!==view)return;
  visit.row=row?{key:profileKey(row.player),club:row.org,move:row.transaction?.id}:null;
}
function rememberPanel(label){
  const visit=boardVisits.get(history.state?.boardVisit);
  if(visit&&visit.view===view)visit.panel=label;
}
function revisitBoard(){
  const visit=boardVisits.get(history.state?.boardVisit);
  if(!visit||visit.hash!==location.hash)return false;
  const {board,view:next}=visit;
  if(visit.pair)pair.splice(0,2,...visit.pair);
  if(next==="player")active=visit.active;
  views.set(next,board);
  const part=visit.hash.slice(1).split("/").slice(1).join("/");
  navigate(next,false,false,part,()=>{
    if(dateIndex!==board.dateIndex)setDate(board.dateIndex);
    if(visit.pair)$("pairClub").value=visit.club;
    $("includeSigned").checked=visit.signed;
    $("returnFirst").checked=visit.returnFirst;
    tradesOnly=visit.tradesOnly;signingsOnly=visit.signingsOnly;
    page=board.page;restoreRow=visit.row;
  });
  if(visit.row&&visit.panel&&view===next&&lastRows[chosen]?.player&&profileKey(lastRows[chosen].player)===visit.row.key){
    const tab=[...$("detailTabs").children].find(b=>b.textContent===visit.panel);
    if(tab?.getAttribute("aria-pressed")==="false")tab.click();
  }
  return true;
}
function rememberPick(row){
  if(!row)return;
  carry=row.player;
  const visit=boardVisits.get(history.state?.boardVisit);
  if(view==="player"&&visit?.preferences)visit.preferences.club=row.org;
  picked.set(view,{key:profileKey(carry),club:row.org,move:row.transaction?.id});
}
function restoreBoard(next,keep,explicit){
  const old=views.get(next);
  restoreRow=null;
  if(!keep&&!explicit&&old){
    if(next==="international"){
      $("internationalLeague").value=old.values.internationalLeague;
      syncInternationalClubs();
    }
    for(const [id,v] of Object.entries(old.values))if(id!=="sort")$(id).value=v;
    if(!["market","international","transactions","shortlist","compare"].includes(next))setDate(old.dateIndex);
    page=old.page;
    if((next!=="player"||old.role===active?.role)&&(next!=="compare"||pairRole()===old.role)){
      role=old.role;combinedMode=old.combinedMode;preset=old.preset;custom=old.custom;
      selectedGroups=structuredClone(old.selectedGroups);adjustments={...old.adjustments};
      if(preset==="blend")buildBlend();
      if(preset==="custom")customBuild(custom);
    }
  }else if(!keep){
    $("level").value=["roster","system","target"].includes(next)?"MLB":"";
    if(next==="market"||next==="target")$("marketRegion").value="mlb";
    if(next==="transactions")$("moveScope").value="mlb";
  }
  if(!explicit&&!keep){
    restoreRow=picked.get(next)||(carry?{key:profileKey(carry)}:null);
    if(next==="compare"&&!pair[0]&&carry&&carry.discoverable!==false)pair[0]=carry;
    if(next==="roster"&&!old&&carry?.org)$("source").value=carry.org;
    if(!old&&carry&&["roster","system","target"].includes(next)&&!carry.international)$("level").value=carry.level;
    if(next==="player"&&!active&&carry){active=carry;role=active.role;}
  }
  if(next==="compare")role=pairRole();
}
function returnMode(){
  return $("returnFirst").checked&&!$("returnBox").hidden;
}
function returnOrder(a,b){
  if(returnMode())return Number(b.score!=null&&b.player.previousMLB===b.org)-Number(a.score!=null&&a.player.previousMLB===a.org);
  return 0;
}

// Show a useful starting point before the first selection. These shortcuts use
// the same select handlers as the full controls and never preset a favorite.
const divisions=[
  ["AL East",[110,111,147,139,141]],["AL Central",[145,114,116,118,142]],["AL West",[133,117,108,136,140]],
  ["NL East",[144,146,121,143,120]],["NL Central",[112,113,158,134,138]],["NL West",[109,115,119,135,137]]
];
function startBrowser(prompt){
  const panel=$("browseStart");
  panel.hidden=!prompt||!["system","target","roster","player"].includes(view);
  if(panel.hidden)return;
  const choosingSource=view==="roster"||(view==="system"&&!$("source").value);
  const select=choosingSource?$("source"):$("target");
  const other=view==="system"?(choosingSource?$("target"):$("source")).value:"";
  const playerId=view==="player"?location.hash.split("/")[1]:"";
  const key=[view,dateIndex,choosingSource,other,playerId].join("/");
  if(panel.dataset.key===key)return;
  panel.dataset.key=key;
  const grid=element("div",null,"browseGrid");
  panel.replaceChildren(grid);
  if(view==="player"){
    if(playerId){
      const options=players.filter(p=>p.discoverable!==false&&String(p.id)===playerId);
      if(options.length){
        panel.prepend(element("h2",options[0].name+" · Choose a profile"));
        for(const p of options)grid.append(button(p.role,()=>pickPlayer(p),"jump"));
        return;
      }
      panel.prepend(element("p","This player is unavailable in the current roster. Try another name."));
    }
    const eligible=players.filter(p=>p.discoverable!==false&&p.performanceYear===snapshot.season&&p.level==="MLB"&&p.ranks&&p.sample>=100);
    const heading=element("h2","Explore "+snapshot.season+" MLB profiles");
    panel.prepend(heading);
    for(const [role,label] of [["Hitter","Hitters"],["Starter","Starters"],["Reliever","Relievers"]]){
      const card=element("section");
      const head=element("h3",label);
      head.append(element("small","WAR"));card.append(head);
      const ranked=eligible.filter(p=>p.role===role&&Number.isFinite(p.fg?.WAR))
        .sort((a,b)=>b.fg.WAR-a.fg.WAR||a.name.localeCompare(b.name)).slice(0,5);
      for(const p of ranked){
        const choice=button("",()=>pickPlayer(p));
        const name=element("span",p.name);
        name.append(element("small",displayRole(p)+" · "+(orgs[p.org]||(p.free?"Free agent":"Unassigned"))));
        choice.append(name,element("strong",p.fg.WAR.toFixed(1)));card.append(choice);
      }
      if(ranked.length)grid.append(card);
    }
    panel.hidden=!grid.childElementCount;
    return;
  }
  for(const [division,ids] of divisions){
    const card=element("section");
    card.append(element("h3",division));
    for(const id of ids){
      const choice=button("",()=>{
        select.value=String(id);
        select.dispatchEvent(new Event("change",{bubbles:true}));
        if(!panel.hidden){
          $("target").focus({preventScroll:true});
          $("target").scrollIntoView({block:"nearest"});
        }else if(view==="roster"){
          $("source").focus({preventScroll:true});
          $("clubHub").scrollIntoView({block:"start"});
        }else jumpToResults();
      });
      choice.dataset.club=id;
      choice.disabled=String(id)===other;
      choice.append(clubMark(id),element("span",orgs[id]));
      card.append(choice);
    }
    grid.append(card);
  }
}
