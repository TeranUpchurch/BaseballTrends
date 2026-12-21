"use strict";
// Small original line drawings use the same stroke, dot and field geometry.
function sectionArt(view){
  const baseball=(x,y,r)=>'<g transform="translate('+x+' '+y+') scale('+r/24+')"><circle r="24" class="paper"/><path d="M-17-17q17 17 0 34M17-17Q0 0 17 17" stroke-dasharray="2 4"/></g>';
  const player='<circle cy="-6" r="6"/><path d="M-12 10q12-15 24 0"/>';
  const card='<rect x="-26" y="-31" width="52" height="68" rx="8" class="paper"/>'+player+'<path d="M-14 19h28m-28 8h17"/>';
  const icon={
    predictions:'<path d="M-80 26L-42 0L-14 10L40-31M22-31H40V-12" class="dash"/>'+baseball(60,10,24),
    finder:card+baseball(42,12,21),
    market:'<ellipse rx="90" ry="23" transform="rotate(-14)" class="dash"/><circle r="43" class="dash"/><path d="M-84 7h32m-24 10h29m77-30h49M46-23h24"/>'+baseball(0,0,30)+'<circle cx="72" cy="1" r="5" class="hot"/>',
    player:'<path class="dash" d="M0-48 45-15 28 40H-28L-45-15ZM0 0v-48m0 48 45-15M0 0l28 40M0 0l-28 40M0 0l-45-15"/><path d="M0-38 23-7 25 36-12 17-42-14Z" class="wash"/><circle cy="-38" r="4" class="hot"/><path d="M55-6h33M55 3h24M55 12h16"/>',
    compare:'<circle cx="-20" r="36" class="wash"/><circle cx="20" r="36" class="dash"/><g transform="translate(-28)">'+player+'</g><g transform="translate(28)">'+player+'</g><path class="hot" d="m1-15-8 16h7l-2 14L8-3H1Z"/>',
    roster:'<g transform="translate(-37 3) rotate(-13)">'+card+'</g><g transform="translate(37 3) rotate(13)">'+card+'</g><g transform="translate(0 -7)">'+card+'</g><circle cx="18" cy="-30" r="5" class="hot"/>',
    system:'<path class="dash" d="M-85-26h36l20 26-20 26h-36M85-26H49L29 0l20 26h36"/><path d="M-25-9h50l-9-9m9 27h-50l9 9"/><g class="wash"><circle cx="-76" cy="-26" r="10"/><circle cx="-76" cy="26" r="10"/><circle cx="76" cy="-26" r="10"/><circle cx="76" cy="26" r="10"/></g><circle cx="-30" r="6" class="hot"/><circle cx="30" r="6" class="hot"/>',
    target:'<circle r="43" class="dash"/><circle r="31" class="wash"/><circle r="16"/><circle r="5" class="hot"/><path d="M0 0 61-36l15 2-17 9-12-2m14-9 3-12-16 9-2 11"/>',
    international:'<circle r="43" class="wash"/><ellipse rx="19" ry="43"/><path d="M-43 0h86M-36-23h72m-72 46h72"/><ellipse rx="89" ry="19" transform="rotate(-19)" class="dash"/>'+baseball(59,-33,13)+'<circle cx="-57" cy="34" r="5" class="hot"/>',
    transactions:'<path d="M-74-20H56L40-36M74 20H-56l16 16"/><path class="dash" d="M-75 0H75"/>'+baseball(-49,-20,16)+baseball(41,20,16)+'<circle cx="-56" cy="20" r="4" class="hot"/>',
    shortlist:'<g transform="translate(-15 1) rotate(-14)">'+card+'</g><path class="wash" d="M4-34h47v72L27 21 4 38Z"/><path class="hot" d="m27-22 4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1Z"/>'
  };
  document.body.dataset.section=view;
  const graphic=document.querySelector(".shortcuts");
  if(view==="market"){graphic.innerHTML=ballpark();return;}
  graphic.innerHTML='<svg class="sectionArt" aria-hidden="true" viewBox="-110 -55 220 110"><g>'+(icon[view]||icon[{transform:"player",mechanics:"player",growth:"player",parks:"roster",deadline:"system",strategy:"player",partners:"system",needs:"target",control:"roster",home:"roster",trade:"transactions",watch:"shortlist"}[view]])+'</g></svg>';
}


