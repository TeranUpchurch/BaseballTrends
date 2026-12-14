"use strict";

// Percentile distances make rates, velocity and counts comparable.
function evaluateRule(value,op,target){
  if(!Number.isFinite(value)||!Number.isFinite(target))return false;
  switch(op){
    case "measured":return true;
    case "above":return value>target;
    case "below":return value<target;
    case "min":return value>=target;
    case "max":return value<=target;
    case "equal":return Math.abs(value-target)<1e-8;
    default:return true;
  }
}
function finderValue(p,key,scale,r){
  if(scale==="pct")return metricRank(p,key);
  const v=statValue(p,key);
  return Number.isFinite(v)?Number((v*(metricUnit(key,r)==="%"?100:1)).toFixed(6)):null;
}

// Starters for common fan questions. The defaults are editable examples,
// independent of the thresholds that qualify players for a percentile.
const skillSearches=[
  ["barrelSearch","Power bats","10%+ barrels · 45%+ hard-hit","Hitter","MLB",
    [["track:quality:2",10],["track:quality:1",45]]],
  ["speedSearch","Power & speed","15+ HR · 15+ steals","Hitter","MLB",
    [["stats:homeRuns",15],["stats:stolenBases",15]]],
  ["approachSearch","Plate discipline","10%+ BB · ≤20% K","Hitter","MLB",
    [["track:season:0",10],["track:season:1",20,"max"]]],
  ["gloveSearch","Defense first","3+ fielding runs · wRC+ ≤ 105","Hitter","MLB",
    [["track:defense:0",3],["fg:wRC+",105,"max"]]],
  ["rangeSearch","Plus range","3+ range runs","Hitter","MLB",[["track:gloveRange:0",3]]],
  ["groundSearch","Ground-ball pitchers","50%+ ground balls","Pitchers","MLB",[["track:balltypes:0",50]]],
  ["slotSearch","Funky arm slots","Low slot · arm angle ≤ 20°","Pitchers","MLB",[["track:arm:0",20,"max"]]],
  ["highSlotSearch","Overhand arms","Arm angle ≥ 55°","Pitchers","MLB",[["track:arm:0",55]]],
  ["heatSearch","Power arms","95+ mph FBv · 25%+ K","Pitchers","MLB",
    [["track:fastball:0",95],["track:season:1",25]]],
  ["commandSearch","Strike throwers","25%+ K · ≤7% BB","Pitchers","MLB",
    [["track:season:1",25],["track:season:0",7,"max"]]],
  ["powerSearch","MiLB extension","7+ ft · 90+ mph FBv","Pitchers","milb",
    [["track:extensionAll:0",7],["track:fastball:0",90]]]
];


