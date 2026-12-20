"use strict";

// Both comparison directions use the same role-specific peer groups and weights.
const pair=[null,null];
function pairRole(){
  const roles=new Set(pair.filter(Boolean).map(p=>p.role));
  return roles.size===1?[...roles][0]:"All roles";
}
function startPair(p,club){
  // Wait before changing the board or focusing a slot that is not mounted yet.
  if(snapshot.peerAssets)return withPeers(()=>startPair(p,club));
  pair[0]=p;
  if(pair[1]&&profileKey(pair[1])===profileKey(p))pair[1]=null;
  $("pairClub").value=club?String(club):"";
  if(role!==p.role||pairRole()==="All roles")preset="season";
  role=pairRole();
  navigate("compare",true);
  if(!pair[1])$("pickB").focus();
}
function pickSlot(index,player){
  const before=pairRole();
  pair[index]=player;
  role=pairRole();
  if(before!==role){preset="season";adjustments={};}
  controls();render();
  if(!pair[0]||!pair[1])$(!pair[0]?"pickA":"pickB").focus();
}
function drawSlot(index){
  const suffix=index?"B":"A",box=$("slot"+suffix),p=pair[index];
  box.replaceChildren();
  if(p){
    const item=element("div",null,"slotValue");
    const title=linkedText("strong",p.name,p);
    title.append(element("small",[p.role,p.level,p.performanceYear||snapshot.season,orgs[p.org]||p.internationalTeam].filter(Boolean).join(" · ")));
    const change=button("Change",()=>pickSlot(index,null));
    change.setAttribute("aria-label","Change "+p.name);
    item.append(title,change);box.append(item);
    return;
  }
  const label=element("label","Player "+suffix);
  const search=element("input");
  search.type="search";search.placeholder="Search or use shortlist";search.autocomplete="off";
  search.id="pick"+suffix;label.append(search);
  const list=element("div",null,"pickResults");list.hidden=true;
  function update(){
    const query=playerQueryText(search.value);
    const other=pair[1-index];
    const matches=players.filter(q=>q.discoverable!==false&&q.role!=="Unknown"&&
      (!other||profileKey(other)!==profileKey(q))&&
      (query?searchableName(q).includes(query):saved.has(profileKey(q))))
      .sort((a,b)=>Number(b.role===other?.role)-Number(a.role===other?.role)||a.name.localeCompare(b.name));
    list.replaceChildren();
    for(const q of matches.slice(0,12)){
      const b=button(q.name,()=>pickSlot(index,q));
      b.append(element("small",q.role+" · "+metadata(q)));list.append(b);
    }
    if(!matches.length&&query)list.append(element("p","No other active profile found."));
    list.hidden=!list.children.length;
  }
  // WebKit blurs the input before a pointer click without focusing the button.
  list.onmousedown=e=>{if(e.target.closest("button"))e.preventDefault();};
  search.onfocus=search.oninput=update;
  box.onfocusout=e=>{if(!box.contains(e.relatedTarget))list.hidden=true;};
  box.onkeydown=e=>{
    if(e.key==="Escape"){search.focus();list.hidden=true;return;}
    if(e.key==="Enter"&&e.target===search&&!list.hidden)list.querySelector("button")?.click();
    if(["ArrowDown","ArrowUp"].includes(e.key)){
      e.preventDefault();
      if(e.target===search){update();list.querySelector("button")?.focus();}
      else (e.key==="ArrowDown"?e.target.nextElementSibling:e.target.previousElementSibling||search)?.focus();
    }
  };
  box.append(label,list);
}

function historicalFit(p,club,day){
  const index=snapshot.dates.indexOf(day);
  let groups;
  if(WideFit.labels[preset]){
    const cutoff=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
    const basis=$("basis").value;
    const pool=index<0?transactionModel.groups(p,cutoff,preset,basis,$("window").value,$("scope").value,club):
      WideFit.build(snapshot.players.filter(q=>q.role===p.role&&FitModel.inLevel(q,$("scope").value==="level"?(p.international?"*":p.level):$("scope").value)&&
        (basis==="acquisitions"?transactionModel.acquisitionFilter(day,$("window").value,true)(q).some(a=>a.org===club):q.members[index]===club)).map(q=>({...q,org:club})),p,preset,basis==="neighbors");
    return WideFit.match(p,club,pool,adjustments);
  }
  if(index>=0)groups=getGroups(p,$("basis").value,index);
  else{
    // TransactionModel uses an exclusive cutoff. Include moves through this day.
    const cutoff=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
    groups=transactionModel.groups(p,cutoff,preset,$("basis").value,$("window").value,$("scope").value);
  }
  return FitModel.compare(p,club,groups,preset,profileWeights(p));
}

