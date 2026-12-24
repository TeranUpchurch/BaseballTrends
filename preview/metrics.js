"use strict";

// Keep source-season ranks intact. Only raw statistics without stored ranks
// need a distribution here. The compact sorted arrays are shared across clubs.
// Group each population once. Dated/acquisition copies also resolve by cohort key.
const memberships=[new WeakMap(),new WeakMap()];
const populations=[new Map(),new Map()];
function cohortMembers(p,bio){
  const i=bio?1:0;
  const cache=memberships[i],groups=populations[i];
  const cached=cache.get(p);
  if(cached)return cached;
  const key=q=>[q.role,q.level,bio?"bio":q.performanceYear||snapshot.season].join("/");
  if(!groups.size){
    for(const q of players){
      if(!q.ranks)continue;
      const k=key(q);
      if(!groups.has(k))groups.set(k,[]);
      const group=groups.get(k);
      group.push(q);
      cache.set(q,group);
    }
  }
  const group=groups.get(key(p))||[];
  cache.set(p,group);
  return group;
}
function midrank(sorted,value){
  function boundary(after){
    let low=0,high=sorted.length;
    while(low<high){
      const middle=(low+high)>>1;
      if(sorted[middle]<value||(after&&sorted[middle]===value))low=middle+1;
      else high=middle;
    }
    return low;
  }
  return sorted.length?50*(boundary(false)+boundary(true))/sorted.length:null;
}
function distribution(members,read,key){
  let index;
  if(key.startsWith("fg:")&&key!=="fg:inningsPitched"&&!key.includes(":",3)&&typeof hitterCohort==="function"){
    index=hitterCohort(members);
  }
  const values=new Float64Array(members.length);
  let count=0;
  if(index)for(const {table,omit} of index.included){
    const i=table.fields.get(key.slice(3)),column=table.columns[i];
    if(!column)continue;
    if(omit.has(i)){
      const skip=omit.get(i);
      for(let j=0;j<column.length;j++)if(!skip.has(j))values[count++]=column[j];
    }else{values.set(column,count);count+=column.length}
  }
  const rows=index?.other||members;
  for(let i=0;i<rows.length;i++){
    const value=read(rows[i]);
    if(Number.isFinite(value))values[count++]=value;
  }
  return (count===values.length?values:values.slice(0,count)).sort();
}
const rankReaders=new Map();
function rankReader(key){
  let rank=rankReaders.get(key);
  if(!rank){
    if(key.startsWith("track:")){
      const [,group,i]=key.split(":");
      rank=q=>FitModel.profile(q,group)?.ranks[i]??null;
    }else{
      const bio=key.startsWith("bio:"),read=statReader(key);
      const distributions=new Map();
      rank=q=>{
        if(!q.ranks)return null;
        if(!bio&&q.customRanks)return q.customRanks[key]??null;
        const value=read(q);
        if(!Number.isFinite(value))return null;
        const members=cohortMembers(q,bio);
        if(!distributions.has(members)){
          distributions.set(members,distribution(members,read,key));
        }
        return midrank(distributions.get(members),value);
      };
    }
    rankReaders.set(key,rank);
  }
  return rank;
}
function metricRank(p,key){
  return rankReader(key)(p);
}
function groupLabel(group,r){
  if(pitches[group])return pitches[group]+" movement";
  if(group.startsWith("release_"))return pitches[group.slice(8)]+" release";
  return info(group,r)[0];
}
function statTitle(key,r){
  const [kind,name,i]=key.split(":");
  if(kind!=="track")return pretty(name);
  const metric=info(name,r)[1].split("|")[i];
  const group=groupLabel(name,r);
  return group===metric?metric:group+" · "+metric;
}
function trackingKeys(p){
  const keys=[];
  for(const name of ["season",...Object.keys(p.tracking||{})]){
    if(["custom","blend"].includes(name))continue;
    const pitch=name.split("_")[1];
    if(/^(shape|velocity)_/.test(name)&&p.tracking[pitch])continue;
    if(name.startsWith("release_")&&p.tracking["extension_"+pitch]&&p.tracking["spin_"+pitch])continue;
    const d=FitModel.profile(p,name);
    if(!d)continue;
    d.values.forEach((_,i)=>{
      if(name==="delivery"&&i===2&&p.tracking.extensionAll)return;
      keys.push("track:"+name+":"+i);
    });
  }
  return keys;
}
function metricKeys(p){
  const keys=trackingKeys(p);
  for(const type of ["stats","fg"]){
    const names=type==="fg"&&typeof hitterFields==="function"?hitterFields(p):Object.keys(p[type]||{});
    for(const name of names)keys.push(type+":"+name);
  }
  keys.push("bio:birth","bio:height","bio:weight");
  return keys.filter(k=>Number.isFinite(statValue(p,k)));
}
function metricPeers(p,row,club){
  const groups=row?.transaction?
    transactionModel.groups(p,row.transaction.date,"season",$("basis").value,$("window").value,$("scope").value):
    getGroups(p,$("basis").value,dateIndex,"season");
  let ids=groups.get(club)?.ids;
  if($("basis").value==="neighbors"){
    const pool=row?.transaction?transactionModel.groups(p,row.transaction.date,preset,"neighbors",$("window").value,$("scope").value):getGroups(p);
    const result=WideFit.labels[preset]?WideFit.match(p,club,pool,adjustments):FitModel.compare(p,club,pool,preset,profileWeights(p));
    ids=new Set(result?.neighbors.map(q=>q.id));
  }
  return ids?snapshot.players.filter(q=>q.role===p.role&&q.id!==p.id&&ids.has(q.id)):[];
}
function compareValues(player,values,nearest){
  if(!values.length)return {club:null,gap:null};
  const club=values.reduce((sum,v)=>sum+v,0)/values.length;
  const gap=!Number.isFinite(player)?null:nearest?
    values.reduce((s,v)=>s+Math.abs(v-player),0)/values.length:Math.abs(player-club);
  return {club,gap};
}
// Fit uses measured contributors. All metrics uses ranked season peers,
// and includes fields that did not qualify for the Fit score.
function metricEvidence(p,key,peers,nearest=false){
  const read=statReader(key),percentile=rankReader(key);
  const value=read(p),rank=percentile(p);
  const ranks=[],values=[];
  for(const q of peers){
    const other=percentile(q),stat=read(q);
    if(Number.isFinite(other))ranks.push(other);
    if(Number.isFinite(stat)&&(Number.isFinite(other)||!Number.isFinite(rank)))values.push(stat);
  }
  const {club:mean,gap}=compareValues(rank,ranks.length>=3?ranks:[],nearest);
  const stats=compareValues(value,values.length>=3?values:[],nearest);
  return {rank,mean,n:ranks.length,gap,stats,rawCount:values.length};
}
function metricRows(p,peers,evidence){
  return metricKeys(p).map(key=>{
    const [kind,group,i]=key.split(":");
    const name=statTitle(key,p.role);
    const label=kind==="track"?groupLabel(group,p.role):{stats:"Season statistics",fg:"FanGraphs",bio:"Player attributes"}[kind];
    const source=kind==="track"?((p.tracking?.[group]?.n||statcastGroups[group])?"Statcast":"Profiles"):label;
    const value=statValue(p,key);
    const unit=metricUnit(key,p.role);
    const raw=key==="stats:inningsPitched"?p.stats.inningsPitched:rawFmt(value,unit);
    const detail=evidence?evidence.get(key):metricEvidence(p,key,peers,$("basis").value==="neighbors");
    return {key,name,source,label,raw,...detail,
      unit,sample:kind==="track"?p.tracking?.[group]?.n?.[i]:null};
  });
}
function allMetrics(p,row){
  const panel=element("section",null,"metricExplorer");
  let selectedGroup="",choices=[];
  const group=StatPicker.trigger("Show metrics",()=>StatPicker.open("Filter metrics",choices,selectedGroup,key=>{
    selectedGroup=key;group.showChoice(choices.find(([k])=>k===key)[1]);display();
  }));
  const org=element("select"),search=element("input"),order=element("select");
  const controls=element("div",null,"metricTools");
  function field(text,control){
    const label=element("label",text);label.append(control);controls.append(label);
  }
  const initial=row?.org||(view==="roster"?$("source").value:"")||$("target").value;
  options(org,[["","Choose club"],...entries],initial);
  options(order,[["original","By group"],["near","Closest first"],["far","Widest gap"],["high","Highest percentile"],["alpha","Name A–Z"]],"original");
  field("Compare against",org);field("Show metrics",group);
  search.type="search";search.placeholder="Search by name or abbreviation";
  field("Find a stat",search);field("Order",order);
  const summary=element("p"),results=element("div");
  summary.setAttribute("role","status");
  const context=element("small");
  const format=element("div");
  function findStat(){
    search.focus({preventScroll:true});
    search.scrollIntoView({block:"center",behavior:"instant"});
  }
  const back=button("Back to stat filters",findStat);
  panel.append(controls,context,format,summary,results,back);
  let metrics=[];
  // Local to this panel and its current club. Never retain a second set of
  // rows for the other unit, or attach DOM nodes to shared report evidence.
  const rows=new Map();
  const number=x=>Number.isFinite(x)?x.toFixed(1):"—";
  function metricRow(m){
    let item=rows.get(m);
    if(!item){
      const tr=element("tr"),name=element("th",m.name),note=element("small");
      const player=element("td"),club=element("td"),mean=document.createTextNode("");
      const sample=element("small"),gap=element("td");
      name.scope="row";
      name.append(note);
      club.append(mean,sample);
      if(m.gap!=null)gap.className=m.gap<=5?"near":m.gap>=25?"far":"";
      tr.append(name,player,club,gap);
      item={tr,note,player,mean,sample,gap};
      rows.set(m,item);
    }
    // Rows hidden by a filter refresh on their next appearance.
    if(item.raw!==showRaw){
      item.raw=showRaw;
      item.note.textContent=(showRaw?"Percentile "+number(m.rank):m.raw)+" · "+m.source+(m.sample?" · n="+m.sample:"");
      item.player.textContent=showRaw?m.raw:number(m.rank);
      item.mean.data=showRaw?comparisonValue(m.stats.club,m.unit):number(m.mean);
      item.sample.textContent="n="+(showRaw?m.rawCount:m.n);
      item.gap.textContent=showRaw?comparisonValue(m.stats.gap,m.unit,true):number(m.gap);
    }
    return item.tr;
  }
  let fill;
  const firstRows=24, batchSize=288;
  function display(){
    cancelAnimationFrame(fill);
    results.removeAttribute("aria-busy");
    const query=clean(search.value.trim());
    const selected=metrics.filter(m=>(!selectedGroup||m.source===selectedGroup||"group:"+m.label===selectedGroup)&&
      (!query||(m.searchText??=clean([m.name,m.key,m.label,m.source].join(" "))).includes(query)));
    const sort=order.value;
    if(sort==="alpha")selected.sort((a,b)=>a.name.localeCompare(b.name));
    else if(sort!=="original"){
      const key=sort==="high"?"rank":"gap";
      selected.sort((a,b)=>Scout.order(a[key],b[key],sort==="near"));
    }
    const count=selected.filter(m=>(showRaw?m.stats.gap:m.gap)!=null).length;
    summary.textContent=selected.length+" of "+metrics.length+" stats · "+count+" comparable. "+(org.value?
      "Each club mean uses at least 3 other players with that stat. A dash means insufficient data.":"Choose a club to see gaps.");
    back.hidden=selected.length<=firstRows;
    if(!selected.length){
      results.replaceChildren(element("p",metrics.length?"No matching stats.":"No metrics available for this player."));
      if(metrics.length)results.append(button("Clear stat filters",()=>{
        selectedGroup="";
        group.showChoice(choices[0][1]);
        search.value="";
        display();
        findStat();
      }));
      return;
    }
    let body=results.querySelector("tbody");
    if(!body){
      const table=element("table",null,"metricTable");
      const head=table.createTHead().insertRow();
      for(const text of ["Metric","Player","Club","Gap"])head.append(element("th",text));
      body=table.createTBody();
      results.replaceChildren(table);
    }
    const opponent=org.value?" vs "+org.selectedOptions[0].textContent:"";
    body.closest("table").setAttribute("aria-label",p.name+opponent+" in "+(showRaw?"raw stats":"percentiles"));
    // Give controls and the first screen a paint before laying out hundreds
    // of rows. Never collapse an already populated table on sort or unit change.
    if(selected.length>120&&body.rows.length<=firstRows&&matchMedia("(max-width:850px)").matches){
      let end=firstRows;
      body.replaceChildren(...selected.slice(0,end).map(metricRow));
      results.setAttribute("aria-busy","true");
      function more(){
        if(!panel.isConnected){fill=0;return}
        body.append(...selected.slice(end,end+batchSize).map(metricRow));
        end+=batchSize;
        if(end<selected.length)fill=requestAnimationFrame(more);
        else results.removeAttribute("aria-busy");
      }
      fill=requestAnimationFrame(()=>{fill=requestAnimationFrame(more)});
      return;
    }
    const visible=selected.map(metricRow);
    if(body.rows.length!==visible.length||visible.some((tr,i)=>body.rows[i]!==tr))
      body.replaceChildren(...visible);
  }
  let previousClub;
  function load(){
    rows.clear();
    previousClub=org.value;
    const basis=$("basis").value==="neighbors"?"Nearest players":$("basis").value==="acquisitions"?"Acquisitions · "+windowLabel(org.value):"Overall system";
    context.textContent=basis+($("scope").value==="level"&&!["NPB","KBO"].includes(p.level)?" · same level":"")+
      (row?.transaction?" · before "+row.transaction.date:" · "+snapshot.dates[dateIndex]);
    const club=Number(org.value);
    const evidence=row?.differences&&(!club||club===row.org)&&reportEvidence(row);
    metrics=metricRows(p,evidence?null:metricPeers(p,row,club),evidence);
    if(evidence&&!club)for(const m of metrics){
      m.mean=m.gap=null;m.n=m.rawCount=0;m.stats={club:null,gap:null};
    }
    const groups=new Map(metrics.filter(m=>m.key.startsWith("track:")).map(m=>[m.label,StatPicker.category(m.key)]));
    const sources=[...new Set(metrics.map(m=>m.source))];
    choices=[["","All metrics","Sources"],...sources.map(s=>[s,s,"Sources"]),
      ...[...groups].map(([name,cat])=>["group:"+name,name,cat])];
    if(!choices.some(([k])=>k===selectedGroup))selectedGroup="";
    group.showChoice(choices.find(([k])=>k===selectedGroup)[1]);
    if(format.childElementCount)display();
  }
  org.onchange=()=>{
    if(!row?.differences||!snapshot.peerAssets?.[p.role])return load();
    // A selector change must never relabel the old team's numbers.
    const requested=org.value;
    org.value=previousClub;
    peerIntent++;
    $("peerStatus").hidden=true;
    if(!requested||Number(requested)===row.org){org.value=requested;return load()}
    withPeers(()=>{org.value=requested;load()},p.role);
  };
  search.oninput=order.onchange=display;
  load();
  comparisonSwitch(format,()=>{
    order.querySelector('[value="near"]').textContent=showRaw?"Closest percentile":"Closest first";
    order.querySelector('[value="far"]').textContent=showRaw?"Widest percentile gap":"Widest gap";
    display();
  });
  panel.resume=()=>{
    if(results.hasAttribute("aria-busy")&&fill===0)display();
  };
  return panel;
}