// Rate leaderboards start with a modest, editable sample floor. Counting
// statistics and WAR include everyone with a value, including negative WAR.
const statLeaders=[
  ["frv","Fielding run value","Hitter","track:defense:0","frv|defense|fielding runs"],
  ["ops","OPS","Hitter","stats:ops","on base plus slugging",100],
  ["avg","Batting average","Hitter","stats:avg","avg|ba",100],
  ["hr","Home runs","Hitter","stats:homeRuns","hr|homers"],
  ["sb","Stolen bases","Hitter","stats:stolenBases","sb|steals"],
  ["wrc","wRC+","Hitter","fg:wRC+","wrc|wrc+|weighted runs created plus",100],
  ["ev","Exit velocity","Hitter","track:quality:0","ev|exit velo"],
  ["barrels","Barrel rate","Hitter","track:quality:2","barrel%"],
  ["war","Hitting WAR","Hitter","fg:WAR","war|fwar|hitter war"],
  ["era","ERA","Pitchers","stats:era","earned run average",100,true],
  ["whip","WHIP","Pitchers","stats:whip","whip",100,true],
  ["fip","FIP","Pitchers","fg:FIP","fielding independent pitching",100,true],
  ["ks","Strikeouts","Pitchers","stats:strikeOuts","so|strikeout"],
  ["saves","Saves","Pitchers","stats:saves","sv|closers"],
  ["fbv","Fastball velocity","Pitchers","track:fastball:0","fbv|fastball velo|velocity"],
  ["pitching-war","Pitching WAR","Pitchers","fg:WAR","war|fwar|pitcher war"]
].map(([slug,name,role,key,aliases,minimum,ascending])=>{
  const rows=[[key,0,"measured"]];
  if(minimum)rows.push([role==="Hitter"?"stats:plateAppearances":"stats:battersFaced",minimum]);
  return {slug,name,role,level:"MLB",rows,aliases,sort:ascending?"+0":"-0"};
});
function matchingLeader(role,level,sort,tests){
  return statLeaders.find(item=>item.role===role&&item.level===level&&item.sort===sort&&
    item.rows.length===tests.length&&item.rows.every(([key,value,op="min"],i)=>
      key===tests[i].key&&op===tests[i].op&&tests[i].target===value&&tests[i].scale==="raw"));
}
function matchingSkill(role,level,tests){
  return skillSearches.find(([,,,which,where,rows])=>which===role&&where===level&&
    rows.length===tests.length&&rows.every(([key,v,op="min"],i)=>
      key===tests[i].key&&v===tests[i].target&&op===tests[i].op&&tests[i].scale==="raw"));
}
// Only structured public filters go in the fragment. Reject malformed links
// instead of silently dropping a missing threshold or running an unbounded query.
function searchFragment(role,level,club,sort,tests){
  const leader=matchingLeader(role,level,sort,tests);
  if(leader&&(!club||club==="free"))return leader.slug+(club?"-free":"");
  const preset=sort==="-0"&&matchingSkill(role,level,tests);
  if(preset&&!club)return preset[0].replace("Search","");
  if(preset&&club==="free")return preset[0].replace("Search","")+"-free";
  const params=new URLSearchParams({role,level});
  if(club)params.set("club",club);
  if(sort!=="closest")params.set("sort",sort);
  for(const t of tests)params.append("stat",[t.key,t.scale,t.op,t.target].join(","));
  return params.toString();
}
function parseSearch(fragment,allowed){
  if(!fragment||fragment.length>3500)return null;
  const leader=statLeaders.find(item=>item.slug===fragment.replace(/-free$/,""));
  if(leader)return {...leader,club:fragment.endsWith("-free")?"free":""};
  const sample=skillSearches.find(([id])=>id===fragment.replace(/-free$/,"")+"Search");
  if(sample)return {role:sample[3],level:sample[4],club:fragment.endsWith("-free")?"free":"",sort:"-0",rows:sample[5]};
  const params=new URLSearchParams(fragment);
  const role=params.get("role"),level=params.get("level"),club=params.get("club")??"";
  const sort=params.get("sort")??"closest",items=params.getAll("stat");
  if(!items.length||items.length>24||!allowed("queryRole",role)||!allowed("queryLevel",level)||
    !allowed("queryClub",club)||!(sort==="closest"||(/^[+-]\d+$/.test(sort)&&Number(sort.slice(1))<items.length)))return null;
  const rows=[];
  for(const stat of items){
    const parts=stat.split(","),[key,scale,op,raw]=parts;
    const value=Number(raw);
    if(parts.length!==4||!key||!["pct","raw"].includes(scale)||
      !["near","min","max","above","below","equal","measured"].includes(op)||
      !raw.trim()||!Number.isFinite(value)||(scale==="pct"&&(value<0||value>100)))return null;
    rows.push([key,value,op,scale]);
  }
  return {role,level,club,sort,rows};
}

