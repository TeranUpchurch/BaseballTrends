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
      b.focus({preventScroll:true});
      closeMenus(b);
      panel.hidden=!panel.hidden;
      b.setAttribute("aria-expanded",String(!panel.hidden));
    };
    // Keep the trigger focused until activation when the browser does not focus clicked links.
    panel.onmousedown=e=>{if(e.button===0&&e.target.closest("a"))e.preventDefault();};
    group.onkeydown=e=>{
      if(e.key==="Escape"){closeMenus();b.focus();}
      if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){
        e.preventDefault();if(panel.hidden)b.click();
        const links=[...panel.querySelectorAll("a")],i=links.indexOf(e.target);
        const index=e.key==="Home"?0:e.key==="End"?links.length-1:
          e.key==="ArrowDown"?(i+1)%links.length:i<=0?links.length-1:i-1;
        links[index].focus({preventScroll:true});
        links[index].scrollIntoView({block:"nearest",behavior:"instant"});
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
  $("tradeReplay").hidden=true;
  $("showReplay").setAttribute("aria-pressed","false");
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
    for(const id of ["modelA","modelB","measure","outcome","archiveWindow","archiveReturn"])$(id).onchange=drawScores;
  }
  drawScores();
}

let requireLead=false;
function drawConsensus(all,total,models,day){
  const tally=requireLead?all.filter(r=>r[2]).map(([id,,n])=>[id,n]).sort((a,b)=>b[1]-a[1]):all;
  const box=$("archiveConsensus");
  const agreed=tally.reduce((sum,[,n])=>sum+n,0);
  const title=element("summary","First choice matches for "+agreed+" of "+total+" players");
  box.replaceChildren(title,element("p",day+" · At least "+(Math.floor(models/2)+1)+" of "+models+
    " models picked the same club. Tied picks abstain. Models share inputs, so agreement alone says little about accuracy."));
  const filter=element("label"),check=element("input");
  check.type="checkbox";check.checked=requireLead;
  filter.append(check,"Require a lead of at least 0.5 percentage points");
  box.append(filter);
  check.onchange=()=>{
    requireLead=check.checked;
    drawConsensus(all,total,models,day);
    box.querySelector("input").focus({preventScroll:true});
  };
  if(requireLead)box.append(element("p","Each vote needs that margin over second place. The same majority is still required."));
  if(!tally.length)box.append(element("p","No players meet this threshold."));
  for(const [id,count] of tally){
    const line=element("div",null,"consensusLine"),rail=element("span"),fill=element("i");
    fill.style.width=(100*count/total)+"%";
    rail.append(fill);
    line.append(teamLink(id),rail,element("strong",count));
    box.append(line);
  }
}

function drawCalibration(keys,diagnostics,trade){
  const panel=$("archiveCalibration"),select=$("calibrationModel"),out=$("calibrationResults");
  const names=keys.map((key,i)=>[key,$("forecastModel").querySelector('[value="'+key+'"]').textContent]);
  const reference=trade?"control":"combined";
  options(select,names,keys.includes(select.value)?select.value:reference);
  function update(){
    const [groups,gap,radius,bins]=diagnostics[keys.indexOf(select.value)];
    const table=element("table"),head=table.createTHead().insertRow(),body=table.createTBody();
    for(const name of ["Top share","Moves","Mean share","Hit rate"])head.append(element("th",name));
    bins.forEach(([n,expected,observed],i)=>{
      if(!n)return;
      const row=body.insertRow();
      row.append(element("th",["<5%","5–<10%","10–<20%","20%+"][i]));
      for(const value of [n,shareLabel(expected),shareLabel(observed)])row.insertCell().textContent=value;
    });
    out.replaceChildren(table,element("p","Mean share is the weight given to the first choice. Hit rate shows how often that club got the player."));
    if(select.value===reference&&(trade||!$("archiveReturn").checked))return;
    const points=v=>(v>0?"+":"")+(100*v).toFixed(1);
    const baseline=trade?"Control & payroll":"Combined without return advantage";
    const interval=radius==null?"Too few independent differences to estimate a range.":
      "Approximate 95% interval from "+points(Math.max(-1,gap-radius))+" to "+points(Math.min(1,gap+radius))+" points.";
    out.append(element("p","First-place accuracy vs "+baseline+" · "+points(gap)+" percentage points across "+
      groups+(trade?" estimated deals. ":" signings. ")+interval));
  }
  select.onchange=update;
  panel.hidden=false;
  update();
}

