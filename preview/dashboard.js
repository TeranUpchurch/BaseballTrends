"use strict";

// Disclosure controls keep native links, keyboard tabbing and browser history.
function closeMenus(except){
  for(const b of document.querySelectorAll(".navGroup button")){
    if(b===except)continue;
    b.setAttribute("aria-expanded","false");
    $(b.getAttribute("aria-controls")).hidden=true;
  }
}
function setupMenus(){
  for(const group of document.querySelectorAll(".navGroup")){
    const b=group.querySelector("button"),panel=b.nextElementSibling;
    b.onclick=()=>{
      closeMenus(b);
      panel.hidden=!panel.hidden;
      b.setAttribute("aria-expanded",String(!panel.hidden));
    };
    group.onkeydown=e=>{
      if(e.key==="Escape"){closeMenus();b.focus();}
      if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){
        e.preventDefault();if(panel.hidden)b.click();
        const links=[...panel.querySelectorAll("a")],i=links.indexOf(e.target);
        const index=e.key==="Home"?0:e.key==="End"?links.length-1:
          e.key==="ArrowDown"?(i+1)%links.length:i<=0?links.length-1:i-1;
        links[index].focus();
      }
    };
    group.addEventListener("focusout",e=>{if(!group.contains(e.relatedTarget))closeMenus();});
  }
  document.addEventListener("click",e=>{if(!e.target.closest(".navGroup"))closeMenus();});
}

function closeEditors(){
  for(const [panel,toggle] of [["blendPanel","mix"],["advanced","advancedButton"]]){
    $(panel).hidden=true;$(toggle).setAttribute("aria-expanded","false");
  }
  document.querySelector(".filters").open=false;
  $("rankOptions").setAttribute("aria-expanded","false");
}
function viewResults(){
  closeEditors();
  jumpToResults();
}

// Same order as research/accuracy.py KEYS.
const modelNames=["Position need","Payroll & wins","Recent activity","Full model","Full without salary",
  "Compact without salary","Depth & additions","Payroll & workload","Compact with losses","Depth, arrivals & fit",
  "Destination model","Season fit","Boosted trees","Experimental blend","Random club","Winter model","Ensemble"];
const measureNames=["Top 1","Top 5","Top 10","Mean rank"];
const winter=y=>y+"–"+String(y+1).slice(-2);
function openScores(show,push=false){
  $("accuracy").hidden=!show;
  $("projectionBoard").hidden=show;
  $("showProjections").setAttribute("aria-pressed",String(!show));
  $("showScores").setAttribute("aria-pressed",String(show));
  if(push){
    const hash=show?"#predictions/accuracy":"#predictions";
    if(location.hash!==hash)history.pushState(null,"",hash);
  }
  if(!show)return;
  if(!$("modelA").options.length){
    const names=modelNames.map((n,i)=>[i,n]);
    options($("modelA"),names,15);options($("modelB"),names,11);
    options($("measure"),measureNames.map((n,i)=>[i,n]),1);
    for(const id of ["modelA","modelB","measure","outcome"])$(id).onchange=drawScores;
  }
  drawScores();
}

function drawScores(){
  const metric=Number($("measure").value),a=Number($("modelA").value),b=Number($("modelB").value);
  const trade=Number($("outcome").value);
  const series=(snapshot.accuracy||[]).filter(r=>r[1]===trade);
  const past=series.filter(r=>r[0]<2026),live=series.find(r=>r[0]===2026);
  const count=past.reduce((sum,r)=>sum+r[2],0);
  const fmt=v=>metric===3?v.toFixed(2):v.toFixed(1)+"%";
  const score=(r,i)=>r[2]?r[3][i][metric]/r[2]*(metric===3?1:100):null;
  const total=i=>past.reduce((sum,r)=>sum+r[3][i][metric],0)/count*(metric===3?1:100);
  const box=$("scoreChart");box.replaceChildren();
  if(!count){box.textContent="No replay data yet.";return;}
  $("scoreSummary").textContent=count+" "+(trade?"trades":"signings")+" across four winters · "+(metric===3?"Lower rank is better":"Higher is better")+" · Former clubs excluded";
  const legend=element("div",null,"scoreLegend");
  for(const i of [a,b])legend.append(element("span",modelNames[i]+"  "+fmt(total(i))));
  box.append(legend);
  const max=Math.max(1,...past.flatMap(r=>[score(r,a),score(r,b)]));
  for(const r of past){
    const line=element("div",null,"scoreLine");
    const stamp=element("strong",winter(r[0]));stamp.append(element("small",r[2]+" moves"));
    line.append(stamp);
    for(const i of [a,b]){
      const bar=element("div"),fill=element("i");
      fill.style.width=score(r,i)/max*100+"%";
      bar.append(fill,element("span",fmt(score(r,i))));
      bar.setAttribute("aria-label",modelNames[i]+" "+fmt(score(r,i)));
      line.append(bar);
    }
    box.append(line);
  }
  const liveText=live?.[2]?live[2]+" moves · "+modelNames[a]+" "+fmt(score(live,a))+" · "+modelNames[b]+" "+fmt(score(live,b)):
    "Waiting for the first eligible move after a saved forecast.";
  $("liveScores").textContent="2026–27 · Recorded predictions · "+liveText;
  const table=$("modelTable");table.replaceChildren();
  const header=table.createTHead().insertRow(),body=table.createTBody();
  for(const label of ["Model",...past.map(r=>winter(r[0])),"Overall","Recorded"])header.append(element("th",label));
  const sorted=modelNames.map((_,i)=>i).sort((i,j)=>(total(i)-total(j))*(metric===3?1:-1));
  for(const i of sorted){
    const row=body.insertRow();
    if(i===a||i===b)row.className="highlight";
    row.insertCell().textContent=modelNames[i];
    for(const r of past)row.insertCell().textContent=fmt(score(r,i));
    row.insertCell().append(element("strong",fmt(total(i))));
    row.insertCell().textContent=live?.[2]?fmt(score(live,i)):"—";
  }
}
