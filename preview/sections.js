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
  graphic.innerHTML='<svg class="sectionArt" aria-hidden="true" viewBox="-110 -55 220 110"><g>'+icon[view]+'</g></svg>';
}
