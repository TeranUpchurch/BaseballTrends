"use strict";

const snapshot = window.currentFit;
if(startupFailed||!snapshot)throw new Error("Incomplete site download");

const {orgs} = snapshot;

// Mobile market browsing uses exact exported scores. Peer evidence is required
// before calculating any new scores, opening a report or exporting a CSV.
let peerIntent=0;
function peerPaths(role,skipFG=false){
  const paths=snapshot.peerAssets?.[role]||[];
  return skipFG&&snapshot.hitterFG?paths.filter(path=>!snapshot.hitterFG.includes(path)):paths;
}
async function loadPeers(role,skipFG=false){
  const pending=snapshot.peerAssets;
  if(!pending)return;
  const jobs=(role?[role]:Object.keys(pending)).flatMap(r=>
    peerPaths(r,skipFG).map(path=>({role:r,path})));
  const blocks=await requestPeerBlocks(jobs.map(job=>job.path));
  // Overlapping report, profile and CSV requests share downloads. Commit once.
  const fresh=jobs.map((job,i)=>({...job,block:blocks[i]}))
    .filter(job=>pending[job.role]?.includes(job.path));
  applyPeerMetrics(snapshot.players,fresh.map(job=>job.block),fresh.map(job=>job.role));
  for(const {role,path} of fresh){
    pending[role]=pending[role].filter(other=>other!==path);
    if(!pending[role].length)delete pending[role];
    peerBlocks.delete(path);
    // Invalidate cells computed before the supplemental fields arrived.
    if(snapshot.hitterFG?.includes(path))groupsCache.clear();
  }
  if(!Object.keys(pending).length)delete snapshot.peerAssets;
}
// Ignore a superseded selection, but leave shared downloads available for reuse.
function dismissPeerStatus(){
  peerIntent++;
  $("peerStatus").hidden=true;
}
function withPeers(resume,role,skipFG=false){
  return withComparison(resume,()=>loadPeers(role,skipFG));
}
function withComparison(resume,load){
  cancelReport();
  const intent=++peerIntent;
  const status=$("peerStatus");
  status.hidden=false;
  status.textContent="Loading comparison stats…";
  return load().then(()=>{
    if(intent!==peerIntent)return;
    status.hidden=true;
    resume();
  },()=>{
    if(intent!==peerIntent)return;
    status.replaceChildren("Comparison stats unavailable. ",button("Retry",()=>{
      withComparison(resume,load);
    }));
  });
}
const players=[...snapshot.players,...(snapshot.internationalPlayers||[])];
const transactionModel=TransactionModel.create(snapshot);

const $ = id => document.getElementById(id);

const entries = Object.entries(orgs).sort((a,b) => a[1].localeCompare(b[1]));

const roles = ["All roles","Hitter","Starter","Reliever"];
function fitsRole(p,wanted){
  return wanted==="All roles"||(wanted==="Pitchers"?["Starter","Reliever"].includes(p.role):p.role===wanted);
}
function matchesRole(p){return fitsRole(p,role);}
function freeBoard(){return view==="market"||view==="target"&&$("pool").value==="free";}

const pitches = {FF:"Four-seamer",SI:"Sinker",FC:"Cutter",SL:"Slider",ST:"Sweeper",CU:"Curveball",KC:"Knuckle curve",CH:"Changeup",FS:"Splitter",SV:"Slurve",CS:"Slow curve",EP:"Eephus",KN:"Knuckleball",FO:"Forkball",SC:"Screwball",FA:"Fastball"};

const presetInfo = {

 season:["Season profile","Walk rate|Strikeout rate|Isolated power","%|%|avg","All levels"],

 production:["Batting production","Batting average|On-base percentage|Slugging","avg|avg|avg","All levels"],

 runprevention:["Run prevention","ERA|WHIP|Strike rate","num|num|%","All levels"],

 tracked:["Plate approach","Chase rate|Contact per swing|Pulled-air rate","%|%|%","MLB + Triple-A"],

 quality:["Batted ball quality","Exit velocity|Hard-hit rate|Barrel rate","mph|%|%","MLB + Triple-A"],

 batpath:["Swing mechanics","Bat speed|Swing length|Attack angle","mph|ft|°","MLB · bat tracking"],
 spray:["Spray direction","Pull rate|Center rate|Opposite-field rate","%|%|%","MLB · FanGraphs"],
 expected:["Expected offense","Expected average|Expected slugging|Expected wOBA","avg|avg|avg","MLB"],

 value:["Offensive value","wRC+|wOBA|BABIP","num|avg|avg","MLB · FanGraphs"],

 baserunning:["Steal activity","Steals per PA|Attempts per PA","%|%","All levels"],

 speed:["Sprint speed","Sprint speed","ft/s","MLB · Statcast"],

 versatility:["Versatility","Positions with 5+ games","int","All levels"],

 stuff:["Pitch quality","Stuff+|Location+|Pitching+","num|num|num","MLB · FanGraphs"]

};

const dataNames = {AvgBatSpeed:"Bat speed",SwingLength:"Swing length",FastSwingPercent:"Fast-swing rate",AttackAngle:"Attack angle",EV:"Exit velocity",maxEV:"Maximum exit velocity",EV90:"90th-percentile exit velocity",LA:"Launch angle",gamesPlayed:"Games",plateAppearances:"Plate appearances",atBats:"At-bats",hits:"Hits",doubles:"Doubles",triples:"Triples",homeRuns:"Home runs",rbi:"RBI",baseOnBalls:"Walks",strikeOuts:"Strikeouts",stolenBases:"Stolen bases",caughtStealing:"Caught stealing",avg:"AVG",obp:"OBP",slg:"SLG",ops:"OPS",gamesPitched:"Games pitched",gamesStarted:"Starts",inningsPitched:"Innings pitched",battersFaced:"Batters faced",era:"ERA",whip:"WHIP",strikePercentage:"Strike rate",saves:"Saves",holds:"Holds",sp_stuff:"Stuff+",sp_location:"Location+",sp_pitching:"Pitching+",BaseRunning:"Baserunning runs",birth:"Age",height:"Height",weight:"Weight"};

const clean = s => String(s||"").replaceAll(".","").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

const pretty = key => dataNames[key] || (key.startsWith("sp_") ? ({s:"Stuff+",l:"Location+",p:"Pitching+"}[key.split("_")[1]]||"Pitch model")+" · "+(pitches[key.split("_")[2]]||key.split("_")[2]) : key);

function element(tag,text,cls) {

  const node=document.createElement(tag);

  if(text!=null) node.textContent=text;

  if(cls) node.className=cls;

  return node;

}

function button(text,fn,cls) {

  const node=element("button",text,cls); node.type="button"; node.addEventListener("click",fn); return node;

}

