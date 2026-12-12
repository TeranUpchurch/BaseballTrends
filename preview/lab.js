"use strict";

const PlayerLab=(()=>{
  const sig=x=>(x>0?"+":"")+x.toFixed(2);
  const clubs=()=>Object.keys(orgs).map(Number).sort((a,b)=>a-b);
  const note=s=>element("p",s,"officeNote");
  const group=()=>element("div",null,"fanGrid studyGrid");
  const names=[["Walk rate","Strikeout avoidance","Isolated power","On-base percentage","Hard-hit rate","Peak exit velocity","Expected wOBA"],
    ["Walk prevention","Strikeout rate","Home run prevention","K minus BB rate","Fastball velocity","Whiff rate","Chase induced"]];
  const selected={};
  let showOnly=1,skill=-1,growthOrg=0,order="xhr",sector=-1,angle=-1,parkOrg=0;
  const key=()=>location.hash.split("/")[1];
  function supports(p,mode){
    if(!p||!snapshot.lab||p.international)return false;
    if(mode==="parks")return p.role==="Hitter"&&!!snapshot.lab.parks.batters[p.id];
    const data=snapshot.lab.development.profiles[p.id];
    return !!data&&data[0]===Number(p.role!=="Hitter");
  }
  function open(p,mode,club=0){
    if(mode==="parks"){parkOrg=Number(club);angle=sector=-1;}
    else{growthOrg=Number(club);skill=-1;}
    byType=false;carry=p;selected[mode]=p;navigate(mode,false,true,String(p.id));
  }
  function control(label,el){
    const wrap=element("label",label);wrap.append(el);return wrap;
  }
  function linkButtons(p,box,club=0){
    for(const [mode,title] of [["growth","Development fits"],["parks","Ballpark fit"]]){
      if(supports(p,mode))box.append(button(title+(club?" · "+clubCodes[club][0]:""),()=>open(p,mode,club),"seeMetrics"));
    }
  }
  function draw(ui){
    const {box,card,row,select,redraw}=ui;
    if(!snapshot.lab){box.append(card("Research data unavailable for this season."));return;}
    if(view==="deadline"){deadline(ui);return;}
    if(view==="growth"){
      const tabs=element("div",null,"fanBar studyTabs");
      for(const [label,type] of [["Specific player",false],["By player type",true]]){
        const el=button(label,()=>{byType=type;growthOrg=0;redraw();});
        el.setAttribute("aria-pressed",String(byType===type));tabs.append(el);
      }
      box.append(tabs);
      if(byType){compareTypes(ui);return;}
    }
    const pool=snapshot.players.filter(p=>p.discoverable&&supports(p,view));
    const p=pool.find(q=>q.id===Number(key()))||selected[view]||pool.find(q=>q===carry)||pool.sort((a,b)=>b.sample-a.sample)[0];
    if(!p)return;
    selected[view]=p;
    const bar=element("div",null,"fanBar labControls"),search=element("input"),results=element("div",null,"fanHits");
    search.type="search";search.placeholder="Search "+pool.length.toLocaleString()+" eligible players";search.autocomplete="off";
    search.oninput=()=>{
      results.replaceChildren();
      const text=clean(search.value.trim());if(!text)return;
      for(const q of pool.filter(q=>clean(q.name).includes(text)).slice(0,8)){
        results.append(button(q.name+" · "+q.level+" · "+q.role,()=>open(q,view)));
      }
      if(!results.childElementCount)results.append(note(view==="parks"?"No match with 30 mapped MLB balls in play in 2026.":"No match with 100 PA or BF on a single team in 2026."));
    };
    search.onkeydown=e=>{if(e.key==="Enter")results.querySelector("button")?.click();if(e.key==="Escape")results.replaceChildren();};
    bar.append(control("Find a player",search));
    const header=element("div",null,"labPlayer");
    header.append(ui.identity(p),ui.save(p));
    if(view==="growth"&&supports(p,"parks"))header.append(button("Ballpark fit",()=>open(p,"parks")));
    if(view==="parks"&&supports(p,"growth"))header.append(button("Development fits",()=>open(p,"growth")));
    box.append(header,bar,results);
    if(view==="growth")growth(ui,p,bar);else parks(ui,p,bar);
  }
  function ranking(list,c,i,current,text,caption,action){
    const item=button("",()=>{
      const offset=list.scrollTop;
      action();
      const next=document.querySelector(".labList");
      next.scrollTop=offset;
      next.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      if(matchMedia("(max-width:800px)").matches){
        document.querySelector(view==="parks"?".studyGrid .fanCard:first-child":".studyGrid .fanCard:last-child")?.scrollIntoView({block:"start"});
      }
    },"labRank");
    item.setAttribute("aria-pressed",String(c===current));
    const name=element("span",orgs[c]);if(caption)name.append(element("small",caption));
    item.append(element("small",String(i+1).padStart(2,"0")),clubMark(c),name,element("strong",text));
    list.append(item);
  }
  let byType=false,kind=1,level=3,range=0,tool=1;
  function compareTypes({box,card,select,redraw}){
    const bar=element("div",null,"fanBar labControls"),board=card("Development by player type"),right=card("Evidence by club"),grid=group();
    const pick=(name,opts,value,set)=>bar.append(control(name,select(name,opts,value,v=>{set(+v);growthOrg=0;redraw();})));
    pick("Player type",[[1,"Pitchers"],[0,"Hitters"]],kind,v=>kind=v);
    pick("Starting level",[[3,"All levels"],[0,"MLB"],[1,"AA / AAA"],[2,"Lower minors"]],level,v=>level=v);
    if(level===1||level===2)tool=Math.min(3,tool);
    pick("Skill",names[kind].slice(0,level===1||level===2?4:7).map((n,k)=>[k,n]),tool,v=>tool=v);
    pick("Starting percentile",[[3,"Any"],[0,"Below 35"],[1,"35 to 64"],[2,"65 and up"]],range,v=>range=v);
    pick("History",[[1,"New arrivals"],[0,"All players"]],showOnly,v=>showOnly=v);
    const rows=clubs().map(c=>({c,r:snapshot.lab.development.groups[[kind,level,tool,range,showOnly,c].join("-")]}))
      .filter(x=>x.r).sort((a,b)=>b.r[1]-a.r[1]);
    const list=element("div",null,"labList");
    board.append(note(rows.length+" clubs with at least four matched transitions · percentile points above expected progress"),list);
    const current=rows.find(x=>x.c===growthOrg)||rows[0];
    if(!current){
      box.append(bar,board,note("No qualifying clubs. Widen the starting range or try All players."));return;
    }
    rows.forEach(({c,r},i)=>ranking(list,c,i,current.c,sig(r[1]),r[0]+" transitions",()=>{growthOrg=c;redraw();}));
    const [n,edge,raw,se]=current.r;
    right.append(teamLink(current.c),element("h2",names[kind][tool]+" · "+sig(edge)+" pts"),
      note(n+" qualifying transitions. Before adjusting for sample size, the group finished "+sig(raw)+" percentile points relative to similar players. Approximate standard error "+se.toFixed(1)+" points."),
      note("We pull each estimate toward zero with 75 neutral observations. "+(Math.abs(raw)<2*se?"The observed difference is small relative to uncertainty.":"Selection and unmeasured differences can explain even a large gap.")),
      note("2021–26 · Players who stayed at their level or advanced and qualified again. Tracking skills cover MLB only. These comparisons cannot isolate coaching effects."));
    grid.append(board,right);box.append(bar,grid);
  }
  function growth({box,card,select,redraw},p,bar){
    const {profiles,groups}=snapshot.lab.development;
    const [pitch,tier,...start]=profiles[p.id],labels=names[pitch];
    if(start[skill]==null)skill=-1;
    const reset=()=>{growthOrg=0;redraw();};
    bar.append(control("History",select("History",[[1,"New arrivals"],[0,"All players"]],showOnly,v=>{showOnly=+v;reset();})),
      control("Development goal",select("Development goal",[[-1,"Prioritize weaknesses"],...labels.flatMap((n,k)=>start[k]!=null?[[k,n]]:[])],skill,v=>{skill=+v;reset();})));
    const board=card("Development fits"),right=card(),grid=group();
    const list=element("div",null,"labList");
    board.append(note("Estimated edge vs comparable progress · percentile points"),list);
    const rows=[];
    for(const c of clubs()){
      const parts=[];
      for(const [k,v] of start.entries()){
        if(v==null)continue;
        const band=v<35?0:v<65?1:2;
        const cells=[[tier,band],[tier,3],[3,band],[3,3]].map(([t,b])=>groups[[pitch,t,k,b,showOnly,c].join("-")]);
        if(!cells[3])continue;
        const value=cells.reduce((s,r,j)=>s+(r?.[1]||0)*[.15,.2,.25,.4][j],0);
        parts.push({k,value,n:cells[3][0],close:cells[0]?.[0]||0,raw:cells[3][2],noise:cells[3][3],w:1+(100-v)/50});
      }
      const used=parts.filter(r=>skill<0||r.k===skill);
      if(!used.length)continue;
      const score=used.reduce((s,r)=>s+r.w*r.value,0)/used.reduce((s,r)=>s+r.w,0);
      rows.push({c,parts:parts.sort((a,b)=>b.value-a.value),score});
    }
    rows.sort((a,b)=>b.score-a.score);
    const chosen=rows.find(r=>r.c===growthOrg)||rows[0];
    if(!chosen){
      board.append(note("Not enough matched history. Try All players or another goal."));
      box.append(board);return;
    }
    rows.forEach(({c,parts,score},i)=>ranking(list,c,i,chosen.c,sig(score),
      skill<0?parts.length+" measured skills":parts.find(r=>r.k===skill).n+" transitions",()=>{growthOrg=c;redraw();}));
    right.append(teamLink(chosen.c),element("h2",sig(chosen.score)+" pts · "+(skill<0?"weighted edge":labels[skill])));
    const best=chosen.parts[0];
    right.append(note(best.value>0?"Strongest positive signal · "+labels[best.k]+", "+sig(best.value)+" pts.":"No measured skill shows a positive edge in this comparison."));
    for(const r of chosen.parts){
      const detail=element("details",null,"labSkill"),summary=element("summary",labels[r.k]);
      summary.append(element("strong",sig(r.value)));
      detail.append(summary);
      const line=element("div",null,"studyRail"),fill=element("i");
      const w=Math.min(49,Math.abs(r.value)*10);
      fill.style.left=(r.value<0?50-w:50)+"%";fill.style.width=w+"%";line.append(fill);
      detail.append(line,note("Starting percentile "+start[r.k].toFixed(1)+" · "+r.n+" club observations across levels. "+(r.close?r.close+" in the same tier and starting range.":"Fewer than four in the closest group.")),
        note("Unadjusted for sample size, this club averaged "+sig(r.raw)+" points vs expected progress (standard error "+r.noise.toFixed(1)+"). Small samples are pulled toward zero."));
      detail.open=r.k===(skill<0?best.k:skill);right.append(detail);
    }
    grid.append(board,right);box.append(grid);
    box.append(note("2021–26 · Higher is better for each skill. The model compares next-season percentile change to similar players by age, role, level, workload and starting skill. Missing narrow samples contribute zero. The automatic mix weights weaker skills more heavily. Players without a qualifying follow-up are excluded. Team effects were small in testing and do not establish causation."));
  }
  const directions=["Left line","Left gap","Center","Right gap","Right line"];
  const la=["Below 0°","0–9°","10–19°","20–29°","30–39°","40°+"];
  function parks({box,card,select,redraw},p,bar){
    const {layout,batters}=snapshot.lab.parks;
    const [hr,delta,balls]=batters[p.id],clubsById=clubs();
    const filtered=sector>=0||angle>=0;
    const mode=hr&&!filtered?order:"bases";
    const include=(s,a)=>(sector<0||s===sector)&&(angle<0||a===angle);
    const visible=balls.filter(([d,r,v,a])=>include(Math.min(4,Math.floor((d+45)/18)),Math.max(0,Math.min(5,Math.floor(a/10)+1))));
    const effects=delta.map(parts=>parts.reduce((sum,v,j)=>sum+(include(Math.floor(j/6),j%6)?v:0),0)/10/balls.length);
    const top=()=>{parkOrg=0;redraw();};
    const update=()=>{parkOrg=c;redraw();};
    bar.append(control("Rank parks by",select("Rank parks by",hr&&!filtered?[["xhr","Adjusted home runs"],["bases","Contact effect"]]:[["bases","Contact effect"]],mode,v=>{order=v;top();})));
    const rows=clubsById.map((c,i)=>({c,xhr:hr?.[i],bases:effects[i]})).sort((a,b)=>b[mode]-a[mode]||b.bases-a.bases);
    const selected=rows.find(r=>r.c===parkOrg)||rows[0],c=selected.c,wall=layout[c];
    const grid=group(),board=card("All 30 parks"),list=element("div",null,"labList"),panel=card();
    board.append(note(mode==="xhr"?"Statcast replay · same season of contact at each park":"Estimated total bases vs average per 100 balls in play"),list);
    rows.forEach((r,i)=>ranking(list,r.c,i,c,mode==="xhr"?r.xhr+" HR":sig(r.bases),
      mode==="xhr"?sig(r.bases)+" TB / 100":hr?r.xhr+" adjusted HR":"",()=>{parkOrg=r.c;redraw();}));
    const filters=element("div",null,"fanBar"),plot=element("canvas"),readout=element("p",null,"officeNote");
    plot.width=1040;plot.height=740;plot.className="sprayField";plot.setAttribute("role","img");
    const draw=()=>{
      const ctx=plot.getContext("2d"),tau=2*Math.PI;
      ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,520,370);
      const xy=(a,r)=>[260+Math.sin(a*Math.PI/180)*r*.72,338-Math.cos(a*Math.PI/180)*r*.72];
      const verts=wall.slice(0,5).map((r,i)=>xy(-45+i*22.5,r));
      ctx.beginPath();ctx.moveTo(260,338);verts.forEach(pt=>ctx.lineTo(...pt));ctx.closePath();
      ctx.fillStyle="#54997725";ctx.fill();ctx.strokeStyle="#8199a8";ctx.stroke();
      for(let i=0;i<4;i++){
        ctx.beginPath();ctx.moveTo(...verts[i]);ctx.lineTo(...verts[i+1]);ctx.strokeStyle="#6081ae";
        ctx.lineWidth=1.5+(wall[i+6]+wall[i+7])/12;ctx.stroke();
      }
      ctx.lineWidth=1;ctx.strokeStyle="#8b9da7";ctx.beginPath();
      for(const [a,r] of [[-45,90],[0,127],[45,90],[0,0],[-45,90]])ctx.lineTo(...xy(a,r));
      ctx.stroke();
      for(const [d,r,v,a,result] of visible){
        ctx.beginPath();ctx.arc(...xy(d,Math.min(455,r)),result===4?3.8:2.5,0,tau);
        ctx.fillStyle=result===4?"#ed8438":result?"#488ee4":"#8995a887";ctx.fill();
      }
      ctx.font="600 15px system-ui";ctx.fillStyle=getComputedStyle(panel).color;ctx.textAlign="center";
      verts.forEach(([x,y],i)=>ctx.fillText(Math.round(wall[i])+"′",Math.max(25,Math.min(495,x)),y-14));
      const n=visible.length;
      readout.textContent=n? n+" of "+balls.length+" mapped · "+(visible.reduce((s,v)=>s+v[2],0)/n).toFixed(1)+" mph · "+(visible.reduce((s,v)=>s+v[3],0)/n).toFixed(1)+"° average · "+visible.filter(v=>v[4]===4).length+" actual HR":"No contacts in this selection.";
      plot.setAttribute("aria-label","Spray chart for "+p.name+" at "+orgs[c]+". "+readout.textContent);
    };
    filters.append(control("Direction",select("Direction",[[-1,"All fields"],...directions.map((n,i)=>[i,n])],sector,v=>{sector=+v;update();})),
      control("Launch angle",select("Launch angle",[[-1,"All angles"],...la.map((n,i)=>[i,n])],angle,v=>{angle=+v;update();})));
    if(filtered)filters.append(button("Clear filters",()=>{angle=sector=-1;update();}));
    const part=delta[clubsById.indexOf(c)];
    const contribution=s=>part.slice(s*6,s*6+6).reduce((sum,v,j)=>sum+(include(s,j)?v:0),0)/10/balls.length;
    if(filtered)board.prepend(note("Ranked by the selected contact’s contribution per 100 season balls. Full-season HR stay fixed."));
    panel.append(teamLink(c),element("h2",(hr?selected.xhr+(filtered?" season HR replay · ":" adjusted HR · "):"")+sig(selected.bases)+" TB / 100"),
      filters,plot,readout,note("Orange · home run   /   Blue · other hit   /   Gray · no hit. Points show original field locations. Signed values below show each direction’s contribution in total bases per 100 season balls."));
    const table=element("div",null,"wallData");
    directions.forEach((d,i)=>{const cell=element("span",d);cell.append(element("strong",Math.round(wall[i])+" ft"),element("small",wall[i+6].toFixed(1)+" ft high"),element("strong",sector<0||sector===i?sig(contribution(i)):"—"));table.append(cell);});
    panel.append(table,note("Deepest point "+Math.round(wall[5])+" ft · Highest wall "+Math.round(wall[11])+" ft. Outline interpolates five fence measurements."));
    if(!visible.length){
      list.replaceChildren(note("No matching contact to rank. Clear filters or widen the selection."));
    }else if(visible.length<20)readout.title="Small sample";
    grid.append(panel,board);
    box.append(grid,note("2026 MLB · Statcast adjusted HR uses trajectory, walls and environment for the full season. Contact effect estimates extra total bases relative to the 30-park average from other hitters with similar exit speed, spray and launch angles. It includes park and opponent effects. The two measures overlap and should not be added."));
    draw();
    if(document.fonts)document.fonts.ready.then(draw);
    if(visible.length>0&&visible.length<20)readout.after(note("Fewer than 20 balls in this slice. Treat differences cautiously."));
    const current=list.querySelector('[aria-pressed="true"]');
    if(current)list.scrollTop=Math.max(0,current.offsetTop-list.offsetTop-list.clientHeight/2);
  }
  let scenario=false,odds=null,deadlineFilter="",onlyTraded=false,lastClub=null;
  function deadline({box,team,select,redraw,card,row,identity,save}){
    const {teams,players:choices,weights}=snapshot.lab.deadline;
    const org=Number(team),[wins,losses,original]=teams[org];
    if(lastClub!==org){odds=null;deadlineFilter="";lastClub=org;}
    const bar=element("div",null,"fanBar");
    bar.append(control("Scenario",select("Scenario",[[0,"2026 deadline replay"],[1,"Current roster what-if"]],Number(scenario),v=>{
      scenario=!!+v;odds=null;onlyTraded=false;deadlineFilter="";redraw();
    })));
    if(!scenario)bar.append(control("Results",select("Results",[[0,"All candidates"],[1,"Traded players"]],Number(onlyTraded),v=>{onlyTraded=!!+v;redraw();})));
    const range=element("input"),value=element("strong"),list=card("Trade candidates");
    range.type="range";range.min=0;range.max=100;range.value=Math.round((odds??(scenario ? .5:original))*100);
    range.setAttribute("aria-label","Playoff chance");
    const reset=button("Reset",()=>{odds=null;redraw();});
    const gauge=card(scenario?"Set a hypothetical July outlook":"July 1, 2026 · "+wins+"–"+losses);
    const slide=element("div",null,"fanBar");
    slide.append(range,value,reset);
    gauge.append(slide,note(scenario?"Uses half of 2026 workload as a pace estimate, current organization and assumed active status. No future standings are available.":"5,000 simulations from July 1 standings with win rates regressed toward .500. Adjust the odds to explore how playoff pressure affects the screen. The actual trades occurred July 2–August 3."));
    const names=new Map(snapshot.players.map(p=>[p.id,p]));
    const inputs=[];
    if(scenario){
      const seen=new Set();
      for(const p of snapshot.players){
        if(!p.activeRoster||p.org!==org||p.level!=="MLB"||!p.stats||seen.has(p.id)||p.performanceYear!==2026||!p.ranks)continue;
        seen.add(p.id);
        const hitter=p.role==="Hitter",s=p.stats,n=p.sample;
        const raw=hitter?((s.hits||0)+(s.doubles||0)+2*(s.triples||0)+3*(s.homeRuns||0)+(s.baseOnBalls||0))/n:
          ((s.strikeOuts||0)-(s.baseOnBalls||0))/n;
        const q=Math.max(-2,Math.min(2,(raw-(hitter ? .5:.14))/.12))*n/(n+160);
        inputs.push([p,[1,Number(!hitter),Number(p.role==="Starter"),1,0,Math.min(2,n/500),q,0,.5,0,0],false]);
      }
    }else{
      for(const [id,a] of Object.entries(choices)){
        if(a[0]===org)inputs.push([names.get(+id),a.slice(1,-1),!!a.at(-1)]);
      }
    }
    function render(){
      const probability=odds??(scenario ? .5:original);
      value.textContent=Math.round(probability*100)+"% playoff chance";
      const results=inputs.map(([p,x,moved])=>{
        x[7]=probability;x[9]=probability*x[5];x[10]=probability*x[6];
        const total=x.reduce((s,n,i)=>s+n*weights[i],0);
        return {p,moved,total,impact:(probability-.5)*(weights[7]+weights[9]*x[5]+weights[10]*x[6])};
      }).sort((a,b)=>b.total-a.total);
      list.replaceChildren(element("h2","Trade candidates"),note(results.length+" profiles"+(scenario?"":" · "+results.filter(r=>r.moved).length+" moved")+" · Higher ranks indicate greater relative trade tendency."));
      results.forEach(({p,moved,impact},i)=>{
        if(!p||onlyTraded&&!moved||!clean(p.name).includes(clean(deadlineFilter)))return;
        const label=element("div");
        label.append(p.discoverable?personLink(p):element("strong",p.name),element("small",(scenario?"Scenario":moved?"Traded":"No qualifying trade")+" · "+(Math.abs(impact)<.01?"Neutral":impact>0?"Higher":"Lower")+" vs 50% playoff odds"));
        list.append(row(element("strong","#"+(i+1)),label,...(p.discoverable?[save(p)]:[])));
      });
      if(list.childElementCount===2)list.append(note("No matching profiles."));
    }
    const filter=element("input");filter.type="search";filter.placeholder="Search players";filter.value=deadlineFilter;
    filter.oninput=()=>{deadlineFilter=filter.value;render();};
    range.oninput=()=>{odds=Number(range.value)/100;render();};
    bar.append(control("Filter",filter));render();
    const grid=group();
    gauge.append(element("h2","Five deadline replays"),note("2022–26 · Adding standings and playoff interactions raised average AUC from 0.579 to 0.610. The top 100 each year contained 93 of 449 traded players overall vs 36 without club context. This ranks potential departures, not destinations."),
      note("Replay uses the July 1 roster and performance through June 30. Injured players appear where listed. Profiles missing from today's directory are counted but omitted from the list."));
    grid.append(gauge,list);box.append(bar,grid);
  }
  return {draw,open,linkButtons,supports};
})();
