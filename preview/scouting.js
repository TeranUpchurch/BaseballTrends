"use strict";

const Scout=(()=>{
  const total=p=>p.projection?.years && p.projection?.aav ? p.projection.years*p.projection.aav:null;
  function metricWeights(groups,overrides){
    return groups.flatMap(({key,count,weight})=>{
      const scales=Array.from({length:count},(_,i)=>overrides[key+":"+i]??1);
      const sum=scales.reduce((a,b)=>a+b,0);
      return scales.map(scale=>weight*scale/sum);
    });
  }
  function dates(saved,until){
    const start=Math.max(Date.parse(saved[0]),Date.parse(until)-90*86400000);
    const result=new Set(saved.filter(d=>Date.parse(d)>=start&&d<=until));
    for(let at=Date.parse(until);at>=start;at-=7*86400000)result.add(new Date(at).toISOString().slice(0,10));
    return [...result].sort();
  }
  function order(a,b,asc){
    if(a==null||b==null)return Number(a==null)-Number(b==null);
    return asc?a-b:b-a;
  }
  return {total,metricWeights,dates,order};
})();

const moneyShort=n=>"$"+(n/1e6).toLocaleString("en-US",{maximumFractionDigits:2})+"M";
const sorts={
  frv:["Fielding run value",p=>p.tracking?.defense?.values[0],n=>signedRun(n)+" FRV"],
  fit:["Best fit"],name:["Name A–Z"],
  contract:["Projected contract",Scout.total,moneyShort],
  aav:["Projected AAV",p=>p.projection?.aav,moneyShort],
  affordable:["Lowest projected AAV",p=>p.projection?.aav,moneyShort,true],
  projected:["Projected WAR",p=>p.projection?.war,n=>n.toFixed(1)+" proj. WAR"],
  war:["Highest WAR",p=>statValue(p,"fg:WAR"),n=>n.toFixed(1)+" WAR"],
  age:["Youngest first",p=>p.bio.age,n=>"Age "+n,true],
  senior:["Oldest first",p=>p.bio.age,n=>"Age "+n],
  sample:["Largest sample",p=>p.sample,(n,p)=>n+(p.role==="Hitter"?" PA":" BF")],
  salaryHigh:["Highest 2026 salary",p=>baseSalary(p),moneyShort],
  salaryLow:["Lowest 2026 salary",p=>baseSalary(p),moneyShort,true],
  ops:["Highest OPS",p=>p.role==="Hitter"?statValue(p,"stats:ops"):null,n=>n.toFixed(3)+" OPS"],
  homers:["Most home runs",p=>p.role==="Hitter"?statValue(p,"stats:homeRuns"):null,n=>n+" HR"],
  steals:["Most steals",p=>p.role==="Hitter"?statValue(p,"stats:stolenBases"):null,n=>n+" SB"],
  era:["Lowest ERA",p=>statValue(p,"stats:era"),n=>n.toFixed(2)+" ERA",true],
  strikeouts:["Most strikeouts",p=>p.role!=="Hitter"?statValue(p,"stats:strikeOuts"):null,n=>n+" K"],
  whip:["Lowest WHIP",p=>statValue(p,"stats:whip"),n=>n.toFixed(2)+" WHIP",true]
};

