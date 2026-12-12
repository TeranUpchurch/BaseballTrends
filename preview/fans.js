"use strict";

// Personal state contains only browser-local preferences and stable IDs.
const FanDesk=(()=>{
  const key="bt.fans.v1";
  let state;
  try{state=JSON.parse(preference(key));}catch{}
  if(!state||!Array.isArray(state.lists))state={lists:[],teams:[]};
  const clubs=id=>Object.hasOwn(orgs,id);
  const box=()=>$("fanDesk");
  const node=(tag,text,css)=>element(tag,text,css);
  const card=(heading,css="")=>{
    const panel=node("section",null,"fanCard "+css);
    if(heading)panel.append(node("h2",heading));
    return panel;
  };
  function row(...children){
    const el=node("div",null,"fanRow");el.append(...children);return el;
  }
  function field(name,input){
    const label=node("label",name);label.append(input);return label;
  }
  function select(name,pairs,value,change){
    const menu=node("select");menu.setAttribute("aria-label",name);
    options(menu,pairs,value);menu.onchange=()=>change(menu.value);return menu;
  }
  function persist(){
    remember(key,JSON.stringify(state));
  }
  const known=()=>players.filter(p=>p.discoverable!==false);
  const roster=team=>snapshot.players.filter(p=>p.org===Number(team)&&!p.free&&p.discoverable!==false);
  const moves=()=>[...snapshot.transactions].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
  const groups=new Map();
  function fit(p,id){
    if(!groups.has(p.role))groups.set(p.role,FitModel.buildGroups(snapshot.players,p.role,"season"));
    return FitModel.compare(p,Number(id),groups.get(p.role),"season",-1)?.score??null;
  }
  function score(n){
    const value=node("strong",n==null?"Unrated":n.toFixed(1),"fanScore");
    value.title="Season fit out of 100";return value;
  }
  function identity(p){
    const block=node("div");
    block.append(personLink(p),node("small",[displayRole(p),p.level,p.performanceYear,p.free?"Free agent":orgs[p.org]||p.internationalTeam].filter(Boolean).join(" · ")));
    return block;
  }
  const previous=new Map();
  function timeline(parent,items,topic){
    if(topic&&items.length){
      const marker="bt.seen."+topic;
      if(!previous.has(marker))previous.set(marker,preference(marker));
      const seen=previous.get(marker);
      const count=seen?items.filter(t=>t.date>seen).length:0;
      if(count)parent.append(node("strong",count+" since "+seen,"fanScore"));
      remember(marker,items[0].date);
    }
    if(!items.length)parent.append(node("p","No moves in the current transaction window."));
    for(const t of items){
      const line=node("div",null,"fanEvent");
      line.append(node("small",t.date+" · "+t.type),node("div",t.description||t.name));parent.append(line);
    }
  }
  function toggleSaved(p){
    const id=profileKey(p);
    if(saved.has(id))saved.delete(id);else saved.add(id);
    remember(savedKey,JSON.stringify([...saved]));savedCount();draw();
  }
  function save(p){
    const id=profileKey(p);
    const b=button(saved.has(id)?"Saved":"+ Save",()=>toggleSaved(p));
    b.setAttribute("aria-label",(saved.has(id)?"Unsave ":"Save ")+p.name);return b;
  }
  let team="",need="";
  function openClub(id){
    team=String(id);navigate("home",false,true,team);
  }
  function home(){
    const route=location.hash.split("/")[1];
    team=clubs(route)?route:team||state.teams[0]||"";
    const bar=node("div",null,"fanBar");
    bar.append(select("Dashboard team",[["","Choose a team"],...entries],team,id=>{
      team=id;history.replaceState(null,"","#home"+(id?"/"+id:""));draw();
    }));
    if(team){
      const follows=state.teams.includes(team);
      bar.append(button(follows?"Following ✓":"+ Follow team",()=>{
        state.teams=follows?state.teams.filter(t=>t!==team):[team,...state.teams];
        persist();draw();
      },follows?"":"fanPrimary"));
    }
    for(const id of state.teams.filter(clubs)){
      const b=button(clubCodes[id][0],()=>openClub(id));b.title=orgs[id];b.setAttribute("aria-pressed",String(team===id));bar.append(b);
    }
    box().append(bar);
    if(!team){
      const grid=node("div",null,"fanClubs");
      for(const [id,name] of entries){
        const b=button(name,()=>openClub(id));b.prepend(clubMark(id));grid.append(b);
      }
      box().append(grid);return;
    }
    const members=roster(team),events=moves().filter(t=>t.toOrg==team||t.fromOrg==team);
    const hero=card(null,"fanHero");
    hero.style.setProperty("--team",clubCodes[team][1]);
    hero.append(node("small","TEAM DASHBOARD   /   "+snapshot.dates[latestDate]),node("h2",orgs[team]));
    hero.dataset.code=clubCodes[team][0];
    const major=members.filter(p=>p.level==="MLB").length;
    hero.append(node("p",major+" MLB profiles   ·   "+(members.length-major)+" other levels   ·   "+events.filter(t=>t.arrival&&t.toOrg==team).length+" arrivals in the transaction window"));
    const actions=node("div",null,"fanBar");
    actions.append(teamLink(team),button("Free agents",()=>openClubView(team,"market")),button("Transactions",()=>openClubView(team,"transactions")),button("Simulate trade",()=>start(team)));
    actions.firstChild.textContent="Roster & trends";hero.append(actions);box().append(hero);
    const grid=node("div",null,"fanGrid"),targets=card("Available MLB fits"),feed=card("Recent moves"),watch=card("On your radar");
    targets.append(select("Target role",[["","All roles"],["Starter","Starters"],["Reliever","Relievers"],["Hitter","Hitters"]],need,v=>{need=v;draw();}));
    const top=known().filter(p=>p.free&&p.level==="MLB"&&(!need||need===p.role)).map(p=>[p,fit(p,team)]).filter(a=>a[1]!=null).sort((a,b)=>b[1]-a[1]).slice(0,5);
    for(const [p,n] of top)targets.append(row(identity(p),score(n),save(p)));
    if(!top.length)targets.append(node("p","No scored free agents for this role."));
    targets.append(node("small","Season fit out of 100 · All levels contribute to the club profile."));
    timeline(feed,events.slice(0,5),"club."+team);
    const watching=known().filter(p=>saved.has(profileKey(p))||state.lists.some(l=>l.keys.includes(profileKey(p))));
    for(const p of watching.slice(0,6))watch.append(row(identity(p),score(fit(p,team))));
    if(!watching.length)watch.append(node("p","Save a player to see their fit here."));
    watch.append(button("Open watchlists",()=>navigate("watch")));
    grid.append(targets,feed,watch);box().append(grid);
  }
  let listIndex=-1;
  function lookup(parent,pool,action,placeholder){
    const input=node("input"),hits=node("div",null,"fanHits");
    input.type="search";input.placeholder=placeholder;input.setAttribute("aria-label",placeholder);
    input.oninput=()=>{
      const q=clean(input.value.trim());hits.replaceChildren();
      if(!q)return;
      for(const p of pool.filter(p=>clean(p.name+" "+displayRole(p)+" "+p.level).includes(q)).slice(0,8)){
        hits.append(button(p.name+" · "+displayRole(p)+" · "+p.level,()=>action(p)));
      }
      if(!hits.childElementCount)hits.append(node("small","No matching players."));
    };
    input.onkeydown=e=>{if(e.key==="Enter")hits.querySelector("button")?.click();};
    parent.append(input,hits);
  }
  function watchlists(){
    const panel=card(),bar=node("div",null,"fanBar");
    const list=state.lists[listIndex];
    const tracked=p=>list?list.keys.includes(profileKey(p)):saved.has(profileKey(p));
    bar.append(select("Watchlist",[[-1,"Shortlist · "+saved.size],...state.lists.map((l,i)=>[i,l.name])],listIndex,v=>{listIndex=+v;draw();}));
    const name=node("input");name.placeholder="New list name";name.maxLength=42;name.setAttribute("aria-label","New list name");
    const create=button("Create list",()=>{
      if(!name.value.trim()){name.focus();return;}
      state.lists.push({name:name.value.trim(),keys:[]});listIndex=state.lists.length-1;persist();draw();
    },"fanPrimary");
    name.onkeydown=e=>{if(e.key==="Enter")create.click();};
    bar.append(name,create);
    if(list)bar.append(button("Delete list",()=>{
      if(!confirm("Delete "+list.name+" from this browser?"))return;
      state.lists.splice(listIndex,1);listIndex=-1;persist();draw();
    }));
    else bar.append(button("Rank shortlist",()=>navigate("shortlist")));
    panel.append(bar);
    const all=known(),watching=all.filter(tracked);
    function toggle(p){
      if(!list){toggleSaved(p);return;}
      const k=profileKey(p);
      list.keys=tracked(p)?list.keys.filter(id=>id!==k):[...list.keys,k];persist();draw();
    }
    lookup(panel,all.filter(p=>!tracked(p)),toggle,"Search players to add…");
    const grid=node("div",null,"fanGrid"),profiles=card((list?.name||"Shortlist")+" · "+watching.length),feed=card("Player updates");
    for(const p of watching){
      const remove=button("Remove",()=>toggle(p));remove.setAttribute("aria-label","Remove "+p.name);
      profiles.append(row(identity(p),remove));
    }
    if(!watching.length)profiles.append(node("p","Search above to add your first player."));
    const ids=new Set(watching.map(p=>p.id));
    timeline(feed,moves().filter(t=>ids.has(t.playerId)).slice(0,12),list?null:"shortlist");
    grid.append(profiles,feed);box().append(panel,grid);
  }

  let sides=["",""],packages=[[],[]],levels=["MLB","MLB"];
  function start(id){
    sides=[String(id),""];packages=[[],[]];navigate("trade");
  }
  function storeDeal(){
    state.deal={teams:[...sides],players:packages.map(side=>side.map(profileKey))};
    persist();draw();
  }
  function trade(){
    const deal=state.deal;
    if(deal){
      const restore=card();
      const lineup=deal.teams.map((id,i)=>{
        const pool=roster(id);
        return deal.players[i].map(key=>pool.find(p=>profileKey(p)===key)).filter(Boolean);
      });
      const unavailable=lineup.some((side,i)=>side.length!==deal.players[i].length);
      const label=deal.teams.map(id=>clubCodes[id][0]).join(" / ");
      const load=button("Load saved trade · "+label,()=>{
        sides=[...deal.teams];packages=lineup;draw();
      });
      load.disabled=unavailable;
      restore.append(row(load,button("Forget trade",()=>{delete state.deal;persist();draw();})));
      if(unavailable)restore.append(node("p","A player has changed rosters or is no longer listed. Build a new trade."));
      box().append(restore);
    }
    if(!sides[0]&&!sides[1]&&state.teams.length)sides[0]=state.teams[0];
    const grid=node("div",null,"fanGrid");
    for(const i of [0,1]){
      const other=1-i,team=sides[i],panel=card("Team "+(i+1));
      panel.append(select("Team "+(i+1),[["","Choose a team"],...entries.filter(([id])=>id!==sides[other])],team,v=>{
        sides[i]=v;packages[i]=[];draw();
      }));
      if(team){
        const pool=roster(team).filter(p=>!packages.flat().some(q=>q.id===p.id));
        panel.append(field("Player pool",select("Level for team "+(i+1),[["MLB","MLB"],["MiLB","MiLB"],["","All levels"]],levels[i],v=>{levels[i]=v;draw();})));
        const eligible=pool.filter(p=>!levels[i]||FitModel.inLevel(p,levels[i]));
        const add=p=>{packages[i].push(p);draw();};
        lookup(panel,eligible,add,"Search "+clubCodes[team][0]+" players…");
        if(!packages[i].length){
          const suggestions=eligible.sort((a,b)=>Number(saved.has(profileKey(b)))-Number(saved.has(profileKey(a)))||(b.fg?.WAR??-100)-(a.fg?.WAR??-100)||b.sample-a.sample);
          panel.append(node("small","Quick picks · Saved players first"));
          for(const p of suggestions.slice(0,3))panel.append(row(identity(p),button("+ Add",()=>add(p))));
        }
        for(const p of packages[i]){
          const item=identity(p);
          const value=sides[other]?fit(p,sides[other]):null;
          item.append(node("small",sides[other]?(value==null?"Unrated":value.toFixed(1)+" fit for "+clubCodes[sides[other]][0]):"Choose a destination"));
          panel.append(row(item,button("Remove",()=>{packages[i]=packages[i].filter(q=>q!==p);draw();})));
        }
      }
      grid.append(panel);
    }
    box().append(grid);
    const result=card("Trade impact");
    result.setAttribute("aria-live","polite");
    if(packages.every(side=>side.length)){
      result.append(button(state.deal?"Replace saved trade":"Save trade",storeDeal,"fanPrimary"));
      for(const i of [0,1]){
        const id=sides[i],incoming=packages[1-i],outgoing=packages[i];
        const stats=node("div",null,"fanStats");
        const avg=incoming.map(p=>fit(p,id));
        const delta=(fn,format)=>{
          const received=incoming.map(fn),sent=outgoing.map(fn);
          if(![...received,...sent].every(Number.isFinite))return "Unknown";
          const sum=arr=>arr.reduce((a,b)=>a+b,0);
          const n=sum(received)-sum(sent);return (n>0?"+":n<0?"−":"")+format(Math.abs(n));
        };
        for(const [title,value] of [["Incoming fit",avg.every(Number.isFinite)?(avg.reduce((a,b)=>a+b)/avg.length).toFixed(1):"Unrated"],["WAR change",delta(p=>p.performanceYear===snapshot.season?p.fg?.WAR:null,n=>n.toFixed(1))],["Base pay change",delta(baseSalary,moneyShort)]]){
          const tile=node("div");tile.append(node("small",title),node("strong",value));stats.append(tile);
        }
        const heading=node("h3",orgs[id]+" receives "+incoming.map(p=>p.name).join(", "));heading.prepend(clubMark(id));result.append(heading,stats);
      }
    }else result.append(node("p","Select two teams and add at least one player from each side."));
    result.append(node("p","Incoming fit averages season scores against the current system. Changes use "+snapshot.season+" WAR and base salaries, received minus sent. Missing inputs stay unknown. This scenario ignores contract control, eligibility and cash. It does not predict acceptance."),button("Clear packages",()=>{packages=[[],[]];draw();}));
    box().append(result);
  }
  function draw(){
    box().replaceChildren();
    if(view==="home")home();
    if(view==="watch")watchlists();
    if(view==="trade")trade();
    if(preference(key)!==JSON.stringify(state)&&!preference(key)&&(state.lists.length||state.teams.length||state.deal))box().append(node("p","Storage unavailable. Changes may only last this session."));
  }
  return {draw,start,openClub};
})();