function historyPanel(subjects,club){
  const box=element("section",null,"historyPanel");
  const end=snapshot.dates[dateIndex];
  const dates=Scout.dates(snapshot.dates,end);
  const points=dates.map(d=>subjects.map(p=>historicalFit(p,club,d)));
  box.append(linkedText("h3",orgs[club]+" · fit over time",club));
  const recent=$("basis").value==="acquisitions";
  box.append(element("p",(recent?"Acquisitions · "+windowLabel(club):"Roster membership")+" · "+dates[0]+" to "+end+". Performance stays fixed. Dates between saved rosters use reported transactions."));
  const chart=element("div",null,"historyChart");
  const key=element("div",null,"historyKey");
  for(const [i,p] of subjects.entries()){
    const valid=points.map(t=>t[i]?.score).filter(Number.isFinite);
    const diff=valid.at(-1)-valid[0];
    key.append(element("span",p.name+"  "+(valid.length<2?"Limited history":(diff>0?"+":"")+diff.toFixed(1)+" pts"),i?"second":"first"));
  }
  box.append(key);
  const scores=points.flat().flatMap(r=>r?[r.score]:[]);
  if(!scores.length){box.append(element("p","No dates have three eligible contributors for these settings."));return box;}
  const low=Math.max(0,Math.floor(Math.min(...scores)/5)*5-5);
  const high=Math.min(100,Math.ceil(Math.max(...scores)/5)*5+5);
  const ns="http://www.w3.org/2000/svg";
  function svgNode(name,props){
    const n=document.createElementNS(ns,name);
    for(const [k,v] of Object.entries(props))n.setAttribute(k,v);
    return n;
  }
  const svg=svgNode("svg",{viewBox:"0 0 420 135",role:"img","aria-label":"Fit score history. Exact scores and sample sizes in dated results."});
  for(const y of [12,65,118]){
    const text=svgNode("text",{x:1,y:y+4});
    text.textContent=(high-(high-low)*(y-12)/106).toFixed(1);
    svg.append(text,svgNode("line",{x1:37,x2:412,y1:y,y2:y}));
  }
  for(const [s,p] of subjects.entries()){
    let last;
    points.forEach((rows,i)=>{
      const row=rows[s];
      if(!row){last=null;return;}
      const x=40+368*(Date.parse(dates[i])-Date.parse(dates[0]))/Math.max(1,Date.parse(end)-Date.parse(dates[0]));
      const y=12+106*(high-row.score)/(high-low);
      const cls=s?"second":"first";
      if(last)svg.append(svgNode("line",{x1:last.x,y1:last.y,x2:x,y2:y,class:cls}));
      const dot=svgNode("circle",{cx:x,cy:y,r:3.5,class:cls});
      const tip=svgNode("title",{});
      tip.textContent=p.name+" · "+dates[i]+" · "+row.score.toFixed(1)+" fit · "+row.size+" contributors";
      dot.append(tip);svg.append(dot);last={x,y};
    });
  }
  chart.append(svg);
  const axis=element("div",null,"historyAxis");
  axis.append(element("span",dates[0]),element("span",end));chart.append(axis);box.append(chart);
  const table=element("table");
  const header=table.createTHead().insertRow();
  header.append(element("th","Date"),...subjects.map(p=>linkedText("th",p.name,p)));
  const body=table.createTBody();
  dates.forEach((d,i)=>{
    const tr=body.insertRow();
    const h=element("th",d);
    h.append(element("small",snapshot.dates.includes(d)?"Saved":"Reconstructed"));
    tr.append(h,...points[i].map(r=>element("td",r?r.score.toFixed(1)+" · n="+r.size:"—")));
  });
  box.append(expandable("Dated results & sample sizes",table));
  for(const [index,p] of subjects.entries()){
    const valid=points.map(t=>t[index]).filter(Boolean);
    if(valid.length<2)continue;
    if(index&&subjects[0].role===p.role&&subjects[0].level===p.level&&valid.length===points.filter(t=>t[0]).length&&
       points.every(t=>JSON.stringify(t[0]?.average)===JSON.stringify(t[index]?.average)))continue;
    box.append(element("h3","Change in club percentiles"),element("p","First to last scored date for "+p.name+"’s comparison group. The selected player is excluded."));
    if(valid[0].columns){
      const last=valid.at(-1);
      const final=new Map(last.columns.map((c,i)=>[c.key,last.average[i]]));
      const shared=valid[0].columns.flatMap((c,i)=>final.has(c.key)?[[c.key,valid[0].average[i],final.get(c.key)]]:[]);
      shared.sort((a,b)=>Math.abs(b[2]-b[1])-Math.abs(a[2]-a[1]));
      box.append(element("small","Largest shifts across "+shared.length+" shared metrics. Coverage may vary by date."),
        facts(shared.slice(0,8).map(([k,a,b])=>[statTitle(k,p.role),a.toFixed(1)+" → "+b.toFixed(1)])));
      continue;
    }
    const names=metricGroups(p.role).flatMap(g=>g.names.map(n=>preset==="blend"?info(g.key,p.role)[0]+" · "+n:n));
    box.append(facts(names.map((n,i)=>[n,valid[0].average[i].toFixed(1)+" → "+valid.at(-1).average[i].toFixed(1)])));
  }
  return box;
}

