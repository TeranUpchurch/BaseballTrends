"use strict";

// Percentile distances make rates, velocity and counts comparable.
function evaluateRule(value,op,target){
  if(!Number.isFinite(value)||!Number.isFinite(target))return false;
  switch(op){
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
function setupFinder(){
  const rules=$("rules"),order=$("queryOrder"),roleMenu=$("queryRole");
  const fastball="track:fastball:0",extension="track:extensionAll:0";
  const coverage=new Map(),tracked=new Set();
  let keys=[],peers=[],distributions=new Map();
  function available(key){
    const level=$("queryLevel").value;
    return [...(coverage.get(key)||[])].some(l=>FitModel.inLevel({level:l},level)&&
      !(level==="domestic"&&["KBO","NPB"].includes(l)));
  }
  for(const [id,name] of entries)$("queryClub").add(new Option(name,id));
  function reset(preset=false){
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
    if(preset==="power"){
      add(extension,7);add(fastball,90);
    }else if(preset==="approach"){
      add("track:season:0",10);add("track:season:1",20,"max");
    }else add(r==="Hitter"?"track:season:0":"track:season:1");
  }
  function pick(title,value,choose){
    StatPicker.open(title,keys.filter(([k])=>available(k)),value,choose);
  }
  function add(key,minimum,condition="min"){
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
    options(op,[["near","Closest to"],["min","At least ≥"],["max","At most ≤"],["above","Above >"],["below","Below <"],["equal","Equal to"]],"near");
    input.type="number";input.step="any";input.value="75";
    if(minimum!=null||[fastball,extension].includes(key)){
      scale.value="raw";op.value=condition;input.value=minimum??"";
    }
    function units(){
      const unit=metricUnit(key,roleMenu.value);
      const pct=scale.value==="pct";
      input.parentNode.firstChild.textContent=pct?"Target (0–100)":"Target"+(["avg","num","int",""].includes(unit)?"":" ("+unit+")");
      input.min=pct?"0":"";input.max=pct?"100":"";
    }
    row.read=()=>({key,scale:scale.value,op:op.value,target:input.valueAsNumber,valid:input.validity.valid,name:key?statTitle(key,roleMenu.value).replace("Season profile · ",""):""});
    row.refresh=()=>{
      const choice=keys.find(([k])=>k===key);
      metric.showChoice(choice?.[1]||statTitle(key,roleMenu.value),available(key)?choice?.[3]:"Unavailable at this level");
      units();
    };
    scale.onchange=()=>{input.value=scale.value==="pct"?"75":"";units();run();};
    input.oninput=op.onchange=run;
    row.append(button("Remove",()=>{
      const next=row.nextElementSibling||row.previousElementSibling;
      row.remove();order.value="closest";run();next?.querySelector(".pickStat").focus();
    }));
    rules.append(row);row.refresh();run();return input;
  }
  function run(){
    const jump=$("showFound");
    jump.disabled=true;jump.textContent="View results";
    const tests=[...rules.children].map(row=>row.read());
    const previousSort=order.value;
    const sortModes=tests.some(t=>t.op==="near")?[["closest","Closest match"]]:[["closest","Player name A–Z"]];
    for(const row of rules.children)row.lastElementChild.disabled=tests.length===1;
    options(order,[...sortModes,...tests.flatMap(({name},i)=>[["-"+i,name+" ↓"],["+"+i,name+" ↑"]])],previousSort);
    const box=$("queryOutput");box.replaceChildren();
    const note=$("splitNote");
    const usesStatcast=tests.some(t=>t.key.startsWith("track:")&&tracked.has(t.key.split(":")[1]));
    note.hidden=!usesStatcast;
    note.textContent="Statcast · MLB and Triple-A only. Each row uses one season and level. "+
      (tests.some(t=>t.key===fastball)?"FBv averages four-seamers, sinkers and other straight fastballs by pitch count, excluding cutters. ":"")+
      (tests.some(t=>[fastball,extension].includes(t.key))?"At least 50 measurements per metric.":"");
    if(tests.some(t=>!t.key||!t.valid||!Number.isFinite(t.target))){
      $("found").textContent="Choose a stat and enter a valid target for each row.";return;
    }
    const club=$("queryClub").value,level=$("queryLevel").value,r=roleMenu.value;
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
        button("Find closest matches",()=>{for(const row of rules.children)row.querySelectorAll("select")[1].value="near";order.value="closest";run();}));
      return;
    }
    const scroll=element("div",null,"queryTable"),table=element("table");
    const header=table.createTHead().insertRow(),body=table.createTBody();
    const near=tests.some(t=>t.op==="near");
    for(const label of ["Player","Team",...(near?["Match"]:[]),...tests.map(t=>t.name+(t.scale==="pct"?" %ile":["mph","ft","rpm","in"].includes(metricUnit(t.key,r))?" ("+metricUnit(t.key,r)+")":""))])header.append(element("th",label));
    scroll.append(table);box.append(scroll);
    let shown=0;
    function more(){
      for(const {p,values,score} of results.slice(shown,shown+50)){
        const tr=body.insertRow();
        tr.insertCell().append(personLink(p.primary||p),element("small",p.level+" · "+p.performanceYear+(r==="Pitchers"?" · "+p.role:"")));
        tr.insertCell().append(p.org?teamLink(p.org):p.free?"Free agent":p.internationalTeam||"—");
        if(near)tr.insertCell().textContent=score.toFixed(1);
        values.forEach((v,i)=>tr.insertCell().textContent=tests[i].scale==="pct"||[extension,fastball].includes(tests[i].key)?v.toFixed(2):String(v));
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
    const target=add(key);
    target.focus();target.select();
  });
  $("resetRules").onclick=()=>{$("queryLevel").value="MLB";$("queryClub").value="";order.value="closest";reset();};
  $("powerSearch").onclick=()=>{
    roleMenu.value="Pitchers";$("queryLevel").value="milb";$("queryClub").value="";
    order.value="closest";reset("power");
  };
  $("approachSearch").onclick=()=>{
    roleMenu.value="Hitter";$("queryLevel").value="MLB";$("queryClub").value="";
    order.value="closest";reset("approach");
  };
  roleMenu.onchange=()=>reset();
  $("queryLevel").onchange=()=>{for(const row of rules.children)row.refresh();run();};
  $("queryClub").onchange=order.onchange=run;
  reset();
}