// Local player results are ordinary buttons. Keep Tab and native activation
// available while providing the same shortcuts in each search.
function playerSearchKeys(input,results){
  const status=element("span",null,"searchFeedback");
  status.setAttribute("role","status");
  results.after(status);
  input.addEventListener("input",()=>{
    const count=results.querySelectorAll("button").length;
    status.textContent=!input.value.trim()?"":!count?results.textContent:
      count+(count===1?" match shown. ":" matches shown. ")+"Use the arrow keys to choose a player.";
  });
  const handle=event=>{
    if(event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const typing=event.currentTarget===input;
    const buttons=results.querySelectorAll("button");
    const index=[...buttons].indexOf(event.target);
    const key=event.key;
    if(key==="Escape"){
      event.preventDefault();
      input.value="";
      status.textContent="";
      results.replaceChildren();
      input.focus();
    }else if(typing&&key==="Enter"&&buttons.length){
      event.preventDefault();
      buttons[0].click();
    }else if(buttons.length&&(key==="ArrowDown"||key==="ArrowUp")){
      event.preventDefault();
      const next=typing?(key==="ArrowDown"?0:buttons.length-1):index+(key==="ArrowDown"?1:-1);
      (buttons[next]||input).focus();
    }else if(!typing&&(key==="Home"||key==="End")){
      event.preventDefault();
      buttons[key==="Home"?0:buttons.length-1].focus();
    }
  };
  input.addEventListener("keydown",handle);
  results.addEventListener("keydown",handle);
}

function options(select, pairs, value) {

  select.replaceChildren(...pairs.map(([v,n])=>new Option(n,v)));

  if(pairs.some(([v])=>String(v)===String(value))) select.value=String(value);

}

function rawFmt(v, unit) {

  if(v==null) return "Unavailable";

  if(unit==="%") return (v*100).toFixed(1)+"%";

  if(unit==="avg") return v.toFixed(3);

  if(unit==="int") return Math.round(v).toString();

  return v.toFixed(unit==="num"?2:1)+(unit==="num"?"":" "+unit);

}

function searchableName(p){
  const names=[p.name,p.nativeName,p.officialName].filter(Boolean);
  if(p.international||p.sourceLeague){
    for(const name of names.slice()){
      const parts=name.split(" ");
      if(parts.length>1)names.push([parts.pop(),...parts].join(" "));
    }
    return clean(names.flatMap(name=>[name,name.replaceAll("-"," "),name.replaceAll("-","")]).join(" "));
  }
  return clean(names.join(" "));
}

function seasonStatus(p){
  if(p.ranks?.length)return "ranked";
  return Object.keys(p.stats||{}).length?"line":"empty";
}

function coverageReason(p){
  if(seasonStatus(p)==="empty")return "No season line is available for "+p.name+". Roster and transaction records can arrive before game statistics.";
  const n=p.sample, unit=p.role==="Hitter"?"PA":"BF";
  const minimum=p.provisional?25:100;
  if(Number.isFinite(n)&&n<minimum)return (p.performanceYear||snapshot.season)+" · "+n+" "+unit+" recorded. The "+(p.provisional?"prior-season fallback":"season profile")+" needs "+minimum+" "+unit+" for percentiles.";
  return "The available season line has no complete percentile comparison.";
}

function metadata(p) {

  const membership=p.international?(p.free?"International free agent":p.internationalTeam):p.org?orgs[p.org]:(p.free && dateIndex===latestDate?"Free agent":"Historical record");

  return [membership,p.bio.position||p.role,p.rookieLeague||p.level,seasonStatus(p)==="empty"?"No season line":(p.performanceYear||snapshot.season)+" stats"].join(" · ");

}

function metricUnit(k,r=role) {
  if(k.startsWith("track:")){
    const [,group,i]=k.split(":");
    return info(group,r)[2].split("|")[i];
  }

  if(k==="bio:height") return "in"; if(k==="bio:weight") return "lb"; if(k==="bio:birth") return "yr";

  const name=k.split(":")[1];

  if(name.endsWith("%+") || name==="C+SwStr%+") return "num";
  if(name.endsWith("%") || name==="FB%1" || name==="strikePercentage") return "%";
  if(["FBv","EV","maxEV","EV90","AvgBatSpeed"].includes(name)||name.startsWith("pfxv")||name.startsWith("piv")) return "mph";
  if(name.startsWith("pfxsp")) return "rpm";
  if(name==="SwingLength") return "ft";

  if(["avg","obp","slg","ops","wOBA","BABIP","ISO"].includes(name)) return "avg";

  return "num";

}

function customBuild(key) {
  for(const p of players){
    if(p.tracking)delete p.tracking.custom;
    const rank=metricRank(p,key),value=statValue(p,key);
    if(Number.isFinite(rank)&&Number.isFinite(value)){
      p.tracking ||= {};
      p.tracking.custom={values:[value],ranks:[rank]};
    }
  }
  groupsCache.clear();transactionModel.clear();
}

function info(key,role) {
  if(WideFit.labels[key])return [WideFit.labels[key],"Measured percentiles","num","At least three peers per metric"];

  if(key==="blend") {
    const parts=selectedGroups.map(g=>info(g.key,role));
    return ["Combined profile",parts.map(d=>d[1]).join("|"),parts.map(d=>d[2]).join("|"),"Complete coverage across selected groups"];
  }
  if(isGlove(key)&&statcastGroups[key])return [...statcastGroups[key],"MLB · Statcast · Primary position percentiles"];
  if(statcastGroups[key])return [...statcastGroups[key],"MLB + Triple-A · Statcast"];
  const [trait,first,second]=key.split("_");
  if(pitchDetails[trait]){
    const [label,names,units]=pitchDetails[trait];
    return [pitches[first]+" "+label,names,units,"MLB + Triple-A · Statcast"];
  }
  if(trait==="shape") return [pitches[first]+" shape","Induced vertical break|Horizontal break magnitude","in|in","MLB + Triple-A"];
  if(trait==="velocity") return [pitches[first]+" velocity","Velocity","mph","MLB + Triple-A"];
  if(trait==="extension") return [pitches[first]+" extension","Release extension","ft","MLB + Triple-A"];
  if(trait==="spin") return [pitches[first]+" spin","Spin rate","rpm","MLB + Triple-A"];
  if(trait==="separation") return [pitches[first]+" / "+pitches[second]+" separation","Velocity separation|Vertical separation|Horizontal separation","mph|in|in","MLB + Triple-A"];
  if(key==="custom") return ["Individual stat",statTitle(custom,role),metricUnit(custom,role),"Percentiles within level and role"];

  if(key.startsWith("release_")) return ["Release & spin","Release extension|Spin rate","ft|rpm","MLB + Triple-A · "+pitches[key.slice(8)]];

  if(pitches[key]) return ["Pitch movement","Velocity|Induced vertical break|Horizontal break magnitude","mph|in|in","MLB + Triple-A · "+pitches[key]];

  if(role!=="Hitter" && key==="season") return ["Season profile","Walk rate|Strikeout rate|Home run rate","%|%|%","All levels"];

  if(role!=="Hitter" && key==="value") return ["Pitching value","FIP|xFIP|SIERA","num|num|num","MLB · FanGraphs"];

  return presetInfo[key];

}

const groupsCache=new Map();

const latestDate=snapshot.dates.length-1;
let selectedGroups=[];
let tradesOnly=false, signingsOnly=false;
function signing(p){
  return p.activeRoster&&p.acquisitions?.findLast(a=>a.type==="Signed as Free Agent"&&a.date>snapshot.dates[0]&&a.org===p.org);
}
function signedMarket(){
  return view==="market"&&$("marketRegion").value!=="international"&&$("includeSigned").checked;
}
let view="market",role="All roles",preset="complete",custom="bio:birth",dateIndex=latestDate,page=0,chosen=null;

let active=null;

let lastRows=[];

// Keep only stable profile keys on this device. Never persist availability or scores.
const savedKey="bt.shortlist.v1";
const profileKey=p=>String(p.id)+"/"+p.role;
const saved=new Set();
let savedRaw;
function readSaved(){
  savedRaw=preference(savedKey);
  let keys=[];
  try{keys=JSON.parse(savedRaw||"[]");}catch{}
  const known=new Set(Array.isArray(keys)?keys:[]);
  saved.clear();
  for(const p of players){
    if(p.discoverable!==false&&known.has(profileKey(p)))saved.add(profileKey(p));
  }
}
function toggleShortlist(p){
  // Apply the visible button's intent even if another tab just saved the same player.
  const key=profileKey(p),remove=saved.has(key);
  if(preference(savedKey)!==savedRaw)readSaved();
  if(remove)saved.delete(key);else saved.add(key);
  const serialized=saved.size?JSON.stringify([...saved]):null;
  remember(savedKey,serialized);
  savedRaw=preference(savedKey);
  savedCount();
  return savedRaw===serialized;
}
function savedCount(){
  $("savedCount").textContent=saved.size;
  const option=$("mobileView").querySelector('option[value="shortlist"]');
  if(option)option.textContent="Shortlist ("+saved.size+")";
}
function savedButton(p){
  const control=$("savePlayer");
  control.hidden=!p||p.discoverable===false||p.id==null;
  if(control.hidden)return;
  const marked=saved.has(profileKey(p));
  control.textContent=marked?"✓ Saved":"+ Shortlist";
  control.setAttribute("aria-pressed",String(marked));
  control.setAttribute("aria-label",(marked?"Remove from shortlist · ":"Save to shortlist · ")+p.name);
  control.title=marked?"Remove from shortlist":"Save to shortlist";
}
$("savePlayer").addEventListener("click",()=>{
  const p=lastRows[chosen]?.player||(view==="player"?active:null);
  if(!p||p.discoverable===false||p.id==null)return;
  $("saveNotice").hidden=toggleShortlist(p);
  if(view==="shortlist"){
    chosen=Math.min(chosen,lastRows.length-2);
    render();
    if(!saved.size)$("findPlayer").focus();
    else $("list").querySelector('[aria-pressed="true"]')?.focus();
  }else savedButton(p);
});
window.addEventListener("storage",event=>{
  if(event.storageArea!==localStorage)return;
  const shortlist=event.key===savedKey||event.key===null;
  if(shortlist){readSaved();savedCount();}
  FanDesk.syncTabs(event.key,shortlist);
  if(!shortlist)return;
  if(view==="shortlist")render();
  else savedButton(lastRows[chosen]?.player||(view==="player"?active:null));
});

function getGroups(p,basis=$("basis").value,at=dateIndex,profile=preset,selection=$("scope").value){
  const same=selection==="level" && !["NPB","KBO"].includes(p.level);
  const scope=same?p.level:selection==="level"?"*":selection;
  const wide=WideFit.labels[profile];
  const shared=wide&&(freeBoard()||view==="home");
  const key=[shared?"market":wide?profileKey(p):"",p.role,profile,scope,basis,$("window").value,at].join("/");
  if(!groupsCache.has(key)) {
    let clubsFor;
    let contributors=snapshot.players.filter(x=>x.role===p.role && FitModel.inLevel(x,scope));
    if(basis==="acquisitions") {
      const acquisitions=transactionModel.acquisitionFilter(snapshot.dates[at],$("window").value,true);
      clubsFor=x=>new Set(acquisitions(x).map(a=>a.org));
    }else if(at!==dateIndex)clubsFor=x=>[x.members[at]];
    if(!shared&&clubsFor)contributors=contributors.flatMap(x=>Array.from(clubsFor(x),org=>({...x,org})));
    if(wide&&!shared&&groupsCache.size>8)groupsCache.clear();
    groupsCache.set(key,shared?WideFit.index(contributors,clubsFor):wide?WideFit.build(contributors,p,profile,basis==="neighbors"):FitModel.buildGroups(contributors,p.role,profile,basis==="neighbors"));
  }
  if(shared){
    const index=groupsCache.get(key);
    if(index.last!==p){index.last=p;index.current=WideFit.forPlayer(index,p,profile,basis==="neighbors");}
    return index.current;
  }
  return groupsCache.get(key);
}

function profileWeights(p) {
  if(WideFit.labels[preset])return adjustments;
  if(preset!=="blend"&&!Object.keys(adjustments).length)return -1;
  return Scout.metricWeights(metricGroups(p.role),adjustments);
}

function compare(p,org) {
  if(WideFit.labels[preset])return WideFit.match(p,org,getGroups(p),adjustments);
  return FitModel.compare(p,org,getGroups(p),preset,profileWeights(p));
}

let combinedMode=false;
const destinationCache=new Map();
function boardMatch(player,org){
  const fit=compare(player,org);
  if(!combinedMode||!player.forecast)return fit;
  if(!destinationCache.has(player)){
    const ranking=forecastRanks(player,$("rankBoost").checked,"combined");
    destinationCache.set(player,new Map(ranking.map((r,i)=>[r.org,{...r,rank:i+1}])));
  }
  const destination=destinationCache.get(player).get(org);
  return {...(fit||{player,org}),destination};
}
function modelOrder(a,b){
  if(!a.destination&&!b.destination)return 0;
  return (b.destination?.share??-1)-(a.destination?.share??-1)||
    (a.player===b.player?a.org-b.org:0);
}
function boardValue(row){
  return combinedMode?row.destination?shareLabel(row.destination.share):"—":row.score!=null?row.score.toFixed(1):"—";
}

function byScore(a,b){return modelOrder(a,b)||returnOrder(a,b)||(b.score??-1)-(a.score??-1)||a.player.name.localeCompare(b.player.name)||String(orgs[a.org]||"").localeCompare(String(orgs[b.org]||""));}

function allTeams(p){return entries.map(([id])=>compare(p,Number(id))).filter(Boolean).sort(byScore);}

function setDate(i){

  dateIndex=i; $("rosterDate").value=String(i);

  for(const p of players) p.org=p.members[i];

  groupsCache.clear();transactionModel.clear();

}

function pickPlayer(p) {
  if(snapshot.peerAssets?.[p.role])return withPeers(()=>pickPlayer(p),p.role);

  const previous=view==="player"?boardVisits.get(history.state?.boardVisit):null;
  const sameRole=previous&&active?.role===p.role;
  const available=WideFit.labels[preset]?WideFit.choices(p).includes(preset):
    preset==="blend"?selectedGroups.every(group=>FitModel.profile(p,group.key)):FitModel.profile(p,preset);
  if(!sameRole||!available){combinedMode=false;preset="complete";adjustments={};}
  active=p; carry=p; role=p.role;

  $("search").value=$("playerQuery").value=""; hideSearch();
  navigate("player",true,false,"",()=>{
    if(previous?.preferences){
      const preferences={...previous.preferences};
      restoreRow={key:profileKey(p),club:preferences.club,preferences};
    }
  });

}

let pendingSearch="",developmentOrigin=null;
function navigate(next,keep=false,explicit=false,part="",setup){
  if(snapshot.peerAssets&&next!=="market"&&next!=="watch"&&!(next==="home"&&indexedDashboard())){
    const needed=next==="player"?active?.role:null;
    if(!needed||snapshot.peerAssets[needed])return withPeers(()=>navigate(next,keep,explicit,part,setup),needed);
  }
  document.querySelector(".briefBack")?.remove();
  pendingNavigation?.remove();
  pendingNavigation=null;
  if(snapshot.models&&["predictions","strategy"].includes(next)){
    return withModels(()=>navigate(next,keep,explicit,part,setup));
  }
  pendingSearch=next==="finder"?part:"";
  closeMenus();
  if(next==="transactions"&&part){
    tradesOnly=part==="trades";signingsOnly=part==="signings";
  }

  if(!Object.hasOwn(labels,next)) next="market";
  if(!keep&&next!==view)setDate(latestDate);

  if(next!==view){
    closeEditors();
    if(!keep)adjustments={};
    $("advanced").hidden=true;
    $("advancedButton").setAttribute("aria-expanded","false");
    document.querySelector(".filters").open=false;
  }
  $("mobileView").value=next;
  $("target").options[0].textContent=next==="market"?"All teams · best fit":["international","shortlist"].includes(next)?"Best organization":"Choose organization";
  $("targetLabel").textContent=next==="market"?"Rank free agents for":"Target organization";
  hideSearch();
  const previous=view;
  view=next; page=0; chosen=null; $("filter").value="";

  if(["market","international","transactions","shortlist"].includes(next) || (next==="target" && $("pool").value==="free")) setDate(latestDate);

  if(!keep){combinedMode=false;$("level").value="";$("prospects").value="";role=next==="player"?(active?.role||"All roles"):"All roles";preset="season";clearFilters(false);}

  restoreBoard(next,keep,explicit);
  if(next==="player"&&active&&!keep&&(explicit||!views.has(next)||views.get(next).role!==active.role)){
    combinedMode=false;preset="complete";adjustments={};
  }
  if(freeBoard()&&!keep&&(explicit||!views.has(next)))preset="complete";
  if(next!=="player"&&!freeBoard()&&WideFit.labels[preset]){preset="season";adjustments={};}
  if(next==="transactions"&&part){
    $("moveType").value="";$("moveDays").value="90";$("moveOrg").value="";$("filter").value="";
    page=0;restoreRow=null;
  }
  setup?.();
  const route=part?next+"/"+part:next==="player"&&active?"player/"+encodeURIComponent(profileKey(active)):
    next==="roster"&&$("source").value?"roster/"+$("source").value:
    next==="market"&&$("target").value?"market/"+$("target").value:next;
  // Keep the return target on the development entry, including across reload.
  // Back and Forward can then restore focus without rewriting the roster entry.
  if(location.hash!=="#"+route){
    const entry={boardVisit:newVisit()};
    if(previous==="roster"&&next==="growth"&&part.startsWith("club-")){
      entry.rosterVisit=history.state?.boardVisit;
    }
    history.pushState(entry,"","#"+route);
  }
  const focusDevelopment=next==="roster"&&developmentOrigin&&developmentOrigin===history.state?.boardVisit;
  developmentOrigin=next==="growth"?history.state?.rosterVisit:null;

  if(next==="predictions"){
    if(part==="replay"&&snapshot.lab?.destinations)openTradeReplay();
    else openScores(part==="accuracy");
  }
  controls();
  if(!keep&&!explicit&&views.has(next)&&[...$("sort").options].some(o=>o.value===views.get(next).values.sort))$("sort").value=views.get(next).values.sort;
  render();
  window.scrollTo({top:0,behavior:"instant"});
  if(focusDevelopment){
    const action=$("clubHub").querySelector("[data-club-development]");
    if(action){
      action.closest("details").open=true;
      action.focus({preventScroll:true});action.scrollIntoView({block:"nearest"});
    }
  }
  if(!["shortlist","compare","finder","predictions","home","watch","trade","partners","needs","control","strategy","transform","mechanics","growth","parks","deadline"].includes(next))countActivity(next);

}

function toolbar(show,id){$(id).hidden=!show;}

const customSelect=StatPicker.trigger("Individual stat",()=>StatPicker.open("Rank by a statistic",metricChoices,custom,key=>{
  custom=key;setPreset("custom");
}));
customSelect.id="statSelect";

const customLabel=element("label","Individual stat");customLabel.append(customSelect);

$("presets").after(customLabel);

const pitchSelect=element("select");pitchSelect.id="pitchTypeSelect"; const pitchLabel=element("label","Pitch type");pitchLabel.append(pitchSelect);customLabel.after(pitchLabel);

let metricChoices=[];
function metricMenu() {
  const candidates=view==="player"&&active?[active]:players.filter(matchesRole);
  const names=new Set(["bio:birth","bio:height","bio:weight"]);
  for(const p of candidates) {
    for(const k of Object.keys(p.stats||{})) names.add("stats:"+k);
    for(const k of Object.keys(p.fg||{})) names.add("fg:"+k);
    for(const key of trackingKeys(p)){
      if(role==="All roles"&&(key.startsWith("track:value:")||key==="track:season:2"))continue;
      names.add(key);
    }
  }
  metricChoices=[...names].map(k=>{
    const [kind,group]=k.split(":");
    return StatPicker.stat(k,role,kind==="track"&&statcastGroups[group]?"Statcast":({track:"Profile",fg:"FanGraphs",bio:"Bio",stats:"Season"}[kind]));
  }).sort((a,b)=>a[1].localeCompare(b[1]));
  if(!names.has(custom))custom="bio:birth";
  const choice=metricChoices.find(([k])=>k===custom);
  customSelect.showChoice(choice[1],choice[3]);
  customBuild(custom);
}
function blendChoices(forRole=role) {
  if(forRole==="Hitter")return ["season","tracked","quality","decisions","zonecontact","trajectory","balltypes","expectedContact","peakEV","production","value","expected","batpath","spray","baserunning","speed","defense","versatility"];
  const keys=["season","runprevention","command","misses","allowed","fastball","extensionAll","delivery","arm","trajectory","balltypes","expectedContact","value","stuff"];
  for(const pitch of Object.keys(pitches))for(const trait of ["shape","velocity","extension","spin",...Object.keys(pitchDetails)])keys.push(trait+"_"+pitch);
  for(const fast of ["FF","SI","FC"])for(const secondary of ["CU","KC","SL","ST","CH","FS"])keys.push("separation_"+fast+"_"+secondary);
  return keys;
}

function buildBlend() {
  for(const p of players){
    p.tracking ||= {};
    delete p.tracking.blend;
    if(!matchesRole(p) || !selectedGroups.length)continue;
    const parts=selectedGroups.map(g=>FitModel.profile(p,g.key));
    if(parts.every(Boolean))p.tracking.blend={values:parts.flatMap(d=>d.values),ranks:parts.flatMap(d=>d.ranks)};
  }
  groupsCache.clear();transactionModel.clear();
}

function renderBlend() {
  blendButtons();
  const choices=blendChoices();
  const rows=$("blendRows");rows.replaceChildren();
  const total=selectedGroups.reduce((n,g)=>n+g.weight,0);
  for(const [index,group] of selectedGroups.entries()){
    const row=element("div",null,"blendrow");
    const name=element("div",info(group.key,role)[0]);
    name.append(element("small",info(group.key,role)[3]));
    const label=element("label","Weight"),weight=element("input");
    weight.type="number";weight.min="1";weight.max="10";weight.step="1";weight.value=group.weight;
    weight.setAttribute("aria-label",info(group.key,role)[0]+" weight");
    weight.addEventListener("change",()=>{group.weight=Math.max(1,Math.min(10,Number(weight.value)||1));renderBlend();page=0;chosen=null;render();});label.append(weight);
    const share=element("span",Math.round(100*group.weight/total)+"%","share");
    const remove=button("Remove",()=>{selectedGroups.splice(index,1);setPreset("blend");});
    remove.disabled=selectedGroups.length===1;remove.setAttribute("aria-label","Remove "+info(group.key,role)[0]);
    row.append(name,label,share,remove);rows.append(row);
  }
  const remaining=choices.filter(k=>!selectedGroups.some(g=>g.key===k));
  $("addGroupButton").disabled=!remaining.length;
  $("statNote").textContent=selectedGroups.map(g=>info(g.key,role)[0]+" "+Math.round(g.weight/total*100)+"%").join(" · ");
}

function openBlend() {
  const pool=popularGroups();
  const subjects=view==="player"?[active]:view==="compare"?pair:[];
  const shared=pool.filter(k=>subjects.every(p=>p&&FitModel.profile(p,k)));
  const defaults=role==="Hitter"?["tracked","quality"]:["shape_FF","velocity_FF"];
  let keys=defaults.every(k=>shared.includes(k))?defaults:shared.slice(0,2);
  if(!keys.length)keys=["season"];
  if(!["season","blend"].includes(preset)&&pool.includes(preset)&&!keys.includes(preset))keys.unshift(preset);
  selectedGroups=keys.map(key=>({key,weight:1}));
  setPreset("blend");
}

$("addGroupButton").addEventListener("click",()=>{
  const choices=blendChoices().filter(k=>!selectedGroups.some(g=>g.key===k));
  StatPicker.open("Add a stat group",choices.map(k=>StatPicker.group(k,role)),null,key=>{
    selectedGroups.push({key,weight:1});setPreset("blend");
  });
});
$("resetBlend").addEventListener("click",()=>{adjustments={};selectedGroups.forEach(g=>g.weight=1);weightEditor();renderBlend();page=0;chosen=null;render();});

function setPreset(key){
  if(snapshot.peerAssets&&key!=="complete")return withPeers(()=>setPreset(key));
  if(key==="combined"&&snapshot.models)return withModels(()=>setPreset(key),controls);
  combinedMode=key==="combined";
  if(combinedMode){
    key="season";$("sort").value="fit";
    $("advanced").hidden=true;$("advancedButton").setAttribute("aria-expanded","false");
  }

  if(preset!==key)adjustments={};
  preset=key;page=0;chosen=null;
  if(key==="blend"){buildBlend();$("blendPanel").hidden=false;}

  controls();render();

}

function controls(){


  $("basisNote").textContent=$("basis").value==="acquisitions"?"Signings, trades, waiver claims and Rule 5 additions. Three measured contributors are required, after excluding the selected player.":"Each measured player contributes equally to the organization profile.";
  const duel=view==="compare",playerView=view==="player", roster=view==="roster", market=view==="market", moves=view==="transactions", international=view==="international";

  document.querySelector(".filters").hidden=playerView||moves;

  if(moves)$("basisNote").textContent="Comparison rosters and acquisitions stop before the transaction date. Select a profile to change the bars; both scores appear on each move.";
  document.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-current",b.dataset.view===view?"page":"false"));

  if(document.body.dataset.section!==view)sectionArt(view);
  document.title=labels[view][0]+" · Baseball Trends";
  $("title").textContent=labels[view][0];$("subtitle").textContent=labels[view][1];

  toolbar(view==="system"||roster,"sourceBox"); toolbar(international||view==="shortlist"||view==="target"||view==="system"||market,"targetBox");

  toolbar(!playerView&&!moves&&!duel,"sortBox");toolbar(view==="target","poolBox");toolbar(!market&&!moves&&!international&&view!=="shortlist" && !(view==="target"&&$("pool").value==="free"),"rosterBox");

  toolbar(view==="roster"||view==="system"||(view==="target"&&$("pool").value==="external"),"prospectBox");toolbar(!playerView&&!moves&&!international,"levelBox");toolbar(!playerView,"findBox");$("settings").hidden=false;
  toolbar(market||(view==="target"&&$("pool").value==="free"),"marketRegionBox");
  toolbar(international,"internationalLeagueBox");toolbar(international,"internationalClubBox");
  $("localLookup").hidden=!playerView;
  const primary=document.querySelector(".toolbar");
  (moves?$("transactionFilters"):primary).append($("findBox"));
  primary.hidden=duel||moves;
  $("pairPicker").hidden=$("pairBoard").hidden=!duel;
  if(duel){
    $("pairPicker").append($("rosterBox"));
    drawSlot(0);drawSlot(1);
  }else if($("rosterBox").parentElement===$("pairPicker")){
    $("levelBox").before($("rosterBox"));
  }
  if(international)syncInternationalClubs();
  sortMenu();
  $("roleBox").hidden=duel||playerView;
  $("signedBox").hidden=!market||$("marketRegion").value==="international";
  $("transactionFilters").hidden=!moves;
  $("transactionAudit").hidden=!moves||tradesOnly||signingsOnly;
  $("moveType").parentElement.hidden=tradesOnly||signingsOnly;
  if(moves)$("mobileView").value=signingsOnly?"signings":tradesOnly?"trades":"transactions";
  $("signings").setAttribute("aria-pressed",String(signingsOnly));
  $("trades").setAttribute("aria-pressed",String(tradesOnly));
  $("allMoves").setAttribute("aria-pressed",String(!tradesOnly&&!signingsOnly));
  if(moves)$("subtitle").textContent=signingsOnly?"See where each signing club ranked before the deal.":tradesOnly?"Compare each destination with the best fits before the trade.":"See how each acquisition matched its new club.";
  $("internationalNote").hidden=!(international||(!$("marketRegionBox").hidden&&$("marketRegion").value==="international")||(playerView&&(active?.international||active?.sourceLeague)));
  $("internationalNote").textContent="Ranks use each league’s own season and role. Compare a player with his closest MLB season profile, or open Bio & pay for roster evidence. Fit measures similarity, not projected MLB production.";


  options($("rolePick"),[...roles,"Pitchers"].map(r=>[r,r==="Pitchers"?"All pitchers":r==="All roles"?r:r+"s"]),role);
  $("windowBox").hidden=roster;
  $("window").disabled=!moves&&$("basis").value!=="acquisitions";
  const bat=role==="Hitter";let keys=role==="All roles"?["season","custom"]:bat?["season","tracked","quality","decisions","zonecontact","trajectory","balltypes","expectedContact","peakEV","production","value","expected","batpath","spray","baserunning","speed","defense","versatility","custom"]:["season","runprevention","command","misses","allowed","fastball","extensionAll","delivery","arm","trajectory","balltypes","expectedContact","value","stuff","pitch","release","custom"];

  const foreign=international||(playerView&&(active?.international||active?.sourceLeague))||(!$("marketRegionBox").hidden&&$("marketRegion").value==="international");
  if(foreign)keys=role==="All roles"?["season","custom"]:bat?["season","production","value","baserunning","custom"]:["season","custom"];
  $("profileBox").hidden=$("advancedButton").hidden=roster;
  $("basis").parentElement.hidden=roster;
  if(roster)$("advanced").hidden=true;
  if(duel&&role==="All roles")keys=["season"];
  if(playerView&&active){
    const broad=WideFit.choices(active);
    if(WideFit.labels[preset]&&!broad.includes(preset))preset="complete";
    keys=[...broad,...keys];
  }
  if(freeBoard())keys=["complete",...keys];
  const allowModel=!freeBoard()&&(snapshot.landing||snapshot.models)&&!foreign&&dateIndex===latestDate&&
    (["market","target","system","shortlist"].includes(view)||playerView&&canForecast(active));
  if(!allowModel||preset!=="season")combinedMode=false;
  groupMenu(keys,allowModel);
  $("settings").classList.toggle("modelActive",combinedMode);
  $("mix").hidden=roster||(duel&&role==="All roles")||(playerView&&role==="Unknown");
  $("mix").textContent=preset==="blend"?"Edit mix · "+selectedGroups.length:"Mix stat groups";
  if(roster||preset!=="blend")$("blendPanel").hidden=true;
  $("blendRole").hidden=true;$("blendEditor").hidden=false;
  $("mix").setAttribute("aria-expanded",String(!$("blendPanel").hidden));
  weightEditor();
  const pitchMode=Boolean(pitches[preset])||preset.startsWith("release_");

  pitchLabel.hidden=roster||!pitchMode; customLabel.hidden=roster||preset!=="custom";

  if(pitchMode) options(pitchSelect,Object.entries(pitches),preset.replace("release_",""));

  if(preset==="custom") metricMenu();

  const data=info(preset,role);

  const mixed=role==="All roles"&&preset==="season";

  $("statNote").textContent=roster?"Choose a rostered player to open their organization rankings.":mixed?"Walks, strikeouts & power":data[3]+" · "+data[1].split("|").join("  /  ");

  const names=mixed?["Walk rate","Strikeout rate","Power or home run rate"]:data[1].split("|");

  options($("weight"),[[-1,"Equal weights"],...names.map((n,i)=>[i,n+" ×3"])],-1);
  if(preset==="blend")renderBlend();
  if(WideFit.labels[preset]&&playerView&&active){
    const n=WideFit.profile(active).filter(c=>preset==="complete"||c.category===preset).length;
    $("statNote").textContent=n+" measured metrics · At least 3 peers per metric · Missing stats skipped";
  }
  if(freeBoard()&&preset==="complete")$("statNote").textContent="Every shared metric · 3+ peers per stat · Each club scored independently";
  $("statNote").hidden=roster||(mixed&&!duel);
  if(duel&&role==="All roles")$("statNote").textContent="Season fit uses each player’s own role. Choose two hitters, two starters or two relievers to mix advanced groups.";

}

function baseSalary(p) {
  return (p.salary||[]).find(s=>s.year===snapshot.season)?.base??null;
}

function filterValue(id){
  const field=$(id);
  return field.validity?.valid===false?"":field.value;
}

function passesFilters(p,cap) {
  const position=$("position").value;
  if(!atPosition(p,position))return false;
  if(view==="roster"&&$("seasonStatus").value&&seasonStatus(p)!==$("seasonStatus").value)return false;
  if(cap!=null&&(!Number.isFinite(p.projection?.aav)||p.projection.aav>cap))return false;
  if($("throws").value && p.bio.throws!==$("throws").value)return false;
  if($("bats").value && p.bio.bats!==$("bats").value)return false;
  if(filterValue("maxAge") && (p.bio.age==null||p.bio.age>Number($("maxAge").value)))return false;
  if(filterValue("minSample") && p.sample<Number($("minSample").value))return false;
  const salary=baseSalary(p);
  if(filterValue("maxSalary") && (salary==null||salary>Number($("maxSalary").value)*1000000))return false;
  return true;
}

function syncInternationalClubs(){
  const league=$("internationalLeague").value,menu=$("internationalClub");
  const teams=new Set((snapshot.internationalPlayers||[]).filter(p=>!league||p.level===league).map(p=>p.internationalTeam).filter(Boolean));
  options(menu,[["","All clubs"],...[...teams].sort().map(t=>[t,t])],menu.value);
}
function resetResults(){
  combinedMode=false;
  clearFilters(false);
  $("level").value=$("prospects").value="";
  role=view==="player"?active.role:"All roles";
  preset=view==="player"||freeBoard()?"complete":"season";
  adjustments={};
  $("basis").value="system";$("scope").value="all";
  if(view==="transactions"){
    $("moveOrg").value=$("moveType").value="";
    $("moveScope").value="all";$("moveDays").value="90";
  }
  if(view==="international")$("internationalClub").value=$("internationalLeague").value="";
  if(!$("marketRegionBox").hidden)$("marketRegion").value="all";
  page=0;chosen=null;restoreRow=null;
  closeEditors();controls();render();
}
function filterSummary(){
  const strip=$("appliedFilters");strip.replaceChildren();strip.hidden=true;
  if(view==="player"||view==="transactions")return;
  const fields={filter:"Search",position:"Position",throws:"Throws",bats:"Bats",maxAge:"Age ≤",minSample:"PA/BF ≥",seasonStatus:"Season data",maxSalary:"Salary ≤",maxAav:"AAV ≤",prospects:"Group"};
  const ids=Object.keys(fields).filter(id=>filterValue(id)&&!(id==="seasonStatus"&&view!=="roster")&&!(id==="maxAav"&&budgetCap()==null)&&!(id==="prospects"&&$("prospectBox").hidden));
  if(!ids.length)return;
  strip.hidden=false;
  for(const id of ids){
    const el=$(id),value=id==="maxSalary"||id==="maxAav"?"$"+el.value+"M":el.selectedOptions?.[0]?.text||el.value;
    const label=fields[id]+" "+value;
    const chip=button((label.length>38?label.slice(0,35)+"…":label)+" ×",()=>{
      el.value="";page=0;chosen=null;render();
      (strip.querySelector("button")||$("boardTitle")).focus({preventScroll:true});
    });
    chip.title=label;
    chip.setAttribute("aria-label","Remove "+label);strip.append(chip);
  }
  if(ids.length>1)strip.append(button("Clear filters",()=>{
    clearFilters();$("boardTitle").focus({preventScroll:true});
  }));
}
function clearFilters(redraw=true) {
  for(const id of ["position","throws","bats","maxAge","minSample","seasonStatus","maxSalary","maxAav","marketSkill","filter"])$(id).value="";
  $("sort").value=view==="roster"?"name":"fit";
  if(redraw){$("level").value="";$("prospects").value="";page=0;chosen=null;render();}
}

function renderLevelTabs() {
  const box=$("levelTabs");box.replaceChildren();
  box.hidden=["player","international","transactions"].includes(view);
  if(box.hidden)return;
  const marketRegion=view==="shortlist"?"all":$("marketRegionBox").hidden?"domestic":$("marketRegion").value;
  const domestic=["MLB","MiLB","AAA","AA","High-A","Single-A","Rookie","DSL","ACL","FCL","Unrated"];
  const levels=marketRegion==="mlb"?[]:marketRegion==="milb"?domestic.slice(2,-1):marketRegion==="international"?["NPB","KBO"]:marketRegion==="all"?[...domestic,"NPB","KBO"]:domestic;
  box.hidden=!levels.length;
  for(const option of $("level").options)option.hidden=!!option.value&&!levels.includes(option.value);
  for(const level of ["",...levels]){
    const b=button(level||"All levels",()=>{$("level").value=level;page=0;chosen=null;render();});
    b.setAttribute("aria-pressed",String($("level").value===level));box.append(b);
  }
}

const minorRequests=new Map();
function minorHistory(p,box){
  if(!p.minorHistory||!snapshot.minorAssets)return;
  const body=element("div",null,"minorLines");
  const details=expandable("Minor league seasons · "+(snapshot.season-1)+"–"+snapshot.season,body);
  box.append(details);
  const levels={11:"AAA",12:"AA",13:"High-A",14:"Single-A",16:"Rookie"};
  const labels={gamesPlayed:"G",plateAppearances:"PA",avg:"AVG",obp:"OBP",slg:"SLG",ops:"OPS",homeRuns:"HR",
    inningsPitched:"IP",battersFaced:"BF",strikeOuts:"SO",baseOnBalls:"BB",era:"ERA",whip:"WHIP",babip:"BABIP",rbi:"RBI"};
  const label=k=>labels[k]||k.replace(/([A-Z])/g," $1").replace(/^./,v=>v.toUpperCase());
  async function show(){
    body.replaceChildren(element("p","Loading season lines…"));
    const path=snapshot.minorAssets[p.id%snapshot.minorAssets.length];
    try{
      if(!minorRequests.has(path))minorRequests.set(path,readAsset(path));
      const lines=(await minorRequests.get(path))[p.id];
      body.replaceChildren(element("p","Regular season by level · Expand a position for fielding. MLB lists one league per line. Fit uses the primary profile."));
      for(const [year,sport,league,side,stats] of lines){
        const fields=Object.keys(stats).filter(key=>stats[key]!=null&&!String(stats[key]).includes("-"));
        const pairs=list=>list.map(key=>[label(key),stats[key]]);
        if(!["hitting","pitching"].includes(side)){
          const title=[year,levels[sport],league,side,stats.gamesPlayed+" G"].join(" · ");
          body.append(expandable(title,facts(pairs(fields.sort()))));
          continue;
        }
        const keys=side==="hitting"?["gamesPlayed","plateAppearances","avg","obp","slg","ops","homeRuns"]:
          ["gamesPlayed","inningsPitched","battersFaced","era","whip","strikeOuts","baseOnBalls"];
        body.append(element("h3",[year,levels[sport],league,side].join(" · ")),
          facts(pairs(keys.filter(k=>fields.includes(k)))),
          expandable("All recorded stats",facts(pairs(fields.sort()))));
      }
    }catch{
      minorRequests.delete(path);
      body.replaceChildren(element("p","Season lines unavailable."),button("Retry",show));
    }
  }
  details.addEventListener("toggle",()=>{if(details.open&&!body.childElementCount)show();});
}

function renderSalary(p,box) {
  const section=element("section",null,"salary");
  section.append(element("h3","Salary & contract"));
  const money=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(n);
  if(!p.salary?.length)section.append(element("p","Individual salary unavailable from the current public sources."));
  for(const salary of (p.salary||[]).filter(s=>!p.free||s.year<=snapshot.season)){
    const label=salary.year+" base salary"+(salary.estimated?" · estimate":"");
    section.append(facts([[label,money(salary.base)],["Contract year type",salary.type],["Average annual value",salary.aav?money(salary.aav):null]]));
    const a=element("a","FanGraphs RosterResource · checked "+snapshot.dates[latestDate]);a.href=salary.source;a.target="_blank";a.rel="noopener";section.append(a);
  }
  box.append(expandable("Salary & contract",section));
}

$("viewMatches").addEventListener("click",viewResults);
$("quickResults").addEventListener("click",viewResults);
$("swapClubs").addEventListener("click",()=>{
  const source=$("source"),target=$("target");
  [source.value,target.value]=[target.value,source.value];
  page=0;chosen=null;render();
});
$("findPlayer").addEventListener("click",()=>$("search").focus());
// Align the selected report or row below the sticky header. Very long
// boards refine offscreen row heights while scrolling. Follow only those
// initial size changes and give control back on the first user input.
let stopReportJump;
function focusReportTarget(target,block){
  stopReportJump?.();
  target.focus({preventScroll:true});
  const header=document.querySelector("header");
  const align=()=>{
    const top=Math.max(0,header.getBoundingClientRect().bottom)+8;
    const rect=target.getBoundingClientRect();
    const desired=block==="start"?top:Math.max(top,(innerHeight+top-rect.height)/2);
    if(Math.abs(rect.top-desired)>2)scrollBy({top:rect.top-desired,behavior:"instant"});
  };
  align();
  if(!$("list").classList.contains("virtualRows")||!window.ResizeObserver)return;
  const inputs=new AbortController();
  const observer=new ResizeObserver(()=>{
    if(document.activeElement===target)align();
    else stop();
  });
  const timer=setTimeout(stop,1200);
  function stop(){
    observer.disconnect();
    clearTimeout(timer);
    inputs.abort();
    stopReportJump=null;
  }
  stopReportJump=stop;
  for(const type of ["pointerdown","touchstart","wheel","keydown"])
    window.addEventListener(type,stop,{capture:true,passive:true,signal:inputs.signal});
  observer.observe($("list"));
}
$("backToList").addEventListener("click",()=>{
  const line=$("list").querySelector('[aria-pressed="true"]');
  if(!line)return jumpToResults();
  focusReportTarget(line,"center");
});
$("clearFilters").addEventListener("click",()=>clearFilters());
$("position").addEventListener("change",()=>{
  const pos=$("position").value;
  if(pos&&role!=="All roles"&&(role==="Hitter")===(pos==="P")){
    role="All roles";preset=freeBoard()?"complete":"season";adjustments={};controls();
  }
});
for(const id of ["sort","position","throws","bats","maxAge","minSample","seasonStatus","maxSalary","maxAav"]){
  $(id).addEventListener("change",()=>{page=0;chosen=null;render();});
}
for(const id of ["basis","window"]){
  $(id).addEventListener("change",()=>{groupsCache.clear();controls();page=0;chosen=null;render();});
}

const domesticById=new Map();
for(const player of snapshot.players){
  if(!domesticById.has(player.id))domesticById.set(player.id,[]);
  domesticById.get(player.id).push(player);
}

function windowLabel(org,period=$("window").value){
  if(period!=="tenure")return period+" days";
  const lead=snapshot.leadership?.[org];
  return lead?lead.kind+" · "+lead.name+" · since "+lead.start+(+org===142?" (approx.)":""):"Since leadership change";
}

function buildTransactionRows(){
  const until=snapshot.transactionCoverage.asOf;
  const tenure=$("moveDays").value==="tenure";
  const from=new Date(until+"T00:00:00Z");
  from.setUTCDate(from.getUTCDate()-(tenure?90:Number($("moveDays").value))+1);
  const since=from.toISOString().slice(0,10), org=Number($("moveOrg").value), type=signingsOnly?"Signed as Free Agent":tradesOnly?"Trade":$("moveType").value;
  const query=playerQueryText($("filter").value);
  return (snapshot.transactions||[]).filter(e=>e.date>=since&&e.date<=until
    &&(!tenure||e.date>=snapshot.leadership?.[org||e.toOrg||e.fromOrg]?.start)
    &&($("moveScope").value==="all"||Boolean(e.majorLeague)===($("moveScope").value==="mlb"))
    &&(!org||e.toOrg===org||e.fromOrg===org)
    &&(!type||(type==="arrivals"?e.arrival:e.type===type))
    &&(!query||clean(e.name+" "+e.description).includes(query)))
    .flatMap(event=>{
      const profiles=domesticById.get(event.playerId)||[];
      const candidates=profiles.filter(p=>matchesRole(p));
      if(role!=="All roles"&&!candidates.length)return [];
      const player=candidates.find(p=>FitModel.profile(p,preset))||candidates[0]||{
        id:event.playerId,name:event.name,role:"Unknown",level:"Unrated",sample:0,bio:{},members:[],discoverable:false
      };
      const audit=transactionModel.assess(player,event,preset,profileWeights(player),$("window").value,$("scope").value,$("basis").value);
      const match=tradesOnly?audit[$("basis").value+"Best"]?.[0]:audit[$("basis").value];
      return [{...match,player,org:tradesOnly?match?.org:event.toOrg||event.fromOrg,transaction:event,audit}];
    }).sort((a,b)=>b.transaction.date.localeCompare(a.transaction.date)||b.transaction.id-a.transaction.id);
}

function renderTransactionAudit(rows){
  const box=$("transactionAudit");box.replaceChildren();
  const unique=[...new Map(rows.filter(r=>r.transaction.arrival).map(r=>[[r.transaction.playerId,r.transaction.date,r.transaction.toOrg].join("/"),r])).values()];
  const heading=element("div",null,"auditintro");
  heading.append(element("h3","How the actual destinations ranked"),element("p","Retrospective alignment for the selected moves and statistics. Each acquisition is counted once."));box.append(heading);
  if($("moveDays").value==="tenure")heading.append(element("p",windowLabel($("moveOrg").value,"tenure")+" · last 90 days of recorded transactions. With all clubs selected, the cutoff follows the destination or, for exits, the former club."));
  const cards=element("div",null,"auditcards");
  for(const [basis,label] of [["system","Overall system"],["acquisitions","Prior acquisitions"]]){
    const scored=unique.map(r=>r.audit[basis]).filter(Boolean);
    const top=scored.filter(r=>r.rank<=10).length;
    const ranks=scored.map(r=>r.rank).sort((a,b)=>a-b);
    const median=ranks.length?(ranks[Math.floor((ranks.length-1)/2)]+ranks[Math.floor(ranks.length/2)])/2:null;
    const card=element("div",null,"auditcard");
    card.append(element("span",label),element("strong",scored.length?top+" / "+scored.length:"No scored moves"),element("small",scored.length?"Actual destination in top 10 · median rank "+median:"Needs a measured player and 3 comparison players"));
    cards.append(card);
  }
  box.append(cards,element("p",unique.length+" acquisitions in this selection. Unscored moves are excluded from the fractions. Rankings include only organizations with sufficient data; ties share a rank. Scores describe similarity, not signing probability or forecast accuracy.","auditfoot"));
}

function renderTransactionDetail(row,box){
  const event=row.transaction, section=element("section",null,"movedetail");
  section.append(element("h3",event.type+" · "+event.date),transactionText(event,row.player));
  const source=element("a","MLB transaction record");source.href=event.source;section.append(source);
  if(event.arrival){
    section.append(linkedText("p","Destination · "+orgs[event.toOrg],event.toOrg));
    for(const [basis,label] of [...(row.audit.neighbors?[["neighbors","Nearest players"]]:[]),["system","Overall system"],["acquisitions","Prior acquisitions · "+windowLabel(row.transaction.toOrg)]]){
      const match=row.audit[basis];
      section.append(element("p",label+" · "+(match?match.score.toFixed(1)+" fit · #"+match.rank+" of "+match.total+" eligible organizations · "+match.size+" contributors":"Insufficient comparable data")));
    }
  }
  if(tradesOnly||event.type==="Signed as Free Agent"){
    const best=row.audit[$("basis").value+"Best"]||[];
    if(best.length){
      section.append(element("h3",event.type==="Trade"?"Best fits before the trade":"Best fits before signing"));
      const ranking=element("ol",null,"tradeRanking");
      for(const match of best){
        const li=linkedText("li",orgs[match.org],match.org);
        li.append(element("strong",match.score.toFixed(1)));
        if(match.org===event.toOrg)li.className="actual";
        ranking.append(li);
      }
      section.append(ranking);
    }
  }
  if(row.audit.reason)section.append(element("p",row.audit.reason));
  section.append(expandable("About pre-move fits",element("p","Retrospective scores use completed seasons and reconstructed rosters. Same-day moves are excluded. Unreported changes may be missing.")));
  box.append(section);
}

function bestPerPlayer(){
  return ["international","shortlist","market"].includes(view)&&!$("target").value;
}

function selectionPrompt(){
  const source=$("source").value, target=$("target").value;
  if(view==="shortlist"&&!saved.size)return "Your shortlist is empty. Open a player profile and choose + Shortlist.";
  if(view==="player"&&!active)return "Search by name to start.";
  if(view==="system"&&source&&source===target)return "Choose two different organizations to compare systems.";
  if(view==="system"&&!source&&!target)return "1 of 2 · Choose the organization supplying the players.";
  if(view==="system"&&source&&!target)return "2 of 2 · Choose a destination for players from "+orgs[source]+".";
  if(!$("sourceBox").hidden&&!source)return "Choose a source organization to browse players.";
  if(!$("targetBox").hidden&&!target&&!["international","shortlist","market"].includes(view))return "Choose a target organization to rank players.";
  return "";
}

// One immutable snapshot carries both the default leaders and their source rows.
// Keep the full breakdown on demand. Custom rankings always use the live engine.
const marketLeaders=new Map((snapshot.marketLeaders||[]).map(([index,org,score,preview,path])=>
  [snapshot.players[index],{org,score,preview,path}]));
function defaultMarket(){
  return view==="market"&&dateIndex===latestDate&&preset==="complete"&&
    $("basis").value==="system"&&$("scope").value==="all"&&!combinedMode&&!returnMode()&&
    !Object.keys(adjustments).length;
}

// One optional download per market covers every club. Validate before merging.
// Invalid, missing or slow data leaves the ordinary browser scorer in charge.
function decodeClubFits([clubs,rows],major){
  const expected=[...marketLeaders.keys()].filter(p=>(p.level==="MLB")===major).length;
  if(!Array.isArray(clubs)||clubs.length!==entries.length||new Set(clubs).size!==clubs.length||
     !clubs.every(id=>Number.isInteger(id)&&Object.hasOwn(orgs,id))||
     !Array.isArray(rows)||rows.length!==expected)throw Error("Invalid club fit index");
  const scores=new Map(clubs.map(id=>[id,new Map()]));
  for(const [index,...values] of rows){
    const player=snapshot.players[index],leader=marketLeaders.get(player);
    if(!Number.isInteger(index)||!leader||(player.level==="MLB")!==major||values.length!==clubs.length||
       values[clubs.indexOf(leader.org)]!==leader.score||scores.get(leader.org).has(player)||
       values.some(v=>v!==null&&(!Number.isFinite(v)||v<0||v>100)))throw Error("Invalid club scores");
    clubs.forEach((id,i)=>scores.get(id).set(player,values[i]));
  }
  return scores;
}
let clubFits=new Map(),marketRevision=0;
const clubRequests=new Map(),finishedMarkets=new Set();
function loadClubMarket(path,major,timeout=850){
  if(!clubRequests.has(path)){
    const request=readAsset(path,timeout).then(data=>{
      for(const [id,rows] of decodeClubFits(data,major)){
        if(!clubFits.has(id))clubFits.set(id,new Map());
        const target=clubFits.get(id);
        for(const [player,score] of rows)target.set(player,score);
      }
    }).catch(()=>{}).finally(()=>finishedMarkets.add(path));
    clubRequests.set(path,request);
  }
  return clubRequests.get(path);
}
function waitForClubFits(){
  const target=Number($("target").value),region=$("marketRegion").value;
  if(!target||!defaultMarket()||!marketLeaders.size||restoreRow||region==="international")return false;
  const requests=[];
  for(const [major,path] of [[true,snapshot.clubFitAsset],[false,snapshot.minorFitAsset]]){
    if(!path||finishedMarkets.has(path)||region===(major?"milb":"mlb"))continue;
    requests.push(loadClubMarket(path,major));
  }
  if(!requests.length)return false;
  const revision=marketRevision;
  lastRows=[];
  $("boardTitle").textContent="Free agents for "+orgs[target];
  $("boardInfo").textContent="Calculating fits…";
  $("list").replaceChildren();
  $("paging").hidden=$("appliedFilters").hidden=true;
  document.querySelector(".work").setAttribute("aria-busy","true");
  Promise.all(requests).then(()=>{
    if(revision===marketRevision&&view==="market"&&Number($("target").value)===target)render();
  });
  return true;
}
function leaderRow(player,{org,score}=marketLeaders.get(player)){
  let detail;
  return {player,org,score,expand(){
    return detail??=WideFit.match(player,org,getGroups(player,"system",latestDate,"complete","all"),{});
  }};
}

function buildRows(){

  destinationCache.clear();
  if(view==="player") return entries.map(([id])=>boardMatch(active,Number(id))).filter(Boolean).sort(byScore);
  if(view==="transactions")return buildTransactionRows();

  const target=Number($("target").value), source=Number($("source").value);

  const market=view==="market"||(view==="target"&&$("pool").value==="free");

  const query=playerQueryText($("filter").value);

  const cap=budgetCap(),skill=activeSkill();
  const pool=players.filter(p=>p.discoverable!==false && (view!=="shortlist"||saved.has(profileKey(p))) && matchesRole(p)&&($("levelBox").hidden||!$("level").value||FitModel.inLevel(p,$("level").value))

      &&($("prospectBox").hidden||!$("prospects").value||(p.prospect && p.prospect[0]===p.org))

      &&(view!=="international"||p.international)
      &&(!["system","roster"].includes(view)||!p.international)
      &&(view!=="international"||!$("internationalLeague").value||p.level===$("internationalLeague").value)
      &&(view!=="international"||!$("internationalClub").value||p.internationalTeam===$("internationalClub").value)
      &&(!market||$("marketRegion").value==="all"||Boolean(p.international)===($("marketRegion").value==="international"))
      &&(!market||!["mlb","milb"].includes($("marketRegion").value)||FitModel.inLevel(p,$("marketRegion").value))
      &&passesFilters(p,cap)&&(!market||p.free||(signedMarket()&&signing(p)))&&hasSkill(p,skill)&&(!["system","roster"].includes(view)||p.org===source)

      &&(view!=="target"||p.org!==target)&&(!query||clean(searchableName(p)+" "+p.bio.position+" "+displayRole(p)+" "+p.role+" "+Object.keys(p.positions||{}).join(" ")).includes(query)));

  if(view==="roster") return pool.map(player=>({player})).sort(sortRows);

  const best=bestPerPlayer();
  const standard=defaultMarket();
  const indexed=standard&&target?clubFits?.get(target):null;

  const rows=[];
  for(const p of pool){
    let row=null;
    if(snapshot.peerAssets&&!marketLeaders.has(p)){
      // The export examined every available domestic player, including unrated rows.
      row=null;
    }else if(!best){
      if(indexed?.has(p)){
        const score=indexed.get(p);
        if(score!==null)row=leaderRow(p,{org:target,score});
      }else row=boardMatch(p,target);
    }else if(standard&&marketLeaders.has(p))row=leaderRow(p);
    else if(best&&freeBoard()&&preset==="complete"&&$("basis").value!=="neighbors"){
      const club=WideFit.best(getGroups(p),p,adjustments,returnMode()?p.previousMLB:null);
      if(club)row=boardMatch(p,club);
    }else if(best){
      for(const [id] of entries){
        const candidate=boardMatch(p,Number(id));
        if(candidate&&(!row||byScore(candidate,row)<0))row=candidate;
      }
    }

    if(row)rows.push(row);else if(market||view==="international"||view==="shortlist")rows.push({player:p,org:best?null:target});

  }

  return rows.sort((a,b)=>($("sort").value==="fit"?returnOrder(a,b):0)||sortRows(a,b));

}

let pendingReport,previewRow;
function cancelReport(){
  pendingReport?.disconnect();
  pendingReport=previewRow=null;
}
function render(){
  cancelReport();
  dismissPeerStatus();
  marketRevision++;
  document.querySelector(".work").removeAttribute("aria-busy");
  $("rankOptions").textContent=view==="market"?"Ranking & position filters":"Ranking details";
  $("boostBox").hidden=!combinedMode||!(view==="market"||view==="player"&&active?.free||view==="shortlist"||view==="target"&&$("pool").value==="free");
  $("rankBoost").checked=$("forecastReturn").checked;
  const fitSort=$("sort").querySelector('[value="fit"]');
  if(fitSort)fitSort.textContent=combinedMode?"Model share":"Best fit";

  if(!Object.hasOwn(labels,view))return;

  updateMarketNeeds();
  $("browseStart").hidden=true;
  $("finder").hidden=view!=="finder";
  $("predictions").hidden=view!=="predictions";
  $("returnBox").hidden=combinedMode||dateIndex!==latestDate||!(view==="market"&&["all","mlb","domestic"].includes($("marketRegion").value)||
    view==="player"&&active?.previousMLB&&(active.free||signing(active)));
  $("study").hidden=!["market","player","transactions"].includes(view);
  const fanView=["home","watch","trade","partners","needs","control","strategy","transform","mechanics","growth","parks","deadline"].includes(view);
  $("fanDesk").hidden=!fanView;
  if(fanView||view==="finder"||view==="predictions"){
    $("clubHub").hidden=true;
    for(const selector of [".toolbar","#settings","#selection",".work",".filters","#levelTabs","#download"])document.querySelector(selector).hidden=true;
    if(fanView){lastRows=[];FanDesk.draw();return;}
    if(view==="predictions"){if(!$("projectionBoard").hidden)openForecast();return;}
    if(!finderReady)finderReady=setupFinder();
    finderReady(pendingSearch);pendingSearch="";
    return;
  }
  clubOverview();
  if(view==="market"){
    const team=$("target").value;
    const route="#market"+(team?"/"+team:"");
    if(location.hash!==route)history.replaceState(history.state,"",route);
    if(team)document.title="Free agents for "+orgs[team]+" · Baseball Trends";
    else document.title=labels.market[0]+" · Baseball Trends";
  }
  if(view==="roster"){
    const route="#roster"+($("source").value?"/"+$("source").value:"");
    if(location.hash!==route)history.replaceState(history.state,"",route);
  }
  if(view!=="compare")saveBoard();
  if(view==="roster"&&!$("source").value){
    $("title").textContent=labels.roster[0];$("subtitle").textContent=labels.roster[1];
  }
  if(view==="player"&&active){
    $("title").textContent=active.name;
    $("subtitle").textContent=metadata(active);
  }
  if(view==="compare"){
    $("selection").hidden=$("levelTabs").hidden=$("download").hidden=true;
    document.querySelector(".work").hidden=document.querySelector(".filters").hidden=true;
    $("settings").hidden=$("quickResults").hidden=!pair.every(Boolean);
    renderPair();return;
  }
  const prompt=selectionPrompt();
  startBrowser(prompt);
  $("selection").hidden=!prompt;
  $("quickResults").hidden=!!prompt;
  $("prompt").textContent=prompt;
  $("findPlayer").hidden=view!=="shortlist";
  $("selection").hidden=!prompt||(view==="player"&&!active);
  $("settings").hidden=!!prompt&&!["system","target","player"].includes(view);
  $("seasonStatusBox").hidden=view!=="roster";
  const filtersUsed=Number(view==="roster"&&!!$("seasonStatus").value)+["position","throws","bats","minSample","maxAge","maxSalary"].filter(id=>filterValue(id)).length+Number(budgetCap()!=null);
  document.querySelector(".filters summary").textContent=budgetCap()!=null?"Filters ("+filtersUsed+") · ≤"+moneyShort(budgetCap())+"/yr":filtersUsed?"More filters · "+filtersUsed+" active":"More filters";
  $("swapClubs").hidden=view!=="system"||!!prompt;
  document.querySelector(".work").hidden=!!prompt;
  document.querySelector(".filters").hidden=!!prompt||["player","transactions"].includes(view);
  renderLevelTabs();
  $("download").hidden=true;
  if(prompt){restoreRow=null;$("levelTabs").hidden=true;lastRows=[];return;}

  if(waitForClubFits())return;
  if(snapshot.peerAssets&&view==="player"&&snapshot.peerAssets[active.role]){
    return withPeers(render,active.role);
  }
  if(snapshot.peerAssets&&view!=="player"){
    const target=Number($("target").value),region=$("marketRegion").value;
    const indexed=clubFits?.get(target);
    const complete=!target||[...marketLeaders.keys()].every(p=>
      !FitModel.inLevel(p,region)||indexed?.has(p));
    if(!defaultMarket()||!complete||!["mlb","domestic","milb"].includes(region)||
       signedMarket()){
      // Domestic free agents already carry their raw skill and sort fields. Only changes
      // to the scoring inputs or an uncovered pool need full comparison data.
      lastRows=[];
      $("list").replaceChildren();
      document.querySelector(".work").setAttribute("aria-busy","true");
      return withPeers(render);
    }
  }
  lastRows=buildRows();
  const all=$("pageSize").value==="all";
  const size=all?Math.max(lastRows.length,1):Number($("pageSize").value);
  const pages=Math.max(1,Math.ceil(lastRows.length/size));
  $("paging").hidden=all||pages<=1;
  $("list").classList.toggle("continuous",all);
  // Keep modest lists at their actual height. Estimating them makes the
  // last rows shift under a tap when WebKit first paints the report.
  $("list").classList.toggle("virtualRows",all&&lastRows.length>1000);

  const pinned=view==="player"&&boardVisits.get(history.state?.boardVisit)?.preferences?.club;
  if(!restoreRow&&pinned)restoreRow={club:pinned};
  if(restoreRow){
    const i=lastRows.findIndex(r=>(!restoreRow.key||profileKey(r.player)===restoreRow.key)&&
      (!restoreRow.move||restoreRow.move===r.transaction?.id)&&(view!=="player"||!restoreRow.club||r.org===restoreRow.club));
    if(i>=0){chosen=i;page=Math.floor(i/size);}
    restoreRow=null;
  }
  page=Math.min(page,pages-1); const start=page*size;

  const source=orgs[$("source").value],target=orgs[$("target").value];
  const titles={
    shortlist:bestPerPlayer()?"Saved players":"Shortlist for "+target,
    transactions:signingsOnly?"Free-agent signings":tradesOnly?"Traded players":"Latest moves",
    international:bestPerPlayer()?"Best international fits":"International fits for "+target,
    player:active?.name,
    roster:source,
    market:signedMarket()?(bestPerPlayer()?"Free agents & signings":"Free agents & signings for "+target):bestPerPlayer()?"Available free agents":"Free agents for "+target,
    system:source+" to "+target,
    target:"Fits for "+target
  };
  $("boardTitle").textContent=titles[view];
  if(view==="player"||view==="roster")document.title=titles[view]+" · "+labels[view][0]+" · Baseball Trends";
  if(view==="system")$("boardTitle").replaceChildren(teamLink($("source").value)," to ",teamLink($("target").value));
  else if(view==="player")$("boardTitle").textContent=active.name;
  else if(view==="roster")$("boardTitle").textContent=source;
  else if(target&&titles[view]?.includes(target))$("boardTitle").replaceChildren(linkedText("span",titles[view],$("target").value));
  $("download").hidden=!lastRows.length;
  $("download").title="Export all "+lastRows.length.toLocaleString()+" filtered results";
  $("download").setAttribute("aria-label",$("download").title+" as CSV");

  const scored=lastRows.filter(r=>r.score!=null).length;
  const profiles=lastRows.length.toLocaleString()+" "+(view==="player"?"organization":"profile")+(lastRows.length===1?"":"s");
  $("boardInfo").textContent=profiles+(view!=="roster"&&scored!==lastRows.length?" · "+scored.toLocaleString()+" scored":"")+(dateIndex!==latestDate?" · "+snapshot.dates[dateIndex]+" roster":"");

  if(!["transactions","player"].includes(view)){
    const value=sorts[$("sort").value]?.[1];
    if(value){
      const known=lastRows.filter(r=>value(r.player)!=null).length;
      const label={war:"WAR",contract:"contract estimates",aav:"AAV estimates",projected:"WAR projections",salaryHigh:"salary data",salaryLow:"salary data"}[$("sort").value];
      if(known<lastRows.length)$("boardInfo").textContent+=" · "+known+" with "+(label||sorts[$("sort").value][0].replace(/Highest |Most |Lowest /,""));
    }
    if($("sort").value==="contract")$("boardInfo").textContent+=" · Crowd estimates, median years × median AAV";
    if($("sort").value==="aav")$("boardInfo").textContent+=" · Estimated annual value";
  }
  const skill=activeSkill();
  if(skill)$("boardInfo").append(" · "+skill[2]);
  if(combinedMode)$("boardInfo").textContent=profiles+" · "+lastRows.filter(r=>r.destination).length+" modeled · Shares compare 30 clubs per player. Unrated players show —.";
  if(returnMode())$("boardInfo").append(" · Prioritize previous MLB club where eligible. Bars show fit.");
  if(view==="transactions")$("boardInfo").textContent=lastRows.length+(tradesOnly?" moves · bars show best pre-trade fit":" transactions · bars show destination fit");

  if(view==="transactions"&&signingsOnly)$("boardInfo").textContent=scored+" of "+lastRows.length+" ranked · signing club fit before the deal";
  if(view==="transactions"&&!tradesOnly&&!signingsOnly)renderTransactionAudit(lastRows);
  filterSummary();
  const list=$("list");list.replaceChildren();list.scrollTop=0;
  const legend=document.querySelector(".chartlegend");
  const matchColumn=bestPerPlayer()&&view!=="transactions"&&view!=="player";
  document.querySelector(".board").classList.toggle("withTeams",matchColumn);
  legend.querySelector(".teamColumn").textContent=combinedMode?"Top club":"Best fit";
  const peak=combinedMode?lastRows.reduce((v,r)=>Math.max(v,r.destination?.share||0),0):1;
  legend.firstElementChild.textContent=view==="player"?"Organization":matchColumn?"Player":view==="transactions"?"Player / move":"Player / position";
  legend.lastElementChild.textContent=combinedMode?"Model share":view==="roster"?"Select to preview":"Percentile fit · 0–100";

  const fragment=document.createDocumentFragment();
  let previousTap=-1;
  lastRows.slice(start,start+size).forEach((row,i)=>{

    const p=row.player;
    const line=button("",()=>{
      rememberPick(row);
      chosen=start+i;showDetail();countActivity("profile");
      if(previousTap>=0&&chosen===previousTap+1&&i+1<size)warmNextFile(chosen);
      previousTap=chosen;
      if(window.matchMedia("(max-width:850px), (max-height:599px)").matches){
        focusReportTarget($("inspect"),"start");
      }
    }, "line");
    line.setAttribute("aria-label","Inspect "+(view==="player"?orgs[row.org]:p.name)+
      (combinedMode?" · "+boardValue(row)+" model share":row.score!=null?(view==="player"?"":" · "+orgs[row.org])+" · "+row.score.toFixed(1)+" fit":""));
    line.setAttribute("aria-pressed","false");
    line.dataset.index=start+i;
    const title=element("span",view==="player"?orgs[row.org]:p.name);
    title.append(element("small",row.transaction?row.transaction.date+" · "+(tradesOnly?"To":row.transaction.type)+" · "+(orgs[row.transaction.toOrg]||orgs[row.transaction.fromOrg]||""):bestPerPlayer()?(row.org?orgs[row.org]:"Insufficient sample"):(view==="player"?p.role+" profile":(p.rookieLeague||p.level)+" · "+(p.bio.position||p.role))));
    const club=element("span",null,"teamColumn");
    if(matchColumn){
      const best=title.lastChild;
      title.append(element("small",[displayRole(p),p.rookieLeague||p.level].join(" · "),"roleLine"));
      best.classList.add("mobileTeam");
      club.append(clubMark(row.org),element("span",best.textContent));
    }
    if(view==="player")title.prepend(clubMark(row.org));
    if(row.transaction?.type==="Signed as Free Agent"){
      const actual=row.audit[$("basis").value];
      title.append(element("span",actual?"Signing club · #"+actual.rank+" of "+actual.total:row.audit.reason?"Before coverage":"Insufficient data","sortValue"));
    }
    if(row.transaction&&tradesOnly)title.append(element("span",row.org?"Best · "+orgs[row.org]:"No pre-trade score","sortValue"));
    if(signedMarket()&&!p.free)title.append(element("span","Signed · "+orgs[p.org],"sortValue"));
    if(p.provisional&&view!=="player")title.append(element("small","2025 · Small sample"));
    if(returnMode()&&p.previousMLB&&p.previousMLB===row.org)title.append(element("small","Previous club · priority"));
    if(row.destination?.original)title.append(element("small",p.free?"Previous club":"Current club"));
    const caption=sortCaption(p);
    if(budgetCap()!=null&&p.projection?.aav!=null&&!["aav","affordable"].includes($("sort").value)){
      title.append(element("span",moneyShort(p.projection.aav)+" est. AAV","sortValue"));
    }
    if(caption&&view!=="player"&&view!=="transactions")title.append(element("span",caption,"sortValue"));
    const bar=combinedMode?(row.destination?100*row.destination.share/peak:null):row.score;
    const track=element("span",null,"track");if(bar!=null){const fill=element("i");fill.style.width=bar+"%";track.append(fill);}else track.style.visibility="hidden";
    line.append(element("span",String(start+i+1).padStart(2,"0"),"order"),title,...(matchColumn?[club]:[]),track,element("span",boardValue(row),"number"));fragment.append(line);

  });

  list.append(fragment);
  drawFitGraph(list,legend,start,size);
  const noData=!lastRows.length&&view==="player"&&active&&!active.ranks&&!WideFit.profile(active).length;
  if(noData){
    const empty=element("div",null,"empty");
    empty.append(element("strong","No team ranking yet"),element("p",coverageReason(active)));
    list.append(empty);
  }else if(!lastRows.length&&view==="player"&&WideFit.labels[preset]){
    const empty=element("div",null,"empty");
    empty.append(element("p","No club has three measured peers for these settings."));
    if(preset!=="complete")empty.append(button("Use all metrics",()=>setPreset("complete")));
    if($("basis").value!=="system")empty.append(button("Compare full systems",()=>{$("basis").value="system";controls();render();}));
    list.append(empty);
  }else if(!lastRows.length)list.append(element("p",skill?"No one in this group meets both thresholds. Try another skill or choose Any skill.":budgetCap()!=null?"No matching players with a projection under this cap. Clear the cap to include players without estimates.":view==="transactions"?"No transactions with these filters. Try a longer date range or include affiliated minors.":view==="roster"?"No roster profiles match these filters. Try another level or clear a filter.":"No matches with this selection. Try a broader acquisition window, fewer stat groups, or another level.","empty"));

  if(!lastRows.length&&!noData){
    const actions=element("div",null,"recoverList");
    if(view==="roster"&&$("level").value)actions.append(button("Search all levels",()=>{$("level").value="";page=0;chosen=null;render();}));
    if(view!=="player"&&$("filter").value)actions.append(button("Clear search",()=>{$("filter").value="";render();$("filter").focus();}));
    actions.append(button(view==="transactions"?"Show all levels · 90 days":"Reset ranking & filters",resetResults));
    list.append(actions);
  }
  $("pages").textContent=(page+1)+" of "+pages;$("prev").disabled=page===0;$("next").disabled=page+1>=pages;

  if(chosen===null||chosen<start||chosen>=Math.min(start+size,lastRows.length)) chosen=start;

  // On a fresh mobile market the report is below the entire first page.
  // Preserve the selection immediately. A click or focus always opens it now.
  const first=lastRows[chosen];
  if(first&&view==="market"&&(snapshot.peerAssets||(!document.body.classList.contains("ready")&&
     window.matchMedia("(max-width:850px)").matches))&&"IntersectionObserver" in window){
    rememberSelection(first);
    list.querySelector('[data-index="'+chosen+'"]')?.setAttribute("aria-pressed","true");
    // The first mobile selection can show its summary using only board data.
    // Keep the full report behind the same visibility or selection trigger.
    if(reportPath(first)&&matchMedia("(max-width:850px)").matches){
      renderPreview(first);
      previewRow=first;
    }else prepareReport(first.player);
    const observer=new IntersectionObserver(entries=>{
      if(observer===pendingReport&&entries.some(e=>e.isIntersecting&&e.intersectionRatio>=0.25))showDetail();
    },{threshold:0.25});
    pendingReport=observer;
    observer.observe($("inspect"));
  }else showDetail();
}
$("inspect").addEventListener("focusin",()=>{if(pendingReport)showDetail()});

// Keyboard navigation follows the same selection path as pointer clicks.
$("list").addEventListener("keydown",event=>{
  if(!["ArrowDown","ArrowUp","Home","End"].includes(event.key))return;
  const rows=[...$("list").querySelectorAll(".line")];
  if(!rows.length)return;
  event.preventDefault();
  const index=rows.indexOf(document.activeElement);
  const next=event.key==="Home"?0:event.key==="End"?rows.length-1:index+(event.key==="ArrowUp"?-1:1);
  rows[Math.max(0,Math.min(rows.length-1,next))].focus();
});

function csvCell(value){
  let text=String(value??"");
  if(typeof value==="string"&&/^\s*[=+@-]/.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
$("download").addEventListener("click",function downloadBoard(){
  if(snapshot.peerAssets)return withPeers(downloadBoard);
  const header=["Order","Player","WAR","Projected WAR","Estimated years","Estimated AAV","Estimated total","Role","Level","Position","Performance year","Roster date","Affiliation","Organization compared","Fit","Contributors","Basis","Acquisition window","Scope","Metrics","Emphasis","Move date","Move","Destination","Small sample",...(combinedMode?["Combined share (%)","Club rank","Return boost"]:[])];
  const rows=lastRows.map((row,i)=>{
    if(row.expand)row=row.expand();
    const p=row.player,t=row.transaction;
    const metrics=row.columns?row.columns.map(c=>c.key).join(" / "):preset==="blend"?selectedGroups.map(g=>info(g.key,p.role)[0]+" ("+g.weight+")").join(" / "):
      info(preset,p.role)[1].replaceAll("|"," / ");
    const basis=$("basis").value;
    return [i+1,p.name,p.fg?.WAR,p.projection?.war,p.projection?.years,p.projection?.aav,Scout.total(p),p.role,p.level,p.bio?.position,p.performanceYear, t?"":snapshot.dates[dateIndex],
      t?(orgs[t.fromOrg]||""):(orgs[p.org]||p.internationalTeam||(p.free&&dateIndex===latestDate?"Free agent":"")),orgs[row.org]||"",row.score==null?"":row.score.toFixed(1),row.size,
      view==="roster"?"":basis,view!=="roster"&&basis==="acquisitions"?$("window").value:"",
      view==="roster"?"":(["NPB","KBO"].includes(p.level)?"all":$("scope").value),view==="roster"?"":metrics,
      view==="roster"?"":JSON.stringify({relative:profileWeights(p)===-1?"equal":profileWeights(p)}),t?.date,t?.type,orgs[t?.toOrg],p.provisional?"Yes":"",...(combinedMode?[row.destination?row.destination.share*100:"",row.destination?.rank,row.destination?.returning?"Yes":"No"]:[])];
  });
  const contents=[header,...rows].map(row=>row.map(csvCell).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob(["\uFEFF",contents],{type:"text/csv;charset=utf-8"}));
  const link=element("a");
  link.download="baseball-trends-"+view+"-"+snapshot.dates[dateIndex]+".csv";
  link.href=url;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
});

const explanations = {
  season:"Walk and strikeout rates use plate appearances or batters faced. Isolated power measures extra bases per at-bat. Pitcher home run rate uses batters faced.",
  tracked:"Chase rate is the share of outside pitches a batter swings at. Contact rate is contact per swing. Pulled-air rate counts batted balls hit in the air to the pull side.",
  quality:"Exit velocity measures speed off the bat. Hard-hit balls leave at 95 mph or faster. Barrels combine exit velocity and launch angle.",
  production:"Batting average is hits per at-bat. On-base percentage captures reaching base. Slugging weights hits by total bases.",
  expected:"Expected statistics use the quality of batted balls and other inputs to estimate batting average, slugging and weighted on-base average.",
  value:"For hitters, wRC+ measures offense relative to league average (100), wOBA weights outcomes, and BABIP measures hits on balls in play. For pitchers, FIP, xFIP and SIERA estimate run prevention.",
  stuff:"Stuff+ grades pitch characteristics. Location+ grades placement. Pitching+ combines pitching traits and location. FanGraphs centers these model scores around 100.",
  blend:"Each group receives its displayed share of the score. The group weight is divided equally across its metrics. Every contributor must have all selected measurements. Separation compares the absolute velocity and signed-movement differences between two pitch types within the same pitcher.",
  release:"Release extension is the distance toward home plate at release, measured in feet. Spin is measured in revolutions per minute.",
  pitch:"Velocity is in miles per hour. Vertical break is measured without gravity. Horizontal break is the magnitude of side-to-side movement. Only the selected pitch type contributes.",
  speed:"Sprint speed is measured in feet per second on qualifying competitive runs.",
  versatility:"Count of distinct defensive positions with at least five games at the player's selected performance level. See Fielding positions for the actual games.",
  batpath:"Bat speed measures how quickly the bat moves. Swing length measures the distance it travels. Attack angle measures its vertical direction at contact.",
  spray:"These rates divide batted balls by direction relative to the hitter's batting side."
};
function facts(data) {

  const dl=element("dl",null,"facts");

  for(const [k,v] of data){if(v==null)continue;const div=element("div");div.append(element("dt",k),element("dd",String(v)));dl.append(div);}

  return dl;

}

function expandable(title,content){

  const d=element("details");d.append(element("summary",title),content);return d;

}

function comparisonHeader(row){
  const p=row.player;
  const selected=$("basis").value;
  const box=element("section",null,"fitOverview");
  const team=linkedText("h3",orgs[row.org],row.org);
  team.prepend(clubMark(row.org));
  box.append(team);
  if(view!=="player"&&!row.transaction)box.append(otherFits(p,row.org,row.scores));
  const grid=element("div",null,"basisScores");
  for(const basis of [selected==="neighbors"?"neighbors":"system","acquisitions"]){
    const other=basis===selected?row:row.scores?row.recent:row.columns?WideFit.match(p,row.org,getGroups(p,basis),adjustments):row.transaction?FitModel.compare(p,row.org,
      transactionModel.groups(p,row.transaction.date,preset,basis,$("window").value,$("scope").value),preset,profileWeights(p)):
      FitModel.compare(p,row.org,getGroups(p,basis),preset,profileWeights(p));
    const tile=element("div",null,basis===selected?"inUse":"");
    const label=basis==="neighbors"?"Nearest players":basis==="system"?($("scope").value==="level"&&!["NPB","KBO"].includes(p.level)?"Same level":$("scope").value==="mlb"?"MLB only":$("scope").value==="milb"?"MiLB only":"Overall system"):"Acquisitions · "+windowLabel(row.org);
    if(basis===selected)tile.setAttribute("aria-current","true");
    tile.append(element("span",label),element("strong",other?other.score.toFixed(1):"—"),
      element("small",other?other.size+" "+p.role.toLowerCase()+"s":"Limited data"));
    grid.append(tile);
  }
  box.append(grid);

  if(row.transaction)box.append(element("p","Compared before "+row.transaction.date));
  return box;
}

let showRaw=preference("bt.comparison")==="stats";
function comparisonValue(v,unit,gap=false){
  if(!Number.isFinite(v))return "—";
  if(unit==="%"&&gap)return (100*v).toFixed(1)+" pp";
  return unit==="int"&&!Number.isInteger(v)?v.toFixed(1):rawFmt(v,unit);
}
function comparisonSwitch(header,paint){
  const switcher=element("div",null,"measureSwitch");
  const buttons=[];
  const note=element("small");
  function update(){
    buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(showRaw===!!i)));
    note.textContent=showRaw?"Club average · Rate gaps in percentage points. Fit uses percentiles.":
      "Club average · Gaps in percentile points.";
    if($("basis").value==="neighbors")note.append(" Gaps average individual distances.");
    paint();
  }
  for(const [i,text] of ["Percentiles","Stats"].entries()){
    const b=button(text,()=>{showRaw=!!i;remember("bt.comparison",showRaw?"stats":"percentiles");update();});
    buttons.push(b);switcher.append(b);
  }
  switcher.setAttribute("role","group");
  switcher.setAttribute("aria-label","Player and club comparison");
  switcher.refresh=()=>{
    if(buttons[1].getAttribute("aria-pressed")!==String(showRaw))update();
  };
  header.append(switcher,note);
  update();
}
function comparisonDisplay(header,row,getContributors){
  const tables=[],memo=new Map();
  comparisonSwitch(header,()=>tables.forEach(paint=>paint()));
  function raw(i){
    if(memo.has(i))return memo.get(i);
    const col=row.columns?.[i],player=row.data.values[i];
    const values=[];
    if(row.bounds){
      const [club,min,max]=row.bounds[i],lo=Math.min(player,min),hi=Math.max(player,max);
      const scale=v=>lo===hi?50:100*(v-lo)/(hi-lo);
      return {player,club,gap:Math.abs(player-club),a:scale(player),b:scale(club)};
    }
    for(const q of getContributors()){
      if(col&&!Number.isFinite(metricRank(q,col.key)))continue;
      const v=col?statValue(q,col.key):FitModel.profile(q,preset)?.values[i];
      if(Number.isFinite(v))values.push(v);
    }
    if(!Number.isFinite(player)||!values.length)return null;
    const {club,gap}=compareValues(player,values,row.neighbors);
    const lo=Math.min(player,...values),hi=Math.max(player,...values);
    const scale=v=>hi===lo?50:100*(v-lo)/(hi-lo);
    const result={player,club,gap,a:scale(player),b:scale(club)};
    memo.set(i,result);return result;
  }
  return {raw,tables};
}

function percentileTable(row,names,units,groupNames,display,indices){
  const table=element("table",null,"percentiles");
  const head=table.createTHead().insertRow();
  for(const n of ["Metric","Player","Club","Gap"])head.append(element("th",n));
  const body=table.createTBody();
  const rawUnits=units.split("|"),labels=names.split("|");
  // Only translate the metrics in the section that was actually opened.
  for(const i of indices??labels.keys()){
    const col=row.columns?.[i];
    const n=col?statTitle(col.key,row.player.role):labels[i];
    const r=body.insertRow(),unit=col?metricUnit(col.key,row.player.role):rawUnits[i];
    const h=element("th",groupNames[i]?groupNames[i]+" · "+n:n);
    h.scope="row";
    const sub=element("small");h.append(sub);r.append(h);
    const cells=[r.insertCell(),r.insertCell(),r.insertCell()];
    const graph=body.insertRow().insertCell();
    graph.colSpan=4;graph.setAttribute("aria-hidden","true");graph.className="plotCell";
    const rail=element("div",null,"percentileRail"),distance=element("i");
    rail.append(distance);graph.append(rail);
    const paint=()=>{
      const player=row.data.ranks[i],club=row.average[i],raw=showRaw?display.raw(i):null;
      const value=(v,j)=>comparisonValue(v,unit,j===2);
      const text=showRaw?(raw?[raw.player,raw.club,raw.gap].map(value):["—","—","—"]):
        [player,club,row.gaps[i]].map(v=>v.toFixed(1));
      sub.textContent=(showRaw?"Percentile "+player.toFixed(1):rawFmt(row.data.values[i],unit))+
        (row.counts?" · "+row.counts[i]+" peers":"");
      cells.forEach((td,j)=>td.textContent=text[j]);
      const a=raw?.a??player,b=raw?.b??club;
      rail.hidden=showRaw&&!raw;
      rail.style.setProperty("--player",a+"%");rail.style.setProperty("--club",b+"%");
      distance.style.left=Math.min(a,b)+"%";distance.style.width=Math.abs(a-b)+"%";
    };
    display.tables.push(paint);paint();
  }
  return table;
}

function reportStats(p){
  const quick=element("div",null,"quickStats");
  const basics=p.role==="Hitter"?[["PA",p.stats?.plateAppearances],["AVG",p.stats?.avg],["OPS",p.stats?.ops],["HR",p.stats?.homeRuns]]:
    [["IP",p.stats?.inningsPitched],["ERA",p.stats?.era],["WHIP",p.stats?.whip],["K",p.stats?.strikeOuts]];
  basics.push(["WAR",Number.isFinite(p.fg?.WAR)?p.fg.WAR.toFixed(1):null]);
  if(p.tracking?.defense)basics.push(["FRV",signedRun(p.tracking.defense.values[0])]);
  for(const [label,value] of basics){
    if(value==null)continue;
    const stat=element("div");stat.append(element("small",label),element("strong",value));quick.append(stat);
  }
  return quick;
}
function fitHighlights(highlights,openSlice){
  const overview=element("div",null,"fitBrief");
  highlights.forEach((slice,i)=>{
    const card=openSlice?button("",()=>openSlice(slice)):element("div",null,"fitPreview");
    card.append(element("small",i?"Biggest difference":"Closest match"),
      element("strong",WideFit.labels[slice.key]),
      element("span",slice.score.toFixed(1)+" fit · "+(slice.indices?.length??slice.count)+" metrics"+(openSlice?" ↓":"")));
    overview.append(card);
  });
  return overview;
}
function reportHeading(p,row){
  profileScore(row);
  savedButton(p);
  $("name").replaceChildren(p&&view!=="player"?personLink(p):p?.name||"No selection");
  const identity=$("identity");
  identity.replaceChildren(p?.org&&view!=="roster"?linkedText("span",metadata(p),p.org):p?metadata(p):"");
  if(p?.provisional)identity.append(" · Small sample ("+p.sample+(p.role==="Hitter"?" PA":" BF")+")");
}
function renderPreview(selected){
  $("detailTabs").replaceChildren();
  $("detail").replaceChildren();
  reportHeading(selected.player,selected);
  $("detail").append(reportStats(selected.player));
  if(selected.score!=null)$("detail").append(element("strong",orgs[selected.org]));
  const leader=marketLeaders.get(selected.player);
  if(selected.expand&&defaultMarket()&&leader?.preview&&leader.org===selected.org&&leader.score===selected.score){
    const highlights=leader.preview.map(([key,score,count])=>({key,score,count}));
    $("detail").append(fitHighlights(highlights));
  }
}

function prepareReport(player){
  $("detailTabs").replaceChildren();
  $("detail").replaceChildren();
  $("name").textContent=player.name;
  $("identity").textContent=metadata(player);
  $("scoreDial").hidden=$("savePlayer").hidden=true;
}
function reportBio(p,unmeasured){
  const bio=element("div");
  projectionFacts(p,bio);
  const b=p.bio;

  bio.append(facts([["Age · "+(b.ageSeason?b.ageSeason+" season":snapshot.dates[latestDate]),b.age],["Position",b.position],["Height",b.height],["Weight",b.weight?b.weight+" lb":null],["Bats / throws",[b.bats||"—",b.throws||"—"].join(" / ")],["Sample",seasonStatus(p)==="empty"?null:p.sample+(p.role==="Hitter"?" PA":" BF")]]));

  if(p.prospect) bio.append(element("p","MLB Pipeline · No. "+p.prospect[1]+" · "+orgs[p.prospect[0]]+" (2026 list)"));

  if(p.free && !p.international && dateIndex===latestDate){

    const proof=element("p",p.marketEvent?p.marketEvent[1]+(p.marketEvent[0]?" · "+p.marketEvent[0]:"")+". No later signing recorded in the checked sources. ":"");

    const link=element("a","Availability checked "+snapshot.dates[latestDate]);link.href=p.marketSource||snapshot.marketSource;proof.append(link);bio.append(proof);

  }

  if(p.international){
    bio.append(element("p",p.officialName||p.nativeName||p.internationalTeam));
    if(p.free&&p.level==="KBO"&&p.rosterSource&&p.rosterSource===snapshot.internationalCoverage?.kboApproval){
      const approval=element("a","Official KBO free-agent approval");
      approval.href=p.rosterSource;
      bio.append(approval);
    }
    const source=element("a",p.free?"No signing found · checked "+p.statusChecked:p.eligibility+" · checked "+p.statusChecked);
    source.href=p.marketSource||p.rosterSource;
    bio.append(source);
    if(p.officialId){
      const record=element("a","Official NPB record");
      record.href="https://npb.jp/bis/eng/players/"+p.officialId+".html";
      bio.append(record);
    }
    const league=element("p","Percentile cohort · "+p.level+" · "+p.performanceYear+" · "+p.role+" · "+p.cohortSize+" players");bio.append(league);
    const statsLink=element("a","Source league statistics");statsLink.href=p.statSource;bio.append(statsLink);
  }
  if(p.sourceLeague){const source=element("a",p.sourceLeague+" source-league statistics and percentiles");source.href=p.statSource;bio.append(source,element("p","Percentile cohort · "+p.sourceLeague+" · "+p.performanceYear+" · "+p.role+" · "+p.cohortSize+" players"));}
  if(seasonStatus(p)!=="empty")bio.append(element("p",(p.rookieLeague?p.rookieLeague+" · ":"")+"Performance season · "+(p.performanceYear||snapshot.season)+(p.fallbackReason?" · 2025 fallback":"")));
  if(p.fallbackReason)bio.append(element("p",p.fallbackReason));
  if(p.injuryHistory)bio.append(element("p","Last IL or rehab transaction · "+p.injuryHistory));
  if(signing(p))bio.append(linkedText("p","Signed with "+orgs[p.org]+" · "+signing(p).date,p.org));
  renderSalary(p,bio);
  for(const [level,t] of Object.entries(p.statcastSplits||{})){
    const extra=[["extensionAll","Extension","ft"],["fastball","FBv","mph"]].flatMap(([key,label,unit])=>
      t[key]?[label+" "+t[key].values[0].toFixed(2)+" "+unit]:[]);
    if(extra.length)bio.append(element("p",[level+" "+snapshot.season+" Statcast",...extra].join(" · ")));
  }

  if(Object.keys(p.positions||{}).length)bio.append(expandable("Fielding positions",facts(Object.entries(p.positions).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[k,v+" games"]))));

  if(view==="player"&&p.org)bio.prepend(button("Explore "+orgs[p.org],()=>{$("source").value=p.org;navigate("roster",false,true);},"jump"));
  if(unmeasured&&dateIndex===latestDate&&seasonStatus(p)==="empty"&&p.eligibility)
    bio.prepend(element("p",[p.eligibility,p.statusChecked].filter(Boolean).join(" · "),"coverageNote"));
  return bio;
}