function sortMenu(){
  const current=$("sort").value;
  const market=view==="market"||view==="shortlist"||(view==="target"&&$("pool").value==="free");
  const intl=view==="international"||(market&&!$("marketRegionBox").hidden&&$("marketRegion").value==="international");
  const keys=Object.keys(sorts).filter(k=>{
    if(k==="fit")return view!=="roster";
    if(["contract","aav","affordable","projected"].includes(k))return market&&!intl;
    if(["war","salaryHigh","salaryLow"].includes(k))return !intl;
    if(["ops","homers","steals","frv"].includes(k))return ["Hitter","All roles"].includes(role);
    if(["era","whip","strikeouts"].includes(k))return role!=="Hitter";
    return true;
  });
  const menu=$("sort");
  menu.replaceChildren();
  for(const [label,items] of [
    ["Overview",["fit","name","age","senior","sample"]],
    ["Value & pay",["war","projected","contract","aav","affordable","salaryHigh","salaryLow"]],
    ["Hitting & defense",["ops","homers","steals","frv"]],
    ["Pitching",["era","strikeouts","whip"]]
  ]){
    const group=element("optgroup");group.label=label;
    for(const k of items)if(keys.includes(k))group.append(new Option(sorts[k][0],k));
    if(group.children.length)menu.append(group);
  }
  if(keys.includes(current))menu.value=current;
}
function sortRows(a,b){
  const k=$("sort").value;
  if(k==="name")return a.player.name.localeCompare(b.player.name);
  const [,value,,asc]=sorts[k]||[];
  return (value&&Scout.order(value(a.player),value(b.player),asc))||byScore(a,b);
}
function sortCaption(p){
  const [title,value,format]=sorts[$("sort").value]||[];
  if(!value)return "";
  const v=value(p);
  const label=title==="Projected contract"?" est. total":title.endsWith("AAV")?" est. AAV":"";
  return v==null?"Unavailable":format(v,p)+label;
}

