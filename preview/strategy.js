"use strict";

// A movement-based lens stays separate from roster percentile similarity.
const ClubStudy=(()=>{
  const traits=["Fastball extension","Arm angle","Fastball velocity","Fastball spin","Whiffs","Chase induced","Strikeouts",
    "Peak exit velocity","Hard-hit rate","Barrel rate","Expected wOBA","Expected ISO","Walk rate","Sprint speed","Pitchers selected","High school picks"];
  // Finder percentiles are computed within role and level. Label related measurements explicitly.
  const searches=[
    ["track:extension_FF:0","Four-seam extension"],["track:arm:0"],["track:fastball:0"],
    ["track:spin_FF:0","Four-seam spin"],["track:misses:0"],["track:command:1"],["track:season:1","Strikeout rate"],
    ["track:peakEV:0"],["track:quality:1"],["track:quality:2"],["track:expected:2"],
    ["track:season:2","Actual ISO"],["track:season:0"],["track:speed:0"]
  ];
  function traitSearch(index,measurement){
    const [key,related]=searches[index];
    const target=measurement?Number(measurement[1].toFixed(1)):50;
    const fragment=searchFragment(index<7?"Pitchers":"Hitter","MLB","","closest",
      [{key,scale:"pct",op:"near",target}]);
    return button("Find players · "+(related||traits[index])+" near "+target+" %ile",
      ()=>{
        history.replaceState({...history.state,fromTrait:{role,years,market,focus,clubOrder}},"");
        navigate("finder",false,true,fragment);
      },"seeMetrics");
  }
  function evidenceNote(){
    const details=element("details",null,"traitEvidence");
    details.append(element("summary","No confirmed acquisition preferences"),
      element("p","A separate 2021–25 study checked 558 team, market and trait combinations. It matched similar players who moved, separating trades from signings."),
      element("p","463 had too few players or seasons. 53 were unstable. The remaining 42 could not be distinguished from chance after testing many traits."),
      element("p","The broader comparisons here describe past moves. Budget, player availability and roster openings can all influence these gaps."));
    return details;
  }
  const pages={moves:"Acquisitions",field:"Defense",draft:"Draft",grades:"Scouting grades",pressure:"Roster pressure",watch:"Trade watch",depth:"Depth & pay"};
  let field=0,clubOrder="name";
  let regime="all";
  let tab="moves",years="5",market="-1",role="pit",type="prospects",level="all",focus="",region="team",query="";
  const intel=()=>snapshot.strategy;
  function signal(p,club,period="5",kind="-1"){
    const data=intel(),ranks=data?.ranks[p.id],rows=(period==="office"?snapshot.lab?.operations.office[kind]:data?.groups[period+"/"+kind])?.[club];
    if(!ranks||!rows)return null;
    const matched=[];
    rows.slice(0,14).forEach((r,i)=>{
      if(!r||r[0]<3||ranks[i]==null||(i>=7)!==(p.role==="Hitter"))return;
      matched.push({name:traits[i],value:ranks[i],push:r[3]*(ranks[i]-50)/100});
    });
    if(!matched.length)return null;
    matched.sort((a,b)=>Math.abs(b.push)-Math.abs(a.push));
    return {matched,score:matched.reduce((n,m)=>n+m.push,0)/matched.length};
  }
  function effects(p,clubs){
    const vals=clubs.map(c=>signal(p,c)?.score??0);
    const avg=vals.reduce((a,b)=>a+b,0)/vals.length;
    const sd=Math.sqrt(vals.reduce((a,b)=>a+(b-avg)**2,0)/vals.length)||1;
    const coefficient=intel()?.weights[p.free?"FA":"trades"].at(-1)||0;
    return vals.map(v=>Math.round(Math.max(-3,Math.min(3,(v-avg)/sd))*coefficient*10000));
  }
  function open(name,candidate){
    tab=name;query="";focus="";
    if(name==="watch"&&candidate){
      type=intel()?.prospects[candidate.id]&&!intel().players[candidate.id]?"prospects":"players";
      region="league";level="all";query=candidate.name;
    }
  }
  function draw(ui){
    const {box,team,card,row,select,identity,redraw,trade,save,money}=ui;
    const data=intel(),org=Number(team);
    const restore=history.state?.fromTrait;
    if(restore&&data){
      ({role,years,market,focus,clubOrder}=restore);
      tab="moves";
      history.replaceState({...history.state,fromTrait:null},"");
      requestAnimationFrame(()=>{
        if(view!=="strategy")return;
        const action=box.querySelector(".studyGrid .seeMetrics");
        action?.focus({preventScroll:true});action?.scrollIntoView({block:"nearest"});
      });
    }
    if(!data){box.append(card("Waiting for the season research snapshot."));return;}
    const nav=element("div",null,"fanBar studyTabs");
    for(const [k,label] of Object.entries(pages)){
      if(!snapshot.exchange&&k==="field")continue;
      if(!snapshot.lab&&["grades","pressure"].includes(k))continue;
      const b=button(label,()=>{open(k);redraw();});
      b.setAttribute("aria-pressed",String(tab===k));nav.append(b);
    }
    box.append(nav);
    const pool=snapshot.players.filter(p=>p.discoverable!==false&&p.activeRoster&&p.org&&!p.free);
    const current=Array.from(new Map(pool.filter(p=>p.org===org).map(p=>[p.id,p])).values());
    const controls=element("div",null,"fanBar");
    const choice=(label,pairs,value,change)=>{
      const wrap=element("label",label);
      wrap.append(select(label,pairs,value,v=>{change(v);query="";focus="";redraw();}));controls.append(wrap);
    };
    const note=text=>element("p",text,"officeNote");
    const grid=element("div",null,"fanGrid studyGrid");
    if(tab==="field"){
      const prior=snapshot.exchange.prior;
      const overview=card("Defense in acquisitions"),compare=card(fieldPositions[field]+" · League comparison");
      overview.append(note("Five winters · Position-adjusted fielding percentiles of incoming players, compared with other movers at that position. Select a row to compare teams."));
      for(const [i,label] of fieldPositions.entries()){
        const [n,pct,gap]=prior[org][i];
        const b=button(label,()=>{field=i;redraw();});
        b.setAttribute("aria-pressed",String(field===i));
        overview.append(row(b,element("small",n>=3?"P"+Math.round(pct)+" · "+signedRun(gap)+" pts · n="+n:n+" measured · low sample")));
      }
      const ranks=entries.map(([id])=>[id,prior[id][field]]).filter(([,r])=>r[0]>=3).sort((a,b)=>b[1][2]-a[1][2]);
      const wrap=element("div",null,"studyClubs");
      for(const [j,[id,[n,pct,gap]]] of ranks.entries()){
        wrap.append(row(button((j+1)+" · "+orgs[id],()=>ui.club(id)),element("small",signedRun(gap)+" pts · n="+n)));
      }
      if(!ranks.length)wrap.append(note("Too few measured acquisitions at this position."));
      compare.append(wrap);
      grid.append(overview,compare);
      box.append(grid,note("2021–22 through 2025–26 · New clubs only. At least 200 innings, four same-position movers at other teams and three acquisitions per displayed trend. Gaps shrink toward zero by six average observations. Small samples describe recent moves, not scouting intent."));
      return;
    }
    if(tab==="pressure"){
      const records=snapshot.lab?.operations.pressure[org];
      if(!records){box.append(note("No dated roster study."));return;}
      const spots=Object.values(records).filter(a=>a[0]).length;
      const a=card(spots+" / 40 listed"),b=card("Rule 5 watch");
      a.append(note("December 12, 2026 · Listed players with zero or one remaining option. Zero options can limit minor-league assignments."));
      b.append(note("Outside the dated 40-man roster. R5 marks a source flag for review. December years are projected first protection windows. Eligibility and selection still require verification."));
      const roster=new Map(current.map(p=>[p.id,p]));
      const rows=Object.entries(records).filter(([pid])=>roster.has(+pid)).sort(([,v],[,w])=>(v[0]?v[1]??9:v[2])-(w[0]?w[1]??9:w[2]));
      for(const [id,[on,left,window]] of rows){
        const p=roster.get(+id);
        if(on&&left!=null&&left<=1)a.append(row(identity(p),element("strong",left?"1 option":"Out of options"),save(p)));
        if(!on&&window&&window<=2027)b.append(row(identity(p),element("strong",window===2026?"R5 flag":"Dec 2027"),save(p)));
      }
      grid.append(a,b);
      box.append(grid,note("Roster count uses the full dated MLB list. Player rows require matching current membership. Option and protection flags come from the December depth snapshot. Contract rights and December transaction restrictions can affect availability."));
      return;
    }
    if(tab==="grades"){
      choice("Draft sample",[["all","2021–26 drafts"],["office","Since leadership change"]],regime,v=>regime=v);
      choice("Player type",[["pit","Pitchers"],["bat","Hitters"]],role,v=>role=v);
      const a=card("Pre-draft scouting grades"),b=card("League comparison");
      const keys=["Hit","Power","Run","Arm","Field","Fastball","Slider","Curveball","Changeup","Control","Overall"];
      const results=snapshot.lab.operations.grades[regime],idx=focus===""?(role==="bat"?0:5):+focus;
      a.append(note("20–80 grades vs other clubs’ picks within 30 selections in the same draft. Eight neutral observations temper small samples. Overall covers both roles."));
      if(regime==="office")a.append(note(windowLabel(team,"tenure")));
      keys.forEach((name,i)=>{
        if(i!==10&&(i<5)!==(role==="bat"))return;
        const r=results[team][i],btn=button(name,()=>{focus=String(i);redraw();});
        btn.setAttribute("aria-pressed",String(i===idx));
        a.append(row(btn,element("small",r?r[1].toFixed(1)+" vs "+r[2].toFixed(1)+" · n="+r[0]:"No matched grades")));
      });
      b.append(note(keys[idx]+" · Adjusted gap in grade points. Three observations required."));
      const wrap=element("div",null,"studyClubs");
      entries.map(([id])=>[id,results[id][idx]]).filter(([,r])=>r&&r[0]>=3).sort((a,b)=>b[1][3]-a[1][3]).forEach(([id,r],j)=>{
        wrap.append(row(button((j+1)+" · "+orgs[id],()=>ui.club(id)),element("strong",(r[3]>0?"+":"")+r[3].toFixed(1))));
      });
      b.append(wrap);grid.append(a,b);box.append(controls,grid,note("MLB Pipeline draft reports · First 300 selections each year where a listed grade and enough comparison picks were available. Missing grades are excluded."));
      return;
    }
    if(tab==="moves"||tab==="draft"){
      const draft=tab==="draft";
      if(!draft){
        choice("Players",[["pit","Pitchers"],["bat","Hitters"]],role,v=>role=v);
        choice("Acquired via",[["-1","Trades + signings"],["0","Signings"],["1","Trades"]],market,v=>market=v);
      }
      if(draft&&years==="office")years="5";
      choice("Sample",[...(!draft&&snapshot.lab?[["office","Since leadership change"]]:[]),["5",draft?"2022–26 drafts":"Last 5 winters"],["3",draft?"2024–26 drafts":"Last 3 winters"]],years,v=>years=v);
      const k=draft?"-1":market;
      const group=years==="office"?snapshot.lab.operations.office[k]:data.groups[years+"/"+k];
      const rows=group[org].map((r,i)=>({r,i})).filter(({i})=>draft?i>=14:role==="pit"?i<7:i>=7&&i<14);
      const panel=card(draft?"First 300 selections":"Acquisition history");
      const aside=card(draft?"Compare draft classes":"Similar player profiles");
      const fmt=n=>n.toFixed(1)+(draft?"%":"");
      const signed=v=>(v>0?"+":"")+v.toFixed(1);
      panel.append(note(draft?"Pick share vs other teams in the same 30-pick bands. School type uses known entries only.":"Acquired players vs other movers of the same role, winter and move type. Values are pre-move percentiles."));
      if(!draft)panel.append(evidenceNote());
      if(years==="office")panel.append(note(windowLabel(team,"tenure")+" · up to five completed winters. Other clubs use their respective handoffs."));
      if(draft)rows.sort((a,b)=>Math.abs(b.r?.[3]||0)-Math.abs(a.r?.[3]||0));
      for(const {i,r} of rows){
        const btn=button("",()=>{
          focus=focus===String(i)?"":String(i);redraw();
          box.querySelector('[data-trait="'+i+'"]')?.focus({preventScroll:true});
        },"studyTrait");
        btn.dataset.trait=i;
        btn.setAttribute("aria-pressed",String(focus===String(i)));
        const title=element("span",traits[i]);
        const enough=r&&r[0]>=3;
        title.append(element("small",r?fmt(r[1])+" vs "+fmt(r[2])+" · n="+r[0]:"No qualifying sample"));
        const rail=element("span",null,"studyRail"),fill=element("i");
        const width=enough?Math.min(49,Math.abs(r[3])*2.5):0;
        fill.style.width=width+"%";fill.style.left=(enough&&r[3]<0?50-width:50)+"%";rail.append(fill);
        btn.append(title,rail,element("strong",enough?signed(r[3]):"—"));
        panel.append(btn);
        if(!draft&&focus===String(i)){
          const explanation=enough?"Search near the acquired group’s average.":"Small sample. Search near the league midpoint.";
          const proxy={0:"Four-seam extension only.",3:"Four-seam spin only.",11:"Uses actual ISO because expected ISO is unavailable."};
          panel.append(note(explanation+" Uses role percentiles. "+(proxy[i]||"")),
            traitSearch(i,enough?r:null));
        }
      }
      panel.append(note("Bars show adjusted gaps. Each older season gets 80% of the next season’s weight. Eight neutral observations temper small samples. Fewer than three observations receive no score."));
      if(focus!==""||draft){
        const i=focus!==""?Number(focus):rows[0].i;
        aside.replaceChildren(element("h2",traits[i]),note("Adjusted gap · "+(draft?"percentage points":"percentile points")+" vs peers. Choose a club to compare."));
        const ranked=entries.map(([id])=>[id,group[id][i]]).filter(([,r])=>r&&r[0]>=3).sort((a,b)=>b[1][3]-a[1][3]);
        const list=element("div",null,"studyClubs");
        if(!draft){
          const sort=select("Club comparison order",[["name","Club name"],["gap","Adjusted gap · high to low"]],clubOrder,value=>{
            clubOrder=value;redraw();
            box.querySelector('[aria-label="Club comparison order"]')?.focus({preventScroll:true});
          });
          aside.append(sort);
          if(clubOrder==="name")ranked.sort(([a],[b])=>orgs[a].localeCompare(orgs[b]));
        }
        for(const [j,[id,r]] of ranked.entries()){
          const b=button((draft?(j+1)+" · ":"")+orgs[id],()=>ui.club(id));
          b.setAttribute("aria-current",String(id===team));
          list.append(row(b,element("strong",signed(r[3]))));
        }
        if(!ranked.length)list.append(note("No eligible clubs."));
        aside.append(list,button("Back to "+(draft?"draft overview":"matches"),()=>{focus="";redraw();},"seeMetrics"));
        if(draft)aside.lastChild.remove();
      }else{
        aside.append(note("MLB players and free agents who resemble past acquisitions. Select a trait to compare clubs or search for players."));
        const matches=snapshot.players.filter(p=>p.discoverable&&p.org!==org&&(p.free||p.activeRoster)&&
          (p.role==="Hitter")===(role==="bat")&&p.level==="MLB"&&(!p.performanceYear||p.performanceYear===2026))
          .map(p=>[p,signal(p,org,years,market)]).filter(([,m])=>m&&m.score>0&&m.matched.length>=2).sort((a,b)=>b[1].score-a[1].score);
        if(!matches.length)aside.append(note("Too few shared measurements. Try both acquisition types or five winters."));
        for(const [p,m] of matches.slice(0,8)){
          const label=identity(p),top=m.matched.find(t=>t.push>0);
          label.append(element("small",top.name+" · "+Math.round(top.value)+" percentile · "+m.matched.length+" traits"));
          aside.append(row(label,p.free?save(p):button("Build trade",()=>trade(p))));
        }
      }
      grid.append(panel,aside);box.append(controls,grid);
      box.append(note(draft?"Draft position uses the listed player position. No professional tracking measurements are attributed to draft day.":"November–February through winter 2025–26 · Single-team MLB seasons with 100+ PA or BF. A pattern in completed moves can reflect supply, budget or chance. It cannot establish front-office intent."));
    }else if(tab==="watch"){
      choice("Pool",[["prospects","Ranked prospects"],["players","MLB contracts"]],type,v=>type=v);
      choice("Show",[["team",clubCodes[team][0]+" only"],["league","All organizations"]],region,v=>region=v);
      choice("Role",[["all","All players"],["bat","Hitters"],["pit","Pitchers"]],level,v=>level=v);
      const search=element("input");search.type="search";search.placeholder="Find a player";search.value=query;
      search.setAttribute("aria-label","Filter trade watch");controls.append(search);
      const pro=type==="prospects",panel=card(pro?"Prospect trade watch":"MLB trade watch"),list=element("div");
      const seen=new Set();
      const ranked=pool.filter(p=>{
        const r=data[type][p.id];
        if(!r||p.org!==r[0]||region==="team"&&p.org!==org||seen.has(p.id)||level!=="all"&&(level==="bat")!==(p.role==="Hitter"))return false;
        seen.add(p.id);return true;
      }).sort((a,b)=>data[type][b.id][pro?3:4]-data[type][a.id][pro?3:4]||a.name.localeCompare(b.name));
      panel.append(note("Relative trade tendency among current members with matching season inputs. Small differences are uncertain. Open a player’s factors to see what raised or lowered their score."),list);
      function filter(){
        const subset=ranked.map((p,i)=>[p,i+1]).filter(([p])=>searchableName(p).includes(clean(query)));
        list.replaceChildren(note(subset.length+" eligible · "+(pro?"MLB Pipeline team lists · role, rank, level, prior list and roster competition":"2026 opening service, base salary, guaranteed years and season profile")));
        let shown=0;
        const more=button("Show more",expand);
        function expand(){
          more.remove();
          for(const [p,i] of subset.slice(shown,shown+15)){
            const r=data[type][p.id],label=identity(p);
            const why=element("details",null,"studyWhy");
            why.append(element("summary","Factors"));
            const names=pro?["Team rank","Level","Prior list","Role & competition"]:["Stats & role","Service","Contract"];
            for(const [j,x] of r.slice(pro?4:5).entries())why.append(element("small",names[j]+(x>4?" ↑":x< -4?" ↓":" · neutral")));
            label.append(element("small",pro?"System #"+r[1]+" · "+({11:"AAA",12:"AA",13:"High-A",14:"A",16:"Rookie"}[r[2]]||"Limited sample"):
              "Opening service "+service(r[1])+" · "+money(r[2])+" · "+r[3]+" future guaranteed years"),why);
            list.append(row(element("strong","#"+i),label,p.org===org?save(p):button("Build trade",()=>trade(p))));
          }
          shown+=15;if(shown<subset.length)list.append(more);
        }
        expand();
      }
      search.oninput=()=>{query=search.value;filter();};filter();
      panel.append(note(pro?"Four winter replays · 0.582 average AUC vs 0.557 for team rank alone.":"Four winter replays · 0.610 average AUC vs 0.552 using player performance and role alone."),
        note("AUC measures how often a traded player ranked above a player who stayed. Chance is 0.500."));
      box.append(controls,panel,note("A trade is rare even among leaders. Ranks are exploratory, not odds or reports of availability. Players who changed systems drop out until the next season study."));
    }else{
      const payroll=card("Contract outlook"),depth=card("Projected depth");
      const known=current.filter(p=>snapshot.office?.terms[p.id]?.fixed);
      payroll.append(note("Remaining fixed base salaries · All guaranteed seasons, excluding options. Missing records are excluded."));
      const sum=known.reduce((n,p)=>n+snapshot.office.terms[p.id].total,0);
      payroll.append(element("h2",money(sum)+" · "+known.length+" contracts"));
      for(const p of known.sort((a,b)=>snapshot.office.terms[b.id].total-snapshot.office.terms[a.id].total)){
        const t=snapshot.office.terms[p.id];
        payroll.append(row(identity(p),element("strong",money(t.total)+" / "+t.fixed+" yr")));
      }
      depth.append(note("RosterResource · "+data.asOf+" snapshot · projected playing time and WAR for matched active players. Service shown in years and days."));
      const seen=new Set();
      for(const p of current.filter(p=>data.depth[p.id]?.[0]===org).sort((a,b)=>Office.positions.indexOf(Office.position(a))-Office.positions.indexOf(Office.position(b)))){
        if(seen.has(p.id))continue;
        seen.add(p.id);
        const [,days,pt,war]=data.depth[p.id],label=identity(p);
        label.append(element("small","Service · "+service(days)));
        depth.append(row(label,element("strong",(pt??"—")+(p.role==="Hitter"?" PA":" IP")+" · "+(war??"—")+" WAR")));
      }
      grid.append(payroll,depth);box.append(grid);
    }
  }
  function service(days){return days==null?"unknown":Math.floor(days/172)+"y "+days%172+"d";}
  return {draw,signal,effects,open};
})();

if(typeof module!=="undefined")module.exports=ClubStudy;