function reportStatistics(p,row){
  const statistics=element("div");
  minorHistory(p,statistics);
  if(Object.keys(p.stats||{}).length)statistics.append(element("h3","Season statistics"),facts(Object.entries(p.stats).map(([k,v])=>[pretty(k),k==="strikePercentage"?rawFmt(Number(v),"%"):v])));

  if(Object.keys(p.fg||{}).length){
    const section=element("div"),input=element("input"),out=element("div");
    input.type="search"; input.placeholder="Find a statistic";input.setAttribute("aria-label","Filter FanGraphs statistics");
    const refresh=()=>{
      const q=clean(input.value),matches=Object.entries(p.fg).filter(([k])=>clean(pretty(k)+" "+k).includes(q));
      out.replaceChildren(facts(matches.slice(0,18).map(([k,v])=>[pretty(k),rawFmt(v,metricUnit("fg:"+k))])));
      if(matches.length>18)out.append(button("Show all "+matches.length,()=>out.replaceChildren(facts(matches.map(([k,v])=>[pretty(k),rawFmt(v,metricUnit("fg:"+k))])))));
      if(!matches.length)out.append(element("p","No matching statistic."));
    };
    input.addEventListener("input",refresh);refresh();section.append(input,out);
    statistics.append(expandable("FanGraphs statistics ("+Object.keys(p.fg).length+")",section));
  }

  const measuredKeys=new Set(trackingKeys(p).map(key=>key.split(":")[1]));
  const measured=Object.entries(p.tracking||{}).filter(([k])=>measuredKeys.has(k));

  if(measured.length){
    const metrics=element("div"),label=element("label","Measured stat groups");
    const pairs=measured.map(([key])=>StatPicker.group(key,p.role));
    let selected=pairs.some(([k])=>k===preset)?preset:pairs[0][0];
    const menu=StatPicker.trigger("Measured stat groups",()=>StatPicker.open("Measured stat groups",pairs,selected,key=>{
      selected=key;show();
    }));
    label.append(menu);
    const show=()=>{
      menu.showChoice(groupLabel(selected,p.role));
      const d=p.tracking[selected], [,names,units]=info(selected,p.role);
      metrics.replaceChildren();
      names.split("|").forEach((name,i)=>{
        const bar=element("div",null,"statBar");
        const value=element("strong",d.ranks[i].toFixed(0));
        const rail=element("div",null,"track"),fill=element("i");fill.style.width=d.ranks[i]+"%";rail.append(fill);
        bar.append(element("span",name),element("span",rawFmt(d.values[i],units.split("|")[i])),rail,value);
        metrics.append(bar);
      });
    };
    show();
    statistics.prepend(label,element("p","Measured value and percentile among peers. Higher means more of the stat."),metrics);
  }
  if(p.tracking?.defense){
    const d=p.tracking.defense, pos=fieldPositions[d.position-1];
    const panel=element("div",null,"fieldCard");
    panel.append(element("h3","Defense · "+pos+" · "+p.performanceYear),
      element("p",signedRun(d.values[0])+" fielding runs vs average · "+Math.floor(d.n[0]/3)+" innings · Percentile "+Math.round(d.ranks[0])));
    for(const [k,t] of measured.filter(([k])=>isGlove(k))){
      const i=k==="defense"?1:0;
      const line=element("div",null,"statBar"),rail=element("span",null,"track"),fill=element("i");
      fill.style.width=t.ranks[i]+"%";rail.append(fill);
      line.append(element("span",k==="defense"?"Adjusted / 1,200":info(k,p.role)[0]),element("strong",signedRun(t.values[i])),rail,element("span",Math.round(t.ranks[i])+"%"));panel.append(line);
    }
    panel.append(element("small","Statcast · Season totals across positions. Percentiles use primary-position peers. Adjusted rate adds 600 average innings to stabilize small samples."));
    statistics.prepend(panel);
  }
  if(!statistics.childElementCount&&p.ranks)statistics.append(element("p","No season statistics available for this profile."));
  if(!p.ranks&&(view!=="player"||seasonStatus(p)==="empty"||row?.score!=null))statistics.prepend(element("p",coverageReason(p),"coverageNote"));
  if(p.priorLine){
    const prior=p.priorLine;
    const caption=prior.year+" · "+(orgs[prior.org]||"Multiple or unknown clubs")+" · "+prior.level;
    const line=facts(Object.entries(prior.stats).map(([k,v])=>[pretty(k),v]));
    if(p.performanceYear===prior.year)statistics.prepend(linkedText("h3",caption,prior.org));
    else statistics.prepend(expandable(caption,line));
  }
  return statistics;
}