// Only these public, visible settings can leave the page. Browser state is never serialized.
const PairShare=(()=>{
  const fields=["basis","scope","window"];
  const weight=n=>Number.isFinite(n)&&n>=1&&n<=10;
  function link(club){
    const q=new URLSearchParams({a:profileKey(pair[0]),b:profileKey(pair[1]),club:String(club),
      day:snapshot.dates[dateIndex],season:String(snapshot.season),profile:preset});
    for(const id of fields)q.set(id,$(id).value);
    if(preset==="custom")q.set("stat",custom);
    if(preset==="blend")for(const g of selectedGroups)q.append("mix",g.key+"~"+g.weight);
    for(const group of metricGroups(role)){
      for(let i=0;i<group.count;i++){
        const key=group.key+":"+i;
        if(adjustments[key]!=null&&adjustments[key]!==1)q.append("w",key+"~"+adjustments[key]);
      }
    }
    return location.origin+location.pathname+"#compare/v1?"+q;
  }

  function decode(part){
    if(!part.startsWith("v1?")||part.length>16000)return;
    const q=new URLSearchParams(part.slice(3));
    const ids=["a","b"].map(k=>q.get(k));
    const picked=ids.map(id=>players.find(p=>p.discoverable!==false&&p.role!=="Unknown"&&profileKey(p)===id));
    const club=q.get("club"),day=snapshot.dates.indexOf(q.get("day"));
    if(!picked.every(Boolean)||ids[0]===ids[1]||!Object.hasOwn(orgs,club))return;
    if(day<0||q.get("season")!==String(snapshot.season))return;
    for(const id of fields)if(![...$(id).options].some(o=>o.value===q.get(id)))return;
    const r=picked[0].role===picked[1].role?picked[0].role:"All roles";
    const key=q.get("profile"),groups=[],weights={};
    const allowed=r==="All roles"?["season"]:blendChoices(r);
    const pitchesAllowed=r!=="Hitter"&&r!=="All roles"?Object.keys(pitches).flatMap(p=>[p,"release_"+p]):[];
    if(key==="blend"&&r!=="All roles"){
      for(const item of q.getAll("mix")){
        const [name,value,...extra]=item.split("~");
        if(extra.length||!allowed.includes(name)||groups.some(g=>g.key===name)||!weight(+value))return;
        groups.push({key:name,weight:+value});
      }
      if(!groups.length)return;
    }else if(key==="custom"&&r!=="All roles"){
      const stat=q.get("stat");
      if(!stat||!stat.includes(":"))return;
      const [kind,k]=stat.split(":");
      const found=["bio:height","bio:weight","bio:birth"].includes(stat)||players.some(p=>p.role===r&&
        ((kind==="fg"||kind==="stats")&&stat===kind+":"+k&&Object.hasOwn(p[kind]||{},k)||
         kind==="track"&&trackingKeys(p).includes(stat)));
      if(!found)return;
    }else if(!allowed.includes(key)&&!pitchesAllowed.includes(key))return;
    const validKeys=new Set();
    for(const g of groups.length?groups:[{key}]){
      const count=g.key==="custom"?1:info(g.key,r)[1].split("|").length;
      for(let i=0;i<count;i++)validKeys.add(g.key+":"+i);
    }
    for(const item of q.getAll("w")){
      const [name,value,...extra]=item.split("~");
      if(extra.length||!validKeys.has(name)||!weight(+value)||Object.hasOwn(weights,name))return;
      weights[name]=+value;
    }
    return {q,picked,club,day,key,groups,weights};
  }

  function open(part){
    const data=decode(part);
    if(!data){
      history.replaceState(null,"","#compare");
      pair.fill(null);
      navigate("compare",false,true);
      const notice=element("p","This comparison is unavailable. Check the roster date, player roles or metrics and choose a new pair.","empty");
      notice.setAttribute("role","alert");
      $("pairBoard").replaceChildren(notice);
      return;
    }
    const {q,picked,club,day,key,groups,weights}=data;
    pair.splice(0,2,...picked);
    navigate("compare",false,true,part,()=>{
      setDate(day);
      for(const id of fields)$(id).value=q.get(id);
      $("pairClub").value=club;
      preset=key;adjustments=weights;selectedGroups=groups;
      if(key==="blend")buildBlend();
      if(key==="custom")custom=q.get("stat");
    });
  }

  function actions(club,matches){
    return shareActions("comparison",()=>link(club),"Link copied · includes the roster date and stat weights.",
      button("Download card",()=>download(club,matches)));
  }

  function download(club,matches){
    const ns="http://www.w3.org/2000/svg";
    const svg=document.createElementNS(ns,"svg");
    function add(name,attrs,text,parent=svg){
      const item=document.createElementNS(ns,name);
      for(const [k,v] of Object.entries(attrs))item.setAttribute(k,v);
      if(text!=null)item.textContent=text;
      parent.append(item);return item;
    }
    svg.setAttribute("viewBox","0 0 900 500");
    svg.setAttribute("width","900");svg.setAttribute("height","500");
    svg.setAttribute("role","img");svg.setAttribute("aria-labelledby","title description");
    const label=i=>matches[i]?matches[i].score.toFixed(1)+" / 100":"Unrated";
    add("title",{id:"title"},pair.map(p=>p.name).join(" vs ")+" · "+orgs[club]);
    add("desc",{id:"description"},pair.map((p,i)=>p.name+" "+p.role+" "+label(i)).join(". ")+". Fit measures percentile similarity.");
    add("rect",{width:900,height:500,fill:"#101b22"});
    function text(x,y,content,size,color="#f1f5fa",max=800,parent=svg){
      const attrs={x,y,fill:color,"font-family":"system-ui, sans-serif","font-size":size,"font-weight":size>=24?650:450};
      if(content.length*size*.61>max)Object.assign(attrs,{textLength:max,lengthAdjust:"spacingAndGlyphs"});
      add("text",attrs,content,parent);
    }
    const accent="#92e6ca",muted="#b8c9d3";
    text(44,48,"BASEBALL TRENDS   /   PLAYER FIT",17,accent);
    text(44,103,orgs[club],37);
    text(44,139,[snapshot.dates[dateIndex]+" roster",info(preset,role)[0],$("basis").selectedOptions[0].text].join("  ·  "),19,muted);
    pair.forEach((p,i)=>{
      const y=204+i*102;
      text(44,y,p.name,27,"#f1f5fa",570);
      text(44,y+32,[p.role,p.level,p.performanceYear||snapshot.season,p.sample!=null?p.sample+(p.role==="Hitter"?" PA":" BF"):"Sample unavailable"].join("  ·  "),17,muted,525);
      text(660,y,label(i),28,accent,190);
      add("rect",{x:44,y:y+51,width:810,height:7,rx:3,fill:"#304450"});
      if(matches[i])add("rect",{x:44,y:y+51,width:8.1*matches[i].score,height:7,rx:3,fill:accent});
    });
    text(44,411,"Fit measures similarity to club percentiles. Higher means closer. Scores are not odds.",17,muted);
    const anchor=add("a",{href:link(club)});
    text(44,458,"Baseball Trends · Open comparison, weights and data sources ↗",19,accent,810,anchor);
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:"image/svg+xml"}));
    const a=element("a");a.href=url;a.download="baseball-trends-fit-"+club+"-"+snapshot.dates[dateIndex]+".svg";
    a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function clearStaleLink(){
    if(!location.hash.startsWith("#compare/"))return;
    // Only explicit sharing should put a new pair or changed weights in a URL.
    const club=$("pairClub").value;
    if(!club||!pair.every(Boolean)||location.origin+location.pathname+location.hash!==link(club)){
      history.replaceState(history.state,"","#compare");
    }
  }
  return {open,actions,clearStaleLink};
})();

