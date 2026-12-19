"use strict";
// Publish only positional references and exact scores. Inputs are reviewed JSON,
// never script source. Run the same model and metric readers as the browser.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const snapshot=JSON.parse(fs.readFileSync(0,"utf8"));
const players=snapshot.players.concat(snapshot.internationalPlayers);
for(const p of players)p.org=p.members.at(-1);
const scope=vm.createContext({snapshot,players,orgs:snapshot.orgs});
for(const file of ["model.js","metrics.js","wide.js"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview",file),"utf8"),scope,{filename:file});
}
const wide=vm.runInContext("WideFit",scope);
const clubs=Object.keys(snapshot.orgs).map(Number),rows=[],byRole=new Map();
for(const [index,p] of snapshot.players.entries()){
  if(!p.free||p.discoverable===false||p.level!=="MLB")continue;
  if(!byRole.has(p.role)){
    byRole.set(p.role,wide.index(snapshot.players.filter(q=>q.role===p.role)));
  }
  const groups=wide.forPlayer(byRole.get(p.role),p,"complete",false);
  const club=wide.best(groups,p,{},null);
  if(!club)continue;
  // Match the detail view's exact arithmetic, including self-exclusion.
  const scores=clubs.map(org=>wide.match(p,org,groups,{})?.score??null);
  if(scores[clubs.indexOf(club)]!=null)rows.push([index,club,scores]);
}
process.stdout.write(JSON.stringify({clubs,rows}));