function drawVersions(history,market,keys,measure,fmt){
  const panel=$("archiveVersions");
  panel.hidden=!history;
  if(!history)return;
  const [epochs,records]=history;
  const previous=panel.querySelector("select")?.value;
  const picker=element("select");
  picker.setAttribute("aria-label","Model history");
  for(const key of keys){
    const label=$("forecastModel").querySelector('[value="'+key+'"]').textContent;
    picker.add(new Option(label,key));
  }
  picker.value=keys.includes(previous)?previous:market===2?"control":"combined";
  const body=element("div");
  body.setAttribute("aria-live","polite");
  panel.replaceChildren(element("summary","Model versions over time"),picker,body);
  function show(){
    const i=picker.selectedIndex;
    const version=epoch=>epochs[epoch][1][market][i];
    const label=v=>v?Math.floor(v/10000)+" v"+(Math.floor(v/100)%100)+(market===1?" + bonus "+v%100:""):"Unversioned";
    let start=epochs.length-1;
    while(start&&version(start-1)===version(start))start--;
    body.replaceChildren(element("p",label(version(start))+" · Tracked since "+epochs[start][0]));
    const groups=new Map();
    for(const [m,epoch,month,n,scores] of records){
      if(m!==market)continue;
      const v=version(epoch),key=month+"/"+v;
      const g=groups.get(key)||{month,v,n:0,total:0};
      g.n+=n;g.total+=scores[i][measure]*n;groups.set(key,g);
    }
    if(!groups.size){
      body.append(element("p","Results appear after a move has a forecast from an earlier day."));
      return;
    }
    const table=element("table"),head=table.createTHead().insertRow();
    for(const title of ["Move month","Version","Moves",measureNames[measure]])head.append(element("th",title));
    const rows=table.createTBody();
    for(const g of [...groups.values()].sort((a,b)=>b.month.localeCompare(a.month)||b.v-a.v)){
      const row=rows.insertRow();
      for(const v of [g.month,label(g.v),g.n,fmt(g.total/g.n)])row.insertCell().textContent=v;
    }
    body.append(table,element("small","All months · Version at forecast time. Different months contain different players."));
  }
  picker.onchange=show;
  show();
}

function drawArchive(){
  const box=$("dailyArchive"),data=snapshot.prospective;
  box.hidden=!data;
  if(!data)return;
  const [start,end,days,free,trades,markets]=data;
  const trade=$("outcome").value==="1";
  const measure=Number($("measure").value);
  const boost=$("archiveReturn");
  boost.parentElement.hidden=trade;
  const market=trade?2:boost.checked?1:0;
  const [count,rows,diagnostics]=markets[market][Number($("archiveWindow").value)];
  const keys=["combined","control","package","glove","winter","scout","signals","committee","base"]
    .filter(key=>trade||!["control","package"].includes(key));
  const fmt=v=>measure===3?v.toFixed(2):(100*v).toFixed(1)+"%";
  $("archiveSummary").textContent=(days===1?"First snapshot · "+start:days+" daily snapshots · "+start+" – "+end)+" · "+(trade?trades+" trade candidates":free+" free agents");
  drawVersions(data[7],market,keys,measure,fmt);
  drawConsensus(data[6][market],trade?trades:free,keys.length,end);
  $("archiveCalibration").hidden=true;
  const board=$("archiveBoard");
  board.replaceChildren();
  if(!count){
    board.append(element("p","Waiting for "+(trade?"a trade":"a signing")+" with an eligible forecast from an earlier day in this sample."));
    return;
  }
  board.append(element("p",count+" scored "+(trade?"trade":"signing")+(count===1?"":"s")+" · "+measureNames[measure]+
    (measure===3?" · lower is better":"")));
  const table=element("table"),head=table.createTHead().insertRow();
  head.append(element("th","Model"),element("th",measureNames[measure]));
  const body=table.createTBody();
  keys.map((key,i)=>[key,rows[i][measure]]).sort((a,b)=>(a[1]-b[1])*(measure===3?1:-1)).forEach(([key,value])=>{
    const row=body.insertRow();
    row.append(element("th",$("forecastModel").querySelector('[value="'+key+'"]').textContent));
    row.insertCell().textContent=fmt(value);
  });
  board.append(table);
  drawCalibration(keys,diagnostics,trade);
}

