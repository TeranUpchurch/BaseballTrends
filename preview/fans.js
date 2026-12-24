"use strict";

// Personal state contains only browser-local preferences and stable IDs.
const FanDesk=(()=>{
  const key="bt.fans.v1";
  // Recover independent preferences from older saves. Do not persist repairs on page load.
  const validTeam=id=>["string","number"].includes(typeof id)&&Object.hasOwn(window.currentFit?.orgs||{},id);
  function readState(raw){
    let state;
    try{state=JSON.parse(raw);}catch{}
    if(!state||typeof state!=="object"||Array.isArray(state))state={};
    state.teams=Array.isArray(state.teams)?[...new Set(state.teams.filter(validTeam).map(String))]:[];
    state.lists=(Array.isArray(state.lists)?state.lists:[])
      .filter(list=>typeof list?.name==="string"&&Array.isArray(list.keys))
      .map(list=>({...list,keys:[...new Set(list.keys.filter(id=>typeof id==="string"))]}));
    return state;
  }
  let stored=preference(key),state=readState(stored),writeFailed=false,conflict=false;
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
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function persist(field){
    // Storage events may still be queued when a background tab resumes.
    const raw=preference(key);
    conflict=false;
    if(raw!==stored){
      const latest=readState(raw);
      conflict=!same(latest[field],readState(stored)[field]);
      if(!conflict)latest[field]=state[field];
      if(!same(state.lists,latest.lists))listIndex=-1;
      state=latest;
      stored=raw;
      if(conflict){listIndex=-1;return;}
    }
    const value=JSON.stringify(state);
    remember(key,value);
    stored=preference(key);
    writeFailed=stored!==value;
  }
  function syncTabs(eventKey,shortlist){
    if(shortlist)shortlistFailed=false;
    let lists=false,teams=false,deal=false;
    if(eventKey===key||eventKey===null){
      const raw=preference(key);
      if(raw!==stored){
        const next=readState(raw),selected=state.lists[listIndex];
        lists=!same(state.lists,next.lists);
        teams=!same(state.teams,next.teams);
        deal=!same(state.deal,next.deal);
        // Live search callbacks hold the current list object.
        if(!lists)next.lists=state.lists;
        else if(selected){
          const matches=next.lists.filter(l=>l.name===selected.name);
          const unique=state.lists.filter(l=>l.name===selected.name).length===1;
          listIndex=unique&&matches.length===1?next.lists.indexOf(matches[0]):-1;
        }
        state=next;
        stored=raw;
      }
    }
    if(view==="home"&&box().querySelector(".fanBar")&&(lists||teams||shortlist||eventKey==="bt.startClub"||eventKey===null)){
      redrawHome();
    }
    if(view==="trade"&&deal)refreshSavedTrade();
    if(view==="watch"&&(lists||shortlist)){
      const name=$("watchName"),search=$("watchSearch");
      if(!name||!search)return;
      const active=document.activeElement;
      draw();
      for(const [old,input] of [[name,$("watchName")],[search,$("watchSearch")]]){
        input.value=old.value;
        if(input.value)input.dispatchEvent(new Event("input"));
        if(active===old){
          input.focus({preventScroll:true});
          input.setSelectionRange(old.selectionStart,old.selectionEnd);
        }
      }
    }
  }
  const known=()=>players.filter(p=>p.discoverable!==false);
  const roster=team=>snapshot.players.filter(p=>p.org===Number(team)&&!p.free&&p.discoverable!==false);
  let sortedMoves;
  const moves=()=>sortedMoves??=[...(snapshot.transactions||[])].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
  const groups=new Map();
  function fit(p,id){
    if(view==="home"){
      if(dashboardWars&&p.free&&!p.international)return clubFits.get(Number(id)).get(p)??null;
      if(dashboardRadar)return dashboardRadar(p,Number(id));
      const pool=getGroups(p,"system",latestDate,"complete","all");
      return WideFit.match(p,Number(id),pool,{})?.score??null;
    }
    return seasonFit(p,id);
  }
  function seasonFit(p,id){
    if(!groups.has(p.role))groups.set(p.role,FitModel.buildGroups(snapshot.players,p.role,"season"));
    return FitModel.compare(p,Number(id),groups.get(p.role),"season",-1)?.score??null;
  }
  function score(n){
    const value=node("strong",n==null?"Unrated":n.toFixed(1),"fanScore");
    value.title=view==="home"?"All metrics fit out of 100":"Season fit out of 100";return value;
  }
  function identity(p){
    const block=node("div");
    block.append(personLink(p),node("small",[displayRole(p),p.level,p.performanceYear,p.free?"Free agent":orgs[p.org]||p.internationalTeam].filter(Boolean).join(" · ")));
    return block;
  }
  const previous=new Map();
  function timeline(parent,items,topic,limit=12){
    if(topic&&items.length){
      const marker="bt.seen."+topic;
      if(!previous.has(marker))previous.set(marker,preference(marker));
      const seen=previous.get(marker);
      const count=seen?items.filter(t=>t.date>seen).length:0;
      if(count)parent.append(node("strong",count+" since "+seen,"fanScore"));
      remember(marker,items[0].date);
    }
    if(!items.length)parent.append(node("p","No moves in the current transaction window."));
    for(const t of items.slice(0,limit)){
      const line=node("div",null,"fanEvent");
      line.append(node("small",t.date+" · "+t.type),node("div",t.description||t.name));parent.append(line);
    }
  }
  let shortlistFailed=false;
  function redrawHome(){
    const root=box(),active=document.activeElement;
    const expanded=[...root.querySelectorAll(".teamTools[open],.dailyPrefs[open]")].map(el=>el.className);
    const attr=["data-save","data-brief-key","aria-label","id"].find(a=>active?.hasAttribute(a));
    const selector=attr&&root.contains(active)?active.localName+"["+attr+'="'+CSS.escape(active.getAttribute(attr))+'"]':null;
    const index=selector?[...root.querySelectorAll(selector)].indexOf(active):-1;
    draw();
    for(const cls of expanded){
      const details=root.getElementsByClassName(cls)[0];
      if(details)details.open=true;
    }
    if(index>=0)root.querySelectorAll(selector)[index]?.focus({preventScroll:true});
  }
  function toggleSaved(p){
    shortlistFailed=!toggleShortlist(p);
    if(view==="home")redrawHome();else draw();
  }
  function save(p){
    const id=profileKey(p);
    const b=button(saved.has(id)?"Saved":"+ Save",()=>toggleSaved(p));
    b.dataset.save=id;
    b.setAttribute("aria-label",(saved.has(id)?"Unsave ":"Save ")+p.name);return b;
  }
  let dailyScope="team",dailyRange="";
  const dailyKey=id=>"bt.daily.v1."+id;
  function briefingDate(panel,date,prior,fits=false){
    const updated=snapshot.refresh?.asOf||date;
    const label=fits?"Available at publication":prior?"Since "+prior.date:"Recent highlights · 7 days";
    panel.append(node("small","Published "+updated+" · "+label,"briefDate"));
    if(DailyBoard.stale(snapshot.refresh?.completedAt)){
      panel.append(node("small","Refresh overdue. These updates reflect the last published roster.","briefWarning"));
    }
    if(!fits&&!snapshot.transactions?.length){
      panel.append(node("small","Transaction data unavailable for this snapshot.","briefWarning"));
    }
  }
  // Keep the return point on this history entry, never in the dated observations.
  function handoff(label,key,open,cls,playerRole){
    const kind=key.split("/")[0];
    const action=button(label,leave,cls);
    action.dataset.briefKey=key;
    function leave(){
      if(view!=="home"||!action.isConnected||action.closest("[hidden]")||pendingNavigation?.isConnected)return;
      // The destination must render synchronously before we can annotate it
      // and attach the return action. Market links already have both indexes.
      if(snapshot.peerAssets&&(["move","need","trade"].includes(kind)||snapshot.peerAssets[playerRole]))
        return withPeers(leave,playerRole);
      if(kind==="trade"&&snapshot.models)return withModels(leave,()=>action.focus({preventScroll:true}));
      const brief={team,need,briefingTab,freshLevel,dailyScope,dailyRange,leagueTab,leagueScope,leagueLevel,key,y:scrollY,
        shown:box().querySelectorAll(".briefStory,.briefLine").length};
      history.replaceState({...history.state,brief},"");
      const panel=open();
      if(!panel)return;
      const back=button("← Back to briefing",()=>history.back(),"briefBack");
      if(panel===$("detailTabs"))panel.before(back);else panel.prepend(back);
      panel.scrollTop=0;
      back.focus({preventScroll:true});
      (panel===$("detailTabs")?back:panel).scrollIntoView({block:"start",behavior:"instant"});
    }
    return action;
  }
  function restoreBrief(brief){
    const root=box();
    while(root.querySelectorAll(".briefStory,.briefLine").length<brief.shown){
      const more=root.querySelector(".briefMore");
      if(!more)break;
      more.click();
    }
    const action=[...root.querySelectorAll("[data-brief-key]")].find(b=>b.dataset.briefKey===brief.key);
    requestAnimationFrame(()=>{
      if(view!=="home")return;
      action?.focus({preventScroll:true});
      window.scrollTo({top:brief.y,behavior:"instant"});
    });
  }
  function revealRow(){
    const line=$("list").querySelector('[aria-pressed="true"]');
    line?.scrollIntoView({block:"nearest",behavior:"instant"});
    return $("inspect");
  }
  function showMove(move,selectedTeam=team){
    const club=[move.fromOrg,move.toOrg].find(id=>id==selectedTeam)||move.toOrg||move.fromOrg;
    openClubView(club,"transactions","",{move:move.id});
    if(lastRows[chosen]?.transaction?.id!==move.id){
      chosen=null;showDetail();
      $("name").textContent=move.name;
      $("detail").replaceChildren(node("p",move.date+" · "+(move.description||move.type)));
    }
    return revealRow();
  }
  function showFit(p,club=team){
    if(!p.free||p.org||p.discoverable===false){
      const move=moves().find(m=>m.playerId===p.id);
      if(move)return showMove(move);
      return null;
    }
    openClubView(club,"market",p.role,{key:profileKey(p),market:FitModel.inLevel(p,"mlb")?"mlb":"milb"});
    if(!lastRows[chosen]||profileKey(lastRows[chosen].player)!==profileKey(p)){
      chosen=null;showDetail();
      $("detail").replaceChildren(node("p",p.name+" is unavailable in this market."));
    }
    return revealRow();
  }
  function showNeed(change,since,date){
    pool="free";goClub("needs",team,change.pos);
    const panel=box().querySelector(".needDetail");
    const unit=["SP","RP"].includes(change.pos)?" BF":" PA";
    for(const [day,g] of [[since,change.then],[date,change.now]]){
      if(!g)continue;
      const text=day+" · "+g.score+"/100 need · "+g.count+" players · "+g.sample+unit+
        (g.thin?" · Limited coverage":"");
      panel.querySelector("p").before(node("small",text,"needObservation"));
    }
    return panel;
  }
  function showTarget(deal){
    const {a,b,id}=deal;
    ClubStudy.open("watch",a.p);
    goClub("strategy",team);
    const panel=card("Trade watch · "+clubCodes[id][0]+" → "+clubCodes[team][0]);
    panel.append(identity(a.p),node("small",a.fit.toFixed(1)+" season fit · Hypothetical return for "+b.p.name),
      button("Try deal",()=>tryDeal(deal)));
    const tabs=box().querySelector(".studyTabs");
    if(tabs)tabs.after(panel);else box().prepend(panel);
    return panel;
  }
  function storyList(root,stories,limit=3,since){
    const code=id=>clubCodes[id]?.[0];
    const item=story=>{
      const {kind,date,move,change,deal}=story;
      let tag,title,detail="",open;
      if(kind==="move"){
        const player=story.player;
        tag=story.saved?"Saved player":story.formerFit?"Previous top fit":story.late?"Late report":"Move";
        const from=code(move.fromOrg),to=code(move.toOrg);
        const route=from&&to&&from!==to?from+" → "+to:to||from;
        title=(move.name||player?.name||"Player")+" "+story.verb;
        const destination=move.type==="Signed as Free Agent"&&to;
        if(destination)title+=" with "+to;
        detail=[destination?"":route,story.saved&&story.late?"Late report":""].filter(Boolean).join(" · ");
        open=()=>showMove(move);
      }else if(kind==="need"){
        tag="Team need";
        title=change.pos+" need "+(change.delta>0?"rose":"fell")+" by "+Math.abs(change.delta);
        detail=change.then.score+" → "+change.now.score+" / 100";
        open=()=>showNeed(change,since,date);
      }else if(kind==="fit"&&story.org){
        tag="Best fit · "+story.player.level;
        title=story.player.name+" → "+code(story.org);
        detail=story.score.toFixed(1)+" fit · "+story.metrics+" shared metrics";
        open=()=>showFit(story.player,story.org);
      }else if(kind==="fit"){
        tag=story.verified?"Free agent":"New listing";
        title=story.player.name+" "+story.verb;
        detail=story.score.toFixed(1)+" fit · "+story.player.level;
        open=()=>showFit(story.player);
      }else{
        tag="Trade idea";
        title=deal.a.p.name+(story.previous?" rose to #":" entered at #")+story.rank;
        detail=story.previous?"From #"+story.previous:"Hypothetical swap";
        open=()=>showTarget(deal);
      }
      const action=handoff("",kind+"/"+(move?.id??story.id),open,"briefStory");
      const text=node("span");
      text.append(node("small",tag+" · "+date),node("strong",title));
      if(detail)text.append(node("span",detail));
      const arrow=node("span","→");arrow.setAttribute("aria-hidden","true");
      action.append(text,arrow);
      return action;
    };
    let shown=0;
    function expand(){
      const first=shown;
      const end=Math.min(stories.length,first?first+6:limit);
      for(;shown<end;shown++)root.append(item(stories[shown]));
      if(first)root.querySelectorAll(".briefStory")[first].focus();
      if(shown<stories.length){
        const more=button("Show more · "+(stories.length-shown),()=>{more.remove();expand();},"briefMore");
        root.append(more);
      }
    }
    expand();
  }
  let leagueTab="moves",leagueScope="all",leagueLevel="mlb";
  const trackedPlayers=()=>new Set([...saved,...state.lists.flatMap(list=>list.keys)]);
  const leagueCache=new WeakMap();
  async function leagueFits(pool,clubs,progress){
    const rows=[],scope=clubs?[...clubs].sort().join(","):"all";
    let start=performance.now();
    for(const player of pool){
      if(!player.free||player.org||!(player.sample>=100)||!player.ranks?.length)continue;
      if(performance.now()-start>16){
        await new Promise(resolve=>setTimeout(resolve,0));
        if(!progress.isConnected)return null;
        start=performance.now();
      }
      const cached=leagueCache.get(player);
      let match=cached?.match;
      if(cached?.scope!==scope){
        const groups=getGroups(player,"system",latestDate,"complete","all");
        match=WideFit.bestDetail(groups,player,{},null,{clubs,minimum:10});
        leagueCache.set(player,{scope,match});
      }
      if(match)rows.push({...match,kind:"fit",player,date:snapshot.dates[latestDate],id:profileKey(player)});
    }
    return rows.sort((a,b)=>b.score-a.score||b.metrics-a.metrics||a.player.name.localeCompare(b.player.name));
  }
  function leagueBrief(brief){
    const date=snapshot.dates[latestDate];
    const panel=card("Around the league","leagueBrief");
    const pool=known().filter(p=>!p.international);
    const byId=new Map(pool.map(p=>[p.id,p]));
    const followed=new Set(state.teams.filter(clubs).map(Number));
    const keys=trackedPlayers(),watched=new Set([...keys].map(key=>Number(key.split("/")[0])));
    const bar=node("div",null,"fanBar"),tabs=node("div",null,"briefTabs");
    tabs.setAttribute("role","group");tabs.setAttribute("aria-label","League briefing");
    for(const [value,label] of [["moves","Recent moves"],["fits","Free-agent fits"]]){
      const b=button(label,()=>{leagueTab=value;display();});
      b.dataset.tab=value;tabs.append(b);
    }
    bar.append(tabs,select("League feed",[["all","Everyone"],["followed","Following"],["saved","Saved players"]],
      leagueScope,v=>{leagueScope=v;display();}),
      select("Player level",[["all","Both"],["mlb","MLB"],["milb","MiLB"]],
        leagueLevel,v=>{leagueLevel=v;display();}));
    const list=node("div",null,"leagueStories"),info=node("div");
    list.setAttribute("aria-live","polite");
    panel.append(bar,info,list);
    async function display(){
      dismissPeerStatus();
      const fits=leagueTab==="fits";
      for(const b of tabs.children)b.setAttribute("aria-pressed",String(b.dataset.tab===leagueTab));
      info.replaceChildren();list.replaceChildren();
      briefingDate(info,date,null,fits);
      const following=leagueScope==="followed",savedOnly=leagueScope==="saved";
      if(following&&!followed.size||savedOnly&&!keys.size){
        list.append(node("p",following?"Choose a team below and follow it to fill this feed.":"Save a player or add one to a watchlist to fill this feed."));
        return;
      }
      const level=p=>leagueLevel==="all"||p&&FitModel.inLevel(p,leagueLevel);
      let stories;
      if(fits){
        const guide=node("details",null,"coverageGuide");
        guide.append(node("summary","How these fits are ranked"),
          node("p","Each free agent appears once with the highest fit among the teams in this view. Fit measures similarity on a 100-point scale."),
          node("p","Requires 100 plate appearances or batters faced and at least 10 shared metrics. Each metric needs three or more teammates in the same role."));
        info.append(guide);
        const progress=node("p","Comparing free agents…");
        list.append(progress);
        stories=await leagueFits(pool.filter(p=>level(p)&&(!savedOnly||keys.has(profileKey(p)))),following?followed:null,progress);
        if(!stories||!list.contains(progress))return;
        progress.remove();
      }else{
        const events=moves().filter(t=>level(byId.get(t.playerId))&&(!savedOnly||watched.has(t.playerId))&&
          (!following||followed.has(t.fromOrg)||followed.has(t.toOrg)));
        stories=DailyBoard.highlights({events,date,watched});
        for(const story of stories)story.player=byId.get(story.id);
        if(leagueLevel!=="all")info.append(node("small","Filtered by current player level. Moves without a player profile are excluded."));
      }
      if(stories.length)storyList(list,stories);
      else list.append(node("p",fits?"No available players meet these filters and coverage requirements.":"No matching major moves in the last seven days."));
    }
    display().then(()=>{if(brief&&panel.isConnected)restoreBrief(brief);});
    return panel;
  }
  let briefingTab="highlights",freshLevel="all";
  function dashboardSignals(panel,controls,caption,body,{memo,available,swaps,relevant,trackedIds,byPlayer}){
    const cutoff=DailyBoard.daysBefore(memo.current.date,29);
    const {fresh,trades,needs,since}=DailyBoard.signals(memo.prior,memo.current,available,cutoff);
    const rising=trades.filter(t=>t.rising);
    const changed=needs.filter(n=>n.delta!=null&&n.delta!==0);
    const date=memo.current.date;
    const firstDay=DailyBoard.daysBefore(date,6);
    const fitRows=fresh.map(p=>({player:p,score:fit(p,team)}));
    // A previous top fit can sign elsewhere without involving a followed club.
    const gone=new Set((memo.prior?.top||[]).map(([key])=>Number(key.split("/")[0])));
    for(const p of available)gone.delete(p.id);
    const exits=gone.size?moves().filter(t=>gone.has(t.playerId)&&t.date>memo.prior.date&&
      t.type==="Signed as Free Agent"&&clubs(t.toOrg)&&!relevant.includes(t)):[];
    const stories=DailyBoard.highlights({
      events:relevant.concat(exits),watched:trackedIds,club:Number(team),date,prior:memo.prior,needs,
      fits:fitRows.filter(({player})=>since||player.marketEvent?.[0]>=firstDay),
      trades:rising.map(t=>({...t,deal:swaps[t.rank-1]}))
    });
    for(const story of stories)if(story.kind==="move"){
      story.player=byPlayer.get(story.id);
      story.formerFit=gone.has(story.id);
    }
    const tabs=node("div",null,"briefTabs");
    tabs.setAttribute("role","group");
    tabs.setAttribute("aria-label","Daily briefing sections");
    const content=node("div",null,"briefContent");
    const sections=[["highlights","Highlights"],["moves","Moves"],["needs","Needs",changed.length],["free","Free agents",fresh.length],["trades","Trade ideas",rising.length]];
    for(const [key,label,count] of sections){
      const b=button(label,()=>{briefingTab=key;show();});
      b.dataset.tab=key;
      if(count){
        b.append(node("span",count));
        b.setAttribute("aria-label",label+" · "+count);
      }
      tabs.append(b);
    }
    panel.insertBefore(tabs,controls);
    panel.append(content);
    function show(){
      dismissPeerStatus();
      const showMoves=briefingTab==="moves";
      for(const b of tabs.children)b.setAttribute("aria-pressed",String(b.dataset.tab===briefingTab));
      for(const el of [controls,caption,body])el.hidden=!showMoves;
      content.hidden=showMoves;
      content.replaceChildren();
      if(showMoves)return;
      const note=text=>content.append(node("small",text));
      const line=(label,value)=>{
        const item=node("div",null,"briefLine");
        item.append(label,value);content.append(item);return item;
      };
      function more(items,limit,render){
        let i=0;
        function expand(){
          const end=Math.min(items.length,i+limit);
          for(;i<end;i++)render(items[i]);
          if(i<items.length){
            const next=button("Show more · "+(items.length-i),()=>{next.remove();expand();});
            next.classList.add("briefMore");content.append(next);
          }
        }
        expand();
      }
      if(briefingTab==="highlights"){
        if(!stories.length){
          const visible=DailyBoard.select(relevant,memo.current.date,since?"new":"7",memo.prior);
          if(visible.length)note("No highlights. See Moves for other roster activity.");
          else if(!needs.some(n=>n.then)&&since)note("More depth data is needed to compare position needs.");
          else if(moves().length)note(since?"No new highlights since your last visit.":"No recent highlights for this club.");
        }else storyList(content,stories,3,since);
        if(!since&&memo.current.definition)note("Visit after the next update to see changes.");
      }else if(briefingTab==="free"){
        note(since?"New or available again since "+since+" · MLB + MiLB":"Available now · Dated market entries in the last 30 days");
        const level=select("New free agent level",[["all","All domestic levels"],["mlb","MLB only"],["milb","MiLB only"]],freshLevel,value=>{
          freshLevel=value;show();content.querySelector("select").focus({preventScroll:true});
        });
        content.append(level);
        const matches=fitRows.filter(({player})=>FitModel.inLevel(player,freshLevel));
        if(!matches.length)content.append(node("p",fresh.length?"No new free agents in this selection. Try all domestic levels.":since?"No new free agents since your last visit.":"No new free agents with recent event dates."));
        matches.sort((a,b)=>(b.score??-1)-(a.score??-1)||a.player.name.localeCompare(b.player.name));
        more(matches,4,({player:p,score:n})=>{
          const info=identity(p),event=p.marketEvent;
          info.append(node("small",event?event[1]+" · "+event[0]:"New listing · Event date unknown"));
          const g=depths()[team][Office.position(p)];
          if(g)info.append(node("small",g.pos+" need #"+g.rank+" of 30"));
          const aside=node("div");aside.append(handoff(n==null?"Unrated":n.toFixed(1)+" fit","fit/"+profileKey(p),()=>showFit(p),"fanScore"),save(p));
          line(info,aside);
        });
        note("All-metric fit out of 100. A new listing can reflect a coverage update.");
        content.append(handoff("Browse this market","market",()=>{
          openClubView(team,"market","",{market:freshLevel==="all"?"domestic":freshLevel});
          return $("list").closest(".board");
        }));
      }else if(briefingTab==="trades"){
        note(since?(rising.length?rising.length+" rising or new in the top ten since "+since:"No new or rising targets since "+since+" · Current leaders"):"Current trade ideas · Changes appear after your next daily update");
        const list=rising.length?rising:trades;
        if(!list.length)content.append(node("p","No matching swaps with enough depth and value data."));
        more(list,3,({rank,previous,rising})=>{
          const deal=swaps[rank-1],{a,b,id}=deal;
          const info=identity(a.p);
          const movement=rising?(previous?" · Up from #"+previous:" · New to top ten"):"";
          info.append(node("small","#"+rank+movement+" · "+a.fit.toFixed(1)+" season fit","dailyChange"));
          info.append(node("small",a.k+" need #"+depths()[team][a.k].rank+" · "+clubCodes[id][0]+" needs "+b.k));
          const send=node("small","Offer ");send.append(personLink(b.p));info.append(send);
          info.append(handoff("Trade watch","trade/"+a.p.id,()=>showTarget(deal)));
          line(info,button("Try deal",()=>tryDeal(deal)));
        });
        note("Hypothetical swaps, one per club. Ranked by need gaps (40%), value balance (40%) and season fit (20%). Availability unconfirmed.");
        content.append(button("All trade partners",()=>{partnerPosition="";goClub("partners",team);}));
      }else{
        note(since?"Need changes since "+since+" · Higher means thinner":"Current needs · Changes appear after your next daily update");
        if(since&&!changed.length)note(needs.some(n=>n.then)?"Comparable need scores are unchanged.":"No comparable need scores yet.");
        more(needs,4,({pos,now,then,delta})=>{
          const info=node("div");
          info.append(node("strong",pos+" · #"+now.rank+" of 30"));
          const diff=then?then.score+" → "+now.score+" · "+(delta>0?"Need up "+delta:delta<0?"Need down "+(-delta):"Steady"):now.score+" / 100";
          info.append(node("small",diff,"dailyChange"));
          const unit=["SP","RP"].includes(pos)?" BF":" PA";
          const describe=g=>g.count+(g.count===1?" player · ":" players · ")+g.sample+unit+" · "+(g.war==null?"WAR unavailable":g.war.toFixed(1)+" WAR");
          if(then&&(describe(then)!==describe(now)||now.rank!==then.rank)){
            info.append(node("small","Was #"+then.rank+" · "+describe(then)));
          }
          info.append(node("small",describe(now)+(now.thin?" · Limited data":"")));
          line(info,handoff("Explore "+pos,"need/"+pos,()=>showNeed({pos,then,now},since,date)));
        });
        note("Current MLB roster · Relative workload (55%) and WAR (45%). Other clubs’ moves can change a rank.");
      }
    }
    show();
  }
  function briefing(clubEvents,tracked,board){
    const date=snapshot.dates[latestDate];
    const trackedIds=new Set([...tracked].map(k=>Number(k.split("/")[0])));
    const followed=new Set([team,...state.teams].map(Number));
    const byPlayer=new Map(known().filter(p=>!p.international).map(p=>[p.id,p]));
    const relevant=moves().filter(t=>trackedIds.has(t.playerId)||followed.has(t.fromOrg)||followed.has(t.toOrg));
    const available=snapshot.players.filter(p=>p.free&&!p.org&&p.discoverable!==false);
    const swaps=swapIdeas(team).sort((a,b)=>b.index-a.index).slice(0,10);
    const signals=DailyBoard.capture(available,swaps.map(d=>profileKey(d.a.p)),depths()[team]);
    const top=board.slice(0,5).map(([p,n])=>[profileKey(p),Number(n.toFixed(1))]);
    const memo=DailyBoard.update(preference(dailyKey(team)),date,relevant,top,signals,{
      season,club:Number(team),completedAt:snapshot.refresh?.completedAt,teams:[...followed],players:[...trackedIds]
    });
    if(memo)remember(dailyKey(team),JSON.stringify(memo));
    const prior=memo?.prior;
    const panel=card("Daily briefing","dailyBrief");
    briefingDate(panel,date,prior);
    if(!memo)panel.append(node("small","An older snapshot is open. Your newer visit is preserved."));
    if(memo&&preference(dailyKey(team))!==JSON.stringify(memo))panel.append(node("small","History could not be saved in this browser."));
    const controls=node("div",null,"fanBar");
    const body=node("div");
    const caption=node("small");
    caption.setAttribute("role","status");
    const scope=select("Briefing feed",[["team",clubCodes[team][0]+" moves"],["tracked","Saved players"],["all","All followed + saved"]],dailyScope,value=>{
      dailyScope=value;display();
    });
    const periods=[["7","Last 7 days"],["30","Last 30 days"]];
    if(prior)periods.unshift(["new","Since "+prior.date]);
    const period=select("Briefing window",periods,periods.some(([k])=>k===dailyRange)?dailyRange:periods[0][0],value=>{
      dailyRange=value;display();
    });
    controls.append(scope,period);
    panel.append(controls,caption,body);
    function display(){
      const pool=dailyScope==="team"?clubEvents:dailyScope==="tracked"?relevant.filter(t=>trackedIds.has(t.playerId)):relevant;
      const items=DailyBoard.select(pool,date,period.value,prior);
      const arrivals=items.filter(t=>t.arrival).length;
      caption.textContent=items.length+" move"+(items.length===1?"":"s")+" · "+arrivals+" arrival"+(arrivals===1?"":"s")+" · through "+date;
      body.replaceChildren();
      if(period.value==="new"&&items.some(t=>t.date<prior.date)){
        body.append(node("small","Includes newly reported moves with earlier transaction dates."));
      }
      if(!items.length){
        const empty=dailyScope==="tracked"&&!trackedIds.size;
        body.append(node("p",empty?"Save a player to follow his moves here.":!moves().length?"Transaction data unavailable.":pool.length?"No moves in this window. Try a different date range.":"No moves for this feed."));
        if(empty)body.append(button("Browse free agents",()=>openClubView(team,"market")));
        else if(period.value!=="30")body.append(button("Show last 30 days",()=>{period.value="30";period.onchange();}));
      }
      const grouped=DailyBoard.group(items);
      let shown=0;
      function more(){
        const stop=Math.min(grouped.length,shown+5);
        for(;shown<stop;shown++){
          const group=grouped[shown],t=group.find(e=>e.arrival)||group[0],p=byPlayer.get(t.playerId);
          const line=node("details",null,"dailyEvent"),title=node("summary");
          const label=id=>clubCodes[id]?.[0];
          const route=[...new Set([label(t.fromOrg),label(t.toOrg)].filter(Boolean))].join(" → ");
          title.append(node("strong",t.name||p?.name||"Roster move"),node("small",t.date.slice(5)+" · "+t.type+(route?" · "+route:"")+(group.length>1?" · +"+(group.length-1)+" more":"")));
          if(trackedIds.has(t.playerId))title.prepend(node("span","Saved","dailyTag"));
          line.append(title,...group.map(e=>node("p",e.description||e.type)));
          const links=node("div",null,"fanBar");
          if(p)links.append(personLink(p));
          for(const id of new Set(group.flatMap(e=>[e.fromOrg,e.toOrg])))if(clubs(id))links.append(teamLink(id));
          line.append(links);body.append(line);
        }
        if(stop<grouped.length){
          const next=button("More moves",()=>{next.remove();more();});
          body.append(next);
        }
      }
      more();
    }
    display();
    dashboardSignals(panel,controls,caption,body,{memo:memo||{current:{date,signals}},available,swaps,relevant,trackedIds,byPlayer});
    return {panel,prior,changes:DailyBoard.changes(memo)};
  }
  let team="",need="";
  function radarPlayers(tracked){
    return tracked.size?known().filter(p=>tracked.has(profileKey(p))):[];
  }
  // Forecast changes and the move feed cover the entire watchlist. Only
  // players shown on the dashboard need comparison metrics at startup.
  const visibleRadar=watching=>watching.slice(0,6);
  const needsRadar=p=>!dashboardRadar&&(!p.free||p.international)&&snapshot.peerAssets?.[p.role];
  function missingDashboardRoles(){
    return [...new Set(visibleRadar(radarPlayers(trackedPlayers())).filter(needsRadar).map(p=>p.role))];
  }
  function renderRadar(watch,watching,club){
    let pending=[];
    for(const p of visibleRadar(watching)){
      if(!needsRadar(p)){
        watch.append(row(identity(p),score(fit(p,club))));
        continue;
      }
      const slot=node("small","\u2026");
      watch.append(row(identity(p),slot));
      pending.push({p,slot});
    }
    if(!pending.length)return;
    const status=node("div",null,"radarStatus");
    status.setAttribute("role","status");
    watch.append(status);
    const current=()=>view==="home"&&watch.isConnected;
    function showReady(){
      if(!current())return;
      pending=pending.filter(({p,slot})=>{
        if(needsRadar(p))return true;
        slot.replaceWith(score(fit(p,club)));
        return false;
      });
    }
    async function load(){
      status.replaceChildren(node("small","Loading saved fits\u2026"));
      if(snapshot.radarAsset)await refreshRadar();
      if(!current())return;
      showReady();
      const roles=[...new Set(pending.map(({p})=>p.role))];
      await Promise.all(roles.map(role=>loadPeers(role).then(showReady,()=>{})));
      if(!current())return;
      if(!pending.length){status.remove();return}
      status.replaceChildren(node("small","Some saved fits are unavailable. "),button("Retry",()=>{
        pending[0].slot.parentElement.querySelector("a")?.focus({preventScroll:true});
        load();
      }));
    }
    // The parent is attached at the end of home(). Never redraw the briefing
    // or overwrite the saved observation when only these scores arrive.
    queueMicrotask(()=>{if(current())load()});
  }
  function openClub(id){
    briefingTab="highlights";team=String(id);navigate("home",false,true,team);
  }
  function forecastChanges(watch,watching,prior,restore){
    if(!prior||!snapshot.historyAssets?.length)return;
    const eligible=watching.filter(p=>!p.international&&prior.scope?.players?.includes(p.id));
    if(!eligible.length)return;
    const date=snapshot.dates[latestDate];
    const results=node("div",null,"forecastChanges");
    results.setAttribute("aria-live","polite");
    const check=button("Check prediction changes",load);
    watch.append(check,results);
    if(restore)return load();
    async function load(){
      check.disabled=true;
      results.replaceChildren(node("small","Checking saved forecasts…"));
      const forecasts=await Promise.allSettled(eligible.map(readForecastHistory));
      results.replaceChildren();
      let compared=0,failed=0,incompatible=0;
      forecasts.forEach((result,i)=>{
        if(result.status==="rejected"){failed++;return;}
        const rows=result.value;
        const current=rows?.[0],before=rows?.find(r=>forecastDate(r[0])===prior.date);
        if(!before||forecastDate(current[0])!==date)return;
        if(before.length!==current.length||forecastVersion(before)!==forecastVersion(current)){
          incompatible++;
          return;
        }
        const from=before[1][0]?.[0],to=current[1][0]?.[0];
        if(!clubs(from)||!clubs(to))return;
        compared++;
        if(from===to)return;
        const p=eligible[i],model=current.length===3?"Combined · No return bonus":"Trade · Control & payroll";
        const action=handoff("","forecast/"+profileKey(p),()=>{
          pickPlayer(p);
          const tab=[...$("detailTabs").children].find(b=>b.dataset.history);
          tab.dataset.since=prior.date;
          tab.click();
          return $("detailTabs");
        },"briefStory",p.role);
        const text=node("span");
        text.append(node("small",model+" · "+prior.date+" → "+date),
          node("strong",p.name+" · "+clubCodes[from][0]+" → "+clubCodes[to][0]));
        action.append(text,node("span","→"));results.append(action);
      });
      if(!results.childElementCount&&compared)results.append(node("small","No first picks changed since "+prior.date+"."));
      if(incompatible)results.append(node("small","Skipped "+incompatible+" · Market or model version differs between visits. Check the player’s prediction history for details."));
      if(!compared&&!incompatible&&!failed)results.append(node("small","No matching forecasts for both visits."));
      if(failed){
        results.append(node("small",failed+" histories unavailable."));
        check.textContent="Retry prediction changes";check.disabled=false;
      }else check.remove();
    }
  }
  function home(){
    const brief=history.state?.brief;
    if(brief){
      ({team,need,briefingTab,freshLevel,dailyScope,dailyRange,leagueTab,leagueScope,leagueLevel}=brief);
      history.replaceState({...history.state,brief:null},"");
      if(team&&!brief.key.startsWith("forecast/"))queueMicrotask(()=>restoreBrief(brief));
    }
    const route=location.hash.split("/")[1];
    const activeTeam=clubs(route)?route:route==="league"?"":team||state.teams[0]||"";
    if(activeTeam!==team)briefingTab="highlights";
    team=activeTeam;
    const bar=node("div",null,"fanBar");
    bar.append(select("Dashboard team",[["","All teams"],...entries],team,id=>{
      const switchTeam=()=>{
        briefingTab="highlights";team=id;history.replaceState(null,"","#home/"+(id||"league"));draw();
      };
      if(!id&&snapshot.peerAssets){
        bar.querySelector("select").value=team;
        return withPeers(switchTeam);
      }
      dismissPeerStatus();
      switchTeam();
    }));
    if(team){
      const follows=state.teams.includes(team);
      const notice=node("span",null,"startNotice");
      notice.setAttribute("role","status");
      const pinned=()=>preference("bt.startClub")===team;
      const updatePin=()=>{
        const selected=pinned();
        pin.textContent=selected?"Start here ✓":"Start here";
        pin.setAttribute("aria-pressed",String(selected));
        pin.title=selected?"Switch startup back to the free agent market":"Open this dashboard on startup";
      };
      const pin=button("",()=>{
        const next=pinned()?null:team;
        remember("bt.startClub",next);
        notice.textContent=preference("bt.startClub")!==next?"Browser storage unavailable.":"";
        updatePin();
      },"startClub");
      pin.setAttribute("aria-label","Start here · "+orgs[team]);
      updatePin();
      const follow=button(follows?"Following ✓":"+ Follow team",()=>{
        state.teams=follows?state.teams.filter(t=>t!==team):[team,...state.teams];
        persist("teams");redrawHome();
      },follows?"":"fanPrimary");
      follow.id="followTeam";
      follow.setAttribute("aria-pressed",String(follows));
      bar.append(follow,pin,notice);
    }
    for(const id of state.teams.filter(clubs)){
      const b=button(clubCodes[id][0],()=>openClub(id));b.title=orgs[id];b.setAttribute("aria-pressed",String(team===id));bar.append(b);
    }
    box().append(bar);
    if(!team){
      box().append(leagueBrief(brief));
      const grid=node("div",null,"fanClubs");
      for(const [id,name] of entries){
        const b=button(name,()=>openClub(id));b.prepend(clubMark(id));grid.append(b);
      }
      box().append(grid);return;
    }
    const members=roster(team),events=moves().filter(t=>t.toOrg==team||t.fromOrg==team);
    const hero=card(null,"fanHero");
    hero.style.setProperty("--team",clubCodes[team][1]);
    hero.append(node("h2",orgs[team]));
    hero.dataset.code=clubCodes[team][0];
    const major=members.filter(p=>p.level==="MLB").length;
    hero.append(node("p",major+" MLB profiles · "+(members.length-major)+" other levels"));
    const tools=node("details",null,"teamTools");
    tools.append(node("summary","Team tools"));
    const actions=node("div",null,"fanBar");
    actions.append(teamLink(team),button("Free agents",()=>openClubView(team,"market")),button("Transactions",()=>openClubView(team,"transactions")),button("Simulate trade",()=>start(team)));
    actions.append(button("Team needs",()=>goClub("needs",team)),button("Control calendar",()=>goClub("control",team)));
    actions.firstChild.textContent="Roster & trends";
    tools.append(actions);
    hero.append(tools);box().append(hero);
    const grid=node("div",null,"fanGrid"),targets=card("Available MLB fits"),watch=card("On your radar");
    const matches=node("div");
    targets.append(select("Target role",[["","All roles"],["Pitchers","All pitchers"],["Starter","Starters"],["Reliever","Relievers"],["Hitter","Hitters"]],need,v=>{need=v;showTargets();}),matches);
    const board=known().filter(p=>p.free&&!p.international&&FitModel.inLevel(p,"mlb")).map(p=>[p,fit(p,team)]).filter(a=>a[1]!=null).sort((a,b)=>b[1]-a[1]||a[0].name.localeCompare(b[0].name));
    const tracked=trackedPlayers();
    const {panel,changes,prior}=briefing(events,tracked,board);
    // Only the five visible fits depend on this filter. Keep the menu,
    // briefing, visit snapshot and saved players in place.
    function showTargets(){
      matches.replaceChildren();
      const top=board.filter(([p])=>fitsRole(p,need||"All roles")).slice(0,5);
      if(!need&&prior)matches.append(node("small","Compared with "+prior.date+(changes.size?"":" · Top five unchanged")));
      for(const [p,n] of top){
        const info=identity(p),change=changes.get(profileKey(p));
        if(change&&!need)info.append(node("small",change,"dailyChange"));
        matches.append(row(info,score(n),save(p)));
      }
      if(!top.length)matches.append(node("p","No scored free agents for this role."));
    }
    showTargets();
    targets.append(node("small","All metrics · Overall system · Fit out of 100"),
      handoff("See full ranking →","ranking",()=>{openClubView(team,"market",need);return $("list").closest(".board");},"fanPrimary"));
    const watching=radarPlayers(tracked);
    renderRadar(watch,watching,team);
    if(!watching.length)watch.append(node("p","Save a player to see their fit here."));
    const restoring=brief?.key.startsWith("forecast/");
    const checked=forecastChanges(watch,watching,prior,restoring);
    if(restoring)checked?.then(()=>restoreBrief(brief));
    watch.append(button("Open watchlists",()=>navigate("watch")));
    grid.classList.add("dailyGrid");
    grid.append(panel,targets,watch);box().append(grid);
    const jumps=node("div",null,"dailyShortcuts");
    for(const [label,destination] of [["Briefing",panel],["Top fits",targets],["Saved",watch]]){
      destination.tabIndex=-1;
      jumps.append(button(label,()=>{
        destination.focus({preventScroll:true});
        // Keep visual and keyboard positions together on rapid jumps.
        destination.scrollIntoView({block:"start",behavior:"instant"});
      }));
    }
    hero.append(jumps);
    const prefs=node("details",null,"dailyPrefs");
    prefs.append(node("summary","Dashboard settings"),node("small","This browser keeps your last two dashboard dates per club, 30 days of relevant move IDs per visit, followed and saved IDs, available player IDs, trade rankings, position depth and top five fits. New comparisons appear after a daily refresh."));
    prefs.append(button("Reset this club’s history",()=>{
      remember(dailyKey(team),null);dailyRange="";briefingTab="highlights";draw();
    }));
    box().append(prefs);
    actions.append(button("Dashboard settings",()=>{
      prefs.open=true;
      prefs.querySelector("summary").focus({preventScroll:true});
      prefs.scrollIntoView({block:"center",behavior:"instant"});
    }));

  }
  let listIndex=-1;
  function lookup(parent,pool,action,placeholder,id){
    const input=node("input"),hits=node("div",null,"fanHits");
    input.id=id;input.type="search";input.placeholder=placeholder;input.setAttribute("aria-label",placeholder);
    input.oninput=()=>{
      const q=clean(input.value.trim());hits.replaceChildren();
      if(!q)return;
      for(const p of pool.filter(p=>clean(p.name+" "+displayRole(p)+" "+p.level).includes(q)).slice(0,8)){
        hits.append(button(p.name+" · "+displayRole(p)+" · "+p.level,event=>{
          action(p);
          if(event.detail===0)$(id)?.focus();
        }));
      }
      if(!hits.childElementCount)hits.append(node("small","No matching players."));
    };
    parent.append(input,hits);
    playerSearchKeys(input,hits);
  }
  function watchlists(){
    const panel=card(),bar=node("div",null,"fanBar");
    const list=state.lists[listIndex];
    const tracked=p=>list?list.keys.includes(profileKey(p)):saved.has(profileKey(p));
    bar.append(select("Watchlist",[[-1,"Shortlist · "+saved.size],...state.lists.map((l,i)=>[i,l.name])],listIndex,v=>{listIndex=+v;draw();box().querySelector("[aria-label=Watchlist]").focus({preventScroll:true});}));
    const name=node("input");name.id="watchName";name.placeholder="New list name";name.maxLength=42;name.setAttribute("aria-label","New list name");
    const create=button("Create list",event=>{
      if(!name.value.trim()){name.focus();return;}
      state.lists.push({name:name.value.trim(),keys:[]});
      listIndex=state.lists.length-1;
      persist("lists");
      const retry=conflict;
      draw();
      if(retry){$("watchName").value=name.value;$("watchName").focus();}
      else if(event.detail===0)$("watchSearch").focus();
    },"fanPrimary");
    name.onkeydown=e=>{if(e.key==="Enter")create.click();};
    bar.append(name,create);
    if(list)bar.append(button("Delete list",event=>{
      if(!confirm("Delete "+list.name+" from this browser?"))return;
      state.lists.splice(listIndex,1);listIndex=-1;persist("lists");draw();
      if(event.detail===0)box().querySelector("[aria-label=Watchlist]").focus();
    }));
    else bar.append(button("Rank shortlist",()=>navigate("shortlist")));
    panel.append(bar);
    const all=known(),watching=all.filter(tracked);
    function toggle(p){
      if(!list){toggleSaved(p);return;}
      const k=profileKey(p);
      list.keys=tracked(p)?list.keys.filter(id=>id!==k):[...list.keys,k];persist("lists");draw();
    }
    lookup(panel,all.filter(p=>!tracked(p)),toggle,"Search players to add…","watchSearch");
    const grid=node("div",null,"fanGrid"),profiles=card((list?.name||"Shortlist")+" · "+watching.length),feed=card("Player updates");
    for(const [index,p] of watching.entries()){
      const remove=button("Remove",event=>{
        toggle(p);
        if(event.detail===0){
          const remaining=box().querySelectorAll(".watchRemove");
          (remaining[index]||remaining[index-1]||$("watchSearch")).focus();
        }
      },"watchRemove");
      remove.setAttribute("aria-label","Remove "+p.name);
      profiles.append(row(identity(p),remove));
    }
    if(!watching.length)profiles.append(node("p","Search above to add your first player."));
    const ids=new Set(watching.map(p=>p.id));
    timeline(feed,moves().filter(t=>ids.has(t.playerId)),list?null:"shortlist");
    grid.append(profiles,feed);box().append(panel,grid);
  }

  // The stock on hand is calculated from current assignments, once per roster.
  const terms=window.currentFit.office?.terms||{},season=window.currentFit.season;
  const money=n=>n==null?"Unknown":(n<0?"−":"")+"$"+Math.abs(n).toFixed(1)+"M";
  const amount=n=>n>0?"+"+money(n):money(n);
  let depthCache,roleNeed="",pool="free",expiry="1",auditCache;
  function depths(){
    return depthCache??=Office.depth(snapshot.players,Object.keys(orgs),season,dashboardWars);
  }
  function clubBrief(id){
    const panel=node("div",null,"clubBrief");
    const need=Object.values(depths()[id]).sort((a,b)=>b.score-a.score)[0];
    const recent=moves().find(t=>(t.toOrg===id||t.fromOrg===id)&&t.name&&t.date<=snapshot.dates[latestDate]);
    if(need){
      const pick=button("",()=>goClub("needs",id,need.pos));
      pick.append(node("small","Top roster need"),node("strong",need.pos+" · #"+need.rank+" of 30"),node("small","View depth ›"));
      panel.append(pick);
    }
    if(recent){
      const item=button("",()=>showMove(recent,id));
      item.append(node("small","Latest move · "+recent.date),node("strong",recent.name),node("small",recent.type+" ›"));
      panel.append(item);
    }
    return panel;
  }
  function goClub(next,id,pos=""){
    team=String(id);roleNeed=pos;navigate(next,false,true,team);
  }
  function clubHeader(next){
    const id=location.hash.split("/")[1];
    team=clubs(id)?id:team||state.teams[0]||"";
    const bar=node("div",null,"fanBar");
    bar.append(select("Choose organization",[["","Choose a team"],...entries],team,v=>{
      team=v;roleNeed="";history.replaceState(null,"","#"+next+(v?"/"+v:""));draw();
    }));
    if(team){
      bar.classList.add("clubHeader");
      const actions=node("div",null,"fanBar clubActions");
      const more=button("Team tools",()=>{
        const expanded=more.getAttribute("aria-expanded")==="true";
        more.setAttribute("aria-expanded",String(!expanded));
      });
      more.setAttribute("aria-expanded","false");more.setAttribute("aria-controls","clubActions");
      actions.id="clubActions";bar.append(more,actions);
      actions.append(button("Team dashboard",()=>openClub(team)),button(next==="needs"?"Control calendar":"Team needs",()=>goClub(next==="needs"?"control":"needs",team)),button("Simulate trade",()=>start(team)));
      if(next!=="strategy")actions.append(button("Team tendencies",()=>{ClubStudy.open("moves");goClub("strategy",team);}));
      document.title=orgs[team]+" · "+labels[next][0]+" · Baseball Trends";
    }
    box().append(bar);
    if(!team){
      box().append(node('p','Choose a team to continue.'));
      const grid=node("div",null,"fanClubs");
      for(const [id,name] of entries){
        const b=button(name,()=>goClub(next,id));b.prepend(clubMark(id));grid.append(b);
      }
      box().append(grid);
    }
    return Boolean(team);
  }
  function returnsFor(p,id){
    const seller=p.forecast.previous;
    const panel=node("details",null,"returnIdeas");
    panel.append(node("summary","Potential returns from "+orgs[id]));
    panel.ontoggle=()=>{
      if(!panel.open||panel.childElementCount>1)return;
      const table=depths(),price=Office.asset(p,terms,{season})?.value;
      const seen=new Set();
      const candidates=[];
      for(const q of snapshot.players){
        if(!q.activeRoster||q.org!==id||q.free||terms[q.id]?.restriction||q.discoverable===false||seen.has(q.id))continue;
        const pos=Office.position(q),need=table[seller]?.[pos],supply=table[id]?.[pos];
        if(!need||need.score<50||!supply)continue;
        const asset=Office.asset(q,terms,{season});
        if(!asset||asset.value<=0||asset.minor&&!asset.rank)continue;
        seen.add(q.id);
        const balance=price>0?1-Office.gap(price,asset.value):0;
        const score=need.score-supply.score*.4+balance*60;
        candidates.push({q,pos,need,asset,score});
      }
      candidates.sort((a,b)=>b.score-a.score);
      panel.append(node("p","Current roster ideas for "+orgs[seller]+". Ranked by need, depth and estimated value balance. Availability and acceptance are unknown. Separate from the November replay."));
      for(const minor of [false,true]){
        const subset=candidates.filter(c=>!!c.asset.minor===minor).slice(0,3);
        if(!subset.length)continue;
        panel.append(node("strong",minor?"Ranked prospects":"Major leaguers"));
        for(const {q,pos,need,asset} of subset){
          const info=node("div");
          info.append(personLink(q),node("small",pos+" · "+q.level+" · Need #"+need.rank+" · "+money(asset.value)+" est."));
          panel.append(row(info,button("Try swap",()=>{
            team=String(id);sides=[team,String(seller)];packages=[[q],[p]];
            levels=[minor?"MiLB":"MLB","MLB"];edits={};scenarios={};assumptions={season};navigate("trade");
          })));
        }
      }
      if(!candidates.length)panel.append(node("p","No eligible assets found at the seller’s higher-need positions."));
    };
    return panel;
  }
  function startTarget(p){
    sides=[team,String(p.org)];packages=[[],[p]];edits={};scenarios={};assumptions={season};navigate("trade");
  }
  let partnerPosition="";
  function swapIdeas(team,position=""){
    const table=depths();
    const offered=(from,to,pos="")=>Office.positions.flatMap(k=>{
      const source=table[from][k],target=table[to][k];
      if((pos&&k!==pos)||source.thin||!source.players.length||target.score<=source.score)return [];
      const gap=target.score-source.score;
      return source.players.filter(p=>!terms[p.id]?.restriction).map(p=>({
        p,gap,k,v:Office.asset(p,terms,{season,wars:dashboardWars})?.value,fit:seasonFit(p,to)
      })).filter(a=>a.v>0&&a.fit!=null);
    });
    const results=[];
    for(const [id] of entries){
      if(id===team)continue;
      const returns=offered(id,team,position),send=offered(team,id);
      let best=null;
      for(const a of returns)for(const b of send){
        if(a.p.id===b.p.id)continue;
        const balance=1-Office.gap(a.v,b.v);
        if(balance<.65)continue;
        const index=.4*(a.gap+b.gap)/2+.4*balance*100+.2*(a.fit+b.fit)/2;
        if(!best||best.index<index)best={id,a,b,index};
      }
      if(best)results.push(best);
    }
    return results;
  }
  function tryDeal({id,a,b}){
    sides=[team,id];packages=[[b.p],[a.p]];levels=["MLB","MLB"];edits={};scenarios={};assumptions={season};navigate("trade");
  }
  function partners(){
    if(!clubHeader("partners"))return;
    const board=card("Where rosters line up"),table=depths();
    const results=swapIdeas(team,partnerPosition);
    const bar=node("div",null,"fanBar");
    bar.append(select("Position to acquire",[["","All positions"],...Office.positions.map(k=>[k,k])],partnerPosition,v=>{partnerPosition=v;draw();}));
    board.append(bar,node("p","One hypothetical swap per club. Each side receives a player at a position where its need score is higher. Filters exclude unpriced players, negative or zero values and flagged restrictions."));
    board.append(node("small","Ranked by relative need gaps (40%), value balance (40%) and season fit (20%). Default assumptions only. Availability is unverified."));
    box().append(board);
    const grid=node("div",null,"fanGrid");
    if(!results.length)board.append(node("p","No matching pairs. Try another position or build a trade manually."));
    for(const {id,a,b} of results.sort((x,y)=>y.index-x.index)){
      const panel=card();
      const heading=node("h3");heading.append(clubMark(id),teamLink(id));panel.append(heading);
      for(const [label,candidate] of [["Receive",a],["Send",b]]){
        const info=identity(candidate.p);
        const receiver=label==="Receive"?team:id;
        info.append(node("small",money(candidate.v)+" · "+candidate.fit.toFixed(1)+" fit · "+candidate.k+" need #"+table[receiver][candidate.k].rank));
        panel.append(row(node("strong",label),info));
      }
      panel.append(row(button("Try this deal",()=>tryDeal({id,a,b}),"fanPrimary"),node("small",money(Math.abs(a.v-b.v))+" gap")));
      grid.append(panel);
    }
    box().append(grid);
  }
  function control(){
    if(!clubHeader("control"))return;
    const panel=card("Control calendar");
    const current=roster(team).filter(p=>p.level==="MLB");
    const sections=[["1","One year"],["2","Two years"],["3","3+ years"],["option","Decision due"],["none","Unknown"]];
    function category(p){
      const t=terms[p.id];
      if(!t)return "none";
      return t.stages.length?String(Math.min(3,t.stages.length)):"option";
    }
    panel.append(node("p","Seasons from "+(season+1)+" through the last listed year before free agency or an option. Arbitration years assume a tender. A short horizon does not guarantee departure."));
    const bar=node("div",null,"fanBar");
    for(const [key,title] of sections){
      const b=button(title+" · "+current.filter(p=>category(p)===key).length,()=>{expiry=key;draw();});
      b.setAttribute("aria-pressed",String(key===expiry));bar.append(b);
    }
    panel.append(bar);
    const rows=current.filter(p=>category(p)===expiry).sort((a,b)=>(b.fg?.WAR??-99)-(a.fg?.WAR??-99));
    for(const p of rows){
      const line=identity(p);line.append(node("small",contractText(p)));
      const b=button("Explore replacements",()=>{goClub("needs",team);roleNeed=Office.position(p);draw();});
      panel.append(row(line,b));
    }
    if(!rows.length)panel.append(node("p","No players in this group."));
    box().append(panel);
  }
  function needs(){
    if(!clubHeader("needs"))return;
    const grid=node("div",null,"fanGrid"),board=card("Needs by position");
    const cells=Object.values(depths()[team]).sort((a,b)=>b.score-a.score);
    const g=cells.find(c=>c.pos===roleNeed)||cells[0];
    board.append(node("small","Higher scores suggest a thinner position. #1 is the highest need among 30 clubs."));
    for(const c of cells){
      const b=button("",()=>{roleNeed=c.pos;draw();},"needBar");
      const rail=node("span",null,"needRail"),fill=node("i");fill.style.width=c.score+"%";rail.append(fill);
      b.append(node("strong",c.pos),rail,node("strong",Math.round(c.score)),node("span","#"+c.rank));
      b.setAttribute("aria-pressed",String(c===g));board.append(b);
    }
    const detail=card(g.pos+" · Current depth","needDetail");
    const seasonWAR=g.known?g.war.toFixed(1):"Unknown";
    detail.append(node("p",seasonWAR+" WAR · "+g.sample.toLocaleString()+" "+(["SP","RP"].includes(g.pos)?"BF":"PA")+" · "+g.known+" of "+g.players.length+" with current WAR"));
    if(g.thin)detail.append(node("small","Low coverage. Missing production is treated as league median."));
    if(!g.players.length)detail.append(node("p","No MLB primary-position profiles here. Check secondary positions on the roster."));
    for(const p of [...g.players].sort((a,b)=>b.sample-a.sample)){
      const item=identity(p);item.append(node("small",contractText(p)));
      if(p.tracking?.defense)item.append(node("small",p.performanceYear+" · "+signedRun(p.tracking.defense.values[0])+" fielding runs"));
      detail.append(row(item,node("strong",p.performanceYear===season&&p.fg?.WAR!=null?p.fg.WAR.toFixed(1)+" WAR":"—")));
    }
    const rankings=node("details",null,"officeBreak");
    rankings.append(node("summary","Compare all clubs at "+g.pos));
    for(const [id,values] of Object.entries(depths()).sort((a,b)=>b[1][g.pos].score-a[1][g.pos].score)){
      const c=values[g.pos];
      const b=button("#"+c.rank+"  "+orgs[id],()=>{goClub("needs",id);roleNeed=g.pos;draw();});
      rankings.append(row(b,node("small",(c.known?c.war.toFixed(1)+" WAR":"WAR unavailable")+" · "+c.sample+" "+(["SP","RP"].includes(c.pos)?"BF":"PA"))));
    }
    board.append(rankings);
    grid.append(board,detail);box().append(grid);
    const targets=card("Options at "+g.pos),bar=node("div",null,"fanBar");
    for(const [k,label] of [["free","MLB free agents"],["farm","In-house · AAA & AA"],["trade","Other clubs"]]){
      const b=button(label,()=>{pool=k;draw();});b.setAttribute("aria-pressed",String(pool===k));bar.append(b);
    }
    bar.append(button("Trade partners",()=>{partnerPosition=g.pos;goClub("partners",team);}));
    if(pool==="trade")bar.append(button("Rank trade candidates",function rankCandidates(){
      if(snapshot.models)return withModels(rankCandidates,()=>{});
      forecastPick=null;
      navigate("predictions");
      $("forecastType").value="trade";$("forecastQuery").value="";
      $("forecastTeam").value=team;$("candidateSort").value="candidate";
      $("forecastPosition").value=({SP:"Starter",RP:"Reliever"})[g.pos]||g.pos;
      forecastPick=null;showForecast();
    }));
    targets.append(bar);
    const candidates=pool==="farm"?g.farm:snapshot.players.filter(p=>p.discoverable!==false&&p.level==="MLB"&&Office.position(p)===g.pos&&
      (pool==="free"?p.free:p.org&&p.org!=team&&!p.free));
    const rows=candidates.map(p=>[p,fit(p,team)]).sort((a,b)=>(b[1]??-1)-(a[1]??-1));
    targets.append(node("small",rows.length+" players · Sorted by season fit. Other clubs’ players are hypothetical targets."));
    let shown=0;
    const more=button("Show more",expand);
    function expand(){
      more.remove();
      for(const [p,n] of rows.slice(shown,shown+8)){
        const line=identity(p);
        const value=Office.asset(p,terms,{season});
        if(value)line.append(node("small",money(value.value)+" model value"));
        targets.append(row(line,score(n),pool==="trade"?button("Build trade",()=>startTarget(p)):save(p)));
      }
      shown+=8;if(shown<rows.length)targets.append(more);
    }
    expand();box().append(targets);
    box().append(node("p","Needs compare current members’ "+season+" MLB workload (55%) and summed WAR (45%) with the same position across all clubs. Primary positions only. Outfield is pooled. No playing-time forecast or injury adjustment.","officeNote"));
  }
  let assumptions={season},edits={},scenarios={};
  function contractText(p){
    const t=terms[p.id];
    if(!t)return p.level==="MLB"?"Control unknown":"Minor league · MLB service unverified";
    const years=t.stages.length;
    return [years?years+" yr through "+(season+years):"Conditional",
      t.fixed?money(t.total/1e6)+" fixed base":"",years>t.fixed?"Arb / pre-arb":"",
      Office.optionNames[t.option],t.restriction?"Trade terms to verify":""].filter(Boolean).join(" · ");
  }
  function estimate(p){
    const override=edits[profileKey(p)];
    if(override!=null)return {value:override,low:override,high:override,label:"Manual value"};
    const manual=scenarios[profileKey(p)];
    if(manual){
      const {years,war,pay}=manual;
      const factor=Office.sum(Array.from({length:years},(_,i)=>1/1.08**i));
      const cost=pay*factor,production=war*(assumptions.price??9)*factor,value=production-cost;
      return {years,production,cost,value,low:value,high:value,label:"Custom contract"};
    }
    return Office.retained(Office.asset(p,terms,assumptions),terms[p.id],assumptions.retained?.[profileKey(p)]);
  }
  function adjustment(p){
    const v=estimate(p),details=node("details",null,"officeBreak");
    const title=node("summary",v?money(v.value)+" · "+v.label:"Unknown value · Enter estimate");
    details.append(title);
    if(terms[p.id]){
      const t=terms[p.id];
      const labels=t.stages.map((code,i)=>(season+i+1)+" "+(code===0?"fixed":code===-1?"pre-arb":code===5?"arb":"arb "+code));
      if(labels.length)details.append(node("small",labels.join(" · ")));
    }
    if(v?.years){
      details.append(node("p",money(v.production)+" output less "+money(v.cost)+" pay, in present dollars."));
    }else if(v?.minor){
      details.append(node("p","Rank tier, age, level and role set this prospect estimate. No verified service clock or individual scouting grade."));
    }else if(!v){
      details.append(node("p","Missing WAR, contract horizon or prospect inputs. No automatic zero assigned."));
    }
    if(v&&v.low!==v.high)details.append(node("small","Scenario range "+money(v.low)+" to "+money(v.high)));
    const key=profileKey(p),edit=scenarios[key];
    if(terms[p.id]?.pv>0&&v?.years&&!edit&&edits[key]==null){
      const rate=assumptions.retained?.[key]||0;
      const choices=retentionRates.map(n=>[n,n+"%"]);
      const menu=select("Retain base pay for "+p.name,choices,rate,n=>{
        assumptions.retained={...assumptions.retained,[key]:Number(n)};
        draw();
      });
      details.append(field("Seller keeps · fixed base only",menu));
      if(v.retained)details.append(node("small",money(v.retained)+" paid by "+clubCodes[p.org][0]+" in present dollars."));
    }
    const form=node("details",null,"scenarioInputs");
    form.append(node("summary","Model different terms"),node("small","Use flat WAR and annual pay across the chosen term. Replaces the base projection."));
    const inputs=[];
    for(const [label,value,min,max,step] of [
      ["Years of control",edit?.years??(terms[p.id]?.stages.length||""),1,20,1],
      ["WAR per year",edit?.war??(p.fg?.WAR!=null?Number(p.fg.WAR.toFixed(1)):""),-5,20,.1],
      ["Annual cost ($M)",edit?.pay??((p.salary?.find(r=>r.year===season+1)?.base||0)/1e6||""),0,150,.001]]){
      const control=node("input");control.type="number";control.min=min;control.max=max;control.step=step;
      control.value=value;control.required=true;inputs.push(control);form.append(field(label,control));
    }
    form.append(button("Use terms",()=>{
      if(!inputs.every(i=>i.reportValidity()))return;
      const [years,war,pay]=inputs.map(i=>i.valueAsNumber);
      if(assumptions.retained)delete assumptions.retained[key];
      delete edits[key];scenarios[key]={years,war,pay};draw();
    }));
    if(edit)form.append(button("Restore model",()=>{delete scenarios[key];draw();}));
    details.append(form);
    const input=node("input");input.type="number";input.step="0.1";input.min="-1000";input.max="1000";
    input.value=edits[profileKey(p)]??"";input.placeholder="Use model";
    details.append(field("Override net value ($M)",input),button("Apply",()=>{
      if(!input.reportValidity())return;
      delete scenarios[key];
      if(assumptions.retained)delete assumptions.retained[key];
      if(input.value==="")delete edits[profileKey(p)];else edits[profileKey(p)]=input.valueAsNumber;
      draw();
    }));
    const source=p.salary?.find(r=>r.year===season+1)?.source||p.salary?.[0]?.source;
    if(source&&source.startsWith("https://www.fangraphs.com/")){
      const a=node("a","Payroll source");a.href=source;a.target="_blank";a.rel="noopener noreferrer";details.append(a);
    }
    return details;
  }
  function assumptionsPanel(){
    const panel=card(),bar=node("div",null,"fanBar");
    bar.append(button("Find trade partners",()=>goClub("partners",sides[0]||team||state.teams[0]||"")));
    bar.append(field("Market price per WAR",select("Price per WAR",[[7,"$7M"],[9,"$9M"],[11,"$11M"]],assumptions.price??9,v=>{assumptions.price=+v;draw();})),
      field("Prospect outlook",select("Prospect outlook",[[.6,"Conservative"],[1,"Base case"],[1.4,"Optimistic"]],assumptions.prospects??1,v=>{assumptions.prospects=+v;draw();})),
      button("Reset estimates",()=>{assumptions={season};edits={};scenarios={};draw();}));
    panel.append(bar);
    const about=node("details",null,"officeBreak");
    about.append(node("summary","How values work"),node("p","In millions of dollars. For MLB players, 78% of current WAR plus 22% of a role baseline, with age adjustments, priced over listed control seasons. Pay and output are discounted 8% annually. Non-guaranteed pay is modeled. Options stop the horizon. Seller retention reduces the buyer’s guaranteed base cost only. No buyouts or deferrals."),
      node("p","Minor-league values start at $24M, $11M, $5M, $3M or $1M for organization ranks 1–3, 4–10, 11–20, 21–30 or unranked. Level, age and pitcher risk adjust the result. These are editable assumptions, not scouting grades. Ranges are stress tests, not confidence intervals."));
    panel.append(about);return panel;
  }
  function incentive(id,incoming,outgoing){
    const a=incoming.map(estimate),b=outgoing.map(estimate);
    const box=node("div",null,"incentive");
    const bucket=depths()[id];
    const priorities=incoming.filter(p=>p.level==="MLB").map(p=>bucket[Office.position(p)]).filter(g=>g&&g.rank<=10&&!g.thin);
    const givingUp=outgoing.filter(p=>p.level==="MLB"&&bucket[Office.position(p)]?.rank<=10&&!incoming.some(q=>q.level==="MLB"&&Office.position(q)===Office.position(p)));
    const restricted=[...outgoing,...incoming].some(p=>terms[p.id]?.restriction);
    if([...a,...b].every(Boolean)){
      const total=(xs,key="value")=>Office.sum(xs.map(v=>v[key]));
      const received=total(a),sent=total(b),net=received-sent;
      const threshold=Math.max(2,.15*(Math.abs(received)+Math.abs(sent)));
      const stance=net < -threshold?"Seek more value":net>threshold?"Favorable on value":"Within negotiating range";
      box.dataset.stance=net < -threshold?"down":net>threshold?"up":"flat";
      box.append(node("strong",stance+" · "+amount(net)),node("small","In "+money(received)+" · Out "+money(sent)+" · Stress range "+amount(total(a,"low")-total(b,"high"))+" to "+amount(total(a,"high")-total(b,"low"))));
      const retainedOut=Office.sum(b.map(v=>v.retained||0)),retainedIn=Office.sum(a.map(v=>v.retained||0));
      if(retainedOut||retainedIn)box.append(node("small","Fixed pay retained · pays "+money(retainedOut)+" · receives "+money(retainedIn)+" in present dollars. Included in net value."));
      const examples=auditCache??=Office.audit(snapshot.office?.deals||[],snapshot.players,terms,season);
      const margins=[];
      for(const q of examples.rows){
        for(const i of [0,1]){
          if(q.sides[i].length!==outgoing.length||q.sides[1-i].length!==incoming.length)continue;
          margins.push((i===0?q.y-q.x:q.x-q.y)/(5+Math.abs(q.x)+Math.abs(q.y)));
        }
      }
      if(margins.length>=10){
        const worse=margins.filter(x=>x<=net/(5+Math.abs(sent)+Math.abs(received))).length;
        box.append(node("small",worse+" of "+margins.length+" comparable club returns had this relative margin or less. Matched by package size."));
      }
      if(net < -threshold)box.append(node("small","About "+money(-net)+" more incoming value would close the gap."));
    }else box.append(node("strong","Incomplete · "+[...a,...b].filter(x=>!x).length+" missing values"),node("small","Open a player's value to supply an estimate."));
    if(priorities.length)box.append(node("small","Addresses a top-ten league need at "+[...new Set(priorities.map(g=>g.pos))].join(", ")));
    if(givingUp.length)box.append(node("small","Would thin an existing need at "+[...new Set(givingUp.map(Office.position))].join(", ")));
    if(restricted)box.append(node("small","Review possible trade restrictions before treating this deal as feasible."));
    return box;
  }
  function auditPanel(){
    const panel=card("Real trade check");
    const data=auditCache??=Office.audit(snapshot.office?.deals||[],snapshot.players,terms,season);
    if(!data.n){panel.append(node("p","Insufficient priced trades for comparison."));return panel;}
    const lists=snapshot.office.deals;
    panel.append(node("p",data.rows.length+" of "+lists.length+" two-club packages priced · "+lists[0][0]+" to "+lists.at(-1)[0]),
      node("strong",(100*data.rate).toFixed(1)+"% closer than shuffled returns"),
      node("p","For "+data.n+" deals, we compared the value gap against alternate returns with the same number of players. Ties count half. 50% is chance. These are today's base estimates, including later performance and contracts. Rejected offers are unobserved. Club verdicts describe incentives, not acceptance probabilities."));
    if(packages.every(p=>p.length)&&packages.flat().every(estimate)){
      const [a,b]=packages.map(side=>Office.sum(side.map(p=>estimate(p).value)));
      const wider=data.rows.filter(r=>r.gap>=Office.gap(a,b)).length;
      panel.append(node("strong",wider+" of "+data.rows.length+" historical deals had an equal or wider relative gap."));
    }
    panel.append(node("small","Relative margin = net value ÷ ($5M + both absolute package values). Review threshold = the larger of $2M or 15% of those absolute values. Comparisons include only fully priced deals."));
    const detail=node("details",null,"officeBreak");
    detail.append(node("summary","Explore completed trades"));
    const results=node("div");
    function show(id){
      results.replaceChildren();
      const matches=data.rows.filter(r=>!id||r.a==id||r.b==id).reverse();
      for(const r of matches){
        const item=node("div",null,"fanEvent");
        item.append(node("strong",r.date+" · "+clubCodes[r.a][0]+" / "+clubCodes[r.b][0]));
        r.sides.forEach((side,i)=>item.append(node("small",clubCodes[i?r.b:r.a][0]+" sent "+side.map(p=>p.name).join(", ")+" · "+money(i?r.y:r.x))));
        results.append(item);
      }
      if(!matches.length)results.append(node("p","No fully priced trades."));
    }
    detail.append(select("Historical trade team",[["","All clubs"],...entries],"",show),results);
    detail.ontoggle=()=>{if(detail.open&&!results.childElementCount)show("");};
    panel.append(detail);return panel;
  }
  let sides=["",""],packages=[[],[]],levels=["MLB","MLB"];
  function start(id){
    assumptions={season};edits={};scenarios={};sides=[String(id),""];packages=[[],[]];navigate("trade");
  }
  function proposal(){
    return {scenarios,estimates:edits,settings:assumptions,teams:sides,players:packages.map(side=>side.map(profileKey))};
  }
  function unsavedTrade(){
    return packages.some(side=>side.length)&&!same(proposal(),readState(preference(key)).deal);
  }
  function storeDeal(){
    state.deal=structuredClone(proposal());
    persist("deal");draw();
  }
  let offerUndo=null;
  const packageKey=()=>JSON.stringify([sides,packages.map(side=>side.map(profileKey)),assumptions,edits,scenarios]);
  function returnBuilder(){
    const panel=card("Build a return","returnBuilder");
    if(offerUndo&&offerUndo.key===packageKey()){
      panel.append(button("Undo suggested return",()=>{
        packages=offerUndo.before;offerUndo=null;draw();
      }));
    }else offerUndo=null;
    const details=node("details",null,"officeBreak");
    details.append(node("summary","Suggest packages · keep selected players"));
    details.ontoggle=()=>{
      if(!details.open||details.childElementCount>1)return;
      const result=Office.proposals(sides,packages,sides.flatMap(roster),estimate,terms,depths());
      if(result.reason){details.append(node("p",result.reason));return;}
      const {side,recipient,target,options}=result;
      const sender=clubCodes[sides[side]][0],receiver=clubCodes[sides[recipient]][0];
      details.append(node("p",sender+" adds players to close a "+money(target)+" gap. All levels · illustrative scenarios only."));
      function apply(additions){
        const before=packages.map(side=>side.slice());
        packages[side].push(...additions);
        offerUndo={key:packageKey(),before};draw();
        box().querySelector(".returnBuilder button")?.focus();
      }
      const singles=node("details",null,"officeBreak");
      singles.append(node("summary","Narrow the gap · closest individual values"));
      for(const {p,gap} of result.nearest){
        singles.append(row(identity(p),node("strong",money(gap)+" gap"),button("Add to deal",()=>apply([p]))));
      }
      if(!options.length){
        singles.open=true;
        details.append(node("p","No close package found. These additions still reduce the gap."));
      }
      details.append(singles);
      for(const option of options){
        const entry=node("section",null,"returnOption");
        entry.append(node("strong",option.style+" · "+money(option.gap)+" gap"),
          node("small",option.players.map(p=>p.name+" ("+p.level+")").join(" + ")),
          node("small","Added value "+money(option.total)+" · range "+money(option.low)+" to "+money(option.high)));
        if(option.priorities.length)entry.append(node("small","Targets "+receiver+" needs at "+option.priorities.join(", ")));
        entry.append(button("Use "+option.style.toLowerCase(),()=>apply(option.players)));
        details.append(entry);
      }
      details.append(node("small","Up to three additions from a shortlist of 36. Excludes unknown values and flagged restrictions. Verify eligibility separately."));
    };
    panel.append(details);
    return panel;
  }
  const retentionRates=[0,10,25,50,75,100];
  const validAssumptions=(price,prospects)=>[7,9,11].includes(price)&&[.6,1,1.4].includes(prospects);
  function readableDeal(deal){
    const map=(values,test)=>values==null||typeof values==="object"&&!Array.isArray(values)&&Object.values(values).every(test);
    const within=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
    const {teams,players,settings}=deal;
    return Array.isArray(teams)&&teams.length===2&&teams.every(validTeam)&&
      Array.isArray(players)&&players.length===2&&
      players.every(side=>Array.isArray(side)&&side.every(k=>typeof k==="string"))&&
      validAssumptions(settings?.price??9,settings?.prospects??1)&&
      map(settings?.retained,v=>retentionRates.includes(v))&&
      map(deal.estimates,v=>within(v,-1000,1000))&&
      map(deal.scenarios,v=>Number.isInteger(v?.years)&&within(v.years,1,20)&&
        within(v.war,-5,20)&&within(v.pay,0,150));
  }
  function tradeLink(){
    const q=new URLSearchParams({day:snapshot.dates[latestDate],season:String(season),a:sides[0],b:sides[1],
      price:String(assumptions.price??9),outlook:String(assumptions.prospects??1)});
    for(const i of [0,1])for(const p of packages[i]){
      const key=profileKey(p);
      q.append("side"+i,key+"~"+(assumptions.retained?.[key]||0));
    }
    return location.origin+location.pathname+"#trade/v1?"+q;
  }
  function openTradeLink(part){
    const fail=message=>{
      history.replaceState(null,"","#trade");
      navigate("trade",false,true);
      const alert=node("p",message+" No shared trade was loaded.","officeNote");
      alert.setAttribute("role","alert");box().prepend(alert);
    };
    if(!part.startsWith("v1?")||part.length>4096)return fail("Invalid trade link.");
    const q=new URLSearchParams(part.slice(3));
    const teams=[q.get("a"),q.get("b")],price=Number(q.get("price")),prospects=Number(q.get("outlook"));
    if(!teams.every(clubs)||teams[0]===teams[1]||!validAssumptions(price,prospects))
      return fail("Invalid clubs or trade assumptions.");
    const day=q.get("day");
    if(!snapshot.dates.includes(day)||q.get("season")!==String(season))
      return fail("This trade’s source date is no longer available.");
    const draft=[[],[]],ids=new Set(),retained={};
    for(const i of [0,1]){
      const items=q.getAll("side"+i);
      if(!items.length||items.length>12)return fail("A trade needs 1–12 players per team.");
      for(const item of items){
        const [key,percent,...extra]=item.split("~");
        const p=players.find(x=>profileKey(x)===key&&x.discoverable!==false);
        if(!p||p.free||!p.activeRoster||p.members[latestDate]!==Number(teams[i])||ids.has(p.id))
          return fail("A player changed clubs, is unavailable or appears twice.");
        if(extra.length||!retentionRates.map(String).includes(percent)||
           (+percent&&(!terms[p.id]?.pv||!Office.asset(p,terms,{season})?.years)))
          return fail("Invalid or unavailable salary retention.");
        ids.add(p.id);draft[i].push(p);
        if(+percent)retained[key]=+percent;
      }
    }
    sides=teams;packages=draft;levels=["MLB","MLB"];assumptions={season,price,prospects,retained};
    edits={};scenarios={};offerUndo=null;
    navigate("trade",false,true,part);
    const notice=node("p","Shared proposal · "+day+". Values use the current "+snapshot.dates[latestDate]+" snapshot. Your saved trade is unchanged.","officeNote");
    box().prepend(notice);
  }
  function refreshSavedTrade(){
    box().querySelector(".savedTrade")?.remove();
    const action=box().querySelector(".storeTrade");
    const deal=state.deal;
    if(action)action.textContent=deal?"Replace saved trade":"Save trade";
    if(deal){
      const restore=card();
      const forget=button("Forget trade",()=>{delete state.deal;persist("deal");draw();});
      if(!readableDeal(deal)){
        restore.append(node("p","Saved trade unavailable. Check the teams and players in a new proposal."),forget);
      }else{
        const lineup=deal.teams.map((id,i)=>{
          const pool=roster(id);
          return deal.players[i].map(key=>pool.find(p=>profileKey(p)===key)).filter(Boolean);
        });
        const unavailable=lineup.some((side,i)=>side.length!==deal.players[i].length)||deal.teams[0]===deal.teams[1]||
          new Set(lineup.flat().map(p=>p.id)).size!==lineup.flat().length;
        const label=deal.teams.map(id=>clubCodes[id][0]).join(" / ");
        const load=button("Load saved trade · "+label,()=>{
          sides=deal.teams.map(String);packages=lineup;assumptions={...structuredClone(deal.settings),season};edits={...deal.estimates};scenarios={...deal.scenarios};draw();
        });
        load.disabled=unavailable;
        restore.append(row(load,forget));
        if(unavailable)restore.append(node("p","A player has changed rosters or is no longer listed. Build a new trade."));
      }
      restore.classList.add("savedTrade");
      const notice=box().querySelector(".officeNote");
      if(notice)notice.after(restore);else box().prepend(restore);
    }
  }
  function trade(){
    refreshSavedTrade();
    box().append(assumptionsPanel());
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
        if(packages[i].length)panel.append(node("small","Search above to add another player."));
        lookup(panel,eligible,add,"Search "+clubCodes[team][0]+" players…","tradeSearch"+i);
        if(!eligible.length)panel.append(node("small","No more players in this pool. Try All levels."));
        if(!packages[i].length){
          const suggestions=eligible.sort((a,b)=>Number(saved.has(profileKey(b)))-Number(saved.has(profileKey(a)))||(b.fg?.WAR??-100)-(a.fg?.WAR??-100)||b.sample-a.sample);
          panel.append(node("small","Quick picks · Saved players first"));
          for(const p of suggestions.slice(0,3))panel.append(row(identity(p),button("+ Add",()=>add(p))));
        }
        for(const p of packages[i]){
          const item=identity(p);
          const value=sides[other]?fit(p,sides[other]):null;
          item.append(node("small",sides[other]?(value==null?"Unrated":value.toFixed(1)+" fit for "+clubCodes[sides[other]][0]):"Choose a destination"));
          item.append(node("small",contractText(p)),adjustment(p));
          if(sides[other]&&PlayerLab.supports(p,"parks")){
            item.append(button("See receiving park",()=>PlayerLab.open(p,"parks",sides[other])));
          }else if(sides[other]&&PlayerLab.supports(p,"transform")){
            item.append(button("Project at receiving club",()=>PlayerLab.open(p,"transform",sides[other])));
          }
          panel.append(row(item,button("Remove",()=>{packages[i]=packages[i].filter(q=>q!==p);draw();})));
        }
      }
      grid.append(panel);
    }
    box().append(grid);
    if(sides.every(Boolean)&&packages.flat().length)box().append(returnBuilder());
    else offerUndo=null;
    const result=card("Trade impact");
    result.setAttribute("aria-live","polite");
    if(packages.every(side=>side.length)){
      if(packages.flat().every(estimate)){
        const [a,b]=packages.map(side=>Office.sum(side.map(p=>estimate(p).value)));
        const meter=node("div",null,"dealMeter");
        const needle=node("i");needle.style.left=(50+Math.sign(a-b)*Office.gap(a,b)*48)+"%";
        meter.append(needle);
        const legend=node("div",null,"dealLegend");
        legend.append(node("span",clubCodes[sides[0]][0]+" benefits"),node("strong",money(Math.abs(a-b))+" gap"),node("span",clubCodes[sides[1]][0]+" benefits"));
        result.append(legend,meter);
      }
      result.append(button(state.deal?"Replace saved trade":"Save trade",storeDeal,"fanPrimary storeTrade"));
      if(packages.flat().some(p=>edits[profileKey(p)]!=null||scenarios[profileKey(p)]))
        result.append(node("small","Custom contracts and values stay private. Reset estimates to share a link."));
      else if(packages.some(side=>side.length>12))result.append(node("small","Links support up to 12 players per team."));
      else result.append(shareActions("trade",tradeLink,"Link copied · players, teams, outlook, price and retention only."));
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
        const heading=node("h3",orgs[id]+" receives "+incoming.map(p=>p.name).join(", "));heading.prepend(clubMark(id));result.append(heading,incentive(id,incoming,outgoing),stats);
      }
    }else result.append(node("p","Select two teams and add at least one player from each side."));
    result.append(node("p","Incoming fit averages season scores against the current system. Changes use "+snapshot.season+" WAR and base salaries, received minus sent. Missing inputs stay unknown. Net values use future seasons. Base pay changes exclude future retention. Verify eligibility separately."),button("Clear packages",()=>{packages=[[],[]];edits={};scenarios={};delete assumptions.retained;draw();}));
    box().append(result,auditPanel());
  }
  function draw(){
    box().replaceChildren();
    if(["trade","control","partners"].includes(view)&&snapshot.dates[latestDate]>="2026-12-02"&&snapshot.dates[latestDate]<="2026-12-31"){
      const link=node("a","MLB’s Dec 2 notice");
      link.href="https://www.mlb.com/news/why-is-there-a-lockout-in-mlb-2026-27";
      link.target="_blank";link.rel="noopener noreferrer";
      const notice=node("div",null,"officeNote");
      notice.append("Offseason scenarios · MLB announced a pause on 40-man trades. Check current eligibility. ",link);
      box().append(notice);
    }
    if(view==="home")home();
    if(view==="watch")watchlists();
    if(view==="needs")needs();
    if(["parks","growth","mechanics","transform"].includes(view)||(view==="deadline"&&clubHeader("deadline"))){
      PlayerLab.draw({team,box:box(),card,row,identity,save,select,redraw:draw});
    }
    if(view==="partners")partners();
    if(view==="strategy"&&clubHeader("strategy"))ClubStudy.draw({
      box:box(),team,card,row,select,identity,redraw:draw,trade:startTarget,save,money,club:id=>goClub("strategy",id)
    });
    if(view==="control")control();
    if(view==="trade")trade();
    if(conflict){
      const notice=node("p","Another tab changed this item. Review the latest version and retry your edit.");
      notice.setAttribute("role","alert");box().prepend(notice);conflict=false;
    }
    if(writeFailed||shortlistFailed)box().append(node("p","Storage unavailable. Changes may only last this session."));
  }
  return {draw,syncTabs,unsavedTrade,start,openClub,missingDashboardRoles,goClub,clubBrief,openTradeLink,returnsFor,target(p,id){team=String(id);startTarget(p);}};
})();