function hasFanGraphs(player){
  return player.fg&&Object.keys(player.fg).length>0;
}
// Stay within the selected role. A new selection cancels idle work.
function warmNearbyReports(row){
  if(!window.requestIdleCallback||!row?.expand||!defaultMarket()||document.hidden)return;
  const intent=peerIntent,role=row.player.role;
  const candidates=[];
  const end=$("list").lastElementChild?.dataset.index;
  for(let i=chosen+1;i<=Number(end)&&candidates.length<2;i++){
    const other=lastRows[i];
    if(other.expand&&other.player.role===role)candidates.push(other);
  }
  // Do not warm any of the missing ranks for a report served from a file.
  const nearby=snapshot.peerAssets?.[role]?candidates.filter(r=>!reportPath(r)):candidates;
  if(!nearby.length)return;
  if(snapshot.peerAssets?.[role]&&nearby.some(r=>hasFanGraphs(r.player))){
    // Wait for evidence before computing any missing ranks. Keep the original
    // time budget and abandon speculative work if the selection changes.
    if(navigator.connection?.saveData)return;
    requestIdleCallback(async()=>{
      if(intent!==peerIntent||document.hidden||navigator.connection?.saveData||!defaultMarket())return;
      try{await loadPeers(role)}catch{return} // Foreground selection can retry.
      if(intent===peerIntent)warmNearbyReports(row);
    });
    return;
  }
  function* columns(){
    const system=getGroups(row.player).shared;
    const acquired=getGroups(row.player,"acquisitions").shared;
    for(const {player,org} of nearby){
      const club=system.get(org),recent=acquired.get(org);
      for(const key of metricKeys(player)){
        if(Number.isFinite(metricRank(player,key))){
          club?.cell(key);
          recent?.cell(key);
        }
        yield;
      }
    }
  }
  const work=columns();
  let budget=100,attempts=30;
  function next(deadline){
    if(peerIntent!==intent||document.hidden||!defaultMarket())return;
    const start=performance.now();
    while(deadline.timeRemaining()>2&&performance.now()-start<5){
      if(work.next().done)return;
    }
    budget-=performance.now()-start;
    if(budget>0&&--attempts>0)requestIdleCallback(next);
  }
  requestIdleCallback(next);
}
// Only the exact exported winner can use this path. Custom settings,
// signing audits and other destinations require the ordinary peer model.
function reportPath(row){
  const p=row.player,leader=marketLeaders.get(p);
  if(row.expand&&leader?.path&&leader.org===row.org&&leader.score===row.score&&
     defaultMarket()&&$("window").value==="180"&&!signing(p))return leader.path;
}
function reportEvidence(report){
  if(report.cachedEvidence)return report.cachedEvidence;
  const evidence=new Map();
  const add=(key,rank,mean,n,club,rawCount)=>{
    const value=statValue(report.player,key);
    const gap=Number.isFinite(rank)&&mean!==null?Math.abs(rank-mean):null;
    const stats={club,gap:club===null?null:Math.abs(value-club)};
    evidence.set(key,{rank,mean,n,gap,stats,rawCount});
  };
  report.columns.forEach(({key,rank},i)=>{
    const n=report.counts[i];
    const [club,,,delta=0]=report.bounds[i];
    add(key,rank,report.average[i],n,club+delta,n);
  });
  for(const fields of report.differences)add(...fields);
  report.cachedEvidence=evidence;
  return evidence;
}
function decodeReport(row,asset){
  const {index,org,score,ids,count,metrics,recent,scores}=asset,player=row.player;
  if(snapshot.players[index]!==player||row.org!==org||row.score!==score||
     !metrics.length||metrics.length>count||!scores.some(([id,v])=>id===org&&v===score))
    throw Error("Invalid report");
  const columns=[],average=[],gaps=[],counts=[],bounds=[],data={ranks:[],values:[]};
  for(const [key,category,rank,mean,n,club,lo,hi,delta=0] of metrics){
    const value=statValue(player,key);
    if(![rank,mean,n,club,lo,hi,value,delta].every(Number.isFinite)||n<3||!WideFit.labels[category])
      throw Error("Invalid report metric");
    columns.push({key,rank,category});
    average.push(mean);gaps.push(Math.abs(rank-mean));counts.push(n);
    bounds.push([club,lo,hi,delta]);data.ranks.push(rank);data.values.push(value);
  }
  return {player,org,score,columns,average,gaps,counts,count,bounds,data,recent,differences:asset.differences,
    ids:new Set(ids),size:ids.length,scores:scores.map(([org,score])=>({player,org,score})).sort(byScore)};
}
const reportRequests=new Map();
function requestReports(path){
  if(!reportRequests.has(path)){
    const job=readAsset(path,2500).then(batch=>{
      if(!Array.isArray(batch)||!batch.length||batch.length>6)throw Error("Invalid report batch");
      const reports=new Map();
      for(const asset of batch){
        const player=snapshot.players[asset.index],leader=marketLeaders.get(player);
        if(leader?.path!==path||reports.has(player))throw Error("Wrong report batch");
        if(leader.org!==asset.org||leader.score!==asset.score)throw Error("Wrong report leader");
        reports.set(player,asset);
      }
      return reports;
    });
    reportRequests.set(path,job);
    if(reportRequests.size>3)reportRequests.delete(reportRequests.keys().next().value);
  }
  const request=reportRequests.get(path);
  if(request instanceof Map)return Promise.resolve(request);
  return request.then(reports=>{
    if(reportRequests.get(path)===request)reportRequests.set(path,reports);
    return reports;
  },error=>{
    if(reportRequests.get(path)===request)reportRequests.delete(path);
    throw error;
  });
}
// Keep the verified batch intact until each player is selected. Replace
// only that player's wire data, so repeat visits need no extra allocation.
function selectedReport(reports,row){
  const entry=reports.get(row.player);
  if(!entry||entry.player===row.player)return entry;
  try{
    const report=decodeReport(row,entry);
    reports.set(row.player,report);
    return report;
  }catch{
    // Do not discard valid neighbors. Fall back to the full role scorer.
    reports.delete(row.player);
    return null;
  }
}
// Two adjacent taps in the same batch indicate sequential reading. Only
// cross one file boundary on this page, in the same role, while idle.
function warmNextFile(index){
  if(!window.requestIdleCallback||document.hidden||!navigator.connection||
     navigator.connection.saveData||$("sort").value!=="fit")return;
  const [before,row,next]=lastRows.slice(index-1,index+2);
  if(!next||row.player.role!==next.player.role||!snapshot.peerAssets?.[row.player.role])return;
  const current=reportPath(row),path=reportPath(next);
  if(!current||current!==reportPath(before)||!(reportRequests.get(current) instanceof Map)||
     !path||reportRequests.has(path))return;
  const intent=peerIntent;
  requestIdleCallback(()=>{
    if(intent!==peerIntent||document.hidden||!navigator.connection||navigator.connection.saveData||
       !defaultMarket()||$("sort").value!=="fit"||reportRequests.has(path))return;
    requestReports(path).catch(()=>{}); // Foreground selection retries.
  });
}
function openReport(row,path){
  const intent=peerIntent;
  // Skip the loading toast for fast responses. A stale request must not
  // uncover a status message over a different player's report.
  const timer=setTimeout(()=>{
    if(intent!==peerIntent)return;
    $("peerStatus").textContent="Loading comparison stats…";
    $("peerStatus").hidden=false;
  },600);
  const fallback=()=>withPeers(showDetail,row.player.role,!hasFanGraphs(row.player));
  // A tap may inherit a nearly expired idle download. Give a timed-out
  // file one foreground retry before transferring the entire role.
  const request=requestReports(path).catch(error=>{
    if(intent!==peerIntent||error.name!=="TimeoutError")throw error;
    return requestReports(path);
  });
  return request.then(reports=>{
    clearTimeout(timer);
    if(intent!==peerIntent)return;
    const report=selectedReport(reports,row);
    if(!report)return fallback();
    showDetail(report,true);
  },()=>{
    clearTimeout(timer);
    if(intent===peerIntent)return fallback();
  });
}
function markSelection(){
  const list=$("list"),previous=list.querySelector('[aria-pressed="true"]');
  if(previous&&previous.dataset.index===String(chosen))return;
  previous?.setAttribute("aria-pressed","false");
  list.querySelector('[data-index="'+chosen+'"]')?.setAttribute("aria-pressed","true");
}
function showDetail(prepared,keepHeading=false){
  const previewed=previewRow&&previewRow===lastRows[chosen];
  cancelReport();
  dismissPeerStatus();
  const selected=lastRows[chosen];
  // Complete fits and similarities only read columns measured for the subject.
  const skipFG=selected?.player.role==="Hitter"&&selected.player.free&&selected.expand&&
    defaultMarket()&&snapshot.hitterFG?.length&&!hasFanGraphs(selected.player);
  const pending=!prepared&&selected&&peerPaths(selected.player.role,skipFG).length;
  const panel=boardVisits.get(history.state?.boardVisit)?.preferences?.panel;
  const path=pending&&panel!=="Trends"&&reportPath(selected);
  // A fulfilled batch can paint synchronously, skipping the temporary preview.
  const cached=path&&reportRequests.get(path);
  if(cached){
    // Refresh only explicit report use, including a tap on an idle download.
    // Keep the favorite when alternating it with other players.
    reportRequests.delete(path);
    reportRequests.set(path,cached);
    if(cached instanceof Map)prepared=selectedReport(cached,selected);
  }
  if(pending&&!prepared){
    // Overlap the request with preview construction and focus alignment.
    const loading=path&&openReport(selected,path);
    if(!previewed){
      renderPreview(selected);
      markSelection();
      rememberSelection(selected);
    }
    return loading||withPeers(showDetail,selected.player.role,skipFG);
  }
  $("inspect").scrollTop=0;

  const row=prepared??lastRows[chosen]?.expand?.()??lastRows[chosen],p=row?.player||(view==="player"?active:null);
  rememberSelection(row);

  $("detailTabs").replaceChildren();
  const box=$("detail");box.replaceChildren();
  // openReport has already checked this selection is still current. Keep
  // the live profile link (and keyboard focus) through report completion.
  if(!keepHeading&&!previewed)reportHeading(p,row);

  markSelection();

  document.querySelectorAll("#fitGraph [data-point]").forEach(el=>el.setAttribute("aria-pressed",String(+el.dataset.point===chosen)));
  const priorChoice=history.state?.playerChoice;
  if(view==="player"&&row?.org&&p&&(priorChoice?.key!==profileKey(p)||priorChoice.club!==row.org)){
    history.replaceState({...history.state,playerChoice:{key:profileKey(p),club:row.org}},"");
  }
  if(!p){box.append(element("p","Select a player or change the filters."));return;}

  const content=element("div");
  const quick=reportStats(p);
  const fit=element("div");
  if(row?.transaction)renderTransactionDetail(row,fit);
  if(row?.score!=null){

    const [,names,units]=row.columns?["","",""]:info(preset,p.role);
    const groupNames=preset==="blend"?selectedGroups.flatMap(g=>info(g.key,p.role)[1].split("|").map(()=>info(g.key,p.role)[0])):[];
    const contributorIds=row.ids?row.ids:row.neighbors?new Set(row.neighbors.map(q=>q.id)):(row.transaction?transactionModel.groups(p,row.transaction.date,preset,$("basis").value,$("window").value,$("scope").value):getGroups(p)).get(row.org)?.ids||new Set();
    // Exported reports already have raw bounds. Resolve the roster only if
    // the visitor opens the list or a metric needs individual observations.
    let contributors;
    function getContributors(){
      if(contributors)return contributors;
      contributors=players.filter(x=>x.role===p.role&&x.id!==p.id&&contributorIds.has(x.id))
        .sort((a,b)=>a.name.localeCompare(b.name));
      if(row.neighbors)contributors.sort((a,b)=>row.neighbors.findIndex(n=>n.id===a.id)-row.neighbors.findIndex(n=>n.id===b.id));
      return contributors;
    }
    const header=comparisonHeader(row);
    const display=comparisonDisplay(header,row,getContributors);
    const metrics=names.split("|");
    if(metrics.length>1&&!row.columns){
      const close=row.gaps.indexOf(Math.min(...row.gaps));
      const far=row.gaps.indexOf(Math.max(...row.gaps));
      if(close!==far){
        const metric=i=>(groupNames[i]?groupNames[i]+" · ":"")+metrics[i];
        const summary=element("p",null,"gapNote");
        summary.append(element("strong",metric(close)), " is the closest percentile match ("+row.gaps[close].toFixed(1)+" points). ",
          element("strong",metric(far))," has the widest gap ("+row.gaps[far].toFixed(1)+" points).");
        header.append(summary);
      }
    }
    if(row.columns){
      header.append(element("small",row.columns.length+" of "+row.count+" metrics · Fit measures similarity, not signing odds."));
      const groups=element("div",null,"fitSlices");
      const {slices,highlights}=WideFit.breakdown(row);
      for(const slice of slices){
        const {key:k,indices,score}=slice;
        const part=element("details"),label=element("summary",WideFit.labels[k]+" · "+indices.length);
        if(preset!=="complete")part.open=true;
        label.append(element("strong",score.toFixed(1)));label.style.setProperty("--fit",score+"%");part.append(label);
        part.ontoggle=()=>{
          if(part.open&&part.childElementCount===1)part.append(percentileTable(row,names,units,groupNames,display,indices));
        };
        groups.append(part);
        slice.part=part;
      }
      if(highlights.length){
        const overview=fitHighlights(highlights,slice=>{
          slice.part.open=true;
          const target=slice.part.querySelector("summary");
          target.focus({preventScroll:true});
          target.scrollIntoView({block:"center"});
        });
        header.querySelector(".basisScores").after(overview);
      }
      fit.prepend(header,groups);
    }else fit.prepend(header,percentileTable(row,names,units,groupNames,display));
    const expl=explanations[preset]||(pitches[preset]?explanations.pitch:preset.startsWith("release_")?explanations.release:null);
    if(expl) fit.append(expandable("What these stats mean",element("p",expl)));
    const contributorBox=element("div",null,"contributors");
    const renderContributors=(start,limit)=>{
      const contributors=getContributors();
      for(const contributor of contributors.slice(start,limit)){
        const link=button(contributor.name,()=>pickPlayer(contributor));
        let caption=contributor.level;
        if(row.neighbors)caption+=" · "+row.neighbors.find(q=>q.id===contributor.id).score.toFixed(1)+" similarity";
        if($("basis").value==="acquisitions"){
          const events=transactionModel.acquisitionFilter(row.transaction?.date||snapshot.dates[dateIndex],$("window").value,!row.transaction)(contributor).filter(a=>a.org===row.org).sort((a,b)=>b.date.localeCompare(a.date));
          if(events[0])caption+=" · "+events[0].type+" · "+events[0].date;
        }
        link.append(element("small",caption));contributorBox.append(link);
      }
      if(contributors.length>limit)contributorBox.append(button("Show all "+contributors.length,event=>{
        event.currentTarget.remove();
        renderContributors(limit,contributors.length);
        contributorBox.children[limit].focus({preventScroll:true});
      }));
    };
    const comparison=expandable("Comparison players ("+row.size+")",contributorBox);
    comparison.ontoggle=()=>{
      if(comparison.open&&!contributorBox.childElementCount)renderContributors(0,10);
    };
    fit.append(comparison);

  }else if(!p.ranks&&!row?.transaction){
    fit.append(element("p",coverageReason(p),"coverageNote"));
  }else if(view!=="roster")fit.append(element("p","This profile needs every selected metric and at least three measured comparison players. Try a broader acquisition window, another level, or fewer stat groups."));


  if(view!=="player"&&p.discoverable!==false)fit.append(button(!p.ranks&&!WideFit.profile(p).length?"Open player profile":"See all team fits",()=>{const emphasis=$("weight").value;pickPlayer(p);if([...$("weight").options].some(o=>o.value===emphasis)){$("weight").value=emphasis;render();}},"jump"));
  if(view==="roster"){
    const ranks=allTeams(p).slice(0,5);
    const top=element("section",null,"rosterPreview");
    top.append(element("h3",ranks.length?"Top team fits":"No rated fits for this profile"));
    for(const match of ranks){
      const line=element("div");
      line.append(teamLink(match.org),element("strong",match.score.toFixed(1)));
      top.append(line);
    }
    fit.prepend(top);
  }
  if(combinedMode){
    if(row?.destination){
      fit.prepend(button("Explain "+boardValue(row)+" · #"+row.destination.rank+" of 30 →",()=>{
        modelChosen=true;$("forecastModel").value="combined";forecastPick=p;forecastJump=true;navigate("predictions");
        $("forecastDetail").querySelectorAll(".forecastRank button")[row.destination.rank-1]?.click();
        $("forecastDetail").querySelector(".forecastMore").open=row.destination.rank>10;
      },"seeMetrics"),element("p","Season fit below is a separate percentile comparison."));
    }else fit.prepend(element("p","No current MLB prediction. Showing available fit data."));
  }
  const tabs=$("detailTabs");
  if((p.international||p.sourceLeague)&&dateIndex===latestDate){
    const match=internationalMatch(p,row?.org);
    if(match)fit.prepend(match);
  }
  const unmeasured=view==="player"&&!p.ranks&&!WideFit.profile(p).length;
  const panes=[["Fit",fit],["Stats",()=>reportStatistics(p,row)],["All metrics",()=>allMetrics(p,row)]];
  const seeAll=button("Compare all metrics →",()=>{choose(2);$("inspect").scrollTop=0;tabs.scrollIntoView({block:"nearest"});},"seeMetrics");
  const summary=fit.querySelector(".fitOverview");
  if(summary)summary.append(seeAll);else fit.append(seeAll);
  if(!row?.transaction&&dateIndex===latestDate&&signing(p))fit.prepend(signingRecap(p));
  if((view==="player"||["market","target","system"].includes(view)&&row?.org)&&dateIndex===latestDate){
    const labLinks=element("div",null,"fanBar labLinks");
    PlayerLab.linkButtons(p,labLinks,view==="player"?0:row.org,row?.org);
    if(labLinks.childElementCount)fit.append(labLinks);
  }
  if(view==="player"){
    if(dateIndex===latestDate&&!combinedMode){
      const outlook=clubSignals(p,row,()=>seeAll.click());
      if(outlook)fit.prepend(outlook);
    }
    panes.push(["Prediction history",i=>forecastHistoryPanel(p,tabs.children[i].dataset.since)],
      ["Similar",()=>similarPlayers(p)]);
  }
  if(row?.org&&row.score!=null&&!row.transaction)panes.push(["Trends",()=>historyPanel([p],row.org)]);
  panes.push(["Bio & pay",()=>reportBio(p,unmeasured)]);
  const choose=(index)=>{
    if(prepared){
      // A later tab selection supersedes a pending load or Retry.
      dismissPeerStatus();
      const label=panes[index][0];
      if(snapshot.peerAssets?.[p.role]&&(label==="Trends"||label==="All metrics"&&!prepared.differences))
        return withPeers(()=>choose(index),p.role);
    }
    rememberPanel(panes[index][0]);
    // Build a hidden panel only on first selection, preserving its controls on return.
    if(typeof panes[index][1]==="function")panes[index][1]=panes[index][1](index);
    content.replaceChildren(panes[index][1]);
    content.querySelector(".measureSwitch")?.refresh();
    panes[index][1].resume?.();
    [...tabs.children].forEach((button,i)=>button.setAttribute("aria-pressed",String(index===i)));
  };
  panes.forEach(([label],i)=>{
    const tab=button(label,()=>{
      const visit=boardVisits.get(history.state?.boardVisit);
      if(visit?.preferences)visit.preferences.panel=label;
      choose(i);
    });
    if(label==="Prediction history")tab.dataset.history="true";
    tabs.append(tab);
  });
  const context=view==="player"?profileContext(p,()=>{
    choose(panes.length-1);
    tabs.children[panes.length-1].focus();
  }):null;
  if(p.discoverable!==false&&p.role!=="Unknown"){
    const launch=button("Compare",()=>startPair(p,row?.org),"compareAction");
    launch.title="Compare "+p.name+" head-to-head";
    (context||tabs).append(launch);
  }
  if(context){
    const preferences=boardVisits.get(history.state?.boardVisit)?.preferences;
    if(preferences?.club)context.append(button("Follow #1",()=>{
      delete preferences.club;
      picked.delete("player");
      page=0;chosen=null;render();
    },"jump"));
    box.append(context);
  }
  box.append(quick,content);
  const preferred=boardVisits.get(history.state?.boardVisit)?.preferences?.panel;
  const match=panes.findIndex(([label])=>label===preferred);
  choose(unmeasured?(seasonStatus(p)==="line"?1:panes.length-1):match>=0?match:view==="roster"?1:0);
  if(!prepared)warmNearbyReports(selected);

}

