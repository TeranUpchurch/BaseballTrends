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
  let keys=[],peers=[],distributions=new Map();
  for(const [id,name] of entries)$("queryClub").add(new Option(name,id));
  function reset(){
    const r=roleMenu.value;
    peers=players.filter(p=>p.discoverable!==false&&p.role===r);
    const set=new Set();
    for(const p of peers)for(const key of metricKeys(p))set.add(key);
    keys=[...set].map(k=>[k,statTitle(k,r)+" · "+({fg:"FanGraphs",stats:"Season",bio:"Bio",track:"Profile"}[k.split(":")[0]])]).sort((a,b)=>a[1].localeCompare(b[1]));
    distributions.clear();
    rules.replaceChildren();
    add(r==="Hitter"?"track:season:0":"track:season:1");
  }
  function add(key){
    const row=element("div",null,"queryRule");
    const field=(title,node)=>{
      const label=element("label",title);label.append(node);row.append(label);return node;
    };
    const metric=field("Statistic",element("select")),scale=field("Measure",element("select")),op=field("Condition",element("select")),input=field("Target",element("input"));
    const search=element("input");search.type="search";search.placeholder="Filter stats…";search.setAttribute("aria-label","Filter stats");
    metric.before(search);
    options(metric,keys,key||keys.find(([k])=>![...rules.children].some(row=>row.read().key===k)&&k.startsWith("track:season"))?.[0]);
    options(scale,[["pct","Percentile"],["raw","Stat value"]],"pct");
    options(op,[["near","Closest to"],["min","At least ≥"],["max","At most ≤"],["above","Above >"],["below","Below <"],["equal","Equal to"]],"near");
    input.type="number";input.step="any";input.value="75";
    function units(){
      const unit=metric.value?metricUnit(metric.value,roleMenu.value):"";
      const pct=scale.value==="pct";
      input.parentNode.firstChild.textContent=pct?"Target (0–100)":"Target"+(["avg","num","int",""].includes(unit)?"":" ("+unit+")");
      input.min=pct?"0":"";input.max=pct?"100":"";
    }
    row.read=()=>({key:metric.value,scale:scale.value,op:op.value,target:input.valueAsNumber,valid:input.validity.valid,name:metric.value?statTitle(metric.value,roleMenu.value).replace("Season profile · ",""):""});
    search.oninput=()=>{
      const words=clean(search.value).split(/\s+/);
      options(metric,keys.filter(([k,name])=>words.every(w=>clean(name+" "+k).includes(w))),metric.value);
      units();run();
    };
    scale.onchange=()=>{input.value=scale.value==="pct"?"75":"";units();run();};
    metric.onchange=()=>{units();run();};
    input.oninput=op.onchange=run;
    row.append(button("Remove",()=>{row.remove();run();}));
    rules.append(row);units();run();
  }
  function run(){
    const tests=[...rules.children].map(row=>row.read());
    for(const row of rules.children)row.lastElementChild.disabled=tests.length===1;
    options(order,[["closest","Closest match"],...tests.flatMap(({name},i)=>[["-"+i,name+" ↓"],["+"+i,name+" ↑"]])],order.value);
    const box=$("queryOutput");box.replaceChildren();
    if(tests.some(t=>!t.key||!t.valid||!Number.isFinite(t.target))){
      $("found").textContent="Choose a stat and enter a valid target for each row.";return;
    }
    const club=$("queryClub").value,level=$("queryLevel").value,r=roleMenu.value;
    const results=[];
    for(const p of peers){
      if(!FitModel.inLevel(p,level)||(level==="domestic"&&p.international)||(club==="free"?!p.free:club&&p.org!==Number(club)))continue;
      const values=tests.map(t=>finderValue(p,t.key,t.scale,r));
      if(!tests.every((t,i)=>evaluateRule(values[i],t.op,t.target)))continue;
      let loss=0,n=0;
      tests.forEach((t,i)=>{
        if(t.op!=="near")return;
        n++;
        if(t.scale==="pct"){loss+=Math.abs(t.target-values[i]);return;}
        const id=[p.level,p.performanceYear,t.key].join("/");
        if(!distributions.has(id))distributions.set(id,peers.filter(q=>q.level===p.level&&q.performanceYear===p.performanceYear).map(q=>finderValue(q,t.key,"raw",r)).filter(Number.isFinite).sort((a,b)=>a-b));
        const dist=distributions.get(id);
        loss+=Math.abs(midrank(dist,t.target)-midrank(dist,values[i]));
      });
      results.push({p,values,score:n?100-loss/n:null});
    }
    const by=order.value,index=Number(by.slice(1));
    results.sort((a,b)=>(by==="closest"?b.score-a.score:(a.values[index]-b.values[index])*(by[0]==="-"?-1:1))||a.p.name.localeCompare(b.p.name));
    $("found").textContent=results.length.toLocaleString()+" matches";
    const scroll=element("div",null,"queryTable"),table=element("table");
    const header=table.createTHead().insertRow(),body=table.createTBody();
    const near=tests.some(t=>t.op==="near");
    for(const label of ["Player","Team",...(near?["Match"]:[]),...tests.map(t=>t.name+(t.scale==="pct"?" %ile":""))])header.append(element("th",label));
    scroll.append(table);box.append(scroll);
    let shown=0;
    function more(){
      for(const {p,values,score} of results.slice(shown,shown+50)){
        const tr=body.insertRow();
        tr.insertCell().append(personLink(p),element("small",p.level+" · "+p.performanceYear));
        tr.insertCell().append(p.org?teamLink(p.org):p.free?"Free agent":p.internationalTeam||"—");
        if(near)tr.insertCell().textContent=score.toFixed(1);
        values.forEach((v,i)=>tr.insertCell().textContent=tests[i].scale==="pct"?v.toFixed(2):String(v));
      }
      shown+=50;next.hidden=shown>=results.length;
    }
    const next=button("Show more",more);box.append(next);more();
  }
  $("addRule").onclick=()=>add();
  $("resetRules").onclick=()=>{$("queryLevel").value="MLB";$("queryClub").value="";order.value="closest";reset();};
  roleMenu.onchange=reset;
  $("queryLevel").onchange=$("queryClub").onchange=order.onchange=run;
  reset();
}