function metricLabel(test){
  const name=test.name.replace(/^(Batted ball quality|Plate approach|Batting production|Run prevention) · /,"");
  return name+(test.scale==="pct"?" %ile":["mph","ft","rpm","in","%","lb","yr"].includes(test.unit)?" ("+test.unit+")":"");
}
function searchNumber(test,value){
  if(test.scale==="pct"||["mph","ft"].includes(test.unit))return value.toFixed(2);
  if(test.unit==="%")return String(Number(value.toFixed(2)));
  if(test.unit==="avg")return value.toFixed(3);
  if(test.key==="fg:WAR")return value.toFixed(1);
  if(test.key==="fg:wRC+")return value.toFixed(0);
  if(test.key==="stats:inningsPitched")return Math.floor(value)+"."+Math.round(value%1*3);
  return Number.isInteger(value)?String(value):String(Number(value.toFixed(3)));
}
function setupFinder(){
  const rules=$("rules"),order=$("queryOrder"),roleMenu=$("queryRole");
  const fastball="track:fastball:0",extension="track:extensionAll:0";
  const coverage=new Map(),tracked=new Set();
  let keys=[],peers=[],distributions=new Map();
  function available(key){
    const level=$("queryLevel").value;
    return [...(coverage.get(key)||[])].some(l=>FitModel.inLevel({level:l,rookieLeague:l},level)&&
      !(level==="domestic"&&["KBO","NPB"].includes(l)));
  }
  for(const [id,name] of entries)$("queryClub").add(new Option(name,id));
  function reset(rows=null,sort="closest"){
    const r=roleMenu.value;
    peers=[];
    coverage.clear();tracked.clear();
    for(const p of players){
      if(p.discoverable===false||(r==="Pitchers"?!["Starter","Reliever"].includes(p.role):p.role!==r))continue;
      peers.push(p);
      // A secondary Statcast line has no season or FanGraphs stats from the primary level.
      for(const [level,tracking] of Object.entries(p.statcastSplits||{})){
        peers.push({primary:p,name:p.name,level,tracking,bio:p.bio,performanceYear:snapshot.season,role:p.role,org:p.org,free:p.free});
      }
    }
    for(const p of peers){
      for(const key of metricKeys(p)){
        if(!coverage.has(key))coverage.set(key,new Set());
        coverage.get(key).add(p.level);
        if(p.rookieLeague)coverage.get(key).add(p.rookieLeague);
      }
      for(const [k,v] of Object.entries(p.tracking||{}))if(v.n)tracked.add(k);
    }
    keys=[...coverage.keys()].map(k=>{
      const [type,group]=k.split(":");
      const source=type==="track"&&tracked.has(group)?"Statcast":({fg:"FanGraphs",stats:"Season",bio:"Bio",track:"Profile"}[type]);
      return StatPicker.stat(k,r,source);
    }).sort((a,b)=>a[1].localeCompare(b[1]));
    distributions.clear();
    rules.replaceChildren();
    if(rows&&rows.some(([key])=>!coverage.has(key))){
      add(r==="Hitter"?"track:season:0":"track:season:1");run();
      $("queryNotice").hidden=false;return false;
    }
    if(rows){
      for(const row of rows)add(...row);
    }else add(r==="Hitter"?"track:season:0":"track:season:1");
    run(sort);
    return true;
  }
  function pick(title,value,choose){
    StatPicker.open(title,keys.filter(([k])=>available(k)),value,choose);
  }
  function add(key,minimum,condition="min",measure="raw"){
    const row=element("div",null,"queryRule");
    const field=(title,node)=>{
      const label=element("label",title);label.append(node);row.append(label);return node;
    };
    const metric=field("Statistic",StatPicker.trigger("Change statistic",()=>pick("Choose a statistic",key,chosen=>{
      if(chosen===key)return;
      key=chosen;
      if([fastball,extension].includes(key)){scale.value="raw";input.value="";}
      row.refresh();run();
    })));
    const scale=field("Measure",element("select")),op=field("Condition",element("select")),input=field("Target",element("input"));
    options(scale,[["pct","Percentile"],["raw","Stat value"]],"pct");
    options(op,[["near","Closest to"],["measured","Has data"],["min","At least ≥"],["max","At most ≤"],["above","Above >"],["below","Below <"],["equal","Equal to"]],"near");
    input.type="number";input.step="any";input.value="75";
    if(minimum!=null||[fastball,extension].includes(key)){
      scale.value=measure;op.value=condition;input.value=minimum??"";
    }
    function units(){
      const unit=metricUnit(key,roleMenu.value);
      const pct=scale.value==="pct",all=op.value==="measured";
      input.disabled=all;
      input.placeholder=all?"All values":"";
      if(all)input.value="";
      input.parentNode.firstChild.textContent=pct?"Target (0–100)":"Target"+(["avg","num","int",""].includes(unit)?"":" ("+unit+")");
      input.min=pct?"0":"";input.max=pct?"100":"";
    }
    row.read=()=>({key,scale:scale.value,op:op.value,target:op.value==="measured"?0:input.valueAsNumber,valid:input.validity.valid,name:key?statTitle(key,roleMenu.value).replace("Season profile · ",""):""});
    row.refresh=()=>{
      const choice=keys.find(([k])=>k===key);
      metric.showChoice(choice?.[1]||statTitle(key,roleMenu.value),available(key)?choice?.[3]:"Unavailable at this level");
      units();
    };
    scale.onchange=()=>{input.value=scale.value==="pct"?"75":"";units();run();};
    input.oninput=run;
    op.onchange=()=>{units();run();};
    row.append(button("Remove",()=>{
      const next=row.nextElementSibling||row.previousElementSibling;
      row.remove();order.value="closest";run();next?.querySelector(".pickStat").focus();
    }));
    rules.append(row);row.refresh();return input;
  }
  function setLink(fragment=""){
    const route="#finder"+(fragment?"/"+fragment:"");
    $("copyQuery").disabled=!fragment;
    $("copyQuery").textContent="Copy search link";
    $("searchLink").hidden=true;
    if(location.hash!==route)history.replaceState(null,"",route);
  }
  function run(selectedSort){
    $("queryNotice").hidden=true;
    const jump=$("showFound");
    jump.disabled=true;jump.textContent="View results";
    $("queryContext").hidden=true;
    const tests=[...rules.children].map(row=>row.read());
    for(const t of tests)t.unit=metricUnit(t.key,roleMenu.value);
    const previousSort=typeof selectedSort==="string"?selectedSort:order.value;
    const sortModes=tests.some(t=>t.op==="near")?[["closest","Closest match"]]:[["closest","Player name A–Z"]];
    for(const row of rules.children)row.lastElementChild.disabled=tests.length===1;
    options(order,[...sortModes,...tests.flatMap((t,i)=>[["-"+i,metricLabel(t)+" ↓"],["+"+i,metricLabel(t)+" ↑"]])],previousSort);
    const box=$("queryOutput");box.replaceChildren();
    const note=$("splitNote");
    const usesStatcast=tests.some(t=>t.key.startsWith("track:")&&tracked.has(t.key.split(":")[1]));
    note.hidden=!usesStatcast;
    note.textContent="Statcast · MLB and Triple-A only. Each row uses one season and level. "+
      (tests.some(t=>t.key===fastball)?"FBv averages four-seamers, sinkers and other straight fastballs by pitch count, excluding cutters. ":"")+
      (tests.some(t=>[fastball,extension].includes(t.key))?"At least 50 measurements per metric.":"");
    if(tests.some(t=>!t.key||!t.valid||!Number.isFinite(t.target))){
      for(const [id] of skillSearches)$(id).setAttribute("aria-pressed","false");
      $("leaders").value="";setLink();$("found").textContent="Choose a stat and enter a valid target for each row.";return;
    }
    const club=$("queryClub").value,level=$("queryLevel").value,r=roleMenu.value;
    const fragment=searchFragment(r,level,club,order.value,tests);
    setLink(fragment.length<=3500&&tests.length<=24?fragment:"");
    const leader=matchingLeader(r,level,order.value,tests);
    $("leaders").value=leader?.slug||"";
    const matched=matchingSkill(r,level,tests);
    const poolName=club?$("queryClub").selectedOptions[0].text:"";
    const subject=leader?leader.name+" leaders":matched?.[1]||"Stat search";
    const cutoff=leader?.rows[1]?.[1];
    const sample=cutoff?cutoff+(r==="Hitter"?"+ PA":"+ BF"):"";
    $("queryContext").hidden=false;
    $("queryContext").textContent=[subject,poolName,$("queryLevel").selectedOptions[0].text,sample||matched?.[2]].filter(Boolean).join(" · ");
    document.title=subject+" · Baseball Trends";
    for(const [id] of skillSearches)$(id).setAttribute("aria-pressed",String(id===matched?.[0]));
    const results=[];
    let covered=0;
    for(const p of peers){
      if(p.primary&&!usesStatcast)continue;
      if(!FitModel.inLevel(p,level)||(level==="domestic"&&p.international)||(club==="free"?!p.free:club&&p.org!==Number(club)))continue;
      const values=tests.map(t=>finderValue(p,t.key,t.scale,r));
      if(!values.every(Number.isFinite))continue;
      covered++;
      if(!tests.every((t,i)=>evaluateRule(values[i],t.op,t.target)))continue;
      let loss=0,n=0;
      tests.forEach((t,i)=>{
        if(t.op!=="near")return;
        n++;
        if(t.scale==="pct"){loss+=Math.abs(t.target-values[i]);return;}
        const id=[p.level,p.performanceYear,p.role,t.key].join("/");
        if(!distributions.has(id))distributions.set(id,peers.filter(q=>q.role===p.role&&q.level===p.level&&q.performanceYear===p.performanceYear).map(q=>finderValue(q,t.key,"raw",r)).filter(Number.isFinite).sort((a,b)=>a-b));
        const dist=distributions.get(id);
        loss+=Math.abs(midrank(dist,t.target)-midrank(dist,values[i]));
      });
      results.push({p,values,score:n?100-loss/n:null});
    }
    const by=order.value,index=Number(by.slice(1));
    results.sort((a,b)=>(by==="closest"?b.score-a.score:(a.values[index]-b.values[index])*(by[0]==="-"?-1:1))||a.p.name.localeCompare(b.p.name));
    $("found").textContent=results.length.toLocaleString()+" matches · "+covered.toLocaleString()+" measured";
    jump.disabled=false;
    if(results.length)jump.textContent="View "+results.length.toLocaleString()+(results.length===1?" match":" matches");
    if(!covered){
      if(tests.some(t=>t.key==="fg:FBv")&&!available("fg:FBv")&&available(fastball)){
        box.append(element("p","FanGraphs FBv is unavailable here. Choose Fastball velocity (FBv) · Statcast."));
        return;
      }
      box.append(element("p","No profiles have every selected measurement in this pool. "+(usesStatcast?"Try MLB or Triple-A.":"Try a different level or statistic.")));
      return;
    }
    if(!results.length){
      box.append(element("p","No players meet every condition. Adjust the limits or rank by distance."),
        button("Find closest matches",()=>{for(const row of rules.children){
          const op=row.querySelectorAll("select")[1];
          if(op.value!=="measured")op.value="near";
        }order.value="closest";run();}));
      return;
    }
    const scroll=element("div",null,"queryTable"),table=element("table");
    const header=table.createTHead().insertRow(),body=table.createTBody();
    const near=tests.some(t=>t.op==="near");
    const firstStat=near?3:2;
    const titles=["Player","Team",...(near?["Match"]:[]),...tests.map(metricLabel)];
    titles.forEach((label,i)=>{
      const th=element("th");th.scope="col";
      if(i<2)th.textContent=label;
      else{
        const stat=i-firstStat;
        const selected=stat<0?by==="closest":by!=="closest"&&index===stat;
        const ascending=selected&&by.startsWith("+");
        const sort=stat<0?"closest":(selected&&!ascending?"+":"-")+stat;
        const toggle=button(label,()=>{
          const left=scroll.scrollLeft;
          run(sort);
          const current=box.querySelector(".queryTable");
          if(current)current.scrollLeft=left;
          box.querySelector('th[aria-sort] button')?.focus({preventScroll:true});
        });
        toggle.setAttribute("aria-label","Sort by "+label+(sort.startsWith("+")?" ascending":" descending"));
        if(selected)th.setAttribute("aria-sort",ascending?"ascending":"descending");
        toggle.dataset.direction=selected?(ascending?"↑":"↓"):"↕";
        if(selected&&stat<0)toggle.disabled=true;
        th.append(toggle);
      }
      header.append(th);
    });
    const compact=element("label","Sort results","resultOrder"),quick=order.cloneNode(true);
    quick.removeAttribute("id");quick.value=by;
    quick.onchange=()=>{run(quick.value);box.querySelector(".resultOrder select")?.focus({preventScroll:true});};
    compact.append(quick);box.append(compact);
    scroll.append(table);box.append(scroll);
    let shown=0;
    function more(){
      for(const {p,values,score} of results.slice(shown,shown+50)){
        const tr=body.insertRow();
        tr.insertCell().append(personLink(p.primary||p),element("small",p.level+" · "+p.performanceYear+(r==="Pitchers"?" · "+p.role:"")));
        tr.insertCell().append(p.org?teamLink(p.org):p.free?"Free agent":p.internationalTeam||"—");
        if(near)tr.insertCell().textContent=score.toFixed(1);
        values.forEach((v,i)=>tr.insertCell().textContent=searchNumber(tests[i],v));
        for(let i=2;i<tr.cells.length;i++)tr.cells[i].dataset.label=header.cells[i].textContent;
      }
      shown+=50;next.hidden=shown>=results.length;
    }
    const next=button("Show more",more);box.append(next);more();
  }
  function jumpTo(id){
    $(id).focus({preventScroll:true});$(id).scrollIntoView({block:"start"});
  }
  $("showFound").onclick=()=>jumpTo("found");
  $("editQuery").onclick=()=>jumpTo("queryRole");
  $("addRule").setAttribute("aria-haspopup","dialog");
  $("addRule").onclick=()=>pick("Add a statistic",null,key=>{
    const target=add(key);run();
    target.focus();target.select();
  });
  $("resetRules").onclick=()=>{$("queryLevel").value="MLB";$("queryClub").value="";order.value="closest";reset();};
  const choice=(id,value)=>[...$(id).options].some(option=>option.value===value);
  function apply(query){
    roleMenu.value=query.role;$("queryLevel").value=query.level;
    $("queryClub").value=query.club;
    return reset(query.rows,query.sort);
  }
  for(const role of ["Hitter","Pitchers"]){
    const group=element("optgroup");
    group.label=role==="Hitter"?"MLB hitters":"MLB pitchers";
    for(const leader of statLeaders)if(leader.role===role)group.append(new Option(leader.name,leader.slug));
    $("leaders").append(group);
  }
  $("leaders").onchange=()=>{
    const leader=statLeaders.find(item=>item.slug===$("leaders").value);
    if(leader)apply({...leader,club:$("queryClub").value});
  };
  for(const [id,title,subtitle,role,level,rows] of skillSearches){
    const card=button("",()=>{
      // Choosing a skill should keep an existing free-agent or club restriction.
      apply({role,level,club:$("queryClub").value,sort:"-0",rows});
    });
    card.id=id;
    card.append(element("strong",title),element("span",subtitle));
    $("skillSearches").append(card);
  }
  roleMenu.onchange=()=>reset();
  $("queryLevel").onchange=()=>{for(const row of rules.children)row.refresh();run();};
  $("queryClub").onchange=order.onchange=run;
  let feedback;
  $("copyQuery").onclick=async()=>{
    clearTimeout(feedback);
    const link=location.href;
    try{
      await navigator.clipboard.writeText(link);
      $("copyQuery").textContent="Link copied";
      feedback=setTimeout(()=>$("copyQuery").textContent="Copy search link",2000);
    }catch{
      const input=$("searchLink");
      input.hidden=false;input.value=link;input.focus();input.select();
    }
  };
  return fragment=>{
    if(fragment){
      const query=parseSearch(fragment,choice);
      if(query&&apply(query))return;
      roleMenu.value="Hitter";$("resetRules").click();
      $("queryNotice").hidden=false;
    }else if(!rules.children.length)reset();
    else run();
  };
}