function drawScores(){
  drawArchive();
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

function openTradeReplay(push=false){
  if(!snapshot.lab?.destinations)return;
  if(push&&location.hash!=="#predictions/replay")window.history.pushState(null,"","#predictions/replay");
  const root=$("tradeReplay");
  $("accuracy").hidden=$("projectionBoard").hidden=true;
  for(const k of ["showScores","showProjections","showReplay"])$(k).setAttribute("aria-pressed",String(k==="showReplay"));
  root.hidden=false;
  if(root.childElementCount)return;
  const data=snapshot.lab.destinations,clubs=Object.keys(orgs).map(Number).sort((a,b)=>a-b);
  const summerNames=["Position need","Record","Need + record","Record interactions","Playoff odds","Bubble","Need + odds","Playoff race","Buyer & seller","Momentum","Active buyers","Market","Team strength","Full model"];
  const heading=element("h2","Where did traded players land?");
  const bar=element("div",null,"tradeReplayTools");
  function picker(title,items,value){
    const label=element("label",title),menu=element("select");
    options(menu,items,value);label.append(menu);bar.append(label);return menu;
  }
  const period=picker("Trade window",[["summer","Deadline"],["winter","Offseason"]],"summer");
  const year=picker("Evaluation period",[],"");
  const source=picker("Playoff odds",[["summer","Standings simulation"],...(data.archive?[["archive","FanGraphs archive"]]:[])],data.archive?"archive":"summer");
  const intro=element("p"),table=element("table"),context=element("p");
  const history=element("div",null,"replayRows");
  const byId=new Map(snapshot.players.map(p=>[p.id,p]));
  const filters=element("div",null,"tradeReplayTools");
  const lookup=element("input");lookup.type="search";lookup.placeholder="Player or team";lookup.setAttribute("aria-label","Filter trade replays");
  const side=element("select");side.setAttribute("aria-label","Trade result");
  options(side,[["0","All results"],["1","Picked first"],["5","Top five"],["6","Outside top five"]],"0");
  filters.append(lookup,side);
  root.append(heading,bar,intro,table,context,element("h3","Actual trades"),filters,history);
  function renderReplay(){
    const isSummer=period.value==="summer",which=isSummer?source.value:"winter",series=data[which];
    const names=isSummer?summerNames:summerNames.slice(0,4).concat(["Control", "Room", "Depth", "Return", "Control + Room", "Control + Depth", "Control + Return", "Room + Depth", "Room + Return", "Depth + Return", "Control + Room + Depth", "Control + Room + Return", "Control + Depth + Return", "Room + Depth + Return", "Control + Room + Depth + Return"]);
    const index=Number(year.value),winner=series.winner;
    const scores=series.scores.map((s,i)=>[i,...s[index]]);
    scores.sort((a,b)=>b[2]-a[2]||b[3]-a[3]);
    const [n,first,five]=series.scores[winner][index];
    intro.textContent=n+" player moves · "+names[winner]+" ranked the destination first "+shareLabel(first)+" of the time and in the top five "+shareLabel(five)+".";
    table.replaceChildren();
    const h=table.createTHead().insertRow();
    for(const title of ["Model","First","Top 5","Top 10","Avg rank"])h.append(element("th",title));
    const body=table.createTBody();
    for(const [id,,one,top,ten,avg] of scores){
      const line=body.insertRow();
      line.classList.toggle("pickedModel",id===winner);
      line.append(element("th",names[id]+(id===winner?" ★":"")));
      for(const v of [one,top,ten])line.insertCell().textContent=shareLabel(v);
      line.insertCell().textContent=avg.toFixed(1);
    }
    context.replaceChildren(element("span","★ Selected by earlier first-place results. Each season trains on prior years. Ties split credit across 29 destinations. "+(isSummer?
      "July 1 roster, stats through June 30 and previous-day MLB standings. "+(which==="archive"?"Archived FanGraphs odds.":"5,000 simulated finishes per date.")+" Odds reflect playoff contention, not stated intent.":
      "November–February · Control, payroll room, projected retained workload (Depth) and potential returns each add to position need. Estimates use prior-season records, not actual trade packages.")));
    if(which==="archive"){
      const link=element("a"," FanGraphs playoff odds");link.href="https://www.fangraphs.com/standings/playoff-odds";context.append(link);
    }
    const label=c=>clubCodes[c][0],yearOf=d=>Math.floor(d/10000)-(d%10000<300?1:0);
    function draw(){
      const query=clean(lookup.value);
      const rows=series.rows.filter(([d,pid,a,b,rank])=>{
        const yr=yearOf(d);
        if(index===0&&yr===(isSummer?2026:2025)||index>=3&&yr!==2019+index)return false;
        if(side.value==="6"?rank<=5:+side.value&&rank>+side.value)return false;
        return !query||clean([byId.get(pid)?.name||data.names[pid],orgs[a],orgs[b],label(a),label(b)].join(" ")).includes(query);
      }).sort((a,b)=>b[0]-a[0]);
      history.replaceChildren(element("small",rows.length+" moves · "+names[winner]+" · rank of actual destination"));
      let start=0;
      function more(){
        const stop=Math.min(start+20,rows.length);
        for(;start<stop;start++){
          const [date,pid,a,b,rank,...top]=rows[start],p=byId.get(pid);
          const day=String(date).replace(/(....)(..)(..)/,"$1-$2-$3");
          const details=element("details"),line=element("summary");
          line.append(element("span",(p?.name||data.names[pid]||"Player #"+pid)+" · "+label(a)+" → "+label(b)),element("strong","#"+rank));
          details.append(line,element("p",day+" · Top five in model order · "+top.map(label).join(" / ")));
          if(isSummer){
            const before=new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
            const rates=data.dates[before.replaceAll("-","")];
            for(const c of [a,b]){
              const r=rates[clubs.indexOf(c)];
              const info=element("div",null,"fanRow");
              info.append(teamLink(c),element("strong",r[0]+"–"+r[1]+" · "+shareLabel(r[which==="archive"?3:2])));
              details.append(info);
            }
            details.append(element("small","Playoff chance on "+before+" · "+source.selectedOptions[0].textContent));
          }
          if(p?.discoverable)details.append(personLink(p));
          history.append(details);
        }
        if(stop<rows.length){
          const next=button("Show more trades",()=>{next.remove();more();});history.append(next);
        }
      }
      more();
    }
    lookup.oninput=side.onchange=draw;draw();
  }
  function dates(){
    const summer=period.value==="summer",last=summer?2026:2025;
    source.parentElement.hidden=!summer;
    options(year,[["2","All years"],["0","Earlier years"],...Array.from({length:last-2021},(_,i)=>[String(last-i-2019),summer?String(last-i):winter(last-i)])],"2");
    renderReplay();
  }
  period.onchange=dates;year.onchange=source.onchange=renderReplay;dates();
}