const narrowHeader=matchMedia("(max-width:540px)");
function searchHints(){
  $("search").placeholder=narrowHeader.matches?(innerWidth<360?"Search":"Player, team or stat"):"Search players, teams or stats";
  $("filter").placeholder=narrowHeader.matches?"Filter list":"Name or position";
}
searchHints();
narrowHeader.addEventListener("change",searchHints);
setupDirectory();
setupMenus();
$("showReplay").hidden=!snapshot.lab?.destinations;
$("showReplay").onclick=()=>openTradeReplay(true);
for(const [id,name] of entries){
  const lead=snapshot.leadership?.[id];
  if(!lead)continue;
  const item=button("",()=>{ClubStudy.open("moves");FanDesk.goClub("strategy",id);});
  item.append(element("strong",name),element("span",lead.start+(+id===142?" (approx.)":"")+" · "+lead.kind+" · "+lead.name));
  if(lead.kind==="Control")item.append(element("small","Baseball · "+lead.executive+" since "+lead.appointed));
  $("allDates").append(item);
}
$("showScores").onclick=()=>openScores(true,true);
$("showProjections").onclick=()=>{openScores(false,true);openForecast();};
document.querySelectorAll("[data-kind]").forEach(a=>a.onclick=e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();navigate("transactions",false,false,a.dataset.kind);
});