function metricGroups(r){
  return (preset==="blend"?selectedGroups:[{key:preset,weight:1}]).map(group=>{
    const names=info(group.key,r)[1].split("|");
    return {...group,names,count:names.length};
  });
}
let adjustments={};
function weightEditor(){
  const panel=$("metricWeights");
  panel.replaceChildren();
  if(WideFit.labels[preset]){
    if(preset==="complete")WideFit.editor(panel,view==="player"?active:null);
    else panel.append(element("p","Each measured stat counts equally. Choose All metrics to weight categories or Mix stat groups for custom weights."));
    return;
  }
  const groups=metricGroups(role);
  const reset=button("Reset weights",()=>{adjustments={};selectedGroups.forEach(g=>g.weight=1);controls();render();});
  const heading=element("div",null,"blendhead");
  heading.append(element("strong","Stat weights"),reset);
  panel.append(heading,element("p","Use 1–10 to split each group’s weight among its stats."));
  for(const group of groups){
    if(groups.length>1)panel.append(element("h4",info(group.key,role)[0]));
    const grid=element("div",null,"weightsGrid");
    group.names.forEach((name,i)=>{
      const key=group.key+":"+i;
      const text=role==="All roles"&&group.key==="season"&&i===2?"Power / HR rate":name;
      const label=element("label",text),input=element("input");
      input.type="number";input.min=1;input.max=10;input.step=1;
      input.value=adjustments[key]??1;input.disabled=group.count===1;
      input.onchange=()=>{
        input.value=adjustments[key]=Math.min(10,Math.max(1,Math.round(Number(input.value)||1)));
        page=0;chosen=null;render();
      };
      label.append(input);grid.append(label);
    });
    panel.append(grid);
  }
  if(groups.every(g=>g.count===1))panel.replaceChildren(element("p","Single-stat groups use their full group weight. Adjust group shares in Mix stat groups."));
}
function groupMenu(keys,allowModel){
  const select=$("profileChoice");
  select.replaceChildren();
  if(preset==="blend")select.add(new Option("Custom mix · "+selectedGroups.length+" groups","blend"));
  for(const k of keys){
    const key=k==="pitch"?(pitches[preset]?preset:"FF"):k==="release"?(preset.startsWith("release_")?preset:"release_FF"):k;
    select.add(new Option(info(key,role)[0],key));
  }
  if(role==="All roles"&&view!=="compare"){
    for(const r of ["Hitter","Starter","Reliever"]){
      const group=element("optgroup");group.label=r+"s";
      const foreign=view==="international"||(!$("marketRegionBox").hidden&&$("marketRegion").value==="international");
      const choices=r==="Hitter"?(foreign?["production","value","baserunning"]:["tracked","quality","production","expected","speed"]):(foreign?[]:["stuff","FF","release_FF","runprevention"]);
      for(const key of choices)group.append(new Option(r+" · "+info(key,r)[0],r+":"+key));
      if(choices.length)select.append(group);
    }
  }
  if(allowModel)select.add(new Option("All signals · prediction","combined"),0);
  select.value=combinedMode?"combined":preset;
}
function blendToggle(){
  if(!$("blendPanel").hidden){
    $("blendPanel").hidden=true;$("mix").setAttribute("aria-expanded","false");return;
  }
  if(role==="All roles"){
    const ask=$("blendRole");ask.replaceChildren(element("strong","Choose a role to combine its metrics"));
    for(const r of ["Hitter","Starter","Reliever","Pitcher"])ask.append(button(r+"s",()=>{role=r==="Pitcher"?"Pitchers":r;openBlend();}));
    ask.hidden=false;$("blendEditor").hidden=true;$("blendPanel").hidden=false;
    $("mix").setAttribute("aria-expanded","true");
  }else if(preset==="blend"){
    $("blendPanel").hidden=false;$("mix").setAttribute("aria-expanded","true");
  }else openBlend();
}
function popularGroups(){
  const foreign=view==="international"||(!$("marketRegionBox").hidden&&$("marketRegion").value==="international");
  let keys=role==="Hitter"?blendChoices():["season","runprevention","command","misses","allowed","delivery","arm","value","stuff","shape_FF","velocity_FF","extension_FF","spin_FF","separation_FF_CU"];
  if(foreign)keys=role==="Hitter"?["season","production","value","baserunning"]:["season"];
  return keys;
}
function blendButtons(){
  const wrap=$("blendChips");wrap.replaceChildren();
  const keys=popularGroups();
  const update=list=>{
    if(!list.length)return;
    selectedGroups=list.map(key=>selectedGroups.find(g=>g.key===key)||{key,weight:1});
    setPreset("blend");
  };
  const selected=selectedGroups.map(g=>g.key);
  for(const key of keys){
    const on=selected.includes(key);
    const choice=button(info(key,role)[0],()=>update(on?selected.filter(k=>k!==key):[...selected,key]));
    choice.setAttribute("aria-pressed",String(on));choice.disabled=on&&selected.length===1;
    wrap.append(choice);
  }
  const subjects=view==="player"?[active]:view==="compare"?pair:[];
  const available=keys.filter(k=>subjects.every(p=>p&&FitModel.profile(p,k)));
  const fullMix=(label,groups)=>{
    const enabled=groups.filter(k=>available.includes(k));
    const all=button(label,()=>update(enabled));
    all.disabled=!enabled.length;
    wrap.append(all);
  };
  if(role==="Hitter"||subjects.length||keys.length<2){
    fullMix(subjects.length?"All shared groups":"All groups above",available);
  }else{
    fullMix("MLB mix",keys);
    fullMix("Triple-A mix",keys.filter(k=>!["stuff","value","arm"].includes(k)));
  }
  $("addGroupButton").parentElement.hidden=role==="Hitter"||keys.length===1;
  const covered=snapshot.players.filter(p=>p.role===role&&p.org&&p.tracking?.blend).length;
  const missing=subjects.filter(p=>p&&!p.tracking?.blend);
  $("blendCoverage").textContent=missing.length?missing.map(p=>p.name).join(", ")+" missing selected data. Choose All shared groups or remove a group.":
    covered?covered.toLocaleString()+" rostered "+role.toLowerCase()+"s with the full mix before filters. Each club needs three peers.":
    "No rostered players have this full mix. Try a smaller selection or a league mix.";
}

function projectionFacts(p,box){
  const estimate=p.projection;
  if(!estimate)return;
  const area=element("section",null,"estimate");
  area.append(element("h3",estimate.year+" free-agent outlook"));
  const total=Scout.total(p);
  area.append(facts([["Projected WAR",estimate.war?.toFixed(1)],["Est. total",total?moneyShort(total):null],
    ["Est. years",estimate.years],["Est. AAV",estimate.aav?moneyShort(estimate.aav):null]]));
  const link=element("a","FanGraphs tracker");
  link.href="https://www.fangraphs.com/roster-resource/free-agent-tracker?season="+estimate.year;
  const note=element("small",total?"Crowd estimates. Total = median years × median annual value. ":"");
  note.append(link);area.append(note);box.append(area);
}