const fieldPositions=["All positions","C","1B","2B","3B","SS","LF","CF","RF"];
const isGlove=k=>k==="defense"||k.startsWith("glove");
const signedRun=v=>(v>0?"+":"")+v.toFixed(1);
const statcastGroups={
  defense:["Defense","Fielding run value|Adjusted runs per 1,200 innings","num|num"],
  gloveRange:["Range runs","Range runs","num"],
  gloveArm:["Arm runs","Arm runs","num"],
  gloveDP:["Double play runs","Double play runs","num"],
  gloveFrame:["Framing runs","Framing runs","num"],
  gloveThrow:["Catcher throwing runs","Catcher throwing runs","num"],
  gloveBlock:["Blocking runs","Blocking runs","num"],
  gloveFirst:["First base receiving runs","First base receiving runs","num"],
  gloveABS:["ABS runs","ABS runs","num"],
  decisions:["Swing decisions","Swing rate|First-pitch swing rate|Zone swing rate","%|%|%"],
  zonecontact:["Contact by zone","In-zone contact|Chase contact|Whiff rate","%|%|%"],
  trajectory:["Launch profile","Launch angle|Sweet-spot rate","°|%"],
  balltypes:["Batted-ball mix","Ground ball rate|Line drive rate|Fly ball rate|Popup rate","%|%|%|%"],
  expectedContact:["Expected contact","xwOBA on contact","avg"],
  peakEV:["Peak exit velocity","Max exit velocity","mph"],
  command:["Zone & chase","Zone rate|Chase induced|Called strikes + whiffs","%|%|%"],
  misses:["Swing & miss","Whiff rate|Swinging strike rate|Zone contact allowed","%|%|%"],
  allowed:["Contact allowed","Exit velocity allowed|Hard-hit allowed|Barrels allowed","mph|%|%"],
  fastball:["Fastball velocity (FBv)","Fastball velocity (FBv)","mph"],
  extensionAll:["Extension (all pitches)","Extension (all pitches)","ft"],
  delivery:["Delivery","Release height|Lateral release distance|Extension","ft|ft|ft"],
  arm:["Arm angle","Arm angle","°"]
};
const pitchDetails={
  usage:["usage","Pitch usage","%"],
  whiff:["whiffs","Whiff rate","%"],
  location:["location","Zone rate|Called strikes + whiffs","%|%"],
  origin:["release point","Release height|Lateral release distance","ft|ft"],
  effective:["effective speed","Effective speed","mph"]
};