document.querySelectorAll("[data-view],.brand,.footerbrand").forEach(a=>a.addEventListener("click",e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if(a.dataset.view==="transactions"){
    tradesOnly=signingsOnly=false;
    navigate("transactions",false,true,"",()=>{$("moveType").value="";});return;
  }
  navigate(a.dataset.view||"market");
}));

function resolvePlayer(key){
  const match=players.find(p=>p.discoverable!==false&&encodeURIComponent(profileKey(p))===key);
  if(match||!/^\d+$/.test(key))return match;
  const matches=players.filter(p=>p.discoverable!==false&&String(p.id)===key);
  return matches.length===1?matches[0]:null;
}
function entryRole(){
  return mobilePlayerEntry()?resolvePlayer(location.hash.split("/")[1])?.role:null;
}
function routeFromHash(){
  // Returning after reloading Watchlists has no in-memory team indexes yet.
  if(snapshot.peerAssets&&dashboardEntry()&&!dashboardWars)
    return withComparison(routeFromHash,prepareDashboard);
  if(snapshot.peerAssets&&!marketEntry()&&!watchEntry()&&!indexedDashboard()){
    const requested=entryRole();
    if(!requested||snapshot.peerAssets[requested])return withPeers(routeFromHash,requested);
  }
  if(revisitBoard())return;
  const startClub=preference("bt.startClub");
  if(!location.hash&&Object.hasOwn(orgs,startClub))history.replaceState(null,"","#home/"+startClub);
  const [section,key]=location.hash.slice(1).split("/");
  let unresolved="";
  if(section==="growth"&&key?.startsWith("club-")){navigate("growth",false,true,key);return;}
  if(section==="parks")PlayerLab.restorePark(history.state?.park);
  if(section==="compare"&&key){PairShare.open(key);return;}
  if(section==="trade"&&key){FanDesk.openTradeLink(key);return;}
  if(section==="player"&&key){
    active=resolvePlayer(key);
    if(active&&/^\d+$/.test(key)){
      history.replaceState(history.state,"","#player/"+encodeURIComponent(profileKey(active)));
    }
    if(!active)unresolved=key;
    setDate(latestDate);
    const selection=history.state?.playerChoice;
    if(active&&selection?.key===profileKey(active)){
      navigate("player",false,true,"",()=>{restoreRow=selection;});
      return;
    }
  }
  if(section==="roster"){$("source").value=orgs[key]?key:"";setDate(latestDate);}
  if(section==="market"&&key&&Object.hasOwn(orgs,key)){
    if(views.get("market")?.values.target===key){navigate("market");return;}
    openClubView(Number(key),"market");return;
  }
  const part=section==="home"&&key==="league"?key:["growth","parks","transform"].includes(section)&&/^\d+$/.test(key)?key:["home","control","needs","partners","strategy","deadline"].includes(section)&&Object.hasOwn(orgs,key)?key:section==="finder"&&key?key:section==="predictions"&&["accuracy","replay"].includes(key)||section==="transactions"&&["signings","trades"].includes(key)?key:"";
  if(section==="transactions"&&!part)tradesOnly=signingsOnly=false;
  navigate(section||"market",false,!!key&&!part,unresolved||part);
}
setupMarketNeeds();
window.addEventListener("popstate",routeFromHash);