// Quick filters use the same role and position fields as the full form.
const marketNeeds=[
  ["All","All roles","All roles",""], ["Hitters","Hitters","Hitter",""],
  ["Pitchers","All pitchers","Pitchers",""], ["SP","Starters","Starter",""], ["RP","Relievers","Reliever",""],
  ["C","Catchers","Hitter","C"], ["IF","Infield","Hitter","IF"], ["OF","Outfield","Hitter","OF"]
];
function activeSkill(){
  return $("marketSkill").hidden?null:skillSearches.find(([id])=>id===$("marketSkill").value);
}
function hasSkill(p,skill){
  if(!skill)return true;
  const [,,,which,,rows]=skill;
  if(which==="Hitter"?p.role!=="Hitter":!["Starter","Reliever"].includes(p.role))return false;
  return rows.every(([key,target,op="min"])=>evaluateRule(finderValue(p,key,"raw",p.role),op,target));
}
function setupMarketNeeds(){
  const picker=$("marketSkill");
  for(const type of ["Hitter","Pitchers"]){
    const group=element("optgroup");
    group.label=type==="Hitter"?"Hitters":"Pitchers";
    for(const [id,label,,r,level] of skillSearches){
      if(r===type&&level==="MLB")group.append(new Option(label,id));
    }
    picker.append(group);
  }
  picker.onchange=()=>{
    const skill=activeSkill();
    if(skill){
      const bat=skill[3]==="Hitter";
      if(bat?$("position").value==="P":$("position").value!=="P")$("position").value="";
      if(bat?role!=="Hitter":["Hitter","All roles"].includes(role)){
        $("rolePick").value=bat?"Hitter":"Pitchers";
        $("rolePick").dispatchEvent(new Event("change"));return;
      }
    }
    page=0;chosen=null;render();
  };
  for(const [short,label,next,position] of marketNeeds){
    const chip=button("",()=>{
      $("position").value=position;
      if(next==="All roles")$("marketSkill").value="";
      if(role!==next){
        $("rolePick").value=next;
        $("rolePick").dispatchEvent(new Event("change"));
      }else{
        $("position").dispatchEvent(new Event("change"));
      }
    });
    chip.title=label;
    chip.setAttribute("aria-label",label);
    chip.append(element("span",label),element("span",short));
    $("marketNeeds").append(chip);
  }
}
function updateMarketNeeds(){
  const market=view==="market";
  $("marketNeeds").hidden=!market;
  const picker=$("marketSkill");
  picker.hidden=!market||$("marketRegion").value!=="mlb";
  if(market&&picker.hidden)picker.value="";
  const skill=activeSkill(),pos=$("position").value;
  if(skill&&(skill[3]==="Hitter"?
    role==="Pitchers"||role==="Starter"||role==="Reliever"||pos==="P":
    role==="Hitter"||(pos&&pos!=="P")))picker.value="";
  picker.classList.toggle("filtered",Boolean(picker.value));
  $("aavBox").hidden=!market||["milb","international"].includes($("marketRegion").value);
  if(!market)return;
  marketNeeds.forEach(([,label,r,pos],i)=>{
    const selected=(role===r||(pos&&role==="All roles"))&&$("position").value===pos;
    $("marketNeeds").children[i].setAttribute("aria-pressed",String(Boolean(selected)));
  });
}
function atPosition(p,position){
  if(!position)return true;
  // A position player pitching in a blowout is not part of the pitching pool.
  if(position==="P")return ["Starter","Reliever"].includes(p.role)||p.bio.position==="P";
  const positions=position==="IF"?["1B","2B","3B","SS","IF"]:position==="OF"?["LF","CF","RF","OF"]:[position];
  return positions.some(pos=>p.bio.position===pos||p.positions?.[pos]);
}
function budgetCap(){
  return $("aavBox").hidden||!$("maxAav").value||$("maxAav").validity?.valid===false?null:Math.max(0,Number($("maxAav").value))*1000000;
}