// Use a fixed, shared season profile for the shortcut, independent of board weights.
function internationalMatch(p,club){
  const complete=q=>q.ranks?.length===3&&q.ranks.every(Number.isFinite)&&q.sample>=100;
  if(!complete(p))return null;
  const leagues=new Map();
  const source=p.sourceLeague||p.level;
  for(const q of players){
    const league=q.sourceLeague||q.level;
    if(!["MLB","NPB","KBO"].includes(league)||league===source||
       q.role!==p.role||q.id===p.id||q.discoverable===false||
       (league==="MLB"&&!q.activeRoster)||q.performanceYear!==p.performanceYear||!complete(q))continue;
    const gap=q.ranks.reduce((total,n,i)=>total+Math.abs(n-p.ranks[i]),0)/3;
    const best=leagues.get(league);
    if(!best)leagues.set(league,{closest:q,gap,count:1});
    else{
      best.count++;
      if(gap<best.gap||(gap===best.gap&&q.id<best.closest.id))Object.assign(best,{closest:q,gap});
    }
  }
  if(!leagues.size)return null;
  const card=element("div",null,"leagueMatch"),label=element("div"),select=element("select");
  select.setAttribute("aria-label","Comparison league");
  options(select,["MLB","NPB","KBO"].filter(l=>leagues.has(l)).map(l=>[l,l]),"MLB");
  const result=element("div");
  result.setAttribute("aria-live","polite");
  label.append(element("small","Closest season profile · "+p.performanceYear),result);
  const action=button("Compare",()=>{
    pair[1]=leagues.get(select.value).closest;
    preset="season";adjustments={};
    startPair(p,club);
  });
  function show(){
    const {closest,gap,count}=leagues.get(select.value);
    result.replaceChildren(element("strong",closest.name),
      element("small",gap.toFixed(1)+" pt average percentile gap · "+count+" profiles searched"));
    action.setAttribute("aria-label","Compare "+p.name+" with "+closest.name+" on season stats");
  }
  select.onchange=show;
  show();
  card.append(label,select,action);
  return card;
}