for(const item of document.querySelector(".navinner").children){
  if(item.dataset.view)$("mobileView").add(new Option(item.textContent,item.dataset.view));
  else{
    const group=element("optgroup");group.label=item.querySelector("button").textContent;
    for(const a of item.querySelectorAll("a"))group.append(new Option(a.textContent,a.dataset.view||a.dataset.kind));
    $("mobileView").append(group);
  }
}
$("mobileView").querySelector('option[value="trade"]').textContent="Trade sim";
$("mobileView").querySelector('option[value="partners"]').textContent="Partners";
readSaved();savedCount();
$("mobileView").addEventListener("change",()=>{
  const next=$("mobileView").value;
  if(["trades","signings"].includes(next))navigate("transactions",false,false,next);
  else if(next==="transactions")document.querySelector('[data-view="transactions"]').click();
  else navigate(next);
});

$("advancedButton").addEventListener("click",()=>{const a=$("advanced");a.hidden=!a.hidden;$("advancedButton").setAttribute("aria-expanded",String(!a.hidden));});

$("rosterDate").addEventListener("change",()=>{setDate(Number($("rosterDate").value));controls();page=0;chosen=null;render();});


pitchSelect.addEventListener("change",()=>setPreset((preset.startsWith("release_")?"release_":"")+pitchSelect.value));

