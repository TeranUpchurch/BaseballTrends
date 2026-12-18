"use strict";

const PlayerLab=(()=>{
  const sig=x=>(x>0?"+":"")+x.toFixed(2);
  const clubs=()=>Object.keys(orgs).map(Number).sort((a,b)=>a-b);
  const note=s=>element("p",s,"officeNote");
  const group=()=>element("div",null,"fanGrid studyGrid");
  const names=[["Walk rate","Strikeout avoidance","Isolated power","On-base percentage","Hard-hit rate","Peak exit velocity","Expected wOBA"],
    ["Walk prevention","Strikeout rate","Home run prevention","K minus BB rate","Fastball velocity","Whiff rate","Chase induced"]];
  const selected={};
  // Persist explicit club and sort choices in this tab only. No player IDs or queries.
  const storageKey="bt.studies.v1";
  let prefs;
  try{prefs=JSON.parse(sessionStorage.getItem(storageKey));}catch{}
  const clubChoice=id=>Number.isInteger(id)&&Object.hasOwn(window.currentFit?.orgs||{},id)?id:0;
  const choice=(value,options)=>options.includes(value)?value:options[0];
  let growthOrg=clubChoice(prefs?.growthOrg),parkOrg=clubChoice(prefs?.parkOrg);
  let targetClub=clubChoice(prefs?.targetClub),mechClub=clubChoice(prefs?.mechClub);
  let order=choice(prefs?.order,["xhr","bases","doubles"]);
  let ordering=choice(prefs?.ordering,["high","low","sample"]);
  let sortMode=choice(prefs?.sortMode,["up","down","repeat","stable","count"]);
  let markers=choice(prefs?.markers,["home","both","off"]),positioned=prefs?.positioned!==false;
  let showOnly=1,skill=-1,sector=-1,angle=-1,sprayLevel="MLB";
  // The current study follows a search. Browser history restores that entry's view.
  function restorePark(saved){
    if(!saved)return;
    parkOrg=clubChoice(saved.parkOrg);
    order=choice(saved.order,["xhr","bases","doubles"]);
    markers=choice(saved.markers,["home","both","off"]);
    positioned=saved.positioned!==false;
    sector=choice(saved.sector,[-1,0,1,2,3,4]);
    angle=choice(saved.angle,[-1,0,1,2,3,4,5]);
    sprayLevel=snapshot.lab?.minorParks?choice(saved.sprayLevel,["MLB","MiLB","Both"]):"MLB";
  }
  function rememberStudies(){
    const value=JSON.stringify({growthOrg,parkOrg,targetClub,mechClub,order,ordering,sortMode,markers,positioned});
    try{
      if(sessionStorage.getItem(storageKey)!==value)sessionStorage.setItem(storageKey,value);
    }catch{} // In-memory choices still work with storage disabled.
  }
  const contactAt=(id,level)=>!!((level!=="MiLB"&&snapshot.lab.parks.batters[id])||
    (level!=="MLB"&&snapshot.lab.minorParks?.batters[id]));
  const key=()=>location.hash.split("/")[1];
  function supports(p,mode){
    if(!p||!snapshot.lab||p.international)return false;
    if(mode==="transform")return p.role!=="Hitter"&&!!snapshot.lab.transform?.profiles[p.id];
    if(mode==="parks")return p.role==="Hitter"&&contactAt(p.id,"Both");
    const data=snapshot.lab.development.profiles[p.id];
    return !!data&&data[0]===Number(p.role!=="Hitter");
  }
  function open(p,mode,club=0){
    // A destination supplied by a trade or profile takes priority over a prior choice.
    if(mode==="transform"){
      if(club)targetClub=Number(club);
    }else if(mode==="parks"){
      if(club)parkOrg=Number(club);
    }else{
      if(club)growthOrg=Number(club);
      if(selected.growth&&((selected.growth.role==="Hitter")!==(p.role==="Hitter")))skill=-1;
    }
    byType=false;carry=p;selected[mode]=p;navigate(mode,false,true,String(p.id));
  }
  function control(label,el){
    const wrap=element("label",label);wrap.append(el);return wrap;
  }
  function linkButtons(p,box,club=0,fitClub=0){
    for(const [mode,title] of [["transform","Pitcher projections"],["growth","Development fits"],["parks","Ballpark fit"]]){
      const target=club||(mode==="transform"?fitClub:0);
      if(supports(p,mode))box.append(button(title+(target?" · "+clubCodes[target][0]:""),()=>open(p,mode,target),"seeMetrics"));
    }
  }
  const pending=new Map();
  function loadStudy(mode,stub,box,redraw,id){
    const asset=id?stub.assets[id%stub.assets.length]:stub.asset;
    const study={parks:"spray charts",minorParks:"spray charts",transform:"pitcher projections",
      mechanics:"pitch and swing changes",deadline:"deadline scenarios"};
    const status=note("Loading "+study[mode]+"…");
    status.setAttribute("role","status");
    box.append(status);
    if(!pending.has(asset)){
      const request=readAsset(asset).then(table=>{
        if(id){
          if(!Array.isArray(table?.batters?.[id]))throw Error("Missing tracked contact");
          Object.assign(stub.batters,table.batters);
          return;
        }
        const required={parks:["layout","batters"],transform:["profiles","quality"],
          mechanics:["profiles","groups","examples"],deadline:["players","teams","weights"]};
        if(required[mode].some(k=>!table?.[k]))throw Error("Incomplete study");
        const key=mode==="parks"?"batters":"profiles";
        if(stub[key]&&!Object.keys(stub[key]).every(id=>Object.hasOwn(table[key],id)))throw Error("Missing profiles");
        snapshot.lab[mode]=table;
      }).finally(()=>pending.delete(asset));
      pending.set(asset,request);
    }
    const active=()=>view===(mode==="minorParks"?"parks":mode)&&status.isConnected;
    pending.get(asset).then(()=>{if(active())redraw();},()=>{
      if(!active())return;
      status.textContent="This study couldn’t load. ";
      status.append(button("Retry",redraw));
    });
  }
  function draw(ui){
    rememberStudies();
    const {box,card,row,select,redraw}=ui;
    if(!snapshot.lab){box.append(card("Research data unavailable for this season."));return;}
    if(snapshot.lab[view]?.asset)return loadStudy(view,snapshot.lab[view],box,redraw);
    if(view==="parks"){
      const id=Number(key());
      if(id&&contactAt(id,"Both")&&!contactAt(id,sprayLevel))
        sprayLevel=contactAt(id,"MLB")?"MLB":"MiLB";
    }
    if(view==="mechanics"){mechanics(ui);return;}
    if(view==="deadline"){deadline(ui);return;}
    if(view==="growth"){
      if(key()?.startsWith("club-")){
        const match=/^club-(\d+)(?:-([01])-([0-3])-([0-6])-([0-3])-([01]))?$/.exec(key());
        if(!match||!Object.hasOwn(orgs,match[1])){
          box.append(card("Unknown organization or development filters."),button("Browse development fits",()=>navigate("growth")));
          return;
        }
        byType=true;growthOrg=Number(match[1]);rememberStudies();
        [kind,level,tool,range,showOnly]=match[2]?match.slice(2).map(Number):[1,3,1,3,1];
      }else if(key())byType=false;
      const tabs=element("div",null,"fanBar studyTabs");
      for(const [label,type] of [["Specific player",false],["By player type",true]]){
        const el=button(label,()=>{
          if(byType===type)return;
          byType=type;
          history.replaceState(history.state,"","#growth");
          redraw();
        });
        el.setAttribute("aria-pressed",String(byType===type));tabs.append(el);
      }
      if(snapshot.lab.mechanics)tabs.append(button("Pitch & swing changes",()=>navigate("mechanics")));
      box.append(tabs);
      if(byType){compareTypes(ui);return;}
    }
    const available=snapshot.players.filter(p=>p.discoverable&&supports(p,view));
    const pool=view==="parks"?available.filter(q=>contactAt(q.id,sprayLevel)):available;
    if(view!=="transform"&&key()&&!pool.some(q=>q.id===Number(key()))){
      box.append(card("No eligible measurements for this player."),button("Browse eligible players",()=>navigate(view)));
      return;
    }
    if(view==="transform"&&key()&&!pool.some(q=>q.id===Number(key()))){
      box.append(card("No projection for this profile."),button("Browse eligible pitchers",()=>navigate("transform")));return;
    }
    const p=pool.find(q=>q.id===Number(key()))||pool.find(q=>q===selected[view])||pool.find(q=>q===carry)||pool.sort((a,b)=>b.sample-a.sample)[0];
    if(!p){box.append(card("No eligible players in this snapshot."));return;}
    const minor=snapshot.lab.minorParks;
    if(view==="parks"&&sprayLevel!=="MLB"&&minor?.batters[p.id]===1)
      return loadStudy("minorParks",minor,box,redraw,p.id);
    selected[view]=p;
    const bar=element("div",null,"fanBar labControls"),search=element("input"),results=element("div",null,"fanHits");
    search.type="search";search.placeholder="Search "+pool.length.toLocaleString()+" eligible players";search.autocomplete="off";
    search.oninput=()=>{
      results.replaceChildren();
      const text=clean(search.value.trim());if(!text)return;
      for(const q of pool.filter(q=>searchableName(q).includes(text)).slice(0,8)){
        results.append(button(q.name+" · "+q.level+" · "+q.role,()=>open(q,view)));
      }
      if(!results.childElementCount)results.append(note(view==="transform"?"Requires a single-team 2026 MLB line, 100 batters faced and measured pitch data.":view==="parks"?"No match here. Try Both. Each source needs 30 mapped balls in 2026.":"No match with 100 PA or BF on a single team in 2026."));
    };
    search.onkeydown=e=>{if(e.key==="Enter")results.querySelector("button")?.click();if(e.key==="Escape")results.replaceChildren();};
    if(view==="parks"&&snapshot.lab.minorParks){
      bar.append(control("Contact source",select("Contact source",[["MLB","MLB"],["MiLB","MiLB"],["Both","Both"]],sprayLevel,v=>{
        sprayLevel=v;
        if(contactAt(p.id,v)){redraw();return;}
        const next=available.filter(q=>contactAt(q.id,v)).sort((a,b)=>b.sample-a.sample)[0];
        if(next)open(next,"parks",parkOrg);
        else {sprayLevel="Both";redraw();}
      })));
    }
    bar.append(control("Find a player",search));
    const header=element("div",null,"labPlayer");
    header.append(ui.identity(p),ui.save(p));
    if(view==="growth"&&supports(p,"transform"))header.append(button("Pitcher projections",()=>open(p,"transform",growthOrg)));
    if(view==="growth"&&supports(p,"parks"))header.append(button("Ballpark fit",()=>open(p,"parks")));
    if(["parks","transform"].includes(view)&&supports(p,"growth"))header.append(button("Development fits",()=>open(p,"growth")));
    if(view==="growth"&&snapshot.lab.mechanics?.profiles[p.id]){
      header.append(button(p.role==="Hitter"?"Swing mechanics":"Pitch changes",()=>{
        metric=+Object.keys(snapshot.lab.mechanics.profiles[p.id])[0];
        family=metric>=27?6:metric>=20?5:Math.floor(metric/4);
        mechClub=growthOrg;navigate("mechanics");
      }));
    }
    box.append(header,bar,results);
    if(view==="transform")transform(ui,p,bar);else if(view==="growth")growth(ui,p,bar);else parks(ui,p,bar);
  }
  function ranking(list,c,i,current,text,caption,action){
    const item=button("",()=>{
      const offset=list.scrollTop;
      action();
      const next=document.querySelector(".labList");
      next.scrollTop=offset;
      next.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      if(matchMedia("(max-width:800px)").matches){
        const detail=document.querySelector(view==="parks"?".studyGrid .fanCard:first-child":".studyGrid .fanCard:last-child");
        if(detail){
          const back=button("Back to rankings",()=>{
            const current=document.querySelector(".labRank[aria-pressed=true]");
            current?.focus({preventScroll:true});current?.scrollIntoView({block:"center"});
          },"backRanking");
          detail.prepend(back);back.focus({preventScroll:true});detail.scrollIntoView({block:"start"});
        }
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
    const pinned=key()?.startsWith("club-");
    function update(){
      if((level===1||level===2)&&tool>3)tool=3;
      if(pinned)history.replaceState(history.state,"","#growth/club-"+[growthOrg,kind,level,tool,range,showOnly].join("-"));
      redraw();
    }
    const pick=(name,opts,value,set)=>bar.append(control(name,select(name,opts,value,v=>{
      set(+v);
      update();
      box.querySelector('[aria-label="'+name+'"]')?.focus({preventScroll:true});
    })));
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
    const current=rows.find(x=>x.c===growthOrg)||(pinned?null:rows[0]);
    rows.forEach(({c,r},i)=>ranking(list,c,i,current?.c,sig(r[1]),r[0]+" transitions",()=>{growthOrg=c;update();}));
    if(!current){
      if(!pinned){
        box.append(bar,board,note("No qualifying clubs. Widen the starting range or try All players."));return;
      }
      right.append(teamLink(growthOrg),element("h2","Too few matched transitions"),
        note("At least four are needed for this comparison. Widen the filters or choose another club."),
        button("All levels and players",()=>{level=3;range=3;showOnly=0;update();}));
      grid.append(board,right);box.append(bar,grid);return;
    }
    if(pinned)requestAnimationFrame(()=>{const selected=list.querySelector('[aria-pressed=true]');if(selected)list.scrollTop=selected.offsetTop-list.firstElementChild.offsetTop;});
    const [n,edge,raw,se]=current.r;
    right.append(teamLink(current.c),element("h2",names[kind][tool]+" · "+sig(edge)+" pts"),
      note(n+" qualifying transitions. Before adjusting for sample size, the group finished "+sig(raw)+" percentile points relative to similar players. Approximate standard error "+se.toFixed(1)+" points."),
      note("We pull each estimate toward zero with 75 neutral observations. "+(Math.abs(raw)<2*se?"The observed difference is small relative to uncertainty.":"Selection and unmeasured differences can explain even a large gap.")),
      note("2021–26 · Players who stayed at their level or advanced and qualified again. Tracking skills cover MLB only. These comparisons cannot isolate coaching effects."));
    grid.append(board,right);box.append(bar,grid);
  }
  function growthRows(p,arrivals,goal){
    const {profiles,groups}=snapshot.lab.development;
    const [pitch,tier,...start]=profiles[p.id];
    const rows=[];
    for(const c of clubs()){
      const parts=[];
      for(const [k,v] of start.entries()){
        if(v==null)continue;
        const band=v<35?0:v<65?1:2;
        const cells=[[tier,band],[tier,3],[3,band],[3,3]].map(([t,b])=>groups[[pitch,t,k,b,arrivals,c].join("-")]);
        if(!cells[3])continue;
        const value=cells.reduce((s,r,j)=>s+(r?.[1]||0)*[.15,.2,.25,.4][j],0);
        parts.push({k,value,n:cells[3][0],close:cells[0]?.[0]||0,raw:cells[3][2],noise:cells[3][3],w:1+(100-v)/50});
      }
      const used=parts.filter(r=>goal<0||r.k===goal);
      if(!used.length)continue;
      const score=used.reduce((s,r)=>s+r.w*r.value,0)/used.reduce((s,r)=>s+r.w,0);
      rows.push({c,parts:parts.sort((a,b)=>b.value-a.value),score});
    }
    rows.sort((a,b)=>b.score-a.score);
    return rows;
  }
  function developmentEdge(p,club){
    if(!supports(p,"growth"))return null;
    const row=growthRows(p,1,-1).find(r=>r.c===club);
    if(!row)return null;
    return {label:sig(row.score)+" pts",open:()=>{showOnly=1;open(p,"growth",club);}};
  }
  function growth({box,card,select,redraw},p,bar){
    const {profiles}=snapshot.lab.development;
    const [pitch,,...start]=profiles[p.id],labels=names[pitch];
    if(start[skill]==null)skill=-1;
    bar.append(control("History",select("History",[[1,"New arrivals"],[0,"All players"]],showOnly,v=>{showOnly=+v;redraw();})),
      control("Development goal",select("Development goal",[[-1,"Prioritize weaknesses"],...labels.flatMap((n,k)=>start[k]!=null?[[k,n]]:[])],skill,v=>{skill=+v;redraw();})));
    const board=card("Development fits"),right=card(),grid=group();
    const list=element("div",null,"labList");
    board.append(note("Estimated edge vs comparable progress · percentile points"),list);
    const rows=growthRows(p,showOnly,skill);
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
  let goal=0;
  function transform({box,card,select,redraw},p,bar){
    const {profiles,quality}=snapshot.lab.transform,profile=profiles[p.id],ids=clubs();
    const keys=Object.keys(profile).map(Number);
    if(!profile[goal])goal=keys[0];
    const metricName=k=>k===25?"Strikeout minus walk rate":k>=20?attributes[k-16]:families[Math.floor(k/4)]+" · "+attributes[k%4];
    const unit=k=>k>=20||k%4===3?"%":k%4===0?" mph":" in";
    const fmt=(k,x)=>x.toFixed(2)+unit(k);
    const signed=(k,x)=>sig(x)+(unit(k)==="%"?" pp":unit(k));
    const bounds=(k,x)=>{
      const r=quality[k][1],min=k===25?-100:k<20&&k%4===1?-Infinity:0;
      return [Math.max(min,x-r),Math.min(unit(k)==="%"?100:Infinity,x+r)];
    };
    const row=(k,i)=>{
      const values=profile[k],start=values[0],neutral=values[1],point=values[2+i],count=values[32+i];
      return {c:ids[i],i,start,neutral,point,count,edge:point-neutral};
    };
    const options=keys.map(k=>[k,metricName(k)]);
    bar.append(control("Project a metric",select("Project a metric",options,goal,v=>{goal=+v;redraw();})),
      control("Order clubs",select("Order clubs",[["high","Highest projection"],["low","Lowest projection"],["sample","Most arrivals"]],ordering,v=>{ordering=v;redraw();})));
    const metricPicker=bar.querySelector('[aria-label="Project a metric"]');
    const grouped=new Map();
    for(const opt of [...metricPicker.options]){
      const k=Number(opt.value),label=k===25?"Effectiveness":k>=20?"Pitch mix":families[Math.floor(k/4)];
      if(!grouped.has(label)){
        const section=element("optgroup");section.label=label;grouped.set(label,section);metricPicker.append(section);
      }
      grouped.get(label).append(opt);
    }
    metricPicker.value=String(goal);
    const rows=ids.map((_,i)=>row(goal,i)).sort((a,b)=>
      (ordering==="sample"?b.count-a.count:ordering==="high"?b.point-a.point:a.point-b.point)||b.count-a.count||orgs[a.c].localeCompare(orgs[b.c]));
    const current=rows.find(r=>r.c===targetClub)||rows[0];
    const {c,i,start,neutral,point,count,edge}=current;
    const [n,radius,flat,base,full,total,hits]=quality[goal];
    const grid=group(),board=card("All 30 organizations"),panel=card();
    const list=element("div",null,"labList");
    board.append(note("2027 arrival scenario · "+metricName(goal)+". Ties use sample size. Larger values may not improve performance."),list);
    rows.forEach((r,j)=>ranking(list,r.c,j,c,fmt(goal,r.point),r.count<3?"Limited history · "+r.count+" arrivals":r.count+" arrivals · "+signed(goal,r.edge)+" vs neutral",()=>{targetClub=r.c;redraw();}));
    const [lo,hi]=bounds(goal,point);
    panel.append(teamLink(c),element("h2",metricName(goal)),element("strong",fmt(goal,point),"projectionValue"),
      note(signed(goal,point-start)+" from 2026 · "+signed(goal,edge)+" vs neutral"));
    const line=element("div",null,"projectionLine");
    const left=Math.min(lo,start,neutral),span=Math.max(.001,Math.max(hi,start,neutral)-left);
    const mark=(name,value,title)=>{
      const node=element("span",null,name);node.style.left=(value-left)*100/span+"%";node.title=title;line.append(node);return node;
    };
    mark("interval",lo,"80% prediction range").style.width=(hi-lo)*100/span+"%";
    mark("lastYear",start,"2026 · "+fmt(goal,start));
    mark("estimate",point,"2027 · "+fmt(goal,point));
    panel.append(element("strong","80% prediction range · "+lo.toFixed(2)+" to "+fmt(goal,hi)),line,
      note("Tick · 2026 "+fmt(goal,start)+"   /   Dot · 2027 "+fmt(goal,point)+"   /   Neutral "+fmt(goal,neutral)));
    panel.append(note(count<3?"Fewer than three arrivals. No direct club adjustment. Pitch shares can still shift when the full mix is rescaled.":count+" qualifying arrivals at this club. Small samples are pulled toward the neutral model."));
    const audit=element("details",null,"fieldNote");
    audit.append(element("summary","Historical accuracy · "+n+" moves"),
      note("2023–26 mean absolute error · Repeat prior season "+flat.toFixed(2)+" · Neutral "+base.toFixed(2)+" · With club "+full.toFixed(2)+(unit(goal)==="%"?" percentage points":unit(goal))+"."),
      note("Using ranges calibrated only through 2025, "+hits+" of "+total+" actual 2026 outcomes fell inside the interval. Current ranges use all "+n+" earlier errors across clubs. Each metric is tested separately."));
    if(full>=base)panel.append(note("For this metric, including club history did not lower average error versus neutral. Treat club rankings as exploratory."));
    panel.append(audit,element("h3","Full projection"));
    const table=element("div",null,"projectionTable");
    const heading=element("div");for(const title of ["Metric","2026","2027","80% range"])heading.append(element("small",title));
    table.append(heading);
    for(const k of [25,...keys.filter(k=>k!==25)]){
      const v=row(k,i),[a,b]=bounds(k,v.point);
      const item=button("",()=>{goal=k;targetClub=c;redraw();document.querySelector(".projectionValue")?.scrollIntoView({block:"center"});});
      item.setAttribute("aria-pressed",String(k===goal));
      for(const text of [metricName(k)+" ("+unit(k).trim()+")",v.start.toFixed(1),v.point.toFixed(1),a.toFixed(1)+" – "+b.toFixed(1)])item.append(element("span",text));
      table.append(item);
    }
    panel.append(table);
    grid.append(board,panel);box.append(grid,note("Conditional on pitching a qualifying MLB season and retaining each pitch. The neutral forecast uses age, role, workload, prior skill and strikeout minus walk rate. Each club is modeled as a new destination, even the current club. Organizational differences are small relative to player uncertainty. These comparisons cannot establish coaching effects."));
    const active=list.querySelector('[aria-pressed="true"]');
    if(active)list.scrollTop=Math.max(0,active.offsetTop-list.offsetTop-list.clientHeight/2);
  }
  let family=0,metric=0;
  const families=["Four-seam","Sinker","Slider","Sweeper","Curveball","Pitch mix","Swing mechanics"];
  const attributes=["Speed","Induced vertical break","Horizontal break magnitude","Whiff rate",
    "Four-seam share","Sinker share","Cutter share","Breaking share","Offspeed share","Most-used pitch share","Pitches used ≥10%",
    "Bat speed","Ideal attack angle rate","Attack angle","Swing tilt","Attack direction","Contact point vs plate"];
  function mechanics({box,card,select,redraw}){
    const data=snapshot.lab.mechanics;
    if(!data){box.append(card("Mechanics data unavailable for this season."));return;}
    const bar=element("div",null,"fanBar labControls");
    const first=family<5?family*4:family===5?20:27;
    const name=i=>attributes[i<20?i%4:i-16];
    const unit=i=>i<20?["mph","in","in","pp"][i%4]:i<26||i===28?"pp":i===26?"pitches":i===27?"mph":i===32?"in":"°";
    const title=name(metric),u=unit(metric);
    bar.append(control("Focus",select("Focus",families.map((s,i)=>[i,s]),family,v=>{
      family=+v;metric=family<5?family*4:family===5?20:27;redraw();
    })),control("Metric",select("Metric",Array.from({length:family<5?4:family===5?7:6},(_,i)=>[first+i,name(first+i)]),metric,v=>{metric=+v;redraw();})),
    control("Rank by",select("Rank by",[["up","Largest increase"],["down","Largest decrease"],["repeat","Years above peers"],["stable","Repeatable increase"],["count","Most acquisitions"]],sortMode,v=>{sortMode=v;redraw();})));
    const rows=[];
    for(const c of clubs()){
      const r=data.groups[metric+"-"+c];if(!r)continue;
      const years=Array.from({length:5},(_,i)=>[2022+i,r[6+i*2],r[7+i*2]]).filter(x=>x[1]);
      const above=years.filter(x=>x[2]>0).length;
      // Remove one arrival season at a time. Require at least three seasons
      // so a single remaining year can never qualify as a repeatable increase.
      const leaveOut=years.length<3?[]:years.map(([omit])=>{
        const kept=years.filter(([y])=>y!==omit);
        return kept.reduce((s,[,n,gap])=>s+n*gap,0)/(12+kept.reduce((s,[,n])=>s+n,0));
      });
      const floor=leaveOut.length?Math.min(...leaveOut):null;
      if(sortMode==="stable"&&!(floor>0))continue;
      const score={up:r[3],down:-r[3],repeat:above,count:r[0],stable:floor}[sortMode];
      rows.push({c,r,years,above,score,leaveOut});
    }
    rows.sort((a,b)=>b.score-a.score||b.r[3]-a.r[3]);
    const grid=group(),board=card(families[family]+" · "+title),right=card(),list=element("div",null,"labList");
    box.append(bar);
    if(!rows.length){box.append(card(sortMode==="stable"?"No increase survived every season check across at least three years. Try Largest increase.":"No club has three qualifying arrivals here. Try another metric."));return;}
    const current=rows.find(x=>x.c===mechClub)||rows[0];
    if(mechClub&&current.c!==mechClub)box.append(note(orgs[mechClub]+" does not qualify for this view. Showing the leading club."));
    board.append(note(sortMode==="stable"?"Smallest adjusted increase after dropping any one year · 3+ seasons. Larger changes aren’t always better.":"Adjusted change after joining · "+rows.length+" clubs with 3+ arrivals"+(u==="pp"?" · pp = percentage points":"")),list);
    rows.forEach(({c,r,above,years,score},i)=>ranking(list,c,i,current.c,sig(sortMode==="stable"?score:r[3])+" "+u,r[0]+" arrivals · "+above+"/"+years.length+" years above peers",()=>{mechClub=c;redraw();}));
    const {c,r,years,leaveOut}=current;
    right.append(teamLink(c),element("h2",sig(r[3])+" "+u+" vs expected"),
      note(r[5]+" of "+r[0]+" arrivals exceeded their expected change. The average observed change was "+sig(r[1])+" "+u+". After comparing with similar returning players it was "+sig(r[2])+" "+u+" (standard error "+r[4].toFixed(2)+")."),
      note(leaveOut.length?"Dropping one season at a time gives "+sig(Math.min(...leaveOut))+" to "+sig(Math.max(...leaveOut))+" "+u+". This checks sensitivity to a single year.":"Need three arrival seasons to check whether one year drives the result."),
      element("h3","Year by year · before shrinkage"));
    for(const [year,n,gap] of years){
      const row=element("div",null,"skillSeason"),rail=element("span",null,"studyRail"),fill=element("i");
      const w=47*Math.abs(gap)/Math.max(.001,...years.map(x=>Math.abs(x[2])));
      fill.style.left=(gap<0?50-w:50)+"%";fill.style.width=w+"%";rail.append(fill);
      row.append(element("span",year+" · "+n+" "+(n===1?"player":"players")),rail,element("strong",sig(gap)));right.append(row);
    }
    right.append(note("Only seasons with matches appear. A single player can drive a year. We add 12 neutral observations to stabilize the overall comparison."));
    const samples=element("details",null,"fieldNote");
    samples.append(element("summary","Before and after · "+r[0]+" arrivals"));
    const directory=new Map(snapshot.players.filter(x=>x.discoverable).map(x=>[x.id,x]));
    const suffix=u==="pp"?"%":" "+u;
    for(const [id,year,start,end,gap] of data.examples[metric+"-"+c].slice().reverse()){
      const player=directory.get(id),line=element("div",null,"fanRow");
      const who=element("div");
      who.append(player?personLink(player):element("strong","Historical player #"+id),
        element("small",(year-1)+" → "+year+" · "+start+suffix+" → "+end+suffix));
      line.append(who,element("strong",sig(gap)+" "+u+" vs peers"));samples.append(line);
    }
    right.append(samples);
    const p=selected.growth||carry,base=data.profiles[p?.id]?.[metric];
    if(base!=null)right.append(element("h3",p.name),note("2026 baseline · "+base+" "+(u==="pp"?"%":u)+". The club history describes past arrivals and cannot predict this player’s change."));
    if(family<5&&metric%4!==3)right.append(button("Check whiff rate",()=>{mechClub=c;metric=first+3;redraw();}));
    if(family===6&&metric!==28)right.append(button("Check ideal angle rate",()=>{mechClub=c;metric=28;redraw();}));
    grid.append(board,right);
    box.append(grid,note((family===6?"2024–26 · 100+ competitive swings each season.":family===5?"2021–26 · Breaking includes sliders, sweepers, curves and slurves. Offspeed includes changeups and splitters.":"2021–26 · 75+ pitches for shape, 100+ for whiffs in both seasons.")+" MLB offseason arrivals only. Peers match on starting metric, age, workload and starter status. More movement, a steeper swing or a larger pitch share can hurt or help. Use the season history to check consistency."));
    const active=list.querySelector('[aria-pressed="true"]');
    if(active)list.scrollTop=Math.max(0,active.offsetTop-list.offsetTop-list.clientHeight/2);
  }
  const directions=["Left line","Left gap","Center","Right gap","Right line"];
  const la=["Below 0°","0–9°","10–19°","20–29°","30–39°","40°+"];

  function fieldEffects(data,balls,id){
    const mix=data.sides[id],parts=Array.from({length:30},()=>Array(30).fill(0)),doubles=Array(30).fill(0);
    const directions=Array.from({length:30},()=>[0,0,0]);
    let left=0,total=0;
    balls.forEach(([d,,v,a],i)=>{
      const side=mix[i]??mix[0],s=Math.min(4,Math.floor((d+45)/18)),l=Math.max(0,Math.min(5,Math.floor(a/10)+1));
      if((sector>=0&&sector!==s)||(angle>=0&&angle!==l))return;
      total++;left+=side;
      const spray=Math.min(8,Math.floor((d+45)/10)),launch=Math.max(0,Math.min(6,Math.floor(a/10)+1));
      const speed=[80,90,95,100,105,110].filter(x=>v>=x).length;
      const r=data.signals[((side*9+spray)*7+launch)*7+speed];if(!r)return;
      for(let j=0;j<30;j++){
        parts[j][6*s+l]+=r[j]/10;
        const change=r[j+30]/(100*balls.length);
        doubles[j]+=change;
        directions[j][Math.floor(spray/3)]+=change;
      }
    });
    const weight=total?left/total:mix[0];
    const points=j=>data.starts[0][j].map((pair,k)=>pair.map((v,i)=>v*(1-weight)+data.starts[1][j][k][i]*weight));
    return {parts,doubles,points,weight,directions};
  }
  // Polar samples from the 2026 venue diagrams. Calibrate each sector to
  // Savant distances so the diagram scale never determines a fence depth.
  const fenceSamples={
    108:[[-45.0,345.0],[-42.5,361.0],[-40.5,367.7],[-32.0,380.4],[-24.0,398.4],[-22.5,399.1],[-17.0,395.5],[-11.0,396.2],[0.0,408.8],[3.0,413.3],[13.5,386.5],[22.5,375.3],[38.5,371.9],[42.0,363.7],[45.0,346.9]],
    109:[[-45.0,343.9],[-40.5,374.0],[-38.5,366.1],[-36.0,366.6],[-29.0,374.5],[-22.5,387.0],[-17.5,400.9],[-12.0,421.3],[-10.0,423.4],[0.0,416.0],[11.0,423.2],[22.5,386.6],[29.0,374.6],[35.5,367.1],[39.0,365.3],[41.5,370.2],[45.0,347.7]],
    110:[[-45.0,347.7],[-42.5,378.3],[-41.5,381.8],[-34.5,378.9],[-27.5,381.6],[-26.5,380.7],[-25.0,371.5],[-22.5,373.2],[-14.0,389.7],[-5.0,418.4],[0.0,409.4],[9.5,396.9],[19.5,396.2],[22.5,385.3],[27.5,365.2],[33.5,347.8],[45.0,328.4]],
    111:[[-45.0,317.3],[-31.5,325.5],[-22.5,342.0],[-16.0,360.6],[-8.5,390.8],[-6.0,390.9],[0.0,399.1],[5.5,411.7],[11.0,428.8],[12.0,422.3],[14.0,396.2],[14.5,392.6],[22.5,385.0],[29.5,385.3],[36.5,391.1],[39.5,388.0],[41.0,381.7],[42.0,373.9],[43.0,361.6],[45.0,323.6]],
    112:[[-45.0,362.9],[-37.0,362.4],[-30.5,366.3],[-28.5,358.0],[-22.5,361.7],[-13.5,375.3],[-4.0,401.5],[0.0,408.6],[5.0,413.8],[13.5,405.1],[22.5,379.9],[31.5,361.3],[34.5,374.8],[45.0,362.0]],
    113:[[-45.0,340.1],[-42.5,347.5],[-31.5,356.6],[-22.5,374.5],[-15.0,397.9],[-7.5,402.6],[0.0,415.3],[22.5,370.9],[35.5,348.3],[45.0,335.5]],
    114:[[-45.0,335.1],[-33.5,363.8],[-27.5,365.6],[-22.5,371.4],[-13.0,389.4],[-4.0,418.9],[-3.0,419.6],[0.0,411.1],[5.0,399.4],[11.0,390.2],[22.5,383.9],[24.5,384.3],[34.5,353.0],[45.0,333.9]],
    115:[[-45.0,357.9],[-38.5,364.3],[-33.0,373.4],[-28.0,385.2],[-22.5,402.6],[-15.5,431.2],[-7.0,426.0],[0.0,428.1],[7.0,436.3],[8.0,435.1],[16.0,404.2],[22.5,387.3],[33.0,372.3],[43.5,369.6],[45.0,363.7]],
    116:[[-45.0,353.7],[-41.0,352.7],[-34.0,358.6],[-28.0,368.2],[-22.5,381.3],[-17.5,396.9],[-10.5,426.3],[-8.0,431.6],[0.0,428.8],[9.5,434.8],[14.0,427.2],[21.0,400.1],[22.5,386.5],[24.0,378.4],[31.5,363.2],[45.0,351.6]],
    117:[[-45.0,323.5],[-36.0,327.1],[-25.0,339.6],[-24.5,341.5],[-23.5,365.0],[-22.5,369.2],[-12.0,395.8],[-5.5,421.0],[0.0,420.5],[10.0,427.1],[20.5,379.6],[22.5,381.2],[28.0,363.6],[34.0,349.7],[45.0,335.9]],
    118:[[-45.0,342.5],[-43.5,354.5],[-43.0,355.5],[-35.5,364.0],[-22.5,387.2],[-16.5,398.1],[-9.0,417.2],[0.0,421.7],[9.5,416.7],[17.0,397.4],[22.5,387.5],[35.5,365.3],[43.0,357.2],[44.0,353.7],[45.0,345.4]],
    119:[[-45.0,340.9],[-40.0,363.7],[-36.5,371.3],[-22.5,377.8],[0.0,406.2],[22.5,377.7],[36.5,372.2],[40.0,364.5],[45.0,341.2]],
    120:[[-45.0,347.3],[-38.5,359.9],[-31.5,378.7],[-22.5,383.3],[-14.5,392.7],[-13.0,388.0],[-8.0,399.0],[-2.0,417.7],[0.0,413.1],[10.0,388.9],[16.5,381.3],[22.5,378.1],[31.5,381.1],[38.5,359.8],[45.0,345.8]],
    121:[[-45.0,345.2],[-36.5,366.6],[-22.5,371.4],[-18.0,377.1],[-13.5,387.2],[-4.0,418.8],[0.0,417.8],[4.0,417.8],[14.0,389.8],[22.5,377.3],[26.5,381.4],[35.0,356.6],[45.0,340.0]],
    133:[[-45.0,340.1],[-36.0,356.9],[-28.5,379.7],[-22.5,387.6],[-14.0,404.5],[-4.5,414.7],[0.0,414.0],[6.0,415.8],[15.0,395.0],[22.5,386.4],[29.5,383.2],[37.0,356.1],[45.0,336.8]],
    134:[[-45.0,337.1],[-37.5,381.8],[-30.0,387.8],[-22.5,400.4],[-15.5,419.6],[-15.0,419.5],[-14.0,405.5],[-13.0,404.6],[-6.5,404.9],[0.0,410.0],[10.0,401.2],[22.5,385.5],[34.0,349.2],[40.0,336.9],[45.0,330.5]],
    135:[[-45.0,343.4],[-30.5,359.7],[-22.5,376.8],[-16.5,395.8],[-11.0,406.8],[-4.5,400.7],[-2.0,406.0],[0.0,405.8],[7.5,408.9],[13.5,407.9],[18.5,397.8],[22.5,385.2],[30.0,368.3],[39.0,357.0],[43.0,331.5],[45.0,330.3]],
    136:[[-45.0,345.8],[-32.5,358.5],[-22.5,382.2],[-2.0,416.4],[0.0,412.2],[10.5,395.3],[19.5,392.9],[22.5,382.8],[32.5,354.4],[37.5,345.6],[45.0,337.7]],
    137:[[-45.0,353.6],[-41.5,361.4],[-32.5,364.1],[-22.5,378.9],[-17.5,390.9],[-11.0,412.3],[0.0,404.8],[10.0,411.1],[19.0,428.4],[19.5,428.4],[22.5,403.9],[27.0,374.8],[30.5,372.7],[37.0,343.2],[45.0,318.1]],
    138:[[-45.0,352.2],[-43.5,361.7],[-32.5,370.4],[-22.5,391.5],[-19.5,400.4],[-12.5,403.2],[-5.0,411.6],[0.0,410.3],[5.0,411.8],[12.5,403.1],[19.0,400.7],[22.5,391.3],[31.5,371.8],[41.5,362.0],[45.0,347.1]],
    139:[[-45.0,328.9],[-43.0,346.6],[-42.0,350.7],[-32.5,359.4],[-22.5,380.5],[-15.5,404.3],[-13.0,408.9],[-11.0,423.3],[-10.0,426.0],[0.0,414.5],[13.0,412.7],[22.5,379.0],[32.5,358.2],[42.5,350.0],[45.0,332.5]],
    140:[[-45.0,336.0],[-38.5,355.2],[-29.5,367.6],[-22.5,384.6],[-20.0,389.1],[-16.0,378.0],[-12.0,394.1],[-7.0,419.7],[0.0,417.0],[7.0,419.9],[16.0,399.5],[17.5,383.4],[22.5,378.4],[27.5,376.1],[34.5,377.6],[45.0,339.3]],
    141:[[-45.0,337.4],[-38.5,339.7],[-33.0,348.6],[-27.0,368.6],[-22.5,379.7],[-18.0,392.2],[-11.5,398.4],[-4.5,409.6],[0.0,411.5],[1.0,411.6],[4.5,409.6],[16.5,389.5],[22.5,370.9],[28.5,358.6],[34.5,357.0],[45.0,339.7]],
    142:[[-45.0,349.0],[-34.5,359.3],[-29.5,368.8],[-22.5,387.1],[-14.0,401.2],[-6.0,422.1],[0.0,415.3],[6.5,412.4],[15.5,388.2],[22.5,376.9],[24.5,374.7],[29.0,362.0],[36.0,347.6],[45.0,337.5]],
    143:[[-45.0,342.4],[-32.5,352.6],[-22.5,372.8],[-15.5,395.8],[-11.0,393.1],[-6.5,416.0],[-5.0,418.4],[0.0,411.8],[11.0,407.7],[17.0,383.9],[22.5,367.1],[33.0,346.5],[45.0,339.1]],
    144:[[-45.0,346.0],[-39.0,362.1],[-32.5,386.5],[-22.5,395.5],[-14.5,400.1],[-6.0,412.8],[0.0,411.5],[5.0,413.1],[14.5,395.0],[22.5,385.9],[33.5,353.0],[45.0,335.3]],
    145:[[-45.0,338.5],[-28.5,364.9],[-22.5,377.9],[-16.5,392.5],[-5.0,412.1],[0.0,410.5],[6.0,411.8],[8.5,404.7],[13.0,399.1],[22.5,380.8],[33.5,355.7],[45.0,344.4]],
    146:[[-45.0,356.2],[-22.5,392.0],[-17.5,399.1],[-11.5,402.1],[-7.0,416.0],[0.0,410.3],[11.5,397.9],[22.5,391.2],[33.0,361.6],[38.5,351.9],[45.0,345.0]],
    147:[[-45.0,331.3],[-41.5,347.2],[-36.5,363.4],[-28.5,375.4],[-22.5,389.7],[-18.5,402.0],[-12.0,415.2],[-4.0,420.6],[0.0,419.5],[8.0,409.5],[22.5,362.7],[29.5,347.6],[41.0,335.4],[45.0,326.1]],
    158:[[-45.0,353.6],[-40.5,368.6],[-29.5,380.8],[-22.5,379.2],[-12.0,388.9],[-8.0,410.7],[0.0,410.8],[7.5,411.0],[8.5,410.6],[11.5,395.8],[17.0,388.9],[22.5,386.3],[28.5,375.5],[29.5,367.5],[31.0,361.3],[38.0,355.7],[45.0,355.2]]
  };
  function fencePoints(club,wall){
    const samples=fenceSamples[club];
    const peak=Math.max(...samples.map(pair=>pair[1]));
    const knots=samples.filter(([a,r])=>a%22.5===0||r===peak);
    const offset=([a,r])=>(a%22.5===0?wall[2+a/22.5]:wall[5])-r;
    return samples.map(([a,r])=>{
      const j=Math.max(1,knots.findIndex(([angle])=>angle>=a));
      const left=knots[j-1],right=knots[j],t=(a-left[0])/(right[0]-left[0]);
      return [a,Math.min(wall[5],r+offset(left)*(1-t)+offset(right)*t)];
    });
  }
  function parks({box,card,select,redraw},p,bar){
    const park={parkOrg,order,markers,positioned,sector,angle,sprayLevel};
    if(JSON.stringify(history.state?.park)!==JSON.stringify(park)){
      history.replaceState({...history.state,park},"");
    }
    const {layout,batters}=snapshot.lab.parks;
    const major=sprayLevel!=="MiLB"&&batters[p.id];
    const minor=sprayLevel!=="MLB"&&snapshot.lab.minorParks?.batters[p.id];
    const hr=minor?null:major[0],clubsById=clubs();
    const balls=major&&minor?major[2].concat(minor[2]):(major||minor)[2];
    const delta=major&&minor?major[1].map((r,i)=>r.map((x,j)=>x+minor[1][i][j])):(major||minor)[1];
    const sources=[major&&major[2].length+" MLB",minor&&minor[0]&&minor[0]+" Triple-A",
      minor&&minor[2].length>minor[0]&&(minor[2].length-minor[0])+" Florida State League"].filter(Boolean).join(" · ");
    const filtered=sector>=0||angle>=0;
    const position=snapshot.lab.parks.position??snapshot.lab.position;
    const field=minor?null:position&&fieldEffects(position,balls,p.id);
    const options=[...(hr&&!filtered?[["xhr","Adjusted home runs"]]:[]),["bases","TB/100 · contact effect"],...(field?[["doubles","Doubles · positioning"]]:[])];
    const mode=options.some(x=>x[0]===order)?order:"bases";
    const include=(s,a)=>(sector<0||s===sector)&&(angle<0||a===angle);
    const visible=balls.filter(([d,r,v,a])=>include(Math.min(4,Math.floor((d+45)/18)),Math.max(0,Math.min(5,Math.floor(a/10)+1))));
    const adjusted=field&&positioned?delta.map((r,i)=>r.map((x,j)=>x+field.parts[i][j])):delta;
    const effects=adjusted.map(parts=>parts.reduce((sum,v,j)=>sum+(include(Math.floor(j/6),j%6)?v:0),0)/10/balls.length);
    function sortBy(value,selector){
      order=value;
      redraw();
      box.querySelector(selector)?.focus({preventScroll:true});
    }
    bar.append(control("Rank parks by",select("Rank parks by",options,mode,
      v=>sortBy(v,'[aria-label="Rank parks by"]'))));
    if(field)bar.append(control("Contact model",select("Contact model",[[1,"Include positioning"],[0,"Original park model"]],Number(positioned),v=>{positioned=!!+v;redraw();})));
    const rows=clubsById.map((c,i)=>({c,xhr:hr?.[i],bases:effects[i],doubles:field?.doubles[i]})).sort((a,b)=>b[mode]-a[mode]||b.bases-a.bases);
    const selected=rows.find(r=>r.c===parkOrg)||rows[0],c=selected.c,wall=layout[c];
    const grid=group(),board=card("All 30 parks"),list=element("div",null,"labList"),panel=card();
    const actions=element("div",null,"fanBar parkActions");
    if(hr&&!filtered){
      const toHR=mode==="bases";
      actions.append(button(toHR?"Sort by HRs":"Sort by TB/100",
        ()=>sortBy(toHR?"xhr":"bases",".parkSort"),"parkSort"));
    }else if(mode!=="bases"){
      actions.append(button("Sort by TB/100",()=>sortBy("bases",'[aria-label="Rank parks by"]')));
    }
    if(parkOrg)actions.append(button("Follow #1",()=>{
      parkOrg=0;redraw();
      box.querySelector(".labRank[aria-pressed=true]")?.focus({preventScroll:true});
    }));
    if(actions.childElementCount)board.append(actions);
    board.append(note(mode==="doubles"?"Estimated doubles from positioning vs average per 100 season balls":mode==="xhr"?"Statcast replay · same season of contact at each park":"Estimated total bases vs average per 100 balls in play"),list);
    if(!hr||filtered)board.append(note(!hr?"Adjusted HR requires MLB-only contact with a Statcast replay.":"Clear direction and launch angle filters to rank by adjusted HR."));
    rows.forEach((r,i)=>ranking(list,r.c,i,c,mode==="xhr"?r.xhr+" HR":sig(r[mode])+(mode==="bases"?" TB/100":""),
      mode!=="bases"?sig(r.bases)+" TB / 100":hr?r.xhr+" adjusted HR":"",()=>{parkOrg=r.c;redraw();}));
    const parkIndex=clubsById.indexOf(c),labels=["1B","2B","3B","SS","LF","CF","RF"];
    const filters=element("div",null,"fanBar"),plot=element("canvas"),readout=element("p",null,"officeNote");
    plot.width=1040;plot.height=740;plot.className="sprayField";plot.setAttribute("role","img");
    const draw=()=>{
      const ctx=plot.getContext("2d"),tau=2*Math.PI;
      ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,520,370);
      const xy=(a,r)=>[260+Math.sin(a*Math.PI/180)*r*.72,338-Math.cos(a*Math.PI/180)*r*.72];
      const fence=fencePoints(c,wall),verts=fence.map(([a,r])=>xy(a,r));
      ctx.beginPath();ctx.moveTo(260,338);verts.forEach(pt=>ctx.lineTo(...pt));ctx.closePath();
      ctx.fillStyle="#54997725";ctx.fill();ctx.strokeStyle="#8199a8";ctx.stroke();
      ctx.lineJoin="round";ctx.lineCap="round";
      for(let i=0;i<verts.length-1;i++){
        const j=Math.floor((fence[i][0]+45)/22.5);
        ctx.beginPath();ctx.moveTo(...verts[i]);ctx.lineTo(...verts[i+1]);ctx.strokeStyle="#6081ae";
        ctx.lineWidth=1.5+(wall[j+6]+wall[j+7])/12;ctx.stroke();
      }
      ctx.lineWidth=1;ctx.strokeStyle="#8b9da7";ctx.beginPath();
      for(const [a,r] of [[-45,90],[0,127],[45,90],[0,0],[-45,90]])ctx.lineTo(...xy(a,r));
      ctx.stroke();
      for(const [d,r,v,a,result] of visible){
        ctx.beginPath();ctx.arc(...xy(d,Math.min(455,r)),result===4?3.8:2.5,0,tau);
        ctx.fillStyle=result===4?"#ed8438":result?"#488ee4":"#8995a887";ctx.fill();
      }
      ctx.font="600 15px system-ui";ctx.fillStyle=getComputedStyle(panel).color;ctx.textAlign="center";
      fence.forEach(([a,r],i)=>{
        const [x,y]=verts[i];
        if(a%22.5===0)ctx.fillText(Math.round(r)+"′",Math.max(25,Math.min(495,x)),y-14);
        else if(c===111&&r===wall[5])ctx.fillText("Triangle · 420′",x+36,y-12);
      });
      if(field&&markers!=="off"){
        const coords=pair=>[260+pair[0]*.72,338-pair[1]*.72];
        const home=field.points(parkIndex),neutral=field.points(30);
        for(const [i,pt] of home.entries()){
          const [x,y]=coords(pt),[u,v]=coords(neutral[i]);
          if(markers==="both"){
            ctx.beginPath();ctx.arc(u,v,6,0,tau);ctx.strokeStyle="#994bb0";ctx.lineWidth=2;ctx.stroke();
          }
          ctx.beginPath();ctx.arc(x,y,4,0,tau);ctx.fillStyle="#082e33";ctx.fill();ctx.strokeStyle="#fff";ctx.lineWidth=1.4;ctx.stroke();
          ctx.font="bold 13px system-ui";ctx.fillStyle="#082e33";ctx.strokeStyle="#fff";ctx.lineWidth=3;
          ctx.strokeText(labels[i],x,y+17);ctx.fillText(labels[i],x,y+17);
        }
      }
      const n=visible.length;
      readout.textContent=n? n+" of "+balls.length+" mapped · "+(visible.reduce((s,v)=>s+v[2],0)/n).toFixed(1)+" mph · "+(visible.reduce((s,v)=>s+v[3],0)/n).toFixed(1)+"° average · "+visible.filter(v=>v[4]===4).length+" actual HR":"No contacts in this selection.";
      readout.textContent=sources+" · "+readout.textContent;
      plot.setAttribute("aria-label","Spray chart for "+p.name+" at "+orgs[c]+". "+readout.textContent);
    };
    filters.append(control("Direction",select("Direction",[[-1,"All fields"],...directions.map((n,i)=>[i,n])],sector,v=>{sector=+v;redraw();})),
      control("Launch angle",select("Launch angle",[[-1,"All angles"],...la.map((n,i)=>[i,n])],angle,v=>{angle=+v;redraw();})));
    if(filtered)filters.append(button("Clear filters",()=>{angle=sector=-1;redraw();}));
    if(field)filters.append(control("Fielder markers",select("Fielder markers",[["home","Home defense"],["both","Compare league"],["off","Hide markers"]],markers,v=>{markers=v;rememberStudies();draw();})));
    const part=adjusted[parkIndex];
    const contribution=s=>part.slice(s*6,s*6+6).reduce((sum,v,j)=>sum+(include(s,j)?v:0),0)/10/balls.length;
    if(filtered)board.prepend(note("Ranked by the selected contact’s contribution per 100 season balls."+(hr?" Full-season HR stay fixed.":"")));
    panel.append(teamLink(c),element("h2",(hr?selected.xhr+(filtered?" season HR replay · ":" adjusted HR · "):"")+sig(selected.bases)+" TB / 100"),
      filters,plot,readout,note("Orange · home run   /   Blue · other hit   /   Gray · no hit. Points show original field locations. Signed values below show each direction’s contribution in total bases per 100 season balls."));
    if(field){
      const info=element("details",null,"fieldNote"),home=field.points(parkIndex),neutral=field.points(30);
      const gaps=home.map((pt,i)=>Math.round(Math.hypot(...pt)-Math.hypot(...neutral[i])));
      const main=[4,5,6].sort((a,b)=>Math.abs(gaps[b])-Math.abs(gaps[a]))[0];
      const describe=i=>gaps[i]===0?"at league depth":Math.abs(gaps[i])+" ft "+(gaps[i]<0?"shallower":"deeper");
      const effect=field.parts[parkIndex].reduce((t,x)=>t+x,0)/10/balls.length;
      info.append(element("summary",labels[main]+" "+describe(main)+" · "+sig(selected.doubles)+" doubles / 100"));
      const distances=element("div",null,"fieldDistances");
      for(const i of [4,5,6,0,1,3,2]){
        const item=element("span",labels[i]);
        item.append(element("strong",Math.round(Math.hypot(...home[i]))+" ft"),element("small",describe(i)));distances.append(item);
      }
      info.append(distances,note("Doubles per 100 season balls by spray direction · "+["Left","Center","Right"].map((label,i)=>label+" "+sig(field.directions[parkIndex][i])).join(" · ")),
        note("Estimated home starts · bases empty, unshaded · "+Math.round(100*field.weight)+"% left-handed contact. Purple rings show league reference in Compare league. Positions are derived from Savant density charts, not exact play locations."),
        note("More distance to cover can open a gap, while shallow starts can take away short hits. Estimated positioning contribution vs average · "+sig(effect)+" TB per 100 season balls"+(positioned?" included.":" excluded.")+" Doubles show the separate positioning contrast. Both reflect park and defense together. HR stay fixed."));
      info.open=mode==="doubles";panel.append(info);
    }
    const table=element("div",null,"wallData");
    directions.forEach((d,i)=>{const cell=element("span",d);cell.append(element("strong",Math.round(wall[i])+" ft"),element("small",wall[i+6].toFixed(1)+" ft high"),element("strong",sector<0||sector===i?sig(contribution(i)):"—"));table.append(cell);});
    panel.append(table,note("Deepest point "+Math.round(wall[5])+" ft · Highest wall "+Math.round(wall[11])+" ft. Approximate outline from Statcast venue diagrams and measured distances."+(c===111?" The Triangle is marked 420 ft at Fenway.":"")));
    if(!visible.length){
      list.replaceChildren(note("No matching contact to rank. Clear filters or widen the selection."));
    }else if(visible.length<20)readout.title="Small sample";
    grid.append(panel,board);
    box.append(grid,note(minor?"2026 Statcast · Triple-A and Florida State League only for MiLB. TB/100 estimates how this contact would play in MLB parks using similar MLB batted balls. No adjustment for level of competition. Adjusted HR and field positioning require MLB-only contact.":"2026 MLB · Statcast adjusted HR uses trajectory, walls and environment for the full season. Contact effect estimates extra total bases relative to the 30-park average from other hitters with similar exit speed, spray and launch angles. It includes park and opponent effects. The two measures overlap and should not be added."));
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
        if(!p||onlyTraded&&!moved||!searchableName(p).includes(clean(deadlineFilter)))return;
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
    if(snapshot.lab.destinations)gauge.append(button("Compare deadline and offseason destinations",()=>navigate("predictions",false,true,"replay"),"seeMetrics"));
    grid.append(gauge,list);box.append(bar,grid);
  }
  return {draw,open,linkButtons,supports,developmentEdge,restorePark};
})();