// A lightweight ballpark panorama. All geometry is local and decorative.
function ballpark(){
  const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join("");
  const towers=repeat(37,i=>{
    const x=24*i,y=77+Math.round(38*Math.abs(Math.cos(i*32.39)));
    return '<g transform="translate('+x+' '+y+')"><path d="M0 135V0H22V135M5 0v-5h10v5" fill="#426866"/><path d="M2 3h15v46H2z" fill="url(#windows)"/></g>';
  });
  function lights(x,y,size){
    return '<g transform="translate('+x+' '+y+') scale('+size+')"><path d="M-4 12l-5 130h18L4 12Z" fill="#163e40"/><path d="M-5 32l10 11-10 11 10 11-10 11 10 11-10 11" fill="none" stroke="#a0bbb3" stroke-width="2"/><rect x="-26" y="-11" width="52" height="26" rx="2" fill="#0a3136"/><rect x="-24" y="-10" width="48" height="24" fill="url(#bulbs)"/><ellipse rx="85" ry="59" fill="url(#lightBloom)"/></g>';
  }
  const flag=(x,y)=>'<g transform="translate('+x+' '+y+')"><path d="M0 0V34" stroke="#233d3e" stroke-width="1.3"/><path d="M0 0q6-3 12 0t11 0q-5 6-11 5T0 7Z" fill="#ee6a43"/></g>';
  return '<svg class="park" aria-hidden="true" viewBox="0 0 1000 204" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMaxYMax slice">'+
    '<defs>'+
    '<linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#397779"/><stop offset=".35" stop-color="#98b9a0"/><stop offset=".61" stop-color="#ffcb85"/><stop offset="1" stop-color="#f59461"/></linearGradient>'+
    '<radialGradient id="sunHalo"><stop stop-color="#fff4c2"/><stop offset=".38" stop-color="#ffcb7b" stop-opacity=".75"/><stop offset="1" stop-color="#ffbf77" stop-opacity="0"/></radialGradient>'+
    '<radialGradient id="lightBloom"><stop stop-color="#fffbd5" stop-opacity=".95"/><stop offset=".35" stop-color="#ffe3a3" stop-opacity=".36"/><stop offset="1" stop-color="#fbe596" stop-opacity="0"/></radialGradient>'+
    '<pattern id="windows" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M1 2h2" stroke="#f5d6a2" opacity=".42"/></pattern>'+
    '<pattern id="bulbs" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2.35" fill="#fffbd1"/></pattern>'+
    '<pattern id="stands" width="43" height="14" patternUnits="userSpaceOnUse"><rect width="43" height="14" fill="#102e33"/><path d="M0 6h43M0 13h43" stroke="#496764" stroke-width=".7"/>'+
      repeat(28,i=>'<circle cx="'+((i*i*3+i*11+Math.floor(i/5))%43)+'" cy="'+((i*17+Math.floor(i/4))%14)+'" r="'+(i%2?.8:1.1)+'" fill="'+["#e7b575","#537a6c","#96b199","#356563","#ece5bd","#275058","#ed8351"][i%7]+'"/>')+'</pattern>'+
    '<linearGradient id="turf" x2=".2" y2="1"><stop stop-color="#89a858"/><stop offset="1" stop-color="#126457"/></linearGradient>'+
    '<linearGradient id="mist"><stop stop-color="#092d30"/><stop offset=".17" stop-color="#092d30" stop-opacity=".95"/><stop offset=".38" stop-color="#092d30" stop-opacity=".57"/><stop offset=".68" stop-color="#092d30" stop-opacity="0"/></linearGradient></defs>'+
    '<path fill="url(#dusk)" d="M0 0h1000v204H0z"/><circle cx="727" cy="99" r="205" fill="url(#sunHalo)"/><circle cx="727" cy="99" r="42" fill="#fff2b1"/>'+
    '<path fill="#ffdf9d" opacity=".65" d="M370 40h90l36 7 91 1 40 5H449ZM702 69l40-5h37l43-8h82l60 15H786ZM427 85l110-9 18 4h86l63 5Z"/>'+
    '<path d="M633 61q6-3 10 1 4-6 11-5m-47 10q4-2 7 1 4-4 8-3m52-22q6-3 9 1 5-5 10-4" fill="none" stroke="#183c39" stroke-width="1.5"/>'+
    '<g opacity=".61">'+towers+'</g>'+
    '<path fill="#345957" d="M580 131V89h24v-8h14V65h5V51h2v14h4v16h7v19h10V84h15v26h25v28zm204 0V96h10V74h4v-8h6V45h2v21h7v8h4v28h12V61h20v25h7v53Z"/>'+
    '<path fill="#163e40" d="M410 132V92h157v14h94v9h110v-13h114V68h115v85Z"/>'+
    '<path fill="url(#stands)" d="M0 -36Q590 199 1000 62v114H0Z"/>'+
    '<path d="M120 10Q688 181 1000 85M150 38Q734 183 1000 112" fill="none" stroke="#0d3536" stroke-width="9"/>'+
    '<path d="M120 7Q688 178 1000 82M150 35Q734 180 1000 109" fill="none" stroke="#eac489" stroke-width="1.6"/>'+
    lights(486,61,.87)+lights(855,58,.78)+lights(962,57,1.08)+
    flag(660,82)+flag(780,82)+flag(897,56)+flag(920,50)+
    '<g transform="translate(539 81)"><path d="M0 0h99v51H0z" fill="#0a2c32" stroke="#639085" stroke-width="2"/><path d="M4 4h91v32H4z" fill="#1f5754"/>'+
    '<path d="M10 32v-9h5v9m4 0V20h5v12m4 0V12h5v20m4 0V8h5v24" fill="#bfe9a1"/><path d="M50 12h37m-37 7h26m-26 7h32" stroke="#bfe9a1" stroke-width="3"/><path d="M8 42h80" stroke="#ffd490" stroke-width="4" stroke-dasharray="4 3"/></g>'+
    '<path d="M476 165Q720 127 1000 159v50H476Z" fill="url(#turf)"/>'+
    repeat(11,i=>'<path d="M'+(550+33*i)+' 147l'+((i-5)*20)+' 58h33L'+(564+i*33)+' 147Z" fill="#093e35" opacity=".18"/>')+
    '<path d="M470 150Q733 123 1000 146" fill="none" stroke="#063336" stroke-width="17"/><path d="M470 142Q733 115 1000 138" fill="none" stroke="#c5b865" stroke-width="2"/>'+
    '<path d="M523 148V57M889 148V65" stroke="#e9c653" stroke-width="2.4"/>'+
    '<path d="M731 162q71 0 98 20l-98 19-98-19q27-20 98-20Z" fill="#c68d52"/><path d="M731 167l68 15-68 14-68-14Z" fill="#65934a"/><ellipse cx="731" cy="181" rx="12" ry="3" fill="#ce995d"/>'+
    '<path d="M502 151l229 51 231-53M646 183l85-16 85 16" stroke="#fff3b8" stroke-width="1.2" fill="none"/>'+
    '<path d="M1000 56L906 94l5 5 89-25Zm0 22-66 24v4l66-17Z" fill="#112e32"/>'+
    '<path d="M1000 122Q934 175 798 204h202ZM0 -10Q539 184 669 204H0Z" fill="url(#stands)"/>'+
    '<path d="M1000 122Q934 175 798 204M0 -10Q539 184 669 204" stroke="#14363a" stroke-width="5" fill="none"/>'+
    '<path d="M0 0h1000v204H0z" fill="url(#mist)"/></svg>';
}