for(const id of ["pool"])$(id).addEventListener("change",()=>{if(view==="market"||$("pool").value==="free")setDate(latestDate);$("level").value="";preset=freeBoard()?"complete":"season";controls();page=0;chosen=null;render();});

$("rankBoost").onchange=()=>{$("forecastReturn").checked=$("rankBoost").checked;page=0;chosen=null;render();};
$("rankOptions").onclick=()=>{
  const toggle=$("rankOptions");
  toggle.setAttribute("aria-expanded",String(toggle.getAttribute("aria-expanded")!=="true"));
};
for(const id of ["trades","allMoves","signings"])$(id).onclick=()=>{
  tradesOnly=id==="trades";
  signingsOnly=id==="signings";
  history.replaceState(null,"",id==="allMoves"?"#transactions":"#transactions/"+id);
  if(tradesOnly||signingsOnly){$("moveDays").value="90";}
  else $("moveType").value="";
  page=0;chosen=null;controls();render();
};
$("internationalLeague").addEventListener("change",syncInternationalClubs);
for(const id of ["returnFirst","includeSigned","source","target","level","prospects","weight","scope","pageSize","filter","internationalLeague","internationalClub","moveOrg","moveType","moveScope","moveDays"])$(id).addEventListener(id==="filter"?"input":"change",()=>{page=0;chosen=null;render();});

for(const [id,step] of [["prev",-1],["next",1]]){
  $(id).addEventListener("click",()=>{
    // Paging is an explicit request to leave the selected club's page.
    if(view==="player"){
      const visit=boardVisits.get(history.state?.boardVisit);
      if(visit)delete visit.preferences.club;
      picked.delete(view);
    }
    page+=step;chosen=null;render();jumpToResults();
  });
}


$("rolePick").addEventListener("change",()=>{
  role=$("rolePick").value;
  const pos=$("position").value;
  if(pos&&role!=="All roles"&&(role==="Hitter")===(pos==="P"))$("position").value="";
  adjustments={};setPreset(combinedMode?"combined":freeBoard()&&preset==="complete"?"complete":"season");
});
$("mix").addEventListener("click",blendToggle);
$("profileChoice").addEventListener("change",()=>{
  const parts=$("profileChoice").value.split(":");
  if(parts.length>1){
    role=parts.shift();
    if($("position").value&&(role==="Hitter")===($("position").value==="P"))$("position").value="";
  }
  setPreset(parts[0]);
});
options($("pairClub"),[["","Best shared fit"],...entries],"");
$("pairClub").addEventListener("change",renderPair);
options($("moveOrg"),[["","All organizations"],...entries],"");
options($("internationalClub"),[["","All clubs"],...[...new Set((snapshot.internationalPlayers||[]).map(p=>p.internationalTeam))].sort().map(t=>[t,t])],"");
$("marketRegion").addEventListener("change",()=>{preset=freeBoard()?"complete":"season";$("level").value="";page=0;chosen=null;controls();render();});
options($("source"),[["","Choose organization"],...entries],"");
options($("target"),[["","Choose organization"],...entries],"");
options($("rosterDate"),snapshot.dates.map((d,i)=>[i,d]).reverse(),latestDate);setDate(latestDate);
document.querySelector(".introcopy").prepend($("freshness"));
$("freshness").textContent="Updated "+new Date(snapshot.dates[latestDate]+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
$("marketCoverage").textContent=(snapshot.marketCoverage||"Dated market snapshot.")+" Availability may lag unreported, independent-league or international agreements. Salaries are source-reported base amounts for the labeled year, with estimates and options marked.";

const pitchCoverage=snapshot.coverage.statcast;
$("coverage").textContent=(pitchCoverage?Object.entries(pitchCoverage).map(([level,d])=>level+" · "+d.pitches.toLocaleString()+" pitch records in "+d.games.toLocaleString()+" games").join(" / "):"Triple-A · "+snapshot.coverage.pitches.toLocaleString()+" pitch records")+". Season profiles require 100 PA or BF." ;

// Keep dashboard WAR separate from partial player objects. A WAR-only
// fg field would make other pages mistake these for complete reports.
let dashboardWars,dashboardRadar;
async function loadRadar(){
  const [clubs,rows]=await readAsset(snapshot.radarAsset);
  if(!Array.isArray(clubs)||clubs.length!==entries.length||!entries.every(([id])=>clubs.includes(Number(id)))||
     !Array.isArray(rows)||rows.length!==players.length||rows.some(row=>row!==null&&
       (!Array.isArray(row)||row.length!==clubs.length||row.some(v=>v!==null&&(!Number.isInteger(v)||v<0||v>1000)))))
    throw Error("Invalid dashboard scores");
  // Only six cards are visible. Avoid a second roster-sized lookup table.
  return (p,id)=>{
    const tenths=rows[players.indexOf(p)]?.[clubs.indexOf(id)];
    return tenths==null?null:tenths/10;
  };
}
function indexedDashboard(){
  // FanDesk.draw resolves changes to the visible shortlist before rendering.
  return dashboardWars&&dashboardEntry();
}
// Start alongside the team indexes, but never make the briefing wait for
// saved scores. Only the card consumes this request and handles fallback.
let pendingRadar;
function requestRadar(){
  return pendingRadar??=loadRadar().catch(()=>null);
}
async function refreshRadar(){
  const job=requestRadar();
  dashboardRadar=await job;
  if(pendingRadar===job)pendingRadar=null;
}
async function prepareDashboard(){
  const roles=FanDesk.missingDashboardRoles();
  const radar=roles.length&&snapshot.radarAsset;
  if(!radar&&roles.length===Object.keys(snapshot.peerAssets).length)return loadPeers();
  try{
    // A dashboard needs both indexes concurrently. The board's shorter
    // timeout would abandon a valid minor league index on a slow link.
    const timeout=3000;
    if(radar)requestRadar();
    const [rows]=await Promise.all([readAsset(snapshot.depthAsset,timeout),
      loadClubMarket(snapshot.clubFitAsset,true,timeout),loadClubMarket(snapshot.minorFitAsset,false,timeout)]);
    if(!rows.length||entries.some(([id])=>clubFits.get(Number(id))?.size!==marketLeaders.size))
      throw Error("Incomplete dashboard inputs");
    const wars=new Map();
    for(const [index,war] of rows){
      const p=snapshot.players[index];
      if(!Number.isInteger(index)||p?.level!=="MLB"||p.free||wars.has(p)||!Number.isFinite(war))
        throw Error("Invalid dashboard WAR");
      wars.set(p,war);
    }
    dashboardWars=wars;
  }catch{
    await loadPeers();
  }
}
function startBoard(){
  if(startupFailed)return;
  routeFromHash();
  document.body.classList.add("ready");
  $("loading").hidden=true;
}
if(snapshot.peerAssets&&!watchEntry()&&(!marketEntry()||!marketLeaders.size)){
  const ready=dashboardEntry()?prepareDashboard():loadPeers(entryRole());
  ready.then(startBoard).catch(()=>startupNotice("Could not load comparison stats.",true));
}else startBoard();


let checkingRefresh=false;
async function checkForRefresh() {
  if(location.protocol==="file:"||document.hidden||checkingRefresh||$("loadLatest"))return;
  checkingRefresh=true;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try {
    const response=await fetch("refresh.json",{cache:"no-store",signal:controller.signal});
    if(!response.ok)return;
    const latest=await response.json();
    if(Date.parse(latest.completedAt)>Date.parse(snapshot.refresh?.completedAt)){
      const reload=button("Load new roster",()=>{
        if(FanDesk.unsavedTrade()&&!confirm("Reloading will discard your unsaved trade. Load the new roster anyway?"))return;
        location.reload();
      });
      reload.id="loadLatest";
      $("freshness").append(reload);
    }
  } catch {
    // The already-loaded snapshot remains usable while the local server is offline.
  } finally {
    clearTimeout(timer);
    checkingRefresh=false;
  }
}
setInterval(checkForRefresh,60000);
document.addEventListener("visibilitychange",checkForRefresh);
