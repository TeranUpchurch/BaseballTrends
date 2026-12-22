"use strict";
// Six visible players share a role. Two later players need other data.
module.exports=page=>page.evaluate(()=>{
  const roster=players.filter(p=>p.discoverable!==false&&p.org&&!p.free&&!p.international);
  const visible=roster.filter(p=>p.role==="Hitter").slice(0,6);
  const tail=roster.slice(roster.indexOf(visible.at(-1))+1);
  const later=["Starter","Reliever"].map(role=>tail.find(p=>p.role===role));
  return [...visible,...later].map(profileKey);
});
