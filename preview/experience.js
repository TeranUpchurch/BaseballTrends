"use strict";

// Apply the palette before the first stylesheet loads, even on a slow connection.
const media=matchMedia("(prefers-color-scheme: dark)");
function preference(key){
  try{return localStorage.getItem(key);}catch{return null;}
}
function remember(key,value){
  try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}catch{}
}
let theme=preference("bt.theme");
if(!["light","dark"].includes(theme))theme="system";
function applyTheme(){
  const dark=theme==="system"?media.matches:theme==="dark";
  document.documentElement.dataset.palette=dark?"dark":"light";
  document.querySelector('meta[name="theme-color"]').content=dark?"#101715":"#f6f7f9";
  for(const button of document.querySelectorAll("[data-theme]")){
    button.setAttribute("aria-pressed",String(theme===button.dataset.theme));
  }
}
applyTheme();
media.addEventListener("change",applyTheme);

const privateMode=navigator.globalPrivacyControl===true||navigator.doNotTrack==="1";
let optedOut=privateMode||preference("bt.optOut")==="1";
function countActivity(event){
  if(optedOut||!document.querySelector('meta[name="activity"]'))return;
  fetch("/activity/"+event,{method:"POST",credentials:"omit",referrerPolicy:"no-referrer",
    cache:"no-store",redirect:"error",keepalive:true}).catch(()=>{});
}
function jumpToResults(){
  // The board is absent on tools, and some routes need a player or club first.
  const candidates=[
    "#found","#scoreSummary","#forecastListTitle","#pairBoard","#fanDesk",
    "#boardTitle","#playerQuery","#findPlayer",".toolbar label select","#browseStart","main"
  ];
  const target=candidates.flatMap(selector=>Array.from(document.querySelectorAll(selector)))
    .find(el=>!el.disabled&&el.getClientRects().length);
  if(!target)return;
  if(target.tabIndex<0)target.tabIndex=-1;
  const anchor=target.id==="boardTitle"?document.querySelector(".work"):target;
  // In the stacked layout a tap starts a second scroll to the report.
  // Finish the board jump first so its remaining movement cannot overshoot.
  const stacked=target.id==="boardTitle"&&matchMedia("(max-width:850px), (max-height:599px)").matches;
  anchor.scrollIntoView({block:["found","scoreSummary","forecastListTitle"].includes(target.id)?"center":"start",
    behavior:stacked?"instant":"auto"});
  target.focus({preventScroll:true});
}
document.addEventListener("DOMContentLoaded",()=>{
  applyTheme();
  for(const button of document.querySelectorAll("[data-theme]")){
    button.addEventListener("click",()=>{
      theme=button.dataset.theme;
      remember("bt.theme",theme==="system"?null:theme);
      applyTheme();
    });
  }
  const toggle=document.getElementById("optOut");
  const enabled=!!document.querySelector('meta[name="activity"]');
  document.getElementById("activityNotice").hidden=!enabled;
  toggle.parentElement.hidden=!enabled;
  toggle.checked=optedOut;
  toggle.disabled=privateMode;
  toggle.addEventListener("change",()=>{
    optedOut=toggle.checked;
    remember("bt.optOut",optedOut?"1":null);
  });
  countActivity("load");
  document.querySelector(".skip").addEventListener("click",event=>{
    event.preventDefault();
    jumpToResults();
  });
});
// Some engines leave reverse-Tab targets under the sticky header even
// with root scroll padding. Only correct a keyboard jump that needs it.
function revealTabStop(){
  const active=document.activeElement;
  if(!active||active===document.body||active.closest("header,dialog,.labList")||!document.hasFocus())return;
  const rect=active.getBoundingClientRect();
  if(!rect.height)return;
  const header=document.querySelector("header");
  const top=Math.max(0,header.getBoundingClientRect().bottom)+6;
  const bottom=innerHeight-6;
  if(rect.height>bottom-top&&rect.top<bottom-44&&rect.bottom>top+44)return;
  const delta=rect.top<top||rect.height>bottom-top?rect.top-top:Math.max(0,rect.bottom-bottom);
  if(Math.abs(delta)>1)scrollBy({top:delta,behavior:"instant"});
}
document.addEventListener("keydown",event=>{
 if(event.defaultPrevented||document.querySelector("dialog[open]"))return;
 if(event.key==="Tab"&&!event.ctrlKey&&!event.metaKey&&!event.altKey)requestAnimationFrame(revealTabStop);
 if(event.key==="/"&&!event.ctrlKey&&!event.metaKey&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){
  event.preventDefault();document.getElementById("search").focus();
 }
});
// Never display rankings assembled from a partial snapshot.
const labels = {
 transform:["Pitcher projections","Project a pitcher’s next season across all 30 clubs. Choose a metric to compare destinations."],
 mechanics:["Pitch & swing changes","See how pitches, arsenals and swings changed after an offseason move."],
 growth:["Development fits","Where have similar players improved? Explore skill changes across all 30 organizations."],
 parks:["Ballpark fit","Compare MLB and tracked MiLB contact across 30 major league parks."],
 deadline:["Trade deadline","Replay July 1, 2026 or try a different playoff outlook for the current roster."],
 strategy:["Team tendencies","See who clubs acquire, how they draft and which players could move."],
 partners:["Trade partners","Explore two-way matches based on roster needs, trade value and player fit."],
 needs:["Team needs","Compare positional depth across all 30 clubs and explore replacements."],
 control:["Team control","Review upcoming decisions, contract horizons and possible replacements."],
 home:["My team","Follow your clubs and check the latest moves, free agents and saved players."],
 watch:["Watchlists","Track players and their latest moves. Lists stay in this browser."],
 trade:["Trade simulator","Build a two-team deal and compare how each package fits."],
 predictions:["Predictions","Rank likely landing spots for MLB free agents or explore a potential trade."],
 finder:["Stat search","Set thresholds or match a profile across multiple metrics."],
 compare:["Head-to-head","Compare two players against the same club or find their strongest shared fit."],
 shortlist:["My shortlist","Save players from any profile. Compare their best fits or rank everyone against one club using the latest roster."],
 market:["Free agent market","Choose a team or explore every player’s best fit."],

 player:["Player fits","Explore team fits, similar players and season stats."],

 roster:["Organization roster","Browse a dated roster and select a player to explore their best fits."],

 system:["Compare systems","Choose a source system and a destination to rank potential trade targets."],

 target:["Organization targets","Rank players from across the majors and minors against one organization."],
 international:["International players","Explore current NPB and KBO players using percentiles within their own league and season."],
 transactions:["Recent transactions","See how incoming players matched their destination before the move, and compare the organization’s recent acquisitions."]};