// Short text identifiers remain readable without any league logo files.
const clubCodes={
  108:["LAA","#ac2737"],109:["ARI","#9d3345"],110:["BAL","#ad4b18"],111:["BOS","#b53041"],
  112:["CHC","#234e9b"],113:["CIN","#b53242"],114:["CLE","#274465"],115:["COL","#533c76"],
  116:["DET","#1d3856"],117:["HOU","#c24f17"],118:["KC","#246295"],119:["LAD","#1854a3"],
  120:["WSH","#ab223d"],121:["NYM","#2452a0"],133:["ATH","#126456"],134:["PIT","#73561c"],
  135:["SD","#66432f"],136:["SEA","#116663"],137:["SF","#a44820"],138:["STL","#b52744"],
  139:["TB","#22557d"],140:["TEX","#214e92"],141:["TOR","#22659d"],142:["MIN","#254263"],
  143:["PHI","#b42d3a"],144:["ATL","#244468"],145:["CWS","#373c43"],146:["MIA","#116981"],
  147:["NYY","#192e52"],158:["MIL","#213e65"]
};
function clubMark(id){
  const [abbr,color]=clubCodes[id]||["—","#56656a"];
  const mark=element("span",abbr,"clubMark");
  mark.style.setProperty("--club",color);mark.setAttribute("aria-hidden","true");
  return mark;
}

function displayRole(p){
  const pos=p.bio?.position;
  return p.role==="Starter"?"SP":p.role==="Reliever"?"RP":pos||p.role;
}

function profileScore(row){
  const dial=$("scoreDial");
  dial.hidden=row?.score==null;
  if(dial.hidden)return;
  dial.style.setProperty("--score",Math.max(0,Math.min(100,row.score))+"%");
  dial.firstChild.textContent=row.score.toFixed(1);
  dial.setAttribute("aria-label","Fit "+row.score.toFixed(1)+" out of 100 with "+orgs[row.org]);
}

// Keep the current filters and selection intact while checking alternatives.
function otherFits(p,org,scores){
  const section=element("details",null,"otherFits");
  const toggle=element("summary","Top 10 fits");
  const panel=element("div",null,"otherChart");
  section.append(toggle,panel);
  section.ontoggle=()=>{
    if(!section.open||panel.childElementCount)return;
    const matches=scores??allTeams(p).sort((a,b)=>b.score-a.score);
    const current=matches.find(m=>m.org===org);
    const rank=current?matches.filter(m=>m.score>current.score+1e-8).length:-1;
    panel.append(element("small",info(preset,p.role)[0]+" · "+(rank>=0?orgs[org]+" ranks #"+(rank+1)+" of "+matches.length:matches.length+" rated clubs")));
    for(const m of matches.slice(0,10)){
      const bar=element("div",null,"fitBar");
      const rail=element("span",null,"track"),fill=element("i");
      fill.style.width=m.score+"%";rail.append(fill);
      bar.classList.toggle("current",m.org===org);
      bar.append(element("span",1+matches.findIndex(t=>t.score<=m.score+1e-8)),teamLink(m.org),rail,element("strong",m.score.toFixed(1)));
      panel.append(bar);
    }
    panel.append(element("small","Statistical fit out of 100 · select a team to explore its roster."));
  };
  return section;
}
