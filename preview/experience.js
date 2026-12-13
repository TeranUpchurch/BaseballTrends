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
  const standalone=document.querySelector("#finder:not([hidden]) #found,#predictions:not([hidden]) #accuracy:not([hidden]) #scoreSummary,#predictions:not([hidden]) #projectionBoard:not([hidden]) #forecastListTitle");
  if(standalone){standalone.tabIndex=-1;standalone.scrollIntoView({block:"center"});standalone.focus({preventScroll:true});return;}
  const pairResults=document.getElementById("pairBoard");
  if(!pairResults.hidden){pairResults.scrollIntoView({block:"start"});return;}
  const target=document.getElementById("selection").hidden?
    document.getElementById("boardTitle"):document.querySelector("#findPlayer:not([hidden]),.toolbar label:not([hidden]) select");
  if(!target)return;
  const anchor=target.id==="boardTitle"?document.querySelector(".work"):target;
  anchor.scrollIntoView({block:"start"});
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
document.addEventListener("keydown",event=>{
 if(event.defaultPrevented||document.querySelector("dialog[open]"))return;
 if(event.key==="/"&&!event.ctrlKey&&!event.metaKey&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){
  event.preventDefault();document.getElementById("search").focus();
 }
});
// Never display rankings assembled from a partial snapshot.
let startupFailed=false;
function startupNotice(message,failed=false){
  const status=document.getElementById("loading");
  if(!status||document.body.classList.contains("ready"))return;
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
