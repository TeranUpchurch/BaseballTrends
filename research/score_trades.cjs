// Run with a locally enriched snapshot. No remote requests.
const fs=require("node:fs");
const Office=require("../preview/office.js");
const file=process.argv[2]||"preview/current.js";
const raw=fs.readFileSync(file,"utf8");
const snapshot=JSON.parse(raw.slice(raw.indexOf("=")+1).trim().replace(/;$/,""));
if(!snapshot.office)throw Error("Run research/office.py to create a local enriched snapshot first");
const {terms,deals}=snapshot.office;
const {players,season}=snapshot;
function report(name,knobs,profiles=players){
  const data=Office.audit(deals,profiles,terms,season,knobs);
  console.log(name,JSON.stringify({priced:data.rows.length,comparable:data.n,closerPct:data.rate==null?null:+(100*data.rate).toFixed(2)}));
}
report("Base",{});
report("Lower WAR price",{price:7});
report("Higher WAR price",{price:11});
report("Lower prospect values",{prospects:.6});
report("Higher prospect values",{prospects:1.4});
report("Ignore team ranking",{},players.map(p=>({...p,prospect:null})));
