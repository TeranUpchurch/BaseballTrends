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
      return [k,statTitle(k,r)+" · "+source];
    }).sort(([a,x],[b,y])=>Number([extension,fastball].includes(b))-Number([extension,fastball].includes(a))||x.localeCompare(y));
    distributions.clear();
    rules.replaceChildren();
    if(preset){
      add(extension,7);add(fastball,90);
    }else add(r==="Hitter"?"track:season:0":"track:season:1");
  }
  function add(key,minimum){
    const row=element("div",null,"queryRule");
    const field=(title,node)=>{
      const label=element("label",title);label.append(node);row.append(label);return node;
    };
    const metric=field("Statistic",element("select")),scale=field("Measure",element("select")),op=field("Condition",element("select")),input=field("Target",element("input"));
    const search=element("input");search.type="search";search.placeholder="Filter stats…";search.setAttribute("aria-label","Filter stats");
    metric.before(search);
    options(metric,keys.filter(([k])=>available(k)),key||keys.find(([k])=>![...rules.children].some(row=>row.read().key===k)&&k.startsWith("track:season"))?.[0]);
    options(scale,[["pct","Percentile"],["raw","Stat value"]],"pct");
    options(op,[["near","Closest to"],["min","At least ≥"],["max","At most ≤"],["above","Above >"],["below","Below <"],["equal","Equal to"]],"near");
    input.type="number";input.step="any";input.value="75";
    if(minimum!=null){scale.value="raw";op.value="min";input.value=minimum;}
    let previous=metric.value;
    function changed(){
      if(previous!==metric.value&&[fastball,extension].includes(metric.value)){
        scale.value="raw";input.value="";
      }
      previous=metric.value;
      units();run();
    }
    function units(){
      const unit=metric.value?metricUnit(metric.value,roleMenu.value):"";
      const pct=scale.value==="pct";
      input.parentNode.firstChild.textContent=pct?"Target (0–100)":"Target"+(["avg","num","int",""].includes(unit)?"":" ("+unit+")");
      input.min=pct?"0":"";input.max=pct?"100":"";
    }
    row.read=()=>({key:metric.value,scale:scale.value,op:op.value,target:input.valueAsNumber,valid:input.validity.valid,name:metric.value?statTitle(metric.value,roleMenu.value).replace("Season profile · ",""):""});
    row.refresh=preserve=>{
      const selected=metric.value;
      const words=clean(search.value).split(/\s+/);
      const list=keys.filter(([k,name])=>available(k)&&words.every(w=>clean(name+" "+k).includes(w)));
      if(preserve&&selected&&!available(selected)){
        list.unshift([selected,statTitle(selected,roleMenu.value)+" · unavailable at this level"]);
      }
      options(metric,list,selected);
      if(preserve)units();else changed();
    };
    search.oninput=()=>row.refresh(false);
    scale.onchange=()=>{input.value=scale.value==="pct"?"75":"";units();run();};
    metric.onchange=changed;
    input.oninput=op.onchange=run;
    row.append(button("Remove",()=>{row.remove();run();}));
    rules.append(row);units();run();
  }
  function run(){
    const tests=[...rules.children].map(row=>row.read());
    for(const row of rules.children)row.lastElementChild.disabled=tests.length===1;
    options(order,[["closest","Closest match"],...tests.flatMap(({name},i)=>[["-"+i,name+" ↓"],["+"+i,name+" ↑"]])],order.value);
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
    if(!covered){
      if(tests.some(t=>t.key==="fg:FBv")&&!available("fg:FBv")&&available(fastball)){
        box.append(element("p","FanGraphs FBv is unavailable here. Choose Fastball velocity (FBv) · Statcast."));
        return;
      }
      box.append(element("p","No profiles have every selected measurement in this pool. "+(usesStatcast?"Try MLB or Triple-A.":"Try a different level or statistic.")));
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
        tr.insertCell().append(personLink(p.primary||p),element("small",p.level+" · "+p.performanceYear));
        tr.insertCell().append(p.org?teamLink(p.org):p.free?"Free agent":p.internationalTeam||"—");
        if(near)tr.insertCell().textContent=score.toFixed(1);
        values.forEach((v,i)=>tr.insertCell().textContent=tests[i].scale==="pct"||[extension,fastball].includes(tests[i].key)?v.toFixed(2):String(v));
        for(let i=2;i<tr.cells.length;i++)tr.cells[i].dataset.label=header.cells[i].textContent;
      }
      shown+=50;next.hidden=shown>=results.length;
    }
    const next=button("Show more",more);box.append(next);more();
  }
  $("addRule").onclick=()=>add();
  $("resetRules").onclick=()=>{$("queryLevel").value="MLB";$("queryClub").value="";order.value="closest";reset();};
  $("powerSearch").onclick=()=>{
    roleMenu.value="Pitchers";$("queryLevel").value="milb";$("queryClub").value="";
    order.value="closest";reset(true);
  };
  roleMenu.onchange=()=>reset();
  $("queryLevel").onchange=()=>{for(const row of rules.children)row.refresh(true);run();};
  $("queryClub").onchange=order.onchange=run;
  reset();
}
