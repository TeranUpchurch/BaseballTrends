"use strict";
// Presentation only: no telemetry, storage or external network requests.
document.addEventListener("keydown",event=>{
 if(event.key==="/"&&!event.ctrlKey&&!event.metaKey&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){
  event.preventDefault();document.getElementById("search").focus();
 }
});
window.addEventListener("error",event=>{
 if(document.body.classList.contains("ready"))return;
 const status=document.getElementById("loading");
 if(status && (event.target.tagName==="SCRIPT"||event.error)){
  status.replaceChildren(document.createTextNode("Player data could not load. Refresh this page to try again."));
  status.classList.add("loaderror");
 }
},true);

document.querySelector(".skip").addEventListener("click",event=>{
 event.preventDefault();
 const target=document.getElementById("boardTitle");
 target.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
 target.focus({preventScroll:true});
});