let startupFailed=false;
// Interactive fires before deferred scripts execute, even on a slow connection.
document.addEventListener("readystatechange",()=>{
  if(document.readyState!=="interactive"||document.body.classList.contains("ready"))return;
  const section=location.hash.slice(1).split("/")[0]||
    (preference("bt.startClub")?"home":"market");
  if(Object.hasOwn(labels,section)){
    const [title,subtitle]=labels[section];
    document.title=title+" · Baseball Trends";
    document.getElementById("title").textContent=title;
    document.getElementById("subtitle").textContent=subtitle;
  }
  document.getElementById("loading").hidden=false;
  const files=document.querySelectorAll('script[src^="data-"][defer]');
  const meter=document.getElementById("startupProgress");
  if(!files.length||!meter||startupFailed)return;
  meter.max=files.length;
  meter.value=0;
  meter.hidden=false;
  // Resource load events do not propagate to window.
  for(const file of files)file.addEventListener("load",()=>{
    if(startupFailed)return;
    meter.value++;
    const label=document.getElementById("startupLabel");
    if(meter.value===meter.max&&label)label.textContent="Preparing results…";
  },{once:true});
});
function startupNotice(message,failed=false){
  const status=document.getElementById("loading");
  if(!status||document.body.classList.contains("ready"))return;
  status.hidden=false;
  startupFailed=startupFailed||failed;
  const retry=document.createElement("button");
  retry.type="button";retry.textContent="Retry";retry.onclick=()=>location.reload();
  status.replaceChildren(document.createTextNode(message),retry);
  status.classList.toggle("loaderror",startupFailed);
  if(startupFailed)status.setAttribute("role","alert");
}
window.addEventListener("error",event=>{
  if(event.target?.tagName==="SCRIPT"||event.error){
    startupNotice("Some site files didn’t load. Check your connection and retry.",true);
  }
},true);
setTimeout(()=>{
  if(!startupFailed)startupNotice("Still loading the player database. You can wait or retry.");
},15000);