function seasonComparison(){
  const panel=element("section",null,"leagueContext");
  panel.append(element("h3","League-relative percentiles"));
  if(pairRole()!=="All roles"&&pair.every(p=>p.ranks?.length===3)){
    const labels=info("season",pair[0].role)[1].split("|");
    const units=info("season",pair[0].role)[2].split("|");
    const table=element("table"),head=table.createTHead().insertRow();
    head.append(element("th","Season stat"),...pair.map(p=>element("th",(p.sourceLeague||p.level)+" · "+p.performanceYear)));
    const body=table.createTBody();
    labels.forEach((name,i)=>{
      const row=body.insertRow();
      row.append(element("th",name));
      for(const p of pair){
        const cell=row.insertCell(),value=p.ranks[i];
        const bar=element("span",null,"leagueMeter");
        bar.setAttribute("aria-hidden","true");
        bar.append(element("i"));bar.firstChild.style.width=value+"%";
        cell.append(element("strong",value.toFixed(1)),bar,element("small",rawFmt(p.values[i],units[i])));
      }
    });
    panel.append(table);
  }
  panel.append(element("p","Season ranks compare each player with peers in his league and role. Higher means more of the stat, including strikeouts. These ranks don’t project MLB production."));
  return panel;
}

function renderPair(){
  PairShare.clearStaleLink();
  saveBoard();
  const board=$("pairBoard");
  board.replaceChildren();
  if(!pair.every(Boolean)){
    board.append(element("p","Choose two players above. Pick the same role to compare advanced stat groups, or compare season fits across roles.","empty"));
    return;
  }
  const international=pair.some(p=>p.international||p.sourceLeague);
  const results=entries.map(([id])=>{
    const matches=pair.map(p=>compare(p,Number(id)));
    return {id,matches,mean:matches.every(Boolean)?(matches[0].score+matches[1].score)/2:null};
  }).sort((a,b)=>Scout.order(a.mean,b.mean,false));
  const current=results.find(r=>r.id===$("pairClub").value)||results[0];
  if(!$("pairClub").value&&current.mean==null){
    board.append(element("p","No shared fit with these settings. Try Season profile, Overall system or a specific club to inspect partial coverage.","empty"));
    return;
  }
  const {id,matches}=current;
  const left=element("div",null,"duelPanel"),right=element("div",null,"duelPanel");
  left.append(element("span",$("pairClub").value?"Selected club":"Highest average fit","eyebrow"),linkedText("h2",orgs[id],id));
  const cards=element("div",null,"duelCards");
  for(const [i,p] of pair.entries()){
    const row=matches[i],card=element("article",null,i?"second":"first");
    const ranked=results.map(r=>r.matches[i]).filter(Boolean);
    card.append(linkedText("h3",p.name,p));
    if(international)card.append(element("small",[p.level,p.performanceYear,p.sample!=null?p.sample+(p.role==="Hitter"?" PA":" BF"):"",p.cohortSize?p.cohortSize+" in cohort":""].filter(Boolean).join(" · ")));
    card.append(element("strong",row?row.score.toFixed(1):"—"),
      element("small",row?"#"+(1+ranked.filter(r=>r.score>row.score+1e-8).length)+" of "+ranked.length+" · "+row.size+" peers":"Insufficient data"),
      button("Player profile",()=>pickPlayer(p)));
    cards.append(card);
  }
  left.append(cards,PairShare.actions(id,matches));
  if(dateIndex!==latestDate)left.append(element("small","Roster "+snapshot.dates[dateIndex]+" · season metrics from the latest snapshot."));
  if(role==="All roles")left.append(element("p","Each player is compared with their own role. Hitter power and pitcher home run rate are different stats."));
  const table=element("table"),head=table.createTHead().insertRow();
  head.append(element("th","Stat"),...pair.map(p=>linkedText("th",p.name,p)));
  const body=table.createTBody();
  const names=metricGroups(pair[0].role).flatMap(g=>g.names.map(n=>preset==="blend"?info(g.key,pair[0].role)[0]+" · "+n:n));
  const values=pair.map(p=>FitModel.profile(p,preset));
  names.forEach((n,i)=>{
    const r=body.insertRow();
    r.append(element("th",role==="All roles"&&i===2&&preset==="season"?"ISO / HR rate":n));
    pair.forEach((p,j)=>{
      const d=values[j],m=matches[j];
      const td=element("td",d?rawFmt(d.values[i],info(preset,p.role)[2].split("|")[i]):"—");
      if(d)td.append(element("small",d.ranks[i].toFixed(1)+" / "+(m?m.average[i].toFixed(1):"—")));
      r.append(td);
    });
  });
  left.append(table,element("p","Below each stat, player percentile / club average. Fit measures similarity on a 0–100 scale."));
  if(international)right.append(seasonComparison());
  right.append(historyPanel(pair,Number(id)));
  const clubs=element("div",null,"clubRanks");
  for(const r of results){
    const b=button("",()=>{$("pairClub").value=r.id;renderPair();board.scrollIntoView({block:"start"});});
    b.append(...r.matches.map(m=>element("span",m?m.score.toFixed(1):"—")));
    b.setAttribute("aria-label","Compare against "+orgs[r.id]);
    const line=element("div",null,"pairLink");line.append(teamLink(r.id),b);clubs.append(line);
  }
  right.append(expandable("All clubs · sorted by average fit",clubs));
  board.append(left,right);
}
